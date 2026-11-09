import { useEffect, useState } from "react";
import { FaClipboardList, FaSyncAlt } from "react-icons/fa";
import { get, put } from "./adminApi";

const statusOptions = ["New", "In Progress", "Waiting for Student", "Resolved"];

const AdminSupportRequests = () => {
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
          <p className="admin-eyebrow">STUDENT SUPPORT</p>
          <h2>Academic Support Requests</h2>
        </div>
        <button type="button" className="admin-primary-button admin-support-refresh" onClick={fetchRequests}>
          <FaSyncAlt /> Refresh
        </button>
      </div>

      {error && <p className="admin-auth-error" role="alert">{error}</p>}

      {loading ? (
        <div className="admin-support-loading" role="status">Loading support requests...</div>
      ) : requests.length === 0 ? (
        <div className="admin-support-empty">
          <FaClipboardList aria-hidden="true" />
          <div>No academic support requests have been submitted yet.</div>
        </div>
      ) : (
        <div className="admin-support-request-list">
          {requests.map((request) => (
            <article className="admin-support-request-card" key={request._id}>
              <div className="admin-support-request-head">
                <div>
                  <p className="admin-support-category">{request.category}</p>
                  <h3>{request.subject}</h3>
                </div>
                <div className="admin-support-status-control">
                  <label htmlFor={`support-status-${request._id}`}>Status</label>
                  <select
                    id={`support-status-${request._id}`}
                    value={request.status || "New"}
                    onChange={(event) => handleStatusChange(request._id, event.target.value)}
                    disabled={updatingId === request._id}
                  >
                    {statusOptions.map((status) => (
                      <option key={status} value={status}>{status}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="admin-support-details">
                <div><strong>Student:</strong> {request.studentName || request.studentEmail}</div>
                <div><strong>Email:</strong> {request.studentEmail}</div>
                <div><strong>Student ID:</strong> {request.studentId || "Unavailable"}</div>
                <div><strong>Priority:</strong> {request.priority || "Medium"}</div>
                <div><strong>Preferred contact:</strong> {request.preferredContact || "Email"}</div>
                <div><strong>Submitted:</strong> {new Date(request.createdAt).toLocaleString()}</div>
                <div className="admin-support-message">
                  <strong>Message:</strong>
                  <p>{request.message}</p>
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
