// Read-only adapter for the inspected UTAS synthetic JSON package. Never executes its seed script.
const fs = require("fs");
const path = require("path");
const fail = (message) => { throw new Error(message); };
const requireDemo = (rows, label) => {
  if (!Array.isArray(rows) || !rows.length) fail(label + " must be a nonempty array");
  if (rows.some((row) => !row || row.isDemo !== true || row.verified === true || row.academicRecordVerified === true || row.hasLoginAccount === true || row.isOfficialCourse === true || row.riskBandIsModelPrediction === true || row.eligibilityIsOfficialDecision === true)) fail(label + " contains data outside the unverified demo contract");
};
const keyed = (rows, key, label) => {
  const map = new Map();
  for (const row of rows) {
    const id = row[key];
    if (typeof id !== "string" || !id.trim() || id !== id.trim() || map.has(id)) fail("Missing or duplicate " + label + " identifier");
    map.set(id, row);
  }
  return map;
};
const finite = (value, label, maximum = Infinity) => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > maximum) fail("Invalid " + label);
  return value;
};
const sameCodes = (actual, expected, label) => {
  if (!Array.isArray(expected) || expected.length !== new Set(expected).size || actual.length !== expected.length || actual.some((code) => !expected.includes(code))) fail("Transcript/summary conflict: " + label);
};

const normalizePackage = (data) => {
  const { manifest, students, records, transcripts, courses, plans } = data;
  if (!manifest || manifest.isDemo !== true || manifest.verified !== false || manifest.officialStudentRecords !== false || manifest.officialCurricula !== false) fail("An explicitly synthetic, unverified package manifest is required");
  for (const [label, rows] of Object.entries({ students, records, transcripts, courses, plans })) requireDemo(rows, label);
  const studentMap = keyed(students, "studentId", "student"), recordMap = keyed(records, "studentId", "record");
  const courseMap = keyed(courses, "courseCode", "course"), planMap = keyed(plans, "majorId", "plan-major");
  if (studentMap.size !== recordMap.size || [...recordMap.keys()].some((id) => !studentMap.has(id))) fail("Student and academic-record identifiers differ");
  const expectedCounts = { studentsCount: students.length, coursesCount: courses.length, transcriptRecordsCount: transcripts.length };
  for (const [key, count] of Object.entries(expectedCounts)) if (manifest[key] !== undefined && manifest[key] !== count) fail("Manifest count mismatch: " + key);
  const transcriptMap = new Map();
  for (const transcript of transcripts) {
    if (!studentMap.has(transcript.studentId)) fail("Transcript references an unknown student");
    const course = courseMap.get(transcript.courseCode);
    if (!course || course.majorId !== studentMap.get(transcript.studentId).majorId) fail("Transcript references an unknown or wrong-major course");
    if (!["Passed", "Failed"].includes(transcript.status) || !/^\d{4}-[12]$/.test(transcript.semester)) fail("Unrecognized transcript status or semester format");
    finite(transcript.credits, "transcript credits");
    if (transcript.credits !== course.credits || transcript.courseName !== course.courseName) fail("Transcript/catalog course conflict");
    finite(transcript.gradePoints, "grade points", 4);
    if (!transcriptMap.has(transcript.studentId)) transcriptMap.set(transcript.studentId, []);
    transcriptMap.get(transcript.studentId).push(transcript);
  }
  const normalized = [];
  let registrations = 0;
  for (const student of students) {
    const record = recordMap.get(student.studentId), plan = planMap.get(student.majorId);
    if (!record || !plan || record.majorId !== student.majorId || record.academicLevel !== student.academicLevel) fail("Student/record/plan join conflict");
    if (!["Diploma", "Advanced Diploma", "Bachelor"].includes(record.academicLevel) || typeof record.semester !== "string" || !record.semester.trim()) fail("Unsupported academic level or missing current semester");
    const history = transcriptMap.get(student.studentId) || [];
    if (new Set(history.map((item) => item.courseCode)).size !== history.length) fail("Duplicate or ambiguous course attempts; review their chronology before normalization");
    const passed = history.filter((item) => item.status === "Passed"), failed = history.filter((item) => item.status === "Failed");
    sameCodes(passed.map((item) => item.courseCode), record.completedCourses, "completed courses for " + student.studentId);
    sameCodes(failed.map((item) => item.courseCode), record.failedCourses, "failed courses for " + student.studentId);
    if (passed.reduce((sum, item) => sum + item.credits, 0) !== record.creditsPassed) fail("Passed-credit conflict for " + student.studentId);
    const semesters = new Map();
    for (const item of [...history].sort((left, right) => left.semester.localeCompare(right.semester))) {
      if (!semesters.has(item.semester)) semesters.set(item.semester, { semester: item.semester, courses: [] });
      semesters.get(item.semester).courses.push({ courseCode: item.courseCode, courseName: item.courseName, creditHours: item.credits, grade: item.grade, status: item.status === "Passed" ? "completed" : "failed" });
    }
    if (!Array.isArray(record.registeredCourses) || new Set(record.registeredCourses).size !== record.registeredCourses.length) fail("Invalid registered-course list");
    const toCourse = (code) => {
      const course = courseMap.get(code);
      if (!course || course.majorId !== student.majorId) fail("Unknown or wrong-major course in registration/plan");
      finite(course.credits, "catalog credits");
      if (course.credits <= 0) fail("Course credits must be positive");
      return { courseCode: code, courseName: course.courseName, creditHours: course.credits };
    };
    const currentCourses = record.registeredCourses.map((code) => {
      if (history.some((item) => item.courseCode === code)) fail("Registration conflicts with a recorded outcome; review before normalization");
      registrations++;
      return { ...toCourse(code), status: "registered" };
    });
    // Current registrations and GPA exist only in the summary; do not manufacture transcript rows or historical semester GPAs.
    const current = { semester: record.semester, semesterGPA: finite(record.sgpa, "SGPA", 4), cgpa: finite(record.cgpa, "CGPA", 4), lcgpa: finite(record.lcgpa, "LCGPA", 4), courses: currentCourses };
    if (semesters.has(current.semester)) fail("Current-summary semester conflicts with history");
    if (!Array.isArray(plan.courseCodes) || new Set(plan.courseCodes).size !== plan.courseCodes.length) fail("Invalid or duplicate plan courses");
    if (typeof record.englishRequirementMet !== "boolean") fail("Missing demo English-language requirement status");
    normalized.push({ datasetStudentId: student.studentId, academicLevel: record.academicLevel,
      semesters: [...semesters.values(), current], studyPlan: plan.courseCodes.map(toCourse),
      demoSnapshot: { academicYear: record.academicYear, attendancePercentage: finite(record.attendancePercentage, "attendance", 100), englishRequirementMet: record.englishRequirementMet, warningMessages: record.academicWarnings || [], eligibilityIsOfficialDecision: false, riskBandIsModelPrediction: false } });
  }
  return { records: normalized, report: { datasetName: manifest.datasetName, sourceVersion: manifest.version, students: students.length, academicRecords: records.length, catalogCourses: courses.length, studyPlans: plans.length, transcriptRows: transcripts.length, registrationsFromSummary: registrations, verification: "DEMO - NOT OFFICIALLY VERIFIED", accountMappingsCreated: 0, databaseWrites: 0 } };
};
const readPackage = (directory) => {
  const read = (name) => JSON.parse(fs.readFileSync(path.join(directory, name), "utf8"));
  return { manifest: read("manifest.json"), students: read("students.json"), records: read("academic_records.json"), transcripts: read("transcripts.json"), courses: read("courses.json"), plans: read("study_plans.json") };
};
const run = (argv) => {
  const [directory, output] = argv;
  if (!directory || !output || argv.length !== 2) fail("Usage: node normalizeUtasDemo.js inspected-json-directory new-normalized-output.json");
  const result = normalizePackage(readPackage(directory));
  // Never overwrite the original data or a previous review artifact.
  fs.writeFileSync(path.resolve(output), JSON.stringify(result.records, null, 2), { flag: "wx" });
  console.log(JSON.stringify(result.report));
};
if (require.main === module) { try { run(process.argv.slice(2)); } catch (error) { console.error(error.message); process.exitCode = 1; } }
module.exports = { normalizePackage, readPackage, run };
