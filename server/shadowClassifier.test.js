const { createShadowClassifier } = require("./advisor/shadowClassifier");

const development = { NODE_ENV: "development", NLP_SYNTHETIC_SHADOW: "true" };
const flush = () => new Promise(resolve => setImmediate(resolve));

test.each([
  { NODE_ENV: "development" },
  { NODE_ENV: "production", NLP_SYNTHETIC_SHADOW: "true" },
])("keeps the worker and file lookup disabled with %j", async env => {
  const run = jest.fn();
  const exists = jest.fn();
  const log = jest.fn();
  createShadowClassifier({ env, run, exists, log })("question", ["registration"]);
  await flush();
  expect(run).not.toHaveBeenCalled();
  expect(exists).not.toHaveBeenCalled();
  expect(log).not.toHaveBeenCalled();
});

test.each([
  ["How do I enrol?", ["registration"], 0.8, "observed"],
  ["كيف أتواصل مع المرشد؟", ["support"], 0.55, "low_confidence"],
  ["ويش شروط التخرج؟", ["graduation"], 0.8, "outside_existing_routes"],
])("records only bounded synthetic diagnostics for %s", async (question, routes, score, status) => {
  const stdin = { on: jest.fn(), end: jest.fn() };
  const run = jest.fn((_python, _args, _options, callback) => {
    setImmediate(() => callback(null, JSON.stringify({ intent: "course_registration", confidence: score })));
    return { stdin };
  });
  const log = jest.fn();
  const observe = createShadowClassifier({ env: development, run, exists: () => true, log });
  expect(observe(question, routes)).toBeUndefined();
  observe("overlapping question", routes);
  expect(run).not.toHaveBeenCalled();
  await flush();
  await flush();
  expect(run).toHaveBeenCalledTimes(1);
  expect(JSON.parse(stdin.end.mock.calls[0][0])).toEqual({ question });
  expect(log).toHaveBeenCalledWith({
    dataset: "SYNTHETIC", status, predictedIntent: "course_registration", confidence: score,
  });
});

test("handles missing models once, and never invokes the predictor", async () => {
  const run = jest.fn();
  const log = jest.fn();
  const observe = createShadowClassifier({ env: development, run, exists: () => false, log });
  observe("question");
  await flush();
  observe("another question");
  await flush();
  expect(run).not.toHaveBeenCalled();
  expect(log).toHaveBeenCalledTimes(1);
  expect(log).toHaveBeenCalledWith({ dataset: "SYNTHETIC", status: "model_unavailable" });
});

test.each([
  [null, '{"intent":null,"confidence":null}', "no_prediction"],
  [null, '{"intent":"unexpected","confidence":1}', "invalid_output"],
  [new Error("private exception"), "", "classifier_unavailable"],
])("contains worker failures and abstention", async (error, output, status) => {
  const run = (_python, _args, _options, callback) => {
    setImmediate(() => callback(error, output));
    return { stdin: { on() {}, end() {} } };
  };
  const log = jest.fn();
  createShadowClassifier({ env: development, run, exists: () => true, log })("question");
  await flush();
  await flush();
  expect(log).toHaveBeenCalledWith({ dataset: "SYNTHETIC", status });
});
