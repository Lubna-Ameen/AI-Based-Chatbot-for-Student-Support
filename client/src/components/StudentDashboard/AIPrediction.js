import { usePortalLanguage } from "../../language/LanguageContext";
import { FaRobot } from "react-icons/fa";
const AIPrediction = ({ student }) => {
  const { t } = usePortalLanguage();
  const message = student?.academicRisk?.reason === "verified_record_required"
    ? t("A verified academic record is required for a prediction.", "يلزم توفر سجل أكاديمي معتمد لإصدار توقع.")
    : t("Prediction unavailable: no trained prediction model has been validated.", "التوقع غير متاح: لم يُعتمد نموذج تنبؤ مدرّب بعد.");
  return (
    <article className="student-dashboard-section student-insight-card" id="ai-prediction" aria-labelledby="ai-prediction-title">
      <span className="student-card-icon"><FaRobot /></span>
      <div><span className="student-section-kicker">{t("Future ML insight")}</span><h2 id="ai-prediction-title">{t("AI Prediction")}</h2>
        <p>{message}</p>
      </div>
    </article>
  );
};
export default AIPrediction;
