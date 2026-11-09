const BayesClassifier = require('natural/lib/natural/classifiers/bayes_classifier');
const training = require('./training.json');
const normalize = text => String(text).normalize('NFKC').toLowerCase();
const tokens = text => normalize(text).match(/[a-z0-9]+/g) || [];
// English word + character features provide lexical generalization without a language model.
const features = text => {
  const words = tokens(text);
  return words.flatMap(w => [w, ...Array.from({length: Math.max(0, w.length - 2)}, (_, i) => '#' + w.slice(i, i + 3))]);
};
const classifier = new BayesClassifier();
// Natural's feature likelihoods depend on class document counts. Balance classes so
// adding problem statements does not bias recognition against the expanded intents.
const examplesPerIntent = Math.max(...Object.values(training).map(examples => examples.length));
for (const [intent, examples] of Object.entries(training)) {
  for (let index = 0; index < examplesPerIntent; index++) classifier.addDocument(features(examples[index % examples.length]), intent);
}
classifier.train();
const vocab = new Set(Object.values(training).flat().flatMap(tokens));
function recognize(text, previous = []) {
  const unsupportedLanguage = (String(text).match(/\p{L}/gu) || []).some(letter => !/\p{Script=Latin}/u.test(letter));
  if (unsupportedLanguage) return {intents: [], evidence: [], language: 'en', unsupportedLanguage: true, followup: false, entities: {}, concerns: []};
  const normalized = normalize(text);
  const followup = /^(which one|which first|why|and then|what about that)/.test(normalized);
  const selected = new Map();
  const clauses = normalized.split(/[?;!\n,]|\.(?:\s|$)|\b(?:and|also|but)\b/).filter(s => s.trim());
  for (const clause of clauses) {
    const words = tokens(clause);
    const coverage = words.filter(w => vocab.has(w)).length / Math.max(1, words.length);
    const scores = classifier.getClassifications(features(clause));
    // Natural's likelihood is not a calibrated probability. Expose a relative margin separately.
    const margin = scores[0].value / Math.max(scores[1]?.value || 0, Number.MIN_VALUE);
    if (scores[0].label !== 'unsupported' && coverage >= 0.2 && margin >= 1.15) selected.set(scores[0].label, { intent: scores[0].label, margin: Number(margin.toFixed(3)), coverage });
  }
  if (followup && previous.length && !selected.size) previous.forEach(intent => selected.set(intent, {intent, context: true}));
  // Statistical similarity alone must never authorize disclosure of unrelated records.
  const graduationTopic = /\b(graduat\w*|credits?|credit hours|finish\w* my degree|degree will take longer|complet\w* (?:my |the )?degree)\b/.test(normalized);
  const progressionTopic = /\b(progress\w*|academic standing|next academic level|diploma|bachelor|promotion)\b/.test(normalized);
  const contextual = followup && previous.length;
  if (!graduationTopic && !(contextual && previous.includes('graduation'))) selected.delete('graduation');
  if (!progressionTopic && !(contextual && previous.includes('progression'))) selected.delete('progression');
  if (/\bgraduat\w*\b/.test(normalized) || (graduationTopic && /\b(completed|remaining|remain|left|total|needed)\b/.test(normalized))) {
    selected.set('graduation', {intent: 'graduation', rule: 'explicit credit or graduation request'});
  }
  const assessment = /\b(quiz(?:zes)?|exams?|tests?|assessments?)\b/.test(normalized);
  const academicRecordTopic = /\b(gpa|cgpa|grade point average|academic performance|academic results|retake|resit|failed courses?|registration|register|prerequisites?|attendance|warnings?|probation)\b/.test(normalized);
  const documentTopic = /\b(pdf|document|uploaded|attached|paper)\b/.test(normalized);
  if (assessment && !academicRecordTopic && !graduationTopic && !progressionTopic && !documentTopic) {
    selected.clear();
    selected.set('assessment', {intent: 'assessment', rule: 'explicit assessment question'});
  } else if (/\b(academic support|contact (?:my |an? )?advisor|tutor(?:ing)?)\b/.test(normalized) && !academicRecordTopic && !graduationTopic && !progressionTopic) {
    selected.clear();
    selected.set('support', {intent: 'support', rule: 'explicit support request'});
  }
  const intents = [...selected.keys()];
  const quantities = normalized.match(/\d+(?:\.\d+)?/g)?.map(Number) || [];
  const countMatch = normalized.match(/(\d+|one|two|three|four|five|six)\s+(?:courses?|subjects?|modules?)/);
  const counts = {one:1,two:2,three:3,four:4,five:5,six:6};
  return { intents, evidence: [...selected.values()], language: 'en', followup,
    entities: { quantities, courseCodes: text.match(/\b[A-Z]{2,}(?:-?\d+)+\b/gi) || [], courseCount: countMatch ? (counts[countMatch[1]] || Number(countMatch[1])) : null,
      academicLevels: [...normalized.matchAll(/advanced diploma|bachelor|(?<!advanced )diploma/g)].map(m => m[0]),
      mentionedGpa: normalized.match(/(?:cgpa|gpa)\s*(?:is|of)?\s*(\d(?:\.\d+)?)/)?.[1] || null,
      semester: /next semester|next term/.test(normalized) ? 'next' : /this semester/.test(normalized) ? 'current' : null,
      hypothetical: /what if|if i|assuming|simulate|hypothetical/i.test(normalized),
      grade: normalized.match(/(?:get|earn|grade)\s+(?:an?\s+)?([abcd][+\-]?|f)\b/i)?.[1]?.toUpperCase() || null,
      proposedCredits: Number(normalized.match(/(\d+(?:\.\d+)?)\s*(?:credits?|credit hours?)/)?.[1]) || null },
    concerns: /anxious|overwhelm|worried/i.test(normalized) ? ['study stress'] : [] };
}
module.exports = { recognize, normalize, tokens, features };
