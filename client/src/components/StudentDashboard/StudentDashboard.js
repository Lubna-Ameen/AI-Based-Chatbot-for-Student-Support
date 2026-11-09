import axios from "axios";
import { useEffect, useMemo, useState } from "react";
import { FaBars, FaBell, FaBookReader, FaCheckCircle, FaCompass, FaLightbulb, FaMapMarkedAlt, FaRobot, FaShieldAlt, FaSignOutAlt, FaUserGraduate } from "react-icons/fa";
import { Link, useLocation, useNavigate } from "react-router-dom";
import BrandLogo from "../BrandLogo";
import ThemeToggle from "../ThemeToggle";
import AcademicOverview from "./AcademicOverview";
import OverviewCards from "./OverviewCards";
import ProgressSummary from "./ProgressSummary";
import QuickActions from "./QuickActions";
import StudentAlerts from "./StudentAlerts";
import StudentAcademicSupport from "./StudentAcademicSupport";
import StudentProfileSummary from "./StudentProfileSummary";
import StudentSidebar from "./StudentSidebar";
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
    ? `This milestone is complete. Continue following the verified study plan and progression requirements for the next stage.`
    : selectedStage?.status === "current"
      ? verifiedStatus
        ? `Your current milestone is ${selectedStage.label}. Continue by fulfilling the prerequisites below and keeping your academic record up to date.`
        : `Your academic record lists ${selectedStage.label} as your current level, but the record is not verified. Confirm the stage and its requirements with the academic office.`
      : selectedStage?.status === "upcoming"
        ? `The next milestone is ${selectedStage.label}. Work toward the requirements below to progress to the next stage in your study plan.`
        : "The academic level is unavailable or unverified. No stage is assumed complete; confirm the academic record and progression requirements with the academic office.";

  return (
    <section className="student-dashboard-section student-journey-section" id="academic-journey" aria-labelledby="academic-journey-title">
      <div className="student-section-heading split">
        <div>
          <span className="student-section-kicker">Academic journey</span>
          <h2 id="academic-journey-title">Academic Journey Map</h2>
        </div>
      </div>

      <div className="student-journey-layout">
        <div className="student-journey-timeline" aria-label="Academic progression">
          {stages.map((stage, index) => (
            <button
              key={stage.id}
              type="button"
              className={`student-journey-step ${stage.status} ${selectedStageId === stage.id ? "is-selected" : ""}`}
              onClick={() => setSelectedStageId(stage.id)}
              aria-label={`View milestone ${stage.label}`} 
            >
              <div className="student-journey-node">
                {stage.status === "completed" ? <FaCheckCircle /> : <FaMapMarkedAlt />}
              </div>
              <div className="student-journey-copy">
                <span>Milestone {index + 1}</span>
                <strong>{stage.label}</strong>
                <small>{stage.detail}</small>
              </div>
              <span className={`student-journey-status-badge ${stage.status}`}>
                {stage.status === "completed" ? "Completed" : stage.status === "current" ? "Current" : stage.status === "upcoming" ? "Upcoming" : "Not Verified"}
              </span>
            </button>
          ))}
        </div>

        {selectedStage ? <div className="student-journey-panel">
          <div className="student-journey-panel-header">
            <span className="student-section-kicker">Selected milestone</span>
            <h3>{selectedStage.label}</h3>
          </div>

          <div className="student-journey-status-row">
            <span className={`student-journey-status-pill ${selectedStage.status}`}>
              {selectedStage.status === "completed" ? "Completed" : selectedStage.status === "current" ? "Current" : selectedStage.status === "upcoming" ? "Upcoming" : "Not Verified"}
            </span>
          </div>

          <p className="student-journey-summary">{selectedStage.summary}</p>

          <dl className="student-journey-detail-list">
            <div>
              <dt>Academic level</dt>
              <dd>{currentAcademicLevel}</dd>
            </div>
            <div>
              <dt>Verification Status</dt>
              <dd>{verifiedStatus ? "Verified" : "Not Verified"}</dd>
            </div>
            <div>
              <dt>Data Source</dt>
              <dd>{getAcademicDataSource(student)}</dd>
            </div>
            <div>
              <dt>Completed credits</dt>
              <dd>{verifiedStatus && completedCredits > 0 ? completedCredits : "Not Verified"}</dd>
            </div>
            <div>
              <dt>Credits remaining</dt>
              <dd>{verifiedStatus && remainingCredits !== null ? remainingCredits : "Not Verified"}</dd>
            </div>
            <div>
              <dt>Study plan</dt>
              <dd>{student?.program || "Not available yet"}</dd>
            </div>
            {hasReliableProgress && (
              <div>
                <dt>Progress</dt>
                <dd>{`${progressValue}%`}</dd>
              </div>
            )}
          </dl>

          <div className="student-journey-next-step">
            <h4>What&apos;s My Next Step?</h4>
            <p>{nextStepText}</p>
            <ul>
              {selectedStage.requirements.map((requirement) => (
                <li key={`${selectedStage.id}-${requirement}`}>{requirement}</li>
              ))}
            </ul>
          </div>
        </div> : <div className="student-journey-panel">
          <div className="student-journey-panel-header">
            <span className="student-section-kicker">Academic journey</span>
            <h3>Academic Level Unavailable</h3>
          </div>
          <div className="student-journey-status-row">
            <span className="student-journey-status-pill not-verified">Not Verified</span>
          </div>
          <p className="student-journey-summary">The authenticated student record does not contain a recognized academic level. No current stage is assumed. Select a stage to review its general requirements, or contact the academic office to confirm your record.</p>
          <dl className="student-journey-detail-list">
            <div><dt>Verification Status</dt><dd>Not Verified</dd></div>
            <div><dt>Data Source</dt><dd>{getAcademicDataSource(student)}</dd></div>
          </dl>
        </div>}
      </div>
    </section>
  );
};

const AIIntelligenceHub = ({ student }) => {
  const hasPrediction = student?.aiPrediction !== null && student?.aiPrediction !== undefined && String(student.aiPrediction).trim();
  const hasRisk = student?.riskStatus !== null && student?.riskStatus !== undefined && String(student.riskStatus).trim();
  const recommendations = Array.isArray(student?.recommendations) ? student.recommendations.filter(Boolean) : [];

  return (
    <section className="student-dashboard-section student-ai-hub" aria-labelledby="ai-hub-title">
      <div className="student-section-heading split">
        <div>
          <span className="student-section-kicker">AI intelligence hub</span>
          <h2 id="ai-hub-title">AI Intelligence Hub</h2>
        </div>
        <span className="student-ai-badge"><FaLightbulb />Live support</span>
      </div>
      <div className="student-ai-grid">
        <div className="student-ai-grid-main">
          <article className="student-dashboard-section student-insight-card" id="ai-prediction" aria-labelledby="ai-prediction-title">
            <span className="student-card-icon"><FaRobot /></span>
            <div>
              <span className="student-section-kicker">Future ML insight</span>
              <h2 id="ai-prediction-title">AI Prediction</h2>
              {hasPrediction ? (
                <>
                  <strong className="student-insight-value">{student.aiPrediction}</strong>
                  {student?.riskProbability !== undefined && student?.riskProbability !== null && <p>Risk probability: {student.riskProbability}</p>}
                  {Array.isArray(student?.importantFactors) && student.importantFactors.length > 0 && (
                    <ul>{student.importantFactors.map((factor) => <li key={factor}>{factor}</li>)}</ul>
                  )}
                </>
              ) : (
                <p>{student?.predictionStatus || "Unavailable ? no trained prediction model is configured."}</p>
              )}
            </div>
          </article>
        </div>
        <div className="student-ai-grid-side">
          <article className="student-dashboard-section student-insight-card" id="risk-status" aria-labelledby="risk-status-title">
            <span className="student-card-icon"><FaShieldAlt /></span>
            <div>
              <span className="student-section-kicker">Academic support</span>
              <h2 id="risk-status-title">Risk Status</h2>
              {hasRisk ? (
                <>
                  <strong className="student-insight-value">{student.riskStatus}</strong>
                  {student?.riskReason && <p>{student.riskReason}</p>}
                </>
              ) : (
                <p>No risk prediction available yet.</p>
              )}
            </div>
          </article>

          <section className="student-dashboard-section" id="recommendations" aria-labelledby="recommendations-title">
            <div className="student-section-heading">
              <span className="student-section-kicker">Personalized guidance</span>
              <h2 id="recommendations-title">Recommendations</h2>
            </div>
            {recommendations.length ? (
              <ul className="student-item-list">
                {recommendations.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}
              </ul>
            ) : (
              <p className="student-empty-state">No recommendations available yet.</p>
            )}
          </section>
        </div>
      </div>
    </section>
  );
};

const StudentDashboard = () => {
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
          <button type="button" className="student-menu-button" onClick={() => setIsSidebarOpen((isOpen) => !isOpen)} aria-label="Toggle student portal menu" aria-expanded={isSidebarOpen}><FaBars /></button>
          <button type="button" className="student-brand-button" onClick={() => navigate("/student/dashboard")} aria-label="Go to student dashboard"><BrandLogo variant="full" size="nav" /></button>
        </div>
        <div className="student-navbar-account">
          <ThemeToggle />
          <Link to="/notifications" className="student-notification-button" aria-label="View notifications">
            <FaBell />
            {notificationCount > 0 && <span className="student-notification-count">{notificationCount}</span>}
          </Link>
          <div className="student-account-avatar">{(student?.name || "S").charAt(0).toUpperCase()}</div>
          <div className="student-account-copy"><strong>{student?.name || "Student"}</strong><span>Student</span></div>
          <button type="button" className="student-logout-button" onClick={handleLogout}><FaSignOutAlt />Logout</button>
        </div>
      </nav>

      <div className="student-dashboard-content">
        <header className="student-welcome-section">
          <div className="student-welcome-visual" aria-label="UTAS Muscat campus banner">
            {campusImageUrl && !photoFailed ? (
              <img src={campusImageUrl} alt="UTAS Muscat campus" onError={() => setPhotoFailed(true)} />
            ) : (
              <div className="student-campus-banner-note">
                <span>UTAS Muscat campus photo</span>
              </div>
            )}
          </div>

          <div className="student-welcome-copy">
            <span className="student-dashboard-badge"><FaUserGraduate />Student Portal</span>
            <h1>Welcome back, {student?.name || "Student"}</h1>
            <p>Personalized AI-powered academic support for your next success milestone.</p>
            <div className="student-welcome-actions">
              <Link to="/student/dashboard#academic-support" className="student-welcome-button primary"><FaBookReader />Academic Support</Link>
              <Link to="/chatbot" className="student-welcome-button secondary"><FaRobot />AI Guidance</Link>
            </div>
          </div>

          {student && <StudentProfileSummary student={student} displayValue={displayValue} onProfileUpdate={handleProfileUpdate} />}
        </header>

        {error && <p className="student-message error" role="alert">{error}</p>}

        {loading ? (
          <p className="student-message">Loading your dashboard...</p>
        ) : student ? (
          <>
            {student.provenance && <p className="student-message" role="status">{student.provenance.label}</p>}
            <OverviewCards student={student} displayValue={displayValue} />
            <AcademicOverview student={student} displayValue={displayValue} />
            <StudentAcademicSupport student={student} />
            <AcademicJourneyMap student={student} />
            <AIIntelligenceHub student={student} displayValue={displayValue} />
            <ProgressSummary student={student} displayValue={displayValue} />
            <StudentAlerts alerts={student.alerts} />
            <QuickActions />
          </>
        ) : !error && <p className="student-message">Student profile not available.</p>}
      </div>
    </main>
  );
};

export default StudentDashboard;
