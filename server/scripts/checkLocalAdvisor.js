// Live, read-only smoke test. Requires the local model but no database or student records.
const { orchestrate } = require("../advisor/orchestrate");
const { groundedReply } = require("../advisor/ollama");

async function check() {
  process.env.OLLAMA_ENABLED = "true";
  const warm = await fetch("http://127.0.0.1:11434/api/generate", {
    method: "POST", redirect: "error", signal: AbortSignal.timeout(120000),
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "qwen3:1.7b", stream: false, options: { num_ctx: 4096 } }),
  });
  if (!warm.ok || !(await warm.json()).done) throw new Error("model unavailable");
  for (const [language, question] of [
    ["en", "What is a prerequisite?"],
    ["ar", "ما هي متطلبات التخرج؟"],
  ]) {
    const context = { intents: [], turns: [] };
    const original = orchestrate({}, question, language, context);
    const start = Date.now();
    const result = await groundedReply({}, question, language, context, original);
    if (result === original || !result.answer.endsWith(original.answer) || original.needsSupport) {
      throw new Error("no accepted grounded response for " + language);
    }
    console.log(language, "verified answer preserved in", Date.now() - start, "ms");
  }
}
check().catch(error => {
  console.error("Local advisor check failed.", error.cause?.code || error.message);
  process.exitCode = 1;
});
