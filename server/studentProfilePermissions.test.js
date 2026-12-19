const request = require("supertest");
const crypto = require("crypto");
const { app, UserModel, AdminSessionModel, AcademicAuditModel, AcademicRecordModel, DemoAcademicRecordModel } = require("./index");
const hash = (value) => crypto.createHash("sha256").update(value).digest("hex");
const rows = [
  { department: "Engineering", program: "Civil Engineering" },
  { department: "Engineering", program: "Civil Engineering" },
  { department: "Information Technology", program: "Software Engineering" },
];
const student = { _id: "507f1f77bcf86cd799439011", name: "Existing Student", department: "Engineering", program: "Civil Engineering", academicYear: "2026" };
const adminRequest = (method, path = `/admin/students/${student._id}`) => request(app)[method](path)
  .set("Cookie", "student_support_admin_session=test-token").set("X-CSRF-Token", "test-csrf");

beforeEach(() => {
  jest.spyOn(AdminSessionModel, "findOne").mockResolvedValue({ adminEmail: "admin@studentsupport.ai", csrfHash: hash("test-csrf") });
  jest.spyOn(UserModel, "find").mockReturnValue({ select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue(rows) }) });
  jest.spyOn(UserModel, "findOne").mockReturnValue({ select: jest.fn().mockResolvedValue(student) });
  jest.spyOn(UserModel, "findOneAndUpdate").mockReturnValue({ select: jest.fn().mockResolvedValue(student) });
  jest.spyOn(AcademicAuditModel, "create").mockResolvedValue({});
  jest.spyOn(AcademicRecordModel, "findOneAndUpdate");
  jest.spyOn(DemoAcademicRecordModel, "findOneAndUpdate");
});
afterEach(() => jest.restoreAllMocks());

test("admin dropdown endpoint reads only reviewed database mappings and deduplicates options", async () => {
  const response = await adminRequest("get", "/admin/students/options");
  expect(response.status).toBe(200);
  expect(response.body).toEqual({ success: true, departments: ["Engineering", "Information Technology"],
    programs: ["Civil Engineering", "Software Engineering"], programsByDepartment: {
      Engineering: ["Civil Engineering"], "Information Technology": ["Software Engineering"],
    } });
  expect(UserModel.find).toHaveBeenCalledWith(expect.objectContaining({ role: "student", isDemo: true,
    demoAccountSource: { $type: "string", $ne: "" }, demoDatasetStudentId: { $type: "string", $ne: "" } }));
});

test("options endpoint requires admin authentication", async () => {
  const response = await request(app).get("/admin/students/options");
  expect(response.status).toBe(401);
  expect(UserModel.find).not.toHaveBeenCalled();
});

test.each(["studentId", "email", "role", "password", "gpa", "semesters", "studyPlan"])("admin detail endpoint rejects protected field %s", async (field) => {
  const response = await adminRequest("put").send({ [field]: "changed" });
  expect(response.status).toBe(400);
  expect(UserModel.findOneAndUpdate).not.toHaveBeenCalled();
});

test.each(["2026", "2026/2028", "2026/2025", "26/27", "2026-2027", "", null, 2026])("rejects academic year %p", async (academicYear) => {
  const response = await adminRequest("put").send({ academicYear });
  expect(response.status).toBe(400);
  expect(UserModel.findOneAndUpdate).not.toHaveBeenCalled();
});

test.each([
  { program: "arbitrary" }, { department: "arbitrary" }, { program: "Software Engineering" },
  { department: "Information Technology" }, { program: "" }, { department: "" },
  { name: "" }, { name: "x".repeat(101) }, { phoneNumber: "-------" }, { phoneNumber: 91234567 },
])("rejects invalid admin fields %p", async (body) => {
  const response = await adminRequest("put").send(body);
  expect(response.status).toBe(400);
  expect(UserModel.findOneAndUpdate).not.toHaveBeenCalled();
});

test("admin can change permitted metadata without writing academic records", async () => {
  const body = { name: "Updated Student", phoneNumber: "+968 91234567", academicYear: "2026/2027", department: "Information Technology", program: "Software Engineering" };
  const response = await adminRequest("put").send(body);
  expect(response.status).toBe(200);
  expect(UserModel.findOneAndUpdate).toHaveBeenCalledWith({ _id: student._id, role: { $ne: "admin" } },
    { $set: body, $unset: expect.objectContaining({ notificationPhoneVerifiedNumber: "", "notificationPreferences.sms": "" }) }, { new: true, runValidators: true });
  expect(AcademicRecordModel.findOneAndUpdate).not.toHaveBeenCalled();
  expect(DemoAcademicRecordModel.findOneAndUpdate).not.toHaveBeenCalled();
});

test("a name or phone edit preserves an existing legacy year and program", async () => {
  const response = await adminRequest("put").send({ phoneNumber: "91234567" });
  expect(response.status).toBe(200);
  expect(UserModel.findOneAndUpdate.mock.calls[0][1]).toEqual({ $set: { phoneNumber: "91234567" }, $unset: expect.objectContaining({ notificationPhoneVerifiedNumber: "", "notificationPreferences.sms": "" }) });
  expect(UserModel.find).not.toHaveBeenCalled();
});
