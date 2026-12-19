import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import axios from "axios";
import Welcome from "./components/Welcome";
import Login from "./components/Login";
import Register from "./components/Register";
import Forgetpass from "./components/Forgetpass";
import Emailver from "./components/Emailver";
import ChangePassword from "./components/ChangePassword";
import AdminAuth from "./components/Admin/AdminAuth";
import AdminForgotPassword from "./components/Admin/AdminForgotPassword";
import AdminPage from "./components/Admin/AdminPage";
import AdminAcademicRecords from "./components/Admin/AdminAcademicRecords";
import Chatbot from "./components/Chatbot";
import MyProgress from "./components/MyProgress";
import StudentDashboard from "./components/StudentDashboard/StudentDashboard";
import { ADMIN_ACCOUNTS } from "./components/Admin/adminAccounts";
import { LanguageProvider } from "./language/LanguageContext";
import { ThemeProvider } from "./theme/ThemeContext";

vi.mock("axios");

const LocationDisplay = () => {
  const location = useLocation();
  return <span data-testid="location">{location.pathname}</span>;
};

const renderWithRouter = (ui, initialEntries = ["/"]) =>
  render(
    <MemoryRouter initialEntries={initialEntries}>
      <Routes>
        <Route path="*" element={ui} />
        <Route path="/admin/login" element={<><AdminAuth /><LocationDisplay /></>} />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  axios.get.mockReset();
  axios.post.mockReset();
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("frontend pages", () => {
  it("renders the Welcome page with navbar and admin portal", () => {
    renderWithRouter(<Welcome />);

    expect(screen.getByText(/smarter student support/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /get started/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /admin portal/i })).toBeInTheDocument();
  });

  it("shows Login validation errors", async () => {
    const { container } = renderWithRouter(<Login />);

    await userEvent.click(container.querySelector(".login-btn"));

    expect(await screen.findByText("Email is required")).toBeInTheDocument();
    expect(screen.getByText("Password is required")).toBeInTheDocument();
    expect(axios.post).not.toHaveBeenCalled();
  });

  it("shows Register validation errors", async () => {
    const { container } = renderWithRouter(<Register />);

    await userEvent.click(container.querySelector(".register-btn"));

    expect(await screen.findByText("Name is required")).toBeInTheDocument();
    expect(screen.getByText("Email is required")).toBeInTheDocument();
    expect(screen.getByText("Student ID is required")).toBeInTheDocument();
    expect(screen.getByText("Program is required")).toBeInTheDocument();
    expect(screen.getByText("Academic year is required")).toBeInTheDocument();
    expect(screen.getByText("Department is required")).toBeInTheDocument();
    expect(screen.getByRole("combobox", { name: "Department" })).toHaveDisplayValue("Select Your Department");
    expect(screen.getByText("Password is required")).toBeInTheDocument();
    expect(screen.getByText("Confirm Password is required")).toBeInTheDocument();
    expect(axios.post).not.toHaveBeenCalled();
  });

  it("validates fixed admin email login and reaches dashboard route", async () => {
    const admin = ADMIN_ACCOUNTS[0];
    renderWithRouter(<><AdminAuth /><LocationDisplay /></>, ["/admin/login"]);

    axios.post
      .mockRejectedValueOnce({
        response: { data: { message: "Invalid Admin email or password" } },
      })
      .mockResolvedValueOnce({
        data: { success: true, csrfToken: "test-csrf-token" },
      });

    await userEvent.type(screen.getByPlaceholderText("admin@example.com"), "not-admin@example.com");
    await userEvent.type(screen.getByPlaceholderText("Enter password"), "whatever");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));

    expect(await screen.findByText("Invalid Admin email or password")).toBeInTheDocument();

    await userEvent.clear(screen.getByPlaceholderText("admin@example.com"));
    await userEvent.clear(screen.getByPlaceholderText("Enter password"));
    await userEvent.type(screen.getByPlaceholderText("admin@example.com"), admin.email.toUpperCase());
    await userEvent.type(screen.getByPlaceholderText("Enter password"), "existing-admin-password");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/admin/dashboard");
    });
    expect(axios.post).toHaveBeenLastCalledWith(
      "http://localhost:3002/admin/auth/login",
      { email: admin.email.toUpperCase(), password: "existing-admin-password" },
      expect.objectContaining({ withCredentials: true })
    );
  });

  it("explains when the Admin login endpoint is unavailable", async () => {
    axios.post.mockRejectedValue({
      response: { status: 404, data: {} },
    });
    renderWithRouter(<AdminAuth />, ["/admin/login"]);

    await userEvent.type(screen.getByPlaceholderText("admin@example.com"), ADMIN_ACCOUNTS[0].email);
    await userEvent.type(screen.getByPlaceholderText("Enter password"), "diagnostic-password");
    await userEvent.click(screen.getByRole("button", { name: /log in/i }));

    expect(await screen.findByText(/admin sign-in endpoint is unavailable/i)).toBeInTheDocument();
  });

  it("renders the academic progress dashboard with real student metrics", async () => {
    localStorage.setItem("studentUser", JSON.stringify({ email: "student@example.com", name: "Student User" }));
    axios.get.mockResolvedValue({
      data: {
        progress: {
          available: true,
          academicJourneyVerified: true,
          academicLevel: "Level 3",
          completedCourses: 16,
          remainingCourses: null,
          completedCredits: 84,
          remainingCredits: null,
          graduationProgress: null,
          provenance: { kind: "academic-record", label: "Verified academic record", officiallyVerified: true },
          milestones: [
            { label: "Advanced Diploma", status: "upcoming" },
            { label: "Diploma", status: "current" },
          ],
          studyPlan: [
            { courseCode: "CS401", courseName: "System Design", creditHours: 3 },
          ],
        },
      },
    });

    renderWithRouter(<MyProgress />);

    expect(await screen.findByText(/My Progress/i)).toBeInTheDocument();
    expect(screen.getByText(/Current Academic Level/i)).toBeInTheDocument();
    expect(screen.getByText("Level 3")).toBeInTheDocument();
    expect(screen.getByText(/Graduation Progress/i)).toBeInTheDocument();
    expect(screen.getByText(/curriculum confirmed for your academic level/i)).toBeInTheDocument();
    expect(screen.getByText("84")).toBeInTheDocument();
    expect(screen.getByText("System Design")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /download academic progress report/i })).not.toBeInTheDocument();
    expect(screen.queryByText(/Learning activity/i)).not.toBeInTheDocument();
  });

  it.each([["light", "en", "ltr"], ["dark", "en", "ltr"], ["light", "ar", "rtl"], ["dark", "ar", "rtl"]])(
    "shows demo provenance, course badges and controls in %s theme and %s",
    async (theme, language, dir) => {
      localStorage.setItem("studentUser", JSON.stringify({ email: "student@example.com" }));
      localStorage.setItem("portalLanguage", language);
      localStorage.setItem("student-support-theme", theme);
      axios.get.mockResolvedValue({ data: { progress: {
        available: true,
        provenance: { kind: "demo", label: "DEMO ? NOT OFFICIALLY VERIFIED", officiallyVerified: false },
        courses: Array.from({ length: 9 }, (_, index) => ({
          courseCode: `CS10${index}`, status: "completed", grade: "A", creditHours: 3,
        })),
      } } });
      const { container } = renderWithRouter(<LanguageProvider><ThemeProvider><MyProgress /></ThemeProvider></LanguageProvider>);
      try {
        expect(await screen.findByText(language === "ar" ? "تجريبي — غير معتمد رسميًا" : "DEMO ? NOT OFFICIALLY VERIFIED"))
          .toHaveClass("progress-provenance", "is-unverified");
        expect(document.documentElement).toHaveAttribute("data-theme", theme);
        expect(document.documentElement).toHaveAttribute("dir", dir);
        expect(container.querySelector(".academic-course-status.is-completed")).toHaveTextContent("A");
        expect(container.querySelector(".academic-course-group:last-child .academic-course-empty")).toHaveTextContent(
          language === "ar" ? "لا توجد مقررات لم تُجتز." : "No failed courses recorded."
        );
        const expand = container.querySelector(".academic-course-expand");
        await userEvent.click(expand);
        expect(expand).toHaveAttribute("aria-expanded", "true");
        expect(screen.getByText("CS108")).toBeInTheDocument();
        await userEvent.click(expand);
        expect(screen.queryByText("CS108")).not.toBeInTheDocument();
      } finally {
        document.documentElement.removeAttribute("data-theme");
        document.documentElement.removeAttribute("dir");
        document.documentElement.removeAttribute("lang");
      }
    }
  );

  it("shows four unverified milestones without inventing progress when academic data is missing", async () => {
    localStorage.setItem("studentUser", JSON.stringify({ email: "student@example.com" }));
    axios.get.mockResolvedValue({ data: { progress: { available: false, academicJourneyVerified: false } } });
    renderWithRouter(<MyProgress />);
    expect(await screen.findByText("Milestone 1: Diploma")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /download academic progress report/i })).not.toBeInTheDocument();
    expect(screen.getByText("Milestone 2: Advanced Diploma")).toBeInTheDocument();
    expect(screen.getByText("Milestone 3: Bachelor")).toBeInTheDocument();
    expect(screen.getByText("Milestone 4: Graduation")).toBeInTheDocument();
    expect(screen.queryByText(/Foundation \/ Entry/)).not.toBeInTheDocument();
    expect(screen.queryByText("Current milestone")).not.toBeInTheDocument();
    expect([...document.querySelectorAll(".progress-milestones small")].every((node) => node.textContent === "Not Verified")).toBe(true);
  });

  it("displays demo course data without verifying academic milestones", async () => {
    localStorage.setItem("studentUser", JSON.stringify({ email: "student@example.com" }));
    axios.get.mockResolvedValue({ data: { progress: {
      available: true, academicJourneyVerified: false, academicLevel: "Diploma", recordedAcademicLevel: "Diploma", academicLevelVerified: false, completedCredits: 3,
      provenance: { kind: "demo", label: "DEMO ? NOT OFFICIALLY VERIFIED" },
      courses: [{ courseCode: "CS101", courseName: "Computing", status: "registered", creditHours: 3, semester: "2026 Fall" }],
    } } });
    renderWithRouter(<MyProgress />);
    expect(await screen.findByText("DEMO ? NOT OFFICIALLY VERIFIED")).toBeInTheDocument();
    expect(screen.getByText("CS101")).toBeInTheDocument();
    expect(screen.getByText("Computing")).toBeInTheDocument();
    expect(screen.getByText("3", { selector: ".academic-course-credits" })).toBeInTheDocument();
    expect(screen.getByText("Milestone 1: Diploma")).toBeInTheDocument();
    expect(screen.queryByText("Current milestone")).not.toBeInTheDocument();
    expect(axios.get).toHaveBeenCalledWith("http://localhost:3002/student/academic-progress", { withCredentials: true });
  });

  it.each([["en", "light", "DEMO — Unverified"], ["ar", "dark", "تجريبي — غير معتمد"]])(
    "shows separate demo graduation metrics in %s and %s", async (language, theme, label) => {
      localStorage.setItem("studentUser", JSON.stringify({ email: "demo@example.test" }));
      localStorage.setItem("portalLanguage", language);
      localStorage.setItem("student-support-theme", theme);
      axios.get.mockResolvedValue({ data: { progress: {
        available: true, currentCgpa: 2.5, academicLevel: "Diploma",
        completedCourses: 20, completedCredits: 60, graduationProgress: null,
        provenance: { kind: "demo", label: "DEMO ? NOT OFFICIALLY VERIFIED", officiallyVerified: false },
        demoGraduationProgress: {
          targetLevel: "Diploma", totalRequiredCredits: 60, remainingCourses: 0, remainingCredits: 0, graduationProgress: 100,
        },
      } } });
      try {
        renderWithRouter(<LanguageProvider><ThemeProvider><MyProgress /></ThemeProvider></LanguageProvider>);
        expect(await screen.findByText(label)).toBeInTheDocument();
        expect(screen.getByText("100%")).toBeInTheDocument();
        expect(screen.getByText("2.50")).toBeInTheDocument();
        expect(screen.getByText(language === "ar" ? "الساعات المتبقية" : "Remaining Credits").closest("article").querySelector("strong")).toHaveTextContent(/^0$/);
        expect(screen.getByText(language === "ar" ? "المقررات المتبقية" : "Remaining Courses").closest("article").querySelector("strong")).toHaveTextContent(/^0$/);
        expect(document.documentElement).toHaveAttribute("dir", language === "ar" ? "rtl" : "ltr");
        expect(document.documentElement).toHaveAttribute("data-theme", theme);
      } finally {
        for (const attribute of ["dir", "lang", "data-theme"]) document.documentElement.removeAttribute(attribute);
      }
    }
  );

  it("shows all Admin sections and supports sidebar collapse and navigation", async () => {
    axios.get.mockResolvedValue({
      data: { admin: { email: "admin@example.com", displayName: "Admin User", title: "Administrator" } },
    });
    renderWithRouter(<><AdminPage><p>Admin content</p></AdminPage><LocationDisplay /></>, ["/admin/dashboard"]);

    const sections = [
      "Overview",
      "Students",
      "Academic Records",
      "Profile",
      "Reports",
      "Risk Monitoring",
      "Change Password",
    ];
    for (const label of sections) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
    expect(screen.getAllByRole("button", { name: "Logout" })).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Notifications" })).toBeEnabled();

    await userEvent.click(screen.getByRole("button", { name: "Open navigation menu" }));
    expect(document.querySelector(".admin-sidebar")).toHaveClass("is-mobile-open");
    await userEvent.click(screen.getByRole("button", { name: "Close navigation menu" }));
    expect(document.querySelector(".admin-sidebar")).not.toHaveClass("is-mobile-open");

    await userEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
    expect(document.querySelector(".admin-portal-shell")).toHaveClass("is-sidebar-collapsed");

    const paths = [
      "/admin/dashboard",
      "/admin/students",
      "/admin/academic-records",
      "/admin/profile",
      "/admin/reports",
      "/admin/risk-monitoring",
      "/admin/change-password",
    ];
    for (let index = 0; index < sections.length; index += 1) {
      await userEvent.click(screen.getByRole("link", { name: sections[index] }));
      await waitFor(() => {
        expect(screen.getByTestId("location")).toHaveTextContent(paths[index]);
      });
    }
  });

  it("opens the selected support request from the Admin notification bell", async () => {
    const id = "600000000000000000000001";
    axios.get.mockImplementation(async (url) => ({ data: url.endsWith("/support-notifications")
      ? { unreadCount: 1, notifications: [{ _id: id, studentName: "Test Student", subject: "GPA guidance", category: "GPA / Academic Performance" }] }
      : url.endsWith("/auth/csrf") ? { csrfToken: "test-csrf" } : { admin: { displayName: "Admin User" } } }));
    axios.put.mockResolvedValue({ data: { success: true } });
    renderWithRouter(<><AdminPage><p>Admin content</p></AdminPage><LocationDisplay /></>, ["/admin/dashboard"]);
    const bell = screen.getByRole("button", { name: "Notifications" });
    await waitFor(() => expect(bell).toHaveAccessibleDescription("1 unread support notifications"));
    await userEvent.click(bell);
    await userEvent.click(await screen.findByRole("button", { name: /Test Student.*GPA guidance/i }));
    await waitFor(() => expect(axios.put).toHaveBeenCalledWith(
      expect.stringContaining(`/admin/support-notifications/${id}/read`), {},
      expect.objectContaining({ withCredentials: true }),
    ));
    await waitFor(() => expect(screen.getByTestId("location")).toHaveTextContent("/admin/support-requests"));
  });

  it("supports tab navigation in the Academic Records page", async () => {
    axios.get
      .mockResolvedValueOnce({
        data: {
          students: [
            {
              _id: "student-1",
              name: "Dana Smith",
              studentId: "S-001",
              email: "dana@student.edu",
              program: "Software Engineering",
              department: "Computer Science",
            },
          ],
        },
      })
      .mockResolvedValueOnce({
        data: {
          student: {
            _id: "student-1",
            name: "Dana Smith",
            studentId: "S-001",
            email: "dana@student.edu",
            program: "Software Engineering",
            department: "Computer Science",
          },
          academicRecord: {
            academicLevel: "Level 3",
            verified: false,
            semesters: [],
            studyPlan: [],
            studyPlanVerified: false,
            academicWarnings: [],
          },
          calculations: { available: false },
        },
      });

    renderWithRouter(<AdminAcademicRecords />, ["/admin/academic-records"]);

    await waitFor(() => {
      expect(screen.getByRole("combobox", { name: /select student/i })).toBeInTheDocument();
    });

    await userEvent.selectOptions(screen.getByRole("combobox", { name: /select student/i }), "student-1");

    await waitFor(() => {
      expect(screen.getByText("Dana Smith")).toBeInTheDocument();
    });

    const coursesTab = screen.getByRole("tab", { name: "Courses & Grades" });
    await userEvent.click(coursesTab);
    expect(coursesTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Semester")).toBeInTheDocument();

    const planTab = screen.getByRole("tab", { name: "Study Plan" });
    await userEvent.click(planTab);
    expect(planTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Course code")).toBeInTheDocument();

    const warningsTab = screen.getByRole("tab", { name: "Academic Warnings" });
    await userEvent.click(warningsTab);
    expect(warningsTab).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Warning code")).toBeInTheDocument();
  });

  it("completes the admin forgot password demo flow", async () => {
    const admin = ADMIN_ACCOUNTS[0];
    renderWithRouter(<><AdminForgotPassword /><LocationDisplay /></>, ["/admin/forgot-password"]);

    axios.post
      .mockResolvedValueOnce({ data: { success: true } })
      .mockResolvedValueOnce({ data: { success: true, resetToken: "server-reset-token" } })
      .mockResolvedValueOnce({ data: { success: true } });

    await userEvent.type(screen.getByPlaceholderText("admin@example.com"), admin.email);
    await userEvent.click(screen.getByRole("button", { name: /send verification code/i }));

    expect(await screen.findByText(/verification code sent to your admin email/i)).toBeInTheDocument();

    await userEvent.type(screen.getByPlaceholderText("Enter verification code"), "123456");
    await userEvent.click(screen.getByRole("button", { name: /verify code/i }));

    await screen.findByPlaceholderText("Create new password");
    await userEvent.type(screen.getByPlaceholderText("Create new password"), "NewAdmin@123");
    await userEvent.type(screen.getByPlaceholderText("Confirm new password"), "NewAdmin@123");
    await userEvent.click(screen.getByRole("button", { name: /reset password/i }));

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/admin/login");
    });
  });

  it("sends a student academic question to the chatbot endpoint and displays the answer", async () => {
    localStorage.setItem("studentUser", JSON.stringify({ _id: "user-123", name: "Test User", email: "test@test.com" }));
    axios.post.mockResolvedValue({
      data: {
        success: true,
        answer: "Your current CGPA is 3.84.",
      },
    });

    renderWithRouter(<Chatbot />, ["/chatbot"]);

    await userEvent.type(screen.getByLabelText("Your question"), "What is my current CGPA?");
    await userEvent.click(screen.getByRole("button", { name: /submit question/i }));

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith(
        "http://localhost:3002/student/chatbot",
        {
          question: "What is my current CGPA?",
          language: "auto",
        },
        expect.objectContaining({ withCredentials: true })
      );
    });

    expect(await screen.findByText("Your current CGPA is 3.84.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /need academic support/i })).toBeInTheDocument();
  });

  it("routes student chatbot escalations to the Academic Support page with the transferred context", async () => {
    localStorage.setItem("studentUser", JSON.stringify({ _id: "user-123", name: "Test User", email: "test@test.com" }));
    axios.post.mockResolvedValue({
      data: {
        success: true,
        answer: "Your current CGPA is 3.84.",
      },
    });

    const SupportTransferReader = () => {
      const location = useLocation();
      return (
        <>
          <span data-testid="location">{location.pathname}</span>
          <span data-testid="support-subject">{location.state?.supportTransfer?.subject || "missing"}</span>
          <span data-testid="support-category">{location.state?.supportTransfer?.category || "missing"}</span>
        </>
      );
    };

    render(
      <MemoryRouter initialEntries={["/chatbot"]}>
        <Routes>
          <Route path="/chatbot" element={<Chatbot />} />
          <Route path="/student/dashboard" element={<SupportTransferReader />} />
        </Routes>
      </MemoryRouter>
    );

    await userEvent.type(screen.getByLabelText("Your question"), "What is my current CGPA?");
    await userEvent.click(screen.getByRole("button", { name: /submit question/i }));
    await screen.findByText("Your current CGPA is 3.84.");

    await userEvent.click(screen.getByRole("button", { name: /need academic support/i }));

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/student/dashboard");
    });
    expect(screen.getByTestId("support-subject")).toHaveTextContent("What is my current CGPA?");
    expect(screen.getByTestId("support-category")).toHaveTextContent("GPA / Academic Performance");
  });

  it.each(["student@gmail.com", "student@example.com", "student@utas.edu.om.evil", "student@sub.utas.edu.om"])("rejects non-UTAS student login email %s", async (email) => {
    const { container } = renderWithRouter(<Login />);
    await userEvent.type(screen.getByPlaceholderText("Enter your email"), email);
    await userEvent.type(screen.getByPlaceholderText("Enter your password"), "test-password");
    await userEvent.click(container.querySelector(".login-btn"));
    expect(await screen.findByText("Use your @utas.edu.om student email address")).toBeInTheDocument();
    expect(axios.post).not.toHaveBeenCalled();
  });

  it("rejects Gmail during student registration", async () => {
    const { container } = renderWithRouter(<Register />);
    await userEvent.type(screen.getByPlaceholderText("Email is required"), "student@gmail.com");
    await userEvent.click(container.querySelector(".register-btn"));
    expect(await screen.findByText("Use your @utas.edu.om student email address")).toBeInTheDocument();
    expect(axios.post).not.toHaveBeenCalled();
  });

  it("redirects to /student/dashboard after successful student login", async () => {
    axios.post.mockResolvedValue({
      data: {
        success: true,
        user: { _id: "user-123", name: "Test User", email: "test@utas.edu.om" },
      },
    });

    const { container } = render(
      <MemoryRouter initialEntries={["/login"]}>
        <Routes>
          <Route path="/login" element={<><Login /><LocationDisplay /></>} />
          <Route path="/student/dashboard" element={<LocationDisplay />} />
          <Route path="*" element={<LocationDisplay />} />
        </Routes>
      </MemoryRouter>
    );

    await userEvent.type(screen.getByPlaceholderText("Enter your email"), "test@utas.edu.om");
    await userEvent.type(screen.getByPlaceholderText("Enter your password"), "password123");
    await userEvent.click(container.querySelector(".login-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/student/dashboard");
    });
  });

  it.each([
    [{ code: "ERR_NETWORK" }, "Cannot connect to the login service."],
    [{ code: "ECONNABORTED" }, "Cannot connect to the login service."],
    [{ response: { status: 503, data: { message: "Database not connected" } } }, "The login service is temporarily unavailable."],
    [{ response: { status: 500, data: {} } }, "The login service is temporarily unavailable."],
  ])("distinguishes student connection/service errors from invalid credentials (%j)", async (error, message) => {
    axios.post.mockRejectedValue(error);
    const { container } = renderWithRouter(<><Login /><LocationDisplay /></>, ["/login"]);
    await userEvent.type(screen.getByPlaceholderText("Enter your email"), "test@utas.edu.om");
    await userEvent.type(screen.getByPlaceholderText("Enter your password"), "test-only-password");
    await userEvent.click(container.querySelector(".login-btn"));
    expect(await screen.findByText((text) => text.startsWith(message))).toBeInTheDocument();
    expect(screen.queryByText("Invalid Password")).not.toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("/login");
    expect(localStorage.getItem("studentUser")).toBeNull();
  });

  it("shows an invalid-password response and stays on student login", async () => {
    axios.post.mockRejectedValue({
      response: { status: 401, data: { success: false, message: "Invalid Password" } },
    });
    const { container } = renderWithRouter(<><Login /><LocationDisplay /></>, ["/login"]);

    await userEvent.type(screen.getByPlaceholderText("Enter your email"), "test@utas.edu.om");
    await userEvent.type(screen.getByPlaceholderText("Enter your password"), "incorrect-test-password");
    await userEvent.click(container.querySelector(".login-btn"));

    expect(await screen.findByText("Invalid Password")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("/login");
    expect(localStorage.getItem("studentUser")).toBeNull();
    expect(axios.post).toHaveBeenCalledWith(
      "http://localhost:3002/login",
      expect.objectContaining({ email: "test@utas.edu.om", password: "incorrect-test-password" }),
      { withCredentials: true }
    );
  });

  it("redirects to /student/dashboard after successful student registration", async () => {
    axios.post.mockResolvedValue({
      data: {
        success: true,
        user: { _id: "user-456", name: "New Student", email: "newstudent@utas.edu.om" },
      },
    });

    const { container } = render(
      <MemoryRouter initialEntries={["/register"]}>
        <Routes>
          <Route path="/register" element={<><Register /><LocationDisplay /></>} />
          <Route path="/student/dashboard" element={<LocationDisplay />} />
          <Route path="*" element={<LocationDisplay />} />
        </Routes>
      </MemoryRouter>
    );

    await userEvent.type(screen.getByPlaceholderText("Name is required"), "New Student");
    await userEvent.type(screen.getByPlaceholderText("Email is required"), "newstudent@utas.edu.om");
    await userEvent.type(screen.getByPlaceholderText("Student ID"), "STU-1001");
    await userEvent.type(screen.getByPlaceholderText("Phone number"), "5551234567");
    await userEvent.type(screen.getByPlaceholderText("Program"), "Computer Science");
    await userEvent.type(screen.getByPlaceholderText("Academic year"), "2026");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: "Department" }), "Engineering");
    await userEvent.type(screen.getAllByPlaceholderText("Password is required")[0], "password123");
    await userEvent.type(screen.getByPlaceholderText("Confirm your password"), "password123");
    await userEvent.click(container.querySelector(".register-btn"));

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/student/dashboard");
    });
    expect(axios.post).toHaveBeenCalledWith(
      "http://localhost:3002/register",
      expect.objectContaining({ department: "Engineering" }),
      { withCredentials: true }
    );
  });

  it("shows the saved department in the student profile", async () => {
    localStorage.setItem(
      "studentUser",
      JSON.stringify({ _id: "student-1", email: "student@example.com" })
    );
    axios.get.mockResolvedValue({
      data: { student: {
          _id: "student-1",
          name: "Test Student",
          email: "student@example.com",
          role: "student",
          department: "Information Technology (IT)",
        } },
    });

    renderWithRouter(<StudentDashboard />, ["/student/dashboard"]);

    expect(axios.get).toHaveBeenCalledWith("http://localhost:3002/student/me", { withCredentials: true });

    const profileHeading = await screen.findByRole("heading", {
      name: "Test Student",
      level: 2,
    });
    const profile = profileHeading.closest("#my-profile");
    expect(
      await within(profile).findByText("Information Technology (IT)")
    ).toBeInTheDocument();
  });

  it("allows only a student phone update from the dashboard", async () => {
    localStorage.setItem(
      "studentUser",
      JSON.stringify({ _id: "student-1", email: "student@example.com", name: "Old Name" })
    );
    axios.get.mockResolvedValue({
      data: { student: {
          _id: "student-1",
          name: "Old Name",
          email: "student@example.com",
          role: "student",
          department: "Information Technology (IT)",
          phoneNumber: "",
          program: "Software Engineering",
        } },
    });
    axios.put.mockResolvedValue({
      data: {
        success: true,
        user: {
          _id: "student-1",
          name: "Old Name",
          email: "student@example.com",
          phoneNumber: "5551234567",
          department: "Information Technology (IT)",
          program: "Software Engineering",
        },
      },
    });

    renderWithRouter(<StudentDashboard />, ["/student/dashboard"]);

    await screen.findByRole("heading", { name: "Old Name", level: 2 });
    await userEvent.click(screen.getByRole("button", { name: /edit profile/i }));
    expect(screen.getByLabelText(/Full Name/)).toHaveAttribute("readonly");
    expect(screen.getByLabelText(/Student ID/)).toHaveAttribute("readonly");
    expect(screen.getByLabelText(/University Email/)).toHaveAttribute("readonly");
    expect(screen.getByLabelText(/Major \/ Program/)).toHaveAttribute("readonly");
    expect(screen.getByLabelText(/Department/)).toHaveAttribute("readonly");
    expect(screen.getByLabelText(/Academic Year/)).toHaveAttribute("readonly");
    await userEvent.type(screen.getByLabelText("Phone Number"), "5551234567");
    await userEvent.click(screen.getByRole("button", { name: /save changes/i }));

    await waitFor(() => {
      expect(axios.put).toHaveBeenCalledWith(
        "http://localhost:3002/student/profile",
        {
          phoneNumber: "5551234567",
          },
          expect.objectContaining({ withCredentials: true })
        );
    });
    expect(await screen.findByText("Profile updated successfully.")).toBeInTheDocument();
  });

  it("shows the academic journey milestones with a verified data state and actionable next-step details", async () => {
    localStorage.setItem("studentUser", JSON.stringify({ _id: "student-1", email: "student@example.com", name: "Verified Student" }));
    axios.get.mockImplementation((url) => {
      if (url.includes("/student/notifications")) {
        return Promise.resolve({ data: { notifications: [] } });
      }

      return Promise.resolve({
        data: { student: {
          _id: "student-1",
          name: "Verified Student",
          email: "student@example.com",
          role: "student",
          program: "Software Engineering",
          academicLevel: "Bachelor",
          academicLevelVerified: true,
          completedCredits: 90,
          totalCredits: 120,
          completedStages: ["foundation", "diploma", "advanced"],
        } },
      });
    });

    renderWithRouter(<StudentDashboard />, ["/student/dashboard"]);

    expect(await screen.findByRole("heading", { name: "Academic Journey Map", level: 2 })).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: /View milestone Bachelor/i }));

    expect(screen.getByText(/Your current milestone is Bachelor/i)).toBeInTheDocument();
    expect(screen.getByText("Milestone 4")).toBeInTheDocument();
    expect(screen.queryByText("Milestone 5")).not.toBeInTheDocument();
    const journey = within(screen.getByRole("region", { name: "Academic Journey Map" }));
    expect(journey.getByText(/Completed credits/i)).toBeInTheDocument();
    expect(journey.getByText("90")).toBeInTheDocument();
    expect(screen.getByText(/What's My Next Step\?/i)).toBeInTheDocument();
  });

  it("does not guess an academic level when the student record has no level", async () => {
    localStorage.setItem("studentUser", JSON.stringify({ _id: "student-1", email: "student@example.com", name: "Student User" }));
    axios.get.mockImplementation((url) => {
      if (url.includes("/student/notifications")) {
        return Promise.resolve({ data: { notifications: [] } });
      }

      return Promise.resolve({
        data: { student: {
          _id: "student-1",
          name: "Student User",
          email: "student@example.com",
          role: "student",
          program: "Software Engineering",
        } },
      });
    });

    renderWithRouter(<StudentDashboard />, ["/student/dashboard"]);

    expect(await screen.findByRole("heading", { name: "Academic Journey Map", level: 2 })).toBeInTheDocument();
    expect(screen.queryByText(/% mapped/i)).not.toBeInTheDocument();
    expect(screen.getByText("Academic Level Unavailable")).toBeInTheDocument();
    expect(screen.getAllByText(/Not Verified/i).length).toBeGreaterThan(0);
    await userEvent.click(screen.getByRole("button", { name: /View milestone Diploma/i }));
    expect(screen.getByText(/academic level is unavailable or unverified/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /View milestone Foundation/i })).not.toBeInTheDocument();
    expect(document.querySelectorAll(".student-journey-step")).toHaveLength(4);
  });

  it("uses only the authenticated dashboard response and never displays cached predictions", async () => {
    localStorage.setItem("studentUser", JSON.stringify({ email: "cached@example.test", gpa: 4, aiPrediction: "Invented success" }));
    axios.get.mockImplementation((url) => Promise.resolve({ data: url.endsWith("/student/me") ? { student: {
      _id: "owner", email: "owner@example.test", name: "Authenticated Owner", role: "student", gpa: 2.5,
      courses: [], aiPrediction: "", predictionStatus: "Unavailable ? no trained prediction model is configured.",
      provenance: { label: "DEMO ? NOT OFFICIALLY VERIFIED" }, academicLevelVerified: false,
    } } : { notifications: [] } }));
    renderWithRouter(<StudentDashboard />, ["/student/dashboard"]);
    expect(await screen.findByRole("heading", { name: "Academic Journey Map" })).toBeInTheDocument();
    const prediction = within(screen.getByRole("article", { name: "AI Prediction" }));
    expect(prediction.getByText(/no trained prediction model/i)).toBeInTheDocument();
    expect(prediction.getByText("2.50")).toBeInTheDocument();
    expect(prediction.queryByText("4.00")).not.toBeInTheDocument();
    expect(prediction.queryByRole("combobox")).not.toBeInTheDocument();
    expect(axios.get).toHaveBeenCalledWith(expect.stringMatching(/\/student\/me$/), { withCredentials: true });
    expect(screen.queryByText("Invented success")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Authenticated Owner" })).toBeInTheDocument();
    expect(axios.get.mock.calls.some(([url]) => url.endsWith("/getUsers"))).toBe(false);
  });

  it("shows an unverified demo Diploma as current without marking any stage complete", async () => {
    localStorage.setItem("studentUser", JSON.stringify({ email: "demo@utas.edu.om" }));
    axios.get.mockImplementation((url) => Promise.resolve({ data: url.endsWith("/student/me") ? { student: {
      _id: "demo-student", email: "demo@utas.edu.om", name: "Demo Student", role: "student",
      academicLevel: "Diploma", academicLevelVerified: false,
      academicRecord: { academicLevel: "Diploma", verified: false },
      provenance: { kind: "demo", label: "DEMO ? NOT OFFICIALLY VERIFIED" },
    } } : { notifications: [] } }));
    renderWithRouter(<StudentDashboard />, ["/student/dashboard"]);
    const diplomaStage = await screen.findByRole("button", { name: /View milestone Diploma/i });
    expect(diplomaStage).toHaveClass("current");
    expect(within(diplomaStage).getByText("Current")).toBeInTheDocument();
    expect(screen.getAllByText("Academic level", { selector: "dt" })[0].nextElementSibling).toHaveTextContent("Diploma");
    expect(screen.getByText("Verification Status", { selector: "dt" }).nextElementSibling).toHaveTextContent("Not Verified");
    expect(screen.getByText("Data Source", { selector: "dt" }).nextElementSibling).toHaveTextContent("Demo Dataset");
    expect(document.querySelectorAll(".student-journey-step.completed")).toHaveLength(0);
  });

  it("requires OTP verification before showing the password reset page", async () => {
    axios.post
      .mockResolvedValueOnce({
        data: {
          success: true,
          message: "OTP has been sent.",
        },
      })
      .mockResolvedValueOnce({
        data: {
          success: true,
          resetToken: "reset-token",
        },
      });

    render(
      <MemoryRouter initialEntries={["/forget-password"]}>
        <Routes>
          <Route path="/forget-password" element={<><Forgetpass /><LocationDisplay /></>} />
          <Route path="/verify" element={<><Emailver /><LocationDisplay /></>} />
          <Route path="/reset-password" element={<LocationDisplay />} />
          <Route path="*" element={<LocationDisplay />} />
        </Routes>
      </MemoryRouter>
    );

    await userEvent.type(screen.getByPlaceholderText("Email address or phone number"), "test@example.com");
    await userEvent.click(screen.getByRole("button", { name: /send otp/i }));

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/verify");
    });
    expect(screen.queryByText("123456")).not.toBeInTheDocument();
    expect(screen.queryByText(/your otp code/i)).not.toBeInTheDocument();
    expect(screen.getByTestId("location")).not.toHaveTextContent("/change-password");

    await userEvent.type(screen.getByPlaceholderText("OTP Code"), "123456");
    await userEvent.click(screen.getByRole("button", { name: /verify code/i }));

    await waitFor(() => {
      expect(screen.getByTestId("location")).toHaveTextContent("/reset-password");
    });
  });

  it("stays on forgot password page when OTP email sending fails", async () => {
    axios.post.mockRejectedValueOnce({
      response: {
        data: {
          message: "Unable to send OTP email: SMTP rejected message",
        },
      },
    });

    render(
      <MemoryRouter initialEntries={["/forget-password"]}>
        <Routes>
          <Route path="/forget-password" element={<><Forgetpass /><LocationDisplay /></>} />
          <Route path="/verify" element={<LocationDisplay />} />
          <Route path="*" element={<LocationDisplay />} />
        </Routes>
      </MemoryRouter>
    );

    await userEvent.type(screen.getByPlaceholderText("Email address or phone number"), "test@example.com");
    await userEvent.click(screen.getByRole("button", { name: /send otp/i }));

    expect(await screen.findByText("Unable to send OTP email: SMTP rejected message")).toBeInTheDocument();
    expect(screen.getByTestId("location")).toHaveTextContent("/forget-password");
  });

  it("submits the verified reset password to the backend", async () => {
    axios.post.mockResolvedValueOnce({
      data: {
        success: true,
      },
    });

    render(
      <MemoryRouter
        initialEntries={[
          {
            pathname: "/reset-password",
            state: {
              email: "test@example.com",
              resetToken: "reset-token",
            },
          },
        ]}
      >
        <Routes>
          <Route path="/reset-password" element={<><ChangePassword /><LocationDisplay /></>} />
          <Route path="/login" element={<LocationDisplay />} />
          <Route path="*" element={<LocationDisplay />} />
        </Routes>
      </MemoryRouter>
    );

    await userEvent.type(screen.getByPlaceholderText("New Password"), "Newpass1234!");
    await userEvent.type(screen.getByPlaceholderText("Confirm Password"), "Newpass1234!");
    await userEvent.click(screen.getByRole("button", { name: /reset password/i }));

    await waitFor(() => {
      expect(axios.post).toHaveBeenCalledWith("http://localhost:3002/reset-password", {
        email: "test@example.com",
        resetToken: "reset-token",
        password: "Newpass1234!",
      });
    });
    expect(screen.getByTestId("location")).toHaveTextContent("/login");
  });
});
