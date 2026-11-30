const { execFile } = require("node:child_process");
const { existsSync } = require("node:fs");
const path = require("node:path");

const training = path.resolve(__dirname, "../../ai-training");
const model = path.join(training, "artifacts", "synthetic-pilot-003", "intent_model.joblib");
const labels = new Set(["course_registration", "academic_support"]);
const supportedRoutes = new Set(["registration", "support", ...labels]);
const minimumScore = 0.65;
const pythonEnvironment = /^(?:path|systemroot|windir|temp|tmp|pythonpath|openblas_num_threads)$/i;

function createShadowClassifier({ env = process.env, run = execFile, exists = existsSync,
  log = event => console.info("[nlp-shadow]", JSON.stringify(event)) } = {}) {
  let inFlight = false;
  let missingReported = false;

  const record = (status, fields = {}) => log({ dataset: "SYNTHETIC", status, ...fields });

  return function observe(question, routes = []) {
    if (env.NODE_ENV !== "development" || env.NLP_SYNTHETIC_SHADOW !== "true" || inFlight) return;
    inFlight = true;
    const supported = routes.length > 0 && routes.every(route => supportedRoutes.has(route));
    setImmediate(() => {
      try {
        if (!exists(model)) {
          inFlight = false;
          if (!missingReported) record("model_unavailable");
          missingReported = true;
          return;
        }
        missingReported = false;
        const python = env.NLP_SHADOW_PYTHON || path.join(training, ".venv",
          process.platform === "win32" ? "Scripts/python.exe" : "bin/python");
        const child = run(python, ["-B", path.join(training, "predict.py"), "--model", model, "--confidence"],
          { timeout: 30000, maxBuffer: 2048, windowsHide: true,
            env: Object.fromEntries(Object.entries(env).filter(([key]) => pythonEnvironment.test(key))),
          }, (error, stdout) => {
            inFlight = false;
            if (error) return record("classifier_unavailable");
            let result;
            try {
              result = JSON.parse(stdout);
            } catch {
              return record("invalid_output");
            }
            if (!labels.has(result?.intent)) {
              return record(result?.intent === null ? "no_prediction" : "invalid_output");
            }
            const score = result.confidence;
            const confidence = Number.isFinite(score) && score >= 0 && score <= 1 ? score : null;
            const status = !supported ? "outside_existing_routes"
              : confidence === null ? "confidence_unavailable"
                : confidence < minimumScore ? "low_confidence" : "observed";
            return record(status, {
              predictedIntent: result.intent,
              confidence: confidence === null ? null : Number(confidence.toFixed(4)),
            });
          });
        child.stdin.on("error", () => {});
        child.stdin.end(JSON.stringify({ question }), "utf8");
      } catch {
        inFlight = false;
        record("classifier_unavailable");
      }
    });
  };
}

module.exports = { createShadowClassifier, observeShadow: createShadowClassifier() };
