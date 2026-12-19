import { usePortalLanguage } from "../../language/LanguageContext";
import { FaShieldAlt } from "react-icons/fa";
import { AcademicRiskIndicators, DemoRiskSummary, getDemoEstimate } from "./AcademicRiskDetails";

const RiskStatus = ({ student }) => {
  const { t } = usePortalLanguage();
  const demo = student?.provenance?.kind === "demo";
  const estimate = getDemoEstimate(student);
  return (
    <article className="student-dashboard-section student-insight-card" id="risk-status" aria-labelledby="risk-status-title">
      <span className="student-card-icon"><FaShieldAlt /></span>
      <div className="account-prediction-content"><span className="student-section-kicker">{t("Academic support")}</span><h2 id="risk-status-title">{t("Risk Status")}</h2>
        {demo && <p>{t("DEMO — Unverified", "تجريبي — غير معتمد")}</p>}
        {!demo && !student?.provenance?.officiallyVerified && <p>{t("A verified academic record is unavailable.", "لا يتوفر سجل أكاديمي معتمد.")}</p>}
        <AcademicRiskIndicators student={student} />
        {estimate ? (
          <>
            <DemoRiskSummary estimate={estimate} />
            <p><a href="#ai-prediction">{t("View estimate details", "عرض تفاصيل التقدير")}</a></p>
          </>
        ) : (
          <p>{demo ? t("Dataset 1 estimate unavailable. A matching record with attendance is required.", "التقدير التجريبي غير متاح. يلزم سجل مطابق يتضمن الحضور.")
            : t("These are recorded academic indicators. No risk prediction available yet.", "هذه مؤشرات أكاديمية مسجلة. لا يتوفر توقع للمخاطر بعد.")}</p>
        )}
      </div>
    </article>
  );
};
export default RiskStatus;
