jest.mock('./advisor/remainingCourses', () => {
  const actual = jest.requireActual('./advisor/remainingCourses');
  return { ...actual, remainingCourseAnswer: jest.fn(actual.remainingCourseAnswer) };
});
const { buildAcademicView } = require('./studentAcademics');
const { respond } = require('./advisor/respond');
const { isRemainingCourseQuestion, remainingCourseAnswer } = require('./advisor/remainingCourses');
const context = () => ({ intents: [], turns: [], document: null });
const view = (overrides = {}, demo = false) => buildAcademicView({ _id: 'student-one' }, {
  verified: true, studyPlanVerified: true,
  studyPlan: ['C1', ' c1 ', 'C2', 'C3', 'C4'].map(courseCode => ({ courseCode, creditHours: 3 })),
  semesters: [{ courses: [
    { courseCode: 'c1', status: 'failed', grade: 'F' },
    { courseCode: 'C2', status: 'registered' },
    { courseCode: 'C3', status: 'failed', grade: 'F' },
    { courseCode: 'EXTRA', status: 'completed' },
  ] }, { courses: [{ courseCode: ' C1 ', status: 'completed', grade: 'B' }] }],
  ...overrides,
}, demo);
beforeEach(() => jest.clearAllMocks());

test.each(['How many courses remaining?', 'How many courses do I have left?', 'What is my number of remaining courses?', 'How many courses do I still need to pass?'])('recognizes a course-count question: %s', question => {
  expect(isRemainingCourseQuestion(question)).toBe(true);
  expect(respond(view(), question, context()).answer).toBe('You have 3 courses remaining.');
});
test('counts each required course once, including failed, registered and not attempted courses', () => {
  expect(respond(view(), 'How many courses remaining?', context()).answer).toBe('You have 3 courses remaining.');
});
test('uses the supplied student record and can return zero', () => {
  expect(respond(view({ studyPlan: [{ courseCode: 'C1' }] }), 'How many courses remaining?', context()).answer).toBe('You have 0 courses remaining.');
});
test.each([{ studyPlan: [] }, { studyPlan: [{}] }, { semesters: [] }, { semesters: [{}] }, { semesters: [{ courses: [{ courseCode: 'C1' }] }] }])('does not invent a count with missing data %#', overrides => {
  const answer = respond(view({ studyPlanVerified: false, ...overrides }), 'How many courses remaining?', context());
  expect(answer.answer).toContain("I can't calculate the exact count");
  expect(answer.needsSupport).toBe(true);
});
test('labels DEMO and unverified calculations', () => {
  expect(respond(view({}, true), 'How many courses remaining?', context()).answer).toBe('You have 3 courses remaining. DEMO / Unverified.');
  expect(respond(view({ studyPlanVerified: false }), 'How many courses remaining?', context()).answer).toContain('Unverified');
});
test('does not treat failed or incomplete grades as successful completion', () => {
  const student = view({ semesters: [{ courses: [{ courseCode: 'C1', status: 'completed', grade: 'F' }] }] });
  expect(respond(student, 'How many courses remaining?', context()).answer).toBe('You have 4 courses remaining.');
});
test('calculates from all 174 bundled synthetic students without altering the dataset', () => {
  const { sourceInput } = require('./scripts/provisionDemoStudents');
  const input = sourceInput();
  const original = JSON.stringify(input.records);
  expect(input.records).toHaveLength(174);
  for (const record of input.records) {
    const required = new Set(record.studyPlan.map(c => c.courseCode.trim().toUpperCase()));
    const passed = new Set(record.semesters.flatMap(s => s.courses).filter(c => c.status === 'completed').map(c => c.courseCode.trim().toUpperCase()));
    const expected = [...required].filter(id => !passed.has(id)).length;
    const student = buildAcademicView({ _id: record.datasetStudentId }, record, true);
    expect(respond(student, 'How many courses remaining?', context()).answer).toBe(`You have ${expected} courses remaining. DEMO / Unverified.`);
  }
  expect(JSON.stringify(input.records)).toBe(original);
});
test.each(['What is my GPA?', 'What should I register next semester?', 'How many credits remaining?', 'Explain database normalization', 'How many courses remaining? Also explain my GPA.'])('leaves unrelated or combined questions on the existing response path: %s', question => {
  expect(isRemainingCourseQuestion(question)).toBe(false);
  const answer = respond(view(), question, context());
  expect(remainingCourseAnswer).not.toHaveBeenCalled();
  expect(answer.nlp).toBeDefined();
});
