const request = require('supertest');
const crypto = require('crypto');
const {app, UserModel, StudentSessionModel, AcademicRecordModel, DemoAcademicRecordModel} = require('./index');
const cookie = 'student_support_student_session=' + 'b'.repeat(64);
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const {extractPdf} = require('./advisor/pdf');
const fs = require('node:fs');
const path = require('node:path');

// Minimal PDF fixture with correct xref offsets. Kept in memory; no user documents are written.
function textPdf(text) {
  const lines = text.split("\n").map(line => `(${line.replace(/[\\()]/g, "\\$&")}) Tj`);
  const stream = `BT /F1 12 Tf 14 TL 40 740 Td ${lines.join(" T* ")} ET`;
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objects.forEach((object,index) => {offsets.push(Buffer.byteLength(pdf));pdf += `${index+1} 0 obj\n${object}\nendobj\n`;});
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 6\n0000000000 65535 f \n${offsets.slice(1).map(n => String(n).padStart(10,'0') + ' 00000 n \n').join('')}trailer\n<< /Root 1 0 R /Size 6 >>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(pdf);
}
describe('authenticated advisor routes', () => {
  beforeEach(() => {
    jest.spyOn(StudentSessionModel,'findOne').mockResolvedValue({_id:'advisor-session',tokenHash:hash('b'.repeat(64)),studentId:'one',credentialHash:hash('undefined')});
    jest.spyOn(UserModel,'findOne').mockResolvedValue({_id:'one',email:'one@utas.edu.om',role:'student'});
    jest.spyOn(AcademicRecordModel,'findOne').mockResolvedValue({verified:true,academicLevel:'Diploma',semesters:[{semester:'1',cgpa:2.3,courses:[]}]});
    jest.spyOn(DemoAcademicRecordModel,'findOne').mockResolvedValue(null);
  });
  afterEach(() => jest.restoreAllMocks());
  test.each([
    ["معدلي 2.10 وخلصت 45 ساعة وباقي لي 60 ساعة، كم لازم أجيب عشان أوصل 3؟", 'ar'],
    ["معدلي التراكمي الحالي 2.10، وعدد الساعات المكتملة 45، وعدد الساعات المتبقية 60، والمعدل المستهدف 3.00. احسب المعدل المطلوب.", 'ar'],
    ["My current GPA is 2.10. I have completed 45 credit hours and have 60 remaining credit hours. What GPA do I need to achieve a cumulative GPA of 3.00?", 'en'],
  ])('extracts both credit totals and target in %s', async (question, language) => {
    AcademicRecordModel.findOne.mockResolvedValue(null);
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const { body } = await request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language: 'auto' });
    expect(body).toMatchObject({ language, intents: ['gpa_planning'] });
    expect(body.answer).toContain('3.675 (≈ 3.68)');
    expect(body.answer).toContain('(3.00 × (45 + 60) − 2.10 × 45) ÷ 60');
  });

  test.each([
    ['معدلي 2.10 وباقي لي 60 ساعة، كم لازم أجيب عشان أوصل 3؟', '45 ساعة'],
    ['My GPA is 2.10 with 60 remaining credit hours. Target GPA 3.', '45 credit hours'],
    ['معدلي ٢٫١٠ وأريد أوصل ٣، باقي لي ٦٠ ساعة', '٤٥ ساعة'],
  ])('retains the missing credit field across a short reply %s', async (question, reply) => {
    AcademicRecordModel.findOne.mockResolvedValue(null);
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const ask = text => request(app).post('/student/chatbot').set('Cookie', cookie).send({ question: text, language: 'auto' });
    const first = await ask(question);
    expect(first.body.answer).toMatch(/completed credits count|الساعات المكتملة المحتسبة/);
    const next = await ask(reply);
    expect(next.body).toMatchObject({ conversationId: first.body.conversationId, intents: ['gpa_planning'] });
    expect(next.body.answer).toContain('3.675 (≈ 3.68)');
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    expect((await ask(reply)).body.answer).not.toContain('3.675');
  });

  test.each([
    ['بناءً على معدلي ودرجاتي وش تنصحني؟', 'ar', 'قارن نتائجك'],
    ['Based on my GPA and grades, what do you recommend?', 'en', 'Compare recent results'],
  ])('uses dashboard recommendations for %s', async (question, language, advice) => {
    const ask = () => request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language });
    const response = await ask();
    expect(response.body.answer).toContain('2.30');
    expect(response.body.answer).toContain(advice);
    AcademicRecordModel.findOne.mockResolvedValue(null);
    const missing = await ask();
    expect(missing.body.needsSupport).toBe(true);
    expect(missing.body.answer).not.toContain('2.30');
  });
  (process.env.POSTER_DAY_PDF_DIR ? test : test.skip)('tutors the existing Poster Day PDFs over authenticated HTTP', async () => {
    const { DatabaseSync } = require('node:sqlite');
    const ask = async (question, language = 'auto') => {
      const response = await request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language });
      expect(response.status).toBe(200);
      expect(response.body.answer).not.toMatch(/No AI provider|developer instructions|DEMO|graduation/i);
      return response.body;
    };
    const upload = async (filename, type) => {
      const bytes = fs.readFileSync(path.join(process.env.POSTER_DAY_PDF_DIR, `PosterDay_${filename}.pdf`));
      const response = await request(app).post('/student/chatbot/document').set('Cookie', cookie)
        .set('Content-Type', 'application/pdf').send(bytes);
      expect(response.body).toMatchObject({ success: true, type, extractable: true });
    };
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    await upload('Assignment_Brief', 'assignment');
    const start = (await ask('solve the assignment with me')).answer;
    expect(start).toMatch(/Step 1 of 6.*Assignment Brief, p\. 1/);
    expect(start).toContain('Clubs (1) → Events (N) · Events.club_id → Clubs.club_id');
    expect(start).toContain('Bookings.event_id → Events.event_id');
    expect(start).not.toMatch(/checklist|30%|December/i);
    expect((await ask('Explain the first step.')).answer).toContain('Step 1 of 6');
    expect((await ask('Help me design the ER diagram.')).answer).toContain('Venues (1) → Events (N)');
    const sql = (await ask('Now show me the SQL.')).answer.match(/CREATE TABLE \w+ \([\s\S]*?\n\);/g);
    expect(sql).toHaveLength(5);
    const db = new DatabaseSync(':memory:');
    try {
      db.exec(sql.join('\n'));
      expect(db.prepare('PRAGMA foreign_key_list(Events)').all().map(row => row.table).sort()).toEqual(['Clubs', 'Venues']);
      expect(() => db.exec('INSERT INTO Events VALUES (1, 99, 99)')).toThrow(/FOREIGN KEY/);
    } finally { db.close(); }
    expect((await ask('Why do we need foreign keys?')).answer).toContain('nonexistent club ID');
    expect((await ask('Continue to the next step.')).answer).toContain('Step 4 of 6');
    expect(await ask('Explain that in Arabic.')).toMatchObject({ language: 'ar', answer: expect.stringContaining('الخطوة 4 من 6') });
    expect((await ask('كمل')).answer).toContain('الخطوة 5 من 6');
    expect((await ask('Review my solution')).answer).toContain('Paste your draft');
    expect((await ask('Check my answer: SELECT * FROM Members;')).answer).toContain('no WHERE filter');
    await upload('Course_Outline', 'outline');
    const multi = (await ask('Analyze both uploaded PDFs. Explain the requirements and create a 4-hour work plan.')).answer;
    expect(multi).toMatch(/Assignment Brief, p\. 1/);
    expect(multi).toMatch(/Course Outline, p\. 1/);
    expect(multi).toContain('README.pdf');
    expect([...multi.matchAll(/^- (\d+) min ·/gm)].reduce((sum, match) => sum + Number(match[1]), 0)).toBe(240);
    expect((await ask('Analyze both PDFs, help me start the assignment, and create a 4-hour work plan.')).answer).toContain('Work plan for 240 minutes');
    const study = (await ask('Summarize my course outline and explain the main topics I need to study.')).answer;
    expect(study).toMatch(/Final assessment\s+·\s+50%[\s\S]*A row represents one record[\s\S]*Normalization reduces repeated facts/);
    expect(study.split('\n').filter(line => /^(?:Table structure and keys|ER modeling and cardinality|SQL schema and constraints|SQL inserts and filtering|Joins and grouping|Normalization|Project testing) \[Course Outline, p\. 1\]$/.test(line)))
      .toHaveLength(7);
    expect(study).not.toMatch(/How many.*hours|study plan/i);
    expect((await ask('Create a study plan for my course outline')).answer).toContain('How many total hours');
    expect((await ask('3')).answer).toContain('180 minutes');
    expect((await ask('Teach me normalization from my course outline')).answer).toMatch(/Course Outline, p\. 1[\s\S]*depends on department_id/);
    expect((await ask('اشرح التطبيع من خطة المقرر')).answer).toMatch(/خطة المقرر، ص 1[\s\S]*ننقل department_name/);
    expect((await ask('اختبرني')).answer).toContain('سؤال تدريبي');
    expect((await ask('A')).answer).toMatch(/^صحيح/);
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    await upload('Corrected_Practice_Quiz', 'quiz');
    const review = (await ask('Check my corrected quiz and explain my mistakes.')).answer;
    expect(review).toMatch(/7 \/ 20 \[Quiz, p\. 1\][\s\S]*Q1[\s\S]*Q3[\s\S]*SELECT member_name FROM Members WHERE club_id = 5;[\s\S]*Q4/);
    expect(review).not.toMatch(/Q2/);
    expect((await ask('اشرح السؤال ٣')).answer).toContain('SELECT member_name');
    expect((await ask('Analyze my corrected quiz score.')).answer).toContain('7 out of 20 (35%)');
    expect((await ask('Quiz me based on my mistakes.')).answer).toMatch(/questions where you lost marks[\s\S]*member_id/);
    expect((await ask('A')).answer).toMatch(/^Correct\./);
    expect((await ask('Give me another practice question')).answer).toMatch(/club 5[\s\S]*B\) WHERE club_id = 5/);
    expect((await ask('A')).answer).toMatch(/^Review the rule below\./);
  }, 30000);

  test('an explicit language request overrides the selector and keeps the current task and short-follow-up language', async () => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    await request(app).post('/student/chatbot/document?type=assignment').set('Cookie', cookie)
      .set('Content-Type', 'application/pdf')
      .send(textPdf('Assignment Brief\nInstructions:\nCreate an ER diagram for the system.\nWrite SQL CREATE TABLE statements.'));
    const ask = async (question, language = 'en') => {
      const response = await request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language });
      return response.body;
    };
    expect((await ask('Solve the assignment with me')).answer).toMatch(/Step 1/);
    expect((await ask('Continue')).answer).toMatch(/Step 2/);
    expect(await ask('Explain this step in Arabic')).toMatchObject({
      language: 'ar', answer: expect.stringMatching(/الخطوة 2[\s\S]*أنشئ الجداول الرئيسية/),
    });
    expect(await ask('Explain this step')).toMatchObject({ language: 'ar', answer: expect.stringContaining('الخطوة 2') });
    for (const phrase of ['Explain it again', 'Explain this simply', 'What does this mean?', 'Give me an example', 'وضح أكثر', 'اشرح بطريقة أبسط']) {
      expect(await ask(phrase, 'ar')).toMatchObject({
        language: 'ar', answer: expect.stringContaining('الخطوة 2'), needsSupport: false,
      });
    }
    expect(await ask('اشرحها باللغة الإنجليزية')).toMatchObject({ language: 'en', answer: expect.stringContaining('Step 2') });
    expect(await ask('ليش نستخدم Foreign Key؟', 'auto')).toMatchObject({
      language: 'ar', answer: expect.stringContaining('المفتاح الأجنبي يربط'),
    });
    expect(await ask('Now explain in English', 'ar')).toMatchObject({
      language: 'en', answer: expect.stringMatching(/Step 2[\s\S]*A foreign key links/),
    });
  });

  test('re-explains ordinary guidance and document answers without an active tutor', async () => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const ask = async (question, language = 'en') => {
      const response = await request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language });
      expect(response.status).toBe(200);
      return response.body;
    };
    expect(await ask('Explain this in Arabic')).toMatchObject({
      language: 'ar', answer: 'أي نقطة تريد أن أشرحها؟ أرسل السؤال أو المقطع المقصود.', needsSupport: false,
    });
    expect((await ask('How is CGPA calculated?')).answer).toMatch(/grade points/i);
    expect(await ask('Explain this in Arabic')).toMatchObject({
      language: 'ar', intents: ['gpa'], answer: expect.stringMatching(/النقاط|نقاط/), needsSupport: false,
    });
    expect(await ask('Give me an example')).toMatchObject({
      language: 'ar', answer: expect.stringContaining('3.60'), needsSupport: false,
    });
    expect(await ask('Explain this in English', 'ar')).toMatchObject({
      language: 'en', answer: expect.stringMatching(/grade points/i), needsSupport: false,
    });
    await request(app).post('/student/chatbot/document?type=outline').set('Cookie', cookie)
      .set('Content-Type', 'application/pdf').send(textPdf('Course Outline\nTopics: Database normalization\nAssessment: Project 30%'));
    await ask('Summarize the course outline');
    expect(await ask('اشرح هذا بالعربي')).toMatchObject({
      language: 'ar', answer: expect.stringMatching(/الموضوعات[\s\S]*Database normalization.*خطة المقرر، ص 1/), needsSupport: false,
    });
    await ask('Build a study plan from the course outline with 3 hours');
    expect(await ask('Explain that in Arabic')).toMatchObject({
      language: 'ar', answer: expect.stringMatching(/180 دقيقة[\s\S]*Database normalization/), needsSupport: false,
    });
  });

  test('answers a fresh question with a stale conversation ID and clarifies only unresolved references', async () => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const ask = (question, conversationId) => request(app).post('/student/chatbot').set('Cookie', cookie)
      .set('Origin', 'http://localhost:3000').send({ question, conversationId, language: 'en' });
    const first = await ask('How is CGPA calculated?');
    expect(first.body.conversationId).toEqual(expect.any(String));
    const second = await ask('Explain this in Arabic', first.body.conversationId);
    expect(second.body).toMatchObject({ conversationId: first.body.conversationId, language: 'ar', needsSupport: false });
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const expired = await ask('Explain this in Arabic', first.body.conversationId);
    expect(expired.status).toBe(200);
    expect(expired.body).toMatchObject({ language: 'ar', needsSupport: false,
      answer: 'أي نقطة تريد أن أشرحها؟ أرسل السؤال أو المقطع المقصود.' });
    const standalone = await ask('How is CGPA calculated?', first.body.conversationId);
    expect(standalone.body.answer).toMatch(/grade points/i);
    expect(standalone.body.conversationId).not.toBe(first.body.conversationId);
    expect((await ask('Continue', first.body.conversationId)).body.answer).toBe('Which step or topic would you like to continue?');
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const fresh = await ask('Explain this in Arabic');
    expect(fresh.body.answer).toBe('أي نقطة تريد أن أشرحها؟ أرسل السؤال أو المقطع المقصود.');
    expect(fresh.body.conversationId).not.toBe(first.body.conversationId);
  });

  test('restores selected PDFs only through a fresh upload into the current session', async () => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const upload = () => request(app).post('/student/chatbot/document?type=assignment').set('Cookie', cookie)
      .set('Content-Type', 'application/pdf').send(textPdf('Assignment Brief\nTasks:\n- Create a diagram of the system.\n- Write SQL CREATE TABLE statements.'));
    const first = await upload();
    const ask = (question, conversationId, attachmentId) => request(app).post('/student/chatbot').set('Cookie', cookie)
      .send({ question, conversationId, ...(attachmentId ? { attachmentIds: [attachmentId] } : {}) });
    const started = await ask('Solve the assignment with me', undefined, first.body.attachmentId);
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const missing = await ask('Solve the assignment with me', started.body.conversationId, first.body.attachmentId);
    expect(missing.status).toBe(409);
    expect(missing.body).toMatchObject({ code: 'chat_documents_missing', missingAttachmentIds: [first.body.attachmentId] });
    const restored = await upload();
    expect(restored.body.attachmentId).not.toBe(first.body.attachmentId);
    const newAnswer = await ask('Solve the assignment with me', started.body.conversationId, restored.body.attachmentId);
    expect(newAnswer.body.answer).toContain('Step 1');
    expect((await ask('Continue', newAnswer.body.conversationId, restored.body.attachmentId)).body.answer).toContain('Step 2');
    expect((await ask('Check my quiz, calculate my score, and explain my mistakes.')).body).toMatchObject({
      answer: expect.stringContaining('Re-upload the corrected quiz PDF'), needsSupport: false,
    });
  });
  test.each([
    {
      language: 'en',
      request: "I'm struggling with Programming and Database. I can study 2 hours a day, 5 days a week. I have a Programming exam next week. Create a weekly study plan.",
      revision: 'Actually, 1 hour/day.',
      weekly: 'Switch to 2 hours a week. I want to practice daily.',
      day: 'Day', units: 'min', title: 'Weekly study schedule for',
      programming: 'Programming', database: 'Database', exam: 'Programming exam next week',
      exercises: /coding exercises[\s\S]*SQL queries[\s\S]*Revise key concepts[\s\S]*timed practice questions/i,
    },
    {
      language: 'ar',
      request: 'أعاني من البرمجة وقواعد البيانات. أقدر أذاكر ساعتين في اليوم، ٥ أيام في الأسبوع. عندي اختبار البرمجة الأسبوع القادم. اعمل جدول مذاكرة أسبوعي.',
      revision: 'الآن أقدر أذاكر ساعة واحدة في اليوم.',
      weekly: 'أقدر أذاكر ساعتين في الأسبوع. أريد أن أتدرب يوميًا.',
      day: 'اليوم', units: 'دقيقة', title: 'جدول مذاكرة أسبوعي لمدة',
      programming: 'البرمجة', database: 'قواعد البيانات', exam: 'اختبار البرمجة الأسبوع القادم',
      exercises: /تمارين برمجة[\s\S]*SQL[\s\S]*راجع المفاهيم[\s\S]*أسئلة اختبار بوقت محدد/,
    },
  ])('keeps daily and weekly study budgets distinct across $language follow-ups', async example => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const ask = question => request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language: example.language });
    const dayLine = new RegExp(`^${example.day} \\d+: (\\d+) ${example.units} — ${example.programming} (\\d+) ${example.units}.*?\\| ${example.database} (\\d+) ${example.units}`, 'gm');
    for (const [question, dayMinutes, total, programming, database] of [
      [example.request, 120, 600, 420, 180],
      [example.revision, 60, 300, 210, 90],
      [example.weekly, 24, 120, 84, 36],
    ]) {
      const response = await ask(question);
      expect(response.status).toBe(200);
      expect(response.body.intents).toEqual(['study_scheduling']);
      const { answer } = response.body;
      expect(answer).toContain(`${example.title} ${total}`);
      expect(answer).toContain(example.exam);
      expect(answer).toMatch(example.exercises);
      expect(answer).not.toMatch(/quiz|graduation|policy|which subjects|upcoming exams or deadlines|التخرج|اللائحة|أي المواد/iu);
      const rows = [...answer.matchAll(dayLine)].map(match => match.slice(1).map(Number));
      expect(rows).toHaveLength(5);
      for (const [dayTotal, p, db] of rows) {
        expect(dayTotal).toBe(dayMinutes);
        expect(p + db).toBe(dayTotal);
      }
      expect(rows.reduce(([all, p, db], row) => [all + row[0], p + row[1], db + row[2]], [0, 0, 0]))
        .toEqual([total, programming, database]);
    }
  });
  test('coaches immediately and builds a named weekly plan from authenticated follow-ups', async () => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const ask = question => request(app).post('/student/chatbot').set('Cookie', cookie).send({ question });
    const first = await ask("I'm struggling with my studies. Can you help me make a study plan?");
    expect(first.status).toBe(200);
    expect(first.body.intents).toEqual(['study_scheduling']);
    expect(first.body.answer).toMatch(/^Let’s start small[\s\S]*20 minutes[\s\S]*How many hours[\s\S]*which days[\s\S]*Which subjects[\s\S]*exams or deadlines/);
    expect(first.body.answer).not.toMatch(/graduation|curriculum|policy|award conditions/i);

    const availability = await ask('6 hours per week, Sunday, Tuesday and Thursday.');
    expect(availability.body.answer).toMatch(/360 minutes[\s\S]*Sunday: 120 min[\s\S]*Tuesday: 120 min[\s\S]*Thursday: 120 min/);
    expect(availability.body.answer).not.toMatch(/How many hours|which days/);
    const subjects = await ask('Calculus, Physics.');
    expect(subjects.body.answer).toMatch(/Calculus[\s\S]*Physics/);
    expect(subjects.body.answer).not.toContain('Which subjects');
    const exam = await ask('I have a Calculus exam on Wednesday.');
    expect(exam.body.intents).toEqual(['study_scheduling']);
    expect(exam.body.answer).toMatch(/Sunday: 120 min[^\n]*Calculus exam on Wednesday/);
    expect(exam.body.answer).not.toContain('Do you have any upcoming');
    const start = await ask('What should I do first?');
    expect(start.body.answer).toMatch(/^Start with this session:\nSunday: 120 min/);
    expect(start.body.answer).not.toContain('Thursday');
    const revision = await ask('I only have 3 hours now.');
    expect(revision.body.answer).toMatch(/180 minutes[\s\S]*Sunday: 60 min[\s\S]*Tuesday: 60 min[\s\S]*Thursday: 60 min/);
    expect(revision.body.answer).toContain('Calculus exam on Wednesday');
    expect(revision.body.answer).not.toMatch(/graduation|policy/i);
  });

  test('builds a bilingual study schedule with Arabic weekdays, hours and deadlines', async () => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const ask = question => request(app).post('/student/chatbot').set('Cookie', cookie).send({ question });
    const first = await ask('ساعدني في وضع خطة مذاكرة');
    expect(first.body).toMatchObject({ language: 'ar', intents: ['study_scheduling'] });
    expect(first.body.answer).toMatch(/20 دقيقة[\s\S]*كم ساعة[\s\S]*أي أيام[\s\S]*أي المواد[\s\S]*اختبارات/);
    const plan = await ask('عندي ٤ ساعات أسبوعيًا، الأحد والثلاثاء، أصعب مادة الرياضيات، عندي اختبار يوم الأربعاء');
    expect(plan.body).toMatchObject({ language: 'ar', intents: ['study_scheduling'] });
    expect(plan.body.answer).toMatch(/240 دقيقة[\s\S]*الأحد: 120 دقيقة[^\n]*اختبار يوم الأربعاء[\s\S]*الثلاثاء: 120 دقيقة[^\n]*الرياضيات/);
    expect(plan.body.answer).not.toMatch(/التخرج|اللائحة|كم ساعة/);
  });

  test('preserves explicit graduation and curriculum questions alongside personal study planning', async () => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const ask = question => request(app).post('/student/chatbot').set('Cookie', cookie).send({ question });
    const mixed = await ask('Can you help me make a study plan and what are the graduation requirements?');
    expect(mixed.body.intents).toEqual(['study_scheduling', 'graduation']);
    expect(mixed.body.answer).toMatch(/20 minutes[\s\S]*Award conditions/);
    const curriculum = await ask('What is the Fashion Design study plan?');
    expect(curriculum.body.intents).toEqual(['plan']);
    expect(curriculum.body.answer).toContain('CIFD1101');
    const resumed = await ask('Resume my study schedule. I have two hours per day on Monday and Wednesday, subjects: Chemistry, no exams.');
    expect(resumed.body.intents).toEqual(['study_scheduling']);
    expect(resumed.body.answer).toMatch(/240 minutes[\s\S]*Monday: 120 min[^\n]*Chemistry[\s\S]*Wednesday: 120 min/);
    expect(resumed.body.answer).not.toMatch(/graduation|CIFD1101|upcoming exams/i);
  });
  test('updates a single GPA projection input over authenticated follow-up turns', async () => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    AcademicRecordModel.findOne.mockResolvedValue(null);
    const ask = question => request(app).post('/student/chatbot').set('Cookie', cookie).send({ question });
    const first = await ask('معدلي الكلي الحين 2.5 وخلصت 45 ساعة محسوبة، وباقي لي 60 ساعة. إذا أريد أوصل 3.0 عند التخرج، كم معدل لازم أجيب؟');
    expect(first.body.answer).toContain('3.375');
    const revised = await ask('طيب إذا غيرت هدفي إلى 3.2 بدل 3.0، كم لازم أجيب في الساعات الباقية؟');
    expect(revised.status).toBe(200);
    expect(revised.body.intents).toEqual(['gpa_planning']);
    expect(revised.body.answer).toMatch(/2\.50[\s\S]*3\.20[\s\S]*45[\s\S]*60[\s\S]*3\.725/);
    const moreCredits = await ask('Actually, 75 credits left.');
    expect(moreCredits.body.intents).toEqual(['gpa_planning']);
    expect(moreCredits.body.answer).toMatch(/Target CGPA: 3\.20[\s\S]*Remaining GPA-counted credits: 75[\s\S]*3\.620/);
    const englishRevision = await ask('Set my goal to 3.1 instead of 3.2.');
    expect(englishRevision.body.intents).toEqual(['gpa_planning']);
    expect(englishRevision.body.answer).toMatch(/Target CGPA: 3\.10[\s\S]*3\.460/);
    const unrelated = await ask('كم ساعة مطلوبة للتخرج؟');
    expect(unrelated.body.intents).not.toContain('gpa_planning');
    expect(unrelated.body.intents).toContain('graduation');
  });
  test.each([
    ['معدلي الكلي الحين 2.5 وخلصت 45 ساعة محسوبة، وباقي لي 60 ساعة. إذا أريد أوصل 3.0 عند التخرج، كم معدل لازم أجيب؟', 'ar'],
    ['المعدل التراكمي الكلي تو ٢٫٥، ٤٥ ساعة محتسبة و٦٠ ساعة متبقية. احسب المعدل المطلوب لهدف ٣ قبل التخرج.', 'ar'],
    ['My overall CGPA is now 2.5 with 45 counted credits and 60 credits left. Calculate the average I need for target GPA 3.0 by graduation.', 'en'],
  ])('treats graduation as timing in a GPA projection for %s', async (question, language) => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    AcademicRecordModel.findOne.mockResolvedValue(null);
    const result = await request(app).post('/student/chatbot').set('Cookie', cookie).send({ question });
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ intents: ['gpa_planning'], language });
    expect(result.body.answer).toMatch(/2\.50[\s\S]*3\.00[\s\S]*45[\s\S]*60[\s\S]*3\.375/);
    expect(result.body.answer).not.toMatch(/كم معدلك التراكمي الحالي|What is your current cumulative GPA/);
  });

  test('preserves an explicit graduation question alongside a timed projection', async () => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    AcademicRecordModel.findOne.mockResolvedValue(null);
    const question = 'Calculate the GPA I need for target GPA 3.0 by graduation. What are the graduation requirements?';
    const result = await request(app).post('/student/chatbot').set('Cookie', cookie).send({ question });
    expect(result.body.intents).toEqual(expect.arrayContaining(['gpa_planning', 'graduation']));
  });
  test.each([
    ['استخدم معدلي التراكمي الكلي ٢٫٥٠ من السجل التجريبي. عندي ٤٥ ساعة مكتملة محتسبة في المعدل، وباقي لي ٦٠ ساعة. كم لازم أجيب عشان أوصل Overall CGPA إلى ٣٫٠؟', 'ar'],
    ['My overall CGPA is currently 2.50. With 45 completed GPA-counted credits and 60 credits left, calculate the required average for a target overall CGPA of 3.0.', 'en'],
  ])('extracts four projection inputs independently for %s', async (question, language) => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    AcademicRecordModel.findOne.mockResolvedValue(null);
    const response = await request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language });
    expect(response.status).toBe(200);
    expect(response.body.answer).toMatch(/2\.50[\s\S]*3\.00[\s\S]*45[\s\S]*60[\s\S]*3\.375/);
    expect(response.body.answer).not.toMatch(/كم معدلك التراكمي الحالي|What is your current cumulative GPA/);
  });

  test('offers the displayed demo GPA as hypothetical and retains inputs through confirmation', async () => {
    UserModel.findOne.mockResolvedValue({_id:'one',email:'one@utas.edu.om',role:'student',isDemo:true});
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    AcademicRecordModel.findOne.mockResolvedValue({
      sourceKind: 'demo', verified: false, semesters: [{ cgpa: 2.5, lcgpa: 2.1, courses: [] }],
    });
    const ask = question => request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language: 'ar' });
    expect((await ask('كم معدلي التراكمي الكلي المسجل؟')).body.answer).toMatch(/2\.50/);
    const draft = (await ask('وش تحتاج لحساب الوصول إلى هدف ٣٫٠ باستخدام هذا المعدل؟')).body;
    expect(draft.intents).toContain('gpa_planning');
    expect(draft.answer).toMatch(/السجل التجريبي 2\.50.*افتراضي/);
    expect((await ask('٤٥ ساعة محتسبة و٦٠ ساعة متبقية')).body.answer).not.toMatch(/3\.375/);
    const confirmed = (await ask('اعتمد المعدل التجريبي')).body;
    expect(confirmed.answer).toMatch(/افتراضية فقط[\s\S]*3\.375/);
  });

  test('uses explicit new inputs instead of the prior demo baseline and target', async () => {
    UserModel.findOne.mockResolvedValue({_id:'one',email:'one@utas.edu.om',role:'student',isDemo:true});
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    AcademicRecordModel.findOne.mockResolvedValue({
      sourceKind: 'demo', verified: false, semesters: [{ cgpa: 2.5, courses: [] }],
    });
    const ask = question => request(app).post('/student/chatbot').set('Cookie', cookie).send({ question });
    await ask('Show my recorded Overall CGPA');
    const draft = (await ask('Project my Overall CGPA with target GPA 3.0 and 45 counted credits and 60 credits left')).body;
    expect(draft.answer).toMatch(/demo record shows 2\.50/);
    const result = (await ask('My overall CGPA is 2.40 and target GPA is 3.20')).body;
    expect(result.answer).toMatch(/2\.40[\s\S]*3\.20[\s\S]*3\.800/);
    expect(result.answer).not.toMatch(/demo record shows|What is your current cumulative GPA/);
  });

  test('reuses an explicitly displayed verified level GPA without mixing in overall GPA', async () => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    AcademicRecordModel.findOne.mockResolvedValue({
      verified: true, semesters: [{ cgpa: 2.1, lcgpa: 2.5, courses: [] }],
    });
    const ask = question => request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language: 'en' });
    expect((await ask('Show my recorded Level CGPA')).body.answer).toMatch(/Level GPA: 2\.50/);
    const result = (await ask('Using that GPA, what average is required to reach 3.0 with 45 counted credits and 60 credits left?')).body;
    expect(result.answer).toMatch(/Level CGPA[\s\S]*3\.375/);
    expect(result.answer).not.toContain('What is your current cumulative GPA?');
  });
  test.each([
    ['ليش يظل Overall CGPA منخفض بعد ما يتحسن معدلي الفصلي؟', 'auto', 'ar', /الساعات السابقة المحتسبة/],
    ['Why might my cumulative GPA barely move after a better semester?', 'auto', 'en', /Earlier GPA-counted credits/],
    ['ويش أسوي عشان أرفع Level CGPA وOverall CGPA؟', 'auto', 'ar', /المقررات المحتسبة في ذلك المستوى/],
    ['وش أسوي عشان أحسن Level CGPA وOverall CGPA؟', 'en', 'en', /For Level CGPA/],
    ['How do I boost my overall GPA?', 'ar', 'ar', /لرفع التراكمي الكلي/],
  ])('answers GPA guidance before requesting personal inputs for %s', async (question, preference, language, evidence) => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const result = await request(app).post('/student/chatbot').set('Cookie', cookie)
      .send({ question, language: preference });
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ intents: ['gpa'], language });
    expect(result.body.answer).toMatch(evidence);
    expect(result.body.answer).not.toMatch(/2\.30|كم معدلك|What is your current cumulative GPA/);
  });

  test('starts a projection only on request and leaves it for a conceptual turn', async () => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const ask = question => request(app).post('/student/chatbot').set('Cookie', cookie).send({ question });
    expect((await ask('How can I boost my GPA?')).body.intents).toEqual(['gpa']);
    expect((await ask('Can you project my Level CGPA?')).body.answer).toMatch(/only the points and credits that count toward that level/);
    expect((await ask('Why does Overall CGPA move more slowly than Semester GPA?')).body.answer)
      .toMatch(/Earlier GPA-counted credits/);
    expect((await ask('counted credits 30 and remaining credits 15')).body.intents).not.toContain('gpa_planning');
    expect((await ask('كم معدلي التراكمي المسجل؟')).body.answer).toMatch(/2\.30/);
  });
  test.each([
    ['How can I improve my mark in this quiz? What is the prerequisite for CSIS2202?',
      ['assessment', 'prerequisites'], [/instructor feedback/i, /CSIS2101 and CSWD2101/]],
    ['كيف أنظم وقتي؟ ما هي شروط الغياب؟',
      ['time_management', 'attendance'], [/ثلاث/, /20%/]],
    ['What is my current CGPA? How is the cumulative GPA calculated?',
      ['gpa'], [/Overall CGPA: 2\.30/, /Divide included grade points by included credits/]],
    ['How many courses remaining? What is the prerequisite for CSIS2202?',
      ['registration', 'prerequisites'], [/complete course outcomes and study-plan requirements/, /CSIS2101 and CSWD2101/]],
  ])('composes independent requests through the student API for %s', async (question, intents, evidence) => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const result = await request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language: 'auto' });
    expect(result.status).toBe(200);
    expect(result.body.intents).toEqual(expect.arrayContaining(intents));
    for (const expected of evidence) expect(result.body.answer).toMatch(expected);
    expect(result.body.answer).not.toMatch(/https?:\/\/|www\./);
  });
  // Published pilot utterances, Nadir et al., Technologies (2025), sections 6.5–6.7, CC BY 4.0.
  // https://doi.org/10.3390/technologies13090416
  test.each(['My major', 'My specialization'])('clarifies an ambiguous real pilot utterance %s', async question => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const result = await request(app).post('/student/chatbot').set('Cookie', cookie).send({ question });
    expect(result.body).toMatchObject({ intents: [], needsSupport: true });
    expect(result.body.answer).toContain('What would you like help with?');
    expect(result.body.answer).not.toMatch(/2\.30|\bCGPA\b|spaced revision/i);
  });
  test('answers all five concerns from the reported multi-intent student question', async () => {
    AcademicRecordModel.findOne.mockResolvedValue(null);
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const question = "I'm a Software Engineering student, and I failed two courses this semester. One of them is a prerequisite for a course I want to register for next semester. My GPA has dropped, and I'm worried about delaying my graduation. What should I do to improve my academic performance? Can I register for the new course even though I failed its prerequisite?";
    const result = await request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language: 'auto' });
    expect(result.status).toBe(200);
    expect(result.body.intents).toEqual(expect.arrayContaining([
      'failed_course_recovery', 'gpa_planning', 'prerequisites', 'graduation', 'academic_performance_improvement',
    ]));
    const { answer } = result.body;
    expect(answer).toMatch(/Article 22[\s\S]*non-absence failure[\s\S]*approval/);
    expect(answer).toMatch(/Article 32.*failed compulsory course must be repeated/);
    expect(answer).toMatch(/graduation date depends on/);
    expect(answer).toMatch(/GPA-counted credits/);
    expect(answer).toMatch(/feedback[\s\S]*weekly/);
    expect(answer).toMatch(/codes for the failed courses and the course you want to register for/);
    expect(answer).not.toMatch(/https?:\/\/|www\./);
    expect(result.body).not.toHaveProperty('citations');
  });
  test('uses verified plan links in Arabic without promising registration approval', async () => {
    AcademicRecordModel.findOne.mockResolvedValue({
      verified: true, studyPlanVerified: true,
      studyPlan: [{ courseCode: 'SE101', prerequisites: [] }, { courseCode: 'SE201', prerequisites: ['SE101'] }],
      semesters: [{ courses: [{ courseCode: 'SE101', status: 'failed' }] }],
    });
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const question = 'أنا طالب هندسة برمجيات ورسبت في مادتين. وحدة متطلب سابق لمقرر أريد أسجله. معدلي نزل وخايف يتأخر التخرج. كيف أحسن أدائي وهل أقدر أسجل المقرر؟';
    const result = await request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language: 'auto' });
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ language: 'ar', needsSupport: true });
    expect(result.body.intents).toEqual(expect.arrayContaining([
      'failed_course_recovery', 'gpa_planning', 'prerequisites', 'graduation', 'academic_performance_improvement',
    ]));
    expect(result.body.answer).toMatch(/للمادة 22[\s\S]*الموافقات اللازمة/);
    expect(result.body.answer).toMatch(/خطتك المعتمدة أن SE101 متطلب سابق لـ SE201/);
    expect(result.body.answer).toMatch(/للمادة 32/);
    expect(result.body.answer).not.toMatch(/https?:\/\/|www\./);
  });
  const naturalArabicGpaQuestion = 'عندي 45 ساعة معتمدة محسوبة في المعدل، وباقي لي 60 ساعة. كم معدل لازم أجيب في الساعات الباقية عشان أوصل إلى 3.0؟';
  test.each([
    [naturalArabicGpaQuestion, 'ar'],
    ['I have 45 completed credits that count toward my GPA and 60 credits left. What GPA do I need to reach 3.0?', 'en'],
    ['عندي ٤٥ GPA-counted credits وباقي لي ٦٠ ساعة. وش المعدل المطلوب عشان أوصل إلى ٣٫٠؟', 'ar'],
  ])('accepts natural credit wording and asks only for the missing GPA for %s', async (question, language) => {
    AcademicRecordModel.findOne.mockResolvedValue(null);
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const ask = question => request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language: 'auto' });
    const first = await ask(question);
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ intents: ['gpa_planning'], language });
    expect(first.body.answer).toMatch(/3\.00[\s\S]*45[\s\S]*60/);
    expect(first.body.answer.split('\n').at(-1)).toBe(language === 'ar'
      ? 'كم معدلك التراكمي الحالي؟' : 'What is your current cumulative GPA?');
    const invalid = await ask('4.10');
    expect(invalid.body.answer).toMatch(/0.*4/);
    const next = await ask(language === 'ar' ? '٢٫١٠' : '2.10');
    expect(next.body).toMatchObject({ intents: ['gpa_planning'], language });
    expect(next.body.answer).toMatch(/3\.675.*4\.00/);
    expect(next.body.answer).toContain('(3.00 × (45 + 60) − 2.10 × 45) ÷ 60');
    expect(next.body.answer).not.toMatch(/https?:\/\/|www\./);
  });
  test('reuses the student-stated GPA from an earlier turn in the authenticated session', async () => {
    AcademicRecordModel.findOne.mockResolvedValue(null);
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const ask = question => request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language: 'auto' });
    await ask('معدلي التراكمي 2.10');
    await ask('ما هي شروط التخرج؟');
    const result = await ask(naturalArabicGpaQuestion);
    expect(result.body).toMatchObject({ intents: ['gpa_planning'], language: 'ar' });
    expect(result.body.answer).toMatch(/3\.675.*4\.00/);
  });
  test.each([
    ['How is the cumulative GPA calculated?', 'en', /Divide included grade points by included credits/],
    ['ما هي طريقة حساب المعدل التراكمي؟', 'ar', /تقسم نقاط التقدير/],
  ])('returns verified academic guidance without external source links for %s', async (question, language, evidence) => {
    const result = await request(app).post('/student/chatbot').set('Cookie', cookie).send({ question, language });
    expect(result.status).toBe(200);
    expect(result.body.answer).toMatch(evidence);
    expect(result.body).not.toHaveProperty('citations');
    expect(result.body).not.toHaveProperty('sources');
    expect(result.body.answer).not.toMatch(/https?:\/\/|www\.|\.pdf\b/i);
  });
  test.each([
    ['معدلي التراكمي 2.1 وأريد أرفعه إلى 3.0، كيف أقدر أسوي هذا؟', 'ar'],
    ['معدلي الحالي ٢٫١، كيف أرفع معدلي إلى ٣٫٠؟', 'ar'],
    ['تراكمي ٢٫١ وأبيه يوصل ٣، ويش أسوي؟', 'ar'],
    ['الـ CGPA مالي 2.1 وأريد أرفعه إلى 3.0، كيف؟', 'ar'],
    ['My cumulative GPA is 2.1 and I want to raise it to 3.0. How can I do that?', 'en'],
    ['How can I raise my CGPA from 2.1 to 3.0?', 'en'],
  ])('routes GPA improvement through the authenticated API for %s', async (question, language) => {
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    AcademicRecordModel.findOne.mockResolvedValue({ verified: true, semesters: [{ cgpa: 2.5, courses: [] }] });
    const result = await request(app).post('/student/chatbot').set('Cookie', cookie).send({ question });
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ intents: ['gpa_planning'], language });
    expect(result.body.answer).toMatch(/2\.10[\s\S]*3\.00[\s\S]*2\.50/);
    expect(result.body.answer).toMatch(language === 'ar' ? /أي قيمة تريد للحساب الافتراضي/ : /Which value should I use for the hypothetical calculation/);
    expect(result.body.answer).not.toMatch(/المطلوب تقريبًا|average needed/i);
  });
  test('demo GPA is displayed with provenance only when the student asks to view it', async () => {
    UserModel.findOne.mockResolvedValue({_id:'one',email:'one@utas.edu.om',role:'student',isDemo:true});
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    AcademicRecordModel.findOne.mockResolvedValue({
      sourceKind: 'demo', verified: false, semesters: [{ cgpa: 2.5, semesterGPA: 2.4, lcgpa: 2.5, courses: [] }],
    });
    const ask = question => request(app).post('/student/chatbot').set('Cookie', cookie).send({ question });
    const plan = await ask('معدلي التراكمي 2.1 وأريد أرفعه إلى 3.0، كيف أقدر أسوي هذا؟');
    expect(plan.status).toBe(200);
    expect(plan.body.intents).toEqual(['gpa_planning']);
    expect(plan.body.answer).toMatch(/2\.10[\s\S]*3\.00/);
    expect(plan.body.answer).not.toContain('2.50');
    const lookup = await ask('كم معدلي التراكمي المسجل؟');
    expect(lookup.status).toBe(200);
    expect(lookup.body.intents).toContain('gpa');
    expect(lookup.body.answer).toMatch(/2\.50[\s\S]*سجل تجريبي غير معتمد/);
  });
  test('quiz improvement after graduation stays relevant through the authenticated API', async () => {
    await request(app).post('/student/chatbot').set('Cookie', cookie).send({question:'How many credits remain before graduation?'});
    const result = await request(app).post('/student/chatbot').set('Cookie', cookie).send({question:'How can I improve my mark in this quiz?'});
    expect(result.status).toBe(200);
    expect(result.body.intents).toEqual(['assessment']);
    expect(result.body.answer).toContain('instructor feedback');
    expect(result.body.answer).not.toMatch(/graduation|remaining plan credits|completed .*credits/i);
  });
  test.each(['/student/chatbot','/student/chatbot/document'])('%s rejects anonymous requests', async url => {
    expect((await request(app).post(url).send({question:'GPA'})).status).toBe(401);
  });
  test('another student email is rejected before record retrieval', async () => {
    const result = await request(app).post('/student/chatbot').set('Cookie',cookie).send({email:'two@utas.edu.om',question:'What is my GPA?'});
    expect(result.status).toBe(403);
    expect(AcademicRecordModel.findOne).not.toHaveBeenCalled();
  });
  test('a coaching follow-up keeps scheduling inputs and switches the answer language', async () => {
    const ask = (question, language) => request(app).post('/student/chatbot')
      .set('Cookie', cookie).send({ question, language });
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    const first = await ask('أريد جدول مذاكرة، عندي ٤ ساعات', 'en');
    expect(first.body).toMatchObject({ language: 'en', intents: ['study_scheduling'] });
    expect(first.body.answer).toMatch(/how many days/i);
    const next = await ask('3 days', 'ar');
    expect(next.body).toMatchObject({ language: 'ar', intents: ['study_scheduling'] });
    expect(next.body.answer.match(/80 دقيقة/g)).toHaveLength(3);
    await request(app).delete('/student/chatbot/context').set('Cookie', cookie);
    expect((await ask('3 days', 'ar')).body.intents).not.toContain('study_scheduling');
  });
  test('urgent wellbeing support is independent of academic record retrieval', async () => {
    AcademicRecordModel.findOne.mockRejectedValue(new Error('unavailable'));
    const result = await request(app).post('/student/chatbot').set('Cookie', cookie)
      .send({ question: 'أريد أن أؤذي نفسي', language: 'en' });
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({ language: 'en', intents: ['wellbeing'], needsSupport: true });
    expect(result.body.answer).toMatch(/emergency services/);
    expect(AcademicRecordModel.findOne).not.toHaveBeenCalled();
  });
  test('caller-supplied studentId cannot change retrieval ownership', async () => {
    const result = await request(app).post('/student/chatbot').set('Cookie',cookie).send({studentId:'two',question:'What is my current CGPA?'});
    expect(result.status).toBe(200);
    expect(result.body.answer).toContain('2.30');
    expect(AcademicRecordModel.findOne).toHaveBeenCalledWith({studentId:'one'});
  });
  test('remaining-course count rejects an unattested study plan and ignores a supplied studentId', async () => {
    AcademicRecordModel.findOne.mockResolvedValue({ verified: true, studyPlanVerified: true,
      studyPlan: [{ courseCode: 'A' }, { courseCode: 'B' }, { courseCode: 'B' }],
      semesters: [{ courses: [{ courseCode: 'A', status: 'completed', grade: 'B' }] }] });
    const result = await request(app).post('/student/chatbot').set('Cookie', cookie)
      .send({ studentId: 'two', question: 'How many courses remaining?' });
    expect(result.status).toBe(200);
    expect(result.body.answer).toMatch(/can't calculate the exact count/i);
    expect(AcademicRecordModel.findOne).toHaveBeenCalledWith({ studentId: 'one' });
  });
  test('problem analysis uses only the authenticated record and advertises its local engine', async () => {
    AcademicRecordModel.findOne.mockResolvedValue({verified:true,semesters:[{semester:'Fall',courses:[{courseCode:'DB101',courseName:'Database Systems',creditHours:3,status:'failed',grade:'F'}]}],studyPlan:[]});
    const result = await request(app).post('/student/chatbot').set('Cookie',cookie).send({studentId:'two',question:'I failed Database Systems'});
    expect(result.status).toBe(200);
    expect(result.body.engine).toBe('local-academic-advisor-v2');
    expect(result.headers['x-academic-advisor']).toBe(result.body.engine);
    expect(result.body.analysis.courses[0]).toMatchObject({courseCode:'DB101',latestStatus:'failed'});
    expect(AcademicRecordModel.findOne).toHaveBeenCalledWith({studentId:'one'});
    expect(result.body.answer).not.toContain('No AI provider');
  });
  test('a record lookup failure offers the existing Academic Support path', async () => {
    AcademicRecordModel.findOne.mockRejectedValue(new Error('database lookup failed'));
    const result = await request(app).post('/student/chatbot').set('Cookie',cookie).send({question:'I failed Database Systems'});
    expect(result.status).toBe(500);
    expect(result.body.needsSupport).toBe(true);
    expect(result.body.message).toContain('Need Academic Support');
  });
  test('disallowed origin and expired session reject document access', async () => {
    const denied = await request(app).post('/student/chatbot/document').set('Cookie',cookie).set('Origin','https://untrusted.example').set('Content-Type','application/pdf').send(Buffer.from('%PDF-'));
    expect(denied.status).toBe(403);
    StudentSessionModel.findOne.mockResolvedValue(null);
    expect((await request(app).delete('/student/chatbot/context').set('Cookie',cookie)).status).toBe(401);
  });
  test.each(['', 'x'.repeat(4001), {text:'GPA'}])('rejects malformed question %#', async question => {
    expect((await request(app).post('/student/chatbot').set('Cookie',cookie).send({question})).status).toBe(400);
  });
  test('PDF content type and magic bytes are checked', async () => {
    expect((await request(app).post('/student/chatbot/document').set('Cookie',cookie).send({pdfName:'fake.pdf'})).status).toBe(400);
    expect((await request(app).post('/student/chatbot/document').set('Cookie',cookie).set('Content-Type','application/pdf').send(Buffer.from('not PDF'))).status).toBe(400);
  });
  test('actual text PDF is extracted and grounded only within its session', async () => {
    const buffer = textPdf('Database normalization removes repeated data. See https://www.utas.edu.om/example.pdf for details.');
    const parsed = await extractPdf(buffer);
    expect(parsed.text).toContain('Database normalization');
    expect(parsed.pageTexts[0]).toMatchObject({page: 1, text: expect.stringContaining('Database normalization')});
    expect(parsed.text).toContain('https://www.utas.edu.om/example.pdf');
    const upload = await request(app).post('/student/chatbot/document').set('Cookie',cookie).set('Content-Type','application/pdf').send(buffer);
    expect(upload.body.extractable).toBe(true);
    const answer = await request(app).post('/student/chatbot').set('Cookie',cookie).send({question:'Summarize my uploaded PDF'});
    expect(answer.body.answer).toContain('Database normalization');
    expect(answer.body.answer).not.toMatch(/https?:\/\/|www\.|\.pdf\b/i);
    StudentSessionModel.findOne.mockResolvedValue({_id:'second-session',tokenHash:'another-session',studentId:'one',credentialHash:hash('undefined')});
    const other = await request(app).post('/student/chatbot').set('Cookie',cookie).send({question:'Summarize my uploaded PDF'});
    expect(other.body.answer).toContain('No document is attached');
  },45000);
  test('course and assignment PDFs retain separate page evidence, schedule follow-ups and account boundaries', async () => {
    const api = request(app);
    await api.delete('/student/chatbot/context').set('Cookie', cookie);
    const upload = (type, text) => api.post('/student/chatbot/document').query({type})
      .set('Cookie', cookie).set('Content-Type', 'application/pdf').send(textPdf(text));
    const ask = (question, language = 'en') => api.post('/student/chatbot').set('Cookie', cookie).send({question, language});
    expect((await upload('outline', 'Topics: Database normalization\nAssessment: Project 30%')).body).toMatchObject({type:'outline', extractable:true});
    const single = await ask('Summarize the course outline');
    expect(single.body.answer).toMatch(/Database normalization.*Course Outline, p\. 1/);
    expect(single.body.answer).toContain('Project 30%');
    const outlinePlan = await ask('ضع جدول مذاكرة من خطة المقرر', 'ar');
    expect(outlinePlan.body.answer).toMatch(/كم ساعة.*للمراجعة/);
    const outlineFollowUp = await ask('3', 'auto');
    expect(outlineFollowUp.body.language).toBe('ar');
    expect(outlineFollowUp.body.answer).toMatch(/180 دقيقة[\s\S]*Database normalization.*خطة المقرر، ص 1/);
    expect((await upload('assignment', 'Deliverables: Submit a schema diagram and report\nRubric: Explain normalization decisions\nSubmission: Upload one PDF')).body.extractable).toBe(true);
    const missing = (await ask('Build a study schedule using both files')).body.answer;
    expect(missing).toMatch(/schema diagram and report.*Assignment Brief, p\. 1/);
    expect(missing).toContain('What is the confirmed deadline');
    expect(missing).not.toContain('How many total study hours');
    const deadline = (await ask('Deadline: 2027-01-15')).body.answer;
    expect(deadline).toContain('How many total study hours');
    const independent = await ask('I can study 2 hours a day, 5 days a week. Make a weekly study plan for Art and Coding.');
    expect(independent.body.intents).toEqual(['study_scheduling']);
    expect(independent.body.answer).toContain('600 minutes');
    const schedule = (await ask('4 hours')).body.answer;
    expect(schedule).toContain('240 minutes');
    expect(schedule).toMatch(/Database normalization.*Course Outline, p\. 1/);
    const arabic = await ask('ما معايير التصحيح في وصف التكليف؟', 'ar');
    expect(arabic.body.answer).toMatch(/معايير التصحيح[\s\S]*وصف التكليف، ص 1/);
    StudentSessionModel.findOne.mockResolvedValue({_id:'other-session',tokenHash:'other-session',studentId:'other',credentialHash:hash('undefined')});
    UserModel.findOne.mockResolvedValue({_id:'other',email:'other@utas.edu.om',role:'student'});
    const isolated = await ask('Summarize my uploaded PDF');
    expect(isolated.body.answer).not.toMatch(/normalization|schema diagram/);
    expect(isolated.body.answer).toContain('No document is attached');
  },45000);
  test('context clear and document removal work through existing authentication', async () => {
    expect((await request(app).delete('/student/chatbot/document').set('Cookie',cookie)).status).toBe(200);
    expect((await request(app).delete('/student/chatbot/context').set('Cookie',cookie)).status).toBe(200);
  });
  test('auto-routes assignment help and keeps personal scheduling independent of attachments', async () => {
    const api = request(app);
    const ask = (question, language = 'en') => api.post('/student/chatbot').set('Cookie', cookie).send({question, language});
    await api.delete('/student/chatbot/context').set('Cookie', cookie);
    const upload = await api.post('/student/chatbot/document').set('Cookie', cookie).set('Content-Type', 'application/pdf')
      .send(textPdf('ASSIGNMENT BRIEF\nDeadline   Monday, 14 December 2026\nRequired work\nCreate five related tables.\nDeliverables (all required)\nSubmit a schema and a report.'));
    expect(upload.body).toMatchObject({type: 'assignment', extractable: true});
    for (const [question, language] of [['Help me in my Assignment', 'en'], ['ساعدني في تكليفي', 'ar']]) {
      const reply = await ask(question, language);
      expect(reply.body.intents).toEqual(['document']);
      expect(reply.body.answer).toMatch(/schema and a report[\s\S]*14 December 2026/);
      expect(reply.body.answer).not.toMatch(/quiz|Extracted mark|Untrusted|Detected/iu);
    }
    const mixed = await ask('Help me in my Assignment. What are the graduation requirements?');
    expect(mixed.body.intents).toEqual(expect.arrayContaining(['document', 'graduation']));
    const plan = await ask('I can study 2 hours a day, 5 days a week. I have a Programming exam next week. Make a weekly study plan for Programming and Database.');
    expect(plan.body.intents).toEqual(['study_scheduling']);
    expect(plan.body.answer).toContain('600 minutes');
    expect(plan.body.answer).not.toMatch(/schema and a report|quiz marks/);
  },45000);
  test('quiz evidence stays scoped and unreadable documents explain OCR limits', async () => {
    const api = request(app);
    const upload = (type, text) => api.post('/student/chatbot/document').query({type}).set('Cookie', cookie)
      .set('Content-Type', 'application/pdf').send(textPdf(text));
    const ask = (question, language = 'en') => api.post('/student/chatbot').set('Cookie', cookie).send({question, language});
    await api.delete('/student/chatbot/context').set('Cookie', cookie);
    expect((await upload('quiz', 'Quiz 1\nQuestion 1: What is a foreign key?\nCorrection: Explain referential integrity.\n2/5 marks.')).body.type).toBe('quiz');
    const quiz = await ask('What does this quiz say about my score?');
    expect(quiz.body.answer).toMatch(/2\/5[\s\S]*referential integrity/);
    expect(quiz.body.answer).not.toMatch(/Untrusted|Detected/);
    expect((await ask('What should I revise?')).body.answer).toContain('referential integrity');
    expect((await upload('assignment', '')).body.extractable).toBe(false);
    expect((await ask('ساعدني في تكليفي', 'ar')).body.answer).toMatch(/OCR.*غير متاحة/);
    expect((await upload('outline', 'Topics: Database normalization and integrity.')).status).toBe(409);
  },45000);
});
