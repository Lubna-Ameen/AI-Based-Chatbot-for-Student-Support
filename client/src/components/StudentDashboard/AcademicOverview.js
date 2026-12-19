import { usePortalLanguage } from "../../language/LanguageContext";
import { displaySemester } from "../../language/academicDisplay";
import AcademicCourses from "../AcademicCourses";
//reseve students data from Student Dashboard
const AcademicOverview = ({ student, displayValue }) => {
  const { t } = usePortalLanguage();
  // array to acadimic info 
  const fields = [
    ["Current GPA", student.gpa], 
    ["Level GPA (LCGPA)", student.lcgpa], 
    ["Semester", displaySemester(student.semester, t)],
    ["Academic Year", student.academicYear], 
    ["Major / Program", t(student.program)],
    ["Department", t(student.department)],
    ["Registered Courses", student.registeredCoursesCount],
    ["Credits", student.credits],
  ];
  return (
    <section className="student-dashboard-section" id="academic-overview" aria-labelledby="academic-overview-title">
      <div className="student-section-heading"><span className="student-section-kicker">{t("Academic details")}</span><h2 id="academic-overview-title">{t("Academic Overview")}</h2></div>
      {student.provenance?.kind === "unavailable" && (
        <p>{t("No academic record is linked to your account. Contact the academic office to confirm your record.")}</p>
      )}
      <dl className="student-detail-grid compact">
        { // map to display 
        fields.map(([label, value]) => 
        <div key={label}><dt>{t(label)}</dt><dd><bdi>{displayValue(value)}</bdi></dd></div>)}
      </dl>
      <AcademicCourses courses={student.courses} />
    </section>
  );
};
export default AcademicOverview;
// pass the student's courses
