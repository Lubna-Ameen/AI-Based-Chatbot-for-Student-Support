// Local-development-only, insert-only demo account provisioning. Never runs on app startup.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const mongoose = require("mongoose");
const { auditDataset, parseCsv, connectionConfig } = require("./importDemoDataset");
const { normalizePackage, readPackage } = require("./normalizeUtasDemo");
const { planImport } = require("./importAcademicDemo");
const { isUtasStudentEmail } = require("../../client/src/utils/studentEmail");
const ROOT = path.resolve(__dirname, "../..");
const CSV = path.join(ROOT, "server/database/demo_credentials.csv");
const REPORT = path.join(ROOT, "server/database/demo_provisioning_report.json");
const fail = (message) => { const error = new Error(message); error.publicMessage = message; throw error; };
const sourceInput = (directory = path.join(ROOT, "server/dataset")) => {
  auditDataset(directory);
  const data = readPackage(directory);
  const { records } = normalizePackage(data);
  if (data.students.length !== 174) fail("Expected all 174 reviewed synthetic students");
  const seen = new Set();
  for (const student of data.students) {
    if (!isUtasStudentEmail(student.email) || student.email !== student.email.trim().toLowerCase() || seen.has(student.email) || student.hasLoginAccount !== false) fail("Invalid, noncanonical or duplicate dataset email");
    seen.add(student.email);
  }
  return { students: data.students, records, source: data.manifest.datasetName + "@" + data.manifest.version };
};
const credentialsFor = (students, filename = CSV) => {
  if (!fs.readFileSync(path.join(ROOT, ".gitignore"), "utf8").includes("/server/database/demo_credentials.csv")) fail("Credentials must be ignored by Git before generation");
  if (fs.existsSync(filename)) {
    const [headers, ...rows] = parseCsv(fs.readFileSync(filename, "utf8"));
    if (JSON.stringify(headers) !== JSON.stringify(["studentId", "email", "temporaryPassword"]) || rows.length !== students.length) fail("Saved credentials do not match the reviewed dataset; refusing to overwrite or reset passwords");
    const byId = new Map(), passwords = new Set();
    for (const row of rows) {
      const student = students.find((entry) => entry.studentId === row[0]);
      if (row.length !== 3 || !student || row[1] !== student.email || row[2].length < 20 || byId.has(row[0]) || passwords.has(row[2])) fail("Saved credentials contain an invalid mapping or duplicate password");
      byId.set(row[0], { studentId: row[0], email: row[1], temporaryPassword: row[2] }); passwords.add(row[2]);
    }
    return { rows: students.map((student) => byId.get(student.studentId)), reused: true };
  }
  const passwords = new Set();
  const rows = students.map((student) => {
    let password; do { password = "Tmp_" + crypto.randomBytes(24).toString("base64url") + "aA1!"; } while (passwords.has(password));
    passwords.add(password); return { studentId: student.studentId, email: student.email, temporaryPassword: password };
  });
  const quote = (value) => '"' + value.replace(/"/g, '""') + '"';
  const csv = "studentId,email,temporaryPassword\r\n" + rows.map((row) => [row.studentId, row.email, row.temporaryPassword].map(quote).join(",")).join("\r\n") + "\r\n";
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  let file;
  try { file = fs.openSync(filename, "wx", 0o600); fs.writeFileSync(file, csv, "utf8"); fs.fsyncSync(file); }
  catch (error) { if (error.code === "EEXIST") return credentialsFor(students, filename); throw error; }
  finally { if (file !== undefined) fs.closeSync(file); }
  return { rows, reused: false };
};
const ownedAccount = (account, student, source) => account && account.isDemo === true && account.role === "student" && account.demoAccountSource === source && account.demoDatasetStudentId === student.studentId && account.studentId === student.studentId && account.email === student.email;
const matchesSource = (actual, expected) => {
  if (Array.isArray(expected)) return Array.isArray(actual) && actual.length === expected.length && expected.every((value, index) => matchesSource(actual[index], value));
  if (expected && typeof expected === "object") return actual && Object.entries(expected).every(([key, value]) => matchesSource(actual[key], value));
  return actual === expected;
};
const preflight = async (db, input, credentials) => {
  const ids = input.students.map((student) => student.studentId), emails = input.students.map((student) => student.email);
  const stableId = (id) => new mongoose.Types.ObjectId(crypto.createHash("sha256").update("utas-demo-account:" + input.source + ":" + id).digest("hex").slice(0, 24));
  const accounts = await db.collection("users").find({ $or: [{ email: { $in: emails } }, { studentId: { $in: ids } }, { demoDatasetStudentId: { $in: ids } }, { _id: { $in: ids.map(stableId) } }] }, { collation: { locale: "en", strength: 2 } }).toArray();
  const errors = [], pairs = [];
  for (const student of input.students) {
    const candidates = accounts.filter((account) => String(account.email || "").toLowerCase() === student.email || account.studentId === student.studentId || account.demoDatasetStudentId === student.studentId || String(account._id) === String(stableId(student.studentId)));
    if (candidates.length > 1 || (candidates.length === 1 && !ownedAccount(candidates[0], student, input.source))) { errors.push("Account/email conflict for " + student.studentId + "; existing account will not be changed"); continue; }
    const credential = credentials.find((row) => row.studentId === student.studentId);
    if (!credential || credential.email !== student.email) { errors.push("Missing credential mapping for " + student.studentId); continue; }
    const account = candidates[0];
    if (account && (!/^\$2[aby]\$/.test(account.password || "") || !await bcrypt.compare(credential.temporaryPassword, account.password))) { errors.push("Saved credential does not match existing demo account " + student.studentId + "; no password reset performed"); continue; }
    pairs.push({ student, credential, account, accountId: account?._id || stableId(student.studentId) });
  }
  if (errors.length) fail(errors.join("; "));
  const accountIds = pairs.map((pair) => pair.accountId);
  if (await db.collection("academic_records").findOne({ studentId: { $in: accountIds } }, { projection: { _id: 1 } })) fail("An official academic record already exists for a proposed demo account; refusing to shadow it");
  const existing = await db.collection("academic_demo_records").find({ $or: [{ studentId: { $in: accountIds } }, { datasetStudentId: { $in: ids } }] }).toArray();
  for (const pair of pairs) {
    const expected = input.records.find((row) => row.datasetStudentId === pair.student.studentId);
    if (!expected) fail("Missing normalized academic record for " + pair.student.studentId);
    const linked = existing.filter((record) => String(record.studentId) === String(pair.accountId) || record.datasetStudentId === pair.student.studentId);
    if (linked.length > 1 || (linked.length && (String(linked[0].studentId) !== String(pair.accountId) || linked[0].sourceKind !== "demo" || linked[0].verified !== false || linked[0].studyPlanVerified !== false || !matchesSource(linked[0], expected)))) fail("Academic linkage/content conflict for " + pair.student.studentId + "; no existing record will be changed");
    pair.existingAcademic = linked[0];
  }
  const indexes = await db.collection("users").listIndexes().toArray();
  pairs.needsEmailIndex = !indexes.some((index) => index.unique === true && index.key?.email === 1 && Object.keys(index.key).length === 1);
  if (pairs.needsEmailIndex) {
    const duplicates = await db.collection("users").aggregate([{ $group: { _id: { $ifNull: ["$email", null] }, count: { $sum: 1 } } }, { $match: { count: { $gt: 1 } } }, { $limit: 1 }]).toArray();
    if (duplicates.length) fail("Existing duplicate emails prevent the schema-declared unique index; no student documents changed");
  }
  return pairs;
};
const provision = async (db, input, credentials, models, progress = () => {}) => {
  const pairs = await preflight(db, input, credentials); // Validate the entire batch before the first insert.
  const mappings = pairs.map((pair) => ({ datasetStudentId: pair.student.studentId, accountId: String(pair.accountId) }));
  const documents = planImport(input.records, mappings, "UTAS synthetic dataset - local demo accounts", models.Academic);
  if (pairs.needsEmailIndex) {
    await db.collection("users").createIndex({ email: 1 }, { unique: true, name: "email_1" });
    progress({ phase: "created existing schema-declared unique email index", accountsCreated: 0, successfullyLinked: 0 });
  }
  const result = { accountsCreated: 0, accountsReused: 0, academicRecordsInserted: 0, successfullyLinked: 0, errors: [] };
  try {
  for (const pair of pairs) {
    if (!pair.account) {
      const user = new models.User({ _id: pair.accountId, name: pair.student.name, email: pair.student.email, password: await bcrypt.hash(pair.credential.temporaryPassword, 12),
        studentId: pair.student.studentId, role: "student", phoneNumber: "", program: pair.student.major, department: pair.student.department, academicYear: pair.student.academicYear,
        isDemo: true, demoDatasetStudentId: pair.student.studentId, demoAccountSource: input.source, isVerified: true, verified: true });
      const invalid = user.validateSync(); if (invalid) fail("Demo account schema validation failed before insert");
      try { await db.collection("users").insertOne(user.toObject()); result.accountsCreated++; }
      catch (error) {
        if (error.code !== 11000) throw error;
        const existing = await db.collection("users").findOne({ _id: pair.accountId });
        if (!ownedAccount(existing, pair.student, input.source) || !await bcrypt.compare(pair.credential.temporaryPassword, existing.password)) fail("Concurrent account conflict; no account overwritten");
        result.accountsReused++;
      }
    } else result.accountsReused++;
    const academic = documents.find((record) => record.datasetStudentId === pair.student.studentId);
    if (!pair.existingAcademic) {
      try { await db.collection("academic_demo_records").insertOne(academic); result.academicRecordsInserted++; }
      catch (error) {
        if (error.code !== 11000) throw error;
        const existing = await db.collection("academic_demo_records").findOne({ studentId: pair.accountId });
        if (!existing || !matchesSource(existing, input.records.find((row) => row.datasetStudentId === pair.student.studentId)) || existing.sourceKind !== "demo" || existing.verified !== false) fail("Concurrent academic linkage conflict; no record overwritten");
      }
    }
    result.successfullyLinked++;
    if (result.successfullyLinked % 25 === 0) progress({ phase: "provisioning", ...result });
  }
  } catch (error) { error.provisioningResult = result; throw error; }
  return result;
};
const verifyLive = async (uri, database, credentials, input) => {
  // Exercise the EXISTING login and academic endpoints against the actual inserted accounts.
  mongoose.set("autoIndex", false); mongoose.set("autoCreate", false);
  const { app } = require("../index");
  await mongoose.connect(uri, { dbName: database, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 8000 });
  const request = require("supertest"), checked = [];
  try {
    for (const credential of credentials.slice(0, 2)) {
      const agent = request.agent(app);
      try {
        const login = await agent.post("/login").send({ email: credential.email, password: credential.temporaryPassword });
        if (login.status !== 200 || login.body.user?.email !== credential.email || JSON.stringify(login.body).includes(credential.temporaryPassword)) fail("Live demo login verification failed");
        const view = await agent.get("/student/me");
        const record = view.body.student?.academicRecord;
        if (view.status !== 200 || record?.datasetStudentId !== credential.studentId || String(record.studentId) !== String(login.body.user._id) || record.verified !== false || view.body.progress?.academicJourneyVerified !== false) fail("Live student academic isolation verification failed");
        const expected = input.records.find((row) => row.datasetStudentId === credential.studentId);
        if (!matchesSource(record, expected)) fail("Live grades/course/plan mapping differs from the source");
        const progress = await agent.get("/student/academic-progress");
        const other = credentials.find((row) => row.studentId !== credential.studentId);
        const forbidden = await agent.get("/student/academic-progress").query({ email: other.email });
        if (progress.status !== 200 || String(progress.body.student?._id) !== String(login.body.user._id) || forbidden.status !== 403) fail("Live cross-student authorization verification failed");
        checked.push(credential.studentId);
      } finally { await agent.post("/student/auth/logout").send({}); }
    }
  } finally { await mongoose.disconnect(); }
  return { liveLoginsVerified: checked.length, isolatedStudentIds: checked };
};
// Same Atlas host fallback already used by the application's existing connection helper.
// This changes no DNS, TLS settings, environment files, or database target.
const openDatabase = async (config) => {
  const { MongoClient } = mongoose.mongo;
  const options = { serverSelectionTimeoutMS: 8000, connectTimeoutMS: 8000, socketTimeoutMS: 15000 };
  let client = new MongoClient(config.uri, options);
  try { await client.connect(); return { client, uri: config.uri }; }
  catch (error) {
    await client.close();
    const source = new URL(config.uri);
    if (source.protocol !== "mongodb+srv:" || source.hostname !== "cluster0.uvgfguu.mongodb.net") throw error;
    const hosts = ["ac-qa5oois-shard-00-00.uvgfguu.mongodb.net:27017", "ac-qa5oois-shard-00-01.uvgfguu.mongodb.net:27017", "ac-qa5oois-shard-00-02.uvgfguu.mongodb.net:27017"].join(",");
    const parameters = new URLSearchParams(source.search);
    parameters.set("tls", "true"); if (!parameters.has("authSource")) parameters.set("authSource", "admin");
    const uri = "mongodb://" + source.username + ":" + source.password + "@" + hosts + source.pathname + "?" + parameters;
    console.log(JSON.stringify({ phase: "retrying existing application's direct Atlas fallback", database: config.database, tlsValidation: true }));
    client = new MongoClient(uri, options);
    try { await client.connect(); return { client, uri }; }
    catch (fallbackError) { await client.close(); throw fallbackError; }
  }
};
const run = async (args) => {
  if (process.env.NODE_ENV === "production") fail("Demo credential generation/provisioning is local development only");
  if (args.some((arg) => !["--prepare", "--apply", "--verify-live"].includes(arg)) || !args.length || (args.includes("--prepare") && args.includes("--apply")) || (args.includes("--verify-live") && !args.includes("--apply"))) fail("Use --prepare, or --apply [--verify-live]");
  const input = sourceInput();
  const credentials = credentialsFor(input.students);
  const status = { datasetStudents: input.students.length, credentialsFile: CSV, credentialsPrepared: credentials.rows.length, credentialsReused: credentials.reused, accountsCreated: 0, successfullyLinked: 0, liveLoginsVerified: 0, errors: [] };
  const save = () => fs.writeFileSync(REPORT, JSON.stringify(status, null, 2));
  save(); console.log(JSON.stringify({ phase: "credentials prepared locally", ...status }));
  if (!args.includes("--apply")) return status;
  const config = connectionConfig();
  let client;
  try {
    const connection = await openDatabase(config); client = connection.client;
    mongoose.set("autoIndex", false); mongoose.set("autoCreate", false);
    const { UserModel, DemoAcademicRecordModel } = require("../index");
    Object.assign(status, await provision(client.db(config.database), input, credentials.rows, { User: UserModel, Academic: DemoAcademicRecordModel }, (progress) => { Object.assign(status, progress); save(); console.log(JSON.stringify(progress)); }));
    save();
    if (args.includes("--verify-live")) Object.assign(status, await verifyLive(connection.uri, config.database, credentials.rows, input));
    status.phase = "finished"; save(); console.log(JSON.stringify(status)); return status;
  } catch (error) {
    if (error.provisioningResult) Object.assign(status, error.provisioningResult);
    status.errors.push(error.publicMessage || ("MongoDB operation failed: " + (error.code || error.name))); save();
    console.error(JSON.stringify(status)); throw error;
  } finally { if (client) await client.close(); }
};
if (require.main === module) run(process.argv.slice(2)).catch((error) => { console.error(error.publicMessage || "Demo provisioning failed; credentials and connection secrets were not printed"); process.exitCode = 1; });
module.exports = { sourceInput, credentialsFor, ownedAccount, matchesSource, preflight, provision, verifyLive, openDatabase, run };
