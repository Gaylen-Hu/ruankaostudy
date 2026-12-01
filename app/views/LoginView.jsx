import { useState } from "react";
import { loginRequest, registerRequest } from "../lib/sync.js";

export default function LoginView({ onSuccess, onSkip, onCancel }) {
  const [mode, setMode] = useState("login");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [nickname, setNickname] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    if (mode === "register" && password !== confirm) { setError("两次输入的密码不一致"); return; }
    setBusy(true);
    try {
      const result = mode === "login" ? await loginRequest(username.trim(), password) : await registerRequest(username.trim(), password, nickname.trim());
      await onSuccess(result);
    } catch (issue) { setError(issue.message); }
    finally { setBusy(false); }
  };

  return <section className="auth-page">
    <div className="auth-brand">
      <span className="brand-mark big">架</span>
      <h1>架构师研习所</h1>
      <p>系统架构设计师备考 · 学习 · 复习 · 模考</p>
      <ul>
        <li>☁️ 登录后学习记录自动同步，换设备也不丢</li>
        <li>📴 没网也能学，记录先存本机，联网后自动上传</li>
        <li>🎯 薄弱点、预估分、错题本跟着账号走</li>
      </ul>
    </div>
    <form className="auth-card" onSubmit={submit}>
      <div className="tab-bar">{[["login", "登录"], ["register", "注册新账号"]].map(([id, label]) => <button key={id} type="button" className={mode === id ? "active" : ""} onClick={() => { setMode(id); setError(""); }}>{label}</button>)}</div>
      <label>用户名<input autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="3–32 位字母、数字、下划线或中文" required minLength={3} maxLength={32} /></label>
      {mode === "register" && <label>昵称（可选）<input value={nickname} onChange={(e) => setNickname(e.target.value)} placeholder="学习时显示的名字" maxLength={64} /></label>}
      <label>密码<input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="至少 6 位" required minLength={6} /></label>
      {mode === "register" && <label>确认密码<input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required minLength={6} /></label>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="btn btn-primary btn-lg btn-block" type="submit" disabled={busy}>{busy ? "请稍候…" : mode === "login" ? "登录" : "注册并登录"}</button>
      {onSkip && <button className="link-btn auth-skip" type="button" onClick={onSkip}>先不登录，仅在本机使用 →</button>}
      {onCancel && <button className="link-btn auth-skip" type="button" onClick={onCancel}>← 返回</button>}
      <p className="hint">本机已有的学习记录会在首次登录时自动合并到账号。</p>
    </form>
  </section>;
}
