"use client";
import { useText } from "../language";
import { edition } from "./version";
export function LegalCheck({
  kind,
}: {
  kind: "terms" | "consent" | "publication";
}) {
  const t = useText();
  return (
    <div style={{ fontSize: 14, lineHeight: 1.5 }}>
      <label
        className="check"
        style={{ display: "flex", alignItems: "flex-start", gap: 10 }}
      >
        <input
          type="checkbox"
          required={kind !== "publication"}
          name={kind}
          value={edition}
          style={{ width: 18, height: 18, flexShrink: 0 }}
        />
        <span>
          {kind === "terms"
            ? t("I accept the user agreement")
            : kind === "consent"
              ? t("I consent to sharing my booking details with this tutor")
              : t("I agree to publish the profile shown in preview")}
        </span>
      </label>
      <a
        style={{ textDecoration: "underline" }}
        href={"/legal/" + kind}
        target="_blank"
        rel="noopener noreferrer"
      >
        {t("Read draft (RU)")}
      </a>{" "}
      ·{" "}
      <a
        style={{ textDecoration: "underline" }}
        target="_blank"
        rel="noopener noreferrer"
        href="/legal/privacy"
      >
        {t("Privacy policy (RU)")}
      </a>
    </div>
  );
}
