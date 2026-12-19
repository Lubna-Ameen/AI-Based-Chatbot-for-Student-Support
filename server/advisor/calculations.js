const finite = n => typeof n === 'number' && Number.isFinite(n);
function weightedGpa(courses, scale) {
  if (!courses.length || courses.some(c => !finite(c.creditHours) || c.creditHours <= 0 || !finite(scale?.[c.grade]))) return null;
  const credits = courses.reduce((s,c) => s + c.creditHours, 0);
  const points = courses.reduce((s,c) => s + c.creditHours * scale[c.grade], 0);
  return {credits, points, gpa: points / credits};
}
function remainingCredits(data) {
  if (Object.hasOwn(data.progress || {}, 'graduationProgressReason')) {
    return data.progress.graduationProgressReason === null && finite(data.progress.remainingCredits)
      ? data.progress.remainingCredits : null;
  }
  if (!data.plan.length || data.plan.some(c => !finite(c.creditHours) || c.creditHours <= 0)) return null;
  return data.remaining.reduce((sum,c) => sum + c.creditHours, 0);
}
function projectGpa({ points, countedCredits, newCredits, expectedGpa, targetGpa, maximumGpa = 4 }) {
  if (![points, countedCredits, newCredits, maximumGpa].every(finite) ||
      points < 0 || countedCredits < 0 || newCredits <= 0 || maximumGpa <= 0 ||
      points > countedCredits * maximumGpa ||
      [expectedGpa, targetGpa].some(value => value != null && (!finite(value) || value < 0 || value > maximumGpa))) return null;
  const total = countedCredits + newCredits;
  return {
    projected: expectedGpa == null ? null : (points + expectedGpa * newCredits) / total,
    required: targetGpa == null ? null : Math.max(0, (targetGpa * total - points) / newCredits),
    bestPossible: (points + maximumGpa * newCredits) / total,
  };
}

module.exports = { weightedGpa, remainingCredits, finite, projectGpa };
