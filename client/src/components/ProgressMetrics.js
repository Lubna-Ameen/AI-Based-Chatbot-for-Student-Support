import { usePortalLanguage } from "../language/LanguageContext";

export default function ProgressMetrics({ cards }) {
  const { t } = usePortalLanguage();
  return (
    <div className="progress-metrics-grid">
      {cards.map(({ label, value, icon }) => (
        <article key={label} className="progress-metric-card">
          <span className="progress-metric-icon" aria-hidden="true">{icon}</span>
          <div>
            <small>{t(label)}</small>
            <strong>{t(value)}</strong>
          </div>
        </article>
      ))}
    </div>
  );
}
