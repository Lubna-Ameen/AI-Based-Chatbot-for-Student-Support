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
    const buffer = textPdf('Database normalization removes repeated data and reduces update anomalies.');
    const parsed = await extractPdf(buffer);
    expect(parsed.text).toContain('Database normalization');
    const upload = await request(app).post('/student/chatbot/document').set('Cookie',cookie).set('Content-Type','application/pdf').send(buffer);
    expect(upload.body.extractable).toBe(true);
    const answer = await request(app).post('/student/chatbot').set('Cookie',cookie).send({question:'Summarize my uploaded PDF'});
    expect(answer.body.answer).toContain('Database normalization');
    StudentSessionModel.findOne.mockResolvedValue({_id:'second-session',tokenHash:'another-session',studentId:'one',credentialHash:hash('undefined')});
    const other = await request(app).post('/student/chatbot').set('Cookie',cookie).send({question:'Summarize my uploaded PDF'});
    expect(other.body.answer).toContain('No document is attached');
  },45000);
  test('context clear and document removal work through existing authentication', async () => {
    expect((await request(app).delete('/student/chatbot/document').set('Cookie',cookie)).status).toBe(200);
    expect((await request(app).delete('/student/chatbot/context').set('Cookie',cookie)).status).toBe(200);
  });
});
