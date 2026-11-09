const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcrypt");
const request = require("supertest");
const mongoose = require("mongoose");
const { sourceInput, credentialsFor, provision, preflight } = require("./scripts/provisionDemoStudents");
const { app, UserModel, DemoAcademicRecordModel, AcademicRecordModel, StudentSessionModel, OtpModel } = require("./index");
const { isUtasStudentEmail } = require("../client/src/utils/studentEmail");
const full = sourceInput();
const chosen = [full.students[0], full.students[3]];
const input = { ...full, students: chosen, records: chosen.map((student) => full.records.find((record) => record.datasetStudentId === student.studentId)) };
const models = { User: UserModel, Academic: DemoAcademicRecordModel };
const credentials = chosen.map((student, index) => ({ studentId: student.studentId, email: student.email, temporaryPassword: "Test-fixture-unique-secret-" + index + "-aA1!" }));
const same = (left, right) => String(left).toLowerCase() === String(right).toLowerCase();
const match = (row, query) => Object.entries(query).every(([key, expected]) => {
  if (key === "$or") return expected.some((part) => match(row, part));
  if (expected?.$in) return expected.$in.some((value) => same(row[key], value));
  if (expected?.$ne !== undefined) return row[key] !== expected.$ne;
  if (expected?.$regex) return new RegExp(expected.$regex, expected.$options).test(row[key]);
  return same(row[key], expected);
});
const fakeDatabase = () => {
  const tables = new Map();
  return { collection: (name) => {
    if (!tables.has(name)) {
      const rows = [];
      tables.set(name, {
        rows,
        find: (query) => ({ toArray: async () => rows.filter((row) => match(row, query)) }),
        findOne: async (query) => rows.find((row) => match(row, query)) || null,
        listIndexes: () => ({ toArray: async () => [{ name: "email_1", key: { email: 1 }, unique: true }] }),
        insertOne: jest.fn(async (row) => {
          if (rows.some((old) => same(old._id, row._id) || (name === "users" && same(old.email, row.email)))) { const error = new Error("duplicate"); error.code = 11000; throw error; }
          rows.push(row); return { insertedId: row._id };
        }),
      });
    }
    return tables.get(name);
  } };
};
let db;
beforeAll(async () => { db = fakeDatabase(); await provision(db, input, credentials, models); }, 30000);
afterEach(() => jest.restoreAllMocks());

test("all 174 source emails are canonical UTAS emails with valid academic links", () => {
  expect(full.students).toHaveLength(174);
  expect(new Set(full.students.map((student) => student.email)).size).toBe(174);
  expect(full.students.every((student) => isUtasStudentEmail(student.email))).toBe(true);
  expect(full.records).toHaveLength(174);
});
test("174 local credentials are unique and rerunning preserves the file byte-for-byte", () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "demo-credentials-test-"));
  const filename = path.join(directory, "credentials.csv");
  try {
    const first = credentialsFor(full.students, filename);
    const before = fs.readFileSync(filename);
    const second = credentialsFor(full.students, filename);
    expect(first.rows).toHaveLength(174);
    expect(new Set(first.rows.map((row) => row.temporaryPassword)).size).toBe(174);
    expect(second.reused).toBe(true);
    expect(fs.readFileSync(filename).equals(before)).toBe(true);
    expect(second.rows.map((row) => row.email)).toEqual(full.students.map((student) => student.email));
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});
test("MongoDB receives only bcrypt hashes and unverified, correctly linked demo academics", async () => {
  const users = db.collection("users").rows, records = db.collection("academic_demo_records").rows;
  expect(users).toHaveLength(2); expect(records).toHaveLength(2);
  for (const user of users) {
    const credential = credentials.find((row) => row.studentId === user.studentId);
    expect(user.password.startsWith("$2b$12$")).toBe(true);
    expect(await bcrypt.compare(credential.temporaryPassword, user.password)).toBe(true);
    expect(user.isDemo).toBe(true); expect(user.isVerified).toBe(true);
    const record = records.find((row) => same(row.studentId, user._id));
    expect(record.datasetStudentId).toBe(user.studentId);
    expect(record.verified).toBe(false); expect(record.studyPlanVerified).toBe(false);
  }
});
test("rerunning inserts no accounts or academic records and resets no passwords", async () => {
  const before = JSON.stringify([db.collection("users").rows, db.collection("academic_demo_records").rows]);
  const result = await provision(db, input, credentials, models);
  expect(result).toMatchObject({ accountsCreated: 0, accountsReused: 2, academicRecordsInserted: 0, successfullyLinked: 2 });
  expect(JSON.stringify([db.collection("users").rows, db.collection("academic_demo_records").rows])).toBe(before);
});
test("a real email conflict aborts the entire batch before any account insert", async () => {
  const database = fakeDatabase();
  const real = { _id: new mongoose.Types.ObjectId(), email: chosen[1].email, studentId: "REAL", password: "preserve-exactly", role: "student", isDemo: false };
  database.collection("users").rows.push(real);
  await expect(provision(database, input, credentials, models)).rejects.toThrow(/conflict/);
  expect(database.collection("users").insertOne).not.toHaveBeenCalled();
  expect(real.password).toBe("preserve-exactly");
  expect(database.collection("academic_demo_records").rows).toHaveLength(0);
});
test("foreign academic linkage is rejected without changing accounts", async () => {
  const database = fakeDatabase();
  database.collection("academic_demo_records").rows.push({ datasetStudentId: chosen[0].studentId, studentId: new mongoose.Types.ObjectId(), sourceKind: "demo", verified: false });
  await expect(preflight(database, input, credentials)).rejects.toThrow(/linkage/);
  expect(database.collection("users").insertOne).not.toHaveBeenCalled();
});
test("changed or lost credentials never reset an existing demo password", async () => {
  const wrong = credentials.map((row) => ({ ...row, temporaryPassword: "A-different-existing-local-password-1!" }));
  const before = db.collection("users").rows.map((row) => row.password);
  await expect(provision(db, input, wrong, models)).rejects.toThrow(/no password reset/);
  expect(db.collection("users").rows.map((row) => row.password)).toEqual(before);
});

test("two different demo accounts log in through the existing endpoint and see only their own courses/grades/plan", async () => {
  const sessions = [];
  const otp = jest.spyOn(OtpModel, "findOneAndUpdate");
  jest.spyOn(UserModel, "findOne").mockImplementation((query) => db.collection("users").findOne(query));
  jest.spyOn(AcademicRecordModel, "findOne").mockResolvedValue(null);
  jest.spyOn(DemoAcademicRecordModel, "findOne").mockImplementation((query) => db.collection("academic_demo_records").findOne(query));
  jest.spyOn(StudentSessionModel, "create").mockImplementation(async (row) => { const session = { _id: new mongoose.Types.ObjectId(), ...row }; sessions.push(session); return session; });
  jest.spyOn(StudentSessionModel, "findOne").mockImplementation(async (query) => sessions.find((row) => row.tokenHash === query.tokenHash) || null);
  jest.spyOn(StudentSessionModel, "deleteOne").mockResolvedValue({ deletedCount: 1 });
  for (const credential of credentials) {
    const agent = request.agent(app);
    const login = await agent.post("/login").send({ email: credential.email, password: credential.temporaryPassword });
    expect(login.status).toBe(200);
    expect(login.body.user.email).toBe(credential.email);
    expect(login.body.user.password).toBeUndefined();
    expect(JSON.stringify(login.body).includes(credential.temporaryPassword)).toBe(false);
    const view = await agent.get("/student/me");
    expect(view.status).toBe(200);
    expect(view.body.student.academicRecord.datasetStudentId).toBe(credential.studentId);
    expect(view.body.student.academicRecord.studentId).toBe(login.body.user._id);
    const expected = input.records.find((row) => row.datasetStudentId === credential.studentId);
    expect(view.body.student.academicRecord.studyPlan.map((course) => course.courseCode)).toEqual(expected.studyPlan.map((course) => course.courseCode));
    expect(view.body.student.academicRecord.semesters.at(-1).cgpa).toBe(expected.semesters.at(-1).cgpa);
    expect(view.body.student.academicRecord.semesters.at(-1).courses.map((course) => course.courseCode)).toEqual(expected.semesters.at(-1).courses.map((course) => course.courseCode));
    expect(view.body.progress.academicJourneyVerified).toBe(false);
    const other = credentials.find((row) => row.studentId !== credential.studentId);
    expect((await agent.get("/student/academic-progress").query({ email: other.email })).status).toBe(403);
    expect((await agent.get("/student/academic-progress")).body.student._id).toBe(login.body.user._id);
    await agent.post("/student/auth/logout").send({});
  }
  expect(otp).not.toHaveBeenCalled();
});

test.each(["student@gmail.com", "student@example.com", "student@utas.edu.om.evil", "student@sub.utas.edu.om"])("backend rejects non-UTAS student authentication for %s", async (email) => {
  const lookup = jest.spyOn(UserModel, "findOne");
  for (const route of ["/login", "/register"]) expect((await request(app).post(route).send({ email, password: "irrelevant-password" })).status).toBe(400);
  expect(lookup).not.toHaveBeenCalled();
});
test("demo recovery never sends email, while existing real-student recovery tests remain unchanged", async () => {
  jest.spyOn(UserModel, "findOne").mockResolvedValue({ isDemo: true, email: chosen[0].email });
  const otp = jest.spyOn(OtpModel, "findOneAndUpdate");
  const response = await request(app).post("/forgot-password").send({ email: chosen[0].email });
  expect(response.status).toBe(400);
  expect(response.body.message).toMatch(/Demo email recovery is unavailable/);
  expect(otp).not.toHaveBeenCalled();
});


test("adds only the existing schema-declared email index when duplicate preflight passes", async () => {
  const database = fakeDatabase(), users = database.collection("users");
  users.listIndexes = () => ({ toArray: async () => [] });
  users.aggregate = () => ({ toArray: async () => [] });
  users.createIndex = jest.fn(async () => "email_1");
  const result = await provision(database, input, credentials, models);
  expect(users.createIndex).toHaveBeenCalledWith({ email: 1 }, { unique: true, name: "email_1" });
  expect(result.accountsCreated).toBe(2);
  expect(result.successfullyLinked).toBe(2);
});

test("pre-existing real duplicate emails prevent index creation and every account insert", async () => {
  const database = fakeDatabase(), users = database.collection("users");
  users.rows.push({ _id: "real1", email: "existing@utas.edu.om", password: "unchanged1" }, { _id: "real2", email: "existing@utas.edu.om", password: "unchanged2" });
  const before = JSON.stringify(users.rows);
  users.listIndexes = () => ({ toArray: async () => [] });
  users.aggregate = () => ({ toArray: async () => [{ count: 2 }] });
  users.createIndex = jest.fn();
  await expect(provision(database, input, credentials, models)).rejects.toThrow(/duplicate emails/);
  expect(users.createIndex).not.toHaveBeenCalled();
  expect(users.insertOne).not.toHaveBeenCalled();
  expect(JSON.stringify(users.rows)).toBe(before);
});
