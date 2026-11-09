const path = require("path");
const fs = require("fs");
const { auditDataset, parseCsv, applyPlan, run } = require("./scripts/importDemoDataset");
const source = path.resolve(__dirname, "dataset");
afterEach(() => jest.restoreAllMocks());

test("all supplied JSON and CSV files pass structure, cell parity, identities and reference checks", () => {
  const { report, plans } = auditDataset(source);
  expect(report.datasetStructurallyReady).toBe(true);
  expect(report.duplicateStudentIds).toBe(0);
  expect(report.missingRequiredFields).toBe(0);
  expect(report.files.filter((file) => file.csv.startsWith("matches"))).toHaveLength(5);
  expect(report.validation).toMatchObject({ students: 174, catalogCourses: 1160, transcriptRows: 4847 });
  expect(plans.every((plan) => plan.collection.startsWith("demo_"))).toBe(true);
  expect(plans.flatMap((plan) => plan.documents).every((row) => row.isDemo === true && row.verified === false)).toBe(true);
  expect(report.warnings.join(" ")).toMatch(/174 missing phone/);
});
test("CSV parsing preserves BOM, quoted JSON, commas, escaped quotes, and embedded newlines", () => {
  expect(parseCsv('\uFEFFid,note\r\n1,"hello, world"\r\n2,"say ""hi""\nnext"\r\n')).toEqual([["id", "note"], ["1", "hello, world"], ["2", 'say "hi"\nnext']]);
  expect(() => parseCsv('id\n"unterminated')).toThrow(/quote/);
});
test.each([
  ["students.json", (rows) => rows.push(rows[0])],
  ["students.json", (rows) => { delete rows[0].name; }],
  ["ml_demo_features.json", (rows) => { rows[0].isTrainedModelOutput = true; }],
  ["ml_demo_features.json", (rows) => { rows[0].cgpa = 0; }],
  ["departments.json", (rows) => { rows[0].department = "UNKNOWN"; }],
])("rejects invalid data or inconsistent CSV in %s", (file, mutate) => {
  const original = fs.readFileSync;
  jest.spyOn(fs, "readFileSync").mockImplementation((filename, ...args) => {
    const text = original(filename, ...args);
    if (path.resolve(String(filename)) !== path.join(source, file)) return text;
    const rows = JSON.parse(text); mutate(rows); return JSON.stringify(rows);
  });
  expect(() => auditDataset(source)).toThrow();
});
test("default dry run never opens a MongoDB connection", async () => {
  const { MongoClient } = require("mongoose").mongo;
  const connect = jest.spyOn(MongoClient.prototype, "connect").mockRejectedValue(new Error("Unexpected connection"));
  jest.spyOn(console, "log").mockImplementation(() => {});
  const report = await run([source, "--dry-run"]);
  expect(report.databaseWrites).toBe(0);
  expect(connect).not.toHaveBeenCalled();
});
test("apply requires explicit confirmation and matching database name flags", async () => {
  await expect(run([source, "--apply"])).rejects.toThrow(/requires/);
  await expect(run([source, "--apply", "--dry-run", "--confirm-demo-import", "--database", "Student"])).rejects.toThrow(/requires/);
});
test("non-demo destinations are rejected before touching the database", async () => {
  const db = { collection: jest.fn() };
  await expect(applyPlan(db, [{ collection: "users", keys: ["studentId"], documents: [] }])).rejects.toThrow(/non-demo/);
  expect(db.collection).not.toHaveBeenCalled();
});
test("existing demo documents are skipped intact and reruns cannot insert duplicates", async () => {
  const existing = { _id: "legacy-id", studentId: "DEMO1", name: "Keep exactly" };
  const stored = [existing];
  const collection = {
    findOne: jest.fn(async (filter) => stored.find((row) => filter.$or.some((clause) => Object.entries(clause).every(([key, value]) => row[key] === value)))),
    insertOne: jest.fn(async (row) => { stored.push({ ...row }); }),
  };
  const db = { collection: jest.fn(() => collection) };
  const plans = [{ collection: "demo_students", keys: ["studentId"], documents: [{ _id: "deterministic1", studentId: "DEMO1", name: "Must not replace" }, { _id: "deterministic2", studentId: "DEMO2", isDemo: true, verified: false }] }];
  expect(await applyPlan(db, plans)).toEqual({ inserted: 1, skipped: 1, updated: 0, deleted: 0 });
  expect(await applyPlan(db, plans)).toEqual({ inserted: 0, skipped: 2, updated: 0, deleted: 0 });
  expect(existing).toEqual({ _id: "legacy-id", studentId: "DEMO1", name: "Keep exactly" });
  expect(collection.insertOne).toHaveBeenCalledTimes(1);
});
