const request = require("supertest");
const crypto = require("crypto");
const { app, UserModel, StudentSessionModel, AcademicRecordModel, DemoAcademicRecordModel } = require("./index");
const { buildAcademicView } = require("./studentAcademics");
const hash = (value) => crypto.createHash("sha256").update(value).digest("hex");
const token = "b".repeat(64);
const cookie = "student_support_student_session=" + token;
const student = { _id: "507f1f77bcf86cd799439011", email: "owner@example.test", name: "Owner", role: "student", password: "stored-password-hash", studentId: "S001", aiPrediction: "Fabricated prediction", gpa: 1.1 };
const record = { studentId: student._id, academicLevel: "Bachelor", verified: true, studyPlanVerified: true, completedStages: ["diploma", "advanced"], studyPlan: [{ courseCode: "CS101", courseName: "Computing", creditHours: 3 }], semesters: [
  { semester: "1", cgpa: 2, courses: [{ courseCode: "CS101", courseName: "Computing", creditHours: 3, status: "failed" }] },
  { semester: "2", cgpa: 3.5, semesterGPA: 3.8, courses: [{ courseCode: "CS101", courseName: "Computing", creditHours: 3, status: "completed" }, { courseCode: "CS201", courseName: "Programming", creditHours: 4, status: "registered" }] },
] };

describe("authorized MongoDB academic data", () => {
  beforeEach(() => {
    jest.spyOn(StudentSessionModel, "findOne").mockImplementation(async (query) => query.tokenHash === hash(token) ? { _id: "session", studentId: student._id, credentialHash: hash(student.password) } : null);
    jest.spyOn(UserModel, "findOne").mockResolvedValue(student);
    jest.spyOn(AcademicRecordModel, "findOne").mockResolvedValue(record);
    jest.spyOn(DemoAcademicRecordModel, "findOne").mockResolvedValue(null);
  });
  afterEach(() => jest.restoreAllMocks());

  test.each(["/student/me", "/student/academic-progress", "/getUsers"])("rejects unauthenticated access to %s", async (route) => {
    const response = await request(app).get(route).query({ email: student.email });
    expect(response.status).toBe(401);
    expect(AcademicRecordModel.findOne).not.toHaveBeenCalled();
  });
  test("rejects a forged token, expired session, and changed password", async () => {
    expect((await request(app).get("/student/me").set("Cookie", "student_support_student_session=" + "c".repeat(64))).status).toBe(401);
    StudentSessionModel.findOne.mockResolvedValueOnce(null);
    expect((await request(app).get("/student/me").set("Cookie", cookie)).status).toBe(401);
    StudentSessionModel.findOne.mockResolvedValueOnce({ studentId: student._id, credentialHash: "wrong" });
    expect((await request(app).get("/student/me").set("Cookie", cookie)).status).toBe(401);
  });
  test.each(["/student/me", "/student/academic-progress"])("rejects a different supplied email for %s", async (route) => {
    expect((await request(app).get(route).set("Cookie", cookie).query({ email: "victim@example.test" })).status).toBe(403);
    expect(AcademicRecordModel.findOne).not.toHaveBeenCalled();
  });
  test("always queries by the session's account ObjectId, ignoring a supplied student ID", async () => {
    const response = await request(app).get("/student/me").set("Cookie", cookie).query({ studentId: "victim" });
    expect(response.status).toBe(200);
    expect(UserModel.findOne).toHaveBeenCalledWith({ _id: student._id, role: { $ne: "admin" } });
    expect(AcademicRecordModel.findOne).toHaveBeenCalledWith({ studentId: student._id });
    expect(DemoAcademicRecordModel.findOne).not.toHaveBeenCalled();
    expect(response.body.student.password).toBeUndefined();
    expect(response.body.student.gpa).toBe(3.5);
    expect(response.body.progress.completedCredits).toBe(3);
    expect(response.body.progress.failedCourses).toBe(0);
    expect(response.body.student.aiPrediction).toBe("");
    expect(response.body.student.academicRisk).toEqual({ status: "unavailable", reason: "model_not_validated" });
    expect(response.body.student.predictionStatus).toMatch(/no trained prediction model/i);
    expect(response.body.student.recommendations[0]).toMatch(/because/);
  });
  test("demo data cannot verify academic progression even if its input verified flag is true", async () => {
    UserModel.findOne.mockResolvedValue({ ...student, isDemo: true });
    AcademicRecordModel.findOne.mockResolvedValue(null);
    DemoAcademicRecordModel.findOne.mockResolvedValue({ ...record, academicLevel: "Diploma", completedStages: [] });
    const response = await request(app).get("/student/academic-progress").set("Cookie", cookie);
    expect(response.status).toBe(200);
    expect(response.body.progress.provenance.label).toContain("DEMO");
    expect(response.body.progress.provenance.label).toContain("NOT OFFICIALLY VERIFIED");
    expect(response.body.progress.academicLevel).toBe("Diploma");
    expect(response.body.progress.recordedAcademicLevel).toBe("Diploma");
    expect(response.body.progress.academicLevelVerified).toBe(false);
    expect(response.body.progress.academicJourneyVerified).toBe(false);
    expect(response.body.progress.milestones.find((stage) => stage.label === "Diploma").status).toBe("current");
    expect(response.body.progress.milestones.filter((stage) => stage.status === "completed")).toHaveLength(0);
    expect(response.body.student.academicLevel).toBe("Diploma");
    expect(response.body.student.academicRecord.academicLevel).toBe("Diploma");
    expect(response.body.student.provenance.kind).toBe("demo");
    expect(response.body.progress.currentCgpa).toBe(3.5);
    expect(response.body.progress.graduationProgress).toBeNull();
    expect(response.body.student.academicRecord.verified).toBe(false);
    expect(response.body.student.academicRisk).toEqual({ status: "unavailable", reason: "verified_record_required" });
    expect(DemoAcademicRecordModel.findOne).toHaveBeenCalledWith({ studentId: student._id });
  });
  test("My Progress never falls back to the demo collection for a regular student", async () => {
    AcademicRecordModel.findOne.mockResolvedValue(null);
    DemoAcademicRecordModel.findOne.mockResolvedValue({ ...record, sourceKind: "demo" });
    const response = await request(app).get("/student/academic-progress").set("Cookie", cookie);
    expect(response.status).toBe(200);
    expect(response.body.progress).toMatchObject({ available: false, currentCgpa: null });
    expect(DemoAcademicRecordModel.findOne).not.toHaveBeenCalled();
  });
  test("Dataset 1 estimates are scoped to the authenticated account and linked demo record", async () => {
    const second = { ...student, _id: "507f1f77bcf86cd799439012", studentId: "S002", email: "second@example.test" };
    const accounts = [{ ...student, isDemo: true }, { ...second, isDemo: true }];
    const tokens = [token, "e".repeat(64)];
    const attendance = [96, 60];
    StudentSessionModel.findOne.mockImplementation(async ({ tokenHash }) => {
      const owner = accounts[tokens.findIndex(value => hash(value) === tokenHash)];
      return owner && { studentId: owner._id, credentialHash: hash(owner.password) };
    });
    UserModel.findOne.mockImplementation(async ({ _id }) => accounts.find(item => item._id === _id));
    AcademicRecordModel.findOne.mockResolvedValue(null);
    DemoAcademicRecordModel.findOne.mockImplementation(async ({ studentId }) => {
      const i = accounts.findIndex(item => item._id === studentId);
      return { ...record, studentId, datasetStudentId: accounts[i].studentId, verified: false,
        sourceKind: "demo", demoSnapshot: { attendancePercentage: attendance[i] } };
    });
    for (const [i, owner] of accounts.entries()) {
      const session = "student_support_student_session=" + tokens[i];
      const other = accounts[1 - i];
      const own = await request(app).get("/student/me").set("Cookie", session).query({ studentId: other._id });
      expect(own.status).toBe(200);
      expect(own.body.student).toMatchObject({ _id: owner._id, demoRiskEstimate: {
        method: "dataset1_attendance_rule", band: i === 0 ? "low" : "high", attendance: attendance[i],
      } });
      expect(own.body.student.attendance).toBe(`${attendance[i]}%`);
      expect(own.body.student.recommendationItems).toEqual(expect.arrayContaining([
        expect.objectContaining({ en: expect.stringMatching(i === 0 ? /keep your class routine/i : /attendance recovery plan/i) }),
      ]));
      expect(DemoAcademicRecordModel.findOne).toHaveBeenLastCalledWith({ studentId: owner._id });
      expect((await request(app).get("/student/me").set("Cookie", session).query({ email: other.email })).status).toBe(403);
    }
  });
  test("a demo record with a different Dataset 1 ID is withheld from dashboard and progress", async () => {
    UserModel.findOne.mockResolvedValue({ ...student, isDemo: true });
    AcademicRecordModel.findOne.mockResolvedValue(null);
    DemoAcademicRecordModel.findOne.mockResolvedValue({
      ...record, datasetStudentId: "ANOTHER-ID", sourceKind: "demo", verified: false,
      demoSnapshot: { attendancePercentage: 96 },
    });
    for (const route of ["/student/me", "/student/academic-progress"]) {
      const response = await request(app).get(route).set("Cookie", cookie);
      expect(response.status).toBe(200);
      expect(response.body.student).toMatchObject({ academicRecord: null, gpa: null, attendance: null });
      expect(response.body.student).not.toHaveProperty("demoRiskEstimate");
      expect(response.body.progress.available).toBe(false);
    }
  });
  test("isolates two authenticated accounts across dashboard, progress and chatbot", async () => {
    const other = { ...student, _id: "507f1f77bcf86cd799439012", email: "second@example.test" };
    const otherToken = "e".repeat(64);
    const accounts = new Map([[student._id, student], [other._id, other]]);
    const tokens = new Map([[hash(token), student], [hash(otherToken), other]]);
    StudentSessionModel.findOne.mockImplementation(async ({ tokenHash }) => {
      const owner = tokens.get(tokenHash);
      return owner && { _id: owner._id, studentId: owner._id, credentialHash: hash(owner.password) };
    });
    UserModel.findOne.mockImplementation(async ({ _id }) => accounts.get(_id));
    AcademicRecordModel.findOne.mockImplementation(async ({ studentId }) =>
      studentId === student._id ? record : { ...record, studentId, semesters: [{ semester: "1", cgpa: 1.75, courses: [] }] });
    DemoAcademicRecordModel.findOne.mockResolvedValue({ sourceKind: "demo", semesters: [{ cgpa: 2.5 }] });

    for (const [owner, sessionToken, gpa] of [[student, token, 3.5], [other, otherToken, 1.75]]) {
      const session = "student_support_student_session=" + sessionToken;
      for (const route of ["/student/me", "/student/academic-progress"]) {
        const otherAccount = owner === student ? other : student;
        const response = await request(app).get(route).set("Cookie", session)
          .query({ studentId: otherAccount._id });
        expect(response.status).toBe(200);
        expect(response.headers["cache-control"]).toBe("no-store");
        expect(response.body.student).toMatchObject({
          _id: owner._id, gpa, academicRecord: { studentId: owner._id },
          academicRisk: { status: "unavailable", reason: "model_not_validated" }, aiPrediction: "",
        });
        expect(response.body.progress.currentCgpa).toBe(gpa);
        expect((await request(app).get(route).set("Cookie", session)
          .query({ email: otherAccount.email })).status).toBe(403);
      }
      const chatbot = await request(app).post("/student/chatbot").set("Cookie", session)
        .send({ question: "Show my recorded Overall CGPA", language: "en" });
      expect(chatbot.status).toBe(200);
      expect(chatbot.body.answer).toContain(gpa.toFixed(2));
      expect(chatbot.body.answer).not.toContain((gpa === 3.5 ? 1.75 : 3.5).toFixed(2));
    }
    const denied = await request(app).get("/student/academic-progress").set("Cookie", cookie).query({ email: other.email });
    expect(denied.status).toBe(403);
    AcademicRecordModel.findOne.mockResolvedValueOnce(null);
    const missing = await request(app).post("/student/chatbot").set("Cookie", cookie)
      .send({ question: "Show my recorded Overall CGPA", language: "en" });
    expect(missing.status).toBe(200);
    expect(missing.body.answer).not.toMatch(/2\.50|3\.50|1\.75/);
    expect(DemoAcademicRecordModel.findOne).not.toHaveBeenCalled();
  });
  test("missing records return an unavailable result without a risk score", async () => {
    AcademicRecordModel.findOne.mockResolvedValue(null);
    const response = await request(app).get("/student/me").set("Cookie", cookie);
    expect(response.status).toBe(200);
    expect(response.body.student.academicRisk).toEqual({ status: "unavailable", reason: "verified_record_required" });
    expect(response.body.student).not.toHaveProperty("riskProbability");
  });
  test("academic lookup errors use the existing authenticated API error response", async () => {
    AcademicRecordModel.findOne.mockRejectedValueOnce(new Error("Internal lookup details"));
    const response = await request(app).get("/student/me").set("Cookie", cookie);
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ success: false, message: "Unable to load academic record" });
  });
  test("chatbot cannot retrieve someone else's academic record", async () => {
    const response = await request(app).post("/student/chatbot").set("Cookie", cookie).send({ email: "victim@example.test", question: "My GPA?" });
    expect(response.status).toBe(403);
    expect(AcademicRecordModel.findOne).not.toHaveBeenCalled();
  });
  test("blocks disallowed request origins", async () => {
    expect((await request(app).get("/student/me").set("Cookie", cookie).set("Origin", "https://untrusted.example")).status).toBe(403);
  });
  test("logout revokes only the authenticated session", async () => {
    const remove = jest.spyOn(StudentSessionModel, "deleteOne").mockResolvedValue({ deletedCount: 1 });
    const response = await request(app).post("/student/auth/logout").set("Cookie", cookie).send({});
    expect(response.status).toBe(200);
    expect(remove).toHaveBeenCalledWith({ _id: "session" });
    expect(response.headers["set-cookie"][0]).toMatch(/HttpOnly/);
  });
});

test("missing records produce missing metrics and no invented journey", () => {
  const view = buildAcademicView(student, null);
  expect(view.student.gpa).toBeNull();
  expect(view.progress.completedCourses).toBeNull();
  expect(view.progress.milestones.map((stage) => stage.label)).toEqual(["Diploma", "Advanced Diploma", "Bachelor", "Graduation"]);
  expect(view.progress.milestones.every((stage) => stage.status === "not-verified")).toBe(true);
});

test("repeated completions earn credits once and unrelated electives do not inflate study-plan completion", () => {
  const repeated = { ...record, semesters: [...record.semesters, { semester: "3", courses: [{ courseCode: "CS101", creditHours: 3, status: "completed" }, { courseCode: "EXTRA", creditHours: 20, status: "completed" }] }] };
  const view = buildAcademicView(student, repeated);
  expect(view.progress.completedCredits).toBe(23);
  expect(view.progress.totalRequiredCredits).toBe(3);
  expect(view.progress.graduationProgress).toBe(100);
  expect(view.progress.milestones[3].status).toBe("upcoming");
});
