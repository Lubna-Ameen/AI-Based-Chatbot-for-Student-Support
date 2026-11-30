import { usePortalLanguage } from "../../language/LanguageContext";
import { FaBookOpen, FaChartLine, FaCheckCircle, FaClock, FaUsers } from "react-icons/fa";
import { useEffect, useState } from "react";
import { get } from "./adminApi";
import AdminPortalNav from "./AdminPortalNav";
 // save data
const AdminDashboard = () => {
  const { t } = usePortalLanguage();
  const [report, setReport] = useState(null);
  const [academicSummary, setAcademicSummary] = useState(null);
  const [message, setMessage] = useState("");
  const [collapsed, setCollapsed] = useState(false);
 // To fetch dashboard data
 // Promise.all --> concrantly 
  useEffect(() => {
    Promise.all([get("/reports/student-summary"), get("/reports/summary")])
      .then(([studentResponse, academicResponse]) => {
        setReport(studentResponse.data.report || null);
        setAcademicSummary(academicResponse.data.report || null);
      })
      .catch((error) =>
        setMessage(error.response?.data?.message || "Unable to load dashboard summary.")
      );
  }, []);

  const stats = [
    {
      label: "Total students",
      value: report?.totalStudents ?? "—",
      note: "Student accounts",
      icon: FaUsers,
    },
    {
      label: "Verified students",
      value: report?.verifiedStudents ?? "—",
      note: "Verified accounts",
      icon: FaCheckCircle,
    },
    {
      label: "Awaiting verification",
      value: report?.unverifiedStudents ?? "—",
      note: "Unverified accounts",
      icon: FaClock,
    },
    {
      label: "Verified academic records",
      value: academicSummary?.verifiedAcademicRecords ?? "—",
      note: "Validated source records",
      icon: FaCheckCircle,
    },
    {
      label: "Average CGPA",
      value: academicSummary?.averageCGPA ?? "Unavailable",
      note: "Verified academic records",
      icon: FaChartLine,
    },
    {
      label: "Average attendance",
      value: academicSummary?.averageAttendancePercentage == null
        ? "Unavailable"
        : `${academicSummary.averageAttendancePercentage}%`,
      note: "Verified attendance records",
      icon: FaClock,
    },
    {
      label: "Active academic warnings",
      value: academicSummary?.activeAcademicWarnings ?? "—",
      note: "Verified records only",
      icon: FaBookOpen,
    },
  ];

  return (
    <div className={`admin-portal-shell${collapsed ? " is-sidebar-collapsed" : ""}`}>
      <AdminPortalNav collapsed={collapsed} onCollapsedChange={setCollapsed} />
      <main className="admin-workspace">
        <section className="admin-overview-intro">
          <div>
            <p className="admin-eyebrow">{t("UNIVERSITY ADMINISTRATION")}</p>
            <h2>{t("Welcome to your overview")}</h2>
            <p>{t("Review student account activity and access academic administration tools.")}</p>
          </div>
        </section>

        {message && <p className="admin-inline-error" role="alert">{t(message)}</p>}
        <section className="admin-overview-grid" aria-label={t("Student account summary")}>
          {// for card read them all together 
          stats.map(({ label, value, note, icon: Icon }) => (
            <article className="admin-overview-card" key={label}>
              <div className="admin-overview-card-top">
                <span>{t(label)}</span>
                <span className="admin-overview-icon"><Icon aria-hidden="true" /></span>
              </div>
              <strong>{value}</strong>
              <small>{t(note)}</small>
            </article>
          ))}
          
        </section>
        <section className="admin-overview-note">
          <h3>{t("Academic insights")}</h3>
          <p>
            {t("Academic summaries and risk indicators are available when verified student records are present. No academic data or predictions are generated when source records are unavailable.")}
          </p>
        </section>
      </main>
    </div>
  );
};

export default AdminDashboard;
