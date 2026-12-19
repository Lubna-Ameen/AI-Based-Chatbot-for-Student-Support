import { useEffect, useState } from "react";
import { FaChevronDown } from "react-icons/fa";
import axios from "axios";
import { usePortalLanguage } from "../language/LanguageContext";
import "./NotificationPreferences.css";

const endpoint = `${process.env.REACT_APP_API_BASE_URL || "http://localhost:3002"}/student/notification-preferences`;
const verificationEndpoint = `${endpoint}/email-verification`;
const channels = [
  ["inApp", "In-app notifications", "الإشعارات داخل البوابة"],
  ["email", "Email notifications", "إشعارات البريد الإلكتروني"],
  ["sms", "SMS notifications", "إشعارات الرسائل النصية"],
];

export default function NotificationPreferences({ studentEmail }) {
  const { t, language } = usePortalLanguage();
  const [expanded, setExpanded] = useState(false);
  const [smsCode, setSmsCode] = useState("");
  const [smsState, setSmsState] = useState("");
  const verifyPhone = async (confirm) => {
    setSmsState("pending");
    try {
      const { data } = await axios.post(endpoint + "/sms-verification" + (confirm ? "/confirm" : ""),
        confirm ? { code: smsCode } : {}, { withCredentials: true });
      if (confirm) {
        setSettings(data.channels);
        setDraft(current => ({ ...current, sms: false }));
        setSmsCode("");
      }
      setSmsState(confirm ? "verified" : "sent");
    } catch { setSmsState("error"); }
  };
  const [settings, setSettings] = useState(null);
  const [draft, setDraft] = useState(null);
  const [status, setStatus] = useState("loading");
  const [attempt, setAttempt] = useState(0);
  const [code, setCode] = useState("");
  const [verification, setVerification] = useState("");
  const verificationPending = verification === "sending" || verification === "confirming";

  useEffect(() => {
    const controller = new AbortController();
    axios.get(endpoint, { withCredentials: true, params: { email: studentEmail }, signal: controller.signal })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (!data?.preferences || !data?.channels) {
          setStatus("loadError");
          return;
        }
        setSettings(data.channels);
        setDraft(data.preferences);
        setStatus("ready");
      })
      .catch(() => {
        if (!controller.signal.aborted) setStatus("loadError");
      });
    return () => controller.abort();
  }, [attempt, studentEmail]);

  const save = async (event) => {
    event.preventDefault();
    setStatus("saving");
    try {
      const { inApp, email, sms } = draft;
      const { data } = await axios.put(endpoint, { preferences: { inApp, email, sms, language } }, {
        withCredentials: true,
        params: { email: studentEmail },
      });
      setSettings(data.channels);
      setDraft(data.preferences);
      setStatus("saved");
    } catch {
      setStatus("saveError");
    }
  };

  const toggle = (field, checked) => {
    setDraft((current) => ({ ...current, [field]: checked }));
    setStatus("ready");
  };

  const verifyEmail = async (confirm) => {
    setVerification(confirm ? "confirming" : "sending");
    try {
      const { data } = await axios.post(
        confirm ? `${verificationEndpoint}/confirm` : verificationEndpoint,
        confirm ? { code } : {},
        { withCredentials: true, params: { email: studentEmail } },
      );
      if (confirm) {
        setSettings(data.channels);
        setCode("");
      }
      setVerification(confirm ? "verified" : "sent");
    } catch (error) {
      const responseStatus = error.response?.status;
      setVerification(responseStatus === 429 ? "wait" : confirm && responseStatus === 400
        ? "invalid" : confirm ? "confirmFailed" : "sendFailed");
    }
  };

  const channelStatus = (field) => {
    switch (settings[field]) {
      case "available": return draft[field] ? t("On", "مفعّل") : t("Off", "متوقف");
      case "phoneVerificationRequired": return t("Verify your Oman mobile number", "وثّق رقم هاتفك العُماني");
      case "verificationRequired": return t("Verify your university email", "وثّق بريدك الجامعي");
      case "deliveryUnavailable": return t("Email delivery is temporarily unavailable", "إرسال البريد الإلكتروني غير متاح مؤقتًا");
      case "demoUnavailable": return t("Unavailable for demo accounts", "غير متاح للحسابات التجريبية");
      case "universityEmailRequired": return t("A valid university email must be linked", "يجب ربط بريد جامعي صالح");
      default: return t("Not Configured", "غير مُهيّأ");
    }
  };

  return (
    <section className="notification-preferences" aria-labelledby="notification-preferences-title">
      <h2 id="notification-preferences-title">
        <button type="button" className="notification-preferences-toggle"
          aria-expanded={expanded} aria-controls="notification-preferences-panel"
          onClick={() => setExpanded(current => !current)}>
          {t("Notification Preferences", "تفضيلات الإشعارات")}
          <FaChevronDown aria-hidden="true" />
        </button>
      </h2>
      <div id="notification-preferences-panel" hidden={!expanded}>
        {status === "loading" && <p role="status">{t("Loading preferences…", "جارٍ تحميل التفضيلات…")}</p>}
        {status === "loadError" && (
          <div>
            <p role="status">{t("Unable to load notification preferences.", "تعذّر تحميل تفضيلات الإشعارات.")}</p>
            <button type="button" className="portal-action-button" onClick={() => {
              setStatus("loading");
              setAttempt((current) => current + 1);
            }}>{t("Try again", "إعادة المحاولة")}</button>
          </div>
        )}
        {draft && (
          <form onSubmit={save}>
            <fieldset disabled={status === "saving" || verificationPending}>
              <legend>{t("Delivery channels", "قنوات الإرسال")}</legend>
              {channels.map(([field, english, arabic]) => {
                const available = settings[field] === "available";
                return (
                  <div className="notification-preference-row" key={field}>
                    <label>
                      <input type="checkbox" role="switch" checked={draft[field]}
                        disabled={!available && !draft[field]}
                        aria-describedby={`notification-${field}-status`}
                        onChange={(event) => toggle(field, event.target.checked)} />
                      {t(english, arabic)}
                    </label>
                    <span id={`notification-${field}-status`}>
                      {channelStatus(field)}
                    </span>
                  </div>
                );
              })}
            </fieldset>
            <button type="submit" className="portal-action-button is-primary" disabled={status === "saving" || verificationPending}>
              {t("Save preferences", "حفظ التفضيلات")}
            </button>
            <p role="status" className="notification-preference-status">
              {status === "saving" && t("Saving…", "جارٍ الحفظ…")}
              {status === "saved" && t("Preferences saved.", "تم حفظ التفضيلات.")}
              {status === "saveError" && t("Unable to save preferences. Please try again.", "تعذّر حفظ التفضيلات. يرجى المحاولة مجددًا.")}
            </p>
          </form>
        )}
        {settings?.sms === "phoneVerificationRequired" && (
          <fieldset disabled={smsState === "pending"} className="notification-email-verification">
            <legend>{t("Verify the mobile number in your profile", "وثّق رقم الهاتف في ملفك الشخصي")}</legend>
            <button type="button" onClick={() => verifyPhone(false)}>{t("Send SMS code", "أرسل رمز التحقق")}</button>
            <label>{t("SMS code", "رمز الرسالة")}
              <input value={smsCode} inputMode="numeric" autoComplete="one-time-code" maxLength={10}
                onChange={event => setSmsCode(event.target.value)} />
            </label>
            <button type="button" onClick={() => verifyPhone(true)}>{t("Verify phone", "توثيق الهاتف")}</button>
            <p role="status">{smsState === "sent" && t("Code requested", "تم طلب الرمز")}
              {smsState === "error" && t("Check your profile number and code or try later.", "تحقق من الرقم والرمز أو حاول لاحقًا.")}</p>
          </fieldset>
        )}
        {settings?.email === "verificationRequired" && (
          <form className="notification-email-verification" onSubmit={(event) => {
            event.preventDefault();
            verifyEmail(true);
          }}>
            <p>{t("Verify the email linked to this account", "وثّق البريد المرتبط بهذا الحساب")} <bdi>{studentEmail}</bdi></p>
            <button type="button" className="portal-action-button" disabled={verificationPending || status === "saving"}
              onClick={() => verifyEmail(false)}>{t("Send verification code", "أرسل رمز التحقق")}</button>
            <label htmlFor="notification-email-code">{t("Verification code", "رمز التحقق")}</label>
            <input id="notification-email-code" type="text" dir="ltr" autoComplete="one-time-code"
              spellCheck={false} maxLength={32} value={code} onChange={(event) => setCode(event.target.value)} />
            <button type="submit" className="portal-action-button is-primary"
              disabled={!/^[a-f0-9]{32}$/i.test(code.trim()) || verificationPending || status === "saving"}>
              {t("Verify email", "تحقق من البريد")}
            </button>
          </form>
        )}
        {verification && <p role="status">
          {verification === "sending" && t("Sending code…", "جارٍ إرسال الرمز…")}
          {verification === "sent" && t("Check your university inbox. The code expires in 10 minutes.", "تحقّق من بريدك الجامعي. ينتهي الرمز خلال عشر دقائق.")}
          {verification === "wait" && t("Wait a minute before requesting another code.", "انتظر دقيقة قبل طلب رمز آخر.")}
          {verification === "confirming" && t("Verifying email…", "جارٍ التحقق من البريد…")}
          {verification === "invalid" && t("Invalid or expired code.", "الرمز غير صالح أو منتهي الصلاحية.")}
          {verification === "verified" && t("Email verified. You can now turn on email notifications and save.", "تم التحقق من البريد. يمكنك الآن تفعيل إشعارات البريد وحفظها.")}
          {verification === "sendFailed" && t("Unable to send the verification code.", "تعذّر إرسال رمز التحقق.")}
          {verification === "confirmFailed" && t("Unable to verify the email address.", "تعذّر التحقق من عنوان البريد.")}
        </p>}
      </div>
    </section>
  );
}
