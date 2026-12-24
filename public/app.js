import { initChallenge, showChalTab } from './challenge.js?v=2.12';
import {
  normalizeEntryInput,
  calculateProgressPercent,
  getProgressColorClass,
  detectEntryAnomalies,
  scanAllAnomalies,
  getEntryCompleteness,
  SANITY_BOUNDS,
} from './shared/entryValidation.js';
import {
  buildProvinceRoundBunchStats,
  buildSummaryCsvRows,
  computeHistogram as buildHistogram,
} from './shared/stats.js';
import { renderMarkdown } from './shared/markdown.js';

const PROVINCES = [
  { code: 'nakhon_pathom', label: 'นครปฐม' },
  { code: 'ratchaburi', label: 'ราชบุรี' },
  { code: 'samut_sakhon', label: 'สมุทรสาคร' },
  { code: 'samut_songkhram', label: 'สมุทรสงคราม' },
];

const LOGIN_ACCOUNTS = [
  // ส่วนกลาง & ผู้ดูแลระบบ & เขต
  { code: 'doae_hq', label: '🏛️ กรมส่งเสริมการเกษตร (ส่วนกลาง)' },
  { code: 'region2', label: '🏢 สสก.เขต 2 ราชบุรี (ภาคตะวันตก)' },
  { code: 'admin', label: '👑 ผู้ดูแลระบบหลัก (Admin)' },

  // 4 จังหวัด
  { code: 'prov70', label: '🌴 สำนักงานเกษตรจังหวัดราชบุรี (70)' },
  { code: 'prov73', label: '🌴 สำนักงานเกษตรจังหวัดนครปฐม (73)' },
  { code: 'prov74', label: '🌴 สำนักงานเกษตรจังหวัดสมุทรสาคร (74)' },
  { code: 'prov75', label: '🌴 สำนักงานเกษตรจังหวัดสมุทรสงคราม (75)' },

  // ราชบุรี (70) 10 อำเภอ
  { code: '7001', label: '🌾 7001 เกษตรอำเภอเมืองราชบุรี' },
  { code: '7002', label: '🌾 7002 เกษตรอำเภอจอมบึง' },
  { code: '7003', label: '🌾 7003 เกษตรอำเภอสวนผึ้ง' },
  { code: '7004', label: '🌾 7004 เกษตรอำเภอดำเนินสะดวก' },
  { code: '7005', label: '🌾 7005 เกษตรอำเภอบ้านโป่ง' },
  { code: '7006', label: '🌾 7006 เกษตรอำเภอบางแพ' },
  { code: '7007', label: '🌾 7007 เกษตรอำเภอโพธาราม' },
  { code: '7008', label: '🌾 7008 เกษตรอำเภอปากท่อ' },
  { code: '7009', label: '🌾 7009 เกษตรอำเภอวัดเพลง' },
  { code: '7010', label: '🌾 7010 เกษตรอำเภอบ้านคา' },

  // นครปฐม (73) 7 อำเภอ
  { code: '7301', label: '🌾 7301 เกษตรอำเภอเมืองนครปฐม' },
  { code: '7302', label: '🌾 7302 เกษตรอำเภอกำแพงแสน' },
  { code: '7303', label: '🌾 7303 เกษตรอำเภอนครชัยศรี' },
  { code: '7304', label: '🌾 7304 เกษตรอำเภอดอนตูม' },
  { code: '7305', label: '🌾 7305 เกษตรอำเภอบางเลน' },
  { code: '7306', label: '🌾 7306 เกษตรอำเภอสามพราน' },
  { code: '7307', label: '🌾 7307 เกษตรอำเภอพุทธมณฑล' },

  // สมุทรสาคร (74) 3 อำเภอ
  { code: '7401', label: '🌾 7401 เกษตรอำเภอเมืองสมุทรสาคร' },
  { code: '7402', label: '🌾 7402 เกษตรอำเภอกระทุ่มแบน' },
  { code: '7403', label: '🌾 7403 เกษตรอำเภอบ้านแพ้ว' },

  // สมุทรสงคราม (75) 3 อำเภอ
  { code: '7501', label: '🌾 7501 เกษตรอำเภอเมืองสมุทรสงคราม' },
  { code: '7502', label: '🌾 7502 เกษตรอำเภอบางคนที' },
  { code: '7503', label: '🌾 7503 เกษตรอำเภออัมพวา' },

  // เดิม (เข้ากันได้ย้อนหลัง)
  { code: 'doae', label: '🏛️ doae (ส่วนกลาง)' },
  { code: 'ratchaburi', label: '🌴 ratchaburi (ราชบุรี)' },
  { code: 'nakhon_pathom', label: '🌴 nakhon_pathom (นครปฐม)' },
  { code: 'samut_sakhon', label: '🌴 samut_sakhon (สมุทรสาคร)' },
  { code: 'samut_songkhram', label: '🌴 samut_songkhram (สมุทรสงคราม)' },
];

const ROLE_LABELS = {
  admin: 'ผู้ดูแลระบบหลัก',
  central: 'ส่วนกลาง (กรม)',
  region: 'ระดับเขต',
  province: 'ผู้ใช้งานระดับจังหวัด',
  district: 'ผู้ใช้งานระดับอำเภอ',
};

const state = {
  user: null,
  data: null,
  demoMode: false,
  activeRound: 1,
  activeTab: 'entry',
  dashboardView: 'cards',
  systemMode: localStorage.getItem('coconut_system_mode') || 'quality',
  challengeInitialized: false,
  anomalyFilter: 'all',
  pendingSavePayload: null,
  currentPhotos: [],
  pendingImportCsv: null,
  knowledgeCatalog: null,
  activeKnowledgeSubtab: '3d',
  activeArticle: null,
};

function activeProvinces() {
  if (!state.user) return [];
  if (state.user.role === 'admin') return PROVINCES;
  return PROVINCES.filter((p) => p.code === state.user.province_code);
}

const el = (id) => document.getElementById(id);

init();

async function init() {
  fillSelect(el('loginProvince'), LOGIN_ACCOUNTS, 'code', 'label');
  fillSelect(el('province'), PROVINCES, 'code', 'label');
  fillNumberSelect(el('round'), 1, 6, 'รอบที่ ');
  fillNumberSelect(el('plot'), 1, 10, 'แปลงที่ ');
  // Keep the original controls and their event handlers in both layouts.
  for (const nav of document.querySelectorAll('nav.tabs')) {
    const menu = document.createElement('select');
    menu.className = 'page-menu';
    menu.setAttribute('aria-label', nav.getAttribute('aria-label'));
    const tabs = [...nav.querySelectorAll('button')];
    tabs.forEach((tab, i) => menu.add(new Option((tab.querySelector('span') || tab).textContent.trim(), i)));
    menu.onchange = () => tabs[menu.selectedIndex].click();
    nav.append(menu);
  }
  for (const panel of document.querySelectorAll('.instructions-panel, .tab-guide-box, .economy-config-panel, #chalBaselineBox')) {
    const details = document.createElement('details');
    details.className = 'fold-panel';
    const summary = document.createElement('summary');
    summary.textContent = panel.id === 'chalBaselineBox' ? 'รายละเอียดและเครื่องมือคาดการณ์จากฐานปี 2569'
      : panel.matches('.economy-config-panel') ? 'ปรับสมมติฐานราคา พื้นที่ และผลผลิต' : 'ดูคู่มือการใช้งาน';
    panel.before(details);
    details.append(summary, panel);
  }
  const audit = el('auditTab').querySelectorAll('.audit-section-panel');
  audit[0].before(audit[1]);
  el('statsSummaryCards').after(el('outlierPanel'));
  bindEvents();
  try {
    const config = await api('/api/config');
    state.demoMode = config.demoMode === true;
    window.COCONUT_DEMO_MODE = state.demoMode;
    el('demoNotice').hidden = !state.demoMode;
  } catch (error) { }
  await loadMe();
}

function bindEvents() {
  el('loginForm').addEventListener('submit', login);
  el('logoutBtn').addEventListener('click', logout);
  el('entryForm').addEventListener('submit', saveEntry);
  el('loadBtn').addEventListener('click', loadEntry);
  el('refreshBtn').addEventListener('click', loadDashboard);
  el('loginProvince')?.addEventListener('change', (e) => {
    if (e.target.value && el('loginUsername')) {
      el('loginUsername').value = e.target.value;
      el('loginPin')?.focus();
    }
  });
  el('btnOpenSystemLogsModal')?.addEventListener('click', openSystemLogsModal);
  el('btnCloseSystemLogsModal')?.addEventListener('click', closeSystemLogsModal);
  el('btnCloseLogDiffModal')?.addEventListener('click', () => { if (el('logDiffModal')) el('logDiffModal').hidden = true; });
  el('btnRefreshLogs')?.addEventListener('click', loadSystemLogs);
  el('logActionFilter')?.addEventListener('change', loadSystemLogs);
  el('logTypeFilter')?.addEventListener('change', loadSystemLogs);
  let _logSearchTimer = null;
  el('logSearchInput')?.addEventListener('input', () => {
    clearTimeout(_logSearchTimer);
    _logSearchTimer = setTimeout(loadSystemLogs, 350);
  });
  el('bunchRefreshBtn').addEventListener('click', loadDashboard);
  el('econRefreshBtn').addEventListener('click', renderEconomy);
  el('econRecalcBtn').addEventListener('click', renderEconomy);
  el('addPlotBtn').addEventListener('click', addPlot);
  el('deletePlotBtn').addEventListener('click', deletePlot);

  initSteppers();

  // Photo Attachment (D1)
  el('photoFileInput')?.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handlePhotoUpload(e.target.files[0]);
    }
  });
  el('btnClosePhotoModal')?.addEventListener('click', closePhotoLightbox);

  // Change PIN
  el('changePinBtn')?.addEventListener('click', openChangePinModal);
  el('btnCloseChangePinModal')?.addEventListener('click', closeChangePinModal);
  el('btnCancelChangePin')?.addEventListener('click', closeChangePinModal);
  el('changePinForm')?.addEventListener('submit', handleChangePin);

  // Batch CSV Import
  el('batchImportBtn')?.addEventListener('click', openBatchImportModal);
  el('btnCloseBatchImportModal')?.addEventListener('click', closeBatchImportModal);
  el('btnCancelBatchImport')?.addEventListener('click', closeBatchImportModal);
  el('btnSelectCsvFile')?.addEventListener('click', () => el('batchCsvFileInput')?.click());
  el('batchCsvFileInput')?.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleCsvFileSelect(e.target.files[0]);
    }
  });
  el('btnCommitBatchImport')?.addEventListener('click', commitBatchImport);
  const csvDropZone = el('csvDropZone');
  if (csvDropZone) {
    csvDropZone.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      csvDropZone.style.borderColor = 'var(--primary)';
      csvDropZone.style.background = '#f0fdf4';
    });
    csvDropZone.addEventListener('dragleave', () => {
      csvDropZone.style.borderColor = 'var(--line)';
      csvDropZone.style.background = '#fafafa';
    });
    csvDropZone.addEventListener('drop', (e) => {
      e.preventDefault();
      csvDropZone.style.borderColor = 'var(--line)';
      csvDropZone.style.background = '#fafafa';
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleCsvFileSelect(e.dataTransfer.files[0]);
      }
    });
  }

  // 21-Day Calendar
  el('harvestCalendarBtn')?.addEventListener('click', openHarvestCalendarModal);
  el('btnCloseCalendarModal')?.addEventListener('click', closeHarvestCalendarModal);
  el('btnOkCalendarModal')?.addEventListener('click', closeHarvestCalendarModal);
  el('calStartDate')?.addEventListener('change', renderHarvestCycles);

  // Executive Print Report
  el('printReportBtn')?.addEventListener('click', openExecutivePrintReport);
  el('btnClosePrintModal')?.addEventListener('click', closeExecutivePrintReport);
  el('btnExecutePrint')?.addEventListener('click', () => window.print());

  // Offline Draft Resilience
  el('btnRestoreDraft')?.addEventListener('click', restoreDraft);
  el('btnDiscardDraft')?.addEventListener('click', discardDraft);

  ['quality', 'below', 'domestic', 'damaged', 'weight', 'circum', 'price_standard', 'price_below', 'price_domestic', 'price_damaged', 'notes'].forEach((id) => {
    el(id)?.addEventListener('input', () => {
      if (['quality', 'below', 'domestic', 'damaged'].includes(id)) calcTotal();
      checkCurrentFormAnomalies();
      triggerAutoDraftSave();
    });
  });

  ['round', 'province', 'plot', 'bunch'].forEach((id) => el(id).addEventListener('change', loadEntry));

  document.querySelectorAll('.tab[data-tab]').forEach((button) => {
    button.addEventListener('click', () => showTab(button.dataset.tab));
  });

  el('auditRefreshBtn')?.addEventListener('click', loadAuditTab);
  el('auditExportBtn')?.addEventListener('click', exportAuditData);
  el('btnCancelAnomalySave')?.addEventListener('click', closeAnomalyModal);
  el('btnConfirmAnomalySave')?.addEventListener('click', confirmAnomalySave);
  el('auditLogProvinceFilter')?.addEventListener('change', loadAuditLogs);

  document.querySelectorAll('#anomalyFilterPills .filter-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('#anomalyFilterPills .filter-pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      state.anomalyFilter = pill.dataset.filter;
      renderAnomalyScanner();
    });
  });

  el('btnModeQuality')?.addEventListener('click', () => switchSystemMode('quality'));
  el('btnModeChallenge')?.addEventListener('click', () => switchSystemMode('challenge'));

  // Knowledge Hub & 3D Atlas
  el('btnSubnav3D')?.addEventListener('click', () => switchKnowledgeSubtab('3d'));
  el('btnSubnavArticles')?.addEventListener('click', () => switchKnowledgeSubtab('articles'));
  el('btnSubnav9Stages')?.addEventListener('click', () => switchKnowledgeSubtab('stages'));
  el('btnReload3DIframe')?.addEventListener('click', reload3DAtlas);
  el('knowledgeSearchInput')?.addEventListener('input', (e) => renderKnowledgeTopics(e.target.value));

  // Article Modal
  el('btnCloseArticleModal')?.addEventListener('click', closeKnowledgeArticle);
  el('btnBottomCloseArticleModal')?.addEventListener('click', closeKnowledgeArticle);
  el('btnPrintArticle')?.addEventListener('click', () => window.print());

  // Quick 3D Modal
  el('btnQuick3DAtlas')?.addEventListener('click', openQuick3DModal);
  el('btnChalQuick3DAtlas')?.addEventListener('click', openQuick3DModal);
  el('btnCloseQuick3DModal')?.addEventListener('click', closeQuick3DModal);

  // Footer 3D & Knowledge actions
  el('btnFooterOpen3D')?.addEventListener('click', openQuick3DModal);
  el('btnFooterOpenKnowledge')?.addEventListener('click', () => {
    if (state.systemMode === 'challenge') {
      if (typeof window.chalShowKnowledge === 'function') {
        window.chalShowKnowledge();
      }
    } else {
      showTab('knowledge');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });
}

async function login(event) {
  event.preventDefault();
  setStatus('loginStatus', 'กำลังตรวจสอบ PIN...', '');
  try {
    const response = await api('/api/login', {
      method: 'POST',
      body: {
        username: (el('loginUsername')?.value || el('loginProvince')?.value || '').trim(),
        province_code: (el('loginUsername')?.value || el('loginProvince')?.value || '').trim(),
        pin: el('loginPin').value.trim(),
      },
    });
    state.user = response.user;
    try {
      if (response.session_id) localStorage.setItem('coconut_session_id', response.session_id);
      if (response.user) localStorage.setItem('coconut_user', JSON.stringify(response.user));
    } catch (e) { }
    el('loginPin').value = '';
    showApp();
    try { await loadDashboard(); } catch (e) { console.warn('loadDashboard error', e); }
    try { await loadEntry(); } catch (e) { console.warn('loadEntry error', e); }
  } catch (error) {
    setStatus('loginStatus', `เข้าสู่ระบบไม่สำเร็จ: ${error.message}`, 'error');
  }
}

async function logout() {
  try {
    localStorage.removeItem('coconut_session_id');
    localStorage.removeItem('coconut_user');
  } catch (e) { }
  await api('/api/logout', { method: 'POST', body: {} }).catch(() => null);
  state.user = null;
  state.data = null;
  showLogin();
}

async function loadMe() {
  let hasCachedUser = false;
  try {
    const cachedUser = localStorage.getItem('coconut_user');
    if (cachedUser) {
      state.user = JSON.parse(cachedUser);
      hasCachedUser = true;
      showApp();
      const savedTab = localStorage.getItem('coconut_active_tab');
      if (savedTab) showTab(savedTab);
    }
  } catch (e) { }

  try {
    const response = await api('/api/me');
    state.user = response.user;
    try { localStorage.setItem('coconut_user', JSON.stringify(response.user)); } catch (e) { }
    showApp();
    const savedTab = localStorage.getItem('coconut_active_tab');
    if (savedTab) showTab(savedTab);
  } catch (error) {
    const isAuthError = error && (String(error.message).includes('401') || String(error.message).includes('เข้าสู่ระบบ') || String(error.message).includes('session') || String(error.message).includes('unauthorized'));
    if (isAuthError || !hasCachedUser) {
      try {
        localStorage.removeItem('coconut_session_id');
        localStorage.removeItem('coconut_user');
      } catch (e) { }
      state.user = null;
      showLogin();
      return;
    }
  }

  try { await loadDashboard(); } catch (e) { console.warn('loadDashboard error', e); }
  try { await loadEntry(); } catch (e) { console.warn('loadEntry error', e); }
}

async function loadEntry() {
  if (!state.user) return;

  updatePlotSelect();

  setStatus('entryStatus', 'กำลังโหลดข้อมูลเดิม...', '');
  const params = new URLSearchParams({
    round: el('round').value,
    province_code: provinceForRequest(),
    plot: el('plot').value,
    bunch: el('bunch').value,
  });

  try {
    const { entry } = await api(`/api/entry?${params}`);
    setEntry(entry || {});
    setStatus('entryStatus', entry ? 'โหลดข้อมูลเดิมแล้ว' : 'ยังไม่มีข้อมูลสำหรับจุดนี้', entry ? 'success' : '');
    renderCompletion();
    checkCurrentFormAnomalies();
    await loadPhotosForCurrentPoint();
    checkOfflineDraft();
  } catch (error) {
    setStatus('entryStatus', error.message, 'error');
  }
}

async function saveEntry(event) {
  event.preventDefault();

  const total = (Number(el('quality').value) || 0) + (Number(el('below').value) || 0) + (Number(el('domestic').value) || 0) + (Number(el('damaged').value) || 0);
  if (total > 0) {
    const missing = [];
    const w = el('weight').value.trim();
    const c = el('circum').value.trim();
    const ps = el('price_standard').value.trim();
    const pb = el('price_below').value.trim();
    const pd = el('price_domestic').value.trim();
    const pdm = el('price_damaged').value.trim();

    if (!w || Number(w) <= 0) missing.push('<strong>น้ำหนักเฉลี่ย (กก.)</strong> (ต้องระบุและมากกว่า 0)');
    if (!c || Number(c) <= 0) missing.push('<strong>เส้นรอบวงเฉลี่ย (ซม.)</strong> (ต้องระบุและมากกว่า 0)');
    if (!ps || Number(ps) < 0) missing.push('<strong>ราคาเกรด 1.80 ขึ้นไป (บาท)</strong> (ต้องระบุ)');
    if (!pb || Number(pb) < 0) missing.push('<strong>ราคาเกรด 1.40 - 1.79 (บาท)</strong> (ต้องระบุ)');
    if (!pd || Number(pd) < 0) missing.push('<strong>ราคาเกรด 1.20 - 1.39 (บาท)</strong> (ต้องระบุ)');
    if (!pdm || Number(pdm) < 0) missing.push('<strong>ราคาเกรดต่ำกว่า 1.20 (บาท)</strong> (ต้องระบุ)');

    if (missing.length > 0) {
      setStatus('entryStatus', `
        <div style="font-weight: 800; margin-bottom: 6px;">⚠️ ไม่สามารถบันทึกข้อมูลได้ เนื่องจากข้อมูลไม่ครบถ้วน:</div>
        <ul style="margin: 0; padding-left: 20px; text-align: left;">
          ${missing.map(m => `<li>${m}</li>`).join('')}
        </ul>
      `, 'error-box');
      return;
    }
  }

  // **1. Validate early with shared logic**
  let validated;
  try {
    validated = normalizeEntryInput({
      round: el('round').value,
      province_code: provinceForRequest(),
      plot: el('plot').value,
      bunch: el('bunch').value,
      quality: el('quality').value,
      below: el('below').value,
      domestic: el('domestic').value,
      damaged: el('damaged').value,
      weight: el('weight').value,
      circum: el('circum').value,
      price_standard: el('price_standard').value,
      price_below: el('price_below').value,
      price_domestic: el('price_domestic').value,
      price_damaged: el('price_damaged').value,
      notes: el('notes').value,
    });
  } catch (validationError) {
    setStatus('entryStatus', validationError.message, 'error-box');
    return; // Stop here, don't hit API
  }

  // **2. Check for severe anomalies or extra-zero suspects**
  const anomalies = detectEntryAnomalies(validated);
  const severeOrZeroAnomalies = anomalies.filter((a) => a.level === 'error' || a.isExtraZeroSuspect);
  if (severeOrZeroAnomalies.length > 0) {
    state.pendingSavePayload = validated;
    showAnomalyModal(severeOrZeroAnomalies);
    return;
  }

  await performSaveEntry(validated);
}

async function performSaveEntry(validated) {
  setLoading(true);
  setStatus('entryStatus', 'กำลังบันทึกข้อมูล...', '');

  try {
    await api('/api/entry', {
      method: 'POST',
      body: validated,
    });
    setStatus('entryStatus', '<strong>บันทึกข้อมูลสำเร็จ ✅</strong>', 'success-box');
    setTimeout(() => {
      const statusEl = el('entryStatus');
      if (statusEl?.className.includes('success-box')) {
        setStatus('entryStatus', '', '');
      }
    }, 4000);
    await loadDashboard();
    renderCompletion();
    checkCurrentFormAnomalies();
    clearOfflineDraft();
    if (state.activeTab === 'audit') loadAuditTab();
  } catch (error) {
    setStatus('entryStatus', error.message, 'error-box');
  } finally {
    setLoading(false);
  }
}

async function loadDashboard() {
  if (!state.user) return;
  state.data = await api('/api/dashboard');
  buildRoundButtons();
  renderDashboard();
  renderBunchAnalysis();
  renderCompletion();
  updateAuditBadge();
  if (state.activeTab === 'audit') loadAuditTab();
}

function buildRoundButtons() {
  buildRoundButtonsFor(el('roundButtons'));
  buildRoundButtonsFor(el('analysisRounds'));
}

function buildRoundButtonsFor(wrap) {
  wrap.innerHTML = '';
  wrap.append(roundButton('ทุกรอบ', 'all'));

  for (const round of state.data.roundDates) {
    wrap.append(roundButton(`${round.label} | ${round.start} - ${round.end}`, String(round.number)));
  }
}

function roundButton(label, value) {
  const button = document.createElement('button');
  button.textContent = label;
  button.dataset.round = value;
  button.addEventListener('click', () => {
    state.activeRound = value === 'all' ? 'all' : Number(value);
    renderDashboard();
    renderBunchAnalysis();
  });
  return button;
}

function renderDashboard() {
  const agg = aggregate();
  renderOverall(agg.overall);
  renderCards(agg.provinces);
  renderVisual(agg.provinces);
  renderTable(agg.provinces);
  el('roundButtons').querySelectorAll('button').forEach((button) => {
    button.classList.toggle('active', isActiveRoundButton(button));
  });
  el('provinceCards').hidden = false;
  el('dashboardVisual').hidden = false;
  document.querySelector('.table-wrap').hidden = false;
}

function isActiveRoundButton(button) {
  return state.activeRound === 'all'
    ? button.dataset.round === 'all'
    : Number(button.dataset.round) === state.activeRound;
}

function renderCompletion() {
  if (!state.data || !state.user) return;
  const provinceCode = provinceForRequest();
  const roundNumber = Number(el('round').value);
  const round = state.data.rounds.find((item) => item.round === roundNumber);
  const provinceData = round?.provinces?.[provinceCode];
  const maxRows = provinceData?.maxRows || 20;
  const key = `${provinceCode}-${roundNumber}`;
  const maxPlotsOfProvince = Math.max(maxRows / 2, state.tempMaxPlots?.[key] || 0);

  const statuses = getRecordedStatuses(roundNumber, provinceCode);

  let doneCount = 0;
  let incompleteCount = 0;
  let missingCount = 0;

  for (let plot = 1; plot <= maxPlotsOfProvince; plot++) {
    for (let bunch = 1; bunch <= 2; bunch++) {
      const info = statuses.get(`${plot}:${bunch}`) || { status: 'missing', missingFields: [] };
      if (info.status === 'done') doneCount++;
      else if (info.status === 'incomplete') incompleteCount++;
      else missingCount++;
    }
  }

  const calculatedMaxRows = maxPlotsOfProvince * 2;
  const pct = calculatedMaxRows > 0 ? Math.round((doneCount / calculatedMaxRows) * 100) : 0;

  el('completionSummary').innerHTML = `
    <div style="text-align: right">
      <strong style="font-size:24px; color: ${pct === 100 ? 'var(--primary)' : '#e67e22'}">${doneCount}/${calculatedMaxRows}</strong>
      <span style="margin-left: 6px; font-weight: bold">${pct}% สมบูรณ์</span>
      <div style="font-size: 11px; color: var(--muted); margin-top: 4px">
        บันทึกครบถ้วน: <span style="color:var(--primary); font-weight:bold">${doneCount}</span> | 
        ไม่ครบถ้วน: <span style="color:#d97706; font-weight:bold">${incompleteCount}</span> | 
        ยังไม่บันทึก: <span style="color:#7f8c8d; font-weight:bold">${missingCount}</span>
      </div>
    </div>
  `;

  el('completionGrid').innerHTML = Array.from({ length: maxPlotsOfProvince }, (_, plotIndex) => {
    const plot = plotIndex + 1;
    return `
      <div class="plot-check">
        <div class="plot-check-title">แปลง ${plot}</div>
        <div class="bunch-checks">
          ${[1, 2].map((bunch) => {
      const info = statuses.get(`${plot}:${bunch}`) || { status: 'missing', missingFields: [] };
      const statusClass = info.status; // 'done', 'incomplete', 'missing'
      let tooltip = `แปลง ${plot} ทะลาย ${bunch}: `;
      if (info.status === 'done') {
        tooltip += 'บันทึกครบถ้วนสมบูรณ์';
      } else if (info.status === 'incomplete') {
        tooltip += `บันทึกแล้ว แต่ขาด: ${info.missingFields.join(', ')}`;
      } else {
        tooltip += 'ยังไม่ได้บันทึกข้อมูล';
      }
      return `
              <button
                type="button"
                class="bunch-check ${statusClass}"
                data-round="${roundNumber}"
                data-province="${provinceCode}"
                data-plot="${plot}"
                data-bunch="${bunch}"
                title="${tooltip}"
              >ท${bunch}</button>
            `;
    }).join('')}
        </div>
      </div>
    `;
  }).join('');

  el('completionGrid').querySelectorAll('.bunch-check').forEach((button) => {
    button.addEventListener('click', async () => {
      el('round').value = button.dataset.round;
      if (state.user.role === 'admin') el('province').value = button.dataset.province;
      el('plot').value = button.dataset.plot;
      el('bunch').value = button.dataset.bunch;
      await loadEntry();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

function getRecordedStatuses(roundNumber, provinceCode) {
  const map = new Map();
  (state.data.entries || [])
    .filter((entry) => Number(entry.round) === roundNumber && entry.province_code === provinceCode)
    .forEach((entry) => {
      const total = (Number(entry.quality) || 0) + (Number(entry.below) || 0) + (Number(entry.domestic) || 0) + (Number(entry.damaged) || 0);
      const key = `${entry.plot}:${entry.bunch}`;
      if (total > 0) {
        const missingFields = [];
        const w = entry.weight !== null && entry.weight !== undefined && entry.weight !== '' ? Number(entry.weight) : null;
        const c = entry.circum !== null && entry.circum !== undefined && entry.circum !== '' ? Number(entry.circum) : null;
        const ps = entry.price_standard !== null && entry.price_standard !== undefined && entry.price_standard !== '' ? Number(entry.price_standard) : null;
        const pb = entry.price_below !== null && entry.price_below !== undefined && entry.price_below !== '' ? Number(entry.price_below) : null;
        const pd = entry.price_domestic !== null && entry.price_domestic !== undefined && entry.price_domestic !== '' ? Number(entry.price_domestic) : null;
        const pdm = entry.price_damaged !== null && entry.price_damaged !== undefined && entry.price_damaged !== '' ? Number(entry.price_damaged) : null;

        if (w === null || w <= 0) missingFields.push('น้ำหนัก');
        if (c === null || c <= 0) missingFields.push('เส้นรอบวง');
        if (ps === null || ps < 0) missingFields.push('ราคาเกรด 1.80+');
        if (pb === null || pb < 0) missingFields.push('ราคาเกรด 1.40-1.79');
        if (pd === null || pd < 0) missingFields.push('ราคาเกรด 1.20-1.39');
        if (pdm === null || pdm < 0) missingFields.push('ราคาเกรด < 1.20');

        if (missingFields.length > 0) {
          map.set(key, { status: 'incomplete', missingFields });
        } else {
          map.set(key, { status: 'done', missingFields: [] });
        }
      } else {
        map.set(key, { status: 'missing', missingFields: [] });
      }
    });
  return map;
}

function aggregate() {
  const provinces = Object.fromEntries(activeProvinces().map((province) => [province.code, blankSummary()]));
  const overall = blankSummary();

  for (const round of state.data.rounds) {
    if (state.activeRound !== 'all' && round.round !== state.activeRound) continue;
    for (const province of activeProvinces()) {
      addSummary(provinces[province.code], round.provinces[province.code]);
      addSummary(overall, round.provinces[province.code]);
    }
  }

  // Calculate pricing statistics directly from entries for matching round
  const allEntries = state.data.entries || [];
  activeProvinces().forEach((province) => {
    provinces[province.code].priceStandardSum = 0;
    provinces[province.code].priceStandardCount = 0;
    provinces[province.code].priceBelowSum = 0;
    provinces[province.code].priceBelowCount = 0;
    provinces[province.code].priceDomesticSum = 0;
    provinces[province.code].priceDomesticCount = 0;
    provinces[province.code].priceDamagedSum = 0;
    provinces[province.code].priceDamagedCount = 0;
    provinces[province.code].avgPriceStandard = null;
    provinces[province.code].avgPriceBelow = null;
    provinces[province.code].avgPriceDomestic = null;
    provinces[province.code].avgPriceDamaged = null;
  });

  overall.priceStandardSum = 0;
  overall.priceStandardCount = 0;
  overall.priceBelowSum = 0;
  overall.priceBelowCount = 0;
  overall.priceDomesticSum = 0;
  overall.priceDomesticCount = 0;
  overall.priceDamagedSum = 0;
  overall.priceDamagedCount = 0;
  overall.avgPriceStandard = null;
  overall.avgPriceBelow = null;
  overall.avgPriceDomestic = null;
  overall.avgPriceDamaged = null;

  allEntries.forEach((entry) => {
    if (state.activeRound !== 'all' && Number(entry.round) !== state.activeRound) return;
    const pCode = entry.province_code;
    if (!provinces[pCode]) return;

    const ps = entry.price_standard !== null && entry.price_standard !== undefined && entry.price_standard !== '' ? Number(entry.price_standard) : null;
    const pb = entry.price_below !== null && entry.price_below !== undefined && entry.price_below !== '' ? Number(entry.price_below) : null;
    const pd = entry.price_domestic !== null && entry.price_domestic !== undefined && entry.price_domestic !== '' ? Number(entry.price_domestic) : null;
    const pdm = entry.price_damaged !== null && entry.price_damaged !== undefined && entry.price_damaged !== '' ? Number(entry.price_damaged) : null;

    if (ps !== null && isFinite(ps) && ps >= 0) {
      provinces[pCode].priceStandardSum += ps;
      provinces[pCode].priceStandardCount += 1;
      overall.priceStandardSum += ps;
      overall.priceStandardCount += 1;
    }
    if (pb !== null && isFinite(pb) && pb >= 0) {
      provinces[pCode].priceBelowSum += pb;
      provinces[pCode].priceBelowCount += 1;
      overall.priceBelowSum += pb;
      overall.priceBelowCount += 1;
    }
    if (pd !== null && isFinite(pd) && pd >= 0) {
      provinces[pCode].priceDomesticSum += pd;
      provinces[pCode].priceDomesticCount += 1;
      overall.priceDomesticSum += pd;
      overall.priceDomesticCount += 1;
    }
    if (pdm !== null && isFinite(pdm) && pdm >= 0) {
      provinces[pCode].priceDamagedSum += pdm;
      provinces[pCode].priceDamagedCount += 1;
      overall.priceDamagedSum += pdm;
      overall.priceDamagedCount += 1;
    }
  });

  activeProvinces().forEach((province) => {
    const p = provinces[province.code];
    p.avgPriceStandard = p.priceStandardCount > 0 ? p.priceStandardSum / p.priceStandardCount : null;
    p.avgPriceBelow = p.priceBelowCount > 0 ? p.priceBelowSum / p.priceBelowCount : null;
    p.avgPriceDomestic = p.priceDomesticCount > 0 ? p.priceDomesticSum / p.priceDomesticCount : null;
    p.avgPriceDamaged = p.priceDamagedCount > 0 ? p.priceDamagedSum / p.priceDamagedCount : null;
  });

  overall.avgPriceStandard = overall.priceStandardCount > 0 ? overall.priceStandardSum / overall.priceStandardCount : null;
  overall.avgPriceBelow = overall.priceBelowCount > 0 ? overall.priceBelowSum / overall.priceBelowCount : null;
  overall.avgPriceDomestic = overall.priceDomesticCount > 0 ? overall.priceDomesticSum / overall.priceDomesticCount : null;
  overall.avgPriceDamaged = overall.priceDamagedCount > 0 ? overall.priceDamagedSum / overall.priceDamagedCount : null;

  Object.values(provinces).forEach(finalize);
  finalize(overall);
  return { provinces, overall };
}

function blankSummary() {
  return {
    totalFruits: 0,
    quality: 0,
    below: 0,
    domestic: 0,
    damaged: 0,
    weightSum: 0,
    weightCount: 0,
    circumSum: 0,
    circumCount: 0,
    filled: 0,
    maxRows: 0,
  };
}

function addSummary(target, source) {
  if (!source) return;
  ['totalFruits', 'quality', 'below', 'domestic', 'damaged', 'weightSum', 'weightCount', 'circumSum', 'circumCount', 'filled', 'maxRows']
    .forEach((key) => { target[key] += Number(source[key]) || 0; });
}

function finalize(summary) {
  summary.qualityRate = summary.totalFruits > 0 ? summary.quality / summary.totalFruits : 0;
  summary.avgWeight = summary.weightCount > 0 ? summary.weightSum / summary.weightCount : null;
  summary.avgCircum = summary.circumCount > 0 ? summary.circumSum / summary.circumCount : null;
}

function renderOverall(overall) {
  el('overall').innerHTML = [
    metric('ผลรวมทั้งหมด', overall.totalFruits.toLocaleString()),
    metric('อัตรา 1.80+', `${(overall.qualityRate * 100).toFixed(1)}%`, rateClass(overall.qualityRate)),
    metric('น้ำหนักเฉลี่ย', overall.avgWeight === null ? '-- กก.' : `${overall.avgWeight.toFixed(2)} กก.`),
    metric('เส้นรอบวงเฉลี่ย', overall.avgCircum === null ? '-- ซม.' : `${overall.avgCircum.toFixed(2)} ซม.`),
    metric('ราคาเกรด 1.80+ เฉลี่ย', overall.avgPriceStandard === null ? '-- ฿' : `${overall.avgPriceStandard.toFixed(2)} ฿`),
    metric('ราคาเกรด 1.40-1.79 เฉลี่ย', overall.avgPriceBelow === null ? '-- ฿' : `${overall.avgPriceBelow.toFixed(2)} ฿`),
    metric('ราคาเกรด 1.20-1.39 เฉลี่ย', overall.avgPriceDomestic === null ? '-- ฿' : `${overall.avgPriceDomestic.toFixed(2)} ฿`),
    metric('ราคาเกรดต่ำกว่า 1.20 เฉลี่ย', overall.avgPriceDamaged === null ? '-- ฿' : `${overall.avgPriceDamaged.toFixed(2)} ฿`),
  ].join('');
}

function renderCards(provinces) {
  el('provinceCards').innerHTML = activeProvinces().map((province) => {
    const data = provinces[province.code];
    const filled = data.filled || 0;
    const maxRows = data.maxRows || 0;
    const progressPercent = typeof data.progressPercent === 'number' ? data.progressPercent : calculateProgressPercent(filled, maxRows);
    const progressClass = getProgressColorClass(progressPercent);

    return `
      <article class="card">
        <h3>${province.label}<span class="${rateClass(data.qualityRate)}">${(data.qualityRate * 100).toFixed(0)}%</span></h3>
        <div class="rows">
          ${row('ผลรวม', data.totalFruits.toLocaleString())}
          ${row('1.80+ (จัมโบ้)', data.quality.toLocaleString())}
          ${row('1.40 - 1.79 (มาตรฐาน)', data.below.toLocaleString())}
          ${row('1.20 - 1.39 (ในประเทศ)', data.domestic.toLocaleString())}
          ${row('ต่ำกว่า 1.20 (ตกเกรด)', data.damaged.toLocaleString())}
          ${row('ราคาเกรด 1.80+ เฉลี่ย', data.avgPriceStandard === null ? '-- ฿' : `${data.avgPriceStandard.toFixed(1)} ฿`)}
          ${row('ราคาเกรด 1.40-1.79 เฉลี่ย', data.avgPriceBelow === null ? '-- ฿' : `${data.avgPriceBelow.toFixed(1)} ฿`)}
          ${row('ราคาเกรด 1.20-1.39 เฉลี่ย', data.avgPriceDomestic === null ? '-- ฿' : `${data.avgPriceDomestic.toFixed(1)} ฿`)}
          ${row('ราคาเกรดต่ำกว่า 1.20 เฉลี่ย', data.avgPriceDamaged === null ? '-- ฿' : `${data.avgPriceDamaged.toFixed(1)} ฿`)}
          ${row('บันทึกแล้ว', `${filled}/${maxRows}`)}
        </div>
        <div class="progress-container">
          <div class="progress-bar-bg">
            <div class="progress-bar-fill ${progressClass}" style="width:${progressPercent}%"></div>
          </div>
          <div class="progress-text">
            <span class="progress-label">กรอกแล้ว</span>
            <span class="progress-pct ${progressClass}">${progressPercent}%</span>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

function renderVisual(provinces) {
  el('dashboardVisual').innerHTML = `
    ${barsMarkup(provinces)}
    ${trendMarkup()}
    ${metricCompareMarkup(provinces)}
  `;
}

function barsMarkup(provinces) {
  const maxTotal = Math.max(...activeProvinces().map((province) => provinces[province.code].totalFruits), 1);
  return `
    <section class="visual-panel">
      <h3>สัดส่วนข้อมูลรายจังหวัด</h3>
      <div class="bar-list">
        ${activeProvinces().map((province) => {
    const data = provinces[province.code];
    const total = data.totalFruits || 0;
    const width = Math.max((total / maxTotal) * 100, total > 0 ? 6 : 0);
    const q = total > 0 ? (data.quality / total) * 100 : 0;
    const b = total > 0 ? (data.below / total) * 100 : 0;
    const d = total > 0 ? (data.damaged / total) * 100 : 0;
    return `
            <div class="bar-row">
              <div class="bar-name">${province.label}</div>
              <div class="bar-track-wide" style="width:${width}%">
                <span class="seg quality" style="width:${q}%"></span>
                <span class="seg below" style="width:${b}%"></span>
                <span class="seg damaged" style="width:${d}%"></span>
              </div>
              <div class="bar-total">${total.toLocaleString()}</div>
            </div>
          `;
  }).join('')}
      </div>
      <div class="legend">
        <span><i class="dot quality"></i>1.8+</span>
        <span><i class="dot below"></i>1.4-1.8</span>
        <span><i class="dot damaged"></i>ตกเกรด</span>
      </div>
    </section>
  `;
}

function trendMarkup() {
  const rounds = state.data.rounds.map((round) => {
    const rate = round.overall.qualityRate || 0;
    return {
      label: `รอบที่ ${round.round}`,
      total: round.overall.totalFruits || 0,
      rate,
      height: Math.max(rate * 100, round.overall.totalFruits > 0 ? 3 : 0),
    };
  });

  return `
    <section class="visual-panel">
      <h3>อัตรา 1.8+ ตามรอบการประเมิน</h3>
      <div class="trend-chart">
        ${rounds.map((round) => `
          <div class="trend-item">
            <div class="trend-value">${(round.rate * 100).toFixed(0)}%</div>
            <div class="trend-bar"><span class="${rateClass(round.rate)}" style="height:${round.height}%"></span></div>
            <div class="trend-label">${round.label}</div>
            <div class="trend-total">${round.total.toLocaleString()}</div>
          </div>
        `).join('')}
      </div>
    </section>
  `;
}

function metricCompareMarkup(provinces) {
  const maxWeight = Math.max(...activeProvinces().map((province) => provinces[province.code].avgWeight || 0), 1);
  const maxCircum = Math.max(...activeProvinces().map((province) => provinces[province.code].avgCircum || 0), 1);
  return `
    <section class="visual-panel metric-compare-panel">
      <h3>เทียบขนาดผลเฉลี่ยรายจังหวัด</h3>
      <div class="metric-compare">
        ${activeProvinces().map((province) => {
    const data = provinces[province.code];
    const weight = data.avgWeight || 0;
    const circum = data.avgCircum || 0;
    const weightWidth = Math.max((weight / maxWeight) * 100, weight > 0 ? 5 : 0);
    const circumWidth = Math.max((circum / maxCircum) * 100, circum > 0 ? 5 : 0);
    return `
            <div class="metric-row">
              <div class="metric-name">${province.label}</div>
              <div class="metric-bars">
                <div class="metric-bar-line">
                  <span>น้ำหนัก</span>
                  <div class="metric-track"><i class="weight" style="width:${weightWidth}%"></i></div>
                  <strong>${weight > 0 ? `${weight.toFixed(2)} กก.` : '-'}</strong>
                </div>
                <div class="metric-bar-line">
                  <span>เส้นรอบวง</span>
                  <div class="metric-track"><i class="circum" style="width:${circumWidth}%"></i></div>
                  <strong>${circum > 0 ? `${circum.toFixed(2)} ซม.` : '-'}</strong>
                </div>
              </div>
            </div>
          `;
  }).join('')}
      </div>
      <div class="legend">
        <span><i class="dot weight"></i>น้ำหนักเฉลี่ย</span>
        <span><i class="dot circum"></i>เส้นรอบวงเฉลี่ย</span>
      </div>
    </section>
  `;
}

function renderTable(provinces) {
  el('compareTable').innerHTML = `
    <thead>
      <tr><th>จังหวัด</th><th>ผลรวม</th><th>1.8+</th><th>1.4-1.8</th><th>ตกเกรด</th><th>อัตรา 1.8+</th><th>บันทึกแล้ว</th></tr>
    </thead>
    <tbody>
      ${activeProvinces().map((province) => {
    const data = provinces[province.code];
    return `
          <tr>
            <td>${province.label}</td>
            <td>${data.totalFruits.toLocaleString()}</td>
            <td>${data.quality.toLocaleString()}</td>
            <td>${data.below.toLocaleString()}</td>
            <td>${data.damaged.toLocaleString()}</td>
            <td class="${rateClass(data.qualityRate)}">${(data.qualityRate * 100).toFixed(1)}%</td>
            <td>${data.filled}/${data.maxRows}</td>
          </tr>
        `;
  }).join('')}
    </tbody>
  `;
}

function renderBunchAnalysis() {
  if (!state.data) return;
  const data = aggregateBunch();
  renderBunchOverall(data.overall);
  renderBunchVisual(data);
  renderBunchTable(data.provinces);
  el('analysisRounds').querySelectorAll('button').forEach((button) => {
    button.classList.toggle('active', isActiveRoundButton(button));
  });
}

function aggregateBunch() {
  const provinces = Object.fromEntries(activeProvinces().map((province) => [
    province.code,
    { label: province.label, bunches: { 1: blankBunchSummary(), 2: blankBunchSummary() }, total: blankBunchSummary() },
  ]));
  const overall = { bunches: { 1: blankBunchSummary(), 2: blankBunchSummary() }, total: blankBunchSummary() };

  (state.data.entries || []).forEach((entry) => {
    if (state.activeRound !== 'all' && Number(entry.round) !== state.activeRound) return;
    const province = provinces[entry.province_code];
    const bunch = Number(entry.bunch);
    if (!province || !province.bunches[bunch]) return;

    const total = (Number(entry.quality) || 0) + (Number(entry.below) || 0) + (Number(entry.domestic) || 0) + (Number(entry.damaged) || 0);
    if (total <= 0) return;

    addBunchEntry(province.bunches[bunch], entry, total);
    addBunchEntry(province.total, entry, total);
    addBunchEntry(overall.bunches[bunch], entry, total);
    addBunchEntry(overall.total, entry, total);
  });

  Object.values(provinces).forEach((province) => {
    finalizeBunch(province.bunches[1]);
    finalizeBunch(province.bunches[2]);
    finalizeBunch(province.total);
  });
  finalizeBunch(overall.bunches[1]);
  finalizeBunch(overall.bunches[2]);
  finalizeBunch(overall.total);

  return { provinces, overall };
}

function blankBunchSummary() {
  return {
    count: 0,
    fruits: 0,
    weightSum: 0,
    weightCount: 0,
    circumSum: 0,
    circumCount: 0,
    priceStandardSum: 0,
    priceStandardCount: 0,
    priceBelowSum: 0,
    priceBelowCount: 0,
    priceDomesticSum: 0,
    priceDomesticCount: 0,
    priceDamagedSum: 0,
    priceDamagedCount: 0,
  };
}

function addBunchEntry(target, entry, total) {
  target.count += 1;
  target.fruits += total;
  const weight = Number(entry.weight) || 0;
  const circum = Number(entry.circum) || 0;
  const ps = entry.price_standard !== null && entry.price_standard !== undefined && entry.price_standard !== '' ? Number(entry.price_standard) : null;
  const pb = entry.price_below !== null && entry.price_below !== undefined && entry.price_below !== '' ? Number(entry.price_below) : null;
  const pd = entry.price_domestic !== null && entry.price_domestic !== undefined && entry.price_domestic !== '' ? Number(entry.price_domestic) : null;
  const pdm = entry.price_damaged !== null && entry.price_damaged !== undefined && entry.price_damaged !== '' ? Number(entry.price_damaged) : null;

  if (weight > 0) {
    target.weightSum += weight;
    target.weightCount += 1;
  }
  if (circum > 0) {
    target.circumSum += circum;
    target.circumCount += 1;
  }
  if (ps !== null && isFinite(ps) && ps >= 0) {
    target.priceStandardSum += ps;
    target.priceStandardCount += 1;
  }
  if (pb !== null && isFinite(pb) && pb >= 0) {
    target.priceBelowSum += pb;
    target.priceBelowCount += 1;
  }
  if (pd !== null && isFinite(pd) && pd >= 0) {
    target.priceDomesticSum += pd;
    target.priceDomesticCount += 1;
  }
  if (pdm !== null && isFinite(pdm) && pdm >= 0) {
    target.priceDamagedSum += pdm;
    target.priceDamagedCount += 1;
  }
}

function finalizeBunch(summary) {
  summary.avgFruits = summary.count > 0 ? summary.fruits / summary.count : null;
  summary.avgWeight = summary.weightCount > 0 ? summary.weightSum / summary.weightCount : null;
  summary.avgCircum = summary.circumCount > 0 ? summary.circumSum / summary.circumCount : null;
  summary.avgPriceStandard = summary.priceStandardCount > 0 ? summary.priceStandardSum / summary.priceStandardCount : null;
  summary.avgPriceBelow = summary.priceBelowCount > 0 ? summary.priceBelowSum / summary.priceBelowCount : null;
  summary.avgPriceDomestic = summary.priceDomesticCount > 0 ? summary.priceDomesticSum / summary.priceDomesticCount : null;
  summary.avgPriceDamaged = summary.priceDamagedCount > 0 ? summary.priceDamagedSum / summary.priceDamagedCount : null;
}

function renderBunchOverall(overall) {
  el('bunchOverall').innerHTML = [
    metric('ทะลายที่บันทึก', overall.total.count.toLocaleString()),
    metric('ลูกต่อทะลายเฉลี่ย', formatNumber(overall.total.avgFruits, ' ลูก')),
    metric('น้ำหนักเฉลี่ย', formatNumber(overall.total.avgWeight, ' กก.')),
    metric('เส้นรอบวงเฉลี่ย', formatNumber(overall.total.avgCircum, ' ซม.')),
    metric('ราคาเกรด 1.80+ เฉลี่ย', formatNumber(overall.total.avgPriceStandard, ' ฿')),
    metric('ราคาเกรด 1.40-1.79 เฉลี่ย', formatNumber(overall.total.avgPriceBelow, ' ฿')),
    metric('ราคาเกรด 1.20-1.39 เฉลี่ย', formatNumber(overall.total.avgPriceDomestic, ' ฿')),
    metric('ราคาเกรดต่ำกว่า 1.20 เฉลี่ย', formatNumber(overall.total.avgPriceDamaged, ' ฿')),
  ].join('');
}

function renderBunchVisual(data) {
  el('bunchVisual').innerHTML = `
    ${bunchProvinceBars(data.provinces, 'avgFruits', 'ลูกต่อทะลายเฉลี่ย', 'ลูก')}
    ${bunchProvinceBars(data.provinces, 'avgWeight', 'น้ำหนักเฉลี่ยรายจังหวัด', 'กก.')}
    ${bunchProvinceBars(data.provinces, 'avgCircum', 'เส้นรอบวงเฉลี่ยรายจังหวัด', 'ซม.')}
    ${bunchProvinceBars(data.provinces, 'avgPriceStandard', 'ราคาเกรด 1.80+ เฉลี่ยรายจังหวัด', '฿')}
    ${bunchProvinceBars(data.provinces, 'avgPriceBelow', 'ราคาเกรด 1.40-1.79 เฉลี่ยรายจังหวัด', '฿')}
    ${bunchProvinceBars(data.provinces, 'avgPriceDomestic', 'ราคาเกรด 1.20-1.39 เฉลี่ยรายจังหวัด', '฿')}
    ${bunchProvinceBars(data.provinces, 'avgPriceDamaged', 'ราคาเกรดต่ำกว่า 1.20 เฉลี่ยรายจังหวัด', '฿')}
  `;
}

function bunchProvinceBars(provinces, key, title, unit) {
  const maxValue = Math.max(...activeProvinces().map((province) => provinces[province.code].total[key] || 0), 1);
  return `
    <section class="visual-panel">
      <h3>${title} รายจังหวัด</h3>
      <div class="bunch-bar-list">
        ${activeProvinces().map((province) => {
    const data = provinces[province.code].total;
    const value = data[key] || 0;
    const width = Math.max((value / maxValue) * 100, value > 0 ? 5 : 0);
    return `
            <div class="bunch-bar-row">
              <span>${province.label}</span>
              <div class="bunch-track"><i style="width:${width}%"></i></div>
              <strong>${value > 0 ? `${value.toFixed(1)} ${unit}` : '-'}</strong>
            </div>
          `;
  }).join('')}
      </div>
    </section>
  `;
}

function renderBunchTable(provinces) {
  el('bunchTable').innerHTML = `
    <thead>
      <tr>
        <th>จังหวัด</th><th>ทะลาย</th><th>บันทึก</th><th>ลูกต่อทะลาย</th>
        <th>น้ำหนักเฉลี่ย</th><th>เส้นรอบวงเฉลี่ย</th>
        <th>ราคาเกรด 1.80+ เฉลี่ย</th><th>ราคาเกรด 1.40-1.79 เฉลี่ย</th>
        <th>ราคาเกรด 1.20-1.39 เฉลี่ย</th><th>ราคาเกรดต่ำกว่า 1.20 เฉลี่ย</th>
      </tr>
    </thead>
    <tbody>
      ${activeProvinces().flatMap((province) => [1, 2].map((bunch) => {
    const data = provinces[province.code].bunches[bunch];
    return `
          <tr>
            <td>${province.label}</td>
            <td>ทะลายที่ ${bunch}</td>
            <td>${data.count.toLocaleString()}</td>
            <td>${formatNumber(data.avgFruits, ' ลูก')}</td>
            <td>${formatNumber(data.avgWeight, ' กก.')}</td>
            <td>${formatNumber(data.avgCircum, ' ซม.')}</td>
            <td>${formatNumber(data.avgPriceStandard, ' ฿')}</td>
            <td>${formatNumber(data.avgPriceBelow, ' ฿')}</td>
            <td>${formatNumber(data.avgPriceDomestic, ' ฿')}</td>
            <td>${formatNumber(data.avgPriceDamaged, ' ฿')}</td>
          </tr>
        `;
  })).join('')}
    </tbody>
  `;
}

function showApp() {
  el('loginView').hidden = true;
  if (el('modeNavBar')) el('modeNavBar').hidden = false;
  if (el('appFooter')) el('appFooter').hidden = false;
  el('logoutBtn').hidden = state.demoMode;
  if (el('changePinBtn')) el('changePinBtn').hidden = state.demoMode;
  el('userLine').textContent = state.demoMode
    ? 'เข้าใช้งานตัวอย่างโดยไม่ต้องล็อกอิน'
    : `${state.user.province_label} | ${roleLabel(state.user.role)}`;

  const isAdmin = state.user.role === 'admin';
  el('provinceWrap').hidden = !isAdmin;
  if (!isAdmin) el('province').value = state.user.province_code;

  switchSystemMode(location.hash === '#forecast' ? 'challenge' : state.systemMode || 'quality');
}

function switchSystemMode(mode) {
  state.systemMode = mode;
  try { localStorage.setItem('coconut_system_mode', mode); } catch (e) { }
  const isQuality = mode === 'quality';

  el('btnModeQuality')?.classList.toggle('active', isQuality);
  el('btnModeChallenge')?.classList.toggle('active', !isQuality);

  el('appView').hidden = !isQuality;
  if (el('headerChallengeTabs')) el('headerChallengeTabs').hidden = isQuality;
  const chalView = el('appViewChallenge');
  if (chalView) {
    chalView.hidden = isQuality;
    if (!isQuality && state.user) {
      if (!state.challengeInitialized) {
        initChallenge(state.user);
        state.challengeInitialized = true;
      }
    }
  }
}

function showLogin() {
  el('loginView').hidden = false;
  el('appView').hidden = true;
  if (el('appViewChallenge')) el('appViewChallenge').hidden = true;
  if (el('headerChallengeTabs')) el('headerChallengeTabs').hidden = true;
  if (el('modeNavBar')) el('modeNavBar').hidden = true;
  if (el('appFooter')) el('appFooter').hidden = true;
  el('logoutBtn').hidden = true;
  if (el('changePinBtn')) el('changePinBtn').hidden = true;
  el('userLine').textContent = 'ยังไม่ได้เข้าสู่ระบบ';
}

function showTab(tab) {
  state.activeTab = tab;
  const menu = el('appView').querySelector('.page-menu');
  menu.selectedIndex = [...document.querySelectorAll('[data-tab]')].findIndex(btn => btn.dataset.tab === tab);
  try { localStorage.setItem('coconut_active_tab', tab); } catch (e) { }
  el('entryTab').hidden = tab !== 'entry';
  el('dashboardTab').hidden = tab !== 'dashboard';
  el('bunchTab').hidden = tab !== 'bunch';
  el('economyTab').hidden = tab !== 'economy';
  el('statsTab').hidden = tab !== 'stats';
  el('auditTab').hidden = tab !== 'audit';
  if (el('knowledgeTab')) el('knowledgeTab').hidden = tab !== 'knowledge';
  document.querySelectorAll('.tab[data-tab]').forEach((button) => {
    button.classList.toggle('active', button.dataset.tab === tab);
  });
  if (tab === 'stats' && state.data) loadStats();
  if (tab === 'economy' && state.data) renderEconomy();
  if (tab === 'audit' && state.data) loadAuditTab();
  if (tab === 'knowledge') loadKnowledgeTab();
}

function setEntry(entry) {
  el('quality').value = entry.quality ?? 0;
  el('below').value = entry.below ?? 0;
  el('domestic').value = entry.domestic ?? 0;
  el('damaged').value = entry.damaged ?? 0;
  el('weight').value = entry.weight ?? '';
  el('circum').value = entry.circum ?? '';
  el('price_standard').value = entry.price_standard ?? '';
  el('price_below').value = entry.price_below ?? '';
  el('price_domestic').value = entry.price_domestic ?? '';
  el('price_damaged').value = entry.price_damaged ?? '';
  el('notes').value = entry.notes ?? '';
  calcTotal();
}

function calcTotal() {
  const total = ['quality', 'below', 'domestic', 'damaged']
    .map((id) => Number(el(id).value) || 0)
    .reduce((sum, value) => sum + value, 0);
  el('total').value = total;
}

function provinceForRequest() {
  return state.user.role === 'admin' ? el('province').value : state.user.province_code;
}

function fillSelect(select, items, valueKey, labelKey) {
  select.innerHTML = items.map((item) => `<option value="${item[valueKey]}">${item[labelKey]}</option>`).join('');
}

function fillNumberSelect(select, start, end, label) {
  select.innerHTML = '';
  for (let value = start; value <= end; value += 1) {
    select.insertAdjacentHTML('beforeend', `<option value="${value}">${label}${value}</option>`);
  }
}

function updatePlotSelect() {
  const round = Number(el('round').value);
  const province = provinceForRequest();
  const key = `${province}-${round}`;

  let maxPlot = 10;
  if (state.data && state.data.entries) {
    state.data.entries.forEach((entry) => {
      if (Number(entry.round) === round && entry.province_code === province) {
        maxPlot = Math.max(maxPlot, Number(entry.plot));
      }
    });
  }
  if (state.tempMaxPlots && state.tempMaxPlots[key]) {
    maxPlot = Math.max(maxPlot, state.tempMaxPlots[key]);
  }

  const prevVal = el('plot').value;
  fillNumberSelect(el('plot'), 1, maxPlot, 'แปลงที่ ');

  if (prevVal && Number(prevVal) <= maxPlot) {
    el('plot').value = prevVal;
  }
}

async function addPlot() {
  const round = Number(el('round').value);
  const province = provinceForRequest();
  const key = `${province}-${round}`;

  let currentMax = 10;
  if (state.data && state.data.entries) {
    state.data.entries.forEach((entry) => {
      if (Number(entry.round) === round && entry.province_code === province) {
        currentMax = Math.max(currentMax, Number(entry.plot));
      }
    });
  }
  if (state.tempMaxPlots && state.tempMaxPlots[key]) {
    currentMax = Math.max(currentMax, state.tempMaxPlots[key]);
  }

  const newPlot = currentMax + 1;
  if (!state.tempMaxPlots) {
    state.tempMaxPlots = {};
  }
  state.tempMaxPlots[key] = newPlot;

  updatePlotSelect();
  el('plot').value = newPlot;
  await loadEntry();
}

async function deletePlot() {
  const round = Number(el('round').value);
  const province = provinceForRequest();
  const plot = Number(el('plot').value);
  const key = `${province}-${round}`;

  const confirmMsg = `⚠️ คุณแน่ใจหรือไม่ว่าต้องการลบข้อมูลของ "แปลงที่ ${plot}" ใน "รอบที่ ${round}"?\n\nข้อมูลทั้ง 2 ทะลายของแปลงนี้จะถูกลบออกจากระบบทั้งหมดและไม่สามารถกู้คืนได้!`;
  if (!confirm(confirmMsg)) {
    return;
  }

  setLoading(true);
  setStatus('entryStatus', 'กำลังลบข้อมูล...', '');

  try {
    const params = new URLSearchParams({
      round,
      province_code: province,
      plot,
    });
    await api(`/api/entry?${params}`, { method: 'DELETE' });

    if (state.tempMaxPlots && state.tempMaxPlots[key]) {
      if (state.tempMaxPlots[key] === plot) {
        state.tempMaxPlots[key] = Math.max(10, plot - 1);
      }
    }

    setStatus('entryStatus', '<strong>ลบข้อมูลสำเร็จ 🗑️</strong>', 'success-box');
    setTimeout(() => {
      const statusEl = el('entryStatus');
      if (statusEl.className.includes('success-box')) {
        setStatus('entryStatus', '', '');
      }
    }, 4000);

    await loadDashboard();

    el('plot').value = 1;
    await loadEntry();
  } catch (error) {
    setStatus('entryStatus', `ลบข้อมูลไม่สำเร็จ: ${error.message}`, 'error-box');
  } finally {
    setLoading(false);
  }
}

function setStatus(id, message, type) {
  el(id).innerHTML = message;
  el(id).className = `status ${type || ''}`;
}

function metric(label, value, className = '') {
  return `<div class="stat"><div class="metric-label">${label}</div><div class="metric-value ${className}">${value}</div></div>`;
}

function row(label, value) {
  return `<div class="row"><span>${label}</span><strong>${value}</strong></div>`;
}

function formatNumber(value, suffix = '') {
  return value === null || value === undefined ? '-' : `${value.toFixed(2)}${suffix}`;
}

function formatMeanSd(mean, sd, unit) {
  if (mean === null || mean === undefined) return '-';
  const sdText = sd === null || sd === undefined ? '-' : sd.toFixed(2);
  return `${mean.toFixed(2)} ± ${sdText} ${unit}`;
}

function formatComparison(left, right, unit) {
  if (left === null || left === undefined || right === null || right === undefined) return '-';
  return `${left.toFixed(2)} vs ${right.toFixed(2)} ${unit}`;
}

function rateClass(rate) {
  if (rate >= 0.7) return 'rate-green';
  if (rate >= 0.5) return 'rate-yellow';
  return 'rate-red';
}

function roleLabel(role) {
  return ROLE_LABELS[role] || role;
}

function provinceLabel(code) {
  const p = PROVINCES.find((item) => item.code === code);
  return p ? p.label : code;
}

function loadStats() {
  if (!state.data) return;
  state.statsMode = state.statsMode || 'round';
  state.statsRound = state.statsRound || 'all';
  state.showOutliers = state.showOutliers || false;

  const allEntries = state.data.entries || [];
  const stats = computeAllStats(allEntries);

  buildModeControl();
  buildStatsRoundButtons();
  renderSummaryCards(stats);
  renderModeContent(stats);
  renderOutlierPanel(stats);

  el('exportSummaryBtn').onclick = () => exportSummaryCSV(stats);
  el('exportOutlierBtn').onclick = () => exportOutlierCSV(stats);
}

function computeAllStats(entries) {
  const ctx = {
    n: 0,
    totalRecords: entries.length,
    totalFruits: 0,
    totalQuality: 0,
    totalBelow: 0,
    totalDomestic: 0,
    totalDamaged: 0,
    qualityRate: 0,
    avgWeight: null,
    sdWeight: null,
    avgCircum: null,
    sdCircum: null,
    avgPriceStandard: null,
    sdPriceStandard: null,
    avgPriceBelow: null,
    sdPriceBelow: null,
    avgPriceDomestic: null,
    sdPriceDomestic: null,
    avgPriceDamaged: null,
    sdPriceDamaged: null,
    missingWeight: 0,
    missingCircum: 0,
    outliers: [],
    byProvince: {},
    byRound: {},
    byBunch: { 1: blankGroupStats(), 2: blankGroupStats() },
    byProvinceRound: {},
    byProvinceBunch: {},
    byProvinceRoundBunch: {},
  };

  activeProvinces().forEach((p) => { ctx.byProvince[p.code] = blankGroupStats(); });
  for (let r = 1; r <= 6; r++) { ctx.byRound[r] = blankGroupStats(); }

  const weights = [];
  const circums = [];
  const priceStandards = [];
  const priceBelows = [];
  const priceDomestics = [];
  const priceDamageds = [];

  entries.forEach((e) => {
    const q = Number(e.quality) || 0;
    const bl = Number(e.below) || 0;
    const dom = Number(e.domestic) || 0;
    const dm = Number(e.damaged) || 0;
    const totalF = q + bl + dom + dm;
    const w = Number(e.weight);
    const c = Number(e.circum);
    const ps = e.price_standard !== null && e.price_standard !== undefined && e.price_standard !== '' ? Number(e.price_standard) : null;
    const pb = e.price_below !== null && e.price_below !== undefined && e.price_below !== '' ? Number(e.price_below) : null;
    const pd = e.price_domestic !== null && e.price_domestic !== undefined && e.price_domestic !== '' ? Number(e.price_domestic) : null;
    const pdm = e.price_damaged !== null && e.price_damaged !== undefined && e.price_damaged !== '' ? Number(e.price_damaged) : null;
    const hasValidW = isFinite(w) && w > 0;
    const hasValidC = isFinite(c) && c > 0;
    const hasValidPS = ps !== null && isFinite(ps) && ps >= 0;
    const hasValidPB = pb !== null && isFinite(pb) && pb >= 0;
    const hasValidPD = pd !== null && isFinite(pd) && pd >= 0;
    const hasValidPDM = pdm !== null && isFinite(pdm) && pdm >= 0;

    if (totalF > 0) ctx.n += 1;
    ctx.totalFruits += totalF;
    ctx.totalQuality += q;
    ctx.totalBelow += bl;
    ctx.totalDomestic += dom;
    ctx.totalDamaged += dm;

    if (hasValidW) { weights.push(w); }
    else if (totalF > 0) { ctx.missingWeight += 1; }

    if (hasValidC) { circums.push(c); }
    else if (totalF > 0) { ctx.missingCircum += 1; }

    if (hasValidPS) { priceStandards.push(ps); }
    if (hasValidPB) { priceBelows.push(pb); }
    if (hasValidPD) { priceDomestics.push(pd); }
    if (hasValidPDM) { priceDamageds.push(pdm); }

    const pCode = e.province_code;
    const round = Number(e.round);
    const bunch = Number(e.bunch);

    accumGroup(ctx.byProvince[pCode], q, bl, dom, dm, w, c, hasValidW, hasValidC, ps, pb, pd, pdm, hasValidPS, hasValidPB, hasValidPD, hasValidPDM);
    accumGroup(ctx.byRound[round], q, bl, dom, dm, w, c, hasValidW, hasValidC, ps, pb, pd, pdm, hasValidPS, hasValidPB, hasValidPD, hasValidPDM);
    accumGroup(ctx.byBunch[bunch], q, bl, dom, dm, w, c, hasValidW, hasValidC, ps, pb, pd, pdm, hasValidPS, hasValidPB, hasValidPD, hasValidPDM);

    const prKey = `${pCode}-${round}`;
    if (!ctx.byProvinceRound[prKey]) ctx.byProvinceRound[prKey] = blankGroupStats();
    accumGroup(ctx.byProvinceRound[prKey], q, bl, dom, dm, w, c, hasValidW, hasValidC, ps, pb, pd, pdm, hasValidPS, hasValidPB, hasValidPD, hasValidPDM);

    const pbKey = `${pCode}-${bunch}`;
    if (!ctx.byProvinceBunch[pbKey]) ctx.byProvinceBunch[pbKey] = blankGroupStats();
    accumGroup(ctx.byProvinceBunch[pbKey], q, bl, dom, dm, w, c, hasValidW, hasValidC, ps, pb, pd, pdm, hasValidPS, hasValidPB, hasValidPD, hasValidPDM);
  });

  ctx.qualityRate = ctx.totalFruits > 0 ? ctx.totalQuality / ctx.totalFruits : 0;

  if (weights.length) {
    ctx.avgWeight = weights.reduce((a, b) => a + b, 0) / weights.length;
    ctx.sdWeight = stdDev(weights);
  }
  if (circums.length) {
    ctx.avgCircum = circums.reduce((a, b) => a + b, 0) / circums.length;
    ctx.sdCircum = stdDev(circums);
  }
  if (priceStandards.length) {
    ctx.avgPriceStandard = priceStandards.reduce((a, b) => a + b, 0) / priceStandards.length;
    ctx.sdPriceStandard = stdDev(priceStandards);
  }
  if (priceBelows.length) {
    ctx.avgPriceBelow = priceBelows.reduce((a, b) => a + b, 0) / priceBelows.length;
    ctx.sdPriceBelow = stdDev(priceBelows);
  }
  if (priceDomestics.length) {
    ctx.avgPriceDomestic = priceDomestics.reduce((a, b) => a + b, 0) / priceDomestics.length;
    ctx.sdPriceDomestic = stdDev(priceDomestics);
  }
  if (priceDamageds.length) {
    ctx.avgPriceDamaged = priceDamageds.reduce((a, b) => a + b, 0) / priceDamageds.length;
    ctx.sdPriceDamaged = stdDev(priceDamageds);
  }

  finalizeGroupStats(ctx);
  ctx.byProvinceRoundBunch = buildProvinceRoundBunchStats(entries, PROVINCES, 6, 2);
  detectOutliers(entries, ctx);

  return ctx;
}

function blankGroupStats() {
  return {
    n: 0,
    totalFruits: 0,
    quality: 0,
    below: 0,
    domestic: 0,
    damaged: 0,
    qualityRate: 0,
    weightVals: [],
    circumVals: [],
    priceStandardVals: [],
    priceBelowVals: [],
    priceDomesticVals: [],
    priceDamagedVals: [],
    avgWeight: null,
    sdWeight: null,
    avgCircum: null,
    sdCircum: null,
    avgPriceStandard: null,
    sdPriceStandard: null,
    avgPriceBelow: null,
    sdPriceBelow: null,
    avgPriceDomestic: null,
    sdPriceDomestic: null,
    avgPriceDamaged: null,
    sdPriceDamaged: null,
    missingWeight: 0,
    missingCircum: 0
  };
}

function accumGroup(g, q, bl, dom, dm, w, c, hasW, hasC, ps, pb, pd, pdm, hasPS, hasPB, hasPD, hasPDM) {
  const total = q + bl + dom + dm;
  if (total > 0) g.n += 1;
  g.totalFruits += total;
  g.quality += q;
  g.below += bl;
  g.domestic += dom;
  g.damaged += dm;
  if (hasW) g.weightVals.push(w);
  else if (total > 0) g.missingWeight += 1;
  if (hasC) g.circumVals.push(c);
  else if (total > 0) g.missingCircum += 1;
  if (hasPS) g.priceStandardVals.push(ps);
  if (hasPB) g.priceBelowVals.push(pb);
  if (hasPD) g.priceDomesticVals.push(pd);
  if (hasPDM) g.priceDamagedVals.push(pdm);
}

function finalizeGroupStats(ctx) {
  const finalize = (g) => {
    g.qualityRate = g.totalFruits > 0 ? g.quality / g.totalFruits : 0;
    if (g.weightVals.length) {
      g.avgWeight = g.weightVals.reduce((a, b) => a + b, 0) / g.weightVals.length;
      g.sdWeight = stdDev(g.weightVals);
    }
    if (g.circumVals.length) {
      g.avgCircum = g.circumVals.reduce((a, b) => a + b, 0) / g.circumVals.length;
      g.sdCircum = stdDev(g.circumVals);
    }
    if (g.priceStandardVals && g.priceStandardVals.length) {
      g.avgPriceStandard = g.priceStandardVals.reduce((a, b) => a + b, 0) / g.priceStandardVals.length;
      g.sdPriceStandard = stdDev(g.priceStandardVals);
    } else {
      g.avgPriceStandard = null;
      g.sdPriceStandard = null;
    }
    if (g.priceBelowVals && g.priceBelowVals.length) {
      g.avgPriceBelow = g.priceBelowVals.reduce((a, b) => a + b, 0) / g.priceBelowVals.length;
      g.sdPriceBelow = stdDev(g.priceBelowVals);
    } else {
      g.avgPriceBelow = null;
      g.sdPriceBelow = null;
    }
    if (g.priceDomesticVals && g.priceDomesticVals.length) {
      g.avgPriceDomestic = g.priceDomesticVals.reduce((a, b) => a + b, 0) / g.priceDomesticVals.length;
      g.sdPriceDomestic = stdDev(g.priceDomesticVals);
    } else {
      g.avgPriceDomestic = null;
      g.sdPriceDomestic = null;
    }
    if (g.priceDamagedVals && g.priceDamagedVals.length) {
      g.avgPriceDamaged = g.priceDamagedVals.reduce((a, b) => a + b, 0) / g.priceDamagedVals.length;
      g.sdPriceDamaged = stdDev(g.priceDamagedVals);
    } else {
      g.avgPriceDamaged = null;
      g.sdPriceDamaged = null;
    }
  };
  activeProvinces().forEach((p) => finalize(ctx.byProvince[p.code]));
  for (let r = 1; r <= 6; r++) finalize(ctx.byRound[r]);
  finalize(ctx.byBunch[1]);
  finalize(ctx.byBunch[2]);
  Object.values(ctx.byProvinceRound).forEach(finalize);
  Object.values(ctx.byProvinceBunch).forEach(finalize);
}

function detectOutliers(entries, ctx) {
  const weight3SD = ctx.sdWeight ? ctx.avgWeight + 3 * ctx.sdWeight : Infinity;
  const circum3SD = ctx.sdCircum ? ctx.avgCircum + 3 * ctx.sdCircum : Infinity;

  entries.forEach((e) => {
    const q = Number(e.quality) || 0;
    const bl = Number(e.below) || 0;
    const dom = Number(e.domestic) || 0;
    const dm = Number(e.damaged) || 0;
    const totalF = q + bl + dom + dm;
    const rawW = e.weight;
    const rawC = e.circum;
    const hasW = rawW !== null && rawW !== undefined && rawW !== '';
    const hasC = rawC !== null && rawC !== undefined && rawC !== '';
    const w = hasW ? Number(rawW) : null;
    const c = hasC ? Number(rawC) : null;
    const reasons = [];

    if (!hasW && totalF > 0) {
      reasons.push('น้ำหนักหาย');
    } else if (hasW && isFinite(w)) {
      if (w <= 0) reasons.push('น้ำหนัก ≤ 0');
      else if (w > weight3SD) reasons.push(`น้ำหนักสูงผิดปกติ (${w.toFixed(2)} กก.)`);
    }

    if (!hasC && totalF > 0) {
      reasons.push('เส้นรอบวงหาย');
    } else if (hasC && isFinite(c)) {
      if (c <= 0) reasons.push('เส้นรอบวง ≤ 0');
      else if (c > circum3SD) reasons.push(`เส้นรอบวงสูงผิดปกติ (${c.toFixed(2)} ซม.)`);
    }

    if (totalF === 0 && (hasW || hasC)) {
      reasons.push('มีน้ำหนัก/รอบวงแต่ไม่มีจำนวนผล');
    }

    if (reasons.length) {
      ctx.outliers.push({
        entry: e,
        reasons,
        provinceLabel: PROVINCES.find((p) => p.code === e.province_code)?.label || e.province_code,
      });
    }
  });
}

function buildStatsRoundButtons() {
  const wrap = el('statsRounds');
  wrap.innerHTML = '';
  wrap.append(roundBtn('ทุกรอบ', 'all'));
  for (const round of state.data.roundDates) {
    wrap.append(roundBtn(`${round.label} | ${round.start} - ${round.end}`, String(round.number)));
  }
  updateRoundVisibility();
}

function roundBtn(label, value) {
  const button = document.createElement('button');
  button.textContent = label;
  button.dataset.round = value;
  button.addEventListener('click', () => {
    state.statsRound = value === 'all' ? 'all' : Number(value);
    const allEntries = state.data.entries || [];
    const stats = computeAllStats(allEntries);
    renderModeContent(stats);
    el('statsRounds').querySelectorAll('button').forEach((btn) => {
      btn.classList.toggle('active', String(state.statsRound) === btn.dataset.round);
    });
  });
  if (String(state.statsRound) === value) button.classList.add('active');
  return button;
}

function updateRoundVisibility() {
  const show = state.statsMode === 'round' || state.statsMode === 'dist';
  el('statsRounds').hidden = !show;
}

function filterEntries() {
  const entries = state.data.entries || [];
  if (state.statsRound === 'all') return entries;
  return entries.filter((e) => Number(e.round) === state.statsRound);
}

function renderSummaryCards(stats) {
  const completion = stats.totalRecords > 0 ? ((stats.n / stats.totalRecords) * 100).toFixed(0) : 0;
  el('statsSummaryCards').innerHTML = `
    <div class="summary-card">
      <div class="card-value">${stats.n} <span style="font-size:14px;font-weight:400;color:var(--muted)">/ ${stats.totalRecords}</span></div>
      <div class="card-label">จำนวนบันทึก</div>
      <div class="card-sub">อัตราการกรอก ${completion}%</div>
    </div>
    <div class="summary-card">
      <div class="card-value">${stats.totalFruits} <span style="font-size:14px;font-weight:400;color:var(--muted)">ลูก</span></div>
      <div class="card-label">จำนวนผลรวม</div>
      <div class="card-sub" style="font-size:10.5px; line-height: 1.3;">
        1.80+: ${stats.totalQuality} / 1.40-1.79: ${stats.totalBelow}<br>
        1.20-1.39: ${stats.totalDomestic} / ตกเกรด: ${stats.totalDamaged}
      </div>
    </div>
    <div class="summary-card">
      <div class="card-value ${rateClass(stats.qualityRate)}">${(stats.qualityRate * 100).toFixed(1)}%</div>
      <div class="card-label">อัตรา 1.80+ (จัมโบ้)</div>
      <div class="card-sub">1.80+ / จำนวนผลรวม</div>
    </div>
    <div class="summary-card">
      <div class="card-value">${stats.avgWeight !== null ? stats.avgWeight.toFixed(2) : '-'} <span style="font-size:13px;font-weight:400;color:var(--muted)">±${stats.sdWeight !== null ? stats.sdWeight.toFixed(2) : '-'} กก.</span></div>
      <div class="card-label">น้ำหนักเฉลี่ย</div>
      <div class="card-sub">${stats.missingWeight > 0 ? `<span class="warn">หาย ${stats.missingWeight}/${stats.n + stats.missingWeight}</span>` : 'ครบทุกบันทึก'}</div>
    </div>
    <div class="summary-card">
      <div class="card-value">${stats.avgCircum !== null ? stats.avgCircum.toFixed(2) : '-'} <span style="font-size:13px;font-weight:400;color:var(--muted)">±${stats.sdCircum !== null ? stats.sdCircum.toFixed(2) : '-'} ซม.</span></div>
      <div class="card-label">เส้นรอบวงเฉลี่ย</div>
      <div class="card-sub">${stats.missingCircum > 0 ? `<span class="warn">หาย ${stats.missingCircum}/${stats.n + stats.missingCircum}</span>` : 'ครบทุกบันทึก'}</div>
    </div>
    <div class="summary-card">
      <div class="card-value">${stats.avgPriceStandard !== null ? stats.avgPriceStandard.toFixed(2) : '-'} <span style="font-size:13px;font-weight:400;color:var(--muted)">±${stats.sdPriceStandard !== null ? stats.sdPriceStandard.toFixed(2) : '-'} ฿</span></div>
      <div class="card-label">ราคาเฉลี่ยเกรด 1.80+</div>
      <div class="card-sub">จากที่บันทึกจริงรายแปลง</div>
    </div>
    <div class="summary-card">
      <div class="card-value">${stats.avgPriceBelow !== null ? stats.avgPriceBelow.toFixed(2) : '-'} <span style="font-size:13px;font-weight:400;color:var(--muted)">±${stats.sdPriceBelow !== null ? stats.sdPriceBelow.toFixed(2) : '-'} ฿</span></div>
      <div class="card-label">ราคาเฉลี่ยเกรด 1.40-1.79</div>
      <div class="card-sub">จากที่บันทึกจริงรายแปลง</div>
    </div>
    <div class="summary-card">
      <div class="card-value">${stats.avgPriceDomestic !== null ? stats.avgPriceDomestic.toFixed(2) : '-'} <span style="font-size:13px;font-weight:400;color:var(--muted)">±${stats.sdPriceDomestic !== null ? stats.sdPriceDomestic.toFixed(2) : '-'} ฿</span></div>
      <div class="card-label">ราคาเฉลี่ยเกรด 1.20-1.39</div>
      <div class="card-sub">จากที่บันทึกจริงรายแปลง</div>
    </div>
    <div class="summary-card">
      <div class="card-value">${stats.avgPriceDamaged !== null ? stats.avgPriceDamaged.toFixed(2) : '-'} <span style="font-size:13px;font-weight:400;color:var(--muted)">±${stats.sdPriceDamaged !== null ? stats.sdPriceDamaged.toFixed(2) : '-'} ฿</span></div>
      <div class="card-label">ราคาเฉลี่ยเกรดต่ำกว่า 1.20</div>
      <div class="card-sub">จากที่บันทึกจริงรายแปลง</div>
    </div>
  `;
}

function buildModeControl() {
  const modes = [
    { value: 'round', label: 'ตามรอบ' },
    { value: 'province', label: 'ตามจังหวัด' },
    { value: 'dist', label: 'การกระจาย' },
  ];
  const wrap = el('statsModeControl');
  wrap.innerHTML = '';
  modes.forEach((m) => {
    const btn = document.createElement('button');
    btn.textContent = m.label;
    btn.dataset.mode = m.value;
    btn.addEventListener('click', () => {
      state.statsMode = m.value;
      state.statsRound = 'all';
      const allEntries = state.data.entries || [];
      const stats = computeAllStats(allEntries);
      buildModeControl();
      buildStatsRoundButtons();
      renderModeContent(stats);
    });
    if (state.statsMode === m.value) btn.classList.add('active');
    wrap.append(btn);
  });
}

function renderModeContent(stats) {
  el('statsModeContent').innerHTML = '';
  switch (state.statsMode) {
    case 'round': renderRoundComparison(stats); break;
    case 'province': renderProvinceTrends(stats); break;
    case 'dist': renderDistribution(stats); break;
  }
}

function renderRoundComparison(stats) {
  const entries = filterEntries();
  const round = state.statsRound;
  const subStats = computeAllStats(entries);

  if (round === 'all') {
    el('statsModeContent').innerHTML = renderAllRoundTable(stats);
    return;
  }

  const provinceData = activeProvinces().map((p) => {
    const g = subStats.byProvince[p.code];
    const nWarn = g.n < 5;
    return {
      label: p.label,
      code: p.code,
      n: g.n,
      nWarn,
      qualityRate: g.qualityRate,
      avgWeight: g.avgWeight,
      sdWeight: g.sdWeight,
      avgCircum: g.avgCircum,
      sdCircum: g.sdCircum,
      totalFruits: g.totalFruits,
    };
  });

  const maxRate = Math.max(...provinceData.map((d) => d.qualityRate), 0.01);
  const colors = ['var(--primary)', 'var(--blue)', 'var(--amber)', 'var(--red)'];

  el('statsModeContent').innerHTML = `
    <section class="visual-panel">
      <h3>เปรียบเทียบจังหวัด — รอบที่ ${round}</h3>
      <div class="comp-bar-chart">
        ${provinceData.map((d, idx) => `
          <div class="comp-bar-row">
            <span>${d.label}${d.nWarn ? ' <span class="badge-warn">ข้อมูลน้อย</span>' : ''}</span>
            <div class="comp-bar-track">
              <i style="width:${(d.qualityRate / maxRate) * 100}%; background:${colors[idx]}"></i>
            </div>
            <strong>${(d.qualityRate * 100).toFixed(0)}%</strong>
          </div>
        `).join('')}
      </div>
      <div style="margin-top:12px;font-size:12px;color:var(--muted)">
        ${provinceData.map((d) => `
          <span style="margin-right:16px">${d.label}: n=${d.n}, นน.${formatMeanSd(d.avgWeight, d.sdWeight, 'กก.')}, รอบวง${formatMeanSd(d.avgCircum, d.sdCircum, 'ซม.')}</span>
        `).join('<br>')}
      </div>
    </section>
  `;
}

function renderAllRoundTable(stats) {
  const rows = [];
  for (let r = 1; r <= 6; r++) {
    const rStats = stats.byRound[r];
    if (rStats.n === 0) continue;
    rows.push({ round: r, ...rStats });
  }
  return `
    <section class="visual-panel">
      <h3>ภาพรวมทุกรอบ</h3>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>รอบ</th><th>จำนวนบันทึก</th><th>จำนวนผลรวม</th><th>อัตรา 1.80+</th>
              <th>น้ำหนักเฉลี่ย ± SD</th><th>เส้นรอบวงเฉลี่ย ± SD</th>
              <th>ราคาเกรด 1.80+ ± SD</th><th>ราคาเกรด 1.40-1.79 ± SD</th>
              <th>ราคาเกรด 1.20-1.39 ± SD</th><th>ราคาเกรดต่ำกว่า 1.20 ± SD</th>
            </tr>
          </thead>
          <tbody>
            ${rows.map((r) => `
              <tr>
                <td>รอบที่ ${r.round}</td>
                <td>${r.n}</td>
                <td>${r.totalFruits}</td>
                <td class="${rateClass(r.qualityRate)}">${(r.qualityRate * 100).toFixed(1)}%</td>
                <td>${formatMeanSd(r.avgWeight, r.sdWeight, 'กก.')}</td>
                <td>${formatMeanSd(r.avgCircum, r.sdCircum, 'ซม.')}</td>
                <td>${formatMeanSd(r.avgPriceStandard, r.sdPriceStandard, '฿')}</td>
                <td>${formatMeanSd(r.avgPriceBelow, r.sdPriceBelow, '฿')}</td>
                <td>${formatMeanSd(r.avgPriceDomestic, r.sdPriceDomestic, '฿')}</td>
                <td>${formatMeanSd(r.avgPriceDamaged, r.sdPriceDamaged, '฿')}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
    </section>
  `;
}

function renderProvinceTrends(stats) {
  const maxRounds = state.data.roundDates.length;
  const colors = ['var(--primary)', 'var(--blue)', 'var(--amber)', 'var(--red)'];

  const trends = activeProvinces().map((p) => {
    const points = [];
    for (let r = 1; r <= maxRounds; r++) {
      const key = `${p.code}-${r}`;
      const g = stats.byProvinceRound[key];
      points.push({
        round: r,
        rate: g && g.n > 0 ? g.qualityRate : null,
        n: g ? g.n : 0,
      });
    }
    return { province: p, points };
  });

  el('statsModeContent').innerHTML = `
    <section class="visual-panel">
      <h3>แนวโน้มอัตรา 1.8+ รายจังหวัดตามรอบ</h3>
      <div class="multi-trend">
        <div class="multi-trend-chart">
          ${trends.map((t, idx) => `
            <div class="trend-line-row">
              <span class="trend-line-name">${t.province.label}</span>
              <div class="trend-line-track">
                ${t.points.map((p) => {
    const hasData = p.rate !== null;
    const isLowN = p.n > 0 && p.n < 5;
    const title = `รอบ ${p.round}: ${hasData ? (p.rate * 100).toFixed(0) + '% (n=' + p.n + ')' : 'ไม่มีข้อมูล'}`;
    const bubbleStyle = hasData
      ? `background:${colors[idx]}; bottom:${Math.max(p.rate * 100, 2)}%; ${isLowN ? 'opacity:0.4' : ''}`
      : '';
    return `
                    <div class="trend-point-wrap" title="${title}">
                      <div class="trend-bubble ${hasData ? '' : 'no-data'}" style="${bubbleStyle}"></div>
                      <span>${p.round}${isLowN ? '⚠' : ''}</span>
                    </div>
                  `;
  }).join('')}
              </div>
            </div>
          `).join('')}
        </div>
        <div class="legend">
          ${trends.map((t, idx) => `
            <span><i class="dot" style="background:${colors[idx]}"></i>${t.province.label}</span>
          `).join('')}
        </div>
        <p style="font-size:11px;color:var(--muted);margin-top:8px">⚠ = ข้อมูลน้อย (n < 5) ยังไม่ควรสรุปแนวโน้ม</p>
      </div>
    </section>
  `;
}

function renderBunchComparison(stats) {
  PROVINCES.forEach((p) => {
    for (let b = 1; b <= 2; b++) {
      const key = `${p.code}-${b}`;
      if (!stats.byProvinceBunch[key]) stats.byProvinceBunch[key] = blankGroupStats();
    }
  });

  const colors = ['var(--primary)', 'var(--blue)', 'var(--amber)', 'var(--red)'];

  const overallB1 = stats.byBunch[1] || blankGroupStats();
  const overallB2 = stats.byBunch[2] || blankGroupStats();

  el('statsModeContent').innerHTML = `
    <section class="visual-panel">
      <h3>เปรียบเทียบ ทะลายที่ 1 vs ทะลายที่ 2</h3>
      <div class="table-wrap" style="margin-bottom:16px">
        <table>
          <thead>
            <tr><th>จังหวัด</th><th>ทะลาย</th><th>n</th><th>จำนวนผลรวม</th><th>อัตรา 1.80+</th><th>นน.เฉลี่ย ± SD</th><th>รอบวงเฉลี่ย ± SD</th></tr>
          </thead>
          <tbody>
            ${PROVINCES.map((p) => {
    const b1 = stats.byProvinceBunch[`${p.code}-1`] || blankGroupStats();
    const b2 = stats.byProvinceBunch[`${p.code}-2`] || blankGroupStats();
    return `
                <tr><td rowspan="2"><strong>${p.label}</strong></td>
                  <td>ทะลายที่ 1</td><td>${b1.n}</td><td>${b1.totalFruits}</td><td class="${rateClass(b1.qualityRate)}">${(b1.qualityRate * 100).toFixed(1)}%</td>
                  <td>${formatMeanSd(b1.avgWeight, b1.sdWeight, 'กก.')}</td>
                  <td>${formatMeanSd(b1.avgCircum, b1.sdCircum, 'ซม.')}</td></tr>
                <tr>
                  <td>ทะลายที่ 2</td><td>${b2.n}</td><td>${b2.totalFruits}</td><td class="${rateClass(b2.qualityRate)}">${(b2.qualityRate * 100).toFixed(1)}%</td>
                  <td>${formatMeanSd(b2.avgWeight, b2.sdWeight, 'กก.')}</td>
                  <td>${formatMeanSd(b2.avgCircum, b2.sdCircum, 'ซม.')}</td></tr>
              `;
  }).join('')}
            <tr style="border-top:2px solid var(--primary);font-weight:700">
              <td colspan="2">รวมทุกจังหวัด</td><td>ทะลาย 1: ${overallB1.n} / ทะลาย 2: ${overallB2.n}</td>
              <td>ท1: ${overallB1.totalFruits} / ท2: ${overallB2.totalFruits}</td>
              <td>ท1: <span class="${rateClass(overallB1.qualityRate)}">${(overallB1.qualityRate * 100).toFixed(1)}%</span> / ท2: <span class="${rateClass(overallB2.qualityRate)}">${(overallB2.qualityRate * 100).toFixed(1)}%</span></td>
              <td>${formatComparison(overallB1.avgWeight, overallB2.avgWeight, 'กก.')}</td>
              <td>${formatComparison(overallB1.avgCircum, overallB2.avgCircum, 'ซม.')}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <h4 style="margin-bottom:10px">อัตรา 1.80+ ทะลาย 1 vs 2</h4>
      <div class="comp-bar-chart">
        ${PROVINCES.map((p, idx) => {
    const b1 = stats.byProvinceBunch[`${p.code}-1`] || blankGroupStats();
    const b2 = stats.byProvinceBunch[`${p.code}-2`] || blankGroupStats();
    const maxR = Math.max(b1.qualityRate, b2.qualityRate, 0.01);
    return `
            <div class="comp-bar-row" style="grid-template-columns:100px minmax(0,1fr) minmax(0,1fr) 100px">
              <span>${p.label}</span>
              <div>
                <div style="font-size:10px;color:var(--muted)">ทลาย 1</div>
                <div class="comp-bar-track"><i style="width:${(b1.qualityRate / maxR) * 100}%;background:${colors[idx]}"></i></div><small>${(b1.qualityRate * 100).toFixed(0)}%</small>
              </div>
              <div>
                <div style="font-size:10px;color:var(--muted)">ทลาย 2</div>
                <div class="comp-bar-track"><i style="width:${(b2.qualityRate / maxR) * 100}%;background:${colors[idx]};opacity:0.5"></i></div><small>${(b2.qualityRate * 100).toFixed(0)}%</small>
              </div>
              <span style="font-size:12px;color:var(--muted)">Δ ${(b1.qualityRate - b2.qualityRate > 0 ? '+' : '')}${((b1.qualityRate - b2.qualityRate) * 100).toFixed(1)}%</span>
            </div>
          `;
  }).join('')}
      </div>
    </section>
  `;
}

function renderDistribution(stats) {
  const entries = filterEntries();
  const filteredStats = computeAllStats(entries);

  const selectedProvince = state.distProvince || 'all';
  const selectedBunch = state.distBunch || 'all';

  let distEntries = entries;
  if (selectedProvince !== 'all') distEntries = distEntries.filter((e) => e.province_code === selectedProvince);
  if (selectedBunch !== 'all') distEntries = distEntries.filter((e) => Number(e.bunch) === Number(selectedBunch));

  const weightHist = buildHistogram(distEntries, 'weight', 0.2, 'กก.');
  const circumHist = buildHistogram(distEntries, 'circum', 5, 'ซม.');

  const wVals = distEntries.map((e) => Number(e.weight)).filter((v) => isFinite(v) && v > 0);
  const cVals = distEntries.map((e) => Number(e.circum)).filter((v) => isFinite(v) && v > 0);

  const wMed = wVals.length ? median(wVals) : null;
  const cMed = cVals.length ? median(cVals) : null;

  el('statsModeContent').innerHTML = `
    <section class="visual-panel" style="margin-bottom:16px">
      <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:12px">
        <label style="font-size:13px">จังหวัด:
          <select id="distProvinceFilter">
            <option value="all" ${selectedProvince === 'all' ? 'selected' : ''}>ทุกจังหวัด</option>
            ${PROVINCES.map((p) => `<option value="${p.code}" ${selectedProvince === p.code ? 'selected' : ''}>${p.label}</option>`).join('')}
          </select>
        </label>
        <label style="font-size:13px">ทะลาย:
          <select id="distBunchFilter">
            <option value="all" ${selectedBunch === 'all' ? 'selected' : ''}>ทั้งสองทะลาย</option>
            <option value="1" ${selectedBunch === '1' ? 'selected' : ''}>ทะลายที่ 1</option>
            <option value="2" ${selectedBunch === '2' ? 'selected' : ''}>ทะลายที่ 2</option>
          </select>
        </label>
      </div>
    </section>
    <div class="histogram-grid">
      <section class="visual-panel">
        <h3>การกระจายตัวของน้ำหนัก</h3>
        ${wVals.length ? histogramStatsRow(wVals, wMed, 0.2, 'กก.') : ''}
        ${histogramBars(weightHist, 'var(--blue)', wMed)}
      </section>
      <section class="visual-panel">
        <h3>การกระจายตัวของเส้นรอบวง</h3>
        ${cVals.length ? histogramStatsRow(cVals, cMed, 5, 'ซม.') : ''}
        ${histogramBars(circumHist, 'var(--primary)', cMed)}
      </section>
    </div>
  `;

  el('distProvinceFilter').addEventListener('change', function () {
    state.distProvince = this.value;
    renderDistribution(stats);
  });
  el('distBunchFilter').addEventListener('change', function () {
    state.distBunch = this.value;
    renderDistribution(stats);
  });
}

function histogramStatsRow(values, med, binSize, unit) {
  const n = values.length;
  const mean = values.reduce((a, b) => a + b, 0) / n;
  const sd = stdDev(values);
  const sorted = [...values].sort((a, b) => a - b);
  const q1 = percentile(sorted, 25);
  const q3 = percentile(sorted, 75);
  return `<div class="histogram-stats"><span>n = <strong>${n}</strong></span><span>ค่าเฉลี่ย = <strong>${mean.toFixed(2)} ${unit}</strong></span><span>มัธยฐาน = <strong>${med.toFixed(2)} ${unit}</strong></span><span>SD = <strong>${sd !== null ? sd.toFixed(2) : '-'}</strong></span><span>IQR = <strong>${q1.toFixed(2)} – ${q3.toFixed(2)} ${unit}</strong></span></div>`;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = (p / 100) * (sorted.length - 1);
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] * (hi - idx) + sorted[hi] * (idx - lo);
}

function histogramBars(hist, color, med) {
  if (hist.length === 0) return '<p class="status">ยังไม่มีข้อมูล</p>';
  const maxCount = Math.max(...hist.map((b) => b.count), 1);
  return `
    <div class="histogram-bars">
      ${hist.map((b) => `
        <div class="histogram-row">
          <span>${b.label}</span>
          <div class="histogram-track">
            <i style="width:${(b.count / maxCount) * 100}%; background:${color}"></i>
          </div>
          <strong>${b.count}</strong>
        </div>
      `).join('')}
    </div>
  `;
}

function renderOutlierPanel(stats) {
  const outlet = el('outlierPanel');
  const exportBtn = el('exportOutlierBtn');

  if (stats.outliers.length === 0) {
    outlet.hidden = true;
    exportBtn.style.display = 'none';
    return;
  }

  outlet.hidden = false;
  exportBtn.style.display = '';

  el('outlierSummary').innerHTML = `
    <p>พบ <strong>${stats.outliers.length}</strong> รายการที่ควรตรวจสอบ
    ${stats.outliers.filter((o) => o.reasons.some((r) => r.includes('น้ำหนัก'))).length > 0 ? ' | น้ำหนักผิดปกติ: ' + stats.outliers.filter((o) => o.reasons.some((r) => r.includes('น้ำหนัก'))).length : ''}
    ${stats.outliers.filter((o) => o.reasons.some((r) => r.includes('เส้นรอบวง'))).length > 0 ? ' | เส้นรอบวงผิดปกติ: ' + stats.outliers.filter((o) => o.reasons.some((r) => r.includes('เส้นรอบวง'))).length : ''}
    ${stats.outliers.filter((o) => o.reasons.some((r) => r.includes('หาย'))).length > 0 ? ' | ข้อมูลหาย: ' + stats.outliers.filter((o) => o.reasons.some((r) => r.includes('หาย'))).length : ''}
    </p>
    <button id="outlierToggle" class="button ghost small">${state.showOutliers ? 'ซ่อน' : 'แสดง'}รายการผิดปกติ</button>
  `;

  el('outlierTable').innerHTML = `
    <table>
      <thead><tr><th>รอบ</th><th>จังหวัด</th><th>แปลง</th><th>ทะลาย</th><th>1.8+</th><th>1.4-1.8</th><th>ตกเกรด</th><th>น้ำหนัก</th><th>รอบวง</th><th>เหตุผล</th></tr></thead>
      <tbody>
        ${stats.outliers.map((o) => `
          <tr>
            <td>รอบที่ ${o.entry.round}</td>
            <td>${o.provinceLabel}</td>
            <td>แปลงที่ ${o.entry.plot}</td>
            <td>ทะลายที่ ${o.entry.bunch}</td>
            <td>${o.entry.quality || 0}</td>
            <td>${o.entry.below || 0}</td>
            <td>${o.entry.damaged || 0}</td>
            <td>${o.entry.weight ?? '-'}</td>
            <td>${o.entry.circum ?? '-'}</td>
            <td>${o.reasons.join(', ')}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>
  `;
  el('outlierTable').hidden = !state.showOutliers;

  el('outlierToggle').onclick = () => {
    state.showOutliers = !state.showOutliers;
    renderOutlierPanel(stats);
  };
}

function renderStatsTable(stats) {
  const tablePanel = document.createElement('section');
  tablePanel.className = 'visual-panel';
  tablePanel.innerHTML = `
    <h3>ตารางสรุปสถิติรายจังหวัด × ทะลาย</h3>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>จังหวัด</th><th>ทะลาย</th><th>จำนวนบันทึก</th><th>จำนวนผลรวม</th><th>อัตรา 1.8+</th>
            <th>นน.เฉลี่ย</th><th>นน.SD</th><th>นน.ต่ำสุด</th><th>นน.สูงสุด</th>
            <th>รอบวงเฉลี่ย</th><th>รอบวง SD</th><th>รอบวงต่ำสุด</th><th>รอบวงสูงสุด</th>
            <th>ราคาเกรด 1.8+ เฉลี่ย</th><th>ราคาเกรด 1.4-1.8 เฉลี่ย</th>
          </tr>
        </thead>
        <tbody>
          ${PROVINCES.map((province) => {
    return [1, 2].map((bunch) => {
      const pKey = `${province.code}-${bunch}`;
      const g = stats.byProvinceBunch[pKey] || blankGroupStats();
      const nWarn = g.n > 0 && g.n < 5;
      return `
                <tr>
                  <td>${province.label}</td>
                  <td>ทะลายที่ ${bunch}</td>
                  <td>${g.n}${nWarn ? ' <span class="badge-warn">ข้อมูลน้อย</span>' : ''}</td>
                  <td>${g.totalFruits}</td>
                  <td class="${rateClass(g.qualityRate)}">${(g.qualityRate * 100).toFixed(1)}%</td>
                  <td>${g.avgWeight !== null ? g.avgWeight.toFixed(2) + ' กก.' : '-'}</td>
                  <td>${g.sdWeight !== null ? g.sdWeight.toFixed(2) : '-'}</td>
                  <td>${g.weightVals.length ? Math.min(...g.weightVals).toFixed(2) + ' กก.' : '-'}</td>
                  <td>${g.weightVals.length ? Math.max(...g.weightVals).toFixed(2) + ' กก.' : '-'}</td>
                  <td>${g.avgCircum !== null ? g.avgCircum.toFixed(2) + ' ซม.' : '-'}</td>
                  <td>${g.sdCircum !== null ? g.sdCircum.toFixed(2) : '-'}</td>
                  <td>${g.circumVals.length ? Math.min(...g.circumVals).toFixed(2) + ' ซม.' : '-'}</td>
                  <td>${g.circumVals.length ? Math.max(...g.circumVals).toFixed(2) + ' ซม.' : '-'}</td>
                  <td>${g.avgPriceStandard !== null ? g.avgPriceStandard.toFixed(2) + ' ฿' : '-'}</td>
                  <td>${g.avgPriceBelow !== null ? g.avgPriceBelow.toFixed(2) + ' ฿' : '-'}</td>
                </tr>
              `;
    }).join('');
  }).join('')}
        </tbody>
      </table>
    </div>
  `;

  el('statsModeContent').appendChild(tablePanel);
}

function exportSummaryCSV(stats) {
  const headers = ['จังหวัด', 'รอบ', 'ทะลาย', 'จำนวนบันทึก', 'จำนวนผลรวม', 'อัตรา 1.8+', 'นน.เฉลี่ย', 'นน.SD', 'รอบวงเฉลี่ย', 'รอบวง SD'];
  const rows = buildSummaryCsvRows(stats, PROVINCES, 6, 2);
  exportCSV('coconut_summary', headers, rows);
}

function exportOutlierCSV(stats) {
  const headers = ['รอบ', 'จังหวัด', 'แปลง', 'ทะลาย', '1.8+', '1.4-1.8', 'ตกเกรด', 'น้ำหนัก', 'รอบวง', 'เหตุผล'];
  const rows = stats.outliers.map((o) => [
    o.entry.round, o.provinceLabel, o.entry.plot, o.entry.bunch,
    o.entry.quality || 0, o.entry.below || 0, o.entry.damaged || 0,
    o.entry.weight ?? '', o.entry.circum ?? '',
    o.reasons.join('; '),
  ]);
  exportCSV('coconut_outliers', headers, rows);
}

function exportCSV(filename, headers, rows) {
  const bom = '\uFEFF';
  const csv = bom + [headers.join(','), ...rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${filename}_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function stdDev(values) {
  if (values.length < 2) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const variance = values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
}

function fmtNum(value, unit) {
  if (value === null || value === undefined) return '-';
  return `${Number(value).toFixed(2)}${unit ? ' ' + unit : ''}`;
}

async function api(path, options = {}) {
  const init = {
    method: options.method || 'GET',
    headers: (() => {
      const h = {};
      try {
        const sid = localStorage.getItem('coconut_session_id');
        if (sid) h['x-session-id'] = sid;
      } catch (e) { }
      return h;
    })(),
  };
  if (options.body) {
    init.headers['content-type'] = 'application/json';
    init.body = JSON.stringify(options.body);
  }
  const response = await fetch(path, init);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `HTTP ${response.status}`);
  return data;
}

function setLoading(isLoading) {
  const btn = el('entryForm').querySelector('button[type="submit"]');
  const inputs = el('entryForm').querySelectorAll('input, select, textarea');
  if (isLoading) {
    btn.classList.add('loading');
    btn.disabled = true;
    inputs.forEach(inp => inp.disabled = true);
  } else {
    btn.classList.remove('loading');
    btn.disabled = false;
    inputs.forEach(inp => inp.disabled = false);
  }
}

function renderEconomy() {
  if (!state.data) return;
  const provinces = activeProvinces();
  const allEntries = state.data.entries || [];

  // Calculate average prices across all entries with data for auto-initialization
  const entriesWithData = allEntries.filter(e => (Number(e.quality) || 0) + (Number(e.below) || 0) + (Number(e.domestic) || 0) + (Number(e.damaged) || 0) > 0);
  const defaultPremium = entriesWithData.length > 0
    ? entriesWithData.reduce((sum, e) => sum + (e.price_standard !== null && e.price_standard !== undefined ? Number(e.price_standard) : 20), 0) / entriesWithData.length
    : 20;
  const defaultBelow = entriesWithData.length > 0
    ? entriesWithData.reduce((sum, e) => sum + (e.price_below !== null && e.price_below !== undefined ? Number(e.price_below) : 12), 0) / entriesWithData.length
    : 12;
  const defaultDomestic = entriesWithData.length > 0
    ? entriesWithData.reduce((sum, e) => sum + (e.price_domestic !== null && e.price_domestic !== undefined ? Number(e.price_domestic) : 8), 0) / entriesWithData.length
    : 8;
  const defaultDamaged = entriesWithData.length > 0
    ? entriesWithData.reduce((sum, e) => sum + (e.price_damaged !== null && e.price_damaged !== undefined ? Number(e.price_damaged) : 3), 0) / entriesWithData.length
    : 3;

  if (!state.pricesInitialized) {
    el('pricePremium').value = defaultPremium.toFixed(1);
    el('priceBelow').value = defaultBelow.toFixed(1);
    el('priceDomesticEcon').value = defaultDomestic.toFixed(1);
    el('priceDamaged').value = defaultDamaged.toFixed(1);
    state.pricesInitialized = true;
  }

  const pPremium = Number(el('pricePremium').value) || 0;
  const pBelow = Number(el('priceBelow').value) || 0;
  const pDomestic = Number(el('priceDomesticEcon').value) || 0;
  const pDamaged = Number(el('priceDamaged').value) || 0;

  let grandPremium = 0;
  let grandBelow = 0;
  let grandDomestic = 0;
  let grandDamaged = 0;
  let grandRealized = 0;
  let grandLost = 0;

  let grandPremiumValue = 0;
  let grandBelowValue = 0;
  let grandDomesticValue = 0;
  let grandDamagedValue = 0;

  let grandSamplePremium = 0;
  let grandSampleBelow = 0;
  let grandSampleDomestic = 0;
  let grandSampleDamaged = 0;

  const provData = provinces.map(prov => {
    const provEntries = allEntries.filter(e => e.province_code === prov.code);

    // 1. Get user configuration inputs for scaling
    const areaInput = el(`area_${prov.code}`);
    const yieldInput = el(`yield_${prov.code}`);
    const area = areaInput ? (Number(areaInput.value) || 0) : 0;
    const yieldPerRai = yieldInput ? (Number(yieldInput.value) || 0) : 0;

    // 2. Aggregate sample counts and financial values using plot-specific prices
    let premium = 0;
    let below = 0;
    let domestic = 0;
    let damaged = 0;
    let samplePremiumValue = 0;
    let sampleBelowValue = 0;
    let sampleDomesticValue = 0;
    let sampleDamagedValue = 0;
    let sampleLost = 0;

    provEntries.forEach(e => {
      const q = Number(e.quality) || 0;
      const bl = Number(e.below) || 0;
      const dom = Number(e.domestic) || 0;
      const dm = Number(e.damaged) || 0;

      const epPremium = (e.price_standard !== null && e.price_standard !== undefined) ? Number(e.price_standard) : pPremium;
      const epBelow = (e.price_below !== null && e.price_below !== undefined) ? Number(e.price_below) : pBelow;
      const epDomestic = (e.price_domestic !== null && e.price_domestic !== undefined) ? Number(e.price_domestic) : pDomestic;
      const epDamaged = (e.price_damaged !== null && e.price_damaged !== undefined) ? Number(e.price_damaged) : pDamaged;

      premium += q;
      below += bl;
      domestic += dom;
      damaged += dm;

      samplePremiumValue += (q * epPremium);
      sampleBelowValue += (bl * epBelow);
      sampleDomesticValue += (dom * epDomestic);
      sampleDamagedValue += (dm * epDamaged);
      sampleLost += (dm * (epPremium - epDamaged));
    });
    const sampleTotal = premium + below + domestic + damaged;
    const sampleRealized = samplePremiumValue + sampleBelowValue + sampleDomesticValue + sampleDamagedValue;

    // 3. Count rounds that have at least one recorded entry for this province
    const activeRoundsCount = new Set(
      provEntries
        .filter(e => (Number(e.quality) || 0) + (Number(e.below) || 0) + (Number(e.domestic) || 0) + (Number(e.damaged) || 0) > 0)
        .map(e => e.round)
    ).size || 1;

    // 4. Calculate total projected target yield for the active rounds
    const projectedTotalYield = area * yieldPerRai * activeRoundsCount;

    // 5. Extrapolate quantities using sample proportions
    let projectedPremium = 0;
    let projectedBelow = 0;
    let projectedDomestic = 0;
    let projectedDamaged = 0;
    let realized = 0;
    let lost = 0;
    let projectedPremiumValue = 0;
    let projectedBelowValue = 0;
    let projectedDomesticValue = 0;
    let projectedDamagedValue = 0;

    if (sampleTotal > 0) {
      projectedPremium = Math.round((premium / sampleTotal) * projectedTotalYield);
      projectedBelow = Math.round((below / sampleTotal) * projectedTotalYield);
      projectedDomestic = Math.round((domestic / sampleTotal) * projectedTotalYield);
      projectedDamaged = Math.round((damaged / sampleTotal) * projectedTotalYield);

      const scaleFactor = projectedTotalYield / sampleTotal;
      realized = sampleRealized * scaleFactor;
      lost = sampleLost * scaleFactor;
      projectedPremiumValue = samplePremiumValue * scaleFactor;
      projectedBelowValue = sampleBelowValue * scaleFactor;
      projectedDomesticValue = sampleDomesticValue * scaleFactor;
      projectedDamagedValue = sampleDamagedValue * scaleFactor;
    }

    const potential = realized + lost;
    const lossRate = potential > 0 ? (lost / potential) * 100 : 0;

    grandPremium += projectedPremium;
    grandBelow += projectedBelow;
    grandDomestic += projectedDomestic;
    grandDamaged += projectedDamaged;
    grandRealized += realized;
    grandLost += lost;
    grandPremiumValue += projectedPremiumValue;
    grandBelowValue += projectedBelowValue;
    grandDomesticValue += projectedDomesticValue;
    grandDamagedValue += projectedDamagedValue;

    grandSamplePremium += premium;
    grandSampleBelow += below;
    grandSampleDomestic += domestic;
    grandSampleDamaged += damaged;

    return {
      label: prov.label,
      code: prov.code,
      totalN: projectedPremium + projectedBelow + projectedDomestic + projectedDamaged,
      premium: projectedPremium,
      below: projectedBelow,
      domestic: projectedDomestic,
      damaged: projectedDamaged,
      realized,
      lost,
      potential,
      lossRate,
      area,
      yieldPerRai,
      activeRoundsCount,
      samplePremium: premium,
      sampleBelow: below,
      sampleDomestic: domestic,
      sampleDamaged: damaged,
      sampleTotal
    };
  });

  const grandPotential = grandRealized + grandLost;
  const grandLossRate = grandPotential > 0 ? (grandLost / grandPotential) * 100 : 0;

  // Render Summary Cards
  el('econSummaryCards').innerHTML = `
    <div class="summary-card" style="border-left: 4px solid var(--primary); padding: 16px; background: rgba(255,255,255,0.85); border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.03);">
      <div class="card-value" style="color:var(--primary); font-size: 26px; font-weight: 800;">${Math.round(grandRealized).toLocaleString()} ฿</div>
      <div class="card-label" style="font-weight:700; margin-top:6px; color:#2c3e50">ประมาณการรายได้จริงของพื้นที่</div>
      <div class="card-sub" style="font-size:12.5px; color:var(--muted); margin-top:6px; line-height: 1.5">
        เกรด 1.80+ (จัมโบ้): <strong>${grandPremium.toLocaleString()} ลูก</strong> (${Math.round(grandPremiumValue).toLocaleString()} ฿)<br>
        เกรด 1.40-1.79 (มาตรฐาน): <strong>${grandBelow.toLocaleString()} ลูก</strong> (${Math.round(grandBelowValue).toLocaleString()} ฿)<br>
        เกรด 1.20-1.39 (ในประเทศ): <strong>${grandDomestic.toLocaleString()} ลูก</strong> (${Math.round(grandDomesticValue).toLocaleString()} ฿)<br>
        เกรดต่ำกว่า 1.20 (ตกเกรด): <strong>${grandDamaged.toLocaleString()} ลูก</strong> (${Math.round(grandDamagedValue).toLocaleString()} ฿)<br>
        <span style="font-size:11px; opacity:0.8; font-weight:normal">(อิงกลุ่มตัวอย่าง: จัมโบ้ ${grandSamplePremium.toLocaleString()} / มาตรฐาน ${grandSampleBelow.toLocaleString()} / ในประเทศ ${grandSampleDomestic.toLocaleString()} / ตกเกรด ${grandSampleDamaged.toLocaleString()} ลูก)</span>
      </div>
    </div>
    <div class="summary-card" style="border-left: 4px solid var(--red); padding: 16px; background: rgba(255,255,255,0.85); border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.03);">
      <div class="card-value rate-red" style="font-size: 26px; font-weight: 800;">${Math.round(grandLost).toLocaleString()} ฿</div>
      <div class="card-label" style="font-weight:700; margin-top:6px; color:#2c3e50">ประมาณการสูญเสียโอกาส (เทียบเกรดจัมโบ้)</div>
      <div class="card-sub" style="font-size:12px; color:var(--muted); margin-top:6px; line-height: 1.5">
        ผลผลผลิตตกเกรดสะสมประมาณการ: <strong>${grandDamaged.toLocaleString()} ลูก</strong><br>
        สัดส่วนการสูญเสียทางการเงิน: <span class="rate-red" style="font-weight:700">${grandLossRate.toFixed(1)}%</span><br>
        <span style="font-size:11px; opacity:0.8; font-weight:normal">(อิงกลุ่มตัวอย่างตกเกรด: ${grandSampleDamaged.toLocaleString()} ลูก)</span>
      </div>
    </div>
    <div class="summary-card" style="border-left: 4px solid var(--blue); padding: 16px; background: rgba(255,255,255,0.85); border-radius: 12px; box-shadow: 0 4px 12px rgba(0,0,0,0.03);">
      <div class="card-value" style="color:var(--blue); font-size: 26px; font-weight: 800;">${Math.round(grandPotential).toLocaleString()} ฿</div>
      <div class="card-label" style="font-weight:700; margin-top:6px; color:#2c3e50">ประมาณการศักยภาพรวมสูงสุด</div>
      <div class="card-sub" style="font-size:12px; color:var(--muted); margin-top:6px; line-height: 1.5">
        เป้าหมายรายได้รวมสูงสุดของพื้นที่หากไม่มีผลผลิตตกเกรด<br>
        (คำนวณจาก รายได้จริง + มูลค่าส่วนต่างสูญเสียโอกาส)
      </div>
    </div>
  `;

  // Render Table
  el('econTable').innerHTML = `
    <thead>
      <tr>
        <th style="font-weight:bold; color:#2c3e50">จังหวัด</th>
        <th style="font-weight:bold; text-align:right; color:#2c3e50">พื้นที่คำนวณ (ไร่)</th>
        <th style="font-weight:bold; text-align:right; color:#2c3e50">ผลผลิตประมาณการ (ลูก)</th>
        <th style="font-weight:bold; text-align:right; color:#2c3e50">ประมาณรายได้จริง (฿)</th>
        <th style="font-weight:bold; text-align:right; color:#2c3e50">ประมาณสูญเสียโอกาส (฿)</th>
        <th style="font-weight:bold; text-align:right; color:#2c3e50">ศักยภาพรวม (฿)</th>
        <th style="font-weight:bold; text-align:center; color:#2c3e50">สัดส่วนสูญเสีย</th>
      </tr>
    </thead>
    <tbody>
      ${provData.map(d => `
        <tr>
          <td><strong>${d.label}</strong></td>
          <td style="text-align:right; font-weight:500">${d.area.toLocaleString()} ไร่</td>
          <td style="text-align:right; font-weight:500">${d.totalN.toLocaleString()} ลูก</td>
          <td style="text-align:right; color:var(--primary); font-weight:700">${Math.round(d.realized).toLocaleString()} ฿</td>
          <td style="text-align:right; color:var(--red); font-weight:700">${Math.round(d.lost).toLocaleString()} ฿</td>
          <td style="text-align:right; color:var(--blue); font-weight:700">${Math.round(d.potential).toLocaleString()} ฿</td>
          <td style="text-align:center">
            <span class="${d.lossRate > 15 ? 'badge-warn' : 'badge-success'}" style="padding:4px 10px; border-radius:12px; font-size:11px; font-weight:bold">
              ${d.lossRate.toFixed(1)}%
            </span>
          </td>
        </tr>
      `).join('')}
      <tr style="border-top: 2px solid var(--primary); font-weight: bold; background: rgba(226, 237, 231, 0.4)">
        <td>รวมทุกพื้นที่</td>
        <td style="text-align:right">${provData.reduce((sum, d) => sum + d.area, 0).toLocaleString()} ไร่</td>
        <td style="text-align:right">${(grandPremium + grandBelow + grandDomestic + grandDamaged).toLocaleString()}</td>
        <td style="text-align:right; color:var(--primary)">${Math.round(grandRealized).toLocaleString()} ฿</td>
        <td style="text-align:right; color:var(--red)">${Math.round(grandLost).toLocaleString()} ฿</td>
        <td style="text-align:right; color:var(--blue)">${Math.round(grandPotential).toLocaleString()} ฿</td>
        <td style="text-align:center">
          <span style="font-size:13px; font-weight:bold; color:${grandLossRate > 15 ? 'var(--red)' : 'var(--primary)'}">
            ${grandLossRate.toFixed(1)}%
          </span>
        </td>
      </tr>
    </tbody>
  `;

  // Render Visual Chart
  const maxPotential = Math.max(...provData.map(d => d.potential), 1);
  el('econVisual').innerHTML = `
    <div class="comp-bar-chart" style="display:flex; flex-direction:column; gap:20px; padding: 10px 0;">
      ${provData.map((d, idx) => {
    const realizedWidth = (d.realized / maxPotential) * 100;
    const lostWidth = (d.lost / maxPotential) * 100;
    return `
          <div class="comp-bar-row" style="display: grid; grid-template-columns: 120px 1fr 110px; align-items: center; gap: 16px;">
            <strong style="color:#2c3e50; font-size: 13px">${d.label}</strong>
            <div style="display:flex; flex-direction:column; gap:8px">
              <!-- Realized Income Bar -->
              <div style="display:flex; align-items:center; gap:12px">
                <span style="font-size:10px; color:var(--muted); width:70px; shrink:0; text-align:right">รายได้จริงประมาณ</span>
                <div style="flex:1; height:10px; background:#e2ede7; border-radius:6px; overflow:hidden">
                  <div style="height:100%; width:${realizedWidth}%; background:linear-gradient(90deg, #2ecc71, var(--primary)); border-radius:6px"></div>
                </div>
                <small style="font-size:11px; font-weight:700; width:90px; text-align:right; color:var(--primary)">${Math.round(d.realized).toLocaleString()} ฿</small>
              </div>
              <!-- Lost Opportunity Bar -->
              <div style="display:flex; align-items:center; gap:12px">
                <span style="font-size:10px; color:var(--muted); width:70px; shrink:0; text-align:right">สูญเสียโอกาสประมาณ</span>
                <div style="flex:1; height:10px; background:#fce8e6; border-radius:6px; overflow:hidden">
                  <div style="height:100%; width:${lostWidth}%; background:linear-gradient(90deg, #e74c3c, var(--red)); border-radius:6px"></div>
                </div>
                <small style="font-size:11px; font-weight:700; width:90px; text-align:right; color:var(--red)">${Math.round(d.lost).toLocaleString()} ฿</small>
              </div>
            </div>
            <div style="text-align:right; border-left: 1px solid #eee; padding-left: 12px;">
              <div style="font-size: 10px; color: var(--muted); font-weight: bold;">ศักยภาพรวมประมาณ</div>
              <div style="font-size: 12px; font-weight: 800; color: var(--blue); margin-top:2px;">${Math.round(d.potential).toLocaleString()} ฿</div>
            </div>
          </div>
        `;
  }).join('')}
    </div>
  `;
}

/* ============================================================
   DATA QC, AUDIT & ANOMALY DETECTION ENGINE (FRONTEND)
   ============================================================ */

function updateAuditBadge() {
  const allEntries = state.data?.entries || [];
  const flagged = scanAllAnomalies(allEntries);
  const badge = el('auditAnomalyBadge');
  if (badge) {
    if (flagged.length > 0) {
      badge.textContent = `🚩 ${flagged.length}`;
      badge.hidden = false;
    } else {
      badge.hidden = true;
    }
  }
}

function checkCurrentFormAnomalies() {
  const draft = {
    quality: Number(el('quality')?.value) || 0,
    below: Number(el('below')?.value) || 0,
    domestic: Number(el('domestic')?.value) || 0,
    damaged: Number(el('damaged')?.value) || 0,
    weight: el('weight')?.value.trim() !== '' ? Number(el('weight')?.value) : null,
    circum: el('circum')?.value.trim() !== '' ? Number(el('circum')?.value) : null,
    price_standard: el('price_standard')?.value.trim() !== '' ? Number(el('price_standard')?.value) : null,
    price_below: el('price_below')?.value.trim() !== '' ? Number(el('price_below')?.value) : null,
    price_domestic: el('price_domestic')?.value.trim() !== '' ? Number(el('price_domestic')?.value) : null,
    price_damaged: el('price_damaged')?.value.trim() !== '' ? Number(el('price_damaged')?.value) : null,
  };

  // Clear previous field highlight classes
  ['quality', 'below', 'domestic', 'damaged', 'weight', 'circum', 'price_standard', 'price_below', 'price_domestic', 'price_damaged'].forEach((id) => {
    el(id)?.classList.remove('input-anomaly-warn', 'input-anomaly-error');
  });

  const anomalies = detectEntryAnomalies(draft);
  const banner = el('entryAnomalyBanner');
  if (!banner) return;

  if (anomalies.length === 0) {
    banner.hidden = true;
    banner.innerHTML = '';
    return;
  }

  const hasSevere = anomalies.some((a) => a.level === 'error');
  banner.className = `anomaly-banner ${hasSevere ? 'severe' : ''}`;
  banner.hidden = false;

  anomalies.forEach((a) => {
    const inputEl = el(a.field);
    if (inputEl) {
      inputEl.classList.add(a.level === 'error' ? 'input-anomaly-error' : 'input-anomaly-warn');
    }
  });

  banner.innerHTML = `
    <div class="anomaly-banner-head">
      <span>${hasSevere ? '🚨' : '⚠️'}</span>
      <span>ตรวจพบค่าที่อาจไม่สมเหตุสมผล หรือมีเลข 0 เกิน (${anomalies.length} รายการ):</span>
    </div>
    <ul class="anomaly-banner-list">
      ${anomalies.map((a) => `
        <li>
          <strong>${a.label}:</strong> <span style="font-weight:700; color: #dc2626;">${a.value} ${a.unit}</span>
          ${a.suggestion !== null ? `
            <button type="button" class="btn-quick-fix" data-field="${a.field}" data-val="${a.suggestion}">
              ⚡ แก้เป็น ${a.suggestion} ${a.unit} ทันที
            </button>
          ` : ''}
          <div style="font-size:12px; color:#4b5563; margin-top:2px;">${a.message}</div>
        </li>
      `).join('')}
    </ul>
  `;

  banner.querySelectorAll('.btn-quick-fix').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const field = btn.dataset.field;
      const val = btn.dataset.val;
      if (el(field)) {
        el(field).value = val;
        if (['quality', 'below', 'domestic', 'damaged'].includes(field)) {
          calcTotal();
        }
        checkCurrentFormAnomalies();
      }
    });
  });
}

function showAnomalyModal(anomalies) {
  const modal = el('anomalyConfirmModal');
  const listEl = el('modalAnomalyList');
  if (!modal || !listEl) return;
  listEl.innerHTML = `
    <ul style="margin:0; padding-left: 20px; display: flex; flex-direction: column; gap: 8px;">
      ${anomalies.map((a) => `
        <li style="font-size: 13px; color: #1f2937;">
          <strong>${a.label}:</strong> <span style="color: #dc2626; font-weight: bold;">${a.value} ${a.unit}</span>
          ${a.suggestion !== null ? `<div style="font-size: 12px; color: #0284c7; margin-top: 2px;">⚡ ค่าที่คาดว่าควรจะเป็น: <strong>${a.suggestion} ${a.unit}</strong></div>` : ''}
          <div style="font-size: 12px; color: #6b7280;">${a.message}</div>
        </li>
      `).join('')}
    </ul>
  `;
  modal.hidden = false;
}

function closeAnomalyModal() {
  const modal = el('anomalyConfirmModal');
  if (modal) modal.hidden = true;
  state.pendingSavePayload = null;
}

async function confirmAnomalySave() {
  const payload = state.pendingSavePayload;
  closeAnomalyModal();
  if (payload) {
    await performSaveEntry(payload);
  }
}

function loadAuditTab() {
  if (!state.data) return;
  const entries = state.data.entries || [];
  const provinces = activeProvinces();
  const totalItemsExpected = provinces.length * 10 * 2 * 6;

  let completeCount = 0;
  let incompleteCount = 0;
  let recordedCount = 0;

  const flagged = scanAllAnomalies(entries);

  entries.forEach((e) => {
    const comp = getEntryCompleteness(e);
    if (comp.status === 'done') {
      completeCount++;
      recordedCount++;
    } else if (comp.status === 'incomplete') {
      incompleteCount++;
      recordedCount++;
    }
  });

  const missingCount = Math.max(0, totalItemsExpected - recordedCount);
  const recordedPct = totalItemsExpected > 0 ? Math.round((recordedCount / totalItemsExpected) * 100) : 0;

  if (el('auditKpiRecorded')) el('auditKpiRecorded').textContent = `${recordedCount}/${totalItemsExpected}`;
  if (el('auditKpiRecordedPct')) el('auditKpiRecordedPct').textContent = `${recordedPct}% ของเป้าหมายทั้งหมด`;
  if (el('auditKpiComplete')) el('auditKpiComplete').textContent = completeCount;
  if (el('auditKpiIncomplete')) el('auditKpiIncomplete').textContent = incompleteCount;
  if (el('auditKpiMissing')) el('auditKpiMissing').textContent = missingCount;
  if (el('auditKpiAnomalies')) el('auditKpiAnomalies').textContent = flagged.length;
  if (el('auditKpiAnomaliesSub')) {
    el('auditKpiAnomaliesSub').textContent = flagged.some((f) => f.hasExtraZero) ? '⚠️ พบจุดที่สงสัยว่าพิมพ์ 0 เกิน' : 'ตรวจพบค่าหลุดเกณฑ์';
  }

  renderSubmissionMatrix(entries);
  renderAnomalyScanner(flagged);
  loadAuditLogs();
}

function renderSubmissionMatrix(entries) {
  const tbody = el('auditMatrixBody');
  if (!tbody) return;

  const provinces = activeProvinces();
  if (provinces.length === 0) {
    tbody.innerHTML = '<tr><td colspan="11" style="text-align:center; padding: 20px;">ไม่มีข้อมูล</td></tr>';
    return;
  }

  const rowsHtml = provinces.map((p) => {
    const provEntries = entries.filter((e) => e.province_code === p.code);

    const roundCellsHtml = [1, 2, 3, 4, 5, 6].map((roundNum) => {
      const rEntries = provEntries.filter((e) => Number(e.round) === roundNum);
      let done = 0;
      let inc = 0;
      let totalItems = 20;
      let roundAnomalies = 0;

      rEntries.forEach((e) => {
        const comp = getEntryCompleteness(e);
        if (comp.status === 'done') done++;
        else if (comp.status === 'incomplete') inc++;
        const anom = detectEntryAnomalies(e);
        if (anom.length > 0) roundAnomalies += anom.length;
      });

      const filled = done + inc;
      let badgeHtml = '';
      if (done === totalItems) {
        badgeHtml = `<span class="badge-status badge-done" data-round="${roundNum}" data-prov="${p.code}" title="คลิกเพื่อเปิดรอบนี้: บันทึกครบถ้วนสมบูรณ์ 20/20">🟢 ครบ 100%<span class="badge-status-sub">20/20</span></span>`;
      } else if (filled > 0) {
        const pct = Math.round((filled / totalItems) * 100);
        badgeHtml = `<span class="badge-status badge-inc" data-round="${roundNum}" data-prov="${p.code}" title="คลิกเพื่อเปิดรอบนี้: บันทึกแล้ว ${filled}/20 (สมบูรณ์ ${done}, ค้าง ${inc})">🟠 ${pct}%<span class="badge-status-sub">${filled}/20</span></span>`;
      } else {
        badgeHtml = `<span class="badge-status badge-miss" data-round="${roundNum}" data-prov="${p.code}" title="คลิกเพื่อเปิดรอบนี้: ยังไม่ได้บันทึกข้อมูล">⚪ ยังไม่เริ่ม<span class="badge-status-sub">0/20</span></span>`;
      }

      if (roundAnomalies > 0) {
        badgeHtml += `<div style="font-size: 10px; color: #dc2626; font-weight: bold; margin-top: 2px;">🚩 มี ${roundAnomalies} จุดผิดปกติ</div>`;
      }

      return `<td>${badgeHtml}</td>`;
    }).join('');

    let provDone = 0;
    let provInc = 0;
    let provAnomCount = 0;
    let latestTimestamp = null;
    let latestSubmitter = null;

    provEntries.forEach((e) => {
      const comp = getEntryCompleteness(e);
      if (comp.status === 'done') provDone++;
      else if (comp.status === 'incomplete') provInc++;

      const anom = detectEntryAnomalies(e);
      if (anom.length > 0) provAnomCount += anom.length;

      if (e.recorded_at) {
        if (!latestTimestamp || e.recorded_at > latestTimestamp) {
          latestTimestamp = e.recorded_at;
          latestSubmitter = e.recorded_by_label || null;
        }
      }
    });

    const expectedTotal = 120;
    const totalFilled = provDone + provInc;
    const overallPct = Math.round((totalFilled / expectedTotal) * 100);

    const formattedDate = latestTimestamp
      ? formatDateTime(latestTimestamp)
      : '<span style="color:var(--muted)">ยังไม่มีข้อมูล</span>';

    const submitterTag = latestSubmitter
      ? `<span class="recorded-user-tag">${latestSubmitter}</span>`
      : latestTimestamp ? `<span class="recorded-user-tag">${p.label}</span>` : '-';

    const anomalyTag = provAnomCount > 0
      ? `<span class="flag-tag">🚩 พบ ${provAnomCount} จุด</span>`
      : `<span class="flag-clean-tag">✔️ ข้อมูลปกติ</span>`;

    return `
      <tr>
        <td><strong>${p.label}</strong></td>
        ${roundCellsHtml}
        <td>
          <div style="font-weight:700; font-size:12px; color: ${overallPct === 100 ? 'var(--primary)' : overallPct > 0 ? '#d97706' : 'var(--muted)'};">${overallPct}%</div>
          <div style="font-size:10px; color:var(--muted);">${totalFilled}/${expectedTotal} ทะลาย</div>
        </td>
        <td style="font-size:12px; color:var(--ink);">${formattedDate}</td>
        <td>${submitterTag}</td>
        <td>${anomalyTag}</td>
      </tr>
    `;
  }).join('');

  tbody.innerHTML = rowsHtml;

  tbody.querySelectorAll('.badge-status').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const roundNum = btn.dataset.round;
      const provCode = btn.dataset.prov;
      if (roundNum) el('round').value = roundNum;
      if (provCode && state.user.role === 'admin') el('province').value = provCode;
      showTab('entry');
      await loadEntry();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

function renderAnomalyScanner(flaggedList = null) {
  const entries = state.data?.entries || [];
  const flagged = flaggedList || scanAllAnomalies(entries);
  const container = el('anomalyListContainer');
  if (!container) return;

  const countAll = flagged.length;
  const countZero = flagged.filter((f) => f.hasExtraZero).length;
  const countSevere = flagged.filter((f) => f.hasSevere).length;

  if (el('countAllAnomalies')) el('countAllAnomalies').textContent = countAll;
  if (el('countZeroAnomalies')) el('countZeroAnomalies').textContent = countZero;
  if (el('countSevereAnomalies')) el('countSevereAnomalies').textContent = countSevere;

  let displayItems = flagged;
  if (state.anomalyFilter === 'extra_zero') {
    displayItems = flagged.filter((f) => f.hasExtraZero);
  } else if (state.anomalyFilter === 'severe') {
    displayItems = flagged.filter((f) => f.hasSevere);
  }

  if (displayItems.length === 0) {
    if (countAll === 0) {
      container.innerHTML = `
        <div class="anomaly-empty-state">
          <div style="font-size:36px; margin-bottom: 6px;">✅</div>
          <h4>ไม่พบข้อมูลผิดปกติในระบบ</h4>
          <p>ข้อมูลมะพร้าวน้ำหอมทุกจุด ทุกรอบ อยู่ในเกณฑ์มาตรฐานที่สมเหตุสมผล ไม่พบจุดที่สงสัยว่าพิมพ์ 0 เกิน</p>
        </div>
      `;
    } else {
      container.innerHTML = `
        <div class="anomaly-empty-state" style="background:#f9fafb; border-color:#e5e7eb; color:#4b5563;">
          <p>ไม่พบรายการในหมวดหมู่ตัวกรองนี้ (มีจุดตรวจพบในหมวดหมู่อื่น ${countAll} รายการ)</p>
        </div>
      `;
    }
    return;
  }

  container.innerHTML = displayItems.map((item) => {
    return `
      <div class="anomaly-item-card ${item.hasSevere ? 'severe' : ''}">
        <div class="anomaly-card-left">
          <div class="anomaly-location-bar">
            <span class="loc-pill">รอบที่ ${item.round}</span>
            <span class="loc-pill">${provinceLabel(item.province_code)}</span>
            <span class="loc-pill">แปลงที่ ${item.plot}</span>
            <span class="loc-pill">ทะลายที่ ${item.bunch}</span>
            ${item.hasExtraZero ? '<span class="zero-suspect-pill">⚡ สงสัยพิมพ์ 0 เกิน</span>' : ''}
            ${item.hasSevere ? '<span class="loc-pill" style="background:#fee2e2; color:#b91c1c;">🚨 ค่าสูงผิดปกติมาก</span>' : ''}
          </div>
          <div class="anomaly-message-box">
            ${item.anomalies.map((a) => `
              <div style="margin-bottom: 4px;">
                <strong>${a.label}:</strong> <span style="color:#dc2626; font-weight:700;">${a.value} ${a.unit}</span>
                ${a.suggestion !== null ? `<span style="color:#0284c7; font-weight:700; margin-left: 8px;">➔ แนะนำตรวจสอบ: ${a.suggestion} ${a.unit}</span>` : ''}
                <div style="font-size: 12px; color: #4b5563; margin-top: 1px;">${a.message}</div>
              </div>
            `).join('')}
          </div>
          <div class="anomaly-meta-line">
            ผู้บันทึก: <strong>${item.recorded_by_label || provinceLabel(item.province_code)}</strong> | 
            วันที่บันทึก: <strong>${item.recorded_at ? formatDateTime(item.recorded_at) : '-'}</strong>
          </div>
        </div>
        <button
          type="button"
          class="btn-anomaly-jump"
          data-round="${item.round}"
          data-prov="${item.province_code}"
          data-plot="${item.plot}"
          data-bunch="${item.bunch}"
        >
          ✏️ แก้ไขข้อมูลจุดนี้
        </button>
      </div>
    `;
  }).join('');

  container.querySelectorAll('.btn-anomaly-jump').forEach((btn) => {
    btn.addEventListener('click', async () => {
      el('round').value = btn.dataset.round;
      if (state.user.role === 'admin') el('province').value = btn.dataset.prov;
      el('plot').value = btn.dataset.plot;
      el('bunch').value = btn.dataset.bunch;
      showTab('entry');
      await loadEntry();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

async function loadAuditLogs() {
  const tbody = el('auditLogBody');
  if (!tbody) return;
  try {
    const provFilter = el('auditLogProvinceFilter')?.value || '';
    const params = new URLSearchParams({ limit: 50 });
    if (provFilter) params.set('province_code', provFilter);
    const res = await api(`/api/audit?${params}`);
    const logs = res.logs || [];

    if (logs.length === 0) {
      tbody.innerHTML = '<tr><td colspan="5" style="text-align:center; padding: 24px; color: var(--muted);">ยังไม่มีประวัติการบันทึก/แก้ไขข้อมูล</td></tr>';
      return;
    }

    tbody.innerHTML = logs.map((log) => {
      let actionBadge = '';
      if (log.action === 'create') {
        actionBadge = '<span class="loc-pill" style="background:#dcfce7; color:#166534;">สร้างใหม่</span>';
      } else if (log.action === 'update') {
        actionBadge = '<span class="loc-pill" style="background:#fef3c7; color:#92400e;">แก้ไข</span>';
      } else if (log.action === 'delete') {
        actionBadge = '<span class="loc-pill" style="background:#fee2e2; color:#991b1b;">ลบแปลง</span>';
      }

      let diffHtml = '';
      if (log.action === 'update' && log.before_json && log.after_json) {
        try {
          const before = JSON.parse(log.before_json);
          const after = JSON.parse(log.after_json);
          const changedFields = [];
          const labels = {
            quality: 'ผล 1.80+',
            below: 'ผล 1.40-1.79',
            domestic: 'ผล 1.20-1.39',
            damaged: 'ผล < 1.20',
            weight: 'น้ำหนัก (กก.)',
            circum: 'รอบวง (ซม.)',
            price_standard: 'ราคา 1.80+',
            price_below: 'ราคา 1.40-1.79',
            price_domestic: 'ราคา 1.20-1.39',
            price_damaged: 'ราคา < 1.20',
            notes: 'หมายเหตุ',
          };
          for (const [k, lbl] of Object.entries(labels)) {
            if (before[k] !== after[k]) {
              const bVal = before[k] ?? '-';
              const aVal = after[k] ?? '-';
              changedFields.push(`<span>${lbl}: <del style="color:#ef4444">${bVal}</del> ➔ <strong style="color:#15803d">${aVal}</strong></span>`);
            }
          }
          diffHtml = changedFields.length > 0 ? changedFields.join(', ') : 'อัปเดตข้อมูล';
        } catch {
          diffHtml = 'แก้ไขข้อมูล';
        }
      } else if (log.action === 'create' && log.after_json) {
        try {
          const after = JSON.parse(log.after_json);
          const total = (after.quality || 0) + (after.below || 0) + (after.domestic || 0) + (after.damaged || 0);
          diffHtml = `บันทึกข้อมูลครั้งแรก: รวม ${total} ผล, น้ำหนัก ${after.weight || '-'} กก., รอบวง ${after.circum || '-'} ซม.`;
        } catch {
          diffHtml = 'บันทึกข้อมูลครั้งแรก';
        }
      } else if (log.action === 'delete') {
        diffHtml = '<span style="color:#dc2626">ลบข้อมูลออกจากระบบ</span>';
      }

      const submitterName = log.user_province_label || provinceLabel(log.province_code);

      return `
        <tr>
          <td style="font-size:12px; white-space:nowrap;">${formatDateTime(log.changed_at)}</td>
          <td><strong>${submitterName}</strong></td>
          <td>${actionBadge}</td>
          <td style="font-size:12px;">รอบ ${log.round} แปลง ${log.plot} ทะลาย ${log.bunch}</td>
          <td style="font-size:12px; color:#374151;">${diffHtml}</td>
        </tr>
      `;
    }).join('');
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 20px; color: var(--red);">ไม่สามารถโหลดประวัติได้: ${err.message}</td></tr>`;
  }
}

function exportAuditData() {
  const entries = state.data?.entries || [];
  const flagged = scanAllAnomalies(entries);
  if (flagged.length === 0) {
    alert('ไม่พบรายการข้อมูลผิดปกติในระบบ ข้อมูลทุกจุดสมบูรณ์และอยู่ในเกณฑ์มาตรฐาน');
    return;
  }
  const headers = ['รอบ', 'จังหวัด', 'แปลง', 'ทะลาย', 'รายการที่ตรวจพบ', 'ค่าที่กรอก', 'หน่วย', 'ค่าที่แนะนำ (หาก 0 เกิน)', 'ผู้บันทึก', 'วันเวลาที่บันทึก', 'ข้อความแจ้งเตือน'];
  const rows = [];
  flagged.forEach((f) => {
    f.anomalies.forEach((a) => {
      rows.push([
        `รอบที่ ${f.round}`,
        provinceLabel(f.province_code),
        `แปลงที่ ${f.plot}`,
        `ทะลายที่ ${f.bunch}`,
        a.label,
        a.value,
        a.unit,
        a.suggestion !== null ? a.suggestion : '-',
        f.recorded_by_label || provinceLabel(f.province_code),
        f.recorded_at || '-',
        `"${a.message.replace(/"/g, '""')}"`,
      ]);
    });
  });
  const csvContent = '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `รายงานข้อมูลผิดปกติ_มะพร้าวน้ำหอม_${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function formatDateTime(str) {
  if (!str) return '-';
  try {
    const d = new Date(str.includes('T') ? str : str.replace(' ', 'T') + 'Z');
    if (isNaN(d.getTime())) return str;
    return d.toLocaleString('th-TH', {
      timeZone: 'Asia/Bangkok',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return str;
  }
}

// ==========================================
// 1. TOUCH-FRIENDLY STEPPER CONTROLS
// ==========================================
function initSteppers() {
  document.querySelectorAll('.step-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const targetId = btn.dataset.target;
      const delta = Number(btn.dataset.delta) || 0;
      const input = el(targetId);
      if (!input) return;
      const current = Number(input.value) || 0;
      const next = Math.max(0, current + delta);
      input.value = next;
      calcTotal();
      checkCurrentFormAnomalies();
      triggerAutoDraftSave();
    });
  });
}

// ==========================================
// 2. OFFLINE DRAFT RESILIENCE (LOCALSTORAGE)
// ==========================================
let draftSaveTimeout = null;

function draftKey() {
  const prov = provinceForRequest() || 'unknown';
  const r = el('round')?.value || '1';
  const p = el('plot')?.value || '1';
  const b = el('bunch')?.value || '1';
  return `coconut_draft_${prov}_${r}_${p}_${b}`;
}

function triggerAutoDraftSave() {
  clearTimeout(draftSaveTimeout);
  draftSaveTimeout = setTimeout(() => {
    if (!state.user) return;
    const current = {
      quality: el('quality')?.value || '0',
      below: el('below')?.value || '0',
      domestic: el('domestic')?.value || '0',
      damaged: el('damaged')?.value || '0',
      weight: el('weight')?.value || '',
      circum: el('circum')?.value || '',
      price_standard: el('price_standard')?.value || '',
      price_below: el('price_below')?.value || '',
      price_domestic: el('price_domestic')?.value || '',
      price_damaged: el('price_damaged')?.value || '',
      notes: el('notes')?.value || '',
      savedAt: Date.now(),
    };
    const hasData = Number(current.quality) > 0 || Number(current.below) > 0 ||
      Number(current.domestic) > 0 || Number(current.damaged) > 0 ||
      (current.weight && Number(current.weight) > 0) || current.notes.trim() !== '';
    if (hasData) {
      try {
        localStorage.setItem(draftKey(), JSON.stringify(current));
      } catch (e) { }
    }
  }, 400);
}

function checkOfflineDraft() {
  const notice = el('draftNotice');
  if (!notice) return;
  try {
    const raw = localStorage.getItem(draftKey());
    if (!raw) {
      notice.style.display = 'none';
      return;
    }
    const draft = JSON.parse(raw);
    const hasData = Number(draft.quality) > 0 || Number(draft.below) > 0 ||
      Number(draft.domestic) > 0 || Number(draft.damaged) > 0 ||
      (draft.weight && Number(draft.weight) > 0) || (draft.notes && draft.notes.trim() !== '');

    if (!hasData) {
      notice.style.display = 'none';
      return;
    }

    const timeAgo = formatTimeAgo(draft.savedAt);
    if (el('draftNoticeMeta')) {
      el('draftNoticeMeta').textContent = `บันทึกแบบร่างอัตโนมัติในเครื่องเมื่อ ${timeAgo}`;
    }
    notice.style.display = 'flex';
  } catch (e) {
    notice.style.display = 'none';
  }
}

function restoreDraft() {
  try {
    const raw = localStorage.getItem(draftKey());
    if (!raw) return;
    const draft = JSON.parse(raw);
    setEntry(draft);
    calcTotal();
    checkCurrentFormAnomalies();
    setStatus('entryStatus', 'กู้คืนข้อมูลแบบร่างจากเครื่องสำเร็จ ✅', 'success');
  } catch (e) { }
}

function discardDraft() {
  try {
    localStorage.removeItem(draftKey());
  } catch (e) { }
  if (el('draftNotice')) el('draftNotice').style.display = 'none';
  setStatus('entryStatus', 'ลบข้อมูลแบบร่างในเครื่องแล้ว', '');
}

function clearOfflineDraft() {
  try {
    localStorage.removeItem(draftKey());
  } catch (e) { }
  if (el('draftNotice')) el('draftNotice').style.display = 'none';
}

function formatTimeAgo(timestamp) {
  if (!timestamp) return 'เมื่อสักครู่';
  const sec = Math.floor((Date.now() - timestamp) / 1000);
  if (sec < 60) return 'เมื่อไม่กี่วินาทีที่แล้ว';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min} นาทีที่แล้ว`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr} ชั่วโมงที่แล้ว`;
  return `${Math.floor(hr / 24)} วันที่แล้ว`;
}

// ==========================================
// 3. PHOTO ATTACHMENT & LIGHTBOX (D1 STORAGE)
// ==========================================
async function loadPhotosForCurrentPoint() {
  if (!state.user) return;
  const gallery = el('photoGallery');
  const badge = el('photoCountBadge');
  if (!gallery) return;

  const params = new URLSearchParams({
    round: el('round').value,
    province_code: provinceForRequest(),
    plot: el('plot').value,
    bunch: el('bunch').value,
  });

  try {
    const res = await api(`/api/photo?${params}`);
    state.currentPhotos = res.photos || [];
    renderPhotoGallery();
  } catch (err) {
    console.error('Failed to load photos:', err);
  }
}

function renderPhotoGallery() {
  const gallery = el('photoGallery');
  const badge = el('photoCountBadge');
  if (!gallery) return;

  const photos = state.currentPhotos || [];
  if (badge) {
    badge.textContent = `${photos.length} รูป`;
    badge.style.display = photos.length > 0 ? 'inline-block' : 'none';
  }

  if (photos.length === 0) {
    gallery.innerHTML = '<div class="photo-empty-hint">ยังไม่มีภาพถ่ายแนบสำหรับจุดนี้ (กดปุ่มถ่ายภาพด้านบนเพื่อแนบรูป)</div>';
    return;
  }

  gallery.innerHTML = photos.map((p, idx) => `
    <div class="photo-thumb-card" data-idx="${idx}">
      <img src="${p.photo_data}" class="photo-thumb-img" alt="ภาพถ่ายที่ ${idx + 1}" loading="lazy">
      <button type="button" class="photo-thumb-del" data-id="${p.id}" title="ลบภาพ">✕</button>
    </div>
  `).join('');

  gallery.querySelectorAll('.photo-thumb-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.classList.contains('photo-thumb-del')) return;
      const idx = Number(card.dataset.idx);
      openPhotoLightbox(photos[idx]);
    });
  });

  gallery.querySelectorAll('.photo-thumb-del').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = btn.dataset.id;
      deletePhoto(id);
    });
  });
}

async function handlePhotoUpload(file) {
  if (!file) return;
  setStatus('entryStatus', 'กำลังบีบอัดภาพและจัดเก็บลง Cloudflare D1...', '');

  const reader = new FileReader();
  reader.onload = (event) => {
    const img = new Image();
    img.onload = async () => {
      const maxDim = 1000;
      let width = img.width;
      let height = img.height;
      if (width > maxDim || height > maxDim) {
        if (width > height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);

      // WebP client compression (~50-80 KB)
      const webpData = canvas.toDataURL('image/webp', 0.75);

      try {
        await api('/api/photo', {
          method: 'POST',
          body: {
            round: el('round').value,
            province_code: provinceForRequest(),
            plot: el('plot').value,
            bunch: el('bunch').value,
            photo_data: webpData,
            mime_type: 'image/webp',
            notes: `ภาพบันทึกเมื่อ ${new Date().toLocaleTimeString('th-TH')}`,
          },
        });
        setStatus('entryStatus', 'แนบภาพถ่ายลง Cloudflare D1 สำเร็จ 📷', 'success');
        if (el('photoFileInput')) el('photoFileInput').value = '';
        await loadPhotosForCurrentPoint();
      } catch (err) {
        setStatus('entryStatus', `อัปโหลดภาพไม่สำเร็จ: ${err.message}`, 'error-box');
      }
    };
    img.src = event.target.result;
  };
  reader.readAsDataURL(file);
}

function openPhotoLightbox(photo) {
  if (!photo) return;
  const modal = el('photoLightboxModal');
  const img = el('photoModalImg');
  const meta = el('photoModalMeta');
  const dl = el('btnDownloadPhoto');
  const del = el('btnDeletePhoto');
  if (!modal || !img) return;

  img.src = photo.photo_data;
  if (meta) {
    const sizeKb = photo.file_size_bytes ? `${Math.round(photo.file_size_bytes / 1024)} KB` : '';
    meta.innerHTML = `
      <span>รอบที่ ${photo.round} | ${provinceLabel(photo.province_code)} | แปลง ${photo.plot} | ทะลาย ${photo.bunch}</span>
      <span>${sizeKb} | ${formatDateTime(photo.created_at)}</span>
    `;
  }
  if (dl) dl.href = photo.photo_data;
  if (del) {
    del.onclick = () => deletePhoto(photo.id);
  }
  modal.hidden = false;
}

function closePhotoLightbox() {
  if (el('photoLightboxModal')) el('photoLightboxModal').hidden = true;
}

async function deletePhoto(photoId) {
  if (!confirm('ยืนยันลบภาพถ่ายนี้ออกจากระบบ Cloudflare D1 ใช่หรือไม่?')) return;
  try {
    await api(`/api/photo?id=${photoId}`, { method: 'DELETE' });
    closePhotoLightbox();
    await loadPhotosForCurrentPoint();
    setStatus('entryStatus', 'ลบภาพถ่ายแล้ว', 'success');
  } catch (err) {
    alert(`ลบภาพไม่สำเร็จ: ${err.message}`);
  }
}

// ==========================================
// 4. SELF-SERVICE PIN CHANGE
// ==========================================
function openChangePinModal() {
  el('changePinModal').hidden = false;
  el('currentPin').value = '';
  el('newPin').value = '';
  el('confirmNewPin').value = '';
  el('changePinStatus').innerHTML = '';
}

function closeChangePinModal() {
  el('changePinModal').hidden = true;
}

async function handleChangePin(e) {
  e.preventDefault();
  const currentPin = el('currentPin').value.trim();
  const newPin = el('newPin').value.trim();
  const confirmNewPin = el('confirmNewPin').value.trim();
  const statusEl = el('changePinStatus');

  if (newPin !== confirmNewPin) {
    statusEl.innerHTML = '<span style="color:#dc2626;">❌ PIN ใหม่และการยืนยันไม่ตรงกัน</span>';
    return;
  }
  if (!/^\d{4,12}$/.test(newPin)) {
    statusEl.innerHTML = '<span style="color:#dc2626;">❌ PIN ต้องเป็นตัวเลข 4 - 12 หลักเท่านั้น</span>';
    return;
  }

  statusEl.innerHTML = '<span style="color:#2563eb;">กำลังเปลี่ยน PIN...</span>';

  try {
    await api('/api/change-pin', {
      method: 'POST',
      body: {
        current_pin: currentPin,
        new_pin: newPin,
      },
    });
    statusEl.innerHTML = '<span style="color:#16a34a; font-weight:bold;">✅ เปลี่ยน PIN สำเร็จเรียบร้อยแล้ว</span>';
    setTimeout(() => {
      closeChangePinModal();
    }, 1500);
  } catch (err) {
    statusEl.innerHTML = `<span style="color:#dc2626;">❌ ${err.message}</span>`;
  }
}

// ==========================================
// 5. BATCH CSV IMPORT & ANOMALY PRE-CHECK
// ==========================================
function openBatchImportModal() {
  el('batchImportModal').hidden = false;
  el('importPreviewWrap').style.display = 'none';
  el('importStatusMsg').innerHTML = '';
  el('selectedCsvFilename').textContent = '';
  el('btnCommitBatchImport').disabled = true;
  state.pendingImportCsv = null;
}

function closeBatchImportModal() {
  el('batchImportModal').hidden = true;
  state.pendingImportCsv = null;
}

async function handleCsvFileSelect(file) {
  if (!file) return;
  el('selectedCsvFilename').textContent = `📄 ${file.name} (${Math.round(file.size / 1024)} KB)`;
  el('importStatusMsg').innerHTML = '<span style="color:#2563eb;">กำลังตรวจสอบไฟล์ CSV และตรวจจับข้อมูลผิดปกติ...</span>';

  const reader = new FileReader();
  reader.onload = async (e) => {
    const text = e.target.result;
    state.pendingImportCsv = text;
    try {
      const res = await api('/api/import', {
        method: 'POST',
        body: {
          action: 'preview',
          csv_data: text,
        },
      });

      renderImportPreview(res);
    } catch (err) {
      el('importStatusMsg').innerHTML = `<span style="color:#dc2626;">❌ ตรวจสอบไฟล์ไม่สำเร็จ: ${err.message}</span>`;
      el('importPreviewWrap').style.display = 'none';
      el('btnCommitBatchImport').disabled = true;
    }
  };
  reader.readAsText(file, 'utf-8');
}

function renderImportPreview(res) {
  const wrap = el('importPreviewWrap');
  const tbody = el('importPreviewTbody');
  const badges = el('importSummaryBadges');
  const btn = el('btnCommitBatchImport');
  if (!wrap || !tbody) return;

  badges.innerHTML = `
    <span class="badge-status-pill badge-complete">แถวที่พร้อมบันทึก: ${res.valid_count}</span>
    ${res.anomaly_count > 0 ? `<span class="badge-status-pill badge-incomplete" style="background:#fef3c7; color:#92400e;">พบค่าต้องสงสัย: ${res.anomaly_count}</span>` : ''}
    ${res.error_count > 0 ? `<span class="badge-status-pill badge-missing" style="background:#fee2e2; color:#b91c1c;">แถวที่มีข้อผิดพลาด: ${res.error_count}</span>` : ''}
  `;

  tbody.innerHTML = (res.rows || []).slice(0, 50).map((r) => {
    const total = (r.quality || 0) + (r.below || 0) + (r.domestic || 0) + (r.damaged || 0);
    let statusHtml = '<span style="color:#16a34a; font-weight:600;">✓ ถูกต้อง</span>';
    if (r.errors && r.errors.length > 0) {
      statusHtml = `<span style="color:#dc2626; font-size:11px;">✗ ${r.errors[0]}</span>`;
    } else if (r.anomalies && r.anomalies.length > 0) {
      const a = r.anomalies[0];
      statusHtml = `<span style="color:#b45309; font-size:11px;">⚠️ ${a.label} (${a.value}): ${a.message}</span>`;
    }

    return `
      <tr style="${r.errors?.length ? 'background:#fff1f2;' : (r.anomalies?.length ? 'background:#fffbeb;' : '')}">
        <td>${r.rowIndex}</td>
        <td>${r.round || '-'}</td>
        <td>${provinceLabel(r.province_code)}</td>
        <td>${r.plot || '-'}</td>
        <td>${r.bunch || '-'}</td>
        <td>${total}</td>
        <td>${r.weight || '-'}</td>
        <td>${r.circum || '-'}</td>
        <td>${statusHtml}</td>
      </tr>
    `;
  }).join('');

  wrap.style.display = 'block';
  el('importStatusMsg').innerHTML = res.valid_count > 0
    ? `<span style="color:#16a34a;">พร้อมนำเข้าข้อมูลจำนวน <strong>${res.valid_count}</strong> แถว</span>`
    : '<span style="color:#dc2626;">ไม่มีข้อมูลแถวที่ถูกต้องสำหรับนำเข้า</span>';

  btn.disabled = res.valid_count === 0;
}

async function commitBatchImport() {
  if (!state.pendingImportCsv) return;
  const btn = el('btnCommitBatchImport');
  btn.disabled = true;
  btn.textContent = '⏳ กำลังบันทึกลงฐานข้อมูล...';
  el('importStatusMsg').innerHTML = '<span style="color:#2563eb;">กำลังบันทึกข้อมูลลงฐานข้อมูล Cloudflare D1...</span>';

  try {
    const res = await api('/api/import', {
      method: 'POST',
      body: {
        action: 'commit',
        csv_data: state.pendingImportCsv,
      },
    });

    el('importStatusMsg').innerHTML = `<span style="color:#16a34a; font-weight:bold;">🎉 นำเข้าข้อมูลสำเร็จเรียบร้อย! บันทึกแล้ว ${res.inserted_count} แถว</span>`;
    await loadDashboard();
    renderCompletion();
    setTimeout(() => {
      closeBatchImportModal();
      btn.textContent = '🚀 ยืนยันบันทึกข้อมูลลงฐานข้อมูล';
    }, 1800);
  } catch (err) {
    el('importStatusMsg').innerHTML = `<span style="color:#dc2626;">❌ นำเข้าไม่สำเร็จ: ${err.message}</span>`;
    btn.disabled = false;
    btn.textContent = '🚀 ยืนยันบันทึกข้อมูลลงฐานข้อมูล';
  }
}

// ==========================================
// 6. 21-DAY HARVEST & SURVEY CALENDAR
// ==========================================
function openHarvestCalendarModal() {
  el('harvestCalendarModal').hidden = false;
  if (!el('calStartDate').value) {
    const now = new Date();
    el('calStartDate').value = `${now.getFullYear()}-01-15`;
  }
  renderHarvestCycles();
}

function closeHarvestCalendarModal() {
  el('harvestCalendarModal').hidden = true;
}

function renderHarvestCycles() {
  const container = el('calendarCyclesContainer');
  const startInput = el('calStartDate');
  if (!container || !startInput) return;

  const startDate = new Date(startInput.value || '2026-01-15');
  const now = new Date();

  const surveyRoundMap = {
    2: 1,
    5: 2,
    8: 3,
    11: 4,
    14: 5,
    17: 6,
  };

  const cycles = [];
  for (let c = 1; c <= 18; c++) {
    const cycleDate = new Date(startDate.getTime() + (c - 1) * 21 * 86400000);
    const roundNumber = surveyRoundMap[c] || null;
    const isPast = cycleDate < now;
    const diffDays = Math.round((cycleDate - now) / 86400000);

    let statusText = '';
    if (diffDays < -10) statusText = 'เก็บเกี่ยวเสร็จสิ้นแล้ว';
    else if (diffDays >= -10 && diffDays <= 7) statusText = '🌴 กำลังอยู่ในช่วงตัด / พร้อมเก็บ';
    else statusText = `อีก ${diffDays} วัน`;

    cycles.push({
      cutNo: c,
      date: cycleDate,
      roundNumber,
      isPast,
      statusText,
    });
  }

  container.innerHTML = cycles.map((c) => {
    const dateFormatted = c.date.toLocaleDateString('th-TH', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

    const isRound = c.roundNumber !== null;
    return `
      <div class="cal-cycle-card ${isRound ? 'highlight-round' : ''} ${c.isPast ? 'cycle-past' : ''}">
        <div class="cal-cycle-head">
          <span class="cal-cycle-num">มีดที่ ${c.cutNo}</span>
          ${isRound
        ? `<span class="cal-cycle-badge cal-badge-round">🎯 รอบสำรวจที่ ${c.roundNumber}</span>`
        : '<span class="cal-cycle-badge cal-badge-harvest">รอบตัดปกติ 21 วัน</span>'
      }
        </div>
        <div class="cal-cycle-date">📅 ${dateFormatted}</div>
        <div class="cal-cycle-desc">
          <strong>สถานะ:</strong> ${c.statusText}<br>
          ${isRound ? '📌 <em>กำหนดการประเมินคุณภาพ 4 เกรดและชั่งน้ำหนัก</em>' : 'ดูแลการให้น้ำ ปุ๋ย และตรวจเช็คหนอนหัวดำ'}
        </div>
      </div>
    `;
  }).join('');
}

// ==========================================
// 7. EXECUTIVE PRINTABLE ONE-PAGE REPORT
// ==========================================
function openExecutivePrintReport() {
  if (!state.data) return;
  const modal = el('executivePrintModal');
  if (!modal) return;

  const entries = state.data.entries || [];
  const round = state.activeRound;

  el('reportPrintDate').textContent = `ข้อมูล ณ วันที่ ${new Date().toLocaleDateString('th-TH', { year: 'numeric', month: 'long', day: 'numeric' })} | รอบการประเมินที่ ${round}`;

  const roundEntries = entries.filter((e) => e.round === round);
  const activeSet = roundEntries.length > 0 ? roundEntries : entries;

  let totalQuality = 0;
  let totalBelow = 0;
  let totalDomestic = 0;
  let totalDamaged = 0;
  let sumWeight = 0;
  let countWeight = 0;
  let sumCircum = 0;
  let countCircum = 0;
  let sumPriceStd = 0, countPriceStd = 0;
  let sumPriceBelow = 0, countPriceBelow = 0;
  let sumPriceDom = 0, countPriceDom = 0;
  let sumPriceDam = 0, countPriceDam = 0;

  activeSet.forEach((e) => {
    totalQuality += e.quality || 0;
    totalBelow += e.below || 0;
    totalDomestic += e.domestic || 0;
    totalDamaged += e.damaged || 0;
    if (e.weight > 0) { sumWeight += e.weight; countWeight++; }
    if (e.circum > 0) { sumCircum += e.circum; countCircum++; }
    if (e.price_standard > 0) { sumPriceStd += e.price_standard; countPriceStd++; }
    if (e.price_below > 0) { sumPriceBelow += e.price_below; countPriceBelow++; }
    if (e.price_domestic > 0) { sumPriceDom += e.price_domestic; countPriceDom++; }
    if (e.price_damaged > 0) { sumPriceDam += e.price_damaged; countPriceDam++; }
  });

  const grandTotal = totalQuality + totalBelow + totalDomestic + totalDamaged;
  const avgBunch = activeSet.length > 0 ? (grandTotal / activeSet.length).toFixed(1) : '0';
  const jumboPct = grandTotal > 0 ? ((totalQuality / grandTotal) * 100).toFixed(1) : '0';

  el('reportKpiRow').innerHTML = `
    <div class="report-kpi-item">
      <span class="label">จำนวนแปลงที่ประเมิน</span>
      <span class="val">${activeSet.length} ทะลาย</span>
    </div>
    <div class="report-kpi-item">
      <span class="label">ผลผลิตรวมทั้งหมด</span>
      <span class="val">${grandTotal.toLocaleString()} ลูก</span>
    </div>
    <div class="report-kpi-item">
      <span class="label">ผลผลิตเฉลี่ยต่อทะลาย</span>
      <span class="val">${avgBunch} ลูก</span>
    </div>
    <div class="report-kpi-item">
      <span class="label">สัดส่วนเกรดจัมโบ้ (1.80+)</span>
      <span class="val">${jumboPct}%</span>
    </div>
  `;

  const grades = [
    { name: 'จัมโบ้ (1.80 ขึ้นไป)', def: 'ส่งออกต่างประเทศ คุณภาพพรีเมียม', count: totalQuality, avgPrice: countPriceStd ? (sumPriceStd / countPriceStd).toFixed(1) : '-' },
    { name: 'เกรดมาตรฐาน (1.40 - 1.79)', def: 'ส่งออกต่างประเทศ / โมเดิร์นเทรด', count: totalBelow, avgPrice: countPriceBelow ? (sumPriceBelow / countPriceBelow).toFixed(1) : '-' },
    { name: 'เกรดในประเทศ (1.20 - 1.39)', def: 'บริโภคสดและแปรรูปในประเทศ', count: totalDomestic, avgPrice: countPriceDom ? (sumPriceDom / countPriceDom).toFixed(1) : '-' },
    { name: 'ตกเกรด (ต่ำกว่า 1.20)', def: 'ผลเล็ก ไม่ได้มาตรฐาน / แปรรูปกะทิ', count: totalDamaged, avgPrice: countPriceDam ? (sumPriceDam / countPriceDam).toFixed(1) : '-' },
  ];

  el('reportGradeTbody').innerHTML = grades.map((g) => {
    const pct = grandTotal > 0 ? ((g.count / grandTotal) * 100).toFixed(1) : '0';
    return `
      <tr>
        <td><strong>${g.name}</strong></td>
        <td>${g.def}</td>
        <td class="text-right">${g.count.toLocaleString()}</td>
        <td class="text-right">${pct}%</td>
        <td class="text-right">${g.avgPrice}</td>
      </tr>
    `;
  }).join('') + `
    <tr style="background:#f8fafc; font-weight:bold;">
      <td colspan="2">รวมทั้งหมด</td>
      <td class="text-right">${grandTotal.toLocaleString()}</td>
      <td class="text-right">100.0%</td>
      <td class="text-right">-</td>
    </tr>
  `;

  const provRows = PROVINCES.map((prov) => {
    const provEntries = activeSet.filter((e) => e.province_code === prov.code);
    let pQ = 0, pTot = 0, pW = 0, pWCount = 0, pC = 0, pCCount = 0;
    provEntries.forEach((e) => {
      pQ += e.quality || 0;
      pTot += (e.quality || 0) + (e.below || 0) + (e.domestic || 0) + (e.damaged || 0);
      if (e.weight > 0) { pW += e.weight; pWCount++; }
      if (e.circum > 0) { pC += e.circum; pCCount++; }
    });
    const pAvgB = provEntries.length > 0 ? (pTot / provEntries.length).toFixed(1) : '-';
    const pJPct = pTot > 0 ? ((pQ / pTot) * 100).toFixed(1) + '%' : '-';
    const pAvgW = pWCount > 0 ? (pW / pWCount).toFixed(2) : '-';
    const pAvgC = pCCount > 0 ? (pC / pCCount).toFixed(1) : '-';
    const status = provEntries.length >= 20 ? 'ครบถ้วน (10 แปลง)' : `บันทึกแล้ว ${provEntries.length}/20 ทะลาย`;

    return `
      <tr>
        <td><strong>${prov.label}</strong></td>
        <td class="text-right">${provEntries.length} ทะลาย</td>
        <td class="text-right">${pTot.toLocaleString()}</td>
        <td class="text-right">${pAvgB}</td>
        <td class="text-right">${pJPct}</td>
        <td class="text-right">${pAvgW}</td>
        <td class="text-right">${pAvgC}</td>
        <td class="text-center">${status}</td>
      </tr>
    `;
  }).join('');

  el('reportProvinceTbody').innerHTML = provRows;

  const flagged = scanAllAnomalies(activeSet);
  if (flagged.length === 0) {
    el('reportAuditSealText').innerHTML = '✅ ข้อมูลผ่านเกณฑ์การตรวจสอบคุณภาพสมบูรณ์ 100% ไม่พบค่าหลุดเกณฑ์หรือเลข 0 เกิน';
  } else {
    el('reportAuditSealText').innerHTML = `⚠️ พบข้อสังเกตข้อมูลจำนวน ${flagged.length} จุด (ผ่านการบันทึกยืนยันโดยเจ้าหน้าที่ผู้มีอำนาจ)`;
  }

  modal.hidden = false;
}

function closeExecutivePrintReport() {
  if (el('executivePrintModal')) el('executivePrintModal').hidden = true;
}

// ============================================================================
// COCONUT KNOWLEDGE HUB & 3D ATLAS CONTROLLER
// ============================================================================

function switchKnowledgeSubtab(subtab) {
  state.activeKnowledgeSubtab = subtab;
  el('btnSubnav3D')?.classList.toggle('active', subtab === '3d');
  el('btnSubnavArticles')?.classList.toggle('active', subtab === 'articles');
  el('btnSubnav9Stages')?.classList.toggle('active', subtab === 'stages');

  if (el('subtabContent3D')) el('subtabContent3D').hidden = subtab !== '3d';
  if (el('subtabContentArticles')) el('subtabContentArticles').hidden = subtab !== 'articles';
  if (el('subtabContentStages')) el('subtabContentStages').hidden = subtab !== 'stages';

  if (subtab === 'articles' && !state.knowledgeCatalog) {
    loadKnowledgeTab();
  }
}

async function loadKnowledgeTab() {
  if (!state.knowledgeCatalog) {
    try {
      const res = await fetch('/data/coconut-knowledge/catalog.json');
      if (res.ok) {
        state.knowledgeCatalog = await res.json();
      }
    } catch (e) {
      console.warn('Failed to load knowledge catalog:', e);
    }
  }
  renderKnowledgeTopics(el('knowledgeSearchInput')?.value || '');
}

function renderKnowledgeTopics(searchQuery = '') {
  const container = el('knowledgeTopicGrid');
  if (!container) return;

  const catalog = state.knowledgeCatalog || [];
  const q = searchQuery.trim().toLowerCase();

  const filtered = catalog.filter((item) => {
    if (!q) return true;
    return (
      (item.title && item.title.toLowerCase().includes(q)) ||
      (item.subtitle && item.subtitle.toLowerCase().includes(q)) ||
      (item.category && item.category.toLowerCase().includes(q)) ||
      (item.number && item.number.includes(q))
    );
  });

  if (filtered.length === 0) {
    container.innerHTML = `
      <div style="grid-column: 1 / -1; text-align: center; padding: 40px; color: var(--muted);">
        ไม่พบบทความที่ตรงกับคำค้นหา "${searchQuery}"
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map((item) => `
    <div class="coconut-topic-card" data-slug="${item.slug}">
      <div class="topic-card-head">
        <div class="topic-card-icon">${item.icon || '🌴'}</div>
        <div class="topic-card-meta">
          <span class="topic-card-number">หัวข้อ ${item.number}</span>
          <span class="topic-card-readtime">⏱️ ${item.readTime || '15 นาที'}</span>
        </div>
      </div>
      <h4>${item.title}</h4>
      <p>${item.subtitle || ''}</p>
      <div class="topic-card-footer">
        <span class="topic-badge-cat">${item.category || 'ความรู้'}</span>
        <span class="topic-btn-read">อ่านบทความฉบับเต็ม ↗</span>
      </div>
    </div>
  `).join('');

  container.querySelectorAll('.coconut-topic-card').forEach((card) => {
    card.addEventListener('click', () => {
      openKnowledgeArticle(card.dataset.slug);
    });
  });
}

async function openKnowledgeArticle(slug) {
  const item = (state.knowledgeCatalog || []).find((a) => a.slug === slug);
  if (!item) return;

  el('articleModalIcon').textContent = item.icon || '🌴';
  el('articleModalBadge').textContent = item.category || 'องค์ความรู้';
  el('articleModalReadTime').textContent = `⏱️ ${item.readTime || '15 นาที'}`;
  el('articleModalTitle').textContent = `${item.number} | ${item.title}`;
  el('articleModalContent').innerHTML = '<div style="text-align:center; padding:40px; color:var(--muted);">กำลังโหลดบทความวิชาการ...</div>';
  el('knowledgeArticleModal').hidden = false;

  try {
    const res = await fetch(`/data/coconut-knowledge/articles/${item.file}`);
    if (!res.ok) throw new Error('ไม่พบบทความ');
    const md = await res.text();
    el('articleModalContent').innerHTML = renderMarkdown(md);
  } catch (err) {
    el('articleModalContent').innerHTML = `<div style="color:var(--red); padding:20px;">เกิดข้อผิดพลาดในการโหลดบทความ: ${err.message}</div>`;
  }
}

function closeKnowledgeArticle() {
  if (el('knowledgeArticleModal')) el('knowledgeArticleModal').hidden = true;
}

function reload3DAtlas() {
  const iframe = el('coconutAtlasIframe');
  if (iframe) {
    const currentSrc = iframe.src.split('?')[0];
    iframe.src = currentSrc + '?t=' + Date.now();
  }
}

function openQuick3DModal() {
  const modal = el('quick3DModal');
  const iframe = el('quick3DIframe');
  if (modal && iframe) {
    if (!iframe.src || iframe.src.endsWith('/about:blank') || !iframe.src.includes('/coconut-3d/index.html')) {
      iframe.src = '/coconut-3d/index.html';
    }
    modal.hidden = false;
  }
}

function closeQuick3DModal() {
  const modal = el('quick3DModal');
  if (modal) modal.hidden = true;
}




// ==========================================
// System Audit Log (Hidden for Central DOAE & Admin)
// ==========================================
let systemLogsCache = [];

async function openSystemLogsModal() {
  const modal = el('systemLogsModal');
  if (modal) modal.hidden = false;
  await loadSystemLogs();
}

function closeSystemLogsModal() {
  const modal = el('systemLogsModal');
  if (modal) modal.hidden = true;
}

async function loadSystemLogs() {
  const tbody = el('systemLogsTbody');
  if (!tbody) return;
  tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:24px; color:var(--muted);">กำลังโหลดข้อมูลประวัติระบบ...</td></tr>';
  try {
    const action = el('logActionFilter')?.value || 'all';
    const targetType = el('logTypeFilter')?.value || 'all';
    const search = el('logSearchInput')?.value?.trim() || '';

    const params = new URLSearchParams({ limit: '100' });
    if (action !== 'all') params.set('action', action);
    if (targetType !== 'all') params.set('target_type', targetType);
    if (search) params.set('search', search);

    const data = await api(`/api/logs?${params}`);
    systemLogsCache = data.logs || [];
    if (el('logTotalCount')) el('logTotalCount').textContent = `${data.total || systemLogsCache.length} รายการ`;
    renderSystemLogs(systemLogsCache);
  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding:20px; color:#ef4444;">โหลดข้อมูลไม่สำเร็จ: ${err.message}</td></tr>`;
  }
}

function renderSystemLogs(logs) {
  const tbody = el('systemLogsTbody');
  if (!tbody) return;
  if (!logs || logs.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; padding:32px; color:var(--muted);">ไม่พบประวัติการแก้ไขตามเงื่อนไขที่เลือก</td></tr>';
    return;
  }
  tbody.innerHTML = logs.map((log) => {
    let actionBadge = '';
    if (log.action === 'create') actionBadge = '<span style="background:#dcfce7; color:#15803d; padding:2px 8px; border-radius:12px; font-weight:700;">➕ เพิ่ม</span>';
    else if (log.action === 'update') actionBadge = '<span style="background:#e0f2fe; color:#0369a1; padding:2px 8px; border-radius:12px; font-weight:700;">✏️ แก้ไข</span>';
    else if (log.action === 'delete') actionBadge = '<span style="background:#fee2e2; color:#b91c1c; padding:2px 8px; border-radius:12px; font-weight:700;">🗑️ ลบ</span>';
    else actionBadge = `<span style="background:#f1f5f9; color:#475569; padding:2px 8px; border-radius:12px;">${log.action}</span>`;

    const areaText = [log.province_label || log.province_code, log.district_name ? `อ.${log.district_name}` : ''].filter(Boolean).join(' / ') || '-';
    const roleName = ROLE_LABELS[log.user_role] || log.user_role || '';
    const hasDiff = Boolean(log.before_json || log.after_json);

    return `
      <tr style="border-bottom:1px solid #e2e8f0;">
        <td style="white-space:nowrap; color:var(--muted); font-size:11px;">${log.created_at || '-'}</td>
        <td>
          <strong style="color:var(--text);">${log.username}</strong>
          <div style="font-size:11px; color:var(--muted);">${log.user_label || ''} <span style="font-size:10px; background:#f1f5f9; padding:1px 4px; border-radius:3px;">${roleName}</span></div>
        </td>
        <td>${areaText}</td>
        <td>${actionBadge}</td>
        <td><strong>${log.target_label || log.target_type || '-'}</strong></td>
        <td>${log.summary || '-'}</td>
        <td style="text-align:center;">
          ${hasDiff ? `<button type="button" class="button ghost small" style="font-size:11px; padding:2px 8px;" onclick="window.viewLogDiff(${log.id})">👁️ ตรวจดู</button>` : '-'}
        </td>
      </tr>
    `;
  }).join('');
}

window.viewLogDiff = (logId) => {
  const log = systemLogsCache.find((l) => l.id === logId);
  if (!log) return;

  const modal = el('logDiffModal');
  const title = el('logDiffTitle');
  const content = el('logDiffContent');
  if (!modal || !content) return;

  title.textContent = `รายละเอียดการแก้ไข: ${log.target_label || log.target_type} โดย ${log.username} (${log.created_at})`;

  let before = null;
  let after = null;
  try { if (log.before_json) before = JSON.parse(log.before_json); } catch { }
  try { if (log.after_json) after = JSON.parse(log.after_json); } catch { }

  const allKeys = Array.from(new Set([...Object.keys(before || {}), ...Object.keys(after || {})]))
    .filter((k) => !['created_at', 'updated_at', 'id'].includes(k));

  let diffRows = '';
  allKeys.forEach((key) => {
    const valBefore = before ? before[key] : '-';
    const valAfter = after ? after[key] : '-';
    const isChanged = String(valBefore) !== String(valAfter);

    diffRows += `
      <tr style="background:${isChanged ? '#fef3c7' : 'transparent'};">
        <td style="padding:6px 10px; font-weight:600; border-bottom:1px solid #e2e8f0;">${key}</td>
        <td style="padding:6px 10px; color:${isChanged ? '#b91c1c' : 'inherit'}; border-bottom:1px solid #e2e8f0;">${valBefore ?? '-'}</td>
        <td style="padding:6px 10px; color:${isChanged ? '#15803d' : 'inherit'}; font-weight:${isChanged ? '700' : 'normal'}; border-bottom:1px solid #e2e8f0;">${valAfter ?? '-'}</td>
      </tr>
    `;
  });

  content.innerHTML = `
    <div style="margin-bottom:10px; font-size:13px; color:#475569;">
      <strong>สรุป:</strong> ${log.summary || '-'}
    </div>
    <table style="width:100%; border-collapse:collapse; font-size:12px;">
      <thead>
        <tr style="background:#f8fafc; border-bottom:2px solid #cbd5e1; text-align:left;">
          <th style="padding:6px 10px;">หัวข้อ / ฟิลด์</th>
          <th style="padding:6px 10px; color:#b91c1c;">ค่าเดิม (Before)</th>
          <th style="padding:6px 10px; color:#15803d;">ค่าใหม่ (After)</th>
        </tr>
      </thead>
      <tbody>
        ${diffRows || '<tr><td colspan="3" style="text-align:center; padding:12px;">ไม่มีข้อมูลเปรียบเทียบ</td></tr>'}
      </tbody>
    </table>
  `;

  modal.hidden = false;
};
