import { useEffect, useState } from "react";
import { AI_PRESETS, clearAiConfig, isAiConfigured, loadAiConfig, saveAiConfig, testAiConnection } from "../lib/ai-client.js";

/**
 * BYOK AI 接口配置卡片：支持在「设置与数据」页面和 AI 助教抽屉内复用。
 * API Key 仅保存在当前浏览器 localStorage，不上传、不参与云端同步。
 */
export default function AiSettingsCard({ compact = false, onSaved, showNotice }) {
  const [form, setForm] = useState(() => loadAiConfig());
  const [showKey, setShowKey] = useState(false);
  const [testing, setTesting] = useState(false);
  const [status, setStatus] = useState(null); // { tone: "ok" | "error" | "info", text: string }

  useEffect(() => {
    const sync = () => setForm(loadAiConfig());
    window.addEventListener("ruankao-ai-config-change", sync);
    return () => window.removeEventListener("ruankao-ai-config-change", sync);
  }, []);

  const currentPreset = AI_PRESETS.find((p) => p.id === form.preset) || AI_PRESETS[AI_PRESETS.length - 1];
  const configured = isAiConfigured(form);

  const selectPreset = (presetId) => {
    const preset = AI_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setForm((prev) => ({
      ...prev,
      preset: preset.id,
      baseUrl: preset.baseUrl || prev.baseUrl,
      model: preset.model || prev.model,
    }));
    setStatus(null);
  };

  const handleSave = (event) => {
    event?.preventDefault();
    const saved = saveAiConfig(form);
    setForm(saved);
    setStatus({ tone: "ok", text: isAiConfigured(saved) ? "配置已保存到本机浏览器 ✓" : "已保存（请补全 API 地址、Key 与模型名以启用）" });
    showNotice?.("AI 接口配置已保存到本机", "success");
    onSaved?.(saved);
  };

  const handleTest = async () => {
    setTesting(true);
    setStatus({ tone: "info", text: "正在测试连接…" });
    try {
      const saved = saveAiConfig(form);
      setForm(saved);
      const res = await testAiConnection(saved);
      setStatus({ tone: "ok", text: `连接成功（${res.latencyMs}ms）：${res.reply.slice(0, 40)}` });
      showNotice?.(`AI 接口连接成功（${res.latencyMs}ms）`, "success");
      onSaved?.(saved);
    } catch (error) {
      setStatus({ tone: "error", text: error.message });
    } finally {
      setTesting(false);
    }
  };

  const handleClear = () => {
    if (!window.confirm("确定清除本机保存的 AI API 地址与 Key 吗？")) return;
    const next = clearAiConfig();
    setForm(next);
    setStatus({ tone: "info", text: "已清除本机 AI 配置" });
    showNotice?.("已清除本机 AI 配置");
  };

  return <div className={compact ? "ai-settings-compact" : "card ai-settings-card"}>
    {!compact && <header className="card-head">
      <div>
        <p className="eyebrow">BYOK · AI TUTOR</p>
        <h2>AI 助教接入（自带 API）</h2>
        <small>网站不托管模型额度，填入你自己的 OpenAI 兼容接口即可使用论文阅卷、案例批改、错题精讲与学习诊断。</small>
      </div>
      <span className={`ai-pill ${configured ? "on" : ""}`}>{configured ? `已配置 · ${form.model}` : "未配置"}</span>
    </header>}

    <form className="ai-settings-form" onSubmit={handleSave}>
      <div className="ai-preset-row" role="group" aria-label="常用接口预设">
        {AI_PRESETS.map((preset) => <button key={preset.id} type="button" className={`ai-preset-btn ${form.preset === preset.id ? "active" : ""}`} onClick={() => selectPreset(preset.id)}>{preset.label}</button>)}
      </div>
      {currentPreset?.hint && <p className="ai-hint">💡 {currentPreset.hint}</p>}

      <div className={compact ? "ai-form-stack" : "form-grid"}>
        <label>
          API 地址（Base URL）
          <input type="url" value={form.baseUrl} onChange={(e) => setForm((f) => ({ ...f, baseUrl: e.target.value }))} placeholder="https://api.deepseek.com/v1" required />
          <small>支持填写根路径（自动拼接 /chat/completions）或完整路径</small>
        </label>
        <label>
          模型名称（Model）
          <input type="text" value={form.model} onChange={(e) => setForm((f) => ({ ...f, model: e.target.value }))} placeholder="deepseek-chat" required />
          <small>例如 deepseek-chat、qwen-plus、gpt-4o-mini</small>
        </label>
        <label className={compact ? "" : "ai-key-field"}>
          API Key
          <div className="ai-key-wrap">
            <input type={showKey ? "text" : "password"} value={form.apiKey} onChange={(e) => setForm((f) => ({ ...f, apiKey: e.target.value }))} placeholder="sk-..." autoComplete="off" />
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowKey((v) => !v)}>{showKey ? "隐藏" : "显示"}</button>
          </div>
          <small>🔒 仅保存在当前浏览器本地，绝不上传服务器或同步到云端</small>
        </label>
      </div>

      {status && <p className={`ai-status tone-${status.tone}`} role="status">{status.text}</p>}

      <div className="btn-row">
        <button type="submit" className="btn btn-primary btn-sm">保存配置</button>
        <button type="button" className="btn btn-soft btn-sm" onClick={handleTest} disabled={testing}>{testing ? "测试中…" : "测试连接"}</button>
        {configured && <button type="button" className="btn btn-ghost btn-sm" onClick={handleClear}>清除配置</button>}
      </div>
      <p className="ai-privacy-note">提示：采用纯前端浏览器直连模式。若遇到跨域（CORS）拦截，请确认所选接口支持浏览器直接调用，或在 HTTPS 页面下使用 HTTPS 接口地址。</p>
    </form>
  </div>;
}
