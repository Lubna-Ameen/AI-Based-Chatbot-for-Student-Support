const request = require('supertest');
const crypto = require('crypto');
const { app, UserModel, StudentSessionModel, AdminSessionModel, AdminAccountModel, NotificationModel, AcademicSupportRequestModel, AcademicRecordModel } = require('./index');
const bcrypt = require('bcrypt');
const compareHash = bcrypt.compare;
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const student = { _id: 'DEMO-owner', email: 'demo@utas.edu.om' };
const cookie = 'student_support_student_session=' + 'd'.repeat(64);
beforeEach(() => {
  jest.spyOn(StudentSessionModel, 'findOne').mockResolvedValue({ studentId: student._id, credentialHash: hash('undefined') });
  jest.spyOn(UserModel, 'findOne').mockResolvedValue(student);
});
afterEach(() => jest.restoreAllMocks());

test.each([
  ['get', '/student/me'], ['get', '/student/academic-progress'], ['get', '/student/support-requests'],
  ['get', '/student/academic-progress.csv'],
  ['post', '/student/support-requests'], ['get', '/student/notifications'], ['patch', '/student/notifications/DEMO/read'],
  ['post', '/student/chatbot'], ['post', '/student/chatbot/document'], ['delete', '/student/chatbot/context'],
  ['delete', '/student/chatbot/document'], ['put', '/student/profile'], ['post', '/student/auth/logout'],
  ['get', '/admin/students'], ['get', '/admin/students/options'], ['get', '/admin/students/DEMO'],
  ['put', '/admin/students/DEMO'], ['get', '/admin/students/DEMO/academics'], ['put', '/admin/students/DEMO/academics'],
  ['get', '/admin/risk-monitoring'], ['get', '/admin/reports/summary'], ['get', '/admin/reports/summary.pdf'],
  ['get', '/admin/reports/demo-period'], ['get', '/admin/reports/demo-period.pdf'],
  ['get', '/admin/reports/students/DEMO/academic.pdf'], ['get', '/admin/reports/student-summary'],
  ['get', '/admin/support-requests'], ['put', '/admin/support-requests/DEMO/status'], ['put', '/admin/profile'],
  ['post', '/admin/auth/change-password'], ['post', '/admin/auth/logout'], ['get', '/getUsers'],
])('%s %s denies anonymous access before model lookup', async (method, path) => {
  const response = await request(app)[method](path).send({});
  expect(response.status).toBe(401);
  expect(UserModel.findOne).not.toHaveBeenCalled();
  expect(StudentSessionModel.findOne).not.toHaveBeenCalled();
});

test('student report exports the session record and prevents caching', async () => {
  const find = jest.spyOn(AcademicRecordModel, 'findOne').mockResolvedValue({
    sourceKind: 'demo', academicLevel: '=1+1', semesters: [{ cgpa: 2.5, courses: [] }],
  });
  const response = await request(app).get('/student/academic-progress.csv').set('Cookie', cookie);
  expect(response.status).toBe(200);
  expect(response.headers['content-disposition']).toContain('academic-progress.csv');
  expect(response.headers['cache-control']).toBe('no-store');
  expect(response.text).toContain('"Overall CGPA","2.5"');
  expect(response.text).toContain('DEMO - NOT OFFICIALLY VERIFIED');
  expect(response.text).toContain("'=1+1");
  expect(find.mock.calls[0][0]).toEqual({ studentId: student._id });
});

test('student report rejects a foreign email before reading records', async () => {
  const find = jest.spyOn(AcademicRecordModel, 'findOne');
  const response = await request(app).get('/student/academic-progress.csv')
    .set('Cookie', cookie).query({ email: 'other@utas.edu.om' });
  expect(response.status).toBe(403);
  expect(find).not.toHaveBeenCalled();
});

test.each(['', 'wrong-token'])('admin status update rejects missing or invalid CSRF token %j before writing', async token => {
  jest.spyOn(AdminSessionModel, 'findOne').mockResolvedValue({ adminEmail: 'demo-admin@example.com', csrfHash: hash('correct-token') });
  const update = jest.spyOn(AcademicSupportRequestModel, 'findByIdAndUpdate').mockResolvedValue(null);
  const response = await request(app).put('/admin/support-requests/DEMO/status').set('Cookie', 'student_support_admin_session=demo-token').set('X-CSRF-Token', token).send({ status: 'Resolved' });
  expect(response.status).toBe(403); expect(update).not.toHaveBeenCalled();
});

test('notification list is scoped to the session email and counts unread records', async () => {
  const rows = [{ _id: 'DEMO1', isRead: false }, { _id: 'DEMO2', isRead: true }];
  jest.spyOn(NotificationModel, 'find').mockReturnValue({ sort: () => ({ lean: async () => rows }) });
  const response = await request(app).get('/student/notifications').set('Cookie', cookie);
  expect(response.status).toBe(200); expect(response.body.unreadCount).toBe(1);
  expect(NotificationModel.find).toHaveBeenCalledWith({ studentEmail: student.email });
});
test('notification mark-read scopes writes to the owner', async () => {
  jest.spyOn(NotificationModel, 'findOneAndUpdate').mockResolvedValue({ _id: 'DEMO1', isRead: true });
  const response = await request(app).patch('/student/notifications/DEMO1/read').set('Cookie', cookie).send({});
  expect(response.status).toBe(200);
  expect(NotificationModel.findOneAndUpdate).toHaveBeenCalledWith({ _id: 'DEMO1', studentEmail: student.email }, { $set: { isRead: true, readAt: expect.any(Date) } }, { new: true });
});
test('notification belonging to another student cannot be marked read', async () => {
  jest.spyOn(NotificationModel, 'findOneAndUpdate').mockResolvedValue(null);
  const response = await request(app).patch('/student/notifications/DEMO-other/read').set('Cookie', cookie).send({});
  expect(response.status).toBe(404);
  expect(NotificationModel.findOneAndUpdate.mock.calls[0][0].studentEmail).toBe(student.email);
});
test('forged notification email is rejected before writing', async () => {
  const update = jest.spyOn(NotificationModel, 'findOneAndUpdate').mockResolvedValue(null);
  const response = await request(app).patch('/student/notifications/DEMO1/read').set('Cookie', cookie).send({ email: 'other@utas.edu.om' });
  expect(response.status).toBe(403); expect(update).not.toHaveBeenCalled();
});
test('notification load failure returns a controlled error', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(NotificationModel, 'find').mockImplementation(() => { throw new Error('private database detail'); });
  const response = await request(app).get('/student/notifications').set('Cookie', cookie);
  expect(response.status).toBe(500); expect(response.body.message).toBe('Unable to load notifications');
  expect(JSON.stringify(response.body)).not.toContain('private database detail');
});
test('notification write failure returns a controlled error', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  jest.spyOn(NotificationModel, 'findOneAndUpdate').mockRejectedValue(new Error('private database detail'));
  const response = await request(app).patch('/student/notifications/DEMO1/read').set('Cookie', cookie).send({});
  expect(response.status).toBe(500); expect(response.body.message).toBe('Unable to mark notification as read');
  expect(JSON.stringify(response.body)).not.toContain('private database detail');
});

describe('authenticated admin account operations', () => {
  const email = 'demo-admin@example.com';
  const authorized = (method, url) => request(app)[method](url).set('Cookie', 'student_support_admin_session=demo-token').set('X-CSRF-Token', 'correct-token');
  beforeEach(() => {
    jest.spyOn(AdminSessionModel, 'findOne').mockResolvedValue({ adminEmail: email, tokenHash: hash('demo-token'), csrfHash: hash('correct-token') });
  });
  test('authenticated risk monitoring excludes demo records and returns no model scores', async () => {
    jest.spyOn(UserModel, 'find').mockReturnValue({ select: () => ({ lean: async () => [
      { _id: 'owner', studentId: 'TEST-1' }, { _id: 'demo', studentId: 'TEST-2' },
    ] }) });
    jest.spyOn(AcademicRecordModel, 'find').mockReturnValue({ lean: async () => [
      { studentId: 'owner', verified: true, semesters: [] },
      { studentId: 'demo', verified: true, sourceKind: 'demo', semesters: [] },
    ] });
    const response = await authorized('get', '/admin/risk-monitoring');
    expect(response.status).toBe(200);
    expect(response.body.students).toHaveLength(1);
    expect(response.body.students[0]).toMatchObject({
      studentId: 'TEST-1',
      academicRisk: { status: 'unavailable', reason: 'model_not_validated' },
    });
    expect(response.body.students[0]).not.toHaveProperty('riskProbability');
  });
  test('authenticated risk monitoring reports a lookup error without exposing details', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(UserModel, 'find').mockReturnValue({ select: () => ({ lean: async () => [] }) });
    jest.spyOn(AcademicRecordModel, 'find').mockReturnValue({ lean: async () => { throw new Error('private lookup'); } });
    const response = await authorized('get', '/admin/risk-monitoring');
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ success: false, message: 'Unable to load risk monitoring data' });
  });
  test('updates only the session-owned admin profile with trimmed fields', async () => {
    const profile = { email, displayName: 'DEMO Advisor', title: 'Advisor' };
    jest.spyOn(AdminAccountModel, 'findOneAndUpdate').mockReturnValue({ select: async () => profile });
    const response = await authorized('put', '/admin/profile').send({ email: 'foreign@example.com', displayName: ' DEMO Advisor ', title: ' Advisor ' });
    expect(response.status).toBe(200); expect(response.body.admin).toEqual(profile);
    expect(AdminAccountModel.findOneAndUpdate).toHaveBeenCalledWith({ email }, { $set: { displayName: 'DEMO Advisor', title: 'Advisor', updatedAt: expect.any(Date) } }, { new: true, runValidators: true });
  });
  test('rejects an overlong admin profile before writing', async () => {
    const update = jest.spyOn(AdminAccountModel, 'findOneAndUpdate').mockResolvedValue(null);
    const response = await authorized('put', '/admin/profile').send({ displayName: 'x'.repeat(101) });
    expect(response.status).toBe(400); expect(update).not.toHaveBeenCalled();
  });
  test('reports an admin profile write failure', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.spyOn(AdminAccountModel, 'findOneAndUpdate').mockImplementation(() => { throw new Error('offline'); });
    const response = await authorized('put', '/admin/profile').send({ displayName: 'DEMO' });
    expect(response.status).toBe(500); expect(response.body.message).toBe('Unable to update Admin profile');
  });
  test('logout revokes the current admin session and clears the cookie', async () => {
    jest.spyOn(AdminSessionModel, 'deleteOne').mockResolvedValue({ deletedCount: 1 });
    const response = await authorized('post', '/admin/auth/logout').send({});
    expect(response.status).toBe(200);
    expect(AdminSessionModel.deleteOne).toHaveBeenCalledWith({ tokenHash: hash('demo-token') });
    expect(response.headers['set-cookie'].join(';')).toContain('student_support_admin_session=;');
  });
  test.each([
    [false, 'New-password-123!', 401],
    [true, 'short', 400],
  ])('password change with valid-current=%s and new=%s returns %i without writing', async (validCurrent, password, status) => {
    jest.spyOn(AdminAccountModel, 'findOne').mockResolvedValue({ passwordHash: 'mock-hash' });
    jest.spyOn(bcrypt, 'compare').mockResolvedValue(validCurrent);
    const update = jest.spyOn(AdminAccountModel, 'updateOne').mockResolvedValue({});
    const response = await authorized('post', '/admin/auth/change-password').send({ currentPassword: 'fixture-current', password });
    expect(response.status).toBe(status); expect(update).not.toHaveBeenCalled();
  });
  test('password change stores a bcrypt hash and revokes all admin sessions', async () => {
    jest.spyOn(AdminAccountModel, 'findOne').mockResolvedValue({ passwordHash: 'mock-current-hash' });
    jest.spyOn(bcrypt, 'compare').mockResolvedValue(true);
    jest.spyOn(AdminAccountModel, 'updateOne').mockResolvedValue({ modifiedCount: 1 });
    jest.spyOn(AdminSessionModel, 'deleteMany').mockResolvedValue({ deletedCount: 2 });
    const password = 'DEMO-New-password-123!';
    const response = await authorized('post', '/admin/auth/change-password').send({ currentPassword: 'fixture-current', password });
    expect(response.status).toBe(200);
    const storedHash = AdminAccountModel.updateOne.mock.calls[0][1].$set.passwordHash;
    expect(storedHash).not.toBe(password); expect(await compareHash(password, storedHash)).toBe(true);
    expect(AdminSessionModel.deleteMany).toHaveBeenCalledWith({ adminEmail: email });
  });
});
