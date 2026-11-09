import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import AdminReports from "./AdminReports";
import { get } from "./adminApi";

vi.mock("./adminApi", () => ({ get: vi.fn() }));

const demoPeriod = {
  success: true,
  available: true,
  source: "Bundled synthetic demo dataset",
  verification: "DEMO / unverified; not official academic data",
  latestSemester: { semester: "Fall 2026", academicYear: "2026/2027" },
  latestAcademicYear: "2026/2027",
  semesterRecordCount: 174,
  yearlyRecordCount: 174,
};

beforeEach(() => {
  vi.resetAllMocks();
  Object.defineProperty(URL, "createObjectURL", { configurable: true, value: vi.fn(() => "blob:report") });
  Object.defineProperty(URL, "revokeObjectURL", { configurable: true, value: vi.fn() });
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
    expect(this.href).toBe("blob:report");
    expect(this.download).toMatch(/^admin-(demo-(semester|yearly)|summary)-report\.pdf$/);
  });
  get.mockImplementation(async (path) => {
    if (path === "/reports/summary") return { data: { report: { studentCount: 0, verifiedAcademicRecords: 0 } } };
    if (path === "/reports/demo-period") return { data: demoPeriod };
    return { data: new Blob(["%PDF-1.4 DEMO"], { type: "application/pdf" }) };
  });
});

it("keeps Existing Report connected to the verified-only summary PDF", async () => {
  render(<AdminReports />);
  await screen.findByRole("radio", { name: /existing report/i });
  expect(screen.getByText(/No verified academic records are available/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Generate Report" }));
  await waitFor(() => expect(get).toHaveBeenCalledWith("/reports/summary.pdf", { responseType: "blob" }));
});

it("generates the latest available semester as a clearly labeled DEMO report", async () => {
  render(<AdminReports />);
  const card = await screen.findByRole("radio", { name: /semester report/i });
  fireEvent.click(card);
  expect(card).toHaveAttribute("aria-checked", "true");
  expect(card).toHaveTextContent("DEMO");
  expect(card).toHaveTextContent("Fall 2026 (2026/2027)");
  fireEvent.click(screen.getByRole("button", { name: "Generate Report" }));
  await waitFor(() => expect(get).toHaveBeenCalledWith("/reports/demo-period.pdf?type=semester", { responseType: "blob" }));
  await waitFor(() => expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1));
  expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:report");
});

it("generates the latest available academic year as a clearly labeled DEMO report", async () => {
  render(<AdminReports />);
  const card = await screen.findByRole("radio", { name: /yearly report/i });
  fireEvent.click(card);
  expect(card).toHaveAttribute("aria-checked", "true");
  expect(card).toHaveTextContent("DEMO");
  expect(card).toHaveTextContent("2026/2027");
  fireEvent.click(screen.getByRole("button", { name: "Generate Report" }));
  await waitFor(() => expect(get).toHaveBeenCalledWith("/reports/demo-period.pdf?type=yearly", { responseType: "blob" }));
  await waitFor(() => expect(HTMLAnchorElement.prototype.click).toHaveBeenCalledTimes(1));
  expect(URL.createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
  expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:report");
});

it("shows a simple empty state and disables generation without matching demo rows", async () => {
  get.mockImplementation(async (path) => {
    if (path === "/reports/summary") return { data: { report: { studentCount: 0, verifiedAcademicRecords: 0 } } };
    return { data: { ...demoPeriod, latestSemester: null, latestAcademicYear: null, semesterRecordCount: 0, yearlyRecordCount: 0 } };
  });
  render(<AdminReports />);
  fireEvent.click(await screen.findByRole("radio", { name: /semester report/i }));
  expect(screen.getByText("No matching DEMO academic data is available for this report.")).toHaveAttribute("role", "status");
  expect(screen.getByRole("button", { name: "Generate Report" })).toBeDisabled();
});

it("keeps generation available when period metadata lookup fails so the report endpoint can resolve it", async () => {
  get.mockImplementation(async (path) => {
    if (path === "/reports/summary") return { data: { report: { studentCount: 0, verifiedAcademicRecords: 0 } } };
    if (path === "/reports/demo-period") throw new Error("Network unavailable");
    return { data: new Blob(["%PDF-1.4 DEMO"], { type: "application/pdf" }) };
  });
  render(<AdminReports />);
  fireEvent.click(await screen.findByRole("radio", { name: /semester report/i }));
  expect(await screen.findByText(/Period details could not be loaded/)).toBeInTheDocument();
  const generate = screen.getByRole("button", { name: "Generate Report" });
  expect(generate).toBeEnabled();
  fireEvent.click(generate);
  await waitFor(() => expect(get).toHaveBeenCalledWith("/reports/demo-period.pdf?type=semester", { responseType: "blob" }));
});
