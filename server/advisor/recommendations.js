function recommendations(data) {
  const lines = [];
  for (const c of data.priorities.slice(0, 5)) lines.push(`${c.courseCode} (${c.courseName || ''}): prioritize a retake because it is recorded failed; ${c.unlocks} remaining plan course(s) list it as a prerequisite.`);
  if (data.failed.length) lines.push('Reserve weekly revision sessions for failed subjects because unresolved gaps can make additional coursework harder.');
  return lines;
}
module.exports = {
  recommendations
};
