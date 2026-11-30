import { usePortalLanguage } from "../../language/LanguageContext";
import { FaBell, FaChartLine, FaLightbulb, FaRobot } from "react-icons/fa";
import { Link } from "react-router-dom";

const QuickActions = () => {
  const { t } = usePortalLanguage();
  return (
  <section className="student-dashboard-section" aria-labelledby="quick-actions-title">
    <div className="student-section-heading"><span className="student-section-kicker">{t("Useful shortcuts")}</span><h2 id="quick-actions-title">{t("Quick Actions")}</h2></div>
    <div className="student-action-grid">
      <Link to="/chatbot"><FaRobot />{t("Ask AI Assistant")}</Link>
      <Link to="/my-progress"><FaChartLine />{t("My Progress")}</Link>
      <Link to="/notifications"><FaBell />{t("Notifications")}</Link>
      <a href="#recommendations"><FaLightbulb />{t("Recommendations")}</a>
    </div>
  </section>
);
};
export default QuickActions;
