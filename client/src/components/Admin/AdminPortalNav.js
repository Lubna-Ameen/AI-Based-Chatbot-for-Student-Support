import { useEffect, useState } from "react";
import {
  FaBars,
  FaBell,
  FaBookOpen,
  FaChartLine,
  FaChevronLeft,
  FaChevronRight,
  FaClipboardList,
  FaFileAlt,
  FaHeadset,
  FaHome,
  FaSignOutAlt,
  FaTimes,
  FaUserCircle,
  FaUserGraduate,
} from "react-icons/fa";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import BrandLogo from "../BrandLogo";
import ThemeToggle from "../ThemeToggle";
import LanguageToggle from "../../language/LanguageToggle";
import { usePortalLanguage } from "../../language/LanguageContext";
import { get, post, put } from "./adminApi";
import "./AdminPortal.css";

const ADMIN_SECTIONS = [
  { label: "Overview", path: "/admin/dashboard", icon: FaHome },
  { label: "Students", path: "/admin/students", icon: FaUserGraduate },
  { label: "Academic Records", path: "/admin/academic-records", icon: FaBookOpen },
  { label: "Profile", path: "/admin/profile", icon: FaUserCircle },
  { label: "Reports", path: "/admin/reports", icon: FaFileAlt },
  { label: "Risk Monitoring", path: "/admin/risk-monitoring", icon: FaChartLine },
  { label: "Support Requests", path: "/admin/support-requests", icon: FaHeadset },
  { label: "Change Password", path: "/admin/change-password", icon: FaClipboardList },
];
const arabicSections = {
  Overview: "نظرة عامة", Students: "الطلاب", "Academic Records": "السجلات الأكاديمية",
  Profile: "الملف الشخصي", Reports: "التقارير", "Risk Monitoring": "متابعة التعثر",
  "Support Requests": "طلبات الدعم", "Change Password": "تغيير كلمة المرور",
  "Admin Portal": "بوابة المسؤول",
};

const AdminPortalNav = ({ collapsed = false, onCollapsedChange = () => {} }) => {
  const { t } = usePortalLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [supportInbox, setSupportInbox] = useState(null);
  const [inboxError, setInboxError] = useState(false);
  const pageTitle =
    ADMIN_SECTIONS.find((section) => section.path === location.pathname)?.label || "Admin Portal";
  const displayName = profile?.displayName || profile?.email || (profileError ? "Profile unavailable" : "Administrator");
  const initials = displayName.charAt(0).toUpperCase();

  useEffect(() => {
    let active = true;
    get("/auth/me")
      .then((response) => {
        if (active) {
          setProfile(response.data.admin);
          setProfileError("");
        }
      })
      .catch((error) => {
        if (active) {
          setProfile(null);
          setProfileError(error.response?.data?.message || "Unable to load Admin profile.");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    setMobileOpen(false);
    setNotificationsOpen(false);
  }, [location.key]);

  useEffect(() => {
    let active = true;
    let pending = false;
    const refresh = async () => {
      if (pending) return;
      pending = true;
      try {
        const { data } = await get("/support-notifications");
        if (!Array.isArray(data?.notifications) || !Number.isInteger(data.unreadCount)) {
          throw new Error("Invalid notification response");
        }
        if (active) {
          setSupportInbox(data);
          setInboxError(false);
        }
      } catch {
        if (active) setInboxError(true);
      } finally {
        pending = false;
      }
    };
    refresh();
    window.addEventListener("focus", refresh);
    const timer = window.setInterval(refresh, 10000);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      window.clearInterval(timer);
    };
  }, [location.key, notificationsOpen]);

  const openSupportRequest = async (id) => {
    try {
      await put(`/support-notifications/${id}/read`, {});
    } finally {
      navigate(`/admin/support-requests?request=${encodeURIComponent(id)}`);
    }
  };

  const logout = async () => {
    try {
      setLogoutError("");
      await post("/auth/logout", {}, { csrf: true });
      navigate("/admin/login", { replace: true });
    } catch (error) {
      setLogoutError(error.response?.data?.message || "Unable to end the Admin session. Please try again.");
    }
  };

  return (
    <>
      <aside
        className={`admin-sidebar${collapsed ? " is-collapsed" : ""}${mobileOpen ? " is-mobile-open" : ""}`}
        aria-label={t("Admin navigation")}
      >
        <div className="admin-sidebar-brand">
          <button
            type="button"
            className="admin-sidebar-logo"
            onClick={() => navigate("/admin/dashboard")}
            aria-label={t("Go to Admin overview")}
          >
            <BrandLogo variant="full" size="nav" />
          </button>
          <button
            type="button"
            className="admin-sidebar-collapse"
            onClick={() => onCollapsedChange(!collapsed)}
            aria-label={collapsed ? t("Expand sidebar") : t("Collapse sidebar")}
            title={collapsed ? t("Expand sidebar") : t("Collapse sidebar")}
          >
            {collapsed ? <FaChevronRight /> : <FaChevronLeft />}
          </button>
          <button
            type="button"
            className="admin-sidebar-close"
            onClick={() => setMobileOpen(false)}
            aria-label={t("Close navigation menu")}
          >
            <FaTimes />
          </button>
        </div>

        <div className="admin-sidebar-label">{t("ADMINISTRATION", "الإدارة")}</div>
        <nav className="admin-sidebar-links">
          {ADMIN_SECTIONS.map(({ label, path, icon: Icon }) => (
            <NavLink
              key={path}
              to={path}
              end
              title={collapsed ? t(label, arabicSections[label]) : undefined}
              className={({ isActive }) => `admin-sidebar-link${isActive ? " is-active" : ""}`}
            >
              <Icon aria-hidden="true" />
              <span>{t(label, arabicSections[label])}</span>
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          className="admin-sidebar-link admin-sidebar-logout"
          onClick={logout}
          title={collapsed ? t("Logout", "تسجيل الخروج") : undefined}
        >
          <FaSignOutAlt aria-hidden="true" />
          <span>{t("Logout", "تسجيل الخروج")}</span>
        </button>
      </aside>

      {mobileOpen && (
        <button
          className="admin-sidebar-backdrop"
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label={t("Dismiss navigation menu backdrop")}
        />
      )}

      <header className="admin-topbar">
        <button
          type="button"
          className="admin-mobile-menu"
          aria-label={t("Open navigation menu")}
          aria-expanded={mobileOpen}
          onClick={() => setMobileOpen(true)}
        >
          <FaBars />
        </button>
        <div className="admin-topbar-heading">
          <span>{t("Admin Portal", "بوابة المسؤول")}</span>
          <h1>{t(pageTitle, arabicSections[pageTitle])}</h1>
        </div>
        <div className="admin-topbar-actions">
          <div className="admin-inbox" onKeyDown={(event) => {
            if (event.key === "Escape" && notificationsOpen) {
              setNotificationsOpen(false);
              event.currentTarget.querySelector(".admin-notifications-button")?.focus();
            }
          }}>
          <button
            type="button"
            className="admin-notifications-button"
            aria-label={t("Notifications", "الإشعارات")}
            aria-describedby={supportInbox || inboxError ? "admin-support-inbox-status" : undefined}
            aria-expanded={notificationsOpen}
            aria-controls="admin-support-inbox"
            onClick={() => setNotificationsOpen((open) => !open)}
          >
            <FaBell aria-hidden="true" />
            {supportInbox?.unreadCount > 0 && (
              <span className="admin-notification-count" aria-hidden="true">{supportInbox.unreadCount}</span>
            )}
          </button>
          {(supportInbox || inboxError) && <span id="admin-support-inbox-status" className="admin-inbox-screenreader">
            {inboxError ? t("Notifications could not be refreshed.", "تعذّر تحديث الإشعارات.")
              : t(`${supportInbox.unreadCount} unread support notifications`, `${supportInbox.unreadCount} إشعارات دعم غير مقروءة`)}
          </span>}
          {notificationsOpen && (
            <section className="admin-inbox-panel" id="admin-support-inbox" aria-label={t("Support notifications", "إشعارات الدعم")}>
              <strong>{t("Unread support requests", "طلبات الدعم غير المقروءة")}</strong>
              {inboxError && <p role="status">{t("Unable to load support notifications.", "تعذّر تحميل إشعارات الدعم.")}</p>}
              {!supportInbox && !inboxError && <p role="status">{t("Loading notifications…", "جارٍ تحميل الإشعارات…")}</p>}
              {supportInbox?.notifications?.length === 0 && !inboxError && <p>{t("No unread support notifications.", "لا توجد إشعارات دعم غير مقروءة.")}</p>}
              <ul>
                {supportInbox?.notifications?.map((entry) => (
                  <li key={entry._id}>
                    <button type="button" onClick={() => {
                      openSupportRequest(entry._id).catch(() => {});
                    }}>
                      <strong dir="auto">{entry.studentName || t("Student", "الطالب")}</strong>
                      <span dir="auto">{entry.subject || t(entry.category)}</span>
                      {entry.subject && <small>{t(entry.category)}</small>}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
          </div>
          <ThemeToggle />
          <LanguageToggle className="admin-secondary-button" />
          <button type="button" className="admin-topbar-logout" onClick={logout}>
            <FaSignOutAlt aria-hidden="true" />
            <span>{t("Logout", "تسجيل الخروج")}</span>
          </button>
          <span className="admin-topbar-divider" aria-hidden="true" />
          <button
            type="button"
            className="admin-topbar-profile"
            onClick={() => navigate("/admin/profile")}
            aria-label={`Admin profile: ${displayName}`}
          >
            <span className="admin-avatar">{initials}</span>
            <span className="admin-topbar-profile-copy">
              <strong>{displayName}</strong>
              <small>{profileError ? t("Could not load account") : profile?.title || "Administrator"}</small>
            </span>
          </button>
        </div>
      </header>
      {logoutError && (
        <div className="admin-logout-error" role="alert">
          {t(logoutError)}
        </div>
      )}
    </>
  );
};

export default AdminPortalNav;
