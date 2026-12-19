const { courseAssistant } = require("./advisor/courseAssistant");
const { analyzeDocument, classifyDocument } = require("./advisor/pdf");

const pdf = (...pages) => ({ pageTexts: pages.map((text, index) => ({ text, page: index + 1 })) });

test("an assignment-only schedule uses the quoted deadline and second-page rubric", () => {
  const context = { courseDocuments: { assignment: pdf(
    "Deliverables: Submit a design report\nDeadline: 2027-01-15",
    "Rubric: Justify tradeoffs\nSubmission: Upload one PDF"
  ) } };
  const result = courseAssistant("Build a schedule for my assignment brief with 3 hours", "en", context);
  expect(result.answer).toContain("180 minutes");
  expect(result.answer).toMatch(/2027-01-15.*Assignment Brief, p\. 1/);
  expect(result.answer).toMatch(/Justify tradeoffs.*Assignment Brief, p\. 2/);
  expect(result.answer).not.toContain("How many");
});

test("conflicting dates remain quotations and require clarification", () => {
  const context = { courseDocuments: { assignment: pdf(
    "Deliverables: Submit a design report\nDeadline: 2027-01-15",
    "Deadline: 2027-01-22"
  ) } };
  const result = courseAssistant("Build a schedule for my assignment brief with 3 hours", "en", context);
  expect(result.answer).toContain("What is the confirmed deadline");
  expect(result.answer).not.toContain("Suggested schedule");
  expect(result.answer).toContain("2027-01-22");
  expect(courseAssistant("Calculate my GPA", "en", context)).toBeNull();
});

test("a short Arabic follow-up uses the same document and does not invent weights", () => {
  const context = { courseDocuments: { assignment: pdf("المخرجات: تقرير التصميم\nموعد التسليم: 2027-01-15") } };
  expect(courseAssistant("أعد جدولًا من وصف التكليف", "ar", context).answer).toContain("كم ساعة");
  const result = courseAssistant("٣ ساعات", "ar", context);
  expect(result.answer).toContain("180 دقيقة");
  expect(result.answer).toContain("تقرير التصميم");
  expect(result.answer).toContain("وصف التكليف، ص 1");
  expect(result.answer).not.toMatch(/[%٪]/);
});

test("distinguishes explanation, summary and bilingual tutoring using the existing assignment fixture", () => {
  const context = { courseDocuments: { assignment: pdf(
    "Deliverables: Submit a design report\nDeadline: 2027-01-15",
    "Rubric: Justify tradeoffs\nSubmission: Upload one PDF"
  ) } };
  for (const question of ["Explain assignment", "Summarize my assignment", "لخص وصف التكليف"]) {
    const result = courseAssistant(question, question.startsWith("لخص") ? "ar" : "en", context);
    expect(result.intents).toEqual(["document"]);
    expect(result.answer).toContain("Submit a design report");
    expect(context.assignmentTutor).toBeUndefined();
  }
  const tutor = courseAssistant("خلنا نحل الواجب خطوة بخطوة", "ar", context);
  expect(tutor.intents).toContain("assignment_tutoring");
  expect(tutor.answer).toMatch(/الخطوة 1 من 1.*Submit a design report.*وصف التكليف، ص 1/);
  expect(courseAssistant("بعدين", "ar", context).answer).toContain("آخر مهمة");
  expect(courseAssistant("Calculate my GPA", "en", context)).toBeNull();
});

test("a question's maximum marks are insufficient evidence for grading", () => {
  const text = "Quiz 1\nQuestion 1: Explain database normalization? (5 marks)";
  const result = analyzeDocument({ text, type: classifyDocument({ text }) }, "Check my answer to question 1", "en");
  expect(result.missing).toBe(true);
  expect(result.text).toContain("cannot verify answers without an answer key");
  expect(result.text).not.toMatch(/(?:printed marks|recorded score|\d+\s*\/\s*5)/i);
});
