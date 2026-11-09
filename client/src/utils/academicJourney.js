// Milestone numbers describe the journey, not the university's academic level codes.
const stages = [
  { id: "diploma", label: "Diploma" },
  { id: "advanced", label: "Advanced Diploma" },
  { id: "bachelor", label: "Bachelor" },
  { id: "graduation", label: "Graduation" },
];

const normalize = (value) => String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const stageIds = {
  diploma: "diploma", "level 2": "diploma", "level two": "diploma",
  advanced: "advanced", "advanced diploma": "advanced", advanceddiploma: "advanced", "level 3": "advanced", "level three": "advanced",
  bachelor: "bachelor", degree: "bachelor", "level 4": "bachelor", "level four": "bachelor",
  graduation: "graduation",
};

const getRecordedAcademicLevel = (student = {}) => {
  const record = student.academicRecord || {};
  const candidates = [record.academicLevel, record.currentAcademicLevel, student.recordedAcademicLevel,
    student.academicLevel, student.currentAcademicLevel, student.level];
  const rawLevel = candidates.find((value) => typeof value === "string" && stageIds[normalize(value)]);
  if (!rawLevel) return null;
  const stageId = stageIds[normalize(rawLevel)];
  return stages.find((stage) => stage.id === stageId)?.label || null;
};

const getVerificationStatus = (student = {}) => {
  const record = student.academicRecord || {};
  const values = [student.academicLevelVerified, student.isAcademicLevelVerified, student.verifiedAcademicLevel,
    record.verified, record.isVerified, record.academicLevelVerified].filter((value) => value !== undefined && value !== null);
  return values.length > 0 && values.every((value) => value === true);
};

const getJourneyMilestones = (student = {}) => {
  const record = student.academicRecord || {};
  const currentLabel = getRecordedAcademicLevel(student);
  const currentId = stages.find((stage) => stage.label === currentLabel)?.id;
  const verified = getVerificationStatus(student) && Boolean(currentId);
  const completed = student.completedStages ?? student.completedAcademicStages ?? student.verifiedStages ?? student.verifiedMilestones
    ?? record.completedStages ?? record.completedAcademicStages ?? record.verifiedStages ?? [];
  const completedValues = Array.isArray(completed) ? completed : typeof completed === "string" ? completed.split(",")
    : Object.keys(completed).filter((key) => completed[key] === true);
  const completedIds = completedValues.map((value) => stageIds[normalize(value)]).filter(Boolean);
  const currentIndex = stages.findIndex((stage) => stage.id === currentId);

  return stages.map((stage, index) => Object.assign({}, stage, {
    number: index + 1,
    status: stage.id === currentId ? "current" : !verified ? "not-verified"
      : completedIds.includes(stage.id) ? "completed" : index > currentIndex ? "upcoming" : "not-verified",
  }));
};

module.exports = { getJourneyMilestones, getRecordedAcademicLevel, getVerificationStatus };
