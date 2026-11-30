import { createContext, useContext, useEffect, useState } from "react";
import arabicInterface from "./arabicInterface";

const key = "portalLanguage";
const LanguageContext = createContext({ language: "en", setLanguage: () => {}, t: (english) => english });

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState(() => {
    try { return localStorage.getItem(key) === "ar" ? "ar" : "en"; } catch { return "en"; }
  });
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === "ar" ? "rtl" : "ltr";
    try { localStorage.setItem(key, language); } catch { /* Session choice remains available. */ }
  }, [language]);
  const t = (english, arabic) => language === "ar"
    ? arabic ?? (Object.hasOwn(arabicInterface, english) ? arabicInterface[english] : english)
    : english;
  return <LanguageContext.Provider value={{ language, setLanguage, t }}>
    {children}
  </LanguageContext.Provider>;
}

export const usePortalLanguage = () => useContext(LanguageContext);
