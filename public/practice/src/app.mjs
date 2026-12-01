import {
  buildPracticeSet,
  buildDiagnosisExport,
  buildStudyPlan,
  defaultDailyCount,
  emptyFilters,
  formatQuestionForDisplay,
  formatPercent,
  gradeAnswer,
  latestAttemptByQuestion,
  memoryCardsByQuestion,
  questionSourceLabel,
  summarizeMemory,
  summarizeModules,
  summarizeProgressPayload,
  summarizeAttempts,
  uniqueSorted,
} from "./core.mjs";
import {
  addAttempt,
  completeExamSession,
  clearProgressData,
  exportProgress,
  getBookmarks,
  getAttempts,
  getDrafts,
  getPracticeSession,
  getUncertainQuestions,
  importProgress,
  saveDraft,
  savePracticeSession,
  toggleBookmark,
  toggleUncertainQuestion,
} from "./db.mjs";

const state = {
  bank: null,
  attempts: [],
  bookmarks: [],
  filteredQuestions: [],
  currentIndex: 0,
  selectedAnswer: "",
  submitted: false,
  retryQuestionId: "",
  mode: "continue",
  dailyCount: defaultDailyCount,
  queuePage: 0,
  queuePageSize: 75,
  questionStartedAt: Date.now(),
  currentView: "practice",
  filters: { ...emptyFilters },
  pendingProgress: null,
  limit: 0,
  session: null,
  drafts: new Map(),
  uncertain: [],
  draftQueue: Promise.resolve(),
  confirmSelection: false,
  examAnswers: {},
  sessionQueue: Promise.resolve(),
  finishingSession: false,
};

const $ = (id) => document.getElementById(id);
let noticeTimer = null;
const viewTitles = {
  practice: "选择题训练",
  wrong: "错题复习",
  stats: "学习统计",
  cases: "案例分析",
  essays: "论文训练",
  data: "数据管理",
};

async function init() {
  try {
    const response = await fetch("./data/bank.json");
    if (!response.ok) throw new Error(`题库文件返回 ${response.status}`);
    state.bank = await response.json();
    try { state.confirmSelection = localStorage.getItem("ruankao-confirm-selection") === "true"; } catch {}
    $("confirmSelection").checked = state.confirmSelection;
    state.attempts = await getAttempts();
    state.bookmarks = await getBookmarks();
    state.drafts = new Map((await getDrafts()).map((item) => [`${item.draftKind}:${item.targetId}`, item]));
    state.uncertain = await getUncertainQuestions();
    const params = new URLSearchParams(window.location.search);
    const requestedMode = params.get("mode");
    if (["special", "continue", "review", "wrong", "favorite", "exam"].includes(requestedMode)) state.mode = requestedMode;
    state.filters.chapter = params.get("chapter") || "all";
    state.filters.topic = params.get("topic") || "all";
    state.limit = Math.max(0, Math.min(75, Number(params.get("limit") || 0)));
    if (state.limit && state.mode === "special") state.filters.status = "unanswered";
    initFilters();
    syncFilterControls();
    applyFilters();
    const savedSession = await getPracticeSession();
    if (savedSession?.status === "active" && (!params.has("mode") || (savedSession.mode === state.mode && String(savedSession.chapter || "all") === state.filters.chapter && String(savedSession.topic || "all") === state.filters.topic))) {
      const byId = new Map(state.bank.choices.map((item) => [item.id, item]));
      const restored = savedSession.questionIds.map((id) => byId.get(id)).filter(Boolean);
      if (restored.length) {
        state.filteredQuestions = restored;
        state.currentIndex = Math.min(Number(savedSession.currentIndex || 0), restored.length - 1);
        state.selectedAnswer = savedSession.selectedAnswer || "";
        state.submitted = Boolean(savedSession.submitted);
        state.queuePage = Math.floor(state.currentIndex / state.queuePageSize);
        state.session = savedSession;
        state.limit = savedSession.limit || 0;
        state.examAnswers = savedSession.examAnswers || {};
      }
    }
    const requestedView = params.get("view");
    if (!state.session && (!requestedView || requestedView === "practice")) await startSession();
    bindEvents();
    renderAll();
    if (requestedView && viewTitles[requestedView]) switchView(requestedView);
  } catch (error) {
    const notice = $("notice");
    notice.className = "notice error";
    notice.textContent = `题库加载失败：${error.message} `;
    const retry = document.createElement("button");
    retry.type = "button"; retry.textContent = "重试加载";
    retry.addEventListener("click", () => window.location.reload());
    notice.append(retry);
    notice.hidden = false;
  }
}

function bindEvents() {
  document.querySelectorAll(".nav-button[data-view]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.id === "practiceNav" && state.mode === "exam") runMode("continue");
      else switchView(button.dataset.view);
    });
  });
  $("examNav").addEventListener("click", () => runMode("exam"));
  document.querySelectorAll(".type-button").forEach((button) => {
    button.addEventListener("click", () => switchView(button.dataset.typeView));
  });
  $("applyFilters").addEventListener("click", () => {
    if (state.finishingSession) return;
    readFilters();
    applyFilters();
    startSession().catch((error) => showNotice(`会话保存失败：${error.message}`, "error"));
    renderPractice();
  });
  $("dailyCount").addEventListener("change", () => {
    if (state.finishingSession) return;
    readFilters();
    if (state.mode === "review") {
      applyFilters();
      renderOverview();
      startSession().catch((error) => showNotice(`会话保存失败：${error.message}`, "error"));
      renderPractice();
    }
  });
  document.querySelectorAll(".mode-button").forEach((button) => {
    button.addEventListener("click", () => runMode(button.dataset.mode));
  });
  $("keywordFilter").addEventListener("keydown", (event) => {
    if (event.key === "Enter") {
      if (state.finishingSession) return;
      readFilters();
      applyFilters();
      startSession().catch((error) => showNotice(`会话保存失败：${error.message}`, "error"));
      renderPractice();
    }
  });
  $("prevQuestion").addEventListener("click", prevQuestion);
  $("nextQuestion").addEventListener("click", nextQuestion);
  $("confirmSelection").addEventListener("change", (event) => { state.confirmSelection = event.target.checked; try { localStorage.setItem("ruankao-confirm-selection", String(state.confirmSelection)); } catch {} renderPractice(); });
  $("submitSelected").addEventListener("click", () => submitCurrentAnswer(state.selectedAnswer));
  $("finishExam").addEventListener("click", finishSession);
  $("reportBack").addEventListener("click", () => { $("practiceReport").hidden = true; $("practiceLayout").hidden = false; renderPractice(); });
  $("reportHome").addEventListener("click", () => { window.location.href = "/?view=today"; });
  $("toggleFavorite").addEventListener("click", toggleCurrentFavorite);
  $("queuePrevPage").addEventListener("click", () => changeQueuePage(-1));
  $("queueNextPage").addEventListener("click", () => changeQueuePage(1));
  $("exportDiagnosis").addEventListener("click", downloadDiagnosis);
  $("importProgressTop").addEventListener("click", chooseProgressFile);
  $("exportProgressTop").addEventListener("click", downloadProgress);
  $("exportProgress").addEventListener("click", downloadProgress);
  $("selectProgressFile").addEventListener("click", chooseProgressFile);
  $("applyProgressImport").addEventListener("click", applyPendingProgress);
  $("importProgress").addEventListener("change", importProgressFile);
  $("clearProgress").addEventListener("click", clearProgress);
  for (const viewId of ["caseList", "essayList"]) {
    $(viewId).addEventListener("input", (event) => {
      const field = event.target.closest(".answer-draft");
      if (!field) return;
      const key = `${field.dataset.kind}:${field.dataset.id}`;
      const content = field.value;
      const label = (field.closest(".case-answer") || field.closest(".item-card")).querySelector(".draft-status");
      label.textContent = "正在保存…";
      state.draftQueue = state.draftQueue.catch(() => {}).then(() => saveDraft(field.dataset.kind, field.dataset.id, content)).then((record) => { state.drafts.set(key, record); if (field.value === record.content) label.textContent = "已保存"; }).catch((error) => { label.textContent = `保存失败：${error.message}`; });
    });
  }
}

function initFilters() {
  fillSelect($("sourceFilter"), [
    ["all", "全部来源"],
    ["real", "真题"],
    ["mock", "模拟题"],
  ]);
  fillSelect($("termFilter"), [["all", "全部年份/卷"], ...uniqueSorted(state.bank.choices, "term").map((x) => [x, x])]);
  fillSelect($("moduleFilter"), [["all", "全部模块"], ...uniqueSorted(state.bank.choices, "module").map((x) => [x, moduleLabel(x)])]);
}

function fillSelect(select, rows) {
  select.innerHTML = rows.map(([value, label]) => `<option value="${escapeHtml(value)}">${escapeHtml(label)}</option>`).join("");
}

function readFilters() {
  state.dailyCount = Math.max(5, Math.min(75, Number($("dailyCount").value || defaultDailyCount)));
  state.filters = {
    sourceType: $("sourceFilter").value,
    term: $("termFilter").value,
    module: $("moduleFilter").value,
    chapter: state.filters.chapter || "all",
    topic: state.filters.topic || "all",
    status: $("statusFilter").value,
    keyword: $("keywordFilter").value,
  };
}

function applyFilters() {
  $("practiceReport").hidden = true;
  $("practiceLayout").hidden = false;
  state.filteredQuestions = buildPracticeSet(state.bank.choices, state.attempts, {
    mode: state.mode,
    filters: state.filters,
    dailyCount: state.dailyCount,
    bookmarkedIds: state.bookmarks.map((item) => item.questionId),
    uncertainIds: state.uncertain.map((item) => item.targetId),
  });
  if (state.limit) state.filteredQuestions = state.filteredQuestions.slice(0, state.limit);
  state.currentIndex = 0;
  state.selectedAnswer = "";
  state.submitted = false;
  state.examAnswers = {};
  state.retryQuestionId = "";
  state.queuePage = 0;
  state.questionStartedAt = Date.now();
}

function renderAll() {
  $("bankCount").textContent = `${state.bank.choices.length} 选择题`;
  $("attemptCount").textContent = `${state.attempts.length}`;
  renderModeCounts();
  renderChapterBoard();
  renderOverview();
  renderPractice();
  renderStats();
  renderWrong();
  renderCases();
  renderEssays();
}

function renderOverview() {
  $("studyPlanList").innerHTML = buildStudyPlan({ dailyCount: state.dailyCount }).map((item) => `
    <div class="plan-step">
      <strong>${escapeHtml(item.title)}</strong>
      <span>${escapeHtml(item.detail)}</span>
    </div>
  `).join("");
  const realTerms = state.bank.manifest.scope.real_terms || [];
  const mockTerms = state.bank.manifest.scope.mock_terms || [];
  const realCount = state.bank.manifest.counts.choice_real || state.bank.choices.filter((item) => item.sourceType === "real").length;
  const mockCount = state.bank.manifest.counts.choice_mock || state.bank.choices.filter((item) => item.sourceType === "mock").length;
  const excludedVisualCount = state.bank.manifest.quality?.excludedMissingVisual || 0;
  const realRange = realTerms.length ? `${realTerms[0]} 至 ${realTerms.at(-1)}，共 ${realTerms.length} 个批次` : "暂无真题";
  $("sourceSummary").textContent = `${state.bank.choices.length} 道选择题，${state.bank.cases.length} 道案例，${state.bank.essays.length} 道论文`;
  $("sourceDetail").textContent = `真题 ${realCount} 道：${realRange}；模拟 ${mockCount} 道：${mockTerms.length} 套。${excludedVisualCount ? `已自动过滤 ${excludedVisualCount} 道缺少配图、无法独立作答的题。` : ""}每题下方显示年份、题号、模块和来源文件。`;
}

async function startSession() {
  state.session = {
    status: "active", mode: state.mode,
    chapter: state.filters.chapter, topic: state.filters.topic, limit: state.limit,
    questionIds: state.filteredQuestions.map((item) => item.id),
    currentIndex: state.currentIndex, selectedAnswer: state.selectedAnswer,
    submitted: state.submitted, examAnswers: state.examAnswers, startedAt: new Date().toISOString(),
  };
  const snapshot = state.session;
  state.sessionQueue = state.sessionQueue.catch(() => {}).then(() => savePracticeSession(snapshot));
  await state.sessionQueue;
}

function persistSession() {
  if (!state.session || state.session.status !== "active") return;
  state.session = { ...state.session, currentIndex: state.currentIndex, selectedAnswer: state.selectedAnswer, submitted: state.submitted, examAnswers: state.examAnswers };
  const snapshot = state.session;
  state.sessionQueue = state.sessionQueue.catch(() => {}).then(() => savePracticeSession(snapshot));
  state.sessionQueue.catch((error) => showNotice(`会话保存失败：${error.message}`, "error"));
}

function renderModeCounts() {
  const memory = summarizeMemory(state.bank.choices, state.attempts);
  const terms = uniqueSorted(state.bank.choices.filter((item) => item.sourceType === "real"), "term");
  $("continueModeCount").textContent = `${memory.new} 未做`;
  const activeIds = new Set(state.bank.choices.map((item) => item.id));
  $("reviewModeCount").textContent = `${memory.due} 到期 · ${state.uncertain.filter((item) => activeIds.has(item.targetId)).length} 不确定`;
  $("specialModeCount").textContent = `${uniqueSorted(state.bank.choices, "module").length} 模块`;
  $("examModeCount").textContent = `${terms.length} 套`;
  $("wrongModeCount").textContent = `${memory.wrong} 错题`;
  $("favoriteModeCount").textContent = `${state.bookmarks.length} 收藏`;
  $("allModeCount").textContent = `${state.bank.choices.length} 题`;
}

function renderChapterBoard() {
  const modules = summarizeModules(state.bank.choices, state.attempts);
  $("chapterList").innerHTML = modules.map((item) => `
    <button class="chapter-item ${state.mode === "special" && state.filters.module === item.module ? "active" : ""}" data-chapter="${escapeHtml(item.module)}" type="button">
      <span>
        <b>${moduleLabel(item.module)}</b>
        <small>${item.answered}/${item.total} 已做 · 正确率 ${formatPercent(item.accuracy)}</small>
      </span>
      <strong>${item.wrong} 错</strong>
      <em>${item.due} 待复习</em>
      <i><mark style="width: ${Math.round(item.progress * 100)}%"></mark></i>
    </button>
  `).join("");
  document.querySelectorAll("[data-chapter]").forEach((button) => {
    button.addEventListener("click", () => runChapter(button.dataset.chapter));
  });
}

function renderPractice() {
  syncModeButtons();
  syncChapterButtons();
  $("confirmSelection").closest(".answer-confirm-toggle").hidden = state.mode === "exam" && state.session?.status === "active";
  $("queueSummary").textContent = `${state.filteredQuestions.length} 道题`;
  $("modeLabel").textContent = modeLabel(state.mode);
  renderQueue();
  const question = currentQuestion();
  if (!question) {
    const empty = emptyPracticeMessage();
    $("questionMeta").textContent = empty.meta;
    $("questionStem").textContent = empty.title;
    $("optionList").innerHTML = "";
    $("questionProgress").textContent = "0/0";
    $("toggleFavorite").textContent = "收藏本题";
    $("toggleFavorite").classList.remove("marked");
    $("submitSelected").hidden = true;
    $("finishExam").hidden = true;
    $("answerResult").hidden = true;
    $("sourceBox").innerHTML = "";
    return;
  }
  const display = formatQuestionForDisplay(question);
  const examActive = state.mode === "exam" && state.session?.status === "active";
  if (state.currentView === "practice") $("viewTitle").textContent = examActive ? "模拟考试" : "选择题训练";
  const memory = examActive ? null : memoryCardsByQuestion(state.bank.choices, state.attempts).get(question.id);
  const bookmarked = isBookmarked(question.id);
  const latestAttempt = examActive || shouldAnswerFresh(question) ? null : latestAttemptByQuestion(state.attempts).get(question.id);
  const answerForDisplay = examActive ? state.examAnswers[question.id] || "" : state.submitted ? state.selectedAnswer : latestAttempt?.answer || state.selectedAnswer || "";
  const shouldReveal = !examActive && (state.submitted || Boolean(latestAttempt));
  const gradedForDisplay = shouldReveal ? gradeAnswer(question, answerForDisplay) : null;
  $("questionProgress").textContent = `${state.currentIndex + 1}/${state.filteredQuestions.length}`;
  $("nextQuestion").textContent = state.currentIndex === state.filteredQuestions.length - 1 ? "结束并查看总结" : "下一题";
  $("submitSelected").hidden = examActive || !state.confirmSelection || shouldReveal;
  $("submitSelected").disabled = !state.selectedAnswer;
  $("finishExam").hidden = !examActive;
  $("questionMeta").innerHTML = `
    <span>${escapeHtml(questionSourceLabel(question))}</span>
    <span>${escapeHtml(moduleLabel(question.module))}</span>
    ${memory ? `<span class="memory-chip memory-${memory.state}">${escapeHtml(memory.label)}</span>` : ""}
    ${bookmarked ? `<span class="bookmark-chip">已收藏</span>` : ""}
    ${examActive ? `<span class="exam-mode-chip">模拟考试 · 交卷后统一判分和显示解析</span>` : ""}
    ${display.analysisKind !== "available" ? `<span class="meta-warn">${display.analysisKind === "source-only" ? "PDF抽取题" : "解析待补"}</span>` : ""}
  `;
  $("questionStem").innerHTML = renderRichText(display.stem);
  $("optionList").innerHTML = ["A", "B", "C", "D"].map((key) => {
    const classes = ["option"];
    if (shouldReveal) classes.push("locked");
    if (answerForDisplay === key) classes.push("selected");
    if (shouldReveal && key === question.answer) classes.push("correct-choice");
    if (shouldReveal && answerForDisplay === key && key !== question.answer) classes.push("wrong-choice");
    return `<button class="${classes.join(" ")}" data-answer="${key}" type="button"><b>${key}</b><span class="option-text">${renderInlineText(display.options[key] || "")}</span></button>`;
  }).join("");
  document.querySelectorAll(".option").forEach((button) => {
    button.addEventListener("click", () => {
      if (state.finishingSession) return;
      if (shouldReveal) return;
      if (examActive) { state.examAnswers = { ...state.examAnswers, [question.id]: button.dataset.answer }; persistSession(); renderPractice(); }
      else if (state.confirmSelection) { state.selectedAnswer = button.dataset.answer; persistSession(); renderPractice(); }
      else submitCurrentAnswer(button.dataset.answer);
    });
  });
  if (gradedForDisplay) {
    renderAnswerResult(display, gradedForDisplay, { review: Boolean(latestAttempt) && !state.submitted });
  } else {
    $("answerResult").hidden = true;
    $("answerResult").innerHTML = "";
  }
  $("toggleFavorite").textContent = bookmarked ? "取消收藏" : "收藏本题";
  $("toggleFavorite").classList.toggle("marked", bookmarked);
  $("sourceBox").innerHTML = `
    <div><b>来源</b><span>${escapeHtml(questionSourceLabel(question))}</span></div>
    <div><b>模块</b><span>${moduleLabel(question.module)}${question.knowledge ? ` · ${escapeHtml(question.knowledge)}` : ""}</span></div>
    ${examActive ? "" : `<div><b>记忆</b><span>${memorySummary(memory)}</span></div>`}
    <div><b>标记</b><span>${bookmarked ? "已加入收藏题，可在收藏题模式重刷" : "未收藏，可手动标记重点题"}</span></div>
    <div><b>原始文件</b><span>${escapeHtml(question.sourceFile || "")}</span></div>
  `;
}

function renderQueue() {
  const examActive = state.mode === "exam" && state.session?.status === "active";
  const latest = examActive ? new Map() : latestAttemptByQuestion(state.attempts);
  const queueAttempts = examActive ? state.filteredQuestions.filter((question) => state.examAnswers[question.id]) : state.filteredQuestions.map((question) => latest.get(question.id)).filter(Boolean);
  const correct = queueAttempts.filter((attempt) => attempt.correct).length;
  const wrong = queueAttempts.filter((attempt) => attempt.correct === false).length;
  const unanswered = Math.max(0, state.filteredQuestions.length - queueAttempts.length);
  const pageCount = Math.max(1, Math.ceil(state.filteredQuestions.length / state.queuePageSize));
  state.queuePage = Math.min(Math.max(0, state.queuePage), pageCount - 1);
  const start = state.queuePage * state.queuePageSize;
  const end = Math.min(start + state.queuePageSize, state.filteredQuestions.length);
  $("queueSummary").textContent = `${state.filteredQuestions.length} 道题 · 已答 ${queueAttempts.length}`;
  $("queuePageLabel").textContent = state.filteredQuestions.length ? `${start + 1}-${end} / ${state.filteredQuestions.length}` : "0 / 0";
  $("queuePrevPage").disabled = state.queuePage === 0;
  $("queueNextPage").disabled = state.queuePage >= pageCount - 1;
  $("queueLegend").innerHTML = examActive ? `<span><i class="legend-current"></i>当前</span><span>已答 ${queueAttempts.length}</span><span>未答 ${unanswered}</span>` : `
    <span><i class="legend-current"></i>当前</span>
    <span><i class="legend-ok"></i>正确 ${correct}</span>
    <span><i class="legend-bad"></i>错误 ${wrong}</span>
    <span><i></i>未答 ${unanswered}</span>
  `;
  $("questionQueue").innerHTML = state.filteredQuestions.slice(start, end).map((question, pageIndex) => {
    const index = start + pageIndex;
    const attempt = latest.get(question.id);
    const status = examActive ? (state.examAnswers[question.id] ? "answered" : "") : attempt ? (attempt.correct ? "ok" : "bad") : "";
    const active = index === state.currentIndex ? " active" : "";
    const title = examActive ? `${index + 1}：${state.examAnswers[question.id] ? "已答" : "未答"}` : attempt ? `${index + 1}：${attempt.correct ? "正确" : "错误"}` : `${index + 1}：未答`;
    return `<button class="queue-item ${status}${active}" data-index="${index}" title="${escapeHtml(title)}" type="button">${index + 1}</button>`;
  }).join("");
  document.querySelectorAll(".queue-item").forEach((button) => {
    button.addEventListener("click", () => {
      if (state.finishingSession) return;
      state.currentIndex = Number(button.dataset.index);
      state.selectedAnswer = "";
      state.submitted = false;
      state.retryQuestionId = "";
      state.queuePage = Math.floor(state.currentIndex / state.queuePageSize);
      state.questionStartedAt = Date.now();
      persistSession();
      renderPractice();
    });
  });
}

async function submitCurrentAnswer(answer) {
  if (state.finishingSession) return;
  const question = currentQuestion();
  state.selectedAnswer = answer;
  if (!question || !state.selectedAnswer) {
    showNotice("先选一个答案。", "warn");
    return;
  }
  const graded = gradeAnswer(question, state.selectedAnswer);
  const attempt = {
    questionId: question.id,
    sourceType: question.sourceType,
    term: question.term,
    module: question.module,
    chapterId: question.chapterId || null,
    topicId: question.topicId || null,
    knowledge: question.knowledge || "",
    answer: graded.answer,
    correctAnswer: graded.correctAnswer,
    correct: graded.correct,
    durationMs: Date.now() - state.questionStartedAt,
    answeredAt: new Date().toISOString(),
  };
  try { await addAttempt(attempt); }
  catch (error) { showNotice(`作答保存失败：${error.message}。请重试。`, "error"); return; }
  try {
    state.attempts = await getAttempts();
    state.submitted = true;
    state.retryQuestionId = "";
    persistSession();
    if (state.mode === "review" && graded.correct && state.uncertain.some((item) => item.targetId === question.id)) {
      await toggleUncertainQuestion(question.id);
      state.uncertain = await getUncertainQuestions();
    }
    renderPractice();
    renderStats();
    renderWrong();
    renderModeCounts();
    renderChapterBoard();
    $("attemptCount").textContent = `${state.attempts.length}`;
  } catch (error) {
    showNotice(`作答已保存，但页面更新失败：${error.message}。刷新后可查看记录。`, "error");
  }
}

function renderAnswerResult(question, graded, options = {}) {
  const result = $("answerResult");
  result.hidden = false;
  result.className = `answer-result ${graded.correct ? "correct" : "wrong"}`;
  result.innerHTML = `
    <div class="answer-title">
      <h4>${options.review ? "上次作答" : graded.correct ? "回答正确" : "回答错误"}</h4>
      <span>你的答案 ${escapeHtml(graded.answer || "未答")} · 正确答案 ${escapeHtml(graded.correctAnswer)}</span>
    </div>
    <div class="analysis-body ${question.analysisKind !== "available" ? "analysis-muted" : ""}">${renderRichText(question.analysis || "暂无解析")}</div>
    ${question.topicId ? `<a class="topic-back-link" href="/?view=framework&chapter=${encodeURIComponent(question.chapterId || "")}&topic=${encodeURIComponent(question.topicId)}">返回对应知识主题 →</a>` : ""}
    ${options.review ? `<button class="retry-answer" type="button">再次作答</button>` : ""}
    ${graded.correct ? `<button class="mark-uncertain" type="button">${state.uncertain.some((item) => item.targetId === question.id) ? "取消不确定标记" : "猜对了，加入复习"}</button>` : ""}
  `;
  result.querySelector(".mark-uncertain")?.addEventListener("click", async () => {
    await toggleUncertainQuestion(question.id);
    state.uncertain = await getUncertainQuestions();
    renderAnswerResult(question, graded, options);
    renderModeCounts();
  });
  result.querySelector(".retry-answer")?.addEventListener("click", () => {
    const question = currentQuestion();
    state.retryQuestionId = question?.id || "";
    state.selectedAnswer = "";
    state.submitted = false;
    state.questionStartedAt = Date.now();
    renderPractice();
  });
}

function prevQuestion() {
  if (state.finishingSession) return;
  if (!state.filteredQuestions.length) return;
  state.currentIndex = Math.max(0, state.currentIndex - 1);
  state.selectedAnswer = "";
  state.submitted = false;
  state.retryQuestionId = "";
  state.queuePage = Math.floor(state.currentIndex / state.queuePageSize);
  state.questionStartedAt = Date.now();
  persistSession();
  renderPractice();
}

function nextQuestion() {
  if (state.finishingSession) return;
  if (!state.filteredQuestions.length) return;
  if (state.currentIndex >= state.filteredQuestions.length - 1) { finishSession(); return; }
  state.currentIndex += 1;
  state.selectedAnswer = "";
  state.submitted = false;
  state.retryQuestionId = "";
  state.queuePage = Math.floor(state.currentIndex / state.queuePageSize);
  state.questionStartedAt = Date.now();
  persistSession();
  renderPractice();
}

async function finishSession() {
  if (state.finishingSession) return;
  const examSession = state.mode === "exam" && state.session?.mode === "exam";
  const examActive = examSession && state.session?.status === "active";
  const unanswered = examSession ? state.filteredQuestions.filter((question) => !state.examAnswers[question.id]).length : 0;
  if (examActive && unanswered && !confirm(`还有 ${unanswered} 道题未作答。交卷后未答题将计为错误，确定交卷吗？`)) return;
  state.finishingSession = true;
  $("nextQuestion").disabled = true;
  try {
    await state.sessionQueue;
    const ids = new Set(state.session?.questionIds || state.filteredQuestions.map((item) => item.id));
    const startedAt = state.session?.startedAt || new Date().toISOString();
    if (examActive) {
      const answeredAt = new Date().toISOString();
      const records = state.filteredQuestions.map((question) => {
        const graded = gradeAnswer(question, state.examAnswers[question.id] || "");
        return {
          questionId: question.id, sourceType: question.sourceType, term: question.term,
          module: question.module, chapterId: question.chapterId || null,
          topicId: question.topicId || null, knowledge: question.knowledge || "",
          answer: graded.answer, correctAnswer: graded.correctAnswer, correct: graded.correct,
          durationMs: 0, answeredAt,
        };
      });
      const completedSession = { ...state.session, status: "completed", completedAt: answeredAt };
      await completeExamSession(records, completedSession);
      state.session = completedSession;
      state.attempts = await getAttempts();
      renderStats(); renderWrong(); renderModeCounts(); renderChapterBoard();
      $("attemptCount").textContent = `${state.attempts.length}`;
    }
    const rows = state.attempts.filter((item) => ids.has(item.questionId) && String(item.answeredAt) >= startedAt);
    const latest = latestAttemptByQuestion(rows);
    const correct = [...latest.values()].filter((item) => item.correct).length;
    const duration = examSession
      ? Math.max(1, Math.round((Date.parse(state.session?.completedAt || new Date().toISOString()) - Date.parse(startedAt)) / 60000))
      : Math.round(rows.reduce((sum, item) => sum + Number(item.durationMs || 0), 0) / 60000);
    const wrong = [...latest.values()].filter((item) => !item.correct);
    const topic = wrong[0]?.knowledge || wrong[0]?.module || "继续保持练习节奏";
    const total = examSession ? state.filteredQuestions.length : latest.size;
    $("reportSummary").innerHTML = `<div class="stats-grid"><div class="metric"><span>${examSession ? "交卷题目" : "完成题目"}</span><strong>${total}</strong></div><div class="metric"><span>本次正确率</span><strong>${total ? Math.round(correct / total * 100) : 0}%</strong></div><div class="metric"><span>作答用时</span><strong>${duration} 分钟</strong></div></div><p>${unanswered ? `其中 ${unanswered} 道未答按错误计入。` : ""}${wrong.length ? `建议先复习：${escapeHtml(topic)}，再做错题重刷。` : "本次没有错题，可以继续今日学习。"}</p>`;
    $("practiceLayout").hidden = true;
    $("practiceReport").hidden = false;
    if (state.session?.status === "active") {
      state.session = { ...state.session, status: "completed", completedAt: new Date().toISOString() };
      await savePracticeSession(state.session);
    }
  } catch (error) {
    showNotice(`交卷失败：${error.message}`, "error");
  } finally {
    state.finishingSession = false;
    $("nextQuestion").disabled = false;
  }
}

function changeQueuePage(delta) {
  const pageCount = Math.max(1, Math.ceil(state.filteredQuestions.length / state.queuePageSize));
  state.queuePage = Math.min(Math.max(0, state.queuePage + delta), pageCount - 1);
  renderQueue();
}

function renderStats() {
  const summary = summarizeAttempts(state.attempts);
  const answered = latestAttemptByQuestion(state.attempts).size;
  $("metricTotal").textContent = String(summary.total);
  $("metricAccuracy").textContent = formatPercent(summary.accuracy);
  $("metricWrong").textContent = String(summary.wrong);
  $("metricAnswered").textContent = String(answered);
  const modules = Object.entries(summary.byModule)
    .sort((a, b) => a[1].accuracy - b[1].accuracy || b[1].total - a[1].total);
  $("moduleStats").innerHTML = modules.length ? modules.map(([module, stat]) => `
    <div class="stat-row">
      <span>${moduleLabel(module)}</span>
      <strong>${formatPercent(stat.accuracy)}</strong>
      <small>${stat.correct}/${stat.total}</small>
    </div>
  `).join("") : `<p class="muted">还没有作答记录。</p>`;
}

function renderWrong() {
  const latest = latestAttemptByQuestion(state.attempts);
  const questionMap = new Map(state.bank.choices.map((q) => [q.id, q]));
  const wrong = [...latest.values()].filter((attempt) => !attempt.correct);
  $("wrongList").innerHTML = wrong.length ? wrong.map((attempt) => {
    const question = questionMap.get(attempt.questionId);
    if (!question) return "";
    return itemCard(question, `
      <p>你的答案：<b>${escapeHtml(attempt.answer)}</b>；正确答案：<b>${escapeHtml(attempt.correctAnswer)}</b></p>
      <button data-retry="${question.id}" type="button">重刷这题</button>
    `);
  }).join("") : `<p class="muted">现在没有错题。</p>`;
  document.querySelectorAll("[data-retry]").forEach((button) => {
    button.addEventListener("click", () => {
      const id = button.dataset.retry;
      state.filters = { ...emptyFilters };
      syncFilterControls();
      state.filteredQuestions = state.bank.choices.filter((q) => q.id === id);
      state.currentIndex = 0;
      state.selectedAnswer = "";
      state.submitted = false;
      state.retryQuestionId = id;
      state.queuePage = 0;
      state.questionStartedAt = Date.now();
      switchView("practice");
      renderPractice();
    });
  });
}

function renderCases() {
  $("caseList").innerHTML = state.bank.cases.slice(0, 120).map((item) => `
    <article class="item-card">
      <div class="question-meta">${escapeHtml(item.term)} · ${moduleLabel(item.module)}</div>
      <h4>${escapeHtml(item.title)}</h4>
      <p>${escapeHtml(item.description || "暂无题干描述")}</p>
      ${(item.subQuestions || []).map((sub, index) => `<div class="case-answer"><h5>${escapeHtml(sub.question_label)}</h5><p>${escapeHtml(sub.prompt || "")}</p><label>我的作答<textarea class="answer-draft" data-kind="case" data-id="${escapeHtml(`${item.id}:${index}`)}" placeholder="先独立写下答案，再对照要点">${escapeHtml(state.drafts.get(`case:${item.id}:${index}`)?.content || "")}</textarea></label><small class="draft-status">${state.drafts.has(`case:${item.id}:${index}`) ? "已恢复草稿" : "输入后自动保存"}</small><details><summary>对照参考答案</summary><p class="analysis">${escapeHtml(sub.reference_answer || "暂无参考答案")}</p></details></div>`).join("")}
    </article>
  `).join("");
}

function renderEssays() {
  $("essayList").innerHTML = state.bank.essays.slice(0, 120).map((item) => `
    <article class="item-card">
      <div class="question-meta">${escapeHtml(item.term)} · ${moduleLabel(item.module)}</div>
      <h4>${escapeHtml(item.title)}</h4>
      <p>${escapeHtml(item.prompt || "")}</p>
      <label>我的论文草稿<textarea class="answer-draft" data-kind="essay" data-id="${escapeHtml(item.id)}" placeholder="先写审题思路、项目实践和结果，再查看要点">${escapeHtml(state.drafts.get(`essay:${item.id}`)?.content || "")}</textarea></label><small class="draft-status">${state.drafts.has(`essay:${item.id}`) ? "已恢复草稿" : "输入后自动保存"}</small>
      <details>
        <summary>对照写作要点</summary>
        <p class="analysis">${escapeHtml(item.writingPoints || "暂无写作要点")}</p>
      </details>
    </article>
  `).join("");
}

function itemCard(question, extra = "") {
  const display = formatQuestionForDisplay(question);
  return `
    <article class="item-card">
      <div class="question-meta">${escapeHtml(question.term)} · 第 ${question.questionNo || "-"} 题 · ${moduleLabel(question.module)}</div>
      <h4>${escapeHtml(display.stem)}</h4>
      ${extra}
    </article>
  `;
}

function switchView(view) {
  state.currentView = view;
  if (view === "practice" && !state.session) startSession().catch((error) => showNotice(`会话保存失败：${error.message}`, "error"));
  $("viewTitle").textContent = viewTitles[view] || "练题";
  document.querySelectorAll(".nav-button").forEach((button) => button.classList.toggle("active", button.dataset.view === view));
  $("examNav").classList.toggle("active", view === "practice" && state.mode === "exam");
  syncTypeButtons();
  document.querySelectorAll(".view").forEach((section) => section.classList.remove("active-view"));
  $(`${view}View`).classList.add("active-view");
}

function currentQuestion() {
  return state.filteredQuestions[state.currentIndex] || null;
}

function emptyPracticeMessage() {
  if (state.mode === "review") {
    return {
      meta: "记忆复习 · 暂无到期题",
      title: "今天没有到期或标记不确定的题，可以继续顺序练习或重刷错题。",
    };
  }
  if (state.mode === "wrong") {
    return {
      meta: "错题重刷 · 暂无错题",
      title: "当前没有错题，继续练习后这里会自动收集。",
    };
  }
  if (state.mode === "favorite") {
    return {
      meta: "收藏题 · 暂无标记",
      title: "还没有收藏题。做题时点击“收藏本题”，这里会形成重点题清单。",
    };
  }
  return {
    meta: "没有符合条件的题目",
    title: "请调整筛选条件",
  };
}

function syncFilterControls() {
  $("dailyCount").value = String(state.dailyCount);
  $("sourceFilter").value = state.filters.sourceType;
  $("termFilter").value = state.filters.term;
  $("moduleFilter").value = state.filters.module;
  $("statusFilter").value = state.filters.status;
  $("keywordFilter").value = state.filters.keyword;
}

function runMode(mode) {
  if (state.finishingSession) return;
  state.mode = mode;
  state.limit = 0;
  if (mode !== "special") { state.filters.chapter = "all"; state.filters.topic = "all"; state.filters.module = "all"; }
  if (mode === "continue") {
    state.filters.sourceType = "all";
    state.filters.term = "all";
    state.filters.status = "all";
  }
  if (mode === "review") {
    state.filters.status = "due";
  }
  if (mode === "daily") {
    state.filters.status = "unanswered";
  }
  if (mode === "exam") {
    state.filters.sourceType = "real";
    state.filters.module = "all";
    state.filters.status = "all";
    state.filters.keyword = "";
  }
  if (mode === "wrong") {
    state.filters.module = "all";
    state.filters.status = "wrong";
  }
  if (mode === "favorite") {
    state.filters.module = "all";
    state.filters.status = "all";
    state.filters.keyword = "";
  }
  if (mode === "special" && state.filters.module === "all") {
    state.filters.module = summarizeAttempts(state.attempts).weakModules[0]?.module || "all";
  }
  if (mode === "special") {
    state.filters.status = "all";
  }
  if (mode === "all") {
    state.filters.status = "all";
  }
  syncFilterControls();
  applyFilters();
  state.retryQuestionId = ["review", "wrong", "favorite"].includes(mode) ? state.filteredQuestions[0]?.id || "" : "";
  state.queuePage = 0;
  switchView("practice");
  startSession().catch((error) => showNotice(`会话保存失败：${error.message}`, "error"));
  renderPractice();
}

function runChapter(module) {
  if (state.finishingSession) return;
  state.mode = "special";
  state.limit = 0;
  state.filters = {
    ...state.filters,
    module,
    chapter: "all",
    topic: "all",
    status: "all",
    keyword: "",
  };
  syncFilterControls();
  applyFilters();
  state.queuePage = 0;
  switchView("practice");
  startSession().catch((error) => showNotice(`会话保存失败：${error.message}`, "error"));
  renderPractice();
}

function syncModeButtons() {
  document.querySelectorAll(".mode-button").forEach((button) => button.classList.toggle("active", button.dataset.mode === state.mode));
  const examModule = state.mode === "exam";
  $("examNav").classList.toggle("active", examModule);
  $("practiceNav").classList.toggle("active", !examModule && state.currentView === "practice");
}

function syncChapterButtons() {
  document.querySelectorAll("[data-chapter]").forEach((button) => {
    button.classList.toggle("active", state.mode === "special" && button.dataset.chapter === state.filters.module);
  });
}

function syncTypeButtons() {
  document.querySelectorAll(".type-button").forEach((button) => {
    const active = button.dataset.typeView === state.currentView;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function shouldAnswerFresh(question) {
  if (state.retryQuestionId === question.id) return true;
  return ["review", "wrong", "favorite"].includes(state.mode);
}

async function toggleCurrentFavorite() {
  const question = currentQuestion();
  if (!question) return;
  await toggleBookmark(question.id);
  state.bookmarks = await getBookmarks();
  if (state.mode === "favorite" && !isBookmarked(question.id)) {
    applyFilters();
    startSession().catch((error) => showNotice(`会话保存失败：${error.message}`, "error"));
  }
  renderPractice();
  renderModeCounts();
}

function isBookmarked(questionId) {
  return state.bookmarks.some((bookmark) => bookmark.questionId === questionId);
}

function memorySummary(memory) {
  if (!memory || memory.state === "new") return "未做过，进入顺序练习后开始记录";
  const base = `${memory.label} · ${memory.correctCount} 对 / ${memory.wrongCount} 错 · 连对 ${memory.streak}`;
  if (!memory.dueAt) return base;
  return `${base} · 下次复习 ${formatDateTime(memory.dueAt)}`;
}

function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "未知";
  return `${date.getMonth() + 1}-${date.getDate()} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

async function downloadDiagnosis() {
  const diagnosis = buildDiagnosisExport({ bank: state.bank, attempts: state.attempts, bookmarks: state.bookmarks });
  downloadJson("ai-diagnosis.json", diagnosis);
}

async function downloadProgress() {
  try {
    await Promise.all([state.draftQueue, state.sessionQueue]);
    downloadJson("ruankao-progress.json", await exportProgress());
  } catch (error) {
    showNotice(`备份导出失败：${error.message}`, "error");
  }
}

function chooseProgressFile() {
  $("importProgress").click();
}

async function importProgressFile(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const payload = JSON.parse(await file.text());
    state.pendingProgress = payload;
    renderProgressPreview(summarizeProgressPayload(payload), file.name);
    $("applyProgressImport").disabled = false;
    switchView("data");
    showNotice("已读取进度 JSON，请确认后应用。", "ok");
  } catch (error) {
    state.pendingProgress = null;
    $("applyProgressImport").disabled = true;
    showNotice(`导入失败：${error.message}`, "error");
  } finally {
    event.target.value = "";
  }
}

async function applyPendingProgress() {
  if (!state.pendingProgress) {
    showNotice("先选择一个进度 JSON。", "warn");
    return;
  }
  if (!confirm(state.pendingProgress.schemaVersion === 2 ? "确定用这份完整备份替换当前浏览器的学习记录吗？建议先导出当前记录。" : "这是旧版备份，仅替换作答和收藏题。确定继续吗？")) return;
  try {
    await Promise.all([state.draftQueue, state.sessionQueue]);
    state.attempts = await importProgress(state.pendingProgress);
    state.pendingProgress = null;
    $("applyProgressImport").disabled = true;
    showNotice("进度已应用，正在刷新学习记录。", "ok");
    window.setTimeout(() => window.location.reload(), 600);
  } catch (error) {
    showNotice(`导入失败，原记录已保留：${error.message}`, "error");
  }
}

async function clearProgress() {
  if (!confirm("确定清空所有本地作答记录吗？")) return;
  try { await Promise.all([state.draftQueue, state.sessionQueue]); await clearProgressData(); }
  catch (error) { showNotice(`清空失败：${error.message}`, "error"); return; }
  state.attempts = [];
  state.bookmarks = [];
  state.session = null;
  state.pendingProgress = null;
  $("applyProgressImport").disabled = true;
  renderAll();
  showNotice("本地记录已清空。", "ok");
}

function renderProgressPreview(summary, filename = "") {
  $("progressPreview").innerHTML = `
    <div class="progress-preview-grid">
      <span><b>文件</b>${escapeHtml(filename || "未命名 JSON")}</span>
      <span><b>作答记录</b>${summary.attempts}</span>
      <span><b>覆盖题目</b>${summary.answeredQuestions}</span>
      <span><b>错题</b>${summary.wrong}</span>
      <span><b>收藏题</b>${summary.bookmarks}</span>
      <span><b>备份版本</b>v${summary.schemaVersion}${summary.schemaVersion === 1 ? " · 仅作答与收藏题" : " · 完整学习记录"}</span>
      <span><b>学习记录</b>${summary.contentState} 条 · 草稿 ${summary.drafts} 篇</span>
      <span><b>学习事件</b>${summary.learningEvents} 条</span>
      <span><b>最近作答</b>${summary.latestAt ? escapeHtml(formatDateTime(summary.latestAt)) : "暂无"}</span>
    </div>
  `;
}

function downloadJson(filename, payload) {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}

function showNotice(message, kind = "ok") {
  const notice = $("notice");
  if (noticeTimer) window.clearTimeout(noticeTimer);
  notice.textContent = message;
  notice.className = `notice ${kind}`;
  notice.hidden = false;
  if (kind === "error") {
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "关闭";
    close.addEventListener("click", () => { notice.hidden = true; });
    notice.append(" ", close);
  } else {
    noticeTimer = window.setTimeout(() => { notice.hidden = true; }, 2800);
  }
}

function moduleLabel(module) {
  const labels = {
    architecture: "架构设计",
    software_engineering: "软件工程",
    computer_foundation: "计算机基础",
    database: "数据库",
    network: "网络",
    security: "安全",
    project_management: "项目管理",
    legal_ip: "知识产权",
    new_technology: "新技术",
    embedded: "嵌入式",
    english: "英语",
    other: "其他",
  };
  return labels[module] || module || "未分类";
}

function modeLabel(mode) {
  const labels = {
    continue: "继续练习",
    review: "记忆复习",
    daily: "每日练习",
    special: "章节练习",
    exam: "真题套卷",
    wrong: "错题重刷",
    favorite: "收藏题",
    all: "题库浏览",
  };
  return labels[mode] || "练题";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderInlineText(value) {
  return escapeHtml(value).replace(/\n/g, "<br>");
}

function renderRichText(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  const blocks = text.split(/\n{2,}/).filter(Boolean);
  return blocks.map((block) => {
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    if (looksLikeMarkdownTable(lines)) return renderMarkdownTable(lines);
    return `<p>${lines.map(escapeHtml).join("<br>")}</p>`;
  }).join("");
}

function looksLikeMarkdownTable(lines) {
  return lines.length >= 2 && lines[0].includes("|") && /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?$/.test(lines[1]);
}

function renderMarkdownTable(lines) {
  const rows = lines
    .filter((_, index) => index !== 1)
    .map((line) => line.split("|").map((cell) => cell.trim()).filter((cell, index, arr) => cell || index > 0 && index < arr.length - 1));
  const [head = [], ...body] = rows;
  return `
    <div class="table-wrap">
      <table>
        <thead><tr>${head.map((cell) => `<th>${escapeHtml(cell)}</th>`).join("")}</tr></thead>
        <tbody>${body.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody>
      </table>
    </div>
  `;
}

init();
