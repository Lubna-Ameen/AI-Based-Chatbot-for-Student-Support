import { usePortalLanguage } from "../../language/LanguageContext";
import "./AIPrediction.css";

const bandLabels = { high: ["High", "مرتفع"], medium: ["Medium", "متوسط"], low: ["Low", "منخفض"] };

export function getDemoEstimate(student) {
  const estimate = student?.demoRiskEstimate;
  return student?.provenance?.kind === "demo" && estimate?.method === "dataset1_attendance_rule" &&
    Object.hasOwn(bandLabels, estimate.band) && Number.isFinite(estimate.attendance) ? estimate : null;
}

export function AcademicRiskIndicators({ student }) {
  const { t } = usePortalLanguage();
  const unavailable = t("Unavailable", "غير متاح");
  const number = (value, digits = 0) => Number.isFinite(value) ? value.toFixed(digits) : unavailable;
  const recent = (student?.academicRecord?.semesters || []).map(term => term.semesterGPA).filter(Number.isFinite).slice(-2);
  const estimate = getDemoEstimate(student);
  const indicators = [
    [t("Current CGPA", "المعدل التراكمي الحالي"), number(student?.gpa, 2)],
    [t("Semester GPA", "المعدل الفصلي"), number(student?.semesterGpa, 2)],
    [t("Completed courses", "المقررات المكتملة"), number(student?.completedCourses)],
    [t("Failed Courses"), number(student?.failedCourses)],
    [t("Completed credits", "الساعات المعتمدة المكتملة"), number(student?.completedCredits)],
    [t("Academic level", "المستوى الأكاديمي"), student?.academicLevel ? t(student.academicLevel) : unavailable],
  ];
  return (
    <>
      <dl className="account-prediction-indicators">
        {indicators.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
      </dl>
      <p>{t("Recorded attendance", "الحضور المسجل")} <bdi>{estimate ? `${estimate.attendance}%` : student?.attendance || t("No attendance recorded", "لا يوجد حضور مسجل")}</bdi></p>
      {recent.length === 2 && <p>{t("Recorded semester GPA trend", "اتجاه المعدل الفصلي المسجل")} <bdi>{recent.map(value => value.toFixed(2)).join(" → ")}</bdi></p>}
    </>
  );
}

export function DemoRiskSummary({ estimate }) {
  const { t } = usePortalLanguage();
  return (
    <p>{t("Rule-based academic risk estimate", "تقدير التعثر الأكاديمي وفق قاعدة محددة")} <strong>{t(...bandLabels[estimate.band])}</strong></p>
  );
}
