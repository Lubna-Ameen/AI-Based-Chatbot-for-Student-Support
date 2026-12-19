
const crypto = require("node:crypto");
const labels = {
  academicSupport: ["Academic support update", "تحديث الدعم الأكاديمي"],
  academicRisk: ["Academic warning update", "تحديث الإنذارات الأكاديمية"],
  recommendations: ["AI recommendations", "توصيات الذكاء الاصطناعي"],
  registration: ["Registration reminder", "تذكير بالتسجيل"],
  progress: ["GPA and academic progress", "المعدل والتقدم الأكاديمي"],
};
const categories = Object.keys(labels);
const digest = value => crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
const number = student => {
  const digits = String(student.phoneNumber || "").replace(/[\s()-]/g, "");
  return /^(?:\+968)?[79]\d{7}$/.test(digits) ? "+968" + digits.slice(-8) : "";
};
function smsStatus(student) {
  const { TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM } = process.env;
  if (!/^VA[a-f0-9]{32}$/i.test(process.env.TWILIO_VERIFY_SERVICE_SID || "") || !/^AC[a-f0-9]{32}$/i.test(TWILIO_ACCOUNT_SID || "") || !TWILIO_AUTH_TOKEN?.trim() ||
      !/^\+[1-9]\d{7,14}$/.test(TWILIO_FROM || "")) return "notConfigured";
  if (student.isDemo) return "demoUnavailable";
  if (!number(student) || !student.notificationPhoneVerifiedAt ||
      student.notificationPhoneVerifiedNumber !== number(student)) return "phoneVerificationRequired";
  return "available";
}
async function sendSms(student, text) {
  if (smsStatus(student) !== "available") throw new Error("SMS unavailable");
  const { TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM: From } = process.env;
  const response = await fetch("https://api.twilio.com/2010-04-01/Accounts/" + sid + "/Messages.json", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
    headers: { Authorization: "Basic " + Buffer.from(sid + ":" + token).toString("base64") },
    body: new URLSearchParams({ From, To: number(student), Body: text }),
  });
  if (!response.ok) throw new Error("SMS rejected");
  const result = await response.json();
  if (!result.sid || !["accepted", "queued", "sending", "sent", "delivered"].includes(result.status))
    throw new Error("SMS not accepted");
}
function content(category, ar) {
  const title = labels[category][Number(ar)];
  const message = category === "registration"
    ? (ar ? "راجع مواعيد التسجيل الرسمية في بوابة الجامعة." : "Check official registration dates in the university portal.")
    : (ar ? "سجّل الدخول إلى بوابة الطالب لمراجعة التحديث." : "Sign in to the Student Portal to review the update.");
  return { title, message };
}
function dispatcher({ Ledger, Notification, sendEmail, sms = sendSms }) {
  return async (student, category, event, support) => {
    const prefs = student.notificationPreferences || {};
    // All academic events use the same channel choices, including for legacy accounts.
    if (!categories.includes(category)) return;
    const copy = content(category, prefs.language === "ar");
    // No sensitive details in external messages.
    const text = (prefs.language === "ar" ? "تحديث في بوابة الطالب. " : "UTAS Student Portal update. ") +
      content("progress", prefs.language === "ar").message;
    const channels = {
      inApp: prefs.inApp !== false && (support || (async id => Notification.create({
        _id: id.slice(0, 24), studentEmail: student.email, studentId: student.studentId, ...copy,
      }))),
      email: prefs.email && (() => sendEmail(student, text)),
      sms: prefs.sms && (() => sms(student, text)),
    };
    await Promise.all(Object.entries(channels).map(async ([channel, send]) => {
      if (!send) return;
      const _id = digest([String(student._id), category, event, channel]);
      try {
        await Ledger.create({ _id, category, channel, state: "pending" });
      } catch (error) {
        if (error.code === 11000) return;
        throw error;
      }
      let state;
      try {
        await send(_id);
        state = channel === "inApp" ? "stored" : "accepted";
      } catch {
        state = "failed";
        console.error("[student-notifications] " + (channel === "email" ? "Email" : channel) + " delivery failed (Error).");
      }
      await Ledger.updateOne({ _id }, { $set: { state } });
    }));
  };
}
module.exports = { dispatcher, categories, smsStatus, sendSms, digest, number };
