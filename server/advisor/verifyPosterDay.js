// Localhost-only integration check using existing demo credentials and supplied practice PDFs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');
const { parseCsv } = require('../scripts/importDemoDataset');

async function verifyPosterDay(directory) {
  const base = 'http://localhost:3002';
  const origin = 'http://localhost:3000';
  const [, ...credentials] = parseCsv(fs.readFileSync(path.join(__dirname, '../database/demo_credentials.csv'), 'utf8'));
  const existing = require('../dataset/transcripts.json').find(item => item.courseName === 'Database Systems' && item.status === 'Failed');
  const account = credentials.find(row => row[0] === existing?.studentId);
  assert.ok(account, 'The existing demo account required for verification is unavailable.');
  assert.ok(directory, 'Set POSTER_DAY_PDF_DIR to the directory of the provided practice PDFs.');
  const pdfs = Object.fromEntries(['Assignment_Brief', 'Course_Outline', 'Corrected_Practice_Quiz'].map(name =>
    [name, fs.readFileSync(path.join(directory, `PosterDay_${name}.pdf`))]));
  const login = await fetch(base + '/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin },
    body: JSON.stringify({ email: account[1], password: account[2] }), signal: AbortSignal.timeout(20000),
  });
  assert.ok(login.ok, `Existing demo login returned HTTP ${login.status}.`);
  assert.equal(login.headers.get('access-control-allow-origin'), origin);
  assert.equal(login.headers.get('access-control-allow-credentials'), 'true');
  const cookie = login.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
  assert.ok(cookie, 'Login did not return a session cookie.');
  let conversationId;
  const call = async (route, method = 'GET', body, type = 'application/json') => {
    const response = await fetch(base + route, { method, body, headers: { Cookie: cookie, 'Content-Type': type, Origin: origin }, signal: AbortSignal.timeout(25000) });
    assert.ok(response.ok, `${method} ${route} returned HTTP ${response.status}.`);
    assert.equal(response.headers.get('access-control-allow-origin'), origin);
    assert.equal(response.headers.get('access-control-allow-credentials'), 'true');
    if (route === '/student/chatbot/context' && method === 'DELETE') conversationId = undefined;
    return response.json();
  };
  const results = [];
  const uploads = [];
  const ask = async (question, expected, preference = 'auto') => {
    const result = await call('/student/chatbot', 'POST', JSON.stringify({ question, language: preference, conversationId }));
    assert.equal(result.success, true);
    assert.equal(typeof result.conversationId, 'string');
    if (conversationId) assert.equal(result.conversationId, conversationId);
    conversationId = result.conversationId;
    assert.match(result.answer, expected);
    assert.doesNotMatch(result.answer, /No AI provider|developer instructions|graduation requirements/i);
    results.push({ question, language: result.language, intents: result.intents, needsSupport: result.needsSupport, answer: result.answer });
    return result;
  };
  const upload = async (name, type) => {
    const result = await call('/student/chatbot/document', 'POST', pdfs[name], 'application/pdf');
    assert.equal(result.type, type);
    assert.equal(result.extractable, true);
    uploads.push({ type, pages: result.pages });
    assert.equal(typeof result.attachmentId, 'string');
    return result.attachmentId;
  };
  try {
    const before = await call('/student/me');
    assert.equal(before.student.provenance.kind, 'demo', 'Verification requires a demo account.');
    await call('/student/chatbot/context', 'DELETE');
    await upload('Assignment_Brief', 'assignment');
    for (const [question, language, step, expected] of [
      ['Solve the assignment with me', 'en', 1, /Clubs \(1\) → Events \(N\)/],
      ['Continue', 'en', 2, /CREATE TABLE Clubs/],
      ['Explain this in Arabic', 'ar', 2, /أنشئ الجداول الرئيسية أولًا/],
      ['Explain it more simply', 'ar', 2, /ابدأ بجدول Clubs، ثم أنشئ جدول Members/],
      ['Give me an example', 'ar', 2, /لنفترض أن Clubs يحتوي على سجل معرّفه 7/],
      ['Now explain in English', 'en', 2, /Create parent tables first/],
      ['Continue', 'en', 3, /CREATE TABLE Clubs/],
    ]) {
      const result = await ask(question, expected, 'en');
      assert.equal(result.language, language);
      assert.match(result.answer, new RegExp(`^(?:Let’s[^\n]*\n\n)?${language === 'ar' ? 'الخطوة' : 'Step'} ${step} (?:of|من) 6`, 'u'));
      assert.equal(result.needsSupport, false);
    }
    const expiredId = conversationId;
    await call('/student/chatbot/context', 'DELETE');
    const stale = await fetch(base + '/student/chatbot', {
      method: 'POST', headers: { Cookie: cookie, Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: 'Explain this in Arabic', language: 'en', conversationId: expiredId }),
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(stale.status, 200);
    const staleReply = await stale.json();
    assert.match(staleReply.answer, /أي نقطة تريد أن أشرحها/);
    assert.equal(staleReply.language, 'ar');
    assert.equal(staleReply.needsSupport, false);
    const noContext = await ask('Explain this in Arabic', /أي نقطة تريد أن أشرحها/, 'en');
    assert.equal(noContext.language, 'ar');
    assert.equal(noContext.needsSupport, false);
    await ask('How is CGPA calculated?', /grade points/i);
    const academic = await ask('Explain this in Arabic', /نقاط التقدير المحتسبة على الساعات المحتسبة/, 'en');
    assert.equal(academic.language, 'ar');
    assert.equal(academic.needsSupport, false);
    await call('/student/chatbot/context', 'DELETE');
    await upload('Assignment_Brief', 'assignment');
    const first = await ask('Solve the assignment with me', /Step 1 of 6/);
    assert.equal(first.language, 'en');
    const second = await ask('Continue', /Step 2 of 6/);
    const switched = await ask('Explain this step in Arabic', /الخطوة 2 من 6[\s\S]*أنشئ الجداول الرئيسية أولًا/);
    assert.equal(switched.language, 'ar');
    const statements = answer => answer.match(/CREATE TABLE \w+ \([\s\S]*?\n\);/g);
    assert.deepEqual(statements(switched.answer), statements(second.answer));
    const mixed = await ask('ليش نستخدم Foreign Key؟', /الخطوة 2 من 6[\s\S]*المفتاح الأجنبي يربط[\s\S]*Members\.club_id/);
    assert.equal(mixed.language, 'ar');
    const english = await ask('Now explain in English', /Step 2 of 6[\s\S]*A foreign key links/);
    assert.equal(english.language, 'en');
    await ask('Continue', /Step 3 of 6[\s\S]*CREATE TABLE Clubs/);
    await call('/student/chatbot/context', 'DELETE');
    await upload('Assignment_Brief', 'assignment');
    const start = await ask('solve the assignment with me', /Step 1 of 6[\s\S]*Events\.club_id → Clubs\.club_id/);
    assert.doesNotMatch(start.answer, /checklist|30%|December/i);
    await ask('Explain the first step.', /Step 1 of 6[\s\S]*Bookings/);
    await ask('Help me design the ER diagram.', /Venues \(1\) → Events \(N\)/);
    const sql = await ask('Now show me the SQL.', /CREATE TABLE Bookings/);
    const db = new DatabaseSync(':memory:');
    try {
      db.exec(sql.answer.match(/CREATE TABLE \w+ \([\s\S]*?\n\);/g).join('\n'));
      assert.deepEqual(db.prepare('PRAGMA foreign_key_list(Events)').all().map(row => row.table).sort(), ['Clubs', 'Venues']);
    } finally { db.close(); }
    await ask('Why do we need foreign keys?', /nonexistent club ID/);
    await ask('Continue to the next step.', /Step 4 of 6[\s\S]*INSERT INTO Bookings/);
    const arabic = await ask('Explain that in Arabic.', /الخطوة 4 من 6[\s\S]*وصف التكليف، ص 1/);
    assert.equal(arabic.language, 'ar');
    await upload('Course_Outline', 'outline');
    const multi = await ask('Analyze both uploaded PDFs. Explain the requirements and create a 4-hour work plan.', /Assignment Brief, p\. 1[\s\S]*Work plan for 240 minutes[\s\S]*Course Outline, p\. 1/);
    assert.equal([...multi.answer.matchAll(/^- (\d+) min ·/gm)].reduce((sum, match) => sum + Number(match[1]), 0), 240);
    const overview = await ask('Summarize my course outline and explain the main topics I need to study.', /Final assessment\s+·\s+50%[\s\S]*A row represents one record[\s\S]*Normalization reduces repeated facts/);
    assert.doesNotMatch(overview.answer, /How many.*hours|study plan/i);
    assert.equal(overview.answer.match(/Joins and grouping/g).length, 1);
    await ask('Explain this in Arabic', /الموضوعات الرئيسية[\s\S]*التطبيع/);
    await ask('Create a study plan for my course outline', /How many total hours/);
    await ask('3', /180 minutes/);
    await ask('Teach me normalization from my course outline', /Course Outline, p\. 1[\s\S]*department_id/);
    await ask('اختبرني', /سؤال تدريبي/);
    await ask('A', /^صحيح/);
    await call('/student/chatbot/context', 'DELETE');
    await upload('Corrected_Practice_Quiz', 'quiz');
    const quiz = await ask('Check my corrected quiz and explain my mistakes.', /7 \/ 20 \[Quiz, p\. 1\][\s\S]*Q1[\s\S]*Q3[\s\S]*Q4/);
    assert.doesNotMatch(quiz.answer, /Q2/);
    await ask('Analyze my corrected quiz score.', /7 out of 20 \(35%\)/);
    await ask('اشرح السؤال ٣', /SELECT member_name FROM Members WHERE club_id = 5;[\s\S]*يحدد شرط WHERE/);
    await ask('Quiz me based on my mistakes.', /questions where you lost marks[\s\S]*member_id/);
    await ask('A', /^Correct\./);
    const recovery = [];
    const chat = (body, sessionCookie = cookie) => fetch(base + '/student/chatbot', {
      method: 'POST', headers: { Cookie: sessionCookie, Origin: origin, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(25000),
    });
    let isolated = false;
    for (const [name, type, question, expected, lang] of [
      ['Corrected_Practice_Quiz', 'quiz', 'Check my quiz, calculate my score, and explain my mistakes.', /7 \/ 20[\s\S]*Q1[\s\S]*Q3[\s\S]*Q4/, 'en'],
      ['Course_Outline', 'outline', 'Summarize my course outline and explain the main topics I need to study in Arabic.', /الموضوعات الرئيسية[\s\S]*التطبيع/, 'ar'],
      ['Assignment_Brief', 'assignment', 'Solve the assignment with me', /Step 1 of 6[\s\S]*Bookings/, 'en'],
    ]) {
      await call('/student/chatbot/context', 'DELETE');
      const initialAttachment = await upload(name, type);
      const initial = await ask(question, expected);
      if (type === 'quiz') {
        const other = credentials.find(row => row[0] !== account[0]);
        assert.ok(other, 'A second existing demo account is needed for the isolation check.');
        const otherLogin = await fetch(base + '/login', { method: 'POST',
          headers: { Origin: origin, 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: other[1], password: other[2] }), signal: AbortSignal.timeout(20000) });
        assert.ok(otherLogin.ok, `Second demo login returned HTTP ${otherLogin.status}`);
        const otherCookie = otherLogin.headers.getSetCookie().map(value => value.split(';')[0]).join('; ');
        try {
          const foreign = await chat({ question, conversationId: initial.conversationId, attachmentIds: [initialAttachment] }, otherCookie);
          assert.equal(foreign.status, 409);
          assert.equal((await foreign.json()).code, 'chat_documents_missing');
          const withoutPdf = await chat({ question }, otherCookie);
          assert.match((await withoutPdf.json()).answer, /Re-upload the corrected quiz PDF/);
          isolated = true;
        } finally {
          await fetch(base + '/student/auth/logout', { method: 'POST', headers: { Cookie: otherCookie, Origin: origin }, signal: AbortSignal.timeout(15000) });
        }
      }
      await call('/student/chatbot/context', 'DELETE');
      const request = { question, language: 'en', conversationId: initial.conversationId, attachmentIds: [initialAttachment] };
      const missing = await chat(request);
      assert.equal(missing.status, 409);
      assert.deepEqual((await missing.json()).missingAttachmentIds, [initialAttachment]);
      request.attachmentIds = [await upload(name, type)];
      const response = await chat(request);
      const answer = await response.json();
      assert.equal(response.status, 200);
      assert.equal(answer.language, lang);
      assert.equal(answer.needsSupport, false);
      assert.match(answer.answer, expected);
      recovery.push({ type, question, language: answer.language, answer: answer.answer });
      conversationId = answer.conversationId;
      if (type === 'assignment') {
        await ask('Continue', /Step 2 of 6/);
        await call('/student/chatbot/context', 'DELETE');
        const lost = await chat({ question: 'كمل', conversationId: answer.conversationId });
        const followUp = await lost.json();
        assert.equal(followUp.language, 'ar');
        assert.equal(followUp.needsSupport, false);
        assert.match(followUp.answer, /ما الخطوة أو الموضوع/);
      }
    }
    assert.deepEqual((await call('/student/me')).student.academicRecord, before.student.academicRecord);
    return { base, browserOrigin: origin, demoLogin: true, academicRecordUnchanged: true,
      expiredContext: { status: stale.status, language: staleReply.language, answer: staleReply.answer }, isolated, recovery, uploads, turns: results };
  } finally {
    await call('/student/auth/logout', 'POST');
  }
}

if (require.main === module) verifyPosterDay(process.env.POSTER_DAY_PDF_DIR)
  .then(result => console.log(JSON.stringify(result, null, 2)))
  .catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });

module.exports = { verifyPosterDay };
