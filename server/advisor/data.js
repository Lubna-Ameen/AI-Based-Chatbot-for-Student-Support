const catalog = new Map(require('../dataset/courses.json').map(course => [course.courseCode, course]));
const code = value => String(value || '').trim().toUpperCase();
function retrieve(view) {
  const record = view.student.academicRecord;
  const demo = view.student.provenance.kind === 'demo';
  const courses = view.progress.courses || [];
  const completed = new Set(courses.filter(c => c.status === 'completed').map(c => code(c.courseCode)));
  const registered = new Set(courses.filter(c => c.status === 'registered').map(c => code(c.courseCode)));
  const passed = courses.filter(c => c.status === 'completed');
  const completedCredits = !record || passed.some(c => typeof c.creditHours !== 'number' || !Number.isFinite(c.creditHours) || c.creditHours <= 0) ? null : passed.reduce((sum,c) => sum + c.creditHours, 0);
  const plan = (record?.studyPlan || []).map(c => {
    const synthetic = demo ? catalog.get(code(c.courseCode)) : null;
    return {...c, prerequisites: synthetic?.prerequisites || (Array.isArray(c.prerequisites) ? c.prerequisites : null), level: synthetic?.level || null};
  });
  const remaining = plan.filter(c => !completed.has(code(c.courseCode)));
  const failed = courses.filter(c => c.status === 'failed');
  const unlocks = course => remaining.filter(c => c.prerequisites?.some(p => code(p) === code(course.courseCode))).length;
  const priorities = failed.map(c => ({...c, unlocks: unlocks(c)})).sort((a,b) => b.unlocks - a.unlocks || (b.creditHours || 0) - (a.creditHours || 0));
  const levels = ['Diploma', 'Advanced Diploma', 'Bachelor'];
  const eligible = remaining.filter(c => !registered.has(code(c.courseCode)) && c.prerequisites !== null && c.prerequisites.every(p => completed.has(code(p)))
    && (!demo || !c.level || levels.indexOf(c.level) <= levels.indexOf(record.academicLevel)))
    .sort((a,b) => unlocks(b) - unlocks(a));
  return {record, demo, courses, attempts: view.progress.courseAttempts || [], completed, registered, completedCredits, plan, remaining, failed, priorities, eligible, progress: view.progress, student: view.student};
}
module.exports = { retrieve, code };
