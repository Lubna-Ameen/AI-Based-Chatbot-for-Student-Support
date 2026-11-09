const request = require("supertest");
const bcrypt = require("bcrypt");
const { app, AdminAccountModel, AdminSessionModel } = require("./index");
const originalEnv = { ...process.env };

beforeEach(() => {
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "log").mockImplementation(() => {});
  jest.spyOn(AdminAccountModel, "findOneAndUpdate");
  jest.spyOn(AdminSessionModel, "create").mockResolvedValue({});
});
afterEach(() => {
  jest.restoreAllMocks();
  process.env = { ...originalEnv };
});

test("existing database credentials remain authoritative even when an environment hash differs", async () => {
  const password = "Existing-Test-Only@123";
  process.env.ADMIN_1_PASSWORD_HASH = await bcrypt.hash("Different-Environment-Test@456", 10);
  jest.spyOn(AdminAccountModel, "findOne").mockResolvedValue({ email: "admin@studentsupport.ai", passwordHash: await bcrypt.hash(password, 10) });
  const response = await request(app).post("/admin/auth/login").send({ email: " ADMIN@STUDENTSUPPORT.AI ", password });
  expect(response.status).toBe(200);
  expect(response.body.success).toBe(true);
  expect(response.body.admin.email).toBe("admin@studentsupport.ai");
  expect(response.headers["set-cookie"][0]).toContain("HttpOnly");
  expect(AdminAccountModel.findOneAndUpdate).not.toHaveBeenCalled();
  expect(console.log).toHaveBeenCalledWith("[admin-auth] Login successful.");
});

test("incorrect existing-account password returns 401 and logs only a non-sensitive reason", async () => {
  const passwordHash = await bcrypt.hash("Existing-Test-Only@123", 10);
  jest.spyOn(AdminAccountModel, "findOne").mockResolvedValue({ email: "admin@studentsupport.ai", passwordHash });
  const response = await request(app).post("/admin/auth/login").send({ email: "admin@studentsupport.ai", password: "Wrong-Test-Only@123" });
  expect(response.status).toBe(401);
  expect(response.body).toEqual({ success: false, message: "Invalid Admin email or password" });
  expect(response.headers["set-cookie"]).toBeUndefined();
  expect(AdminSessionModel.create).not.toHaveBeenCalled();
  expect(AdminAccountModel.findOneAndUpdate).not.toHaveBeenCalled();
  expect(console.warn).toHaveBeenCalledWith("[admin-auth] Login rejected: bcrypt password verification failed for an existing account.");
  expect(JSON.stringify(console.warn.mock.calls)).not.toContain(passwordHash);
  expect(JSON.stringify(console.warn.mock.calls)).not.toContain("Wrong-Test-Only@123");
});

test("unknown identities are distinguished in diagnostics without revealing submitted credentials", async () => {
  const lookup = jest.spyOn(AdminAccountModel, "findOne");
  const response = await request(app).post("/admin/auth/login").send({ email: "unknown@example.com", password: "test-only" });
  expect(response.status).toBe(401);
  expect(lookup).not.toHaveBeenCalled();
  expect(console.warn).toHaveBeenCalledWith("[admin-auth] Login rejected: unrecognized identity or invalid password input type.");
  expect(AdminSessionModel.create).not.toHaveBeenCalled();
});
