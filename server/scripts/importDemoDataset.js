// Standalone dataset audit/import. Does not load the app, authentication, or Mongoose models.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { normalizePackage, readPackage } = require("./normalizeUtasDemo");
const SPECS = [
  ["departments", "departmentId"], ["majors", "majorId"], ["courses", "courseCode"],
  ["study_plans", "planId"], ["students", "studentId"], ["academic_records", "studentId"],
  ["transcripts", "studentId", "courseCode", "semester"], ["ml_demo_features", "studentId"],
];
const collectionName = (name) => name === "ml_demo_features" ? "demo_ml_features" : "demo_" + name;
const REQUIRED = {
  departments: "departmentId department branch isDemo",
  majors: "majorId department major isDemo",
  students: "studentId name email role branch department major majorId academicLevel academicYear currentSemester verified academicRecordVerified isDemo hasLoginAccount",
  academic_records: "studentId studentEmail majorId academicLevel academicYear semester cgpa lcgpa sgpa attendancePercentage creditsAttempted creditsPassed creditsRequiredForCurrentLevel creditsRemainingForCurrentLevel registeredCourses completedCourses failedCourses academicWarnings englishRequirementMet completedAllRequiredCoursesForLevel meetsNextLevelGpaThreshold eligibleToTransitionInDemo illustrativeRiskBand isDemo verified riskBandIsModelPrediction eligibilityIsOfficialDecision",
  courses: "courseCode courseName majorId department major level credits semesterSuggested prerequisites isDemo isOfficialCourse",
  study_plans: "planId majorId department major branch isDemo verified creditTargets courseCodes sourceStatus",
  transcripts: "studentId courseCode courseName level credits gradePoints grade status semester isDemo",
  ml_demo_features: "studentId department major academicLevel cgpa lcgpa sgpa attendancePercentage creditsAttempted creditsPassed failedCourseCount riskBandRuleBasedDemo isDemo isTrainedModelOutput",
};
const fail = (message) => { throw new Error(message); };
const unsafeKeys = (value) => {
  if (!value || typeof value !== "object") return false;
  return Object.entries(value).some(([key, item]) => key.startsWith("$") || key.includes(".") || ["__proto__", "constructor", "prototype"].includes(key) || unsafeKeys(item));
};
const parseCsv = (source) => {
  const rows = []; let row = [], cell = "", quoted = false;
  source = source.replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i++) {
    const char = source[i];
    if (char === '"') { if (quoted && source[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted; }
    else if (char === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && source[i + 1] === "\n") i++;
      row.push(cell); if (row.some((value) => value !== "")) rows.push(row); row = []; cell = "";
    } else cell += char;
  }
  if (quoted) fail("Unterminated CSV quote");
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
};
const csvMatches = (actual, expected) => {
  if (expected === null || expected === undefined) return actual === "";
  if (typeof expected === "boolean") return actual.toLowerCase() === String(expected);
  if (typeof expected === "number") return actual.trim() !== "" && Number(actual) === expected;
  if (typeof expected === "object") { try { return JSON.stringify(JSON.parse(actual)) === JSON.stringify(expected); } catch { return false; } }
  return actual === expected;
};
const auditDataset = (directory) => {
  const data = readPackage(directory);
  const normalized = normalizePackage(data); // Existing strict course/credit/GPA/registration validation.
  const datasets = Object.fromEntries(SPECS.map(([name]) => [name, JSON.parse(fs.readFileSync(path.join(directory, name + ".json"), "utf8"))]));
  const manifest = data.manifest;
  const rules = JSON.parse(fs.readFileSync(path.join(directory, "progression_rules.json"), "utf8"));
  if (rules.isDemo !== true || rules.officialDecision !== false || rules.diplomaToAdvancedDiploma?.englishRequirementMustBeMet !== true || rules.advancedDiplomaToBachelor?.englishRequirementMustBeMet !== true) fail("Missing demo rule/English requirement safeguards");
  if (manifest.studentEmailsAreFictional !== true || manifest.noAuthenticationEnabled !== true) fail("Dataset must have fictional emails and no authentication accounts");
  const warnings = [], files = [], plans = [];
  for (const [name, ...keys] of SPECS) {
    const rows = datasets[name], seen = new Set();
    if (!Array.isArray(rows) || !rows.length) fail(name + " must contain records");
    for (const row of rows) {
      if (!row || typeof row !== "object" || Array.isArray(row) || unsafeKeys(row) || row.isDemo !== true) fail("Invalid demo document in " + name);
      for (const field of REQUIRED[name].split(" ")) if (row[field] === undefined || row[field] === null || (typeof row[field] === "string" && !row[field].trim())) fail("Missing required field " + name + "." + field);
      for (const field of ["verified", "academicRecordVerified", "hasLoginAccount", "isOfficialCourse", "isTrainedModelOutput", "riskBandIsModelPrediction", "eligibilityIsOfficialDecision"]) if (row[field] !== undefined && row[field] !== false) fail("Unsafe verification/authentication flag in " + name);
      for (const field of keys) if (typeof row[field] !== "string" || !row[field].trim()) fail("Invalid identifier in " + name);
      const identity = JSON.stringify(keys.map((key) => row[key].trim().toUpperCase()));
      if (seen.has(identity)) fail("Duplicate natural identifier in " + name);
      seen.add(identity);
    }
    const csvPath = path.join(directory, name + ".csv"); let csv = "not supplied";
    if (fs.existsSync(csvPath)) {
      const [headers, ...csvRows] = parseCsv(fs.readFileSync(csvPath, "utf8"));
      if (!headers || headers.length !== new Set(headers).size || csvRows.length !== rows.length || headers.length !== Object.keys(rows[0]).length || headers.some((field) => !Object.hasOwn(rows[0], field))) fail("CSV structure/count mismatch in " + name);
      csvRows.forEach((cells, index) => {
        if (cells.length !== headers.length || headers.some((field, column) => !csvMatches(cells[column], rows[index][field]))) fail("CSV/JSON content mismatch in " + name + " row " + (index + 2));
      });
      csv = "matches JSON (all cells)";
    }
    files.push({ file: name + ".json", rows: rows.length, fields: Object.keys(rows[0]), duplicates: 0, csv });
    const collection = collectionName(name);
    plans.push({ collection, keys, documents: rows.map((row) => ({ ...row, _id: "utas-demo:" + name + ":" + crypto.createHash("sha256").update(JSON.stringify(keys.map((key) => row[key].trim().toUpperCase()))).digest("hex"), isDemo: true, verified: false, demoNotice: "DEMO - NOT OFFICIALLY VERIFIED" })) });
  }
  const departments = new Set(datasets.departments.map((row) => row.department));
  const majors = new Map(datasets.majors.map((row) => [row.majorId, row]));
  const students = new Map(datasets.students.map((row) => [row.studentId, row]));
  const records = new Map(datasets.academic_records.map((row) => [row.studentId, row]));
  for (const row of datasets.majors) if (!departments.has(row.department)) fail("Major references an unknown department");
  for (const name of ["students", "courses", "study_plans"]) for (const row of datasets[name]) {
    const major = majors.get(row.majorId);
    if (!major || major.major !== row.major || major.department !== row.department) fail("Major/department reference mismatch in " + name);
  }
  const featureIds = new Set();
  for (const row of datasets.ml_demo_features) {
    const student = students.get(row.studentId), record = records.get(row.studentId);
    if (!student || !record || featureIds.has(row.studentId) || row.major !== student.major || row.department !== student.department) fail("Invalid feature-to-student linkage");
    featureIds.add(row.studentId);
    for (const key of ["cgpa", "lcgpa", "sgpa", "academicLevel", "attendancePercentage", "creditsAttempted", "creditsPassed"]) if (row[key] !== record[key]) fail("Feature/summary mismatch: " + key);
    if (row.failedCourseCount !== record.failedCourses.length) fail("Feature failed-course count mismatch");
  }
  if (featureIds.size !== students.size) fail("Missing ML feature rows");
  if (manifest.departmentsCount !== datasets.departments.length || manifest.majorCount !== datasets.majors.length) fail("Manifest department/major count mismatch");
  const catalog = new Map(datasets.courses.map((row) => [row.courseCode, row]));
  for (const course of datasets.courses) for (const prerequisite of course.prerequisites) if (!catalog.has(prerequisite) || catalog.get(prerequisite).majorId !== course.majorId) fail("Invalid course prerequisite");
  const missingPhones = datasets.students.filter((row) => !row.phone).length;
  if (missingPhones) warnings.push(missingPhones + " missing phone numbers; optional and intentionally not fabricated");
  warnings.push("Fictional student emails and absent passwords are intentional; do not create login accounts or send OTP emails");
  warnings.push("Transcript history has no per-semester GPA; current GPA/LCGPA/SGPA comes from academic summaries");
  warnings.push("Demo rules, English flags, risk labels, curricula and credits are not official decisions or trained predictions");
  const version = String(manifest.version);
  for (const [collection, row] of [["demo_dataset_manifests", manifest], ["demo_progression_rules", rules]]) {
    if (unsafeKeys(row)) fail("Unsafe metadata field");
    plans.push({ collection, keys: ["datasetVersion"], documents: [{ ...row, _id: "utas-demo:" + collection + ":" + version, datasetVersion: version, isDemo: true, verified: false, demoNotice: "DEMO - NOT OFFICIALLY VERIFIED" }] });
  }
  return { plans, report: { datasetStructurallyReady: true, databaseReadiness: "not checked", files, metadataFiles: ["manifest.json", "progression_rules.json"], reviewedTextFiles: ["README.md", "seed_demo_collections.js"], validation: normalized.report, duplicateStudentIds: 0, missingRequiredFields: 0, warnings, collectionPlan: plans.map(({ collection, documents }) => ({ collection, documents: documents.length })), databaseWrites: 0 } };
};
const connectionConfig = () => {
  const dotenv = require("dotenv");
  const env = dotenv.parse(fs.readFileSync(path.resolve(__dirname, "../.env")));
  const uri = process.env.MONGO_URI || env.MONGO_URI;
  if (!uri) fail("MONGO_URI is not configured");
  const parsed = new URL(uri), database = decodeURIComponent(parsed.pathname.slice(1));
  if (!["mongodb:", "mongodb+srv:"].includes(parsed.protocol) || !database || database.includes("/")) fail("MONGO_URI must specify an explicit database name");
  return { uri, database, publicInfo: { protocol: parsed.protocol, host: parsed.hostname, database, credentialsConfigured: Boolean(parsed.username && parsed.password) } };
};
const inspectDatabase = async (db, plans) => {
  const names = (await db.listCollections({}, { nameOnly: true }).toArray()).map((row) => row.name).sort();
  const demoCollections = [];
  for (const { collection } of plans) if (names.includes(collection)) demoCollections.push({ collection, count: await db.collection(collection).countDocuments({}), indexes: (await db.collection(collection).listIndexes().toArray()).map((index) => ({ name: index.name, key: index.key, unique: Boolean(index.unique) })) });
  return { collections: names, demoCollections, databaseWrites: 0 };
};
const applyPlan = async (db, plans) => {
  const allowed = new Set([...SPECS.map(([name]) => collectionName(name)), "demo_dataset_manifests", "demo_progression_rules"]);
  // Validate the complete destination allowlist before the first operation.
  if (plans.some((plan) => !allowed.has(plan.collection) || !plan.collection.startsWith("demo_"))) fail("Refusing a non-demo collection");
  let inserted = 0, skipped = 0;
  for (const { collection, keys, documents } of plans) for (const document of documents) {
    const target = db.collection(collection);
    const naturalKey = Object.fromEntries(keys.map((key) => [key, document[key]]));
    if (await target.findOne({ $or: [{ _id: document._id }, naturalKey] }, { projection: { _id: 1 } })) { skipped++; continue; }
    try { await target.insertOne(document); inserted++; }
    catch (error) { if (error.code === 11000) skipped++; else throw error; }
  }
  return { inserted, skipped, updated: 0, deleted: 0 };
};
const run = async (argv) => {
  const args = [...argv]; const directory = args[0] && !args[0].startsWith("--") ? args.shift() : path.resolve(__dirname, "../dataset");
  const allowed = new Set(["--dry-run", "--check-db", "--apply", "--confirm-demo-import", "--database"]);
  let databaseConfirmation;
  for (let i = 0; i < args.length; i++) { if (!allowed.has(args[i])) fail("Unknown option"); if (args[i] === "--database") { databaseConfirmation = args[++i]; if (!databaseConfirmation || databaseConfirmation.startsWith("--")) fail("Missing database confirmation"); } }
  const apply = args.includes("--apply"), check = args.includes("--check-db");
  if (apply && (check || args.includes("--dry-run") || !args.includes("--confirm-demo-import") || !databaseConfirmation)) fail("Apply requires --confirm-demo-import --database NAME and cannot be combined with read-only flags");
  const { plans, report } = auditDataset(directory);
  console.log(JSON.stringify(report, null, 2));
  if (!apply && !check) return report;
  const config = connectionConfig();
  console.log(JSON.stringify({ connection: config.publicInfo, mode: apply ? "apply" : "read-only metadata" }));
  if (apply && config.database !== databaseConfirmation) fail("Database confirmation does not match MONGO_URI");
  const { MongoClient } = require("mongoose").mongo;
  const client = new MongoClient(config.uri, { serverSelectionTimeoutMS: 8000, connectTimeoutMS: 8000, socketTimeoutMS: 8000 });
  try {
    await client.connect(); const db = client.db(config.database);
    const metadata = await inspectDatabase(db, plans); console.log(JSON.stringify(metadata));
    if (apply) console.log(JSON.stringify(await applyPlan(db, plans)));
    return { ...report, database: metadata };
  } finally { await client.close(); }
};
if (require.main === module) run(process.argv.slice(2)).catch((error) => { console.error(JSON.stringify({ error: error.name, code: error.code || null, message: /Mongo|Network|ServerSelection/.test(error.name) || error.code ? "MongoDB inspection/operation failed; no connection secrets printed" : error.message })); process.exitCode = 1; });
module.exports = { auditDataset, parseCsv, applyPlan, inspectDatabase, connectionConfig, run };
