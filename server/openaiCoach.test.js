const { createOpenAICoach } = require("./advisor/openaiCoach");
const local = { answer: "Local response", intents: ["study"], needsSupport: false };
const question = "How can I prepare for exams?";
const enabled = { OPENAI_ENABLED: "true", OPENAI_API_KEY: "fixture-only" };

test("appends bounded generic advice in both languages, without transporting academic context", async () => {
  const create = jest.fn().mockResolvedValue({ status: "completed", output_text: "Practice recalling key concepts.",
    usage: { input_tokens: 20, output_tokens: 12 } });
  const makeClient = jest.fn(() => ({ responses: { create } }));
  const log = jest.fn();
  const coach = createOpenAICoach({ env: { ...enabled, OPENAI_INPUT_USD_PER_MILLION: "1", OPENAI_OUTPUT_USD_PER_MILLION: "2" }, makeClient, log });
  expect((await coach(question, "en", { private: "private fixture" }, local)).answer).toContain("Local response");
  expect((await coach("كيف أستعد للامتحانات؟", "ar", {}, local)).answer).toContain("نصائح دراسية عامة");
  expect(create.mock.calls[1][0].input).toContain("Arabic");
  expect(JSON.stringify(create.mock.calls)).not.toMatch(/private fixture|Local response|fixture-only/);
  expect(create.mock.calls[0][0]).toMatchObject({ store: false, max_output_tokens: 180 });
  expect(makeClient).toHaveBeenCalledWith(expect.objectContaining({ timeout: 4500, maxRetries: 0 }));
  expect(log).toHaveBeenCalledWith({ inputTokens: 20, outputTokens: 12, estimatedUsd: 0.000044 });
});

test.each([{}, { OPENAI_ENABLED: "true" }])("stays local with missing configuration %j", async env => {
  const makeClient = jest.fn();
  expect(await createOpenAICoach({ env, makeClient })(question, "en", {}, local)).toBe(local);
  expect(makeClient).not.toHaveBeenCalled();
});

test.each([{ status: 429 }, { code: "insufficient_quota" }, { status: 503 }, { name: "APIConnectionTimeoutError" }, { code: "ECONNRESET" }])(
  "falls back locally on a provider failure %j", async error => {
    const create = jest.fn().mockRejectedValue(error);
    const coach = createOpenAICoach({ env: enabled, makeClient: () => ({ responses: { create } }) });
    expect(await coach(question, "en", {}, local)).toBe(local);
    expect(create).toHaveBeenCalledTimes(1);
  }
);

test("limits session usage and skips private, policy and PDF requests", async () => {
  const create = jest.fn().mockResolvedValue({ status: "completed", output_text: "Recall concepts aloud." });
  const coach = createOpenAICoach({ env: enabled, now: () => 1000, makeClient: () => ({ responses: { create } }) });
  for (const q of ["What is my GPA?", "What are the graduation requirements?", "How can I prepare for exams? My email is student@example.test"]) {
    expect(await coach(q, "en", {}, local)).toBe(local);
  }
  expect(await coach(question, "en", { courseDocuments: { outline: {} } }, local)).toBe(local);
  const context = {};
  for (let i = 0; i < 4; i++) await coach(question, "en", context, local);
  expect(create).toHaveBeenCalledTimes(3);
});
