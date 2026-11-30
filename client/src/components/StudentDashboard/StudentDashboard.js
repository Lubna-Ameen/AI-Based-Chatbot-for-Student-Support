import { usePortalLanguage } from "../../language/LanguageContext";
import axios from "axios";
import { useEffect, useMemo, useState } from "react";
import { FaBars, FaBell, FaBookReader, FaCheckCircle, FaCompass, FaLightbulb, FaMapMarkedAlt, FaRobot, FaUserGraduate } from "react-icons/fa";
import { Link, useLocation, useNavigate } from "react-router-dom";
import BrandLogo from "../BrandLogo";
import ThemeToggle from "../ThemeToggle";
import LanguageToggle from "../../language/LanguageToggle";
import AcademicOverview from "./AcademicOverview";
import OverviewCards from "./OverviewCards";
import ProgressSummary from "./ProgressSummary";
import QuickActions from "./QuickActions";
import StudentAlerts from "./StudentAlerts";
import StudentAcademicSupport from "./StudentAcademicSupport";
import StudentProfileSummary from "./StudentProfileSummary";
import StudentSidebar from "./StudentSidebar";
import AIPrediction from "./AIPrediction";
import RiskStatus from "./RiskStatus";
import "./StudentDashboard.css";

const academicJourney = require("../../utils/academicJourney.js");

const API_BASE = "http://localhost:3002";
const campusImageUrl = "https://www.utas.edu.om/portals/2/Images/utas-muscat.jpg";

export const displayValue = (value, fallback = "Not available yet") => {
  if (value === null || value === undefined || value === "") return fallback;
  if (Array.isArray(value)) return value.length ? value.join(" • ") : fallback;
  return String(value).trim() || fallback;
};

const getStoredStudent = () => {
  try { return JSON.parse(localStorage.getItem("studentUser") || "null"); }
  catch { return null; }
};

const ACADEMIC_STAGE_DEFINITIONS = [
  {
    id: "diploma",
    label: "Diploma",
    detail: "Core academic foundations",
    summary: "This stage covers the core foundation courses required to progress to the next academic level.",
    requirements: [
      "Complete the required foundation and core courses in the approved study plan.",
      "Maintain the academic standing required to continue this study stage.",
    ],
  },
  {
    id: "advanced",
    label: "Advanced Diploma",
    detail: "Specialized learning and progression",
    summary: "This stage reflects specialization and the transition to more advanced academic work.",
    requirements: [
      "Finish the specialized course sequence for the current program track.",
      "Meet the verified credit and academic progression requirements before advancing.",
    ],
  },
  {
    id: "bachelor",
    label: "Bachelor",
    detail: "Degree progression",
    summary: "This stage represents advanced degree study and successful completion of the major requirements.",
    requirements: [
      "Complete the approved major, elective, and project requirements.",
      "Satisfy the remaining verified credit hours and program requirements before graduation.",
    ],
  },
  {
    id: "graduation",
    label: "Graduation",
    detail: "Final milestone",
    summary: "This stage marks the final academic milestone after all verified requirements are complete.",
    requirements: [
      "Complete the final remaining courses, projects, and credit requirements.",
      "Confirm the approved graduation checklist and all academic records are verified.",
    ],
  },
];

const getAcademicLevelValue = (student) => {
  return academicJourney.getRecordedAcademicLevel(student) || "Academic Level Unavailable";
};

const getAcademicLevelVerified = (student) => academicJourney.getVerificationStatus(student);

const getAcademicDataSource = (student) => {
  if (student?.provenance?.kind === "demo") return "Demo Dataset";
  if (student?.provenance?.kind === "academic-record") return "Academic Record";
  return "Unavailable";
};

const getJourneyStages = (student) => academicJourney.getJourneyMilestones(student).map((milestone, index) => ({
  ...ACADEMIC_STAGE_DEFINITIONS[index], ...milestone,
}));

const AcademicJourneyMap = ({ student }) => {
  const { t } = usePortalLanguage();
  const stages = useMemo(() => getJourneyStages(student), [student]);
  const [selectedStageId, setSelectedStageId] = useState(null);

  useEffect(() => {
    if (!stages.length) return;
    const preferredStage = stages.find((stage) => stage.status === "current");
    setSelectedStageId(preferredStage?.id || null);
  }, [stages]);

  const selectedStage = stages.find((stage) => stage.id === selectedStageId) || stages.find((stage) => stage.status === "current") || null;
  const currentAcademicLevel = getAcademicLevelValue(student) || "Not verified yet";
  const verifiedStatus = getAcademicLevelVerified(student);
  const completedCredits = Number(student?.completedCredits ?? student?.creditsPassed ?? student?.creditsCompleted ?? student?.academicRecord?.completedCredits ?? student?.academicRecord?.creditsPassed ?? 0);
  const totalCredits = Number(student?.totalCredits ?? student?.requiredCredits ?? student?.academicRecord?.totalCredits ?? student?.academicRecord?.requiredCredits ?? 0);
  const remainingCredits = totalCredits > 0 ? Math.max(totalCredits - completedCredits, 0) : null;
  const progressValue = Number(student?.graduationProgress ?? student?.academicProgress ?? student?.progressPercentage ?? student?.academicRecord?.graduationProgress ?? NaN);
  const hasReliableProgress = verifiedStatus && Number.isFinite(progressValue) && progressValue >= 0 && progressValue <= 100;
  const nextStepText = selectedStage?.status === "completed"
    ? t("This milestone is complete. Continue following the verified study plan and progression requirements for the next stage.")
    : selectedStage?.status === "current"
      ? verifiedStatus
        ? t(`Your current milestone is ${selectedStage.label}. Continue by fulfilling the prerequisites below and keeping your academic record up to date.`,
          `مرحلتك الحالية هي ${t(selectedStage.label)}. استوفِ المتطلبات أدناه وحافظ على تحديث سجلك الأكاديمي.`)
        : t(`Your academic record lists ${selectedStage.label} as your current level, but the record is not verified. Confirm the stage and its requirements with the academic office.`,
          `يظهر ${t(selectedStage.label)} كمستواك الحالي في السجل، لكن السجل غير معتمد. تحقّق من المرحلة ومتطلباتها مع المكتب الأكاديمي.`)
      : selectedStage?.status === "upcoming"
        ? t(`The next milestone is ${selectedStage.label}. Work toward the requirements below to progress to the next stage in your study plan.`,
          `مرحلتك التالية هي ${t(selectedStage.label)}. استوفِ المتطلبات أدناه للتقدم في خطتك الدراسية.`)
        : t("The academic level is unavailable or unverified. No stage is assumed complete; confirm the academic record and progression requirements with the academic office.");

  return (
    <section className="student-dashboard-section student-journey-section" id="academic-journey" aria-labelledby="academic-journey-title">
      <div className="student-section-heading split">
        <div>
          <span className="student-section-kicker">{t("Academic journey")}</span>
          <h2 id="academic-journey-title">{t("Academic Journey Map")}</h2>
        </div>
      </div>

      <div className="student-journey-layout">
        <div className="student-journey-timeline" aria-label={t("Academic progression")}>
          {stages.map((stage, index) => (
            <button
              key={stage.id}
              type="button"
              className={`student-journey-step ${stage.status} ${selectedStageId === stage.id ? "is-selected" : ""}`}
              onClick={() => setSelectedStageId(stage.id)}
              aria-label={t(`View milestone ${stage.label}`, `عرض مرحلة ${t(stage.label)}`)}
            >
              <div className="student-journey-node">
                {stage.status === "completed" ? <FaCheckCircle /> : <FaMapMarkedAlt />}
              </div>
              <div className="student-journey-copy">
                <span>{t("Milestone")} {index + 1}</span>
                <strong>{t(stage.label)}</strong>
                <small>{t(stage.detail)}</small>
              </div>
              <span className={`student-journey-status-badge ${stage.status}`}>
                {t(stage.status === "completed" ? "Completed" : stage.status === "current" ? "Current" : stage.status === "upcoming" ? "Upcoming" : "Not Verified")}
              </span>
            </button>
          ))}
        </div>

        {selectedStage ? <div className="student-journey-panel">
          <div className="student-journey-panel-header">
            <span className="student-section-kicker">{t("Selected milestone")}</span>
            <h3>{t(selectedStage.label)}</h3>
          </div>

          <div className="student-journey-status-row">
            <span className={`student-journey-status-pill ${selectedStage.status}`}>
              {t(selectedStage.status === "completed" ? "Completed" : selectedStage.status === "current" ? "Current" : selectedStage.status === "upcoming" ? "Upcoming" : "Not Verified")}
            </span>
          </div>

          <p className="student-journey-summary">{t(selectedStage.summary)}</p>

          <dl className="student-journey-detail-list">
            <div>
              <dt>{t("Academic level")}</dt>
              <dd>{currentAcademicLevel}</dd>
            </div>
            <div>
              <dt>{t("Verification Status")}</dt>
              <dd>{verifiedStatus ? t("Verified") : t("Not Verified")}</dd>
            </div>
            <div>
              <dt>{t("Data Source")}</dt>
              <dd>{getAcademicDataSource(student)}</dd>
            </div>
            <div>
              <dt>{t("Completed credits")}</dt>
              <dd>{verifiedStatus && completedCredits > 0 ? completedCredits : t("Not Verified")}</dd>
            </div>
            <div>
              <dt>{t("Credits remaining")}</dt>
              <dd>{verifiedStatus && remainingCredits !== null ? remainingCredits : t("Not Verified")}</dd>
            </div>
            <div>
              <dt>{t("Study plan")}</dt>
              <dd><bdi>{t(student?.program || "Not available yet")}</bdi></dd>
            </div>
            {hasReliableProgress && (
              <div>
                <dt>{t("Progress")}</dt>
                <dd>{`${progressValue}%`}</dd>
              </div>
            )}
          </dl>

          <div className="student-journey-next-step">
            <h4>{t("What's My Next Step?")}</h4>
            <p>{nextStepText}</p>
            <ul>
              {selectedStage.requirements.map((requirement) => (
                <li key={`${selectedStage.id}-${requirement}`}>{t(requirement)}</li>
              ))}
            </ul>
          </div>
        </div> : <div className="student-journey-panel">
          <div className="student-journey-panel-header">
            <span className="student-section-kicker">{t("Academic journey")}</span>
            <h3>{t("Academic Level Unavailable")}</h3>
          </div>
          <div className="student-journey-status-row">
            <span className="student-journey-status-pill not-verified">{t("Not Verified")}</span>
          </div>
          <p className="student-journey-summary">The authenticated student record does not contain a recognized academic level. No current stage is assumed. Select a stage to review its general requirements, or contact the academic office to confirm your record.</p>
          <dl className="student-journey-detail-list">
            <div><dt>{t("Verification Status")}</dt><dd>{t("Not Verified")}</dd></div>
            <div><dt>{t("Data Source")}</dt><dd>{getAcademicDataSource(student)}</dd></div>
          </dl>
        </div>}
      </div>
    </section>
  );
};

const AIIntelligenceHub = ({ student }) => {
  const { t } = usePortalLanguage();
  const recommendations = Array.isArray(student?.recommendations) ? student.recommendations.filter(Boolean) : [];

  return (
    <section className="student-dashboard-section student-ai-hub" aria-labelledby="ai-hub-title">
      <div className="student-section-heading split">
        <div>
          <span className="student-section-kicker">{t("AI intelligence hub")}</span>
          <h2 id="ai-hub-title">{t("AI Intelligence Hub")}</h2>
        </div>
        <span className="student-ai-badge"><FaLightbulb />{t("Live support")}</span>
      </div>
      <div className="student-ai-grid">
        <div className="student-ai-grid-main">
          <AIPrediction student={student} />
        </div>
        <div className="student-ai-grid-side">
          <RiskStatus />

          <section className="student-dashboard-section" id="recommendations" aria-labelledby="recommendations-title">
            <div className="student-section-heading">
              <span className="student-section-kicker">{t("Personalized guidance")}</span>
              <h2 id="recommendations-title">{t("Recommendations")}</h2>
            </div>
            {recommendations.length ? (
              <ul className="student-item-list">
                {recommendations.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
              </ul>
            ) : (
              <p className="student-empty-state">{t("No recommendations available yet.")}</p>
            )}
          </section>
        </div>
      </div>
    </section>
  );
};

const StudentDashboard = () => {
  const { t } = usePortalLanguage();
  const localizedValue = (value, fallback = t("Not available yet")) => displayValue(value, fallback);
  const navigate = useNavigate();
  const location = useLocation();
  const [student, setStudent] = useState(null);
  const [notificationCount, setNotificationCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [isSidebarOpen, setIsSidebarOpen] = useState(() => window.innerWidth > 960);
  const [photoFailed, setPhotoFailed] = useState(false);

  useEffect(() => {
    // Router links update the hash without native anchor scrolling. Wait for the
    // authenticated dashboard sections to mount before resolving deep links.
    if (loading || !student || !location.hash) return;
    document.getElementById(location.hash.slice(1))?.scrollIntoView?.({ block: "start" });
  }, [location.hash, location.key, loading, student]);

  useEffect(() => {
    const storedStudent = getStoredStudent();
    if (!storedStudent?.email) { navigate("/login", { replace: true }); return; }

    const fetchStudent = async () => {
      try {
        // fetch student data
        const response = await axios.get(`${API_BASE}/student/me`, { withCredentials: true });
        const currentStudent = response.data.student;
        if (!currentStudent || currentStudent.role === "admin") { localStorage.removeItem("studentUser"); navigate("/login", { replace: true }); return; }
        setStudent(currentStudent);
        localStorage.setItem("studentUser", JSON.stringify(Object.fromEntries(["_id", "name", "email", "studentId", "phoneNumber", "program", "academicYear", "department", "role"].map((key) => [key, currentStudent[key]]))));
      } catch (fetchError) {
        setStudent(null);
        if (fetchError.response?.status === 401) { localStorage.removeItem("studentUser"); navigate("/login", { replace: true }); }
        setError(fetchError.response?.data?.message || "Unable to load your student record.");
      } finally { setLoading(false); }
    };
    fetchStudent();
  }, [navigate]);

  useEffect(() => {
    const closeOnEscape = (event) => event.key === "Escape" && setIsSidebarOpen(false);
    document.addEventListener("keydown", closeOnEscape);
    return () => document.removeEventListener("keydown", closeOnEscape);
  }, []);

  useEffect(() => {
    const syncSidebarToViewport = () => setIsSidebarOpen(window.innerWidth > 960);
    window.addEventListener("resize", syncSidebarToViewport);
    return () => window.removeEventListener("resize", syncSidebarToViewport);
  }, []);

  const handleProfileUpdate = async (profileData) => {
    const currentStudent = getStoredStudent();
    if (!currentStudent?.email) {
      throw new Error("Student account is not available");
    }

    const response = await axios.put(`${API_BASE}/student/profile`, {
      phoneNumber: profileData.phoneNumber,
    }, {
      withCredentials: true,
    });

    const updatedStudent = {
      ...currentStudent,
      ...response.data.user,
      email: currentStudent.email,
      _id: currentStudent._id,
    };

    setStudent((previous) => ({ ...previous, ...updatedStudent }));
    localStorage.setItem("studentUser", JSON.stringify(updatedStudent));
    return response.data;
  };

  useEffect(() => {
    const fetchNotificationCount = async () => {
      const currentStudent = getStoredStudent();
      if (!currentStudent?.email) return;

      try {
        const response = await axios.get(`${API_BASE}/student/notifications`, {
          params: { email: currentStudent.email },
          withCredentials: true,
        });
        const unreadCount = Array.isArray(response.data?.notifications)
          ? response.data.notifications.filter((item) => !item.isRead).length
          : 0;
        setNotificationCount(unreadCount);
      } catch {
        setNotificationCount(0);
      }
    };

    if (student?.email) {
      fetchNotificationCount();
    }
  }, [student?.email]);
// logout sent to server 
  const handleLogout = async () => {
    try { await axios.post(`${API_BASE}/student/auth/logout`, {}, { withCredentials: true }); }
    catch { setError("Unable to end your server session. Please try again."); return; }
    localStorage.removeItem("studentUser"); navigate("/login");
  };

  return (
    <main className={`student-dashboard-page ${isSidebarOpen ? "sidebar-open" : ""}`} id="dashboard">
      <StudentSidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} onLogout={handleLogout} />
      <nav className="student-dashboard-navbar">
        <div className="student-navbar-start">
          <button type="button" className="student-menu-button" onClick={() => setIsSidebarOpen((isOpen) => !isOpen)} aria-label={t("Toggle student portal menu")} aria-expanded={isSidebarOpen}><FaBars /></button>
          <button type="button" className="student-brand-button" onClick={() => navigate("/student/dashboard")} aria-label={t("Go to student dashboard")}><BrandLogo variant="full" size="nav" /></button>
        </div>
        <div className="student-navbar-account">
          <ThemeToggle iconOnly className="student-header-theme" />
          <LanguageToggle compact className="student-header-language" />
          <Link to="/notifications" className="student-notification-button" aria-label={t("View notifications")}>
            <FaBell />
            {notificationCount > 0 && <span className="student-notification-count">{notificationCount}</span>}
          </Link>
          <div className="student-account-avatar">{(student?.name || "S").charAt(0).toUpperCase()}</div>
          <div className="student-account-copy"><strong><bdi>{student?.name || t("Student")}</bdi></strong><span>{t("Student")}</span></div>
        </div>
      </nav>

      <div className="student-dashboard-content">
        <header className="student-welcome-section">
          <div className="student-welcome-visual" aria-label={t("UTAS Muscat campus banner")}>
            {campusImageUrl && !photoFailed ? (
              <img src={campusImageUrl} alt={t("UTAS Muscat campus")} onError={() => setPhotoFailed(true)} />
            ) : (
              <div className="student-campus-banner-note">
                <span>{t("UTAS Muscat campus photo")}</span>
              </div>
            )}
          </div>

          <div className="student-welcome-copy">
            <span className="student-dashboard-badge"><FaUserGraduate />{t("Student Portal")}</span>
            <h1>{t("Welcome back,")} <bdi className="student-welcome-name">{student?.name || t("Student")}</bdi></h1>
            <p>{t("Personalized AI-powered academic support for your next success milestone.")}</p>
            <div className="student-welcome-actions">
              <Link to="/student/dashboard#academic-support" className="student-welcome-button primary"><FaBookReader />{t("Academic Support")}</Link>
              <Link to="/chatbot" className="student-welcome-button secondary"><FaRobot />{t("AI Guidance")}</Link>
              <Link to="/chatbot#suggested-questions" className="student-welcome-button secondary">{t("Suggested questions")}</Link>
            </div>
          </div>

          {student && <StudentProfileSummary student={student} displayValue={localizedValue} onProfileUpdate={handleProfileUpdate} />}
        </header>

        {error && <p className="student-message error" role="alert">{t(error)}</p>}

        {loading ? (
          <p className="student-message">{t("Loading your dashboard...")}</p>
        ) : student ? (
          <>
            { // Component --> Organization
            student.provenance && <p className="student-message" role="status">{t(student.provenance.label)}</p>}
            <OverviewCards student={student} displayValue={localizedValue} />
            <AcademicOverview student={student} displayValue={localizedValue} />
            <StudentAcademicSupport student={student} />
            <AcademicJourneyMap student={student} />
            <AIIntelligenceHub student={student} displayValue={localizedValue} />
            <ProgressSummary student={student} displayValue={localizedValue} />
            <StudentAlerts alerts={student.alerts} />
            <QuickActions />
          </>
        ) : !error && <p className="student-message">{t("Student profile not available.")}</p>}
      </div>
    </main>
  );
};

export default StudentDashboard;
