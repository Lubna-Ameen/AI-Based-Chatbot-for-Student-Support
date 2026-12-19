const request = require("supertest");
const crypto = require("crypto");
const nodemailer = require("nodemailer");
const {
  app, UserModel, StudentSessionModel, AcademicSupportRequestModel, NotificationModel, AdminSessionModel,
} = require("./index");

const hash = (value) => crypto.createHash("sha256").update(value).digest("hex");
const endpoint = "/student/notification-preferences";
const verificationEndpoint = `${endpoint}/email-verification`;
const defaults = { inApp: true, email: false, sms: false };
const token = (number) => String(number).repeat(64);
const cookie = (number) => `student_support_student_session=${token(number)}`;
let accounts;
let sendMail;
let verify;

const configureSmtp = () => {
  process.env.SMTP_USER = "test-sender@example.invalid";
  process.env.SMTP_PASS = crypto.randomBytes(12).toString("hex");
  process.env.EMAIL_SECURE = "false";
};

beforeEach(() => {
  jest.replaceProperty(process, "env", {
    ...process.env, EMAIL_USER: "", EMAIL_PASS: "", SMTP_USER: "", SMTP_PASS: "",
  });
  accounts = [
    { _id: "first", email: "first@utas.edu.om", password: "hash1", isVerified: true, studentId: "1",
      notificationEmailVerifiedAddress: "first@utas.edu.om", notificationEmailVerifiedAt: new Date() },
    { _id: "second", email: "second@utas.edu.om", password: "hash2", isVerified: true, verified: true, studentId: "2" },
  ];
  jest.spyOn(StudentSessionModel, "findOne").mockImplementation(async ({ tokenHash }) => {
    const student = accounts.find((_, index) => hash(token(index + 1)) === tokenHash);
    return student && { studentId: student._id, credentialHash: hash(student.password) };
  });
  jest.spyOn(UserModel, "findOne").mockImplementation(async ({ _id, email }) =>
    accounts.find((student) => (!_id || _id === student._id) && (!email || email === student.email))
  );
  jest.spyOn(UserModel, "findOneAndUpdate").mockImplementation(async ({ _id, email }, update) => {
    const student = accounts.find((item) => item._id === _id && item.email === email);
    student.notificationPreferences = update.$set.notificationPreferences;
    return student;
  });
  sendMail = jest.fn().mockResolvedValue({ accepted: [accounts[0].email] });
  verify = jest.fn().mockResolvedValue(true);
  jest.spyOn(nodemailer, "createTransport").mockReturnValue({ sendMail, verify });
});

test("requires proof of the linked inbox, with expiry, cooldown and single-use confirmation", async () => {
  configureSmtp();
  const student = accounts[1];
  const start = () => request(app).post(verificationEndpoint).set("Cookie", cookie(2)).send({});
  const confirm = (account, code) =>
    request(app).post(`${verificationEndpoint}/confirm`).set("Cookie", cookie(account)).send({ code });
  jest.spyOn(UserModel, "updateOne").mockImplementation(async (filter, update) => {
    expect(filter).toMatchObject({ _id: student._id, email: student.email, isDemo: { $ne: true } });
    if (student.notificationEmailChallenge?.resendAfter > new Date()) return { modifiedCount: 0 };
    student.notificationEmailChallenge = update.$set.notificationEmailChallenge;
    return { modifiedCount: 1 };
  });
  UserModel.findOneAndUpdate.mockImplementation(async (filter, update) => {
    const owner = accounts.find((account) => account._id === filter._id && account.email === filter.email);
    const pending = owner?.notificationEmailChallenge;
    if (!pending || pending.digest !== filter["notificationEmailChallenge.digest"] ||
      pending.expiresAt <= filter["notificationEmailChallenge.expiresAt"].$gt) return null;
    delete owner.notificationEmailChallenge;
    owner.notificationEmailVerifiedAddress = update.$set.notificationEmailVerifiedAddress;
    owner.notificationEmailVerifiedAt = update.$set.notificationEmailVerifiedAt;
    owner.notificationPreferences = { ...owner.notificationPreferences, email: update.$set["notificationPreferences.email"] };
    return owner;
  });
  expect((await request(app).post(verificationEndpoint).send({})).status).toBe(401);
  expect((await request(app).post(verificationEndpoint).set("Cookie", cookie(2)).send({ email: accounts[0].email })).status).toBe(403);
  expect((await start()).status).toBe(202);
  const message = sendMail.mock.calls[0][0];
  const code = message.text.match(/[a-f0-9]{32}$/)[0];
  expect(message.to.address).toBe(student.email);
  expect(student.notificationEmailChallenge.digest).not.toContain(code);
  expect((await start()).status).toBe(429);
  expect((await confirm(1, code)).status).toBe(400);
  expect((await confirm(2, "0".repeat(32))).status).toBe(400);
  student.notificationEmailChallenge.expiresAt = new Date(0);
  expect((await confirm(2, code)).status).toBe(400);
  student.notificationEmailChallenge.expiresAt = new Date(Date.now() + 60000);
  student.notificationPreferences = { ...defaults, email: true };
  expect((await confirm(2, code)).body.channels.email).toBe("available");
  expect((await confirm(2, code)).status).toBe(400);
  expect((await request(app).get(endpoint).set("Cookie", cookie(2))).body.preferences.email).toBe(false);
  student.email = "changed@utas.edu.om";
  expect((await request(app).get(endpoint).set("Cookie", cookie(2))).body.channels.email).toBe("verificationRequired");
  expect(sendMail).toHaveBeenCalledTimes(1);
});

test("explains why demo and non-university addresses cannot be used", async () => {
  configureSmtp();
  accounts[0].isDemo = true;
  accounts[1].email = "second@example.invalid";
  expect((await request(app).get(endpoint).set("Cookie", cookie(1))).body.channels.email).toBe("demoUnavailable");
  expect((await request(app).get(endpoint).set("Cookie", cookie(2))).body.channels.email).toBe("universityEmailRequired");
  expect((await request(app).post(verificationEndpoint).set("Cookie", cookie(1)).send({})).status).toBe(400);
  expect(sendMail).not.toHaveBeenCalled();
  expect(verify).not.toHaveBeenCalled();
});

afterEach(() => jest.restoreAllMocks());

test("defaults, saving, reloading, and isolation use the authenticated student", async () => {
  expect((await request(app).get(endpoint)).status).toBe(401);
  expect((await request(app).put(endpoint).send({ preferences: defaults })).status).toBe(401);
  const initial = await request(app).get(endpoint).set("Cookie", cookie(1));
  expect(initial.body).toEqual({
    preferences: defaults,
    channels: { inApp: "available", email: "notConfigured", sms: "notConfigured" },
  });
  const preferences = { ...defaults, inApp: false };
  expect((await request(app).put(endpoint).set("Cookie", cookie(1)).send({ preferences })).status).toBe(200);
  expect((await request(app).get(endpoint).set("Cookie", cookie(1))).body.preferences).toEqual(preferences);
  expect((await request(app).get(endpoint).set("Cookie", cookie(2))).body.preferences).toEqual(defaults);
  expect((await request(app).put(endpoint).set("Cookie", cookie(1)).query({ email: accounts[1].email }).send({ preferences: defaults })).status).toBe(403);
  expect(UserModel.findOneAndUpdate).toHaveBeenCalledTimes(1);
});

test("external channels require configuration, an authorized destination and explicit opt-in", async () => {
  const save = (index, preferences) => request(app).put(endpoint).set("Cookie", cookie(index)).send({ preferences });
  expect((await save(1, { ...defaults, email: true })).status).toBe(400);
  expect((await save(1, { ...defaults, sms: true })).status).toBe(400);
  configureSmtp();
  expect((await request(app).get(endpoint).set("Cookie", cookie(1))).body.channels.email).toBe("available");
  expect((await request(app).get(endpoint).set("Cookie", cookie(2))).body.channels.email).toBe("verificationRequired");
  expect((await save(2, { ...defaults, email: true })).status).toBe(400);
  expect((await save(1, { ...defaults, email: "true" })).status).toBe(400);
  expect((await save(1, { ...defaults, email: true })).status).toBe(200);
  expect(sendMail).not.toHaveBeenCalled();
  expect(verify).toHaveBeenCalledTimes(1);
  expect(nodemailer.createTransport).toHaveBeenCalledWith(expect.objectContaining({ requireTLS: true }));
});

test("failed SMTP authentication blocks new opt-ins and verification sends", async () => {
  configureSmtp();
  verify.mockRejectedValue(new Error("private provider detail"));
  const getSettings = () => request(app).get(endpoint).set("Cookie", cookie(1));
  const save = (preferences) => request(app).put(endpoint).set("Cookie", cookie(1)).send({ preferences });
  const result = await getSettings();
  expect(result.body.channels).toEqual({ inApp: "available", email: "deliveryUnavailable", sms: "notConfigured" });
  expect(result.text).not.toContain("private provider detail");
  expect((await save({ ...defaults, email: true })).status).toBe(400);
  expect((await request(app).post(verificationEndpoint).set("Cookie", cookie(2)).send({})).status).toBe(503);
  accounts[0].notificationPreferences = { ...defaults, email: true };
  expect((await save({ ...defaults, email: true, inApp: false })).body.preferences.email).toBe(true);
  expect((await save(defaults)).body.preferences.email).toBe(false);
  expect(verify).toHaveBeenCalledTimes(1);
  expect(sendMail).not.toHaveBeenCalled();
});

test.each([
  ["both enabled", { ...defaults, email: true }, true, true, true, false],
  ["SMTP fails with in-app disabled", { ...defaults, inApp: false, email: true }, true, false, true, true],
  ["legacy flags do not suppress events", { ...defaults, academicSupport: false, email: true }, true, true, true, false],
  ["unverified email", { ...defaults, email: true }, false, true, false, false],
  ["email never opted in", defaults, true, true, false, false],
  ["demo email", { ...defaults, email: true }, true, true, false, false, { demo: true }],
  ["SMTP unavailable", { ...defaults, email: true }, true, true, false, false, { unavailable: true }],
])("%s during a support transition, including a duplicate submission", async (_, preferences, verified, inApp, email, fail, options = {}) => {
  configureSmtp();
  if (!verified) delete accounts[0].notificationEmailVerifiedAt;
  if (options.demo) accounts[0].isDemo = true;
  if (options.unavailable) verify.mockRejectedValue(new Error("SMTP unavailable"));
  accounts[0].notificationPreferences = preferences;
  if (fail) sendMail.mockRejectedValue(new Error("private SMTP error"));
  const log = jest.spyOn(console, "error").mockImplementation(() => {});
  jest.spyOn(AdminSessionModel, "findOne").mockResolvedValue({ adminEmail: "admin@example.invalid", csrfHash: hash("csrf") });
  let current = { _id: "request", studentEmail: accounts[0].email, studentId: "1", status: "New", updatedAt: new Date(0) };
  jest.spyOn(AcademicSupportRequestModel, "findById").mockImplementation(async () => current);
  jest.spyOn(AcademicSupportRequestModel, "findOneAndUpdate").mockImplementation(async (filter, update) => {
    if (current.status !== filter.status || current.updatedAt !== filter.updatedAt) return null;
    current = { ...current, ...update.$set };
    return current;
  });
  jest.spyOn(NotificationModel, "findOne").mockResolvedValue(null);
  const upsert = jest.spyOn(NotificationModel, "findOneAndUpdate").mockResolvedValue({});
  const update = () => request(app).put("/admin/support-requests/request/status")
    .set("Cookie", "student_support_admin_session=demo-token").set("X-CSRF-Token", "csrf")
    .send({ status: "New", studentReply: "A reply visible only in the portal.", adminNotes: "private" });
  expect((await update()).status).toBe(200);
  expect((await update()).status).toBe(200);
  expect(upsert).toHaveBeenCalledTimes(Number(inApp));
  expect(sendMail).toHaveBeenCalledTimes(Number(email));
  if (options.demo) expect(verify).not.toHaveBeenCalled();
  if (options.unavailable) expect(verify).toHaveBeenCalledTimes(1);
  if (email) {
    expect(sendMail).toHaveBeenCalledWith(expect.objectContaining({ to: { address: accounts[0].email, name: "" } }));
    expect(sendMail.mock.calls[0][0].text).not.toContain("private");
    expect(sendMail.mock.calls[0][0].text).not.toContain("A reply visible only in the portal.");
  }
  if (fail) expect(log).toHaveBeenCalledWith("[student-notifications] Email delivery failed (Error).");
});

beforeEach(() => {
  const { DeliveryModel } = require("./index");
  jest.spyOn(DeliveryModel, "create").mockResolvedValue({});
  jest.spyOn(DeliveryModel, "updateOne").mockResolvedValue({});
});

test("legacy saves preserve language and only store channel choices", async () => {
  const preferences = { ...defaults, language: "ar", academicSupport: false, academicRisk: true, registration: true, recommendations: false, progress: true };
  const save = values => request(app).put(endpoint).set("Cookie", cookie(1)).send({ preferences: values });
  expect((await save(preferences)).status).toBe(200);
  expect((await save(defaults)).status).toBe(200);
  expect((await request(app).get(endpoint).set("Cookie", cookie(1))).body.preferences).toEqual({ ...defaults, language: "ar" });
  expect((await request(app).get(endpoint).set("Cookie", cookie(2))).body.preferences).toEqual(defaults);
  expect((await save({ ...preferences, academicRisk: "yes" })).status).toBe(400);
  expect((await request(app).post(endpoint + "/sms-verification")).status).toBe(401);
  expect((await request(app).post(endpoint + "/sms-verification").set("Cookie", cookie(1))).status).toBe(400);
});

test("all three verified channels can be selected together and read after login", async () => {
  configureSmtp();
  Object.assign(process.env, {
    TWILIO_ACCOUNT_SID: "AC" + "1".repeat(32), TWILIO_AUTH_TOKEN: "test-only",
    TWILIO_FROM: "+12025550123", TWILIO_VERIFY_SERVICE_SID: "VA" + "2".repeat(32),
  });
  const preferences = { inApp: true, email: true, sms: true, language: "en" };
  const save = () => request(app).put(endpoint).set("Cookie", cookie(1)).send({ preferences });
  accounts[0].phoneNumber = "90000000";
  expect((await save()).status).toBe(400);
  accounts[0].notificationPhoneVerifiedAt = new Date();
  accounts[0].notificationPhoneVerifiedNumber = "+96890000000";
  expect((await save()).status).toBe(200);
  expect((await request(app).get(endpoint).set("Cookie", cookie(1))).body.preferences).toEqual(preferences);
  expect(sendMail).not.toHaveBeenCalled();
});
