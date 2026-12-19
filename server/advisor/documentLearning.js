const { normalize } = require('./bilingual');
const { conceptFor, teaching } = require('./assignmentTutor');

const lessons = {
  keys: ['Table structure and keys', 'الجداول والمفاتيح',
    'A row represents one record. A primary key uniquely identifies it. A foreign key links it to another table, such as Members.club_id pointing to Clubs.club_id.',
    'يمثل الصف سجلًا واحدًا. يميّزه المفتاح الأساسي، بينما يربطه المفتاح الأجنبي بجدول آخر. مثلًا يشير Members.club_id إلى Clubs.club_id.',
    'Which uniquely identifies a member in Members? A) member_id as the primary key. B) club_id as the foreign key.',
    'ما الذي يميّز سجل العضو في Members؟ A) المفتاح الأساسي member_id. B) المفتاح الأجنبي club_id.'],
  erd: ['ER modeling and cardinality', 'نمذجة الكيانات والعلاقات',
    'An ER diagram identifies entities and how many records can be related. For example, members can book many events and events can have many members, so Bookings links the two.',
    'يبيّن مخطط الكيانات نوع العلاقة وعدد السجلات المرتبطة. قد يحجز العضو عدة فعاليات وقد يحجز الفعالية عدة أعضاء، لذلك يربط جدول Bookings بينهما.',
    'How should Members and Events be linked if both can have many matches? A) A Bookings junction table. B) A one-to-one relationship.',
    'كيف تربط Members وEvents إذا كان لكل سجل عدة سجلات مرتبطة؟ A) جدول الربط Bookings. B) علاقة واحد إلى واحد.'],
  schema: ['SQL schema and constraints', 'إنشاء الجداول والقيود',
    'CREATE TABLE defines columns and types. Constraints enforce rules. For example, INTEGER sets a data type and NOT NULL requires a value.',
    'يحدد CREATE TABLE الأعمدة وأنواعها. وتفرض القيود قواعد البيانات. يحدد INTEGER نوع البيانات، ويُلزم NOT NULL بإدخال قيمة.',
    'Which constraint requires a column value? A) NOT NULL. B) ORDER BY.',
    'أي تعبير يفرض إدخال قيمة في العمود؟ A) NOT NULL. B) ORDER BY.'],
  queries: ['SQL inserts and filtering', 'إضافة البيانات وتصفيتها',
    'INSERT adds records. SELECT chooses the columns to return and WHERE limits the rows. For example, SELECT member_name FROM Members WHERE club_id = 5; returns only names from club 5.',
    'يضيف INSERT السجلات. يحدد SELECT الأعمدة ويصفّي WHERE الصفوف. مثلًا يعرض SELECT member_name FROM Members WHERE club_id = 5; أسماء أعضاء النادي 5 فقط.',
    'Which clause limits results to members of club 5? A) WHERE club_id = 5. B) SELECT *.',
    'أي عبارة تحصر النتائج في أعضاء النادي 5؟ A) WHERE club_id = 5. B) SELECT *.'],
  joins: ['Joins and grouping', 'الربط والتجميع',
    'JOIN matches rows using related keys. GROUP BY combines rows into groups, and COUNT counts them. For example, group bookings by event_id to count bookings per event.',
    'يربط JOIN الصفوف عبر المفاتيح المشتركة، ويجمّع GROUP BY الصفوف، ويحسب COUNT عددها. مثلًا جمّع الحجوزات حسب event_id لحساب عددها لكل فعالية.',
    'To count bookings per event, which operation groups rows? A) GROUP BY event_id. B) WHERE event_id IS NOT NULL.',
    'لحساب الحجوزات لكل فعالية، ما العبارة التي تجمع الصفوف؟ A) GROUP BY event_id. B) WHERE event_id IS NOT NULL.'],
  normalization: ['Normalization', 'التطبيع',
    'Normalization reduces repeated facts and update errors. For example, store a club name in Clubs once and keep club_id in Members instead of repeating the name on every member row.',
    'يقلّل التطبيع تكرار البيانات وأخطاء التحديث. مثلًا خزّن اسم النادي مرة واحدة في Clubs، واحتفظ بـ club_id في Members بدل تكرار الاسم مع كل عضو.',
    'Where should a club name live if many members share the same club? A) Once in Clubs. B) In every Members row.',
    'أين يُخزّن اسم النادي إذا اشترك فيه عدة أعضاء؟ A) مرة واحدة في Clubs. B) في كل صف من Members.'],
  testing: ['Project testing', 'اختبار المشروع',
    'Check that the schema matches the ER diagram and test valid and invalid records. For example, try inserting a booking for a member that does not exist and verify that the foreign key rejects it.',
    'تأكد من تطابق الجداول مع مخطط الكيانات والعلاقات، ثم اختبر سجلات صحيحة وأخرى خاطئة. مثلًا جرّب حجزًا لعضو غير موجود وتحقق من أن المفتاح الأجنبي يرفضه.',
    'What should happen when a booking references a missing member and the foreign key is enforced? A) The insert is rejected. B) The member is created automatically.',
    'ماذا يحدث عند إدخال حجز لعضو غير موجود مع تفعيل المفتاح الأجنبي؟ A) يُرفض الإدخال. B) يُنشأ العضو تلقائيًا.'],
};

function topicFor(text) {
  if (/^project testing|اختبار المشروع/iu.test(text)) return 'testing';
  if (/\ber modeling\b|نمذج[هة] الكيانات/iu.test(text)) return 'erd';
  if (/joins? (?:and|&) grouping|\bgroup by\b|التجميع/iu.test(text)) return 'joins';
  if (/\bsql dml\b|\bquerying\b|تصفي[هة] الصفوف/iu.test(text)) return 'queries';
  if (/primary keys?|foreign keys?|tables, rows|مفتاح|مفاتيح/iu.test(text) && !/create table|erd|cardinalit/iu.test(text)) return 'keys';
  const concept = conceptFor(text);
  return { foreign: 'keys', seed: 'queries' }[concept] || concept;
}

function describe(topic, language, detail = false) {
  const ar = language === 'ar';
  const lesson = lessons[topic];
  if (!lesson) return null;
  const extra = detail ? teaching[topic === 'keys' ? 'foreign' : topic === 'joins' ? 'queries' : topic]?.[ar ? 1 : 0] : null;
  return [lesson[ar ? 3 : 2], extra].filter(Boolean).join('\n\n');
}

const practiceRequest = /\b(?:quiz me|practice (?:questions?|quiz|again)|test me|generate (?:a )?quiz|give me (?:a )?practice question)\b|اختبرني|اسئلة تدريب|أسئلة تدريب|سؤال تدريبي|تمارين/iu;

function startPractice(context, candidates, language, source) {
  const available = [...new Set(candidates.filter(topic => lessons[topic]))];
  if (!available.length) return null;
  const prior = context.documentPractice;
  const index = prior?.source === source ? (prior.index + 1) % available.length : 0;
  context.documentPractice = { source, index, topic: available[index], language, waiting: true };
  return practicePrompt(context.documentPractice, language);
}

function practicePrompt(state, language) {
  const ar = language === 'ar';
  const [question, first, second] = lessons[state.topic][ar ? 5 : 4].split(/ A\) | B\) /u);
  const choices = state.index % 2 ? [second, first] : [first, second];
  return `${ar ? 'سؤال تدريبي' : 'Practice question'} · ${question}\nA) ${choices[0]}\nB) ${choices[1]}\n${ar ? 'أجب بـ A أو B.' : 'Reply with A or B.'}`;
}

function checkPractice(question, language, context) {
  const state = context.documentPractice;
  const choice = normalize(question).trim().match(/^(?:(?:answer|i choose|الاجاب[هة]|اختار)\s*[:：]?\s*)?([abاب])[.)!?؟\s]*$/iu)?.[1];
  if (!state?.waiting || !choice) return null;
  state.waiting = false;
  const ar = language === 'ar';
  const correct = state.index % 2 ? ['b', 'ب'].includes(choice) : ['a', 'ا'].includes(choice);
  return `${correct ? (ar ? 'صحيح.' : 'Correct.') : (ar ? 'حاول مراجعة القاعدة التالية.' : 'Review the rule below.')} ${describe(state.topic, language)}`;
}

module.exports = { lessons, topicFor, describe, practiceRequest, startPractice, practicePrompt, checkPractice };
