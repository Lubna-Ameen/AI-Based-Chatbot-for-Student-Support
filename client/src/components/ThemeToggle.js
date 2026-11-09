import { FaMoon, FaSun } from "react-icons/fa";
import { ThemeProvider, useTheme } from "../theme/ThemeContext";

function ConnectedThemeToggle({ className = "" }) {
  const { theme, toggleTheme } = useTheme();
  const nextTheme = theme === "light" ? "dark" : "light";
  const Icon = theme === "light" ? FaMoon : FaSun;

  return (
    <button
      type="button"
      className={`theme-toggle ${className}`.trim()}
      onClick={toggleTheme}
      aria-label={`Switch to ${nextTheme} mode`}
      title={`Switch to ${nextTheme} mode`}
      aria-pressed={theme === "dark"}
    >
      <Icon aria-hidden="true" />
      <span className="theme-toggle-label">{theme === "light" ? "Dark mode" : "Light mode"}</span>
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
