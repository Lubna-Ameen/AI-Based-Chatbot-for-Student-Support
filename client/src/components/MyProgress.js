import { usePortalLanguage } from "../language/LanguageContext";
import axios from "axios";
import { useEffect, useMemo, useState } from "react";
import { FaArrowLeft, FaBookOpen, FaCalendarAlt, FaChartLine, FaCheckCircle, FaGraduationCap } from "react-icons/fa";
import { Link, useNavigate } from "react-router-dom";
import Navbar from "./Navbar";
import AcademicCourses from "./AcademicCourses";
import ProgressMetrics from "./ProgressMetrics";
import "./Style.css";

const academicJourney = require("../utils/academicJourney.js");

const API_BASE = process.env.REACT_APP_API_BASE_URL || "http://localhost:3002";

const getStoredStudent = () => {
  try {
    return JSON.parse(localStorage.getItem("studentUser") || "null");
  } catch (error) {
    return null;
  }
};

const formatMetric = (value, fallback = "Not Verified") => {
  if (value === null || value === undefined || value === "") return fallback;
  if (typeof value === "number") {
    return Number.isInteger(value) ? String(value) : value.toFixed(2);
  }
  return String(value).trim() || fallback;
};

const MyProgress = () => {
  const { t } = usePortalLanguage();
  const navigate = useNavigate();
  const student = getStoredStudent();
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const email = student?.email ? String(student.email).trim() : "";
    if (!email) {
      setLoading(false);
      setError("Student account not found. Please sign in to view progress.");
      return;
    }

    setLoading(true);
    setProgress(null);
    let isMounted = true;
    axios.get(`${API_BASE}/student/academic-progress`, {
      withCredentials: true,
    })
      .then((response) => {
        if (!isMounted) return;
        const nextProgress = response?.data?.progress || {};
        setProgress(nextProgress);
        setError(nextProgress?.available ? "" : "No academic record is linked to your account. Contact the academic office to confirm your record.");
      })
      .catch((requestError) => {
        if (!isMounted) return;
        setProgress(null);
        setError(requestError.response?.data?.message || "Unable to load academic progress.");
      })
      .finally(() => {
        if (isMounted) setLoading(false);
      });

    return () => {
      isMounted = false;
    };
  }, [student?.email]);

  const demoProgress = progress?.provenance?.kind === "demo" ? progress.demoGraduationProgress : null;
  const graduation = demoProgress || progress;
  const metricCards = useMemo(() => {
    if (!progress) {
      return [];
    }

    return [
      { label: "Current GPA", value: formatMetric(progress.currentCgpa), icon: <FaGraduationCap /> },
      { label: "Semester GPA", value: formatMetric(progress.semesterGpa), icon: <FaChartLine /> },
      { label: "Current Academic Level", value: progress.academicLevel || progress.recordedAcademicLevel || "Academic Level Unavailable", icon: <FaGraduationCap /> },
      { label: "Completed Courses", value: formatMetric(progress.completedCourses, "Not Verified"), icon: <FaBookOpen /> },
      { label: "Remaining Courses", value: formatMetric(graduation.remainingCourses, "Not Verified"), icon: <FaCheckCircle /> },
      { label: "Completed Credits", value: formatMetric(progress.completedCredits, "Not Verified"), icon: <FaChartLine /> },
      { label: "Remaining Credits", value: formatMetric(graduation.remainingCredits, "Not Verified"), icon: <FaCalendarAlt /> },
      { label: "Graduation Progress", value: graduation.graduationProgress != null ? `${graduation.graduationProgress}%` : "Not Verified", icon: <FaChartLine /> },
    ];
  }, [progress, graduation]);

  const milestones = academicJourney.getJourneyMilestones().map((stage) => {
    const saved = progress?.milestones?.find((milestone) => milestone.label === stage.label);
    return { ...stage, status: progress?.academicJourneyVerified === true ? saved?.status || "not-verified" : "not-verified" };
  });
  const studyPlanCourses = Array.isArray(progress?.studyPlan) ? progress.studyPlan : [];
  const missingRequirements = !progress?.provenance?.officiallyVerified
    ? t("A verified academic record is required to calculate remaining credits, remaining courses, and graduation progress.",
        "يلزم توفر سجل أكاديمي معتمد لحساب الساعات والمقررات المتبقية ونسبة التقدم نحو التخرج.")
    : progress.graduationProgressReason === "complete_transcript_required"
      ? t("A complete, verified transcript for your current academic record is required.",
          "يلزم توفر كشف درجات كامل ومعتمد للسجل الأكاديمي الحالي.")
      : t("These results require approved graduation credits and a curriculum confirmed for your academic level, specialization, and cohort.",
        "تتطلب هذه النتائج ساعات تخرج معتمدة وخطة دراسية مؤكدة لمستواك الأكاديمي وتخصصك ودفعتك.");

  return (
    <main className="search-page my-progress-page">
      <Navbar variant="dashboard" />
      <section className="search-dashboard-shell feature-page-shell my-progress-shell">
        <button type="button" className="feature-back" onClick={() => navigate("/student/dashboard")}>
          <FaArrowLeft /> {t("Dashboard", "لوحة الطالب")}
        </button>

        <div className="search-section-heading">
          <h1><FaChartLine /> {t("My Progress", "تقدمي الأكاديمي")}</h1>
          <span>{t("Academic progress overview", "ملخص التقدم الأكاديمي")}</span>
        </div>
        <Link to="/my-progress/research" className="feature-back">
          {t("External Research Data", "بيانات بحثية خارجية")}
        </Link>

        {error && !loading && (
          <div className="message-box my-progress-message-box" role="alert">
            {t(error)}
          </div>
        )}

        {loading ? (
          <div className="progress-empty-state">{t("Loading academic progress...")}</div>
        ) : !progress ? (
          <div className="progress-empty-state">
            <h3>{t("Not Verified")}</h3>
            <p>{t("Your verified academic record and study plan are still being updated or are not available.")}</p>
          </div>
        ) : (
          <>
            {progress.provenance && (
              <p className={`progress-provenance${progress.provenance.officiallyVerified ? "" : " is-unverified"}`} role="status">
                {demoProgress ? t("DEMO — Unverified", "تجريبي — غير معتمد") : t(progress.provenance.label)}
              </p>
            )}
            <ProgressMetrics cards={metricCards} />
            {demoProgress && (
              <p className="progress-requirements-note">
                {t(`Test curriculum: ${demoProgress.targetLevel}, ${demoProgress.totalRequiredCredits} total credits. Only completed requirements for this level count. This is a test estimate only.`,
                   `الخطة التجريبية: ${t(demoProgress.targetLevel)}، بإجمالي ${demoProgress.totalRequiredCredits} ساعة معتمدة. تُحتسب المتطلبات المجتازة لهذا المستوى فقط. هذا تقدير تجريبي فقط.`)}
              </p>
            )}
            {(graduation.remainingCredits == null || graduation.remainingCourses == null || graduation.graduationProgress == null) && (
              <p className="progress-requirements-note">{missingRequirements}</p>
            )}
            {progress.graduationProgress != null && (
              <p className="progress-requirements-note">
                {t("This percentage tracks required credits only. Other graduation conditions are assessed separately.",
                   "تعكس هذه النسبة الساعات المعتمدة المطلوبة فقط. تُقيّم شروط التخرج الأخرى بشكل منفصل.")}
              </p>
            )}

            <AcademicCourses courses={progress.courses} />
            <div className="progress-detail-grid">
              <section className="progress-detail-card">
                <div className="progress-card-heading">
                  <h3>{t("Academic Journey / Milestones")}</h3>
                </div>
                <ul className="progress-milestones">
                  {milestones.length > 0 ? milestones.map((milestone, index) => (
                    <li key={`${milestone.label}-${index}`} className={milestone.status === "current" ? "is-current" : ""}>
                      <span className="progress-milestone-status" />
                      <div>
                        <strong>{t("Milestone")} {index + 1}: {t(milestone.label)}</strong>
                        <small>{t(milestone.status === "current" ? "Current milestone" : milestone.status === "completed" ? "Completed" : milestone.status === "upcoming" ? "Upcoming" : "Not Verified")}</small>
                      </div>
                    </li>
                  )) : <li className="progress-empty-inline">{t("Milestones are not available yet.")}</li>}
                </ul>
              </section>

              <section className="progress-detail-card">
                <div className="progress-card-heading">
                  <h3>{t("Study Plan")}</h3>
                  {studyPlanCourses.length > 0 && !progress.studyPlanVerified && <p className="progress-empty-inline">{t("Not Verified")}</p>}
                </div>
                {studyPlanCourses.length > 0 ? (
                  <ul className="progress-study-plan">
                    {studyPlanCourses.map((course) => (
                      <li key={`${course.courseCode || course.courseName}-${course.creditHours || ""}`}>
                        <strong>{course.courseCode || t("Course", "المقرر")}</strong>
                        <span>{course.courseName || t("Course details not available")}</span>
                        <small>{course.creditHours ? t(`${course.creditHours} credit hours`, `الساعات المعتمدة: ${course.creditHours}`) : t("Credit hours not available")}</small>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="progress-empty-inline">{t("A verified study plan is not available yet.")}</p>
                )}
              </section>
            </div>
          </>
        )}
      </section>
    </main>
  );
};

export default MyProgress;
