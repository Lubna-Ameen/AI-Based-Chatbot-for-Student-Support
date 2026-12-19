const { groundedReply } = require("./advisor/ollama");
const { dispatcher, sendSms, smsStatus } = require("./alerts");

beforeEach(() => {
  jest.replaceProperty(process, "env", { ...process.env, OLLAMA_ENABLED: "true",
    TWILIO_ACCOUNT_SID: "AC" + "1".repeat(32), TWILIO_AUTH_TOKEN: "test-only",
    TWILIO_VERIFY_SERVICE_SID: "VA" + "2".repeat(32), TWILIO_FROM: "+12025550123" });
  jest.spyOn(global, "fetch");
});
afterEach(() => jest.restoreAllMocks());

test.each(["ar", "en"])("local structured selection preserves academic evidence in %s", async language => {
  const baseline = { intents: ["gpa"], answer: language === "ar" ? "معدلك 3.25" : "Your GPA is 3.25" };
  const context = { lastReply: { result: { intents: ["graduation"] } } };
  fetch.mockResolvedValue({ ok: true, json: async () => ({ done: true,
    message: { content: JSON.stringify({ opening: 1, relevant: true, answer: "4.00" }) } }) });
  const result = await groundedReply({ private: "secret" }, "GPA?", language, context, baseline);
  expect(result.answer).toContain(baseline.answer);
  expect(result.answer).not.toContain("4.00");
  const [url, options] = fetch.mock.calls[0];
  expect(url).toBe("http://127.0.0.1:11434/api/chat");
  expect(options.body).toContain("graduation");
  expect(options.body).not.toContain("secret");
  fetch.mockRejectedValue(new Error("offline"));
  expect(await groundedReply({}, "GPA?", language, context, baseline)).toBe(baseline);
});

test("SMS requires verification and provider acceptance, including after number changes", async () => {
  const student = { phoneNumber: "90000000", notificationPhoneVerifiedAt: new Date(),
    notificationPhoneVerifiedNumber: "+96890000000" };
  expect(smsStatus({ ...student, isDemo: true })).toBe("demoUnavailable");
  expect(smsStatus({ ...student, phoneNumber: "90000001" })).toBe("phoneVerificationRequired");
  fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ sid: "SMtest", status: "queued" }) });
  await sendSms(student, "text");
  expect(fetch.mock.calls[0][1].body.get("To")).toBe("+96890000000");
  fetch.mockResolvedValueOnce({ ok: false });
  await expect(sendSms(student, "text")).rejects.toThrow();
  delete process.env.TWILIO_AUTH_TOKEN;
  await expect(sendSms(student, "text")).rejects.toThrow();
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("atomic channel claims suppress duplicates and isolate failed sends", async () => {
  const ids = new Set();
  const Ledger = { create: async ({ _id }) => {
    if (ids.has(_id)) throw Object.assign(new Error(), { code: 11000 });
    ids.add(_id);
  }, updateOne: jest.fn() };
  const Notification = { create: jest.fn() };
  const sms = jest.fn().mockRejectedValue(new Error());
  jest.spyOn(console, "error").mockImplementation(() => {});
  const deliver = dispatcher({ Ledger, Notification, sms });
  const student = { _id: "a", notificationPreferences: { language: "ar", registration: false, sms: true } };
  await deliver({ _id: "b", notificationPreferences: { inApp: false } }, "academicRisk", "x");
  expect(ids.size).toBe(0);
  await Promise.all([1, 2].map(() => deliver(student, "registration", "x")));
  expect(Notification.create).toHaveBeenCalledTimes(1);
  expect(Notification.create.mock.calls[0][0].title).toContain("التسجيل");
  expect(sms).toHaveBeenCalledTimes(1);
  expect(Ledger.updateOne).toHaveBeenCalledWith(expect.anything(), { $set: { state: "failed" } });
});

test("ambiguous Arabic uses a verified topic, never arbitrary model text", async () => {
  const fallback = { answer: "وضح السؤال", needsSupport: true, intents: [] };
  fetch.mockResolvedValue({ ok: true, json: async () => ({ done: true,
    message: { content: JSON.stringify({ topic: "graduation", answer: "999" }) } }) });
  const result = await groundedReply({}, "موه احتاج؟", "ar", {}, fallback);
  expect(result.answer).toContain("متطلبات التخرج");
  expect(result.answer).not.toContain("999");
  fetch.mockClear();
  expect(await groundedReply({}, "another student", "en", {}, fallback)).toBe(fallback);
  expect(fetch).not.toHaveBeenCalled();
});

test("Verify confirmation is bound to the account, phone and provider challenge, with SMS still off", async () => {
  const request = require("supertest");
  const express = require("express");
  const app = express();
  app.use(express.json());
  const student = { _id: "one", phoneNumber: "90000000" };
  app.use((req, res, next) => { req.student = student; next(); });
  const sid = "VE" + "1".repeat(32);
  const User = { updateOne: jest.fn().mockResolvedValue({ modifiedCount: 1 }),
    findOneAndUpdate: jest.fn().mockReturnValueOnce({ select: async () => ({ smsChallenge: { sid } }) })
      .mockResolvedValueOnce(student) };
  require("./phoneVerification")(app, User, async () => ({ sms: "available" }));
  const path = "/student/notification-preferences/sms-verification";
  fetch.mockResolvedValueOnce({ ok: true, json: async () => ({ sid, status: "pending" }) })
    .mockResolvedValueOnce({ ok: true, json: async () => ({ sid, status: "approved", to: "+96890000000" }) });
  await request(app).post(path).send({}).expect(202);
  await request(app).post(path + "/confirm").send({ code: "123456" }).expect(200);
  const [owner, update] = User.findOneAndUpdate.mock.calls[1];
  expect(owner).toMatchObject({ _id: "one", phoneNumber: "90000000", "smsChallenge.sid": sid });
  expect(update.$set).toMatchObject({ notificationPhoneVerifiedNumber: "+96890000000", "notificationPreferences.sms": false });
  student.isDemo = true;
  await request(app).post(path).send({}).expect(400);
  expect(fetch).toHaveBeenCalledTimes(2);
});

test("a clarification can quote only a matching verified general definition", async () => {
  const fallback = { intents: [], needsSupport: true, answer: "Please clarify." };
  fetch.mockResolvedValue({ ok: true, json: async () => ({ done: true,
    message: { content: JSON.stringify({ topic: "prerequisite_definition", grade: "4.00" }) } }) });
  const result = await groundedReply({}, "pre req?", "en", {}, fallback);
  expect(result.answer).toContain("A prerequisite precedes its successor");
  expect(result.answer).not.toContain("4.00");
  expect(result.needsSupport).toBe(true);
});

test("channel-only choices apply to all five academic event types", async () => {
  const Ledger = { create: jest.fn(), updateOne: jest.fn() };
  const Notification = { create: jest.fn() };
  const sendEmail = jest.fn();
  const sms = jest.fn();
  const deliver = dispatcher({ Ledger, Notification, sendEmail, sms });
  const student = { _id: "a", notificationPreferences: { inApp: true, email: true, sms: true } };
  for (const category of ["academicSupport", "academicRisk", "progress", "registration", "recommendations"]) {
    await deliver(student, category, "event");
  }
  for (const send of [Notification.create, sendEmail, sms]) expect(send).toHaveBeenCalledTimes(5);
});
