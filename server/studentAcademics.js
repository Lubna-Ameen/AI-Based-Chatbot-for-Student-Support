const { getJourneyMilestones } = require("../client/src/utils/academicJourney.js");
const { unavailableRisk, dataset1RiskEstimate } = require("./academicRisk");
const { calculateGraduationProgress } = require("./graduationProgress");
const numeric = (value) => typeof value === "number" && Number.isFinite(value) ? value : null;
const safeProfile = (student) => Object.fromEntries(["_id", "name", "email", "studentId", "phoneNumber", "program", "academicYear", "department", "role"].map((key) => [key, student[key]]));

const buildAcademicView = (student, inputRecord, demo = false, { graduationEvidence } = {}) => {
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
  const canEstimateFromPlan = planVerified && graduationEvidence === undefined;
  const approvedProgress = graduationEvidence === undefined ? null : calculateGraduationProgress(student, record, graduationEvidence);
  const completedCodes = new Set(completed.map((course) => course.courseCode.trim().toUpperCase()));
  const requiredCredits = canEstimateFromPlan ? plan.reduce((sum, course) => sum + (numeric(course.creditHours) || 0), 0) : null;
  const earnedPlanCredits = canEstimateFromPlan ? plan.filter((course) => completedCodes.has(course.courseCode.trim().toUpperCase())).reduce((sum, course) => sum + (numeric(course.creditHours) || 0), 0) : null;
  const milestones = getJourneyMilestones({ academicRecord: record || {} });
  // A recorded level can identify the current map stage without verifying the record.
  // Verification remains a separate official-record flag.
  const journeyVerified = verified;
  const demoRiskEstimate = demo ? dataset1RiskEstimate(student, inputRecord) : null;
  const recommendationItems = [];
  const recommend = (en, ar) => recommendationItems.push({ en, ar });
  const failedCodes = failed.map(course => course.courseCode).join(", ");
  if (failed.length) recommend(
    `Review these recorded failed courses with an advisor: ${failedCodes}. Start by identifying which topics need practice and confirming the applicable retake rules.`,
    `راجع المقررات الراسبة المسجلة مع مرشدك الأكاديمي: ${failedCodes}. حدّد الموضوعات التي تحتاج إلى تدريب وتحقّق من قواعد الإعادة المطبقة.`
  );
  if (registered.length) recommend(
    `Reserve weekly study blocks and review published assessment schedules because your record lists ${registered.length} registered course(s).`,
    `يضم سجلك ${registered.length} من المقررات المسجلة. خصص فترات مذاكرة أسبوعية لها وراجع جدول التقييمات المنشور لكل مقرر.`
  );
  if (record && !registered.length) recommend(
    "Set aside two study blocks this week. Use the first for the topic you find hardest and the second to practice without notes.",
    "خصص جلستين للمذاكرة هذا الأسبوع. استخدم الأولى لأصعب موضوع والثانية للتدرب من دون ملاحظات."
  );
  if (numeric(latest?.semesterGPA) !== null && numeric(latest?.cgpa) !== null && latest.semesterGPA < latest.cgpa) recommend(
    "Your semester GPA is below your CGPA. Review recent assessment feedback and choose one topic to work on this week.",
    "معدلك الفصلي أقل من التراكمي. راجع ملاحظات التقييمات الأخيرة واختر موضوعًا واحدًا للعمل عليه هذا الأسبوع."
  );
  else if (numeric(latest?.cgpa) !== null) recommend(
    "Use your recorded CGPA as a starting point. Compare recent results and ask an advisor which courses and assessments offer the best opportunities to improve.",
    "استخدم معدلك التراكمي المسجل كنقطة انطلاق. قارن نتائجك الأخيرة واسأل مرشدك عن المقررات والتقييمات التي توفر أفضل فرص التحسين."
  );
  if (demoRiskEstimate?.band === "high") recommend(
    "Contact your academic advisor to make an attendance recovery plan and identify the next classes to prioritize.",
    "تواصل مع مرشدك الأكاديمي لوضع خطة لتحسين الحضور وتحديد المحاضرات التي ينبغي إعطاؤها الأولوية."
  );
  if (demoRiskEstimate?.band === "medium") recommend(
    "Review your missed classes and reserve time this week to catch up on their material.",
    "راجع المحاضرات التي فاتتك وخصص وقتًا هذا الأسبوع لتعويض محتواها."
  );
  if (demoRiskEstimate?.band === "low") recommend(
    "Keep your class routine and review attendance again after your next assessment.",
    "حافظ على انتظامك في المحاضرات وراجع حضورك بعد التقييم القادم."
  );
  if (!verified) recommend(
    "Ask the academic office to verify your record because " + (isDemo ? "the available data is DEMO and NOT OFFICIALLY VERIFIED." : "no officially verified academic record is available."),
    isDemo ? "البيانات المتاحة تجريبية وغير معتمدة رسميًا. تواصل مع المكتب الأكاديمي للتحقق من سجلك." : "لا يتوفر سجل أكاديمي معتمد. تواصل مع المكتب الأكاديمي للتحقق من سجلك."
  );
  if (verified && !planVerified) recommend(
    "Request a verified study plan because approved program requirements are needed to confirm remaining credits and graduation eligibility.",
    "اطلب خطة دراسية معتمدة لأن تأكيد الساعات المتبقية وأهلية التخرج يتطلب متطلبات البرنامج المعتمدة."
  );
  recommend("For exam preparation, solve practice questions without notes and use errors to choose what to review next.",
    "للاستعداد للامتحانات، حل أسئلة تدريبية دون الرجوع للملاحظات واستخدم أخطاءك لتحديد ما ستراجعه لاحقًا.");
  const provenance = { kind: isDemo ? "demo" : record ? "academic-record" : "unavailable", label: isDemo ? "DEMO ? NOT OFFICIALLY VERIFIED" : verified ? "Verified academic record" : "NOT OFFICIALLY VERIFIED", officiallyVerified: verified, source: record?.sourceName || null };
  const progress = {
    available: Boolean(record), provenance, academicJourneyVerified: journeyVerified,
    academicLevel: record?.academicLevel || null, recordedAcademicLevel: record?.academicLevel || null,
    academicLevelVerified: verified,
    currentCgpa: numeric(latest?.cgpa), semesterGpa: numeric(latest?.semesterGPA), levelCgpa: numeric(latest?.lcgpa),
    completedCourses: attempts.length ? completed.length : null, failedCourses: attempts.length ? failed.length : null,
    registeredCourses: attempts.length ? registered.length : null, completedCredits,
    remainingCourses: approvedProgress?.remainingCourses ?? (canEstimateFromPlan ? plan.filter((course) => !completedCodes.has(course.courseCode.trim().toUpperCase())).length : null),
    totalRequiredCredits: approvedProgress?.totalRequiredCredits ?? requiredCredits,
    remainingCredits: approvedProgress?.remainingCredits ?? (requiredCredits !== null && earnedPlanCredits !== null ? Math.max(0, requiredCredits - earnedPlanCredits) : null),
    graduationProgress: approvedProgress?.graduationProgress ?? (requiredCredits > 0 && earnedPlanCredits !== null ? Math.min(100, Math.round(earnedPlanCredits / requiredCredits * 100)) : null),
    studyPlanVerified: planVerified, studyPlan: plan, milestones, courses, courseAttempts: attempts,
  };
  if (approvedProgress) progress.graduationProgressReason = approvedProgress.reason;
  const attendance = courses.map((course) => numeric(course.attendancePercentage)).filter((value) => value !== null);
  const attendancePercent = demoRiskEstimate?.attendance ??
    (attendance.length ? Math.round(attendance.reduce((sum, value) => sum + value, 0) / attendance.length)
      : isDemo ? numeric(record?.demoSnapshot?.attendancePercentage) : null);
  const profile = { ...safeProfile(student), academicRecord: record, provenance, academicLevelVerified: verified,
    academicLevel: record?.academicLevel || null, gpa: progress.currentCgpa, semester: latest?.semester || null,
    semesterGpa: progress.semesterGpa, lcgpa: progress.levelCgpa, registeredCoursesCount: progress.registeredCourses, completedCourses: progress.completedCourses,
    failedCourses: progress.failedCourses, completedCredits, credits: completedCredits, totalCredits: progress.totalRequiredCredits,
    remainingCredits: progress.remainingCredits,
    graduationProgress: progress.graduationProgress, recommendationItems,
    recommendations: recommendationItems.map(item => item.en), courses,
    attendance: attendancePercent === null ? null : attendancePercent + "%",
    academicRisk: unavailableRisk(record),
    ...(demoRiskEstimate && { demoRiskEstimate }),
    aiPrediction: "", predictionStatus: "Unavailable: no trained prediction model is configured.", riskStatus: "", alerts: [],
  };
  return { student: profile, progress };
};
module.exports = { buildAcademicView, safeProfile };
