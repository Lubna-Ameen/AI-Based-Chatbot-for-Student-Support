const dayNames = [
  ['Sunday', 'الأحد', 'sun(?:day)?|الاحد|احد'],
  ['Monday', 'الاثنين', 'mon(?:day)?|الاثنين|اثنين'],
  ['Tuesday', 'الثلاثاء', 'tue(?:sday)?|الثلاثاء|ثلاثاء'],
  ['Wednesday', 'الأربعاء', 'wed(?:nesday)?|الاربعاء|اربعاء'],
  ['Thursday', 'الخميس', 'thu(?:rsday)?|الخميس|خميس'],
  ['Friday', 'الجمعة', 'fri(?:day)?|الجمعة|جمعة'],
  ['Saturday', 'السبت', 'sat(?:urday)?|السبت|سبت'],
];
const dayPatterns = dayNames.map(([, , pattern]) =>
  new RegExp(`(?<![\\p{L}\\p{N}])(?:${pattern})(?![\\p{L}\\p{N}])`, 'iu'));
const smallNumbers = ['zero|صفر', 'one|واحد[هة]?', 'two|اثنان|اثنين', 'three|ثلاث[هة]?', 'four|اربع[هة]?',
  'five|خمس[هة]?', 'six|ست[هة]?', 'seven|سبع[هة]?', 'eight|ثماني[هة]?', 'nine|تسع[هة]?', 'ten|عشر[هة]?'];
const amount = `(?<![\\p{L}\\p{N}])(-?\\d+(?:\\.\\d+)?|${smallNumbers.join('|')})`;
const timePattern = new RegExp(`${amount}\\s*(hours?|hrs?|ساعات|ساع[هة]|minutes?|mins?|دقائق|دقيق[هة])(?![\\p{L}])`, 'iu');
const dayCountPattern = new RegExp(`${amount}\\s*(?:days?|ايام|يوم)(?![\\p{L}])`, 'iu');
const numberWords = smallNumbers.map(value => new RegExp(`^(?:${value})$`, 'iu'));
const parseAmount = value => /^-?\d/.test(value) ? Number(value) : numberWords.findIndex(pattern => pattern.test(value));
const twoHours = /(?<!\p{L})ساعت(?:ين|ان)(?!\p{L})/u;
const oneHour = /(?<!\p{L})ساع[هة](?:\s+واحد[هة])?(?=\s*(?:يوميا|كل يوم|في اليوم|باليوم|في الاسبوع|اسبوعيا))/u;
const matchTime = text => text.match(timePattern) || text.match(twoHours) || text.match(oneHour);
const twoDays = /(?<!\p{L})يوم(?:ين|ان)(?!\p{L})/u;
const dailySuffix = /^\s*(?:(?:per|a|each)\s+day\b|\/\s*day\b|daily\b|يوميا|كل يوم|في اليوم|باليوم)/iu;
const dailyPrefix = /(?:\b(?:daily|each day|every day)(?:\s+for)?|يوميا|كل يوم)\s*$/iu;
const eventPattern = /\b(?:exams?|quizzes?|tests?|midterms?|finals?|deadlines?|due|assignments?)\b|اختبار|امتحان|تسليم|موعد نهائي|فاينل|واجب/iu;
const noEvents = /\b(?:no|none|nothing)\b.{0,24}\b(?:exams?|deadlines?|assignments?|coming up|due)\b|(?:ما عندي|بدون|لا يوجد).{0,25}(?:اختبار|امتحان|موعد|تسليم)/iu;
const subjectPattern = /(?:\b(?:difficult|hardest|weakest) (?:subjects?|courses?)\s*(?:are|is|[:=])\s*|\b(?:subjects?|courses?)\s*[:=]\s*|\b(?:struggl\w*|need help) with\s+|\b(?:prioriti[sz]e|focus on|study (?:plan|schedule) for)\s+|(?:اصعب (?:مادة|المواد|مقرر)|المواد الصعبة|المواد)\s*[:=]?\s*|(?:اعاني من|صعوبة في|ركز على)\s+)(.+)/iu;
const subjectCode = /\b[a-z]{2,}[ -]?\d{3,}\b/gi;
const availabilityCue = /\b(?:on|available|free)\b|متاح|اقدر|ايام|يوم/iu;
const institutionalPlan = /\b(?:graduation|degree|academic|program(?:me)?|curriculum) (?:study )?plan\b|\b(?:shown|listed|left|required|remaining)\b.{0,30}\bstudy plan\b|\b(?:what is|what's|show|explain|understand)\b.{0,18}\b(?:my|the) .{0,35}\bstudy plan\b|الخط[هة] (?:الدراسي[هة]|الاكاديمي[هة])|خط[هة] (?:التخرج|التخصص|المقرر)|مقررات الخط[هة]/iu;
const personalSchedule = /\bstudy (?:schedule|timetable|routine|plan)\b|\b(?:schedule|plan) my (?:study|revision)\b|\b(?:struggl\w* with (?:my )?studies|help me (?:study|with (?:my studies|studying)))\b|جدول.{0,12}(?:مذاكر|دراس|مراجع)|خط[ةه].{0,12}(?:مذاكر|مراجع)|قسم.{0,6}وقتي|ساعدني.{0,10}(?:اذاكر|المذاكر[ةه])/iu;
const firstStep = /^(?:what should i do first|what is the first step|where do i start|ويش ابدا|وش ابدا|من وين ابدا|كيف ابدا)[?؟.!\s]*$/iu;
const academicQuestion = /\b(?:graduat\w*|curriculum|prerequisites?|[clst]?gpa|registration|regulations?)\b|تخرج|متطلبات سابقة|المعدل|معدلي|تسجيل|لائحة/iu;
const subjectReply = /^[\p{L}][\p{L}\p{M}\s&-]{0,45}$/u;
const fillerReply = /^(?:yes|okay|thanks|thank you|no|nothing|none|actually|now|instead)(?:\b|$)|^(?:نعم|شكرا|تمام|السلام|مرحبا|ما عندي|الحين|الان|في الواقع)(?:\s|$)/iu;
const concreteEvent = /\b(?:i have|there is|upcoming|due|on|in|tomorrow|next|this week|\d+)\b|عندي|موعد|بكره|غدا|بعد|الاسبوع|[0-9]/iu;
const nextWeek = /\bnext week\b|الاسبوع (?:القادم|الجاي|المقبل)/iu;
const splitSubjects = value => value.split(/\s+(?:and|&)\s+|\s+و\s*/iu).map(item => item.trim()).filter(Boolean);

const isStudyScheduleRequest = text => personalSchedule.test(text) && !institutionalPlan.test(text);
const daysIn = text => {
  const separated = text.replace(/(^|[\s،,])و(?=(?:ال)?(?:احد|اثنين|ثلاثاء|اربعاء|خميس|جمعة|سبت))/gu, '$1');
  return dayPatterns.flatMap((pattern, day) => pattern.test(separated) ? [day] : []);
};
const scheduleChunks = /[;,،؛\n!?؟]+|\.(?!\d)|\s+(?:and|with)\s+(?=(?:i have|i find|an exam|a deadline)\b)/iu;

function parseSchedule(text, original, state) {
  const result = {};
  const time = matchTime(text);
  if (time) {
    result.minutes = time[1]
      ? Math.round(parseAmount(time[1]) * (/^(?:min|دق)/iu.test(time[2]) ? 1 : 60))
      : twoHours.test(time[0]) ? 120 : 60;
    result.perDay = dailySuffix.test(text.slice(time.index + time[0].length)) ||
      dailyPrefix.test(text.slice(0, time.index));
  }
  const chunks = original.split(scheduleChunks);
  const normalizedChunks = text.split(scheduleChunks);
  const days = new Set();
  const subjects = [];
  const events = [];
  for (const [index, raw] of normalizedChunks.entries()) {
    const part = raw.trim();
    if (!part) continue;
    const display = chunks[index]?.trim() || part;
    const subjectCount = subjects.length;
    if (noEvents.test(part)) {
      result.events = [];
      continue;
    }
    if (eventPattern.test(part) && (concreteEvent.test(part) || daysIn(part).length)) {
      const event = part.match(eventPattern);
      const eventText = (matchTime(part.slice(0, event.index)) ? display.slice(event.index) : display)
        .replace(/^(?:i have\s+(?:an?\s+)?|عندي\s+)/iu, '');
      events.push({ label: eventText.slice(0, 140),
        day: nextWeek.test(part) ? undefined : daysIn(part.slice(event.index)).at(-1) });
      if (!availabilityCue.test(part.slice(0, event.index))) continue;
    }
    const availability = part.split(eventPattern)[0];
    const count = availability.match(dayCountPattern);
    if (count && !/(?:\bin|بعد)\s*$/iu.test(availability.slice(0, count.index))) result.days = parseAmount(count[1]);
    if (!count && twoDays.test(availability) && !/بعد\s+يومين/u.test(availability)) result.days = 2;
    if (availabilityCue.test(availability) || state || time) daysIn(availability).forEach(day => days.add(day));
    const subject = part.match(subjectPattern);
    if (subject) {
      const start = subject.index + subject[0].length - subject[1].length;
      subjects.push(...splitSubjects(display.slice(start))
        .filter(value => !/^(?:my )?(?:studies|exams?|deadlines?)$|^(?:الدراسة|دراستي)$/iu.test(value)));
    } else {
      const hardest = part.match(/^(.{1,65}?)\s+(?:(?:is|are) (?:my )?(?:hard|hardest|most difficult)(?: subjects?| courses?)?|صعب(?:ة)?(?: علي)?)$/iu);
      if (hardest) subjects.push(...splitSubjects(display.slice(0, hardest[1].length)));
    }
    if (!subject) subjects.push(...(display.match(subjectCode) || []).map(value => value.toUpperCase().replace(/ /g, '')));
    if (!state?.subjects?.length && subjects.length === subjectCount && (state || time) && chunks.length > 1 &&
        !matchTime(part) && !daysIn(part).length && !eventPattern.test(part) && !academicQuestion.test(part) &&
        subjectReply.test(part) && !fillerReply.test(part) && !isStudyScheduleRequest(part)) {
      subjects.push(...splitSubjects(display));
    }
  }
  if (days.size) {
    result.namedDays = [...days].sort((a, b) => a - b);
    result.days = days.size;
  } else if (result.days !== undefined) {
    result.namedDays = [];
  }
  if (subjects.length) result.subjects = [...new Set(subjects)].slice(0, 5).map(value => value.slice(0, 70));
  if (events.length) result.events = events.slice(0, 4);
  return result;
}

function scheduleDetails(text, original, state) {
  if (institutionalPlan.test(text) || academicQuestion.test(text) && !isStudyScheduleRequest(text)) return {};
  const details = parseSchedule(text, original, state);
  const shortReply = text.replace(/[.!؟?]+$/, '').trim();
  if (state && /^(?:none|no|nothing|لا|ما عندي|ما في)$/iu.test(shortReply)) details.events = [];
  if (state && !state.subjects?.length && !Object.keys(details).length && !/[?؟]/.test(original)
      && subjectReply.test(shortReply) && !fillerReply.test(shortReply)) {
    details.subjects = splitSubjects(original.trim().replace(/[.!]+$/, '')).slice(0, 5);
  }
  return details;
}

const examPattern = /\b(?:exams?|tests?|quiz(?:zes)?|midterms?|finals?)\b|اختبار|امتحان|فاينل/iu;

function studyActivity(subject, day, ar, fallback) {
  if (/\b(?:programming|coding)\b|برمج[هة]/iu.test(subject)) {
    const tasks = ar
      ? ['حل تمارين برمجة وتصحيح الأخطاء', 'راجع المفاهيم واكتب الحل من الذاكرة', 'حل أسئلة اختبار بوقت محدد وراجع الأخطاء']
      : ['Solve coding exercises and debug them', 'Revise key concepts and write a solution from memory', 'Answer timed practice questions and review mistakes'];
    return tasks[day % tasks.length];
  }
  if (/\bdatabases?\b|قواعد البيانات|قاعد[هة] البيانات/iu.test(subject)) {
    const tasks = ar
      ? ['تدرّب على استعلامات SQL', 'راجع تصميم الجداول والمفاتيح', 'حل أسئلة قواعد البيانات وراجع أخطاءك']
      : ['Practice SQL queries', 'Revise table design and keys', 'Answer database practice questions and check mistakes'];
    return tasks[day % tasks.length];
  }
  return fallback;
}

function prioritySchedule(subjects, event, dailyMinutes, total, ar, activities) {
  const exam = event?.label.toLowerCase() || '';
  // Match the named subject in the assessment, without relying on its position in the input.
  const primary = subjects.filter(subject => exam.includes(subject.toLowerCase()))
    .sort((left, right) => right.length - left.length)[0];
  if (!primary || subjects.length < 2) return null;
  const others = subjects.filter(subject => subject !== primary);
  // Apportion cumulative minutes so rounding cannot overrun the daily or weekly budget.
  const target = Math.round(total * 0.7);
  const totals = new Map(subjects.map(subject => [subject, 0]));
  let elapsed = 0;
  const days = dailyMinutes.map((length, i) => {
    const priorityMinutes = Math.round((elapsed + length) * target / total) - Math.round(elapsed * target / total);
    elapsed += length;
    return [[primary, priorityMinutes], [others[i % others.length], length - priorityMinutes]]
      .filter(([, minutes]) => minutes > 0)
      .map(([subject, minutes]) => {
        totals.set(subject, totals.get(subject) + minutes);
        return `${subject} ${minutes} ${ar ? 'دقيقة' : 'min'} — ${studyActivity(subject, i, ar, activities[i % activities.length])}`;
      });
  });
  const summary = [...totals].filter(([, minutes]) => minutes > 0)
    .map(([subject, minutes]) => `${subject} ${minutes} ${ar ? 'دقيقة' : 'min'}`).join(ar ? '، ' : ', ');
  return { days, summary };
}

function schedulingPlan(state, details, data, ar, startOnly = false) {
  Object.assign(state, details);
  const { minutes, days, perDay, namedDays, events } = state;
  const validDays = Number.isInteger(days) && days >= 1 && days <= 7;
  const total = minutes * (perDay ? days : 1);
  const validTime = minutes > 0 && validDays && total / days >= 10 && total <= 3600;
  const subjects = state.subjects || [...new Set([
    ...(data?.priorities || []).map(course => course.courseCode), ...(data?.registered || []),
  ])].slice(0, 5);
  const starter = ar
    ? 'خلّنا نبدأ بخطوة بسيطة. اختر موضوعًا واحدًا صعبًا، وحاول حل سؤال عنه لمدة 20 دقيقة من دون ملاحظات. دوّن أين توقفت لتبدأ من هناك في الجلسة التالية.'
    : 'Let’s start small. Pick one topic that feels difficult and spend 20 minutes trying a question without notes. Write down where you got stuck so you know what to tackle next.';
  const questions = [];
  if (!(minutes > 0) || validDays && !validTime) questions.push(ar ? 'كم ساعة تقدر تخصص للمذاكرة أسبوعيًا أو يوميًا؟' : 'How many hours can you set aside per week or per day?');
  if (!validDays) questions.push(ar ? 'كم يوم تقدر تذاكر، وأي أيام تناسبك؟' : 'How many days can you study, and which days work for you?');
  if (!state.subjects?.length) questions.push(ar ? 'أي المواد أصعب عليك؟' : 'Which subjects are hardest for you?');
  if (events === undefined) questions.push(ar ? 'هل عندك اختبارات أو مواعيد تسليم قريبة؟ وما مواعيدها؟' : 'Do you have any upcoming exams or deadlines, and when are they?');
  if (!validTime) return [starter, ...questions].join('\n\n');

  const activities = ar ? ['حل أسئلة عن نقاط الضعف', 'استرجاع من الذاكرة وتصحيح الأخطاء', 'تدريب بوقت محدد ومراجعة الأخطاء']
    : ['Solve practice questions on weak topics', 'Practice recall and correct mistakes', 'Do timed practice and review errors'];
  const eventSlots = new Map();
  for (const event of [...(events || [])].sort((a, b) => (a.day ?? 7) - (b.day ?? 7))) {
    const slot = Array.from({ length: days }, (_, i) => i).find(i =>
      !eventSlots.has(i) && (!namedDays?.length || event.day === undefined || namedDays[i] < event.day));
    if (slot !== undefined) eventSlots.set(slot, event);
  }
  const dailyMinutes = Array.from({ length: days }, (_, i) => Math.floor(total / days) + Number(i < total % days));
  const priorityEvent = [...eventSlots.values()].find(event => event.day === undefined && examPattern.test(event.label));
  const priority = prioritySchedule(subjects, priorityEvent, dailyMinutes, total, ar, activities);
  const slots = dailyMinutes.map((length, i) => {
    const day = namedDays?.[i];
    const event = eventSlots.get(i);
    const name = dayNames[day]?.[ar ? 1 : 0] || (ar ? `اليوم ${i + 1}` : `Day ${i + 1}`);
    if (priority) {
      const reminder = event ? ` · ${event.label}` : '';
      return `${name}: ${length} ${ar ? 'دقيقة' : 'min'} — ${priority.days[i].join(' | ')}${reminder}.`;
    }
    const subject = event?.label || subjects[i % subjects.length];
    const task = event
      ? (examPattern.test(event.label)
        ? (ar ? 'حل أسئلة بوقت محدد وصحّح أخطاءك استعدادًا للاختبار' : 'Do a timed practice set and correct mistakes before the exam')
        : (ar ? 'أنجز أهم جزء من المطلوب واترك وقتًا للمراجعة' : 'Finish the highest-priority part and leave time for a final check'))
      : activities[i % activities.length];
    const breaks = length > 50 ? (ar ? '، مع فواصل قصيرة ضمن الوقت' : ', including short breaks') : '';
    return `${name}: ${length} ${ar ? 'دقيقة' : 'min'}${breaks} — ${task}${subject ? ` · ${subject}` : ''}.`;
  });
  const title = ar ? `جدول مذاكرة أسبوعي لمدة ${total} دقيقة:` : `Weekly study schedule for ${total} minutes:`;
  const timingNote = namedDays?.length && events?.some(item => item.day !== undefined && !namedDays.some(day => day < item.day))
    ? (ar ? 'لا توجد جلسة محددة قبل أحد المواعيد. إذا كان الموعد هذا الأسبوع، هل يمكنك تخصيص وقت قبله؟'
      : 'At least one deadline has no study slot before it. If it is this week, can you make time before it?')
    : '';
  const eventSummary = events?.length ? `${ar ? 'المواعيد التي ذكرتها' : 'Upcoming commitments'}: ${events.map(item => item.label).join(ar ? '، ' : ', ')}.` : '';
  const allocation = priority ? `${ar ? 'توزيع وقت الأسبوع' : 'Weekly allocation'}: ${priority.summary}.` : '';
  const answer = startOnly ? (ar ? `ابدأ بهذه الجلسة:\n${slots[0]}` : `Start with this session:\n${slots[0]}`)
    : [title, allocation, ...slots, eventSummary, timingNote].filter(Boolean).join('\n');
  return [answer, ...questions].join('\n\n');
}

module.exports = { isStudyScheduleRequest, scheduleDetails, schedulingPlan, firstStep };
