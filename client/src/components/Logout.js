import { usePortalLanguage } from "../language/LanguageContext";
import axios from "axios";
import { useState } from "react";
import {
  FaArrowLeft,
  FaCheckCircle,
  FaLeaf,
  FaLock,
  FaPowerOff,
} from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import Navbar from "./Navbar";
import BrandLogo from "./BrandLogo";
import "./Style.css";

const Logout = () => {
  const { t } = usePortalLanguage();
  const navigate = useNavigate();
  const [loggedOut, setLoggedOut] = useState(false);
  const [error, setError] = useState("");
  const logout = async () => {
    try {
      await axios.post(`${process.env.REACT_APP_API_BASE_URL || "http://localhost:3002"}/student/auth/logout`, {}, { withCredentials: true });
      localStorage.removeItem("studentUser"); setLoggedOut(true); setError("");
    } catch { setError("Unable to end your session. Please try again."); }
  };

  return (
    <div className="logout-page">
      <Navbar />

      <main className="logout-section">
        <section className="logout-visual" aria-label={t("Security illustration")}>
          <div className="logout-glow glow-one"></div>
          <div className="logout-glow glow-two"></div>
          <div className="logout-orbit orbit-a"></div>
          <div className="logout-orbit orbit-b"></div>
          <div className="logout-leaf leaf-one">
            <FaLeaf />
          </div>
          <div className="logout-leaf leaf-two">
            <FaLeaf />
          </div>
          <div className="logout-floating-icon lock-icon">
            <FaLock />
          </div>
          <div className="logout-floating-icon check-icon">
            <FaCheckCircle />
          </div>
          <div className="logout-floating-icon power-icon">
            <FaPowerOff />
          </div>
          <div className="logout-shield-core">
            <BrandLogo className="logout-core-logo" size="medium" />
          </div>
        </section>

        <section className="logout-content">
          <h1>
            {t("Log", "تسجيل")} <span>{t("Out", "الخروج")}</span>
          </h1>
          <p>
            {t("End your current session safely while keeping your AI Student Support account protected and ready for your next visit.")}
          </p>

          <div className="logout-actions">
            <button
              type="button"
              className="logout-primary"
              onClick={logout}
            >
              {t("Log Out")}
            </button>
            <button
              type="button"
              className="logout-secondary"
              onClick={() => navigate(-1)}
            >
              {t("Cancel")}
            </button>
          </div>

          {error && <p role="alert">{t(error)}</p>}
          {loggedOut && (
            <div className="logout-success-message">
              <FaCheckCircle />
              <span>{t("You have successfully logged out. See you next time!")}</span>
            </div>
          )}
        </section>
      </main>

      <button
        type="button"
        className="logout-back-button"
        onClick={() => navigate(-1)}
        aria-label={t("Go back")}
      >
        <FaArrowLeft />
      </button>
    </div>
  );
};

export default Logout;
