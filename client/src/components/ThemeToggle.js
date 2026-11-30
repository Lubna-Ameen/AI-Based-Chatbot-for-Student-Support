import { usePortalLanguage } from "../language/LanguageContext";
import { FaMoon, FaSun } from "react-icons/fa";
import { ThemeProvider, useTheme } from "../theme/ThemeContext";

function ConnectedThemeToggle({ className = "", iconOnly = false }) {
  const { t } = usePortalLanguage();
  const { theme, toggleTheme } = useTheme();
  const nextTheme = theme === "light" ? "dark" : "light";
  const switchLabel = nextTheme === "dark"
    ? t("Switch to dark mode", "التبديل إلى الوضع الداكن")
    : t("Switch to light mode", "التبديل إلى الوضع الفاتح");
  const Icon = theme === "light" ? FaMoon : FaSun;

  return (
    <button
      type="button"
      className={`theme-toggle ${className}`.trim()}
      onClick={toggleTheme}
      aria-label={switchLabel}
      title={switchLabel}
      aria-pressed={theme === "dark"}
    >
      <Icon aria-hidden="true" />
      {!iconOnly && <span className="theme-toggle-label">{theme === "light" ? t("Dark mode") : t("Light mode")}</span>}
    </button>
  );
}

export default function ThemeToggle(props) {
  try {
    useTheme();
    return <ConnectedThemeToggle {...props} />;
  } catch {
    // Supports standalone page renders; the production app uses the root provider.
    return <ThemeProvider><ConnectedThemeToggle {...props} /></ThemeProvider>;
  }
}
