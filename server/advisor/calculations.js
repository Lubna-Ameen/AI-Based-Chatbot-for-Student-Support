const finite = n => typeof n === 'number' && Number.isFinite(n);
function weightedGpa(courses, scale) {
  if (!courses.length || courses.some(c => !finite(c.creditHours) || c.creditHours <= 0 || !finite(scale?.[c.grade]))) return null;
  const credits = courses.reduce((s,c) => s + c.creditHours, 0);
  const points = courses.reduce((s,c) => s + c.creditHours * scale[c.grade], 0);
  return {credits, points, gpa: points / credits};
}
function remainingCredits(data) {
  if (!data.plan.length || data.plan.some(c => !finite(c.creditHours) || c.creditHours <= 0)) return null;
  return data.remaining.reduce((sum,c) => sum + c.creditHours, 0);
}
module.exports = { weightedGpa, remainingCredits, finite };
