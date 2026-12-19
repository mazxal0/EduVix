import ru from "./ru.json" with { type: "json" };

export type Language = "ru" | "en";
export type Translator = (key: keyof typeof ru) => string;

export function translator(lang: Language): Translator {
  return lang === "ru" ? (key) => ru[key] : (key) => key;
}

// Helpers called outside React (exports, formatting and form validation).
export const browserText: Translator = (key) =>
  translator(
    typeof document !== "undefined" && document.documentElement.lang === "en"
      ? "en"
      : "ru",
  )(key);

const nouns = {
  task: ["задание", "задания", "заданий"],
  point: ["балл", "балла", "баллов"],
  attempt: ["попытка", "попытки", "попыток"],
  minute: ["минута", "минуты", "минут"],
  topic: ["тема", "темы", "тем"],
};
const rules = new Intl.PluralRules("ru");
export function noun(tr: Translator, key: keyof typeof nouns, n: number) {
  if (tr("en-GB") === "en-GB") return key + (n === 1 ? "" : "s");
  const category = rules.select(n);
  return nouns[key][category === "one" ? 0 : category === "few" ? 1 : 2];
}
