import { usePortalLanguage } from "../../language/LanguageContext";
import { useEffect, useState } from "react";
import { get } from "./adminApi";

const AdminRiskMonitoring = () => {
  const { t } = usePortalLanguage();
  const [students, setStudents] = useState([]);
  const [thresholdsConfigured, setThresholdsConfigured] = useState({});
  const [error, setError] = useState("");

  useEffect(() => {
    get("/risk-monitoring")
      .then((response) => {
        setStudents(response.data.students || []);
        setThresholdsConfigured(response.data.thresholdsConfigured || {});
      })
      .catch((requestError) =>
        setError(requestError.response?.data?.message || "Unable to load risk monitoring data.")
      );
  }, []);

  const getRiskStatus = (student) => {
    if (student.lowGpa || student.attendanceConcern || (student.academicWarnings || []).length > 2) {
      return { label: "Critical", className: "is-critical" };
    }
    if (student.lowGpa || student.attendanceConcern || (student.academicWarnings || []).length > 0) {
      return { label: "Monitor", className: "is-watch" };
    }
    return { label: "Healthy", className: "is-healthy" };
  };

  return (
    <section className="admin-student-management admin-section-card">
      <div className="admin-section-heading">
        <div>
          <p className="admin-eyebrow">{t("STUDENT WELLBEING")}</p>
          <h2>{t("Risk Monitoring")}</h2>
          <p>{t("Academic indicators are calculated from verified student records only.")}</p>
          <p>{t("Monitoring badges reflect configured rules. ML predictions are unavailable.", "تعكس شارات المتابعة القواعد المحددة. توقعات التعلم الآلي غير متاحة.")}</p>
        </div>
      </div>
      {error && <p className="admin-auth-error" role="alert">{t(error)}</p>}
      {!thresholdsConfigured.lowGpa && <p className="admin-warning-banner">{t("Low-GPA threshold is not configured.")}</p>}
      {!thresholdsConfigured.attendance && <p className="admin-warning-banner">{t("Attendance threshold is not configured.")}</p>}

      {students.length ? (
        <div className="admin-student-table-wrap">
          <table className="admin-student-table">
            <thead>
              <tr><th>{t("Student")}</th><th>{t("Department")}</th><th>CGPA</th><th>{t("Attendance")}</th><th>{t("Warnings")}</th><th>{t("Risk status")}</th><th>{t("ML prediction")}</th></tr>
            </thead>
            <tbody>
              {students.map((student) => {
                const riskStatus = getRiskStatus(student);
                return (
                  <tr key={student.studentId || student.name}>
                    <td>{student.name} ({student.studentId || t("No ID")})</td>
                    <td>{student.department || t("Unavailable")}</td>
                    <td>{student.gpa ?? t("Unavailable")}</td>
                    <td>{student.attendance == null ? t("Unavailable") : `${student.attendance}%`}</td>
                    <td>{student.academicWarnings?.length ?? 0}</td>
                    <td><span className={`admin-risk-badge ${riskStatus.className}`}>{t(riskStatus.label)}</span></td>
                    <td>{t("Prediction unavailable", "التوقع غير متاح")}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="admin-empty-state-card">
          <div>
            <strong>{t("No verified records available")}</strong>
            <span>{t("Risk monitoring data will appear when academic records are available.")}</span>
          </div>
        </div>
      )}
    </section>
  );
};

export default AdminRiskMonitoring;
