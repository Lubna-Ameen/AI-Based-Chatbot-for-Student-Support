import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import AcademicCourses from "./AcademicCourses";

describe("AcademicCourses", () => {
  it("shows registered, completed, and failed records in separate tables", () => {
    render(<AcademicCourses courses={[
      { courseCode: "DB201", courseName: "Database Systems", status: "registered", semester: "2026 Fall", creditHours: 3 },
      { courseCode: "IT101", courseName: "Foundations of IT", status: "completed", semester: "2025 Fall", creditHours: 4, grade: "B" },
      { courseCode: "MA102", courseName: "Applied Mathematics", status: "failed", semester: "2025 Spring", creditHours: 3, grade: "F" },
    ]} />);
    const registered = screen.getByRole("region", { name: "Registered Courses" });
    const completed = screen.getByRole("region", { name: "Completed Courses" });
    const failed = screen.getByRole("region", { name: "Failed Courses" });
    expect(within(registered).getByText("DB201")).toBeInTheDocument();
    expect(within(registered).getByText("Status")).toBeInTheDocument();
    expect(within(completed).getByText("IT101")).toBeInTheDocument();
    expect(within(completed).getByText("B")).toBeInTheDocument();
    expect(within(failed).getByText("MA102")).toBeInTheDocument();
    expect(within(failed).getByText("Grade / Status")).toBeInTheDocument();
  });

  it("keeps long lists available with Show More and Show Less", () => {
    const courses = Array.from({ length: 10 }, (_, index) => ({
      courseCode: `CS${index}`,
      courseName: `Course ${index} with a long name`,
      status: "registered",
      semester: "2026 Fall",
      creditHours: 3,
    }));
    const { container } = render(<AcademicCourses courses={courses} />);
    const table = within(container.querySelector(".academic-course-group"));
    expect(table.getByText("CS7")).toBeInTheDocument();
    expect(table.queryByText("CS8")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show 2 More" }));
    expect(table.getByText("CS9")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Show Less" }));
    expect(table.queryByText("CS9")).not.toBeInTheDocument();
  });

  it("shows a friendly empty state for all course groups", () => {
    render(<AcademicCourses courses={[]} />);
    expect(screen.getByText("No registered courses recorded.")).toBeInTheDocument();
    expect(screen.getByText("No completed courses recorded.")).toBeInTheDocument();
    expect(screen.getByText("No failed courses recorded.")).toBeInTheDocument();
  });
});
