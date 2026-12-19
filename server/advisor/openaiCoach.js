const topics = new Map([
  ["how can i prepare for exams", "exam preparation"],
  ["how can i manage my study time", "study time management"],
  ["help me make a study plan", "study planning"],
  ["كيف أستعد للامتحانات", "exam preparation"],
  ["كيف أنظم وقت المذاكرة", "study time management"],
  ["ساعدني في وضع خطة مذاكرة", "study planning"],
]);

function createOpenAICoach({
  env = process.env, now = Date.now, log = event => console.info("[openai-coach]", JSON.stringify(event)),
  makeClient = options => new (require("openai"))(options),
} = {}) {
  let client, clientKey, minute = -1, globalCalls = 0, blockedUntil = 0;
  const sessionCalls = new Map();
  return async function coach(question, language, context, local, sessionKey = context) {
    const topic = topics.get(question.trim().toLowerCase().replace(/[؟?.!]+$/, "").trim());
    if (!topic || env.NODE_ENV === "test" || env.OPENAI_ENABLED !== "true" || !env.OPENAI_API_KEY?.trim() ||
        context.document || Object.keys(context.courseDocuments || {}).length || local.needsSupport) return local;
    const time = now();
    if (time < blockedUntil) return local;
    const window = Math.floor(time / 60000);
    if (window !== minute) { minute = window; globalCalls = 0; sessionCalls.clear(); }
    const count = sessionCalls.get(sessionKey) || 0;
    if (globalCalls >= 20 || count >= 3) return local;
    globalCalls++;
    sessionCalls.set(sessionKey, count + 1);
    try {
      if (!client || clientKey !== env.OPENAI_API_KEY) {
        client = makeClient({ apiKey: env.OPENAI_API_KEY, timeout: 4500, maxRetries: 0 });
        clientKey = env.OPENAI_API_KEY;
      }
      // Only fixed public subjects are sent. Never send the user text, local answer, records or session history.
      const reply = await client.responses.create({
        model: env.OPENAI_MODEL?.trim() || "gpt-4.1-mini",
        store: false,
        max_output_tokens: 180,
        instructions: "Offer concise, actionable, general study coaching. Do not mention any institution, student record, grade, policy, academic requirement, risk estimate, URL or numeric claim.",
        input: `Give two practical tips for ${topic} in ${language === "ar" ? "Arabic" : "English"}.`,
      }, { signal: AbortSignal.timeout(5000) });
      const usage = reply.usage;
      if (usage && Number.isFinite(usage.input_tokens) && Number.isFinite(usage.output_tokens)) {
        const prices = [env.OPENAI_INPUT_USD_PER_MILLION, env.OPENAI_OUTPUT_USD_PER_MILLION];
        const priced = prices.every(value => value?.trim() && Number.isFinite(Number(value)) && Number(value) >= 0);
        log({ inputTokens: usage.input_tokens, outputTokens: usage.output_tokens,
          estimatedUsd: priced ? (usage.input_tokens * Number(prices[0]) + usage.output_tokens * Number(prices[1])) / 1e6 : null });
      }
      const advice = reply.output_text?.trim();
      if (reply.status !== "completed" || !advice || advice.length > 1500 ||
          /\p{Nd}|https?:|www\.|\bUTAS\b|university|credit hours?|academic polic|graduation requirement|جامعة|ساعات معتمدة|لوائح|متطلبات التخرج/iu.test(advice)) return local;
      return { ...local, answer: local.answer + "\n\n" +
        (language === "ar" ? "نصائح دراسية عامة:" : "General study tips:") + "\n" + advice };
    } catch (error) {
      if (error?.status === 429 || error?.code === "insufficient_quota") blockedUntil = time + 60000;
      return local;
    }
  };
}

module.exports = { createOpenAICoach };
