import { useCallback, useEffect, useMemo, useState } from "react";
import axios from "axios";
import { FaArrowLeft, FaBell, FaCheckCircle, FaInbox } from "react-icons/fa";
import { useNavigate } from "react-router-dom";
import Navbar from "./Navbar";
import NotificationPreferences from "./NotificationPreferences";
import { usePortalLanguage } from "../language/LanguageContext";
import "./Style.css";

const API_BASE = process.env.REACT_APP_API_BASE_URL || "http://localhost:3002";
const FILTER_KEY = "studentNotificationView";

const formatNotificationDate = (value) => {
  if (!value) return "Just now";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Just now";
  return new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
};

const Notifications = () => {
  const navigate = useNavigate();
  const { t } = usePortalLanguage();
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState(() => localStorage.getItem(FILTER_KEY) === "unread" ? "unread" : "all");

  const storedStudent = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("studentUser") || "null");
    } catch {
      return null;
    }
  }, []);

  const studentEmail = storedStudent?.email;
  const fetchNotifications = useCallback(async () => {
    if (!studentEmail) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const response = await axios.get(`${API_BASE}/student/notifications`, {
        params: { email: studentEmail },
        withCredentials: true,
      });
      setNotifications(Array.isArray(response.data?.notifications) ? response.data.notifications : []);
      setError("");
    } catch (fetchError) {
      setNotifications([]);
      setError(fetchError.response?.data?.message || "Unable to load your notifications.");
    } finally {
      setLoading(false);
    }
  }, [studentEmail]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const markAsRead = async (notificationId) => {
    if (!storedStudent?.email) return;

    try {
      await axios.patch(`${API_BASE}/student/notifications/${notificationId}/read`, {
        email: storedStudent.email,
      }, {
        withCredentials: true,
      });
      setNotifications((current) => current.map((notification) =>
        notification._id === notificationId ? { ...notification, isRead: true, readAt: new Date().toISOString() } : notification
      ));
    } catch (markError) {
      setError(markError.response?.data?.message || "Unable to mark the notification as read.");
    }
  };

  const unreadCount = notifications.filter((notification) => !notification.isRead).length;
  const visibleNotifications = filter === "unread"
    ? notifications.filter((notification) => !notification.isRead) : notifications;

  return (
    <main className="search-page">
      <Navbar variant="dashboard" />
      <section className="search-dashboard-shell feature-page-shell">
        <button type="button" className="feature-back" onClick={() => navigate("/student/dashboard")}><FaArrowLeft /> {t("Dashboard", "لوحة الطالب")}</button>
        <div className="search-section-heading">
          <h1><FaBell /> {t("Notifications", "الإشعارات")}</h1>
          <span>{unreadCount > 0 ? t(`${unreadCount} unread`, `غير مقروءة: ${unreadCount}`) : t("Student updates", "تحديثات الطالب")}</span>
        </div>

        {error && <p className="message-box error" role="alert">{t(error)}</p>}

        {studentEmail && <NotificationPreferences key={studentEmail} studentEmail={studentEmail} />}

        <label htmlFor="notification-view">{t("Show notifications", "عرض الإشعارات")}</label>{" "}
        <select id="notification-view" value={filter} onChange={(event) => {
          const value = event.target.value;
          setFilter(value);
          localStorage.setItem(FILTER_KEY, value);
        }}>
          <option value="all">{t("All", "الكل")}</option>
          <option value="unread">{t("Unread only", "غير المقروءة فقط")}</option>
        </select>

        {loading ? (
          <p className="message-box info">{t("Loading notifications...")}</p>
        ) : visibleNotifications.length === 0 ? (
          <div className="search-activity-grid">
            <article className="search-activity-card empty-state-card">
              <span><FaInbox /></span>
              <div>
                <h3>{notifications.length ? t("No unread notifications") : t("No notifications yet")}</h3>
                <p>{t("Your academic updates and support request changes will appear here.")}</p>
              </div>
            </article>
          </div>
        ) : (
          <div className="search-activity-grid">
            {visibleNotifications.map((notification) => (
              <article key={notification._id} className={`search-activity-card ${notification.isRead ? "is-read" : "is-unread"}`}>
                <span><FaBell /></span>
                <div>
                  <div className="notification-header-row">
                    <h3>{notification.title || t("Student update")}</h3>
                    {!notification.isRead && <span className="notification-status-dot">{t("Unread")}</span>}
                  </div>
                  <p dir="auto">{notification.message}</p>
                  {notification.subject && <p className="notification-subject">{t("Request:")} {notification.subject}</p>}
                  {notification.status && <p className="notification-status">{t("Status:")} {t(notification.status)}</p>}
                  <div className="notification-meta-row">
                    <small>{formatNotificationDate(notification.createdAt)}</small>
                    {!notification.isRead && (
                      <button type="button" className="portal-action-button" onClick={() => markAsRead(notification._id)}>
                        <FaCheckCircle /> {t("Mark as read")}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
};

export default Notifications;
