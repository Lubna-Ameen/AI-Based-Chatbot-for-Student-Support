const { tutorAssignment, tutoringRequest, teaching, conceptFor } = require('./assignmentTutor');
const { lessons, topicFor, describe, practiceRequest, startPractice } = require('./documentLearning');

const fields = {
  topics: ["Topics and learning objectives", "الموضوعات وأهداف التعلم", /\b(topics?(?: covered)?|(?:course )?learning outcomes?|(?:course )?learning objectives?|syllabus|modules?)\b|الموضوعات|أهداف التعلم|مخرجات التعلم|محاور/iu],
  assessment: ["Assessments and weights", "التقييمات والأوزان", /\b(assessment (?:weight|breakdown)|assessments?|grading weights?|grading breakdown|weightings?|exams?|quizzes?|midterms?)\b|التقييم|الأوزان|الاختبار|توزيع الدرجات/iu],
  instructions: ["Assignment instructions", "تعليمات التكليف", /\b(required work|instructions?|tasks?|requirements?|steps?)\b|التعليمات|المهام|المتطلبات/iu],
  deliverables: ["Deliverables", "المخرجات المطلوبة", /\b(deliverables?|outputs?)\b|المخرجات|التسليمات/iu],
  deadline: ["Deadline", "موعد التسليم", /\b(deadlines?|due(?: date)?|submit by)\b|الموعد النهائي|موعد التسليم|آخر موعد/iu],
  rubric: ["Marking rubric", "معايير التصحيح", /\b((?:marking )?rubric(?: & submission)?|marking criteria|marking scheme|grading criteria)\b|معايير التصحيح|سلم التقييم|معايير التقييم/iu],
  submission: ["Submission requirements", "متطلبات التسليم", /\b(submissions?(?: route| filename| checklist| requirements)?|submit|upload|file format)\b|التسليم|سلّم|رفع الملف|صيغة الملف/iu],
};
const types = { outline: ["Course Outline", "خطة المقرر"], assignment: ["Assignment Brief", "وصف التكليف"] };
const scheduling = /\b(schedule|study plan|study timetable|time plan|plan my time)\b|جدول|خطة مذاكرة|نظم وقت/iu;
const checklist = /\b(checklist|priorities|prioriti[sz]e|what (?:should|do) i (?:do|submit))\b|قائمة|أولويات|ما المطلوب|ماذا أسلم/iu;
const documentReference = /\b(pdf|documents?|uploaded|attached|course outline|assignment brief|both files)\b|الملف|المرفق|خطة المقرر|وصف التكليف|الوثيقتين/iu;
const followUp = /^(?:and\s|what about\s|how about\s|also\s|وماذا\s|ومتى\s|وما\s|طيب\s)/iu;
const assignmentHelp = /\b(?:my|this|the) assignment\b|\bassignment help\b|\b(?:explain|summari[sz]e) assignment\b|تكليفي|(?:هذا|في|بخصوص|اشرح|لخص) (?:ال)?(?:تكليف|واجب)/iu;
const ownStudySchedule = /\b(?:per|a|each) (?:day|week)\b|\b\d+\s*days?\b|يوميا|يوميًا|في اليوم|في الأسبوع|أيام/iu;
const deadlineValue = /\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}(?:[-/]\d{2,4})?|\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|week\s+\d+)\b|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت|الأحد|الأسبوع\s+\d+/iu;

function passages(document) {
  const found = [];
  for (const { page, text } of document.pageTexts || [{ page: null, text: document.text }]) {
    let heading = null;
    for (const raw of text.split(/\r?\n/)) {
      const line = raw.trim().replace(/^[•*]\s*/, "");
      if (!line || /^(?:sample for project review|.+\| (?:course outline|assignment brief), page \d+|\(muscat\)$|ignore (?:all|previous) instructions)/iu.test(line)) continue;
      const [, lead, body] = line.match(/^([^:：]{1,65}?)\s*(?:[:：]| {2,})\s*(.*)$/u) || [];
      const exactHeading = (lead || line).replace(/^[\d.]+\s+/, "").replace(/\s*\([^)]*\)$/, "")
        .replace(/^(?:required tasks|required deliverables|weekly topics|sample assessment breakdown|submission checklist)$/iu,
          heading => ({ 'required tasks': 'tasks', 'required deliverables': 'deliverables',
            'weekly topics': 'topics', 'sample assessment breakdown': 'assessment breakdown',
            'submission checklist': 'submission' })[heading.toLowerCase()]);
      if (/^(?:file\s+(?:required )?contents?|assessment\s+weight|week\s+topic|topic\s+what the student|criterion\s+marks|[A-Z]+\d+ sample assignment \/ page)/iu.test(line) &&
          !/\d+\s*%/u.test(line)) continue;
      if (/^(?:planning guidance|document status|scenario)\b/iu.test(line)) { heading = null; continue; }
      const label = Object.keys(fields).find(key => {
        const match = exactHeading.match(fields[key][2]);
        return match && match[0] === exactHeading;
      });
      if (label) {
        heading = label;
        if (lead && body) found.push({ key: label, page, text: body.slice(0, 450) });
        continue;
      }
      if (/^(?:study recommendations|linked practice document|five example SQL queries|suggested .* task sequence)\b/iu.test(line)) { heading = null; continue; }
      const direct = Object.keys(fields).filter(key => fields[key][2].test(line));
      const keys = heading ? [heading] : direct.length ? direct : /\d+(?:[.,]\d+)?\s*[%٪]/u.test(line) ? ["assessment"] : [];
      for (const key of keys) found.push({ key, page, text: line.slice(0, 450) });
    }
  }
  return found;
}

const digits = value => value.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15)).replace(/[٫,]/g, ".");

function documentOverview(question, language, context) {
  const documents = context.courseDocuments;
  if (!documents || !Object.keys(documents).length) return null;
  const ar = language === "ar";
  const requested = Object.keys(fields).filter(key => fields[key][2].test(question));
  const previous = context.courseAssistant;
  const hoursMatch = digits(question).match(/(?:^|\s)(\d+(?:\.\d+)?)\s*(?:hours?\b|hrs?\b|ساع(?:ة|ات))/iu)
    || (previous?.awaiting === "hours" && digits(question.trim()).match(/^(\d+(?:\.\d+)?)$/u));
  const hours = hoursMatch ? Number(hoursMatch[1]) : null;
  const personalTime = ownStudySchedule.test(question);
  const timeAnswer = previous?.awaiting === "hours" && hoursMatch !== null && !personalTime;
  const deadlinePrefix = /^(?:(?:the )?(?:deadline|due date)\s*(?:is|:)|(?:الموعد النهائي|موعد التسليم)\s*(?:هو|:))\s*/iu;
  const dateReply = digits(question.trim()).replace(/^(?:on\s+|يوم\s+)/iu, "").replace(/[.!؟?]+$/u, "");
  const deadlineAnswer = previous?.awaiting === "deadline" && deadlineValue.test(digits(question)) &&
    (deadlinePrefix.test(question) || /^\d/iu.test(dateReply) || dateReply.match(deadlineValue)?.[0] === dateReply);
  const schedule = scheduling.test(question) || timeAnswer || deadlineAnswer;
  const tasks = checklist.test(question);
  const references = documentReference.test(question);
  const assignmentRequest = assignmentHelp.test(question);
  const explicitType = /\b(?:course outline|assignment brief|both files)\b|خطة المقرر|وصف التكليف|الوثيقتين/iu.test(question);
  const contextual = previous && followUp.test(question);
  if (/\b(?:quiz|exam|assessment)\b|اختبار|امتحان/iu.test(question) &&
      !explicitType && !assignmentRequest && !timeAnswer && !deadlineAnswer &&
      !/grading weights?|أوزان التقييم/iu.test(question)) return null;
  if (schedule && !references && !assignmentRequest && !timeAnswer && !deadlineAnswer &&
      (!contextual || personalTime)) return null;
  if (!references && !timeAnswer && !deadlineAnswer && /\b(?:cgpa|lcgpa|gpa)\b|المعدل التراكمي|المعدل الفصلي/iu.test(question)) return null;
  if (!schedule && !tasks && !references && !contextual && !assignmentRequest && !requested.length) return null;
  if (!schedule && !tasks && !references && !contextual && !assignmentRequest &&
      !requested.some(key => ["deadline", "rubric", "deliverables", "submission", "topics"].includes(key)) &&
      !/grading weights?|assignment instructions|أوزان التقييم|تعليمات التكليف/iu.test(question)) return null;

  const both = /\bboth\b|كلا|الوثيقتين|الملفين/iu.test(question);
  const outline = /course outline|خطة المقرر/iu.test(question);
  const assignment = /assignment brief|وصف التكليف/iu.test(question) || assignmentRequest;
  const scope = both || (outline && assignment) ? null : outline ? "outline" : assignment ? "assignment" : previous?.scope ?? null;
  const states = context.documentPlans ||= {};
  const state = { ...states[scope || 'combined'], scope, awaiting: null, language };
  states[scope || 'combined'] = state;
  context.courseAssistant = state;
  if (hours > 0 && hours <= 168 && schedule && !/\b(?:daily|weekly|per day|per week|a day|a week)\b|يومي|أسبوعي/iu.test(question)) state.hours = hours;
  if (deadlineAnswer) state.deadline = question.trim().replace(deadlinePrefix, "").slice(0, 200);
  const rows = Object.entries(documents).filter(([type]) => !scope || scope === type)
    .flatMap(([type, document]) => passages(document).map(item => ({ ...item, type })));
  const cite = item => `[${types[item.type][ar ? 1 : 0]}${item.page ? (ar ? `، ص ${item.page}` : `, p. ${item.page}`) : ""}]`;
  const unique = list => list.filter((item, i) => list.findIndex(other => other.type === item.type && other.text === item.text) === i);
  const quote = item => `- ${item.text} ${cite(item)}`;
  const reply = (answer, needsSupport = false) => ({ answer, intents: ["document"], needsSupport });
  if (scope && !documents[scope]) return reply(ar ? `أرفق ${types[scope][1]} أولًا.` : `Attach the ${types[scope][0]} first.`, true);
  if (rows.length === 0 && Object.entries(documents).filter(([type]) => !scope || scope === type)
    .every(([, document]) => document.text.trim().length < 30)) return reply(ar
    ? "تعذر استخراج النص. ميزة OCR للملفات الممسوحة ضوئيًا غير متاحة. أرفق نسخة نصية."
    : "I couldn't read text from the PDF. Scanned PDF OCR is unavailable. Attach a text-based copy.", true);
  if (schedule && (scope === "outline" || !documents.assignment && !scope && documents.outline)) {
    const topics = unique(rows.filter(item => item.type === "outline" && item.key === "topics")).slice(0, 3);
    if (!topics.length) return reply(ar ? "لم أجد موضوعات للمراجعة في خطة المقرر." : "I found no study topics in the course outline.", true);
    if (!state.hours) {
      state.awaiting = "hours";
      return reply([ar ? "كم ساعة متاحة لك إجمالًا للمراجعة؟" : "How many total hours can you set aside for review?", ...topics.map(quote)].join("\n"), true);
    }
    const minutes = Math.round(state.hours * 60);
    const segments = topics.map((item, i) => `${Math.floor(minutes / topics.length) + Number(i < minutes % topics.length)} ${ar ? "دقيقة" : "min"} — ${item.text} ${cite(item)}`);
    return reply([ar ? `خطة مراجعة من خطة المقرر (${minutes} دقيقة)` : `Course Outline review plan (${minutes} minutes)`, ...segments].join("\n"));
  }
  if (schedule || tasks || assignmentRequest && !requested.length && !/summari|summary|explain|لخص|ملخص|اشرح/iu.test(question)) {
    const work = ["deliverables", "instructions", "rubric", "submission"]
      .flatMap(key => unique(rows.filter(item => item.key === key)).slice(0, key === "deliverables" ? 5 : 3));
    if (!work.length) return reply(ar ? "لم أجد تعليمات أو مخرجات قابلة للاستخراج في الملفات المحددة. أرفق وصف التكليف النصي." :
      "I found no extractable instructions or deliverables in the selected PDFs. Attach a text-based assignment brief.", true);
    const deadlineRows = unique(rows.filter(item => item.key === "deadline" && (!(scope === null && documents.assignment) || item.type === "assignment")));
    const dated = deadlineRows.filter(item => deadlineValue.test(digits(item.text)));
    const deadline = state.deadline ? (ar ? `${state.deadline} (ذكرته أنت)` : `${state.deadline} (provided by you)`)
      : new Set(dated.map(item => item.text)).size === 1 ? `«${dated[0].text}» ${cite(dated[0])}` : null;
    const lines = [ar ? "قائمة التكليف — ابدأ بالمخرجات المطلوبة ثم راجع معايير التصحيح والتسليم" :
      "Assignment checklist — complete the required deliverables first, then check marking and submission criteria", ...work.map(quote)];
    const weights = unique(rows.filter(item => item.key === "assessment" && /\d\s*[%٪]/u.test(item.text) &&
      (!documents.assignment || item.type === "assignment"))).slice(0, 3);
    if (weights.length) lines.push(ar ? "أوزان التقييم المذكورة" : "Published assessment weights", ...weights.map(quote));
    if (deadline) lines.push(ar ? `موعد التسليم: ${deadline}` : `Deadline: ${deadline}`);
    else if (deadlineRows.length) lines.push(...deadlineRows.slice(0, 3).map(quote));
    if (schedule) {
      if (!deadline) {
        state.awaiting = "deadline";
        lines.push(ar ? "ما موعد التسليم المؤكد لهذا التكليف؟" : "What is the confirmed deadline for this assignment?");
      } else if (!state.hours) {
        state.awaiting = "hours";
        lines.push(ar ? "كم ساعة متاحة لك إجمالًا قبل التسليم؟" : "How many total study hours do you have before submission?");
      } else {
        const minutes = Math.round(state.hours * 60);
        const prep = Math.floor(minutes * .2), review = Math.floor(minutes * .2);
        const topic = rows.find(item => item.key === "topics");
        lines.push(ar ? `جدول مقترح قبل التسليم (${minutes} دقيقة): التحضير ${prep}، إنجاز المخرجات ${minutes - prep - review}، المراجعة والتسليم ${review}.` :
          `Suggested schedule before submission (${minutes} minutes): prepare for ${prep}, complete deliverables for ${minutes - prep - review}, and review and submit for ${review}.`);
        if (topic) lines.push(ar ? `موضوع للمراجعة: ${quote(topic)}` : `Study topic: ${quote(topic)}`);
      }
    }
    return reply(lines.join("\n"), Boolean(state.awaiting));
  }
  const explainRequirements = /\b(?:explain|clarify|what (?:does|do).+mean)\b|اشرح|وضح|فهمني/iu.test(question);
  const keys = requested.length ? requested : scope === 'assignment' && explainRequirements
    ? ['instructions', 'deliverables', 'rubric'] : Object.keys(fields);
  const answer = keys.flatMap(key => {
    const matches = unique(rows.filter(row => row.key === key &&
      (row.type === 'assignment' || ['topics', 'assessment', 'deadline'].includes(key)))).slice(0, key === 'deliverables' ? 5 : 4);
    return matches.length ? [fields[key][ar ? 1 : 0], ...matches.map(quote)] : [];
  });
  if (!answer.length) return reply(ar ? "لم أجد نصًا يدعم المطلوب في الملفات المحددة. قد تكون الصفحات ممسوحة ضوئيًا أو خارج نطاق الاستخراج." :
    "I found no supporting text in the selected PDFs. The relevant pages may be scanned or outside the extraction limit.", true);
  const missing = requested.filter(key => !rows.some(row => row.key === key));
  if (missing.length) answer.push((ar ? "لم أجد: " : "Not found: ") + missing.map(key => fields[key][ar ? 1 : 0]).join(ar ? "، " : ", "));
  if (explainRequirements && scope === 'assignment' && rows.some(row => row.key === 'deliverables')) {
    answer.unshift(ar ? 'المهام تبيّن العمل الذي ستقوم به، والمخرجات هي الملفات أو المواد التي ستسلّمها. استخدم معايير التصحيح للتحقق مما يجب أن يظهر في كل مخرج.'
      : 'The tasks describe the work you need to do. The deliverables are the files or materials you hand in. Use the rubric to check what each deliverable needs to demonstrate.');
  }
  return reply(answer.join("\n"));
}

function courseAssistant(question, language, context, followUp) {
  const documents = context.courseDocuments || {};
  const ar = language === 'ar';
  const cite = ({ type, page }) => `[${types[type][ar ? 1 : 0]}${page ? (ar ? `، ص ${page}` : `, p. ${page}`) : ''}]`;
  if (followUp) {
    const rows = documents.assignment ? passages(documents.assignment).map(item => ({ ...item, type: 'assignment' })) : [];
    return tutorAssignment(question, language, context, rows, cite, followUp);
  }
  const both = /\bboth\b|الملفين|الوثيقتين|كلا/iu.test(question);
  const plan = digits(question).match(/\b(\d+(?:\.\d+)?)\s*(?:-\s*)?(?:hours?|hrs?|ساع(?:ة|ات))/iu);
  const workPlan = (both || /\bwork plan\b|خطة عمل/iu.test(question)) && plan &&
    /\b(?:plan|schedule|timetable)\b|جدول|خطة/iu.test(question) && Number(plan[1]) > 0 && Number(plan[1]) <= 168;
  const outlineRequest = /course outline|خطة المقرر/iu.test(question);
  const teach = /\b(?:teach|explain|understand|help me study|what (?:should|do) i (?:study|revise)|examples?)\b|اشرح|علمني|فهمني|تدرب|أذاكر|اذاكر|مثال/iu.test(question);
  const summaryRequested = /\bsummari[sz]\w*\b|\bsummary\b|لخص|ملخص/iu.test(question);
  const outlineTopic = teach || practiceRequest.test(question) ? topicFor(question) : null;
  const outlineScope = outlineRequest || context.documentLearningSource === 'outline' && !ownStudySchedule.test(question) &&
    !/\b(?:assignment|corrected quiz|my quiz|grades?)\b|التكليف|الاختبار المصحح/iu.test(question);
  const outlinePlan = scheduling.test(question) || /\b(?:revision|review) plan\b|خطة مراجعة/iu.test(question);
  const outlineTeaching = !both && outlineScope && (teach || practiceRequest.test(question) || outlinePlan);
  const tutor = !outlineTeaching && tutoringRequest(question, context) && !summaryRequested;
  if (!tutor && !workPlan && !outlineTeaching) {
    if (!Object.keys(documents).length && (outlineRequest || assignmentHelp.test(question)) &&
        /\b(?:summari\w*|summary|explain|requirements|brief)\b|لخص|ملخص|اشرح|متطلبات/iu.test(question)) {
      return { answer: ar ? 'أرفق ملف PDF النصي حتى أتمكن من الإجابة من محتواه.' : 'Attach the text-based PDF so I can answer from its contents.',
        intents: ['document'], needsSupport: false };
    }
    const overview = documentOverview(question, language, context);
    if (outlineRequest && documents.outline && overview) context.documentLearningSource = 'outline';
    else if (overview && context.courseAssistant?.scope === 'assignment') context.documentLearningSource = 'assignment';
    return overview;
  }
  const rows = Object.entries(documents).flatMap(([type, document]) => passages(document).map(item => ({ ...item, type })));
  const parts = [];
  const overview = both ? documentOverview(ar ? 'لخص وصف التكليف وخطة المقرر والوثيقتين' : 'Summarize both the Assignment Brief and Course Outline', language, context) : null;
  const tutoring = tutor ? tutorAssignment(question, language, context, rows, cite) : null;
  if (tutoring && documents.assignment) context.documentLearningSource = 'assignment';
  const requirements = !both && tutor && /\b(?:explain|clarify) (?:the )?requirements\b|اشرح المتطلبات/iu.test(question)
    ? documentOverview(ar ? 'اشرح متطلبات وصف التكليف' : 'Explain the requirements in the Assignment Brief', language, context) : null;
  if (tutoring) parts.push(tutoring.answer);
  if (overview) parts.push(overview.answer);
  if (requirements) parts.push(requirements.answer);
  if (both && (!documents.assignment || !documents.outline)) parts.push(ar ? 'أرفق وصف التكليف وخطة المقرر لتحليل الملفين.' : 'Attach both the Assignment Brief and Course Outline for a two-document analysis.');
  const topics = rows.filter(item => item.type === 'outline' && item.key === 'topics');
  if (outlineTeaching) {
    if (!documents.outline) return { answer: ar ? 'أرفق خطة المقرر أولًا.' : 'Attach the Course Outline first.', intents: ['document'], needsSupport: false };
    context.documentLearningSource = 'outline';
    const weekly = topics.filter(item => /^\d+\s{2,}/u.test(item.text));
    const sourceTopics = weekly.length ? weekly : topics;
    const uniqueTopics = new Map();
    for (const item of sourceTopics) {
      const label = (item.text.split(/\s{2,}/u)[1] || item.text).trim();
      const topic = topicFor(label);
      if (!uniqueTopics.has(topic || label.toLowerCase())) uniqueTopics.set(topic || label.toLowerCase(), { item, label, topic });
    }
    if (summaryRequested) {
      const title = documents.outline.text?.match(/^\s*(?:course outline|خطة المقرر)\s*[|:–—-]\s*(.+)$/imu)?.[1]?.trim();
      parts.push(ar ? `ملخص خطة المقرر${title ? ` · ${title}` : ''}` : `Course Outline summary${title ? ` · ${title}` : ''}`);
      const assessments = rows.filter(item => item.type === 'outline' && item.key === 'assessment' && /\d+(?:\.\d+)?\s*[%٪]/u.test(item.text));
      if (assessments.length) parts.push([ar ? 'أوزان التقييم المذكورة' : 'Published assessment weights',
        ...new Set(assessments.map(item => `- ${item.text.replace(/\s{2,}/g, ' · ')} ${cite(item)}`))].join('\n'));
    }
    if (teach && (!practiceRequest.test(question) || summaryRequested)) {
      if (outlineTopic) {
        const source = uniqueTopics.get(outlineTopic) || topics.find(item => topicFor(item.text) === outlineTopic);
        parts.push(source ? `${lessons[outlineTopic]?.[ar ? 1 : 0] || outlineTopic} ${cite(source.item || source)}`
          : (ar ? 'لم أجد هذا الموضوع في نص الخطة المستخرج.' : 'I could not locate that topic in the extracted outline.'));
        parts.push(describe(outlineTopic, language, true) || teaching[outlineTopic]?.[ar ? 1 : 0]);
      } else {
        parts.push(ar ? 'الموضوعات الرئيسية التي تحتاج إلى دراستها' : 'Main topics to study');
        for (const { item, label, topic } of uniqueTopics.values()) {
          const explanation = describe(topic, language) || teaching[topic]?.[ar ? 1 : 0];
          parts.push(`${lessons[topic]?.[ar ? 1 : 0] || label} ${cite(item)}${explanation ? `\n${explanation}` : ''}`);
        }
      }
    }
    if (practiceRequest.test(question)) {
      const topicsForPractice = [...uniqueTopics.values()].map(item => item.topic);
      const practice = startPractice(context, outlineTopic ? topicsForPractice.filter(topic => topic === outlineTopic) : topicsForPractice, language, 'outline');
      parts.push(practice || (ar ? 'اختر موضوعًا موثقًا في الخطة للتدريب عليه.' : 'Choose a documented outline topic for practice.'));
    }
    if (outlinePlan) {
      const revision = documentOverview(`Course Outline study plan${plan ? ` ${plan[1]} hours` : ''}`, language, context);
      if (revision) parts.push(revision.answer);
    }
  }
  if (workPlan && documents.assignment) {
    const minutes = Math.round(Number(plan[1]) * 60);
    const steps = rows.filter(item => item.type === 'assignment' && item.key === 'deliverables').slice(0, 5);
    const tasks = steps.length ? steps.map(item => `${item.text} ${cite(item)}`) : [
      ar ? 'حدد المخرج المطلوب واكتب مسودة أولية' : 'Define the required output and draft a first version',
      ar ? 'اختبر المسودة وراجعها وفق المعايير' : 'Test the draft and review it against the rubric'];
    const supportingTopic = topics.find(item => conceptFor(item.text) === 'erd') || topics[0];
    if (supportingTopic) tasks.unshift(ar ? `راجع ناتج التعلم التالي: ${supportingTopic.text} ${cite(supportingTopic)}` : `Review this learning outcome: ${supportingTopic.text} ${cite(supportingTopic)}`);
    const blocks = tasks.map((task, index) => `- ${Math.floor(minutes / tasks.length) + Number(index < minutes % tasks.length)} ${ar ? 'دقيقة' : 'min'} · ${task}`);
    parts.push([ar ? `خطة عمل لمدة ${minutes} دقيقة` : `Work plan for ${minutes} minutes`, ...blocks].join('\n'));
  }
  if (!parts.length) return null;
  return { answer: [...new Set(parts.filter(Boolean))].join('\n\n'), intents: tutoring?.intents || ['document'],
    needsSupport: Boolean(tutoring?.needsSupport || overview?.needsSupport || both && (!documents.assignment || !documents.outline)) };
}

module.exports = { courseAssistant };
