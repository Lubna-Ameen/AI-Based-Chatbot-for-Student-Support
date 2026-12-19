const { answerBilingual, normalize, privateRecordRequest, topicMatches, gpaGoal } = require('./bilingual');
const { studySupport, documentQuestion, gpaScope } = require('./studySupport');
const { respond } = require('./respond');
const { recognize, tokens } = require('./nlp');
const { isRemainingCourseQuestion } = require('./remainingCourses');
const { courseAssistant } = require('./courseAssistant');
const { analyzeDocument } = require('./pdf');
const { isStudyScheduleRequest } = require('./weeklyStudyPlan');
const { followUpFor, explainFollowUp } = require('./followUp');
const { checkPractice, practiceRequest } = require('./documentLearning');

// These describe existing handler coverage, so a planning answer does not also
// trigger a GPA lookup, or a retake plan a second copy of the retake regulation.
const coveredTopics = {
  gpa_planning: ['gpa', 'credits'],
  personal_recommendations: ['gpa'],
  failed_course_recovery: ['retake'],
};
const recordIntentTopics = {
  gpa: ['gpa'],
  attendance: ['attendance'],
  warnings: ['warnings'],
};

function clarification(language) {
  return {
    answer: language === 'ar'
      ? 'ما الجانب الأكاديمي الذي تريد المساعدة فيه؟ اذكر هدفك أو رمز المقرر إن كان مرتبطًا بسؤالك.'
      : 'What would you like help with? Tell me your academic goal or the course code if it is relevant.',
    intents: [], needsSupport: true,
  };
}

function legacyFallback(view, question, language, context) {
  const text = normalize(question);
  const topics = new Set(topicMatches(text).map(([intent]) => intent));
  const result = respond(view, question, context, {
    // A lexical class match is insufficient to display a sensitive record field.
    acceptIntent: intent => {
      if (intent === 'gpa') return gpaGoal(text) === 'record';
      if (recordIntentTopics[intent]) return recordIntentTopics[intent].some(topic => topics.has(topic));
      return intent !== 'study' || tokens(question).length > 2 || topics.size > 0;
    },
  });
  return result.intents.length ? result : clarification(language);
}

function questionClauses(question, splitStudyTopics = false) {
  // Keep decimal values and coordinated subjects intact. Split independent
  // sentences and coordinated requests, not every occurrence of "and".
  const text = splitStudyTopics ? question.replace(/\s+(?:and|also)\s+(?=(?:(?:my|the)\s+)?(?:graduation requirements|degree requirements|graduation plan)\b)|\s+و(?=(?:متطلبات التخرج|خطة التخرج))/giu, '; ') : question;
  return text.split(/(?<=[?؟!؛;\n]|\.(?!\d))\s*|\s+(?:and|also)\s+(?=(?:what|how|which|can|could|do|is|show|tell)\s)|[،,]?\s+و(?=(?:هل|كيف|كم|ما هي|ما هو)\s)/iu)
    .map(clause => clause.trim()).filter(Boolean);
}

function withoutGraduationTiming(clause) {
  return clause.replace(/\b(?:at|by|before|upon)\s+(?:my\s+)?graduation\b|\bby the time i graduate\b|(?:عند|قبل|وقت|بحلول|عشان) (?:ال)?تخرج(?:ي)?|(?:لما|يوم) [اأ]تخرج/giu, '');
}

function compose(primary, additions) {
  if (!additions.length) return primary;
  const replies = [primary, ...additions];
  return {
    ...primary,
    answer: [...new Set(replies.flatMap(reply => reply.answer.split('\n\n')))].join('\n\n'),
    intents: [...new Set(replies.flatMap(reply => reply.intents))],
    citations: replies.flatMap(reply => reply.citations || [])
      .filter((source, index, all) => all.findIndex(item => item.url === source.url && item.section === source.section) === index),
    sources: [...new Set(replies.flatMap(reply => reply.sources || []))],
    missingInformation: [...new Set(replies.flatMap(reply => reply.missingInformation || []))],
    needsSupport: replies.some(reply => reply.needsSupport),
  };
}

function personalizedAdvice(view, text, language) {
  if (!/(?:معدلي|درجاتي|سجلي|وضعي الدراسي|my (?:current )?(?:c?gpa|grades|marks|academic record))/u.test(text) ||
      !/(?:تنصحني|تنصحوني|نصائح|توصيات|تقترح|recommend|suggest|advice|advise)/u.test(text) ||
      gpaGoal(text) === 'calculation') return null;
  const student = view?.student;
  const ar = language === 'ar';
  const demo = student?.provenance?.kind === 'demo';
  const available = student?.academicRecord && (demo || student.provenance?.officiallyVerified);
  const actions = available && student.recommendationItems?.map(item => item[language]).filter(Boolean);
  const lines = [];
  if (!actions?.length) {
    lines.push(ar ? 'لا تتوفر لدي بيانات أكاديمية موثقة كافية لتقديم توصيات شخصية. شاركني معدلك ودرجاتك أو راجع مرشدك.'
      : 'I don’t have enough verified academic information for personal recommendations. Share your GPA and grades or consult your advisor.');
  } else {
    if (demo) lines.push(ar ? 'هذه توصيات مبنية على سجل تجريبي غير معتمد.' : 'These suggestions use an unverified demo record.');
    const gpa = view.progress?.currentCgpa;
    if (Number.isFinite(gpa)) lines.push((ar ? 'المعدل التراكمي الكلي: ' : 'Overall CGPA: ') + gpa.toFixed(2));
    lines.push(...actions.map(action => '• ' + action));
  }
  return { answer: lines.join('\n'), intents: ['personal_recommendations'], needsSupport: !actions?.length };
}

function routeQuestion(view, question, language, context) {
  const text = normalize(question);
  if (privateRecordRequest.test(text)) {
    delete context.studySupport;
    return answerBilingual(view, question, language);
  }
  const quizAnalysis = /\b(?:check|analy[sz]e|review|grade|correct)\s+(?:(?:my|this|the|uploaded|corrected)\s+)*quiz\b|\b(?:calculat\w*|tell me)\s+(?:(?:my|the|quiz)\s+)*(?:score|marks?)\b[^.!?]*\bquiz\b|\bmy quiz\b[^.!?]*\b(?:score|marks?|mistakes?|correction)\b|(?:صحح|راجع|حلل|احسب|افحص).*(?:اختبار|كويز)/iu.test(text);
  if (quizAnalysis && context.document?.type !== 'quiz') {
    return { answer: language === 'ar' ? 'أعد إرفاق ملف الاختبار المصحح لأراجع الدرجة والأخطاء من التصحيح.'
      : 'Re-upload the corrected quiz PDF so I can check the score and explain your mistakes from the marking evidence.',
    intents: ['document'], needsSupport: false };
  }
  const practiceAnswer = checkPractice(question, language, context);
  if (practiceAnswer) return { answer: practiceAnswer, intents: ['document', 'document_practice'], needsSupport: false };
  const quizPractice = context.document?.type === 'quiz' && practiceRequest.test(question) &&
    (context.documentLearningSource !== 'outline' || /corrected quiz|my quiz|الاختبار المصحح/iu.test(question));
  const documentAnswer = quizPractice ? null : courseAssistant(question, language, context);
  if (documentAnswer) {
    const academicClauses = questionClauses(question).filter(clause => {
      const normalized = normalize(clause);
      return !documentQuestion.test(normalized) &&
        !/\b(?:assignment|outline|rubric|deliverables?)\b|التكليف|المرفق|المستند/iu.test(normalized) &&
        topicMatches(normalized).some(([intent]) => ['gpa', 'graduation', 'prerequisites', 'registration'].includes(intent));
    });
    const additions = academicClauses.filter(clause => clause !== question)
      .map(clause => routeQuestion(view, clause, language, { ...context, document: null, courseDocuments: null }));
    return compose(documentAnswer, additions);
  }
  const clauses = questionClauses(question, /study (?:plan|schedule|timetable)|مذاكر/iu.test(text));
  const scheduleClauses = clauses.filter(clause => isStudyScheduleRequest(normalize(clause)));
  const coachingInput = scheduleClauses.length && !isStudyScheduleRequest(text)
    ? scheduleClauses.join(' ') : question;
  const coaching = studySupport(view, coachingInput, language, context) || personalizedAdvice(view, text, language);
  // Document retrieval remains scoped to the session and the attached content.
  const assessmentDocument = context.document && /\b(?:quiz|exam|assessment|correction)\b|اختبار|امتحان|تصحيح/iu.test(text) &&
    (context.document.type === 'quiz' || /\b(?:this|attached|uploaded)\b|المرفق|هذا/iu.test(text)) &&
    !coaching?.intents.includes('study_scheduling');
  const assessmentFollowUp = context.document?.type === 'quiz' && context.documentQuestion &&
    /^(?:what should i (?:revise|practice|review)|what did i get wrong|كيف اراجع|ماذا اراجع|ما اخطائي)[?؟.!\s]*$|\b(?:explain|check|correct|review)\b.*\b(?:q\s*\d+|question|my answer|my mistakes)\b|(?:اشرح|صحح|راجع).*(?:السؤال|اجابتي|اخطائي)/iu.test(text);
  const documentFollowUp = context.document && context.documentQuestion &&
    /^(?:what does it say about|where does it mention|ماذا يقول عن|اين يذكر)\s/iu.test(text);
  if (documentQuestion.test(text) || assessmentDocument || assessmentFollowUp || documentFollowUp || quizPractice) {
    const result = analyzeDocument(context.document, question, language, context);
    if (context.document) context.documentQuestion = true;
    if (context.document?.type === 'quiz') context.documentLearningSource = 'quiz';
    return { answer: result.text, intents: ['document'], needsSupport: result.missing };
  }

  const primary = coaching || (clauses.length === 1 ? answerBilingual(view, question, language) : null);
  const contributions = [];
  const covered = new Set(primary?.intents.flatMap(intent => [intent, ...(coveredTopics[intent] || [])]));
  const explicitLegacy = new Set(covered);
  if (clauses.length > 1 || coaching) {
    for (const clause of clauses) {
      if (covered.has('study_scheduling') && isStudyScheduleRequest(normalize(clause))) continue;
      const supplementalQuestion = covered.has('gpa_planning') ? withoutGraduationTiming(clause) : clause;
      const directSupplement = covered.has('study_scheduling') &&
        /^(?:(?:my|the)\s+)?(?:graduation requirements|degree requirements|graduation plan)|^(?:متطلبات التخرج|خطة التخرج)/iu.test(normalize(clause))
        ? `${supplementalQuestion}?` : supplementalQuestion;
      const clauseCoverage = covered.has('study_scheduling') &&
        !/\b(?:credit hours?|credits|curriculum|degree plan|study plan)\b|ساع[هة] معتمد[هة]|ساعات معتمد[هة]|الخط[هة] الدراسي[هة]|خط[هة] التخرج/iu.test(normalize(clause))
        ? new Set([...covered, 'plan', 'credits']) : covered;
      const result = language === 'en' && isRemainingCourseQuestion(clause)
        ? respond(view, clause, { ...context })
        : answerBilingual(view, directSupplement, language, { exclude: clauseCoverage, supplemental: true });
      if (result) {
        contributions.push(result);
        for (const intent of result.intents) explicitLegacy.add(intent);
      } else if (clauses.length > 1 && language === 'en' &&
          (!covered.has('study_scheduling') || /^(?:what|when|how|where|can|could|explain|tell me)\b/i.test(clause))) {
        // Use only the legacy advisor's explicit assessment/support decisions here.
        // Lexical likelihood alone is insufficient when another concern already has evidence.
        const signal = recognize(clause);
        const intent = signal.evidence.find(item => item.rule && ['assessment', 'support'].includes(item.intent))?.intent;
        if (covered.has('study_scheduling') && intent === 'assessment' &&
            !/\b(?:scores?|marks?|feedback|results?)\b/i.test(clause)) continue;
        if (intent && !explicitLegacy.has(intent)) {
          contributions.push(respond(view, clause, { ...context }));
          explicitLegacy.add(intent);
        }
      }
    }
  }
  if (primary) return compose(primary, contributions);
  if (contributions.length) return compose(contributions[0], contributions.slice(1));
  return answerBilingual(view, question, language) || legacyFallback(view, question, language, context);
}

function orchestrate(view, question, language, context) {
  const followUp = followUpFor(question);
  if (followUp) {
    const last = context.lastReply;
    if (context.assignmentTutor && (!last || last.result.intents.includes('assignment_tutoring'))) {
      const tutoring = courseAssistant(question, language, context, followUp);
      if (tutoring) return tutoring;
    }
    return explainFollowUp(view, question, followUp, language, context, routeQuestion);
  }
  const result = routeQuestion(view, question, language, context);
  if (!result.intents.includes('gpa') || !view?.student?.academicRecord) return result;
  const lookups = questionClauses(question).map(normalize).filter(clause => gpaGoal(clause) === 'record');
  if (lookups.length !== 1) return result;
  const scope = gpaScope(lookups[0]) ?? 'overall';
  const field = { overall: 'currentCgpa', level: 'levelCgpa', semester: 'semesterGpa' }[scope];
  const value = view.progress?.[field];
  if (Number.isFinite(value) && result.answer.includes(value.toFixed(2))) {
    context.gpaRecord = { scope, value };
  }
  return result;
}

module.exports = { orchestrate };
