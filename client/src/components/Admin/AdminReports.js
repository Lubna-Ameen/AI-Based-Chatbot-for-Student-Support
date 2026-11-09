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
  if (requestError.response?.status) return "Report request failed (HTTP " + requestError.response.status + ").";
  const networkDetail = requestError.code || requestError.message;
  return networkDetail
    ? "Could not reach the Admin reporting API (" + networkDetail + ")."
    : fallback;
};

const AdminReports = () => {
  const [report, setReport] = useState(null);
  const [demoPeriod, setDemoPeriod] = useState(null);
  const [demoPeriodError, setDemoPeriodError] = useState("");
  const [reportType, setReportType] = useState("existing");
  const [summaryError, setSummaryError] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [isDownloading, setIsDownloading] = useState(false);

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
          <p className="admin-eyebrow">INSIGHTS & EXPORTS</p>
          <h2>Reports</h2>
          <p>The Existing Report uses verified records. Semester and Yearly reports are clearly labeled DEMO data.</p>
        </div>
      </div>
      {summaryError && <p className="admin-report-empty-state" role="status">Official summary unavailable: {summaryError}</p>}
      {!summaryError && report?.verifiedAcademicRecords === 0 && (
        <p className="admin-report-empty-state" role="status">No verified academic records are available for the Existing Report. DEMO records are kept separate.</p>
      )}
      <div className="admin-report-metrics">
        <article><span>Students</span><strong>{report?.studentCount ?? "—"}</strong></article>
        <article><span>Verified academic records</span><strong>{report?.verifiedAcademicRecords ?? "—"}</strong></article>
        <article><span>Average CGPA</span><strong>{report?.averageCGPA ?? "Unavailable"}</strong></article>
        <article><span>Average attendance</span><strong>{report?.averageAttendancePercentage == null ? "Unavailable" : `${report.averageAttendancePercentage}%`}</strong></article>
        <article><span>Active academic warnings</span><strong>{report?.activeAcademicWarnings ?? "—"}</strong></article>
      </div>
      <section className="admin-report-export">
        <div className="admin-report-export-heading">
          <h3>Export report</h3>
          <p>Choose one report to generate.</p>
        </div>
        <div className="admin-report-options" role="radiogroup" aria-label="Report type">
          {[
            { id: "existing", title: "Existing Report", description: "Verified academic summary." },
            { id: "semester", title: "Semester Report", description: demoPeriod?.latestSemester ? `DEMO · Latest available: ${demoPeriod.latestSemester.semester} (${demoPeriod.latestSemester.academicYear})` : demoPeriodError ? "DEMO · Period confirmed during generation." : "DEMO · Checking latest semester..." },
            { id: "yearly", title: "Yearly Report", description: demoPeriod?.latestAcademicYear ? `DEMO · Latest available academic year: ${demoPeriod.latestAcademicYear}` : demoPeriodError ? "DEMO · Period confirmed during generation." : "DEMO · Checking latest academic year..." },
          ].map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={reportType === option.id}
              className={`admin-report-option${reportType === option.id ? " is-selected" : ""}`}
              onClick={() => setReportType(option.id)}
            >
              <span className="admin-report-option-title">{option.title}</span>
              <span className="admin-report-option-description">{option.description}</span>
            </button>
          ))}
        </div>
        {reportType !== "existing" && !demoPeriod && demoPeriodError && (
          <p className="admin-report-empty-state" role="status">
            Period details could not be loaded: {demoPeriodError} Generate Report will check the latest available DEMO period.
          </p>
        )}
        {reportType !== "existing" && demoPeriod && !selectedDatasetAvailable && (
          <p className="admin-report-empty-state" role="status">
            {demoPeriod.message || "No matching DEMO academic data is available for this report."}
          </p>
        )}
        {downloadError && <p className="admin-report-empty-state" role="alert">{downloadError}</p>}
        <div className="admin-report-actions">
          <button
            type="button"
            className="admin-primary-button"
            onClick={download}
            disabled={isDownloading || (reportType !== "existing" && Boolean(demoPeriod) && !selectedDatasetAvailable)}
          >
            {isDownloading ? "Generating..." : "Generate Report"}
          </button>
        </div>
      </section>
    </section>
  );
};

export { downloadReport };
export default AdminReports;
