import { usePortalLanguage } from "../../language/LanguageContext";
import { FaShieldAlt } from "react-icons/fa";

const RiskStatus = () => {
  const { t } = usePortalLanguage();
  return (
    <article className="student-dashboard-section student-insight-card" id="risk-status" aria-labelledby="risk-status-title">
      <span className="student-card-icon"><FaShieldAlt /></span>
      <div><span className="student-section-kicker">{t("Academic support")}</span><h2 id="risk-status-title">{t("Risk Status")}</h2>
        <p>{t("No risk prediction available yet.")}</p>
      </div>
    </article>
  );
};
export default RiskStatus;
