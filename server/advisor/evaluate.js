const fs = require('fs');
const path = require('path');
const {recognize} = require('./nlp');
const dataset = require('./evaluation.json');
function evaluate() {
  let correct = 0, total = 0;
  const perIntent = {}, mistakes = [];
  for (const [intent, examples] of Object.entries(dataset)) {
    let hits = 0;
    for (const question of examples) {
      const result = recognize(question);
      const match = result.intents.length === 1 && result.intents[0] === intent;
      total++; if (match) {correct++; hits++;} else mistakes.push({question, expected: intent, actual: result.intents});
    }
    perIntent[intent] = {correct: hits, total: examples.length};
  }
  return {method: 'Held-out authored English single-intent questions; exact intent-set match', total, correct, accuracy: correct / total, perIntent, mistakes,
    limitations: ['Small developer-authored evaluation, not an independently validated benchmark.', 'Not a language model; lexical generalization is limited and likelihood margins are not calibrated confidence.', 'Multi-turn, calculation, document and privacy behaviors are tested separately; this metric only measures intent classification.']};
}
if (require.main === module) {
  const result = evaluate();
  fs.writeFileSync(path.join(__dirname, 'evaluation-results.json'), JSON.stringify(result,null,2) + '\n');
  console.log(JSON.stringify(result,null,2));
}
module.exports = {evaluate};
