import { useEffect, useRef, useState } from "react";
import { isAiConfigured, loadAiConfig, streamChat } from "../lib/ai-client.js";
import AiSettingsCard from "./AiSettingsCard.jsx";
import { RichText } from "./ui.jsx";

/**
 * 全局流式 AI 助教抽屉：
 * - 自动发送场景初始请求（论文阅卷 / 案例批改 / 错题精讲 / 学习诊断）
 * - 支持流式渲染、停止生成、重新生成、折叠展示推理过程（reasoning_content）
 * - 支持快捷追问与多轮自由追问
 * - 若尚未配置 API Key，可直接在抽屉内完成配置并立即开始
 */
export default function AiTutorPanel({ request, onClose, showNotice }) {
  const [config, setConfig] = useState(() => loadAiConfig());
  const [showSettings, setShowSettings] = useState(false);
  const [turns, setTurns] = useState([]); // [{ id, role: 'user'|'assistant', content, reasoning, hidden }]
  const [input, setInput] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  const abortRef = useRef(null);
  const scrollRef = useRef(null);
  const startedKeyRef = useRef("");

  useEffect(() => {
    const sync = () => setConfig(loadAiConfig());
    window.addEventListener("ruankao-ai-config-change", sync);
    return () => window.removeEventListener("ruankao-ai-config-change", sync);
  }, []);

  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  useEffect(() => () => { abortRef.current?.abort(); }, []);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
  }, [turns, streaming, error]);

  const stop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreaming(false);
  };

  const runStream = async (historyMessages, activeConfig = config) => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStreaming(true);
    setError("");

    const assistantId = `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setTurns((prev) => [...prev, { id: assistantId, role: "assistant", content: "", reasoning: "" }]);

    try {
      await streamChat({
        config: activeConfig,
        messages: historyMessages,
        signal: controller.signal,
        onReasoning: (delta) => {
          setTurns((prev) => prev.map((t) => t.id === assistantId ? { ...t, reasoning: (t.reasoning || "") + delta } : t));
        },
        onDelta: (delta) => {
          setTurns((prev) => prev.map((t) => t.id === assistantId ? { ...t, content: (t.content || "") + delta } : t));
        },
      });
    } catch (err) {
      if (err?.name !== "AbortError") {
        setError(err.message || "生成失败，请稍后重试");
        setTurns((prev) => prev.filter((t) => !(t.id === assistantId && !t.content && !t.reasoning)));
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setStreaming(false);
    }
  };

  // 打开新请求时自动触发首轮回答
  useEffect(() => {
    if (!request) return;
    const reqKey = request.id || `${request.title}:${request.messages?.[1]?.content?.slice(0, 60)}`;
    if (startedKeyRef.current === reqKey) return;
    startedKeyRef.current = reqKey;
    abortRef.current?.abort();
    setError("");
    setInput("");
    const currentConfig = loadAiConfig();
    setConfig(currentConfig);
    const seedTurns = [{ id: "seed-user", role: "user", content: request.messages[1]?.content || "", hidden: true }];
    setTurns(seedTurns);
    if (isAiConfigured(currentConfig)) {
      setShowSettings(false);
      runStream(request.messages, currentConfig);
    } else {
      setShowSettings(true);
    }
  }, [request]);

  if (!request) return null;

  const configured = isAiConfigured(config);

  const buildApiMessages = (nextUserText) => {
    const sys = request.messages.filter((m) => m.role === "system");
    const history = turns
      .filter((t) => t.content || t.role === "user")
      .map((t) => ({ role: t.role, content: t.content }));
    if (nextUserText) history.push({ role: "user", content: nextUserText });
    return [...sys, ...history];
  };

  const sendFollowUp = async (text) => {
    const trimmed = String(text || input).trim();
    if (!trimmed || streaming) return;
    if (!isAiConfigured(config)) { setShowSettings(true); return; }
    setInput("");
    const userTurn = { id: `u-${Date.now()}`, role: "user", content: trimmed, hidden: false };
    const apiMessages = buildApiMessages(trimmed);
    setTurns((prev) => [...prev, userTurn]);
    await runStream(apiMessages, config);
  };

  const regenerate = async () => {
    if (streaming || !isAiConfigured(config)) return;
    const trimmedTurns = turns.length && turns[turns.length - 1].role === "assistant" ? turns.slice(0, -1) : turns;
    setTurns(trimmedTurns);
    const sys = request.messages.filter((m) => m.role === "system");
    const apiMessages = [...sys, ...trimmedTurns.map((t) => ({ role: t.role, content: t.content }))];
    await runStream(apiMessages, config);
  };

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text);
      showNotice?.("已复制到剪贴板", "success");
    } catch {
      showNotice?.("复制失败，请手动选中复制", "error");
    }
  };

  const handleConfigSaved = (saved) => {
    setConfig(saved);
    if (isAiConfigured(saved)) {
      setShowSettings(false);
      const hasAssistant = turns.some((t) => t.role === "assistant" && t.content);
      if (!hasAssistant && !streaming) {
        runStream(request.messages, saved);
      }
    }
  };

  const visibleTurns = turns.filter((t) => !t.hidden);

  return <div className="ai-backdrop" role="dialog" aria-modal="true" aria-label={request.title || "AI 助教"} onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <aside className="ai-drawer">
      <header className="ai-drawer-head">
        <div>
          <p className="eyebrow">AI TUTOR · {configured ? config.model : "未配置"}</p>
          <h3>{request.title || "AI 助教"}</h3>
          {request.subtitle && <small>{request.subtitle}</small>}
        </div>
        <div className="btn-row">
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowSettings((v) => !v)}>{showSettings ? "返回对话" : "⚙️ 接口设置"}</button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label="关闭">✕</button>
        </div>
      </header>

      {showSettings ? (
        <div className="ai-drawer-body">
          <div className="ai-setup-banner">
            <strong>先配置你自己的模型 API</strong>
            <p>支持 DeepSeek、通义千问、智谱 GLM、硅基流动、OpenAI 或本地 Ollama。密钥仅保存在当前浏览器本地，保存后立即为你生成解答。</p>
          </div>
          <AiSettingsCard compact onSaved={handleConfigSaved} showNotice={showNotice} />
        </div>
      ) : (
        <>
          <div className="ai-drawer-body" ref={scrollRef}>
            {visibleTurns.map((turn) => (
              <article key={turn.id} className={`ai-msg ai-msg-${turn.role}`}>
                {turn.role === "assistant" ? (
                  <>
                    {turn.reasoning && <details className="ai-reasoning"><summary>思考过程</summary><div className="ai-reasoning-body">{turn.reasoning}</div></details>}
                    {turn.content
                      ? <div className="ai-msg-content"><RichText text={turn.content} /></div>
                      : <p className="ai-thinking"><span className="ai-dot-pulse" />正在结合软考考点思考中…</p>}
                    {turn.content && !streaming && <div className="ai-msg-tools">
                      <button type="button" className="link-btn" onClick={() => copyText(turn.content)}>复制回复</button>
                    </div>}
                  </>
                ) : (
                  <div className="ai-msg-content">{turn.content}</div>
                )}
              </article>
            ))}

            {error && <div className="ai-error-box" role="alert">
              <strong>请求未完成</strong>
              <p>{error}</p>
              <div className="btn-row">
                <button type="button" className="btn btn-primary btn-sm" onClick={regenerate}>重试</button>
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setShowSettings(true)}>检查 API 配置</button>
              </div>
            </div>}

            {!streaming && !error && visibleTurns.length > 0 && request.quickPrompts?.length > 0 && (
              <div className="ai-quick-prompts">
                <span>继续追问：</span>
                <div className="chip-group wrap">
                  {request.quickPrompts.map((q) => <button key={q} type="button" onClick={() => sendFollowUp(q)}>{q}</button>)}
                </div>
              </div>
            )}
          </div>

          <footer className="ai-drawer-foot">
            <form className="ai-input-row" onSubmit={(e) => { e.preventDefault(); sendFollowUp(); }}>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="针对本题或点评继续追问（Enter 发送）…"
                disabled={streaming}
              />
              {streaming
                ? <button type="button" className="btn btn-ghost btn-sm" onClick={stop}>停止</button>
                : <button type="submit" className="btn btn-primary btn-sm" disabled={!input.trim()}>发送</button>}
            </form>
            {!streaming && visibleTurns.length > 0 && (
              <div className="ai-foot-meta">
                <span>结果由你配置的外部模型生成，请结合官方教材与真题判断</span>
                <button type="button" className="link-btn" onClick={regenerate}>重新生成</button>
              </div>
            )}
          </footer>
        </>
      )}
    </aside>
  </div>;
}
