import type { CSSProperties } from "react";

export const dynamic = "force-dynamic";

const fieldStyle: CSSProperties = {
  display: "block",
  width: "100%",
  boxSizing: "border-box",
  background: "rgba(0,0,0,.5)",
  color: "#f5f5f5",
  border: "1px solid rgba(255,255,255,.15)",
  borderRadius: 12,
  padding: "12px",
  fontSize: 16,
};

function errorFromCode(code: string | undefined) {
  if (code === "auth") return "Неверный логин или пароль";
  if (code === "server") return "Ошибка входа, попробуйте ещё раз";
  if (code === "1") return "Проверьте email и пароль";
  return "";
}

/**
 * Plain HTML form — no client JS. Works even when the browser cannot run the app bundle
 * (old Yandex/Chrome, antivirus stripping scripts). The API redirects with the session cookie.
 */
export default async function StashLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string }>;
}) {
  const { e } = await searchParams;
  const error = errorFromCode(e);

  return (
    <div
      style={{
        maxWidth: 512,
        margin: "0 auto",
        minHeight: "100vh",
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        padding: "32px 16px",
        boxSizing: "border-box",
      }}
    >
      <p
        style={{
          margin: "0 0 8px",
          textAlign: "center",
          letterSpacing: "0.28em",
          textTransform: "uppercase",
          color: "#d4782a",
          fontSize: 11,
        }}
      >
        HookahPlace
      </p>
      <h1
        style={{
          margin: "0 0 4px",
          textAlign: "center",
          fontSize: 30,
          fontWeight: 650,
          letterSpacing: "0.2em",
        }}
      >
        AURA
      </h1>
      <p style={{ margin: "0 0 32px", textAlign: "center", color: "#a8a8a8", fontSize: 14 }}>
        Склад и отчётность · вход
      </p>

      <form
        id="stash-login-form"
        action="/api/stash/login"
        method="post"
        style={{
          display: "grid",
          gap: 16,
          borderRadius: 16,
          border: "1px solid rgba(255,255,255,.1)",
          background: "#121110",
          padding: 20,
        }}
      >
        <label style={{ display: "grid", gap: 6 }}>
          <span style={{ color: "#a8a8a8", fontSize: 12 }}>Email</span>
          <input
            type="email"
            name="email"
            required
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            style={fieldStyle}
          />
        </label>
        <label style={{ display: "grid", gap: 6 }}>
          <span style={{ color: "#a8a8a8", fontSize: 12 }}>Пароль</span>
          <input
            type="password"
            name="password"
            required
            autoComplete="current-password"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            style={fieldStyle}
          />
        </label>
        {error ? (
          <p style={{ margin: 0, color: "#f87171", fontSize: 14 }} role="alert">
            {error}
          </p>
        ) : null}
        <p
          id="stash-login-wait"
          hidden
          style={{ margin: 0, color: "#a8a8a8", fontSize: 13, lineHeight: 1.45 }}
          aria-live="polite"
        >
          Вхожу… Если дольше 20 секунд — обновите страницу или откройте{" "}
          <a href="https://echo-inky-chi.vercel.app/stash/login" style={{ color: "#d4782a" }}>
            запасной вход
          </a>
          .
        </p>
        <button
          id="stash-login-submit"
          type="submit"
          style={{
            width: "100%",
            border: 0,
            borderRadius: 12,
            background: "#e86a17",
            color: "#111",
            padding: "12px",
            fontSize: 14,
            fontWeight: 650,
            cursor: "pointer",
          }}
        >
          Войти
        </button>
        <p style={{ margin: 0, textAlign: "center", fontSize: 14 }}>
          <a href="/stash/register" style={{ color: "#d4782a" }}>
            Зарегистрироваться
          </a>
        </p>
        <p style={{ margin: 0, textAlign: "center", fontSize: 12, color: "#a8a8a8", lineHeight: 1.45 }}>
          С телефона лучше по Wi‑Fi. Если домен не открывается —{" "}
          <a href="https://echo-inky-chi.vercel.app/stash/login" style={{ color: "#d4782a" }}>
            запасной вход
          </a>
          . Нет доступа админа? Создайте вход сотрудника:{" "}
          <a href="/stash/register" style={{ color: "#d4782a" }}>
            регистрация
          </a>
          .
        </p>
      </form>
      {/* Tiny progressive enhancement — form still posts without JS. */}
      <script
        dangerouslySetInnerHTML={{
          __html: `(function(){var f=document.getElementById("stash-login-form");if(!f)return;f.addEventListener("submit",function(){var b=document.getElementById("stash-login-submit");var w=document.getElementById("stash-login-wait");if(b){b.disabled=true;b.style.opacity="0.65";b.textContent="Вхожу…";}if(w){w.hidden=false;}setTimeout(function(){if(w){w.style.color="#f87171";w.innerHTML="Сервер долго не отвечает. <a href=\\"/stash/login\\" style=\\"color:#d4782a\\">Обновить</a> или <a href=\\"https://echo-inky-chi.vercel.app/stash/login\\" style=\\"color:#d4782a\\">запасной вход</a>."; }if(b){b.disabled=false;b.style.opacity="1";b.textContent="Войти снова";}},20000);});})();`,
        }}
      />
    </div>
  );
}
