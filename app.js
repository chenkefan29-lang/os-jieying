// 操作系统·结婴工作台 - 全功能主控引擎
(function () {
  'use strict';

  const STORAGE_KEY = 'os_nascent_soul_workbench_v1';

  const defaultState = {
    theme: 'dark',           // dark(结婴灵海) | light(青莲玉简)
    view: 'overview',        // overview | learn | practice | lab
    clozeHidden: false,
    hideSideRail: false,     // 是否收起次要辅助栏（专注主线）
    auxPlanOpen: true,       // 辅助栏：四周破境备忘展开态
    auxExamOpen: false,      // 辅助栏：100分卷面结构默认折叠
    roadmapDone: {},
    masteredCh: {},
    masteredShorts: {},
    // 背考点
    learnCh: 'os1',
    learnTab: 'points',      // points | confusions | shorts
    shortMode: 'read',       // read | cloze | step
    // 刷题与模拟考场
    pMode: 'mcq',            // mcq | fill | wrong | exam
    pStyle: 'drill',         // drill | recite
    pCh: 'all',
    pDiff: 'all',            // all | 408 | 基础
    pIdx: 0,
    mcqAns: {},              // { id: { picked, submitted, ok } }
    fillAns: {},             // { id: { value, submitted, ok } }
    wrongBook: {},           // { 'mcq:m01': true, 'fill:f01': true }
    // 100 分完整模拟试卷（卷一/卷二/卷三/随机卷）
    activeExamId: 'exam1',
    customExam: null,
    examStates: {},          // { examId: { mcq:{}, fill:{}, self:{}, submitted:bool, remainSec:5400 } }
    // 渡劫演武台
    activeLab: 'sched'       // sched | banker | paging | replace | pv
  };

  let state = loadState();
  let shortStepMap = {};
  let examTimer = null;
  let toastTimer = null;

  // 演武台会话数据（默认载入经典真题参数，可一键随机换数）
  let labState = {
    schedAlgo: 'SJF',
    schedQ: 2,
    schedHide: false,
    schedJobs: [
      { id: '作业1', arr: 8.0, srv: 2.0 },
      { id: '作业2', arr: 8.5, srv: 0.5 },
      { id: '作业3', arr: 9.0, srv: 0.1 },
      { id: '作业4', arr: 9.5, srv: 0.2 }
    ],
    bankerHide: false,
    bankerTotal: [10, 5, 7],
    bankerProcs: [
      { id: 'P0', max: [7, 5, 3], alloc: [0, 1, 0] },
      { id: 'P1', max: [3, 2, 2], alloc: [2, 0, 0] },
      { id: 'P2', max: [9, 0, 2], alloc: [3, 0, 2] },
      { id: 'P3', max: [2, 2, 2], alloc: [2, 1, 1] },
      { id: 'P4', max: [4, 3, 3], alloc: [0, 0, 2] }
    ],
    bankerReqPid: '',
    bankerReqVec: [1, 0, 2],
    pagingKB: 1,
    pagingAddr: '0x05B7',
    pagingTable: [
      { page: 0, frame: 5, present: 1 },
      { page: 1, frame: 7, present: 1 },
      { page: 2, frame: 0, present: 0 },
      { page: 3, frame: 9, present: 1 },
      { page: 4, frame: 0, present: 0 }
    ],
    repAlgo: 'LRU',
    repFrames: 4,
    repSeq: '1, 2, 3, 6, 4, 7, 3, 2, 1, 4, 7, 5',
    repHide: false,
    pvModelId: 'pv_bank',
    pvMask: false
  };

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(defaultState);
      return Object.assign(structuredClone(defaultState), JSON.parse(raw));
    } catch {
      return structuredClone(defaultState);
    }
  }

  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch {}
    syncChrome();
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function stripCloze(s) { return String(s).replace(/\{\{(.+?)\}\}/g, '$1'); }

  function renderCloze(s) {
    return esc(s).replace(/\{\{(.+?)\}\}/g, '<span class="cloze" tabindex="0" title="点击显隐">$1</span>');
  }

  function hideToast() {
    clearTimeout(toastTimer);
    const el = document.getElementById('toast');
    if (el) el.classList.remove('show');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 1700);
  }

  function getProgressPct() {
    const rDone = Object.values(state.roadmapDone).filter(Boolean).length;
    const cDone = Object.values(state.masteredCh).filter(Boolean).length;
    const sDone = Object.values(state.masteredShorts).filter(Boolean).length;
    const mDone = Object.values(state.mcqAns).filter(x => x && x.ok).length;
    const total = window.OS_OVERVIEW.roadmap.length + window.OS_CHAPTERS.length + window.OS_SHORTS.length + 30;
    const done = rDone + cDone + sDone + Math.min(30, mDone);
    return Math.min(100, Math.round((done / total) * 100));
  }

  function getCurrentRealm(pct) {
    let cur = window.OS_OVERVIEW.realms[0];
    for (const r of window.OS_OVERVIEW.realms) {
      if (pct >= r.min) cur = r;
    }
    return cur;
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', state.theme === 'dark' ? '#070d10' : '#edf3f1');
  }

  function applyCloze() {
    document.body.classList.toggle('cloze-hidden', !!state.clozeHidden);
    const btn = document.getElementById('btnToggleCloze');
    const lbl = document.getElementById('clozeLabel');
    if (btn) btn.setAttribute('aria-pressed', String(!!state.clozeHidden));
    if (lbl) lbl.textContent = state.clozeHidden ? '显重点' : '遮重点';
  }

  function syncChrome() {
    const pct = getProgressPct();
    const fill = document.getElementById('globalProgressFill');
    if (fill) fill.style.width = pct + '%';

    const wrongN = Object.keys(state.wrongBook).filter(k => state.wrongBook[k]).length;
    ['navWrongBadge', 'dockWrongBadge'].forEach(id => {
      const b = document.getElementById(id);
      if (b) { b.textContent = String(wrongN); b.hidden = wrongN === 0; }
    });
  }

  function goTo(patch) {
    hideToast();
    if (patch.view && patch.view !== 'practice') clearInterval(examTimer);
    if (patch.ch) state.learnCh = patch.ch;
    if (patch.ltab) state.learnTab = patch.ltab;
    if (patch.pmode) state.pMode = patch.pmode;
    if (patch.pCh !== undefined) state.pCh = patch.pCh;
    if (patch.pIdx !== undefined) state.pIdx = patch.pIdx;
    if (patch.examId) state.activeExamId = patch.examId;
    if (patch.lab) state.activeLab = patch.lab;
    if (patch.view) state.view = patch.view;

    document.querySelectorAll('.nav-tab, .dock-btn').forEach(b => {
      b.classList.toggle('active', b.dataset.view === state.view);
    });
    document.querySelectorAll('.view').forEach(v => {
      v.classList.toggle('active', v.id === 'view-' + state.view);
    });
    saveState();
    renderCurrent();
    if (!patch.noScroll) window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function renderCurrent() {
    if (state.view === 'overview') renderOverview();
    else if (state.view === 'learn') renderLearn();
    else if (state.view === 'practice') renderPractice();
    else if (state.view === 'lab') renderLab();
  }

  // ==================== 01 总览（主线为王 · 辅助淡化可收起） ====================
  const CHAPTER_META = {
    os1: { keys: '四大特征 · 双重工作模式 · 系统调用', badge: '' },
    os2: { keys: 'PCB 标志 · 三态转换 · 通信与线程', badge: '' },
    os3: { keys: '三级调度 · FCFS / SJF / RR · 优先级倒置', badge: '5分计算' },
    os4: { keys: '临界区 · PV 信号量 · 银行家算法', badge: '10分PV · 银行家' },
    os5: { keys: '静态链接 · 十六进制分页 · TLB 与分段', badge: '5分分页' },
    os6: { keys: '请求分页 · LRU / FIFO / OPT · Belady', badge: '5分置换' },
    os7: { keys: 'DMA / 通道 · SPOOLing · 磁盘调度', badge: '' },
    os8: { keys: '文件逻辑结构 · 索引节点 inode · 软硬链接', badge: '' }
  };

  const ROADMAP_SHORT = {
    w1: '第 1–2 章核心概念、进程与线程',
    w2: '第 3–4 章调度算透 + 银行家 & PV',
    w3: '第 5–6 章分页换算 + LRU 置换',
    w4: '第 7–8 章收尾 + 3 套 100 分模拟卷'
  };

  function renderOverview() {
    const el = document.getElementById('view-overview');
    const pct = getProgressPct();
    const realm = getCurrentRealm(pct);
    const chDone = Object.values(state.masteredCh).filter(Boolean).length;
    const shDone = Object.values(state.masteredShorts).filter(Boolean).length;
    const mcqRight = Object.values(state.mcqAns).filter(x => x && x.ok).length;
    const fillRight = Object.values(state.fillAns).filter(x => x && x.ok).length;
    const examDone = window.OS_MOCK_EXAMS.filter(e => state.examStates[e.id] && state.examStates[e.id].submitted).length;

    const ringR = 29;
    const ringC = 2 * Math.PI * ringR;
    const ringOffset = ringC * (1 - Math.max(pct, 4) / 100);

    // 找出当前主线下一待攻克章节
    const nextCh = window.OS_CHAPTERS.find(c => !state.masteredCh[c.id]);
    const nextChId = nextCh ? nextCh.id : null;

    const questRows = window.OS_CHAPTERS.map((c, idx) => {
      const done = !!state.masteredCh[c.id];
      const isNext = c.id === nextChId;
      const chMcqs = window.OS_MCQ.filter(m => m.ch === c.id);
      const chOk = chMcqs.filter(m => state.mcqAns[m.id] && state.mcqAns[m.id].ok).length;
      const allOk = chMcqs.length > 0 && chOk === chMcqs.length;
      const meta = CHAPTER_META[c.id] || { keys: c.summary.slice(0, 26), badge: '' };
      const numStr = String(idx + 1).padStart(2, '0');

      return `
        <div class="quest-row ${done ? 'is-done' : ''} ${isNext ? 'is-next' : ''}">
          <div class="quest-spine" aria-hidden="true">
            <span class="quest-node">${done ? '✓' : numStr}</span>
          </div>
          <div class="quest-main">
            <div class="quest-head">
              <h3 class="quest-title" data-go-ch="${c.id}">${esc(c.title)}</h3>
              <span class="quest-realm-micro">${esc(c.realm)}</span>
              ${meta.badge ? `<span class="quest-yield">${esc(meta.badge)}</span>` : ''}
            </div>
            <p class="quest-keywords">${esc(meta.keys)}</p>
          </div>
          <div class="quest-actions">
            <button type="button" class="quest-btn-study" data-go-ch="${c.id}">背考点</button>
            <button type="button" class="quest-btn-drill ${allOk ? 'all-ok' : ''}" data-go-mcq="${c.id}">刷题 <em>${chOk}/${chMcqs.length}</em></button>
          </div>
        </div>
      `;
    }).join('');

    const planRows = window.OS_OVERVIEW.roadmap.map(item => {
      const done = !!state.roadmapDone[item.id];
      const shortTitle = ROADMAP_SHORT[item.id] || item.title;
      return `
        <div class="plan-row ${done ? 'done' : ''}">
          <input type="checkbox" class="ios-check" id="rm-${item.id}" data-rm="${item.id}" ${done ? 'checked' : ''} />
          <div class="plan-body">
            <div class="plan-phase">${esc(item.phase)}</div>
            <label class="plan-title" for="rm-${item.id}">${esc(shortTitle)}</label>
          </div>
          <button type="button" class="plan-go-icon" data-rm-go="${item.id}" title="直达本阶段内容">→</button>
        </div>
      `;
    }).join('');

    const examCells = window.OS_OVERVIEW.examStructure.map(x => `
      <div class="exam-cell">
        <strong>${x.total}分</strong>
        <span>${esc(x.label)}</span>
      </div>
    `).join('');

    el.innerHTML = `
      <div class="hero-widget">
        <div class="hero-art" aria-hidden="true">
          <img class="hero-art-img" src="hanli_banner.jpg" alt="" />
        </div>
        <div class="hero-content">
          <div class="hero-top">
            <div class="hero-left">
              <div class="avatar-ring-wrap" title="当前修为进度 ${pct}%">
                <svg class="realm-ring-svg" viewBox="0 0 66 66" aria-hidden="true">
                  <defs>
                    <linearGradient id="realmRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stop-color="var(--jade)" />
                      <stop offset="100%" stop-color="var(--gold)" />
                    </linearGradient>
                  </defs>
                  <circle class="realm-ring-track" cx="33" cy="33" r="${ringR}" />
                  <circle class="realm-ring-arc" cx="33" cy="33" r="${ringR}" stroke="url(#realmRingGrad)" stroke-dasharray="${ringC.toFixed(2)}" stroke-dashoffset="${ringOffset.toFixed(2)}" />
                </svg>
                <img class="hero-avatar" src="hanli_avatar.jpg" alt="韩立结婴" width="52" height="52" />
              </div>
              <div>
                <div class="hero-title-row">
                  <h1 class="hero-title">操作系统 · 结婴工作台</h1>
                  <span class="realm-pill"><span class="realm-dot"></span>${esc(realm.name)} · ${pct}%</span>
                </div>
                <div class="hero-stats-inline">
                  <span>单选 <strong>${mcqRight}/80</strong></span><i></i>
                  <span>填空 <strong>${fillRight}/60</strong></span><i></i>
                  <span>简答 <strong>${shDone}/24</strong></span><i></i>
                  <span>模拟卷 <strong>${examDone}/3</strong></span>
                </div>
              </div>
            </div>
            <div class="hero-actions">
              <button type="button" class="btn btn-primary" id="btnGoMock1">100 分模拟考</button>
              <button type="button" class="btn btn-gold" id="btnGoLab">算法演武台</button>
            </div>
          </div>
        </div>
      </div>

      <div class="overview-grid ${state.hideSideRail ? 'rail-hidden' : ''}">
        <div>
          <div class="section-label">
            <span class="section-label-left">前八章主线通关</span>
            <div style="display:inline-flex;align-items:center;gap:8px;flex-shrink:0">
              <span class="section-label-meta">已通 ${chDone}/8</span>
              <button type="button" class="rail-toggle-btn" id="btnToggleRail">${state.hideSideRail ? '展开辅助栏' : '隐藏辅助栏'}</button>
            </div>
          </div>
          <div class="quest-group">${questRows}</div>

          <div class="source-note">
            <span>汤小丹前八章 + 408 高频真题 · 按 / 随时速查</span>
            <button type="button" class="btn-link" id="btnResetOS">重置进度</button>
          </div>
        </div>

        <aside class="side-rail" aria-label="辅助规划与卷面备忘">
          <div class="aux-box ${state.auxPlanOpen ? 'open' : ''}">
            <button type="button" class="aux-head" id="btnAuxPlan">
              <span class="aux-head-left"><span class="aux-dot"></span>四周破境备忘</span>
              <span class="aux-chevron">▾</span>
            </button>
            ${state.auxPlanOpen ? `<div class="aux-body">${planRows}</div>` : ''}
          </div>

          <div class="aux-box ${state.auxExamOpen ? 'open' : ''}">
            <button type="button" class="aux-head" id="btnAuxExam">
              <span class="aux-head-left"><span class="aux-dot"></span>100 分卷面 · 单20 填20 简30 算20 PV10</span>
              <span class="aux-chevron">▾</span>
            </button>
            ${state.auxExamOpen ? `
              <div class="aux-body">
                <div class="exam-strip">${examCells}</div>
                <div class="exam-ratio-bar">
                  <i style="width:20%;background:var(--jade)"></i>
                  <i style="width:20%;background:var(--azure)"></i>
                  <i style="width:30%;background:var(--gold)"></i>
                  <i style="width:20%;background:var(--jade-bright)"></i>
                  <i style="width:10%;background:var(--danger)"></i>
                </div>
                <p class="aux-note">大题 30 分集中在调度、银行家、分页转换、LRU 置换与 PV 同步，建议去「演武台」手算巩固。</p>
              </div>
            ` : ''}
          </div>
        </aside>
      </div>
    `;

    el.querySelector('#btnGoMock1').addEventListener('click', () => goTo({ view: 'practice', pmode: 'exam', examId: 'exam1' }));
    el.querySelector('#btnGoLab').addEventListener('click', () => goTo({ view: 'lab', lab: 'sched' }));
    el.querySelector('#btnToggleRail').addEventListener('click', () => {
      state.hideSideRail = !state.hideSideRail;
      saveState();
      renderOverview();
    });
    el.querySelector('#btnAuxPlan').addEventListener('click', () => {
      state.auxPlanOpen = !state.auxPlanOpen;
      saveState();
      renderOverview();
    });
    el.querySelector('#btnAuxExam').addEventListener('click', () => {
      state.auxExamOpen = !state.auxExamOpen;
      saveState();
      renderOverview();
    });

    el.querySelectorAll('[data-go-ch]').forEach(b => {
      b.addEventListener('click', () => goTo({ view: 'learn', ch: b.dataset.goCh, ltab: 'points' }));
    });
    el.querySelectorAll('[data-go-mcq]').forEach(b => {
      b.addEventListener('click', () => goTo({ view: 'practice', pmode: 'mcq', pCh: b.dataset.goMcq, pIdx: 0 }));
    });
    el.querySelectorAll('[data-rm]').forEach(cb => {
      cb.addEventListener('change', () => {
        state.roadmapDone[cb.dataset.rm] = cb.checked;
        saveState();
        renderOverview();
      });
    });
    el.querySelectorAll('[data-rm-go]').forEach(b => {
      b.addEventListener('click', () => {
        const item = window.OS_OVERVIEW.roadmap.find(x => x.id === b.dataset.rmGo);
        if (item && item.go) goTo(item.go);
      });
    });
    el.querySelector('#btnResetOS').addEventListener('click', () => {
      if (!confirm('确定重置所有做题、模拟卷和复习进度吗？')) return;
      clearInterval(examTimer);
      state = structuredClone(defaultState);
      shortStepMap = {};
      saveState();
      applyTheme();
      applyCloze();
      goTo({ view: 'overview' });
      showToast('已重置全部修为记录');
    });
  }

  // ==================== 02 背考点（强分层青玉小标题） ====================
  function renderLearn() {
    const el = document.getElementById('view-learn');
    const ch = window.OS_CHAPTERS.find(c => c.id === state.learnCh) || window.OS_CHAPTERS[0];
    const mastered = !!state.masteredCh[ch.id];
    const chShorts = window.OS_SHORTS.filter(s => s.ch === ch.id);

    const shortNames = { os1: '引论', os2: '进程', os3: '调度', os4: '同步死锁', os5: '存储管理', os6: '虚拟内存', os7: 'I/O系统', os8: '文件管理' };
    const pills = window.OS_CHAPTERS.map(c => `
      <button type="button" class="ch-pill ${c.id === ch.id ? 'active' : ''} ${state.masteredCh[c.id] ? 'done' : ''}" data-lch="${c.id}">
        ${esc(c.num)} ${esc(shortNames[c.id] || c.title)}
      </button>
    `).join('');

    let bodyHtml = '';
    if (state.learnTab === 'points') {
      bodyHtml = `
        <div class="reading-flow">
          ${ch.sections.map(sec => `
            <section class="doc-section">
              <h3>${esc(sec.title)}</h3>
              <ul class="clean-list">
                ${sec.points.map(p => `<li>${renderCloze(p)}</li>`).join('')}
              </ul>
            </section>
          `).join('')}
        </div>
      `;
    } else if (state.learnTab === 'confusions') {
      bodyHtml = `
        <div class="compare-stack">
          ${ch.confusions.map(cf => `
            <article class="compare-card">
              <div class="compare-head">
                <span class="tag tag-gold">408 辨析</span>
                <span>${esc(cf.topic)}</span>
              </div>
              <div class="compare-cols">
                <div class="compare-col">
                  <h4>${esc(cf.leftTitle)}</h4>
                  <div>${esc(cf.leftDesc)}</div>
                </div>
                <div class="compare-col">
                  <h4>${esc(cf.rightTitle)}</h4>
                  <div>${esc(cf.rightDesc)}</div>
                </div>
              </div>
              <div class="compare-pitfall">避坑：${esc(cf.pitfall)}</div>
            </article>
          `).join('')}
        </div>
      `;
    } else {
      bodyHtml = `
        <div style="display:flex;justify-content:flex-end;margin-bottom:14px">
          <div class="seg-bar">
            <button type="button" class="seg-btn ${state.shortMode === 'read' ? 'active' : ''}" data-smode="read">全文</button>
            <button type="button" class="seg-btn ${state.shortMode === 'cloze' ? 'active' : ''}" data-smode="cloze">遮重点</button>
            <button type="button" class="seg-btn ${state.shortMode === 'step' ? 'active' : ''}" data-smode="step">逐条默背</button>
          </div>
        </div>
        <div class="short-list">
          ${chShorts.map((item, idx) => {
            const done = !!state.masteredShorts[item.id];
            const isStep = state.shortMode === 'step';
            const isCloze = state.shortMode === 'cloze';
            const shown = isStep ? (shortStepMap[item.id] ?? 0) : item.points.length;
            const vis = item.points.slice(0, shown);
            return `
              <article class="short-card ${done ? 'mastered' : ''} ${isCloze ? 'mask-cloze' : ''}" id="sa-${item.id}">
                <div class="short-top">
                  <div>
                    <span class="tag ${item.tier === 'S' ? 'tag-danger' : 'tag-gold'}">${item.tier} 级简答 · 5分</span>
                    <h3 class="short-title">${idx + 1}. ${esc(item.title)}</h3>
                  </div>
                  <button type="button" class="btn btn-sm ${done ? 'btn-primary' : ''}" data-sh-done="${item.id}">${done ? '✓ 已背熟' : '标为已背熟'}</button>
                </div>
                <div class="mnemonic-line">${esc(item.mnemonic)}</div>
                ${vis.length > 0
                  ? `<ul class="clean-list">${vis.map(p => `<li>${renderCloze(p)}</li>`).join('')}</ul>`
                  : `<div style="font-size:13.5px;color:var(--muted);padding:4px 0">先按上方口诀默念第 1 条，再点下方核对。</div>`}
                ${isStep ? `
                  <div class="step-reveal-bar">
                    ${shown < item.points.length
                      ? `<button type="button" class="btn btn-sm btn-primary" data-sh-next="${item.id}">核对第 ${shown + 1}/${item.points.length} 条</button>`
                      : `<button type="button" class="btn btn-sm" data-sh-reset="${item.id}">重新默背</button>`}
                    ${shown < item.points.length ? `<button type="button" class="btn-link" data-sh-all="${item.id}">全部展开</button>` : ''}
                  </div>
                ` : ''}
                <div class="short-tip">采分提示：${esc(item.tip)}</div>
              </article>
            `;
          }).join('')}
        </div>
      `;
    }

    el.innerHTML = `
      <div class="chapter-ribbon">${pills}</div>

      <div class="masthead">
        <div>
          <h1>${esc(ch.num)} ${esc(ch.title)}</h1>
          <p class="masthead-sub">${esc(ch.summary)}</p>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-sm ${mastered ? 'btn-primary' : ''}" id="btnMasterCh">${mastered ? '✓ 本章已通关' : '标记本章通关'}</button>
          <button type="button" class="btn btn-sm btn-gold" id="btnDrillCh">刷本章题 →</button>
        </div>
      </div>

      <div class="learn-toolbar">
        <div class="seg-bar">
          <button type="button" class="seg-btn ${state.learnTab === 'points' ? 'active' : ''}" data-ltab="points">核心要点</button>
          <button type="button" class="seg-btn ${state.learnTab === 'confusions' ? 'active' : ''}" data-ltab="confusions">408 易混与公式 (${ch.confusions.length})</button>
          <button type="button" class="seg-btn ${state.learnTab === 'shorts' ? 'active' : ''}" data-ltab="shorts">本章简答 (${chShorts.length})</button>
        </div>
        ${state.learnTab === 'points' ? `<span style="font-size:12.5px;color:var(--muted)">青玉条为二级小标题，鎏金胶囊为高频采分词（点顶栏「遮重点」可默背）。</span>` : ''}
      </div>

      ${bodyHtml}
    `;

    el.querySelectorAll('[data-lch]').forEach(b => b.addEventListener('click', () => { state.learnCh = b.dataset.lch; saveState(); renderLearn(); }));
    el.querySelectorAll('[data-ltab]').forEach(b => b.addEventListener('click', () => { state.learnTab = b.dataset.ltab; saveState(); renderLearn(); }));
    el.querySelector('#btnMasterCh').addEventListener('click', () => { state.masteredCh[ch.id] = !state.masteredCh[ch.id]; saveState(); renderLearn(); });
    el.querySelector('#btnDrillCh').addEventListener('click', () => goTo({ view: 'practice', pmode: 'mcq', pCh: ch.id, pIdx: 0 }));

    el.querySelectorAll('[data-smode]').forEach(b => b.addEventListener('click', () => {
      state.shortMode = b.dataset.smode;
      if (state.shortMode === 'step') shortStepMap = {};
      saveState();
      renderLearn();
    }));
    el.querySelectorAll('[data-sh-done]').forEach(b => b.addEventListener('click', () => {
      state.masteredShorts[b.dataset.shDone] = !state.masteredShorts[b.dataset.shDone];
      saveState();
      renderLearn();
    }));
    el.querySelectorAll('[data-sh-next]').forEach(b => b.addEventListener('click', () => {
      shortStepMap[b.dataset.shNext] = (shortStepMap[b.dataset.shNext] ?? 0) + 1;
      renderLearn();
    }));
    el.querySelectorAll('[data-sh-all]').forEach(b => b.addEventListener('click', () => {
      const it = window.OS_SHORTS.find(x => x.id === b.dataset.shAll);
      if (it) { shortStepMap[it.id] = it.points.length; renderLearn(); }
    }));
    el.querySelectorAll('[data-sh-reset]').forEach(b => b.addEventListener('click', () => {
      shortStepMap[b.dataset.shReset] = 0;
      renderLearn();
    }));
  }

  // ==================== 03 刷题考场（80单选 + 60填空 + 错题本 + 3套100分真题卷） ====================
  function normalizeFill(str) {
    return String(str || '').trim().toLowerCase().replace(/[\s（）()，,。.]/g, '');
  }

  function checkFillCorrect(item, userVal) {
    const u = normalizeFill(userVal);
    if (!u) return false;
    return item.accept.some(a => normalizeFill(a) === u);
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function buildRandomFullExam() {
    const calcByTopic = [
      ['处理机调度'],
      ['银行家算法'],
      ['分页', '页表', '地址'],
      ['置换', '磁盘']
    ].map(kws => {
      const pool = window.OS_APPS.filter(a => a.kind === 'calc' && kws.some(kw => a.topic.includes(kw) || a.title.includes(kw)));
      return shuffle(pool)[0] || window.OS_APPS[0];
    });
    const pvPool = window.OS_APPS.filter(a => a.kind === 'pv');
    return {
      id: 'random',
      name: '随机 100 分模拟卷',
      level: '动态组卷 · 100 分',
      desc: '从 80 单选 + 60 填空 + 24 简答 + 15 大题随机抽取的完整 100 分试卷。',
      mcqIds: shuffle(window.OS_MCQ).slice(0, 20).map(x => x.id),
      fillIds: shuffle(window.OS_FILL).slice(0, 20).map(x => x.id),
      shortIds: shuffle(window.OS_SHORTS).slice(0, 6).map(x => x.id),
      calcIds: calcByTopic.map(x => x.id),
      pvId: shuffle(pvPool)[0].id
    };
  }

  function getExamObj(id) {
    if (id === 'random') {
      if (!state.customExam) state.customExam = buildRandomFullExam();
      return state.customExam;
    }
    return window.OS_MOCK_EXAMS.find(e => e.id === id) || window.OS_MOCK_EXAMS[0];
  }

  function getExamState(examId) {
    if (!state.examStates[examId]) {
      state.examStates[examId] = { mcq: {}, fill: {}, self: {}, submitted: false, remainSec: 90 * 60 };
    }
    return state.examStates[examId];
  }

  function fmtSec(sec) {
    const m = Math.floor(sec / 60), s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function startExamTimer(examId) {
    clearInterval(examTimer);
    const st = getExamState(examId);
    if (state.view !== 'practice' || state.pMode !== 'exam' || st.submitted) return;
    examTimer = setInterval(() => {
      if (state.view !== 'practice' || state.pMode !== 'exam' || st.submitted) { clearInterval(examTimer); return; }
      st.remainSec = Math.max(0, st.remainSec - 1);
      const tEl = document.getElementById('examTimerDisplay');
      if (tEl) tEl.textContent = fmtSec(st.remainSec);
    }, 1000);
  }

  function renderPractice() {
    const el = document.getElementById('view-practice');
    const wrongN = Object.keys(state.wrongBook).filter(k => state.wrongBook[k]).length;

    const topBar = `
      <div class="quiz-bar">
        <div class="seg-bar">
          <button type="button" class="seg-btn ${state.pMode === 'mcq' ? 'active' : ''}" data-pmode="mcq">408 单选 (${window.OS_MCQ.length})</button>
          <button type="button" class="seg-btn ${state.pMode === 'fill' ? 'active' : ''}" data-pmode="fill">精准填空 (${window.OS_FILL.length})</button>
          <button type="button" class="seg-btn ${state.pMode === 'wrong' ? 'active' : ''}" data-pmode="wrong">错题本 (${wrongN})</button>
          <button type="button" class="seg-btn ${state.pMode === 'exam' ? 'active' : ''}" data-pmode="exam">100 分模拟真题 (3+1套)</button>
        </div>

        ${state.pMode !== 'exam' ? `
          <div class="seg-bar">
            <button type="button" class="seg-btn ${state.pStyle === 'drill' ? 'active' : ''}" data-pstyle="drill">逐题自测</button>
            <button type="button" class="seg-btn ${state.pStyle === 'recite' ? 'active' : ''}" data-pstyle="recite">背题速览</button>
          </div>
        ` : ''}
      </div>
    `;

    let contentHtml = '';
    if (state.pMode === 'exam') {
      contentHtml = buildFullExamView();
    } else {
      contentHtml = buildDrillView();
    }

    el.innerHTML = topBar + contentHtml;
    bindPracticeEvents(el);
  }

  function getFilteredDrillList() {
    let items = [];
    if (state.pMode === 'mcq') {
      items = window.OS_MCQ.map(x => ({ kind: 'mcq', key: 'mcq:' + x.id, item: x }));
      if (state.pDiff !== 'all') items = items.filter(x => x.item.diff === state.pDiff);
    } else if (state.pMode === 'fill') {
      items = window.OS_FILL.map(x => ({ kind: 'fill', key: 'fill:' + x.id, item: x }));
    } else {
      window.OS_MCQ.forEach(x => { if (state.wrongBook['mcq:' + x.id]) items.push({ kind: 'mcq', key: 'mcq:' + x.id, item: x }); });
      window.OS_FILL.forEach(x => { if (state.wrongBook['fill:' + x.id]) items.push({ kind: 'fill', key: 'fill:' + x.id, item: x }); });
    }
    if (state.pCh !== 'all') items = items.filter(x => x.item.ch === state.pCh);
    return items;
  }

  function buildDrillView() {
    const chOpts = [{ id: 'all', n: '全八章' }, ...window.OS_CHAPTERS.map(c => ({ id: c.id, n: c.num }))];
    const filterHtml = `
      <div class="quiz-filters">
        <div class="chip-row">
          ${chOpts.map(c => `<button type="button" class="chip ${state.pCh === c.id ? 'active' : ''}" data-pch="${c.id}">${c.n}</button>`).join('')}
        </div>
        ${state.pMode === 'mcq' ? `
          <div class="chip-row">
            <button type="button" class="chip ${state.pDiff === 'all' ? 'active' : ''}" data-pdiff="all">全部难度</button>
            <button type="button" class="chip ${state.pDiff === '408' ? 'active' : ''}" data-pdiff="408">仅看 408 难题</button>
            <button type="button" class="chip ${state.pDiff === '基础' ? 'active' : ''}" data-pdiff="基础">基础原题</button>
          </div>
        ` : ''}
      </div>
    `;

    const list = getFilteredDrillList();
    if (state.pIdx >= list.length) state.pIdx = Math.max(0, list.length - 1);

    if (list.length === 0) {
      return filterHtml + `<div class="inset-group empty-box">${state.pMode === 'wrong' ? '错题本已清空，心魔已除。' : '当前筛选条件下暂无题目。'}</div>`;
    }

    if (state.pStyle === 'recite') {
      return filterHtml + `
        <div class="recite-list">
          ${list.map((entry, idx) => {
            const it = entry.item;
            if (entry.kind === 'mcq') {
              return `
                <article class="recite-item">
                  <div style="display:flex;gap:6px"><span class="tag tag-jade">${esc(it.chName)}</span><span class="tag ${it.diff === '408' ? 'tag-gold' : ''}">${esc(it.diff)}</span></div>
                  <div class="recite-q">${idx + 1}. ${esc(it.q)}</div>
                  <div style="font-size:13.5px;color:var(--body);margin-bottom:6px">${it.opts.map(esc).join('　')}</div>
                  <div class="recite-ans">答案：${esc(it.ans)}</div>
                  <div class="recite-trap">避坑：${esc(it.trap)}</div>
                </article>
              `;
            }
            return `
              <article class="recite-item">
                <div style="display:flex;gap:6px"><span class="tag tag-jade">${esc(it.chName)}</span><span class="tag tag-azure">填空</span></div>
                <div class="recite-q">${idx + 1}. ${esc(it.q)}</div>
                <div class="recite-ans">标准答案：${esc(it.ans)}（可接受：${esc(it.accept.join(' / '))}）</div>
                <div class="recite-trap">提示：${esc(it.tip)}</div>
              </article>
            `;
          }).join('')}
        </div>
      `;
    }

    const cur = list[state.pIdx];
    const it = cur.item;
    let cardBody = '';

    if (cur.kind === 'mcq') {
      const rec = state.mcqAns[it.id] || { picked: null, submitted: false, ok: false };
      const optsHtml = it.opts.map(o => {
        const k = o.trim().charAt(0);
        const text = o.trim().replace(/^[A-D][.．、]\s*/, '');
        let cls = 'opt-btn', mark = '';
        if (rec.submitted) {
          if (k === it.ans) { cls += ' correct'; mark = rec.picked === k ? '✓' : '答案'; }
          else if (rec.picked === k) { cls += ' wrong'; mark = '✗'; }
        }
        return `<button type="button" class="${cls}" data-mopt="${k}" ${rec.submitted ? 'disabled' : ''}><span class="opt-main"><span class="opt-key">${esc(k)}</span><span>${esc(text)}</span></span><span style="font-size:12px;flex-shrink:0">${mark}</span></button>`;
      }).join('');

      cardBody = `
        <div class="q-head">
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <span class="tag tag-jade">单选 · ${esc(it.chName)}</span>
            <span class="tag ${it.diff === '408' ? 'tag-gold' : ''}">${esc(it.diff)}</span>
            <span style="font-family:var(--mono);font-size:12px;color:var(--muted)">${state.pIdx + 1} / ${list.length}</span>
          </div>
          ${state.pMode === 'wrong' ? `<button type="button" class="btn btn-sm btn-tinted" id="btnDropWrong">移出错题本</button>` : ''}
        </div>
        <p class="q-stem">${esc(it.q)}</p>
        <div class="opt-stack">${optsHtml}</div>
        <div class="q-foot">
          <div style="display:flex;gap:8px">
            <button type="button" class="btn btn-sm" id="btnPrevP" ${state.pIdx === 0 ? 'disabled' : ''}>← 上一题</button>
            <button type="button" class="btn btn-sm" id="btnNextP" ${state.pIdx >= list.length - 1 ? 'disabled' : ''}>下一题 →</button>
          </div>
          ${rec.submitted ? `<button type="button" class="btn btn-sm" id="btnRedoP">重做</button>` : ''}
        </div>
        ${rec.submitted ? `
          <div class="explain">
            <div class="explain-status ${rec.ok ? 'ok' : 'err'}">${rec.ok ? '回答正确' : `回答有误 · 正确答案：${it.ans}`}</div>
            <div class="explain-trap">避坑：${esc(it.trap)}</div>
            <p class="explain-body">${esc(it.exp)}</p>
          </div>
        ` : ''}
      `;
    } else {
      const rec = state.fillAns[it.id] || { value: '', submitted: false, ok: false };
      cardBody = `
        <div class="q-head">
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap">
            <span class="tag tag-azure">填空 · ${esc(it.chName)}</span>
            <span style="font-family:var(--mono);font-size:12px;color:var(--muted)">${state.pIdx + 1} / ${list.length}</span>
          </div>
          ${state.pMode === 'wrong' ? `<button type="button" class="btn btn-sm btn-tinted" id="btnDropWrong">移出错题本</button>` : ''}
        </div>
        <p class="q-stem">${esc(it.q)}</p>
        <div class="fill-input-row">
          <input type="text" class="ios-input ${rec.submitted ? (rec.ok ? 'ok' : 'err') : ''}" id="drillFillInput" value="${esc(rec.value)}" placeholder="输入填空答案（支持等价术语）" ${rec.submitted ? 'disabled' : ''} />
          ${!rec.submitted
            ? `<button type="button" class="btn btn-primary" id="btnCheckFill">核对答案</button>`
            : `<button type="button" class="btn" id="btnRedoP">重做</button>`}
        </div>
        <div class="q-foot">
          <div style="display:flex;gap:8px">
            <button type="button" class="btn btn-sm" id="btnPrevP" ${state.pIdx === 0 ? 'disabled' : ''}>← 上一题</button>
            <button type="button" class="btn btn-sm" id="btnNextP" ${state.pIdx >= list.length - 1 ? 'disabled' : ''}>下一题 →</button>
          </div>
        </div>
        ${rec.submitted ? `
          <div class="explain">
            <div class="explain-status ${rec.ok ? 'ok' : 'err'}">${rec.ok ? '填空正确' : `标准答案：${esc(it.ans)}`}</div>
            <div class="explain-trap">可接受写法：${esc(it.accept.join(' / '))}</div>
            <p class="explain-body">${esc(it.tip)}</p>
          </div>
        ` : ''}
      `;
    }

    const cells = list.map((entry, idx) => {
      let cls = 'sheet-cell';
      if (idx === state.pIdx) cls += ' current';
      const r = entry.kind === 'mcq' ? state.mcqAns[entry.item.id] : state.fillAns[entry.item.id];
      if (r && r.submitted) cls += r.ok ? ' ok' : ' err';
      return `<button type="button" class="${cls}" data-pidx="${idx}">${idx + 1}</button>`;
    }).join('');

    return filterHtml + `
      <div class="quiz-grid">
        <div class="q-paper">${cardBody}</div>
        <aside class="sheet-card">
          <div class="sheet-top"><span>题号定位</span><span style="font-family:var(--mono);font-size:12px;color:var(--muted)">${list.length} 题</span></div>
          <div class="sheet-grid">${cells}</div>
          <div class="sheet-hint">单选支持快捷键 1–4、←/→ 切题；填空输入后回车直接核对。</div>
          <button type="button" class="btn btn-sm" id="btnClearDrill" style="width:100%;margin-top:10px">清空当前作答痕迹</button>
        </aside>
      </div>
    `;
  }

  // ==================== 3 套 + 随机 100 分完整模拟真题 ====================
  function buildFullExamView() {
    const mcqMap = new Map(window.OS_MCQ.map(x => [x.id, x]));
    const fillMap = new Map(window.OS_FILL.map(x => [x.id, x]));
    const shortMap = new Map(window.OS_SHORTS.map(x => [x.id, x]));
    const appMap = new Map(window.OS_APPS.map(x => [x.id, x]));

    const calcSavedScore = (exObj) => {
      const es = state.examStates[exObj.id];
      if (!es || !es.submitted) return null;
      let sc = 0;
      (exObj.mcqIds || []).forEach(id => { const q = mcqMap.get(id); if (q && es.mcq[id] === q.ans) sc += 1; });
      (exObj.fillIds || []).forEach(id => { const f = fillMap.get(id); if (f && checkFillCorrect(f, es.fill[id] || '')) sc += 1; });
      Object.values(es.self || {}).forEach(v => { sc += Number(v) || 0; });
      return sc;
    };

    const pickerCards = [
      ...window.OS_MOCK_EXAMS,
      { id: 'random', name: '随机 100 分卷', level: '动态抽题 · 100 分', desc: '从全题库随机抽取 20单+20填+6简+4算+1PV 无限演练。', ...(state.customExam || {}) }
    ].map(ex => {
      const sc = calcSavedScore(ex);
      return `
        <button type="button" class="exam-pick-card ${state.activeExamId === ex.id ? 'active' : ''}" data-pick-exam="${ex.id}">
          <div class="exam-pick-top">
            <span class="tag ${ex.id === 'exam3' ? 'tag-gold' : 'tag-jade'}">${esc(ex.level)}</span>
            ${sc !== null ? `<span class="tag tag-gold" style="font-family:var(--mono)">已考 ${sc}分</span>` : ''}
          </div>
          <div class="exam-pick-name">${esc(ex.name)}</div>
          <div class="exam-pick-desc">${esc(ex.desc)}</div>
        </button>
      `;
    }).join('');

    const exam = getExamObj(state.activeExamId);
    const st = getExamState(exam.id);

    const mcqs = exam.mcqIds.map(id => mcqMap.get(id)).filter(Boolean);
    const fills = exam.fillIds.map(id => fillMap.get(id)).filter(Boolean);
    const shorts = exam.shortIds.map(id => shortMap.get(id)).filter(Boolean);
    const calcs = exam.calcIds.map(id => appMap.get(id)).filter(Boolean);
    const pv = appMap.get(exam.pvId);

    // 计算总分（交卷后实时统计客观自动分 + 主观自评分）
    let mcqScore = 0, fillScore = 0, subjScore = 0;
    if (st.submitted) {
      mcqs.forEach(q => { if (st.mcq[q.id] === q.ans) mcqScore += 1; });
      fills.forEach(f => { if (checkFillCorrect(f, st.fill[f.id] || '')) fillScore += 1; });
      Object.values(st.self).forEach(v => { subjScore += Number(v) || 0; });
    }
    const totalScore = mcqScore + fillScore + subjScore;

    const statusBar = `
      <div class="exam-sticky-bar">
        <div>
          <div style="font-size:15px;font-weight:700;color:var(--ink-strong)">${esc(exam.name)}（满分 100 分 · 90 分钟）</div>
          ${st.submitted
            ? `<div style="font-size:13px;color:var(--body);margin-top:3px">客观题自动判分：单选 <strong style="color:var(--jade)">${mcqScore}/20</strong> + 填空 <strong style="color:var(--jade)">${fillScore}/20</strong> ｜ 主观自评 <strong style="color:var(--gold)">${subjScore}/60</strong></div>`
            : `<div style="font-size:13px;color:var(--muted);margin-top:3px">单选与填空自动判分；简答与大题在草稿纸手写后交卷，按标准步骤自评计入 100 分总成绩。</div>`}
        </div>
        <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
          ${st.submitted
            ? `<span class="score-big">${totalScore} <span style="font-size:14px;color:var(--muted)">/ 100</span></span>`
            : `<span class="tag tag-gold" style="font-family:var(--mono);font-size:13px" id="examTimerDisplay">${fmtSec(st.remainSec)}</span>`}
          ${!st.submitted
            ? `<button type="button" class="btn btn-primary" id="btnSubmitExam">交卷并展开解析</button>`
            : `<button type="button" class="btn btn-gold" id="btnResetThisExam">重考本卷</button>`}
          ${exam.id === 'random' ? `<button type="button" class="btn btn-sm" id="btnRerollRandom">重抽随机卷</button>` : ''}
        </div>
      </div>
    `;

    // 一、单选 20×1
    const sec1 = `
      <section class="exam-section-block">
        <div class="exam-sec-head"><span>一、单项选择题（每题 1 分，共 20 分）</span><span>${st.submitted ? `${mcqScore} / 20` : '20 题'}</span></div>
        ${mcqs.map((q, i) => {
          const picked = st.mcq[q.id];
          return `
            <div class="exam-q-item">
              <div style="font-weight:700;color:var(--ink-strong)">${i + 1}. ${esc(q.q)} <span class="tag">${esc(q.chName)}</span></div>
              <div class="exam-mcq-opts">
                ${q.opts.map(o => {
                  const k = o.trim().charAt(0);
                  const text = o.trim().replace(/^[A-D][.．、]\s*/, '');
                  let cls = 'opt-btn';
                  if (st.submitted) {
                    if (k === q.ans) cls += ' correct';
                    else if (picked === k) cls += ' wrong';
                  } else if (picked === k) {
                    cls += ' selected';
                  }
                  return `<button type="button" class="${cls}" style="min-height:42px;padding:8px 12px;font-size:13.5px" data-ex-mcq="${q.id}" data-ex-val="${k}" ${st.submitted ? 'disabled' : ''}><span class="opt-main"><span class="opt-key">${esc(k)}</span><span>${esc(text)}</span></span></button>`;
                }).join('')}
              </div>
              ${st.submitted && picked !== q.ans ? `<div style="margin-top:8px;font-size:12.5px;color:var(--gold)">答案 ${q.ans} · ${esc(q.trap)}</div>` : ''}
            </div>
          `;
        }).join('')}
      </section>
    `;

    // 二、填空 20×1
    const sec2 = `
      <section class="exam-section-block">
        <div class="exam-sec-head"><span>二、填空题（每空 1 分，共 20 分）</span><span>${st.submitted ? `${fillScore} / 20` : '20 空'}</span></div>
        ${fills.map((f, i) => {
          const val = st.fill[f.id] || '';
          const ok = st.submitted && checkFillCorrect(f, val);
          return `
            <div class="exam-q-item">
              <div style="font-weight:600;color:var(--ink-strong)">${i + 1}. ${esc(f.q)}</div>
              <div class="fill-input-row" style="margin-top:8px">
                <input type="text" class="ios-input ${st.submitted ? (ok ? 'ok' : 'err') : ''}" style="max-width:340px;height:36px" data-ex-fill="${f.id}" value="${esc(val)}" placeholder="填写答案" ${st.submitted ? 'disabled' : ''} />
                ${st.submitted ? `<span style="font-size:13px;font-weight:700;color:${ok ? 'var(--jade)' : 'var(--danger)'}">${ok ? '✓ 正确' : `✗ 答案：${esc(f.ans)}`}</span>` : ''}
              </div>
            </div>
          `;
        }).join('')}
      </section>
    `;

    const renderGradeBar = (key, maxPts) => {
      const cur = st.self[key];
      const vals = maxPts === 5 ? [0, 1, 2, 3, 4, 5] : [0, 2, 4, 6, 8, 10];
      return `
        <div class="self-grade-bar">
          <span>对照解析自评得分（满分 ${maxPts} 分）：</span>
          ${vals.map(v => `<button type="button" class="grade-pill ${cur === v ? 'active' : ''}" data-self-k="${key}" data-self-v="${v}">${v}</button>`).join('')}
        </div>
      `;
    };

    // 三、简答 6×5
    const sec3 = `
      <section class="exam-section-block">
        <div class="exam-sec-head"><span>三、简答题（每题 5 分，共 30 分）</span><span>纸面口述/手写后交卷自评</span></div>
        ${shorts.map((s, i) => `
          <div class="exam-q-item">
            <div style="font-weight:700;color:var(--ink-strong)">${i + 1}. ${esc(s.title)} <span class="tag">${esc(s.chName)}</span></div>
            ${st.submitted ? `
              <div class="mnemonic-line" style="margin:10px 0">${esc(s.mnemonic)}</div>
              <ul class="clean-list">${s.points.map(p => `<li>${renderCloze(p)}</li>`).join('')}</ul>
              ${renderGradeBar('sh:' + s.id, 5)}
            ` : `<div style="font-size:12.5px;color:var(--muted);margin-top:6px">交卷后显示采分点与自评打分栏。</div>`}
          </div>
        `).join('')}
      </section>
    `;

    // 四、综合计算 4×5
    const sec4 = `
      <section class="exam-section-block">
        <div class="exam-sec-head"><span>四、综合计算题（每题 5 分，共 20 分）</span><span>调度 · 银行家 · 分页 · 置换/磁盘</span></div>
        ${calcs.map((c, i) => `
          <div class="exam-q-item">
            <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px"><span class="tag tag-gold">${esc(c.topic)}</span><strong style="color:var(--ink-strong)">${i + 1}. ${esc(c.title)}</strong></div>
            <div style="font-size:14.5px;color:var(--body);line-height:1.72">${esc(c.stem)}</div>
            ${st.submitted ? `
              <div class="code-block">${c.steps.map(esc).join('\n')}</div>
              ${renderGradeBar('app:' + c.id, 5)}
            ` : `<div style="font-size:12.5px;color:var(--muted);margin-top:6px">先在草稿纸完整演算，交卷后核对每一步手算过程。</div>`}
          </div>
        `).join('')}
      </section>
    `;

    // 五、PV 同步设计 1×10
    const sec5 = pv ? `
      <section class="exam-section-block">
        <div class="exam-sec-head"><span>五、程序设计 / 同步互斥题（1 题 × 10 分）</span><span>P/V 信号量完整伪代码</span></div>
        <div class="exam-q-item">
          <div style="display:flex;gap:6px;align-items:center;margin-bottom:6px"><span class="tag tag-danger">10 分压轴</span><strong style="color:var(--ink-strong)">${esc(pv.title)}</strong></div>
          <div style="font-size:14.5px;color:var(--body);line-height:1.72">${esc(pv.stem)}</div>
          ${st.submitted ? `
            <div class="code-block">${pv.steps.map(esc).join('\n')}</div>
            ${renderGradeBar('app:' + pv.id, 10)}
          ` : `<div style="font-size:12.5px;color:var(--muted);margin-top:6px">纸面写出信号量定义、初值与完整并发伪代码，交卷后对照采分点。</div>`}
        </div>
      </section>
    ` : '';

    return `<div class="exam-picker-grid">${pickerCards}</div>` + statusBar + sec1 + sec2 + sec3 + sec4 + sec5;
  }

  function bindPracticeEvents(el) {
    el.querySelectorAll('[data-pmode]').forEach(b => b.addEventListener('click', () => {
      clearInterval(examTimer);
      state.pMode = b.dataset.pmode;
      state.pIdx = 0;
      saveState();
      renderPractice();
    }));
    el.querySelectorAll('[data-pstyle]').forEach(b => b.addEventListener('click', () => { state.pStyle = b.dataset.pstyle; saveState(); renderPractice(); }));
    el.querySelectorAll('[data-pch]').forEach(b => b.addEventListener('click', () => { state.pCh = b.dataset.pch; state.pIdx = 0; saveState(); renderPractice(); }));
    el.querySelectorAll('[data-pdiff]').forEach(b => b.addEventListener('click', () => { state.pDiff = b.dataset.pdiff; state.pIdx = 0; saveState(); renderPractice(); }));

    if (state.pMode === 'exam') {
      const exam = getExamObj(state.activeExamId);
      const st = getExamState(exam.id);
      if (!st.submitted) startExamTimer(exam.id);

      el.querySelectorAll('[data-pick-exam]').forEach(b => b.addEventListener('click', () => {
        clearInterval(examTimer);
        state.activeExamId = b.dataset.pickExam;
        if (state.activeExamId === 'random' && !state.customExam) state.customExam = buildRandomFullExam();
        saveState();
        renderPractice();
      }));
      el.querySelectorAll('[data-ex-mcq]').forEach(b => b.addEventListener('click', () => {
        if (st.submitted) return;
        st.mcq[b.dataset.exMcq] = b.dataset.exVal;
        saveState();
        renderPractice();
      }));
      el.querySelectorAll('[data-ex-fill]').forEach(inp => inp.addEventListener('input', () => {
        st.fill[inp.dataset.exFill] = inp.value;
        saveState();
      }));
      el.querySelectorAll('[data-self-k]').forEach(b => b.addEventListener('click', () => {
        st.self[b.dataset.selfK] = Number(b.dataset.selfV);
        saveState();
        renderPractice();
      }));
      const btnSub = el.querySelector('#btnSubmitExam');
      if (btnSub) btnSub.addEventListener('click', () => {
        clearInterval(examTimer);
        st.submitted = true;
        // 错题自动收录到错题本
        const mcqMap = new Map(window.OS_MCQ.map(x => [x.id, x]));
        const fillMap = new Map(window.OS_FILL.map(x => [x.id, x]));
        let missed = 0;
        exam.mcqIds.forEach(id => {
          const q = mcqMap.get(id);
          if (q && st.mcq[id] !== q.ans) { state.wrongBook['mcq:' + id] = true; missed++; }
        });
        exam.fillIds.forEach(id => {
          const f = fillMap.get(id);
          if (f && !checkFillCorrect(f, st.fill[id] || '')) { state.wrongBook['fill:' + id] = true; missed++; }
        });
        saveState();
        renderPractice();
        showToast(`已交卷！${missed} 道客观错题已收入错题本`);
      });
      const btnRes = el.querySelector('#btnResetThisExam');
      if (btnRes) btnRes.addEventListener('click', () => {
        delete state.examStates[exam.id];
        saveState();
        renderPractice();
      });
      const btnReroll = el.querySelector('#btnRerollRandom');
      if (btnReroll) btnReroll.addEventListener('click', () => {
        state.customExam = buildRandomFullExam();
        delete state.examStates.random;
        saveState();
        renderPractice();
        showToast('已重新随机组卷');
      });
      return;
    }

    // 逐题自测事件
    const list = getFilteredDrillList();
    if (list.length === 0 || state.pStyle === 'recite') return;
    const cur = list[state.pIdx];
    const it = cur.item;

    el.querySelectorAll('[data-mopt]').forEach(b => b.addEventListener('click', () => {
      const k = b.dataset.mopt;
      const ok = k === it.ans;
      state.mcqAns[it.id] = { picked: k, submitted: true, ok };
      if (!ok) state.wrongBook['mcq:' + it.id] = true;
      saveState();
      renderPractice();
    }));

    const checkFill = () => {
      const inp = el.querySelector('#drillFillInput');
      if (!inp) return;
      const val = inp.value;
      const ok = checkFillCorrect(it, val);
      state.fillAns[it.id] = { value: val, submitted: true, ok };
      if (!ok) state.wrongBook['fill:' + it.id] = true;
      saveState();
      renderPractice();
    };
    const btnCF = el.querySelector('#btnCheckFill');
    if (btnCF) btnCF.addEventListener('click', checkFill);
    const fillInp = el.querySelector('#drillFillInput');
    if (fillInp) fillInp.addEventListener('keydown', e => { if (e.key === 'Enter') checkFill(); });

    const btnPrev = el.querySelector('#btnPrevP');
    const btnNext = el.querySelector('#btnNextP');
    if (btnPrev) btnPrev.addEventListener('click', () => { if (state.pIdx > 0) { state.pIdx--; saveState(); renderPractice(); } });
    if (btnNext) btnNext.addEventListener('click', () => { if (state.pIdx < list.length - 1) { state.pIdx++; saveState(); renderPractice(); } });

    const btnRedo = el.querySelector('#btnRedoP');
    if (btnRedo) btnRedo.addEventListener('click', () => {
      if (cur.kind === 'mcq') delete state.mcqAns[it.id];
      else delete state.fillAns[it.id];
      saveState();
      renderPractice();
    });

    const btnDrop = el.querySelector('#btnDropWrong');
    if (btnDrop) btnDrop.addEventListener('click', () => {
      delete state.wrongBook[cur.key];
      saveState();
      renderPractice();
      showToast('已移出错题本');
    });

    const btnClear = el.querySelector('#btnClearDrill');
    if (btnClear) btnClear.addEventListener('click', () => {
      if (state.pMode === 'mcq') state.mcqAns = {};
      else if (state.pMode === 'fill') state.fillAns = {};
      else { state.mcqAns = {}; state.fillAns = {}; }
      saveState();
      renderPractice();
      showToast('已清空作答痕迹（错题本保留）');
    });

    el.querySelectorAll('[data-pidx]').forEach(c => c.addEventListener('click', () => {
      state.pIdx = Number(c.dataset.pidx);
      saveState();
      renderPractice();
    }));
  }

  // ==================== 04 渡劫演武台（5 大必考算法交互） ====================
  function renderLab() {
    const el = document.getElementById('view-lab');
    const tabs = [
      { id: 'sched', n: '1. 处理机调度' },
      { id: 'banker', n: '2. 银行家算法' },
      { id: 'paging', n: '3. 分页地址转换' },
      { id: 'replace', n: '4. 页面置换' },
      { id: 'pv', n: '5. PV 同步默写' }
    ];

    let panelHtml = '';
    if (state.activeLab === 'sched') panelHtml = buildSchedLab();
    else if (state.activeLab === 'banker') panelHtml = buildBankerLab();
    else if (state.activeLab === 'paging') panelHtml = buildPagingLab();
    else if (state.activeLab === 'replace') panelHtml = buildReplaceLab();
    else panelHtml = buildPvLab();

    el.innerHTML = `
      <div class="masthead">
        <div>
          <h1>渡劫演武台 · 5 大必考算法交互精算</h1>
          <p class="masthead-sub">默认载入经典真题同款数据，支持一键随机换数出新题、遮罩先算再核对，把 30 分大题变成送分题。</p>
        </div>
      </div>

      <div style="margin-bottom:18px">
        <div class="seg-bar">
          ${tabs.map(t => `<button type="button" class="seg-btn ${state.activeLab === t.id ? 'active' : ''}" data-labtab="${t.id}">${t.n}</button>`).join('')}
        </div>
      </div>

      <div class="lab-panel">${panelHtml}</div>
    `;

    el.querySelectorAll('[data-labtab]').forEach(b => b.addEventListener('click', () => {
      state.activeLab = b.dataset.labtab;
      saveState();
      renderLab();
    }));
    bindLabEvents(el);
  }

  function buildSchedLab() {
    const res = window.OS_LABS.runScheduling(labState.schedJobs, labState.schedAlgo, labState.schedQ);
    const totalDur = Math.max(0.1, res.gantt[res.gantt.length - 1].end - res.gantt[0].start);
    const colorMap = {};
    labState.schedJobs.forEach((j, i) => { colorMap[j.id] = 'c' + (i % 4); });

    const ganttHtml = res.gantt.map(g => {
      const pct = Math.max(8, ((g.end - g.start) / totalDur) * 100);
      return `<div class="gantt-seg ${g.idle ? 'idle' : colorMap[g.id]}" style="flex:${pct}"><span>${esc(g.id)}</span><span class="gantt-time">${g.start}~${g.end}</span></div>`;
    }).join('');

    return `
      <div class="lab-controls">
        <div class="chip-row">
          ${['FCFS', 'SJF', 'SRTF', 'HRRN', 'RR'].map(a => `<button type="button" class="chip ${labState.schedAlgo === a ? 'active' : ''}" data-salgo="${a}">${a}</button>`).join('')}
          ${labState.schedAlgo === 'RR' ? `<span style="font-size:12.5px;color:var(--muted);margin-left:6px">时间片 q = ${labState.schedQ}</span>` : ''}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-sm" id="btnSchedOrig">恢复经典真题</button>
          <button type="button" class="btn btn-sm btn-gold" id="btnSchedRand">随机换数出新题</button>
          <button type="button" class="btn btn-sm btn-tinted" id="btnSchedHide">${labState.schedHide ? '揭晓答案' : '遮住答案先手算'}</button>
        </div>
      </div>

      <div class="section-label"><span class="section-label-left">作业输入表</span><span class="section-label-meta">单核无 I/O</span></div>
      <div class="table-scroll" style="margin-bottom:18px">
        <table class="os-table">
          <thead><tr><th>作业</th><th>到达时间</th><th>运行/服务时间</th>${labState.schedHide ? '' : '<th>完成时刻</th><th>周转时间 T</th><th>带权周转 W</th>'}</tr></thead>
          <tbody>
            ${res.rows.map(r => `
              <tr>
                <td><strong>${esc(r.id)}</strong></td>
                <td>${r.arr}</td>
                <td>${r.srv}</td>
                ${labState.schedHide ? '' : `<td>${r.finish}</td><td style="color:var(--jade);font-weight:700">${r.turn}</td><td style="color:var(--gold);font-weight:700">${r.wTurn}</td>`}
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      ${labState.schedHide ? `<div class="empty-box">先拿草稿纸画出 ${labState.schedAlgo} 时间轴，算完周转和带权周转后再点右上角「揭晓答案」！</div>` : `
        <div class="section-label"><span class="section-label-left">${labState.schedAlgo} 调度甘特时间轴</span><span class="section-label-meta">顺序：${res.order.join(' → ')}</span></div>
        <div class="gantt-wrap">${ganttHtml}</div>
        <div class="kpi-strip">
          <div class="kpi-mini"><span>调度顺序</span><strong style="font-size:15px">${res.order.join('→')}</strong></div>
          <div class="kpi-mini"><span>平均周转时间</span><strong>${res.avgTurn}</strong></div>
          <div class="kpi-mini"><span>平均带权周转时间</span><strong>${res.avgWTurn}</strong></div>
        </div>
      `}
    `;
  }

  function buildBankerLab() {
    const req = labState.bankerReqPid ? { pid: labState.bankerReqPid, vec: labState.bankerReqVec } : null;
    const res = window.OS_LABS.runBanker(labState.bankerTotal, labState.bankerProcs, req);

    return `
      <div class="lab-controls">
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <span class="tag tag-gold">资源总量 (${labState.bankerTotal.join(', ')})</span>
          <span class="tag tag-jade">初始 Available (${res.initAvail.join(', ')})</span>
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-sm" id="btnBkOrig">恢复五进程原题</button>
          <button type="button" class="btn btn-sm btn-gold" id="btnBkRand">随机换矩阵</button>
          <button type="button" class="btn btn-sm btn-tinted" id="btnBkHide">${labState.bankerHide ? '显示安全序列' : '遮罩先手算'}</button>
        </div>
      </div>

      <div class="table-scroll" style="margin-bottom:16px">
        <table class="os-table">
          <thead><tr><th>进程</th><th>Max 最大需求</th><th>Allocation 已分配</th><th>Need = Max - Alloc</th></tr></thead>
          <tbody>
            ${res.baseProcs.map(p => `
              <tr>
                <td><strong>${esc(p.id)}</strong></td>
                <td>(${p.max.join(', ')})</td>
                <td>(${p.alloc.join(', ')})</td>
                <td style="color:var(--gold);font-weight:700">(${p.need.join(', ')})</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>

      <div class="fill-input-row" style="margin:0 0 18px;padding:12px 14px;border-radius:12px;background:var(--fill-subtle)">
        <strong style="font-size:13px;color:var(--jade)">试分配请求检验：</strong>
        <select id="selBkPid" class="ios-input" style="min-width:90px;flex:0;height:34px">
          <option value="">不发请求（仅查初态）</option>
          ${labState.bankerProcs.map(p => `<option value="${p.id}" ${labState.bankerReqPid === p.id ? 'selected' : ''}>${p.id}</option>`).join('')}
        </select>
        <input type="text" id="inpBkVec" class="ios-input" style="min-width:120px;max-width:160px;height:34px" value="${labState.bankerReqVec.join(',')}" placeholder="如 1,0,2" />
        <button type="button" class="btn btn-sm btn-primary" id="btnRunBkReq">试分配验算</button>
      </div>

      ${res.reqNote ? `<div class="explain-trap" style="border-left-color:${res.reqNote.ok ? 'var(--jade)' : 'var(--danger)'};background:${res.reqNote.ok ? 'var(--jade-tint)' : 'var(--danger-tint)'};color:${res.reqNote.ok ? 'var(--jade)' : 'var(--danger)'}">${esc(res.reqNote.msg)}</div>` : ''}

      ${labState.bankerHide ? `<div class="empty-box">自己先在草稿纸算一遍 Need 与 Work 序列，再点右上角「显示安全序列」核对！</div>` : (
        res.safe === null ? '' : `
          <div class="section-label">
            <span class="section-label-left">安全性检查演推表</span>
            <span class="tag ${res.safe ? 'tag-jade' : 'tag-danger'}">${res.safe ? `安全 · ${res.seq.join(' → ')}` : '不安全状态'}</span>
          </div>
          <div class="table-scroll">
            <table class="os-table">
              <thead><tr><th>执行顺序</th><th>当前 Work</th><th>Need</th><th>回收 Allocation</th><th>新 Work = Work+Alloc</th><th>Finish</th></tr></thead>
              <tbody>
                ${res.trace.map(t => `
                  <tr>
                    <td><strong>${esc(t.id)}</strong></td>
                    <td>(${t.workBefore.join(', ')})</td>
                    <td>(${t.need.join(', ')})</td>
                    <td>(${t.alloc.join(', ')})</td>
                    <td style="color:var(--jade);font-weight:700">(${t.workAfter.join(', ')})</td>
                    <td style="color:var(--gold);font-weight:700">true</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `
      )}
    `;
  }

  function buildPagingLab() {
    const res = window.OS_LABS.runPaging(labState.pagingKB, labState.pagingTable, labState.pagingAddr);
    return `
      <div class="lab-controls">
        <div class="chip-row">
          <span style="font-size:13px;color:var(--muted)">页大小：</span>
          ${[1, 2, 4].map(kb => `<button type="button" class="chip ${labState.pagingKB === kb ? 'active' : ''}" data-pkb="${kb}">${kb} KB (0x${(kb * 1024).toString(16).toUpperCase()})</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-sm" id="btnPgOrig">恢复经典真题</button>
          <button type="button" class="btn btn-sm btn-gold" id="btnPgRand">随机出一道新题</button>
        </div>
      </div>

      <div class="fill-input-row" style="margin:0 0 14px">
        <input type="text" id="inpPgAddr" class="ios-input" style="max-width:260px" value="${esc(labState.pagingAddr)}" placeholder="输入如 0x05B7 或 2170" />
        <button type="button" class="btn btn-primary" id="btnRunPg">开始拆位换算</button>
        <button type="button" class="btn btn-sm" data-quick-addr="0x05B7">试 0x05B7</button>
        <button type="button" class="btn btn-sm" data-quick-addr="0x2432">试 0x2432(越界)</button>
        <button type="button" class="btn btn-sm" data-quick-addr="0x0832">试 0x0832(缺页)</button>
      </div>

      <div class="table-scroll" style="margin-bottom:16px">
        <table class="os-table">
          <thead><tr><th>页号 p</th>${labState.pagingTable.map(e => `<th>${e.page}</th>`).join('')}</tr></thead>
          <tbody>
            <tr><td><strong>物理块号 b</strong></td>${labState.pagingTable.map(e => `<td>${e.present ? e.frame : '—'}</td>`).join('')}</tr>
            <tr><td><strong>存在位 P</strong></td>${labState.pagingTable.map(e => `<td style="color:${e.present ? 'var(--jade)' : 'var(--danger)'};font-weight:700">${e.present}</td>`).join('')}</tr>
          </tbody>
        </table>
      </div>

      ${!res.valid ? `<div class="explain-trap">${esc(res.error)}</div>` : `
        <div class="kpi-strip">
          <div class="kpi-mini"><span>逻辑地址（十进制 / 十六进制）</span><strong style="font-size:16px">${res.addr} / ${res.hexAddr}</strong></div>
          <div class="kpi-mini"><span>页号 p ｜ 页内偏移 d (${res.offsetBits}位)</span><strong style="font-size:16px">p = ${res.p} ｜ d = ${res.hexD} (${res.d})</strong></div>
          <div class="kpi-mini"><span>最终转换结果</span><strong style="font-size:16px;color:${res.status === 'hit' ? 'var(--jade)' : 'var(--danger)'}">${res.status === 'hit' ? res.hexPhys : res.status === 'fault' ? '缺页中断' : '越界中断'}</strong></div>
        </div>
        <div class="explain-trap" style="border-left-color:${res.status === 'hit' ? 'var(--jade)' : 'var(--danger)'};background:${res.status === 'hit' ? 'var(--jade-tint)' : 'var(--danger-tint)'};color:${res.status === 'hit' ? 'var(--jade)' : 'var(--danger)'}">
          ${esc(res.summary)}
        </div>
      `}
    `;
  }

  function buildReplaceLab() {
    const seqArr = labState.repSeq.split(/[\s,，]+/).map(x => parseInt(x, 10)).filter(x => !Number.isNaN(x));
    const res = window.OS_LABS.runPageReplace(seqArr, labState.repFrames, labState.repAlgo);
    const rowsHtml = Array.from({ length: labState.repFrames }, (_, r) => `
      <tr>
        <td><strong>块 ${r + 1}</strong></td>
        ${res.steps.map(s => `<td style="text-align:center">${s.frames[r] === null ? '—' : s.frames[r]}</td>`).join('')}
      </tr>
    `).join('');

    return `
      <div class="lab-controls">
        <div class="chip-row">
          ${['LRU', 'FIFO', 'OPT'].map(a => `<button type="button" class="chip ${labState.repAlgo === a ? 'active' : ''}" data-ralgo="${a}">${a}</button>`).join('')}
          <span style="font-size:12.5px;color:var(--muted);margin-left:6px">物理块：</span>
          ${[3, 4, 5].map(f => `<button type="button" class="chip ${labState.repFrames === f ? 'active' : ''}" data-rframes="${f}">${f} 块</button>`).join('')}
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn btn-sm" id="btnRepOrig">恢复经典真题</button>
          <button type="button" class="btn btn-sm btn-gold" id="btnRepRand">随机生成新序列</button>
          <button type="button" class="btn btn-sm btn-tinted" id="btnRepHide">${labState.repHide ? '显示置换表' : '遮罩先手算'}</button>
        </div>
      </div>

      <div class="fill-input-row" style="margin:0 0 16px">
        <input type="text" id="inpRepSeq" class="ios-input" value="${esc(labState.repSeq)}" placeholder="用逗号或空格分隔页面号" />
        <button type="button" class="btn btn-primary" id="btnRunRep">更新推演</button>
      </div>

      ${labState.repHide ? `<div class="empty-box">先拿草稿纸手画 ${labState.repFrames} 行网格推演 ${labState.repAlgo}，算完缺页次数与置换次数再点「显示置换表」！</div>` : `
        <div class="kpi-strip">
          <div class="kpi-mini"><span>缺页次数（含装入空块）</span><strong>${res.faults} / ${res.total}</strong></div>
          <div class="kpi-mini"><span>页面置换次数（仅满块淘汰）</span><strong>${res.replacements} 次</strong></div>
          <div class="kpi-mini"><span>缺页率</span><strong>${res.faultRate}</strong></div>
        </div>
        <div class="table-scroll">
          <table class="os-table">
            <thead>
              <tr><th>访问页</th>${res.steps.map(s => `<th style="text-align:center">${s.page}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${rowsHtml}
              <tr><td><strong>缺/中</strong></td>${res.steps.map(s => `<td class="${s.fault ? 'cell-fault' : 'cell-hit'}">${s.fault ? '缺' : '中'}</td>`).join('')}</tr>
              <tr><td><strong>淘汰页</strong></td>${res.steps.map(s => `<td style="text-align:center;color:var(--muted)">${s.evicted === null ? '—' : s.evicted}</td>`).join('')}</tr>
            </tbody>
          </table>
        </div>
      `}
    `;
  }

  function buildPvLab() {
    const models = window.OS_LABS.PV_MODELS;
    const cur = models.find(m => m.id === labState.pvModelId) || models[0];
    return `
      <div class="lab-controls">
        <div class="chip-row">
          ${models.map(m => `<button type="button" class="chip ${m.id === cur.id ? 'active' : ''}" data-pvid="${m.id}">${esc(m.name)}</button>`).join('')}
        </div>
        <button type="button" class="btn btn-sm ${labState.pvMask ? 'btn-primary' : 'btn-gold'}" id="btnPvMask">
          ${labState.pvMask ? '显示全部 P/V' : '挖空 P/V 默写自测'}
        </button>
      </div>
      <p style="margin:0 0 12px;font-size:14px;color:var(--body)">${esc(cur.desc)}</p>
      <div class="code-block ${labState.pvMask ? 'mask-cloze' : ''}">${renderCloze(cur.code)}</div>
      <p style="margin:10px 0 0;font-size:12.5px;color:var(--muted)">提示：开启「挖空 P/V 默写自测」后，心里默背每个信号量初值与 P/V 顺序，点单个空白逐个核对。</p>
    `;
  }

  function bindLabEvents(el) {
    // 调度
    el.querySelectorAll('[data-salgo]').forEach(b => b.addEventListener('click', () => { labState.schedAlgo = b.dataset.salgo; renderLab(); }));
    const sOrig = el.querySelector('#btnSchedOrig');
    if (sOrig) sOrig.addEventListener('click', () => {
      labState.schedJobs = [
        { id: '作业1', arr: 8.0, srv: 2.0 }, { id: '作业2', arr: 8.5, srv: 0.5 },
        { id: '作业3', arr: 9.0, srv: 0.1 }, { id: '作业4', arr: 9.5, srv: 0.2 }
      ];
      renderLab();
    });
    const sRand = el.querySelector('#btnSchedRand');
    if (sRand) sRand.addEventListener('click', () => { labState.schedJobs = window.OS_LABS.randomSchedJobs(); renderLab(); });
    const sHide = el.querySelector('#btnSchedHide');
    if (sHide) sHide.addEventListener('click', () => { labState.schedHide = !labState.schedHide; renderLab(); });

    // 银行家
    const bkOrig = el.querySelector('#btnBkOrig');
    if (bkOrig) bkOrig.addEventListener('click', () => {
      labState.bankerTotal = [10, 5, 7];
      labState.bankerProcs = [
        { id: 'P0', max: [7, 5, 3], alloc: [0, 1, 0] }, { id: 'P1', max: [3, 2, 2], alloc: [2, 0, 0] },
        { id: 'P2', max: [9, 0, 2], alloc: [3, 0, 2] }, { id: 'P3', max: [2, 2, 2], alloc: [2, 1, 1] },
        { id: 'P4', max: [4, 3, 3], alloc: [0, 0, 2] }
      ];
      labState.bankerReqPid = '';
      renderLab();
    });
    const bkRand = el.querySelector('#btnBkRand');
    if (bkRand) bkRand.addEventListener('click', () => {
      const c = window.OS_LABS.randomBankerCase();
      labState.bankerTotal = c.total;
      labState.bankerProcs = c.procs;
      labState.bankerReqPid = '';
      renderLab();
    });
    const bkHide = el.querySelector('#btnBkHide');
    if (bkHide) bkHide.addEventListener('click', () => { labState.bankerHide = !labState.bankerHide; renderLab(); });
    const bkRun = el.querySelector('#btnRunBkReq');
    if (bkRun) bkRun.addEventListener('click', () => {
      labState.bankerReqPid = el.querySelector('#selBkPid').value;
      const parts = el.querySelector('#inpBkVec').value.split(/[\s,，]+/).map(x => parseInt(x, 10) || 0);
      labState.bankerReqVec = [parts[0] || 0, parts[1] || 0, parts[2] || 0];
      renderLab();
    });
    const bkInp = el.querySelector('#inpBkVec');
    if (bkInp && bkRun) bkInp.addEventListener('keydown', e => { if (e.key === 'Enter') bkRun.click(); });

    // 分页
    el.querySelectorAll('[data-pkb]').forEach(b => b.addEventListener('click', () => { labState.pagingKB = Number(b.dataset.pkb); renderLab(); }));
    el.querySelectorAll('[data-quick-addr]').forEach(b => b.addEventListener('click', () => { labState.pagingAddr = b.dataset.quickAddr; renderLab(); }));
    const pgRun = el.querySelector('#btnRunPg');
    if (pgRun) pgRun.addEventListener('click', () => { labState.pagingAddr = el.querySelector('#inpPgAddr').value; renderLab(); });
    const pgInp = el.querySelector('#inpPgAddr');
    if (pgInp && pgRun) pgInp.addEventListener('keydown', e => { if (e.key === 'Enter') pgRun.click(); });
    const pgOrig = el.querySelector('#btnPgOrig');
    if (pgOrig) pgOrig.addEventListener('click', () => {
      labState.pagingKB = 1;
      labState.pagingAddr = '0x05B7';
      labState.pagingTable = [
        { page: 0, frame: 5, present: 1 }, { page: 1, frame: 7, present: 1 },
        { page: 2, frame: 0, present: 0 }, { page: 3, frame: 9, present: 1 }, { page: 4, frame: 0, present: 0 }
      ];
      renderLab();
    });
    const pgRand = el.querySelector('#btnPgRand');
    if (pgRand) pgRand.addEventListener('click', () => {
      const c = window.OS_LABS.randomPagingCase();
      labState.pagingKB = c.pageKB;
      labState.pagingTable = c.pageTable;
      labState.pagingAddr = c.addrHex;
      renderLab();
    });

    // 页面置换
    el.querySelectorAll('[data-ralgo]').forEach(b => b.addEventListener('click', () => { labState.repAlgo = b.dataset.ralgo; renderLab(); }));
    el.querySelectorAll('[data-rframes]').forEach(b => b.addEventListener('click', () => { labState.repFrames = Number(b.dataset.rframes); renderLab(); }));
    const rRun = el.querySelector('#btnRunRep');
    if (rRun) rRun.addEventListener('click', () => { labState.repSeq = el.querySelector('#inpRepSeq').value; renderLab(); });
    const rInp = el.querySelector('#inpRepSeq');
    if (rInp && rRun) rInp.addEventListener('keydown', e => { if (e.key === 'Enter') rRun.click(); });
    const rOrig = el.querySelector('#btnRepOrig');
    if (rOrig) rOrig.addEventListener('click', () => { labState.repAlgo = 'LRU'; labState.repFrames = 4; labState.repSeq = '1, 2, 3, 6, 4, 7, 3, 2, 1, 4, 7, 5'; renderLab(); });
    const rRand = el.querySelector('#btnRepRand');
    if (rRand) rRand.addEventListener('click', () => { labState.repSeq = window.OS_LABS.randomReplaceSeq(); renderLab(); });
    const rHide = el.querySelector('#btnRepHide');
    if (rHide) rHide.addEventListener('click', () => { labState.repHide = !labState.repHide; renderLab(); });

    // PV 同步
    el.querySelectorAll('[data-pvid]').forEach(b => b.addEventListener('click', () => { labState.pvModelId = b.dataset.pvid; renderLab(); }));
    const pvM = el.querySelector('#btnPvMask');
    if (pvM) pvM.addEventListener('click', () => { labState.pvMask = !labState.pvMask; renderLab(); });
  }

  // ==================== Spotlight 全局速查 ====================
  function buildSearchIndex() {
    const idx = [];
    window.OS_CHAPTERS.forEach(c => {
      c.confusions.forEach(cf => idx.push({
        kind: '408 辨析', sub: c.num, text: `${cf.topic} — ${cf.pitfall}`,
        hay: `${c.num} ${c.title} ${cf.topic} ${cf.leftDesc} ${cf.rightDesc} ${cf.pitfall}`,
        go: () => goTo({ view: 'learn', ch: c.id, ltab: 'confusions' })
      }));
      c.sections.forEach(sec => sec.points.forEach(p => {
        const clean = stripCloze(p);
        idx.push({
          kind: '考点', sub: c.num, text: clean,
          hay: `${c.num} ${sec.title} ${clean}`,
          go: () => goTo({ view: 'learn', ch: c.id, ltab: 'points' })
        });
      }));
    });
    window.OS_SHORTS.forEach(s => idx.push({
      kind: '5分简答', sub: s.chName, text: `${s.title} · ${s.mnemonic}`,
      hay: `${s.title} ${s.mnemonic} ${s.points.map(stripCloze).join(' ')}`,
      go: () => goTo({ view: 'learn', ch: s.ch, ltab: 'shorts' })
    }));
    window.OS_MCQ.forEach((q, i) => idx.push({
      kind: q.diff === '408' ? '408单选' : '单选', sub: q.chName, text: `${q.q}（${q.ans}）`,
      hay: `${q.chName} ${q.q} ${q.opts.join(' ')} ${q.trap} ${q.exp}`,
      go: () => { state.pDiff = 'all'; goTo({ view: 'practice', pmode: 'mcq', pCh: 'all', pIdx: i }); }
    }));
    window.OS_FILL.forEach((f, i) => idx.push({
      kind: '填空', sub: f.chName, text: `${f.q} → ${f.ans}`,
      hay: `${f.chName} ${f.q} ${f.ans} ${f.accept.join(' ')} ${f.tip}`,
      go: () => goTo({ view: 'practice', pmode: 'fill', pCh: 'all', pIdx: i })
    }));
    return idx;
  }

  const SEARCH_INDEX = buildSearchIndex();
  let searchHits = [];

  function renderSearch(query) {
    const box = document.getElementById('searchResults');
    const q = query.trim();
    if (!q) {
      searchHits = SEARCH_INDEX.filter(x => x.kind === '408 辨析').slice(0, 8);
      box.innerHTML = `<div style="padding:6px 12px 4px;font-size:11.5px;color:var(--muted)">高频 408 易混速查</div>` +
        searchHits.map((h, i) => `<button type="button" class="sr-item" data-sr="${i}"><div class="sr-meta"><span class="tag tag-gold">${esc(h.kind)}</span><span>${esc(h.sub)}</span></div><div class="sr-text">${esc(h.text.slice(0, 110))}</div></button>`).join('');
    } else {
      const ql = q.toLowerCase();
      searchHits = SEARCH_INDEX.filter(x => x.hay.toLowerCase().includes(ql)).slice(0, 18);
      if (searchHits.length === 0) {
        box.innerHTML = `<div class="sr-empty">未找到“${esc(q)}”，试试 TLB、银行家、Belady、inode、SPOOLing、管道。</div>`;
        return;
      }
      const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi');
      box.innerHTML = searchHits.map((h, i) => `
        <button type="button" class="sr-item" data-sr="${i}">
          <div class="sr-meta"><span class="tag tag-jade">${esc(h.kind)}</span><span>${esc(h.sub)}</span></div>
          <div class="sr-text">${esc(h.text.slice(0, 120)).replace(re, m => `<mark>${m}</mark>`)}</div>
        </button>
      `).join('');
    }
    box.querySelectorAll('[data-sr]').forEach(b => b.addEventListener('click', () => {
      const hit = searchHits[Number(b.dataset.sr)];
      closeSearch();
      if (hit) hit.go();
    }));
  }

  function openSearch() {
    document.getElementById('searchModal').hidden = false;
    const inp = document.getElementById('searchInput');
    inp.value = '';
    renderSearch('');
    setTimeout(() => inp.focus(), 10);
  }

  function closeSearch() { document.getElementById('searchModal').hidden = true; }

  // ==================== 全局事件 ====================
  function bindGlobal() {
    document.getElementById('btnBrandHome').addEventListener('click', () => goTo({ view: 'overview' }));
    document.querySelectorAll('.nav-tab, .dock-btn').forEach(b => b.addEventListener('click', () => goTo({ view: b.dataset.view })));
    document.getElementById('btnToggleCloze').addEventListener('click', () => {
      state.clozeHidden = !state.clozeHidden;
      if (state.clozeHidden) document.querySelectorAll('.cloze.revealed').forEach(x => x.classList.remove('revealed'));
      applyCloze();
      saveState();
    });
    document.getElementById('btnToggleTheme').addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      applyTheme();
      saveState();
    });
    document.getElementById('btnOpenSearch').addEventListener('click', openSearch);
    document.getElementById('btnCloseSearch').addEventListener('click', closeSearch);
    document.getElementById('searchModal').addEventListener('click', e => { if (e.target.id === 'searchModal') closeSearch(); });
    document.getElementById('searchInput').addEventListener('input', e => renderSearch(e.target.value));

    document.addEventListener('click', e => {
      const c = e.target.closest('.cloze');
      if (c) c.classList.toggle('revealed');
    });

    document.addEventListener('keydown', e => {
      const modal = document.getElementById('searchModal');
      if (!modal.hidden) {
        if (e.key === 'Escape') closeSearch();
        else if (e.key === 'Enter' && searchHits.length > 0) { e.preventDefault(); const h = searchHits[0]; closeSearch(); h.go(); }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); return; }
      if (e.target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
      if (e.key === '/') { e.preventDefault(); openSearch(); return; }

      if (state.view === 'practice' && state.pMode !== 'exam' && state.pStyle === 'drill') {
        if (e.key === 'ArrowRight') { const n = document.getElementById('btnNextP'); if (n && !n.disabled) n.click(); }
        else if (e.key === 'ArrowLeft') { const p = document.getElementById('btnPrevP'); if (p && !p.disabled) p.click(); }
        else if (['1', '2', '3', '4'].includes(e.key)) {
          const opts = document.querySelectorAll('#view-practice .opt-btn:not(:disabled)');
          if (opts[Number(e.key) - 1]) opts[Number(e.key) - 1].click();
        }
      }
    });
  }

  applyTheme();
  applyCloze();
  bindGlobal();
  syncChrome();
  goTo({ view: state.view || 'overview', noScroll: true });
})();
