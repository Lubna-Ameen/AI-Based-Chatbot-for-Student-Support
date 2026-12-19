import { usePortalLanguage } from "../../language/LanguageContext";
import { Link } from "react-router-dom";
const Recommendations = ({ recommendations, recommendationItems }) => {
  const { t } = usePortalLanguage();
  const items = Array.isArray(recommendationItems) ? recommendationItems.map(({en, ar}) => t(en, ar))
    : Array.isArray(recommendations) ? recommendations.filter(Boolean) : [];
  return (
    <section className="student-dashboard-section" id="recommendations" aria-labelledby="recommendations-title">
      <div className="student-section-heading"><span className="student-section-kicker">{t("Personalized guidance")}</span><h2 id="recommendations-title">{t("Recommendations")}</h2></div>
      {items.length ? <ul className="student-item-list">{items.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul> : <p className="student-empty-state">{t("No recommendations available yet.")}</p>}
      <Link to="/chatbot" state={{ studyCoaching: true }}>
        {t("Ask for a study plan", "اطلب خطة للمذاكرة")}
      </Link>
    </section>
  );
};
export default Recommendations;
