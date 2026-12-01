// 静态数据加载：同一份数据只请求一次，失败后允许重试。
const cache = new Map();

export async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} (${response.status})`);
  return response.json();
}

function loadOnce(key, url) {
  if (!cache.has(key)) cache.set(key, fetchJson(url).catch((error) => { cache.delete(key); throw error; }));
  return cache.get(key);
}

export const loadSummary = () => loadOnce("summary", "/data/study-summary.json");
export const loadBankIndex = () => loadOnce("bank-index", "/practice/data/bank-index.json");
export const loadBank = () => loadOnce("bank", "/practice/data/bank.json");
export const loadTopicItems = (topicId) => loadOnce(`topic:${topicId}`, `/data/topics/${encodeURIComponent(topicId)}.json`);
/** 新手讲义；没有讲义的主题返回 null。 */
export const loadLesson = (topicId) => loadOnce(`lesson:${topicId}`, `/data/lessons/${encodeURIComponent(topicId)}.json`).catch(() => null);
export const loadEnglishVocab = () => loadOnce("english-vocab", "/data/english-vocab.json").catch(() => []);
export const loadEssayGuide = () => loadOnce("essay-guide", "/data/essay-guide.json").catch(() => null);
