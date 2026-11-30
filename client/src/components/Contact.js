import { Link } from "react-router-dom";
import Navbar from "./Navbar";
import { usePortalLanguage } from "../language/LanguageContext";
import "./Style.css";

export default function Contact() {
  const { t } = usePortalLanguage();
  return (
    <main className="contact-page">
      <Navbar />
      <section className="contact-hero">
        <div className="hero-content">
          <h1>{t("Help and contact", "المساعدة والتواصل")}</h1>
          <p>{t("Use your student account to contact academic support or ask the chatbot.", "استخدم حسابك الطلابي للتواصل مع الدعم الأكاديمي أو لطرح سؤال على المساعد.")}</p>
        </div>
      </section>
      <section className="search-dashboard-shell feature-page-shell" aria-label="Support options">
        <ul>
          <li><Link to="/student/dashboard#academic-support">{t("Contact Academic Support", "تواصل مع الدعم الأكاديمي")}</Link></li>
          <li><Link to="/chatbot">{t("Ask the Student Support Chatbot", "اسأل مساعد الدعم الطلابي")}</Link></li>
          <li><Link to="/login">{t("Student login", "دخول الطالب")}</Link></li>
          <li><Link to="/register">{t("Student registration", "تسجيل طالب")}</Link></li>
          <li><Link to="/forget-password">{t("Recover your password", "استعادة كلمة المرور")}</Link></li>
          <li><Link to="/about">{t("About this project", "عن المشروع")}</Link></li>
        </ul>
      </section>
    </main>
  );
}
