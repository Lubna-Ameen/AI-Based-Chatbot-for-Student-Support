import { usePortalLanguage } from "../../language/LanguageContext";
import { useEffect, useState } from "react";
import { FaClipboardList, FaSyncAlt } from "react-icons/fa";
import { Link, useSearchParams } from "react-router-dom";
import { get, put } from "./adminApi";

const statusOptions = ["New", "In Progress", "Waiting for Student", "Resolved"];

const AdminSupportRequests = () => {
  const { t } = usePortalLanguage();
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [updatingId, setUpdatingId] = useState("");
  const [replies, setReplies] = useState({});
  const [searchParams] = useSearchParams();
  const selectedId = searchParams.get("request");
  const visibleRequests = selectedId ? requests.filter((request) => request._id === selectedId) : requests;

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

  const saveUpdate = async (requestId, nextStatus, studentReply) => {
    if (!requestId || !nextStatus) return;

    try {
      setUpdatingId(requestId);
      setError("");
      const response = await put(`/support-requests/${requestId}/status`, {
        status: nextStatus,
        ...(studentReply ? { studentReply } : {}),
      });
      const updatedRequest = response.data?.request;
      if (updatedRequest) {
        setRequests((current) => current.map((request) => (request._id === requestId ? updatedRequest : request)));
        if (studentReply) setReplies((current) => ({ ...current, [requestId]: "" }));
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
      {selectedId && <Link to="/admin/support-requests">{t("View all support requests", "عرض جميع طلبات الدعم")}</Link>}

      {loading ? (
        <div className="admin-support-loading" role="status">{t("Loading support requests...", "جارٍ تحميل طلبات الدعم…")}</div>
      ) : visibleRequests.length === 0 ? (
        <div className="admin-support-empty">
          <FaClipboardList aria-hidden="true" />
          <div>{selectedId
            ? t("Support request not found.", "لم يتم العثور على طلب الدعم.")
            : t("No academic support requests have been submitted yet.")}</div>
        </div>
      ) : (
        <div className="admin-support-request-list">
          {visibleRequests.map((request) => (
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
                    onChange={(event) => saveUpdate(request._id, event.target.value)}
                    disabled={Boolean(updatingId)}
                  >
                    {statusOptions.map((status) => (
                      <option key={status} value={status}>{t(status)}</option>
                    ))}
                  </select>
                </div>
              </div>
              {request.studentReply && (
                <div className="admin-support-message">
                  <strong>{t("Latest reply to student", "آخر رد للطالب")}</strong>
                  <p dir="auto">{request.studentReply}</p>
                </div>
              )}
              <form className="admin-support-reply" onSubmit={(event) => {
                event.preventDefault();
                const reply = replies[request._id]?.trim();
                if (reply) saveUpdate(request._id, request.status || "New", reply);
              }}>
                <label htmlFor={`support-reply-${request._id}`}>{t("Reply to student", "الرد على الطالب")}</label>
                <textarea id={`support-reply-${request._id}`} dir="auto" rows={3} maxLength={1500}
                  value={replies[request._id] || ""}
                  disabled={Boolean(updatingId)}
                  onChange={(event) => setReplies((current) => ({ ...current, [request._id]: event.target.value }))} />
                <button type="submit" className="admin-primary-button"
                  disabled={Boolean(updatingId) || !replies[request._id]?.trim()}>
                  {t("Send reply", "إرسال الرد")}
                </button>
              </form>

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
