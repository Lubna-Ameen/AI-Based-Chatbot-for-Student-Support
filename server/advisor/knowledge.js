const entries = require('./knowledge.json');
function knowledge(intent) {
  const entry = entries.find(e => e.id === intent);
  return entry ? {id: entry.id, type: entry.type, text: entry.en} : null;
}
module.exports = { knowledge };
module.exports.topicGuidance = (text) => {
  const words = new Set(String(text).toLowerCase().match(/[a-z0-9]+/g) || []);
  return entries.filter(entry => entry.terms?.some(term => words.has(term))).slice(0, 3)
    .map(entry => ({id: entry.id, type: entry.type, text: entry.en}));
};
