import { usePortalLanguage } from "../language/LanguageContext";
import { displaySemester } from "../language/academicDisplay";
import { useState } from "react";

const INITIAL_ROWS = 8;

const courseGroups = [
  { status: "registered", title: "Registered Courses", lastHeading: "Status" },
  { status: "completed", title: "Completed Courses", lastHeading: "Grade" },
  { status: "failed", title: "Failed Courses", lastHeading: "Grade / Status" },
];

const display = (value) => value === null || value === undefined || value === "" ? "—" : String(value);

function CourseTable({ group, items }) {
  const { t } = usePortalLanguage();
  const [expanded, setExpanded] = useState(false);
  const visibleItems = expanded ? items : items.slice(0, INITIAL_ROWS);
  const hiddenCount = Math.max(0, items.length - INITIAL_ROWS);

  return (
    <div className="academic-course-group">
      <div className="academic-course-heading">
        <h4 id={`courses-${group.status}-title`}>{t(group.title)}</h4>
        <span className="academic-course-count">{t(
          `${items.length} ${items.length === 1 ? "course" : "courses"}`,
          `عدد المقررات: ${items.length}`
        )}</span>
      </div>
      {items.length === 0 ? (
        <p className="academic-course-empty" role="status">{t(
          `No ${group.status} courses recorded.`, {
            registered: "لا توجد مقررات مسجلة.",
            completed: "لا توجد مقررات مكتملة.",
            failed: "لا توجد مقررات لم تُجتز.",
          }[group.status]
        )}</p>
      ) : (
        <>
          <div className="academic-course-table-scroll" role="region" aria-label={t(group.title)} tabIndex="0">
            <table className="academic-course-table">
              <thead><tr>
                <th scope="col">{t("Course Code")}</th>
                <th scope="col">{t("Course Name")}</th>
                <th scope="col">{t("Semester")}</th>
                <th scope="col">{t("Credit Hours")}</th>
                <th scope="col">{t(group.lastHeading)}</th>
              </tr></thead>
              <tbody>{visibleItems.map((course, index) => {
                const courseCode = display(course.courseCode || course.code);
                const name = display(course.courseName || course.name);
                const key = `${courseCode}-${course.semester || "term"}-${index}`;
                const statusText = course.grade || t(course.status);
                return <tr key={key}>
                  <td className="academic-course-code">{courseCode}</td>
                  <td className="academic-course-name">{name}</td>
                  <td><bdi>{display(displaySemester(course.semester || course.academicYear, t))}</bdi></td>
                  <td className="academic-course-credits">{display(course.creditHours ?? course.credits)}</td>
                  <td><span className={`academic-course-status is-${group.status}`}>{display(statusText)}</span></td>
                </tr>;
              })}</tbody>
            </table>
          </div>
          {hiddenCount > 0 && <button
            type="button"
            className="academic-course-expand"
            aria-expanded={expanded}
            onClick={() => setExpanded((current) => !current)}
          >{expanded ? t("Show Less") : t(`Show ${hiddenCount} More`, `عرض ${hiddenCount} أخرى`)}</button>}
        </>
      )}
    </div>
  );
}

const AcademicCourses = ({ courses = [] }) => {
  const { t } = usePortalLanguage();
  const safeCourses = Array.isArray(courses) ? courses : [];
  return (
    <section className="progress-detail-card academic-courses-card" aria-label={t("Academic courses")}>
      <h3>{t("Academic Courses")}</h3>
      {courseGroups.map((group) => {
        const items = safeCourses.filter((course) => String(course?.status || "").toLowerCase() === group.status);
        return <CourseTable key={group.status} group={group} items={items} />;
      })}
    </section>
  );
};

export default AcademicCourses;
