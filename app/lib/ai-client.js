// 纯前端直连 AI 客户端（BYOK 模式）：配置仅保存在当前浏览器 localStorage，不上传云端。

export const AI_STORAGE_KEY = "ruankao-ai-config-v1";

export const AI_PRESETS = [
  { id: "deepseek", label: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat", hint: "推荐，性价比高，支持浏览器直连" },
  { id: "dashscope", label: "通义千问", baseUrl: "https://dashscope.aliyuncs.com/compatible-mode/v1", model: "qwen-plus", hint: "阿里云百炼 OpenAI 兼容模式" },
  { id: "zhipu", label: "智谱 GLM", baseUrl: "https://open.bigmodel.cn/api/paas/v4", model: "glm-4-plus", hint: "智谱开放平台" },
  { id: "siliconflow", label: "硅基流动", baseUrl: "https://api.siliconflow.cn/v1", model: "Qwen/Qwen2.5-72B-Instruct", hint: "支持多种开源模型，国内直连" },
  { id: "openai", label: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini", hint: "需本机网络可访问 OpenAI" },
  { id: "ollama", label: "本地 Ollama", baseUrl: "http://localhost:11434/v1", model: "qwen2.5:14b", hint: "本地模型，Key 可随便填；跨域需设 OLLAMA_ORIGINS=*" },
  { id: "custom", label: "自定义中转 / 兼容接口", baseUrl: "", model: "", hint: "任意 OpenAI 兼容 API（如 One-API / New-API）" },
];

export const DEFAULT_AI_CONFIG = {
  preset: "deepseek",
  baseUrl: "https://api.deepseek.com/v1",
  apiKey: "",
  model: "deepseek-chat",
  temperature: 0.4,
};

function hasStorage() {
  try {
    return typeof window !== "undefined" && Boolean(window.localStorage);
  } catch {
    return false;
  }
}

export function loadAiConfig() {
  if (!hasStorage()) return { ...DEFAULT_AI_CONFIG };
  try {
    const raw = window.localStorage.getItem(AI_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AI_CONFIG };
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_AI_CONFIG,
      preset: typeof parsed.preset === "string" ? parsed.preset : DEFAULT_AI_CONFIG.preset,
      baseUrl: typeof parsed.baseUrl === "string" ? parsed.baseUrl : DEFAULT_AI_CONFIG.baseUrl,
      apiKey: typeof parsed.apiKey === "string" ? parsed.apiKey : "",
      model: typeof parsed.model === "string" ? parsed.model : DEFAULT_AI_CONFIG.model,
      temperature: Number.isFinite(Number(parsed.temperature)) ? Math.max(0, Math.min(1.5, Number(parsed.temperature))) : DEFAULT_AI_CONFIG.temperature,
    };
  } catch {
    return { ...DEFAULT_AI_CONFIG };
  }
}

export function saveAiConfig(config) {
  const next = {
    ...DEFAULT_AI_CONFIG,
    ...config,
    baseUrl: String(config?.baseUrl || "").trim(),
    apiKey: String(config?.apiKey || "").trim(),
    model: String(config?.model || "").trim(),
    temperature: Number.isFinite(Number(config?.temperature)) ? Math.max(0, Math.min(1.5, Number(config.temperature))) : DEFAULT_AI_CONFIG.temperature,
  };
  if (hasStorage()) {
    window.localStorage.setItem(AI_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent("ruankao-ai-config-change", { detail: next }));
  }
  return next;
}

export function clearAiConfig() {
  if (hasStorage()) {
    window.localStorage.removeItem(AI_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent("ruankao-ai-config-change", { detail: { ...DEFAULT_AI_CONFIG } }));
  }
  return { ...DEFAULT_AI_CONFIG };
}

export function isAiConfigured(config = loadAiConfig()) {
  if (!config) return false;
  const baseUrl = String(config.baseUrl || "").trim();
  const model = String(config.model || "").trim();
  const apiKey = String(config.apiKey || "").trim();
  const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(baseUrl);
  return Boolean(baseUrl && model && (apiKey || isLocal));
}

export function resolveChatEndpoint(baseUrl) {
  const trimmed = String(baseUrl || "").trim().replace(/\/+$/, "");
  if (!trimmed) throw new Error("请先填写 API 地址（Base URL）");
  if (!/^https?:\/\//i.test(trimmed)) throw new Error("API 地址必须以 http:// 或 https:// 开头");
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed;
  return `${trimmed}/chat/completions`;
}

/**
 * 解析 SSE 文本缓冲区，返回已解析出的事件和剩余未完整行。
 */
export function parseSseChunk(buffer) {
  const events = [];
  const normalized = buffer.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const rest = lines.pop() ?? "";
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || !line.startsWith("data:")) continue;
    const payload = line.slice(5).trim();
    if (!payload) continue;
    if (payload === "[DONE]") {
      events.push({ done: true });
      continue;
    }
    try {
      const json = JSON.parse(payload);
      const choice = json?.choices?.[0];
      const delta = choice?.delta || choice?.message || {};
      events.push({
        done: false,
        content: typeof delta.content === "string" ? delta.content : "",
        reasoning: typeof delta.reasoning_content === "string" ? delta.reasoning_content : "",
      });
    } catch {
      // 忽略非标准片段
    }
  }
  return { events, rest };
}

function friendlyFetchError(error, endpoint) {
  if (error?.name === "AbortError") return error;
  const msg = String(error?.message || "");
  if (error instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(msg)) {
    const httpsToHttp = typeof window !== "undefined" && window.location?.protocol === "https:" && endpoint.startsWith("http://") && !/^http:\/\/(localhost|127\.0\.0\.1)/i.test(endpoint);
    if (httpsToHttp) {
      return new Error("当前网站为 HTTPS，浏览器禁止直连非本机 HTTP 接口，请改用 HTTPS 地址。");
    }
    return new Error("连接失败：请检查 API 地址是否正确、网络是否畅通，或该接口是否允许浏览器跨域（CORS）直连。");
  }
  return error instanceof Error ? error : new Error(msg || "请求失败");
}

function friendlyHttpError(status, detail) {
  const shortDetail = detail ? `（${detail.slice(0, 140)}）` : "";
  if (status === 401) return new Error(`API Key 无效或已过期（HTTP 401）${shortDetail}`);
  if (status === 403) return new Error(`没有权限访问该模型或接口（HTTP 403）${shortDetail}`);
  if (status === 404) return new Error(`接口地址或模型名称不存在（HTTP 404），请检查 Base URL 和 Model${shortDetail}`);
  if (status === 429) return new Error(`请求过于频繁或账户余额不足（HTTP 429）${shortDetail}`);
  if (status >= 500) return new Error(`模型服务商暂时异常（HTTP ${status}），请稍后重试${shortDetail}`);
  return new Error(`请求失败（HTTP ${status}）${shortDetail}`);
}

async function extractErrorDetail(response) {
  try {
    const text = await response.text();
    if (!text) return "";
    try {
      const json = JSON.parse(text);
      return json?.error?.message || json?.message || text;
    } catch {
      return text;
    }
  } catch {
    return "";
  }
}

/**
 * 发起 OpenAI 兼容流式对话请求。
 */
export async function streamChat({ config, messages, onDelta, onReasoning, signal, maxTokens }) {
  const activeConfig = config || loadAiConfig();
  if (!isAiConfigured(activeConfig)) {
    throw new Error("尚未完成 AI 接口配置，请先填写 API 地址、API Key 和模型名。");
  }
  const endpoint = resolveChatEndpoint(activeConfig.baseUrl);
  const headers = { "Content-Type": "application/json" };
  if (activeConfig.apiKey) headers.Authorization = `Bearer ${activeConfig.apiKey}`;

  const body = {
    model: activeConfig.model,
    messages,
    stream: true,
    temperature: activeConfig.temperature ?? 0.4,
  };
  if (maxTokens) body.max_tokens = maxTokens;

  let response;
  try {
    response = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify(body), signal });
  } catch (error) {
    throw friendlyFetchError(error, endpoint);
  }

  if (!response.ok) {
    const detail = await extractErrorDetail(response);
    throw friendlyHttpError(response.status, detail);
  }

  const contentType = response.headers.get("content-type") || "";
  // 兜底：部分接口忽略 stream=true 直接返回 JSON
  if (contentType.includes("application/json") || !response.body) {
    const json = await response.json();
    const msg = json?.choices?.[0]?.message || {};
    const reasoning = typeof msg.reasoning_content === "string" ? msg.reasoning_content : "";
    const content = typeof msg.content === "string" ? msg.content : "";
    if (reasoning) onReasoning?.(reasoning);
    if (content) onDelta?.(content);
    return { content, reasoning };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8");
  let buffer = "";
  let fullContent = "";
  let fullReasoning = "";

  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const { events, rest } = parseSseChunk(buffer);
      buffer = rest;
      for (const ev of events) {
        if (ev.done) return { content: fullContent, reasoning: fullReasoning };
        if (ev.reasoning) {
          fullReasoning += ev.reasoning;
          onReasoning?.(ev.reasoning);
        }
        if (ev.content) {
          fullContent += ev.content;
          onDelta?.(ev.content);
        }
      }
    }
    if (buffer.trim()) {
      const { events } = parseSseChunk(`${buffer}\n`);
      for (const ev of events) {
        if (ev.reasoning) { fullReasoning += ev.reasoning; onReasoning?.(ev.reasoning); }
        if (ev.content) { fullContent += ev.content; onDelta?.(ev.content); }
      }
    }
  } finally {
    reader.releaseLock();
  }

  return { content: fullContent, reasoning: fullReasoning };
}

/**
 * 测试接口连通性，返回耗时与简短回复。
 */
export async function testAiConnection(config) {
  const endpoint = resolveChatEndpoint(config?.baseUrl);
  if (!String(config?.model || "").trim()) throw new Error("请填写模型名称（Model）");
  const headers = { "Content-Type": "application/json" };
  if (String(config?.apiKey || "").trim()) headers.Authorization = `Bearer ${String(config.apiKey).trim()}`;
  const startedAt = Date.now();
  let response;
  try {
    response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        model: String(config.model).trim(),
        messages: [{ role: "user", content: "请只回复：连接成功" }],
        max_tokens: 16,
        stream: false,
      }),
    });
  } catch (error) {
    throw friendlyFetchError(error, endpoint);
  }
  if (!response.ok) {
    const detail = await extractErrorDetail(response);
    throw friendlyHttpError(response.status, detail);
  }
  const json = await response.json();
  const reply = json?.choices?.[0]?.message?.content?.trim() || "已收到响应";
  return { ok: true, reply, latencyMs: Date.now() - startedAt };
}
