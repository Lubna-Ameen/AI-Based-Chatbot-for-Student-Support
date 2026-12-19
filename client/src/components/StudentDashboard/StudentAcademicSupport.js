import { usePortalLanguage } from "../../language/LanguageContext";
import { useEffect, useState } from "react";
import axios from "axios";
import { FaBookOpen, FaClock, FaExclamationTriangle, FaPaperPlane, FaShieldAlt } from "react-icons/fa";
import { useLocation } from "react-router-dom";

const API_BASE = process.env.REACT_APP_API_BASE_URL || "http://localhost:3002";
const supportCategories = [
  "Course Registration",
  "GPA / Academic Performance",
  "Course Prerequisites",
  "Academic Progress / Graduation",
  "Attendance / Absence",
  "General Academic Advice",
  "Other Academic Issues",
];

const StudentAcademicSupport = ({ student }) => {
  const { t } = usePortalLanguage();
  const location = useLocation();
  const [formValues, setFormValues] = useState({
    category: supportCategories[0],
    subject: "",
    priority: "Medium",
    message: "",
  });
  const [transferNotice, setTransferNotice] = useState("");
  const [requests, setRequests] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState({ type: "", text: "" });

  useEffect(() => {
    const transferredIssue = location.state?.supportTransfer;

    if (transferredIssue && student?.email) {
      setTransferNotice("Your issue was transferred from AI Chatbot. Please review the details before submitting.");
      setFormValues((current) => ({
        ...current,
        category: supportCategories.includes(transferredIssue.category) ? transferredIssue.category : "Other Academic Issues",
        subject: transferredIssue.subject || current.subject,
        priority: ["Low", "Medium", "High"].includes(transferredIssue.priority) ? transferredIssue.priority : current.priority,
        message: transferredIssue.description || current.message,
      }));
      window.history.replaceState({}, "", "/student/dashboard#academic-support");
    }

    if (!student?.email) {
      setIsLoading(false);
      return;
    }

    const fetchRequests = async () => {
      try {
        setIsLoading(true);
        const response = await axios.get(`${API_BASE}/student/support-requests`, {
          params: { email: student.email },
          withCredentials: true,
        });
        setRequests(Array.isArray(response.data?.requests) ? response.data.requests : []);
      } catch (error) {
        setRequests([]);
      } finally {
        setIsLoading(false);
      }
    };

    fetchRequests();
  }, [student?.email, location.state]);

  const handleInputChange = (event) => {
    const { name, value } = event.target;
    setFormValues((current) => ({ ...current, [name]: value }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    setStatusMessage({ type: "", text: "" });

    if (!student?.email) {
      setStatusMessage({ type: "error", text: "Student account is not available to submit a request." });
      return;
    }

    const trimmedSubject = formValues.subject.trim();
    const trimmedMessage = formValues.message.trim();

    if (!trimmedSubject || trimmedSubject.length < 3) {
      setStatusMessage({ type: "error", text: "Please add a short subject line." });
      return;
    }

    if (!trimmedMessage || trimmedMessage.length < 15) {
      setStatusMessage({ type: "error", text: "Please include enough detail for the support team to review your request." });
      return;
    }

    try {
      setIsSubmitting(true);
      const response = await axios.post(`${API_BASE}/student/support-requests`, {
        category: formValues.category,
        subject: trimmedSubject,
        preferredContact: "Email",
        priority: formValues.priority,
        message: trimmedMessage,
      }, {
        withCredentials: true,
      });

      setRequests((current) => [response.data.request, ...current]);
      setStatusMessage({ type: "success", text: response.data.message || "Support request submitted successfully." });
      setTransferNotice("");
      setFormValues({
        category: supportCategories[0],
        subject: "",
        priority: "Medium",
        message: "",
      });
    } catch (error) {
      setStatusMessage({
        type: "error",
        text: error.response?.data?.message || "Unable to submit the academic support request.",
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <section className="student-dashboard-section student-support-section" id="academic-support" aria-labelledby="academic-support-title">
      <div className="student-section-heading split">
        <div>
          <span className="student-section-kicker">{t("Academic support")}</span>
          <h2 id="academic-support-title">{t("Support Request Center")}</h2>
        </div>
        <div className="student-support-status-badge"><FaShieldAlt /> {t("Student help desk")}</div>
      </div>

      <div className="student-support-layout">
        {transferNotice && <p className="student-support-transfer-banner">{t(transferNotice)}</p>}
        <form className="student-support-form" onSubmit={handleSubmit}>
          <div className="student-support-grid">
            <div className="student-form-field">
              <label htmlFor="support-category">{t("Support category")}</label>
              <select id="support-category" name="category" value={formValues.category} onChange={handleInputChange}>
                {supportCategories.map((category) => (
                  <option key={category} value={category}>{t(category)}</option>
                ))}
              </select>
            </div>

            <div className="student-form-field">
              <label htmlFor="support-priority">{t("Priority")}</label>
              <select id="support-priority" name="priority" value={formValues.priority} onChange={handleInputChange}>
                <option value="Low">{t("Low")}</option>
                <option value="Medium">{t("Medium")}</option>
                <option value="High">{t("High")}</option>
              </select>
            </div>

            <div className="student-form-field">
              <label htmlFor="support-contact">{t("Contact method")}</label>
              <output id="support-contact">{t("Email")} (<bdi>{student?.email || t("Unavailable")}</bdi>)</output>
            </div>

            <div className="student-form-field full-width">
              <label htmlFor="support-subject">{t("Subject")}</label>
              <input
                id="support-subject"
                name="subject"
                type="text"
                value={formValues.subject}
                onChange={handleInputChange}
                placeholder={t("Brief request summary")}
              />
            </div>

            <div className="student-form-field full-width">
              <label htmlFor="support-message">{t("Request details")}</label>
              <textarea
                id="support-message"
                name="message"
                rows="5"
                value={formValues.message}
                onChange={handleInputChange}
                placeholder={t("Describe the academic issue, your current concern, and any relevant course or semester information.")}
              />
            </div>
          </div>

          {statusMessage.text && (
            <p className={`student-form-message ${statusMessage.type}`}>{t(statusMessage.text)}</p>
          )}

          <div className="student-form-actions">
            <button type="submit" className="student-primary-button" disabled={isSubmitting}>
              <FaPaperPlane /> {isSubmitting ? t("Submitting...") : t("Submit Request")}
            </button>
          </div>
        </form>

        <div className="student-support-history">
          <div className="student-support-history-header">
            <div>
              <span className="student-section-kicker">{t("Recent requests")}</span>
              <h3>{t("My support timeline")}</h3>
            </div>
            <FaBookOpen className="student-support-history-icon" />
          </div>

          {isLoading ? (
            <p className="student-support-empty">{t("Loading your requests...")}</p>
          ) : requests.length === 0 ? (
            <div className="student-support-empty">
              <FaExclamationTriangle />
              <p>{t("No academic support requests have been submitted yet.")}</p>
            </div>
          ) : (
            <div className="student-support-list">
              {requests.map((request) => (
                <article key={request._id || request.id} className="student-support-request">
                  <div className="student-support-request-topline">
                    <span className="student-support-tag">{t(request.category)}</span>
                    <span className={`student-support-status ${String(request.status || "New").toLowerCase().replace(/\s+/g, "-")}`}>
                      {t(request.status || "New")}
                    </span>
                  </div>
                  <strong dir="auto">{request.subject}</strong>
                  <p dir="auto">{request.message}</p>
                  {request.studentReply && (
                    <div className="student-support-reply">
                      <strong>{t("Latest Academic Support reply", "آخر رد من الدعم الأكاديمي")}</strong>
                      <p dir="auto">{request.studentReply}</p>
                    </div>
                  )}
                  <div className="student-support-meta">
                    <span><FaClock /> {new Date(request.createdAt).toLocaleDateString()}</span>
                    <span>{t(request.priority || "Medium")}</span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      </div>
    </section>
  );
};

export default StudentAcademicSupport;
