"use client";
import { useState } from "react";
import { api } from "./model";
import { useAction, ErrorLine } from "./ui";
export function AccountLink({
  mode,
  back,
}: {
  mode: string;
  back: () => void;
}) {
  const action = useAction();
  const [done, set] = useState(false);
  const forgot = mode === "forgot",
    reset = mode === "reset";
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        const fields = Object.fromEntries(new FormData(e.currentTarget));
        void action.run(async () => {
          await api(forgot ? "/forgot" : "/redeem", "POST", {
            ...fields,
            kind: mode,
            token: location.hash.split("=")[1],
          });
          set(true);
        });
      }}
    >
      <h2>
        {forgot
          ? "Восстановить доступ"
          : reset
            ? "Новый пароль"
            : "Подтвердить почту"}
      </h2>
      {done ? (
        <p role="status">
          {forgot
            ? "Если адрес зарегистрирован, проверьте почту. Ссылка действует 30 минут."
            : reset
              ? "Пароль обновлён. Войдите заново."
              : "Почта подтверждена."}
        </p>
      ) : (
        <>
          {forgot && (
            <label>
              Ваша почта
              <input type="email" name="email" required />
            </label>
          )}
          {reset && (
            <label>
              Новый пароль
              <input
                type="password"
                name="password"
                required
                minLength={10}
                autoComplete="new-password"
              />
            </label>
          )}
          <ErrorLine message={action.error} />
          <button className="button primary" disabled={action.busy}>
            {forgot
              ? "Запросить ссылку"
              : reset
                ? "Обновить пароль"
                : "Подтвердить адрес"}
          </button>
        </>
      )}
      <button
        type="button"
        className="button"
        onClick={() => {
          history.replaceState(null, "", location.pathname + location.search);
          back();
        }}
      >
        Ко входу
      </button>
    </form>
  );
}
export function Verify() {
  const action = useAction();
  const [sent, set] = useState(false);
  return (
    <>
      <button
        type="button"
        className="button"
        disabled={sent || action.busy}
        onClick={() =>
          void action.run(async () => {
            await api("/verify-email", "POST");
            set(true);
          })
        }
      >
        Подтвердить почту
      </button>
      {sent && <p role="status">Запрос принят. Проверьте почту.</p>}
      <ErrorLine message={action.error} />
    </>
  );
}
