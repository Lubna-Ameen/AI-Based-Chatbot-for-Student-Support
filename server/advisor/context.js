const crypto = require('crypto');
const TTL = 30 * 60 * 1000;
const MAX = 200;
// One conversation per authenticated browser session, never a client-supplied email or ID.
const conversations = new Map();
const keyFor = (student, session) => crypto.createHash('sha256').update(String(student._id) + ':' + String(session.tokenHash)).digest('hex');
function getContext(key, now = Date.now()) {
  for (const [id, item] of conversations) if (item.expires <= now) conversations.delete(id);
  if (!conversations.has(key)) {
    if (conversations.size >= MAX) conversations.delete(conversations.keys().next().value);
    conversations.set(key, { id: crypto.randomUUID(), intents: [], turns: [], document: null, focus: null, expires: now + TTL });
  }
  const item = conversations.get(key);
  item.expires = now + TTL;
  return item;
}
function remember(context, question, intents) {
  context.intents = intents.length ? intents : context.intents;
  context.turns = [...context.turns, {question: question.slice(0, 2000), intents}].slice(-8);
}
module.exports = { getContext, keyFor, remember, clearContext: key => conversations.delete(key), TTL };
