import {
  FaBell,
  FaBookOpen,
  FaChartLine,
  FaGraduationCap,
  FaHome,
  FaLightbulb,
  FaRobot,
  FaShieldAlt,
  FaSignOutAlt,
  FaTimes,
  FaUserGraduate,
} from "react-icons/fa";
import { Link, useLocation } from "react-router-dom";
import BrandLogo from "../BrandLogo";
import { usePortalLanguage } from "../../language/LanguageContext";

const navigation = [
  { label: "Dashboard", href: "#dashboard", icon: <FaHome /> },
  { label: "My Profile", href: "#my-profile", icon: <FaUserGraduate /> },
  { label: "Academic Overview", href: "#academic-overview", icon: <FaGraduationCap /> },
  { label: "My Progress", to: "/my-progress", icon: <FaChartLine /> },
  { label: "Risk Status", href: "#risk-status", icon: <FaShieldAlt /> },
  { label: "AI Prediction", href: "#ai-prediction", icon: <FaRobot /> },
  { label: "Recommendations", href: "#recommendations", icon: <FaLightbulb /> },
  { label: "Notifications", to: "/notifications", icon: <FaBell /> },
  { label: "AI Chatbot", to: "/chatbot", icon: <FaRobot /> },
  { label: "Academic Support", to: "/student/dashboard#academic-support", icon: <FaBookOpen /> },
];

const StudentSidebar = ({ isOpen, onClose, onLogout }) => {
  const location = useLocation();
  const { t } = usePortalLanguage();
  const currentPath = `${location.pathname}${location.hash}`;

  return (
    <>
      <button
        type="button"
        className={`student-sidebar-overlay ${isOpen ? "is-visible" : ""}`}
        onClick={onClose}
        aria-label={t("Close student portal menu")}
        tabIndex={isOpen ? 0 : -1}
      />
      <aside className={`student-sidebar ${isOpen ? "is-open" : ""}`} aria-hidden={!isOpen}>
        <div className="student-sidebar-header">
          <BrandLogo variant="full" size="nav" />
          <button type="button" className="student-sidebar-close" onClick={onClose} aria-label={t("Close menu")}><FaTimes /></button>
        </div>
        <div className="student-sidebar-title"><span>{t("Student Portal", "بوابة الطالب")}</span><small>{t("Academic services", "الخدمات الأكاديمية")}</small></div>
        <nav className="student-sidebar-navigation" aria-label={t("Student portal navigation")}>
          {navigation.map((item) => {
            const href = item.to || `/student/dashboard${item.href}`;
            const isActive =
              href === currentPath ||
              (item.href === "#dashboard" && currentPath === "/student/dashboard");
            const className = isActive ? "student-sidebar-link is-active" : "student-sidebar-link";

            return (
              <Link key={item.label} to={href} onClick={onClose} className={className} aria-current={isActive ? "location" : undefined}>{item.icon}<span>{t(item.label, arabicNavigation[item.label])}</span></Link>
            );
          })}
        </nav>
        <button type="button" className="student-sidebar-logout" onClick={onLogout} tabIndex={isOpen ? 0 : -1}><FaSignOutAlt aria-hidden="true" /><span>{t("Logout", "تسجيل الخروج")}</span></button>
      </aside>
    </>
  );
};

const arabicNavigation = {
  Dashboard: "لوحة الطالب", "My Profile": "ملفي الشخصي", "Academic Overview": "نظرة أكاديمية",
  "My Progress": "تقدمي الأكاديمي", "Risk Status": "حالة التعثر", "AI Prediction": "توقعات الذكاء الاصطناعي",
  Recommendations: "التوصيات", Notifications: "الإشعارات", "AI Chatbot": "المساعد الذكي",
  "Academic Support": "الدعم الأكاديمي",
};

export default StudentSidebar;
