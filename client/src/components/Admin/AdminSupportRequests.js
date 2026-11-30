import { usePortalLanguage } from "../../language/LanguageContext";
import { useEffect, useState } from "react";
import { FaClipboardList, FaSyncAlt } from "react-icons/fa";
import { get, put } from "./adminApi";

const statusOptions = ["New", "In Progress", "Waiting for Student", "Resolved"];

const AdminSupportRequests = () => {
  const { t } = usePortalLanguage();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState("");

  const fetchRequests = async () => {
    try {
      setLoading(true);
      setError("");
      const response = await get("/support-requests");
      setRequests(Array.isArray(response.data?.requests) ? response.data.requests : []);
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to load academic support requests.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchRequests();
  }, []);

  const handleStatusChange = async (requestId, nextStatus) => {
    if (!requestId || !nextStatus) return;

    try {
      setUpdatingId(requestId);
      const response = await put(`/support-requests/${requestId}/status`, { status: nextStatus });
      const updatedRequest = response.data?.request;
      if (updatedRequest) {
        setRequests((current) => current.map((request) => (request._id === requestId ? updatedRequest : request)));
      }
    } catch (requestError) {
      setError(requestError.response?.data?.message || "Unable to update support request status.");
    } finally {
      setUpdatingId("");
    }
  };

  return (
    <section className="admin-support-requests admin-student-management admin-section-card">
      <div className="admin-support-header">
        <div>
          <p className="admin-eyebrow">{t("STUDENT SUPPORT")}</p>
          <h2>{t("Academic Support Requests")}</h2>
        </div>
        <button type="button" className="admin-primary-button admin-support-refresh" onClick={fetchRequests}>
          <FaSyncAlt /> {t("Refresh", "تحديث")}
        </button>
      </div>

      {error && <p className="admin-auth-error" role="alert">{t(error)}</p>}

      {loading ? (
        <div className="admin-support-loading" role="status">{t("Loading support requests...", "جارٍ تحميل طلبات الدعم…")}</div>
      ) : requests.length === 0 ? (
        <div className="admin-support-empty">
          <FaClipboardList aria-hidden="true" />
          <div>{t("No academic support requests have been submitted yet.")}</div>
        </div>
      ) : (
        <div className="admin-support-request-list">
          {requests.map((request) => (
            <article className="admin-support-request-card" key={request._id}>
              <div className="admin-support-request-head">
                <div>
                  <p className="admin-support-category">{t(request.category)}</p>
                  <h3 dir="auto">{request.subject}</h3>
                </div>
                <div className="admin-support-status-control">
                  <label htmlFor={`support-status-${request._id}`}>{t("Status", "الحالة")}</label>
                  <select
                    id={`support-status-${request._id}`}
                    value={request.status || "New"}
                    onChange={(event) => handleStatusChange(request._id, event.target.value)}
                    disabled={updatingId === request._id}
                  >
                    {statusOptions.map((status) => (
                      <option key={status} value={status}>{t(status)}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="admin-support-details">
                <div><strong>{t("Student:")}</strong> {request.studentName || request.studentEmail}</div>
                <div><strong>{t("Email:")}</strong> {request.studentEmail}</div>
                <div><strong>{t("Student ID:")}</strong> {request.studentId || t("Unavailable")}</div>
                <div><strong>{t("Priority:")}</strong> {t(request.priority || "Medium")}</div>
                <div><strong>{t("Preferred contact:")}</strong> {t(request.preferredContact || "Email")}</div>
                <div><strong>{t("Submitted:")}</strong> {new Date(request.createdAt).toLocaleString()}</div>
                <div className="admin-support-message">
                  <strong>{t("Message:")}</strong>
                  <p dir="auto">{request.message}</p>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
};

export default AdminSupportRequests;
