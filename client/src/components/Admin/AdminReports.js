import { usePortalLanguage } from "../../language/LanguageContext";
import { useEffect, useState } from "react";
import { get } from "./adminApi";

const downloadReport = async (path, filename) => {
  const response = await get(path, { responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

const reportErrorMessage = async (requestError, fallback) => {
  const data = requestError.response?.data;
  if (data instanceof Blob) {
    try {
      const parsed = JSON.parse(await data.text());
      if (parsed.message) return parsed.message;
    } catch (_) {
      // A failed PDF request may return a non-JSON body.
    }
  } else if (typeof data === "string") {
    try { 
      const parsed = JSON.parse(data);
      if (parsed.message) return parsed.message;
    } catch (_) {
      // Use the fallback when the response is not JSON.
    }
  } else if (data?.message) {
    return data.message;
  }
  if (requestError.response?.status) {
    return "Report request failed (HTTP " + requestError.response.status + ").";
  }
  const networkDetail = requestError.code || requestError.message;
  return networkDetail
    ? "Could not reach the Admin reporting API (" + networkDetail + ")."
    : fallback;
};

const AdminReports = () => {
  const { t } = usePortalLanguage();
  const [report, setReport] = useState(null);
  const [demoPeriod, setDemoPeriod] = useState(null);
  const [demoPeriodError, setDemoPeriodError] = useState("");
  const [reportType, setReportType] = useState("existing"); // types of report 
  const [summaryError, setSummaryError] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [isDownloading, setIsDownloading] = useState(false);
   // get report data from server 
  useEffect(() => {
    get("/reports/summary")
      .then((response) => setReport(response.data.report))
      .catch((requestError) => setSummaryError(requestError.response?.data?.message || "Official report summary is unavailable."));
    get("/reports/demo-period")
      .then((response) => setDemoPeriod(response.data))
      .catch((requestError) => {
        reportErrorMessage(requestError, "Dataset period lookup is unavailable.").then(setDemoPeriodError);
      });
  }, []);

  const semesterAvailable = Boolean(demoPeriod?.latestSemester && demoPeriod.semesterRecordCount > 0);
  const yearlyAvailable = Boolean(demoPeriod?.latestAcademicYear && demoPeriod.yearlyRecordCount > 0);
  const selectedDatasetAvailable = reportType === "semester" ? semesterAvailable : yearlyAvailable;

  const download = async () => {
    setIsDownloading(true);
    setDownloadError("");
    try {
      if (reportType === "existing") {
        await downloadReport("/reports/summary.pdf", "admin-summary-report.pdf");
      } else {
        await downloadReport(
          `/reports/demo-period.pdf?type=${reportType}`,
          reportType === "semester" ? "admin-demo-semester-report.pdf" : "admin-demo-yearly-report.pdf"
        );
      }
    } catch (requestError) {
      setDownloadError(await reportErrorMessage(requestError, "Unable to download the selected report."));
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <section className="admin-student-management admin-section-card">
      <div className="admin-section-heading">
        <div>
          <p className="admin-eyebrow">{t("INSIGHTS & EXPORTS", "الملخصات والتصدير")}</p>
          <h2>{t("Reports", "التقارير")}</h2>
          <p>{t("The Existing Report uses verified records. Semester and Yearly reports are clearly labeled DEMO data.", "يستخدم التقرير الحالي سجلات معتمدة. ويعرض التقريران الفصلي والسنوي بيانات تجريبية مميزة بوضوح.")}</p>
        </div>
      </div>
      {summaryError && <p className="admin-report-empty-state" role="status">{t("Official summary unavailable:")} {t(summaryError)}</p>}
      {!summaryError && report?.verifiedAcademicRecords === 0 && (
        <p className="admin-report-empty-state" role="status">{t("No verified academic records are available for the Existing Report. DEMO records are kept separate.", "لا توجد سجلات معتمدة للتقرير الحالي. تُعرض البيانات التجريبية في تقارير منفصلة.")}</p>
      )}
      <div className="admin-report-metrics">
        <article><span>{t("Students", "الطلاب")}</span><strong>{report?.studentCount ?? "—"}</strong></article>
        <article><span>{t("Verified academic records", "السجلات الأكاديمية المعتمدة")}</span><strong>{report?.verifiedAcademicRecords ?? "—"}</strong></article>
        <article><span>{t("Average CGPA", "متوسط المعدل التراكمي")}</span><strong>{report?.averageCGPA ?? t("Unavailable", "غير متاح")}</strong></article>
        <article><span>{t("Average attendance", "متوسط الحضور")}</span><strong>{report?.averageAttendancePercentage == null ? t("Unavailable", "غير متاح") : `${report.averageAttendancePercentage}%`}</strong></article>
        <article><span>{t("Active academic warnings", "الإنذارات الأكاديمية النشطة")}</span><strong>{report?.activeAcademicWarnings ?? "—"}</strong></article>
      </div>
      <section className="admin-report-export">
        <div className="admin-report-export-heading">
          <h3>{t("Export report", "تصدير التقرير")}</h3>
          <p>{t("Choose one report to generate.", "اختر تقريرًا لإنشائه.")}</p>
        </div>
        <div className="admin-report-options" role="radiogroup" aria-label={t("Report type", "نوع التقرير")}>
          {[
            { id: "existing", title: "Existing Report", description: t("Verified academic summary.") },
            { id: "semester", title: "Semester Report", description: demoPeriod?.latestSemester
              ? <>{t("DEMO · Latest available:", "تجريبي · أحدث فصل متاح:")} <bdi>{demoPeriod.latestSemester.semester} ({demoPeriod.latestSemester.academicYear})</bdi></>
              : t(demoPeriodError ? "DEMO · Period confirmed during generation." : "DEMO · Checking latest semester...") },
            { id: "yearly", title: "Yearly Report", description: demoPeriod?.latestAcademicYear
              ? <>{t("DEMO · Latest available academic year:", "تجريبي · أحدث سنة أكاديمية متاحة:")} <bdi>{demoPeriod.latestAcademicYear}</bdi></>
              : t(demoPeriodError ? "DEMO · Period confirmed during generation." : "DEMO · Checking latest academic year...") },
          ].map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={reportType === option.id}
              className={`admin-report-option${reportType === option.id ? " is-selected" : ""}`}
              onClick={() => setReportType(option.id)}
            >
              <span className="admin-report-option-title">{t(option.title, {
                existing: "التقرير الحالي", semester: "التقرير الفصلي", yearly: "التقرير السنوي",
              }[option.id])}</span>
              <span className="admin-report-option-description">{option.description}</span>
            </button>
          ))}
        </div>
        {reportType !== "existing" && !demoPeriod && demoPeriodError && (
          <p className="admin-report-empty-state" role="status">
            {t("Period details could not be loaded:")} {t(demoPeriodError)} {t("Generate Report will check the latest available DEMO period.")}
          </p>
        )}
        {reportType !== "existing" && demoPeriod && !selectedDatasetAvailable && (
          <p className="admin-report-empty-state" role="status">
            {t(demoPeriod.message || "No matching DEMO academic data is available for this report.")}
          </p>
        )}
        {downloadError && <p className="admin-report-empty-state" role="alert">{t(downloadError)}</p>}
        <div className="admin-report-actions">
          <button
            type="button"
            className="admin-primary-button"
            onClick={download}
            disabled={isDownloading || (reportType !== "existing" && Boolean(demoPeriod) && !selectedDatasetAvailable)}
          >
            {isDownloading ? t("Generating...", "جارٍ الإنشاء…") : t("Generate Report", "إنشاء التقرير")}
          </button>
        </div>
      </section>
    </section>
  );
};

export { downloadReport };
export default AdminReports;
