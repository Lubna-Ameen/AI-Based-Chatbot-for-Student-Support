import { usePortalLanguage } from "../../language/LanguageContext";
import { FaRobot } from "react-icons/fa";
import { AcademicRiskIndicators, DemoRiskSummary, getDemoEstimate } from "./AcademicRiskDetails";
const AIPrediction = ({ student }) => {
  const { t } = usePortalLanguage();
  const estimate = getDemoEstimate(student);
  return (
    <article className="student-dashboard-section student-insight-card" id="ai-prediction" aria-labelledby="ai-prediction-title">
      <span className="student-card-icon"><FaRobot /></span>
      <div className="account-prediction-content">
        <h2 id="ai-prediction-title">{t("AI Prediction")}</h2>
        <h3>{t("Your recorded academic indicators", "مؤشراتك الأكاديمية المسجلة")}</h3>
        {student?.provenance?.kind === "demo" ? (
          <p>{t("These indicators come from the unverified demo record linked to this account.", "تستند هذه المؤشرات إلى السجل التجريبي غير المعتمد المرتبط بهذا الحساب.")}</p>
        ) : !student?.academicRecord ? (
          <p>{t("No academic record is linked to this account.", "لا يوجد سجل أكاديمي مرتبط بهذا الحساب.")}</p>
        ) : !student?.provenance?.officiallyVerified ? (
          <p>{t("The linked academic record is unverified.", "السجل الأكاديمي المرتبط غير معتمد.")}</p>
        ) : null}
        <AcademicRiskIndicators student={student} />
        {estimate ? (
          <>
            <p><strong>{t("DEMO — Unverified", "تجريبي — غير معتمد")}</strong></p>
            <DemoRiskSummary estimate={estimate} />
            <p>{t(
              `Dataset 1 uses attendance alone. High is below ${estimate.thresholds.medium}%, Medium is from ${estimate.thresholds.medium}% up to ${estimate.thresholds.low}%, and Low starts at ${estimate.thresholds.low}%.`,
              `تستخدم مجموعة البيانات الأولى الحضور فقط. التقدير مرتفع دون ${estimate.thresholds.medium}%، ومتوسط من ${estimate.thresholds.medium}% إلى أقل من ${estimate.thresholds.low}%، ومنخفض من ${estimate.thresholds.low}% فأعلى.`
            )}</p>
            <p>{t("GPA, course results, and credits provide context for your next steps. This estimate has no UTAS validation.",
              "يوضح المعدل ونتائج المقررات والساعات المعتمدة وضعك للمساعدة في اختيار الخطوات التالية. لم تتحقق الجامعة من صلاحية هذا التقدير.")}</p>
            <p><a href="#recommendations">{t("View your Recommendations", "عرض توصياتك")}</a></p>
          </>
        ) : (
          <>
            {student?.provenance?.kind === "demo" && <p>{t(
              "The DEMO estimate requires a matching Dataset 1 record with recorded attendance.",
              "يتطلب التقدير التجريبي سجلًا مطابقًا من مجموعة البيانات الأولى يتضمن الحضور."
            )}</p>}
            <p>{t("Individual ML prediction unavailable. No trained prediction model has been validated for UTAS.",
              "التنبؤ الفردي بالتعلم الآلي غير متاح. لم يُتحقق من صلاحية أي نموذج تنبؤ مدرّب لطلبة الجامعة.")}</p>
          </>
        )}
        <p><a href="#risk-status">{t("View your Risk Status", "عرض حالة التعثر الأكاديمي")}</a></p>
      </div>
    </article>
  );
};
export default AIPrediction;
