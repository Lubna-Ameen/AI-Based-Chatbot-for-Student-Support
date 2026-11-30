import { usePortalLanguage } from "../../language/LanguageContext";
import { useEffect, useState } from "react";
import {
  FaArrowLeft,
  FaFingerprint,
  FaKey,
  FaLeaf,
  FaLock,
  FaShieldAlt,
  FaUserShield,
} from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import { post } from "./adminApi";
import { clearLegacyAdminCredentials } from "./adminAccounts";
import BrandLogo from "../BrandLogo";
import ThemeToggle from "../ThemeToggle";
import LanguageToggle from "../../language/LanguageToggle";
import "../Style.css";

const AdminAuth = () => {
  const { t } = usePortalLanguage();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    clearLegacyAdminCredentials();
  }, []);

  const handleLogin = async (event) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");
    try {
      await post("/auth/login", { email, password });
      navigate("/admin/dashboard");
    } catch (requestError) {
      const status = requestError.response?.status;
      const serverMessage = requestError.response?.data?.message;
      if (serverMessage) {
        setError(serverMessage);
      } else if (status === 404) {
        setError("Admin sign-in endpoint is unavailable. Restart the backend server and try again.");
      } else if (status) {
        setError(`Admin server returned HTTP ${status}. Please try again.`);
      } else {
        setError("Unable to reach the Admin server. Check that it is running on port 3002.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="admin-auth-page">
      <nav className="admin-auth-navbar" aria-label={t("Admin authentication")}>
        <button
          type="button"
          className="admin-auth-brand"
          onClick={() => navigate("/")}
          aria-label={t("Go to welcome page")}
        >
          <BrandLogo variant="full" size="nav" />
        </button>
        <div className="admin-auth-navbar-actions">
          <span className="admin-nav-status">
            <FaShieldAlt />
            {t("Secure Admin Access")}
          </span>
          <ThemeToggle />
          <LanguageToggle className="theme-toggle" />
        </div>
      </nav>

      <section className="admin-auth-shell admin-login-shell">
        <div className="admin-visual-panel admin-login-visual" aria-hidden="true">
          <div className="admin-security-ring ring-one"></div>
          <div className="admin-security-ring ring-two"></div>
          <div className="admin-security-core">
            <BrandLogo className="admin-core-logo" size="medium" />
          </div>
          <div className="admin-floating-icon admin-icon-lock"><FaLock /></div>
          <div className="admin-floating-icon admin-icon-key"><FaKey /></div>
          <div className="admin-floating-icon admin-icon-fingerprint"><FaFingerprint /></div>
          <div className="admin-leaf-detail admin-leaf-one"><FaLeaf /></div>
          <div className="admin-leaf-detail admin-leaf-two"><FaLeaf /></div>
        </div>

        <section className="admin-auth-card">
          <form className="admin-auth-form" onSubmit={handleLogin}>
            <span className="admin-portal-badge">
              <FaUserShield />
              {t("Admin Portal")}
            </span>
            <h1>{t("Admin Login", "دخول المسؤول")}</h1>
            <p>{t("Access your admin dashboard securely.")}</p>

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

            <label>
              <span>{t("Password", "كلمة المرور")}</span>
              <input
                type="password"
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  setError("");
                }}
                placeholder={t("Enter password", "أدخل كلمة المرور")}
                required
              />
            </label>

            {error && <p className="admin-auth-error">{t(error)}</p>}

            <div className="admin-form-row">
              <label className="admin-checkbox">
                <input type="checkbox" />
                <span>{t("Remember Me")}</span>
              </label>
              <button
                type="button"
                className="admin-link-button"
                onClick={() => navigate("/admin/forgot-password")}
              >
                {t("Forgot Password")}
              </button>
            </div>

            <button type="submit" className="admin-primary-button" disabled={isSubmitting} aria-busy={isSubmitting}>
              {isSubmitting ? t("Signing in...") : t("Log In", "تسجيل الدخول")}
            </button>
          </form>
        </section>
      </section>

      <button
        type="button"
        className="admin-auth-back"
        onClick={() => navigate("/")}
        aria-label={t("Go back to welcome page")}
        title={t("Back")}
      >
        <FaArrowLeft />
      </button>
    </main>
  );
};

export default AdminAuth;
