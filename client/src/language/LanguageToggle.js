import { usePortalLanguage } from "./LanguageContext";

export default function LanguageToggle({ className, compact = false }) {
  const { language, setLanguage } = usePortalLanguage();
  const next = language === "ar" ? "en" : "ar";
  const label = next === "ar" ? "العربية" : "English";
  return <button type="button" className={className} lang={next} aria-label={compact ? label : undefined} onClick={() => setLanguage(next)}>
    {compact ? (next === "ar" ? "ع" : "ENG") : label}
  </button>;
}
