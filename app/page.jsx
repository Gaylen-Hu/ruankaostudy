"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { addAttempts, clearLocalStudyData, getAll, getRecord, migrateLegacyState, putRecord, removeRecord, stores, toggleQuestionBookmark } from "./study-db";
import { bindUser, checkOwnership, getAuth, isAuthSkipped, setAuth, setAuthSkipped, syncNow } from "./lib/sync.js";
import LoginView from "./views/LoginView.jsx";
import { loadBank, loadBankIndex, loadSummary, loadTopicItems } from "./lib/data.js";
import {
  activityByDay, buildDailyMission, computeAchievements, computeChapterStats, computeTopicStats, dueQuestionIds,
  examWeights, findBlindSpots, findTopic, latestByQuestion, PATH_ORDER, pathProgress, predictScore, rankWeakTopics, streakInfo, xpInfo,
} from "./lib/learning-model.js";
import { planDayNumber } from "./study-plan";
import { quizBuilders } from "./lib/quiz-builders.js";
import QuizRunner from "./components/QuizRunner.jsx";
import { Icon } from "./components/icons.jsx";
import ReaderModal from "./components/ReaderModal.jsx";
import TodayView from "./views/TodayView.jsx";
import MapView from "./views/MapView.jsx";
import TopicStudy from "./views/TopicStudy.jsx";
import PracticeView from "./views/PracticeView.jsx";
import ExamView from "./views/ExamView.jsx";
import MeView from "./views/MeView.jsx";
import Onboarding from "./views/Onboarding.jsx";
import OutputWorkspace from "./output-workspace";
import { FloatingAudioBar, PodcastView } from "./components/PodcastPlayer.jsx";
import { PODCAST_EPISODES } from "./lib/podcasts.js";
import AiTutorPanel from "./components/AiTutorPanel.jsx";

const views = [
  { id: "today", label: "今日", icon: "home" },
  { id: "framework", label: "知识地图", icon: "map" },
  { id: "practice", label: "刷题", icon: "pen" },
  { id: "exam", label: "模考", icon: "clipboard" },
  { id: "output", label: "案例论文", icon: "feather" },
  { id: "podcast", label: "听播客", icon: "headphones" },
  { id: "review", label: "我的", icon: "user" },
];
const validViews = new Set(views.map((item) => item.id));
const nowIso = () => new Date().toISOString();
const QUIZ_KEY = "quiz-session-v2";

function readRoute() {
  const params = new URLSearchParams(window.location.search);
  const view = validViews.has(params.get("view")) ? params.get("view") : "today";
  return { view, chapter: Number(params.get("chapter")) || null, topic: params.get("topic") || "", tab: params.get("tab") || "" };
}

function writeRoute(next, replace = false) {
  const params = new URLSearchParams({ view: next.view || "today" });
  if (next.chapter) params.set("chapter", String(next.chapter));
  if (next.topic) params.set("topic", next.topic);
  if (next.tab) params.set("tab", next.tab);
  window.history[replace ? "replaceState" : "pushState"]({}, "", `?${params}`);
  window.dispatchEvent(new PopStateEvent("popstate"));
}

export default function Home() {
  const [route, setRoute] = useState(() => readRoute());
  const [summary, setSummary] = useState(null);
  const [bankIndex, setBankIndex] = useState(null);
  const [bank, setBank] = useState(null);
  const [attempts, setAttempts] = useState([]);
  const [contentState, setContentState] = useState([]);
  const [bookmarks, setBookmarks] = useState([]);
  const [profile, setProfile] = useState(undefined);
  const [savedQuiz, setSavedQuiz] = useState(null);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [readerItem, setReaderItem] = useState(null);
  const [aiRequest, setAiRequest] = useState(null);
  const [notice, setNotice] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState(false);
  const [realOnly, setRealOnly] = useState(false);
  const [audioManifest, setAudioManifest] = useState({});
  const [currentEp, setCurrentEp] = useState(null);
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [auth, setAuthState] = useState(() => getAuth());
  const [showLogin, setShowLogin] = useState(() => !getAuth() && !isAuthSkipped());
  const [syncStatus, setSyncStatus] = useState({ state: getAuth() ? "pending" : "local", lastSyncAt: null, message: "" });
  const noticeTimer = useRef(null);

  const refresh = async () => {
    const [nextAttempts, nextContent, nextBookmarks] = await Promise.all([getAll(stores.attempts), getAll(stores.contentState), getAll(stores.questionBookmarks)]);
    setAttempts(nextAttempts); setContentState(nextContent); setBookmarks(nextBookmarks);
  };
  const reloadLocal = async () => {
    await refresh();
    const [savedProfile, quiz] = await Promise.all([getRecord(stores.meta, "study-profile"), getRecord(stores.meta, QUIZ_KEY)]);
    setProfile(savedProfile?.value || null);
    setSavedQuiz(quiz?.value || null);
  };

  // ---------- 同步 ----------
  const syncingRef = useRef(false);
  const runSync = async ({ quiet = true } = {}) => {
    if (!getAuth() || syncingRef.current) return;
    syncingRef.current = true;
    setSyncStatus((s) => ({ ...s, state: "syncing" }));
    try {
      const result = await syncNow();
      if (result.pulled) await reloadLocal();
      setSyncStatus({ state: "ok", lastSyncAt: result.lastSyncAt, message: "" });
      if (!quiet) showNotice(`同步完成：上传 ${result.pushed} 条，下载 ${result.pulled} 条`, "success");
    } catch (error) {
      if (error.status === 401) { setAuth(null); setAuthState(null); setSyncStatus({ state: "error", message: "登录已过期，请重新登录" }); showNotice("登录已过期，请重新登录。记录仍保存在本机。", "error"); }
      else if (error.status === 409) { await bindUser(getAuth().user.id); syncingRef.current = false; return runSync({ quiet }); }
      else setSyncStatus((s) => ({ ...s, state: error.offline ? "offline" : "error", message: error.message }));
      if (!quiet && error.status !== 401) showNotice(error.message, "error");
    } finally { syncingRef.current = false; }
  };

  const handleLoggedIn = async (result) => {
    const ownership = await checkOwnership(result.user.id);
    if (ownership === "conflict" && !window.confirm(`本机保存着另一个账号的学习记录。\n切换到「${result.user.nickname}」会清空本机记录（服务器上的数据不受影响），确定继续吗？`)) return;
    setAuth(result); setAuthState(result); setAuthSkipped(false);
    if (ownership === "conflict") await clearLocalStudyData();
    if (ownership !== "same") await bindUser(result.user.id);
    showNotice(`欢迎，${result.user.nickname}！正在同步学习记录…`, "success");
    await runSync();
    await reloadLocal();
    setShowLogin(false);
  };
  const logout = async (clearLocal = false) => {
    if (clearLocal && !window.confirm("确定退出并清空本机学习记录吗？已同步到服务器的数据不受影响。")) return;
    if (!clearLocal) await runSync().catch(() => {});
    setAuth(null); setAuthState(null);
    if (clearLocal) { await clearLocalStudyData(); await reloadLocal(); }
    setSyncStatus({ state: "local", lastSyncAt: null, message: "" });
    setShowLogin(true);
  };

  useEffect(() => {
    if (!auth) return undefined;
    const onOnline = () => runSync();
    const onHide = () => { if (document.visibilityState === "hidden") runSync(); };
    window.addEventListener("online", onOnline);
    document.addEventListener("visibilitychange", onHide);
    const timer = window.setInterval(() => runSync(), 5 * 60 * 1000);
    return () => { window.removeEventListener("online", onOnline); document.removeEventListener("visibilitychange", onHide); window.clearInterval(timer); };
  }, [auth?.token]);
  // 学习记录有变化时，20 秒后自动同步（合并频繁写入）
  useEffect(() => {
    if (!auth || profile === undefined) return undefined;
    const timer = window.setTimeout(() => runSync(), 20000);
    return () => window.clearTimeout(timer);
  }, [attempts.length, contentState, bookmarks.length, profile]);

  useEffect(() => {
    const onRoute = () => { setRoute(readRoute()); window.scrollTo({ top: 0, behavior: "auto" }); };
    window.addEventListener("popstate", onRoute);
    return () => window.removeEventListener("popstate", onRoute);
  }, []);

  const loadApp = async () => {
    setLoadError("");
    const results = await Promise.allSettled([
      loadSummary().then(setSummary),
      loadBankIndex().then(setBankIndex),
      migrateLegacyState().then(async () => {
        await reloadLocal();
        if (getAuth()) await runSync();
      }),
    ]);
    if (results[2].status === "rejected") setProfile(null);
    const failures = results.filter((item) => item.status === "rejected");
    if (failures.length) setLoadError(failures.map((item) => item.reason?.message || String(item.reason)).join("；"));
    // 后台预取完整题库与播客音频清单
    loadBank().then(setBank).catch(() => {});
    fetch("/audio/manifest.json").then((r) => r.ok ? r.json() : {}).then((d) => setAudioManifest(d.available || {})).catch(() => {});
  };
  useEffect(() => { loadApp(); }, []);

  const showNotice = (message, tone = "info") => {
    window.clearTimeout(noticeTimer.current);
    setNotice({ message, tone });
    noticeTimer.current = window.setTimeout(() => setNotice(null), tone === "error" ? 6000 : 2600);
  };

  // ---------- 派生的学习画像 ----------
  const hiddenIds = useMemo(() => new Set(contentState.filter((item) => item.kind === "hidden-question").map((item) => item.targetId)), [contentState]);
  const choices = useMemo(() => (bank?.choices || (bankIndex?.choices || []).map((item) => ({ ...item, sourceType: String(item.id).startsWith("real-") ? "real" : "mock" }))).filter((q) => !hiddenIds.has(q.id)), [bank, bankIndex, hiddenIds]);
  const bankById = useMemo(() => new Map((bank?.choices || []).map((q) => [q.id, q])), [bank]);
  const availableIds = useMemo(() => new Set(choices.map((q) => q.id)), [choices]);
  const weights = useMemo(() => examWeights(choices), [choices]);
  const topicStats = useMemo(() => computeTopicStats({ choices, attempts, contentState }), [choices, attempts, contentState]);
  const chapterStats = useMemo(() => computeChapterStats(topicStats, weights), [topicStats, weights]);
  const days = useMemo(() => activityByDay(attempts, contentState), [attempts, contentState]);
  const streak = useMemo(() => streakInfo(days), [days]);
  const xp = useMemo(() => xpInfo({ attempts, contentState }), [attempts, contentState]);
  const prediction = useMemo(() => predictScore(chapterStats), [chapterStats]);
  const weakTopics = useMemo(() => rankWeakTopics(topicStats, { limit: 8 }), [topicStats]);
  const blindSpots = useMemo(() => findBlindSpots(topicStats, { limit: 6 }), [topicStats]);
  const achievements = useMemo(() => computeAchievements({ attempts, contentState, streak, chapterStats }), [attempts, contentState, streak, chapterStats]);
  const latest = useMemo(() => latestByQuestion(attempts), [attempts]);
  const dueCount = useMemo(() => dueQuestionIds(attempts, contentState, new Date(), availableIds).size, [attempts, contentState, availableIds]);
  const wrongCount = useMemo(() => [...latest.entries()].filter(([id, a]) => !a.correct && availableIds.has(id)).length, [latest, availableIds]);
  const uncertainIds = useMemo(() => new Set(contentState.filter((item) => item.kind === "uncertain-question").map((item) => item.targetId)), [contentState]);
  const bookmarkIds = useMemo(() => new Set(bookmarks.map((item) => item.questionId)), [bookmarks]);
  const reasonsById = useMemo(() => new Map(contentState.filter((item) => item.kind === "error-reason").map((item) => [item.targetId, item.reason])), [contentState]);
  const plan = summary?.learningPlan;
  const currentPlanDay = profile ? planDayNumber(profile, plan?.totalDays || 60) : 1;
  const planTopicIds = PATH_ORDER;
  const path = useMemo(() => pathProgress(topicStats), [topicStats]);
  const mission = useMemo(() => profile ? buildDailyMission({ profile, planTopicIds, attempts, contentState, topicStats, availableIds }) : null, [profile, planTopicIds, attempts, contentState, topicStats, availableIds]);

  // ---------- 行为 ----------
  const navigate = (next) => writeRoute(next);
  const openTopic = (topicId) => { const topic = findTopic(topicId); if (topic) writeRoute({ view: "framework", chapter: topic.chapterId, topic: topic.id }); };
  const saveProfile = async (value) => { await putRecord(stores.meta, { key: "study-profile", value, updatedAt: nowIso() }); setProfile(value); };

  const persistQuiz = (session) => {
    if (session.result) return;
    putRecord(stores.meta, { key: QUIZ_KEY, value: session }).catch(() => {});
  };
  const clearQuiz = async () => { await removeRecord(stores.meta, QUIZ_KEY).catch(() => {}); setSavedQuiz(null); };

  const ensureBank = async () => {
    if (bank) return bank;
    setBusy(true);
    try { const loaded = await loadBank(); setBank(loaded); return loaded; }
    finally { setBusy(false); }
  };

  const launch = async (name, ...args) => {
    try {
      const fullBank = await ensureBank();
      const activePool = fullBank.choices.filter((q) => !hiddenIds.has(q.id));
      const pool = realOnly && !["paper", "retry", "wrong", "review", "uncertain", "bookmarks"].includes(name)
        ? activePool.filter((q) => q.sourceType === "real")
        : activePool;
      const ctx = { choices: pool, attempts, contentState, topicStats, bookmarks, weights };
      const spec = quizBuilders[name](ctx, ...args);
      if (!spec?.questionIds?.length) { showNotice(spec?.empty || "暂时没有可做的题目"); return; }
      const { empty, ...rest } = spec;
      const session = { id: `quiz-${Date.now()}`, index: 0, answers: {}, startedAt: nowIso(), elapsedSec: 0, combo: 0, bestCombo: 0, xp: 0, ...rest };
      setActiveQuiz(session);
      persistQuiz(session);
      setSavedQuiz(session);
    } catch (error) { showNotice(`题库加载失败：${error.message}`, "error"); }
  };

  const resumeQuiz = async () => {
    if (!savedQuiz) return;
    try { await ensureBank(); setActiveQuiz(savedQuiz); }
    catch (error) { showNotice(`题库加载失败：${error.message}`, "error"); }
  };

  const recordAttempts = async (records) => { await addAttempts(records); await refresh(); };

  const finishQuiz = async (session) => {
    await clearQuiz();
    if (session.kind === "exam") {
      const kind = session.tag === "diagnostic" ? "diagnostic-result" : "exam-result";
      await putRecord(stores.contentState, {
        id: `${kind}:${session.id}`, kind, targetId: session.id, title: session.title, term: session.term || "",
        score: session.result.score, correct: session.result.correct, total: session.result.total,
        durationSec: session.result.durationSec, byTopic: session.result.byTopic.map(({ topicId, total, correct }) => ({ topicId, total, correct })),
        updatedAt: nowIso(),
      });
      await refresh();
    }
  };

  const closeQuiz = async () => {
    const wasFinished = Boolean(activeQuiz?.result);
    setActiveQuiz(null);
    if (wasFinished) await clearQuiz();
    else { const saved = await getRecord(stores.meta, QUIZ_KEY); setSavedQuiz(saved?.value || null); }
  };

  const toggleBookmark = async (questionId) => { const on = await toggleQuestionBookmark(questionId); await refresh(); showNotice(on ? "已收藏，可在“刷题 › 收藏题”中复习" : "已取消收藏"); };
  const toggleUncertain = async (questionId, force) => {
    const id = `uncertain:${questionId}`;
    const exists = uncertainIds.has(questionId);
    const target = force === undefined ? !exists : force;
    if (target && !exists) await putRecord(stores.contentState, { id, kind: "uncertain-question", targetId: questionId, updatedAt: nowIso() });
    if (!target && exists) await removeRecord(stores.contentState, id);
    await refresh();
  };
  const toggleHidden = async (questionId) => {
    const id = `hidden-question:${questionId}`;
    const exists = hiddenIds.has(questionId);
    if (exists) await removeRecord(stores.contentState, id);
    else await putRecord(stores.contentState, { id, kind: "hidden-question", targetId: questionId, updatedAt: nowIso() });
    await refresh();
    showNotice(exists ? "已恢复此题" : "已屏蔽此题，之后不会再推给你");
  };
  const saveReason = async (question, reason) => {
    await putRecord(stores.contentState, { id: `error-reason:${question.id}`, kind: "error-reason", targetId: question.id, topicId: question.topicId, chapterId: question.chapterId, reason, updatedAt: nowIso() });
    await refresh();
  };
  const markTopicComplete = async (topic) => {
    await putRecord(stores.contentState, { id: `topic-complete:${topic.id}`, kind: "topic-complete", targetId: topic.id, topicId: topic.id, chapterId: topic.chapterId, updatedAt: nowIso() });
    await refresh();
    showNotice(`🎉 已学完「${topic.name}」，+30 经验值`, "success");
  };
  const openReader = async (item) => {
    if (item.content) { setReaderItem(item); return; }
    try { const items = await loadTopicItems(item.topicId); const full = items.find((entry) => entry.id === item.targetId); if (full) setReaderItem(full); else showNotice("这条资料暂时无法打开"); }
    catch (error) { showNotice(`资料加载失败：${error.message}`, "error"); }
  };

  const openAiTutor = (payload) => {
    setAiRequest({ ...payload, id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}` });
  };

  const app = {
    route, summary, choices, bank, attempts, contentState, bookmarks, profile, topicStats, chapterStats, weights, streak, xp, days,
    prediction, weakTopics, blindSpots, achievements, latest, dueCount, wrongCount, uncertainIds, bookmarkIds, mission, plan,
    currentPlanDay, savedQuiz, busy, navigate, openTopic, launch, resumeQuiz, discardQuiz: clearQuiz, refresh, saveProfile, showNotice, openReader, markTopicComplete, openAiTutor,
    auth, syncStatus, runSync, logout, openLogin: () => setShowLogin(true), path, realOnly, setRealOnly,
  };

  if (showLogin && profile !== undefined) return <>
    <LoginView onSuccess={handleLoggedIn} onSkip={!auth ? () => { setAuthSkipped(true); setShowLogin(false); } : null} onCancel={auth || isAuthSkipped() ? () => setShowLogin(false) : null} />
    {notice && <div className={`toast toast-${notice.tone}`} role="status">{notice.message}</div>}
  </>;

  if (activeQuiz && bank) return <>
    <QuizRunner key={activeQuiz.id} session={activeQuiz} bankById={bankById} onPersist={persistQuiz} onRecord={recordAttempts} onFinish={finishQuiz}
      onClose={closeQuiz} onOpenTopic={async (topicId) => { await closeQuiz(); openTopic(topicId); }} onRetry={async (questionIds) => { await closeQuiz(); launch("retry", questionIds); }}
      bookmarkIds={bookmarkIds} uncertainIds={uncertainIds} hiddenIds={hiddenIds} onToggleBookmark={toggleBookmark} onToggleUncertain={toggleUncertain} onToggleHidden={toggleHidden} onSaveReason={saveReason} reasonsById={reasonsById} onAskAi={openAiTutor} />
    {aiRequest && <AiTutorPanel request={aiRequest} onClose={() => setAiRequest(null)} showNotice={showNotice} />}
    {notice && <div className={`toast toast-${notice.tone}`} role="status">{notice.message}</div>}
  </>;

  const onboarding = route.view === "today" && profile === null;

  return <div className="app-shell">
    <aside className="side-rail">
      <button className="brand" type="button" onClick={() => navigate({ view: "today" })}><span className="brand-mark">架</span><span><strong>架构师研习所</strong><small>系统架构设计师备考</small></span></button>
      <nav className="side-nav" aria-label="主导航">{views.map((item) => <button key={item.id} type="button" className={route.view === item.id ? "active" : ""} onClick={() => navigate({ view: item.id })}><Icon name={item.icon} /><span>{item.label}</span>{item.id === "practice" && dueCount > 0 && <em className="nav-badge">{dueCount > 99 ? "99+" : dueCount}</em>}</button>)}</nav>
      {profile && <div className="side-profile">
        <div className="side-level"><span>Lv.{xp.level}</span><strong>{xp.name}</strong></div>
        <div className="side-xp"><i style={{ width: `${xp.progress * 100}%` }} /></div>
        <small>{xp.next ? `再得 ${xp.next.xp - xp.xp} 经验升级为「${xp.next.name}」` : "已达最高等级"}</small>
        <div className="side-streak">🔥 连续 {streak.current} 天{!streak.activeToday && streak.current > 0 ? " · 今天还没学" : ""}</div>
      </div>}
      <SyncBadge auth={auth} status={syncStatus} onSync={() => runSync({ quiet: false })} onLogin={() => setShowLogin(true)} onAccount={() => navigate({ view: "review", tab: "settings" })} />
    </aside>

    <main className="workspace">
      {loadError && <div className="load-error" role="alert">部分数据加载失败：{loadError} <button type="button" onClick={loadApp}>重试</button></div>}
      {profile === undefined || (!summary && !loadError)
        ? <div className="loading-screen"><span className="spinner" /><p>正在载入你的学习空间…</p></div>
        : onboarding ? <Onboarding app={app} />
        : <>
          {route.view === "today" && <TodayView app={app} />}
          {route.view === "framework" && (route.topic ? <TopicStudy key={route.topic} app={app} topicId={route.topic} /> : <MapView app={app} />)}
          {route.view === "practice" && <PracticeView app={app} />}
          {route.view === "exam" && <ExamView app={app} />}
          {route.view === "output" && <OutputWorkspace app={app} />}
          {route.view === "podcast" && <PodcastView app={app} audioManifest={audioManifest} currentEp={currentEp} playing={audioPlaying} onPlay={(ep) => { setCurrentEp(ep); setAudioPlaying(true); }} onPause={() => setAudioPlaying(false)} />}
          {route.view === "review" && <MeView app={app} />}
        </>}
      <footer className="site-footer"><p>{auth ? "已开启账号云端同步（离线先存本机，联网自动同步）。可在「我的 › 设置与数据」手动备份。" : "未登录状态：学习记录仅保存在当前浏览器。登录账号即可云端同步，或到「我的 › 设置与数据」导出备份。"}</p></footer>
    </main>

    <nav className="mobile-nav" aria-label="移动端导航">{views.map((item) => <button key={item.id} type="button" className={route.view === item.id ? "active" : ""} onClick={() => navigate({ view: item.id })}><Icon name={item.icon} /><span>{item.label}</span></button>)}</nav>
    {busy && <div className="busy-overlay"><span className="spinner" /><p>正在加载题库…</p></div>}
    <FloatingAudioBar ep={currentEp} src={currentEp ? audioManifest[currentEp.id] : ""} playing={audioPlaying} onPlayState={setAudioPlaying} onNext={() => {
      const ready = PODCAST_EPISODES.filter((e) => audioManifest[e.id]);
      const idx = ready.findIndex((e) => e.id === currentEp?.id);
      if (idx >= 0 && idx + 1 < ready.length) { setCurrentEp(ready[idx + 1]); setAudioPlaying(true); }
    }} onClose={() => { setAudioPlaying(false); setCurrentEp(null); }} />
    {readerItem && <ReaderModal item={readerItem} contentState={contentState} refresh={refresh} close={() => setReaderItem(null)} showNotice={showNotice} />}
    {aiRequest && <AiTutorPanel request={aiRequest} onClose={() => setAiRequest(null)} showNotice={showNotice} />}
    {notice && <div className={`toast toast-${notice.tone}`} role="status">{notice.message}</div>}
  </div>;
}

const timeAgo = (value) => {
  if (!value) return "";
  const sec = Math.round((Date.now() - new Date(value).getTime()) / 1000);
  return sec < 60 ? "刚刚" : sec < 3600 ? `${Math.floor(sec / 60)} 分钟前` : sec < 86400 ? `${Math.floor(sec / 3600)} 小时前` : new Date(value).toLocaleDateString("zh-CN");
};

function SyncBadge({ auth, status, onSync, onLogin, onAccount }) {
  if (!auth) return <button type="button" className="sync-badge local" onClick={onLogin}><i />仅保存在本机 · <b>登录同步</b></button>;
  const text = { syncing: "同步中…", ok: `已同步 · ${timeAgo(status.lastSyncAt)}`, offline: "离线 · 已存本机，联网后自动同步", error: status.message || "同步失败", pending: "等待同步" }[status.state] || "";
  return <div className={`sync-badge ${status.state}`}>
    <button type="button" className="sync-user" onClick={onAccount}><span>{(auth.user.nickname || auth.user.username).slice(0, 1)}</span><strong>{auth.user.nickname || auth.user.username}</strong></button>
    <button type="button" className="sync-state" onClick={onSync} title="立即同步"><i />{text}</button>
  </div>;
}
