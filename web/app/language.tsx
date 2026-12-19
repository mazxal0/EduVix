"use client";
import { createContext, useContext, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { translator, type Language } from "./messages";

const Locale = createContext<Language>("ru");
export function LanguageProvider({
  lang,
  children,
}: {
  lang: Language;
  children: ReactNode;
}) {
  return <Locale.Provider value={lang}>{children}</Locale.Provider>;
}
export function useText() {
  return translator(useContext(Locale));
}
export function LanguageSwitch() {
  const lang = useContext(Locale);
  const router = useRouter();
  return (
    <div
      className="locale-switch"
      role="group"
      aria-label={lang === "ru" ? "Язык" : "Language"}
    >
      {(["ru", "en"] as const).map((value) => (
        <button
          type="button"
          lang={value}
          key={value}
          title={value === "ru" ? "Русский" : "English"}
          aria-pressed={lang === value}
          onClick={() => {
            if (lang === value) return;
            document.cookie =
              "eduvix_lang=" +
              value +
              "; Path=/; Max-Age=31536000; SameSite=Lax" +
              (location.protocol === "https:" ? "; Secure" : "");
            document.documentElement.lang = value;
            router.refresh();
          }}
        >
          {value.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
