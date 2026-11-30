const { getJourneyMilestones } = require("../client/src/utils/academicJourney.js");
const { unavailableRisk } = require("./academicRisk");
const numeric = (value) => typeof value === "number" && Number.isFinite(value) ? value : null;
const safeProfile = (student) => Object.fromEntries(["_id", "name", "email", "studentId", "phoneNumber", "program", "academicYear", "department", "role"].map((key) => [key, student[key]]));

const buildAcademicView = (student, inputRecord, demo = false) => {
  const isDemo = demo || inputRecord?.sourceKind === "demo";
  const verified = !isDemo && inputRecord?.verified === true;
  const record = inputRecord ? { ...inputRecord, verified, studyPlanVerified: verified && inputRecord.studyPlanVerified === true } : null;
  const semesters = record?.semesters || [];
  const latest = semesters[semesters.length - 1];
  const attempts = semesters.flatMap((semester) => (semester.courses || []).map((course) => ({ ...course, semester: semester.semester })));
  const latestCourses = new Map();
  attempts.forEach((course) => latestCourses.set(String(course.courseCode).trim().toUpperCase(), course));
  const courses = [...latestCourses.values()];
  const completed = courses.filter((course) => course.status === "completed");
  const failed = courses.filter((course) => course.status === "failed");
  const registered = courses.filter((course) => course.status === "registered");
  const completedCredits = attempts.length ? completed.reduce((sum, course) => sum + (numeric(course.creditHours) || 0), 0) : null;
  const plan = record?.studyPlan || [];
  const planVerified = Boolean(record?.studyPlanVerified && plan.length);
  const completedCodes = new Set(completed.map((course) => course.courseCode.trim().toUpperCase()));
  const requiredCredits = planVerified ? plan.reduce((sum, course) => sum + (numeric(course.creditHours) || 0), 0) : null;
  const earnedPlanCredits = planVerified ? plan.filter((course) => completedCodes.has(course.courseCode.trim().toUpperCase())).reduce((sum, course) => sum + (numeric(course.creditHours) || 0), 0) : null;
  const milestones = getJourneyMilestones({ academicRecord: record || {} });
  // A recorded level can identify the current map stage without verifying the record.
  // Verification remains a separate official-record flag.
  const journeyVerified = verified;
  const recommendations = [];
  if (failed.length) recommendations.push("Review your failed courses with an academic advisor: " + failed.map((course) => course.courseCode).join(", ") + ". This is shown because these courses have a recorded failed status.");
  if (registered.length) recommendations.push("Review the requirements for " + registered.length + " registered course(s). This is shown because these courses are recorded as registered.");
  if (!verified) recommendations.push("Ask the academic office to verify your record. This is shown because " + (isDemo ? "the available data is DEMO and NOT OFFICIALLY VERIFIED." : "no officially verified academic record is available."));
  if (verified && !planVerified) recommendations.push("Request a verified study plan. Remaining credits and graduation eligibility cannot be confirmed without the approved program requirements, including applicable English-language requirements.");
  const provenance = { kind: isDemo ? "demo" : record ? "academic-record" : "unavailable", label: isDemo ? "DEMO ? NOT OFFICIALLY VERIFIED" : verified ? "Verified academic record" : "NOT OFFICIALLY VERIFIED", officiallyVerified: verified, source: record?.sourceName || null };
  const progress = {
    available: Boolean(record), provenance, academicJourneyVerified: journeyVerified,
    academicLevel: record?.academicLevel || null, recordedAcademicLevel: record?.academicLevel || null,
    academicLevelVerified: verified,
    currentCgpa: numeric(latest?.cgpa), semesterGpa: numeric(latest?.semesterGPA), levelCgpa: numeric(latest?.lcgpa),
    completedCourses: attempts.length ? completed.length : null, failedCourses: attempts.length ? failed.length : null,
    registeredCourses: attempts.length ? registered.length : null, completedCredits,
    remainingCourses: planVerified ? plan.filter((course) => !completedCodes.has(course.courseCode.trim().toUpperCase())).length : null,
    totalRequiredCredits: requiredCredits, remainingCredits: requiredCredits !== null && earnedPlanCredits !== null ? Math.max(0, requiredCredits - earnedPlanCredits) : null,
    graduationProgress: requiredCredits > 0 && earnedPlanCredits !== null ? Math.min(100, Math.round(earnedPlanCredits / requiredCredits * 100)) : null,
    studyPlanVerified: planVerified, studyPlan: plan, milestones, courses, courseAttempts: attempts,
  };
  const attendance = courses.map((course) => numeric(course.attendancePercentage)).filter((value) => value !== null);
  const profile = { ...safeProfile(student), academicRecord: record, provenance, academicLevelVerified: verified,
    academicLevel: record?.academicLevel || null, gpa: progress.currentCgpa, semester: latest?.semester || null,
    semesterGpa: progress.semesterGpa, lcgpa: progress.levelCgpa, registeredCoursesCount: progress.registeredCourses, completedCourses: progress.completedCourses,
    failedCourses: progress.failedCourses, completedCredits, credits: completedCredits, totalCredits: requiredCredits,
    graduationProgress: progress.graduationProgress, recommendations, courses,
    attendance: attendance.length ? Math.round(attendance.reduce((sum, value) => sum + value, 0) / attendance.length) + "%" : isDemo && numeric(record?.demoSnapshot?.attendancePercentage) !== null ? record.demoSnapshot.attendancePercentage + "%" : null,
    academicRisk: unavailableRisk(record),
    aiPrediction: "", predictionStatus: "Unavailable: no trained prediction model is configured.", riskStatus: "", alerts: [],
  };
  return { student: profile, progress };
};
module.exports = { buildAcademicView, safeProfile };
