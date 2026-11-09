import { useEffect, useState } from "react";
import { get, put } from "./adminApi";
const { isAcademicYear, isPhoneNumber } = require("../../utils/profileValidation");

const STUDENT_FIELDS = [
  "name",
  "studentId",
  "email",
  "phoneNumber",
  "program",
  "academicYear",
  "department",
];

const AdminStudentManagement = () => {
  const [students, setStudents] = useState([]);
  const [editing, setEditing] = useState(null);
  const [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [options, setOptions] = useState({ programs: [], departments: [], programsByDepartment: {} });

  const loadStudents = async () => {
    try {
      const response = await get("/students");
      setStudents(response.data.students || []);
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to load student data.");
    }
  };

  useEffect(() => {
    loadStudents();
    get("/students/options").then((response) => setOptions(response.data)).catch(() => {
      setMessage("Unable to load program and department options.");
    });
  }, []);

  const saveStudent = async (event) => {
    event.preventDefault();
    const original = students.find((student) => student._id === editing._id);
    const updates = Object.fromEntries(STUDENT_FIELDS
      .filter((field) => !["studentId", "email"].includes(field) && (editing[field] || "") !== (original[field] || ""))
      .map((field) => [field, (editing[field] || "").trim()]));
    if (updates.academicYear !== undefined && !isAcademicYear(updates.academicYear)) {
      setMessage("Academic year must use YYYY/YYYY with consecutive years, such as 2026/2027");
      return;
    }
    if (updates.phoneNumber !== undefined && !isPhoneNumber(updates.phoneNumber)) {
      setMessage("Enter a valid phone number or leave it blank.");
      return;
    }
    if (updates.program !== undefined || updates.department !== undefined) {
      if (!options.departments.includes(editing.department) || !options.programs.includes(editing.program) ||
          (options.programsByDepartment[editing.department] && !options.programsByDepartment[editing.department].includes(editing.program))) {
        setMessage("Select a valid program for the selected department");
        return;
      }
    }
    if (!Object.keys(updates).length) { setEditing(null); return; }
    try {
      await put(`/students/${editing._id}`, updates);
      setEditing(null);
      setMessage("Student information updated.");
      await loadStudents();
    } catch (error) {
      setMessage(error.response?.data?.message || "Unable to update student.");
    }
  };

  const filteredStudents = students.filter((student) =>
    [
      student.name,
      student.studentId,
      student.email,
      student.program,
      student.department,
      student.academicYear,
    ]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(search.trim().toLowerCase()))
  );

  return (
    <section className="admin-student-management">
      <div className="admin-section-heading">
        <div>
          <p className="admin-eyebrow">STUDENT SERVICES</p>
          <h2>Student Management</h2>
          <p>Search the student directory and update account details.</p>
        </div>
        <span className="admin-count-badge">{students.length} students</span>
      </div>
      {message && <p className="message-box">{message}</p>}
      <div className="admin-student-toolbar">
        <label className="admin-search-field">
          <span className="sr-only">Search students</span>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by name, university ID, email, or department"
          />
        </label>
        <span className="admin-count-badge">{filteredStudents.length} results</span>
      </div>
      <div className="admin-student-table-wrap">
        <table className="admin-student-table">
          <thead><tr><th>Student</th><th>University ID</th><th>Email</th><th>Major</th><th>Year</th><th>Department</th><th>Action</th></tr></thead>
          <tbody>
            {filteredStudents.map((student) => (
              <tr key={student._id}>
                <td><strong>{student.name}</strong></td><td>{student.studentId || "—"}</td>
                <td>{student.email}</td><td>{student.program || "—"}</td>
                <td>{student.academicYear || "—"}</td><td>{student.department || "—"}</td>
                <td><button type="button" className="admin-secondary-button" onClick={() => setEditing({ ...student })}>Edit</button></td>
              </tr>
            ))}
            {!filteredStudents.length && (
              <tr>
                <td className="admin-empty-state" colSpan="7">
                  {students.length ? "No students match your search." : "No student records are available."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {editing && (
        <form className="admin-student-edit" onSubmit={saveStudent}>
          <h3>Edit student details</h3>
          {STUDENT_FIELDS.map((field) => {
            const choices = field === "department" ? options.departments : options.programsByDepartment[editing.department] || options.programs;
            return (
            <label key={field}>
              {field.replace(/([A-Z])/g, " $1")}
              {["program", "department"].includes(field) ? (
                <select value={editing[field] || ""} onChange={(event) => {
                  const value = event.target.value;
                  setEditing({ ...editing, [field]: value,
                    ...(field === "department" && options.programsByDepartment[value] && !options.programsByDepartment[value].includes(editing.program) ? { program: "" } : {}),
                  });
                }} disabled={!choices.length}>
                  <option value="">Select {field === "program" ? "program / major" : "department"}</option>
                  {editing[field] && !choices.includes(editing[field]) && <option value={editing[field]} disabled>{editing[field]} (current)</option>}
                  {choices.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              ) : (
              <input
                type={field === "phoneNumber" ? "tel" : field === "email" ? "email" : "text"}
                value={editing[field] || ""}
                readOnly={["studentId", "email"].includes(field)}
                onChange={(event) => setEditing({ ...editing, [field]: event.target.value })}
                required={field === "name"}
                maxLength={field === "name" ? 100 : undefined}
              />
              )}
            </label>
          ); })}
          <div className="admin-form-actions">
            <button type="submit" className="admin-primary-button">Save changes</button>
            <button type="button" className="admin-secondary-button" onClick={() => setEditing(null)}>Cancel</button>
          </div>
        </form>
      )}
    </section>
  );
};

export default AdminStudentManagement;
