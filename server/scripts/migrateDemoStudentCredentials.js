// One-time local synthetic-account migration. Preflight is read-only, updates are
// transactional, local artifacts are backed up, and --recover rolls the batch back.
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const mongoose = require("mongoose");
const request = require("supertest");
const { isDeepStrictEqual } = require("util");
const { EJSON } = mongoose.mongo.BSON;
const { sourceInput, matchesSource, openDatabase } = require("./provisionDemoStudents");
const { connectionConfig, parseCsv, auditDataset } = require("./importDemoDataset");

const ROOT = path.resolve(__dirname, "../..");
const DATA = path.join(ROOT, "server/dataset");
const DATABASE_DIR = path.join(ROOT, "server/database");
const CSV = path.join(DATABASE_DIR, "demo_credentials.csv");
const GITIGNORE = path.join(ROOT, ".gitignore");
const CSV_TEMP = CSV + ".migration.tmp";
const LOCAL_DATA_FILES = [
  "students.json", "students.csv",
  "academic_records.json", "academic_records.csv",
  "transcripts.json", "transcripts.csv",
  "ml_demo_features.json", "ml_demo_features.csv",
];
const SOURCE_COLLECTIONS = [
  { name: "demo_students", sourceName: "students", expectedCount: 174, emails: ["email"] },
  { name: "demo_academic_records", sourceName: "academic_records", expectedCount: 174, emails: ["studentEmail"] },
  { name: "demo_transcripts", sourceName: "transcripts", emails: [] },
  { name: "demo_ml_features", sourceName: "ml_demo_features", emails: [] },
];
const fail = (message) => { const error = new Error(message); error.publicMessage = message; throw error; };
const mapConcurrent = async (items, limit, iteratee) => {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (true) {
      const index = cursor++;
      if (index >= items.length) return;
      results[index] = await iteratee(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
};
const clone = (value) => EJSON.deserialize(EJSON.serialize(value));
const same = (left, right) => isDeepStrictEqual(EJSON.serialize(left), EJSON.serialize(right));
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");
const quoteCsv = (value) => '"' + String(value).replace(/"/g, '""') + '"';
const renderCsv = (rows) =>
  "studentId,email,temporaryPassword\r\n" +
  rows.map((row) => [row.studentId, row.email, row.temporaryPassword].map(quoteCsv).join(",")).join("\r\n") +
  "\r\n";
const passwordValid = (password) =>
  password.length >= 6 &&
  (password.match(/[0-9]/g) || []).length >= 4 &&
  /[A-Z]/.test(password) &&
  /[a-z]/.test(password) &&
  /[^A-Za-z0-9]/.test(password);

const passwordFromStudentId = (studentId) => "UTAS@" + String(studentId).toLowerCase();

const runPasswordOnlyPreflight = async (db) => {
  const input = sourceInput();
  if (input.students.length !== 174) fail("Expected exactly 174 synthetic students; no writes performed.");
  const ids = input.students.map((student) => student.studentId);
  const emails = input.students.map((student) => String(student.email || "").toLowerCase());
  if (new Set(ids).size !== 174 || new Set(emails).size !== 174 ||
      input.students.some((student, index) =>
        !/^26[SJ]\d{5}$/.test(student.studentId) ||
        student.email.toLowerCase() !== student.studentId.toLowerCase() + "@utas.edu.om" ||
        student.isDemo !== true || student.verified !== false ||
        student.academicRecordVerified !== false || student.hasLoginAccount !== false ||
        !passwordValid(passwordFromStudentId(student.studentId)) ||
        emails[index] !== student.email.toLowerCase()
      )) fail("Synthetic source identities, markers, or derived password requirements failed; no writes performed.");

  const credentials = readCredentials();
  const credentialById = new Map(credentials.map((row) => [row.studentId, row]));
  if (credentials.length !== 174 || credentials.some((row) =>
    !ids.includes(row.studentId) || row.email !== row.studentId.toLowerCase() + "@utas.edu.om"
  )) fail("Credentials CSV identities do not match the confirmed synthetic dataset; no writes performed.");
  const source = input.source;
  const accounts = await collectDocs(db, "users", { isDemo: true, role: "student", demoAccountSource: source });
  if (accounts.length !== 174) fail("The verified Demo source marker does not identify exactly 174 accounts; no writes performed.");
  const accountById = new Map(accounts.map((account) => [account.studentId, account]));
  const accountObjectIds = new Set(accounts.map((account) => String(account._id)));
  if (accountById.size !== 174 || accountObjectIds.size !== 174) fail("Synthetic account identifiers are ambiguous; no writes performed.");
  for (const student of input.students) {
    const account = accountById.get(student.studentId);
    const credential = credentialById.get(student.studentId);
    if (!account || !credential || account.isDemo !== true || account.role !== "student" ||
        account.demoAccountSource !== source || account.demoDatasetStudentId !== student.studentId ||
        String(account.email || "").toLowerCase() !== student.email.toLowerCase() ||
        credential.email !== student.email.toLowerCase() || !/^\$2[aby]\$/.test(account.password || "") ||
        !await bcrypt.compare(credential.temporaryPassword, account.password)) {
      fail("A Demo account or credential mapping does not match; no writes performed.");
    }
    if (!/\$2[aby]\$/.test(account.password || "") ||
        !await bcrypt.compare(credential.temporaryPassword, account.password)) {
      fail("Current password hash does not match the private credentials CSV; no writes performed.");
    }
  }
  const linked = await collectDocs(db, "academic_demo_records", {
    $or: [{ studentId: { $in: accounts.map((account) => account._id) } }, { datasetStudentId: { $in: ids } }],
  });
  if (linked.length !== 174 || linked.some((record) => {
    const account = accountById.get(record.datasetStudentId);
    const expected = input.records.find((item) => item.datasetStudentId === record.datasetStudentId);
    return !account || !expected || String(record.studentId) !== String(account._id) ||
      record.sourceKind !== "demo" || record.verified !== false || record.studyPlanVerified !== false ||
      !matchesSource(record, expected);
  })) fail("Linked academic Demo records are missing or ambiguous; no writes performed.");
  const official = await collectDocs(db, "academic_records", {
    $or: [{ studentId: { $in: accounts.map((account) => account._id) } }, { studentId: { $in: ids } }],
  });
  if (official.length) fail("A marked synthetic account has an official academic record; no writes performed.");
  const admins = await collectDocs(db, "admin_accounts", { email: { $in: emails } }, { collation: { locale: "en", strength: 2 } })
    .catch((error) => error.codeName === "NamespaceNotFound" ? [] : Promise.reject(error));
  if (admins.length) fail("A synthetic student email collides with an admin account; no writes performed.");
  return { input, accounts, accountById, linked, credentials };
};

const runPasswordOnlyApply = async () => {
  const config = connectionConfig();
  const connection = await openDatabase(config);
  const db = connection.client.db(config.database);
  let backupDir = "";
  let backupState;
  let committed = false;
  let writeAttempted = false;
  try {
    const plan = await runPasswordOnlyPreflight(db);
    console.log(JSON.stringify({ phase: "read-only preflight passed", accounts: 174, academicRecordsVerified: 174, collisions: 0, writes: 0 }));
    const newCredentials = plan.input.students.map((student) => ({
      studentId: student.studentId,
      email: student.email.toLowerCase(),
      temporaryPassword: passwordFromStudentId(student.studentId),
    }));
    const hashes = await mapConcurrent(newCredentials, 6, (row) => bcrypt.hash(row.temporaryPassword, 12));
    const changes = plan.accounts.map((account, index) => ({
      collection: "users",
      before: clone(account),
      after: { ...clone(account), password: hashes[index] },
      fields: ["password"],
      set: { password: hashes[index] },
    }));
    const originalCredentials = fs.readFileSync(CSV, "utf8");
    const updatedCredentials = renderCsv(newCredentials);
    if (new Set(newCredentials.map((item) => item.temporaryPassword)).size !== 174 ||
        newCredentials.some((row) => !passwordValid(row.temporaryPassword))) fail("Derived credentials failed uniqueness or policy validation.");

    ensureIgnoreRules();
    backupDir = path.join(DATABASE_DIR, "demo_password_update_" + new Date().toISOString().replace(/[:.]/g, "-"));
    fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
    try { fs.chmodSync(backupDir, 0o700); } catch (_) {}
    const state = { version: 1, createdAt: new Date().toISOString(), csvOriginal: originalCredentials, csvUpdated: updatedCredentials,
      changes: changes.map(({ collection, before, after }) => ({ collection, before, after })) };
    fs.writeFileSync(path.join(backupDir, "state.ejson"), EJSON.stringify(state, null, 2), { flag: "wx", mode: 0o600 });
    try { fs.chmodSync(path.join(backupDir, "state.ejson"), 0o600); } catch (_) {}
    backupState = state;
    writeJournal(backupDir, "backup-created");
    console.log(JSON.stringify({ phase: "private recovery backup created", accountsBackedUp: changes.length }));

    const session = connection.client.startSession();
    writeAttempted = true;
    try {
      await session.withTransaction(async () => {
        const operations = changes.map((change) => ({
          updateOne: {
            filter: { _id: change.before._id, isDemo: true, role: "student",
              demoAccountSource: change.before.demoAccountSource, demoDatasetStudentId: change.before.demoDatasetStudentId,
              studentId: change.before.studentId, email: change.before.email, password: change.before.password },
            update: { $set: change.set },
          },
        }));
        const result = await db.collection("users").bulkWrite(operations, { ordered: true, session });
        if (result.matchedCount !== 174 || result.modifiedCount !== 174) fail("Account update count mismatch; transaction aborted.");
        for (const change of changes) {
          const actual = await db.collection("users").findOne({ _id: change.after._id }, { session });
          if (!actual || actual.password !== change.after.password ||
              Object.keys(change.before).some((key) => key !== "password" && !same(actual[key], change.before[key]))) {
            fail("Password-only account verification failed; transaction aborted.");
          }
        }
      }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
      committed = true;
    } finally { await session.endSession(); }
    writeJournal(backupDir, "database-transaction-committed");

    const temp = CSV + ".password-update.tmp";
    fs.writeFileSync(temp, updatedCredentials, { flag: "w", mode: 0o600 });
    fs.renameSync(temp, CSV);
    try { fs.chmodSync(CSV, 0o600); } catch (_) {}
    const [headers, ...rows] = parseCsv(fs.readFileSync(CSV, "utf8"));
    if (JSON.stringify(headers) !== JSON.stringify(["studentId", "email", "temporaryPassword"]) || rows.length !== 174 ||
        rows.some(([id, email, password], index) => id !== newCredentials[index].studentId ||
          email !== newCredentials[index].email || password !== newCredentials[index].temporaryPassword ||
          !passwordValid(password))) fail("Credentials CSV verification failed.");

    await connection.client.close();
    const live = await verifyPasswordOnlyLogins(connection.uri, config.database, plan);
    const verifyConnection = await openDatabase(config);
    try {
      const verifiedPlan = await runPasswordOnlyPostverify(verifyConnection.client.db(config.database), plan, newCredentials);
      if (verifiedPlan !== 174) fail("Final password/account verification failed.");
    } finally { await verifyConnection.client.close(); }
    writeJournal(backupDir, "complete", live);
    console.log(JSON.stringify({ phase: "password update complete", accountsUpdated: 174, academicRecordsPreserved: 174,
      relatedRecordsUntouched: 4, credentialsCsvRows: 174, demoMarkersPreserved: true, ...live,
      recoveryBackup: backupDir, passwordsLogged: false }));
  } catch (error) {
    let recovered = false;
    if (writeAttempted && backupState) {
      try {
        await rollbackPasswordOnlyChanges(config, backupState);
        fs.writeFileSync(CSV, backupState.csvOriginal, { mode: 0o600 });
        try { fs.chmodSync(CSV, 0o600); } catch (_) {}
        writeJournal(backupDir, "automatically-rolled-back");
        recovered = true;
      } catch (_) { if (backupDir) writeJournal(backupDir, "rollback-required"); }
    }
    console.error(JSON.stringify({ phase: recovered ? "password update failed and was rolled back" : "password update stopped",
      error: error.publicMessage || error.name, databaseWritesCommitted: committed, automaticallyRecovered: recovered,
      recoveryBackup: backupDir || undefined, passwordsLogged: false }));
    process.exitCode = 2;
  } finally { if (connection.client) await connection.client.close().catch(() => {}); }
};

const rollbackPasswordOnlyChanges = async (config, state) => {
  const connection = await openDatabase(config);
  const db = connection.client.db(config.database);
  const session = connection.client.startSession();
  try {
    await session.withTransaction(async () => {
      const current = [];
      for (const item of state.changes) {
        const doc = await db.collection(item.collection).findOne({ _id: item.after._id }, { session });
        if (!doc) fail("Backed-up synthetic account is missing; rollback stopped.");
        current.push({ item, doc });
      }
      if (current.some(({ item, doc }) => doc.password !== item.after.password ||
          Object.keys(item.before).some((key) => key !== "password" && !same(doc[key], item.before[key])))) {
        fail("An account changed after password update; refusing to overwrite it during rollback.");
      }
      for (const { item } of current) {
        const result = await db.collection(item.collection).replaceOne({ _id: item.before._id }, item.before, { session });
        if (result.matchedCount !== 1) fail("Could not restore a backed-up synthetic account.");
      }
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
  } finally { await session.endSession(); await connection.client.close(); }
};

const runPasswordOnlyPostverify = async (db, plan, credentials) => {
  for (let index = 0; index < 174; index++) {
    const account = await db.collection("users").findOne({ _id: plan.accounts[index]._id });
    const row = credentials[index];
    if (!account || account.password === plan.accounts[index].password || account.studentId !== row.studentId ||
        account.email !== row.email || account.isDemo !== true || account.role !== "student" ||
        account.demoAccountSource !== plan.input.source || account.demoDatasetStudentId !== row.studentId ||
        !await bcrypt.compare(row.temporaryPassword, account.password)) fail("Final synthetic account verification failed.");
  }
  const records = await collectDocs(db, "academic_demo_records", { studentId: { $in: plan.accounts.map((item) => item._id) } });
  if (records.length !== 174 || records.some((record) => record.verified !== false || record.studyPlanVerified !== false)) {
    fail("Academic records changed or lost Demo markers during password-only update.");
  }
  return 174;
};

const verifyPasswordOnlyLogins = async (uri, database, plan) => {
  mongoose.set("autoIndex", false);
  mongoose.set("autoCreate", false);
  const { app } = require("../index");
  await mongoose.connect(uri, { dbName: database, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 12000 });
  const agents = [];
  const indices = [0, 87, 173];
  try {
    for (const index of indices) {
      const account = plan.accounts[index];
      const row = { studentId: account.studentId, email: account.email, temporaryPassword: passwordFromStudentId(account.studentId) };
      const agent = request.agent(app);
      agents.push(agent);
      const login = await agent.post("/login").send({ email: row.email, password: row.temporaryPassword });
      if (login.status !== 200 || login.body.user?.email !== row.email ||
          login.body.user?.studentId !== row.studentId || JSON.stringify(login.body).includes(row.temporaryPassword)) {
        fail("Representative synthetic login failed.");
      }
      const view = await agent.get("/student/me");
      if (view.status !== 200 || view.body.student?.email !== row.email ||
          view.body.student?.academicRecord?.datasetStudentId !== row.studentId) fail("Representative academic data loading failed.");
    }
  } finally {
    for (const agent of agents) await agent.post("/student/auth/logout").send({}).catch(() => {});
    await mongoose.disconnect();
  }
  return { representativeLoginsVerified: indices.length, academicViewsVerified: indices.length };
};

const makeMapping = (students) => {
  if (students.length !== 174) fail("Expected exactly 174 reviewed synthetic students.");
  const mapping = students.map((student, index) => {
    const sequence = String(index + 1).padStart(5, "0");
    const letter = index % 2 === 0 ? "S" : "J";
    const studentId = "26" + letter + sequence;
    return {
      oldStudentId: student.studentId,
      oldEmail: String(student.email).toLowerCase(),
      studentId,
      email: studentId.toLowerCase() + "@utas.edu.om",
    };
  });
  const ids = mapping.map((entry) => entry.studentId);
  const emails = mapping.map((entry) => entry.email);
  if (new Set(ids).size !== 174 || new Set(emails).size !== 174) fail("Generated target IDs or emails are not unique.");
  if (mapping.some((entry, index) =>
    !/^26[SJ]\d{5}$/.test(entry.studentId) ||
    !/^26[sj]\d{5}@utas\.edu\.om$/.test(entry.email) ||
    entry.email !== entry.studentId.toLowerCase() + "@utas.edu.om" ||
    (index % 2 === 0 ? !entry.studentId.startsWith("26S") : !entry.studentId.startsWith("26J"))
  )) fail("Generated ID/email format validation failed.");
  return mapping;
};

const readCredentials = () => {
  if (!fs.existsSync(CSV)) fail("Private credentials CSV is missing.");
  const [headers, ...rows] = parseCsv(fs.readFileSync(CSV, "utf8"));
  if (JSON.stringify(headers) !== JSON.stringify(["studentId", "email", "temporaryPassword"]) || rows.length !== 174) {
    fail("Private credentials CSV does not match the reviewed 174-student dataset.");
  }
  const result = rows.map(([studentId, email, temporaryPassword]) => ({ studentId, email: String(email || "").toLowerCase(), temporaryPassword }));
  if (new Set(result.map((row) => row.studentId)).size !== 174 ||
      new Set(result.map((row) => row.email)).size !== 174 ||
      new Set(result.map((row) => row.temporaryPassword)).size !== 174) {
    fail("Existing credentials contain duplicate identity or password values.");
  }
  return result;
};

const readRawSources = () => ({
  students: JSON.parse(fs.readFileSync(path.join(DATA, "students.json"), "utf8")),
  academic_records: JSON.parse(fs.readFileSync(path.join(DATA, "academic_records.json"), "utf8")),
  transcripts: JSON.parse(fs.readFileSync(path.join(DATA, "transcripts.json"), "utf8")),
  ml_demo_features: JSON.parse(fs.readFileSync(path.join(DATA, "ml_demo_features.json"), "utf8")),
});

const stageLocalFiles = (mapping) => {
  const ids = new Map(mapping.map((entry) => [entry.oldStudentId, entry.studentId]));
  const emails = new Map(mapping.map((entry) => [entry.oldEmail, entry.email]));
  const staged = [];
  for (const relative of LOCAL_DATA_FILES) {
    const filename = path.join(DATA, relative);
    const original = fs.readFileSync(filename, "utf8");
    let updated;
    if (relative.endsWith(".json")) {
      const visit = (value) => {
        if (Array.isArray(value)) return value.map(visit);
        if (!value || typeof value !== "object") return value;
        const next = {};
        for (const [key, child] of Object.entries(value)) {
          if (typeof child === "string" && ["studentId", "datasetStudentId"].includes(key) && ids.has(child)) next[key] = ids.get(child);
          else if (typeof child === "string" && ["email", "studentEmail"].includes(key) && emails.has(child.toLowerCase())) next[key] = emails.get(child.toLowerCase());
          else next[key] = visit(child);
        }
        return next;
      };
      updated = JSON.stringify(visit(JSON.parse(original)), null, 2) + "\n";
    } else {
      const [headers, ...rows] = parseCsv(original);
      const idColumns = headers.flatMap((header, index) => ["studentId", "datasetStudentId"].includes(header) ? [index] : []);
      const emailColumns = headers.flatMap((header, index) => ["email", "studentEmail"].includes(header) ? [index] : []);
      const nextRows = rows.map((row) => row.map((cell, index) => {
        if (idColumns.includes(index) && ids.has(cell)) return ids.get(cell);
        if (emailColumns.includes(index) && emails.has(cell.toLowerCase())) return emails.get(cell.toLowerCase());
        return cell;
      }));
      updated = [headers, ...nextRows].map((row) => row.map(quoteCsv).join(",")).join("\r\n") + "\r\n";
    }
    if (updated !== original) staged.push({ relative, filename, original, updated });
  }
  if (staged.length !== LOCAL_DATA_FILES.length) fail("One or more local synthetic source files did not contain the expected identity mapping.");
  const newStudents = JSON.parse(staged.find((entry) => entry.relative === "students.json").updated);
  const newRecords = JSON.parse(staged.find((entry) => entry.relative === "academic_records.json").updated);
  if (newStudents.length !== 174 || newRecords.length !== 174 ||
      newStudents.some((row, index) => row.studentId !== mapping[index].studentId || row.email !== mapping[index].email) ||
      newRecords.some((row, index) => row.studentId !== mapping[index].studentId || row.studentEmail !== mapping[index].email)) {
    fail("Staged local source identities do not match the approved migration map.");
  }
  return staged;
};

const collectDocs = async (db, collection, filter, options = {}) => db.collection(collection).find(filter, options).toArray();

const runPreflight = async (db) => {
  const input = sourceInput();
  const mapping = makeMapping(input.students);
  const credentials = readCredentials();
  const credentialsById = new Map(credentials.map((row) => [row.studentId, row]));
  if (mapping.some((entry) => {
    const row = credentialsById.get(entry.oldStudentId);
    return !row || row.email !== entry.oldEmail;
  })) fail("Private credentials do not map to the existing synthetic dataset.");
  const mappingByOldId = new Map(mapping.map((entry) => [entry.oldStudentId, entry]));
  const sourceAccounts = await collectDocs(db, "users", {
    isDemo: true, role: "student", demoAccountSource: input.source,
  });
  if (sourceAccounts.length !== 174) fail("The exact demo source marker identifies " + sourceAccounts.length + " accounts, not 174.");
  const accountByOldId = new Map();
  for (const account of sourceAccounts) {
    const oldId = account.demoDatasetStudentId;
    if (accountByOldId.has(oldId)) fail("Duplicate demoDatasetStudentId ownership marker; no writes performed.");
    accountByOldId.set(oldId, account);
  }
  const accountIds = new Set(sourceAccounts.map((account) => String(account._id)));
  if (accountIds.size !== 174) fail("Synthetic accounts contain duplicate MongoDB account identifiers.");
  await mapConcurrent(mapping, 6, async (entry) => {
    const account = accountByOldId.get(entry.oldStudentId);
    const credential = credentialsById.get(entry.oldStudentId);
    if (!account || account.isDemo !== true || account.role !== "student" ||
        account.demoAccountSource !== input.source ||
        account.studentId !== entry.oldStudentId ||
        String(account.email || "").toLowerCase() !== entry.oldEmail) {
      fail("Synthetic account ownership mismatch for " + entry.oldStudentId + "; no writes performed.");
    }
    if (!/^\$2[aby]\$/.test(account.password || "") ||
        !await bcrypt.compare(credential.temporaryPassword, account.password)) {
      fail("Saved credential/hash verification failed for a marked synthetic account; no writes performed.");
    }
  });
  const oldEmails = mapping.map((entry) => entry.oldEmail);
  const newIds = mapping.map((entry) => entry.studentId);
  const newEmails = mapping.map((entry) => entry.email);
  const oldIdUsers = await collectDocs(
    db, "users",
    { studentId: { $in: mapping.map((entry) => entry.oldStudentId) } },
    { collation: { locale: "en", strength: 2 } }
  );
  if (oldIdUsers.length !== 174 || oldIdUsers.some((account) => !accountIds.has(String(account._id)))) {
    fail("Old student IDs are not exclusively owned by the confirmed demo account set.");
  }
  const oldEmailUsers = await collectDocs(db, "users", { email: { $in: oldEmails } }, { collation: { locale: "en", strength: 2 } });
  if (oldEmailUsers.length !== 174 || oldEmailUsers.some((account) => !accountIds.has(String(account._id)))) {
    fail("Old student emails are not exclusively owned by the confirmed demo account set.");
  }
  const targetUserCollisions = await db.collection("users").find(
    { $or: [{ studentId: { $in: newIds } }, { email: { $in: newEmails } }] },
    { collation: { locale: "en", strength: 2 }, projection: { _id: 1 } }
  ).toArray();
  if (targetUserCollisions.length) fail("Target student ID/email collision found in users; no writes performed.");
  const targetAdminCollisions = await db.collection("admin_accounts").find(
    { email: { $in: newEmails } },
    { collation: { locale: "en", strength: 2 }, projection: { _id: 1 } }
  ).toArray().catch((error) => error.codeName === "NamespaceNotFound" ? [] : Promise.reject(error));
  if (targetAdminCollisions.length) fail("Target email collision found in admin_accounts; no writes performed.");
  const oldEmailAdminCollision = await db.collection("admin_accounts").find(
    { email: { $in: oldEmails } },
    { collation: { locale: "en", strength: 2 }, projection: { _id: 1 } }
  ).toArray().catch((error) => error.codeName === "NamespaceNotFound" ? [] : Promise.reject(error));
  if (oldEmailAdminCollision.length) fail("An old synthetic email is also assigned to an admin account; no writes performed.");

  const raw = readRawSources();
  const accountsById = new Map(sourceAccounts.map((account) => [account.demoDatasetStudentId, account]));
  const official = await collectDocs(db, "academic_records", {
    $or: [
      { studentId: { $in: sourceAccounts.map((account) => account._id) } },
      { studentId: { $in: [...mapping.map((entry) => entry.oldStudentId), ...newIds] } },
    ],
  });
  if (official.length) fail("A confirmed synthetic account has an official academic record; no writes performed.");
  const linkedRecords = await collectDocs(db, "academic_demo_records", {
    $or: [
      { studentId: { $in: sourceAccounts.map((account) => account._id) } },
      { datasetStudentId: { $in: mapping.map((entry) => entry.oldStudentId) } },
    ],
  });
  if (linkedRecords.length !== 174) fail("Expected 174 linked synthetic academic records; found " + linkedRecords.length + ".");
  const linkedByOldId = new Map();
  for (const record of linkedRecords) {
    const oldId = record.datasetStudentId;
    const account = accountsById.get(oldId);
    const expected = input.records.find((item) => item.datasetStudentId === oldId);
    if (!account || !expected || linkedByOldId.has(oldId) ||
        String(record.studentId) !== String(account._id) ||
        record.sourceKind !== "demo" || record.verified !== false || record.studyPlanVerified !== false ||
        !matchesSource(record, expected)) {
      fail("Linked academic record content/ownership mismatch; no writes performed.");
    }
    linkedByOldId.set(oldId, record);
  }
  if (linkedByOldId.size !== 174) fail("Not all academic demo records have unique confirmed owners.");

  const collections = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((item) => item.name));
  const sourcePlans = [];
  for (const spec of SOURCE_COLLECTIONS) {
    if (!collections.has(spec.name)) {
      sourcePlans.push({ ...spec, docs: [] });
      continue;
    }
    const expectedRows = raw[spec.sourceName];
    const docs = await collectDocs(db, spec.name, { studentId: { $in: mapping.map((entry) => entry.oldStudentId) } });
    if (docs.length && docs.length !== (spec.expectedCount || expectedRows.length)) {
      fail("Partial or ambiguous references in " + spec.name + "; no writes performed.");
    }
    const expectedById = new Map(expectedRows.map((row) => [row.studentId, row]));
    for (const doc of docs) {
      const expected = expectedById.get(doc.studentId);
      if (!expected || doc.isDemo !== true || doc.verified === true || !matchesSource(doc, expected)) {
        fail("Synthetic source collection content/ownership mismatch in " + spec.name + "; no writes performed.");
      }
    }
    sourcePlans.push({ ...spec, docs });
  }

  const oldIds = mapping.map((entry) => entry.oldStudentId);
  const accountEmailLookup = await collectDocs(db, "users", { email: { $in: oldEmails } }, { collation: { locale: "en", strength: 2 } });
  const getAccount = (oldId, email) => {
    const byId = accountsById.get(oldId);
    const byEmail = accountEmailLookup.filter((account) => String(account.email || "").toLowerCase() === String(email || "").toLowerCase());
    if (!byId || byEmail.length !== 1 || String(byEmail[0]._id) !== String(byId._id)) return null;
    return byId;
  };
  const supportDocs = await collectDocs(db, "academic_support_requests", {
    $or: [{ studentId: { $in: oldIds } }, { studentEmail: { $in: oldEmails } }],
  }, { collation: { locale: "en", strength: 2 } });
  const notificationDocs = await collectDocs(db, "student_notifications", {
    $or: [{ studentId: { $in: oldIds } }, { studentEmail: { $in: oldEmails } }],
  }, { collation: { locale: "en", strength: 2 } });
  if (supportDocs.length !== 2 || notificationDocs.length !== 2) {
    fail("Expected exactly two confirmed support requests and notifications; counts differ, so no writes performed.");
  }
  const supportAccountByDoc = new Map();
  for (const doc of supportDocs) {
    const account = getAccount(String(doc.studentId), doc.studentEmail);
    if (!account || String(doc.studentName || "").trim() !== String(account.name || "").trim()) {
      fail("A support request cannot be conclusively mapped to one synthetic account; no writes performed.");
    }
    supportAccountByDoc.set(String(doc._id), account);
  }
  for (const doc of notificationDocs) {
    const account = getAccount(String(doc.studentId), doc.studentEmail);
    const requestDoc = supportDocs.find((request) => String(request._id) === String(doc.relatedRequestId));
    if (!account || !requestDoc || String(supportAccountByDoc.get(String(requestDoc._id))?._id) !== String(account._id)) {
      fail("A notification or its related request cannot be mapped to one synthetic account; no writes performed.");
    }
  }

  const allowed = new Set([
    "users", "academic_records", "academic_demo_records",
    "academic_support_requests", "student_notifications",
    ...SOURCE_COLLECTIONS.map((spec) => spec.name),
  ]);
  const unexpectedReferences = [];
  for (const name of collections) {
    if (allowed.has(name)) continue;
    const match = await db.collection(name).findOne({
      $or: [
        { studentId: { $in: oldIds } }, { datasetStudentId: { $in: oldIds } },
        { demoDatasetStudentId: { $in: oldIds } },
        { email: { $in: oldEmails } }, { studentEmail: { $in: oldEmails } },
      ],
    }, { projection: { _id: 1 } });
    if (match) unexpectedReferences.push(name);
  }
  if (unexpectedReferences.length) fail("Unexpected old ID/email references in " + unexpectedReferences.join(", ") + "; no writes performed.");
  const localStages = stageLocalFiles(mapping);
  return {
    input, mapping, credentials, credentialsById, sourceAccounts, accountsById,
    linkedRecords, linkedByOldId, sourcePlans, supportDocs, notificationDocs,
    supportAccountByDoc, localStages,
    collisionCheck: { targetUserCollisions: 0, targetAdminCollisions: 0 },
  };
};

const makeNewCredentials = (mapping) => {
  const seen = new Set();
  return mapping.map((entry) => {
    let password;
    do {
      const digits = Array.from({ length: 5 }, () => crypto.randomInt(0, 10)).join("");
      password = "Aq" + digits + "!" + crypto.randomBytes(18).toString("base64url") + "z";
    } while (!passwordValid(password) || seen.has(password));
    seen.add(password);
    return { studentId: entry.studentId, email: entry.email, temporaryPassword: password };
  });
};

const makeChanges = async (plan, newCredentials) => {
  const newByOldId = new Map(plan.mapping.map((entry, index) => [entry.oldStudentId, newCredentials[index]]));
  const hashByOldId = new Map();
  await mapConcurrent(plan.mapping, 6, async (entry) => {
    hashByOldId.set(entry.oldStudentId, await bcrypt.hash(newByOldId.get(entry.oldStudentId).temporaryPassword, 12));
  });
  const changes = [];
  const add = (collection, before, fields, set) => {
    const after = clone(before);
    Object.assign(after, set);
    changes.push({ collection, before: clone(before), after, fields, set });
  };
  for (const entry of plan.mapping) {
    const account = plan.accountsById.get(entry.oldStudentId);
    const nextCredential = newByOldId.get(entry.oldStudentId);
    add("users", account, ["studentId", "email", "demoDatasetStudentId", "password"], {
      studentId: entry.studentId,
      email: entry.email,
      demoDatasetStudentId: entry.studentId,
      password: hashByOldId.get(entry.oldStudentId),
    });
    const record = plan.linkedByOldId.get(entry.oldStudentId);
    const normalized = plan.input.records.find((item) => item.datasetStudentId === entry.oldStudentId);
    const updatedImportRow = { ...normalized, datasetStudentId: entry.studentId };
    add("academic_demo_records", record, ["datasetStudentId", "importHash"], {
      datasetStudentId: entry.studentId,
      importHash: sha256(JSON.stringify(updatedImportRow)),
    });
    for (const sourcePlan of plan.sourcePlans) {
      const sourceDoc = sourcePlan.docs.find((doc) => doc.studentId === entry.oldStudentId);
      if (!sourceDoc) continue;
      const set = { studentId: entry.studentId };
      if (Object.hasOwn(sourceDoc, "email")) set.email = entry.email;
      if (Object.hasOwn(sourceDoc, "studentEmail")) set.studentEmail = entry.email;
      add(sourcePlan.name, sourceDoc, Object.keys(set), set);
    }
    for (const support of plan.supportDocs.filter((doc) => doc.studentId === entry.oldStudentId)) {
      add("academic_support_requests", support, ["studentId", "studentEmail"], { studentId: entry.studentId, studentEmail: entry.email });
    }
    for (const notification of plan.notificationDocs.filter((doc) => doc.studentId === entry.oldStudentId)) {
      add("student_notifications", notification, ["studentId", "studentEmail"], { studentId: entry.studentId, studentEmail: entry.email });
    }
  }
  if (changes.filter((item) => item.collection === "users").length !== 174 ||
      changes.filter((item) => item.collection === "academic_demo_records").length !== 174 ||
      changes.filter((item) => item.collection === "academic_support_requests").length !== 2 ||
      changes.filter((item) => item.collection === "student_notifications").length !== 2) {
    fail("Change plan counts do not match 174 accounts, 174 academic records, and 4 related records.");
  }
  return changes;
};

const writeJournal = (backupDir, phase, extra = {}) => {
  const journalPath = path.join(backupDir, "journal.json");
  fs.writeFileSync(journalPath, JSON.stringify({ phase, at: new Date().toISOString(), ...extra }, null, 2), { flag: "w", mode: 0o600 });
  try { fs.chmodSync(journalPath, 0o600); } catch (_) {}
};
const ensureIgnoreRules = () => {
  let source = fs.readFileSync(GITIGNORE, "utf8");
  const entries = [
    "/server/database/demo_credential_migration_*/",
    "/server/database/demo_credentials.csv.migration.tmp",
  ];
  const missing = entries.filter((entry) => !source.split(/\r?\n/).includes(entry));
  if (missing.length) {
    source += (source.endsWith("\n") ? "" : "\n") + "# Private, recoverable demo credential migration backups\n" + missing.join("\n") + "\n";
    fs.writeFileSync(GITIGNORE, source);
  }
  const updated = fs.readFileSync(GITIGNORE, "utf8");
  if (!updated.includes("/server/database/demo_credentials.csv")) fail("The credentials CSV is not excluded from Git.");
};

const createBackup = (backupDir, plan, changes, newCredentials) => {
  fs.mkdirSync(backupDir, { recursive: true, mode: 0o700 });
  try { fs.chmodSync(backupDir, 0o700); } catch (_) {}
  const originalCredentials = fs.readFileSync(CSV, "utf8");
  const updatedCredentials = renderCsv(newCredentials);
  const state = {
    version: 1,
    createdAt: new Date().toISOString(),
    datasetSource: plan.input.source,
    mapping: plan.mapping,
    originalCredentials,
    originalCredentialsHash: sha256(originalCredentials),
    updatedCredentialsHash: sha256(updatedCredentials),
    localFiles: plan.localStages.map(({ relative, original, updated }) => ({ relative, original, updated })),
    changes: changes.map(({ collection, before, after, fields }) => ({ collection, before, after, fields })),
  };
  const statePath = path.join(backupDir, "state.ejson");
  fs.writeFileSync(statePath, EJSON.stringify(state, null, 2), { flag: "wx", mode: 0o600 });
  try { fs.chmodSync(statePath, 0o600); } catch (_) {}
  fs.writeFileSync(CSV_TEMP, updatedCredentials, { flag: "wx", mode: 0o600 });
  try { fs.chmodSync(CSV_TEMP, 0o600); } catch (_) {}
  return { state, statePath, updatedCredentials };
};

const filterFor = (change) => {
  const before = change.before;
  if (change.collection === "users") {
    return { _id: before._id, role: "student", isDemo: true, demoAccountSource: before.demoAccountSource, demoDatasetStudentId: before.demoDatasetStudentId, studentId: before.studentId, email: before.email };
  }
  if (change.collection === "academic_demo_records") {
    return { _id: before._id, studentId: before.studentId, datasetStudentId: before.datasetStudentId, sourceKind: "demo", verified: false, studyPlanVerified: false };
  }
  if (change.collection === "academic_support_requests" || change.collection === "student_notifications") {
    return { _id: before._id, studentId: before.studentId, studentEmail: before.studentEmail };
  }
  return { _id: before._id, studentId: before.studentId, isDemo: true };
};

const applyMongoChanges = async (db, client, changes) => {
  const session = client?.startSession ? client.startSession() : null;
  if (!session) fail("MongoDB client session is unavailable; no writes performed.");
  try {
    await session.withTransaction(async () => {
      const groups = new Map();
      for (const change of changes) {
        if (!groups.has(change.collection)) groups.set(change.collection, []);
        groups.get(change.collection).push(change);
      }
      for (const [collectionName, items] of groups) {
        const operations = items.map((change) => ({
          updateOne: {
            filter: filterFor(change),
            update: { $set: change.set },
          },
        }));
        const result = await db.collection(collectionName).bulkWrite(operations, { ordered: true, session });
        if (result.matchedCount !== items.length || result.modifiedCount !== items.length) {
          fail("MongoDB update count mismatch in " + collectionName + "; transaction aborted.");
        }
      }
      for (const change of changes) {
        const current = await db.collection(change.collection).findOne({ _id: change.after._id }, { session });
        if (!current || !same(current, change.after)) fail("Post-update verification failed in " + change.collection + "; transaction aborted.");
      }
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
  } finally {
    await session.endSession();
  }
};

const restoreFiles = (state) => {
  for (const file of state.localFiles) {
    const filename = path.join(DATA, file.relative);
    const current = fs.readFileSync(filename, "utf8");
    if (current !== file.original && current !== file.updated) fail("Local source file changed outside the migration; refusing recovery overwrite.");
  }
  const currentCredentials = fs.readFileSync(CSV, "utf8");
  if (sha256(currentCredentials) !== state.originalCredentialsHash && sha256(currentCredentials) !== state.updatedCredentialsHash) {
    fail("Credentials CSV changed outside the migration; refusing recovery overwrite.");
  }
  for (const file of state.localFiles) {
    const filename = path.join(DATA, file.relative);
    fs.writeFileSync(filename, file.original);
    const temp = filename + ".migration.tmp";
    if (fs.existsSync(temp)) {
      if (fs.readFileSync(temp, "utf8") !== file.updated) fail("A staged local source file differs from the backup; refusing to remove it.");
      fs.unlinkSync(temp);
    }
  }
  fs.writeFileSync(CSV, state.originalCredentials, { mode: 0o600 });
  try { fs.chmodSync(CSV, 0o600); } catch (_) {}
  if (fs.existsSync(CSV_TEMP)) {
    const temp = fs.readFileSync(CSV_TEMP, "utf8");
    if (sha256(temp) !== state.updatedCredentialsHash) fail("Temporary credentials file does not match the migration; refusing to remove it.");
    fs.unlinkSync(CSV_TEMP);
  }
};

const rollbackChanges = async (config, state) => {
  const connection = await openDatabase(config);
  const db = connection.client.db(config.database);
  const session = connection.client.startSession();
  try {
    await session.withTransaction(async () => {
      const currentRows = [];
      for (const item of state.changes) {
        const current = await db.collection(item.collection).findOne({ _id: item.after._id }, { session });
        if (!current) fail("A backed-up database record is missing; refusing rollback.");
        currentRows.push({ item, current });
      }
      const allBefore = currentRows.every(({ item, current }) => same(current, item.before));
      const allAfter = currentRows.every(({ item, current }) => same(current, item.after));
      if (!allBefore && !allAfter) fail("Database records are in a mixed or externally changed state; refusing rollback overwrite.");
      if (allAfter) {
        for (const { item } of currentRows) {
          const result = await db.collection(item.collection).replaceOne({ _id: item.before._id }, item.before, { session });
          if (result.matchedCount !== 1) fail("Rollback could not restore a backed-up record.");
        }
      }
    }, { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } });
  } finally {
    await session.endSession();
    await connection.client.close();
  }
};

const recover = async (backupDir) => {
  const statePath = path.resolve(backupDir, "state.ejson");
  if (!statePath.startsWith(path.resolve(DATABASE_DIR) + path.sep) || !fs.existsSync(statePath)) fail("A valid private migration backup directory is required.");
  const state = EJSON.parse(fs.readFileSync(statePath, "utf8"));
  const counts = (state.changes || []).reduce((groups, item) => {
    groups[item.collection] = (groups[item.collection] || []).concat(item);
    return groups;
  }, {});
  if (state.version !== 1 || !Array.isArray(state.changes) ||
      (counts.users || []).length !== 174 ||
      (counts.academic_demo_records || []).length !== 174 ||
      (counts.academic_support_requests || []).length !== 2 ||
      (counts.student_notifications || []).length !== 2) fail("Migration backup is incomplete; recovery stopped.");
  const config = connectionConfig();
  await rollbackChanges(config, state);
  restoreFiles(state);
  writeJournal(path.resolve(backupDir), "recovered");
  console.log(JSON.stringify({ phase: "recovered to pre-migration state", databaseDocumentsRestored: state.changes.length, credentialsRestored: true }));
};

const verifyDatabase = async (db, plan, changes, newCredentials) => {
  const byCollection = new Map();
  for (const change of changes) {
    if (!byCollection.has(change.collection)) byCollection.set(change.collection, []);
    byCollection.get(change.collection).push(change);
  }
  for (const [collection, items] of byCollection) {
    for (const item of items) {
      const actual = await db.collection(collection).findOne({ _id: item.after._id });
      if (!actual || !same(actual, item.after)) fail("Final data preservation check failed in " + collection + ".");
    }
  }
  const accountChanges = byCollection.get("users") || [];
  if (accountChanges.length !== 174) fail("Final account count check failed.");
  const passwordById = new Map(plan.mapping.map((entry, index) => [entry.studentId, newCredentials[index].temporaryPassword]));
  await Promise.all(accountChanges.map(async (change) => {
    if (!await bcrypt.compare(passwordById.get(change.after.studentId), change.after.password)) {
      fail("A new password hash failed verification; see private recovery backup.");
    }
  }));
  const academicChanges = byCollection.get("academic_demo_records") || [];
  if (academicChanges.length !== 174 || academicChanges.some((change) => change.after.verified !== false || change.after.studyPlanVerified !== false)) {
    fail("Academic demo verification markers/count changed unexpectedly.");
  }
  if ((byCollection.get("academic_support_requests") || []).length !== 2 ||
      (byCollection.get("student_notifications") || []).length !== 2) fail("Final related-record count check failed.");
  const academicIds = new Set(academicChanges.map((change) => String(change.after.studentId)));
  if (academicIds.size !== 174 || accountChanges.some((change) => !academicIds.has(String(change.after._id)))) {
    fail("Student account to academic record links are incomplete.");
  }
  for (const sourcePlan of plan.sourcePlans) {
    const sourceChanges = byCollection.get(sourcePlan.name) || [];
    if (sourceChanges.length !== sourcePlan.docs.length) fail("Final source collection count differs in " + sourcePlan.name + ".");
  }
};

const commitLocalFiles = (state, updatedCredentials) => {
  const written = [];
  try {
    for (const file of state.localFiles) {
      const filename = path.join(DATA, file.relative);
      const temp = filename + ".migration.tmp";
      fs.writeFileSync(temp, file.updated, { flag: "w", mode: 0o600 });
      fs.renameSync(temp, filename);
      written.push(filename);
    }
    fs.writeFileSync(CSV_TEMP, updatedCredentials, { flag: "w", mode: 0o600 });
    fs.renameSync(CSV_TEMP, CSV);
    try { fs.chmodSync(CSV, 0o600); } catch (_) {}
  } catch (error) {
    for (const file of state.localFiles) {
      const filename = path.join(DATA, file.relative);
      if (fs.existsSync(filename)) {
        const expected = file.updated;
        const current = fs.readFileSync(filename, "utf8");
        if (current === expected || written.includes(filename)) fs.writeFileSync(filename, file.original);
      }
    }
    if (fs.existsSync(CSV_TEMP)) fs.unlinkSync(CSV_TEMP);
    throw error;
  }
};

const verifyLocalFiles = (mapping, credentials) => {
  auditDataset(DATA);
  const refreshed = sourceInput(DATA);
  if (refreshed.students.length !== 174 || refreshed.records.length !== 174) fail("Updated local dataset failed structural validation.");
  const expectedIds = new Set(mapping.map((entry) => entry.studentId));
  const sourceStudents = JSON.parse(fs.readFileSync(path.join(DATA, "students.json"), "utf8"));
  const sourceRecords = JSON.parse(fs.readFileSync(path.join(DATA, "academic_records.json"), "utf8"));
  if (sourceStudents.some((student) =>
        !expectedIds.has(student.studentId) || student.hasLoginAccount !== false ||
        student.isDemo !== true || student.verified !== false || student.academicRecordVerified !== false
      ) ||
      sourceRecords.some((record) =>
        !expectedIds.has(record.studentId) || record.isDemo !== true || record.verified !== false
      ) ||
      refreshed.records.some((record) => !expectedIds.has(record.datasetStudentId))) {
    fail("Updated local academic source lost Demo / Unverified markers.");
  }
  const [headers, ...rows] = parseCsv(fs.readFileSync(CSV, "utf8"));
  if (JSON.stringify(headers) !== JSON.stringify(["studentId", "email", "temporaryPassword"]) || rows.length !== 174) fail("Updated credentials CSV failed structure verification.");
  const byId = new Map(rows.map(([studentId, email, password]) => [studentId, { email, password }]));
  for (let index = 0; index < mapping.length; index++) {
    const entry = mapping[index], saved = byId.get(entry.studentId);
    if (!saved || saved.email !== entry.email || saved.password !== credentials[index].temporaryPassword || !passwordValid(saved.password)) {
      fail("Updated credentials CSV mapping/password requirements failed.");
    }
  }
  if (new Set(rows.map((row) => row[0])).size !== 174 ||
      new Set(rows.map((row) => row[1])).size !== 174 ||
      new Set(rows.map((row) => row[2])).size !== 174) fail("Updated credentials are not unique.");
};

const verifyLiveLogins = async (uri, database, plan, newCredentials) => {
  mongoose.set("autoIndex", false);
  mongoose.set("autoCreate", false);
  const { app } = require("../index");
  await mongoose.connect(uri, { dbName: database, autoIndex: false, autoCreate: false, serverSelectionTimeoutMS: 12000 });
  const agents = [];
  const indices = [0, Math.floor(newCredentials.length / 2), newCredentials.length - 1];
  try {
    for (const index of indices) {
      const credential = newCredentials[index];
      const expected = plan.mapping[index];
      const agent = request.agent(app);
      agents.push(agent);
      const login = await agent.post("/login").send({ email: credential.email, password: credential.temporaryPassword });
      if (login.status !== 200 || login.body.user?.email !== credential.email || login.body.user?.studentId !== credential.studentId ||
          JSON.stringify(login.body).includes(credential.temporaryPassword)) fail("Representative demo login failed.");
      const view = await agent.get("/student/me");
      const record = view.body.student?.academicRecord;
      if (view.status !== 200 || String(view.body.student?._id) !== String(plan.accountsById.get(expected.oldStudentId)._id) ||
          record?.datasetStudentId !== expected.studentId || record.verified !== false ||
          String(record.studentId) !== String(view.body.student._id)) fail("Representative demo academic record did not load for its authenticated owner.");
      const progress = await agent.get("/student/academic-progress");
      if (progress.status !== 200 || String(progress.body.student?._id) !== String(view.body.student._id)) fail("Representative academic progress endpoint failed.");
    }
  } finally {
    for (const agent of agents) await agent.post("/student/auth/logout").send({}).catch(() => {});
    await mongoose.disconnect();
  }
  return { representativeLoginsVerified: indices.length, academicViewsVerified: indices.length, academicProgressVerified: indices.length };
};

const runApply = async () => {
  const config = connectionConfig();
  const connection = await openDatabase(config);
  const db = connection.client.db(config.database);
  let backupDir = "";
  let backupState;
  let committed = false;
  let databaseWriteAttempted = false;
  try {
    const plan = await runPreflight(db);
    console.log(JSON.stringify({
      phase: "repeat read-only preflight passed",
      accounts: plan.sourceAccounts.length,
      linkedAcademicRecords: plan.linkedRecords.length,
      supportRequests: plan.supportDocs.length,
      notifications: plan.notificationDocs.length,
      targetIdCollisions: plan.collisionCheck.targetUserCollisions,
      targetEmailCollisions: plan.collisionCheck.targetAdminCollisions,
      writes: 0,
    }));
    const newCredentials = makeNewCredentials(plan.mapping);
    const changes = await makeChanges(plan, newCredentials);
    ensureIgnoreRules();
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    backupDir = path.join(DATABASE_DIR, "demo_credential_migration_" + timestamp);
    backupState = createBackup(backupDir, plan, changes, newCredentials);
    writeJournal(backupDir, "backup-created");
    console.log(JSON.stringify({ phase: "private recovery backup created", documentsBackedUp: changes.length, localSourceFilesBackedUp: plan.localStages.length }));

    writeJournal(backupDir, "database-transaction-started");
    databaseWriteAttempted = true;
    await applyMongoChanges(db, connection.client, changes);
    committed = true;
    writeJournal(backupDir, "database-transaction-committed");
    await verifyDatabase(db, plan, changes, newCredentials);
    commitLocalFiles(backupState.state, backupState.updatedCredentials);
    writeJournal(backupDir, "local-files-committed");
    verifyLocalFiles(plan.mapping, newCredentials);
    await connection.client.close();
    const live = await verifyLiveLogins(connection.uri, config.database, plan, newCredentials);

    const finalConnection = await openDatabase(config);
    try {
      await verifyDatabase(finalConnection.client.db(config.database), plan, changes, newCredentials);
    } finally {
      await finalConnection.client.close();
    }
    writeJournal(backupDir, "complete", live);
    console.log(JSON.stringify({
      phase: "migration complete",
      accountsUpdated: 174,
      academicRecordsUpdated: 174,
      supportRequestsUpdated: 2,
      notificationsUpdated: 2,
      localDatasetFilesUpdated: plan.localStages.length,
      credentialsCsvRows: 174,
      demoMarkersPreserved: true,
      verifiedAcademicRecordsMixed: false,
      ...live,
      recoveryBackup: backupDir,
      passwordsLogged: false,
    }));
  } catch (error) {
    let recovered = false;
    if (databaseWriteAttempted && backupState) {
      try {
        if (connection.client.topology?.isConnected?.()) {
          // Use a fresh client and restore only if every affected row still matches the migration's after-image.
        }
        await rollbackChanges(config, backupState.state);
        restoreFiles(backupState.state);
        if (backupDir) writeJournal(backupDir, "automatically-rolled-back");
        recovered = true;
      } catch (_) {
        if (backupDir) writeJournal(backupDir, "rollback-required", { recoveryCommand: "node server/scripts/migrateDemoStudentCredentials.js --recover " + backupDir });
      }
    }
    if (!committed && fs.existsSync(CSV_TEMP)) {
      try { fs.unlinkSync(CSV_TEMP); } catch (_) {}
    }
    console.error(JSON.stringify({
      phase: recovered ? "migration failed and was rolled back" : "migration stopped",
      error: error.publicMessage || error.name,
      databaseWritesCommitted: committed,
      automaticallyRecovered: recovered,
      recoveryBackup: backupDir || undefined,
      passwordsLogged: false,
    }));
    process.exitCode = 2;
  } finally {
    if (connection.client) await connection.client.close().catch(() => {});
  }
};

if (require.main === module) {
  const mode = process.argv[2];
  if (mode === "--password-preflight") {
    (async () => {
      const config = connectionConfig();
      const connection = await openDatabase(config);
      try {
        const plan = await runPasswordOnlyPreflight(connection.client.db(config.database));
        console.log(JSON.stringify({ phase: "read-only password preflight passed", confirmedSyntheticAccounts: plan.accounts.length,
          linkedAcademicRecords: plan.linked.length, credentialsRows: plan.credentials.length, writes: 0, passwordsLogged: false }));
      } finally { await connection.client.close(); }
    })().catch((error) => {
      console.error(JSON.stringify({ phase: "password preflight stopped", error: error.publicMessage || error.name, writes: 0 }));
      process.exitCode = 2;
    });
  } else if (mode === "--password-apply") {
    runPasswordOnlyApply().catch(() => { process.exitCode = 2; });
  } else if (mode === "--preflight") {
    (async () => {
      const config = connectionConfig();
      const connection = await openDatabase(config);
      try {
        const plan = await runPreflight(connection.client.db(config.database));
        console.log(JSON.stringify({
          phase: "read-only preflight passed",
          confirmedSyntheticAccounts: plan.sourceAccounts.length,
          linkedAcademicRecords: plan.linkedRecords.length,
          confirmedSupportRequests: plan.supportDocs.length,
          confirmedNotifications: plan.notificationDocs.length,
          sourceFilesReady: plan.localStages.length,
          targetIdCollisions: 0,
          targetEmailCollisions: 0,
          writes: 0,
        }));
      } finally { await connection.client.close(); }
    })().catch((error) => {
      console.error(JSON.stringify({ phase: "preflight stopped", error: error.publicMessage || error.name, writes: 0 }));
      process.exitCode = 2;
    });
  } else if (mode === "--apply") {
    runApply().catch(() => { process.exitCode = 2; });
  } else if (mode === "--recover" && process.argv[3]) {
    recover(process.argv[3]).catch((error) => {
      console.error(JSON.stringify({ phase: "recovery stopped", error: error.publicMessage || error.name }));
      process.exitCode = 2;
    });
  } else {
    console.error("Use --password-preflight, --password-apply, --preflight, --apply, or --recover <private-backup-directory>.");
    process.exitCode = 2;
  }
}

module.exports = { makeMapping, passwordValid, passwordFromStudentId, runPasswordOnlyPreflight, runPasswordOnlyPostverify, readCredentials, stageLocalFiles, runPreflight, makeNewCredentials, makeChanges, applyMongoChanges, verifyDatabase, verifyLocalFiles };
