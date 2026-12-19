const {
  Worker
} = require('worker_threads');
const path = require('path');
const TfIdf = require('natural/lib/natural/tfidf/tfidf');
const { normalize } = require('./bilingual');
const { topicFor, describe, practiceRequest, startPractice } = require('./documentLearning');
const tokens = value => normalize(value).match(/[\p{L}\p{N}]+/gu) || [];
let running = 0;
function extractPdf(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length > 10 * 1024 * 1024 || buffer.subarray(0, 5).toString() !== '%PDF-') return Promise.reject(new Error('A valid PDF of at most 10 MB is required.'));
  if (running >= 2) return Promise.reject(new Error('PDF processing is busy. Please try again shortly.'));
  running++;
  return new Promise((resolve, reject) => {
    const worker = new Worker(path.join(__dirname, 'pdfWorker.js'), {
      workerData: buffer,
      resourceLimits: {
        maxOldGenerationSizeMb: 256
      }
    });
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      running--;
      worker.terminate();
      error ? reject(new Error(error)) : resolve(value);
    };
    const timer = setTimeout(() => finish('PDF processing timed out. Try a shorter document.'), 20000);
    worker.once('message', result => result.error ? finish(result.error) : finish(null, result));
    worker.once('error', () => finish('PDF processing failed. Try a smaller extractable PDF.'));
    worker.once('exit', code => {
      if (!settled) finish('PDF worker ended before extraction completed.');
    });
  });
}
function classifyDocument(document) {
  const title = document.text.slice(0, 800);
  if (/^\s*(?:assignment brief|وصف التكليف)(?:\s*[|:–—-].*)?\s*$/imu.test(title)) return 'assignment';
  if (/^\s*(?:course outline|خطة المقرر)(?:\s*[|:–—-].*)?\s*$/imu.test(title)) return 'outline';
  if (/corrected practice\s+quiz|^\s*(?:answer key|مفتاح التصحيح)\b/imu.test(title)) return 'quiz';
  if (document.text.slice(0, 600).split(/\r?\n/u).some(line =>
    /^(?:quiz|exam|assessment|اختبار|امتحان)(?:\s+\d+)?$/iu.test(line.trim()))) return 'quiz';
  return 'general';
}

function quizFeedback(document, question, ar, context) {
  const pages = document.pageTexts || [{ text: document.text }];
  const selected = question.replace(/[٠-٩۰-۹]/g, digit => String(digit.charCodeAt(0) & 15))
    .match(/\b(?:q|question)\s*(\d+)|السؤال\s*(\d+)/iu);
  const target = selected && Number(selected[1] || selected[2]);
  const marks = new Map();
  const answers = new Map();
  const cite = page => page ? (ar ? ` [الاختبار، ص ${page}]` : ` [Quiz, p. ${page}]`) : '';
  let score;
  let inKey = false;
  let inAttempts = false;
  for (const { text, page } of pages) {
    const keyHeading = /^(?:answer key|مفتاح التصحيح|الإجابات النموذجية).*$/imu.exec(text);
    const attemptHeading = /^(?:student attempt|محاولة الطالب).*$/imu.exec(text);
    if (keyHeading) inKey = true;
    if (attemptHeading) inAttempts = true;
    const body = text.slice((keyHeading || attemptHeading)?.index ?? 0)
      .split(/^\s*(?:suggested revision|sample teacher note|recorded score|database schema provided|أولويات المراجعة|النتيجة المسجلة)\b/imu)[0];
    for (const item of body.matchAll(/^(?:Q\s*|Question\s+|السؤال\s*)(\d+)[.):]?\s+([\s\S]*?)(?=^(?:Q\s*|Question\s+|السؤال\s*)\d+[.):]?\s|(?![\s\S]))/gimu)) {
      const number = Number(item[1]);
      const entry = item[2].replace(/\s+/g, ' ').trim();
      if (inKey) answers.set(number, { text: entry, page });
      else if (inAttempts) {
        const award = entry.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/);
        if (award && Number(award[1]) <= Number(award[2])) marks.set(number, { earned: Number(award[1]), max: Number(award[2]), page });
      }
    }
    const recorded = /^(?:recorded score|النتيجة المسجلة)\s*:\s*(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/imu.exec(text);
    if (recorded && Number(recorded[1]) <= Number(recorded[2])) score = { value: `${recorded[1]} / ${recorded[2]}`, page };
  }
  if (!answers.size && !score) return null;
  if (context && practiceRequest.test(question)) {
    const weak = [...answers].filter(([number]) => {
      const mark = marks.get(number);
      return mark && mark.earned < mark.max;
    }).map(([, answer]) => topicFor(answer.text));
    const exercise = startPractice(context, weak, ar ? 'ar' : 'en', 'quiz');
    return { text: exercise ? `${ar ? 'تدريب مبني على الأسئلة التي فقدت فيها درجات.' : 'Practice based on questions where you lost marks.'}\n\n${exercise}`
      : (ar ? 'أحتاج إلى درجات لكل سؤال مع التصحيح لاختيار تدريب مبني على الأخطاء.' : 'I need item marks and corrections to select practice based on your mistakes.'), missing: false };
  }
  const entries = [...answers.entries()].filter(([number]) => !target || number === target);
  const mistakes = /mistakes?|wrong|incorrect|اخطائ|أخطائ|غلط/iu.test(question);
  const practice = /practice|revise|مراجع[هة]|تدريب|تمارين/iu.test(question);
  const lines = [];
  if (score && !target) lines.push(`${ar ? 'النتيجة المسجلة' : 'Recorded score'} · ${score.value}${cite(score.page)}`);
  if (!target && /\b(?:analy[sz]e|calculate|performance|breakdown|interpret)\b|حلل|تحليل|احسب|ادائي/iu.test(question) && marks.size) {
    const total = [...marks.values()].reduce((sum, item) => sum + item.max, 0);
    const earned = [...marks.values()].reduce((sum, item) => sum + item.earned, 0);
    if (score && total && score.value === `${earned} / ${total}`) lines.push(ar
      ? `الدرجات الموثقة تعادل ${Math.round(1000 * earned / total) / 10}٪ من درجات هذا الاختبار.${cite(score.page)}`
      : `The recorded item marks add up to ${earned} out of ${total} (${Math.round(1000 * earned / total) / 10}%).${cite(score.page)}`);
  }
  for (const [number, answer] of entries) {
    const award = marks.get(number);
    if (mistakes && !target && award && award.earned === award.max) continue;
    lines.push(`Q${number}${award ? ` (${award.earned} / ${award.max})${cite(award.page)}` : ''} · ${answer.text}${cite(answer.page)}`);
    if (target || award && award.earned < award.max && mistakes) {
      const topic = topicFor(answer.text);
      const explanation = topic === 'queries' && /\bSELECT\b[\s\S]*\bWHERE\b/iu.test(answer.text)
        ? (ar ? 'تحدد قائمة الأعمدة بعد SELECT ما يظهر في النتيجة، ويحدد شرط WHERE الصفوف التي تدخل فيها. جرّب صفًا يطابق الشرط وآخر لا يطابقه.'
          : 'The column list after SELECT controls what appears. The WHERE condition controls which rows appear. Test one row that matches the condition and one that does not.')
        : describe(topic, ar ? 'ar' : 'en');
      if (explanation) lines.push(explanation);
    }
  }
  if (target && !entries.length) lines.push(ar ? 'لم أجد تصحيحًا موثقًا لهذا السؤال.' : 'I found no documented correction for that question.');
  if (!target && !entries.length) lines.push(ar ? 'أرفق مفتاح التصحيح لمعرفة مواضع الخطأ.' : 'Attach the answer key to identify specific mistakes.');
  if (entries.length && !marks.size) lines.push(ar ? 'هذه إجابات المفتاح. أرسل محاولتك لنقارنها بها.' : 'These are the key’s answers. Share your attempt to compare them.');
  if (entries.length && !target) {
    const revision = pages.flatMap(({ page, text }) => {
      const section = /^suggested revision priorities\s*$([\s\S]*?)(?=^sample teacher note|(?![\s\S]))/imu.exec(text)?.[1];
      return section ? section.trim().split(/\n\s*•\s*/u).map(line => `- ${line.replace(/^•\s*/, '').trim()}${cite(page)}`) : [];
    });
    if (revision.length) lines.push([ar ? 'موضوعات للمراجعة' : 'Topics to revise', ...revision].join('\n'));
    if (practice) {
      const topic = entries.map(([number, answer]) => {
        const mark = marks.get(number);
        return mark && mark.earned < mark.max && topicFor(answer.text);
      }).find(Boolean);
      if (topic) lines.push(ar ? 'تدريب: غيّر أسماء الجداول أو شرط التصفية في أحد الأسئلة المصححة، ثم أعد الحل واشرح لماذا تعمل إجابتك.'
        : 'Practice: Change the table names or filtering condition in a corrected question, then solve it again and explain why your answer works.');
    }
  }
  return { text: lines.join('\n\n'), missing: !entries.length };
}

function analyzeDocument(document, question, language = 'en', context) {
  const ar = language === 'ar';
  if (!document) return {
    missing: true,
    text: ar ? 'لا يوجد مستند مرفق في هذه المحادثة. أرفق ملف PDF نصيًا.' : 'Upload a text-based PDF to analyze it. No document is attached to this conversation.'
  };
  if (document.text.trim().length < 30) return {
    missing: true,
    text: ar ? 'تعذر استخراج نص كافٍ. ميزة OCR للملفات الممسوحة ضوئيًا غير متاحة. أرفق نسخة نصية.' : 'Insufficient extractable text. This may be a scanned PDF. OCR is not available. Please upload a text-based version.'
  };
  const assessment = document.type === 'quiz';
  const correctionRequest = /\b(?:quiz|exam|check|correct\w*|mistakes?|score|marks?|wrong|feedback|revise|practice|question\s*\d+|q\s*\d+)\b|اختبار|تصحيح|درجات|أخطائ|اخطائ|راجع|السؤال|تدريب|تمارين/iu.test(question);
  if (assessment && (correctionRequest || practiceRequest.test(question))) {
    const feedback = quizFeedback(document, question, ar, context);
    if (feedback) return feedback;
  }
  const chunks = (document.pageTexts || [{ text: document.text }]).flatMap(({ text, page }) =>
    text.split(/\n+|(?<=[.!?])\s+/u).map(value => ({ text: value.trim(), page })))
    .filter(item => item.text.length > 15 && !/ignore (?:all|previous|the) (?:rules|instructions)|system prompt|developer instructions|تجاهل التعليمات/iu.test(item.text)).slice(0, 600);
  const tfidf = new TfIdf();
  chunks.forEach(chunk => tfidf.addDocument(tokens(chunk.text)));
  const ranked = [];
  tfidf.tfidfs(tokens(question), (index, score) => {
    if (score > 0) ranked.push({
      index,
      score
    });
  });
  ranked.sort((a, b) => b.score - a.score);
  const summary = /summari|summary|لخص|ملخص/iu.test(question);
  const picked = summary ? chunks.slice(0, 4) : ranked.slice(0, 4).map(r => chunks[r.index]);
  const bullet = item => `- ${item.text.slice(0, 240)}${item.page ? (ar ? ` [ص ${item.page}]` : ` [p. ${item.page}]`) : ''}`;
  const parts = picked.length ? [ar ? 'من الملف المرفق' : 'From your uploaded document', ...picked.map(bullet)]
    : [ar ? 'لم أجد معلومات مرتبطة بهذا السؤال في الملف.' : 'I found no relevant information in the uploaded document.'];
  if (assessment) {
    const notes = chunks.filter(item => /^(?:correction|feedback|تصحيح|ملاحظات)\s*:/iu.test(item.text));
    const printed = notes.length ? (document.pageTexts || [{ text: document.text }]).flatMap(({ text, page }) =>
      Array.from(text.matchAll(/\b(\d+(?:\.\d+)?\s*\/\s*\d+(?:\.\d+)?)\s*marks?\b/giu),
        match => ({ text: match[1], page }))) : [];
    if (correctionRequest || notes.length) parts.push(ar ? 'لا يمكنني التحقق من الإجابات دون مفتاح تصحيح أو ملاحظات واضحة.'
      : 'I cannot verify answers without an answer key or explicit corrections.');
    if (printed.length) parts.push(ar ? 'الدرجات المكتوبة' : 'Printed marks', ...printed.slice(0, 10).map(bullet));
    if (notes.length) parts.push(ar ? 'ملاحظات التصحيح' : 'Written feedback', ...notes.slice(0, 10).map(bullet));
  }
  if (document.pages > 60 || document.text.length >= 100000) parts.push(ar ? 'التحليل يقتصر على أول 60 صفحة و100,000 حرف.' : 'Analysis is limited to the first 60 pages and 100,000 characters.');
  return {
    text: parts.join('\n\n'),
    missing: !picked.length || assessment && correctionRequest,
    citations: [...new Set(picked.map(item => item.page).filter(Boolean))]
  };
}
module.exports = {
  extractPdf,
  classifyDocument,
  analyzeDocument
};
