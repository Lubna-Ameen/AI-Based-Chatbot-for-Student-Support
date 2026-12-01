import { useState } from "react";
import { usePortalLanguage } from "../../language/LanguageContext";
import artifact from "./uci-697-v1.json";
import "./ResearchPrediction.css";
 
const fields = [
  ["Curricular units 1st sem (enrolled)", "المقررات المسجلة في الفصل الأول"],
  ["Curricular units 1st sem (approved)", "المقررات المجتازة في الفصل الأول"],
  ["Curricular units 1st sem (grade)", "درجة الفصل الأول"],
  ["Curricular units 2nd sem (enrolled)", "المقررات المسجلة في الفصل الثاني"],
  ["Curricular units 2nd sem (approved)", "المقررات المجتازة في الفصل الثاني"],
  ["Curricular units 2nd sem (grade)", "درجة الفصل الثاني"],
];
const labels = { Dropout: "انسحاب", Enrolled: "مستمر في الدراسة", Graduate: "تخرّج" };
 
export function predictResearchExample(exampleIndex) {
  if (!Number.isInteger(exampleIndex) || !Object.hasOwn(artifact.examples, exampleIndex)) return null;
  const { features, preprocessing, model } = artifact;
  const { values } = artifact.examples[exampleIndex];
  if (features.length !== fields.length || values.length !== fields.length ||
      !fields.every(([field], i) => field === features[i] && Number.isFinite(values[i]) &&
        values[i] >= 0 && (i % 3 === 2 ? values[i] <= 20 : Number.isInteger(values[i])))) return null;
  const scaled = values.map((value, i) => (value - preprocessing.mean[i]) / preprocessing.scale[i]);
  if (!scaled.every(Number.isFinite)) return null;
 
  if (model.type === "logistic") {
    const scores = model.weights.map((weights, label) =>
      weights.reduce((score, weight, i) => score + weight * scaled[i], model.intercept[label]));
    return scores.length === artifact.labels.length && scores.every(Number.isFinite)
      ? artifact.labels[scores.indexOf(Math.max(...scores))] : null;
  }
  if (model.type === "tree") {
    let index = 0;
    for (let step = 0; step < model.nodes.length; step += 1) {
      const node = model.nodes[index];
      if (!node) return null;
      const [left, right, feature, threshold, label] = node;
      if (left === -1 && right === -1) return artifact.labels[label] ?? null;
      index = Math.fround(scaled[feature]) <= threshold ? left : right;
    }
  }
  return null;
}
 
export default function ResearchPrediction() {
  const { t } = usePortalLanguage();
  const [index, setIndex] = useState(0);
  const [result, setResult] = useState(null);
  const example = artifact.examples[index];
  const translateLabel = label => t(label, labels[label]);
 
  return (
    <section className="research-prediction" aria-labelledby="research-prediction-title">
      <h3 id="research-prediction-title">{t("Research Prediction", "التنبؤ البحثي")}</h3>
      <p>{t("UCI research demonstration using first-year academic data. This model has no UTAS validation.",
        "عرض بحثي باستخدام بيانات السنة الأكاديمية الأولى من UCI. لم يُتحقق من صلاحية هذا النموذج لطلبة جامعة التقنية والعلوم التطبيقية.")}</p>
      <label htmlFor="research-prediction-example">{t("Published UCI example", "مثال منشور من UCI")}</label>
      <select id="research-prediction-example" value={index} onChange={event => {
        setIndex(Number(event.target.value));
        setResult(null);
      }}>
        {artifact.examples.map((_, i) => (
          <option key={i} value={i}>{t("Example", "مثال")} {i + 1}</option>
        ))}
      </select>
      <dl className="research-prediction-fields">
        {fields.map(([en, ar], i) => (
          <div key={en}><dt>{t(en, ar)}</dt><dd>{example.values[i]}</dd></div>
        ))}
      </dl>
      <button type="button" onClick={() => setResult({ label: predictResearchExample(index) })}>
        {t("Run research prediction", "تشغيل التنبؤ البحثي")}
      </button>
      <div role="status">
        {result && (result.label ? (
          <>
            <p><strong>{t("Research model prediction", "تنبؤ النموذج البحثي")}</strong>{" "}{translateLabel(result.label)}</p>
            <p><strong>{t("Recorded UCI outcome", "النتيجة المسجلة في UCI")}</strong>{" "}{translateLabel(example.observed)}</p>
          </>
        ) : <p>{t("Research prediction unavailable for this example.", "التنبؤ البحثي غير متاح لهذا المثال.")}</p>)}
      </div>
      <small dir="ltr">{artifact.version}</small>{" "}
      <a href="https://doi.org/10.24432/C5MC89">{t("UCI dataset (CC BY 4.0)", "بيانات UCI ‏(CC BY 4.0)")}</a>
    </section>
  );
}