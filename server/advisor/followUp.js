const { normalize, requestedLanguage } = require('./bilingual');
const { actions, conceptFor, teaching } = require('./assignmentTutor');

function followUpFor(question) {
  const text = normalize(question).trim().replace(/^["'“‘«]+|["'”’»]+$/gu, '').trim().replace(/[.!؟?]+$/u, '').trim();
  if (actions.next.test(text)) return 'next';
  if (/^(?:please )?(?:give|show) me (?:an? |another )?example(?: of (?:this|that|it))?$|^(?:(?:عطني|اعطني|اعطيني|ورني|هات|ممكن) )?مثال(?: (?:علي|عن|لهذا) ?(?:هذا|ذلك)?)?$/iu.test(text)) return 'example';
  if (/^(?:please )?(?:(?:explain|say|put) (?:this|that|it) (?:more )?simply|simplify (?:this|that|it)|explain (?:in )?(?:simpler|simple) (?:terms|words))$|^(?:اشرح|وضح|فهمني)(?: (?:هذا|هذي|هالشي|ها))? (?:بطريق[هة] ابسط|بشكل ابسط|ببساط[هة])$/iu.test(text)) return 'simple';
  if (/^(?:what does (?:this|that|it) mean|(?:(?:please|now) )?(?:explain|clarify|repeat)(?: (?:this(?: step)?|that|it|the current step))?(?: (?:again|more|further))?)$|^(?:وش|ويش|ايش|ما|ماذا) (?:يعني|معني|يقصد)(?: (?:هذا|هذي|ذلك))?$|^(?:وضح اكثر|وضحها اكثر|اشرح(?: هذا| هذي| ذلك|ها| اكثر)?|اعد الشرح)$/iu.test(text)) return 'explain';
  const language = requestedLanguage(text);
  if (language) {
    const rest = text.replace(/\s+(?:in (?:arabic|english)|ب(?:اللغ[هة]\s+)?(?:العربي[هة]?|الانجليزي[هة]?|الانكليزي[هة]?))(?:[,،]?\s+(?:please|لو سمحت))?$/iu, '');
    if (rest !== text) return followUpFor(rest) || (/^(?:now |please )?(?:explain|say|repeat|translate|respond|reply|answer|switch)(?: (?:this(?: step)?|that|it|the current step|again))?$|^(?:اشرح(?: هذا| هذي| ذلك|ها)?|وضح(?: هذا|ها)?|فهمني|جاوب|رد|ترجم(?: هذا|ها)?|اعد الشرح)$/iu.test(rest)
      ? 'explain' : null);
    if (/^(?:(?:in )?(?:arabic|english)|(?:ب(?:اللغ[هة]\s+)?)?(?:العربي[هة]?|الانجليزي[هة]?|الانكليزي[هة]?))(?:[,،]?\s+(?:please|لو سمحت))?$|^switch to (?:arabic|english)$/iu.test(text)) return 'explain';
  }
  return null;
}

// Documents are immutable after extraction. The replay gets the original
// planning state with fresh copies of mutable fields and leaves live state alone.
function snapshot(context) {
  const { lastReply, pendingDocuments, document, courseDocuments, ...state } = context;
  return { ...structuredClone(state), document, courseDocuments: courseDocuments && { ...courseDocuments } };
}

function rememberReply(context, question, language, preference, result, before) {
  if (!result.intents.length || result.intents.includes('support') || !result.answer ||
      result.needsSupport && !result.intents.some(intent => ['document', 'study_scheduling', 'gpa_planning'].includes(intent))) {
    delete context.lastReply;
    return;
  }
  context.lastReply = { question, originLanguage: language, language, preference,
    result: { answer: result.answer, intents: result.intents, citations: result.citations }, before };
}

function clarify(language, kind) {
  if (kind === 'next') return { answer: language === 'ar' ? 'ما الخطوة أو الموضوع الذي تريد متابعته؟'
    : 'Which step or topic would you like to continue?', intents: [], needsSupport: false };
  return { answer: language === 'ar' ? 'أي نقطة تريد أن أشرحها؟ أرسل السؤال أو المقطع المقصود.'
    : 'Which part would you like me to explain? Share the question or passage you mean.', intents: [], needsSupport: false };
}

function explainFollowUp(view, question, kind, language, context, route) {
  const last = context.lastReply;
  const ar = language === 'ar';
  if (!last) {
    if (kind !== 'next') {
      const { assignment, outline } = context.courseDocuments || {};
      const documentQuestion = assignment && !outline && !context.document ? 'Summarize the Assignment Brief'
        : outline && !assignment && !context.document ? 'Summarize the Course Outline'
          : context.document && !assignment && !outline ? 'Summarize the uploaded PDF' : null;
      if (documentQuestion) {
        const result = route(view, documentQuestion, language, snapshot(context));
        if (result.intents.includes('document') && !result.needsSupport) return result;
      }
    }
    return clarify(language, kind);
  }
  const replay = language === last.originLanguage ? last.result : route(view, last.question, language, snapshot(last.before));
  if (!replay.intents.some(intent => last.result.intents.includes(intent)) || !replay.answer) return clarify(language);
  const intent = last.result.intents;
  const topic = conceptFor(last.question) || (intent.includes('document') ? conceptFor(replay.answer) : null);
  let answer = replay.answer;
  if (kind === 'example') {
    if (intent.includes('gpa')) answer = ar
      ? 'مثال افتراضي: إذا حصلت على 4 نقاط في مقرر من 3 ساعات و3 نقاط في مقرر من ساعتين، فالمعدل هو (4 × 3 + 3 × 2) ÷ 5 = 3.60.'
      : 'Example: A 3-credit course worth 4 grade points and a 2-credit course worth 3 give a GPA of (4 × 3 + 3 × 2) ÷ 5 = 3.60.';
    else if (topic) answer = teaching[topic][ar ? 1 : 0];
    else answer = `${ar ? 'لنطبّق ذلك على أول بند عملي في الإجابة.' : 'Start by applying the first actionable item from the answer.'}\n\n${answer}`;
  }
  if (kind === 'simple' && intent.includes('gpa')) answer = ar
    ? 'الساعات تعطي كل مقرر وزنه في الحساب. اضرب نقاط كل مقرر في ساعاته، واجمع النتائج، ثم اقسمها على مجموع الساعات المحتسبة.'
    : 'Credits tell you how much each course counts. Multiply each course’s points by its credits, add those results, then divide by the total included credits.';
  return { answer, intents: replay.intents, citations: replay.citations, needsSupport: false };
}

module.exports = { followUpFor, snapshot, rememberReply, explainFollowUp };
