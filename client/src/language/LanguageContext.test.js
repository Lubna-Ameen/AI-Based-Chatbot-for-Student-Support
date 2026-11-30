import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { expect, it, vi } from "vitest";
import Navbar from "../components/Navbar";
import Register from "../components/Register";
import AdminReports from "../components/Admin/AdminReports";
import AcademicCourses from "../components/AcademicCourses";
import AcademicOverview from "../components/StudentDashboard/AcademicOverview";
import LanguageToggle from "./LanguageToggle";
import Contact from "../components/Contact";
import { LanguageProvider } from "./LanguageContext";

vi.mock("../components/Admin/adminApi", () => ({
  get: vi.fn().mockResolvedValue({ data: {} }),
}));

it("localizes known academic values and restores their original English display", () => {
  const student = Object.freeze({
    semester: "Fall 2026", department: "Information Technology", program: "Internet and E-Security",
    credits: 45, courses: [{ semester: "2026 Fall", status: "registered", courseCode: "IT101" }],
  });
  localStorage.setItem("portalLanguage", "ar");
  render(<LanguageProvider><LanguageToggle /><AcademicOverview student={student}
    displayValue={(value) => value ?? "—"} /></LanguageProvider>);
  expect(document.documentElement).toHaveAttribute("dir", "rtl");
  for (const text of ["المعدل التراكمي للمستوى (LCGPA)", "الساعات المعتمدة", "تقنية المعلومات", "الإنترنت والأمن الإلكتروني", "45", "IT101"]) {
    expect(screen.getAllByText(text).length).toBeGreaterThan(0);
  }
  expect(screen.getAllByText("فصل الخريف 2026")).toHaveLength(2);
  fireEvent.click(screen.getByRole("button", { name: "English" }));
  expect(document.documentElement).toHaveAttribute("dir", "ltr");
  for (const text of ["Level GPA (LCGPA)", "Credits", "Fall 2026", "2026 Fall", "Information Technology", "Internet and E-Security"]) {
    expect(screen.getByText(text)).toBeInTheDocument();
  }
  localStorage.removeItem("portalLanguage");
});

it("switches shared navigation between Arabic RTL and English LTR", () => {
  localStorage.removeItem("portalLanguage");
  render(<MemoryRouter><LanguageProvider><Navbar /></LanguageProvider></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "العربية" }));
  expect(screen.getByRole("button", { name: "اتصل بنا" })).toBeInTheDocument();
  expect(document.documentElement).toHaveAttribute("dir", "rtl");
  expect(localStorage.getItem("portalLanguage")).toBe("ar");
  fireEvent.click(screen.getByRole("button", { name: "English" }));
  expect(screen.getByRole("button", { name: "Contact Us" })).toBeInTheDocument();
  expect(document.documentElement).toHaveAttribute("dir", "ltr");
  localStorage.removeItem("portalLanguage");
});

it("renders Arabic registration fields with RTL direction", () => {
  localStorage.setItem("portalLanguage", "ar");
  render(<MemoryRouter><LanguageProvider><Register /></LanguageProvider></MemoryRouter>);
  expect(screen.getByRole("heading", { name: "إنشاء حساب" })).toBeInTheDocument();
  expect(screen.getByPlaceholderText("الرقم الجامعي")).toBeInTheDocument();
  expect(document.documentElement).toHaveAttribute("lang", "ar");
  expect(document.documentElement).toHaveAttribute("dir", "rtl");
  localStorage.removeItem("portalLanguage");
});

it("changes visible registration validation without resubmitting the form", async () => {
  localStorage.removeItem("portalLanguage");
  render(<MemoryRouter><LanguageProvider><Register /></LanguageProvider></MemoryRouter>);
  fireEvent.submit(screen.getByRole("heading", { name: "Register", exact: true }).closest("form"));
  expect(await screen.findByText("Name is required", { selector: "p" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "العربية" }));
  expect(screen.getByText("الاسم مطلوب", { selector: "p" })).toBeInTheDocument();
  localStorage.removeItem("portalLanguage");
});

it("renders the three Arabic admin report options without changing their roles", async () => {
  localStorage.setItem("portalLanguage", "ar");
  render(<MemoryRouter><LanguageProvider><AdminReports /></LanguageProvider></MemoryRouter>);
  for (const name of ["التقرير الحالي", "التقرير الفصلي", "التقرير السنوي"]) {
    expect(await screen.findByRole("radio", { name: new RegExp(name) })).toBeInTheDocument();
  }
  expect(screen.getByRole("button", { name: "إنشاء التقرير" })).toBeInTheDocument();
  localStorage.removeItem("portalLanguage");
});

it("keeps Arabic through navigation and switches back without leaving the page", async () => {
  localStorage.setItem("portalLanguage", "ar");
  render(<MemoryRouter><LanguageProvider><Routes>
    <Route path="/" element={<Navbar />} />
    <Route path="/contact" element={<Contact />} />
  </Routes></LanguageProvider></MemoryRouter>);
  fireEvent.click(screen.getByRole("button", { name: "اتصل بنا" }));
  expect(await screen.findByRole("heading", { name: "المساعدة والتواصل" })).toBeInTheDocument();
  expect(document.documentElement).toHaveAttribute("dir", "rtl");
  fireEvent.click(screen.getByRole("button", { name: "English" }));
  expect(screen.getByRole("heading", { name: "Help and contact" })).toBeInTheDocument();
  expect(document.documentElement).toHaveAttribute("dir", "ltr");
  localStorage.removeItem("portalLanguage");
});

it("translates course table headers while preserving the supplied course name and grade", () => {
  localStorage.setItem("portalLanguage", "ar");
  render(<LanguageProvider><AcademicCourses courses={[
    { courseCode: "CS101", courseName: "Academic Support", status: "completed", grade: "A", creditHours: 3 },
  ]} /></LanguageProvider>);
  expect(screen.getByRole("columnheader", { name: "اسم المقرر" })).toBeInTheDocument();
  expect(screen.getByText("Academic Support")).toBeInTheDocument();
  expect(screen.getByText("CS101")).toBeInTheDocument();
  expect(screen.getByText("A")).toBeInTheDocument();
  expect(screen.getByText("لا توجد مقررات مسجلة.")).toBeInTheDocument();
  localStorage.removeItem("portalLanguage");
});
