import { usePortalLanguage } from "../../language/LanguageContext";
import LanguageToggle from "../../language/LanguageToggle";
import { useMemo, useState } from "react";
import {
  FaArrowLeft,
  FaCheckCircle,
  FaEnvelope,
  FaFingerprint,
  FaKey,
  FaLeaf,
  FaLock,
  FaShieldAlt,
} from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { isAdminEmail } from "./adminAccounts";
import { post } from "./adminApi";
import BrandLogo from "../BrandLogo";
import "../Style.css";

const steps = ["Forgot Password", "Email Verification", "Change Password"];
const AdminForgotPassword = () => {
  const { t } = usePortalLanguage();
  const navigate = useNavigate();
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState("");
  const [verificationCode, setVerificationCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const passwordRules = useMemo(
    () => [
      { label: "At least 8 characters", valid: password.length >= 8 },
      { label: "At least one uppercase letter", valid: /[A-Z]/.test(password) },
      { label: "At least one number", valid: /\d/.test(password) },
      { label: "At least one special character", valid: /[^A-Za-z0-9]/.test(password) },
    ],
    [password]
  );

  const isPasswordInvalid =
    step === 2 && password.length > 0 && passwordRules.some((rule) => !rule.valid);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");
    try {
      if (step === 0) {
        if (!isAdminEmail(email)) {
          setError("This email is not authorized as an admin.");
          return;
        }
        await post("/auth/forgot-password", { email });
        setStep(1);
        return;
      }

      if (step === 1) {
        const response = await post("/auth/verify-reset-otp", {
          email,
          code: verificationCode.trim(),
        });
        setResetToken(response.data.resetToken);
        setStep(2);
        return;
      }

      if (passwordRules.some((rule) => !rule.valid)) {
        setError("Please choose a password that meets all admin password rules.");
        return;
      }
      if (password !== confirmPassword) {
        setError("New password and confirm password do not match.");
        return;
      }
      await post("/auth/reset-password", { email, resetToken, password });
      navigate("/admin/login");
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to process password recovery.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="admin-auth-page">
      <div className="admin-orb admin-orb-one"></div>
      <div className="admin-orb admin-orb-two"></div>
      <div className="admin-orb admin-orb-three"></div>

      <nav className="admin-auth-navbar" aria-label={t("Admin password recovery")}>
        <button
          type="button"
          className="admin-auth-brand"
          onClick={() => navigate("/")}
          aria-label={t("Go to welcome page")}
        >
          <BrandLogo variant="full" size="nav" />
        </button>
        <span className="admin-nav-status">
          <FaShieldAlt />
          {t("Password Recovery")}
        </span>
        <LanguageToggle className="theme-toggle" />
      </nav>

      <section className="admin-auth-shell">
        <div className="admin-visual-panel" aria-hidden="true">
          <div className="admin-security-ring ring-one"></div>
          <div className="admin-security-ring ring-two"></div>
          <div className="admin-security-core">
            <BrandLogo className="admin-core-logo" size="medium" />
          </div>
          <div className="admin-floating-icon admin-icon-lock">
            <FaLock />
          </div>
          <div className="admin-floating-icon admin-icon-key">
            <FaKey />
          </div>
          <div className="admin-floating-icon admin-icon-fingerprint">
            <FaFingerprint />
          </div>
          <div className="admin-leaf-detail admin-leaf-one">
            <FaLeaf />
          </div>
          <div className="admin-leaf-detail admin-leaf-two">
            <FaLeaf />
          </div>
          <div className="admin-glass-chip chip-one">{t("Reset Token")}</div>
          <div className="admin-glass-chip chip-two">{t("Protected")}</div>
        </div>

        <section className="admin-auth-card admin-forgot-card">
          <div className="admin-stepper" aria-label={t("Password reset progress")}>
            {steps.map((stepLabel, index) => (
              <div
                className={index <= step ? "admin-step active" : "admin-step"}
                key={stepLabel}
              >
                <span>{index + 1}</span>
                <strong>{t(stepLabel)}</strong>
              </div>
            ))}
          </div>

          <form className="admin-auth-form" onSubmit={handleSubmit}>
            <div className="admin-step-content" key={step}>
              <span className="admin-portal-badge">
                {step === 0 && <FaEnvelope />}
                {step === 1 && <FaFingerprint />}
                {step === 2 && <FaKey />}
                {t(steps[step])}
              </span>
              <BrandLogo className="admin-card-logo" size="small" />

              {step === 0 && (
                <>
                <h1>{t("Forgot Password", "نسيت كلمة المرور")}</h1>
                <p>{t("Enter your admin email to receive a verification code.")}</p>
                <label>
                  <span>{t("Email", "البريد الإلكتروني")}</span>
                  <input
                    type="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
                      setError("");
                    }}
                    placeholder="admin@example.com"
                    required
                  />
                </label>
                {error && <p className="admin-auth-error">{t(error)}</p>}
                <button type="submit" className="admin-primary-button">
                  {t("Send Verification Code")}
                </button>
                </>
              )}

              {step === 1 && (
                <>
                <h1>{t("Email Verification", "التحقق من البريد الإلكتروني")}</h1>
                <p>{t("Enter the verification code sent to your admin email address.")}</p>
                <label>
                  <span>{t("Verification Code", "رمز التحقق")}</span>
                  <input
                    type="text"
                    value={verificationCode}
                    onChange={(event) => {
                      setVerificationCode(event.target.value);
                      setError("");
                    }}
                    placeholder={t("Enter verification code", "أدخل رمز التحقق")}
                    required
                  />
                </label>
                {error && <p className="admin-auth-error">{t(error)}</p>}
                <button type="submit" className="admin-primary-button" disabled={isSubmitting}>
                  {isSubmitting ? t("Verifying...", "جارٍ التحقق…") : t("Verify Code", "تحقق من الرمز")}
                </button>
                </>
              )}

              {step === 2 && (
                <>
                <h1>{t("Change Password", "تغيير كلمة المرور")}</h1>
                <p>{t("Create a new password for your admin account.")}</p>
                <label>
                  <span>{t("New Password", "كلمة المرور الجديدة")}</span>
                  <input
                    type="password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
                      setError("");
                    }}
                    placeholder={t("Create new password", "أنشئ كلمة مرور جديدة")}
                    required
                  />
                </label>

                {isPasswordInvalid && (
                  <div className="admin-password-rules">
                    {passwordRules.map((rule) => (
                      <div
                        className={rule.valid ? "admin-rule valid" : "admin-rule"}
                        key={rule.label}
                      >
                        <FaCheckCircle />
                        <span>{t(rule.label)}</span>
                      </div>
                    ))}
                  </div>
                )}

                <label>
                  <span>{t("Confirm Password", "تأكيد كلمة المرور")}</span>
                  <input
                    type="password"
                    value={confirmPassword}
                    onChange={(event) => {
                      setConfirmPassword(event.target.value);
                      setError("");
                    }}
                    placeholder={t("Confirm new password", "أكّد كلمة المرور الجديدة")}
                    required
                  />
                </label>
                {error && <p className="admin-auth-error">{t(error)}</p>}
                <button type="submit" className="admin-primary-button" disabled={isSubmitting}>
                  {isSubmitting ? t("Resetting...", "جارٍ إعادة التعيين…") : t("Reset Password", "إعادة تعيين كلمة المرور")}
                </button>
                </>
              )}
            </div>
          </form>
        </section>
      </section>

      <button
        type="button"
        className="admin-auth-back"
        onClick={() => (step > 0 ? setStep((currentStep) => currentStep - 1) : navigate("/admin/login"))}
        aria-label={t("Go back")}
        title={t("Back")}
      >
        <FaArrowLeft />
      </button>
    </main>
  );
};

export default AdminForgotPassword;
