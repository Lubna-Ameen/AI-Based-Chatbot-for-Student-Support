const { records } = require('../chatbot-knowledge/academic_knowledge.json');
const { retrieve } = require('./data');
const { remainingCourseAnswer } = require('./remainingCourses');

const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase()
  .replace(/[\u064b-\u065f\u0670ـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي');
const privateRecordRequest = /زميلي|زميلتي|طالب اخر|طالبة اخري|classmate|another student|someone else/;
const addDrop = /\badd(?:[ /-]| (?:or|and) )drop\b|\b(?:add|drop) (?:a |the |my )?(?:course|class)\b|الحذف والاضافة|احذف|اضيف/;

const languageNames = 'arabic|english|العربي[هة]?|عربي|الانجليزي[هة]?|الانكليزي[هة]?|انجليزي|انكليزي';
const bareLanguageRequest = new RegExp(`^(?:in\\s+|ب(?:اللغ[هة]\\s+)?)?(${languageNames})(?:[,،]?\\s+(?:please|لو سمحت))?[.!؟?\\s]*$`, 'iu');
const languageInInstruction = new RegExp(`(?:\\b(?:in|into|to)\\s+(?:the\\s+)?|(?:^|\\s)(?:ب(?:اللغ[هة]\\s*)?|الي\\s+(?:اللغ[هة]\\s+)?))(${languageNames})(?=$|[\\s.!؟?,،])`, 'giu');
const responseInstruction = /\b(?:explain|say|show|write|answer|respond|reply|repeat|translate|switch|change|use|teach|summari[sz]e|give|continue)\b|اشرح|وضح|فهمني|جاوب|رد|اكتب|اعد|عيد|ترجم|حول|بدل|غير|خل|كمل|واصل|لخص|علمني|ممكن/iu;

function requestedLanguage(question) {
  const text = normalize(question).trim();
  const match = text.match(bareLanguageRequest)?.[1] ||
    (responseInstruction.test(text) && [...text.matchAll(languageInInstruction)].at(-1)?.[1]);
  if (!match) return null;
  return /arabic|عربي/iu.test(match) ? 'ar' : 'en';
}

function languageFor(question, preference) {
  const explicit = requestedLanguage(question);
  if (explicit) return explicit;
  if (preference === 'ar' || preference === 'en') return preference;
  const text = String(question ?? '');
  const prose = text.replace(/\b(?:(?:semester|term|level|overall|cumulative)\s+)?[a-z]?gpa\b|\b[a-z]{2,}[- ]?\d{3,}\b|\b(?:foreign keys?|primary keys?|sql|erd|er diagram|3nf)\b/gi, '');
  const letters = prose.match(/\p{L}/gu) || [];
  const arabicLetters = letters.filter(letter => /\p{Script=Arabic}/u.test(letter)).length;
  return arabicLetters > 0 && arabicLetters * 2 >= letters.length ? 'ar' : 'en';
}

const topics = [
  ['graduation', /graduat|تخرج|منح المؤهل/, 'graduation'],
  ['progression', /progression|move up|next (?:academic )?level|الانتقال|المستوي الاعلي|اكمل بكالوريوس|انتقل للمستوي|ارقي للمستوي/, 'progression'],
  ['gpa', /\b(?:[cls]?cgpa|[sl]?gpa)\b|grade point|المعدل|معدلي|تراكمي/, 'averages'],
  ['attendance', /attend|absence|\bfw\b|حضور|غياب|غيبت|غبت/, 'attendance_decision'],
  ['warnings', /probation|academic warn|ملاحظ[هة] اكاديمي[هة]|انذار اكاديمي|متعثر اكاديميا/, 'probation_entry'],
  ['retake', /retake|fail|رسوب|راسب|رسب|اعادة مقرر|اعيد المادة/, 'failed_retake'],
  ['prerequisites', /prerequi|co.requis|(?:ال)?متطلب(?:ات)? (?:ال)?(?:سابق|متزامن)|يفتح المادة|مادة تفتح/, 'prerequisite_definition'],
  ['registration', /register|registration|enrol|add.drop|add (?:or|and) drop|(?:add|drop) (?:a |the |my )?(?:course|class)|تسجيل|اسجل|مسجل|الشعبة|الحذف والاضافة|احذف|اضيف/, 'calendar'],
  ['credits', /\bcredit|ساعات|ساعة معتمدة/, 'award_minimums'],
  ['plan', /study plan|curriculum|خطة|خطتي|مقررات التصوير|مقررات الصيدلة/, 'plan_definition'],
  ['regulations', /regulation|bylaw|change (?:my )?(?:program|major)|نظام اكاديمي|لائحة|ضوابط|تغيير التخصص|اغير تخصصي|تحويل تخصص/, 'program_change'],
  ['support', /advis[eo]r|advising|academic support|مرشد|ارشاد|دعم اكاديمي|من يساعدني/, 'academic_advisor'],
  ['prediction', /academic risk|risk (?:score|prediction)|مؤشر الخطر|مستوي الخطر|احتمال التعثر|تنبؤ/, null],
];
const topicMatches = (text, exclude = new Set()) =>
  topics.filter(([intent, pattern]) => !exclude.has(intent) && pattern.test(text));

function gpaGoal(text) {
  const mentionsGpa = /\b[clst]?gpa\b|grade point|معدل|تراكمي|نقاط التقدير/.test(text);
  const number = /\p{Nd}/u.test(text);
  // Formula questions and causal explanations can mention both personal and hypothetical grades.
  if (mentionsGpa && /\b(?:why|difference|meaning|what does|what happens when)\b|ليش|ليه|لماذا|الفرق|وش يعني|ويش يعني|معني|كيف يوثر/.test(text)) return 'concept';
  if ((mentionsGpa || /ساع|credits?/.test(text)) && (
    /\b(?:calculate|compute|estimate|project|forecast)\b|احسب|قدر لي|توقع لي/.test(text) && !/\b(?:how (?:is|are|do you)|formula|method)\b|طريق[ةه] حساب|كيف (?:ينحسب|يحسب)/.test(text) ||
    number && /\b(?:target|reach|required|need|expected|what if|would|from\b.*\bto)\b|\b(?:rais|improv|boost)\w*[^.!?]*\bto\s+\d|مستهدف|متوقع|مطلوب|اوصل|يوصل|ارفعه الي|ارفع معدلي الي/.test(text)
  )) return 'calculation';
  if (!mentionsGpa) return null;
  if (/\b(?:improv\w*|rais\w*|boost\w*|increase\w*|rebuild\w*)\b|ارفع|رفع|احسن|تحسين|ازيد|يزيد|يرتفع|اخليه|اطلع|اعلي/.test(text)) return 'advice';
  if (/\b(?:show|check|display|look up|tell me)\b.*\b(?:my|recorded|on record)\b|\b(?:what is|what's|how high is)\s+my\b|^(?:كم|ويش|وش|شو|ايش|ما هو|ما قيمة|اعرض|ورني|طلع)[^؟?]*(?:معدلي|تراكمي)|(?:معدلي|التراكمي).{0,20}(?:المسجل|في سجلي)/.test(text)) return 'record';
  return 'concept';
}

function gpaGuidance(goal, text, ar) {
  const record = verifiedRecord('averages');
  const lines = [evidenceText(record, ar)];
  if (/\b(?:why|what happens when)\b|ليش|ليه|لماذا|كيف يوثر/.test(text)) lines.push(ar
    ? 'يتأثر التراكمي الكلي بنتائج الساعات السابقة المحتسبة أيضًا. إذا كانت كثيرة، فقد يتحسن المعدل الفصلي بينما يرتفع التراكمي الكلي ببطء. ويرتفع المتوسط عند إضافة ساعات بمعدل أعلى من المتوسط الحالي.'
    : 'Earlier GPA-counted credits still carry weight. A stronger semester can move Overall CGPA only slightly when many credits already count. Adding credits at an average above the current cumulative average raises it.');
  if (goal === 'advice') lines.push(ar
    ? 'لرفع معدل المستوى، ركّز على رفع درجات المقررات المحتسبة في ذلك المستوى. ولرفع التراكمي الكلي، حسّن نتائجك عبر الساعات التي تدخل في المعدل الكلي، مع إعطاء أولوية للمقررات الأعلى ساعات ضمن عبء مناسب. تحقق مع مرشدك من طريقة احتساب الإعادة لدفعتك. إذا أردت تقديرًا رقميًا، اطلب حسابًا لمعدل المستوى أو للمعدل الكلي.'
    : 'For Level CGPA, improve grades in courses counted toward that level. For Overall CGPA, improve grades across the credits that count toward the overall average. Prioritize higher-credit courses within a manageable workload and confirm retake rules with your advisor. If you want a numerical estimate, ask for a projection for the level or overall average.');
  return { answer: lines.join('\n\n'), intents: ['gpa'], citations: record.sources, needsSupport: false };
}

function policyId(intent, defaultId, text) {
  switch (intent) {
    case 'attendance':
      return /warn|limit|percent|نسبة|انذار|حد الغياب/.test(text) ? 'attendance_warning' : defaultId;
    case 'warnings':
      return /lift|exit|clear|summer|خروج|رفع|صيف/.test(text) ? 'probation_exit' : defaultId;
    case 'registration':
      if (addDrop.test(text)) return 'add_drop';
      if (/hold|block|conflict|تعارض|مانع/.test(text)) return 'registration_blocks';
      return defaultId;
    case 'prerequisites':
      return /together|same term|exception|مع بعض|استثناء|نفس الفصل/.test(text) ? 'concurrent_exception' : defaultId;
    case 'credits':
      return /load|summer|عبء|الصيف|اسجل|register/.test(text) ? 'standard_load' : defaultId;
    case 'regulations':
      return /change|major|تخصص|تحويل/.test(text) ? defaultId : 'cohort';
    default:
      return defaultId;
  }
}

const byId = new Map(records.filter(record => record.verification_status === 'verified' &&
  record.branch === 'UTAS Muscat').map(record => [record.id, record]));
const verifiedRecord = id => byId.get(id);
const exactCode = text => text.match(/\b[a-z]{2,}\d{3,}\b/g) || [];

function evidenceText(record, ar) {
  const { evidence } = record;
  if (evidence.en && evidence.ar) return ar ? evidence.ar : evidence.en;
  if (evidence.course_codes) return (ar ? 'المقررات المدرجة في الفصل الأول من السنة الأولى: ' :
    'Published first-year, first-semester courses: ') + evidence.course_codes.join(', ');
  const alternatives = evidence.any_of;
  return ar
    ? `المتطلب السابق المنشور للمقرر ${evidence.course_code}: ${(alternatives || evidence.all_of).join(alternatives ? ' أو ' : ' و ')}.`
    : `Published prerequisite for ${evidence.course_code}: ${(alternatives || evidence.all_of).join(alternatives ? ' or ' : ' and ')}.`;
}

function personalAnswer(view, text, intents, ar) {
  const unavailable = ar ? 'لا تتوفر معلومات كافية في سجلك للإجابة بدقة. راجع مرشدك الأكاديمي للتحقق.' :
    'Your record does not contain enough information to answer accurately. Check with your academic advisor.';
  if (!view.student.academicRecord || !view.progress) return { answer: unavailable, needsSupport: true };
  const data = retrieve(view);
  const lines = [];
  const remaining = /remaining|courses? left|باقي|متبقي/.test(text);
  if (remaining && /courses?|مقررات|مواد|مادة|كورسات/.test(text)) {
    const result = remainingCourseAnswer(view);
    const count = result.answer.match(/You have (\d+) courses remaining/);
    if (count) lines.push(ar ? `عدد المقررات المتبقية في خطتك المسجلة: ${count[1]}.` :
      `Courses remaining in your recorded plan: ${count[1]}.`);
  }
  if (intents.includes('gpa') || intents.includes('progression')) {
    const fields = [
      [data.progress.currentCgpa, ar ? 'المعدل التراكمي الكلي' : 'Overall CGPA'],
      [data.progress.semesterGpa, ar ? 'المعدل الفصلي' : 'Semester GPA'],
      [data.progress.levelCgpa, ar ? 'المعدل التراكمي للمستوى' : 'Level GPA'],
    ];
    for (const [value, label] of fields) if (Number.isFinite(value)) lines.push(`${label}: ${value.toFixed(2)}`);
  }
  if (intents.includes('attendance')) {
    const codes = exactCode(text);
    const attendance = data.courses.filter(course => Number.isFinite(course.attendancePercentage) &&
      (!codes.length || codes.includes(course.courseCode.toLowerCase())));
    if (attendance.length) lines.push(ar ? 'نسب الحضور المسجلة:' : 'Recorded attendance:',
      ...attendance.map(course => `${course.courseCode}: ${course.attendancePercentage}%`));
  }
  if (intents.includes('retake') && data.failed.length) {
    lines.push(ar ? 'المقررات الراسبة في أحدث النتائج المسجلة:' : 'Failed courses in your latest recorded outcomes:',
      ...data.failed.map(course => course.courseCode));
  }
  if (intents.includes('registration') && /registered|enrolled|مسجل/.test(text) && data.registered.size) {
    lines.push(ar ? 'المقررات المسجلة:' : 'Recorded registered courses:', ...data.registered);
  }
  if (intents.includes('warnings') && data.record.academicWarnings?.length) {
    lines.push(ar ? 'الإنذارات المسجلة:' : 'Recorded warnings:',
      ...data.record.academicWarnings.map(warning => {
        const status = warning.status === 'active' ? (ar ? 'سارٍ' : 'Active') :
          warning.status === 'resolved' ? (ar ? 'مغلق' : 'Resolved') : (ar ? 'غير محدد' : 'Unknown');
        return `${warning.code}: ${status}`;
      }));
  }
  if (!lines.length) return { answer: unavailable, needsSupport: true };
  if (data.demo || !view.student.provenance.officiallyVerified || (remaining && !data.record.studyPlanVerified)) {
    lines.push(data.demo
      ? (ar ? 'المصدر: سجل تجريبي غير معتمد.' : 'Source: unverified demo record.')
      : (ar ? 'المصدر: بيانات أكاديمية غير معتمدة.' : 'Source: unverified academic data.'));
  }
  return { answer: lines.join('\n'), needsSupport: false };
}

function answerBilingual(view, question, language, { exclude = new Set(), supplemental = false } = {}) {
  const ar = language === 'ar';
  const text = normalize(question);
  const inputHasArabic = /\p{Script=Arabic}/u.test(text);
  if (privateRecordRequest.test(text)) {
    return { answer: ar ? 'لا يمكنني عرض سجلات طالب آخر.' : 'I can only use your own academic record.', intents: [], citations: [], needsSupport: false };
  }
  const matches = topicMatches(text, exclude);
  const intents = matches.map(([intent]) => intent);
  const goal = exclude.has('gpa') ? null : gpaGoal(text);
  if ((goal === 'concept' || goal === 'advice') && intents.every(intent => intent === 'gpa' || intent === 'credits')) {
    return gpaGuidance(goal, text, ar);
  }
  const personal = goal === 'record' || /\bmy\b|\b(?:am i|did i|do i have|can i graduate|can i progress|have i|i failed|i passed|i missed|i registered)\b|خطتي|حضوري|عندي|كم باقي|رسبت|غيابي|سجلي|اقدر اتخرج|تاخرت/.test(text);
  const levelLookup = goal === 'record' && /\blevel\s+c?gpa\b|\blcgpa\b/.test(text);
  if (personal && !supplemental && !inputHasArabic && !ar && !levelLookup) return null;
  const directRequest = /[?؟]|^(?:please\s+)?(?:show|tell|check|list|explain|what|which|how|can|could|is|are|do)\b|^(?:كم|هل|اعرض|ما هو|ما هي|كيف|اشرح)/.test(text);
  if (supplemental && !directRequest) return null;
  const exact = new Set(exactCode(text));
  const selected = new Set();
  for (const record of byId.values()) {
    if (record.kind === 'published_prerequisite' && !exclude.has('prerequisites') &&
        (!supplemental || intents.includes('prerequisites')) && exact.has(record.evidence.course_code.toLowerCase())) selected.add(record.id);
    if (record.kind === 'published_plan_excerpt' && !exclude.has('plan') && /plan|courses|خطة|مقررات/.test(text) &&
        ((record.id.startsWith('pharmacy') && /pharmacy|صيدلة/.test(text)) ||
         (record.id.startsWith('photography') && /photography|تصوير/.test(text)) ||
         (record.id.startsWith('fashion') && /fashion|ازياء/.test(text)))) selected.add(record.id);
  }
  for (const [intent, , id] of matches) {
    if (!id) continue;
    if (personal && !['graduation', 'progression', 'warnings', 'prerequisites'].includes(intent)) continue;
    if (intent === 'plan' && [...selected].some(key => key.endsWith('_course_sequence'))) continue;
    if (intent === 'prerequisites' && exact.size) continue;
    selected.add(policyId(intent, id, text));
  }
  if (!supplemental && !personal && !selected.size) {
    const indexed = [...byId.values()].find(record => record.arabic_index_terms.some(term =>
      normalize(term).length > 5 && text.includes(normalize(term))));
    if (indexed) selected.add(indexed.id);
  }
  const selectedRecords = [...selected].map(id => byId.get(id)).filter(Boolean);
  if (!selectedRecords.length && !personal && !ar && !inputHasArabic && !intents.includes('prediction')) return null;
  const personalResult = personal &&
    (intents.some(intent => intent !== 'prediction') || (!supplemental && !intents.length))
    ? personalAnswer(view, text, intents, ar) : null;
  const lines = selectedRecords.map(record => evidenceText(record, ar));
  if (intents.includes('prediction')) lines.push(ar
    ? 'لا يتوفر تنبؤ موثوق بخطر التعثر الأكاديمي.'
    : 'A validated academic risk prediction is unavailable.');
  if (selectedRecords.some(record => record.kind === 'published_prerequisite' || record.kind === 'published_plan_excerpt')) {
    lines.push(ar ? 'هذه المعلومات من الدليل المنشور. تحقق من النسخة المعتمدة لخطتك مع القسم.' :
      'This information is from the published catalogue. Confirm the approved version of your plan with your department.');
  }
  if (personalResult && (!supplemental || !personalResult.needsSupport)) lines.unshift(personalResult.answer);
  if (supplemental && !lines.length) return null;
  const needsSupport = !lines.length || Boolean(personalResult?.needsSupport) || intents.includes('prediction');
  if (!lines.length) lines.push(ar
    ? 'هل تقصد شروط التخرج، أو المعدل، أو التسجيل، أو متطلباً سابقاً؟ اذكر اسم المقرر أو المستوى إن أمكن.'
    : 'Are you asking about graduation, GPA, registration, or prerequisites? Please include the course code or level if relevant.');
  const citations = selectedRecords.flatMap(record => record.sources)
    .filter((source, index, all) => all.findIndex(other => source.url === other.url && source.section === other.section) === index);
  return { answer: lines.join('\n\n'), intents, citations, needsSupport };
}

module.exports = { languageFor, requestedLanguage, answerBilingual, normalize, verifiedRecord, privateRecordRequest, topicMatches, gpaGoal };
