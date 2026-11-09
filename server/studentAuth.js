const crypto = require("crypto");
const COOKIE = "student_support_student_session";
const hash = (value) => crypto.createHash("sha256").update(String(value)).digest("hex");
const cookieOptions = () => ({ httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/" });

module.exports = ({ Session, User, isDatabaseConnected, allowedOrigins }) => {
  const issue = async (res, student) => {
    const token = crypto.randomBytes(32).toString("hex");
    await Session.create({ tokenHash: hash(token), studentId: student._id, credentialHash: hash(student.password), expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000) });
    res.cookie(COOKIE, token, { ...cookieOptions(), maxAge: 8 * 60 * 60 * 1000 });
  };
  const requireStudent = async (req, res, next) => {
    if (!isDatabaseConnected()) return res.status(503).send({ success: false, message: "Database not connected" });
    try {
      if (req.get("origin") && !allowedOrigins.has(req.get("origin"))) return res.status(403).send({ success: false, message: "Origin is not allowed" });
      const raw = (req.headers.cookie || "").split(";").map((part) => part.trim()).find((part) => part.startsWith(COOKIE + "="));
      const token = raw ? raw.slice(COOKIE.length + 1) : "";
      if (!/^[a-f0-9]{64}$/.test(token)) return res.status(401).send({ success: false, message: "Student authentication required. Please sign in again." });
      const session = await Session.findOne({ tokenHash: hash(token), expiresAt: { $gt: new Date() } });
      if (!session) return res.status(401).send({ success: false, message: "Student session expired. Please sign in again." });
      const lookup = User.findOne({ _id: session.studentId, role: { $ne: "admin" } });
      const selected = lookup && typeof lookup.select === "function" ? lookup.select("+password") : lookup;
      const student = selected && typeof selected.lean === "function" ? await selected.lean() : await selected;
      if (!student || hash(student.password) !== session.credentialHash) return res.status(401).send({ success: false, message: "Student session is no longer valid" });
      const emails = [req.query.email, req.query.studentEmail, req.body?.email, req.body?.studentEmail, req.get("x-student-email"), req.get("x-user-email")].filter(Boolean);
      if (emails.some((email) => typeof email !== "string" || email.trim().toLowerCase() !== student.email.toLowerCase())) return res.status(403).send({ success: false, message: "Access to another student is not allowed" });
      req.student = student.toObject ? student.toObject() : student;
      req.user = req.student;
      req.studentSession = session;
      res.set("Cache-Control", "no-store");
      return next();
    } catch (error) {
      return res.status(500).send({ success: false, message: "Unable to validate student session" });
    }
  };
  const logout = async (req, res) => {
    try {
      await Session.deleteOne({ _id: req.studentSession._id });
      res.clearCookie(COOKIE, cookieOptions());
      return res.send({ success: true });
    } catch { return res.status(500).send({ success: false, message: "Unable to end student session" }); }
  };
  return { issue, requireStudent, logout };
};
