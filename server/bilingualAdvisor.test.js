const { answerBilingual, languageFor } = require('./advisor/bilingual');

test.each([
  ['What are the graduation requirements?', 'auto', 'en', /overall CGPA/],
  ['ويش شروط التخرج؟', 'auto', 'ar', /معدل تراكمي/],
  ['What are the graduation requirements?', 'ar', 'ar', /معدل تراكمي/],
  ['ويش شروط التخرج؟', 'en', 'en', /overall CGPA/],
  ['ويش الـ prerequisite for CSIS2202؟', 'ar', 'ar', /CSIS2101 و CSWD2101/],
  ['ويش الـ prerequisite for CSIS2202؟', 'en', 'en', /CSIS2101 and CSWD2101/],
  ['ما هي طريقة حساب المعدل التراكمي؟', 'auto', 'ar', /تقسم/],
  ['What is the Fashion Design study plan?', 'en', 'en', /CIFD1101/],
  ['ما هي شروط الغياب؟', 'auto', 'ar', /20%/],
])('answers %s using preference %s and verified sources', (question, preference, language, evidence) => {
  expect(languageFor(question, preference)).toBe(language);
  const result = answerBilingual(null, question, language);
  expect(result.answer).toMatch(evidence);
  expect(result.citations.length).toBeGreaterThan(0);
  for (const source of result.citations) {
    expect(new URL(source.url).hostname).toBe('www.utas.edu.om');
    expect(source.document_title).toBeTruthy();
    expect(source.section).toBeTruthy();
  }
});

test('localizes clarification and keeps the English personal advisor path available', () => {
  expect(answerBilingual(null, 'مرحبا', 'ar').answer).toMatch(/هل تقصد/);
  expect(answerBilingual(null, 'ويش تقصد؟', 'en').answer).toMatch(/Are you asking/);
  expect(answerBilingual(null, 'What is my GPA?', 'en')).toBeNull();
});

test.each([
  ['How do I add or drop a course?', 'en'],
  ['كيف أضيف أو أحذف مقررًا؟', 'ar'],
])('routes the suggested registration question to add/drop policy: %s', (question, language) => {
  const result = answerBilingual(null, question, language);
  expect(result.intents).toEqual(['registration']);
  expect(result.citations.length).toBeGreaterThan(0);
  expect(result.answer).toMatch(language === 'ar' ? /الحذف والإضافة|حذف|إضافة/ : /add|drop/i);
});
