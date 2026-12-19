const { normalize, requestedLanguage } = require('./bilingual');

const actions = {
  solve: /\b(?:solv\w*|slove|sovle|work through|walk me through|tackle|get started|start|do (?:the |my |this )?assignment with me|help(?: me)? (?:with|on)(?: (?:the|my|this))? (?:assignment|homework|project)|where (?:should|do) i begin)\b|حل|نحل|ابدا|نبدا|نشتغل|خطو[هة] بخطو[هة]/iu,
  review: /\b(?:check|correct|review|grade|spot|find|fix)\b.*\b(?:answer|solution|attempt|mistakes?|code|erd|sql)\b|راجع|صحح|اخطائي|غلطاتي/iu,
  next: /^(?:(?:ok(?:ay)?[, ]+)?(?:next|continue|go on|move on|keep going)(?: (?:to )?(?:the )?next(?: (?:step|task))?| (?:to )?(?:the )?(?:step|task))?|بعد(?:ين| ذلك)|كمل|نكمل|واصل|التالي|(?:اكمل|انتقل)(?: (?:الى )?(?:الخطو[هة] )?التالي[هة])?)[.!؟?\s]*$/iu,
  assignment: /\b(?:assignm?ent|asignment|homework|brief|this project|my project)\b|تكليف|واجب|هذا المشروع/iu,
  reference: /\bboth\b|الملفين|الوثيقتين|كلا/iu,
};

const concepts = [
  ['foreign', /\bforeign keys?\b|مفتاح (?:اجنبي|خارجي)|مفاتيح (?:اجنبي[هة]|خارجي[هة])/iu],
  ['erd', /\berd\b|\ber diagram\b|entity.relationship|cardinalit|relationship|علاق[هة]|علاقات|كيانات/iu],
  ['seed', /\binsert\b|\bseed\b|ادخال البيانات/iu],
  ['queries', /\bqueries\b|\bjoins?\b|\bselect\b|استعلام/iu],
  ['schema', /\bsql\b|create table|جداول/iu],
  ['normalization', /normalis|normaliz|\b[123]nf\b|التطبيع/iu],
  ['testing', /\btest(?:ing)?\b|اختبار الحل/iu],
  ['programming', /\b(?:implement|algorithm|pseudocode|programming|write a program)\b|خوارزمي[هة]|برمج/iu],
  ['networking', /\b(?:subnet\w*|ip addressing|network topology)\b|عنون[هة]|شبكات فرعي[هة]/iu],
  ['cloud', /\b(?:cloud architecture|cloud deployment|cloud infrastructure|cloud service)\b|الحوسب[هة] السحابي[هة]/iu],
];

const teaching = {
  foreign: ['A foreign key links a row to an existing row in another table. If Events.club_id references Clubs.club_id, the database rejects an event with a nonexistent club ID. Multiple events can share that ID. The event still has its own primary key.',
    'المفتاح الأجنبي يربط سجلًا بسجل موجود في جدول آخر. إذا أشار Events.club_id إلى Clubs.club_id، ترفض قاعدة البيانات فعالية تشير إلى نادٍ غير موجود. يمكن لعدة فعاليات مشاركة معرّف النادي، ولكل فعالية مفتاح أساسي خاص بها.'],
  erd: ['Start with the nouns the system must store, then turn each business rule into a relationship. For “one department has many employees,” put department_id on Employee as a foreign key. For a many-to-many relationship, introduce a linking table with one foreign key to each side.',
    'ابدأ بالأشياء التي يجب أن يخزّن النظام بياناتها، ثم حوّل قواعد العمل إلى علاقات. إذا كان القسم يضم عدة موظفين، ضع department_id في جدول Employee كمفتاح أجنبي. في علاقة متعدد إلى متعدد، أضف جدول ربط بمفتاح أجنبي لكل طرف.'],
  schema: ['Create parent tables first, then tables that reference them. Give each row a primary key and make a foreign key NOT NULL if the relationship is required.',
    'أنشئ الجداول الرئيسية أولًا، ثم الجداول التي تشير إليها. عيّن مفتاحًا أساسيًا لكل سجل وأضف NOT NULL للمفتاح الأجنبي إذا كانت العلاقة إلزامية.'],
  seed: ['Insert parent rows before dependent rows. Use explicit column names, for example INSERT INTO Department (department_id) VALUES (1);. Then insert a dependent row using that same ID and check that an unknown ID is rejected.',
    'أدخل سجلات الجداول الرئيسية أولًا. اذكر أسماء الأعمدة صراحةً، مثل INSERT INTO Department (department_id) VALUES (1);. ثم أدخل سجلًا تابعًا بالمعرّف نفسه وتحقق من رفض معرّف غير موجود.'],
  queries: ['First decide what one output row represents. Join on the matching primary and foreign keys. Use WHERE to filter rows and GROUP BY for totals. Test a group with no matches using LEFT JOIN and COUNT(child_id).',
    'حدّد أولًا ما يمثّله كل سجل في النتيجة. اربط الجداول عبر المفتاح الأساسي والأجنبي. استخدم WHERE للتصفية وGROUP BY للتجميع. اختبر مجموعة بلا سجلات مطابقة باستخدام LEFT JOIN وCOUNT(child_id).'],
  normalization: ['Start with Enrollment(student_id, course_id, student_name, grade). In 1NF each field holds one value. In 2NF student_name moves to Student because it depends only on student_id, part of the composite key. In 3NF, if Student stores department_id and department_name, move department_name to Department because it depends on department_id. Practice by deciding where course_title belongs.',
    'ابدأ بجدول Enrollment(student_id, course_id, student_name, grade). في 1NF يحتوي كل حقل على قيمة واحدة. في 2NF ننقل student_name إلى Student لأنه يعتمد على student_id فقط، وهو جزء من المفتاح المركب. في 3NF ننقل department_name إلى Department إذا كان يعتمد على department_id. للتدريب حدّد أين تضع course_title.'],
  testing: ['Write the expected outcome first. Try a valid row, a duplicate primary key and a row that references a missing parent. Record which statements succeeded and which constraints rejected the invalid rows.',
    'اكتب النتيجة المتوقعة أولًا. جرّب سجلًا صالحًا ومفتاحًا أساسيًا مكررًا وسجلًا يشير إلى سجل رئيسي غير موجود. دوّن العبارات الناجحة والقيود التي رفضت السجلات غير الصالحة.'],
  programming: ['Before coding, write one input and its expected output. For a counting task, try input [2, 9, 12] and count values above 8. The expected result is 2. Start the counter at zero, visit each element once and increment only when the condition holds. Now substitute the rule and inputs from your task.',
    'قبل البرمجة اكتب مدخلًا والنتيجة المتوقعة. مثلًا عند عدّ القيم الأكبر من 8 في [2, 9, 12] تكون النتيجة 2. ابدأ العدّ من صفر، ومرّ على كل عنصر مرة واحدة، وزد العدّاد عند تحقق الشرط. طبّق الخطوات على الشرط والمدخلات في مهمتك.'],
  networking: ['List the required segments and host counts before assigning addresses. For example, a segment needing 20 hosts fits in a /27 with 32 addresses and 30 usable host addresses. Check that each proposed subnet has enough capacity and does not overlap another segment.',
    'اكتب الشبكات الفرعية وعدد الأجهزة في كل منها قبل توزيع العناوين. مثلًا شبكة تحتاج إلى 20 جهازًا يناسبها ‎/27‎، وفيها 32 عنوانًا منها 30 للأجهزة. تحقّق من سعة كل شبكة ومن عدم تداخل نطاقاتها.'],
  cloud: ['Draw the request path first. For example, a browser calls a web service, and the web service reads from a private database. Mark which component needs public access, where persistent data lives, and how you will test a successful request and a failed dependency.',
    'ارسم مسار الطلب أولًا. مثلًا يرسل المتصفح طلبًا لخدمة ويب، وتقرأ الخدمة من قاعدة بيانات خاصة. حدّد المكوّن الذي يحتاج وصولًا عامًا ومكان تخزين البيانات، ثم اكتب اختبارًا لطلب ناجح وآخر لتعطّل خدمة يعتمد عليها.'],
};

function conceptFor(text) {
  return concepts.find(([, pattern]) => pattern.test(text))?.[0];
}

function taskConcept(text) {
  if (/\berd\b|entity.relationship|\ber diagram\b/iu.test(text)) return 'erd';
  if (/create table|design .* tables/iu.test(text)) return 'schema';
  return conceptFor(text);
}

function assignmentTasks(document, passages) {
  const tasks = [];
  for (const { page, text } of document.pageTexts || [{ text: document.text }]) {
    const block = /^(?:required tasks|tasks|assignment tasks|المهام المطلوبة|المهام)\s*[:：]?\s*$(\s*[\s\S]*?)(?=^\s*(?:required deliverables|deliverables|submission|rubric|المخرجات|التسليم)\b|(?![\s\S]))/imu.exec(text)?.[1];
    if (!block) continue;
    for (const item of block.trim().split(/\n\s*(?:[•*-]|\d+[.)])\s+/u)) {
      const task = item.replace(/^\s*(?:[•*-]|\d+[.)])\s*/u, '').replace(/\s+/g, ' ').trim();
      if (task) tasks.push({ text: task, page });
    }
  }
  return tasks.length ? tasks : passages.filter(item => ['instructions', 'deliverables'].includes(item.key));
}

function dataModel(document) {
  const text = (document.pageTexts || [{ text: document.text }]).map(page => page.text).join('\n').replace(/\s+/g, ' ');
  const names = text.match(/related tables\s*:\s*([\w, ]+?)\./iu)?.[1]
    ?.split(/,\s*|\s+and\s+/iu).map(name => name.replace(/^and\s+/i, '').trim()).filter(name => /^[A-Z][A-Za-z]+$/.test(name)) || [];
  const singular = name => name.replace(/ies$/i, 'y').replace(/(?<!y)s$/i, '').toLowerCase();
  const relations = [];
  for (const parent of names) {
    for (const child of names.filter(name => name !== parent)) {
      const rule = new RegExp(`\\b${singular(parent)}\\s+(?:has many|(?:has many [a-z]+ and )?can (?:organize|have|contain|manage) many) ${child}\\b|\\b${singular(child)}\\s+(?:uses|belongs to|has) one ${singular(parent)}\\b`, 'i');
      if (rule.test(text)) relations.push({ parent, child, key: singular(parent) + '_id' });
    }
  }
  const junction = names.find(name => new RegExp(`\\breceive ${name} from multiple\\b`, 'i').test(text));
  const pair = junction && names.filter(name => new RegExp(`\\b${singular(name)} may book multiple|\\ban? ${singular(name)} may receive ${junction} from multiple\\b`, 'i').test(text));
  for (const parent of pair || []) relations.push({ parent, child: junction, key: singular(parent) + '_id' });
  return { names, relations, key: name => singular(name) + '_id' };
}

function modelExample(model, concept, ar) {
  const { names, relations, key } = model;
  if (!relations.length) return '';
  if (concept === 'foreign') {
    const { parent, child, key: column } = relations[0];
    return ar ? `في تصميمك، يشير ${child}.${column} إلى ${parent}.${column}، فيمنع حفظ سجل تابع لمعرّف غير موجود.`
      : `In your design, ${child}.${column} references ${parent}.${column}. Try inserting a ${child} row with an ID absent from ${parent} to test the constraint.`;
  }
  if (concept === 'erd') {
    return (ar ? 'الكيانات ومفاتيحها الأساسية' : 'Entities and their primary keys') + '\n' +
      names.map(name => `- ${name} (${key(name)})`).join('\n') + '\n' +
      relations.map(({ parent, child, key: column }) => `- ${parent} (1) → ${child} (N) · ${child}.${column} → ${parent}.${column}`).join('\n') +
      '\n' + (ar ? 'أضف سمات مثل الاسم أو التاريخ حسب الحاجة. تحقّق من الحد الأدنى لكل علاقة قبل رسم الترميز النهائي.'
        : 'Add descriptive attributes such as names or dates as needed. Check minimum cardinalities before drawing the final diagram.');
  }
  if (concept === 'queries') {
    const { parent, child, key: column } = relations[0];
    return `SELECT p.${column}, COUNT(c.${key(child)}) AS row_count\nFROM ${parent} AS p\nLEFT JOIN ${child} AS c ON c.${column} = p.${column}\nGROUP BY p.${column};`;
  }
  const pending = [...names];
  const created = [];
  const statements = [];
  if (!['seed', 'schema'].includes(concept)) return '';
  while (pending.length) {
    const index = pending.findIndex(name => relations.filter(item => item.child === name).every(item => created.includes(item.parent)));
    if (index === -1) return '';
    const [name] = pending.splice(index, 1);
    const parents = relations.filter(item => item.child === name);
    const columns = [`${key(name)} INTEGER PRIMARY KEY`];
    columns.push(...parents.map(item => `${item.key} INTEGER NOT NULL`));
    columns.push(...parents.map(item => `FOREIGN KEY (${item.key}) REFERENCES ${item.parent}(${item.key})`));
    statements.push(concept === 'seed'
      ? `INSERT INTO ${name} (${[key(name), ...parents.map(item => item.key)].join(', ')}) VALUES ${[1, 2, 3]
        .map(id => `(${[id, ...parents.map(() => id)].join(', ')})`).join(', ')};`
      : `CREATE TABLE ${name} (\n  ${columns.join(',\n  ')}\n);`);
    created.push(name);
  }
  if (concept === 'seed') return [ar ? 'تعمل هذه البيانات التجريبية مع المخطط الأولي في قاعدة فارغة.' : 'Run these sample inserts against the starter schema in an empty database.', ...statements].join('\n\n');
  return [ar ? 'هذا مخطط أولي. نفترض أن كل سجل تابع يجب أن يشير إلى سجل رئيسي. أضف أعمدة الأسماء والتواريخ وقيد منع الحجز المكرر إذا كانت تلك قاعدة العمل.'
    : 'This is a starter schema. It assumes every child row needs a parent. Add name and date columns and a uniqueness constraint for repeat bookings if the business rules require it.', ...statements].join('\n\n');
}

function tutoringRequest(question, context) {
  const text = normalize(question);
  const active = context.assignmentTutor;
  const assignment = actions.assignment.test(text) || actions.reference.test(text);
  const topic = conceptFor(text);
  const review = actions.review.test(text) || (active?.awaitingReview && /[:=]|\b(?:select|create|one.to.one|many.to.many)\b|علاق[هة]/iu.test(text));
  const language = requestedLanguage(text);
  const next = actions.next.test(text.replace(/\s+(?:in (?:arabic|english)|ب(?:اللغ[هة]\s+)?(?:العربي[هة]?|الانجليزي[هة]?|الانكليزي[هة]?))(?=[.!؟?\s]*$)/iu, ''));
  const numbered = text.match(/\b(?:task|step)\s*(\d+)|(?:الخطو[هة]|المهم[هة])\s*(\d+)/iu);
  const first = /\bfirst (?:step|task)\b|(?:الخطو[هة]|المهم[هة]) الاول[ىي]/iu.test(text);
  const previous = /\b(?:previous|earlier) (?:task|step)\b|(?:الخطو[هة]|المهم[هة]) السابق[هة]/iu.test(text);
  const restate = /\b(?:explain|clarify) (?:that|this|it|the (?:current )?(?:step|task))\b|اشرح (?:هذا|هذي|الخطو[هة]|المهم[هة])/iu.test(text);
  if (/\b(?:quiz|gpa|cgpa|graduation|prerequisites?)\b|المعدل|التخرج|اختبار/iu.test(text) && !assignment) return null;
  if (review && !assignment && !active && context.document?.type === 'quiz') return null;
  const start = actions.solve.test(text) && (assignment || /^(?:help me )?(?:solve|slove|sovle|work through) (?:it|this)|^(?:خلنا |ساعدني )?(?:نحل|حل)(?:ه|ها)?(?: معي)?[.!؟?]*$/iu.test(text));
  const outline = /course outline|خط[هة] المقرر/iu.test(text);
  if (outline && !assignment && !start) return null;
  if (!start && !review && /\b(?:deadlines?|rubric|requirements?|deliverables?|weights?|study plan)\b|التسليم|معايير التصحيح|المتطلبات|خطة مذاكر[هة]/iu.test(text)) return null;
  if (!start && !(review && (active || assignment)) && !(active && (next || language || numbered || first || previous || restate || topic)) &&
      !(topic && context.courseDocuments?.assignment && /\b(?:help|show|design|write|explain)\b|اشرح|ساعد/iu.test(text))) return null;
  if (active && language && !topic && !next && !review && !numbered && !first && !previous && !start) {
    return { language, restate: true };
  }
  return { topic, review, next, numbered, first, previous, start, language, assignment, restate };
}

function tutorAssignment(question, language, context, rows, cite, followUp) {
  const request = followUp && context.assignmentTutor
    ? { next: followUp === 'next', restate: followUp !== 'next' }
    : tutoringRequest(question, context);
  if (!request) return null;
  const ar = language === 'ar';
  const reply = (answer, needsSupport = false) => ({ answer, intents: ['document', 'assignment_tutoring'], needsSupport });
  const document = context.courseDocuments?.assignment;
  if (!document) return reply(ar ? 'أرفق وصف التكليف لنبدأ معًا.' : 'Attach the Assignment Brief so we can start together.');
  const tasks = assignmentTasks(document, rows.filter(item => item.type === 'assignment'));
  if (!tasks.length) return reply(ar ? 'ألصق نص أول مهمة لنحلّها معًا.' : 'Paste the first task so we can work through it together.', true);
  const state = context.assignmentTutor ||= { step: 0 };
  state.language = language;
  const last = tasks.length - 1;
  const chosen = request.numbered && Number(request.numbered[1] || request.numbered[2]) - 1;
  if (request.numbered && (chosen < 0 || chosen > last)) return reply(ar ? `الملف يتضمن ${tasks.length} مهام.` : `I found ${tasks.length} tasks in the brief.`, true);
  if (request.next && state.step === last) return reply(ar ? 'وصلنا إلى آخر مهمة. أرسل حلك لنراجعه.' : 'We reached the final task. Share your work for a review.');
  const direct = request.review || !request.topic ? -1 : request.topic === 'schema'
    ? tasks.findIndex(task => /create table|انشاء الجداول/iu.test(normalize(task.text)))
    : tasks.findIndex(task => taskConcept(task.text) === request.topic);
  const moved = request.next || request.numbered || request.first || request.previous || direct >= 0 && Boolean(request.topic) && !request.review;
  if (request.next) state.step++;
  else if (request.numbered) state.step = chosen;
  else if (request.first) state.step = 0;
  else if (request.previous) state.step = Math.max(0, state.step - 1);
  else if (!request.review && request.topic && direct >= 0) state.step = direct;
  const task = tasks[state.step];
  const ref = cite({ ...task, type: 'assignment' });
  const topic = request.topic || (!moved && state.topic) || taskConcept(task.text);
  state.topic = topic;
  const model = dataModel(document);
  if (request.review) {
    const attempt = question.match(/(?:\bSELECT\b[\s\S]+|\bCREATE TABLE\b[\s\S]+|(?:my (?:answer|solution)|حلي|إجابتي)\s*[:：]\s*([\s\S]+))/iu);
    state.awaitingReview = !attempt;
    if (!attempt) return reply(ar ? `أرسل مسودة حلك للمهمة ${state.step + 1} وسأراجعها معك. ${ref}`
      : `Paste your draft for step ${state.step + 1} and I’ll review it with you. ${ref}`);
    const draft = attempt[0];
    const unfiltered = /\bselect\b/i.test(draft) && !/\bwhere\b/i.test(draft);
    const correction = unfiltered ? (ar ? 'استعلام SELECT يعيد جميع الصفوف المطابقة للربط. إذا كان السؤال يطلب مجموعة محددة، أضف WHERE على العمود المناسب ثم اختبر صفًا مطابقًا وآخر غير مطابق.'
      : 'Your SELECT has no WHERE filter. If the task asks for a specific group, filter the appropriate column and test one matching row and one nonmatching row.')
      : (ar ? 'قارن المسودة بمتطلب المهمة التالي، ثم اختبر حالة عادية وحالة حدّية ودوّن النتيجة الفعلية.' : 'Compare the draft against the requirement below, then run one normal case and one edge case and record the actual output.');
    return reply(`${correction}\n\n${task.text} ${ref}`);
  }
  if (!request.restate) delete state.awaitingReview;
  const example = modelExample(model, topic, ar);
  const relationship = topic === 'erd' && /\bfirst relationship\b|اول علاق[هة]/iu.test(normalize(question)) && model.relations[0];
  if (relationship) {
    const { parent, child, key } = relationship;
    return reply(ar ? `العلاقة الأولى واحد إلى متعدد. يمكن أن يرتبط سجل واحد في ${parent} بعدة سجلات في ${child}. ضع المفتاح ${key} في ${child} للإشارة إلى ${parent}. ${ref}`
      : `The first relationship is one-to-many. One ${parent} row can have many ${child} rows. Put ${key} on ${child} so each row points to its parent in ${parent}. ${ref}`);
  }
  let explanation = teaching[topic]?.[ar ? 1 : 0] || (ar
    ? 'حدّد المدخلات والمخرج المطلوب أولًا. اختر حالة صغيرة، واكتب ماذا يدخل إليها وما النتيجة المتوقعة، ثم قارنها بمتطلب المهمة.'
    : 'Identify the inputs and required output. Choose one small case, write its input and expected result, then compare that result with the task requirement.');
  const relation = model.relations[0];
  if (followUp === 'simple' && ['schema', 'foreign', 'erd'].includes(topic) && relation) {
    const { parent, child, key } = relation;
    explanation = ar ? `ابدأ بجدول ${parent}، ثم أنشئ جدول ${child}. ضع ${key} في الجدول الثاني حتى تعرف إلى أي سجل في ${parent} ينتمي كل سجل فيه.`
      : `Create ${parent} first, then ${child}. Put ${key} in ${child} so each row can point to its matching row in ${parent}.`;
  }
  if (followUp === 'example' && ['schema', 'foreign', 'erd'].includes(topic) && relation) {
    const { parent, child, key } = relation;
    explanation = ar ? `لنفترض أن ${parent} يحتوي على سجل معرّفه 7. إذا كان ${child} يحتوي على سجل قيمة ${key} فيه هي 7، فالسجلان مرتبطان. جرّب 99 بدلًا من 7 عند عدم وجود سجل بهذا المعرّف، وسترفض قاعدة البيانات الإدخال إذا كان قيد المفتاح الأجنبي مفعّلًا.`
      : `Suppose ${parent} has a row with ID 7. A ${child} row with ${key} set to 7 links to that row. Try 99 when no such parent exists, and the foreign-key constraint rejects it.`;
  }
  const heading = ar ? `الخطوة ${state.step + 1} من ${tasks.length}` : `Step ${state.step + 1} of ${tasks.length}`;
  const title = document.text?.match(/^\s*(.+?)\s*\/\s*(.+)\s*$/m)?.[2];
  const opening = request.start && title ? (ar ? `لنبدأ مشروع ${title.trim()}.` : `Let’s work on ${title.trim()}.`) : '';
  const arabicTaskLabels = {
    erd: 'رسم مخطط الكيانات والعلاقات وتحديد المفاتيح',
    schema: 'تصميم الجداول وتحديد المفاتيح والقيود',
    seed: 'إضافة بيانات للتجربة وتهيئة الجداول للاستعلام',
    queries: 'كتابة الاستعلامات والتحقق من نتائجها',
    normalization: 'تطبيق التطبيع وتوضيح الاعتماد بين الأعمدة',
    testing: 'اختبار الحل وتوثيق النتائج',
  };
  const taskLabel = ar && !/\p{Script=Arabic}/u.test(task.text) ? arabicTaskLabels[taskConcept(task.text)] || task.text : task.text;
  return reply([opening, `${heading} · ${taskLabel} ${ref}`, explanation, example,
    request.start ? (ar ? 'جرّب هذه البداية، ثم قل «كمل» للانتقال إلى المهمة التالية.' : 'Try this starting point, then say “continue” to move to the next task.') : ''].filter(Boolean).join('\n\n'));
}

module.exports = { tutorAssignment, tutoringRequest, actions, teaching, conceptFor };
