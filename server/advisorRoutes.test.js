const request = require('supertest');
const crypto = require('crypto');
const {app, UserModel, StudentSessionModel, AcademicRecordModel, DemoAcademicRecordModel} = require('./index');
const cookie = 'student_support_student_session=' + 'b'.repeat(64);
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const {extractPdf} = require('./advisor/pdf');

// Minimal PDF fixture with correct xref offsets. Kept in memory; no user documents are written.
function textPdf(text) {
  const stream = `BT /F1 12 Tf 40 740 Td (${text}) Tj ET`;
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
  test('remaining-course count uses the authenticated study plan despite a supplied studentId', async () => {
    AcademicRecordModel.findOne.mockResolvedValue({ verified: true, studyPlanVerified: true,
      studyPlan: [{ courseCode: 'A' }, { courseCode: 'B' }, { courseCode: 'B' }],
      semesters: [{ courses: [{ courseCode: 'A', status: 'completed', grade: 'B' }] }] });
    const result = await request(app).post('/student/chatbot').set('Cookie', cookie)
      .send({ studentId: 'two', question: 'How many courses remaining?' });
    expect(result.status).toBe(200);
    expect(result.body.answer).toBe('You have 1 courses remaining.');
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
  test('context clear and document removal work through existing authentication', async () => {
    expect((await request(app).delete('/student/chatbot/document').set('Cookie',cookie)).status).toBe(200);
    expect((await request(app).delete('/student/chatbot/context').set('Cookie',cookie)).status).toBe(200);
  });
});
