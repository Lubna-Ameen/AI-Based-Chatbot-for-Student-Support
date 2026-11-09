const {normalize} = require('./nlp');
const {code} = require('./data');
const {remainingCredits} = require('./calculations');
const {topicGuidance} = require('./knowledge');

const nameKey = value => normalize(value).replace(/[^a-z0-9]+/g, ' ').trim();
const label = course => `${course.courseCode}${course.courseName ? ' - ' + course.courseName : ''}`;
const boundedList = courses => courses.slice(0, 6).map(label).join('; ') + (courses.length > 6 ? `; and ${courses.length - 6} more` : '');

function matchCourses(data, question) {
  const candidates = new Map();
  for (const course of [...data.attempts, ...data.plan, ...data.courses]) {
    const prior = candidates.get(code(course.courseCode)) || {};
    candidates.set(code(course.courseCode), {...prior, ...course, courseName: course.courseName || prior.courseName});
  }
  const text = ' ' + nameKey(question) + ' ';
  return [...candidates.values()].filter(course => {
    const courseName = nameKey(course.courseName || '');
    return text.includes(' ' + nameKey(course.courseCode) + ' ') || (courseName.length >= 4 && text.includes(' ' + courseName + ' '));
  });
}

function courseEvidence(data, course) {
  const courseCode = code(course.courseCode);
  const attempts = data.attempts.filter(item => code(item.courseCode) === courseCode);
  const latest = data.courses.find(item => code(item.courseCode) === courseCode);
  const planCourse = data.plan.find(item => code(item.courseCode) === courseCode);
  const direct = data.remaining.filter(item => item.prerequisites?.some(prerequisite => code(prerequisite) === courseCode));
  const seen = new Set([courseCode]), queue = [courseCode], downstream = [];
  while (queue.length) {
    const prerequisite = queue.shift();
    for (const item of data.remaining) {
      if (!seen.has(code(item.courseCode)) && item.prerequisites?.some(value => code(value) === prerequisite)) {
        seen.add(code(item.courseCode)); queue.push(code(item.courseCode)); downstream.push(item);
      }
    }
  }
  return {courseCode, courseName: course.courseName || planCourse?.courseName || latest?.courseName || '',
    latestStatus: latest?.status || null, grade: latest?.grade || null, attempts,
    failedAttempts: attempts.filter(item => item.status === 'failed').length,
    requiredInPlan: Boolean(planCourse), prerequisites: planCourse?.prerequisites ?? null,
    unmetPrerequisites: planCourse?.prerequisites?.filter(value => !data.completed.has(code(value))) ?? null,
    direct, downstream};
}

function reportedCourse(question) {
  const captured = question.match(/\b(?:failed|struggling with|cannot register for|can't register for)\s+(?:the course\s+)?([^.!?;,]+)/i)?.[1]?.trim();
  if (!captured || /^(?:my |a |the |some |two |\d+ |courses?\b|subjects?\b|modules?\b|same\b)/i.test(captured)) return null;
  return captured.slice(0, 100);
}

function analyzeProblem(data, question, nlp, context) {
  const text = normalize(question);
  const positiveFailure = /\b(failed|failing|flunked|did not pass|didn't pass)\b/.test(text) && !/\b(?:not|never|didn't|did not) fail(?:ed)?\b/.test(text);
  const repeated = positiveFailure && /\b(twice|again|repeatedly|two times|second time)\b/.test(text);
  const blockedRegistration = /\b(cannot|can't|unable|blocked|not allowed)\b/.test(text) && /\b(register|registration|enrol|enroll)\b/.test(text);
  const planConfusion = /\b(plan|prerequisites?)\b/.test(text) && /\b(understand|confused|confusing|lost)\b/.test(text);
  const difficulty = /\b(struggl\w*|worried|worry|overwhelmed|difficult|cannot cope|can't cope)\b/.test(text);
  const prioritize = /\b(prioriti[sz]e|priorit[yi]|first|next semester|next term)\b/.test(text);
  const graduate = /\b(graduat\w*|finish my degree|degree will take longer)\b/.test(text);
  const topics = topicGuidance(question);
  const explicit = matchCourses(data, question);
  const reference = /\b(this|that|it|same course|these|which one|next semester|next term)\b/.test(text) || Boolean(topics.length);
  const focusCodes = explicit.length ? explicit.map(course => code(course.courseCode)) : reference ? context.focus?.courseCodes || [] : [];
  const allCourses = [...data.plan, ...data.courses, ...data.attempts];
  const selected = focusCodes.map(value => allCourses.find(course => code(course.courseCode) === value)).filter(Boolean);
  const evidence = selected.map(course => courseEvidence(data, course));
  const relevant = positiveFailure || blockedRegistration || planConfusion || difficulty || prioritize || (graduate && (reference || context.focus || /on time|delay|might not|late|worried/.test(text))) || (topics.length && context.focus);
  if (!relevant) return null;

  const lines = [], missing = [], followUps = [], sources = [], handled = new Set();
  const concern = positiveFailure ? repeated ? 'repeated course failure' : 'reported course failure'
    : blockedRegistration ? 'registration obstacle' : planConfusion ? 'understanding the study plan'
    : graduate ? 'graduation timing' : topics.length ? 'student-reported difficult topics'
    : difficulty ? 'academic difficulty or worry' : 'course priorities and next-semester planning';
  lines.push(`Your concern: ${concern}. I will separate what you report from what the available academic record confirms.`);
  const named = explicit.length ? explicit.map(label).join('; ') : reportedCourse(question) || context.focus?.reportedCourse || null;
  if (positiveFailure) {
    handled.add('retake');
    lines.push(`Student-reported concern: ${named || 'a course or courses'}${repeated ? ' failed more than once' : ' did not go well'}. This report does not change your grades or transcript.`);
  }
  if (!explicit.length && reportedCourse(question) && !evidence.length) {
    missing.push(`I could not find ${reportedCourse(question)} in your available transcript or study plan, so I cannot confirm its status or prerequisites. It may have a different title or code.`);
    followUps.push('What is the course code, and has the result appeared in your student record?');
  }

  for (const item of evidence) {
    const title = label(item);
    if (!item.latestStatus) missing.push(`${title} appears in the study plan, but no transcript attempt is available. I cannot confirm a failure from your message alone.`);
    else {
      lines.push(`Record finding: ${title} is ${item.latestStatus}${item.grade ? ` (grade ${item.grade})` : ''}. ${item.failedAttempts} failed attempt(s) appear in the available transcript.`);
      if (positiveFailure && item.latestStatus === 'completed') lines.push('The latest recorded outcome is completed, which contradicts a current unresolved failure. An earlier failed attempt does not cancel that later pass; ask the academic office to check any newer result you are reporting.');
      if (positiveFailure && item.latestStatus === 'registered') lines.push('The latest record shows a current registration, not a final failed result. Earlier failures are listed separately; a new failure is unconfirmed until its result is posted.');
      if (repeated && item.failedAttempts < 2) missing.push(`You reported repeated failure, but the available transcript contains only ${item.failedAttempts} recorded failed attempt(s). A later result may be missing.`);
    }
    if (item.requiredInPlan && item.latestStatus !== 'completed') {
      lines.push(`${title} remains an uncompleted requirement in the recorded plan. A required course normally needs to be completed or formally substituted before degree requirements can be cleared; no substitution is assumed here.`);
      if (item.downstream.length) lines.push(`Prerequisite investigation: ${boundedList(item.direct)} directly list ${item.courseCode} as a prerequisite. ${item.downstream.length} remaining course(s) depend on it directly or through a chain: ${boundedList(item.downstream)}. These links may restrict later registration until the prerequisite is satisfied or an approved exception is granted.`);
      else lines.push(`No downstream prerequisite link to ${item.courseCode} was found in the available plan. This does not establish course availability or prove that no missing prerequisite rule exists.`);
    } else if (item.latestStatus === 'completed') lines.push(`This completed course is not counted as an outstanding requirement or a current prerequisite blocker.`);
    else lines.push('This course is not listed as a required course in the available plan. Whether it counts as an elective, substitute or other requirement needs advisor confirmation.');

    if (item.prerequisites === null) missing.push(`Prerequisite details for ${item.courseCode} are unavailable. I cannot confirm retake or registration eligibility.`);
    else if (item.unmetPrerequisites.length) lines.push(`Before planning ${item.courseCode}, check these prerequisites not recorded completed: ${item.unmetPrerequisites.join(', ')}. Discuss any existing registration exception with your advisor.`);
    if (data.remaining.some(course => course.prerequisites === null)) missing.push('Some study-plan prerequisite data is missing; dependency findings are limited to the links actually recorded.');
    if (item.latestStatus === 'failed') {
      lines.push(`Practical next step for ${item.courseCode}: check when a retake is offered and whether its prerequisites are satisfied. Prioritize it${item.downstream.length ? ` because it can unblock ${item.downstream.length} later requirement(s)` : ' because it is a recorded failed course'}. Request feedback on the last assessment, keep an error log, and reserve two focused revision sessions each week before adding a heavier workload.`);
      lines.push('An uncompleted required course may affect progression if your approved level rules require it. An official progression decision needs the applicable verified policy; a failed grade alone does not establish that decision.');
      if (item.failedAttempts >= 2 || repeated) lines.push('For a repeated difficulty, arrange an instructor/advisor review before repeating the same study approach. No maximum-attempt, dismissal or automatic progression rule is assumed without verified policy.');
    } else if (item.latestStatus === 'registered') lines.push(`For ${item.courseCode}, review assessment feedback and remaining deadlines with the instructor now. Build a recovery plan for the current registration instead of assuming a retake is already required.`);
    if (positiveFailure || difficulty) followUps.push(`Which topics or assessment tasks in ${item.courseName || item.courseCode} did you struggle with most?`);
  }

  if (positiveFailure && !evidence.length && !reportedCourse(question)) {
    lines.push(`The available record contains ${data.failed.length} course(s) with a latest failed outcome${data.priorities.length ? ': ' + boundedList(data.priorities) : ''}. This alone does not identify which course you mean or confirm repeated failure.`);
    followUps.push(repeated ? 'Which course code have you failed twice, and is the latest attempt already recorded?' : 'Which course code or course title should we investigate first?');
  }
  if (graduate) {
    handled.add('graduation');
    const remaining = remainingCredits(data);
    lines.push(remaining === null ? 'I cannot calculate remaining requirements without a complete study plan and course credits.' : `The full recorded plan has ${data.remaining.length} uncompleted course(s), totaling ${remaining} credits. ${data.demo ? 'These are synthetic demo requirements, not an official graduation decision.' : data.progress.studyPlanVerified ? 'The plan is marked verified.' : 'The plan is not officially verified.'}`);
    missing.push('A graduation delay cannot be confirmed from a failure or credit total alone. It depends on retake dates, course offerings, prerequisite chains, the permitted load and all approved graduation requirements; those scheduling details are not available.');
    followUps.push('What graduation term are you aiming for, and do you know when the required retake is next offered?');
  }
  if (blockedRegistration || planConfusion || (prioritize && !/which one.*retake/.test(text))) {
    handled.add('registration');
    if (!data.plan.length) missing.push('No study plan is available for this account, so I cannot identify required next courses.');
    else {
      if (data.remaining.some(course => course.prerequisites === null)) missing.push('Some prerequisites are missing. Missing prerequisite data is not treated as no prerequisites.');
      if (planConfusion) lines.push(`Your recorded plan contains ${data.plan.length} course(s): ${data.completed.size} course(s) have completed outcomes in the transcript, and ${data.remaining.length} plan course(s) are not yet recorded completed. Read each prerequisite as a course that must be satisfied before its dependent course; current registrations are not counted as passes.`);
      const ranked = [...data.eligible].sort((a,b) => Number(data.failed.some(c => code(c.courseCode) === code(b.courseCode))) - Number(data.failed.some(c => code(c.courseCode) === code(a.courseCode))) || courseEvidence(data,b).downstream.length - courseEvidence(data,a).downstream.length);
      if (ranked.length) lines.push('Provisional next-semester candidates from your plan:\n' + ranked.slice(0,6).map(course => {
        const info = courseEvidence(data,course);
        return `${label(course)}: ${info.latestStatus === 'failed' ? 'retake a recorded failed course' : 'complete an outstanding plan course'}; its recorded prerequisites are completed${info.downstream.length ? `, and it can unblock ${info.downstream.length} later course(s)` : ''}.`;
      }).join('\n'));
      else missing.push('No new course can be confirmed prerequisite-eligible from the available data. This can reflect missing prerequisite information or unresolved requirements, not proof that registration is impossible.');
      lines.push('Confirm the offering, timetable, credit load and advisor approval before registering. Candidates exclude already completed and currently registered courses; prerequisites and synthetic level restrictions are respected.');
    }
    if (blockedRegistration) {
      missing.push('The registration system rejection reason, offering capacity and registration holds are not available in this academic record. I cannot determine whether the obstacle is a prerequisite, timetable conflict, full class or administrative hold.');
      followUps.push('Which course code are you trying to register, and what exact error or restriction is displayed?');
    } else if (planConfusion) followUps.push('Which course or prerequisite link in your plan is confusing?');
    else followUps.push('Which of these courses are offered next semester, and how much weekly study time can you set aside?');
  }
  if (difficulty) {
    lines.push(`Personal academic indicators: CGPA ${data.progress.currentCgpa ?? 'unavailable'}; ${data.failed.length} latest failed course(s); ${data.registered.size} currently registered course(s); attendance ${data.student.attendance || 'unavailable'}. These indicators help plan support; they are not a predicted outcome.`);
    lines.push('Choose the nearest assessment deadline and the most important prerequisite gap, divide the work into short weekly tasks, and bring one specific worked attempt to the instructor. Reduce competing commitments where possible rather than assuming that more registered courses will solve the difficulty.');
    if (!evidence.length) followUps.push('Which course feels hardest, and is the main difficulty understanding topics, assessment practice, attendance or available study time?');
  }
  if (topics.length) {
    handled.add('study');
    lines.push('You identified these topics as difficult; this is student-reported evidence, not an automated diagnosis from your grades.');
    for (const topic of topics) {lines.push(topic.text);sources.push(topic.id);}
    followUps.push('Can you share one practice question and your attempted solution, or upload the feedback PDF, so we can investigate the specific mistake?');
  }
  const focus = explicit.length || (positiveFailure && named) ? {courseCodes: explicit.map(course => code(course.courseCode)), reportedCourse: named, concern} : context.focus;
  const intentOverride = topics.length && !nlp.intents.includes('document') && !/\b(pdf|document|uploaded|attached|exam|paper|risk|predict\w*|gpa|graduat\w*|register|registration|attendance|warning|failed|fail)\b/.test(text) ? ['study'] : null;
  return {concern, lines, missing: [...new Set(missing)], followUps: [...new Set(followUps)].slice(0,2), evidence, handled: [...handled], sources, focus, intentOverride};
}
module.exports = {analyzeProblem, matchCourses, courseEvidence};
