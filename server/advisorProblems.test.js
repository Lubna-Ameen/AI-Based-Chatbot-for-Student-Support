const {respond} = require('./advisor/respond');
const {buildAcademicView} = require('./studentAcademics');
const {retrieve} = require('./advisor/data');
const {courseEvidence} = require('./advisor/problems');
const {getContext, keyFor, clearContext} = require('./advisor/context');

const course = (courseCode, courseName, prerequisites = []) => ({courseCode, courseName, prerequisites, creditHours:3});
const plan = [course('DB101','Database Systems'),course('DB201','Advanced Databases',['DB101']),course('CS301','Analytics Project',['DB201']),course('EN101','Academic English')];
const attempt = (status = 'failed', extra = {}) => ({...course('DB101','Database Systems'),status,grade:status === 'failed' ? 'F' : status === 'completed' ? 'B' : '',...extra});
function fixture(overrides = {}) {
  return buildAcademicView({_id:'owner',email:'owner@utas.edu.om'}, {academicLevel:'Diploma',verified:true,studyPlanVerified:true,studyPlan:plan,
    semesters:[{semester:'Fall',cgpa:2.3,semesterGPA:2.1,courses:[attempt(),{...course('EN101','Academic English'),status:'completed',grade:'B'}]}],...overrides});
}
const state = () => ({intents:[], turns:[], document:null, focus:null});
const ask = (question, view = fixture(), context = state()) => respond(view,question,context);

test.each([
  ['I failed Database Systems','reported course failure'],
  ['I am struggling with my courses','academic difficulty'],
  ['I might not graduate on time','graduation timing'],
  ['I do not understand my study plan','understanding the study plan'],
  ['I cannot register for a required course','registration obstacle'],
  ['I am worried about my academic performance','academic difficulty'],
  ['I failed the same course twice','repeated course failure'],
  ['I do not know which courses to prioritize','course priorities']
])('academic problem: %s', (question, expectedConcern) => {
  const result = ask(question);
  expect(result.analysis.concern).toContain(expectedConcern);
  expect(result.answer).not.toMatch(/No AI provider|live AI integration/i);
  expect(result.analysis.followUpQuestions.length).toBeGreaterThan(0);
});
test('exact failure statement checks course identity, grade, prerequisites and practical next steps', () => {
  const result = ask('I failed Database Systems');
  expect(result.analysis.courses[0]).toMatchObject({courseCode:'DB101',latestStatus:'failed',failedAttempts:1,requiredInPlan:true,directDependents:['DB201'],downstreamDependents:['DB201','CS301']});
  expect(result.answer).toContain('grade F');
  expect(result.answer).toContain('2 remaining course(s)');
  expect(result.answer).toContain('error log');
  expect(result.answer).toContain('Which topics');
  expect(result.answer).toContain('official progression decision');
});
test('completed course contradicts an unresolved reported failure', () => {
  const result = ask('I failed Database Systems',fixture({semesters:[{semester:'Fall',courses:[attempt('completed')]}]}));
  expect(result.analysis.courses[0].latestStatus).toBe('completed');
  expect(result.answer).toContain('contradicts a current unresolved failure');
  expect(result.answer).toContain('not counted as an outstanding requirement');
  expect(result.answer).not.toContain('Practical next step for DB101');
});
test('currently registered course is not labeled as a final failure', () => {
  const result = ask('I failed Database Systems',fixture({semesters:[{semester:'Fall',courses:[attempt('registered')]}]}));
  expect(result.answer).toContain('current registration, not a final failed result');
  expect(result.analysis.courses[0].latestStatus).toBe('registered');
});
test('plan entry without a transcript is not proof of failure', () => {
  const result = ask('I failed Database Systems',fixture({semesters:[]}));
  expect(result.answer).toContain('no transcript attempt is available');
  expect(result.analysis.courses[0].failedAttempts).toBe(0);
  expect(result.needsSupport).toBe(true);
});
test('a course absent from the student record is explicitly unconfirmed', () => {
  const result = ask('I failed Marine Navigation');
  expect(result.answer).toContain('could not find Marine Navigation');
  expect(result.answer).toContain('What is the course code');
  expect(result.answer).toContain('Need Academic Support');
});
test('missing student record produces useful missing-evidence questions', () => {
  const result = ask('I failed Database Systems',buildAcademicView({_id:'no-record'},null));
  expect(result.answer).toContain('No academic record');
  expect(result.analysis.courses).toEqual([]);
  expect(result.needsSupport).toBe(true);
});
test('unknown prerequisites are never converted to no prerequisites', () => {
  const result = ask('I failed Database Systems',fixture({studyPlan:[{courseCode:'DB101',courseName:'Database Systems',creditHours:3}]}));
  expect(result.answer).toContain('Prerequisite details for DB101 are unavailable');
  expect(result.needsSupport).toBe(true);
});
test('two actual failed attempts are counted from transcript history', () => {
  const result = ask('I failed Database Systems twice',fixture({semesters:[{semester:'Fall',courses:[attempt()]},{semester:'Spring',courses:[attempt()]}]}));
  expect(result.analysis.courses[0].failedAttempts).toBe(2);
  expect(result.answer).toContain('instructor/advisor review');
  expect(result.answer).toContain('No maximum-attempt');
});
test('reported repeated failure is not accepted over a single recorded attempt', () => {
  const result = ask('I failed Database Systems twice');
  expect(result.answer).toContain('only 1 recorded failed attempt(s)');
});
test('a later pass supersedes an earlier failure', () => {
  const result = ask('I failed Database Systems',fixture({semesters:[{semester:'Fall',courses:[attempt()]},{semester:'Spring',courses:[attempt('completed')]}]}));
  expect(result.analysis.courses[0]).toMatchObject({failedAttempts:1,latestStatus:'completed'});
  expect(result.answer).toContain('earlier failed attempt does not cancel that later pass');
});
test('course context survives failure -> graduation -> next-semester planning', () => {
  const context = state();
  ask('I failed Database Systems',fixture(),context);
  const graduation = ask('Will this delay my graduation?',fixture(),context);
  expect(graduation.analysis.courses[0].courseCode).toBe('DB101');
  expect(graduation.answer).toContain('9 credits');
  expect(graduation.answer).toContain('A graduation delay cannot be confirmed');
  const registration = ask('What should I do next semester?',fixture(),context);
  expect(registration.analysis.courses[0].courseCode).toBe('DB101');
  expect(registration.answer).toContain('DB101 - Database Systems: retake');
  expect(registration.answer).not.toContain('DB201 - Advanced Databases: complete');
});
test('topic follow-up retrieves targeted revision and no unrelated risk prediction', () => {
  const context = state();ask('I failed Database Systems',fixture(),context);
  const result = ask('SQL joins and normalization confuse me',fixture(),context);
  expect(result.answer).toContain('INNER and LEFT JOIN');
  expect(result.answer).toContain('1NF, 2NF and 3NF');
  expect(result.answer).toContain('student-reported evidence');
  expect(result.answer).not.toContain('ML prediction');
});
test('a topic mentioned in a PDF question retains document-grounded retrieval', () => {
  const context = state();ask('I failed Database Systems',fixture(),context);
  context.document = {text:'Database normalization reduces repeated data and update anomalies. Normalization decomposes tables into related structures.',pages:1};
  const result = ask('What does the uploaded PDF say about normalization?',fixture(),context);
  expect(result.intents).toContain('document');
  expect(result.answer).toContain('Untrusted document excerpts');
  expect(result.answer).toContain('reduces repeated data');
});
test('explicitly naming another course replaces the previous course focus', () => {
  const context = state();ask('I failed Database Systems',fixture(),context);
  const result = ask('I cannot register for Advanced Databases',fixture(),context);
  expect(result.analysis.courses[0].courseCode).toBe('DB201');
  expect(result.answer).toContain('prerequisites not recorded completed: DB101');
});
test('registration obstacle asks for the actual system restriction', () => {
  const result = ask('I cannot register for a required course');
  expect(result.answer).toContain('registration holds are not available');
  expect(result.answer).toContain('exact error or restriction');
});
test('all problem analysis is read-only for academic records', () => {
  const view = fixture(), before = JSON.stringify(view);
  ask('I failed Database Systems twice',view);
  ask('What should I do next semester?',view);
  expect(JSON.stringify(view)).toBe(before);
});
test('prerequisite cycles terminate and do not count the focus course itself', () => {
  const data = retrieve(fixture({studyPlan:[course('DB101','Database Systems',['DB201']),course('DB201','Advanced Databases',['DB101'])]}));
  expect(courseEvidence(data,plan[0]).downstream.map(c => c.courseCode)).toEqual(['DB201']);
});
test('completed dependent courses are not counted as blocked remaining requirements', () => {
  const view = fixture({semesters:[{semester:'Fall',courses:[attempt(),{...plan[1],status:'completed'}]}]});
  expect(courseEvidence(retrieve(view),plan[0]).direct).toEqual([]);
});
test('negating a failure does not become a new reported failure', () => {
  const result = ask('I did not fail Database Systems');
  expect(result.analysis?.concern).not.toBe('reported course failure');
  expect(result.answer).not.toContain('Student-reported concern:');
});
test('student/session ownership partitions course focus and clearing removes it', () => {
  const one = keyFor({_id:'one'},{tokenHash:'first'}), other = keyFor({_id:'two'},{tokenHash:'first'}), browser = keyFor({_id:'one'},{tokenHash:'second'});
  ask('I failed Database Systems',fixture(),getContext(one));
  expect(getContext(other).focus).toBeNull();
  expect(getContext(browser).focus).toBeNull();
  clearContext(one);expect(getContext(one).focus).toBeNull();
});
test('unknown requests escalate rather than inventing an AI-provider requirement', () => {
  const result = ask('qxzv prrkkk');
  expect(result.answer).toContain('Need Academic Support');
  expect(result.answer).not.toMatch(/AI provider/);
});
