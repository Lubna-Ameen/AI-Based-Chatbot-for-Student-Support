const code = value => typeof value === 'string' ? value.trim().toUpperCase() : '';

function isRemainingCourseQuestion(question) {
  const text = question.toLowerCase().trim().replace(/[?.!]+$/, '').replace(/\s+/g, ' ');
  return /^(?:how many (?:required )?(?:courses|subjects|classes) (?:are )?(?:remaining|left)(?: for me)?|how many (?:required )?(?:courses|subjects|classes) (?:do i (?:have|still have|need)(?: to complete| to pass)?|are there) (?:remaining|left)|how many (?:required )?(?:courses|subjects|classes) do i (?:still )?need to (?:complete|pass)|(?:what is |what's |tell me )?(?:the |my )?(?:number|count) of (?:remaining|required remaining) (?:courses|subjects|classes))(?: to graduate| in my study plan)?$/.test(text);
}

function remainingCourseAnswer(view) {
  const record = view.student.academicRecord;
  const provenance = view.student.provenance;
  const label = provenance.kind === 'demo' ? ' DEMO / Unverified.' :
    !provenance.officiallyVerified || !record?.studyPlanVerified ? ' Unverified study-plan result.' : '';
  const unavailable = () => ({ answer: "I can't calculate the exact count because complete course outcomes and study-plan requirements are unavailable." + label,
    intents: ['registration'], provenance, needsSupport: true });
  if (Object.hasOwn(view.progress || {}, 'graduationProgressReason')) {
    const count = view.progress.remainingCourses;
    return view.progress.graduationProgressReason === null && Number.isInteger(count) && count >= 0
      ? { answer: `You have ${count} courses remaining.`, intents: ['registration'], provenance, needsSupport: false }
      : unavailable();
  }
  if (!record || !Array.isArray(record.studyPlan) || !record.studyPlan.length ||
      !Array.isArray(record.semesters) || !record.semesters.length ||
      record.semesters.some(s => !Array.isArray(s.courses))) return unavailable();
  const plan = record.studyPlan;
  // An unidentified requirement or elective slot cannot be resolved to a course count.
  if (plan.some(c => !code(c.courseCode))) return unavailable();
  const required = new Set(plan.filter(c => c.required !== false).map(c => code(c.courseCode)));
  const completed = new Set();
  for (const course of record.semesters.flatMap(s => s.courses)) {
    const id = code(course.courseCode);
    if (!id) return unavailable();
    if (!required.has(id)) continue;
    if (!['completed', 'failed', 'registered', 'withdrawn', 'incomplete', 'in_progress', 'planned', 'dropped'].includes(course.status)) return unavailable();
    if (course.status === 'completed' && !['F', 'FAIL', 'FAILED', 'W', 'I'].includes(code(course.grade))) completed.add(id);
  }
  const count = [...required].filter(id => !completed.has(id)).length;
  return { answer: `You have ${count} courses remaining.` + label,
    intents: ['registration'], provenance, needsSupport: false };
}

module.exports = { isRemainingCourseQuestion, remainingCourseAnswer };
