const request = require('supertest');
const crypto = require('crypto');
const {app, UserModel, StudentSessionModel, AcademicSupportRequestModel} = require('./index');
const cookie = 'student_support_student_session=' + 'c'.repeat(64);
const student = {_id:'support-owner', name:'Support Student', studentId:'S100', email:'registered@utas.edu.om'};
const payload = {category:'Course Registration', subject:'Course advice', message:'Please help me select next semester courses.'};
beforeEach(() => {
  jest.spyOn(StudentSessionModel,'findOne').mockResolvedValue({studentId:student._id, credentialHash:crypto.createHash('sha256').update('undefined').digest('hex')});
  jest.spyOn(UserModel,'findOne').mockResolvedValue(student);
  jest.spyOn(AcademicSupportRequestModel,'create').mockImplementation(async value => ({_id:'new-request',...value}));
});
afterEach(() => jest.restoreAllMocks());

test.each([{}, {preferredContact:'Email'}])('new requests use authenticated registered email and Email contact: %j', async contact => {
  const response = await request(app).post('/student/support-requests').set('Cookie',cookie).send({...payload,...contact});
  expect(response.status).toBe(201);
  expect(AcademicSupportRequestModel.create).toHaveBeenCalledWith(expect.objectContaining({studentEmail:student.email,preferredContact:'Email',status:'New'}));
  expect(response.body.request.studentEmail).toBe(student.email);
  expect(response.body.message).toMatch(/submitted successfully/i);
  expect(response.body.message).not.toMatch(/email.*sent/i);
});
test.each(['Phone','Portal message','Portal Message','SMS',null,42])('new request rejects unsupported contact %j without writing', async preferredContact => {
  const response = await request(app).post('/student/support-requests').set('Cookie',cookie).send({...payload,preferredContact});
  expect(response.status).toBe(400);
  expect(response.body.message).toContain('Email is the only contact method');
  expect(AcademicSupportRequestModel.create).not.toHaveBeenCalled();
});
test('cannot replace the registered address with another student email', async () => {
  const response = await request(app).post('/student/support-requests').set('Cookie',cookie).send({...payload,email:'someone-else@utas.edu.om'});
  expect(response.status).toBe(403);
  expect(AcademicSupportRequestModel.create).not.toHaveBeenCalled();
});
test('new requests require a registered university email', async () => {
  UserModel.findOne.mockResolvedValue({...student,email:'registered@example.com'});
  const response = await request(app).post('/student/support-requests').set('Cookie',cookie).send(payload);
  expect(response.status).toBe(400);
  expect(response.body.message).toContain('@utas.edu.om');
  expect(AcademicSupportRequestModel.create).not.toHaveBeenCalled();
});
test('legacy contacts remain readable without rewriting existing records', async () => {
  const legacy = ['Phone','Portal message','Portal Message'].map((preferredContact,index) => ({_id:String(index), studentEmail:student.email, preferredContact, status:'In Progress'}));
  const before = JSON.stringify(legacy);
  jest.spyOn(AcademicSupportRequestModel,'find').mockReturnValue({sort:()=>({lean:async()=>legacy})});
  const response = await request(app).get('/student/support-requests').set('Cookie',cookie);
  expect(response.status).toBe(200);
  expect(response.body.requests).toEqual(legacy);
  expect(JSON.stringify(legacy)).toBe(before);
  expect(AcademicSupportRequestModel.create).not.toHaveBeenCalled();
});
