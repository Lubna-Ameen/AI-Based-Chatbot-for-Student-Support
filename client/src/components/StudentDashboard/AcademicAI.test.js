import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, expect, it } from "vitest";
import { LanguageProvider } from "../../language/LanguageContext";
import { ThemeProvider } from "../../theme/ThemeContext";
import AIPrediction from "./AIPrediction";
import Recommendations from "./Recommendations";
import RiskStatus from "./RiskStatus";

afterEach(() => {
  localStorage.removeItem("portalLanguage");
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  document.documentElement.removeAttribute("data-theme");
  localStorage.removeItem("student-support-theme");
});

it("shows demo indicators without claiming a risk or prediction", () => {
  const student = { gpa: 2.5, failedCourses: 1, academicRecord: { semesters: [{ semesterGPA: 2.8 }, { semesterGPA: 2.4 }] },
    provenance: { kind: "demo" }, academicRisk: { reason: "verified_record_required" }, aiPrediction: "High risk" };
  render(<><RiskStatus student={student} /><AIPrediction student={student} /></>);
  expect(screen.getByText("DEMO — Unverified")).toBeInTheDocument();
  expect(within(screen.getByRole("article", { name: "Risk Status" })).getByText(/2.80 → 2.40/)).toBeInTheDocument();
  const risk = within(screen.getByRole("article", { name: "Risk Status" }));
  expect(risk.getByText("Failed Courses").parentElement).toHaveTextContent("1");
  expect(screen.queryByText("High risk")).not.toBeInTheDocument();
});

it("shows only the current account's indicators, and no research examples or prediction", () => {
  const prediction = () => within(screen.getByRole("article", { name: "AI Prediction" }));
  const { rerender } = render(<AIPrediction student={{
    _id: "noor", gpa: 3.51, semesterGpa: 3.62, completedCourses: 8,
    failedCourses: 0, completedCredits: 24, aiPrediction: "Fake label",
    provenance: { kind: "demo" }, academicRecord: {},
  }} />);
  expect(prediction().getByText("3.51")).toBeInTheDocument();
  expect(prediction().getByText("0")).toBeInTheDocument();
  expect(prediction().getByText(/unverified demo record/)).toBeInTheDocument();
  expect(prediction().queryByText("Fake label")).not.toBeInTheDocument();
  expect(prediction().queryByRole("combobox")).not.toBeInTheDocument();
  expect(prediction().getByRole("link", { name: "View your Risk Status" })).toHaveAttribute("href", "#risk-status");

  rerender(<AIPrediction student={{ _id: "second", gpa: 1.75, academicRecord: {} }} />);
  expect(prediction().getByText("1.75")).toBeInTheDocument();
  expect(prediction().queryByText("3.51")).not.toBeInTheDocument();
  expect(prediction().getAllByText("Unavailable")).toHaveLength(5);
  expect(prediction().getByText(/no trained prediction model has been validated for UTAS/i)).toBeInTheDocument();

  rerender(<AIPrediction student={{ _id: "missing" }} />);
  expect(prediction().getByText("No academic record is linked to this account.")).toBeInTheDocument();
  expect(prediction().getAllByText("Unavailable")).toHaveLength(6);
});

it("localizes the personal prediction status in Arabic", () => {
  localStorage.setItem("portalLanguage", "ar");
  render(<LanguageProvider><AIPrediction student={{ gpa: 2.25 }} /></LanguageProvider>);
  expect(screen.getByText("مؤشراتك الأكاديمية المسجلة")).toBeInTheDocument();
  expect(screen.getByText(/التنبؤ الفردي بالتعلم الآلي غير متاح/)).toBeInTheDocument();
  expect(document.documentElement).toHaveAttribute("dir", "rtl");
});

it.each(["light", "dark"])("shows the same Dataset 1 indicators and estimate in both views in %s mode", theme => {
  localStorage.setItem("student-support-theme", theme);
  const student = {
    provenance: { kind: "demo" }, academicRecord: {}, gpa: 3.2, semesterGpa: 2.8,
    failedCourses: 2, completedCredits: 36, completedCourses: 12, academicLevel: "Diploma",
    attendance: "75%",
    demoRiskEstimate: { method: "dataset1_attendance_rule", band: "high", attendance: 60, thresholds: { medium: 65, low: 80 } },
  };
  const { rerender } = render(<ThemeProvider><AIPrediction student={student} /><RiskStatus student={student} /></ThemeProvider>);
  expect(document.documentElement).toHaveAttribute("data-theme", theme);
  for (const title of ["AI Prediction", "Risk Status"]) {
    const card = within(screen.getByRole("article", { name: title }));
    for (const value of ["DEMO — Unverified", "High", "60%", "3.20", "2.80", "36", "12", "Diploma"]) {
      expect(card.getByText(value)).toBeInTheDocument();
    }
    expect(card.queryByText("75%")).not.toBeInTheDocument();
  }
  expect(screen.getByText(/attendance alone/)).toBeInTheDocument();
  expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
  rerender(<AIPrediction student={{ provenance: { kind: "demo" }, academicRecord: {} }} />);
  expect(screen.queryByText("60%")).not.toBeInTheDocument();
  expect(screen.getByText(/requires a matching Dataset 1 record/)).toBeInTheDocument();
});

it("shows a Dataset 1 estimate in Arabic", () => {
  localStorage.setItem("portalLanguage", "ar");
  render(<LanguageProvider><AIPrediction student={{ provenance: { kind: "demo" }, academicRecord: {},
    demoRiskEstimate: { method: "dataset1_attendance_rule", band: "medium", attendance: 70, thresholds: { medium: 65, low: 80 } },
  }} /></LanguageProvider>);
  expect(screen.getByText("تجريبي — غير معتمد")).toBeInTheDocument();
  expect(screen.getByText("متوسط")).toBeInTheDocument();
  expect(screen.getByText("70%")).toBeInTheDocument();
});

it("shows localized recommendations and a shortcut to existing coaching", () => {
  localStorage.setItem("portalLanguage", "ar");
  render(<MemoryRouter><LanguageProvider><Recommendations recommendationItems={[
    { en: "Review course outcomes", ar: "راجع نتائج المقررات" },
  ]} /></LanguageProvider></MemoryRouter>);
  expect(screen.getByText("راجع نتائج المقررات")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "اطلب خطة للمذاكرة" })).toHaveAttribute("href", "/chatbot");
  expect(document.documentElement).toHaveAttribute("dir", "rtl");
});
