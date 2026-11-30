const {
  recognize,
  normalize
} = require('./nlp');
const {
  retrieve
} = require('./data');
const {
  knowledge
} = require('./knowledge');
const {
  recommendations
} = require('./recommendations');
const {
  remainingCredits,
  finite
} = require('./calculations');
const {
  analyzeDocument
} = require('./pdf');
const {
  remember
} = require('./context');
const demoRules = require('../dataset/progression_rules.json');
const {analyzeProblem, matchCourses} = require('./problems');
const ENGINE = 'local-academic-advisor-v2';
const { isRemainingCourseQuestion, remainingCourseAnswer } = require('./remainingCourses');
function respond(view, question, context, { acceptIntent = () => true } = {}) {
  if (isRemainingCourseQuestion(question)) {
    const result = remainingCourseAnswer(view);
    remember(context, question, result.intents);
    return result;
  }
  const nlp = recognize(question, context.intents);
  if (nlp.unsupportedLanguage) return {
    answer: 'Please ask your academic question in English. This chatbot supports English only.',
    intents: [], needsSupport: false, provenance: view.student.provenance
  };
  const data = retrieve(view);
  nlp.intents = nlp.intents.filter(intent =>
    nlp.evidence.some(item => item.intent === intent && (item.rule || item.context)) || acceptIntent(intent));
  nlp.evidence = nlp.evidence.filter(item => nlp.intents.includes(item.intent));
  const parts = [],
    missing = [],
    sources = [];
  const addMissing = text => {
    missing.push(text);
    parts.push(text);
  };
  const p = data.progress;
  const normalized = normalize(question);
  nlp.entities.matchedCourses = matchCourses(data, question).map(c => ({
    courseCode: c.courseCode,
    courseName: c.courseName
  }));
  // Explicitly scoped discourse resolution and scenario routing complement statistical classification.
  if (/which one.*(?:first|retake)/.test(normalized) && context.intents.includes('retake')) nlp.intents = ['retake'];
  if (nlp.entities.hypothetical && !nlp.intents.includes('assessment') && !nlp.intents.includes('scenario') && !nlp.intents.includes('workload')) nlp.intents.push('scenario');
  if (nlp.concerns.length && !nlp.intents.includes('assessment') && !nlp.intents.includes('study')) nlp.intents.push('study');
  if (/someone else|another student|classmate/.test(normalized)) {
    return {
      answer: 'I can only use the authenticated student’s academic record. I cannot retrieve another student’s data.',
      intents: [],
      needsSupport: false,
      provenance: view.student.provenance
    };
  }
  if (nlp.intents.length === 1 && ['assessment', 'support'].includes(nlp.intents[0])) {
    const intent = nlp.intents[0];
    const answer = intent === 'assessment'
      ? 'To improve your quiz or exam marks, review the marked answers and instructor feedback. List mistakes by topic and cause (concept gaps, calculation errors or time pressure). Use short daily retrieval practice and spaced revision, then solve similar questions without notes under timed conditions. Check each answer and revisit your error log. Ask your instructor to explain unclear feedback. Which subject and topics were tested, and which questions lost marks? I do not have your quiz answers or score unless you provide them.'
      : knowledge('support').text + ' You can also ask your instructor or academic advisor about tutoring, office hours and a study plan. What academic issue would you like help with?';
    remember(context, question, nlp.intents);
    return {answer, intents: nlp.intents, needsSupport: intent === 'support', provenance: view.student.provenance};
  }
  parts.push(`Data source: ${view.student.provenance.label}.`);
  if (!data.record && nlp.intents.some(intent => !['study', 'support', 'document'].includes(intent))) addMissing('No academic record is available for your account. Personal calculations and eligibility require an academic record.');
  const problem = analyzeProblem(data, question, nlp, context);
  if (problem) {
    if (problem.intentOverride) nlp.intents = problem.intentOverride;
    parts.push(...problem.lines);
    problem.missing.forEach(addMissing);
    sources.push(...problem.sources);
    if (!nlp.intents.length) nlp.intents.push(problem.handled[0] || 'study');
  }
  for (const intent of [...new Set(nlp.intents)]) {
    if (problem?.handled.includes(intent)) continue;
    const entry = knowledge(intent);
    if (entry) sources.push(entry.id);
    switch (intent) {
      case 'gpa':
        {
          parts.push(finite(p.currentCgpa) ? `Your current CGPA is ${p.currentCgpa.toFixed(2)}.` : 'Current CGPA is not available in the student record.');
          parts.push(finite(p.semesterGpa) ? `Your semester GPA is ${p.semesterGpa.toFixed(2)}.` : 'Semester GPA is not available in the current academic record.');
          if (data.courses.length) parts.push('Recorded latest course outcomes: ' + data.courses.slice(0, 20).map(c => `${c.courseCode}: ${c.grade || 'grade unavailable'} (${c.status}; ${c.creditHours ?? '?'} ${'credits'})`).join('; '));
          if (/drop|declin|affect/.test(normalized)) {
            const history = (data.record?.semesters || []).filter(s => finite(s.cgpa));
            if (history.length >= 2) parts.push(`Recorded CGPA snapshots: ${history.map(s => `${s.semester}: ${s.cgpa}`).join('; ')}.`);
            addMissing('Exact course contributions to a CGPA change cannot be calculated without complete included attempts, grade-point mapping and retake rules. Failed courses are concerns, not proof of their numeric contribution.');
            parts.push(...recommendations(data));
          }
          if (/improv|raise|boost|better/.test(normalized)) {
            parts.push(...recommendations(data), knowledge('study').text);
          }
          parts.push(entry.text);
          break;
        }
      case 'retake':
        parts.push(...recommendations(data));
        if (!data.failed.length) parts.push('No failed courses are recorded in the available latest course outcomes. Your message is not used to overwrite that record.');
        if (data.priorities.some(c => !data.plan.some(p => p.prerequisites !== null))) addMissing('Prerequisite details are missing; the retake order is provisional.');
        parts.push(entry.text);
        break;
      case 'registration':
        if (!data.plan.length) addMissing('A study plan is required to identify remaining courses.');else {
          parts.push('Remaining courses in the recorded study plan: ' + data.remaining.map(c => `${c.courseCode} - ${c.courseName || ''}`).join('; '));
          parts.push('Prerequisite-eligible candidates (provisional): ' + (data.eligible.map(c => `${c.courseCode} - ${c.courseName || ''} (${c.creditHours} credits)`).join('; ') || 'none can be established.'));
          if (data.remaining.some(c => c.prerequisites === null)) addMissing('Some prerequisites are missing. Missing prerequisite data is not treated as no prerequisites.');
          parts.push(...recommendations(data));
        }
        parts.push(entry.text);
        break;
      case 'progression':
        {
          parts.push(`Recorded academic level: ${data.record?.academicLevel || 'unavailable'}. CGPA: ${p.currentCgpa ?? 'unavailable'}; level GPA: ${p.levelCgpa ?? 'unavailable'}.`);
          if (data.demo) {
            const rule = data.record.academicLevel === 'Diploma' ? demoRules.diplomaToAdvancedDiploma : data.record.academicLevel === 'Advanced Diploma' ? demoRules.advancedDiplomaToBachelor : null;
            if (rule) parts.push(`SYNTHETIC DEMO ONLY: next-level minimum LCGPA ${rule.minimumLCGPA}; recorded level GPA ${finite(p.levelCgpa) ? p.levelCgpa >= rule.minimumLCGPA ? 'meets' : 'does not meet' : 'cannot be compared with'} this illustrative threshold. All level courses and English requirements must also be met. Recorded demo English requirement: ${data.record.demoSnapshot?.englishRequirementMet ?? 'unknown'}.`);
            const levelPlan = data.plan.filter(c => c.level === data.record.academicLevel);
            if (levelPlan.length) {
              const pending = data.remaining.filter(c => c.level === data.record.academicLevel);
              parts.push(`Synthetic current-level requirements still not recorded completed: ${pending.length} course(s). ${pending.map(c => c.courseCode).join(', ')}.`);
            }
          }
          parts.push(...recommendations(data));
          addMissing(entry.text);
          break;
        }
      case 'graduation':
        {
          parts.push(data.completedCredits !== null ? `You have completed ${data.completedCredits} recorded credits.` : 'Completed credit data is not available.');
          const remaining = remainingCredits(data);
          if (remaining === null) addMissing('Remaining credits cannot be calculated without a complete study plan with credit hours.');else parts.push(`Remaining plan credits: ${remaining}. ${data.demo ? 'This is a synthetic demo estimate.' : p.studyPlanVerified ? 'Based on the verified plan.' : 'The plan is not officially verified.'}`);
          parts.push(entry.text);
          break;
        }
      case 'workload':
        parts.push(`Proposed course count: ${nlp.entities.courseCount ?? 'not specified'}. Recorded failed courses: ${data.failed.length}; registered courses: ${data.registered.size}.`);
        addMissing('Which courses and credit hours are you considering, and how much weekly study time is available?');
        parts.push(entry.text, ...recommendations(data));
        break;
      case 'scenario':
        {
          parts.push('HYPOTHETICAL SCENARIO — no academic records are changed.');
          if (nlp.entities.grade || /gpa|grade|average/.test(normalized)) addMissing('To assess a possible GPA change, tell me which courses and expected grades you mean. An exact forecast also requires complete GPA-attempted credits and the applicable grading and retake rules; these cannot be inferred from completed credits alone.');
          const remaining = remainingCredits(data),
            proposed = nlp.entities.proposedCredits;
          if (remaining !== null && proposed && /graduat/.test(normalized)) parts.push(`If all ${proposed} credits count toward remaining requirements, the arithmetic remainder would be ${Math.max(0, remaining - proposed)} credits. This does not confirm graduation.`);
          if (/fail/.test(normalized)) parts.push('Another failed required course may block prerequisites and require a retake. Its GPA effect depends on its credits, included attempts and grading rules; no numeric risk is inferred.');
          break;
        }
      case 'attendance':
        parts.push(`Recorded attendance: ${data.student.attendance || 'unavailable'}.`);
        parts.push(...data.courses.filter(c => finite(c.attendancePercentage)).map(c => `${c.courseCode}: ${c.attendancePercentage}%`), entry.text);
        break;
      case 'warnings':
        {
          const warnings = data.record?.academicWarnings || [];
          parts.push('Recorded warnings: ' + (warnings.map(w => `${w.code}: ${w.description} (${w.status})`).join('; ') || 'none available.'));
          if (data.demo) parts.push(...(data.record.demoSnapshot?.warningMessages || []));
          parts.push(entry.text);
          break;
        }
      case 'study':
        parts.push(entry.text);
        break;
      case 'prediction':
        addMissing('No validated trained ML prediction is available. Demo rule-based risk labels are not model predictions; no risk score is generated.');
        break;
      case 'document':
        {
          const result = analyzeDocument(context.document, question);
          parts.push(result.text);
          sources.push(...(result.citations || []));
          if (result.missing) missing.push(result.text);
          break;
        }
      default:
        break;
    }
  }
  if (problem?.followUps.length) parts.push('To help you decide the next step: ' + problem.followUps.join(' '));
  if (!nlp.intents.length) addMissing('I could not confidently identify the academic request. Are you asking about grades, retakes, registration, progression or an uploaded document?');
  if (missing.length) parts.push(knowledge('support').text);
  remember(context, question, nlp.intents);
  if (problem?.focus) context.focus = problem.focus;
  return {
    answer: [...new Set(parts)].filter(Boolean).join('\n\n'),
    intents: nlp.intents,
    nlp: {
      method: 'Natural naive Bayes with class-balanced English word/character features',
      evidence: nlp.evidence,
      entities: nlp.entities,
      concerns: nlp.concerns,
      calibratedConfidence: false
    },
    provenance: view.student.provenance,
    sources: [...new Set(sources)],
    needsSupport: missing.length > 0,
    missingInformation: missing,
    analysis: problem ? {concern: problem.concern, courses: problem.evidence.map(item => ({
      courseCode: item.courseCode, courseName: item.courseName, latestStatus: item.latestStatus,
      failedAttempts: item.failedAttempts, requiredInPlan: item.requiredInPlan,
      directDependents: item.direct.map(c => c.courseCode), downstreamDependents: item.downstream.map(c => c.courseCode)
    })), followUpQuestions: problem.followUps, studentReportIsVerifiedRecord: false} : null
  };
}
module.exports = {
  respond, ENGINE
};
