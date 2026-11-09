// These accounts were provisioned from the reviewed dataset. Ordinary profile
// text is not a catalog: it may contain arbitrary or misspelled values.
module.exports = async (User) => {
  const rows = await User.find({
    role: "student", isDemo: true,
    demoAccountSource: { $type: "string", $ne: "" },
    demoDatasetStudentId: { $type: "string", $ne: "" },
  }).select("department program").lean();
  const mapping = new Map();
  for (const row of rows) {
    const department = typeof row.department === "string" ? row.department.trim() : "";
    const program = typeof row.program === "string" ? row.program.trim() : "";
    if (!department || !program) continue;
    if (!mapping.has(department)) mapping.set(department, new Set());
    mapping.get(department).add(program);
  }
  const departments = [...mapping.keys()].sort();
  return {
    departments,
    programs: [...new Set([...mapping.values()].flatMap((items) => [...items]))].sort(),
    programsByDepartment: Object.fromEntries(departments.map((department) => [department, [...mapping.get(department)].sort()])),
  };
};
