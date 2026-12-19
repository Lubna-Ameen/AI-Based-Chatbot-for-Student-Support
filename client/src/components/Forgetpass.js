import { usePortalLanguage } from "../language/LanguageContext";
import { useState } from "react";
import { FaArrowLeft } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import Navbar from "./Navbar";
import BrandLogo from "./BrandLogo";
import "./Style.css";

const Forgetpass = () => {
  const { t } = usePortalLanguage();
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState("");
  const [message, setMessage] = useState("");
  const [isSending, setIsSending] = useState(false);

  const handleSendResetLink = async (e) => {
    e.preventDefault();

    const contact = identifier.trim();

    if (!contact) {
      setMessage("Please enter your email address or phone number.");
      return;
    }

    setIsSending(true);
    setMessage("");

    try {
      const response = await axios.post(`${process.env.REACT_APP_API_BASE_URL || "http://localhost:3002"}/send-reset-otp`, {
        identifier: contact,
      });

      if (response.data.success) {
        navigate("/verify", {
          state: {
            email: contact,
            isPasswordReset: true,
          },
        });
        setIdentifier("");
        return;
      }

      setMessage(response.data.message || "Unable to send OTP email. Please try again.");
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to send OTP email. Please try again.");
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="forgetpass-page">
      <button
        type="button"
        className="forget-back-button"
        onClick={() => navigate(-1)}
        aria-label={t("Go back")}
      >
        <FaArrowLeft />
      </button>

      <Navbar />

      <main className="forget-reset-section">
        <section className="forget-reset-content">
          <BrandLogo className="auth-form-logo" size="small" />
          <span className="forget-kicker">{t("Account recovery", "استعادة الحساب")}</span>
          <h1>{t("Forgot Password?", "نسيت كلمة المرور؟")}</h1>
          <p>
            {t("Enter your email address or phone number and we will send an OTP to verify your account.", "أدخل بريدك الإلكتروني أو رقم هاتفك لإرسال رمز التحقق إلى بريد حسابك.")}
          </p>

          <form onSubmit={handleSendResetLink} className="forget-form">
            <input
              type="text"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder={t("Email address or phone number", "البريد الإلكتروني أو رقم الهاتف")}
              required
            />
            <button type="submit" className="forget-btn" disabled={isSending}>
              {isSending ? t("Sending...", "جارٍ الإرسال…") : t("Send OTP", "إرسال رمز التحقق")}
            </button>
          </form>

          {message && <div className="message-box">{t(message)}</div>}
        </section>
      </main>
    </div>
  );
};

export default Forgetpass;
