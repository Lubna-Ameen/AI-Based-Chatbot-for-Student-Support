const STUDENT_EMAIL_MESSAGE = "Use your @utas.edu.om student email address";
const isUtasStudentEmail = (value) => typeof value === "string" && /^[^\s@]+@utas\.edu\.om$/i.test(value.trim());
module.exports = { isUtasStudentEmail, STUDENT_EMAIL_MESSAGE };
