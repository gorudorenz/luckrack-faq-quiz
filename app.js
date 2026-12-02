(function () {
  const STORAGE_KEY = "luckrack_faq_progress_v1";
  const data = window.LUCK_RACK_DATA;

  const catMap = Object.fromEntries(data.categories.map((c) => [c.id, c]));

  function loadProgress() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          totalAnswered: Number(parsed.totalAnswered) || 0,
          totalCorrect: Number(parsed.totalCorrect) || 0,
          correctIds: Array.isArray(parsed.correctIds) ? parsed.correctIds : [],
          wrongIds: Array.isArray(parsed.wrongIds) ? parsed.wrongIds : [],
          masteredCardIds: Array.isArray(parsed.masteredCardIds) ? parsed.masteredCardIds : []
        };
      }
    } catch (_) {
      // ignore storage errors
    }
    return {
      totalAnswered: 0,
      totalCorrect: 0,
      correctIds: [],
      wrongIds: [],
      masteredCardIds: []
    };
  }

  let progress = loadProgress();

  function saveProgress() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch (_) {
      // ignore storage errors
    }
  }

  function shuffleArray(arr) {
    const copy = arr.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  // Navigation
  const navBtns = document.querySelectorAll(".nav-btn");
  const views = document.querySelectorAll(".view");

  function switchView(viewId) {
    navBtns.forEach((b) => b.classList.toggle("active", b.dataset.view === viewId));
    views.forEach((v) => v.classList.toggle("active", v.id === `view-${viewId}`));
    if (viewId === "quiz") {
      renderSetupStats();
    } else if (viewId === "cards") {
      renderFlashcard();
    } else if (viewId === "manual") {
      renderManual();
    }
  }

  navBtns.forEach((btn) => {
    btn.addEventListener("click", () => switchView(btn.dataset.view));
  });

  // Quiz State
  const setupEl = document.getElementById("quiz-setup");
  const playEl = document.getElementById("quiz-play");
  const resultEl = document.getElementById("quiz-result");
  const catSelect = document.getElementById("quiz-category");
  const countSelect = document.getElementById("quiz-count");
  const orderSelect = document.getElementById("quiz-order");

  let quizState = {
    questions: [],
    currentIndex: 0,
    score: 0,
    answered: false,
    records: []
  };

  function renderSetupStats() {
    const accEl = document.getElementById("stat-accuracy");
    const wrongEl = document.getElementById("stat-wrong-count");
    accEl.textContent =
      progress.totalAnswered > 0
        ? `${Math.round((progress.totalCorrect / progress.totalAnswered) * 100)}%`
        : "--%";
    wrongEl.textContent = String(progress.wrongIds.length);

    const listEl = document.getElementById("category-progress-list");
    listEl.innerHTML = data.categories
      .map((cat) => {
        const catQs = data.questions.filter((q) => q.category === cat.id);
        const cleared = catQs.filter((q) => progress.correctIds.includes(q.id)).length;
        const pct = catQs.length > 0 ? Math.round((cleared / catQs.length) * 100) : 0;
        return `
          <div class="cat-progress-item">
            <div class="cat-progress-top">
              <span>${escapeHtml(cat.badge)}</span>
              <span>${cleared} / ${catQs.length} 問習得</span>
            </div>
            <div class="cat-progress-bar">
              <div class="cat-progress-fill" style="width:${pct}%"></div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function buildQuizList(categoryValue, countValue, orderValue) {
    let pool = data.questions.slice();
    if (categoryValue === "wrong") {
      pool = pool.filter((q) => progress.wrongIds.includes(q.id));
    } else if (categoryValue !== "all") {
      pool = pool.filter((q) => q.category === categoryValue);
    }

    if (pool.length === 0) {
      return [];
    }

    if (orderValue === "shuffle") {
      pool = shuffleArray(pool);
    }

    if (countValue !== "all") {
      const limit = Number(countValue);
      if (limit > 0) {
        pool = pool.slice(0, limit);
      }
    }

    return pool.map((q) => {
      if (q.type === "○×") {
        return {
          ...q,
          shuffledChoices: q.choices.slice(),
          shuffledAnswerIndex: q.answerIndex
        };
      }
      const indexed = q.choices.map((text, idx) => ({ text, isAnswer: idx === q.answerIndex }));
      const mixed = shuffleArray(indexed);
      return {
        ...q,
        shuffledChoices: mixed.map((item) => item.text),
        shuffledAnswerIndex: mixed.findIndex((item) => item.isAnswer)
      };
    });
  }

  function startQuiz(overrideQuestions = null) {
    const list =
      overrideQuestions ||
      buildQuizList(catSelect.value, countSelect.value, orderSelect.value);

    if (list.length === 0) {
      alert("該当する問題がありません。カテゴリを変更してください。");
      return;
    }

    quizState = {
      questions: list,
      currentIndex: 0,
      score: 0,
      answered: false,
      records: []
    };

    setupEl.classList.add("hidden");
    resultEl.classList.add("hidden");
    playEl.classList.remove("hidden");
    renderQuestion();
  }

  function renderQuestion() {
    const q = quizState.questions[quizState.currentIndex];
    const total = quizState.questions.length;
    quizState.answered = false;

    document.getElementById("quiz-progress-text").textContent = `第 ${quizState.currentIndex + 1} 問 / ${total} 問`;
    document.getElementById("quiz-score-live").textContent = `正解: ${quizState.score}`;
    document.getElementById("quiz-progress-bar").style.width = `${(quizState.currentIndex / total) * 100}%`;

    const catInfo = catMap[q.category] || { label: q.category };
    document.getElementById("q-cat-badge").textContent = catInfo.label;
    document.getElementById("q-type-badge").textContent = q.type;
    document.getElementById("q-wrong-flag").classList.toggle("hidden", !progress.wrongIds.includes(q.id));
    document.getElementById("q-text").textContent = q.question;

    const choicesEl = document.getElementById("choices-list");
    choicesEl.innerHTML = q.shuffledChoices
      .map(
        (choiceText, idx) => `
        <button class="choice-btn" data-index="${idx}">
          <span class="choice-key">${idx + 1}</span>
          <span>${escapeHtml(choiceText)}</span>
        </button>
      `
      )
      .join("");

    choicesEl.querySelectorAll(".choice-btn").forEach((btn) => {
      btn.addEventListener("click", () => handleAnswer(Number(btn.dataset.index)));
    });

    const feedbackBox = document.getElementById("feedback-box");
    feedbackBox.classList.add("hidden");
    feedbackBox.classList.remove("is-correct", "is-wrong");

    const nextBtn = document.getElementById("next-question-btn");
    nextBtn.textContent = quizState.currentIndex + 1 === total ? "結果を見る →" : "次の問題へ →";
  }

  function handleAnswer(selectedIndex) {
    if (quizState.answered) return;
    quizState.answered = true;

    const q = quizState.questions[quizState.currentIndex];
    const isCorrect = selectedIndex === q.shuffledAnswerIndex;

    if (isCorrect) {
      quizState.score += 1;
      if (!progress.correctIds.includes(q.id)) {
        progress.correctIds.push(q.id);
      }
      progress.wrongIds = progress.wrongIds.filter((id) => id !== q.id);
    } else {
      if (!progress.wrongIds.includes(q.id)) {
        progress.wrongIds.push(q.id);
      }
    }

    progress.totalAnswered += 1;
    if (isCorrect) progress.totalCorrect += 1;
    saveProgress();

    quizState.records.push({
      question: q,
      selectedIndex,
      isCorrect
    });

    const buttons = document.querySelectorAll("#choices-list .choice-btn");
    buttons.forEach((btn, idx) => {
      btn.disabled = true;
      if (idx === q.shuffledAnswerIndex) {
        btn.classList.add("correct");
      } else if (idx === selectedIndex && !isCorrect) {
        btn.classList.add("incorrect");
      }
    });

    document.getElementById("quiz-score-live").textContent = `正解: ${quizState.score}`;
    document.getElementById("quiz-progress-bar").style.width = `${((quizState.currentIndex + 1) / quizState.questions.length) * 100}%`;

    const feedbackBox = document.getElementById("feedback-box");
    feedbackBox.classList.remove("hidden");
    feedbackBox.classList.add(isCorrect ? "is-correct" : "is-wrong");
    document.getElementById("feedback-header").textContent = isCorrect ? "○ 正解！" : "× 不正解…";
    document.getElementById("feedback-explanation").textContent = q.explanation;
    document.getElementById("feedback-quote").textContent = `原文ポイント：${q.quote}`;
  }

  function nextQuestion() {
    if (!quizState.answered) return;
    if (quizState.currentIndex + 1 < quizState.questions.length) {
      quizState.currentIndex += 1;
      renderQuestion();
    } else {
      showResult();
    }
  }

  function showResult() {
    playEl.classList.add("hidden");
    resultEl.classList.remove("hidden");

    const total = quizState.questions.length;
    const score = quizState.score;
    const pct = Math.round((score / total) * 100);

    document.getElementById("result-score-num").textContent = String(score);
    document.getElementById("result-score-total").textContent = `/ ${total}`;

    let msg = "復習して完璧を目指しましょう！";
    if (pct === 100) msg = "全問正解！自信を持って接客できます！";
    else if (pct >= 80) msg = "素晴らしい！基本ルールはしっかり押さえられています。";
    else if (pct >= 60) msg = "あと少し！間違えた問題を確認しておきましょう。";
    document.getElementById("result-message").textContent = `${msg}（正答率 ${pct}%）`;

    // Category breakdown
    const breakdownMap = {};
    quizState.records.forEach((rec) => {
      const cid = rec.question.category;
      if (!breakdownMap[cid]) breakdownMap[cid] = { total: 0, ok: 0 };
      breakdownMap[cid].total += 1;
      if (rec.isCorrect) breakdownMap[cid].ok += 1;
    });

    document.getElementById("result-breakdown").innerHTML = Object.entries(breakdownMap)
      .map(([cid, stat]) => {
        const label = (catMap[cid] && catMap[cid].badge) || cid;
        return `
          <div class="breakdown-item">
            <span>${escapeHtml(label)}</span>
            <strong>${stat.ok} / ${stat.total} 問正解</strong>
          </div>
        `;
      })
      .join("");

    // Review list
    document.getElementById("result-review-list").innerHTML = quizState.records
      .map((rec, i) => {
        const ansText = rec.question.shuffledChoices[rec.question.shuffledAnswerIndex];
        return `
          <div class="review-item ${rec.isCorrect ? "ok" : "ng"}">
            <div class="review-q">${i + 1}. ${rec.isCorrect ? "○" : "×"} ${escapeHtml(rec.question.question)}</div>
            <div class="review-a">正解：${escapeHtml(ansText)}</div>
          </div>
        `;
      })
      .join("");

    const wrongRecords = quizState.records.filter((r) => !r.isCorrect);
    const retryWrongBtn = document.getElementById("retry-wrong-btn");
    retryWrongBtn.classList.toggle("hidden", wrongRecords.length === 0);
  }

  document.getElementById("start-quiz-btn").addEventListener("click", () => startQuiz());
  document.getElementById("next-question-btn").addEventListener("click", nextQuestion);
  document.getElementById("quit-quiz-btn").addEventListener("click", () => {
    playEl.classList.add("hidden");
    setupEl.classList.remove("hidden");
    renderSetupStats();
  });
  document.getElementById("back-to-setup-btn").addEventListener("click", () => {
    resultEl.classList.add("hidden");
    setupEl.classList.remove("hidden");
    renderSetupStats();
  });
  document.getElementById("retry-same-btn").addEventListener("click", () => startQuiz());
  document.getElementById("retry-wrong-btn").addEventListener("click", () => {
    const wrongQs = quizState.records
      .filter((r) => !r.isCorrect)
      .map((r) => r.question);
    startQuiz(wrongQs);
  });

  document.getElementById("reset-progress-btn").addEventListener("click", () => {
    if (!confirm("これまでの学習履歴（正答率・要復習・カード習得状況）をリセットしますか？")) {
      return;
    }
    progress = {
      totalAnswered: 0,
      totalCorrect: 0,
      correctIds: [],
      wrongIds: [],
      masteredCardIds: []
    };
    saveProgress();
    renderSetupStats();
    renderFlashcard();
  });

  // Keyboard shortcuts
  document.addEventListener("keydown", (e) => {
    const quizViewActive = document.getElementById("view-quiz").classList.contains("active");
    const playActive = !playEl.classList.contains("hidden");

    if (quizViewActive && playActive) {
      if (!quizState.answered && ["1", "2", "3", "4"].includes(e.key)) {
        const idx = Number(e.key) - 1;
        const q = quizState.questions[quizState.currentIndex];
        if (idx < q.shuffledChoices.length) {
          handleAnswer(idx);
        }
      } else if (quizState.answered && e.key === "Enter") {
        e.preventDefault();
        nextQuestion();
      }
      return;
    }

    const cardsViewActive = document.getElementById("view-cards").classList.contains("active");
    if (cardsViewActive && document.activeElement.tagName !== "SELECT") {
      if (e.code === "Space") {
        e.preventDefault();
        flashcardEl.classList.toggle("flipped");
      } else if (e.key === "ArrowRight") {
        moveFlashcard(1);
      } else if (e.key === "ArrowLeft") {
        moveFlashcard(-1);
      }
    }
  });

  // Flashcards
  const cardsFilter = document.getElementById("cards-category-filter");
  const flashcardEl = document.getElementById("flashcard");
  let cardIndex = 0;

  function getFilteredCards() {
    const val = cardsFilter.value;
    if (val === "all") return data.flashcards;
    if (val === "unmastered") {
      return data.flashcards.filter((c) => !progress.masteredCardIds.includes(c.id));
    }
    return data.flashcards.filter((c) => c.category === val);
  }

  function renderFlashcard() {
    const cards = getFilteredCards();
    const counterEl = document.getElementById("cards-counter");
    if (cards.length === 0) {
      counterEl.textContent = "0 / 0";
      document.getElementById("fc-cat-badge").textContent = "-";
      document.getElementById("fc-cat-badge-back").textContent = "-";
      document.getElementById("fc-status-badge").textContent = "完了";
      document.getElementById("fc-question").textContent = "この条件に該当するカードはありません（すべて習得済みです！）";
      document.getElementById("fc-answer").textContent = "";
      flashcardEl.classList.remove("flipped");
      return;
    }

    if (cardIndex >= cards.length) cardIndex = 0;
    if (cardIndex < 0) cardIndex = cards.length - 1;

    const card = cards[cardIndex];
    const catLabel = (catMap[card.category] && catMap[card.category].label) || card.category;
    const isMastered = progress.masteredCardIds.includes(card.id);

    counterEl.textContent = `${cardIndex + 1} / ${cards.length}`;
    document.getElementById("fc-cat-badge").textContent = catLabel;
    document.getElementById("fc-cat-badge-back").textContent = catLabel;

    const statusBadge = document.getElementById("fc-status-badge");
    statusBadge.textContent = isMastered ? "✓ 覚えた" : "要確認";
    statusBadge.classList.toggle("mastered", isMastered);

    document.getElementById("fc-question").textContent = card.customer;
    document.getElementById("fc-answer").textContent = card.answer;
    flashcardEl.classList.remove("flipped");
  }

  function moveFlashcard(delta) {
    const cards = getFilteredCards();
    if (cards.length === 0) return;
    cardIndex = (cardIndex + delta + cards.length) % cards.length;
    renderFlashcard();
  }

  flashcardEl.addEventListener("click", () => {
    flashcardEl.classList.toggle("flipped");
  });

  cardsFilter.addEventListener("change", () => {
    cardIndex = 0;
    renderFlashcard();
  });

  document.getElementById("fc-prev-btn").addEventListener("click", () => moveFlashcard(-1));
  document.getElementById("fc-next-btn").addEventListener("click", () => moveFlashcard(1));

  document.getElementById("fc-master-btn").addEventListener("click", () => {
    const cards = getFilteredCards();
    if (cards.length === 0) return;
    const card = cards[cardIndex];
    if (!progress.masteredCardIds.includes(card.id)) {
      progress.masteredCardIds.push(card.id);
      saveProgress();
    }
    moveFlashcard(1);
  });

  document.getElementById("fc-review-btn").addEventListener("click", () => {
    const cards = getFilteredCards();
    if (cards.length === 0) return;
    const card = cards[cardIndex];
    progress.masteredCardIds = progress.masteredCardIds.filter((id) => id !== card.id);
    saveProgress();
    renderFlashcard();
  });

  // Manual transcription view
  const manualSearchEl = document.getElementById("manual-search");
  const manualContentEl = document.getElementById("manual-content");

  function highlightText(text, keyword) {
    const safe = escapeHtml(text);
    if (!keyword) return safe;
    const escapedKw = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(${escapedKw})`, "gi");
    return safe.replace(regex, "<mark>$1</mark>");
  }

  function renderManual() {
    const kw = manualSearchEl.value.trim();
    const sectionsHtml = data.manualSections
      .map((sec) => {
        const filteredItems = sec.items.filter((item) => {
          if (!kw) return true;
          const lower = kw.toLowerCase();
          return (
            item.q.toLowerCase().includes(lower) ||
            item.a.some((line) => line.toLowerCase().includes(lower))
          );
        });

        if (filteredItems.length === 0) return "";

        const itemsHtml = filteredItems
          .map(
            (item) => `
            <div class="manual-item">
              <div class="manual-q">${highlightText(item.q, kw)}</div>
              <div class="manual-a">
                ${item.a.map((line) => `<p>${highlightText(line, kw)}</p>`).join("")}
              </div>
            </div>
          `
          )
          .join("");

        return `
          <div class="card manual-section-card">
            <h3>${escapeHtml(sec.title)}</h3>
            ${itemsHtml}
          </div>
        `;
      })
      .filter(Boolean)
      .join("");

    manualContentEl.innerHTML =
      sectionsHtml || `<div class="card"><p class="muted">「${escapeHtml(kw)}」に一致する項目が見つかりませんでした。</p></div>`;
  }

  manualSearchEl.addEventListener("input", renderManual);

  // Initial render
  renderSetupStats();
  renderFlashcard();
  renderManual();
})();
