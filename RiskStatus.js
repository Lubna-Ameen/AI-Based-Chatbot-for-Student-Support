import { usePortalLanguage } from "../../language/LanguageContext";
import { FaShieldAlt } from "react-icons/fa";

const RiskStatus = ({ student }) => {
  const { t } = usePortalLanguage();
  const semesters = student?.academicRecord?.semesters || [];
  const recent = semesters.filter(term => Number.isFinite(term.semesterGPA)).slice(-2);
  const demo = student?.provenance?.kind === "demo";
  return (
    <article className="student-dashboard-section student-insight-card" id="risk-status" aria-labelledby="risk-status-title">
      <span className="student-card-icon"><FaShieldAlt /></span>
      <div><span className="student-section-kicker">{t("Academic support")}</span><h2 id="risk-status-title">{t("Risk Status")}</h2>
        {demo && <p>{t("DEMO — Unverified", "تجريبي — غير معتمد")}</p>}
        {!demo && !student?.provenance?.officiallyVerified && <p>{t("A verified academic record is unavailable.", "لا يتوفر سجل أكاديمي معتمد.")}</p>}
        {Number.isFinite(student?.gpa) && <p>{t("Current GPA")}: {student.gpa.toFixed(2)}</p>}
        {student?.academicLevel && <p>{t("Academic level")}: {t(student.academicLevel)}</p>}
        {recent.length === 2 && (
          <p>{t("Last two recorded semester GPAs", "آخر معدلين فصليين مسجلين")}: <bdi>{recent.map(term => term.semesterGPA.toFixed(2)).join(" → ")}</bdi></p>
        )}
        {Number.isFinite(student?.failedCourses) && <p>{t("Failed Courses")}: {student.failedCourses}</p>}
        {student?.failedCourses > 0 && <p>{t("Ask an academic advisor whether the recorded failures affect prerequisites or progression.", "اسأل مرشدًا أكاديميًا عما إذا كانت المقررات الراسبة المسجلة تؤثر في المتطلبات السابقة أو الانتقال.")}</p>}
        <p>{t("These are recorded academic indicators. No risk prediction available yet.", "هذه مؤشرات أكاديمية مسجلة. لا يتوفر توقع للمخاطر بعد.")}</p>
      </div>
    </article>
  );
};
export default RiskStatus;
