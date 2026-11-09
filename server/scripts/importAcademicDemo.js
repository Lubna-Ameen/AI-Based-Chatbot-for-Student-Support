// Explicit, insert-only importer for normalized JSON. Never invoked by application startup.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const mongoose = require("mongoose");

const planImport = (rows, mappings, sourceName, Model) => {
  if (!Array.isArray(rows) || !rows.length || !Array.isArray(mappings) || !mappings.length || !sourceName) throw new Error("Provide nonempty normalized records, an approved account mapping, and a source name");
  const seenSource = new Set(), seenAccounts = new Set(), mapping = new Map();
  for (const entry of mappings) {
    if (!entry || typeof entry.datasetStudentId !== "string" || !entry.datasetStudentId.trim() || !/^[a-fA-F0-9]{24}$/.test(entry.accountId || "")) throw new Error("Invalid account mapping");
    const id = entry.datasetStudentId.trim(), accountId = entry.accountId.toLowerCase();
    if (mapping.has(id) || seenAccounts.has(accountId)) throw new Error("Duplicate source or account mapping");
    mapping.set(id, accountId); seenAccounts.add(accountId);
  }
  return rows.map((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row) || Object.keys(row).some((key) => !["datasetStudentId", "academicLevel", "semesters", "studyPlan", "demoSnapshot"].includes(key))) throw new Error("Unexpected normalized record fields; verification and account fields cannot come from the dataset");
    const id = typeof row.datasetStudentId === "string" ? row.datasetStudentId.trim() : "";
    if (!id || !mapping.has(id) || seenSource.has(id)) throw new Error("Unmapped or duplicate dataset student identifier");
    seenSource.add(id);
    if (!Array.isArray(row.semesters) || !row.semesters.length) throw new Error("Each student requires recorded semesters");
    const semesterNames = new Set();
    for (const semester of row.semesters) {
      if (!semester || typeof semester.semester !== "string" || semesterNames.has(semester.semester.trim()) || !Array.isArray(semester.courses)) throw new Error("Missing or duplicate semester");
      semesterNames.add(semester.semester.trim());
      const courseCodes = new Set();
      for (const course of semester.courses) {
        if (!course || typeof course.courseCode !== "string" || courseCodes.has(course.courseCode.trim().toUpperCase()) || typeof course.creditHours !== "number" || !Number.isFinite(course.creditHours)) throw new Error("Invalid or duplicate course within a semester");
        courseCodes.add(course.courseCode.trim().toUpperCase());
      }
      for (const key of ["semesterGPA", "cgpa", "lcgpa"]) if (semester[key] !== undefined && semester[key] !== null && (typeof semester[key] !== "number" || !Number.isFinite(semester[key]) || semester[key] < 0)) throw new Error("Invalid GPA");
    }
    if (row.demoSnapshot) {
      const snapshot = row.demoSnapshot;
      if (typeof snapshot !== "object" || Array.isArray(snapshot) || Object.keys(snapshot).some((key) => !["academicYear", "attendancePercentage", "englishRequirementMet", "warningMessages", "eligibilityIsOfficialDecision", "riskBandIsModelPrediction"].includes(key)) || snapshot.eligibilityIsOfficialDecision !== false || snapshot.riskBandIsModelPrediction !== false || typeof snapshot.englishRequirementMet !== "boolean") throw new Error("Invalid or officially verified demo snapshot");
    }
    const accountId = mapping.get(id);
    // The account ObjectId is also the demo document _id, making reruns insert-only and idempotent.
    const document = new Model({ ...row, _id: accountId, studentId: accountId, sourceKind: "demo", sourceName,
      verified: false, studyPlanVerified: false, completedStages: [],
      importHash: crypto.createHash("sha256").update(JSON.stringify(row)).digest("hex") });
    const invalid = document.validateSync();
    if (invalid) throw new Error("Invalid academic record: " + invalid.message);
    return document.toObject();
  });
};

const run = async (argv) => {
  const [dataPath, mappingPath, ...flags] = argv;
  if (!dataPath || !mappingPath) throw new Error("Usage: node scripts/importAcademicDemo.js normalized.json approved-mapping.json [--apply --confirm-reviewed-import]");
  if (flags.some((flag) => !["--apply", "--confirm-reviewed-import"].includes(flag))) throw new Error("Unknown import option");
  const apply = flags.includes("--apply");
  if (apply && !flags.includes("--confirm-reviewed-import")) throw new Error("Review the source structure and confirm the account mapping/import strategy before applying");
  const { DemoAcademicRecordModel, AcademicRecordModel, UserModel, connectDatabase } = require("../index");
  const rows = JSON.parse(fs.readFileSync(path.resolve(dataPath), "utf8"));
  const mappings = JSON.parse(fs.readFileSync(path.resolve(mappingPath), "utf8"));
  const documents = planImport(rows, mappings, path.basename(dataPath), DemoAcademicRecordModel);
  console.log(JSON.stringify({ mode: apply ? "apply" : "validation-only", validRecords: documents.length, verification: "DEMO ? NOT OFFICIALLY VERIFIED" }));
  if (!apply) return; // Validation never connects to MongoDB or creates indexes/records.
  mongoose.set("autoIndex", false); mongoose.set("autoCreate", false);
  try {
    await connectDatabase();
    // Validate every trusted account link before the first insert. Never infer identity from email/name/self-entered student IDs.
    for (const document of documents) {
      const account = await UserModel.findOne({ _id: document.studentId, role: "student" }).select("_id").lean();
      if (!account) throw new Error("Approved account mapping refers to a missing or non-student account");
    }
    let inserted = 0, skipped = 0;
    for (const document of documents) {
      if (await AcademicRecordModel.exists({ studentId: document.studentId }) || await DemoAcademicRecordModel.exists({ studentId: document.studentId })) { skipped++; continue; }
      try { await DemoAcademicRecordModel.collection.insertOne(document); inserted++; }
      catch (error) { if (error.code === 11000) skipped++; else throw error; }
    }
    console.log(JSON.stringify({ inserted, skipped, collection: "academic_demo_records", existingRecordsUpdated: 0 }));
  } finally { await mongoose.disconnect(); }
};
if (require.main === module) run(process.argv.slice(2)).catch((error) => { console.error(error.message); process.exitCode = 1; });
module.exports = { planImport, run };
