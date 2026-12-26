import { createSignal } from "solid-js"
import i18n, { type TFunction } from "i18next"
import LanguageDetector from "i18next-browser-languagedetector"
import id from "./locales/id.json"
import en from "./locales/en.json"

i18n.use(LanguageDetector).init({
  resources: { id: { translation: id }, en: { translation: en } },
  fallbackLng: "en",
  supportedLngs: ["id", "en"],
  interpolation: { escapeValue: false },
  detection: {
    order: ["localStorage", "navigator"],
    caches: ["localStorage"],
  },
})

const [language, setLanguage] = createSignal(i18n.resolvedLanguage)

function onLanguage() {
  setLanguage(i18n.resolvedLanguage)
  document.documentElement.lang = locale()
}
i18n.on("languageChanged", onLanguage)
document.documentElement.lang = locale()

// The app's language. Anything that renders it, or text made with t(), follows a change.
export function locale(): "id" | "en" {
  language()
  return i18n.resolvedLanguage === "id" ? "id" : "en"
}

export const t = ((...args: Parameters<TFunction>) => {
  language()
  return i18n.t(...args)
}) as TFunction

export default i18n
