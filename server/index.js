const { isUtasStudentEmail, STUDENT_EMAIL_MESSAGE } = require("../client/src/utils/studentEmail");
const { buildAcademicView } = require("./studentAcademics");
const { unavailableRisk } = require("./academicRisk");
const { loadGraduationEvidence } = require("./graduationProgress");
const { calculateDemoGraduationProgress } = require("./demoGraduationProgress");
const createStudentAuth = require("./studentAuth");
const loadStudentProfileOptions = require("./studentProfileOptions");
const { isAcademicYear, isPhoneNumber } = require("../client/src/utils/profileValidation");

const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const bcrypt = require("bcrypt");
const nodemailer = require("nodemailer");
const path = require("path");
const fs = require("fs");
const dotenv = require("dotenv");
const crypto = require("crypto");

const envPath = path.resolve(__dirname, ".env");
const loadServerEnv = () => {
  try {
    const localPath = path.resolve(__dirname, ".env.local");
    const local = process.env.NODE_ENV !== "test" && fs.existsSync(localPath)
      ? dotenv.parse(fs.readFileSync(localPath)) : {};
    const parsed = { ...(fs.existsSync(envPath) ? dotenv.parse(fs.readFileSync(envPath)) : {}), ...local };
    // Deployment environment takes precedence over file-based defaults.
    for (const [key, value] of Object.entries(parsed)) {
      if (process.env[key] === undefined) process.env[key] = value;
    }
    return { parsed };
  } catch (error) {
    return { error };
  }
};
const dotenvResult = loadServerEnv();

const app = express();
const PORT = process.env.PORT || 3002;

mongoose.set("bufferCommands", false);

// React's development server offers port 3001 when 3000 is already occupied.
// Keep an explicit allowlist, including for credentialed student dashboard calls.
const defaultClientOrigins = ["http://localhost:3000", "http://127.0.0.1:3000"];
if (process.env.NODE_ENV !== "production") {
  defaultClientOrigins.push("http://localhost:3001", "http://127.0.0.1:3001");
}
const allowedClientOrigins = new Set(
  (process.env.CLIENT_ORIGINS || defaultClientOrigins.join(","))
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean)
);

app.use(cors({
  origin: (origin, callback) => {
    const allowed = !origin || allowedClientOrigins.has(origin);
    if (!allowed) console.warn("[cors] Browser origin rejected. Check CLIENT_ORIGINS.");
    callback(null, allowed);
  },
  credentials: true,
}));
app.use(express.json());
/* Utility functions for database connection, email sending, and other operations.
 These include enhanced logging for easier debugging of issues. */
const hasMeaningfulEnvValue = (value) => {
  if (!value || typeof value !== "string") return false;
  const trimmed = value.trim();
  return Boolean(trimmed && !["your_email@gmail.com", "your_app_password"].includes(trimmed) && !/\s/.test(trimmed));
};

const logEmailEnvStatus = (source) => {
  console.log(`[env:${source}] dotenv path: ${envPath}`);
  console.log(
    `[env:${source}] dotenv loaded: ${dotenvResult.error ? `no (${dotenvResult.error.message})` : "yes"}`
  );
  console.log(
    `[env:${source}] EMAIL_USER exists: ${hasMeaningfulEnvValue(process.env.EMAIL_USER) ? "yes" : "no"}`
  );
  console.log(
    `[env:${source}] EMAIL_PASS exists: ${hasMeaningfulEnvValue(process.env.EMAIL_PASS) ? "yes" : "no"}`
  );
};
/* Log email environment variable status at startup for easier debugging of email configuration issues. */
const userSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true,
    trim: true,
  },
  password: {
    type: String,
    required: true,
  },
  isVerified: {
    type: Boolean,
    default: false,
  },
  verified: {
    type: Boolean,
    default: false,
  },
  role: {
    type: String,
    enum: ["student", "admin"],
    default: "student",
  },
  studentId: {
    type: String,
    default: null,
  },
  phoneNumber: { type: String, default: "", trim: true },
  smsChallenge: { type: Object, select: false },
  notificationPhoneVerifiedNumber: String,
  notificationPhoneVerifiedAt: Date,
  notificationPreferences: {
    sms: Boolean,
    language: { type: String, enum: ["en", "ar"] },
    inApp: { type: Boolean, default: true },
    email: { type: Boolean, default: false },
  },
  notificationEmailVerifiedAddress: String,
  notificationEmailVerifiedAt: Date,
  notificationEmailChallenge: {
    digest: String,
    expiresAt: Date,
    resendAfter: Date,
  },
  program: { type: String, default: "", trim: true },
  academicYear: { type: String, default: "", trim: true },
  department: { type: String, default: "", trim: true },
  gpa: { type: Number, min: 0, default: null },
  riskStatus: { type: String, default: "", trim: true },
  aiPrediction: { type: String, default: "", trim: true },
  alerts: { type: [String], default: [] },
  recommendations: { type: [String], default: [] },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});
userSchema.add({
  isDemo: { type: Boolean, default: false },
  demoDatasetStudentId: { type: String, default: "" },
  demoAccountSource: { type: String, default: "" },
});
const studentDepartments = [
  "Business Studies",
  "Engineering",
  "Information Technology (IT)",
  "Applied Sciences",
  "Pharmacy",
  "Fashion Design",
];
/* The OTP schema is used to store one-time passwords for email verification and password resets. */
const otpSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
  },
  code: {
    type: String,
    required: true,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});
/* The PasswordReset schema is used to store password reset tokens for users who have requested a password reset. */
const passwordResetSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
  },
  token: {
    type: String,
    required: true,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});
const adminAccountSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  displayName: { type: String, default: "", trim: true, maxlength: 100 },
  title: { type: String, default: "", trim: true, maxlength: 100 },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});
const adminSessionSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  csrfHash: { type: String, required: true },
  adminEmail: { type: String, required: true, lowercase: true, trim: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
  createdAt: { type: Date, default: Date.now },
});
const adminOtpSchema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true, trim: true },
  codeHash: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});
const adminPasswordResetSchema = new mongoose.Schema({
  email: { type: String, required: true, lowercase: true, trim: true },
  tokenHash: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});
const academicCourseSchema = new mongoose.Schema({
  courseCode: { type: String, required: true, trim: true, maxlength: 30 },
  courseName: { type: String, required: true, trim: true, maxlength: 160 },
  creditHours: { type: Number, required: true, min: 0.1, max: 100 },
  grade: { type: String, default: "", trim: true, maxlength: 20 },
  attendancePercentage: { type: Number, default: null, min: 0, max: 100 },
  status: { type: String, enum: ["registered", "completed", "failed"], required: true },
});
const academicSemesterSchema = new mongoose.Schema({
  semester: { type: String, required: true, trim: true, maxlength: 80 },
  semesterGPA: { type: Number, min: 0, default: null },
  cgpa: { type: Number, min: 0, default: null },
  lcgpa: { type: Number, min: 0, default: null },
  courses: { type: [academicCourseSchema], default: [] },
});
const studyPlanCourseSchema = new mongoose.Schema({
  courseCode: { type: String, required: true, trim: true, maxlength: 30 },
  courseName: { type: String, required: true, trim: true, maxlength: 160 },
  creditHours: { type: Number, required: true, min: 0.1, max: 100 },
});
const academicWarningSchema = new mongoose.Schema({
  code: { type: String, required: true, trim: true, maxlength: 40 },
  description: { type: String, required: true, trim: true, maxlength: 500 },
  issuedAt: { type: Date, default: Date.now },
  status: { type: String, enum: ["active", "resolved"], default: "active" },
});
const academicSupportRequestSchema = new mongoose.Schema({
  studentAccountId: { type: mongoose.Schema.Types.ObjectId, ref: "users" },
  studentEmail: { type: String, required: true, lowercase: true, trim: true },
  studentName: { type: String, required: true, trim: true, maxlength: 120 },
  studentId: { type: String, default: "", trim: true, maxlength: 80 },
  category: {
    type: String,
    required: true,
    enum: [
      "Course Registration",
      "GPA / Academic Performance",
      "Course Prerequisites",
      "Academic Progress / Graduation",
      "Attendance / Absence",
      "General Academic Advice",
      "Other Academic Issues",
    ],
  },
  subject: { type: String, required: true, trim: true, maxlength: 140 },
  priority: { type: String, enum: ["Low", "Medium", "High"], default: "Medium" },
  // Legacy contact values remain valid for existing records; new submissions are Email-only below.
  preferredContact: { type: String, enum: ["Email", "Portal message", "Phone"], default: "Email" },
  message: { type: String, required: true, trim: true, maxlength: 2000 },
  status: {
    type: String,
    enum: ["New", "In Progress", "Waiting for Student", "Resolved"],
    default: "New",
  },
  adminNotes: { type: String, default: "", trim: true, maxlength: 1500 },
  studentReply: { type: String, trim: true, maxlength: 1500 },
  adminNotificationReadBy: { type: [String], default: undefined, select: false },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});
const notificationSchema = new mongoose.Schema({
  studentEmail: { type: String, required: true, lowercase: true, trim: true },
  studentId: { type: String, default: "", trim: true, maxlength: 80 },
  title: { type: String, required: true, trim: true, maxlength: 160 },
  message: { type: String, required: true, trim: true, maxlength: 500 },
  subject: { type: String, default: "", trim: true, maxlength: 140 },
  status: { type: String, default: "", trim: true, maxlength: 60 },
  relatedRequestId: { type: mongoose.Schema.Types.ObjectId, ref: "academic_support_requests", default: null },
  isRead: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now },
  readAt: { type: Date, default: null },
});
const academicRecordSchema = new mongoose.Schema({
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: "users", required: true, unique: true },
  academicLevel: { type: String, default: "", trim: true, maxlength: 80 },
  verified: { type: Boolean, default: false },
  semesters: { type: [academicSemesterSchema], default: [] },
  studyPlan: { type: [studyPlanCourseSchema], default: [] },
  studyPlanVerified: { type: Boolean, default: false },
  academicWarnings: { type: [academicWarningSchema], default: [] },
  updatedAt: { type: Date, default: Date.now },
});
academicRecordSchema.add({
  sourceKind: { type: String, enum: ["academic-record", "demo"], default: "academic-record" },
  sourceName: { type: String, default: "", maxlength: 200 },
  completedStages: { type: [String], default: [] },
});
const demoAcademicRecordSchema = academicRecordSchema.clone();
demoAcademicRecordSchema.add({ demoSnapshot: {
  academicYear: { type: String, maxlength: 40 },
  attendancePercentage: { type: Number, min: 0, max: 100 },
  englishRequirementMet: { type: Boolean },
  warningMessages: { type: [String], default: [] },
  eligibilityIsOfficialDecision: { type: Boolean, default: false },
  riskBandIsModelPrediction: { type: Boolean, default: false },
}, datasetStudentId: { type: String, required: true }, importHash: { type: String, required: true } });
const studentSessionSchema = new mongoose.Schema({
  tokenHash: { type: String, required: true, unique: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: "users", required: true },
  credentialHash: { type: String, required: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } },
});
const academicAuditSchema = new mongoose.Schema({
  adminEmail: { type: String, required: true, lowercase: true, trim: true },
  studentId: { type: mongoose.Schema.Types.ObjectId, ref: "users", required: true },
  changedFields: { type: [String], required: true },
  createdAt: { type: Date, default: Date.now },
});
/* Mongoose models for users, OTPs, and password resets. These will be used to interact with the MongoDB database. */
const UserModel = mongoose.models.users || mongoose.model("users", userSchema);
const OtpModel = mongoose.models.otps || mongoose.model("otps", otpSchema);
const PasswordResetModel =
  mongoose.models.password_resets || mongoose.model("password_resets", passwordResetSchema);
const AdminAccountModel =
  mongoose.models.admin_accounts || mongoose.model("admin_accounts", adminAccountSchema);
const AdminSessionModel =
  mongoose.models.admin_sessions || mongoose.model("admin_sessions", adminSessionSchema);
const AdminOtpModel = mongoose.models.admin_otps || mongoose.model("admin_otps", adminOtpSchema);
const AdminPasswordResetModel =
  mongoose.models.admin_password_resets ||
  mongoose.model("admin_password_resets", adminPasswordResetSchema);
const AcademicRecordModel =
  mongoose.models.academic_records || mongoose.model("academic_records", academicRecordSchema);
const AcademicAuditModel =
  mongoose.models.academic_audits || mongoose.model("academic_audits", academicAuditSchema);
const AcademicSupportRequestModel =
  mongoose.models.academic_support_requests || mongoose.model("academic_support_requests", academicSupportRequestSchema);
const NotificationModel =
  mongoose.models.student_notifications || mongoose.model("student_notifications", notificationSchema);

const StudentSessionModel = mongoose.models.student_sessions || mongoose.model("student_sessions", studentSessionSchema);
const DemoAcademicRecordModel = mongoose.models.academic_demo_records || mongoose.model("academic_demo_records", demoAcademicRecordSchema);

const getStudentNotificationEmail = (req) => {
  const candidates = [
    req?.user?.email,
    req?.body?.email,
    req?.body?.studentEmail,
    req?.query?.email,
    req?.headers?.["x-student-email"],
    req?.headers?.["x-user-email"],
  ];

  for (const candidate of candidates) {
    const normalized = normalizeIdentifier(candidate);
    if (normalized) return normalized;
  }

  return "";
};

const loadStudentProfile = async (email) => {
  const normalizedEmail = normalizeIdentifier(email);
  if (!normalizedEmail) return null;

  const studentLookup = UserModel.findOne({ email: normalizedEmail, role: { $ne: "admin" } });
  if (studentLookup && typeof studentLookup.select === "function") {
    return studentLookup.select("_id email studentId name").lean();
  }

  return studentLookup;
};

const ensureStudentNotificationRecord = async (request, status, studentProfile, hasReply) => {
  if (!request || !request._id) return null;

  const studentEmail = normalizeIdentifier(request.studentEmail || "");
  if (!studentEmail) return null;

  const existingNotificationLookup = NotificationModel.findOne({
    relatedRequestId: request._id,
    studentEmail,
  });
  const existingNotification = existingNotificationLookup && typeof existingNotificationLookup.lean === "function"
    ? await existingNotificationLookup.lean()
    : await existingNotificationLookup;

  const nextNotification = {
    studentEmail,
    studentId: studentProfile?.studentId || request.studentId || "",
    title: hasReply ? "New academic support reply" : `Support request ${status === "Resolved" ? "resolved" : "updated"}`,
    message: hasReply
      ? `Academic Support replied to "${request.subject || "Academic support request"}". Open the Support Request Center to read it.`
      : `Your support request "${request.subject || "Academic support request"}" is now ${status}.`,
    subject: request.subject || "Academic support request",
    status,
    relatedRequestId: request._id,
    isRead: false,
    createdAt: new Date(),
    readAt: null,
  };

  if (studentProfile.notificationPreferences?.language === "ar") {
    nextNotification.title = hasReply ? "رد جديد من الدعم الأكاديمي" : "تحديث طلب الدعم";
    nextNotification.message = "تم تحديث طلبك. افتح مركز طلبات الدعم لعرض التفاصيل.";
  }
  if (existingNotification) {
    return NotificationModel.findOneAndUpdate(
      { _id: existingNotification._id },
      { $set: nextNotification },
      { new: true, runValidators: true }
    );
  }

  // A request has one inbox entry. Its ID is safe to reuse in the separate inbox collection.
  return NotificationModel.findOneAndUpdate(
    { _id: request._id, studentEmail },
    { $set: nextNotification },
    { upsert: true, new: true, runValidators: true }
  );
};

const notificationPreferences = (student) => ({
  inApp: student.notificationPreferences?.inApp !== false,
  email: student.notificationPreferences?.email === true,
  sms: student.notificationPreferences?.sms === true,
  ...(student.notificationPreferences?.language && { language: student.notificationPreferences.language }),
});

const getNotificationSmtp = () => {
  try {
    const smtp = getSmtpConfig({ log: false });
    return smtp.port > 0 && smtp.port <= 65535 ? smtp : null;
  } catch {
    return null;
  }
};

const createNotificationTransport = (smtp) => nodemailer.createTransport({
  host: smtp.host,
  port: smtp.port,
  secure: smtp.secure,
  requireTLS: !smtp.secure,
  auth: { user: smtp.user, pass: smtp.pass },
  dnsTimeout: 5000,
  connectionTimeout: 5000,
  greetingTimeout: 5000,
  socketTimeout: 10000,
});

let notificationSmtpProbe;
const verifyNotificationTransport = async (smtp = getNotificationSmtp()) => {
  if (!smtp) return false;
  const key = crypto.createHash("sha256").update(JSON.stringify(smtp)).digest("hex");
  if (notificationSmtpProbe?.key === key && notificationSmtpProbe.expiresAt > Date.now()) {
    return notificationSmtpProbe.result;
  }

  // Verify establishes a secure, authenticated SMTP session without sending a message.
  const probe = { key, expiresAt: Infinity };
  probe.result = Promise.resolve().then(() => createNotificationTransport(smtp).verify())
    .then((ready) => ready === true, () => false)
    .then((ready) => {
      probe.expiresAt = Date.now() + (ready ? 60000 : 15000);
      return ready;
    });
  notificationSmtpProbe = probe;
  return probe.result;
};

const isNotificationEmail = (email) =>
  isUtasStudentEmail(email) && /^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@utas\.edu\.om$/i.test(email);

const hasVerifiedNotificationEmail = (student) =>
  !student.isDemo && isNotificationEmail(student.email) &&
  student.notificationEmailVerifiedAddress === student.email && Boolean(student.notificationEmailVerifiedAt);

const notificationEmailStatus = async (student, smtp = getNotificationSmtp()) => {
  if (student.isDemo) return "demoUnavailable";
  if (!isNotificationEmail(student.email)) return "universityEmailRequired";
  if (!smtp) return "notConfigured";
  if (!(await verifyNotificationTransport(smtp))) return "deliveryUnavailable";
  return hasVerifiedNotificationEmail(student) ? "available" : "verificationRequired";
};

const notificationChannels = async (student) => ({
  inApp: "available",
  email: await notificationEmailStatus(student),
  sms: alerts.smsStatus(student),
});

const sendNotificationEmail = (smtp, recipient, message) => createNotificationTransport(smtp)
  .sendMail({ from: smtp.from, to: { address: recipient, name: "" }, ...message });

const alerts = require("./alerts");
const DeliveryModel = mongoose.models.notification_delivery || mongoose.model("notification_delivery",
  new mongoose.Schema({ _id: String, category: String, channel: String, state: String }, { timestamps: true }));
const deliver = alerts.dispatcher({
  Ledger: DeliveryModel, Notification: NotificationModel,
  async sendEmail(student, text) {
    if (!hasVerifiedNotificationEmail(student)) throw new Error("Unverified");
    const smtp = getNotificationSmtp();
    if (!(await verifyNotificationTransport(smtp))) throw new Error("SMTP unavailable");
    const result = await sendNotificationEmail(smtp, student.email, {
      subject: student.notificationPreferences.language === "ar" ? "تحديث بوابة الطالب" : "UTAS Student Portal update", text,
    });
    if (!result.accepted?.length) throw new Error("Rejected");
  },
});

const notifySupportStatus = async (request, status, hasReply) => {
  const email = normalizeIdentifier(request.studentEmail);
  if (!email) return;
  const student = await UserModel.findOne({
    email,
    ...(request.studentAccountId ? { _id: request.studentAccountId } : {}),
    role: { $ne: "admin" },
  });
  if (!student || (request.studentId && request.studentId !== student.studentId)) return;
  const recipient = request.studentAccountId || request.studentId ? student :
    { _id: student._id, notificationPreferences: { ...notificationPreferences(student), sms: false, email: false } };
  await deliver(recipient, "academicSupport", [request._id, request.updatedAt, status],
    () => ensureStudentNotificationRecord(request, status, student, hasReply));
};

const ADMIN_IDENTITIES = [
  { email: "admin@studentsupport.ai", passwordHashEnv: "ADMIN_1_PASSWORD_HASH" },
  { email: "support.admin@studentsupport.ai", passwordHashEnv: "ADMIN_2_PASSWORD_HASH" },
];
const ADMIN_SESSION_COOKIE = "student_support_admin_session";
const ADMIN_SESSION_TTL_MS = 8 * 60 * 60 * 1000;
const ADMIN_TOKEN_BYTES = 32;
const getAdminIdentity = (email) =>
  ADMIN_IDENTITIES.find((identity) => identity.email === normalizeIdentifier(email));
const hashToken = (token) => crypto.createHash("sha256").update(token).digest("hex");
const safeTokenEquals = (left, right) => {
  const leftBuffer = Buffer.from(String(left || ""));
  const rightBuffer = Buffer.from(String(right || ""));
  return leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer);
};
const getAdminPasswordHash = (identity) => {
  const passwordHash = process.env[identity.passwordHashEnv] || "";
  return isBcryptHash(passwordHash) ? passwordHash : "";
};
const adminRequestLimits = new Map();
const createRateLimiter = (keyPrefix, limit, windowMs) => (req, res, next) => {
  const now = Date.now();
  const key = `${keyPrefix}:${req.ip || req.socket.remoteAddress || "unknown"}`;
  const current = adminRequestLimits.get(key);
  if (!current || current.resetAt <= now) {
    adminRequestLimits.set(key, { count: 1, resetAt: now + windowMs });
    return next();
  }
  if (current.count >= limit) {
    res.set("Retry-After", String(Math.ceil((current.resetAt - now) / 1000)));
    return res.status(429).send({ success: false, message: "Too many attempts. Please try again later." });
  }
  current.count += 1;
  return next();
};
const adminLoginLimiter = createRateLimiter("admin-login", 5, 15 * 60 * 1000);
const adminResetLimiter = createRateLimiter("admin-reset", 3, 15 * 60 * 1000);
const adminVerifyLimiter = createRateLimiter("admin-reset-verify", 8, 15 * 60 * 1000);

const ensureAdminAccount = async (identity) => {
  let account = await AdminAccountModel.findOne({ email: identity.email });
  if (account) return account;
  const configuredHash = getAdminPasswordHash(identity);
  if (!configuredHash) return null;
  account = await AdminAccountModel.findOneAndUpdate(
    { email: identity.email },
    {
      $setOnInsert: {
        email: identity.email,
        passwordHash: configuredHash,
        displayName: "",
        title: "",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
  return account;
};

const getRequestCookie = (req, name) => {
  const cookieHeader = req.headers.cookie || "";
  const cookie = cookieHeader.split(";").map((part) => part.trim())
    .find((part) => part.startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.slice(name.length + 1)) : "";
};

const adminAuthMiddleware = async (req, res, next) => {
  const publicAuthPaths = new Set([
    "/auth/login",
    "/auth/forgot-password",
    "/auth/verify-reset-otp",
    "/auth/reset-password",
  ]);
  if (publicAuthPaths.has(req.path)) return next();
  if (!isDatabaseConnected()) {
    return res.status(503).send({ success: false, message: "Database not connected" });
  }

  try {
    const token = getRequestCookie(req, ADMIN_SESSION_COOKIE);
    if (!token) return res.status(401).send({ success: false, message: "Admin authentication required" });
    const session = await AdminSessionModel.findOne({
      tokenHash: hashToken(token),
      expiresAt: { $gt: new Date() },
    });
    if (!session) return res.status(401).send({ success: false, message: "Admin session expired" });
    req.admin = { email: session.adminEmail, session };

    if (!["GET", "HEAD", "OPTIONS"].includes(req.method)) {
      const csrfToken = req.get("x-csrf-token") || "";
      if (!csrfToken || !safeTokenEquals(hashToken(csrfToken), session.csrfHash)) {
        return res.status(403).send({ success: false, message: "CSRF validation failed" });
      }
    }
    return next();
  } catch (error) {
    console.error(`[admin-auth] Session validation failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to validate Admin session" });
  }
};

app.use("/admin", adminAuthMiddleware);

const isBcryptHash = (password = "") => /^\$2[aby]\$\d{2}\$/.test(password);

let activeDatabaseConnection = null;

const isDatabaseConnected = () => {
  if (process.env.NODE_ENV === "test") {
    return true;
  }

  const connection = activeDatabaseConnection || mongoose.connection;

  if (!connection) {
    return false;
  }

  const readyState = connection.readyState;
  const hasDatabase = Boolean(connection.db && connection.db.databaseName);

  return readyState === 1 || hasDatabase;
};

const maskMongoUri = (uri = "") =>
  uri.replace(/\/\/([^:]+):([^@]+)@/, "//***:***@");

const getDatabaseState = () => {
  const states = {
    0: "disconnected",
    1: "connected",
    2: "connecting",
    3: "disconnecting",
  };

  return states[mongoose.connection.readyState] || "unknown";
};

const withTimeout = (operation, timeoutMs, message) => {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  const promise = Promise.resolve().then(operation);

  return Promise.race([promise, timeout]).finally(() => clearTimeout(timeoutId));
};

const getBooleanEnv = (name) => String(process.env[name] || "").toLowerCase() === "true";

const buildMongoConnectionOptions = (connectionTimeoutMs) => {
  const options = {
    serverSelectionTimeoutMS: connectionTimeoutMs,
    connectTimeoutMS: connectionTimeoutMs,
    socketTimeoutMS: Number(process.env.DB_SOCKET_TIMEOUT_MS) || 45000,
    maxPoolSize: Number(process.env.DB_MAX_POOL_SIZE) || 10,
    minPoolSize: Number(process.env.DB_MIN_POOL_SIZE) || 0,
    retryWrites: true,
    tls: true,
  };

  const allowInvalidCerts = getBooleanEnv("MONGODB_TLS_ALLOW_INVALID_CERTS");

  if (allowInvalidCerts) {
    if (process.env.NODE_ENV === "production") {
      console.warn(
        "[database] Ignoring MONGODB_TLS_ALLOW_INVALID_CERTS=true because NODE_ENV=production."
      );
    } else {
      // Local troubleshooting only. Do not enable in production because it disables TLS certificate validation.
      options.tlsAllowInvalidCertificates = true;
      console.warn(
        "[database] WARNING: TLS certificate validation is disabled for this local run only."
      );
    }
  }

  return options;
};
/* Connect to MongoDB using the connection string in MONGO_URI. 
Includes enhanced error handling and an optional fallback for SRV connection issues. */
const getDirectMongoUri = (mongoUri) => {
  try {
    const parsedUri = new URL(mongoUri);
    if (parsedUri.protocol !== "mongodb+srv:") {
      return null;
    }

    const directHosts = {
      "cluster0.uvgfguu.mongodb.net": [
        "ac-qa5oois-shard-00-00.uvgfguu.mongodb.net:27017",
        "ac-qa5oois-shard-00-01.uvgfguu.mongodb.net:27017",
        "ac-qa5oois-shard-00-02.uvgfguu.mongodb.net:27017",
      ].join(","),
    };
    const directHost = directHosts[parsedUri.hostname];

    if (!directHost) {
      return null;
    }

    const databaseName = parsedUri.pathname || "/Student";
    const username = decodeURIComponent(parsedUri.username);
    const password = decodeURIComponent(parsedUri.password);

    return `mongodb://${encodeURIComponent(username)}:${encodeURIComponent(password)}@${directHost}${databaseName}?tls=true&authSource=admin&retryWrites=true&w=majority&appName=Cluster0`;
  } catch (error) {
    return null;
  }
};
/* Log the target MongoDB connection details (without sensitive information) for easier debugging of connection issues. */
const logConnectionTarget = (mongoUri) => {
  try {
    const parsedUri = new URL(mongoUri);
    console.log(
      `[database] target: protocol=${parsedUri.protocol}, host=${parsedUri.hostname}, database=${parsedUri.pathname || "/"}`
    );
  } catch (error) {
    console.error("[database] MONGO_URI could not be parsed as a valid MongoDB URI.");
  }
};
/* Enhanced database error logging with specific hints based on common MongoDB connection issues. */
const logDatabaseError = (error) => {
  console.error("[database] MongoDB connection failed");
  console.error(`[database] State: ${getDatabaseState()}`);
  console.error(`[database] Error name: ${error.name || "UnknownError"}`);
  if (error.code) {
    console.error(`[database] Error code: ${error.code}`);
  }
  console.error(`[database] Error message: ${error.message}`);

  const message = error.message.toLowerCase();

  if (
    message.includes("certificate") ||
    message.includes("self-signed") ||
    message.includes("unable to verify") ||
    message.includes("tls") ||
    message.includes("ssl")
  ) {
    console.error("[database] Hint: TLS certificate validation failed.");
    console.error("[database] Hint: Check your system date/time, corporate proxy/antivirus TLS inspection, and Node CA trust.");
    console.error("[database] Hint: For local testing only, set MONGODB_TLS_ALLOW_INVALID_CERTS=true in server/.env.");
  } else if (message.includes("bad auth") || message.includes("authentication failed")) {
    console.error("[database] Hint: Check the MongoDB username/password in server/.env.");
  } else if (message.includes("querysrv") || message.includes("enotfound") || message.includes("etimeout")) {
    console.error("[database] Hint: Check your internet/DNS connection and the Atlas cluster host in MONGO_URI.");
  } else if (message.includes("server selection") || message.includes("timed out") || message.includes("econnrefused")) {
    console.error("[database] Hint: Check MongoDB Atlas Network Access and whitelist your current IP address.");
  }
};
/* Connect to MongoDB and start the Express server. */
const connectDatabase = async () => {
  const mongoUri = process.env.MONGO_URI;
  const connectionTimeoutMs = Number(process.env.DB_CONNECTION_TIMEOUT_MS) || 30000;

  if (!mongoUri) {
    throw new Error("MONGO_URI is missing. Add it to server/.env.");
  }

  console.log(`[database] dotenv: ${dotenvResult.error ? "server/.env not found" : "server/.env loaded"}`);
  console.log(`[database] connecting: ${maskMongoUri(mongoUri)}`);
  logConnectionTarget(mongoUri);

  const connectionOptions = buildMongoConnectionOptions(connectionTimeoutMs);

  try {
    await withTimeout(
      () => mongoose.connect(mongoUri, connectionOptions),
      connectionTimeoutMs,
      `MongoDB SRV connection timed out after ${connectionTimeoutMs}ms`
    );

    activeDatabaseConnection = mongoose.connection;
    console.log("[database] MongoDB connected successfully");
    console.log(`[database] Database: ${mongoose.connection.db?.databaseName || mongoose.connection.name || "connected"}`);
  } catch (error) {
    const directMongoUri = getDirectMongoUri(mongoUri);

    if (directMongoUri) {
      console.warn("[database] SRV connection failed. Retrying with direct MongoDB connection on port 27017.");
      console.warn(`[database] direct fallback: ${maskMongoUri(directMongoUri)}`);

      try {
        await mongoose.disconnect().catch(() => {});
        await withTimeout(
          () => mongoose.connect(directMongoUri, connectionOptions),
          connectionTimeoutMs,
          `MongoDB direct fallback timed out after ${connectionTimeoutMs}ms`
        );

        activeDatabaseConnection = mongoose.connection;
        console.log("[database] MongoDB connected successfully using direct fallback");
        console.log(`[database] Database: ${mongoose.connection.db?.databaseName || mongoose.connection.name || "connected"}`);
        return;
      } catch (fallbackError) {
        await mongoose.disconnect().catch(() => {});
        logDatabaseError(fallbackError);
        throw fallbackError;
      }
    }

    await mongoose.disconnect().catch(() => {});
    logDatabaseError(error);
    throw error;
  }
};
const studentAuth = createStudentAuth({ Session: StudentSessionModel, User: UserModel, isDatabaseConnected, allowedOrigins: allowedClientOrigins });
app.use("/student", studentAuth.requireStudent);
app.post("/student/auth/logout", studentAuth.logout);
const loadStudentAcademicView = async student => {
  const allowDemo = student.isDemo === true;
  const record = await toPlainObject(await AcademicRecordModel.findOne({ studentId: student._id }));
  const official = !allowDemo && record?.sourceKind === "demo" ? null : record;
  // An existing academic record always wins; demo data never replaces it.
  const linkedDemo = official || !allowDemo ? null : await toPlainObject(await DemoAcademicRecordModel.findOne({ studentId: student._id }));
  const demo = linkedDemo?.datasetStudentId && linkedDemo.datasetStudentId !== student.studentId ? null : linkedDemo;
  const graduationEvidence = allowDemo ? null : await loadGraduationEvidence();
  return buildAcademicView(student, official || demo, !official && Boolean(demo), { graduationEvidence });
};
app.get("/student/me", async (req, res) => {
  try { return res.send({ success: true, ...await loadStudentAcademicView(req.student) }); }
  catch { return res.status(500).send({ success: false, message: "Unable to load academic record" }); }
});

/* Define Express routes for user registration, login, OTP sending, and other functionalities. */
app.get("/getUsers", adminAuthMiddleware, async (req, res) => {
  try {
    if (!isDatabaseConnected()) {
      return res.status(503).send({
        success: false,
        message: "Database not connected",
      });
    }

    const users = await UserModel.find({}).select("-password");
    res.send(users);
  } catch (error) {
    res.status(500).send({
      success: false,
      message: "Read Error",
      error: error.message,
    });
  }
});

app.put("/student/profile", async (req, res) => {
  try {
    if (!isDatabaseConnected()) {
      return res.status(503).send({ success: false, message: "Database not connected" });
    }

    const disallowedUpdates = Object.keys(req.body || {}).filter((key) => key !== "phoneNumber");
    if (disallowedUpdates.length) {
      return res.status(400).send({
        success: false,
        message: `Protected student fields cannot be updated: ${disallowedUpdates.join(", ")}`,
      });
    }

    const email = req.student.email;
    if (!email) {
      return res.status(400).send({ success: false, message: "Student email is required" });
    }

    const phoneNumber = typeof req.body?.phoneNumber === "string" ? req.body.phoneNumber.trim() : null;
    const hasPhoneUpdate = Object.prototype.hasOwnProperty.call(req.body || {}, "phoneNumber");

    if (!hasPhoneUpdate) {
      return res.status(400).send({ success: false, message: "No profile fields were provided" });
    }

    if (!isPhoneNumber(phoneNumber)) {
      return res.status(400).send({ success: false, message: "Phone number format is invalid" });
    }

    const existingUser = req.student;
    if (!existingUser) {
      return res.status(404).send({ success: false, message: "Student account not found" });
    }

    const updates = { phoneNumber };

    const user = await UserModel.findOneAndUpdate(
      { _id: existingUser._id, email },
      { $set: updates, ...(existingUser.phoneNumber !== phoneNumber && {
        $unset: { notificationPhoneVerifiedNumber: "", notificationPhoneVerifiedAt: "", smsChallenge: "", "notificationPreferences.sms": "" },
      }) },
      { new: true, runValidators: true }
    );

    if (!user) {
      return res.status(404).send({ success: false, message: "Student record could not be updated" });
    }

    const safeUser = user.toObject ? user.toObject() : { ...user };
    delete safeUser.password;

    return res.send({
      success: true,
      message: "Profile updated successfully",
      user: {
        _id: safeUser._id,
        name: safeUser.name,
        email: safeUser.email,
        studentId: safeUser.studentId,
        phoneNumber: safeUser.phoneNumber,
        program: safeUser.program,
        academicYear: safeUser.academicYear,
        department: safeUser.department,
      },
    });
  } catch (error) {
    const detail = error?.message || "Unknown server error";
    console.error(`[student-profile] Update failed (${error.name || "Error"}): ${detail}`);
    return res.status(500).send({ success: false, message: `Unable to update profile: ${detail}` });
  }
});

app.get("/student/academic-progress", async (req, res) => {
  try {
    if (!isDatabaseConnected()) {
      return res.status(503).send({ success: false, message: "Database not connected" });
    }

    const view = await loadStudentAcademicView(req.student);
    if (view.progress.provenance.kind === "demo") {
      const demoProgress = calculateDemoGraduationProgress(req.student, view.student.academicRecord, view.progress);
      if (demoProgress) view.progress.demoGraduationProgress = demoProgress;
    }
    return res.send({ success: true, ...view });
  } catch (error) {
    console.error(`[student-progress] Load failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to load academic progress" });
  }
});

app.get("/student/support-requests", async (req, res) => {
  try {
    if (!isDatabaseConnected()) {
      return res.status(503).send({ success: false, message: "Database not connected" });
    }

    const email = req.student.email;
    if (!email) {
      return res.status(400).send({ success: false, message: "Student email is required" });
    }

    const requests = await AcademicSupportRequestModel.find({
      studentEmail: email,
      $or: [{ studentAccountId: req.student._id }, { studentAccountId: null }],
    }).sort({ createdAt: -1 }).lean();
    return res.send({
      success: true,
      requests: requests.map(({ adminNotes, ...request }) => request),
    });
  } catch (error) {
    console.error(`[student-support] Request lookup failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to load support requests" });
  }
});
// student will send the requst 
app.post("/student/support-requests", async (req, res) => {
  try {
    if (!isDatabaseConnected()) {
      return res.status(503).send({ success: false, message: "Database not connected" });
    }

    const email = req.student.email;
    const category = String(req.body?.category || "").trim();
    const subject = String(req.body?.subject || "").trim();
    const message = String(req.body?.message || "").trim();
    const priority = String(req.body?.priority || "Medium").trim();
    const preferredContact = req.body?.preferredContact === undefined ? "Email" : req.body.preferredContact;

    if (!email) {
      return res.status(400).send({ success: false, message: "Student email is required" });
    }
    if (!isUtasStudentEmail(email)) {
      return res.status(400).send({ success: false, message: STUDENT_EMAIL_MESSAGE });
    }
    if (preferredContact !== "Email") {
      return res.status(400).send({ success: false, message: "Email is the only contact method for new support requests." });
    }
    if (!category) {
      return res.status(400).send({ success: false, message: "Please select a support category" });
    }
    if (!subject || subject.length < 3) {
      return res.status(400).send({ success: false, message: "Please provide a brief subject line" });
    }
    if (!message || message.length < 15) {
      return res.status(400).send({ success: false, message: "Please add a clear explanation of the issue" });
    }

    const studentLookup = UserModel.findOne({ email, role: { $ne: "admin" } });
    const student = studentLookup && typeof studentLookup.select === "function"
      ? await studentLookup.select("_id name studentId email")
      : await studentLookup;

    if (!student) {
      return res.status(404).send({ success: false, message: "Student account not found" });
    }
// will sive the requist 
    const request = await AcademicSupportRequestModel.create({
      studentAccountId: student._id,
      studentEmail: email,
      studentName: student.name || "Student",
      studentId: student.studentId || "",
      category,
      subject,
      priority: ["Low", "Medium", "High"].includes(priority) ? priority : "Medium",
      preferredContact: "Email",
      message,
      status: "New",
      adminNotes: "",
    });

    return res.status(201).send({
      success: true,
      message: "Academic support request submitted successfully.",
      request: request.toObject ? request.toObject() : request,
    });
  } catch (error) {
    console.error(`[student-support] Request submission failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to submit support request" });
  }
});

app.get("/admin/support-requests", async (req, res) => {
  try {
    if (!isDatabaseConnected()) {
      return res.status(503).send({ success: false, message: "Database not connected" });
    }

    const requests = await AcademicSupportRequestModel.find({}).sort({ createdAt: -1 }).lean();
    return res.send({ success: true, requests });
  } catch (error) {
    console.error(`[admin-support] Request load failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to load support requests" });
  }
});

// Each persisted support request is its own notification. Opening the inbox cannot create another one.
app.get("/admin/support-notifications", async (req, res) => {
  try {
    const unread = { adminNotificationReadBy: { $ne: req.admin.email } };
    const [notifications, unreadCount] = await Promise.all([
      AcademicSupportRequestModel.find(unread).select("_id studentName category subject createdAt")
        .sort({ createdAt: -1, _id: -1 }).limit(20).lean(),
      AcademicSupportRequestModel.countDocuments(unread),
    ]);
    return res.send({ notifications, unreadCount });
  } catch {
    return res.status(500).send({ message: "Unable to load support notifications." });
  }
});

app.put("/admin/support-notifications/:id/read", async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id)) return res.status(404).send({ message: "Notification not found." });
  try {
    const result = await AcademicSupportRequestModel.updateOne(
      { _id: req.params.id },
      { $addToSet: { adminNotificationReadBy: req.admin.email } },
    );
    if (!result.matchedCount) return res.status(404).send({ message: "Notification not found." });
    return res.send({ success: true });
  } catch {
    return res.status(500).send({ message: "Unable to mark the notification as read." });
  }
});

app.get("/student/notification-preferences", async (req, res) => {
  res.send({ preferences: notificationPreferences(req.student), channels: await notificationChannels(req.student) });
});

const notificationEmailOwner = (student) => ({
  _id: student._id,
  email: student.email,
  role: { $ne: "admin" },
  isDemo: { $ne: true },
});

const notificationCodeDigest = (email, code) =>
  crypto.createHash("sha256").update(email).update(":").update(code).digest("hex");

app.post("/student/notification-preferences/email-verification", async (req, res) => {
  const student = req.student;
  const smtp = getNotificationSmtp();
  const status = await notificationEmailStatus(student, smtp);
  if (status === "deliveryUnavailable") {
    return res.status(503).send({ message: "Email delivery is temporarily unavailable" });
  }
  if (status !== "verificationRequired") {
    return res.status(400).send({ message: "Email verification is unavailable or already complete" });
  }
  const now = new Date();
  const code = crypto.randomBytes(16).toString("hex");
  const digest = notificationCodeDigest(student.email, code);
  const owner = notificationEmailOwner(student);
  try {
    const claim = await UserModel.updateOne({
      ...owner,
      notificationEmailVerifiedAddress: { $ne: student.email },
      $or: [
        { "notificationEmailChallenge.resendAfter": { $exists: false } },
        { "notificationEmailChallenge.resendAfter": { $lte: now } },
      ],
    }, { $set: { notificationEmailChallenge: {
      digest, expiresAt: new Date(now.getTime() + 600000), resendAfter: new Date(now.getTime() + 60000),
    } } });
    if (!claim.modifiedCount) return res.status(429).send({ message: "Wait a minute before requesting another code" });
    try {
      const result = await sendNotificationEmail(smtp, student.email, {
        subject: "Verify your UTAS notification email",
        text: `Enter this code in Notification Preferences within 10 minutes: ${code}`,
      });
      if (!result.accepted?.length) throw new Error("SMTP rejected the message");
    } catch (error) {
      await UserModel.updateOne({ ...owner, "notificationEmailChallenge.digest": digest }, {
        $unset: { "notificationEmailChallenge.digest": "", "notificationEmailChallenge.expiresAt": "" },
      });
      throw error;
    }
    return res.status(202).send({ success: true });
  } catch {
    console.error("[student-notifications] Verification email request failed.");
    return res.status(503).send({ message: "Unable to send a verification code" });
  }
});

app.post("/student/notification-preferences/email-verification/confirm", async (req, res) => {
  const student = req.student;
  const code = typeof req.body?.code === "string" ? req.body.code.trim().toLowerCase() : "";
  if (student.isDemo || !isNotificationEmail(student.email) || !/^[a-f0-9]{32}$/.test(code)) {
    return res.status(400).send({ message: "Invalid or expired verification code" });
  }
  try {
    const verified = await UserModel.findOneAndUpdate({
      ...notificationEmailOwner(student),
      "notificationEmailChallenge.digest": notificationCodeDigest(student.email, code),
      "notificationEmailChallenge.expiresAt": { $gt: new Date() },
    }, {
      $set: {
        notificationEmailVerifiedAddress: student.email,
        notificationEmailVerifiedAt: new Date(),
        "notificationPreferences.email": false,
      },
      $unset: { notificationEmailChallenge: "" },
    }, { new: true });
    if (!verified) return res.status(400).send({ message: "Invalid or expired verification code" });
    return res.send({ channels: await notificationChannels(verified) });
  } catch {
    return res.status(500).send({ message: "Unable to verify the email address" });
  }
});

app.use("/student/notification-preferences/sms-verification", createRateLimiter("sms-verification", 15, 600000));
require("./phoneVerification")(app, UserModel, notificationChannels);

app.put("/student/notification-preferences", async (req, res) => {
  const fields = ["inApp", "email", "sms"];
  const input = req.body?.preferences;
  if (!input || typeof input !== "object" || Object.keys(input).some(key => ![...fields, ...alerts.categories, "language"].includes(key)) ||
      alerts.categories.some(key => key in input && typeof input[key] !== "boolean") ||
      ("language" in input && !["en", "ar"].includes(input.language)) || fields.some((field) => typeof input[field] !== "boolean")) {
    return res.status(400).send({ message: "Invalid notification preferences" });
  }
  const channels = await notificationChannels(req.student);
  const enablingEmail = input.email && !notificationPreferences(req.student).email;
  if ((input.sms && channels.sms !== "available") || (enablingEmail && channels.email !== "available")) {
    return res.status(400).send({ message: "The selected channel is unavailable" });
  }
  try {
    // Accept older clients' boolean category keys without persisting category filters.
    const { inApp, email, sms, language = req.student.notificationPreferences?.language } = input;
    const preferences = { inApp, email, sms, ...(language && { language }) };
    const student = await UserModel.findOneAndUpdate(
      {
        _id: req.student._id,
        email: req.student.email,
        role: { $ne: "admin" },
        ...(input.sms ? { phoneNumber: req.student.phoneNumber, isDemo: { $ne: true },
          notificationPhoneVerifiedNumber: alerts.number(req.student),
          notificationPhoneVerifiedAt: req.student.notificationPhoneVerifiedAt } : {}),
        ...(enablingEmail ? {
          isDemo: { $ne: true },
          notificationEmailVerifiedAddress: req.student.email,
          notificationEmailVerifiedAt: req.student.notificationEmailVerifiedAt,
        } : {}),
      },
      { $set: { notificationPreferences: preferences } },
      { new: true, runValidators: true }
    );
    if (!student) return res.status(404).send({ message: "Student account not found" });
    return res.send({ preferences: notificationPreferences(student), channels: await notificationChannels(student) });
  } catch (error) {
    console.error(`[student-notifications] Preferences update failed (${error.name || "Error"}).`);
    return res.status(500).send({ message: "Unable to save notification preferences" });
  }
});

app.get("/student/notifications", async (req, res) => {
  try {
    if (!isDatabaseConnected()) {
      return res.status(503).send({ success: false, message: "Database not connected" });
    }

    const email = getStudentNotificationEmail(req);
    if (!email) {
      return res.status(400).send({ success: false, message: "Student email is required" });
    }

    const studentRecord = await loadStudentProfile(email);
    if (!studentRecord) {
      return res.status(403).send({ success: false, message: "Access denied for this student account" });
    }

    const notifications = await NotificationModel.find({ studentEmail: email }).sort({ createdAt: -1 }).lean();
    const unreadCount = notifications.filter((notification) => !notification.isRead).length;

    return res.send({ success: true, notifications, unreadCount });
  } catch (error) {
    console.error(`[student-notifications] Load failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to load notifications" });
  }
});

app.patch("/student/notifications/:id/read", async (req, res) => {
  try {
    if (!isDatabaseConnected()) {
      return res.status(503).send({ success: false, message: "Database not connected" });
    }

    const email = getStudentNotificationEmail(req);
    const notificationId = req.params.id;

    if (!email) {
      return res.status(400).send({ success: false, message: "Student email is required" });
    }

    const studentRecord = await loadStudentProfile(email);
    if (!studentRecord) {
      return res.status(403).send({ success: false, message: "Access denied for this student account" });
    }

    const notification = await NotificationModel.findOneAndUpdate(
      { _id: notificationId, studentEmail: email },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );

    if (!notification) {
      return res.status(404).send({ success: false, message: "Notification not found" });
    }

    return res.send({ success: true, message: "Notification marked as read.", notification: notification.toObject ? notification.toObject() : notification });
  } catch (error) {
    console.error(`[student-notifications] Mark-read failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to mark notification as read" });
  }
});
 // contact wil the students 
app.put("/admin/support-requests/:id/status", async (req, res) => {
  try {
    if (!isDatabaseConnected()) {
      return res.status(503).send({ success: false, message: "Database not connected" });
    }

    const allowedStatuses = ["New", "In Progress", "Waiting for Student", "Resolved"];
    const nextStatus = String(req.body?.status || "").trim();
    const adminNotes = typeof req.body?.adminNotes === "string" ? req.body.adminNotes.trim() : undefined;
    const studentReply = req.body?.studentReply;

    if (!allowedStatuses.includes(nextStatus)) {
      return res.status(400).send({ success: false, message: "Status is invalid" });
    }
    if (studentReply !== undefined &&
        (typeof studentReply !== "string" || !studentReply.trim() || studentReply.trim().length > 1500)) {
      return res.status(400).send({ success: false, message: "Enter a reply of 1 to 1500 characters." });
    }

    const existingRequestLookup = AcademicSupportRequestModel.findById(req.params.id);
    const existingRequest = existingRequestLookup && typeof existingRequestLookup.lean === "function"
      ? await existingRequestLookup.lean()
      : await existingRequestLookup;

    if (!existingRequest) {
      return res.status(404).send({ success: false, message: "Support request not found" });
    }

    const reply = studentReply?.trim();
    const hasReply = Boolean(reply && reply !== existingRequest.studentReply);
    const priorStatus = String(existingRequest.status || "").trim();
    // Claim the transition once, including when two admins submit the same update.
    const updatedRequest = await AcademicSupportRequestModel.findOneAndUpdate(
      {
        _id: req.params.id,
        status: existingRequest.status,
        updatedAt: existingRequest.updatedAt ?? null,
      },
      {
        $set: {
          status: nextStatus,
          ...(adminNotes !== undefined ? { adminNotes } : {}),
          ...(hasReply ? { studentReply: reply } : {}),
          updatedAt: new Date(),
        },
      },
      { new: true, runValidators: true }
    );
    if (!updatedRequest) return res.status(409).send({ success: false, message: "The request changed. Reload it and try again." });

    if (priorStatus !== nextStatus || hasReply) {
      try {
        await notifySupportStatus(updatedRequest, nextStatus, hasReply);
      } catch (error) {
        console.error(`[student-notifications] Delivery setup failed (${error.name || "Error"}).`);
      }
    }

    return res.send({ success: true, message: "Support request updated.", request: updatedRequest.toObject ? updatedRequest.toObject() : updatedRequest });
  } catch (error) {
    console.error(`[admin-support] Status update failed (${error.name || "Error"}).`);
    console.error(error);
    return res.status(500).send({ success: false, message: "Unable to update support request status" });
  }
});

const generateOtp = () => Math.floor(100000 + Math.random() * 900000).toString();
const generateResetToken = () =>
  `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}${Math.random()
    .toString(36)
    .slice(2)}`;

const storeOtp = async (email, code) => {
  const hashedCode = await bcrypt.hash(code, 10);
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
  await OtpModel.findOneAndUpdate(
    { email },
    { code: hashedCode, expiresAt, createdAt: new Date() },
    { upsert: true, new: true }
  );
};

const createPasswordResetToken = async (email) => {
  const token = generateResetToken();
  const hashedToken = await bcrypt.hash(token, 10);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
  await PasswordResetModel.findOneAndUpdate(
    { email },
    { token: hashedToken, expiresAt, createdAt: new Date() },
    { upsert: true, new: true }
  );
  return token;
};

const isEmailIdentifier = (identifier) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);

const normalizeIdentifier = (identifier) => String(identifier || "").trim().toLowerCase();

const toPlainObject = async (document) => {
  if (!document) {
    return document;
  }
  if (typeof document.toObject === "function") {
    return document.toObject();
  }
  if (typeof document.lean === "function") {
    return document.lean();
  }
  return document;
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const buildIdentifierQuery = (identifier) => {
  const normalizedIdentifier = normalizeIdentifier(identifier);

  if (!normalizedIdentifier) {
    return null;
  }

  const email = isEmailIdentifier(normalizedIdentifier)
    ? { $regex: `^${escapeRegex(normalizedIdentifier)}$`, $options: "i" }
    : normalizedIdentifier;

  return {
    $or: [
      { email },
      { phone: normalizedIdentifier },
      { phoneNumber: normalizedIdentifier },
    ],
  };
};

const findStudentByIdentifier = (identifier) => {
  const query = buildIdentifierQuery(identifier);

  if (!query) {
    return null;
  }

  return UserModel.findOne({
    $and: [{ role: { $ne: "admin" } }, query],
  });
};

const { ENGINE: academicAdvisorEngine } = require("./advisor/respond");
const { languageFor, requestedLanguage } = require("./advisor/bilingual");
const { tutoringRequest } = require("./advisor/assignmentTutor");
const { followUpFor, snapshot, rememberReply } = require("./advisor/followUp");
const { distressAnswer } = require("./advisor/studySupport");
const { orchestrate } = require("./advisor/orchestrate");
const { observeShadow } = require("./advisor/shadowClassifier");

function omitChatUrls(text) {
  return text
    .replace(/\[([^\]\n]+)\]\([^\s)]+\)/g, "$1")
    .replace(/<?(?:\b[a-z][a-z\d+.-]*:\/\/|\/\/(?=[a-z0-9.-]+\.)|\bwww\.)[^\s<>"“”«»،؛]+>?|\b(?:[a-z\d-]+\.)*utas\.edu\.om\b(?:\/[^\s<>"“”«»،؛]*)?/gi,
      url => url.match(/[.!?؟]+$/)?.[0] || "")
    .replace(/[ \t]+([.,!?،؛؟])/g, "$1")
    .trim();
}
const { getContext, keyFor, clearContext } = require("./advisor/context");
const { extractPdf, classifyDocument } = require("./advisor/pdf");
const openAICoach = require("./advisor/openaiCoach").createOpenAICoach();

app.post("/student/chatbot/document", express.raw({ type: "application/pdf", limit: "10mb" }), async (req, res) => {
  try {
    if (!Buffer.isBuffer(req.body)) return res.status(400).send({ success: false, message: "Upload application/pdf binary content." });
    const requestedType = req.query.type ?? "general";
    if (!["general", "outline", "assignment", "quiz"].includes(requestedType)) return res.status(400).send({ success: false, message: "Unknown PDF type." });
    const key = keyFor(req.student, req.studentSession);
    const context = getContext(key);
    const pending = {};
    const uploads = context.pendingDocuments ||= {};
    uploads[requestedType] = pending;
    let document;
    try { document = await extractPdf(req.body); }
    catch (error) {
      if (uploads[requestedType] === pending) delete uploads[requestedType];
      throw error;
    }
    if (getContext(key) !== context || uploads[requestedType] !== pending) {
      return res.status(409).send({ success: false, message: "This upload was cleared or replaced. Select the PDF again." });
    }
    delete uploads[requestedType];
    const detectedType = classifyDocument(document);
    const type = requestedType === "general" || requestedType === "quiz" && ["assignment", "outline"].includes(detectedType)
      ? detectedType : requestedType;
    const slot = type === "quiz" ? "general" : type;
    const attachmentId = crypto.randomUUID();
    const typed = context.courseDocuments ||= {};
    if (!(slot === "general" ? context.document : typed[slot]) &&
        Object.keys(typed).length + Number(Boolean(context.document)) >= 2) {
      return res.status(409).send({ success: false, message: "Two PDFs are already attached. Clear the attachments before adding another." });
    }
    if (slot === "general") {
      context.document = { ...document, type, attachmentId };
      delete context.documentQuestion;
    }
    else {
      typed[type] = { ...document, attachmentId };
      if (type === "assignment") delete context.assignmentTutor;
      if (context.documentPlans) {
        delete context.documentPlans[type];
        delete context.documentPlans.combined;
      }
      if (!context.courseAssistant?.scope || context.courseAssistant.scope === type) delete context.courseAssistant;
    }
    if (context.lastReply?.result.intents.includes("document")) delete context.lastReply;
    if (context.documentPractice?.source === type || slot === "general" && context.documentPractice?.source === "quiz") delete context.documentPractice;
    return res.send({ success: true, type, attachmentId, pages: document.pages, extractable: document.text.trim().length >= 30,
      message: document.text.trim().length >= 30 ? "PDF text extracted. Ask a question about your document." : "Insufficient extractable text. Scanned PDF OCR is not available." });
  } catch (error) {
    return res.status(400).send({ success: false, message: error.message });
  }
}, (error, req, res, next) => error.type === "entity.too.large"
  ? res.status(413).send({ success: false, message: "PDF files must be 10 MB or smaller." })
  : next(error));
app.delete("/student/chatbot/context", (req, res) => {
  clearContext(keyFor(req.student, req.studentSession));
  return res.send({ success: true });
});
app.delete("/student/chatbot/document", (req, res) => {
  const context = getContext(keyFor(req.student, req.studentSession));
  context.document = null;
  delete context.documentQuestion;
  delete context.courseDocuments;
  delete context.courseAssistant;
  delete context.documentPlans;
  delete context.documentLearningSource;
  delete context.documentPractice;
  delete context.assignmentTutor;
  if (context.lastReply?.result.intents.includes("document")) delete context.lastReply;
  for (const type of Object.keys(context.pendingDocuments || {})) delete context.pendingDocuments[type];
  return res.send({ success: true });
});
app.post("/student/chatbot", async (req, res) => {
  let language = languageFor(req.body?.question, req.body?.language);
  try {
    if (typeof req.body?.question !== "string" || !req.body.question.trim() || req.body.question.length > 4000) {
      return res.status(400).send({ success: false, language, message: language === "ar" ? "أدخل سؤالاً أكاديمياً من 1 إلى 4000 حرف." : "Enter an academic question of 1–4000 characters." });
    }
    const question = req.body.question.trim();
    const conversationKey = keyFor(req.student, req.studentSession);
    const context = getContext(conversationKey);
    const explicitLanguage = requestedLanguage(question);
    const preference = ["ar", "en"].includes(req.body.language) ? req.body.language : "auto";
    const followUp = followUpFor(question);
    const stale = typeof req.body.conversationId === "string" && req.body.conversationId !== context.id;
    const tutor = context.assignmentTutor && tutoringRequest(question, context);
    const prior = context.lastReply;
    if (!explicitLanguage && context.documentPractice?.waiting && /^[ab][.)!?.\s]*$/iu.test(question)) {
      language = context.documentPractice.language || language;
    } else if (!explicitLanguage && followUp && !/\p{Script=Arabic}/u.test(question) && prior?.preference === preference) {
      language = prior.language;
    } else if (!explicitLanguage && (tutor?.next || tutor?.restate || followUp && !prior) && !/\p{Script=Arabic}/u.test(question) &&
        context.assignmentTutor &&
        context.assignmentTutor.preference === preference) {
      language = context.assignmentTutor.language || language;
    }
    if (!["ar", "en"].includes(req.body.language) && context.studySupport?.route === "gpa_planning" &&
        (context.gpaPlan?.awaitingCurrent || context.gpaPlan?.awaitingCredits) && /^-?\p{Nd}+(?:[.٫]\p{Nd}+)?[.!؟?]?$/u.test(question)) {
      language = context.gpaPlan.language;
    }
    if (!["ar", "en"].includes(req.body.language) && context.courseAssistant?.awaiting === "hours" &&
        /^[\p{Nd}]+(?:[.٫][\p{Nd}]+)?\s*(?:hours?|hrs?|ساع(?:ة|ات))?[.!؟?]?$/iu.test(question)) {
      language = context.courseAssistant.language || language;
    }
    const distress = distressAnswer(question, language);
    if (distress) {
      delete context.studySupport;
      delete context.lastReply;
      return res.set("X-Academic-Advisor", academicAdvisorEngine).send({ success: true, ...distress, language, conversationId: context.id, engine: academicAdvisorEngine });
    }
    const present = [context.document, ...Object.values(context.courseDocuments || {})].map(document => document?.attachmentId);
    const missingAttachmentIds = Array.isArray(req.body.attachmentIds)
      ? req.body.attachmentIds.slice(0, 2).filter(id => typeof id === "string" && id.length === 36 && !present.includes(id)) : [];
    if (missingAttachmentIds.length) {
      return res.status(409).send({ success: false, code: "chat_documents_missing", language, missingAttachmentIds,
        message: language === "ar" ? "أعد إرفاق ملف PDF لأتمكن من استخدامه في الإجابة." : "Re-upload the PDF so I can use it to answer." });
    }
    if (stale && (followUp === "next" || tutor?.next)) {
      return res.set("X-Academic-Advisor", academicAdvisorEngine).send({ success: true, language,
        conversationId: context.id, engine: academicAdvisorEngine, intents: [], needsSupport: false,
        answer: language === "ar" ? "ما الخطوة أو الموضوع الذي تريد متابعته؟" : "Which step or topic would you like to continue?" });
    }
    const view = await loadStudentAcademicView(req.student);
    const before = followUp ? null : snapshot(context);
    const baseline = orchestrate(view, question, language, context);
    const local = await require("./advisor/ollama").groundedReply(view, question, language, context, baseline);
    if (local.intents.includes("assignment_tutoring") && context.assignmentTutor) {
      context.assignmentTutor.preference = preference;
    }
    const result = process.env.OLLAMA_ENABLED === "true" ? local : await openAICoach(question, language, context, local, conversationKey);
    if (!followUp) rememberReply(context, question, language, preference, local, before);
    else if (context.lastReply && result.intents.length) Object.assign(context.lastReply, { language, preference });
    if (context.documentPractice?.waiting && result.intents.includes("document")) context.documentPractice.language = language;
    observeShadow(question, result.intents);
    const { citations, sources, answer, missingInformation, ...response } = result;
    return res.set("X-Academic-Advisor", academicAdvisorEngine).send({
      success: true,
      ...response,
      ...(local !== baseline && { ollamaAssisted: true }),
      answer: omitChatUrls(answer),
      missingInformation: missingInformation?.map(omitChatUrls),
      language,
      conversationId: context.id,
      engine: academicAdvisorEngine,
    });
  } catch (error) {
    console.error(`[student-chatbot] Failed to answer (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, needsSupport: true, engine: academicAdvisorEngine, language, message: language === "ar" ? "تعذر الوصول إلى معلوماتك الأكاديمية الآن. حاول مرة أخرى أو تواصل مع الدعم الأكاديمي." : "I could not retrieve or analyze your academic information right now. Please try again or use Need Academic Support." });
  }
});
const normalizeSmtpCredential = (value) => String(value || "").replace(/\s+/g, "").trim();

const getConfiguredValue = (...values) => {
  const placeholders = new Set([
    "your_email@gmail.com",
    "your_app_password",
    "your_16_character_app_password",
  ]);

  for (const value of values) {
    if (typeof value !== "string") continue;
    const trimmed = value.trim();
    if (!trimmed) continue;
    if (placeholders.has(trimmed)) continue;
    return trimmed;
  }

  return "";
};

const getSmtpConfig = ({ log = true } = {}) => {
  if (log) logEmailEnvStatus("smtp-config");
  const user = normalizeSmtpCredential(getConfiguredValue(process.env.EMAIL_USER, process.env.SMTP_USER));
  const pass = normalizeSmtpCredential(getConfiguredValue(process.env.EMAIL_PASS, process.env.SMTP_PASS));
  const from = normalizeSmtpCredential(getConfiguredValue(process.env.EMAIL_FROM, process.env.SMTP_FROM, user));
  const portValue = getConfiguredValue(process.env.EMAIL_PORT, process.env.SMTP_PORT, "587");
  const config = {
    host: getConfiguredValue(process.env.EMAIL_HOST, process.env.SMTP_HOST, "smtp.gmail.com"),
    port: Number.parseInt(portValue, 10),
    secure: String(process.env.EMAIL_SECURE || process.env.SMTP_SECURE || "false") === "true",
    user,
    pass,
    from,
  };

  const missing = [];

  if (!config.host) missing.push("EMAIL_HOST or SMTP_HOST");
  if (Number.isNaN(config.port)) missing.push("EMAIL_PORT or SMTP_PORT");
  if (!config.user) missing.push("EMAIL_USER or SMTP_USER");
  if (!config.pass) missing.push("EMAIL_PASS or SMTP_PASS");

  if (missing.length > 0) {
    const error = new Error(
      `Email delivery is not configured. Missing or invalid: ${missing.join(", ")}`
    );
    error.statusCode = 500;
    error.publicMessage =
      "Email service is not configured. Set EMAIL_USER and EMAIL_PASS in server/.env.";
    throw error;
  }

  return config;
};
/* Send an OTP email to the specified email address using nodemailer and the SMTP configuration from environment variables. */
const sendOtpEmail = async (email, code) => {
  const smtpConfig = getSmtpConfig();
  console.log("[email] Sending OTP email.");

  try {
    const transporter = nodemailer.createTransport({
      host: smtpConfig.host,
      port: smtpConfig.port,
      secure: smtpConfig.secure,
      auth: {
        user: smtpConfig.user,
        pass: smtpConfig.pass,
      },
    });
    /* Verify the SMTP transporter configuration before sending the email. */
    await transporter.sendMail({
      from: smtpConfig.from,
      to: email,
      subject: "Your password reset verification code",
      text: `Your verification code is ${code}. It expires in 10 minutes.`,
      html: `<p>Your verification code expires in 10 minutes.</p><p><strong>${code}</strong></p>`,
    });

    console.log("[email] OTP email sent successfully");
  } catch (error) {
    console.error(`[email] OTP delivery failed (${error.name || "Error"}).`);
    error.publicMessage = `Unable to send OTP email: ${error.message}`;
    throw error;
  }
};
/* Send an OTP to the user's email address. If the identifier is an email, 
   send directly to it. If it's a phone number, look up the associated email and send to that email. */
const sendOtpToContact = async (contact, user, code) => {
  const targetEmail = isEmailIdentifier(contact) ? contact : user?.email;

  if (!targetEmail) {
    throw new Error("SMS delivery is not configured for phone number OTPs");
  }

  await sendOtpEmail(targetEmail, code);
};
const adminCookieOptions = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax",
  path: "/",
  maxAge: ADMIN_SESSION_TTL_MS,
});

const issueAdminSession = async (res, email) => {
  const token = crypto.randomBytes(ADMIN_TOKEN_BYTES).toString("base64url");
  const csrfToken = crypto.randomBytes(ADMIN_TOKEN_BYTES).toString("base64url");
  const expiresAt = new Date(Date.now() + ADMIN_SESSION_TTL_MS);
  await AdminSessionModel.create({
    tokenHash: hashToken(token),
    csrfHash: hashToken(csrfToken),
    adminEmail: email,
    expiresAt,
  });
  res.cookie(ADMIN_SESSION_COOKIE, token, adminCookieOptions());
  return csrfToken;
};

const adminPasswordIsValid = (password) =>
  typeof password === "string" &&
  password.length >= 8 &&
  password.length <= 128 &&
  /[A-Z]/.test(password) &&
  /\d/.test(password) &&
  /[^A-Za-z0-9]/.test(password);

app.post("/admin/auth/login", adminLoginLimiter, async (req, res) => {
  try {
    if (!isDatabaseConnected()) return res.status(503).send({ success: false, message: "Database not connected" });
    const email = normalizeIdentifier(req.body.email);
    const { password } = req.body;
    const identity = getAdminIdentity(email);
    if (!identity || typeof password !== "string") {
      console.warn("[admin-auth] Login rejected: unrecognized identity or invalid password input type.");
      return res.status(401).send({ success: false, message: "Invalid Admin email or password" });
    }
    const account = await ensureAdminAccount(identity);
    if (!account) {
      console.warn("[admin-auth] Login unavailable: no stored account or configured credential hash.");
      return res.status(503).send({
        success: false,
        message: "Admin credentials are not configured on the server",
      });
    }
    if (!(await bcrypt.compare(password, account.passwordHash))) {
      console.warn("[admin-auth] Login rejected: bcrypt password verification failed for an existing account.");
      return res.status(401).send({ success: false, message: "Invalid Admin email or password" });
    }
    const csrfToken = await issueAdminSession(res, email);
    console.log("[admin-auth] Login successful.");
    return res.send({
      success: true,
      admin: { email, displayName: account.displayName || "", title: account.title || "" },
      csrfToken,
    });
  } catch (error) {
    console.error(`[admin-auth] Login failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to sign in to Admin Portal" });
  }
});

app.post("/admin/auth/forgot-password", adminResetLimiter, async (req, res) => {
  try {
    if (!isDatabaseConnected()) return res.status(503).send({ success: false, message: "Database not connected" });
    const identity = getAdminIdentity(req.body.email);
    const account = identity ? await ensureAdminAccount(identity) : null;
    if (account) {
      const code = crypto.randomInt(100000, 1000000).toString();
      await sendOtpEmail(identity.email, code);
      await AdminOtpModel.findOneAndUpdate(
        { email: identity.email },
        {
          codeHash: await bcrypt.hash(code, 10),
          expiresAt: new Date(Date.now() + 10 * 60 * 1000),
        },
        { upsert: true, new: true }
      );
    }
    return res.send({ success: true, message: "If the account is eligible, a verification code has been sent." });
  } catch (error) {
    console.error(`[admin-auth] Password recovery request failed (${error.name || "Error"}).`);
    return res.status(error.statusCode || 500).send({
      success: false,
      message: error.publicMessage || "Unable to process password recovery",
    });
  }
});

app.post("/admin/auth/verify-reset-otp", adminVerifyLimiter, async (req, res) => {
  try {
    const identity = getAdminIdentity(req.body.email);
    const code = String(req.body.code || "").trim();
    if (!identity || !/^\d{6}$/.test(code)) {
      return res.status(400).send({ success: false, message: "Invalid or expired verification code" });
    }
    const otp = await AdminOtpModel.findOne({
      email: identity.email,
      expiresAt: { $gt: new Date() },
    });
    if (!otp || !(await bcrypt.compare(code, otp.codeHash))) {
      return res.status(400).send({ success: false, message: "Invalid or expired verification code" });
    }
    const resetToken = crypto.randomBytes(ADMIN_TOKEN_BYTES).toString("base64url");
    await AdminPasswordResetModel.findOneAndUpdate(
      { email: identity.email },
      {
        tokenHash: hashToken(resetToken),
        expiresAt: new Date(Date.now() + 15 * 60 * 1000),
      },
      { upsert: true, new: true }
    );
    await AdminOtpModel.deleteMany({ email: identity.email });
    return res.send({ success: true, resetToken });
  } catch (error) {
    console.error(`[admin-auth] Verification failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to verify reset code" });
  }
});

app.post("/admin/auth/reset-password", adminResetLimiter, async (req, res) => {
  try {
    const identity = getAdminIdentity(req.body.email);
    const { resetToken, password } = req.body;
    if (!identity || !resetToken || !adminPasswordIsValid(password)) {
      return res.status(400).send({ success: false, message: "Invalid reset request or password" });
    }
    const reset = await AdminPasswordResetModel.findOne({
      email: identity.email,
      tokenHash: hashToken(String(resetToken)),
      expiresAt: { $gt: new Date() },
    });
    if (!reset) return res.status(400).send({ success: false, message: "Invalid or expired reset session" });
    const passwordHash = await bcrypt.hash(password, 12);
    await AdminAccountModel.updateOne(
      { email: identity.email },
      { $set: { passwordHash, updatedAt: new Date() } }
    );
    await Promise.all([
      AdminPasswordResetModel.deleteMany({ email: identity.email }),
      AdminOtpModel.deleteMany({ email: identity.email }),
      AdminSessionModel.deleteMany({ adminEmail: identity.email }),
    ]);
    res.clearCookie(ADMIN_SESSION_COOKIE, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });
    return res.send({ success: true, message: "Admin password updated successfully" });
  } catch (error) {
    console.error(`[admin-auth] Password reset failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to reset Admin password" });
  }
});

app.get("/admin/auth/csrf", async (req, res) => {
  try {
    const csrfToken = crypto.randomBytes(ADMIN_TOKEN_BYTES).toString("base64url");
    req.admin.session.csrfHash = hashToken(csrfToken);
    await req.admin.session.save();
    return res.send({ success: true, csrfToken });
  } catch (error) {
    console.error(`[admin-auth] CSRF token refresh failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to refresh Admin security token" });
  }
});

app.get("/admin/auth/me", async (req, res) => {
  try {
    const account = await AdminAccountModel.findOne({ email: req.admin.email })
      .select("email displayName title");
    if (!account) return res.status(401).send({ success: false, message: "Admin account not found" });
    return res.send({ success: true, admin: account });
  } catch (error) {
    console.error(`[admin-auth] Profile lookup failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to load Admin profile" });
  }
});

app.put("/admin/profile", async (req, res) => {
  try {
    const displayName = String(req.body.displayName || "").trim();
    const title = String(req.body.title || "").trim();
    if (displayName.length > 100 || title.length > 100) {
      return res.status(400).send({ success: false, message: "Profile fields must be 100 characters or fewer" });
    }
    const account = await AdminAccountModel.findOneAndUpdate(
      { email: req.admin.email },
      { $set: { displayName, title, updatedAt: new Date() } },
      { new: true, runValidators: true }
    ).select("email displayName title");
    return res.send({ success: true, admin: account });
  } catch (error) {
    console.error(`[admin-auth] Profile update failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to update Admin profile" });
  }
});

app.post("/admin/auth/logout", async (req, res) => {
  try {
    await AdminSessionModel.deleteOne({ tokenHash: req.admin.session.tokenHash });
    res.clearCookie(ADMIN_SESSION_COOKIE, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });
    return res.send({ success: true, message: "Logged out" });
  } catch (error) {
    console.error(`[admin-auth] Logout failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to log out" });
  }
});

app.post("/admin/auth/change-password", async (req, res) => {
  try {
    const account = await AdminAccountModel.findOne({ email: req.admin.email });
    if (!account || !(await bcrypt.compare(String(req.body.currentPassword || ""), account.passwordHash))) {
      return res.status(401).send({ success: false, message: "Current password is incorrect" });
    }
    if (!adminPasswordIsValid(req.body.password)) {
      return res.status(400).send({ success: false, message: "New password does not meet the required password rules" });
    }
    await AdminAccountModel.updateOne(
      { email: req.admin.email },
      { $set: { passwordHash: await bcrypt.hash(req.body.password, 12), updatedAt: new Date() } }
    );
    await AdminSessionModel.deleteMany({ adminEmail: req.admin.email });
    res.clearCookie(ADMIN_SESSION_COOKIE, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
    });
    return res.send({ success: true, message: "Password changed. Please sign in again." });
  } catch (error) {
    console.error(`[admin-auth] Password change failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to change Admin password" });
  }
});

/* Validate the provided password against defined password rules. */
app.post("/register", async (req, res) => {
  try {
    if (req.body?.email && !isUtasStudentEmail(req.body.email)) return res.status(400).send({ success: false, message: STUDENT_EMAIL_MESSAGE });
    if (!isDatabaseConnected()) {
      return res.status(503).send({
        success: false,
        message: "Database not connected",
      });
    }

    const { name, email, password, studentId = null, phoneNumber = "", program = "", academicYear = "", department = "" } = req.body;

    if (!name || !email || !password) {
      return res.status(400).send({
        success: false,
        message: "Name, email, and password are required",
      });
    }

    if (!String(department).trim()) {
      return res.status(400).send({
        success: false,
        message: "Department is required",
      });
    }

    if (!studentDepartments.includes(String(department).trim())) {
      return res.status(400).send({
        success: false,
        message: "Invalid department selected",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existingUser = await UserModel.findOne({ email: normalizedEmail });

    if (existingUser) {
      return res.status(409).send({
        success: false,
        message: "User Already Exists",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const newUser = new UserModel({
      name,
      email: normalizedEmail,
      password: hashedPassword,
      isVerified: true,
      verified: true,
      role: "student",
      studentId,
      phoneNumber,
      program,
      academicYear,
      department,
    });
    /* Save the new user to the database and return a success response. */
    await newUser.save();
    await studentAuth.issue(res, newUser);
    console.log("[register] Student account created.");

    res.status(201).send({
      success: true,
      message: "Registration successful.",
      email: normalizedEmail,
      user: {
        _id: newUser._id,
        name,
        email: normalizedEmail,
        studentId: newUser.studentId,
        phoneNumber: newUser.phoneNumber,
        program: newUser.program,
        academicYear: newUser.academicYear,
        department: newUser.department,
      },
    });
  } catch (error) {
    res.status(500).send({
      success: false,
      message: "Registration Error",
      error: error.message,
    });
  }
});
/* Additional routes (login, send-otp, send-reset-otp) are defined below but omitted here for brevity.*/
app.post("/login", async (req, res) => {
  try {
    if (req.body?.email && !isUtasStudentEmail(req.body.email)) return res.status(400).send({ success: false, message: STUDENT_EMAIL_MESSAGE });
    if (!isDatabaseConnected()) {
      return res.status(503).send({
        success: false,
        message: "Database not connected",
      });
    }

    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).send({
        success: false,
        message: "Email and password are required",
      });
    }
   /* Normalize the email and look up the user in the database. 
   Handle both bcrypt-hashed and legacy plain-text passwords, upgrading to bcrypt on successful login with a plain-text password. */
    const normalizedEmail = email.toLowerCase().trim();
    console.log("[login] Student login attempt.");
    const user = await UserModel.findOne({ email: { $regex: "^" + escapeRegex(normalizedEmail) + "$", $options: "i" }, role: { $ne: "admin" } });

    if (!user) {
      console.warn("[login] Student account not found.");
      return res.status(404).send({
        success: false,
        message: "User not found",
      });
    }
/*    If the user is found but not verified, you might want to handle that case here,
      for example by sending a new OTP or prompting the user to verify their email. */
    let isPasswordValid = false;

    if (isBcryptHash(user.password)) {
      isPasswordValid = await bcrypt.compare(password, user.password);
    } else {
      isPasswordValid = password === user.password;

      if (isPasswordValid) {
        const hashedPassword = await bcrypt.hash(password, 10);
        await UserModel.updateOne(
          { _id: user._id },
          { $set: { password: hashedPassword, isVerified: true, verified: true } }
        );
        user.password = hashedPassword;
        console.log("[login] Legacy student password upgraded.");
      }
    }
/* If the password is invalid, return an error response.
 If valid, return a success response with user details. */
    if (!isPasswordValid) {
      console.warn("[login] Invalid student password.");
      return res.status(401).send({
        success: false,
        message: "Invalid Password",
      });
    }
    await studentAuth.issue(res, user);
    console.log("[login] Student login successful.");
    res.send({
      success: true,
      message: "Login Successful",
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        studentId: user.studentId,
        phoneNumber: user.phoneNumber,
        program: user.program,
        academicYear: user.academicYear,
        department: user.department,
      },
    });
  } catch (error) {
    res.status(500).send({
      success: false,
      message: "Login service is temporarily unavailable. Please try again.",
    });
  }
});
/* (send-otp, send-reset-otp) are defined below but omitted here for brevity. */
app.post("/send-otp", async (req, res) => {
  try {
    if (!isDatabaseConnected()) {
      return res.status(503).send({
        success: false,
        message: "Database not connected",
      });
    }

    const { email } = req.body;

    if (!email) {
      return res.status(400).send({
        success: false,
        message: "Email is required",
      });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const user = await findStudentByIdentifier(normalizedEmail);

    if (!user) {
      console.warn("[send-otp] Student account not found.");
      return res.status(404).send({
        success: false,
        message: "User not found",
      });
    }

    if (user.isVerified === true || user.verified === true) {
      console.log("[send-otp] Student account is already verified.");
      return res.status(400).send({
        success: false,
        message: "Email is already verified",
      });
    }

    const code = generateOtp();
    await sendOtpToContact(normalizedEmail, user, code);
    await storeOtp(normalizedEmail, code);
    console.log("[send-otp] Verification code sent.");

    res.send({
      success: true,
      message: "OTP has been sent.",
    });
  } catch (error) {
    console.error(`[send-otp] Failed to resend verification code (${error.name || "Error"}).`);
    res.status(error.statusCode || 500).send({
      success: false,
      message: error.publicMessage || "Unable to send OTP email. Please try again.",
      error: error.message,
    });
  }
});
/* The send-reset-otp endpoint is used for both password reset and email verification OTPs,
 depending on the identifier provided. */
const sendResetOtpHandler = async (req, res) => {
  try {
    if (!isDatabaseConnected()) {
      return res.status(503).send({
        success: false,
        message: "Database not connected",
      });
    }

    const { email, identifier } = req.body;
    const contact = identifier || email;
    if (!contact) {
      return res.status(400).send({
        success: false,
        message: "Email or phone number is required",
      });
    }

    const normalizedContact = normalizeIdentifier(contact);
    const user = await findStudentByIdentifier(normalizedContact);

    if (!user) {
      console.warn("[send-reset-otp] Student account not found.");
      return res.status(404).send({
        success: false,
        message: "User not found",
      });
    }

    if (user.isDemo === true) return res.status(400).send({ success: false, message: "Demo email recovery is unavailable. Contact your local demo administrator for credentials." });
/* For password reset, we want to allow sending an OTP even if the email is already verified,
 because the user might have forgotten their password. For email verification, 
 we check if the user is already verified and return an error if so. */
    const code = generateOtp();
    await sendOtpToContact(normalizedContact, user, code);
    await storeOtp(normalizedContact, code);
    console.log("[send-reset-otp] Password-reset code sent.");

    res.send({
      success: true,
      message: "OTP has been sent.",
    });
  } catch (error) {
    console.error(`[send-reset-otp] Failed to send reset code (${error.name || "Error"}).`);
    res.status(error.statusCode || 500).send({
      success: false,
      message: error.publicMessage || "Unable to send OTP email. Please try again.",
      error: error.message,
    });
  }
};
/* Both /send-reset-otp and /forgot-password endpoints use the same handler since they perform 
the same function of sending an OTP for password reset. */
app.post("/send-reset-otp", sendResetOtpHandler);
app.post("/forgot-password", sendResetOtpHandler);

app.post("/verify-otp", async (req, res) => {
  try {
    if (!isDatabaseConnected()) {
      return res.status(503).send({
        success: false,
        message: "Database not connected",
      });
    }

    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).send({
        success: false,
        message: "Email and OTP are required",
      });
    }

    const normalizedEmail = normalizeIdentifier(email);
    const normalizedOtp = String(otp).trim();
    const otpRecord = await OtpModel.findOne({
      email: normalizedEmail,
      expiresAt: { $gt: new Date() },
    });
/* If no OTP record is found or the provided OTP does not match the stored hashed OTP, return an error response. */
    if (!otpRecord || !(await bcrypt.compare(normalizedOtp, otpRecord.code))) {
      console.warn("[verify-otp] Invalid or expired verification code.");
      return res.status(400).send({
        success: false,
        message: "Invalid or expired OTP",
      });
    }

    const user = await findStudentByIdentifier(normalizedEmail);

    if (!user) {
      console.warn("[verify-otp] Student account not found for valid code.");
      return res.status(404).send({
        success: false,
        message: "User not found",
      });
    }
   /* If the OTP is valid, mark the user as verified and create a password reset token for them.
    Then, delete all OTP records for that email to prevent reuse. */
    const resetToken = await createPasswordResetToken(normalizedEmail);
    await UserModel.updateOne(
      { _id: user._id },
      {
        $set: {
          isVerified: true,
          verified: true,
        },
      }
    );
    const deleteResult = await OtpModel.deleteMany({ email: normalizedEmail });
    console.log(`[verify-otp] Verification code records removed: ${deleteResult.deletedCount ?? 0}`);

    res.send({
      success: true,
      message: "Email verified successfully",
      resetToken,
    });
  } catch (error) {
    res.status(500).send({
      success: false,
      message: "Verification Error",
      error: error.message,
    });
  }
});
    /* The reset-password endpoint allows users to reset their password using a valid reset token.
     It validates the token, updates the user's password, and marks the user as verified. 
    It also deletes any existing OTP and password reset records for that email to ensure security. */
app.post("/reset-password", async (req, res) => {
  try {
    if (!isDatabaseConnected()) {
      return res.status(503).send({
        success: false,
        message: "Database not connected",
      });
    }

    const { email, resetToken, password } = req.body;

    if (!email || !resetToken || !password) {
      return res.status(400).send({
        success: false,
        message: "Email, reset token, and password are required",
      });
    }

    const normalizedEmail = normalizeIdentifier(email);
    const user = await findStudentByIdentifier(normalizedEmail);

    if (!user) {
      console.warn("[reset-password] Student account not found.");
      return res.status(404).send({
        success: false,
        message: "User not found",
      });
    }
    const resetRecord = await PasswordResetModel.findOne({
      email: normalizedEmail,
      expiresAt: { $gt: new Date() },
    });

    if (!resetRecord || !(await bcrypt.compare(String(resetToken), resetRecord.token))) {
      console.warn("[reset-password] Invalid or expired reset session.");
      return res.status(400).send({
        success: false,
        message: "Invalid or expired reset session",
      });
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    await UserModel.updateOne(
      { _id: user._id },
      {
        $set: {
          password: hashedPassword,
          isVerified: true,
          verified: true,
        },
      }
    );
    /* After resetting the password, delete all OTP and password reset records for that email to prevent reuse. */
    await PasswordResetModel.deleteMany({ email: normalizedEmail });
    await OtpModel.deleteMany({ email: normalizedEmail });
    console.log("[reset-password] Student password updated.");

    res.send({
      success: true,
      message: "Password reset successfully",
    });
  } catch (error) {
    console.error(`[reset-password] Password reset error (${error.name || "Error"}).`);
    res.status(500).send({
      success: false,
      message: "Password reset error",
      error: error.message,
    });
  }
});

const calculateAcademicMetrics = (record) => {
  if (!record?.verified) return { available: false };
  const latestCourses = new Map();
  for (const semester of record.semesters || []) {
    for (const course of semester.courses || []) {
      latestCourses.set(String(course.courseCode).toUpperCase(), course);
    }
  }
  const courses = [...latestCourses.values()];
  const completedCourses = courses.filter((course) => course.status === "completed");
  const studyPlan = record.studyPlanVerified ? record.studyPlan || [] : [];
  const completedCodes = new Set(
    completedCourses.map((course) => String(course.courseCode).toUpperCase())
  );
  const attendanceValues = courses
    .map((course) => course.attendancePercentage)
    .filter((value) => Number.isFinite(value));
  const plannedCredits = studyPlan.reduce((total, course) => total + course.creditHours, 0);
  const completedCreditHours = completedCourses.reduce(
    (total, course) => total + course.creditHours,
    0
  );

  return {
    available: true,
    completedCourses: completedCourses.length,
    failedCourses: courses.filter((course) => course.status === "failed").length,
    registeredCourses: courses.filter((course) => course.status === "registered").length,
    completedCreditHours,
    remainingCourses: record.studyPlanVerified
      ? studyPlan.filter((course) => !completedCodes.has(String(course.courseCode).toUpperCase()))
      : null,
    academicProgressPercentage:
      record.studyPlanVerified && plannedCredits > 0
        ? Math.min(100, Math.round((completedCreditHours / plannedCredits) * 10000) / 100)
        : null,
    averageAttendancePercentage: attendanceValues.length
      ? Math.round((attendanceValues.reduce((total, value) => total + value, 0) / attendanceValues.length) * 100) / 100
      : null,
  };
};

const isValidAcademicRecordPayload = (body) => {
  if (!body || typeof body !== "object" || Array.isArray(body) || Object.keys(body).length === 0) {
    return false;
  }
  const fields = [
    "academicLevel",
    "verified",
    "semesters",
    "studyPlan",
    "studyPlanVerified",
    "academicWarnings",
  ];
  if (Object.keys(body).some((key) => !fields.includes(key))) return false;
  if (body.academicLevel !== undefined && typeof body.academicLevel !== "string") return false;
  if (body.verified !== undefined && typeof body.verified !== "boolean") return false;
  if (body.studyPlanVerified !== undefined && typeof body.studyPlanVerified !== "boolean") return false;
  if (body.semesters !== undefined && !Array.isArray(body.semesters)) return false;
  if (body.studyPlan !== undefined && !Array.isArray(body.studyPlan)) return false;
  if (body.academicWarnings !== undefined && !Array.isArray(body.academicWarnings)) return false;

  const courseCodes = (courses) =>
    courses.map((course) => String(course.courseCode || "").trim().toUpperCase());
  if (body.studyPlan && new Set(courseCodes(body.studyPlan)).size !== body.studyPlan.length) return false;
  if (body.semesters) {
    for (const semester of body.semesters) {
      if (!semester || typeof semester !== "object" || typeof semester.semester !== "string") return false;
      if (!Array.isArray(semester.courses)) return false;
      for (const gpa of [semester.semesterGPA, semester.cgpa, semester.lcgpa]) {
        if (gpa !== undefined && gpa !== null && (!Number.isFinite(gpa) || gpa < 0)) return false;
      }
      if (new Set(courseCodes(semester.courses)).size !== semester.courses.length) return false;
    }
  }
  if (body.studyPlan && body.studyPlan.some((course) =>
    !course || typeof course !== "object" ||
    !String(course.courseCode || "").trim() ||
    !String(course.courseName || "").trim() ||
    !Number.isFinite(course.creditHours) ||
    course.creditHours <= 0
  )) return false;
  if (body.semesters && body.semesters.some((semester) => semester.courses.some((course) =>
    !course || typeof course !== "object" ||
    !String(course.courseCode || "").trim() ||
    !String(course.courseName || "").trim() ||
    !Number.isFinite(course.creditHours) ||
    course.creditHours <= 0 ||
    !["registered", "completed", "failed"].includes(course.status) ||
    (course.attendancePercentage !== undefined &&
      course.attendancePercentage !== null &&
      (!Number.isFinite(course.attendancePercentage) ||
        course.attendancePercentage < 0 ||
        course.attendancePercentage > 100))
  ))) return false;
  if (body.academicWarnings && body.academicWarnings.some((warning) =>
    !warning || typeof warning !== "object" ||
    !String(warning.code || "").trim() ||
    !String(warning.description || "").trim()
  )) return false;
  return true;
};

const academicRecordForStudent = async (studentId) =>
  AcademicRecordModel.findOne({ studentId }).lean();

app.get("/admin/students/:id/academics", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).send({ success: false, message: "Invalid student ID" });
    }
    const student = await UserModel.findOne({ _id: req.params.id, role: { $ne: "admin" } })
      .select("name email studentId department program academicYear");
    if (!student) return res.status(404).send({ success: false, message: "Student not found" });
    const record = await academicRecordForStudent(student._id);
    return res.send({
      success: true,
      student,
      academicRecord: record,
      calculations: calculateAcademicMetrics(record),
    });
  } catch (error) {
    console.error(`[admin-academics] Record lookup failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to load academic record" });
  }
});

// Registrar initiates a reminder for an official registration window.
app.post("/admin/students/:id/registration-reminder", async (req, res) => {
  if (!mongoose.isObjectIdOrHexString(req.params.id) || typeof req.body?.windowId !== "string" ||
      !/^[a-zA-Z0-9_-]{1,50}$/.test(req.body.windowId)) return res.sendStatus(400);
  try {
    const student = await UserModel.findOne({ _id: req.params.id, role: { $ne: "admin" }, isDemo: { $ne: true } });
    if (!student) return res.sendStatus(404);
    await deliver(student, "registration", req.body.windowId);
    return res.sendStatus(204);
  } catch { return res.sendStatus(503); }
});

app.put("/admin/students/:id/academics", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).send({ success: false, message: "Invalid student ID" });
    }
    if (!isValidAcademicRecordPayload(req.body)) {
      return res.status(400).send({ success: false, message: "Invalid academic record" });
    }
    if (
      req.body.studyPlanVerified === true &&
      (req.body.verified !== true || !req.body.studyPlan?.length)
    ) {
      return res.status(400).send({
        success: false,
        message: "Verify the academic record and provide a study plan before verifying the plan",
      });
    }
    const student = await UserModel.findOne({ _id: req.params.id, role: { $ne: "admin" } })
      .select("_id email studentId isDemo phoneNumber notificationPreferences notificationEmailVerifiedAt notificationEmailVerifiedAddress notificationPhoneVerifiedAt notificationPhoneVerifiedNumber");
    if (!student) return res.status(404).send({ success: false, message: "Student not found" });

    const changedFields = Object.keys(req.body);
    const record = await AcademicRecordModel.findOneAndUpdate(
      { studentId: student._id },
      { $set: { ...req.body, studentId: student._id, updatedAt: new Date() } },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    ).lean();
    await AcademicAuditModel.create({
      adminEmail: req.admin.email,
      studentId: student._id,
      changedFields,
      createdAt: new Date(),
    });
    if (record.verified && !student.isDemo && record.sourceKind !== "demo") {
      try {
        const { progress, student: profile } = buildAcademicView(student, record);
        const metrics = [progress.currentCgpa, progress.semesterGpa, progress.completedCredits, progress.remainingCredits];
        const events = [
          ["progress", metrics.some(Number.isFinite) && metrics],
          ["recommendations", profile.recommendationItems?.length && profile.recommendationItems],
          ["academicRisk", record.academicWarnings?.length && record.academicWarnings.map(({ code, description, status }) => [code, description, status])],
        ];
        await Promise.all(events.filter(([, value]) => value).map(([key, value]) =>
          deliver(student, key, alerts.digest(value))));
      } catch { console.error("[student-notifications] Academic event processing failed."); }
    }
    return res.send({
      success: true,
      academicRecord: record,
      calculations: calculateAcademicMetrics(record),
    });
  } catch (error) {
    const invalidRecord = error.name === "ValidationError" || error.name === "CastError";
    if (!invalidRecord) console.error(`[admin-academics] Record update failed (${error.name || "Error"}).`);
    return res.status(invalidRecord ? 400 : 500).send({
      success: false,
      message: invalidRecord ? "Academic record contains invalid values" : "Unable to save academic record",
    });
  }
});

const { layoutAdminReport } = require("./adminReportLayout");

const escapePdfText = (value) =>
  String(value ?? "—")
    .replace(/[^\x20-\x7E]/g, "?")
    .replace(/([\\()])/g, "\\$1");

const createPdfBuffer = (title, lines) => {
  const wrapLine = (line) => {
    const value = escapePdfText(line);
    const chunks = [];
    for (let index = 0; index < value.length; index += 90) {
      chunks.push(value.slice(index, index + 90));
    }
    return chunks.length ? chunks : [""];
  };
  const contentLines = [title, "", ...lines].flatMap(wrapLine);
  const pageLines = [];
  for (let index = 0; index < contentLines.length; index += 50) {
    pageLines.push(contentLines.slice(index, index + 50));
  }
  return serializePdf(pageLines.map(page => [
    "BT", "/F1 11 Tf", "50 780 Td", "14 TL",
    ...page.flatMap((line, index) => [`(${line}) Tj`, ...(index < page.length - 1 ? ["T*"] : [])]),
    "ET",
  ].join("\n")));
};

const serializePdf = (pages) => {
  const pageObjectIds = pages.map((_, index) => 3 + index * 2);
  const fontObjectId = 3 + pages.length * 2;
  const objects = [
    `<< /Type /Catalog /Pages 2 0 R >>`,
    `<< /Type /Pages /Kids [${pageObjectIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`,
  ];
  for (const [index, textCommands] of pages.entries()) {
    const pageObjectId = pageObjectIds[index];
    const contentObjectId = pageObjectId + 1;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 ${fontObjectId} 0 R /F2 ${fontObjectId + 1} 0 R >> >> /Contents ${contentObjectId} 0 R >>`,
      `<< /Length ${Buffer.byteLength(textCommands, "ascii")} >>\nstream\n${textCommands}\nendstream`
    );
  }
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>");
  objects.push("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>");
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
  return Buffer.from(pdf, "ascii");
};

const getAdminSummaryReport = async () => {
  const [students, records] = await Promise.all([
    UserModel.find({ role: { $ne: "admin" } }).select("name studentId department program").lean(),
    AcademicRecordModel.find({ verified: true }).lean(),
  ]);
  const recordByStudent = new Map(records.map((record) => [String(record.studentId), record]));
  const gpas = records.flatMap((record) =>
    (record.semesters || [])
      .map((semester) => semester.cgpa)
      .filter((gpa) => Number.isFinite(gpa))
  );
  const metrics = records.map(calculateAcademicMetrics);
  const attendance = metrics
    .map((record) => record.averageAttendancePercentage)
    .filter(Number.isFinite);
  const warnings = records.flatMap((record) =>
    (record.academicWarnings || []).filter((warning) => warning.status === "active")
  );
  return {
    generatedAt: new Date(),
    studentCount: students.length,
    verifiedAcademicRecords: records.length,
    averageCGPA: gpas.length
      ? Math.round((gpas.reduce((sum, gpa) => sum + gpa, 0) / gpas.length) * 100) / 100
      : null,
    averageAttendancePercentage: attendance.length
      ? Math.round((attendance.reduce((sum, value) => sum + value, 0) / attendance.length) * 100) / 100
      : null,
    activeAcademicWarnings: warnings.length,
    students: students.map((student) => {
      const record = recordByStudent.get(String(student._id));
      return {
        name: student.name,
        studentId: student.studentId,
        department: student.department,
        program: student.program,
        cgpa: record
          ? (record.semesters || []).filter((semester) => Number.isFinite(semester.cgpa)).at(-1)?.cgpa ?? null
          : null,
      };
    }),
  };
};


app.get("/admin/reports/summary", async (req, res) => {
  try {
    return res.send({ success: true, report: await getAdminSummaryReport() });
  } catch (error) {
    console.error(`[admin-reports] Summary generation failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to generate Admin summary" });
  }
});

const reportColumns = (...columns) => columns.map(([label, width, numeric]) => ({ label, width, numeric }));
const formatReportNumber = (value, digits = 2, suffix = "") =>
  Number.isFinite(value) ? value.toFixed(digits) + suffix : "Unavailable";
const bundledDemoCount = () => {
  try {
    return readDemoAcademicDataset()?.records.length ?? "Unavailable";
  } catch (error) {
    console.warn(`[admin-reports] Demo count unavailable (${error.name || "Error"}).`);
    return "Unavailable";
  }
};

app.get("/admin/reports/summary.pdf", async (req, res) => {
  try {
    const report = await getAdminSummaryReport();
    const layout = layoutAdminReport({
      title: "Admin Summary Report",
      subtitle: "Application accounts and verified academic records",
      metrics: [
        `Application student accounts: ${report.studentCount}`,
        `Verified academic records: ${report.verifiedAcademicRecords}`,
        `Average CGPA: ${formatReportNumber(report.averageCGPA)}`,
        `Average attendance: ${formatReportNumber(report.averageAttendancePercentage, 2, "%")}`,
        `Active academic warnings: ${report.verifiedAcademicRecords ? report.activeAcademicWarnings : "Unavailable"}`,
      ],
      notes: [
        `Generated: ${report.generatedAt.toISOString()}`,
        `Separate bundled synthetic academic dataset: ${bundledDemoCount()} records. These are excluded from verified statistics.`,
        ...(!report.verifiedAcademicRecords ? ["No verified academic records are available. The table lists application accounts only."] : []),
        "A dash indicates unavailable data. Average CGPA uses recorded verified semester snapshots.",
      ],
      sections: [{
        heading: "Application student accounts",
        columns: reportColumns(["Student ID", 90], ["Student name", 144], ["Department", 112], ["Program", 140], ["CGPA", 54, true]),
        rows: report.students.map(student => [student.studentId, student.name, student.department, student.program,
          Number.isFinite(student.cgpa) ? student.cgpa.toFixed(2) : null]),
      }],
    });
    res.set("Cache-Control", "no-store").type("application/pdf").attachment("admin-summary-report.pdf");
    return res.send(serializePdf(layout));
  } catch (error) {
    console.error(`[admin-reports] PDF generation failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to generate Admin summary PDF" });
  }
});

const readDemoAcademicDataset = () => {
  const sourceRecords = JSON.parse(fs.readFileSync(path.join(__dirname, "dataset", "academic_records.json"), "utf8"));
  const sourceStudents = JSON.parse(fs.readFileSync(path.join(__dirname, "dataset", "students.json"), "utf8"));
  if (!Array.isArray(sourceRecords) || !Array.isArray(sourceStudents)) return null;
  const students = sourceStudents.filter((student) =>
    student?.isDemo === true &&
    student.verified === false &&
    student.academicRecordVerified === false
  );
  const studentById = new Map(students.map((student) => [String(student.studentId), student]));
  const records = sourceRecords.filter((record) =>
    record?.isDemo === true &&
    record.verified === false &&
    studentById.has(String(record.studentId)) &&
    typeof record.semester === "string" &&
    record.semester.trim() &&
    typeof record.academicYear === "string" &&
    record.academicYear.trim()
  );
  return records.length ? { records, studentById } : null;
};

const academicYearRank = (label = "") => {
  const years = String(label).match(/\d{4}/g)?.map(Number) || [];
  return years.length ? Math.max(...years) * 10000 + Math.min(...years) : null;
};

const semesterRank = (label = "", academicYear = "") => {
  const text = String(label).trim();
  const year = Number(text.match(/\d{4}/)?.[0]) || Math.max(...(String(academicYear).match(/\d{4}/g)?.map(Number) || [0]));
  if (!year) return null;
  const numericTerm = text.match(/(?:semester|term|sem)[\s-]*(\d+)/i) || text.match(/\d{4}\s*[-/]\s*(\d+)/);
  const season = text.match(/spring|summer|fall|winter/i)?.[0]?.toLowerCase();
  const termOrder = numericTerm ? Number(numericTerm[1]) : ({ winter: 0, spring: 1, summer: 2, fall: 3 }[season] ?? null);
  return termOrder === null ? null : year * 100 + termOrder;
};

const latestDatasetPeriods = (records) => {
  const years = [...new Set(records.map((record) => String(record.academicYear || "").trim()).filter(Boolean))]
    .map((academicYear) => ({ academicYear, rank: academicYearRank(academicYear) }))
    .filter((entry) => entry.rank !== null)
    .sort((left, right) => right.rank - left.rank);
  const latestAcademicYear = years[0]?.academicYear || "";
  const semesterPeriods = [...new Map(records
    .filter((record) => record.semester && record.academicYear)
    .map((record) => [`${record.semester}\u0000${record.academicYear}`, { semester: record.semester, academicYear: record.academicYear }])).values()]
    .map((period) => ({ ...period, academicYearRank: academicYearRank(period.academicYear), semesterRank: semesterRank(period.semester, period.academicYear) }))
    .filter((period) => period.academicYearRank !== null && period.semesterRank !== null)
    .sort((left, right) => right.academicYearRank - left.academicYearRank || right.semesterRank - left.semesterRank);
  const first = semesterPeriods[0];
  const second = semesterPeriods[1];
  const latestSemester = first && (!second || first.academicYearRank !== second.academicYearRank || first.semesterRank !== second.semesterRank)
    ? { semester: first.semester, academicYear: first.academicYear }
    : null;
  return { latestSemester, latestAcademicYear };
};

const getDemoReportRows = (dataset, reportType, period) => dataset.records
  .filter((record) => reportType === "semester"
    ? record.semester === period.semester && record.academicYear === period.academicYear
    : record.academicYear === period)
  .map((record) => ({ ...record, student: dataset.studentById.get(String(record.studentId)) }));

app.get("/admin/reports/demo-period", async (req, res) => {
  try {
    const dataset = readDemoAcademicDataset();
    if (!dataset) return res.send({ success: true, available: false, message: "The bundled demo academic dataset is unavailable." });
    const periods = latestDatasetPeriods(dataset.records);
    return res.send({
      success: true,
      available: Boolean(periods.latestSemester && periods.latestAcademicYear),
      source: "Bundled synthetic demo dataset",
      verification: "DEMO / unverified; not official academic data",
      latestSemester: periods.latestSemester,
      latestAcademicYear: periods.latestAcademicYear || null,
      semesterRecordCount: periods.latestSemester ? getDemoReportRows(dataset, "semester", periods.latestSemester).length : 0,
      yearlyRecordCount: periods.latestAcademicYear ? getDemoReportRows(dataset, "yearly", periods.latestAcademicYear).length : 0,
      ...(!periods.latestSemester || !periods.latestAcademicYear
        ? { message: "No DEMO academic records with an explicit semester and academic year are available." }
        : {}),
    });
  } catch (error) {
    console.error(`[admin-reports] Demo dataset lookup failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to read the demo academic dataset." });
  }
});

app.get("/admin/reports/demo-period.pdf", async (req, res) => {
  try {
    const reportType = String(req.query.type || "");
    if (!["semester", "yearly"].includes(reportType)) {
      return res.status(400).send({ success: false, message: "Select a Semester or Yearly report." });
    }
    const dataset = readDemoAcademicDataset();
    if (!dataset) return res.status(404).send({ success: false, message: "The bundled demo academic dataset is unavailable." });
    const periods = latestDatasetPeriods(dataset.records);
    const period = reportType === "semester" ? periods.latestSemester : periods.latestAcademicYear;
    if (!period) return res.status(404).send({ success: false, message: "No dated demo records are available for this report." });
    const rows = getDemoReportRows(dataset, reportType, period);
    if (!rows.length) return res.status(404).send({ success: false, message: "No demo records match the latest available period." });
    const mean = (values, suffix) => {
      const available = values.filter(Number.isFinite);
      return formatReportNumber(available.length ? available.reduce((sum, value) => sum + value, 0) / available.length : null, 2, suffix);
    };
    const label = reportType === "semester" ? "Latest available semester" : "Latest available academic year";
    const periodLabel = reportType === "semester" ? `${period.semester} (${period.academicYear})` : period;
    const matchingSemesters = [...new Set(rows.map((row) => String(row.semester || "").trim()).filter(Boolean))].sort();
    const layout = layoutAdminReport({
      title: reportType === "semester" ? "Semester Academic Report" : "Yearly Academic Report",
      subtitle: periodLabel,
      demo: true,
      metrics: [
        `${label}: ${periodLabel}`,
        `Matching semesters included: ${matchingSemesters.join(", ")}`,
        `Student-period records included: ${rows.length}`,
        `Distinct demo students: ${new Set(rows.map(row => row.studentId)).size}`,
        `Average DEMO CGPA: ${mean(rows.map(row => row.cgpa))}`,
        `Average DEMO semester GPA: ${mean(rows.map(row => row.sgpa))}`,
        `Average DEMO attendance: ${mean(rows.map(row => row.attendancePercentage), "%")}`,
      ],
      notes: [
        ...(reportType === "yearly" && matchingSemesters.length === 1
          ? [`Partial-year coverage: only ${matchingSemesters[0]} is available.`] : []),
        "Source: bundled synthetic academic dataset. Application account totals are reported separately in the Summary.",
        "Averages use available values across the included records. A dash indicates unavailable data.",
        "Credits are credits passed. Reg., Comp. and Fail count registered, completed and failed courses.",
      ],
      sections: [{
        heading: "Demo student-period records",
        columns: reportColumns(["Student ID", 75], ["Student name", 92], ["Program", 96], ["Semester", 55],
          ["CGPA", 36, true], ["SGPA", 36, true], ["Credits", 46, true], ["Reg.", 36, true],
          ["Comp.", 36, true], ["Fail", 32, true]),
        rows: rows.map(row => [row.studentId, row.student.name, row.student.major, row.semester,
          Number.isFinite(row.cgpa) ? row.cgpa.toFixed(2) : null,
          Number.isFinite(row.sgpa) ? row.sgpa.toFixed(2) : null, row.creditsPassed,
          row.registeredCourses?.length, row.completedCourses?.length, row.failedCourses?.length]),
      }],
    });
    const filename = reportType === "semester" ? "admin-demo-semester-report.pdf" : "admin-demo-yearly-report.pdf";
    res.set("Cache-Control", "no-store").type("application/pdf").attachment(filename);
    return res.send(serializePdf(layout));
  } catch (error) {
    console.error(`[admin-reports] Demo PDF generation failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to generate the demo academic report." });
  }
});

app.get("/admin/reports/students/:id/academic.pdf", async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).send({ success: false, message: "Invalid student ID" });
    }
    const student = await UserModel.findOne({ _id: req.params.id, role: { $ne: "admin" } })
      .select("name email studentId department program academicYear");
    if (!student) return res.status(404).send({ success: false, message: "Student not found" });
    const record = await academicRecordForStudent(student._id);
    const metrics = calculateAcademicMetrics(record);
    const lines = [
      `Student: ${student.name}`,
      `University ID: ${student.studentId || "Unavailable"}`,
      `Department: ${student.department || "Unavailable"}`,
      `Major: ${student.program || "Unavailable"}`,
      `Academic level: ${record?.academicLevel || "Unavailable"}`,
      `Record verified: ${record?.verified ? "Yes" : "No"}`,
      `Completed credit hours: ${metrics.completedCreditHours ?? "Unavailable"}`,
      `Academic progress: ${metrics.academicProgressPercentage ?? "Unavailable"}`,
      `Average attendance: ${metrics.averageAttendancePercentage ?? "Unavailable"}`,
      `Active academic warnings: ${(record?.academicWarnings || []).filter((warning) => warning.status === "active").length}`,
      "",
      "Semester records:",
      ...(record?.verified
        ? (record.semesters || []).map((semester) =>
          `${semester.semester} | GPA ${semester.semesterGPA ?? "Unavailable"} | CGPA ${semester.cgpa ?? "Unavailable"} | LCGPA ${semester.lcgpa ?? "Unavailable"}`
        )
        : ["Academic record has not been verified."]),
    ];
    res.type("application/pdf").attachment(`academic-report-${student.studentId || req.params.id}.pdf`);
    return res.send(createPdfBuffer("Student Academic Report", lines));
  } catch (error) {
    console.error(`[admin-reports] Student PDF generation failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to generate student academic PDF" });
  }
});

app.get("/admin/risk-monitoring", async (req, res) => {
  try {
    const parseOptionalThreshold = (value) => {
      if (!String(value || "").trim()) return null;
      const parsed = Number(value);
      return Number.isFinite(parsed) ? parsed : null;
    };
    const lowGpaLimit = parseOptionalThreshold(process.env.ADMIN_LOW_GPA_THRESHOLD);
    const attendanceLimit = parseOptionalThreshold(process.env.ADMIN_ATTENDANCE_THRESHOLD);
    const [students, records] = await Promise.all([
      UserModel.find({ role: { $ne: "admin" } }).select("name email studentId department program").lean(),
      AcademicRecordModel.find({ verified: true }).lean(),
    ]);
    const studentById = new Map(students.map((student) => [String(student._id), student]));
    const monitoredStudents = records.filter((record) => record.sourceKind !== "demo").map((record) => {
      const student = studentById.get(String(record.studentId));
      if (!student) return null;
      const metrics = calculateAcademicMetrics(record);
      const gpa = (record.semesters || []).filter((semester) => Number.isFinite(semester.cgpa)).at(-1)?.cgpa ?? null;
      return {
        studentId: student.studentId,
        name: student.name,
        department: student.department,
        gpa,
        lowGpa: lowGpaLimit !== null && gpa !== null && gpa < lowGpaLimit,
        attendance: metrics.averageAttendancePercentage,
        attendanceConcern:
          attendanceLimit !== null &&
          metrics.averageAttendancePercentage !== null &&
          metrics.averageAttendancePercentage < attendanceLimit,
        academicWarnings: (record.academicWarnings || []).filter((warning) => warning.status === "active"),
        mlPrediction: "Prediction unavailable",
        academicRisk: unavailableRisk(record),
      };
    }).filter(Boolean);
    return res.send({
      success: true,
      thresholdsConfigured: {
        lowGpa: lowGpaLimit !== null,
        attendance: attendanceLimit !== null,
      },
      students: monitoredStudents,
    });
  } catch (error) {
    console.error(`[admin-risk] Monitoring data failed (${error.name || "Error"}).`);
    return res.status(500).send({ success: false, message: "Unable to load risk monitoring data" });
  }
});

app.get("/admin/students", async (req, res) => {
  try {
    if (!isDatabaseConnected()) return res.status(503).send({ success: false, message: "Database not connected" });
    const students = await UserModel.find({ role: { $ne: "admin" } }).select("-password").sort({ createdAt: -1 });
    res.send({ success: true, students });
  } catch (error) {
    res.status(500).send({ success: false, message: "Unable to load students", error: error.message });
  }
});

app.get("/admin/students/options", async (req, res) => {
  try {
    if (!isDatabaseConnected()) return res.status(503).send({ success: false, message: "Database not connected" });
    return res.send({ success: true, ...await loadStudentProfileOptions(UserModel) });
  } catch {
    return res.status(500).send({ success: false, message: "Unable to load program and department options" });
  }
});

app.get("/admin/students/:id", async (req, res) => {
  try {
    if (!isDatabaseConnected()) return res.status(503).send({ success: false, message: "Database not connected" });
    const studentQuery = UserModel.findOne({ _id: req.params.id, role: { $ne: "admin" } });
    const student = await (typeof studentQuery?.select === "function" ? studentQuery.select("-password") : studentQuery);
    if (!student) return res.status(404).send({ success: false, message: "Student not found" });
    res.send({ success: true, student });
  } catch (error) {
    res.status(500).send({ success: false, message: "Unable to load student details", error: error.message });
  }
});

app.put("/admin/students/:id", async (req, res) => {
  try {
    if (!isDatabaseConnected()) return res.status(503).send({ success: false, message: "Database not connected" });
    const allowed = [
      "name", "phoneNumber", "program", "academicYear", "department",
    ];
    if (Object.keys(req.body).some((key) => !allowed.includes(key))) {
      return res.status(400).send({ success: false, message: "Unsupported student fields" });
    }
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] === undefined) continue;
      if (typeof req.body[key] !== "string") {
        return res.status(400).send({ success: false, message: `${key} must be text` });
      }
      updates[key] = req.body[key].trim();
    }
    if (!Object.keys(updates).length) {
      return res.status(400).send({ success: false, message: "No student fields were provided" });
    }
    if (updates.name !== undefined && (!updates.name || updates.name.length > 100)) {
      return res.status(400).send({ success: false, message: "Name must be provided and must be 100 characters or fewer" });
    }
    if (updates.phoneNumber !== undefined && !isPhoneNumber(updates.phoneNumber)) {
      return res.status(400).send({ success: false, message: "Phone number format is invalid" });
    }
    if (updates.academicYear !== undefined && !isAcademicYear(updates.academicYear)) {
      return res.status(400).send({ success: false, message: "Academic year must use YYYY/YYYY with consecutive years, such as 2026/2027" });
    }
    if (updates.program !== undefined || updates.department !== undefined) {
      const options = await loadStudentProfileOptions(UserModel);
      const current = await UserModel.findOne({ _id: req.params.id, role: { $ne: "admin" } }).select("department program");
      if (!current) return res.status(404).send({ success: false, message: "Student not found" });
      const department = updates.department ?? current.department;
      const program = updates.program ?? current.program;
      if (!options.departments.includes(department) || !options.programs.includes(program) ||
          !options.programsByDepartment[department]?.includes(program)) {
        return res.status(400).send({ success: false, message: "Select a valid program for the selected department" });
      }
    }
    const owner = { _id: req.params.id, role: { $ne: "admin" } };
    const before = updates.phoneNumber === undefined ? null : await UserModel.findOne(owner).select("phoneNumber");
    const student = await UserModel.findOneAndUpdate(
      owner,
      { $set: updates, ...(updates.phoneNumber !== undefined && updates.phoneNumber !== before?.phoneNumber && {
        $unset: { notificationPhoneVerifiedNumber: "", notificationPhoneVerifiedAt: "", smsChallenge: "", "notificationPreferences.sms": "" },
      }) },
      { new: true, runValidators: true }
    ).select("-password");
    if (!student) return res.status(404).send({ success: false, message: "Student not found" });
    await AcademicAuditModel.create({
      adminEmail: req.admin.email,
      studentId: student._id,
      changedFields: Object.keys(updates),
      createdAt: new Date(),
    });
    return res.send({ success: true, student });
  } catch (error) {
    if (error.name === "ValidationError" || error.name === "CastError") {
      return res.status(400).send({ success: false, message: "Student fields contain invalid values" });
    }
    console.error(`[admin-students] Student update failed (${error.name || "Error"}).`);
    return res.status(error.code === 11000 ? 409 : 500).send({
      success: false,
      message: error.code === 11000 ? "Email already exists" : "Unable to update student",
    });
  }
});

app.get("/admin/reports/student-summary", async (req, res) => {
  try {
    if (!isDatabaseConnected()) return res.status(503).send({ success: false, message: "Database not connected" });
    const [totalStudents, verifiedStudents, programStats] = await Promise.all([
      UserModel.countDocuments({ role: { $ne: "admin" } }),
      UserModel.countDocuments({ role: { $ne: "admin" }, $or: [{ isVerified: true }, { verified: true }] }),
      UserModel.aggregate([{ $match: { role: { $ne: "admin" } } }, { $group: { _id: { $ifNull: ["$program", "Not specified"] }, count: { $sum: 1 } } }, { $sort: { count: -1 } }]),
    ]);
    res.send({ success: true, report: { totalStudents, verifiedStudents, unverifiedStudents: totalStudents - verifiedStudents, studentsByProgram: programStats.map(({ _id, count }) => ({ program: _id || "Not specified", count })), generatedAt: new Date() } });
  } catch (error) {
    res.status(500).send({ success: false, message: "Unable to generate report", error: error.message });
  }
});

if (require.main === module) {
  const startServer = async () => {
    try {
      await connectDatabase();
      console.log("[server] Database-backed routes are ready.");
      const server = app.listen(PORT, "localhost", () => {
        console.log(`[server] API server running on http://localhost:${PORT}`);
        logEmailEnvStatus("startup");
      });

      server.on("error", (error) => {
        console.error(`[server] Failed to start API server: ${error.message}`);
      });
    } catch (error) {
      console.error("[server] Failed to initialize MongoDB connection.");
      console.error(`[server] ${error.message}`);
      process.exit(1);
    }
  };

  startServer();
}

module.exports = {
  app,
  verifyNotificationTransport,
  connectDatabase,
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
  DeliveryModel,
  NotificationModel,
  StudentSessionModel,
  DemoAcademicRecordModel,
};
