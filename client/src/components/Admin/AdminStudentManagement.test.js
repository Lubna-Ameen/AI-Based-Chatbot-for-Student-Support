import { render, screen, waitFor, within, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, afterEach, describe, it, expect, vi } from "vitest";
import AdminStudentManagement from "./AdminStudentManagement";
import { get, put } from "./adminApi";
vi.mock("./adminApi", () => ({ get: vi.fn(), put: vi.fn() }));
const student = { _id: "student-1", name: "Existing Student", studentId: "26S00001", email: "test@utas.edu.om",
  phoneNumber: "91234567", department: "Engineering", program: "Civil Engineering", academicYear: "2026" };
const options = { departments: ["Engineering", "Information Technology"], programs: ["Civil Engineering", "Software Engineering"],
  programsByDepartment: { Engineering: ["Civil Engineering"], "Information Technology": ["Software Engineering"] } };
beforeEach(() => {
  get.mockImplementation((path) => Promise.resolve({ data: path === "/students/options" ? options : { students: [student] } }));
  put.mockResolvedValue({ data: { success: true } });
});
afterEach(() => { vi.resetAllMocks(); document.documentElement.removeAttribute("data-theme"); });
const openForm = async () => {
  const result = render(<AdminStudentManagement />);
  await userEvent.click(await screen.findByRole("button", { name: "Edit" }));
  return { ...result, form: result.container.querySelector(".admin-student-edit") };
};

describe.each(["light", "dark"])("admin details in %s mode", (theme) => {
  it("keeps the existing form classes and controls while loading mapped dropdowns", async () => {
    document.documentElement.dataset.theme = theme;
    const { form } = await openForm();
    expect(form).toHaveClass("admin-student-edit");
    expect(form.querySelectorAll(":scope > label")).toHaveLength(7);
    expect(screen.getByLabelText("student Id")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("email")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("name")).not.toHaveAttribute("readonly");
    expect(screen.getByLabelText("phone Number")).toHaveAttribute("type", "tel");
    expect(get).toHaveBeenCalledWith("/students/options");
    const program = screen.getByLabelText("program");
    expect(within(program).getByRole("option", { name: "Civil Engineering" })).toBeInTheDocument();
    expect(within(program).queryByRole("option", { name: "Software Engineering" })).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText("department"), "Information Technology");
    expect(program).toHaveValue("");
    expect(within(program).getByRole("option", { name: "Software Engineering" })).toBeInTheDocument();
    await userEvent.selectOptions(program, "Software Engineering");
    await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(put).toHaveBeenCalledWith("/students/student-1", { department: "Information Technology", program: "Software Engineering" }));
  });
});

it.each(["2025", "2026/2028", "2026-2027"])("rejects invalid academic year %s", async (year) => {
  await openForm();
  fireEvent.change(screen.getByLabelText("academic Year"), { target: { value: year } });
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  expect(await screen.findByText(/Academic year must use/)).toBeInTheDocument();
  expect(put).not.toHaveBeenCalled();
});

it("accepts a consecutive academic year and submits only changed editable fields", async () => {
  await openForm();
  fireEvent.change(screen.getByLabelText("academic Year"), { target: { value: "2026/2027" } });
  await userEvent.click(screen.getByRole("button", { name: "Save changes" }));
  await waitFor(() => expect(put).toHaveBeenCalledWith("/students/student-1", { academicYear: "2026/2027" }));
});

it("preserves Cancel without saving", async () => {
  const { container } = await openForm();
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(container.querySelector(".admin-student-edit")).toBeNull();
  expect(put).not.toHaveBeenCalled();
});
