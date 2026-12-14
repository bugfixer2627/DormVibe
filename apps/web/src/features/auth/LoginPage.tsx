import { type FormEvent, useRef, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { api } from "@/shared/api";
import { useLangStore } from "@/store/langStore";
import { useAuthStore } from "./store";

export function LoginPage() {
  const nav = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const setSession = useAuthStore((s) => s.setSession);
  const zh = useLangStore((s) => s.lang) === "zh";
  const toggleLang = useLangStore((s) => s.toggle);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const enteredHere = useRef(false);
  const from = (location.state as { from?: string })?.from;

  async function enter(guest: boolean) {
    setError("");
    setBusy(true);
    try {
      const session = guest ? await api.auth.guest() : await api.auth.login(email, password);
      enteredHere.current = true;
      setSession(session.user, session.tokens);
      nav(from ?? (guest ? "/onboarding" : "/dashboard"), { replace: true });
    } catch {
      setError(guest ? (zh ? "无法启动访客会话。请重试。" : "Could not start a guest session. Try again.")
        : (zh ? "无法登录。请检查邮箱和密码，然后重试。" : "Could not sign in. Check your email and password, then try again."));
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    void enter(false);
  }

  if (user && !enteredHere.current) return <Navigate to={from ?? "/dashboard"} replace />;

  return (
    <main className="dv-content dv-stack dv-auth">
      <div className="dv-shopping-header">
        <Link to="/" className="dv-wordmark">DormVibe</Link>
        <button className="dv-action" type="button" onClick={toggleLang} lang={zh ? "en" : "zh"}>{zh ? "EN" : "中文"}</button>
      </div>
      <section className="dv-surface dv-stack">
        <h1>{zh ? "进入设计工作室" : "Open your design studio"}</h1>
        <p className="dv-lead">{zh ? "以访客身份开始设计，或登录以访问你的账户。"
          : "Start designing as a guest, or sign in to access your account."}</p>
        <button type="button" className="dv-action dv-primary" onClick={() => void enter(true)} disabled={busy}>
          {zh ? "以访客身份继续" : "Continue as guest"}
        </button>
        <Link className="dv-action" to="/demo">{zh ? "探索演示" : "Explore Demo"}</Link>
        <form className="dv-stack" onSubmit={submit}>
          <label className="dv-field">{zh ? "邮箱" : "Email"}
            <input name="email" type="email" autoComplete="email" value={email} required onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label className="dv-field">{zh ? "密码" : "Password"}
            <input name="password" type={reveal ? "text" : "password"} autoComplete="current-password"
              value={password} onChange={(e) => setPassword(e.target.value)} required />
          </label>
          <button type="button" className="dv-action" onClick={() => setReveal((value) => !value)}>
            {reveal ? (zh ? "隐藏密码" : "Hide password") : (zh ? "显示密码" : "Show password")}
          </button>
          <button type="submit" className="dv-action" disabled={busy}>{zh ? "登录" : "Sign in"}</button>
        </form>
        {error && <p role="alert" className="dv-error">{error}</p>}
        {busy && <p role="status">{zh ? "正在打开工作室…" : "Opening the studio…"}</p>}
        <Link to="/register" state={location.state}>{zh ? "创建账户" : "Create an account"}</Link>
      </section>
    </main>
  );
}
