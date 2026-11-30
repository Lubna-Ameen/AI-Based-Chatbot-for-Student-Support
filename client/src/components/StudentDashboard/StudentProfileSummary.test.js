import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, it, expect, vi } from "vitest";
import StudentProfileSummary from "./StudentProfileSummary";
const student = { name: "Existing Student", studentId: "26S00001", email: "test@utas.edu.om", phoneNumber: "91234567",
  program: "Software Engineering", department: "Information Technology", academicYear: "2026/2027" };
afterEach(() => document.documentElement.removeAttribute("data-theme"));

describe.each(["light", "dark"])("student profile in %s mode", (theme) => {
  it("shows readable locked inputs, preserves form classes and buttons, and saves only phone", async () => {
    document.documentElement.dataset.theme = theme;
    const update = vi.fn().mockResolvedValue({});
    const { container } = render(<StudentProfileSummary student={student} displayValue={(value) => value || "Unavailable"} onProfileUpdate={update} />);
    await userEvent.click(screen.getByRole("button", { name: /Edit Profile/ }));
    expect(container.querySelector("form")).toHaveClass("student-profile-form");
    expect(container.querySelector(".student-profile-form-grid").children).toHaveLength(7);
    for (const label of [/Full Name/, /Student ID/, /University Email/, /Major \/ Program/, /Department/, /Academic Year/]) {
      const input = screen.getByLabelText(label);
      expect(input).toHaveAttribute("readonly");
      expect(input).not.toBeDisabled();
      expect(input.value).not.toBe("");
      expect(input.closest(".student-form-field").querySelector('svg[aria-label="Read only"]')).toBeInTheDocument();
      await userEvent.type(input, "tampered");
      expect(input.value).not.toContain("tampered");
    }
    const phone = screen.getByLabelText("Phone Number");
    expect(phone).toHaveAttribute("type", "tel");
    expect(phone).not.toHaveAttribute("readonly");
    fireEvent.change(phone, { target: { value: "+968 92345678" } });
    await userEvent.click(screen.getByRole("button", { name: /Save Changes/ }));
    expect(update).toHaveBeenCalledWith({ phoneNumber: "+968 92345678" });
    expect(await screen.findByText("Profile updated successfully.")).toBeInTheDocument();
  });
});

it("Cancel discards phone changes and keeps the existing secondary button", async () => {
  const update = vi.fn();
  render(<StudentProfileSummary student={student} displayValue={(value) => value} onProfileUpdate={update} />);
  await userEvent.click(screen.getByRole("button", { name: /Edit Profile/ }));
  fireEvent.change(screen.getByLabelText("Phone Number"), { target: { value: "99999999" } });
  const cancel = screen.getByRole("button", { name: /Cancel/ });
  expect(cancel).toHaveClass("student-secondary-button");
  await userEvent.click(cancel);
  await userEvent.click(screen.getByRole("button", { name: /Edit Profile/ }));
  expect(screen.getByLabelText("Phone Number")).toHaveValue(student.phoneNumber);
  expect(update).not.toHaveBeenCalled();
});

it("preserves long mixed-direction profile values and isolates their text direction", () => {
  const profile = {
    ...student,
    name: "عبدالله بن محمد بن أحمد الحارثي",
    program: "هندسة البرمجيات وتطوير تطبيقات الذكاء الاصطناعي",
    email: "very.long.student.email.address@utas.edu.om",
  };
  render(<div dir="rtl"><StudentProfileSummary student={profile} displayValue={(value) => value} /></div>);
  expect(screen.getByRole("heading", { name: profile.name }).querySelector("bdi")).toHaveTextContent(profile.name);
  for (const value of [profile.program, profile.email]) {
    const detail = screen.getAllByText(value).find((element) => element.closest("dd"));
    expect(detail.tagName).toBe("BDI");
    expect(detail.textContent).toBe(value);
  }
  fireEvent.click(screen.getByRole("button", { name: "Edit Profile" }));
  expect(screen.getByLabelText(/University Email/)).toHaveAttribute("dir", "ltr");
  expect(screen.getByLabelText(/Major \/ Program/)).toHaveAttribute("dir", "auto");
});
