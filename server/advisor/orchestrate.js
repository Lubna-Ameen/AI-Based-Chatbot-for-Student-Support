const { answerBilingual, normalize, privateRecordRequest, topicMatches, gpaGoal } = require('./bilingual');
const { studySupport, documentQuestion, gpaScope } = require('./studySupport');
const { respond } = require('./respond');
const { recognize, tokens } = require('./nlp');
const { isRemainingCourseQuestion } = require('./remainingCourses');

// These describe existing handler coverage, so a planning answer does not also
// trigger a GPA lookup, or a retake plan a second copy of the retake regulation.
const coveredTopics = {
  gpa_planning: ['gpa', 'credits'],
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

function questionClauses(question) {
  // Keep decimal values and coordinated subjects intact. Split independent
  // sentences and coordinated requests, not every occurrence of "and".
  return question.split(/(?<=[?؟!؛;\n]|\.(?!\d))\s*|\s+(?:and|also)\s+(?=(?:what|how|which|can|could|do|is|show|tell)\s)|[،,]?\s+و(?=(?:هل|كيف|كم|ما هي|ما هو)\s)/iu)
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

function routeQuestion(view, question, language, context) {
  const text = normalize(question);
  if (privateRecordRequest.test(text)) {
    delete context.studySupport;
    return answerBilingual(view, question, language);
  }
  const coaching = studySupport(view, question, language, context);
  // Document retrieval remains scoped to the session and the attached content.
  if (documentQuestion.test(text)) return answerBilingual(view, question, language) || respond(view, question, context);

  const clauses = questionClauses(question);
  const primary = coaching || (clauses.length === 1 ? answerBilingual(view, question, language) : null);
  const contributions = [];
  const covered = new Set(primary?.intents.flatMap(intent => [intent, ...(coveredTopics[intent] || [])]));
  const explicitLegacy = new Set(covered);
  if (clauses.length > 1 || coaching) {
    for (const clause of clauses) {
      const supplementalQuestion = covered.has('gpa_planning') ? withoutGraduationTiming(clause) : clause;
      const result = language === 'en' && isRemainingCourseQuestion(clause)
        ? respond(view, clause, { ...context })
        : answerBilingual(view, supplementalQuestion, language, { exclude: covered, supplemental: true });
      if (result) {
        contributions.push(result);
        for (const intent of result.intents) explicitLegacy.add(intent);
      } else if (clauses.length > 1 && language === 'en') {
        // Use only the legacy advisor's explicit assessment/support decisions here.
        // Lexical likelihood alone is insufficient when another concern already has evidence.
        const signal = recognize(clause);
        const intent = signal.evidence.find(item => item.rule && ['assessment', 'support'].includes(item.intent))?.intent;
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
