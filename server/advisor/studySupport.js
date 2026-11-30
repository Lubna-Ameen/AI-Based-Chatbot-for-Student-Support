const { normalize, verifiedRecord, privateRecordRequest, gpaGoal } = require('./bilingual');
const { retrieve, code } = require('./data');
const { finite, projectGpa, remainingCredits } = require('./calculations');
const { remainingCourseAnswer } = require('./remainingCourses');
const { records } = require('../chatbot-knowledge/academic_knowledge.json');

const gpaCitations = records.find(record => record.id === 'averages').sources;
const documentQuestion = /\b(?:pdf|document|uploaded|attached)\b|ملف|المرفق/;
const levelGpa = /\b(?:level (?:c?gpa|grade point average)|lcgpa)\b|معدل(?:ي)? المستوى|التراكمي للمستوى/;
const overallGpa = /\b(?:overall (?:c?gpa|grade point average)|ocgpa)\b|معدل(?:ي)? الكلي|التراكمي الكلي/;
const semesterGpa = /\b(?:semester|term) (?:c?gpa|grade point average)\b|\bsgpa\b|معدل الفصل|المعدل الفصلي|معدلي الفصلي/;
const gpaReference = /\b(?:this|that|the displayed|the recorded)\s+(?:gpa|cgpa|average|value)\b|هذ[اى] المعدل|هالمعدل|المعدل اللي (?:ظهر|عرضته)|المعدل المسجل/;
const demoRecord = /\bdemo\s+(?:record|data|gpa)\b|السجل التجريبي|المعدل التجريبي/;
const affirmative = /^(?:نعم|ايوا|ايوه|yes|go ahead)[.!؟!\s]*$/;

function gpaScope(text) {
  const scopes = [['level', levelGpa], ['overall', overallGpa], ['semester', semesterGpa]]
    .filter(([, pattern]) => pattern.test(text));
  return scopes.length === 1 ? scopes[0][0] : null;
}

function distressAnswer(question, language) {
  const text = normalize(question);
  const ar = language === 'ar';
  const imminent = /\b(?:kill myself|end my life|hurt myself|harm myself|suicid\w*|want to die)\b|انتحار|انتحر|اقتل نفسي|ا[وؤ]?ذي نفسي|انهي حياتي|اريد اموت|ابي اموت|بموت نفسي/.test(text);
  const serious = /can't go on|cannot cope|can't cope|can't function|hopeless|panic attacks?|ما اقدر اتحمل|ما قادر اتحمل|مو قادر اتحمل|فقدت الامل|ما في امل|نوبات هلع/.test(text);
  if (!imminent && !serious) return null;
  const answer = imminent
    ? (ar
      ? 'يبدو أنك تمرّ بألم شديد. سلامتك أهم من الدراسة الآن. إذا كنت قد آذيت نفسك أو تخشى أن تفعل ذلك قريبًا، اتصل بخدمات الطوارئ المحلية الآن أو اطلب من شخص قريب مساعدتك في الوصول إلى أقرب قسم طوارئ. تواصل مع شخص تثق به واطلب منه أن يبقى معك. هل أنت في أمان الآن؟'
      : 'I’m sorry things feel this painful. Your safety comes first. If you’ve already hurt yourself or might act on these thoughts soon, call local emergency services now or ask someone nearby to help you reach the nearest emergency department. Tell someone you trust and ask them to stay with you. Are you safe right now?')
    : (ar
      ? 'يبدو أن ما تمرّ به مرهق جدًا. من المهم أن تتحدث اليوم مع شخص تثق به أو مع مختص نفسي أو خدمة الإرشاد الطلابي. إذا شعرت أنك غير آمن أو قد تؤذي نفسك، اتصل بخدمات الطوارئ المحلية فورًا. هل تستطيع التواصل مع شخص قريب الآن؟'
      : 'That sounds overwhelming. Please reach out today to someone you trust, student counselling, or a qualified mental health professional. If you feel unsafe or might hurt yourself, contact local emergency services immediately. Is there someone nearby you can reach out to now?');
  return { answer, intents: ['wellbeing'], needsSupport: true, citations: [] };
}

const gpaLabel = '(?:\\b[cs]?gpa\\b|grade point average|(?:ال)?معدل(?:ي)?(?: التراكمي)?|تراكمي)';
const arabicRaise = '(?:ارفع(?:ه)?|رفع|احسن(?:ه)?|تحسين|اوصل(?:ه)?|يرتفع|يزيد|يطلع|يوصل|بيصير|ابغاه|ابيه|اخليه)';
const failedCourseMention = /\b(?:failed|retake|repeat)\b|رسبت|رسوب|راسب|اعاد[ةه]|اعيد/;
const prerequisiteMention = /\b(?:prerequisites?|pre-requisites?|co-requisites?)\b|متطلب(?:ات)? (?:ال)?(?:سابق|متزامن)/;
const graduationConcern = /\b(?:my graduation|graduat(?:e|ion) (?:on time|late)|delay\w*[^.!?]{0,45}graduat)\b|تخرجي|اتاخر عن التخرج|يتاخر التخرج|تاخير التخرج/;
const gpaDecline = /\b(?:[cs]?gpa\b.{0,18}\b(?:drop\w*|fell|declin\w*)|(?:drop\w*|declin\w*) (?:in )?(?:my )?[cs]?gpa)\b|(?:معدلي|التراكمي).{0,12}(?:نزل|انخفض)|(?:نزل|انخفض).{0,12}(?:معدلي|التراكمي)/;
const routes = [
  ['study_scheduling', /study (?:schedule|timetable|routine|plan)|(?:schedule|plan) my (?:study|revision)|جدول.{0,12}(?:مذاكر|دراس|مراجع)|خط[ةه].{0,12}(?:مذاكر|مراجع)|قسم.{0,6}وقتي/],
  ['failed_course_recovery', /(?:recover|improve|plan|prepare|help).{0,32}(?:fail|retake)|(?:fail|retake).{0,35}(?:recover|prepare|again|what should|how can)|كيف.{0,25}(?:اعوض|اعدي|انجح|اعيد|اتعامل مع الرسوب)|رسبت.{0,25}(?:ويش اسوي|وش اسوي|كيف)/],
  ['study_wellbeing', /stress|overwhelm|anxious|burn(?:ed|t) out|burnout|متوتر|متوترة|توتر|ضغط الدراس|مضغوط|قلق|منهك|مرهق من الدراس/],
  ['exam_preparation', /(?:prepar|revis|study|strateg).{0,30}(?:exam|final|quiz)|(?:exam|final|quiz).{0,26}(?:prepar|revis|study)|(?:استعد|اذاكر|اراجع|المراجعة).{0,20}(?:امتحان|اختبار|فاينل)|(?:امتحان|اختبار).{0,18}(?:اذاكر|استعد)/],
  ['time_management', /time manage|manage my time|procrastinat|juggle|organize my time|انظم وقتي|ادير وقتي|ارتب وقتي|تسويف|اضيع وقتي|ما عندي وقت/],
  ['study_motivation', /motivat|can't get started|lost interest|no energy to study|دافع|تحفيز|حماس|مالي نفس اذاكر|ما فيني اذاكر|ما لي نفس اذاكر/],
  ['learning_strategies', /study (?:technique|method|strateg)|(?:cannot|can't|struggle to|hard to) (?:understand|focus|remember)|صعوبة.{0,14}(?:فهم|تركيز|حفظ)|ما افهم|ما اركز|انسي بسرعة|كيف اذاكر|طرق المذاكرة/],
  ['academic_risk_prevention', /(?:prevent|avoid|reduce).{0,24}(?:academic risk|probation|falling behind)|(?:اتجنب|امنع).{0,16}(?:تعثر|انذار|ملاحظ)|ما اريد اتعثر/],
  ['course_selection', /(?:recommend|suggest|prioriti[sz]e).{0,28}(?:courses?|modules?)|what courses should i (?:take|choose)|(?:ويش|وش|اي).{0,18}(?:اسجل|اخذ).{0,14}(?:الفصل|مواد|مقررات)?|تنصحني.{0,16}(?:اسجل|اخذ|مواد|مقررات)/],
  ['academic_goal_setting', /(?:set|plan|track).{0,20}(?:academic|study) goals?|study goals?|(?:احدد|احط|اضع).{0,16}(?:هدف|اهداف)|هدف دراسي/],
  ['academic_progress_guidance', /(?:review|guide|track|assess|check).{0,22}(?:my )?academic progress|تقدمي الدراسي|راجع وضعي الدراسي|كيف وضعي الدراسي|كيف اتابع تقدمي/],
  ['academic_performance_improvement', /(?:improv|boost|recover).{0,24}(?:academic performance|grades|marks|results)|(?:احسن|اطور|ارفع).{0,20}(?:ادائي|مستواي|درجاتي|نتائجي)/],
];

const advice = {
  study_wellbeing: [
    'That sounds stressful. Choose one urgent task and work on it for ten minutes, then take a short break. Tell your advisor which deadline or workload is causing the most pressure so you can discuss options. If stress keeps interfering with sleep or daily life, consider talking to a counsellor.',
    'واضح أن الضغط متعب. اختر مهمة عاجلة واحدة وابدأ بها لعشر دقائق ثم خذ استراحة قصيرة. أخبر مرشدك بالموعد أو العبء الذي يسبب أكبر ضغط حتى تناقشا الخيارات. إذا استمر تأثير الضغط على نومك أو حياتك اليومية، فكّر في التحدث مع مختص في الإرشاد.',
  ],
  exam_preparation: [
    'List the assessed topics and try a short timed set without notes. Mark errors by topic, review the weakest area, then solve a different question on it the next day. Leave a final session for a timed practice and review.',
    'دوّن موضوعات الاختبار وحل مجموعة قصيرة بوقت محدد ومن دون ملاحظات. صنّف أخطاءك حسب الموضوع، وراجع أضعف نقطة ثم حل سؤالًا مختلفًا عنها في اليوم التالي. خصص جلسة أخيرة لمحاكاة الاختبار ومراجعة الأخطاء.',
  ],
  time_management: [
    'Put fixed commitments in your calendar first. Pick up to three priorities for the week, reserve focused blocks before their deadlines, and leave a buffer. Start tasks you keep postponing with a ten-minute first step.',
    'ضع التزاماتك الثابتة في التقويم أولًا. اختر ثلاث أولويات كحد أقصى للأسبوع، واحجز جلسات تركيز قبل مواعيدها واترك وقتًا احتياطيًا. للمهمة التي تؤجلها، ابدأ بخطوة تستغرق عشر دقائق.',
  ],
  study_motivation: [
    'It can be hard to restart when you feel behind. Pick one small task you can finish today, such as reviewing one mistake or solving one exercise. Mark it complete and decide the next step before ending the session.',
    'الرجوع للمذاكرة قد يكون صعبًا لما تحس أنك متأخر. اختر مهمة صغيرة تقدر تنهيها اليوم، مثل مراجعة خطأ واحد أو حل تمرين واحد. سجّل إنجازها وحدد خطوتك التالية قبل نهاية الجلسة.',
  ],
  learning_strategies: [
    'Try recalling the idea without looking, explaining it in your own words, and solving a new example. Write down exactly where you get stuck and bring that step to your instructor. Revisit it a day later.',
    'جرّب تسترجع الفكرة من دون النظر للملاحظات، وتشرحها بكلماتك، ثم تحل مثالًا جديدًا. اكتب الخطوة اللي توقفت عندها واعرضها على مدرسك، وراجعها بعد يوم.',
  ],
  academic_goal_setting: [
    'Pick one result you can measure and give it a review date. Break it into two weekly actions you can control, such as completing practice sets and attending office hours. Review what worked at the end of each week.',
    'حدد نتيجة واحدة تقدر تقيسها واختر موعدًا لمراجعتها. قسّمها إلى خطوتين أسبوعيتين تحت سيطرتك، مثل حل تمارين تدريبية وحضور الساعات المكتبية. راجع تقدمك آخر كل أسبوع.',
  ],
  academic_performance_improvement: [
    'Review your last marked work and identify whether marks were lost to knowledge gaps, time pressure, or incomplete answers. Pick one cause to work on this week and compare your results on a similar task next week.',
    'راجع آخر عمل مصحح وحدد إن كانت الدرجات ضاعت بسبب فجوة في الفهم أو ضيق الوقت أو إجابة ناقصة. اختر سببًا واحدًا تعالجه هذا الأسبوع وقارن نتيجتك في مهمة مشابهة الأسبوع القادم.',
  ],
  failed_course_recovery: [
    'A failed course can be discouraging. Review the marked assessment with your instructor, keep an error log, and reserve two practice blocks each week for the skills that cost you marks. Ask your advisor which repeat options are available.',
    'الرسوب في مقرر ممكن يكون محبطًا. راجع التقييم المصحح مع مدرسك، وسجّل أخطاءك، وخصص جلستين أسبوعيًا للمهارات التي خسرت فيها درجات. اسأل مرشدك عن خيارات الإعادة المتاحة.',
  ],
  academic_risk_prevention: [
    'Review attendance, upcoming assessments, and unresolved course failures weekly. Pick one early action, such as meeting your instructor after the first missed assessment. These indicators help plan support and do not predict an official outcome.',
    'راجع الحضور والتقييمات القادمة والمقررات الراسبة أسبوعيًا. اختر خطوة مبكرة، مثل مقابلة مدرسك بعد أول تقييم فاتك. هذه المؤشرات تساعد في التخطيط للدعم ولا تتنبأ بنتيجة رسمية.',
  ],
  academic_progress_guidance: [
    'Use your latest results and approved plan to pick the next milestone. Confirm remaining requirements with your advisor before making changes to registration.',
    'استخدم أحدث نتائجك وخطتك المعتمدة لاختيار هدفك القادم. أكّد المتطلبات المتبقية مع مرشدك قبل تغيير التسجيل.',
  ],
  course_selection: [
    'Compare required courses and resolved prerequisites first, then check timetable, available sections and workload with your advisor before registering.',
    'ابدأ بمقارنة المقررات المطلوبة والمتطلبات السابقة المستوفاة، ثم راجع الجدول والشعب المتاحة والعبء مع مرشدك قبل التسجيل.',
  ],
};

function numericInput(text) {
  return text.replace(/[٠-٩۰-۹]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.includes(digit)
    ? digit.charCodeAt(0) - 0x660 : digit.charCodeAt(0) - 0x6f0)).replace(/٫/g, '.');
}

function numberAfter(text, label) {
  const value = text.match(new RegExp(`(?:${label})\\s*(?:is|of|هي|هو|[:=])?\\s*(-?\\d+(?:\\.\\d+)?)`));
  return value ? Number(value[1]) : undefined;
}

const gpaFields = {
  points: 'quality points|grade points|نقاط التقدير',
  countedCredits: '(?:gpa[- ]counted completed|completed gpa[- ]counted|gpa[- ]counted|counted|gpa) credits|(?:ال)?ساعات (?:(?:ال)?(?:منجز[هة]|مكتمل[هة]) )?(?:ال)?محتسب[هة](?: في المعدل)?',
  newCredits: '(?:new|remaining) (?:gpa[- ]counted )?credits|(?:ال)?ساعات (?:ال)?(?:جديد[هة]|متبقي[هة])',
  expectedGpa: 'expected (?:term )?gpa|المعدل المتوقع|معدل متوقع',
  // A revision names the new value before the comparison with the old value.
  targetGpa: '(?:target(?: (?:overall |level )?[cls]?gpa)?|goal|(?:ال)?معدل (?:ال)?مستهدف|(?:ال)?هدف(?:ي|نا)?)(?:\\s+(?:to|at|الي|ل))?',
};
const valueFirstCredits = {
  countedCredits: /(-?\d+(?:\.\d+)?)\s*(?:(?:completed )?(?:gpa[- ]counted|counted) credits\b|(?:completed )?credits (?:that )?count(?:ed)? (?:in|toward[s]?) (?:my |the )?(?:c?gpa)\b|ساع(?:ات|[هة]) (?:معتمد[هة] )?(?:(?:منجز[هة]|مكتمل[هة]) )?(?:محتسب[هة]|محسوب[هة]))/,
  newCredits: /(-?\d+(?:\.\d+)?)\s*(?:(?:new|remaining) (?:gpa[- ]counted )?credits\b|(?:gpa[- ]counted )?credits (?:left|remaining)\b|ساع(?:ات|[هة]) (?:معتمد[هة] )?(?:جديد[هة]|متبقي[هة]|باقي[هة]))/,
};
const remainingCreditLabel = '(?:و)?(?:باقي|متبقي)(?: لي)?(?=\\s+-?\\d+(?:\\.\\d+)?\\s*(?:ساع(?:ات|[هة])|(?:gpa[- ]counted )?credits\\b))';
const useStatedGpa = /^(?:use (?:my|the stated) (?:[cs]?gpa|value)|استخدم (?:معدلي|القيمة التي ذكرتها))(?:[\s.!؟?]|$)/;
const useRecordedGpa = /^(?:use (?:the |my )?(?:recorded|demo) (?:[cls]?gpa|value)|(?:استخدم|استعمل|اعتمد) (?:المعدل المسجل|قيمة السجل|المعدل التجريبي|معدل السجل التجريبي))(?:[\s.!؟?]|$)/;
const retakeScenario = /\b(?:retake|repeat)\b|اعاد[ةه]|اعيد/;
const newCoursesOnly = /\bnew courses only\b|مقررات جديد[هة] فقط/;
const arabicCurrent = '(?:الحالي|حاليا|حالي|الحين|حينها|هالحين|تو|توه|الان|هسه|المسجل)';
const arabicGpaScope = '(?:التراكمي(?: الكلي| للمستوى)?|الكلي|المستوى|للمستوى|العام)';
const currentGpaLabel = '(?:my |current )+(?:(?:overall|level|cumulative) )?\\b[cls]?gpa\\b(?:\\s+(?:is currently|currently|is now|now))?|\\b[cls]?gpa\\b (?:مالي|حالي|الحالي)|' +
  ['معدلي(?: ' + arabicGpaScope + ')?(?: ' + arabicCurrent + ')?',
    '(?:ال)?معدل(?: ' + arabicGpaScope + ')? ' + arabicCurrent,
    'تراكمي(?: ' + arabicGpaScope + ')?(?: ' + arabicCurrent + ')?',
    '\\bi have (?:an? )?(?=-?\\d+(?:\\.\\d+)?\\s+(?:cumulative )?[cs]?gpa\\b)',
  ].join('|');

function parseGpaInputs(text, explicitCurrent, awaitingCurrent) {
  const inputs = {};
  const current = explicitCurrent ??
    numberAfter(text, `${gpaLabel}\\s+from|من(?=\\s+-?\\d+(?:\\.\\d+)?\\s+(?:to|الي|ل))`);
  const bareGpa = awaitingCurrent && text.trim().match(/^(-?\d+(?:\.\d+)?)[.!؟?]?$/);
  if (current !== undefined || bareGpa) inputs.currentGpa = current ?? Number(bareGpa[1]);
  for (const [key, label] of Object.entries(gpaFields)) {
    const valueFirst = valueFirstCredits[key]?.exec(text);
    const value = numberAfter(text, label) ?? (valueFirst ? Number(valueFirst[1]) : undefined);
    if (value !== undefined) inputs[key] = value;
  }
  const remaining = numberAfter(text, remainingCreditLabel);
  if (remaining !== undefined) inputs.newCredits ??= remaining;
  const target = text.match(new RegExp(`(?:${arabicRaise}|rais\\w*|improv\\w*|boost\\w*|reach|\\bfrom\\b).*?(?:\\bto\\s+|الي\\s*|ل\\s*)(-?\\d+(?:\\.\\d+)?)`)) ??
    text.match(/(?:اوصل(?:ه)?|يوصل|ابغاه|ابيه|اخليه|\breach)\s+(-?\d+(?:\.\d+)?)/);
  if (target) inputs.targetGpa ??= Number(target[1]);
  return inputs;
}

function gpaPlan(text, inputs, state, ar, record) {
  const recordedGpa = record?.value;
  if (retakeScenario.test(text)) state.retake = true;
  if (newCoursesOnly.test(text)) state.retake = false;
  if (inputs.currentGpa !== undefined && inputs.currentGpa !== state.currentGpa) {
    delete state.points;
    delete state.gpaChoice;
  }
  Object.assign(state, inputs);
  if (inputs.currentGpa !== undefined) state.demoInput = demoRecord.test(text);
  state.awaitingCurrent = false;

  const lines = [];
  if (state.currentGpa !== undefined) lines.push(ar
    ? `المعدل الحالي الذي ذكرته: ${state.currentGpa.toFixed(2)}.`
    : `Current GPA you provided: ${state.currentGpa.toFixed(2)}.`);
  if (state.targetGpa !== undefined) lines.push(ar
    ? `المعدل التراكمي المستهدف: ${state.targetGpa.toFixed(2)}.`
    : `Target CGPA: ${state.targetGpa.toFixed(2)}.`);
  if (state.countedCredits !== undefined) lines.push(ar
    ? `الساعات المكتملة المحتسبة: ${state.countedCredits}.` : `Completed GPA-counted credits: ${state.countedCredits}.`);
  if (state.newCredits !== undefined) lines.push(ar
    ? `الساعات المتبقية المحتسبة: ${state.newCredits}.` : `Remaining GPA-counted credits: ${state.newCredits}.`);
  lines.push(ar
    ? 'راجع درجاتك وحدد المقررات التي خسرت فيها أكبر عدد من الدرجات. راجع مع مرشدك المقررات ذات الساعات الأعلى والعبء المناسب، وخصص جلستين أسبوعيًا لحل التمارين ومراجعة أخطائك مع المدرس.'
    : 'Review where you lost the most marks. Discuss higher-credit courses and a manageable workload with your advisor, and set aside two weekly practice sessions to review mistakes with your instructor.');
  const reply = message => [...lines, message].join('\n');
  const invalidGpa = value => value !== undefined && (!finite(value) || value < 0 || value > 4);
  if (invalidGpa(state.currentGpa) || invalidGpa(state.targetGpa) || invalidGpa(state.expectedGpa)) {
    state.awaitingCurrent = invalidGpa(state.currentGpa);
    return reply(ar ? 'أرسل قيمة معدل بين 0 و4.' : 'Provide GPA values between 0 and 4.');
  }
  const conflict = !record?.demo && finite(recordedGpa) && state.currentGpa !== undefined &&
    Math.abs(recordedGpa - state.currentGpa) > 1e-9;
  if (state.conflictingGpa !== recordedGpa) {
    delete state.gpaChoice;
    state.conflictingGpa = recordedGpa;
  }
  if (conflict && useStatedGpa.test(text)) state.gpaChoice = 'stated';
  if (conflict && useRecordedGpa.test(text)) state.gpaChoice = 'recorded';
  if (conflict && !state.gpaChoice) return reply(ar
    ? `سجلك الأكاديمي المعتمد يعرض ${recordedGpa.toFixed(2)}، وهي قيمة تختلف عن المعدل الذي ذكرته. أي قيمة تريد للحساب الافتراضي؟ اكتب «استخدم معدلي» أو «استخدم المعدل المسجل».`
    : `Your verified academic record shows ${recordedGpa.toFixed(2)}, which differs from the GPA you provided. Which value should I use for the hypothetical calculation? Reply “use my GPA” or “use the recorded GPA.”`);

  if (state.retake) return reply(ar
    ? 'أثر الإعادة يعتمد على المحاولات التي تحتسبها لائحة دفعتك في UTAS. اطلب من مرشدك تأكيد المقررات التي يلزم إعادتها وطريقة احتسابها. لحساب المقررات الجديدة، اكتب «مقررات جديدة فقط».'
    : 'A retake can change which attempts count under the UTAS rules for your cohort. Ask your advisor which courses must be repeated and how those attempts count. For a new-course estimate, reply “new courses only.”');
  const demoConfirmed = record?.demo &&
    (useRecordedGpa.test(text) || affirmative.test(text) && state.awaitingDemo === recordedGpa);
  if (demoConfirmed) state.confirmedDemo = recordedGpa;
  const useDemo = record?.demo && state.confirmedDemo === recordedGpa;
  const useRecord = conflict ? state.gpaChoice === 'recorded'
    : state.currentGpa === undefined && state.points === undefined && finite(recordedGpa) &&
      (record.demo ? useDemo : record.reusable);
  const baseline = useRecord ? recordedGpa : state.currentGpa;
  if (state.newCredits === 0) return reply(ar
    ? 'مع صفر ساعات جديدة محتسبة، لا يتغير المعدل بإضافة مقررات جديدة. راجع مرشدك بشأن الخيارات المتاحة ضمن لائحة دفعتك.'
    : 'With zero new GPA-counted credits, new coursework cannot change your CGPA. Ask your advisor about options under your cohort’s rules.');
  const missing = [];
  state.awaitingDemo = undefined;
  state.awaitingCurrent = baseline === undefined && state.points === undefined;
  if (state.awaitingCurrent) {
    if (record?.demo) {
      state.awaitingDemo = recordedGpa;
      missing.push(ar
        ? 'يعرض السجل التجريبي ' + recordedGpa.toFixed(2) + '. هل أستخدمه كمعدل افتراضي؟ يمكنك أيضًا إرسال معدلك الحالي.'
        : 'The demo record shows ' + recordedGpa.toFixed(2) + '. Should I use it as a hypothetical GPA? You can also provide your own GPA.');
    } else {
      missing.push(ar ? 'كم معدلك التراكمي الحالي؟' : 'What is your current cumulative GPA?');
    }
  }
  if (state.countedCredits === undefined || state.countedCredits < 0) missing.push(ar
    ? 'كم عدد الساعات المكتملة المحتسبة في المعدل؟' : 'How many completed credits count toward your GPA?');
  if (state.newCredits === undefined || state.newCredits < 0) missing.push(ar
    ? 'كم عدد الساعات المتبقية التي ستدخل في المعدل؟' : 'How many remaining credits will count toward your GPA?');
  if (state.targetGpa === undefined && state.expectedGpa === undefined) missing.push(ar
    ? 'ما المعدل التراكمي المستهدف أو المعدل المتوقع في الساعات الجديدة؟'
    : 'What is your target CGPA or expected GPA for the new credits?');
  if (missing.length) return reply(missing.join('\n'));
  if (state.demoInput || useRecord && record.demo) lines.push(ar
    ? 'أستخدم المعدل التجريبي كقيمة افتراضية فقط.'
    : 'The demo GPA is used only as a hypothetical value.');
  const points = baseline === undefined ? state.points : baseline * state.countedCredits;
  const projection = projectGpa({ ...state, points });
  if (!projection) return reply(ar
    ? 'نقاط التقدير لا تتوافق مع الساعات المكتملة على مقياس 4. راجع هاتين القيمتين في سجلك.'
    : 'The grade points and completed credits are inconsistent on a 4-point scale. Check these two values in your record.');
  if (baseline !== undefined) lines.push(ar ? `المعدل المستخدم في التقدير: ${baseline.toFixed(2)}.`
    : `GPA used for this estimate: ${baseline.toFixed(2)}.`);
  lines.push(ar
    ? 'تقدير افتراضي لمقررات جديدة على مقياس 4، بافتراض احتساب جميع الساعات الجديدة وعدم استبدال أي محاولة.'
    : 'Hypothetical new-course estimate on a 4-point scale. All new credits are assumed to count, with no attempt replacement.');
  if (projection.projected !== null) lines.push(ar
    ? `المعدل التراكمي المتوقع: ${projection.projected.toFixed(2)}.`
    : `Estimated CGPA: ${projection.projected.toFixed(2)}.`);
  if (projection.required !== null) lines.push(projection.required > 4 + 1e-9
    ? (ar ? `الهدف غير ممكن بهذه الساعات. أعلى تقدير: ${projection.bestPossible.toFixed(2)}.`
      : `The target is unreachable with these credits. Best-case estimate: ${projection.bestPossible.toFixed(2)}.`)
    : (ar ? `متوسط المقررات الجديدة المطلوب تقريبًا: ${projection.required.toFixed(3)} من 4.00.`
      : `Approximate average needed across the new credits: ${projection.required.toFixed(3)} out of 4.00.`));
  if (projection.required > 0 && projection.required <= 4 + 1e-9) {
    const earnedPoints = baseline === undefined ? points : `${baseline.toFixed(2)} × ${state.countedCredits}`;
    const formula = `(${state.targetGpa.toFixed(2)} × (${state.countedCredits} + ${state.newCredits}) − ${earnedPoints}) ÷ ${state.newCredits}`;
    lines.push(ar
      ? `الحساب: نطرح نقاطك الحالية من النقاط اللازمة للوصول إلى الهدف، ثم نقسم الباقي على الساعات المتبقية.\n${formula}`
      : `Subtract your current grade points from the points needed for the target, then divide by the remaining credits.\n${formula}`);
    lines.push(ar
      ? `ضع أهدافًا لكل فصل ضمن الساعات المتبقية (${state.newCredits} ساعة)، وابدأ بالمقررات الأعلى وزنًا. راجع مع مرشدك توزيع العبء وحدّث التقدير بعد صدور درجات كل فصل.`
      : `Set grade targets each term across your remaining ${state.newCredits} credits. Prioritize higher-credit courses, plan a manageable load with your advisor, and update the estimate after each term.`);
  }
  return lines.join('\n');
}

function schedulingPlan(text, state, data, ar) {
  const hours = text.match(/(-?\d+(?:\.\d+)?)\s*(?:hours?|hrs?|ساعات|ساع[هة])/);
  const days = text.match(/(-?\d+(?:\.\d+)?)\s*(?:days?|ايام|يوم)/);
  const codes = text.match(/\b[a-z]{2,}[\s-]?\d{3,}\b/gi);
  if (hours) {
    state.minutes = Math.round(Number(hours[1]) * 60);
    state.perDay = /per day|daily|يوميا|كل يوم|في اليوم/.test(text);
  }
  if (days) state.days = Number(days[1]);
  if (codes) state.codes = codes.map(value => code(value).replace(/ /g, ''));
  if (!state.minutes || !Number.isInteger(state.days) || state.days > 7 || state.days < 1 ||
      state.minutes / (state.perDay ? 1 : state.days) < 10 ||
      state.minutes * (state.perDay ? state.days : 1) > 60 * 60) {
    return ar ? 'كم ساعة تقدر تخصص للمذاكرة في الأسبوع أو في اليوم، وعلى كم يوم؟ اذكر المقررات أو أقرب موعد إذا تحب.'
      : 'How many hours can you study per week or per day, and across how many days? You can also tell me which courses or deadlines to prioritize.';
  }
  const eligibleCodes = new Set([...(data?.priorities || []).map(course => code(course.courseCode)), ...(data?.registered || [])]);
  const priorities = [...new Set([...(state.codes || []), ...eligibleCodes])].slice(0, 5);
  const activities = ar ? ['مراجعة نقاط الضعف وحل تمارين', 'استرجاع من الذاكرة وتصحيح الأخطاء', 'تدريب بوقت محدد ومراجعة']
    : ['Review weak topics and solve practice problems', 'Practice recall and correct mistakes', 'Do timed practice and review errors'];
  const rows = [ar ? 'جدول مذاكرة مقترح حسب الوقت الذي ذكرته:' : 'Draft study schedule for the time you provided:'];
  const total = state.minutes * (state.perDay ? state.days : 1);
  const base = Math.floor(total / state.days);
  for (let day = 0; day < state.days; day++) {
    const minutes = base + Number(day < total % state.days);
    const course = priorities.length ? ` · ${priorities[day % priorities.length]}` : '';
    rows.push(ar ? `اليوم ${day + 1}: ${minutes} دقيقة${course} — ${activities[day % activities.length]}.`
      : `Day ${day + 1}: ${minutes} min${course} — ${activities[day % activities.length]}.`);
  }
  return rows.join('\n');
}

function learningAdvice(text, ar) {
  if (/\bfocus\b|تركيز|ما اركز/.test(text)) return ar
    ? 'ابدأ بجلسة تركيز مدتها 20 دقيقة لمهمة واحدة، وأبعد الإشعارات. إذا تشتت انتباهك، دوّن سبب التشتت وارجع للمهمة. جرّب بعدها استراحة قصيرة وقارن تركيزك في الجلسة التالية.'
    : 'Try a 20-minute block for one task with notifications off. If you get distracted, note what interrupted you and return to the task. Take a short break and compare your focus in the next block.';
  if (/remember|forget|memori[sz]|حفظ|انسي/.test(text)) return ar
    ? 'حوّل كل فكرة رئيسية إلى سؤال قصير. جاوب من الذاكرة قبل فتح الملاحظات، ثم صحح إجابتك. أعد اختبار نفسك غدًا وبعد عدة أيام، وابدأ بالأفكار التي نسيتها.'
    : 'Turn each key idea into a short question. Answer from memory before checking notes, then correct your answer. Test yourself again tomorrow and in a few days, starting with what you forgot.';
  return advice.learning_strategies[ar ? 1 : 0];
}

function academicDetails(view, data, route, ar) {
  if (!data) return [];
  const list = (items, en, arabic) => items.length ? [`${ar ? arabic : en}: ${items.join(', ')}.`] : [];
  if (route === 'failed_course_recovery' || route === 'course_selection') {
    const lines = list(data.priorities.slice(0, 3).map(course => course.courseCode),
      'Recorded failed courses to review first', 'مقررات راسبة مسجلة تستحق المراجعة أولًا');
    if (route === 'course_selection' && data.record.studyPlanVerified) {
      lines.push(...list(data.eligible.slice(0, 3).map(course => course.courseCode),
        'Provisional candidates with recorded prerequisites satisfied', 'خيارات مبدئية وفق المتطلبات السابقة المسجلة'));
    }
    return lines;
  }
  if (!['academic_risk_prevention', 'academic_progress_guidance', 'academic_performance_improvement'].includes(route)) return [];
  const lines = [];
  if (finite(data.progress.currentCgpa)) lines.push(`${ar ? 'التراكمي المسجل' : 'Recorded CGPA'}: ${data.progress.currentCgpa.toFixed(2)}.`);
  const attendance = data.courses.filter(course => data.registered.has(code(course.courseCode)) && finite(course.attendancePercentage));
  lines.push(...list(attendance.slice(0, 4).map(course => `${course.courseCode} ${course.attendancePercentage}%`),
    'Recorded attendance by course', 'الحضور المسجل حسب المقرر'));
  lines.push(...list(data.failed.slice(0, 4).map(course => course.courseCode), 'Recorded failures', 'المقررات الراسبة المسجلة'));
  if (route === 'academic_progress_guidance') {
    if (finite(data.completedCredits)) lines.push(`${ar ? 'الساعات المكتسبة المسجلة' : 'Recorded earned credits'}: ${data.completedCredits}.`);
    if (data.record.studyPlanVerified) {
      const credits = remainingCredits(data);
      const count = remainingCourseAnswer(view);
      if (finite(credits) && !count.needsSupport) lines.push(`${ar ? 'الساعات المتبقية وفق الخطة المسجلة' : 'Remaining credits in the recorded plan'}: ${credits}.`);
    }
  }
  return lines;
}

function recoveryDetails(data, ar) {
  if (!data) return [];
  return data.priorities.slice(0, 3).map(failure => {
    const failedCode = code(failure.courseCode);
    const dependents = data.record.studyPlanVerified ? data.remaining
      .filter(course => course.prerequisites?.some(value => code(value) === failedCode))
      .map(course => course.courseCode) : [];
    if (!dependents.length) return ar ? `مقرر راسب في سجلك: ${failedCode}.` : `Recorded failed course: ${failedCode}.`;
    return ar
      ? `تُظهر خطتك المعتمدة أن ${failedCode} متطلب سابق لـ ${dependents.join('، ')}.`
      : `Your verified plan lists ${failedCode} as a prerequisite for ${dependents.join(', ')}.`;
  });
}

function studySupport(view, question, language, context) {
  const text = numericInput(normalize(question));
  if (privateRecordRequest.test(text) || documentQuestion.test(text)) {
    delete context.studySupport;
    return null;
  }
  const ar = language === 'ar';
  const matches = routes.filter(([, pattern]) => pattern.test(text)).map(([route]) => route);
  const reference = gpaReference.test(text) ? context.gpaPlan ?? context.gpaRecord : null;
  const referenceProjection = reference && /\b(?:calculat\w*|project\w*|target|reach|required)\b|حساب|احسب|هدف|اوصل|مطلوب/.test(text);
  const goal = referenceProjection ? 'calculation' : gpaGoal(text);
  const scopeHint = gpaScope(text) ?? reference?.scope;
  const semesterOnly = scopeHint === 'semester';
  if (goal === 'calculation' && (semesterOnly || levelGpa.test(text) && overallGpa.test(text))) {
    delete context.studySupport;
    delete context.gpaPlan;
    return {
      answer: semesterOnly
        ? (ar ? 'المعدل الفصلي هو مجموع نقاط التقدير المحتسبة للفصل مقسومًا على ساعاته المحتسبة. حاسبة التوقعات الحالية مخصصة للمعدل التراكمي للمستوى أو المعدل التراكمي الكلي.'
          : 'Semester GPA is the term’s included grade points divided by its included credits. The projection calculator supports Level CGPA and Overall CGPA.')
        : (ar ? 'لكل معدل نقاط وساعات محتسبة خاصة به. اطلب حساب معدل المستوى أو المعدل الكلي أولًا.'
          : 'Each GPA has its own included points and credits. Ask to project Level CGPA or Overall CGPA first.'),
      intents: ['gpa'], citations: gpaCitations, needsSupport: false,
    };
  }
  if (goal === 'calculation') matches.unshift('gpa_planning');
  const failed = failedCourseMention.test(text);
  const prerequisite = prerequisiteMention.test(text);
  const graduation = graduationConcern.test(text);
  const gpaDip = gpaDecline.test(text);
  const recovery = failed && (prerequisite || graduation || gpaDip || matches.includes('academic_performance_improvement'));
  const contextualGpa = recovery && gpaDip;
  if (recovery) {
    if (!matches.includes('failed_course_recovery')) matches.push('failed_course_recovery');
    if (prerequisite) matches.push('prerequisites');
    if (graduation) matches.push('graduation');
    if (contextualGpa && !matches.includes('gpa_planning')) matches.push('gpa_planning');
  }
  const current = context.studySupport;
  const gpaActive = current?.route === 'gpa_planning' && goal !== 'record';
  const explicitCurrent = numberAfter(text, currentGpaLabel);
  const sameScope = !scopeHint || scopeHint === context.gpaPlan?.scope;
  const inputs = parseGpaInputs(text, explicitCurrent, gpaActive && sameScope && context.gpaPlan?.awaitingCurrent);
  const gpaChoice = useStatedGpa.test(text) || useRecordedGpa.test(text) ||
    (context.gpaPlan?.awaitingDemo !== undefined && affirmative.test(text));
  const gpaFollowUp = gpaActive && (gpaChoice || goal !== 'concept' && goal !== 'advice' &&
    (Object.keys(inputs).length > 0 || retakeScenario.test(text) || newCoursesOnly.test(text)));
  if (!gpaActive && !matches.length && explicitCurrent !== undefined && !/[?؟]/.test(text)) {
    context.gpaPlan = { currentGpa: explicitCurrent, scope: scopeHint ?? 'overall', demoInput: demoRecord.test(text) };
    delete context.studySupport;
    return { answer: ar ? 'حفظت المعدل المذكور لهذه المحادثة.' : 'I’ll remember that GPA for this conversation.',
      intents: ['gpa'], citations: [], needsSupport: false };
  }
  const sameTask = current && (
    (current.route === 'study_scheduling' && /^(?:(?:i (?:have|can study)|عندي|اقدر)\s+)?\d+(?:\.\d+)?\s*(?:hours?|hrs?|ساعات|ساع[هة]|days?|ايام|يوم)|^(?:what about|طيب|ماذا لو)\s+\d/.test(text)) ||
    gpaFollowUp ||
    /^(?:what should i do first|what is the first step|where do i start|ويش ابدا|وش ابدا|من وين ابدا|كيف ابدا)[?؟.!\s]*$/.test(text)
  );
  if (!matches.length && !sameTask && !gpaFollowUp) {
    if (current?.route === 'gpa_planning') delete context.gpaPlan;
    delete context.studySupport;
    return null;
  }
  if (gpaFollowUp && !matches.includes('gpa_planning')) matches.unshift('gpa_planning');
  if (!matches.length) matches.push(current.route);
  if (matches[0] === 'gpa_planning' && failedCourseMention.test(text) && !matches.includes('failed_course_recovery')) {
    matches.splice(1, 0, 'failed_course_recovery');
  }
  const active = matches[0];
  if (current?.route === 'gpa_planning' && active !== 'gpa_planning') delete context.gpaPlan;
  const state = current?.route === active ? current : { route: active };
  context.studySupport = state;
  const data = view?.student?.academicRecord && view.progress ? retrieve(view) : null;
  const personal = Boolean(data && !data.demo);
  const verified = personal && view.student.provenance?.officiallyVerified ? data : null;
  const lines = [];
  const citations = new Set();
  const addPolicy = (id, article) => {
    const record = verifiedRecord(id);
    if (!record) return;
    for (const source of record.sources) citations.add(source);
    const evidence = record.evidence[ar ? 'ar' : 'en'];
    lines.push(!article ? evidence : ar
      ? `وفقًا للمادة ${article} من اللائحة الأكاديمية للجامعة، ${evidence}`
      : `Under Article ${article} of the UTAS Academic Regulations, ${evidence[0].toLowerCase() + evidence.slice(1)}`);
  };
  const recoveryOrder = ['prerequisites', 'failed_course_recovery', 'graduation', 'gpa_planning'];
  const ordered = recovery ? [...new Set([...recoveryOrder.filter(route => matches.includes(route)), ...matches])] : matches;
  if (recovery && prerequisite) lines.push(ar
    ? 'ابدأ بالمقرر الراسب الذي يؤثر في تسجيلك للفصل القادم. ناقش مع مرشدك مسار الإعادة وخيارًا بديلًا للتسجيل.'
    : 'Start with the failed course that affects next semester’s registration. Work with your advisor on a retake plan and a backup schedule.');
  for (const route of ordered) {
    if (route === 'gpa_planning') {
      if (contextualGpa && !gpaFollowUp && !Object.keys(inputs).length) {
        lines.push(ar
          ? 'لتعويض انخفاض المعدل، أعطِ الأولوية للمقررات الأعلى وزنًا مع عبء دراسي مناسب. لتقدير المعدل المطلوب، نحتاج معدلك التراكمي الحالي والمستهدف والساعات المكتملة والمتبقية المحتسبة في المعدل. راجع أثر الإعادة مع مرشدك وفق لائحة دفعتك.'
          : 'To rebuild your GPA, prioritize higher-credit courses within a manageable load. For a projection, share your current and target CGPA and the completed and remaining GPA-counted credits. Ask your advisor how repeat attempts count under your cohort’s rules.');
        continue;
      }
      const scope = scopeHint ?? (gpaActive ? context.gpaPlan?.scope : undefined) ?? 'overall';
      if (context.gpaPlan && (context.gpaPlan.scope ?? 'overall') !== scope) delete context.gpaPlan;
      const value = scope === 'level' ? data?.progress.levelCgpa : data?.progress.currentCgpa;
      const displayed = context.gpaRecord?.scope === scope && context.gpaRecord.value === value;
      const reusable = displayed || useRecordedGpa.test(text);
      const record = finite(value) && (verified || data?.demo && reusable)
        ? { value, demo: data.demo, reusable } : null;
      const plan = context.gpaPlan ??= {};
      plan.scope = scope;
      plan.language = language;
      if (scope === 'level') lines.push(ar
        ? 'هذا التقدير لمعدل المستوى. استخدم فقط نقاط وساعات المستوى المحتسبة.'
        : 'This estimate is for Level CGPA. Use only the points and credits that count toward that level.');
      lines.push(gpaPlan(text, inputs, plan, ar, record));
      for (const source of gpaCitations) citations.add(source);
    } else if (route === 'prerequisites') {
      lines.push(ar
        ? 'في التسجيل المعتاد، أكمل المتطلب السابق قبل المقرر اللاحق. تحقق مع مرشدك والتسجيل من اللائحة المطبقة على دفعتك، وسبب الرسوب، والموافقات اللازمة قبل الاعتماد على الاستثناء.'
        : 'Normally, complete the prerequisite before taking the next course. Before relying on an exception, ask your advisor and Registration to check the rules for your cohort, the recorded reason for failure, and the required approvals.');
      addPolicy('concurrent_exception', 22);
    } else if (route === 'graduation') {
      lines.push(ar
        ? 'يعتمد موعد تخرجك على مواعيد طرح الإعادة والمقررات المرتبطة والعبء المسموح به. اطلب من مرشدك تخطيط الفصول المتبقية مع خيار بديل إذا تأخر طرح مقرر أو لم تُعتمد الموافقة.'
        : 'Your graduation date depends on when the retakes and dependent courses are offered and the load you can take. Ask your advisor to map the remaining terms and identify a backup if a course is unavailable or concurrent registration is declined.');
      addPolicy('graduation');
    } else if (route === 'failed_course_recovery' && recovery) {
      addPolicy('failed_retake', 32);
      lines.push(...recoveryDetails(verified, ar));
      if (prerequisite) lines.push(ar
        ? 'رتّب إعادة المقرر الذي يفتح المقرر التالي أولًا. اطلب من المدرّس مراجعة أخطائك في آخر تقييم، وخصّص جلستين أسبوعيًا للتدرّب على المهارات التي خسرت فيها درجات.'
        : 'Prioritize the retake that unlocks the next course. Ask your instructor for feedback on the last assessment and schedule two weekly practice sessions on the topics that cost you marks.');
      else lines.push(advice.failed_course_recovery[ar ? 1 : 0]);
    } else if (route === 'study_scheduling') {
      lines.push(schedulingPlan(text, route === active ? state : {}, personal ? data : null, ar));
    } else {
      lines.push(route === 'learning_strategies' ? learningAdvice(text, ar) : advice[route][ar ? 1 : 0]);
      const details = recovery && route === 'academic_performance_improvement' ? []
        : academicDetails(view, personal ? data : null, route, ar);
      lines.push(...details);
      if (details.length && !view.student.provenance.officiallyVerified) lines.push(ar
        ? 'البيانات المعروضة من سجل غير معتمد.' : 'These details come from an unverified academic record.');
      if (!details.length && ['course_selection', 'academic_progress_guidance', 'failed_course_recovery'].includes(route)) {
        lines.push(ar ? 'أي مقرر أو مستوى تريد التركيز عليه؟' : 'Which course or academic level would you like to focus on?');
      }
    }
  }
  if (recovery && prerequisite) lines.push(ar
    ? 'ما رموز المقررات الراسبة ورمز المقرر الذي تريد تسجيله؟ يمكن استخدامها للتحقق من المتطلب في خطتك.'
    : 'What are the codes for the failed courses and the course you want to register for? These will help check the prerequisite in your plan.');
  return { answer: lines.join('\n\n'), intents: ordered, citations: [...citations], needsSupport: recovery && prerequisite };
}

module.exports = { distressAnswer, studySupport, documentQuestion, gpaScope };
