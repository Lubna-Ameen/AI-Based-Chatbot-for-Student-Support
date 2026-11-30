const { languageFor } = require('./advisor/bilingual');
const { projectGpa } = require('./advisor/calculations');
const { distressAnswer, studySupport } = require('./advisor/studySupport');

test.each([
  ['How can I improve my academic performance?', 'academic_performance_improvement'],
  ['رسبت في المادة، ويش أسوي؟', 'failed_course_recovery'],
  ['مالي نفس أذاكر', 'study_motivation'],
  ['كيف أنظم وقتي؟', 'time_management'],
  ['كيف أستعد للفاينل؟', 'exam_preparation'],
  ['ما أفهم المحاضرات', 'learning_strategies'],
  ['I feel stressed about my assignments', 'study_wellbeing'],
  ['كيف أتجنب التعثر؟', 'academic_risk_prevention'],
  ['ويش تنصحني أسجل؟', 'course_selection'],
  ['كيف أحط هدف دراسي؟', 'academic_goal_setting'],
  ['راجع وضعي الدراسي', 'academic_progress_guidance'],
])('routes %s to %s', (question, intent) => {
  const response = studySupport(null, question, languageFor(question), {});
  expect(response.intents).toContain(intent);
  expect(response.answer.length).toBeGreaterThan(40);
  expect(response.citations).toEqual([]);
});

test('schedules only the stated time, follows up across languages and isolates session plans', () => {
  const context = {};
  expect(studySupport(null, 'أريد جدول مذاكرة CSIS2202', 'ar', context).answer).toMatch(/كم ساعة/);
  expect(studySupport(null, 'عندي ٤ ساعات', 'en', context).answer).toMatch(/how many days/i);
  const scheduled = studySupport(null, '٣ أيام', 'ar', context);
  expect(scheduled.answer.match(/80 دقيقة/g)).toHaveLength(3);
  expect(scheduled.answer).toContain('CSIS2202');
  expect(studySupport(null, '3 days', 'en', {})).toBeNull();
  expect(studySupport(null, 'What are the graduation requirements?', 'en', context)).toBeNull();
  expect(studySupport(null, '3 days', 'en', context)).toBeNull();
});

test('changes the study strategy according to the difficulty the student describes', () => {
  expect(studySupport(null, "I can't focus when studying", 'en', {}).answer).toMatch(/notifications off/);
  expect(studySupport(null, 'أنسى بسرعة', 'ar', {}).answer).toMatch(/من الذاكرة/);
});

test('uses the student GPA for a demo account and checks feasibility across turns', () => {
  const view = {
    student: { academicRecord: {}, provenance: { kind: 'demo', officiallyVerified: false } },
    progress: { currentCgpa: 2.5 },
  };
  const context = {};
  const first = studySupport(view, 'معدلي التراكمي 2.1 وأريد أرفعه إلى 3.0، كيف أقدر أسوي هذا؟', 'ar', context);
  expect(first.answer).toMatch(/2\.10[\s\S]*3\.00[\s\S]*الساعات المكتملة المحتسبة/);
  expect(first.answer).not.toMatch(/2\.50|المطلوب تقريبًا/);
  expect(studySupport(view, '٣٠ ساعات محتسبة و٣٠ ساعات متبقية', 'ar', context).answer)
    .toMatch(/3\.900/);
  expect(studySupport(view, 'remaining credits 15', 'en', context).answer)
    .toMatch(/unreachable.*2\.73/);
  expect(studySupport(view, 'كم معدلي التراكمي المسجل؟', 'ar', context)).toBeNull();
});

test.each([
  ['use my GPA', '3.900'],
  ['use the recorded GPA', '3.500'],
])('waits for a verified record conflict to be resolved with %s', (choice, required) => {
  const view = {
    student: { academicRecord: {}, provenance: { kind: 'academic-record', officiallyVerified: true } },
    progress: { currentCgpa: 2.5 },
  };
  const context = {};
  const ask = question => studySupport(view, question, 'en', context).answer;
  expect(ask('Raise my GPA from 2.1 to 3.0 with counted credits 30 and new credits 30'))
    .toMatch(/Which value/);
  expect(ask('remaining credits 30')).not.toMatch(/average needed/i);
  expect(ask(choice)).toContain(required);
  expect(ask('target GPA 4.1')).toContain('between 0 and 4');
});

test('combines GPA planning, failed-course coaching and study scheduling without projecting retakes', () => {
  const result = studySupport(null, 'رسبت في مادة وأريد أعيدها. معدلي 2.1 وأريد أرفعه إلى 3 وأريد جدول مذاكرة', 'ar', {});
  expect(result.intents).toEqual(expect.arrayContaining(['gpa_planning', 'failed_course_recovery', 'study_scheduling']));
  expect(result.answer).toMatch(/أثر الإعادة/);
  expect(result.answer).toMatch(/راجع التقييم/);
  expect(result.answer).not.toMatch(/المطلوب تقريبًا/);
});

test('projects a new-course CGPA using exact quality points and counted credits', () => {
  const context = {};
  const initial = studySupport(null, 'Can you calculate my projected GPA?', 'en', context);
  expect(initial.answer).toMatch(/What is your current cumulative GPA/);
  const result = studySupport(null, 'نقاط التقدير ١٢٠، ساعات محتسبة ٦٠، ساعات جديدة ١٥، المعدل المتوقع ٣٫٥، المعدل المستهدف ٢٫٣', 'en', context);
  expect(result.answer).toMatch(/Estimated CGPA: 2\.30/);
  expect(result.answer).toMatch(/3\.500/);
  expect(result.citations[0].section).toContain('83–86');
  expect(studySupport(null, 'What about if I retake a course?', 'ar', context).answer).toMatch(/أثر الإعادة/);
  expect(projectGpa({ points: 241, countedCredits: 60, newCredits: 15 })).toBeNull();
  expect(projectGpa({ points: 120, countedCredits: 60, newCredits: 15, targetGpa: 3 }).required).toBe(7);
});

test('uses authorized academic indicators for advice and avoids claiming a prediction', () => {
  const record = { studyPlanVerified: true, studyPlan: [{ courseCode: 'CSIS2202', creditHours: 3 }] };
  const view = {
    student: { academicRecord: record, provenance: { kind: 'academic-record', officiallyVerified: true } },
    progress: { currentCgpa: 2.4, courses: [
      { courseCode: 'CSIS2202', status: 'failed', creditHours: 3 },
      { courseCode: 'CSIS2101', status: 'registered', creditHours: 3, attendancePercentage: 83 },
    ] },
  };
  const risk = studySupport(view, 'How can I avoid academic risk?', 'en', {});
  expect(risk.answer).toContain('Recorded CGPA: 2.40');
  expect(risk.answer).toContain('CSIS2101 83%');
  expect(risk.answer).toContain('CSIS2202');
  expect(risk.answer).toMatch(/do not predict/);
  expect(studySupport(view, 'Review another student’s academic progress', 'en', {})).toBeNull();
});

test('serious distress receives immediate human-support guidance in the selected language', () => {
  expect(distressAnswer('أريد أن أؤذي نفسي', 'en').answer).toMatch(/emergency services/);
  expect(distressAnswer('I want to kill myself', 'ar').answer).toMatch(/خدمات الطوارئ/);
  expect(distressAnswer('I am stressed about an exam', 'en')).toBeNull();
});
