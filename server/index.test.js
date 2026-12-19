const request = require("supertest");
const bcrypt = require("bcrypt");
const nodemailer = require("nodemailer");
const crypto = require("crypto");
const demoAcademicRecords = require("./dataset/academic_records.json");
const {
  app,
  loadServerEnv,
  UserModel,
  OtpModel,
  PasswordResetModel,
  AdminAccountModel,
  AdminSessionModel,
  AdminOtpModel,
  AdminPasswordResetModel,
  AcademicRecordModel,
  AcademicAuditModel,
  AcademicSupportRequestModel,
  NotificationModel,
  StudentSessionModel,
  DemoAcademicRecordModel,
} = require("./index");

const originalEnv = { ...process.env };
const adminSessionToken = "test-admin-session-token";
const adminCsrfToken = "test-admin-csrf-token";
const tokenHash = (token) => crypto.createHash("sha256").update(token).digest("hex");

const authenticateAdminRequest = (testRequest, csrf = false) => {
  testRequest.set("Cookie", `student_support_admin_session=${adminSessionToken}`);
  if (csrf) testRequest.set("X-CSRF-Token", adminCsrfToken);
  return testRequest;
};

const mockAuthenticatedAdmin = () => {
  jest.spyOn(AdminSessionModel, "findOne").mockResolvedValue({
    tokenHash: tokenHash(adminSessionToken),
    csrfHash: tokenHash(adminCsrfToken),
    adminEmail: "admin@studentsupport.ai",
    expiresAt: new Date(Date.now() + 60_000),
  });
};

const mockEmailDelivery = () => {
  process.env.EMAIL_USER = "sender@example.com";
  process.env.EMAIL_PASS = "app-password";
  const sendMail = jest.fn().mockResolvedValue({ messageId: "test-message-id" });
  jest.spyOn(nodemailer, "createTransport").mockReturnValue({ sendMail });
  return sendMail;
};

const studentCookie = "student_support_student_session=" + "a".repeat(64);
describe("server API", () => {
  beforeEach(() => {
    jest.spyOn(StudentSessionModel, "create").mockResolvedValue({});
    jest.spyOn(StudentSessionModel, "findOne").mockResolvedValue({ _id: "session", studentId: "authenticated-student", credentialHash: tokenHash("undefined") });
    jest.spyOn(DemoAcademicRecordModel, "findOne").mockResolvedValue(null);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    process.env = { ...originalEnv };
  });

  test.each(["http://localhost:3000", "http://localhost:3001", "http://127.0.0.1:3001"])("student login preflight allows the local frontend %s", async (origin) => {
    const response = await request(app).options("/login")
      .set("Origin", origin).set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type");
    expect(response.status).toBe(204);
    expect(response.headers["access-control-allow-origin"]).toBe(origin);
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
    expect(response.headers.vary).toContain("Origin");
  });

  test.each(["https://untrusted.example", "http://localhost:3999", "http://localhost.evil:3001"])("does not allow arbitrary frontend origins %s", async (origin) => {
    const response = await request(app).options("/login")
      .set("Origin", origin).set("Access-Control-Request-Method", "POST");
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  test("port 3001 can use its student session on the dashboard API", async () => {
    jest.spyOn(UserModel, "findOne").mockResolvedValue({ _id: "authenticated-student", email: "test@utas.edu.om", role: "student" });
    jest.spyOn(AcademicRecordModel, "findOne").mockResolvedValue(null);
    const response = await request(app).get("/student/me").set("Cookie", studentCookie).set("Origin", "http://localhost:3001");
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.headers["access-control-allow-origin"]).toBe("http://localhost:3001");
  });

  test("login exceptions do not expose internal error details or issue a session", async () => {
    jest.spyOn(UserModel, "findOne").mockRejectedValue(new Error("private internal detail"));
    const response = await request(app).post("/login").send({ email: "test@utas.edu.om", password: "test-only-password" });
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ success: false, message: "Login service is temporarily unavailable. Please try again." });
    expect(StudentSessionModel.create).not.toHaveBeenCalled();
  });

  test("register API responds correctly", async () => {
    jest.spyOn(UserModel, "findOne").mockResolvedValue(null);
    const saveSpy = jest.spyOn(UserModel.prototype, "save").mockResolvedValue({});
    const otpSpy = jest.spyOn(OtpModel, "findOneAndUpdate");

    const response = await request(app).post("/register").send({
      name: "Test Student",
      email: "TEST@utas.edu.om",
      password: "password123",
      department: "Engineering",
      role: "admin",
    });

    expect(response.status).toBe(201);
    expect(response.body).toMatchObject({
      success: true,
      email: "test@utas.edu.om",
      user: { department: "Engineering" },
    });
    expect(saveSpy.mock.instances[0].password).not.toBe("password123");
    expect(await bcrypt.compare("password123", saveSpy.mock.instances[0].password)).toBe(true);
    expect(saveSpy.mock.instances[0].isVerified).toBe(true);
    expect(saveSpy.mock.instances[0].role).toBe("student");
    expect(saveSpy.mock.instances[0].department).toBe("Engineering");
    expect(otpSpy).not.toHaveBeenCalled();
  });

  test("student profile update API updates only the authenticated student record", async () => {
    const student = {
      _id: "student-profile-id",
      email: "profile-student@example.com",
      name: "Existing Student",
      phoneNumber: "",
      department: "Engineering",
      program: "Computer Science",
      academicYear: "2026",
    };

    jest.spyOn(UserModel, "findOne").mockResolvedValue(student);
    jest.spyOn(UserModel, "findOneAndUpdate").mockResolvedValue({
      ...student,
      phoneNumber: "5551234567",
    });

    const response = await request(app).put("/student/profile").set("Cookie", studentCookie).send({
      phoneNumber: "5551234567",
    });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.user.name).toBe("Existing Student");
    expect(response.body.user.phoneNumber).toBe("5551234567");
    expect(UserModel.findOneAndUpdate).toHaveBeenCalledWith(
      { _id: student._id, email: "profile-student@example.com" },
      { $set: { phoneNumber: "5551234567" }, $unset: expect.objectContaining({ notificationPhoneVerifiedNumber: "", "notificationPreferences.sms": "" }) },
      { new: true, runValidators: true }
    );
  });

  test.each(["name", "studentId", "email", "program", "department", "academicYear", "role", "password", "gpa", "unknown"])("student profile rejects protected field %s", async (field) => {
    jest.spyOn(UserModel, "findOne").mockResolvedValue({ _id: "student-1", email: "test@utas.edu.om" });
    const update = jest.spyOn(UserModel, "findOneAndUpdate");
    const response = await request(app).put("/student/profile").set("Cookie", studentCookie)
      .send({ phoneNumber: "91234567", [field]: field === "email" ? "test@utas.edu.om" : "changed" });
    expect(response.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  test.each([null, 91234567, {}, "-------", "invalid"])("student phone rejects malformed value %p", async (phoneNumber) => {
    jest.spyOn(UserModel, "findOne").mockResolvedValue({ _id: "student-1", email: "test@utas.edu.om" });
    const update = jest.spyOn(UserModel, "findOneAndUpdate");
    const response = await request(app).put("/student/profile").set("Cookie", studentCookie).send({ phoneNumber });
    expect(response.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  test("student academic progress API returns verified academic metrics", async () => {
    const student = {
      _id: "student-progress-id",
      email: "progress-student@example.com",
      name: "Progress Student",
      role: "student",
      studentId: "STU-909",
      program: "Computer Science",
      academicYear: "2026",
      department: "Engineering",
      gpa: 3.42,
    };

    const academicRecord = {
      _id: "record-progress-id",
      studentId: "student-progress-id",
      academicLevel: "Level 3",
      verified: true,
      studyPlanVerified: true,
      studyPlan: [
        { courseCode: "CS101", courseName: "Intro to Programming", creditHours: 3 },
        { courseCode: "CS202", courseName: "Data Structures", creditHours: 3 },
      ],
      semesters: [
        {
          semester: "2025 Fall",
          semesterGPA: 3.55,
          cgpa: 3.42,
          courses: [
            { courseCode: "CS101", courseName: "Intro to Programming", creditHours: 3, status: "completed" },
            { courseCode: "CS202", courseName: "Data Structures", creditHours: 3, status: "registered" },
          ],
        },
      ],
    };

    jest.spyOn(UserModel, "findOne").mockResolvedValue(student);
    jest.spyOn(AcademicRecordModel, "findOne").mockReturnValue({
      lean: jest.fn().mockResolvedValue(academicRecord),
    });

    const response = await request(app).get("/student/academic-progress").set("Cookie", studentCookie).query({ email: "progress-student@example.com" });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.progress.available).toBe(true);
    expect(response.body.progress.academicLevel).toBe("Level 3");
    expect(response.body.progress.completedCredits).toBe(3);
    expect(response.body.progress.studyPlanVerified).toBe(true);
    expect(response.body.progress).toMatchObject({
      remainingCourses: null, remainingCredits: null, totalRequiredCredits: null, graduationProgress: null,
    });
  });

  test.each([
    [null, null],
    ["Diploma", false],
    ["Diploma", undefined],
    ["Foundation / Entry", true],
    ["Advanced Diploma", true],
    ["Bachelor", true],
  ])("returns recorded academic level separately from verification (%s, %s)", async (academicLevel, verified) => {
    jest.spyOn(UserModel, "findOne").mockResolvedValue({ _id: "journey-student", email: "journey@example.com" });
    jest.spyOn(AcademicRecordModel, "findOne").mockReturnValue({
      lean: jest.fn().mockResolvedValue({ academicLevel, verified, semesters: [] }),
    });
    const response = await request(app).get("/student/academic-progress").set("Cookie", studentCookie).query({ email: "journey@example.com" });
    expect(response.status).toBe(200);
    const milestones = response.body.progress.milestones;
    expect(milestones.map((stage) => stage.label)).toEqual(["Diploma", "Advanced Diploma", "Bachelor", "Graduation"]);
    expect(milestones.map((stage) => stage.number)).toEqual([1, 2, 3, 4]);
    const matchedStage = milestones.find((stage) => stage.label === academicLevel);
    if (matchedStage) expect(matchedStage.status).toBe("current");
    else expect(milestones.every((stage) => stage.status === "not-verified")).toBe(true);
    expect(response.body.progress.academicLevel).toBe(academicLevel || null);
    expect(response.body.progress.academicLevelVerified).toBe(verified === true);
    expect(response.body.progress.academicJourneyVerified).toBe(verified === true);
  });

  test("student support requests can be submitted and retrieved", async () => {
    const student = {
      _id: "support-student-id",
      email: "support-student@utas.edu.om",
      name: "Support Student",
      role: "student",
      studentId: "STU-001",
    };

    const createdRequest = {
      _id: "request-123",
      studentEmail: "support-student@utas.edu.om",
      studentName: "Support Student",
      studentId: "STU-001",
      category: "Course Registration",
      subject: "Add drop request",
      priority: "Medium",
      preferredContact: "Email",
      message: "I need guidance on the registration form for the next semester.",
      status: "New",
      createdAt: new Date().toISOString(),
    };

    jest.spyOn(UserModel, "findOne").mockReturnValue({
      select: jest.fn().mockResolvedValue(student),
    });
    jest.spyOn(AcademicSupportRequestModel, "create").mockResolvedValue({ toObject: () => createdRequest });
    jest.spyOn(AcademicSupportRequestModel, "find").mockReturnValue({
      sort: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([createdRequest]),
    });

    const submitResponse = await request(app).post("/student/support-requests").set("Cookie", studentCookie).send({
      email: "support-student@utas.edu.om",
      category: "Course Registration",
      subject: "Add drop request",
      priority: "Medium",
      preferredContact: "Email",
      message: "I need guidance on the registration form for the next semester.",
    });

    const listResponse = await request(app).get("/student/support-requests").set("Cookie", studentCookie).query({ email: "support-student@utas.edu.om" });

    expect(submitResponse.status).toBe(201);
    expect(submitResponse.body.success).toBe(true);
    expect(submitResponse.body.message).toMatch(/submitted successfully/i);
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.requests[0].category).toBe("Course Registration");
  });

  test.each(["Email", "Phone", "Portal message"])("admin support status changes preserve %s contact and create a student notification", async (preferredContact) => {
    const studentEmail = "notification-student@example.com";
    const createdNotification = {
      _id: "notification-123",
      studentEmail,
      studentId: "STU-1001",
      title: "Support request resolved",
      message: 'Your support request "Register for next semester" is now Resolved.',
      subject: "Register for next semester",
      status: "Resolved",
      relatedRequestId: "request-999",
      isRead: false,
      createdAt: new Date().toISOString(),
      readAt: null,
    };

    const existingSupportRequest = {
      _id: "request-999",
      studentEmail,
      studentId: "STU-1001",
      studentName: "Notification Student",
      preferredContact,
      subject: "Register for next semester",
      status: "In Progress",
    };

    jest.spyOn(AcademicSupportRequestModel, "findById").mockResolvedValue(existingSupportRequest);
    jest.spyOn(AcademicSupportRequestModel, "findOneAndUpdate").mockResolvedValue({
      ...existingSupportRequest,
      status: "Resolved",
      adminNotes: "Approved by advisor.",
      updatedAt: new Date().toISOString(),
      toObject: () => ({
        ...existingSupportRequest,
        status: "Resolved",
        adminNotes: "Approved by advisor.",
        updatedAt: new Date().toISOString(),
      }),
    });
    jest.spyOn(NotificationModel, "findOne").mockResolvedValue(null);
    jest.spyOn(NotificationModel, "findOneAndUpdate").mockResolvedValue(createdNotification);
    jest.spyOn(NotificationModel, "find").mockReturnValue({
      sort: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([createdNotification]),
    });
    jest.spyOn(UserModel, "findOne").mockResolvedValue({
      _id: "student-1001",
      email: studentEmail,
      role: "student",
      studentId: "STU-1001",
    });

    mockAuthenticatedAdmin();
    const statusResponse = await authenticateAdminRequest(
      request(app).put("/admin/support-requests/request-999/status").set("X-CSRF-Token", adminCsrfToken),
      true,
    ).send({
      status: "Resolved",
      adminNotes: "Approved by advisor.",
    });

    const listResponse = await request(app).get("/student/notifications").set("Cookie", studentCookie).query({ email: studentEmail });

    expect(statusResponse.status).toBe(200);
    expect(statusResponse.body.request.preferredContact).toBe(preferredContact);
    expect(AcademicSupportRequestModel.findOneAndUpdate.mock.calls[0][1].$set).not.toHaveProperty("preferredContact");
    expect(NotificationModel.findOneAndUpdate.mock.calls[0][1].$set).toEqual(expect.objectContaining({
      studentEmail,
      subject: "Register for next semester",
      status: "Resolved",
      relatedRequestId: "request-999",
      isRead: false,
    }));
    expect(listResponse.status).toBe(200);
    expect(listResponse.body.notifications).toHaveLength(1);
    expect(listResponse.body.notifications[0].status).toBe("Resolved");
  });

  test("student chatbot answers CGPA and credit questions from the authenticated student record", async () => {
    const student = {
      _id: "chatbot-student-id",
      email: "chatbot-student@example.com",
      name: "Chatbot Student",
      role: "student",
      gpa: 3.84,
      program: "Computer Science",
      academicYear: "2026",
      department: "Engineering",
    };

    const academicRecord = {
      studentId: "chatbot-student-id",
      verified: true,
      studyPlanVerified: true,
      academicLevel: "Level 3",
      semesters: [
        { semester: "Semester 1", semesterGPA: 3.7, cgpa: 3.7, courses: [{ courseCode: "CS101", creditHours: 3, status: "completed" }, { courseCode: "CS102", creditHours: 4, status: "completed" }] },
        { semester: "Semester 2", semesterGPA: 3.9, cgpa: 3.84, courses: [{ courseCode: "CS201", creditHours: 3, status: "completed" }, { courseCode: "CS202", creditHours: 4, status: "completed" }] },
      ],
      studyPlan: [{ courseCode: "CS301", courseName: "Algorithms" }, { courseCode: "CS302", courseName: "Operating Systems" }],
    };

    jest.spyOn(UserModel, "findOne").mockResolvedValue(student);
    jest.spyOn(AcademicRecordModel, "findOne").mockResolvedValue(academicRecord);

    const cgpaResponse = await request(app).post("/student/chatbot").set("Cookie", studentCookie).send({
      email: "chatbot-student@example.com",
      question: "What is my current CGPA?",
    });

    const creditsResponse = await request(app).post("/student/chatbot").set("Cookie", studentCookie).send({
      email: "chatbot-student@example.com",
      question: "How many credits have I completed?",
    });

    const remainingResponse = await request(app).post("/student/chatbot").set("Cookie", studentCookie).send({
      email: "chatbot-student@example.com",
      question: "What courses do I have remaining?",
    });

    expect(cgpaResponse.status).toBe(200);
    expect(cgpaResponse.body.answer).toContain("3.84");
    expect(creditsResponse.status).toBe(200);
    expect(creditsResponse.body.answer).toContain("14");
    expect(remainingResponse.status).toBe(200);
    expect(remainingResponse.body.answer).toContain("CS301");
    expect(remainingResponse.body.answer).toContain("CS302");
  });

  test("student chatbot reports missing data rather than inventing academic answers", async () => {
    const student = {
      _id: "missing-data-student-id",
      email: "missing-data@example.com",
      name: "Missing Data Student",
      role: "student",
      program: "Computer Science",
      department: "Engineering",
    };

    jest.spyOn(UserModel, "findOne").mockResolvedValue(student);
    jest.spyOn(AcademicRecordModel, "findOne").mockResolvedValue(null);

    const response = await request(app).post("/student/chatbot").set("Cookie", studentCookie).send({
      email: "missing-data@example.com",
      question: "What is my semester GPA?",
    });

    expect(response.status).toBe(200);
    expect(response.body.answer).toMatch(/semester GPA is not available/i);
  });

  test("register API requires a supported student department", async () => {
    const missingDepartmentResponse = await request(app).post("/register").send({
      name: "Test Student",
      email: "missing-department@utas.edu.om",
      password: "password123",
    });
    const invalidDepartmentResponse = await request(app).post("/register").send({
      name: "Test Student",
      email: "invalid-department@utas.edu.om",
      password: "password123",
      department: "Other",
    });

    expect(missingDepartmentResponse.status).toBe(400);
    expect(missingDepartmentResponse.body.message).toBe("Department is required");
    expect(invalidDepartmentResponse.status).toBe(400);
    expect(invalidDepartmentResponse.body.message).toBe("Invalid department selected");
  });

  test("loads email variables from server .env by explicit path", () => {
    const savedEnv = { ...process.env };
    delete process.env.EMAIL_USER;
    delete process.env.EMAIL_PASS;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;

    loadServerEnv();

    expect(process.env.EMAIL_USER).toBeTruthy();
    expect(process.env.EMAIL_PASS).toBeTruthy();

    process.env = savedEnv;
  });

  test("admin login seeds a configured bcrypt hash and issues an HttpOnly session", async () => {
    const passwordHash = await bcrypt.hash("TestAdmin@123", 10);
    process.env.ADMIN_1_PASSWORD_HASH = passwordHash;
    jest.spyOn(AdminAccountModel, "findOne").mockResolvedValue(null);
    jest.spyOn(AdminAccountModel, "findOneAndUpdate").mockResolvedValue({
      email: "admin@studentsupport.ai",
      passwordHash,
      displayName: "",
      title: "",
    });
    jest.spyOn(AdminSessionModel, "create").mockResolvedValue({});

    const response = await request(app).post("/admin/auth/login").send({
      email: "ADMIN@STUDENTSUPPORT.AI",
      password: "TestAdmin@123",
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      admin: { email: "admin@studentsupport.ai" },
      csrfToken: expect.any(String),
    });
    expect(response.headers["set-cookie"][0]).toContain("HttpOnly");
    expect(response.headers["set-cookie"][0]).toContain("SameSite=Lax");
    expect(AdminAccountModel.findOneAndUpdate.mock.calls[0][1].$setOnInsert.passwordHash).toBe(passwordHash);
    expect(response.body).not.toHaveProperty("admin.passwordHash");
  });

  test("admin login refuses unconfigured credential hashes without resetting credentials", async () => {
    delete process.env.ADMIN_1_PASSWORD_HASH;
    jest.spyOn(AdminAccountModel, "findOne").mockResolvedValue(null);
    const upsertSpy = jest.spyOn(AdminAccountModel, "findOneAndUpdate");

    const response = await request(app).post("/admin/auth/login").send({
      email: "admin@studentsupport.ai",
      password: "existing-admin-password",
    });

    expect(response.status).toBe(503);
    expect(upsertSpy).not.toHaveBeenCalled();
  });

  test("admin login is rate limited after repeated attempts", async () => {
    process.env.ADMIN_1_PASSWORD_HASH = await bcrypt.hash("TestAdmin@123", 10);
    jest.spyOn(AdminAccountModel, "findOne").mockResolvedValue({
      email: "admin@studentsupport.ai",
      passwordHash: process.env.ADMIN_1_PASSWORD_HASH,
    });
    const attempts = await Promise.all(
      Array.from({ length: 3 }, () =>
        request(app).post("/admin/auth/login").send({
          email: "admin@studentsupport.ai",
          password: "incorrect",
        })
      )
    );
    const blocked = await request(app).post("/admin/auth/login").send({
      email: "admin@studentsupport.ai",
      password: "incorrect",
    });
    expect(attempts.every((response) => response.status === 401)).toBe(true);
    expect(blocked.status).toBe(429);
    expect(blocked.headers["retry-after"]).toBeTruthy();
  });

  test("admin password recovery sends a code without returning or logging it", async () => {
    process.env.ADMIN_1_PASSWORD_HASH = await bcrypt.hash("TestAdmin@123", 10);
    jest.spyOn(AdminAccountModel, "findOne").mockResolvedValue({
      email: "admin@studentsupport.ai",
      passwordHash: process.env.ADMIN_1_PASSWORD_HASH,
    });
    const otpSpy = jest.spyOn(AdminOtpModel, "findOneAndUpdate").mockResolvedValue({});
    const sendMail = mockEmailDelivery();
    const logSpy = jest.spyOn(console, "log").mockImplementation(() => {});

    const response = await request(app).post("/admin/auth/forgot-password").send({
      email: "admin@studentsupport.ai",
    });

    expect(response.status).toBe(200);
    expect(response.body.otp).toBeUndefined();
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(otpSpy).toHaveBeenCalledWith(
      { email: "admin@studentsupport.ai" },
      expect.objectContaining({
        codeHash: expect.stringMatching(/^\$2[aby]\$/),
        expiresAt: expect.any(Date),
      }),
      { upsert: true, new: true }
    );
    expect(logSpy.mock.calls.flat().join(" ")).not.toMatch(/\b\d{6}\b/);
  });

  test("admin APIs reject unauthenticated requests", async () => {
    const [students, summary, pdf] = await Promise.all([
      request(app).get("/admin/students"),
      request(app).get("/admin/reports/summary"),
      request(app).get("/admin/reports/summary.pdf"),
    ]);
    expect(students.status).toBe(401);
    expect(summary.status).toBe(401);
    expect(pdf.status).toBe(401);
  });

  test("admin mutations require a valid CSRF token", async () => {
    mockAuthenticatedAdmin();
    const updateSpy = jest.spyOn(AdminAccountModel, "findOneAndUpdate");
    const response = await request(app)
      .put("/admin/profile")
      .set("Cookie", `student_support_admin_session=${adminSessionToken}`)
      .send({ displayName: "Admin" });

    expect(response.status).toBe(403);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  test("admin academic records are validated, saved, and audited", async () => {
    const studentId = "507f1f77bcf86cd799439011";
    mockAuthenticatedAdmin();
    jest.spyOn(UserModel, "findOne").mockReturnValue({
      select: jest.fn().mockResolvedValue({ _id: studentId }),
    });
    const savedRecord = {
      studentId,
      verified: true,
      studyPlanVerified: true,
      studyPlan: [{ courseCode: "IT101", courseName: "Introduction", creditHours: 3 }],
      semesters: [{
        semester: "Term 1",
        cgpa: 3,
        courses: [{
          courseCode: "IT101",
          courseName: "Introduction",
          creditHours: 3,
          grade: "A",
          attendancePercentage: 92,
          status: "completed",
        }],
      }],
      academicWarnings: [],
    };
    jest.spyOn(AcademicRecordModel, "findOneAndUpdate").mockReturnValue({
      lean: jest.fn().mockResolvedValue(savedRecord),
    });
    const auditSpy = jest.spyOn(AcademicAuditModel, "create").mockResolvedValue({});

    const academicPayload = {
      verified: savedRecord.verified,
      studyPlanVerified: savedRecord.studyPlanVerified,
      studyPlan: savedRecord.studyPlan,
      semesters: savedRecord.semesters,
      academicWarnings: savedRecord.academicWarnings,
    };
    const response = await authenticateAdminRequest(
      request(app).put(`/admin/students/${studentId}/academics`).send(academicPayload),
      true
    );

    expect(response.status).toBe(200);
    expect(response.body.calculations).toMatchObject({
      completedCreditHours: 3,
      completedCourses: 1,
      academicProgressPercentage: 100,
      averageAttendancePercentage: 92,
    });
    expect(auditSpy).toHaveBeenCalledWith(expect.objectContaining({
      adminEmail: "admin@studentsupport.ai",
      changedFields: expect.arrayContaining(["semesters", "studyPlan"]),
    }));
  });

  test("only verified academic updates and authorized registration windows generate opted-in notices", async () => {
    const studentId = "507f1f77bcf86cd799439011";
    const registration = "/admin/students/" + studentId + "/registration-reminder";
    const academics = "/admin/students/" + studentId + "/academics";
    expect((await request(app).post(registration).send({ windowId: "term" })).status).toBe(401);
    mockAuthenticatedAdmin();
    const student = { _id: studentId, email: "test@utas.edu.om",
      notificationPreferences: { academicRisk: true, progress: true, registration: true, recommendations: true } };
    jest.spyOn(UserModel, "findOne").mockReturnValue({ select: async () => student });
    const record = { studentId, semesters: [{ semester: "Term", cgpa: 3, courses: [] }],
      academicWarnings: [{ code: "W", description: "Warning", status: "active" }], verified: false };
    jest.spyOn(AcademicRecordModel, "findOneAndUpdate").mockReturnValue({ lean: async () => record });
    jest.spyOn(AcademicAuditModel, "create").mockResolvedValue({});
    const inbox = jest.spyOn(NotificationModel, "create").mockResolvedValue({});
    const save = () => authenticateAdminRequest(request(app).put(academics).send({ verified: record.verified }), true);
    expect((await save()).status).toBe(200);
    expect(inbox).not.toHaveBeenCalled();
    record.verified = true;
    expect((await save()).status).toBe(200);
    expect(inbox.mock.calls.map(([item]) => item.title)).toEqual(expect.arrayContaining([
      "Academic warning update", "GPA and academic progress", "AI recommendations",
    ]));
    UserModel.findOne.mockResolvedValue(student);
    const result = await authenticateAdminRequest(request(app).post(registration).send({ windowId: "term" }), true);
    expect(result.status).toBe(204);
    expect(inbox).toHaveBeenCalledWith(expect.objectContaining({ title: "Registration reminder", studentEmail: student.email }));
  });

  test("admin academic records reject invalid values before writing", async () => {
    mockAuthenticatedAdmin();
    const updateSpy = jest.spyOn(AcademicRecordModel, "findOneAndUpdate");
    const response = await authenticateAdminRequest(
      request(app)
        .put("/admin/students/507f1f77bcf86cd799439011/academics")
        .send({ verified: true, semesters: [{ semester: "Term 1", semesterGPA: -1, courses: [] }] }),
      true
    );
    expect(response.status).toBe(400);
    expect(updateSpy).not.toHaveBeenCalled();
  });

  test("login API responds correctly", async () => {
    const hashedPassword = await bcrypt.hash("password123", 10);
    const findSpy = jest.spyOn(UserModel, "findOne").mockResolvedValue({
      _id: "student-1",
      email: "test@utas.edu.om",
      password: hashedPassword,
      isVerified: false,
    });

    const response = await request(app).post("/login").send({
      email: "TEST@utas.edu.om",
      password: "password123",
    });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      success: true,
      message: "Login Successful",
    });
    const sessionCookie = response.headers["set-cookie"].find((cookie) => cookie.startsWith("student_support_student_session="));
    expect(sessionCookie).toMatch(/HttpOnly/);
    expect(sessionCookie).toMatch(/SameSite=Lax/);
    const token = sessionCookie.split(";")[0].split("=")[1];
    expect(StudentSessionModel.create).toHaveBeenCalledWith(expect.objectContaining({ tokenHash: tokenHash(token), studentId: "student-1", credentialHash: tokenHash(hashedPassword) }));
    const lookup = findSpy.mock.calls[0][0];
    expect(lookup.role).toEqual({ $ne: "admin" });
    expect(lookup.email).toEqual({
      $regex: "^test@utas\\.edu\\.om$",
      $options: "i",
    });
  });

  test("student login rejects an invalid bcrypt password without changing the account or issuing a session", async () => {
    const hashedPassword = await bcrypt.hash("existing-test-password", 10);
    jest.spyOn(UserModel, "findOne").mockResolvedValue({
      _id: "student-1",
      email: "test@utas.edu.om",
      password: hashedPassword,
      role: "student",
    });
    const updateSpy = jest.spyOn(UserModel, "updateOne");

    const response = await request(app).post("/login").send({
      email: "test@utas.edu.om",
      password: "incorrect-test-password",
    });

    expect(response.status).toBe(401);
    expect(response.body).toEqual({ success: false, message: "Invalid Password" });
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(StudentSessionModel.create).not.toHaveBeenCalled();
    expect(updateSpy).not.toHaveBeenCalled();
  });

  test("login accepts and upgrades legacy plain-text password", async () => {
    jest.spyOn(UserModel, "findOne").mockResolvedValue({
      _id: "student-1",
      email: "test@utas.edu.om",
      password: "password123",
      isVerified: false,
    });
    const updateSpy = jest.spyOn(UserModel, "updateOne").mockResolvedValue({
      matchedCount: 1,
      modifiedCount: 1,
    });

    const response = await request(app).post("/login").send({
      email: "TEST@utas.edu.om",
      password: "password123",
    });

    expect(response.status).toBe(200);
    expect(updateSpy).toHaveBeenCalled();
    const update = updateSpy.mock.calls[0][1].$set;
    expect(updateSpy.mock.calls[0][0]).toEqual({ _id: "student-1" });
    expect(update.password).not.toBe("password123");
    expect(await bcrypt.compare("password123", update.password)).toBe(true);
    expect(update.isVerified).toBe(true);
    expect(response.body).toMatchObject({
      success: true,
      message: "Login Successful",
    });
  });

  test("verify OTP updates isVerified and removes OTP", async () => {
    const hashedOtp = await bcrypt.hash("123456", 10);
    jest.spyOn(OtpModel, "findOne").mockResolvedValue({
      email: "test@example.com",
      code: hashedOtp,
      expiresAt: new Date(Date.now() + 60000),
    });
    jest.spyOn(UserModel, "findOne").mockResolvedValue({
      _id: "student-1",
      email: "test@example.com",
      isVerified: false,
    });
    const updateSpy = jest.spyOn(UserModel, "updateOne").mockResolvedValue({
      matchedCount: 1,
      modifiedCount: 1,
    });
    const deleteSpy = jest.spyOn(OtpModel, "deleteMany").mockResolvedValue({
      deletedCount: 1,
    });
    const resetTokenSpy = jest
      .spyOn(PasswordResetModel, "findOneAndUpdate")
      .mockResolvedValue({});

    const response = await request(app).post("/verify-otp").send({
      email: "TEST@example.com",
      otp: "123456",
    });

    expect(response.status).toBe(200);
    expect(updateSpy).toHaveBeenCalledWith(
      { _id: "student-1" },
      {
        $set: {
          isVerified: true,
          verified: true,
        },
      }
    );
    expect(deleteSpy).toHaveBeenCalledWith({ email: "test@example.com" });
    expect(response.body).toMatchObject({
      success: true,
      message: "Email verified successfully",
      resetToken: expect.any(String),
    });
    expect(resetTokenSpy).toHaveBeenCalledWith(
      { email: "test@example.com" },
      expect.objectContaining({
        token: expect.not.stringMatching(response.body.resetToken),
        expiresAt: expect.any(Date),
        createdAt: expect.any(Date),
      }),
      { upsert: true, new: true }
    );
  });

  test("reset password updates user password with bcrypt hash", async () => {
    const hashedToken = await bcrypt.hash("reset-token", 10);
    jest.spyOn(UserModel, "findOne").mockResolvedValue({
      _id: "student-1",
      email: "test@example.com",
      isVerified: true,
    });
    jest.spyOn(PasswordResetModel, "findOne").mockResolvedValue({
      email: "test@example.com",
      token: hashedToken,
      expiresAt: new Date(Date.now() + 60000),
    });
    const updateSpy = jest.spyOn(UserModel, "updateOne").mockResolvedValue({
      matchedCount: 1,
      modifiedCount: 1,
    });
    const resetDeleteSpy = jest.spyOn(PasswordResetModel, "deleteMany").mockResolvedValue({
      deletedCount: 1,
    });
    const otpDeleteSpy = jest.spyOn(OtpModel, "deleteMany").mockResolvedValue({
      deletedCount: 1,
    });

    const response = await request(app).post("/reset-password").send({
      email: "TEST@example.com",
      resetToken: "reset-token",
      password: "NewPass1234!",
    });

    expect(response.status).toBe(200);
    expect(updateSpy.mock.calls[0][0]).toEqual({ _id: "student-1" });
    const update = updateSpy.mock.calls[0][1].$set;
    expect(update.password).not.toBe("NewPass1234!");
    expect(await bcrypt.compare("NewPass1234!", update.password)).toBe(true);
    expect(update.isVerified).toBe(true);
    expect(update.verified).toBe(true);
    expect(resetDeleteSpy).toHaveBeenCalledWith({ email: "test@example.com" });
    expect(otpDeleteSpy).toHaveBeenCalledWith({ email: "test@example.com" });
    expect(response.body).toMatchObject({
      success: true,
      message: "Password reset successfully",
    });
  });

  test("send reset OTP allows already verified users", async () => {
    jest.spyOn(UserModel, "findOne").mockResolvedValue({
      email: "test@example.com",
      isVerified: true,
      verified: true,
    });
    const otpSpy = jest.spyOn(OtpModel, "findOneAndUpdate").mockResolvedValue({});
    const sendMail = mockEmailDelivery();

    const response = await request(app).post("/send-reset-otp").send({
      email: "TEST@example.com",
    });

    expect(response.status).toBe(200);
    expect(otpSpy).toHaveBeenCalledWith(
      { email: "test@example.com" },
      expect.objectContaining({
        code: expect.not.stringMatching(/^\d{6}$/),
        expiresAt: expect.any(Date),
        createdAt: expect.any(Date),
      }),
      { upsert: true, new: true }
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "test@example.com",
        subject: "Your password reset verification code",
      })
    );
    expect(response.body).toMatchObject({
      success: true,
      message: "OTP has been sent.",
    });
    expect(response.body.otp).toBeUndefined();
  });

  test("send reset OTP rejects missing users", async () => {
    jest.spyOn(UserModel, "findOne").mockResolvedValue(null);
    const otpSpy = jest.spyOn(OtpModel, "findOneAndUpdate");

    const response = await request(app).post("/send-reset-otp").send({
      email: "missing@example.com",
    });

    expect(response.status).toBe(404);
    expect(otpSpy).not.toHaveBeenCalled();
    expect(response.body).toMatchObject({
      success: false,
      message: "User not found",
    });
  });

  test("forgot password alias sends reset OTP", async () => {
    jest.spyOn(UserModel, "findOne").mockResolvedValue({
      email: "test@example.com",
      isVerified: true,
      verified: true,
    });
    jest.spyOn(OtpModel, "findOneAndUpdate").mockResolvedValue({});
    const sendMail = mockEmailDelivery();

    const response = await request(app).post("/forgot-password").send({
      identifier: "TEST@example.com",
    });

    expect(response.status).toBe(200);
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "test@example.com",
      })
    );
    expect(response.body).toMatchObject({
      success: true,
      message: "OTP has been sent.",
    });
    expect(response.body.otp).toBeUndefined();
  });

  test("reset OTP ignores placeholder EMAIL values and uses SMTP fallback", async () => {
    process.env.EMAIL_USER = "your_email@gmail.com";
    process.env.EMAIL_PASS = "your_app_password";
    process.env.SMTP_USER = "sender@example.com";
    process.env.SMTP_PASS = "app-password";
    process.env.SMTP_HOST = "smtp.example.com";
    process.env.SMTP_PORT = "587";
    jest.spyOn(UserModel, "findOne").mockResolvedValue({
      email: "student@example.com",
      isVerified: true,
      verified: true,
    });
    jest.spyOn(OtpModel, "findOneAndUpdate").mockResolvedValue({});
    const sendMail = jest.fn().mockResolvedValue({ messageId: "test-message-id" });
    jest.spyOn(nodemailer, "createTransport").mockReturnValue({ sendMail });

    const response = await request(app).post("/send-reset-otp").send({
      identifier: "student@example.com",
    });

    expect(response.status).toBe(200);
    expect(nodemailer.createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        auth: {
          user: "sender@example.com",
          pass: "app-password",
        },
      })
    );
    expect(sendMail).toHaveBeenCalledWith(
      expect.objectContaining({
        to: "student@example.com",
      })
    );
  });

  test("send reset OTP returns clear email config error", async () => {
    process.env.EMAIL_USER = "your_email@gmail.com";
    process.env.EMAIL_PASS = "your_app_password";
    process.env.SMTP_USER = "";
    process.env.SMTP_PASS = "";
    jest.spyOn(UserModel, "findOne").mockResolvedValue({
      email: "test@example.com",
      isVerified: true,
      verified: true,
    });
    jest.spyOn(OtpModel, "findOneAndUpdate").mockResolvedValue({});
    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await request(app).post("/send-reset-otp").send({
      email: "TEST@example.com",
    });

    expect(response.status).toBe(500);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      expect.stringContaining("[send-reset-otp] Failed to send reset code")
    );
    expect(response.body).toMatchObject({
      success: false,
      message: "Email service is not configured. Set EMAIL_USER and EMAIL_PASS in server/.env.",
    });
    expect(response.body.otp).toBeUndefined();
  });

  test("send reset OTP fails without storing OTP when sendMail fails", async () => {
    process.env.EMAIL_USER = "sender@example.com";
    process.env.EMAIL_PASS = "app-password";
    jest.spyOn(UserModel, "findOne").mockResolvedValue({
      email: "test@example.com",
      isVerified: true,
      verified: true,
    });
    const otpSpy = jest.spyOn(OtpModel, "findOneAndUpdate");
    const sendMail = jest.fn().mockRejectedValue(new Error("SMTP rejected message"));
    jest.spyOn(nodemailer, "createTransport").mockReturnValue({ sendMail });
    const consoleErrorSpy = jest.spyOn(console, "error").mockImplementation(() => {});

    const response = await request(app).post("/send-reset-otp").send({
      email: "TEST@example.com",
    });

    expect(response.status).toBe(500);
    expect(sendMail).toHaveBeenCalled();
    expect(otpSpy).not.toHaveBeenCalled();
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      "[email] OTP delivery failed (Error)."
    );
    expect(response.body).toMatchObject({
      success: false,
      message: "Unable to send OTP email: SMTP rejected message",
    });
    expect(response.body.otp).toBeUndefined();
  });

  test("send OTP returns generated code for unverified users", async () => {
    jest.spyOn(UserModel, "findOne").mockResolvedValue({
      email: "test@example.com",
      isVerified: false,
      verified: false,
    });
    const otpSpy = jest.spyOn(OtpModel, "findOneAndUpdate").mockResolvedValue({});
    const sendMail = mockEmailDelivery();

    const response = await request(app).post("/send-otp").send({
      email: "TEST@example.com",
    });

    expect(response.status).toBe(200);
    expect(otpSpy).toHaveBeenCalled();
    expect(sendMail).toHaveBeenCalled();
    expect(response.body).toMatchObject({
      success: true,
      message: "OTP has been sent.",
    });
    expect(response.body.otp).toBeUndefined();
  });

  test("admin student detail API returns a single student record", async () => {
    mockAuthenticatedAdmin();
    const studentDoc = {
      _id: "student-1",
      name: "Test Student",
      email: "student@example.com",
      studentId: "STU-1001",
      role: "student",
      phoneNumber: "123456789",
      program: "Computer Science",
      academicYear: "2025",
      department: "Engineering",
      gpa: 3.75,
      riskStatus: "Low risk",
      alerts: ["Met with advisor"],
      recommendations: ["Continue current study plan"],
    };

    jest.spyOn(UserModel, "findOne").mockReturnValue({
      select: jest.fn().mockResolvedValue(studentDoc),
    });

    const response = await authenticateAdminRequest(request(app).get("/admin/students/student-1"));

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.student.name).toBe("Test Student");
    expect(response.body.student.gpa).toBe(3.75);
    expect(response.body.student.riskStatus).toBe("Low risk");
  });

  test("Admin summary report endpoint generates a PDF from records", async () => {
    mockAuthenticatedAdmin();
    jest.spyOn(UserModel, "find").mockReturnValue({
      select: jest.fn().mockReturnValue({
        lean: jest.fn().mockResolvedValue([{
          _id: "507f1f77bcf86cd799439011",
          name: "Test Student",
          studentId: "UTAS-1",
          department: "Engineering",
          program: "Major",
        }]),
      }),
    });
    jest.spyOn(AcademicRecordModel, "find").mockReturnValue({
      lean: jest.fn().mockResolvedValue([{
        studentId: "507f1f77bcf86cd799439011",
        verified: true,
        studyPlanVerified: true,
        studyPlan: [{ courseCode: "C1", courseName: "Course 1", creditHours: 3 }],
        semesters: [{
          semester: "Term 1",
          cgpa: 3.2,
          courses: [{
            courseCode: "C1",
            courseName: "Course 1",
            creditHours: 3,
            attendancePercentage: 90,
            status: "completed",
          }],
        }],
        academicWarnings: [],
      }]),
    });

    const response = await authenticateAdminRequest(
      request(app).get("/admin/reports/summary.pdf")
    );

    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain("application/pdf");
    const pdf = response.text || response.body.toString("ascii");
    expect(pdf).toContain("%PDF-1.4");
    expect(pdf).toContain("Verified academic records: 1");
    expect(pdf).toContain("Average CGPA: 3.20");
    expect(pdf).toContain("(UTAS-1) Tj");
    expect(pdf).toContain("(Test Student) Tj");
    expect(pdf).toContain("Separate bundled synthetic academic dataset: 174 records.");
    expect(pdf).toContain("Page 1 of 1");
    expect(AcademicRecordModel.find).toHaveBeenCalledWith({ verified: true });
  });

  test("summary PDF separates application accounts from demo records when verified data is absent", async () => {
    mockAuthenticatedAdmin();
    const accounts = Array.from({ length: 190 }, (_, index) => ({
      _id: String(index), name: "Test Student " + (index + 1),
      program: "Information Technology and Software Engineering",
    }));
    jest.spyOn(UserModel, "find").mockReturnValue({
      select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue(accounts) }),
    });
    jest.spyOn(AcademicRecordModel, "find").mockReturnValue({ lean: jest.fn().mockResolvedValue([]) });
    const response = await authenticateAdminRequest(request(app).get("/admin/reports/summary.pdf"));
    expect(response.status).toBe(200);
    const pdf = response.text || response.body.toString("ascii");
    expect(pdf).toContain("Application student accounts: 190");
    expect(pdf).toContain("Separate bundled synthetic academic dataset: 174 records.");
    expect(pdf).toContain("No verified academic records are available.");
    expect(pdf).toContain("Average CGPA: Unavailable");
    expect(pdf).toContain("(Test Student 190) Tj");
    expect(pdf).not.toContain("No ID");
  });

  test("authorized admin downloads an individual PDF from the selected verified record", async () => {
    mockAuthenticatedAdmin();
    const id = "507f1f77bcf86cd799439011";
    jest.spyOn(UserModel, "findOne").mockReturnValue({
      select: jest.fn().mockResolvedValue({ _id: id, name: "Test Student", studentId: "UTAS-1" }),
    });
    const find = jest.spyOn(AcademicRecordModel, "findOne").mockReturnValue({
      lean: jest.fn().mockResolvedValue({ verified: true, semesters: [{ semester: "Term 1", cgpa: 3.2, courses: [] }] }),
    });
    const response = await authenticateAdminRequest(
      request(app).get(`/admin/reports/students/${id}/academic.pdf`)
    );
    expect(response.status).toBe(200);
    expect(response.headers["content-disposition"]).toContain("academic-report-UTAS-1.pdf");
    const pdf = response.text || response.body.toString("ascii");
    expect(pdf).toContain("%PDF-1.4");
    expect(pdf).toContain("CGPA 3.2");
    expect(find).toHaveBeenCalledWith({ studentId: id });
  });

  test("demo report metadata uses the latest available explicit bundled dataset periods", async () => {
    mockAuthenticatedAdmin();
    const response = await authenticateAdminRequest(request(app).get("/admin/reports/demo-period"));
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      available: true,
      source: "Bundled synthetic demo dataset",
      verification: "DEMO / unverified; not official academic data",
      latestSemester: { semester: "Fall 2026", academicYear: "2026/2027" },
      latestAcademicYear: "2026/2027",
      semesterRecordCount: 174,
      yearlyRecordCount: 174,
    });
  });

  test.each([
    ["semester", "Fall 2026", "application/pdf", "admin-demo-semester-report.pdf"],
    ["yearly", "2026/2027", "application/pdf", "admin-demo-yearly-report.pdf"],
  ])("%s report generates a clearly labeled DEMO PDF for the latest dataset period", async (type, period, contentType, filename) => {
    mockAuthenticatedAdmin();
    const response = await authenticateAdminRequest(
      request(app).get(`/admin/reports/demo-period.pdf?type=${type}`)
    );
    const pdf = response.text || response.body.toString("ascii");
    const rows = demoAcademicRecords.filter((record) => type === "semester"
      ? record.semester === "Fall 2026" && record.academicYear === "2026/2027"
      : record.academicYear === "2026/2027");
    const semesters = [...new Set(rows.map((record) => record.semester))].sort();
    expect(response.status).toBe(200);
    expect(response.headers["content-type"]).toContain(contentType);
    expect(response.headers["content-disposition"]).toContain(filename);
    expect(pdf).toContain("%PDF-1.4");
    expect(pdf).toContain("DEMO / UNVERIFIED DATA - NOT OFFICIAL ACADEMIC RECORDS");
    expect(pdf).toContain(period);
    expect(pdf).toContain("Matching semesters included: " + semesters.join(", "));
    expect(pdf).toContain("Student-period records included: " + rows.length);
    expect(pdf).toContain("Average DEMO CGPA:");
    for (const row of rows) expect(pdf).toContain("(" + row.studentId + ") Tj");
    const pages = Number(pdf.match(/\/Count (\d+)/)[1]);
    expect(pages).toBeGreaterThan(1);
    expect((pdf.match(/\(Student ID\) Tj/g) || []).length).toBe(pages);
    expect((pdf.match(/DEMO \/ UNVERIFIED DATA/g) || []).length).toBe(pages);
    expect(pdf.includes("Partial-year coverage: only Fall 2026 is available.")).toBe(type === "yearly");
  });
});

beforeEach(() => {
  const { DeliveryModel } = require("./index");
  jest.spyOn(DeliveryModel, "create").mockResolvedValue({});
  jest.spyOn(DeliveryModel, "updateOne").mockResolvedValue({});
});
