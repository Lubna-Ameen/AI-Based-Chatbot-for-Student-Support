const request = require("supertest");
const { createHash } = require("crypto");
const {
  app, UserModel, StudentSessionModel, AdminSessionModel, AcademicSupportRequestModel, NotificationModel,
} = require("./index");

const hash = (text) => createHash("sha256").update(text).digest("hex");
const id = "600000000000000000000001";
const adminEmail = "admin@studentsupport.ai";
const student = { _id: "owner", email: "owner@utas.edu.om", studentId: "12", password: "test-hash" };
const other = { _id: "other", email: "other@utas.edu.om", studentId: "13", password: "other-hash" };
const studentCookie = (token) => "student_support_student_session=" + token.repeat(64);

afterEach(() => jest.restoreAllMocks());

test("saved support requests feed per-admin unread notifications and replies reach only the owner", async () => {
  let saved;
  let inbox;
  const admin = (method, path, token = "admin-fixture") => request(app)[method](path)
    .set("Cookie", `student_support_admin_session=${token}`).set("X-CSRF-Token", "csrf");

  jest.spyOn(StudentSessionModel, "findOne").mockImplementation(async ({ tokenHash }) => {
    const owner = tokenHash === hash("a".repeat(64)) ? student : other;
    return { studentId: owner._id, credentialHash: hash(owner.password) };
  });
  jest.spyOn(UserModel, "findOne").mockImplementation(async ({ _id, email }) =>
    [student, other].find((user) => (!_id || user._id === _id) && (!email || user.email === email)));
  jest.spyOn(AdminSessionModel, "findOne").mockImplementation(async ({ tokenHash }) => ({
    adminEmail: tokenHash === hash("admin-fixture") ? adminEmail : "support.admin@studentsupport.ai",
    csrfHash: hash("csrf"),
  }));
  const create = jest.spyOn(AcademicSupportRequestModel, "create").mockImplementation(async (fields) => {
    saved = { ...fields, _id: id, createdAt: new Date(), updatedAt: new Date() };
    return saved;
  });
  const unread = (filter) => saved && !saved.adminNotificationReadBy?.includes(filter.adminNotificationReadBy.$ne);
  jest.spyOn(AcademicSupportRequestModel, "countDocuments").mockImplementation(async (filter) => Number(Boolean(unread(filter))));
  jest.spyOn(AcademicSupportRequestModel, "find").mockImplementation((filter) => {
    const rows = saved && (!filter.studentEmail ||
      (saved.studentEmail === filter.studentEmail && filter.$or.some((owner) => owner.studentAccountId === saved.studentAccountId)))
      ? [saved] : [];
    return {
      sort: () => ({ lean: async () => rows }),
      select: () => ({ sort: () => ({ limit: () => ({ lean: async () =>
        unread(filter) ? [{ _id: id, studentName: saved.studentName, subject: saved.subject, category: saved.category, createdAt: saved.createdAt }] : [],
      }) }) }),
    };
  });
  jest.spyOn(AcademicSupportRequestModel, "updateOne").mockImplementation(async (filter, update) => {
    if (!saved || filter._id !== id) return { matchedCount: 0 };
    saved.adminNotificationReadBy = [...new Set([...(saved.adminNotificationReadBy || []), update.$addToSet.adminNotificationReadBy])];
    return { matchedCount: 1 };
  });
  jest.spyOn(AcademicSupportRequestModel, "findById").mockImplementation(async () => saved);
  jest.spyOn(AcademicSupportRequestModel, "findOneAndUpdate").mockImplementation(async (_, update) => {
    saved = { ...saved, ...update.$set };
    return saved;
  });
  jest.spyOn(NotificationModel, "findOne").mockImplementation(async () => inbox);
  const deliver = jest.spyOn(NotificationModel, "findOneAndUpdate").mockImplementation(async (_, update) => {
    inbox = { _id: id, ...update.$set };
    return inbox;
  });
  jest.spyOn(NotificationModel, "find").mockImplementation(({ studentEmail }) => ({
    sort: () => ({ lean: async () => inbox?.studentEmail === studentEmail ? [inbox] : [] }),
  }));

  expect((await admin("get", "/admin/support-notifications")).body.unreadCount).toBe(0);
  expect((await request(app).get("/admin/support-notifications").set("Cookie", studentCookie("a"))).status).toBe(401);
  const submitted = await request(app).post("/student/support-requests").set("Cookie", studentCookie("a")).send({
    category: "GPA / Academic Performance", subject: "GPA guidance", message: "Please help me understand my GPA.",
  });
  expect(submitted.status).toBe(201);
  for (let refresh = 0; refresh < 2; refresh++) {
    const { body } = await admin("get", "/admin/support-notifications");
    expect(body.unreadCount).toBe(1);
    expect(body.notifications).toEqual([{
      _id: id, studentName: "Student", subject: "GPA guidance",
      category: "GPA / Academic Performance", createdAt: saved.createdAt.toISOString(),
    }]);
  }
  expect(create).toHaveBeenCalledTimes(1);
  expect((await admin("put", `/admin/support-notifications/${id}/read`)).status).toBe(200);
  expect((await admin("get", "/admin/support-notifications")).body.unreadCount).toBe(0);
  expect((await admin("get", "/admin/support-notifications", "other-admin")).body.unreadCount).toBe(1);
  expect((await admin("get", "/admin/support-requests")).body.requests[0]._id).toBe(id);

  const reply = "Please bring your transcript to your advising appointment.";
  for (let attempt = 0; attempt < 2; attempt++) {
    expect((await admin("put", `/admin/support-requests/${id}/status`).send({ status: "New", studentReply: reply })).status).toBe(200);
  }
  expect(deliver).toHaveBeenCalledTimes(1);
  const getStudent = (path, token) => request(app).get(`/student/${path}`).set("Cookie", studentCookie(token));
  expect((await getStudent("notifications", "a")).body.notifications[0]).toMatchObject({ title: "New academic support reply", relatedRequestId: id });
  expect((await getStudent("support-requests", "a")).body.requests[0]).toMatchObject({ studentReply: reply });
  expect((await getStudent("support-requests", "b")).body.requests).toEqual([]);
  expect((await getStudent("notifications", "b")).body.notifications).toEqual([]);
});

beforeEach(() => {
  const { DeliveryModel } = require("./index");
  jest.spyOn(DeliveryModel, "create").mockResolvedValue({});
  jest.spyOn(DeliveryModel, "updateOne").mockResolvedValue({});
});
