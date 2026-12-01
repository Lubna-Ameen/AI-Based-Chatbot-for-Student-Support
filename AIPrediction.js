import { usePortalLanguage } from "../../language/LanguageContext";
import { FaRobot } from "react-icons/fa";
import ResearchPrediction from "./ResearchPrediction";
const AIPrediction = ({ student }) => {
  const { t } = usePortalLanguage();
  const message = student?.academicRisk?.reason === "verified_record_required"
    ? t("Account prediction unavailable. A verified academic record and a UTAS-validated model are required.", "تنبؤ الحساب غير متاح. يلزم سجل أكاديمي معتمد ونموذج تم التحقق من صلاحيته لطلبة الجامعة.")
    : t("Account prediction unavailable. No trained prediction model has been validated for UTAS.", "تنبؤ الحساب غير متاح. لم يُتحقق من صلاحية أي نموذج تنبؤ مدرّب لطلبة الجامعة.");
  return (
    <article className="student-dashboard-section student-insight-card" id="ai-prediction" aria-labelledby="ai-prediction-title">
      <span className="student-card-icon"><FaRobot /></span>
      <div><span className="student-section-kicker">{t("Future ML insight")}</span><h2 id="ai-prediction-title">{t("AI Prediction")}</h2>
        <p>{message}</p>
        <ResearchPrediction />
      </div>
    </article>
  );
};
export default AIPrediction;