(() => {
  "use strict";

  const DATA = window.GUIDE_DATA;
  if (!DATA) return;

  const ROLE_ORDER = ["student", "teacher", "parent"];
  const STORAGE_KEY_SC = "dosun_ai_guide_selfcheck_v1";
  const STORAGE_KEY_QUIZ = "dosun_ai_guide_quiz_v1";

  const state = {
    activePage: "gate",
    activeRole: "student",
    activeModule: "guides",

    // FAQ 상태
    faqViewMode: "wheel", // 'wheel' | 'list'
    faqSearch: "",
    faqCommonTag: "전체",
    faqKeyword: "",
    wheelPos: 0,
    wheelTarget: 0,
    wheelRaf: null,
    openedFaqId: null,

    // 자기점검 상태 & 실행 취소 스택
    selfCheckAnswers: loadJSON(STORAGE_KEY_SC, { student: {}, teacher: {}, parent: {} }),
    undoStack: [],
    undoTimer: null,
    isSavingSc: false,

    // 퀴즈 상태
    quizMode: "learn", // 'learn' | 'exam'
    activeMissionId: "agency",
    quizStepIndex: 0,
    quizSessionAnswers: {}, // { [qId]: selectedIndex }
    quizCompletedMissions: loadJSON(STORAGE_KEY_QUIZ, { student: {}, teacher: {}, parent: {} }),

    // 심화 탐색 상태
    deepFilter: "전체",
    deepQuery: "",
    lastFocusedEl: null
  };

  // =========================================================
  // 유틸리티
  // =========================================================
  function loadJSON(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function saveJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // 저장 공간 제한 무시
    }
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function isReducedMotion() {
    return (
      document.documentElement.classList.contains("reduce-motion") ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  // =========================================================
  // 초기화
  // =========================================================
  document.addEventListener("DOMContentLoaded", () => {
    renderGateValues();
    bindHeaderAndUDL();
    bindGateEvents();
    bindRoleAndModuleEvents();
    bindFaqEvents();
    bindSelfCheckEvents();
    bindQuizEvents();
    bindDeepSearchAndPdfEvents();

    // 초기 역할 데이터 렌더
    renderRoleView();
  });

  // =========================================================
  // PAGE 01 · 공통 관문 렌더링 및 전환
  // =========================================================
  function renderGateValues() {
    const macroGrid = document.getElementById("macro-values-grid");
    const coreGrid = document.getElementById("core-values-grid");

    macroGrid.innerHTML = DATA.gate.macroValues
      .map(
        (v) => `
        <article class="macro-card">
          <div class="macro-top">
            <span class="macro-icon" aria-hidden="true">${v.icon}</span>
            <h3 class="macro-name">${escapeHTML(v.name)}</h3>
          </div>
          <p class="macro-short">${escapeHTML(v.short)}</p>
          <p class="macro-original">${escapeHTML(v.original)}</p>
        </article>
      `
      )
      .join("");

    coreGrid.innerHTML = DATA.gate.coreValues
      .map(
        (v) => `
        <div
          class="promise-flip-card"
          role="button"
          tabindex="0"
          aria-pressed="false"
          aria-label="${escapeHTML(v.num)} ${escapeHTML(v.name)} 약속 카드. 클릭하면 뒤집혀서 원문 내용이 보입니다."
          style="--val-color: ${v.color};"
        >
          <div class="promise-flip-inner">
            <div class="promise-face promise-face-front">
              <div class="promise-front-top">
                <span class="promise-num-badge">${escapeHTML(v.num)}</span>
                <span class="source-caption" style="color:#fde68a;">p.${v.page}</span>
              </div>
              <div class="promise-front-center">
                <h3 class="promise-front-title">${escapeHTML(v.name)}</h3>
                <p class="promise-front-sub">${escapeHTML(v.short)}</p>
              </div>
              <div class="promise-flip-cue">
                <span>악보 뒤집어 보기</span>
                <span class="btn-arrow" aria-hidden="true">↻</span>
              </div>
            </div>

            <div class="promise-face promise-face-back">
              <div>
                <div class="promise-back-head">
                  <h3 class="promise-back-title">${escapeHTML(v.num)} · ${escapeHTML(v.name)}</h3>
                  <span style="font-size:0.78rem; color:#94a3b8;">앞면 ↻</span>
                </div>
                <p class="promise-back-short">${escapeHTML(v.short)}</p>
                <p class="promise-back-original">${escapeHTML(v.original)}</p>
              </div>
              <div class="promise-back-footer">
                <span class="source-caption" style="color:#94a3b8;">서울특별시교육청 v1.0</span>
                <button type="button" class="source-pill source-pill-dark" data-open-pdf="${v.page}">
                  <span>원문 p.${v.page}</span>
                  <span class="btn-arrow" aria-hidden="true">→</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      `
      )
      .join("");

    coreGrid.querySelectorAll(".promise-flip-card").forEach((card) => {
      const toggleFlip = () => {
        const next = !card.classList.contains("is-flipped");
        card.classList.toggle("is-flipped", next);
        card.setAttribute("aria-pressed", String(next));
      };
      card.addEventListener("click", (e) => {
        if (e.target.closest("[data-open-pdf]")) return;
        toggleFlip();
      });
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          toggleFlip();
        }
      });
    });
  }

  function switchPage(pageName) {
    state.activePage = pageName;
    const gateSec = document.getElementById("page-gate");
    const guideSec = document.getElementById("page-guide");
    const gateBtn = document.getElementById("nav-gate-btn");
    const guideBtn = document.getElementById("nav-guide-btn");

    const isGate = pageName === "gate";
    gateSec.hidden = !isGate;
    gateSec.classList.toggle("is-active", isGate);
    guideSec.hidden = isGate;
    guideSec.classList.toggle("is-active", !isGate);

    gateBtn.classList.toggle("is-active", isGate);
    gateBtn.setAttribute("aria-selected", String(isGate));
    guideBtn.classList.toggle("is-active", !isGate);
    guideBtn.setAttribute("aria-selected", String(!isGate));

    window.scrollTo({ top: 0, behavior: isReducedMotion() ? "auto" : "smooth" });
  }

  function bindGateEvents() {
    document.getElementById("brand-home-btn").addEventListener("click", () => switchPage("gate"));
    document.getElementById("nav-gate-btn").addEventListener("click", () => switchPage("gate"));
    document.getElementById("nav-guide-btn").addEventListener("click", () => switchPage("guide"));
    const gateEnterBtn = document.getElementById("gate-enter-btn");
    if (gateEnterBtn) {
      gateEnterBtn.addEventListener("click", () => switchPage("guide"));
    }

    document.querySelectorAll("[data-enter-role]").forEach((btn) => {
      btn.addEventListener("click", () => {
        setRole(btn.dataset.enterRole);
        switchPage("guide");
      });
    });

    // 마우스 따라다니는 악기 클릭 안내 툴팁
    const stage = document.getElementById("ensemble-stage");
    const tip = document.getElementById("mouse-follow-tip");
    if (stage && tip) {
      const roleTipMap = {
        teacher: "🎹 피아노(교사) 클릭 → 교사 가이드로 이동합니다",
        parent: "🎻 첼로(학부모) 클릭 → 학부모 가이드로 이동합니다",
        student: "🎶 클라리넷(학생) 클릭 → 학생 가이드로 이동합니다"
      };

      stage.addEventListener("pointermove", (e) => {
        if (e.pointerType && e.pointerType !== "mouse") return;
        const rect = stage.getBoundingClientRect();
        const inst = e.target.closest(".instrument-actor");
        tip.textContent = inst
          ? roleTipMap[inst.dataset.enterRole] || "클릭하면 해당 가이드로 이동합니다"
          : "각 악기를 클릭하면 해당 역할 가이드로 이동합니다";
        tip.hidden = false;

        const maxX = Math.max(12, rect.width - tip.offsetWidth - 12);
        const maxY = Math.max(12, rect.height - tip.offsetHeight - 12);
        const x = Math.max(12, Math.min(maxX, e.clientX - rect.left + 16));
        const y = Math.max(12, Math.min(maxY, e.clientY - rect.top + 18));
        tip.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      });

      stage.addEventListener("pointerleave", () => {
        tip.hidden = true;
      });
    }

    document.addEventListener("click", (e) => {
      const pdfTrigger = e.target.closest("[data-open-pdf]");
      if (pdfTrigger) {
        const page = Number(pdfTrigger.dataset.openPdf) || 1;
        openPdfModal(page, pdfTrigger);
      }
    });
  }

  // =========================================================
  // UDL 접근성 & 읽기 도구 (글자 크기, 밝기 슬라이더, TTS, 동작 줄이기)
  // =========================================================
  function bindHeaderAndUDL() {
    const udlToggle = document.getElementById("udl-toggle-btn");
    const udlPanel = document.getElementById("udl-panel");

    udlToggle.addEventListener("click", () => {
      const willOpen = udlPanel.hidden;
      udlPanel.hidden = !willOpen;
      udlToggle.setAttribute("aria-expanded", String(willOpen));
    });

    // 글자 크기
    document.querySelectorAll("[data-font-scale]").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.documentElement.style.setProperty("--font-scale", btn.dataset.fontScale);
        document.querySelectorAll("[data-font-scale]").forEach((b) => b.classList.remove("is-active"));
        btn.classList.add("is-active");
      });
    });

    // DESIGN.md 슬라이더: 사진 밝기와 보정 수치를 동시에 변경
    const brightnessSlider = document.getElementById("brightness-slider");
    const brightnessReadout = document.getElementById("brightness-readout");
    brightnessSlider.addEventListener("input", () => {
      const val = Number(brightnessSlider.value);
      brightnessReadout.textContent = `${val}%`;
      document.documentElement.style.setProperty("--hero-brightness", String(val / 100));
    });

    // 동작 줄이기
    const reduceBtn = document.getElementById("reduce-motion-btn");
    reduceBtn.addEventListener("click", () => {
      const next = !document.documentElement.classList.contains("reduce-motion");
      document.documentElement.classList.toggle("reduce-motion", next);
      reduceBtn.setAttribute("aria-pressed", String(next));
      reduceBtn.textContent = `동작 줄이기: ${next ? "켜짐" : "꺼짐"}`;
    });

    // 음성 읽기 (TTS)
    const ttsReadBtn = document.getElementById("tts-read-page-btn");
    const ttsStopBtn = document.getElementById("tts-stop-btn");

    ttsReadBtn.addEventListener("click", () => {
      let text = "";
      if (state.activePage === "gate") {
        text = `함께 배워 바로 써요. 피아노 교사, 첼로 학부모, 클라리넷 학생이 함께하는 다섯 가지 약속은 주도성, 합목적성, 포용성, 안전성, 투명성입니다.`;
      } else {
        const role = DATA.roles[state.activeRole];
        text = `${role.label} 가이드. ${role.subtitle}. ${role.description}`;
      }
      speakText(text);
    });

    ttsStopBtn.addEventListener("click", stopSpeaking);
  }

  function speakText(text) {
    if (!("speechSynthesis" in window)) {
      alert("이 브라우저에서는 음성 읽기(TTS)를 지원하지 않습니다.");
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = "ko-KR";
    utter.rate = 1.0;

    const stopBtn = document.getElementById("tts-stop-btn");
    utter.onstart = () => {
      stopBtn.disabled = false;
    };
    utter.onend = () => {
      stopBtn.disabled = true;
    };
    utter.onerror = () => {
      stopBtn.disabled = true;
    };
    window.speechSynthesis.speak(utter);
  }

  function stopSpeaking() {
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    document.getElementById("tts-stop-btn").disabled = true;
  }

  // =========================================================
  // PAGE 02 · 역할 선택 & 모듈 전환 (자동 슬라이드 없음)
  // =========================================================
  function bindRoleAndModuleEvents() {
    document.querySelectorAll(".role-tab").forEach((tab) => {
      tab.addEventListener("click", () => setRole(tab.dataset.role));
      tab.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          stepRole(1);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          stepRole(-1);
        }
      });
    });

    document.getElementById("role-prev-btn").addEventListener("click", () => stepRole(-1));
    document.getElementById("role-next-btn").addEventListener("click", () => stepRole(1));

    document.querySelectorAll(".module-tab").forEach((tab) => {
      tab.addEventListener("click", () => switchModule(tab.dataset.module));
    });
  }

  function stepRole(delta) {
    const idx = ROLE_ORDER.indexOf(state.activeRole);
    const nextIdx = (idx + delta + ROLE_ORDER.length) % ROLE_ORDER.length;
    setRole(ROLE_ORDER[nextIdx]);
  }

  function setRole(roleId) {
    if (!DATA.roles[roleId]) return;
    state.activeRole = roleId;
    state.faqKeyword = "";
    state.faqCommonTag = "전체";
    state.faqSearch = "";
    state.openedFaqId = null;
    state.wheelPos = 0;
    state.wheelTarget = 0;
    state.quizStepIndex = 0;
    state.quizSessionAnswers = {};
    document.getElementById("faq-search-input").value = "";
    document.getElementById("faq-search-clear").hidden = true;
    renderRoleView();
  }

  function switchModule(moduleId) {
    state.activeModule = moduleId;
    document.querySelectorAll(".module-tab").forEach((tab) => {
      const active = tab.dataset.module === moduleId;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });
    document.querySelectorAll(".module-panel").forEach((panel) => {
      const active = panel.id === `module-${moduleId}`;
      panel.hidden = !active;
      panel.classList.toggle("is-active", active);
    });
    if (moduleId === "faq") {
      layoutWheelItems();
    }
  }

  function renderRoleView() {
    const role = DATA.roles[state.activeRole];
    document.querySelectorAll(".role-tab").forEach((tab) => {
      const active = tab.dataset.role === state.activeRole;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
    });

    document.getElementById("role-badge").textContent = role.label;
    document.getElementById("role-title").textContent = role.subtitle;
    document.getElementById("role-motto").textContent = role.motto;
    document.getElementById("role-desc").textContent = role.description;
    document.getElementById("role-source-text").textContent = role.sourceText;
    document.getElementById("role-source-btn").dataset.openPdf = String(role.sourcePage);

    const roleFaqs = DATA.faqs[state.activeRole] || [];
    document.getElementById("faq-tab-count").textContent = `${roleFaqs.length} 문항`;
    document.getElementById("faq-heading").textContent = `이럴 땐 어떻게? · ${role.faqTitle}`;
    document.getElementById("faq-subtitle").textContent = role.faqSubtitle;

    renderGuidesModule();
    renderFaqTagsAndKeywords();
    renderFaqModule();
    renderSelfCheckModule();
    renderQuizModule();
  }

  // =========================================================
  // MODULE A: 핵심 가이드 7개 (아코디언)
  // =========================================================
  function renderGuidesModule() {
    const list = DATA.guides[state.activeRole] || [];
    const grid = document.getElementById("guides-grid");

    grid.innerHTML = list
      .map(
        (g, idx) => `
        <article class="guide-card" data-guide-id="${g.id}">
          <button type="button" class="guide-card-trigger" aria-expanded="false" aria-controls="guide-body-${g.id}">
            <div class="guide-card-top">
              <span class="guide-keyword">${idx + 1}. ${escapeHTML(g.keyword)}</span>
              <span class="value-pill">${escapeHTML(g.valueTag)}</span>
            </div>
            <div class="guide-headline-row">
              <span class="guide-headline">${escapeHTML(g.headline)}</span>
              <span class="btn-arrow" aria-hidden="true">▾</span>
            </div>
          </button>
          <div id="guide-body-${g.id}" class="guide-body" hidden>
            <p class="guide-detail">${escapeHTML(g.detail)}</p>
            <div class="guide-example-box">
              <strong>💡 실천 사례</strong>
              <span>${escapeHTML(g.example)}</span>
            </div>
            <div class="guide-meta-row">
              <span class="source-caption">${escapeHTML(g.source)}</span>
              <button type="button" class="source-pill" data-open-pdf="${g.page}">
                <span>원문 p.${g.page}</span>
                <span class="btn-arrow" aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        </article>
      `
      )
      .join("");

    grid.querySelectorAll(".guide-card-trigger").forEach((btn) => {
      btn.addEventListener("click", () => {
        const card = btn.closest(".guide-card");
        const body = document.getElementById(btn.getAttribute("aria-controls"));
        const isOpen = btn.getAttribute("aria-expanded") === "true";
        btn.setAttribute("aria-expanded", String(!isOpen));
        body.hidden = isOpen;
        card.classList.toggle("is-open", !isOpen);
      });
    });
  }

  // =========================================================
  // MODULE B: 이럴 땐 어떻게? (떠다니는 키워드 + 잡아서 도르륵 돌리는 중앙 클릭 휠 FAQ)
  // =========================================================
  function getFilteredFaqs() {
    const list = DATA.faqs[state.activeRole] || [];
    const q = state.faqSearch.trim().toLowerCase();

    return list.filter((item) => {
      if (state.faqCommonTag !== "전체" && item.commonTag !== state.faqCommonTag) {
        return false;
      }
      if (state.faqKeyword && !item.keywords.includes(state.faqKeyword)) {
        return false;
      }
      if (q) {
        const hay = `${item.category} ${item.commonTag} ${item.question} ${item.answer} ${item.keywords.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderFaqTagsAndKeywords() {
    const list = DATA.faqs[state.activeRole] || [];

    // 1) 공통 분류 태그 칩
    const tagSet = ["전체", ...new Set(list.map((f) => f.commonTag))];
    const chipsWrap = document.getElementById("faq-tag-chips");
    chipsWrap.innerHTML = tagSet
      .map(
        (tag) => `
        <button type="button" class="tag-chip ${state.faqCommonTag === tag ? "is-active" : ""}" data-faq-tag="${escapeHTML(tag)}">
          ${escapeHTML(tag)}
        </button>
      `
      )
      .join("");

    chipsWrap.querySelectorAll("[data-faq-tag]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.faqCommonTag = btn.dataset.faqTag;
        state.wheelPos = 0;
        state.wheelTarget = 0;
        state.openedFaqId = null;
        renderFaqTagsAndKeywords();
        renderFaqModule();
      });
    });

    // 2) 떠다니는 질문 키워드 (역할별 대표 키워드 추출)
    const kwCounts = new Map();
    list.forEach((f) => {
      f.keywords.forEach((kw) => {
        kwCounts.set(kw, (kwCounts.get(kw) || 0) + 1);
      });
    });
    const floatingKws = Array.from(kwCounts.keys()).slice(0, 14);
    const field = document.getElementById("floating-keyword-field");

    field.innerHTML = floatingKws
      .map((kw, i) => {
        const fx = ((i % 5) - 2) * 3;
        const fy = i % 2 === 0 ? -7 : 7;
        const dur = (3.4 + (i % 4) * 0.65).toFixed(2);
        const delay = ((i % 6) * -0.55).toFixed(2);
        const active = state.faqKeyword === kw;
        return `
          <button
            type="button"
            class="floating-kw-chip ${active ? "is-active" : ""}"
            data-floating-kw="${escapeHTML(kw)}"
            style="--float-x: ${fx}px; --float-y: ${fy}px; --float-dur: ${dur}s; --float-delay: ${delay}s;"
            aria-pressed="${active}"
          >
            #${escapeHTML(kw)}
          </button>
        `;
      })
      .join("");

    // 클릭 및 드래그로 키워드 잡아서 휠에 적용하기
    field.querySelectorAll(".floating-kw-chip").forEach((chip) => {
      attachFloatingKeywordInteraction(chip);
    });

    document.getElementById("active-keyword-label").textContent = state.faqKeyword
      ? `#${state.faqKeyword}`
      : "전체 질문";
    document.getElementById("clear-keyword-btn").hidden = !state.faqKeyword;
  }

  function attachFloatingKeywordInteraction(chip) {
    const kw = chip.dataset.floatingKw;
    const wheelShell = document.getElementById("faq-wheel-shell");
    let startX = 0;
    let startY = 0;
    let moved = false;

    chip.addEventListener("pointerdown", (e) => {
      startX = e.clientX;
      startY = e.clientY;
      moved = false;
      chip.setPointerCapture(e.pointerId);
      chip.classList.add("is-dragging");
    });

    chip.addEventListener("pointermove", (e) => {
      if (!chip.classList.contains("is-dragging")) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      if (Math.hypot(dx, dy) > 6) moved = true;
      chip.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.06)`;

      const rect = wheelShell.getBoundingClientRect();
      const overWheel =
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;
      wheelShell.classList.toggle("is-drop-ready", overWheel);
    });

    const endDrag = (e) => {
      if (!chip.classList.contains("is-dragging")) return;
      chip.classList.remove("is-dragging");
      chip.style.transform = "";
      wheelShell.classList.remove("is-drop-ready");

      const rect = wheelShell.getBoundingClientRect();
      const droppedOnWheel =
        moved &&
        e.clientX >= rect.left &&
        e.clientX <= rect.right &&
        e.clientY >= rect.top &&
        e.clientY <= rect.bottom;

      if (!moved || droppedOnWheel) {
        selectFloatingKeyword(kw, droppedOnWheel);
      }
    };

    chip.addEventListener("pointerup", endDrag);
    chip.addEventListener("pointercancel", endDrag);
  }

  function selectFloatingKeyword(kw, forceSelect = false) {
    state.faqKeyword = !forceSelect && state.faqKeyword === kw ? "" : kw;
    state.wheelPos = 0;
    state.wheelTarget = 0;
    state.openedFaqId = null;
    renderFaqTagsAndKeywords();
    renderFaqModule();
  }

  function renderFaqModule() {
    const items = getFilteredFaqs();
    const emptyBox = document.getElementById("faq-empty-state");
    const wheelLayout = document.getElementById("faq-wheel-layout");
    const listWrap = document.getElementById("faq-accordion-list");

    if (items.length === 0) {
      emptyBox.hidden = false;
      wheelLayout.hidden = true;
      listWrap.hidden = true;
      return;
    }

    emptyBox.hidden = true;

    if (state.faqViewMode === "list") {
      wheelLayout.hidden = true;
      listWrap.hidden = false;
      renderFaqAccordionList(items);
      return;
    }

    wheelLayout.hidden = false;
    listWrap.hidden = true;

    // 휠 인덱스 범위 보정
    state.wheelTarget = Math.max(0, Math.min(items.length - 1, state.wheelTarget));
    state.wheelPos = Math.max(0, Math.min(items.length - 1, state.wheelPos));

    const track = document.getElementById("faq-wheel-track");
    track.innerHTML = items
      .map(
        (item, idx) => `
        <button
          type="button"
          class="wheel-item"
          role="option"
          data-wheel-idx="${idx}"
          data-faq-id="${item.id}"
          aria-selected="false"
        >
          <div class="wheel-item-left">
            <span class="wheel-item-cat">${escapeHTML(item.category)}</span>
            <span class="wheel-item-q">${escapeHTML(item.question)}</span>
          </div>
          <span class="wheel-item-cta">클릭해 답변 보기 →</span>
        </button>
      `
      )
      .join("");

    track.querySelectorAll(".wheel-item").forEach((el) => {
      el.addEventListener("click", (e) => {
        if (track.dataset.wasDragged === "1") {
          e.preventDefault();
          return;
        }
        const idx = Number(el.dataset.wheelIdx);
        const centeredIdx = Math.round(state.wheelTarget);
        if (idx === centeredIdx) {
          openFaqAnswer(items[idx]);
        } else {
          snapWheelTo(idx, items.length);
        }
      });
    });

    layoutWheelItems();
    renderFaqAnswerPanel(items);
  }

  function layoutWheelItems() {
    const items = getFilteredFaqs();
    const track = document.getElementById("faq-wheel-track");
    const nodes = track.querySelectorAll(".wheel-item");
    if (!nodes.length) return;

    const centeredIdx = Math.round(state.wheelPos);
    document.getElementById("wheel-counter").textContent = `${centeredIdx + 1} / ${items.length}`;

    nodes.forEach((node, idx) => {
      const offset = idx - state.wheelPos;
      const absOff = Math.abs(offset);
      const isCenter = idx === centeredIdx && absOff < 0.45;

      if (absOff > 2.6) {
        node.style.opacity = "0";
        node.style.pointerEvents = "none";
        node.style.transform = `translate3d(0, ${offset * 82}px, 0) scale(0.75)`;
      } else {
        const y = offset * 82;
        const scale = Math.max(0.76, 1 - absOff * 0.11);
        const rotX = Math.max(-48, Math.min(48, offset * -18));
        const opacity = Math.max(0.18, 1 - absOff * 0.34);

        node.style.opacity = opacity.toFixed(3);
        node.style.pointerEvents = "auto";
        node.style.zIndex = String(10 - Math.round(absOff));
        node.style.transform = isReducedMotion()
          ? `translate3d(0, ${y}px, 0) scale(${scale.toFixed(3)})`
          : `translate3d(0, ${y}px, 0) rotateX(${rotX.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
      }

      node.classList.toggle("is-center", isCenter);
      node.setAttribute("aria-selected", String(isCenter));
    });
  }

  function animateWheel() {
    const diff = state.wheelTarget - state.wheelPos;
    if (Math.abs(diff) < 0.008 || isReducedMotion()) {
      state.wheelPos = state.wheelTarget;
      layoutWheelItems();
      state.wheelRaf = null;
      return;
    }
    state.wheelPos += diff * 0.22;
    layoutWheelItems();
    state.wheelRaf = requestAnimationFrame(animateWheel);
  }

  function snapWheelTo(targetIdx, totalLen) {
    const maxIdx = Math.max(0, totalLen - 1);
    state.wheelTarget = Math.max(0, Math.min(maxIdx, targetIdx));
    if (!state.wheelRaf) {
      state.wheelRaf = requestAnimationFrame(animateWheel);
    }
  }

  function openFaqAnswer(faq) {
    if (!faq) return;
    state.openedFaqId = faq.id;
    const placeholder = document.getElementById("faq-answer-placeholder");
    const content = document.getElementById("faq-answer-content");

    placeholder.hidden = true;
    content.hidden = false;
    // 애니메이션 재실행으로 즉각적인 피드백 제공
    content.style.animation = "none";
    void content.offsetWidth;
    content.style.animation = "";

    document.getElementById("ans-cat-badge").textContent = faq.category;
    document.getElementById("ans-tag-badge").textContent = faq.commonTag;
    document.getElementById("ans-question").textContent = `Q. ${faq.question}`;
    document.getElementById("ans-core-text").textContent = faq.answer;
    document.getElementById("ans-criteria-text").textContent = faq.criteria;
    document.getElementById("ans-example-text").textContent = faq.example;
    document.getElementById("ans-source-text").textContent = `출처: ${faq.source}`;
    document.getElementById("ans-pdf-label").textContent = `원문 p.${faq.page}`;
    document.getElementById("ans-pdf-btn").dataset.openPdf = String(faq.page);
    document.getElementById("ans-goto-quiz-btn").dataset.missionTarget = faq.linkedMission;

    if (window.innerWidth <= 900) {
      document.getElementById("faq-answer-panel").scrollIntoView({
        behavior: isReducedMotion() ? "auto" : "smooth",
        block: "nearest"
      });
    }
  }

  function renderFaqAnswerPanel(items) {
    const placeholder = document.getElementById("faq-answer-placeholder");
    const content = document.getElementById("faq-answer-content");
    const found = items.find((i) => i.id === state.openedFaqId);

    if (found) {
      openFaqAnswer(found);
    } else {
      placeholder.hidden = false;
      content.hidden = true;
    }
  }

  function renderFaqAccordionList(items) {
    const listWrap = document.getElementById("faq-accordion-list");
    listWrap.innerHTML = items
      .map(
        (f) => `
        <article class="faq-acc-item">
          <button type="button" class="faq-acc-trigger" aria-expanded="false" aria-controls="acc-body-${f.id}">
            <span><span class="cat-badge">${escapeHTML(f.category)}</span> Q. ${escapeHTML(f.question)}</span>
            <span class="btn-arrow" aria-hidden="true">▾</span>
          </button>
          <div id="acc-body-${f.id}" class="faq-acc-body" hidden>
            <p><strong>핵심 답변:</strong> ${escapeHTML(f.answer)}</p>
            <p><strong>판단 기준:</strong> ${escapeHTML(f.criteria)}</p>
            <p><strong>사례:</strong> ${escapeHTML(f.example)}</p>
            <div class="ans-source-row">
              <span class="source-caption">${escapeHTML(f.source)}</span>
              <button type="button" class="source-pill" data-open-pdf="${f.page}">
                <span>원문 p.${f.page}</span><span class="btn-arrow" aria-hidden="true">→</span>
              </button>
            </div>
          </div>
        </article>
      `
      )
      .join("");

    listWrap.querySelectorAll(".faq-acc-trigger").forEach((btn) => {
      btn.addEventListener("click", () => {
        const body = document.getElementById(btn.getAttribute("aria-controls"));
        const isOpen = btn.getAttribute("aria-expanded") === "true";
        btn.setAttribute("aria-expanded", String(!isOpen));
        body.hidden = isOpen;
      });
    });
  }

  function bindFaqEvents() {
    const viewport = document.getElementById("faq-wheel-viewport");
    const track = document.getElementById("faq-wheel-track");

    // 1) 마우스 휠 도르륵 회전
    let wheelAccum = 0;
    viewport.addEventListener(
      "wheel",
      (e) => {
        const items = getFilteredFaqs();
        if (items.length <= 1) return;
        e.preventDefault();

        wheelAccum += e.deltaY;
        if (Math.abs(wheelAccum) >= 28) {
          const step = wheelAccum > 0 ? 1 : -1;
          wheelAccum = 0;
          snapWheelTo(Math.round(state.wheelTarget) + step, items.length);
        }
      },
      { passive: false }
    );

    // 2) 잡아서(Grab) 드래그 회전
    let dragging = false;
    let dragStartY = 0;
    let dragStartPos = 0;
    let dragDeltaMax = 0;

    viewport.addEventListener("pointerdown", (e) => {
      const items = getFilteredFaqs();
      if (!items.length) return;
      dragging = true;
      dragStartY = e.clientY;
      dragStartPos = state.wheelPos;
      dragDeltaMax = 0;
      track.dataset.wasDragged = "0";
      viewport.classList.add("is-grabbing");
      viewport.setPointerCapture(e.pointerId);
    });

    viewport.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const items = getFilteredFaqs();
      const dy = e.clientY - dragStartY;
      dragDeltaMax = Math.max(dragDeltaMax, Math.abs(dy));
      if (dragDeltaMax > 7) {
        track.dataset.wasDragged = "1";
      }
      const nextPos = Math.max(0, Math.min(items.length - 1, dragStartPos - dy / 76));
      state.wheelPos = nextPos;
      state.wheelTarget = nextPos;
      layoutWheelItems();
    });

    const releaseWheel = () => {
      if (!dragging) return;
      dragging = false;
      viewport.classList.remove("is-grabbing");
      const items = getFilteredFaqs();
      snapWheelTo(Math.round(state.wheelPos), items.length);
      setTimeout(() => {
        track.dataset.wasDragged = "0";
      }, 60);
    };

    viewport.addEventListener("pointerup", releaseWheel);
    viewport.addEventListener("pointercancel", releaseWheel);

    // 3) 키보드 조작 (ArrowUp / ArrowDown / Enter)
    viewport.addEventListener("keydown", (e) => {
      const items = getFilteredFaqs();
      if (!items.length) return;
      if (e.key === "ArrowDown") {
        e.preventDefault();
        snapWheelTo(Math.round(state.wheelTarget) + 1, items.length);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        snapWheelTo(Math.round(state.wheelTarget) - 1, items.length);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openFaqAnswer(items[Math.round(state.wheelTarget)]);
      }
    });

    // 4) 상하 버튼 & 중앙 바로 열기
    document.getElementById("wheel-up-btn").addEventListener("click", () => {
      const items = getFilteredFaqs();
      snapWheelTo(Math.round(state.wheelTarget) - 1, items.length);
    });
    document.getElementById("wheel-down-btn").addEventListener("click", () => {
      const items = getFilteredFaqs();
      snapWheelTo(Math.round(state.wheelTarget) + 1, items.length);
    });
    document.getElementById("open-center-faq-btn").addEventListener("click", () => {
      const items = getFilteredFaqs();
      const idx = Math.round(state.wheelTarget);
      openFaqAnswer(items[idx]);
    });

    // 5) 답변 패널 내부 버튼 (닫기, 듣기, 미션/자기점검 연계)
    document.getElementById("ans-close-btn").addEventListener("click", () => {
      state.openedFaqId = null;
      document.getElementById("faq-answer-placeholder").hidden = false;
      document.getElementById("faq-answer-content").hidden = true;
    });

    document.getElementById("ans-tts-btn").addEventListener("click", () => {
      const q = document.getElementById("ans-question").textContent;
      const a = document.getElementById("ans-core-text").textContent;
      const c = document.getElementById("ans-criteria-text").textContent;
      speakText(`${q}. 핵심 답변. ${a}. 판단 기준. ${c}`);
    });

    document.getElementById("ans-goto-quiz-btn").addEventListener("click", (e) => {
      const targetMission = e.currentTarget.dataset.missionTarget || "agency";
      state.activeMissionId = targetMission;
      state.quizStepIndex = 0;
      state.quizSessionAnswers = {};
      renderQuizModule();
      switchModule("quiz");
    });

    document.getElementById("ans-goto-selfcheck-btn").addEventListener("click", () => {
      switchModule("selfcheck");
    });

    // 6) 검색, 키워드 초기화, 보기 모드 전환
    const searchInput = document.getElementById("faq-search-input");
    const searchClear = document.getElementById("faq-search-clear");

    searchInput.addEventListener("input", () => {
      state.faqSearch = searchInput.value;
      searchClear.hidden = !searchInput.value;
      state.wheelPos = 0;
      state.wheelTarget = 0;
      state.openedFaqId = null;
      renderFaqModule();
    });

    searchClear.addEventListener("click", () => {
      searchInput.value = "";
      state.faqSearch = "";
      searchClear.hidden = true;
      renderFaqModule();
    });

    document.getElementById("clear-keyword-btn").addEventListener("click", () => {
      state.faqKeyword = "";
      state.wheelPos = 0;
      state.wheelTarget = 0;
      renderFaqTagsAndKeywords();
      renderFaqModule();
    });

    document.getElementById("faq-reset-filter-btn").addEventListener("click", () => {
      state.faqSearch = "";
      state.faqKeyword = "";
      state.faqCommonTag = "전체";
      searchInput.value = "";
      searchClear.hidden = true;
      state.wheelPos = 0;
      state.wheelTarget = 0;
      renderFaqTagsAndKeywords();
      renderFaqModule();
    });

    const wheelBtn = document.getElementById("faq-mode-wheel-btn");
    const listBtn = document.getElementById("faq-mode-list-btn");
    wheelBtn.addEventListener("click", () => {
      state.faqViewMode = "wheel";
      wheelBtn.classList.add("is-active");
      wheelBtn.setAttribute("aria-pressed", "true");
      listBtn.classList.remove("is-active");
      listBtn.setAttribute("aria-pressed", "false");
      renderFaqModule();
    });
    listBtn.addEventListener("click", () => {
      state.faqViewMode = "list";
      listBtn.classList.add("is-active");
      listBtn.setAttribute("aria-pressed", "true");
      wheelBtn.classList.remove("is-active");
      wheelBtn.setAttribute("aria-pressed", "false");
      renderFaqModule();
    });
  }

  // =========================================================
  // MODULE C: 자기점검 (3단계 + 즉각 반응 + 오류 안내 + 실행 취소)
  // =========================================================
  function renderSelfCheckModule() {
    const items = DATA.selfCheck[state.activeRole] || [];
    const answers = state.selfCheckAnswers[state.activeRole] || {};
    const listWrap = document.getElementById("selfcheck-list");

    const answeredCount = items.filter((it) => Boolean(answers[it.id])).length;
    document.getElementById("sc-count-text").textContent = `${answeredCount} / ${items.length}`;
    document.getElementById("sc-progress-fill").style.width = `${(answeredCount / items.length) * 100}%`;
    document.getElementById("sc-source-text").textContent = DATA.selfCheck.sourceText;

    listWrap.innerHTML = items
      .map((item) => {
        const current = answers[item.id] || "";
        return `
          <div class="sc-item" id="sc-row-${item.id}">
            <div class="sc-item-info">
              <span class="value-pill">${escapeHTML(item.value)}</span>
              <span class="sc-item-text">${escapeHTML(item.text)}</span>
            </div>
            <div class="sc-options" role="group" aria-label="${escapeHTML(item.text)} 응답 선택">
              <button type="button" class="sc-choice-btn ${current === "good" ? "is-selected" : ""}" data-sc-id="${item.id}" data-state="good" aria-pressed="${current === "good"}">실천 중</button>
              <button type="button" class="sc-choice-btn ${current === "effort" ? "is-selected" : ""}" data-sc-id="${item.id}" data-state="effort" aria-pressed="${current === "effort"}">노력 중</button>
              <button type="button" class="sc-choice-btn ${current === "hard" ? "is-selected" : ""}" data-sc-id="${item.id}" data-state="hard" aria-pressed="${current === "hard"}">아직 어려움</button>
            </div>
          </div>
        `;
      })
      .join("");

    listWrap.querySelectorAll(".sc-choice-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.scId;
        const val = btn.dataset.state;
        state.selfCheckAnswers[state.activeRole][id] = val;
        saveJSON(STORAGE_KEY_SC, state.selfCheckAnswers);
        document.getElementById("sc-form-error").hidden = true;
        document.getElementById("sc-saved-banner").hidden = true;
        renderSelfCheckModule();
      });
    });

    // 5대 가치별 실천 균형 바
    const scoreMap = { good: 100, effort: 60, hard: 25 };
    const valueNames = ["주도성", "합목적성", "포용성", "안전성", "투명성"];
    const barsWrap = document.getElementById("sc-value-bars");
    barsWrap.innerHTML = valueNames
      .map((valName) => {
        const related = items.filter((it) => it.value === valName);
        const scores = related.map((it) => scoreMap[answers[it.id]] || 0);
        const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0;
        return `
          <div class="sc-val-bar-box">
            <div class="sc-val-bar-top">
              <span>${valName}</span>
              <span>${avg}%</span>
            </div>
            <div class="sc-val-track">
              <div class="sc-val-fill" style="width: ${avg}%;"></div>
            </div>
          </div>
        `;
      })
      .join("");
  }

  function bindSelfCheckEvents() {
    const saveBtn = document.getElementById("sc-save-btn");
    const saveLabel = document.getElementById("sc-save-label");
    const errorBox = document.getElementById("sc-form-error");
    const savedBanner = document.getElementById("sc-saved-banner");

    saveBtn.addEventListener("click", () => {
      if (state.isSavingSc) return; // 중복 제출 방지
      const items = DATA.selfCheck[state.activeRole] || [];
      const answers = state.selfCheckAnswers[state.activeRole] || {};
      const missing = items.find((it) => !answers[it.id]);

      if (missing) {
        errorBox.hidden = false;
        errorBox.textContent = `아직 응답하지 않은 문항이 있습니다: "${missing.text}" 항목에서 실천 상태를 선택해 주세요.`;
        const row = document.getElementById(`sc-row-${missing.id}`);
        row.classList.add("has-error");
        const firstBtn = row.querySelector(".sc-choice-btn");
        if (firstBtn) firstBtn.focus();
        return;
      }

      // 즉각적인 반응: 처리 중 표시 → 완료 체크
      state.isSavingSc = true;
      saveBtn.disabled = true;
      saveLabel.textContent = "점검 결과 저장 중...";

      setTimeout(() => {
        saveJSON(STORAGE_KEY_SC, state.selfCheckAnswers);
        state.isSavingSc = false;
        saveBtn.disabled = false;
        saveLabel.textContent = "나의 실천 기록 확인하기";
        savedBanner.hidden = false;
      }, 280);
    });

    // 다시 점검하기 + 실행 취소(Undo) 제공
    document.getElementById("sc-reset-btn").addEventListener("click", () => {
      const currentCopy = { ...(state.selfCheckAnswers[state.activeRole] || {}) };
      if (Object.keys(currentCopy).length === 0) return;

      state.undoStack.push({ role: state.activeRole, data: currentCopy });
      state.selfCheckAnswers[state.activeRole] = {};
      saveJSON(STORAGE_KEY_SC, state.selfCheckAnswers);
      savedBanner.hidden = true;
      errorBox.hidden = true;
      renderSelfCheckModule();
      showUndoToast(`${DATA.roles[state.activeRole].label} 자기점검 응답을 초기화했습니다.`);
    });

    document.getElementById("undo-toast-btn").addEventListener("click", () => {
      if (!state.undoStack.length) return;
      // 연속 삭제도 묶어서 복구할 수 있도록 직전 스택 전체 또는 최신 복원
      while (state.undoStack.length > 0) {
        const snap = state.undoStack.pop();
        state.selfCheckAnswers[snap.role] = { ...snap.data, ...state.selfCheckAnswers[snap.role] };
      }
      saveJSON(STORAGE_KEY_SC, state.selfCheckAnswers);
      document.getElementById("undo-toast").hidden = true;
      renderSelfCheckModule();
    });
  }

  function showUndoToast(message) {
    const toast = document.getElementById("undo-toast");
    document.getElementById("undo-toast-msg").textContent = message;
    toast.hidden = false;
    if (state.undoTimer) clearTimeout(state.undoTimer);
    state.undoTimer = setTimeout(() => {
      toast.hidden = true;
    }, 6500);
  }

  // =========================================================
  // MODULE D: 게임형 퀴즈 — AI 실천 미션 (45문항, 학습/평가 모드, 오버슈트 티켓)
  // =========================================================
  function renderQuizModule() {
    const missionsGrid = document.getElementById("mission-cards-grid");
    const completedMap = state.quizCompletedMissions[state.activeRole] || {};

    missionsGrid.innerHTML = DATA.missionsMeta
      .map((m) => {
        const isActive = state.activeMissionId === m.id;
        const result = completedMap[m.id];
        const statusText = result
          ? `완료 · ${result.score}/${result.total} 정답`
          : isActive
          ? "진행 중"
          : "도전 대기";
        return `
          <button
            type="button"
            class="mission-card ${isActive ? "is-active" : ""} ${result ? "is-done" : ""}"
            data-mission-id="${m.id}"
          >
            <span class="mission-code">${escapeHTML(m.code)}</span>
            <strong class="mission-title">${escapeHTML(m.title)}</strong>
            <span class="mission-status">${statusText}</span>
          </button>
        `;
      })
      .join("");

    missionsGrid.querySelectorAll(".mission-card").forEach((card) => {
      card.addEventListener("click", () => {
        state.activeMissionId = card.dataset.missionId;
        state.quizStepIndex = 0;
        state.quizSessionAnswers = {};
        renderQuizModule();
      });
    });

    renderQuizArena();
  }

  function renderQuizArena() {
    const arenaInner = document.getElementById("quiz-arena-inner");
    const questions = (DATA.quizzes[state.activeRole] || {})[state.activeMissionId] || [];
    const missionMeta = DATA.missionsMeta.find((m) => m.id === state.activeMissionId);

    if (!questions.length) {
      arenaInner.innerHTML = "<p>문항을 불러오는 중입니다.</p>";
      return;
    }

    // 모든 문항 완료 화면 (오버슈트 티켓)
    if (state.quizStepIndex >= questions.length) {
      let score = 0;
      const reviewHtml = questions
        .map((q, i) => {
          const picked = state.quizSessionAnswers[q.id];
          const ok = picked === q.correctIndex;
          if (ok) score += 1;
          return `
            <div class="ans-section" style="text-align:left;">
              <span class="ans-label">문항 ${i + 1} · ${ok ? "✅ 정답" : "💡 다시 확인"}</span>
              <p><strong>${escapeHTML(q.prompt)}</strong></p>
              <p style="margin-top:4px; color:var(--text-muted);">${escapeHTML(q.explanation)}</p>
            </div>
          `;
        })
        .join("");

      state.quizCompletedMissions[state.activeRole][state.activeMissionId] = {
        score,
        total: questions.length
      };
      saveJSON(STORAGE_KEY_QUIZ, state.quizCompletedMissions);

      // 미션 카드 상태 즉시 갱신
      document.querySelectorAll(".mission-card").forEach((card) => {
        const mId = card.dataset.missionId;
        const res = state.quizCompletedMissions[state.activeRole][mId];
        if (res) {
          card.classList.add("is-done");
          card.querySelector(".mission-status").textContent = `완료 · ${res.score}/${res.total} 정답`;
        }
      });

      arenaInner.innerHTML = `
        <div class="mission-ticket">
          <span class="value-pill">${escapeHTML(missionMeta.code)} 완료!</span>
          <h4 style="margin:10px 0 6px; font-size:1.35rem;">🏅 '${escapeHTML(missionMeta.title)}' 미션 인증 티켓</h4>
          <p style="margin:0 0 16px;">${DATA.roles[state.activeRole].label} 역할로 <strong>${questions.length}문항 중 ${score}문항</strong>을 맞혔습니다.</p>
          <div style="display:flex; flex-direction:column; gap:10px; margin-bottom:18px;">
            ${reviewHtml}
          </div>
          <div style="display:flex; justify-content:center; gap:10px; flex-wrap:wrap;">
            <button type="button" id="quiz-retry-btn" class="btn-secondary-outline">다시 도전하기</button>
            <button type="button" id="quiz-next-mission-btn" class="btn-primary-cta">
              <span>다음 미션으로</span><span class="btn-arrow" aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      `;

      document.getElementById("quiz-retry-btn").addEventListener("click", () => {
        state.quizStepIndex = 0;
        state.quizSessionAnswers = {};
        renderQuizArena();
      });

      document.getElementById("quiz-next-mission-btn").addEventListener("click", () => {
        const curIdx = DATA.missionsMeta.findIndex((m) => m.id === state.activeMissionId);
        const nextMeta = DATA.missionsMeta[(curIdx + 1) % DATA.missionsMeta.length];
        state.activeMissionId = nextMeta.id;
        state.quizStepIndex = 0;
        state.quizSessionAnswers = {};
        renderQuizModule();
      });
      return;
    }

    const q = questions[state.quizStepIndex];
    const selected = state.quizSessionAnswers[q.id];
    const hasAnswered = selected !== undefined;

    const dotsHtml = questions
      .map((item, idx) => {
        const cls =
          idx === state.quizStepIndex
            ? "is-current"
            : state.quizSessionAnswers[item.id] !== undefined
            ? "is-finished"
            : "";
        return `<span class="step-dot ${cls}">STEP ${idx + 1}</span>`;
      })
      .join("");

    arenaInner.innerHTML = `
      <div class="quiz-step-row">
        <div class="quiz-step-dots">${dotsHtml}</div>
        <span class="cat-badge">${escapeHTML(q.type)}</span>
      </div>

      <h4 class="quiz-prompt">${escapeHTML(q.prompt)}</h4>

      ${
        state.quizMode === "learn"
          ? `<div class="quiz-hint-box">💡 <strong>힌트:</strong> ${escapeHTML(q.hint)}</div>`
          : ""
      }

      <div class="quiz-options">
        ${q.options
          .map((opt, idx) => {
            let cls = "";
            if (hasAnswered) {
              if (state.quizMode === "learn") {
                if (idx === q.correctIndex) cls = "is-correct";
                else if (idx === selected) cls = "is-wrong";
              } else if (idx === selected) {
                cls = "is-selected";
              }
            }
            const disabled = state.quizMode === "learn" && hasAnswered ? "disabled" : "";
            return `
              <button type="button" class="quiz-opt-btn ${cls}" data-opt-idx="${idx}" ${disabled}>
                <span>${idx + 1}.</span>
                <span>${escapeHTML(opt)}</span>
              </button>
            `;
          })
          .join("")}
      </div>

      ${
        state.quizMode === "learn" && hasAnswered
          ? `
            <div class="quiz-feedback-box">
              <strong>${selected === q.correctIndex ? "🎉 정답입니다!" : "💡 아쉽네요! 다시 확인해 봐요."}</strong>
              <p style="margin:6px 0 8px;">${escapeHTML(q.explanation)}</p>
              <button type="button" class="source-pill" data-open-pdf="${q.page}">
                <span>근거 원문 p.${q.page}</span><span class="btn-arrow" aria-hidden="true">→</span>
              </button>
            </div>
          `
          : ""
      }

      <div style="display:flex; justify-content:space-between; align-items:center; gap:10px;">
        <span class="source-caption">${escapeHTML(missionMeta.code)} · ${state.quizStepIndex + 1} / ${questions.length}</span>
        <button type="button" id="quiz-next-step-btn" class="btn-primary-cta" ${hasAnswered ? "" : "disabled"}>
          <span>${state.quizStepIndex === questions.length - 1 ? "결과 확인하기" : "다음 문제"}</span>
          <span class="btn-arrow" aria-hidden="true">→</span>
        </button>
      </div>
    `;

    arenaInner.querySelectorAll(".quiz-opt-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.quizSessionAnswers[q.id] = Number(btn.dataset.optIdx);
        renderQuizArena();
      });
    });

    document.getElementById("quiz-next-step-btn").addEventListener("click", () => {
      state.quizStepIndex += 1;
      renderQuizArena();
    });
  }

  function bindQuizEvents() {
    document.querySelectorAll("[data-quiz-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.quizMode = btn.dataset.quizMode;
        document.querySelectorAll("[data-quiz-mode]").forEach((b) => {
          const active = b.dataset.quizMode === state.quizMode;
          b.classList.toggle("is-active", active);
          b.setAttribute("aria-pressed", String(active));
        });
        state.quizStepIndex = 0;
        state.quizSessionAnswers = {};
        renderQuizArena();
      });
    });
  }

  // =========================================================
  // 보조 기능: 심화 탐색 · 자료실 & PDF 원문 뷰어
  // =========================================================
  function bindDeepSearchAndPdfEvents() {
    const deepModal = document.getElementById("deep-search-modal");
    const openBtn = document.getElementById("deep-search-open-btn");
    const closeBtn = document.getElementById("deep-search-close-btn");
    const input = document.getElementById("deep-search-input");
    const clearBtn = document.getElementById("deep-search-clear-btn");

    openBtn.addEventListener("click", () => {
      state.lastFocusedEl = openBtn;
      deepModal.hidden = false;
      renderDeepResults();
      input.focus();
    });

    closeBtn.addEventListener("click", () => {
      deepModal.hidden = true;
      if (state.lastFocusedEl) state.lastFocusedEl.focus();
    });

    deepModal.addEventListener("click", (e) => {
      if (e.target === deepModal) {
        deepModal.hidden = true;
      }
    });

    input.addEventListener("input", () => {
      state.deepQuery = input.value;
      clearBtn.hidden = !input.value;
      renderDeepResults();
    });

    clearBtn.addEventListener("click", () => {
      input.value = "";
      state.deepQuery = "";
      clearBtn.hidden = true;
      renderDeepResults();
    });

    document.querySelectorAll("[data-res-filter]").forEach((chip) => {
      chip.addEventListener("click", () => {
        state.deepFilter = chip.dataset.resFilter;
        document.querySelectorAll("[data-res-filter]").forEach((c) => {
          c.classList.toggle("is-active", c.dataset.resFilter === state.deepFilter);
        });
        renderDeepResults();
      });
    });

    document.getElementById("deep-reset-btn").addEventListener("click", () => {
      state.deepFilter = "전체";
      state.deepQuery = "";
      input.value = "";
      clearBtn.hidden = true;
      document.querySelectorAll("[data-res-filter]").forEach((c) => {
        c.classList.toggle("is-active", c.dataset.resFilter === "전체");
      });
      renderDeepResults();
    });

    // PDF 모달 닫기
    const pdfModal = document.getElementById("pdf-modal");
    document.getElementById("pdf-close-btn").addEventListener("click", () => {
      pdfModal.hidden = true;
      document.getElementById("pdf-iframe").src = "";
    });
    pdfModal.addEventListener("click", (e) => {
      if (e.target === pdfModal) {
        pdfModal.hidden = true;
        document.getElementById("pdf-iframe").src = "";
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!pdfModal.hidden) {
          pdfModal.hidden = true;
          document.getElementById("pdf-iframe").src = "";
        } else if (!deepModal.hidden) {
          deepModal.hidden = true;
        }
      }
    });
  }

  function renderDeepResults() {
    const q = state.deepQuery.trim().toLowerCase();
    const list = DATA.resources.filter((res) => {
      if (state.deepFilter !== "전체" && res.filter !== state.deepFilter) return false;
      if (q) {
        const hay = `${res.title} ${res.summary} ${res.keywords.join(" ")} ${res.details.join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    document.getElementById("deep-count-text").textContent = `${list.length}개의 자료`;
    const wrap = document.getElementById("deep-results-list");
    const empty = document.getElementById("deep-empty-state");

    if (list.length === 0) {
      wrap.hidden = true;
      empty.hidden = false;
      return;
    }

    wrap.hidden = false;
    empty.hidden = true;
    wrap.innerHTML = list
      .map(
        (res) => `
        <article class="deep-card">
          <div class="deep-card-head">
            <h3 class="deep-card-title">${escapeHTML(res.title)}</h3>
            <span class="deep-page-badge">${escapeHTML(res.pages)}</span>
          </div>
          <p style="margin:0 0 6px; font-size:0.9rem;">${escapeHTML(res.summary)}</p>
          <ul class="deep-details-list">
            ${res.details.map((d) => `<li>${escapeHTML(d)}</li>`).join("")}
          </ul>
          <div style="display:flex; justify-content:space-between; align-items:center; gap:10px; flex-wrap:wrap;">
            <span class="source-caption">핵심어: ${escapeHTML(res.keywords.slice(0, 6).join(", "))}</span>
            <div style="display:flex; gap:8px;">
              <button type="button" class="source-pill" data-open-pdf="${res.pageStart}">
                <span>원문 미리보기 (p.${res.pageStart})</span><span class="btn-arrow" aria-hidden="true">→</span>
              </button>
              <a href="${DATA.meta.pdfFile}#page=${res.pageStart}" target="_blank" rel="noopener noreferrer" class="source-pill" style="text-decoration:none;">
                <span>PDF 새 탭</span><span class="btn-arrow" aria-hidden="true">↗</span>
              </a>
            </div>
          </div>
        </article>
      `
      )
      .join("");
  }

  function openPdfModal(page) {
    const pdfUrl = `${DATA.meta.pdfFile}#page=${page}`;
    document.getElementById("pdf-modal-title").textContent = `가이드라인 원문 보기 (${page}쪽)`;
    document.getElementById("pdf-external-link").href = pdfUrl;
    document.getElementById("pdf-iframe").src = pdfUrl;
    document.getElementById("pdf-modal").hidden = false;
  }
})();
