
export function canUserEditPlot(user, plot) {
  if (!user || !plot) return false;
  const role = user.role;
  if (['admin', 'central', 'region'].includes(role) || user.username === 'admin' || user.username === 'doae_hq' || user.username === 'doae') {
    return true;
  }
  if (role === 'province') {
    return user.province_code === plot.province_code;
  }
  if (role === 'district') {
    if (user.province_code !== plot.province_code) return false;
    const uDist = (user.district_name || '').replace(/^(อำเภอ|อ\.)\s*/, '').trim().toLowerCase();
    let pDist = (plot.district || '').replace(/^(อำเภอ|อ\.)\s*/, '').trim().toLowerCase();
    if (!pDist && plot.address) {
      pDist = plot.address.toLowerCase();
    }
    return uDist === pDist || (uDist && pDist.includes(uDist)) || (pDist && uDist.includes(pDist));
  }
  return false;
}
// Challenge Mode Controller - ระบบข้อมูลการผลิตและคาดการณ์ผลผลิต (4 แบบ)

import { initPlotMap, updatePlotMap, refreshPlotMap } from './plot-map.js';

const CHAL_PROVINCES = [
  { code: 'ratchaburi', label: 'ราชบุรี' },
  { code: 'nakhon_pathom', label: 'นครปฐม' },
  { code: 'samut_sakhon', label: 'สมุทรสาคร' },
  { code: 'samut_songkhram', label: 'สมุทรสงคราม' },
];

export const DISTRICTS_BY_PROVINCE = {
  ratchaburi: [
    'เมืองราชบุรี', 'จอมบึง', 'สวนผึ้ง', 'ดำเนินสะดวก', 'บ้านโป่ง',
    'บางแพ', 'โพธาราม', 'ปากท่อ', 'วัดเพลง', 'บ้านคา'
  ],
  nakhon_pathom: [
    'เมืองนครปฐม', 'กำแพงแสน', 'นครชัยศรี', 'ดอนตูม', 'บางเลน', 'สามพราน', 'พุทธมณฑล'
  ],
  samut_sakhon: [
    'เมืองสมุทรสาคร', 'กระทุ่มแบน', 'บ้านแพ้ว'
  ],
  samut_songkhram: [
    'เมืองสมุทรสงคราม', 'บางคนที', 'อัมพวา'
  ]
};

export function updatePlotDistrictOptions(provinceCode, selectedDistrict) {
  const select = cel('chalPlotDistrict');
  if (!select) return;
  const list = DISTRICTS_BY_PROVINCE[provinceCode] || [];
  select.innerHTML = list.map((d) => `<option value="${escapeHtml(d)}">${escapeHtml(d)}</option>`).join('');
  if (selectedDistrict && list.includes(selectedDistrict)) {
    select.value = selectedDistrict;
  }
}

const SAMPLE_POINTS = [
  { no: 1, label: 'จุดที่ 1' },
  { no: 2, label: 'จุดที่ 2' },
  { no: 3, label: 'จุดที่ 3' },
  { no: 4, label: 'จุดที่ 4' },
  { no: 5, label: 'จุดที่ 5' },
  { no: 6, label: 'จุดที่ 6' },
  { no: 7, label: 'จุดที่ 7' },
];

const SAMPLE_TREES = [
  { no: 1, pos: 'C', label: 'ต้นที่ 1', short: 'ต้น 1' },
  { no: 2, pos: 'L', label: 'ต้นที่ 2', short: 'ต้น 2' },
  { no: 3, pos: 'R', label: 'ต้นที่ 3', short: 'ต้น 3' },
  { no: 4, pos: 'F', label: 'ต้นที่ 4', short: 'ต้น 4' },
  { no: 5, pos: 'B', label: 'ต้นที่ 5', short: 'ต้น 5' },
];

const MONTH_NAMES = [
  'ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.',
  'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.',
];

// วันเริ่มต้นรอบปีการผลิต — 1 ม.ค. 2570 (ค.ศ. 2027) เป็นค่าตั้งต้นของรอบการบันทึกทุกหน้า
const DEFAULT_CYCLE_START = '2027-01-01';
const BE_OFFSET = 543; // แปลง ค.ศ. → พ.ศ.

const chalState = {
  user: null,
  activeTab: 'farmers',
  plots: [],
  selectedPlotId: null,
  selectedPointLabel: 'จุดที่ 1',
  selectedTreePos: 'C',
  selectedDistrict: null,
  forecastData: null,
  harvestData: null,
  macroData: null,
  filterProvince: 'all',
  forecastViewMode: 'matrix',
  forecastYear: 2570,
  cycleStartDate: DEFAULT_CYCLE_START,
  cycleInterval: 21,
  cycleAvgFruits: 12,
  board2dData: null,
  board2dFilterStatus: 'all',
  board2dFilterProv: 'all',
  board2dSearchQuery: '',
  board2dViewMode: 'matrix',
};

const cel = (id) => document.getElementById(id);

export function getProvinceLabel(code) {
  const p = CHAL_PROVINCES.find((x) => x.code === code);
  return p ? p.label : code;
}

export function initChallenge(user) {
  chalState.user = user;
  if (user.role !== 'admin') {
    chalState.filterProvince = user.province_code;
    chalState.board2dFilterProv = user.province_code;
  }
  bindChalEvents();
  initPlotMap(); // pre-warm the Form 1 plot map (vendored Leaflet)
  try {
    const savedChalTab = localStorage.getItem('coconut_chal_active_tab');
    if (savedChalTab) showChalTab(savedChalTab);
  } catch (e) {}
  loadAllChalData();
}

function bindChalEvents() {
  document.querySelectorAll('[data-chal-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      showChalTab(btn.dataset.chalTab);
    });
  });

  // Farmers Tab (แบบฟอร์มที่ 1)
  cel('chalPlotForm')?.addEventListener('submit', onSaveFarmerPlot);
  cel('chalBtnNewPlot')?.addEventListener('click', onOpenNewPlotModal);
  cel('chalBtnCancelPlot')?.addEventListener('click', onClosePlotModal);
  cel('btnAutoCopyPoint1')?.addEventListener('click', onAutoCopyPoint1);
  ['chalPlotProductiveArea', 'chalPlotTreesPerRai', 'chalPlotCostPerRai', 'chalPlotIncomePerRai'].forEach((id) => {
    cel(id)?.addEventListener('input', updatePlotCalcSummary);
  });
  cel('chalPlotProvince')?.addEventListener('change', (e) => {
    updatePlotDistrictOptions(e.target.value);
    const prov = CHAL_PROVINCES.find((p) => p.code === e.target.value);
    if (prov && cel('chalPlotProvinceName') && (!cel('chalPlotProvinceName').value || CHAL_PROVINCES.some((x) => x.label === cel('chalPlotProvinceName').value))) {
      cel('chalPlotProvinceName').value = prov.label;
    }
  });
  cel('chalProvFilter')?.addEventListener('change', (e) => {
    chalState.filterProvince = e.target.value;
    renderFarmersTable();
  });
  cel('chalBtnGoBoard2D')?.addEventListener('click', () => showChalTab('board2d'));

  // Forecast Tab
  cel('chalForecastPlotSelect')?.addEventListener('change', (e) => {
    chalState.selectedPlotId = Number(e.target.value);
    chalState.selectedDistrict = null;
    loadForecastMatrix();
  });
  cel('chalBtnSaveForecast')?.addEventListener('click', onSaveForecastMatrix);
  cel('chalBtnClearForecast')?.addEventListener('click', onClearForecastMatrix);
  cel('chalBtnAutoProject')?.addEventListener('click', () => window.chalAutoProject21Days());
  cel('chalBtnToggleMonthly2569')?.addEventListener('click', () => {
    const col = cel('chalBaselineMonthlyCollapse');
    if (col) col.style.display = col.style.display === 'none' ? 'block' : 'none';
  });
  cel('chalBtnApplyBaseline2569')?.addEventListener('click', () => window.chalApplyBaseline2569ToTimeline());
  cel('chalCycleStartDate')?.addEventListener('change', (e) => {
    chalState.cycleStartDate = e.target.value;
    if (chalState.forecastData) renderMatrixGrid(chalState.forecastData);
  });
  cel('chalCycleInterval')?.addEventListener('input', (e) => {
    chalState.cycleInterval = Number(e.target.value) || 21;
    if (chalState.forecastData) renderMatrixGrid(chalState.forecastData);
  });
  cel('btnChalForecastGoBoard')?.addEventListener('click', () => showChalTab('board2d'));

  // 2D Inspection Board Tab
  cel('chalBoardRefreshBtn')?.addEventListener('click', loadBoard2D);
  cel('chalBoardExportBtn')?.addEventListener('click', exportBoard2DCsv);
  cel('chalBoardProvFilter')?.addEventListener('change', (e) => {
    chalState.board2dFilterProv = e.target.value;
    renderBoard2D();
  });
  cel('chalBoardSearchInput')?.addEventListener('input', (e) => {
    chalState.board2dSearchQuery = e.target.value.trim().toLowerCase();
    renderBoard2D();
  });
  document.querySelectorAll('#chalBoardStatusPills .filter-pill').forEach((pill) => {
    pill.addEventListener('click', () => {
      document.querySelectorAll('#chalBoardStatusPills .filter-pill').forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      chalState.board2dFilterStatus = pill.dataset.boardStatus || 'all';
      renderBoard2D();
    });
  });
  cel('btnBoardViewMatrix')?.addEventListener('click', () => {
    chalState.board2dViewMode = 'matrix';
    cel('btnBoardViewMatrix')?.classList.add('active');
    cel('btnBoardViewCards')?.classList.remove('active');
    const mWrap = cel('chalBoardMatrixContainer');
    const cWrap = cel('chalBoardCardsContainer');
    if (mWrap) mWrap.hidden = false;
    if (cWrap) cWrap.hidden = true;
  });
  cel('btnBoardViewCards')?.addEventListener('click', () => {
    chalState.board2dViewMode = 'cards';
    cel('btnBoardViewCards')?.classList.add('active');
    cel('btnBoardViewMatrix')?.classList.remove('active');
    const mWrap = cel('chalBoardMatrixContainer');
    const cWrap = cel('chalBoardCardsContainer');
    if (mWrap) mWrap.hidden = true;
    if (cWrap) cWrap.hidden = false;
  });

  if (window.matchMedia('(max-width: 768px)').matches) cel('btnBoardViewCards').click();

  // Harvest Tab
  cel('chalHarvestForm')?.addEventListener('submit', onSaveHarvestCut);
  cel('chalCutRound')?.addEventListener('change', () => window.chalOnCutRoundChange?.());
  cel('chalHarvestPlotSelect')?.addEventListener('change', (e) => {
    updateHarvestPlotInfo();
    loadHarvestCuts(e.target.value);
  });
  cel('chalCutTotalYield')?.addEventListener('input', recalcHarvestYields);
  cel('chalCutTreesPerRai')?.addEventListener('input', (e) => {
    e.target.dataset.autoFilled = 'false';
    recalcHarvestYields();
  });
  cel('chalCutPrice')?.addEventListener('input', recalcHarvestYields);
  cel('chalCutYieldPerRai')?.addEventListener('input', (e) => {
    e.target.dataset.manual = 'true';
    const yRai = parseFloat(e.target.value);
    const density = parseFloat(cel('chalCutTreesPerRai')?.value);
    if (!isNaN(yRai) && !isNaN(density) && density > 0) {
      const yTree = Math.round((yRai / density) * 100) / 100;
      const yTreeInput = cel('chalCutYieldPerTree');
      if (yTreeInput && yTreeInput.dataset.manual !== 'true') {
        yTreeInput.value = yTree;
      }
    }
  });
  cel('chalCutYieldPerTree')?.addEventListener('input', (e) => {
    e.target.dataset.manual = 'true';
  });

  // แบบที่ 3 Density Calculator Helper
  cel('chalBtnToggleDensityCalc')?.addEventListener('click', () => {
    const box = cel('chalDensityCalcBox');
    if (box) box.style.display = box.style.display === 'none' ? 'block' : 'none';
  });
  cel('chalBtnCloseDensityCalc')?.addEventListener('click', () => {
    const box = cel('chalDensityCalcBox');
    if (box) box.style.display = 'none';
  });
  cel('chalBtnApplyTotalTreesCalc')?.addEventListener('click', onApplyTotalTreesCalc);
  cel('chalBtnApplySpacingCalc')?.addEventListener('click', onApplySpacingCalc);

  // Macro Tab
  cel('chalMacroProvSelect')?.addEventListener('change', (e) => {
    renderMacroStats(e.target.value);
  });
  cel('chalBenchmarkPlotSelect')?.addEventListener('change', renderBenchmarkComparison);

  // Import / Export
  cel('chalExcelFileInput')?.addEventListener('change', onExcelFileSelected);
  cel('plotSearch').addEventListener('input', renderFarmersTable);
  cel('macroSort').onchange = () => renderMacroStats(cel('chalMacroProvSelect').value);
  cel('comparePlot').onchange = compareYield;
  cel('compareYear').onchange = compareYield;
}

export function showChalTab(tab) {
  chalState.activeTab = tab;
  const menu = cel('headerChallengeTabs').querySelector('.page-menu');
  menu.selectedIndex =
    [...document.querySelectorAll('[data-chal-tab]')].findIndex(btn => btn.dataset.chalTab === tab);
  try { localStorage.setItem('coconut_chal_active_tab', tab); } catch (e) {}
  document.querySelectorAll('[data-chal-tab]').forEach((b) => {
    b.classList.toggle('active', b.dataset.chalTab === tab);
  });

  const tabs = ['farmers', 'forecast', 'harvest', 'board2d', 'macro', 'dashboard', 'io', 'knowledge'];
  tabs.forEach((t) => {
    const panel = cel(`chalTab_${t}`);
    if (panel) panel.hidden = t !== tab;
  });

  if (tab === 'farmers') {
    renderFarmersTable();
    // The panel was just un-hidden: recompute the map size (Leaflet can't
    // measure a hidden container) and fit bounds on first display.
    refreshPlotMap();
  }
  if (tab === 'forecast') loadForecastMatrix();
  if (tab === 'harvest') loadHarvestCuts();
  if (tab === 'board2d') loadBoard2D();
  if (tab === 'macro') renderMacroStats(cel('chalMacroProvSelect').value);
  if (tab === 'dashboard') renderChalDashboard();
}

async function loadAllChalData() {
  await Promise.all([
    loadPlots(),
    loadMacroData(),
  ]);
  if (chalState.plots.length > 0) {
    const myPlot = chalState.plots.find((p) => canUserEditPlot(chalState.user, p));
    if (myPlot) {
      chalState.selectedPlotId = myPlot.id;
    } else {
      const plot1 = chalState.plots.find((p) => p.id === 1);
      chalState.selectedPlotId = plot1 ? plot1.id : chalState.plots[0].id;
    }
  }
  populatePlotDropdowns();
  renderFarmersTable();
  if (chalState.activeTab === 'dashboard') renderChalDashboard();
  if (chalState.activeTab === 'forecast') {
    loadForecastMatrix();
  } else if (chalState.activeTab === 'harvest') {
    loadHarvestCuts();
  } else if (chalState.activeTab === 'board2d') {
    loadBoard2D();
  }
}

async function chalApi(url, options = {}) {
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  try {
    const sid = localStorage.getItem('coconut_session_id');
    if (sid) headers['x-session-id'] = sid;
  } catch (e) {}
  const res = await fetch(url, {
    ...options,
    headers,
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    if (!res.ok) {
      throw new Error(`เซิร์ฟเวอร์ขัดข้อง (${res.status} ${res.statusText})`);
    }
    throw new Error('รูปแบบข้อมูลตอบกลับไม่ถูกต้อง');
  }
  if (!res.ok) throw new Error(data.error || 'API Error');
  return data;
}

// ==========================================
// 1. แบบที่ 1: Farmer Plots (ข้อมูลทั่วไป)
// ==========================================

async function loadPlots() {
  try {
    const params = new URLSearchParams();
    if (chalState.user.role === 'admin' && chalState.filterProvince !== 'all') {
      params.set('province_code', chalState.filterProvince);
    }
    const data = await chalApi(`/api/challenge/farmers?${params}`);
    chalState.plots = data.plots || [];
    renderFarmerKpis();
  } catch (err) {
    console.error('Failed to load plots:', err);
  }
}

function renderFarmerKpis(plots = chalState.plots) {
  const totalPlots = plots.length;
  const totalArea = plots.reduce((acc, p) => acc + (p.total_area_rai || 0), 0);
  const productiveArea = plots.reduce((acc, p) => acc + (p.productive_area_rai || 0), 0);
  const avgTrees = totalPlots > 0 ? Math.round(plots.reduce((acc, p) => acc + (p.trees_per_rai || 0), 0) / totalPlots) : 0;
  const gapCount = plots.filter((p) => (p.production_standard || '').toUpperCase().includes('GAP')).length;
  const gapPercent = totalPlots > 0 ? Math.round((gapCount / totalPlots) * 100) : 0;
  const avgCost = totalPlots > 0 ? Math.round(plots.reduce((acc, p) => acc + (p.production_cost_per_rai || 0), 0) / totalPlots) : 0;
  const avgIncome = totalPlots > 0 ? Math.round(plots.reduce((acc, p) => acc + (p.avg_income_per_rai || 0), 0) / totalPlots) : 0;

  const kpiEl = cel('chalFarmerKpis');
  if (!kpiEl) return;

  kpiEl.innerHTML = `
    <div class="kpi-card">
      <div class="kpi-icon">📋</div>
      <div class="kpi-body">
        <span class="kpi-title">แปลงพยากรณ์ในระบบ</span>
        <strong class="kpi-val">${totalPlots} แปลง</strong>
      </div>
    </div>
    <div class="kpi-card">
      <div class="kpi-icon">🌴</div>
      <div class="kpi-body">
        <span class="kpi-title">พื้นที่ปลูก / ให้ผลรวม</span>
        <strong class="kpi-val">${totalArea.toLocaleString()} / ${productiveArea.toLocaleString()} <small>ไร่</small></strong>
      </div>
    </div>
    <div class="kpi-card">
      <div class="kpi-icon">🥥</div>
      <div class="kpi-body">
        <span class="kpi-title">ต้นเฉลี่ยต่อไร่</span>
        <strong class="kpi-val">${avgTrees} <small>ต้น/ไร่</small></strong>
      </div>
    </div>
    <div class="kpi-card">
      <div class="kpi-icon">🏅</div>
      <div class="kpi-body">
        <span class="kpi-title">มาตรฐาน GAP / GI</span>
        <strong class="kpi-val">${gapPercent}% <small>(${gapCount}/${totalPlots})</small></strong>
      </div>
    </div>
    <div class="kpi-card">
      <div class="kpi-icon">💰</div>
      <div class="kpi-body">
        <span class="kpi-title">ต้นทุนเฉลี่ย (ข้อ 7)</span>
        <strong class="kpi-val" style="color:#c2410c;">${avgCost.toLocaleString()} <small>บ./ไร่</small></strong>
      </div>
    </div>
    <div class="kpi-card highlight">
      <div class="kpi-icon">📈</div>
      <div class="kpi-body">
        <span class="kpi-title">รายได้เฉลี่ย (ข้อ 8)</span>
        <strong class="kpi-val" style="color:#15803d;">${avgIncome.toLocaleString()} <small>บ./ไร่</small></strong>
      </div>
    </div>
  `;
}

function labelPlotCards(body) {
  const headers = body.closest('table').tHead.rows[0].cells;
  for (const row of body.rows) {
    for (const cell of row.cells) cell.dataset.label = headers[cell.cellIndex].textContent;
  }
}

function renderFarmersTable() {
  const tableBody = cel('chalFarmersTableBody');
  if (!tableBody) return;

  const query = cel('plotSearch').value.trim().toLowerCase();
  const filtered = chalState.plots.filter(p =>
    (chalState.filterProvince === 'all' || p.province_code === chalState.filterProvince) &&
    [p.full_name, p.first_name, p.last_name, p.plot_label].join(' ').toLowerCase().includes(query));
  renderFarmerKpis(filtered);

  // Keep the Form 1 plot map in sync with the table (province filter, CRUD)
  updatePlotMap(filtered, getProvinceLabel);

  if (filtered.length === 0) {
    tableBody.innerHTML = `<tr><td colspan="10" class="text-center py-4 text-muted">ไม่พบแปลง ลองเปลี่ยนจังหวัดหรือคำค้น</td></tr>`;
    return;
  }

  tableBody.innerHTML = filtered.map((p, idx) => {
    const provObj = CHAL_PROVINCES.find((pr) => pr.code === p.province_code);
    const provName = provObj ? provObj.label : (p.province_name || p.province_code);

    const displayName = p.full_name || `${p.title || ''} ${p.first_name || ''} ${p.last_name || ''}`.trim() || 'ไม่ระบุชื่อ';
    const ageText = p.age ? `${p.age} ปี` : '-';
    const phoneText = p.phone || '-';

    let locText = p.address;
    if (!locText) {
      const parts = [];
      if (p.address_no) parts.push(`เลขที่ ${p.address_no}`);
      if (p.moo) parts.push(`หมู่ ${p.moo}`);
      if (p.subdistrict) parts.push(`ต.${p.subdistrict}`);
      if (p.district) parts.push(`อ.${p.district}`);
      locText = parts.length > 0 ? parts.join(' ') : provName;
    }

    const p1X = p.coord_x1 ?? p.coord_x;
    const p1Y = p.coord_y1 ?? p.coord_y;
    const p1Text = p1X ? `x:${Number(p1X).toFixed(0)}, y:${Number(p1Y).toFixed(0)}` : '-';
    const has4Corners = p.coord_x2 && p.coord_x3 && p.coord_x4;

    const costText = p.production_cost_per_rai ? `${Number(p.production_cost_per_rai).toLocaleString()} บ.` : '-';
    const incomeText = p.avg_income_per_rai ? `${Number(p.avg_income_per_rai).toLocaleString()} บ.` : '-';

    return `
      <tr>
        <td class="text-center font-bold">${p.farmer_no || idx + 1}</td>
        <td><span class="badge-plot">${escapeHtml(p.plot_label || 'แปลง')}</span></td>
        <td>
          <strong style="color:var(--primary-strong);">${escapeHtml(displayName)}</strong>
          <div class="text-muted small">อายุ ${ageText} | 📞 ${escapeHtml(phoneText)}</div>
        </td>
        <td>
          <span class="badge-prov">${escapeHtml(provName)}</span>
          <div class="text-muted small" style="max-width:180px; white-space:normal;" title="${escapeHtml(locText || '')}">${escapeHtml(locText || '-')}</div>
        </td>
        <td class="text-right">
          <strong>${Number(p.total_area_rai || 0).toLocaleString()}</strong> / <span class="text-success font-bold">${Number(p.productive_area_rai || 0).toLocaleString()}</span>
        </td>
        <td class="text-right">
          <div><strong>${p.trees_per_rai ? `${p.trees_per_rai} ต้น` : '-'}</strong></div>
          <div class="text-muted small">${p.plant_age_years ? `อายุ ${p.plant_age_years} ปี` : '-'}</div>
        </td>
        <td>
          <span class="coord-tag">Zone ${p.coord_zone || '47'}</span>
          <div class="text-muted small">จุด 1: ${p1Text}</div>
          ${has4Corners ? `<span style="font-size:10px; color:#15803d; background:#dcfce7; padding:1px 5px; border-radius:4px; display:inline-block; margin-top:2px;">✓ ครบ 4 มุม</span>` : ''}
        </td>
        <td>
          <span class="badge-standard">${escapeHtml(p.production_standard || 'GAP')}</span>
          <div class="text-muted small">${escapeHtml(p.soil_series || '-')}</div>
        </td>
        <td class="text-right">
          <div style="color:#c2410c; font-size:12px;">ทุน: ${costText}</div>
          <div style="color:#15803d; font-size:12px; font-weight:600;">ได้: ${incomeText}</div>
        </td>
        <td class="text-center actions-cell">
          <button class="btn-icon" title="แก้ไขข้อมูลแปลง (แบบฟอร์มที่ 1)" onclick="window.chalEditPlot(${p.id})">✏️</button>
          <button class="btn-icon" title="ดู/พิมพ์แบบฟอร์มที่ 1 (Official Form)" onclick="window.chalViewOfficialForm(${p.id})">📄</button>
          <button class="btn-icon text-primary" title="ไปหน้าคาดการณ์ผลผลิต (แบบที่ 2)" onclick="window.chalGoForecast(${p.id})">🎯</button>
          <button class="btn-icon text-success" title="ไปหน้าบันทึกรอบตัด (แบบที่ 3)" onclick="window.chalGoHarvest(${p.id})">🥥</button>
          <button class="btn-icon text-danger" title="ลบแปลงนี้" onclick="window.chalDeletePlot(${p.id})">🗑️</button>
        </td>
      </tr>
    `;
  }).join('');
  labelPlotCards(tableBody);
}

function onOpenNewPlotModal() {
  cel('chalPlotForm')?.reset();
  if (cel('chalPlotId')) cel('chalPlotId').value = '';
  if (cel('chalPlotFullName')) cel('chalPlotFullName').value = '';
  if (cel('chalPlotAddress')) cel('chalPlotAddress').value = '';
  if (cel('chalPlotTitle')) cel('chalPlotTitle').value = 'นาย';
  if (cel('chalPlotCoordZone')) cel('chalPlotCoordZone').value = '47';
  if (cel('chalPlotStandard')) cel('chalPlotStandard').value = 'GAP';
  if (cel('chalPlotModalTitle')) cel('chalPlotModalTitle').textContent = '📋 บันทึกข้อมูลพื้นฐานแปลงใหม่ (แบบฟอร์มที่ 1)';

  const user = chalState.user || {};
  const isDistrict = user.role === 'district';
  const isAdmin = ['admin', 'central', 'region'].includes(user.role);

  const activeProvCode = (!isAdmin && user.province_code) ? user.province_code : (cel('chalPlotProvince')?.value || 'ratchaburi');

  if (cel('chalPlotProvince')) {
    cel('chalPlotProvince').value = activeProvCode;
    cel('chalPlotProvince').disabled = !isAdmin;
  }

  // Update District options
  const targetDistrict = isDistrict ? user.district_name : '';
  updatePlotDistrictOptions(activeProvCode, targetDistrict);
  if (cel('chalPlotDistrict')) {
    if (isDistrict) {
      cel('chalPlotDistrict').value = user.district_name || '';
      cel('chalPlotDistrict').disabled = true;
      cel('chalPlotDistrict').title = 'พื้นที่รับผิดชอบของท่าน: ' + (user.district_name || '');
    } else {
      cel('chalPlotDistrict').disabled = false;
    }
  }

  const provObj = CHAL_PROVINCES.find((pr) => pr.code === activeProvCode);
  if (provObj && cel('chalPlotProvinceName')) {
    cel('chalPlotProvinceName').value = provObj.label;
  }

  updatePlotCalcSummary();
  if (cel('chalPlotModal')) cel('chalPlotModal').hidden = false;
}

function onClosePlotModal() {
  cel('chalPlotModal').hidden = true;
}

function onAutoCopyPoint1() {
  const x1 = cel('chalPlotCoordX1')?.value;
  const y1 = cel('chalPlotCoordY1')?.value;
  if (!x1 && !y1) {
    alert('กรุณากรอกพิกัด x และ y ในจุดที่ 1 ก่อนคัดลอก');
    return;
  }
  if (cel('chalPlotCoordX2') && !cel('chalPlotCoordX2').value) cel('chalPlotCoordX2').value = x1;
  if (cel('chalPlotCoordY2') && !cel('chalPlotCoordY2').value) cel('chalPlotCoordY2').value = y1;
  if (cel('chalPlotCoordX3') && !cel('chalPlotCoordX3').value) cel('chalPlotCoordX3').value = x1;
  if (cel('chalPlotCoordY3') && !cel('chalPlotCoordY3').value) cel('chalPlotCoordY3').value = y1;
  if (cel('chalPlotCoordX4') && !cel('chalPlotCoordX4').value) cel('chalPlotCoordX4').value = x1;
  if (cel('chalPlotCoordY4') && !cel('chalPlotCoordY4').value) cel('chalPlotCoordY4').value = y1;
}

function updatePlotCalcSummary() {
  const productiveArea = Number(cel('chalPlotProductiveArea')?.value || 0);
  const treesPerRai = Number(cel('chalPlotTreesPerRai')?.value || 0);
  const cost = Number(cel('chalPlotCostPerRai')?.value || 0);
  const income = Number(cel('chalPlotIncomePerRai')?.value || 0);

  const totalTrees = Math.round(productiveArea * treesPerRai);
  const profit = income - cost;

  if (cel('lblEstTotalTrees')) cel('lblEstTotalTrees').textContent = totalTrees.toLocaleString();
  if (cel('lblEstProfitRai')) {
    cel('lblEstProfitRai').textContent = (profit >= 0 ? '+' : '') + profit.toLocaleString();
    cel('lblEstProfitRai').style.color = profit >= 0 ? '#15803d' : '#b91c1c';
  }
}

window.chalEditPlot = (id) => {
  const plot = chalState.plots.find((p) => p.id === id);
  if (!plot) return;

  const user = chalState.user || {};
  const isAdmin = ['admin', 'central', 'region'].includes(user.role);
  const isDistrict = user.role === 'district';

  if (cel('chalPlotId')) cel('chalPlotId').value = plot.id;
  if (cel('chalPlotProvince')) {
    cel('chalPlotProvince').value = plot.province_code;
    cel('chalPlotProvince').disabled = !isAdmin;
  }
  updatePlotDistrictOptions(plot.province_code, plot.district);
  if (cel('chalPlotDistrict')) {
    cel('chalPlotDistrict').value = plot.district || '';
    cel('chalPlotDistrict').disabled = isDistrict;
  }
  if (cel('chalPlotFarmerNo')) cel('chalPlotFarmerNo').value = plot.farmer_no || '';
  if (cel('chalPlotLabel')) cel('chalPlotLabel').value = plot.plot_label || '';

  let title = plot.title || 'นาย';
  let firstName = plot.first_name || '';
  let lastName = plot.last_name || '';

  if (!firstName && plot.full_name) {
    const rawName = plot.full_name.trim();
    if (rawName.startsWith('นางสาว')) {
      title = 'นางสาว';
      const rem = rawName.slice(6).trim().split(/\s+/);
      firstName = rem[0] || '';
      lastName = rem.slice(1).join(' ') || '';
    } else if (rawName.startsWith('ว่าที่ ร.ต.')) {
      title = 'ว่าที่ ร.ต.';
      const rem = rawName.slice(11).trim().split(/\s+/);
      firstName = rem[0] || '';
      lastName = rem.slice(1).join(' ') || '';
    } else if (rawName.startsWith('นาง')) {
      title = 'นาง';
      const rem = rawName.slice(3).trim().split(/\s+/);
      firstName = rem[0] || '';
      lastName = rem.slice(1).join(' ') || '';
    } else if (rawName.startsWith('นาย')) {
      title = 'นาย';
      const rem = rawName.slice(3).trim().split(/\s+/);
      firstName = rem[0] || '';
      lastName = rem.slice(1).join(' ') || '';
    } else {
      const parts = rawName.split(/\s+/);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ') || '';
    }
  }

  if (cel('chalPlotTitle')) cel('chalPlotTitle').value = title;
  if (cel('chalPlotFirstName')) cel('chalPlotFirstName').value = firstName;
  if (cel('chalPlotLastName')) cel('chalPlotLastName').value = lastName;
  if (cel('chalPlotFullName')) cel('chalPlotFullName').value = plot.full_name || `${title} ${firstName} ${lastName}`.trim();
  if (cel('chalPlotAge')) cel('chalPlotAge').value = plot.age || '';
  if (cel('chalPlotPhone')) cel('chalPlotPhone').value = plot.phone || '';

  if (cel('chalPlotAddressNo')) cel('chalPlotAddressNo').value = plot.address_no || '';
  if (cel('chalPlotStreet')) cel('chalPlotStreet').value = plot.street || '';
  if (cel('chalPlotMoo')) cel('chalPlotMoo').value = plot.moo || '';
  if (cel('chalPlotSubdistrict')) cel('chalPlotSubdistrict').value = plot.subdistrict || '';

  const provObj = CHAL_PROVINCES.find((pr) => pr.code === plot.province_code);
  if (cel('chalPlotProvinceName')) cel('chalPlotProvinceName').value = plot.province_name || (provObj ? provObj.label : '');
  if (cel('chalPlotAddress')) cel('chalPlotAddress').value = plot.address || '';

  if (cel('chalPlotCoordZone')) cel('chalPlotCoordZone').value = plot.coord_zone || '47';
  if (cel('chalPlotCoordX')) cel('chalPlotCoordX').value = plot.coord_x1 ?? plot.coord_x ?? '';
  if (cel('chalPlotCoordY')) cel('chalPlotCoordY').value = plot.coord_y1 ?? plot.coord_y ?? '';
  if (cel('chalPlotCoordX1')) cel('chalPlotCoordX1').value = plot.coord_x1 ?? plot.coord_x ?? '';
  if (cel('chalPlotCoordY1')) cel('chalPlotCoordY1').value = plot.coord_y1 ?? plot.coord_y ?? '';
  if (cel('chalPlotCoordX2')) cel('chalPlotCoordX2').value = plot.coord_x2 ?? '';
  if (cel('chalPlotCoordY2')) cel('chalPlotCoordY2').value = plot.coord_y2 ?? '';
  if (cel('chalPlotCoordX3')) cel('chalPlotCoordX3').value = plot.coord_x3 ?? '';
  if (cel('chalPlotCoordY3')) cel('chalPlotCoordY3').value = plot.coord_y3 ?? '';
  if (cel('chalPlotCoordX4')) cel('chalPlotCoordX4').value = plot.coord_x4 ?? '';
  if (cel('chalPlotCoordY4')) cel('chalPlotCoordY4').value = plot.coord_y4 ?? '';

  if (cel('chalPlotTotalArea')) cel('chalPlotTotalArea').value = plot.total_area_rai || '';
  if (cel('chalPlotProductiveArea')) cel('chalPlotProductiveArea').value = plot.productive_area_rai || '';
  if (cel('chalPlotPlantAge')) cel('chalPlotPlantAge').value = plot.plant_age_years || '';
  if (cel('chalPlotTreesPerRai')) cel('chalPlotTreesPerRai').value = plot.trees_per_rai || '';

  if (cel('chalPlotStandard')) cel('chalPlotStandard').value = plot.production_standard || 'GAP';
  if (cel('chalPlotSoilSeries')) cel('chalPlotSoilSeries').value = plot.soil_series || '';
  if (cel('chalPlotCostPerRai')) cel('chalPlotCostPerRai').value = plot.production_cost_per_rai || '';
  if (cel('chalPlotIncomePerRai')) cel('chalPlotIncomePerRai').value = plot.avg_income_per_rai || '';

  updatePlotCalcSummary();
  const displayName = plot.full_name || `${title} ${firstName} ${lastName}`.trim();
  if (cel('chalPlotModalTitle')) {
    cel('chalPlotModalTitle').textContent = `✏️ แก้ไขข้อมูลพื้นฐานแปลง: ${plot.plot_label} (${displayName})`;
  }
  if (cel('chalPlotModal')) cel('chalPlotModal').hidden = false;
};

window.chalViewOfficialForm = (id) => {
  const plot = chalState.plots.find((p) => p.id === id);
  if (!plot) return;

  const provObj = CHAL_PROVINCES.find((pr) => pr.code === plot.province_code);
  const provName = plot.province_name || (provObj ? provObj.label : plot.province_code);

  let title = plot.title || '';
  let firstName = plot.first_name || '';
  let lastName = plot.last_name || '';
  if (!firstName && plot.full_name) {
    const raw = plot.full_name.trim();
    if (raw.startsWith('นางสาว')) {
      title = 'นางสาว';
      const parts = raw.slice(6).trim().split(/\s+/);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ') || '';
    } else if (raw.startsWith('นาย')) {
      title = 'นาย';
      const parts = raw.slice(3).trim().split(/\s+/);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ') || '';
    } else if (raw.startsWith('นาง')) {
      title = 'นาง';
      const parts = raw.slice(3).trim().split(/\s+/);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ') || '';
    } else {
      const parts = raw.split(/\s+/);
      firstName = parts[0] || '';
      lastName = parts.slice(1).join(' ') || '';
    }
  }

  cel('ofTitle').textContent = title || '-';
  cel('ofFirstName').textContent = firstName || '-';
  cel('ofLastName').textContent = lastName || '-';
  cel('ofAge').textContent = plot.age ? String(plot.age) : '-';
  cel('ofPhone').textContent = plot.phone || '-';

  cel('ofAddressNo').textContent = plot.address_no || '-';
  cel('ofStreet').textContent = plot.street || '-';
  cel('ofMoo').textContent = plot.moo ? String(plot.moo) : '-';
  cel('ofSubdistrict').textContent = plot.subdistrict || '-';
  cel('ofDistrict').textContent = plot.district || '-';
  cel('ofProvince').textContent = provName || '-';

  cel('ofCoordZone').textContent = plot.coord_zone || '47';
  const x1 = plot.coord_x1 ?? plot.coord_x;
  const y1 = plot.coord_y1 ?? plot.coord_y;
  cel('ofX1').textContent = x1 !== null && x1 !== undefined && x1 !== '' ? Number(x1).toFixed(2) : '-';
  cel('ofY1').textContent = y1 !== null && y1 !== undefined && y1 !== '' ? Number(y1).toFixed(2) : '-';
  cel('ofX2').textContent = plot.coord_x2 ? Number(plot.coord_x2).toFixed(2) : '-';
  cel('ofY2').textContent = plot.coord_y2 ? Number(plot.coord_y2).toFixed(2) : '-';
  cel('ofX3').textContent = plot.coord_x3 ? Number(plot.coord_x3).toFixed(2) : '-';
  cel('ofY3').textContent = plot.coord_y3 ? Number(plot.coord_y3).toFixed(2) : '-';
  cel('ofX4').textContent = plot.coord_x4 ? Number(plot.coord_x4).toFixed(2) : '-';
  cel('ofY4').textContent = plot.coord_y4 ? Number(plot.coord_y4).toFixed(2) : '-';

  cel('ofTotalArea').textContent = plot.total_area_rai ? Number(plot.total_area_rai).toLocaleString() : '-';
  cel('ofProductiveArea').textContent = plot.productive_area_rai ? Number(plot.productive_area_rai).toLocaleString() : '-';
  cel('ofTreesPerRai').textContent = plot.trees_per_rai ? Number(plot.trees_per_rai).toLocaleString() : '-';
  cel('ofPlantAge').textContent = plot.plant_age_years ? String(plot.plant_age_years) : '-';

  cel('ofStandard').textContent = plot.production_standard || '-';
  cel('ofSoilSeries').textContent = plot.soil_series || '-';
  cel('ofCost').textContent = plot.production_cost_per_rai ? Number(plot.production_cost_per_rai).toLocaleString() : '-';
  cel('ofIncome').textContent = plot.avg_income_per_rai ? Number(plot.avg_income_per_rai).toLocaleString() : '-';

  cel('chalPlotOfficialFormModal').hidden = false;
};

window.chalDeletePlot = async (id) => {
  const plot = chalState.plots.find((p) => p.id === id);
  if (!plot) return;
  if (!confirm(`คุณต้องการลบ "${plot.plot_label}: ${plot.full_name}" หรือไม่?\n(ข้อมูลคาดการณ์ผลผลิตและรอบการตัดของแปลงนี้จะถูกลบด้วย)`)) {
    return;
  }
  try {
    await chalApi(`/api/challenge/farmers?id=${id}`, { method: 'DELETE' });
    await loadPlots();
    populatePlotDropdowns();
    renderFarmersTable();
    alert('ลบข้อมูลแปลงเรียบร้อยแล้ว');
  } catch (err) {
    alert('เกิดข้อผิดพลาดในการลบ: ' + err.message);
  }
};

window.chalGoForecast = (id) => {
  chalState.selectedPlotId = id;
  const selectEl = cel('chalForecastPlotSelect');
  if (selectEl) selectEl.value = id;
  showChalTab('forecast');
};

window.chalGoHarvest = (id) => {
  chalState.selectedPlotId = id;
  const selectEl = cel('chalHarvestPlotSelect');
  if (selectEl) selectEl.value = id;
  updateHarvestPlotInfo();
  showChalTab('harvest');
};

async function onSaveFarmerPlot(e) {
  e.preventDefault();
  const id = cel('chalPlotId')?.value;
  const user = chalState.user || {};
  const isDistrict = user.role === 'district';
  const isAdmin = ['admin', 'central', 'region'].includes(user.role);

  const provinceCode = (!isAdmin && user.province_code)
    ? user.province_code
    : (cel('chalPlotProvince')?.value || 'ratchaburi');

  const district = isDistrict
    ? (user.district_name || '')
    : (cel('chalPlotDistrict')?.value?.trim() || '');

  let fullName = cel('chalPlotFullName')?.value?.trim() || '';
  let title = cel('chalPlotTitle')?.value || '';
  let firstName = cel('chalPlotFirstName')?.value || '';
  let lastName = cel('chalPlotLastName')?.value || '';

  if (fullName && (!firstName || !lastName)) {
    let clean = fullName;
    if (clean.startsWith('นางสาว')) {
      title = 'นางสาว';
      clean = clean.slice(6).trim();
    } else if (clean.startsWith('ว่าที่ ร.ต.')) {
      title = 'ว่าที่ ร.ต.';
      clean = clean.slice(11).trim();
    } else if (clean.startsWith('นาง')) {
      title = 'นาง';
      clean = clean.slice(3).trim();
    } else if (clean.startsWith('นาย')) {
      title = 'นาย';
      clean = clean.slice(3).trim();
    }
    const parts = clean.split(/\s+/);
    firstName = parts[0] || '';
    lastName = parts.slice(1).join(' ') || '';
  }

  const x1 = cel('chalPlotCoordX')?.value || cel('chalPlotCoordX1')?.value || null;
  const y1 = cel('chalPlotCoordY')?.value || cel('chalPlotCoordY1')?.value || null;

  const payload = {
    id: id ? Number(id) : null,
    province_code: provinceCode,
    farmer_no: cel('chalPlotFarmerNo')?.value || null,
    plot_label: cel('chalPlotLabel')?.value || 'แปลงใหม่',
    title,
    first_name: firstName,
    last_name: lastName,
    full_name: fullName || `${title ? title + ' ' : ''}${firstName} ${lastName}`.trim(),
    address_no: cel('chalPlotAddressNo')?.value || '',
    street: cel('chalPlotStreet')?.value || '',
    moo: cel('chalPlotMoo')?.value || '',
    subdistrict: cel('chalPlotSubdistrict')?.value || '',
    district: district,
    province_name: cel('chalPlotProvinceName')?.value || '',
    address: cel('chalPlotAddress')?.value || '',
    age: cel('chalPlotAge')?.value || null,
    phone: cel('chalPlotPhone')?.value || '',
    total_area_rai: cel('chalPlotTotalArea')?.value || 0,
    productive_area_rai: cel('chalPlotProductiveArea')?.value || 0,
    plant_age_years: cel('chalPlotPlantAge')?.value || 0,
    trees_per_rai: cel('chalPlotTreesPerRai')?.value || 0,
    coord_zone: cel('chalPlotCoordZone')?.value || '47',
    coord_x: x1,
    coord_y: y1,
    coord_x1: x1,
    coord_y1: y1,
    coord_x2: cel('chalPlotCoordX2')?.value || null,
    coord_y2: cel('chalPlotCoordY2')?.value || null,
    coord_x3: cel('chalPlotCoordX3')?.value || null,
    coord_y3: cel('chalPlotCoordY3')?.value || null,
    coord_x4: cel('chalPlotCoordX4')?.value || null,
    coord_y4: cel('chalPlotCoordY4')?.value || null,
    production_standard: cel('chalPlotStandard')?.value || 'GAP',
    soil_series: cel('chalPlotSoilSeries')?.value || '',
    production_cost_per_rai: cel('chalPlotCostPerRai')?.value || 0,
    avg_income_per_rai: cel('chalPlotIncomePerRai')?.value || 0,
  };

  try {
    const res = await chalApi('/api/challenge/farmers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (chalState.activeTab === 'io') cel('chalImportStatus').textContent = 'บันทึกแล้ว 1 แปลง · ' + payload.full_name;
    onClosePlotModal();
    await loadPlots();
    if (res?.id || res?.plot?.id) {
      chalState.selectedPlotId = res.id || res.plot.id;
    }
    populatePlotDropdowns();
    renderFarmersTable();
    if (chalState.activeTab === 'forecast') {
      loadForecastMatrix();
    } else if (chalState.activeTab === 'harvest') {
      loadHarvestCuts();
    } else if (chalState.activeTab === 'board2d') {
      loadBoard2D();
    }
    showToastNotification(id ? 'บันทึกการแก้ไขข้อมูลแปลงเรียบร้อยแล้ว' : 'บันทึกข้อมูลแปลงใหม่สำเร็จ (แบบฟอร์มที่ 1)', 'success');
  } catch (err) {
    alert('เกิดข้อผิดพลาด: ' + err.message);
  }
}

function populatePlotDropdowns() {
  if (chalState.plots.length > 0) {
    const currentSelected = chalState.plots.find((p) => p.id === chalState.selectedPlotId);
    if (!currentSelected || !canUserEditPlot(chalState.user, currentSelected)) {
      const myPlot = chalState.plots.find((p) => canUserEditPlot(chalState.user, p));
      if (myPlot) {
        chalState.selectedPlotId = myPlot.id;
      }
    }
  }

  const options = chalState.plots.map((p) => {
    const prov = CHAL_PROVINCES.find((pr) => pr.code === p.province_code);
    const canEdit = canUserEditPlot(chalState.user, p);
    const badge = canEdit ? ' [พื้นที่รับผิดชอบ - บันทึกได้]' : ' [ต่างพื้นที่ - ดูอย่างเดียว]';
    const distText = p.district ? `อ.${p.district}, ` : '';
    return `<option value="${p.id}">${escapeHtml(p.plot_label)} - ${escapeHtml(p.full_name)} (${distText}${prov ? prov.label : p.province_code})${badge}</option>`;
  }).join('');

  ['chalForecastPlotSelect', 'chalHarvestPlotSelect', 'chalBenchmarkPlotSelect', 'comparePlot'].forEach((id) => {
    const el = cel(id);
    if (el) {
      el.innerHTML = options || '<option value="">-- ยังไม่มีแปลงในระบบ --</option>';
      if (chalState.selectedPlotId) el.value = chalState.selectedPlotId;
    }
  });
  updateHarvestPlotInfo();
}

// ==========================================
// 2. แบบที่ 2: Yield Forecast Matrix (คาดการณ์ผลผลิต)
// ==========================================


// ==========================================
// Save Status & Toast Notification System
// ==========================================
let autoSaveTimer = null;

function updateSaveStatus(state, message) {
  chalState.saveState = state;
  const statusBadge = cel('chalSaveStatusBadge');
  const textEl = cel('chalSaveStatusText');
  const bottomStatus = cel('chalBottomSaveStatus');
  const timelineBottomStatus = cel('chalTimelineBottomSaveStatus');
  const btnTop = cel('chalBtnSaveTop');
  const btnBottom = cel('chalBtnSaveBottom');
  const btnTimelineBottom = cel('chalBtnSaveTimelineBottom');
  const pulseDot = document.querySelector('.status-pulse-dot');

  if (!statusBadge || !textEl) return;

  if (state === 'saved') {
    statusBadge.style.color = '#15803d';
    if (pulseDot) pulseDot.classList.remove('dirty');
    const timeStr = new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
    textEl.innerHTML = `บันทึกข้อมูลลงฐานข้อมูลแล้ว (${message || `เมื่อ ${timeStr} น.`})`;
    const bottomMsg = `✅ บันทึกเข้าระบบเรียบร้อยแล้ว (${timeStr} น.) — ข้อมูลปลอดภัยในฐานข้อมูลหลัก`;
    if (bottomStatus) bottomStatus.textContent = bottomMsg;
    if (timelineBottomStatus) timelineBottomStatus.textContent = bottomMsg;

    if (btnTop) {
      btnTop.style.background = '#059669';
      btnTop.style.borderColor = '#059669';
      const topText = cel('chalBtnSaveTopText');
      if (topText) topText.textContent = 'บันทึกข้อมูลต้นนี้เข้าระบบ';
      const topIcon = cel('chalBtnSaveTopIcon');
      if (topIcon) topIcon.textContent = '💾';
    }
    if (btnBottom) {
      btnBottom.style.background = '#059669';
      btnBottom.style.borderColor = '#059669';
      const botText = cel('chalBtnSaveBottomText');
      if (botText) botText.textContent = 'บันทึกข้อมูลต้นนี้เข้าระบบ';
    }
    if (btnTimelineBottom) {
      btnTimelineBottom.style.background = '#059669';
      btnTimelineBottom.style.borderColor = '#059669';
    }
  } else if (state === 'dirty') {
    statusBadge.style.color = '#b45309';
    if (pulseDot) pulseDot.classList.add('dirty');
    textEl.innerHTML = 'มีข้อมูลแก้ไขใหม่ (ยังไม่ได้บันทึก — กดปุ่มบันทึกด้านขวา)';
    const dirtyMsg = '⚠️ มีการแก้ไขตัวเลข กรุณากดปุ่มบันทึกเพื่อนำข้อมูลเข้าระบบ';
    if (bottomStatus) bottomStatus.textContent = dirtyMsg;
    if (timelineBottomStatus) timelineBottomStatus.textContent = dirtyMsg;

    if (btnTop) {
      btnTop.style.background = '#d97706';
      btnTop.style.borderColor = '#b45309';
      const topText = cel('chalBtnSaveTopText');
      if (topText) topText.textContent = '⚠️ กดบันทึกข้อมูลต้นนี้';
      const topIcon = cel('chalBtnSaveTopIcon');
      if (topIcon) topIcon.textContent = '💾';
    }
    if (btnBottom) {
      btnBottom.style.background = '#d97706';
      btnBottom.style.borderColor = '#b45309';
      const botText = cel('chalBtnSaveBottomText');
      if (botText) botText.textContent = '⚠️ กดบันทึกข้อมูลต้นนี้';
    }
    if (btnTimelineBottom) {
      btnTimelineBottom.style.background = '#d97706';
      btnTimelineBottom.style.borderColor = '#b45309';
    }
  } else if (state === 'saving') {
    statusBadge.style.color = '#0284c7';
    textEl.innerHTML = '⏳ กำลังบันทึกข้อมูลลงตู้เอกสารหลัก (Database)...';
    if (bottomStatus) bottomStatus.textContent = '⏳ กำลังส่งข้อมูลไปยัง Cloudflare D1...';
    if (timelineBottomStatus) timelineBottomStatus.textContent = '⏳ กำลังส่งข้อมูลไปยัง Cloudflare D1...';

    if (btnTop) {
      btnTop.style.background = '#0284c7';
      btnTop.style.borderColor = '#0284c7';
      const topText = cel('chalBtnSaveTopText');
      if (topText) topText.textContent = 'กำลังบันทึก...';
      const topIcon = cel('chalBtnSaveTopIcon');
      if (topIcon) topIcon.textContent = '⏳';
    }
    if (btnBottom) {
      btnBottom.style.background = '#0284c7';
      btnBottom.style.borderColor = '#0284c7';
      const botText = cel('chalBtnSaveBottomText');
      if (botText) botText.textContent = 'กำลังบันทึก...';
    }
  }
}

function showToastNotification(title, message, type = 'success') {
  const container = cel('chalToastContainer');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = 'chal-save-toast';
  toast.style.cssText = `
    min-width: 320px;
    max-width: 440px;
    padding: 14px 18px;
    background: #ffffff;
    border-left: 5px solid ${type === 'success' ? '#10b981' : '#ef4444'};
    border-radius: 10px;
    box-shadow: 0 10px 25px -5px rgba(0,0,0,0.18), 0 8px 10px -6px rgba(0,0,0,0.12);
    display: flex;
    align-items: flex-start;
    gap: 12px;
    pointer-events: auto;
    animation: toastSlideIn 0.35s cubic-bezier(0.16, 1, 0.3, 1);
    transition: all 0.3s ease;
  `;

  const icon = type === 'success' ? '🎉' : '❌';
  toast.innerHTML = `
    <span style="font-size:24px; line-height:1;">${icon}</span>
    <div style="flex:1;">
      <div style="font-weight:700; font-size:14.5px; color:#111827;">${escapeHtml(title)}</div>
      <div style="font-size:12.5px; color:#4b5563; margin-top:3px; line-height:1.45;">${escapeHtml(message)}</div>
    </div>
    <button type="button" style="background:none; border:none; font-size:18px; color:#9ca3af; cursor:pointer; padding:0 4px;" onclick="this.parentElement.remove()">✕</button>
  `;

  container.appendChild(toast);
  setTimeout(() => {
    toast.style.opacity = '0';
    toast.style.transform = 'translateY(-10px)';
    setTimeout(() => toast.remove(), 350);
  }, 4500);
}

function triggerDebouncedAutoSave() {
  if (autoSaveTimer) clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => {
    saveForecastMatrixSilent();
  }, 3000);
}

async function saveForecastMatrixSilent() {
  const plotId = cel('chalForecastPlotSelect')?.value || cel('chalPlotSelect')?.value || chalState.selectedPlotId;
  if (!plotId) return;

  const entries = [];
  const bunchMap = new Map();
  const harvestYear = Number(chalState.forecastYear || 2570);
  const isYear2569 = (harvestYear === 2569);

  document.querySelectorAll('#chalMatrixTableWrap .matrix-input').forEach((inp) => {
    if (inp.disabled) return;
    const bunch_no = Number(inp.dataset.bunch);
    const harvest_month = Number(inp.dataset.month);
    const fruit_count = Number(inp.value) || 0;
    if (isYear2569 && (harvest_month < 11 || harvest_month > 12)) return;
    if (fruit_count > 0) {
      bunchMap.set(bunch_no, { bunch_no, harvest_month, fruit_count });
    }
  });

  if (bunchMap.size === 0) return;

  for (const item of bunchMap.values()) {
    entries.push(item);
  }

  const currentTree = SAMPLE_TREES.find((t) => t.pos === chalState.selectedTreePos) || SAMPLE_TREES[0];
  const pointLabel = chalState.selectedPointLabel || 'จุดที่ 1';

  try {
    updateSaveStatus('saving');
    await chalApi('/api/challenge/forecast', {
      method: 'POST',
      body: JSON.stringify({
        plot_id: Number(plotId),
        tree_no: currentTree.no,
        tree_position: currentTree.pos,
        point_label: pointLabel,
        harvest_year: harvestYear,
        entries,
      }),
    });
    updateSaveStatus('saved', 'บันทึกอัตโนมัติแล้ว');
    // Refresh point & tree tabs in background
    const pointParam = encodeURIComponent(pointLabel);
    const refreshed = await chalApi(`/api/challenge/forecast?plot_id=${plotId}&point_label=${pointParam}&pos=${chalState.selectedTreePos}&year=${harvestYear}`);
    if (refreshed?.pointsSummary) {
      chalState.forecastData = refreshed;
      renderPointTabs(refreshed);
      renderTreeTabs(refreshed);
    }
  } catch (err) {
    console.warn('Auto-save skipped:', err.message);
    updateSaveStatus('dirty');
  }
}

async function loadForecastMatrix() {
  const plotSelect = cel('chalForecastPlotSelect');
  let plotId = plotSelect?.value || chalState.selectedPlotId;
  if (!plotId && chalState.plots && chalState.plots.length > 0) {
    plotId = chalState.plots[0].id;
    chalState.selectedPlotId = plotId;
    if (plotSelect) plotSelect.value = plotId;
  }
  if (!plotId) {
    const container = cel('chalMatrixTableWrap');
    if (container && (!chalState.plots || chalState.plots.length === 0)) {
      container.innerHTML = '<p class="text-center py-4 text-muted">กำลังโหลดข้อมูลแปลง...</p>';
    }
    return;
  }

  renderPointTabs(chalState.forecastData);
  renderTreeTabs(chalState.forecastData);

  try {
    const yearSelect = cel('chalForecastYearSelect');
    if (yearSelect && chalState.forecastYear) {
      yearSelect.value = String(chalState.forecastYear);
    }
    const noticeEl = cel('chalYear2569Notice');
    if (noticeEl) {
      noticeEl.style.display = chalState.forecastYear === 2569 ? 'block' : 'none';
    }

    const pointParam = encodeURIComponent(chalState.selectedPointLabel || 'จุดที่ 1');
    let url = `/api/challenge/forecast?plot_id=${plotId}&point_label=${pointParam}&pos=${chalState.selectedTreePos}&year=${chalState.forecastYear || 2570}`;
    if (chalState.selectedDistrict) {
      url += `&district=${encodeURIComponent(chalState.selectedDistrict)}`;
    }
    const data = await chalApi(url);
    if (data && data.matrixMap) {
      Object.keys(data.matrixMap).forEach((k) => {
        const entry = data.matrixMap[k];
        if (!k.includes('_') && entry && typeof entry === 'object' && entry.month && entry.fruitCount !== undefined) {
          data.matrixMap[`${k}_${entry.month}`] = entry.fruitCount;
        }
      });
    }
    chalState.forecastData = data;
    renderPointTabs(data);
    renderTreeTabs(data);
    renderMatrixGrid(data);
    renderForecastKPIs(data);

    // Update Action Bar Tree Title and Year
    const currentTree = SAMPLE_TREES.find((t) => t.pos === chalState.selectedTreePos) || SAMPLE_TREES[0];
    const pointLabel = chalState.selectedPointLabel || 'จุดที่ 1';
    const titleEl = cel('chalActionBarTreeTitle');
    if (titleEl) {
      titleEl.textContent = `${pointLabel} — ${currentTree.label} (${currentTree.pos})`;
    }
    const yearBadgeEl = cel('chalActionBarYearBadge');
    if (yearBadgeEl) {
      yearBadgeEl.textContent = `ปี ${chalState.forecastYear || 2570}`;
    }

    const tTotal = data?.treeTotal || 0;
    const bTotalEl = cel('chalBottomGrandTotal');
    if (bTotalEl) bTotalEl.textContent = `${tTotal.toLocaleString()} ผล`;
    const tTimelineTotalEl = cel('chalTimelineBottomGrandTotal');
    if (tTimelineTotalEl) tTimelineTotalEl.textContent = `${tTotal.toLocaleString()} ผล`;

    updateSaveStatus('saved');
  } catch (err) {
    console.error('Failed to load forecast matrix:', err);
    const container = cel('chalMatrixTableWrap');
    if (container) {
      container.innerHTML = `<p class="text-center py-4 text-danger">โหลดข้อมูลไม่สำเร็จ: ${escapeHtml(err.message)}</p>`;
    }
  }
}

function renderPointTabs(data) {
  const container = cel('chalPointTabs');
  if (!container) return;

  const pointsSummary = data?.pointsSummary || {};
  const points = data?.samplePoints || SAMPLE_POINTS;

  container.innerHTML = points.map((p) => {
    const isActive = p.label === chalState.selectedPointLabel;
    const ptInfo = pointsSummary[p.label];
    const activeTrees = ptInfo ? (ptInfo.activeTrees ?? ptInfo.completedTrees ?? 0) : 0;
    const isComplete = activeTrees === 5;
    const badgeClass = isComplete ? 'complete' : '';
    const badgeText = `${activeTrees}/5`;

    return `
      <button type="button" class="point-tab-btn ${isActive ? 'active' : ''}" onclick="window.chalSelectPoint('${escapeHtml(p.label)}')">
        <span>📍 ${escapeHtml(p.label)}</span>
        <span class="point-badge ${badgeClass}">${badgeText}</span>
      </button>
    `;
  }).join('');

  const progressBadge = cel('chalPointProgressBadge');
  if (progressBadge && data?.plotSummary) {
    const s = data.plotSummary;
    progressBadge.innerHTML = `ความคืบหน้าภาพรวม: <strong>${s.activeTreesCount || 0}/${s.totalTrees || 35} ต้น</strong> (${s.activePointsCompleted || 0}/7 จุดครบ 100%)`;
  }
}


window.chalOnForecastYearChange = (year) => {
  chalState.forecastYear = Number(year) || 2570;
  const noticeEl = cel('chalYear2569Notice');
  if (noticeEl) {
    noticeEl.style.display = chalState.forecastYear === 2569 ? 'block' : 'none';
  }
  const dateInput = cel('chalCycleStartDate');
  if (dateInput) {
    if (chalState.forecastYear === 2569) {
      dateInput.value = '2026-11-01';
      chalState.cycleStartDate = '2026-11-01';
    } else {
      dateInput.value = '2027-01-01';
      chalState.cycleStartDate = '2027-01-01';
    }
  }
  loadForecastMatrix();
};

window.chalSelectPoint = (pointLabel) => {
  chalState.selectedPointLabel = pointLabel;
  loadForecastMatrix();
};

function renderTreeTabs(data) {
  const container = cel('chalTreeTabs');
  if (!container) return;

  const pointLabel = chalState.selectedPointLabel || 'จุดที่ 1';
  const treeTotals = data?.pointsSummary?.[pointLabel]?.treeTotals || {};

  const treeBarLabel = cel('chalTreeBarLabel');
  if (treeBarLabel) {
    treeBarLabel.textContent = `🌴 เลือกต้นตัวอย่างใน "${pointLabel}" (5 ต้น):`;
  }

  container.innerHTML = SAMPLE_TREES.map((tree) => {
    const isActive = tree.pos === chalState.selectedTreePos;
    const fruitSum = treeTotals[tree.pos] || 0;
    const indicator = fruitSum > 0 ? `🟢 ${fruitSum} ผล` : `⚪ ยังไม่มีข้อมูล`;
    return `
      <button type="button" class="tree-tab-btn ${isActive ? 'active' : ''}" onclick="window.chalSelectTree('${tree.pos}')">
        <span class="tree-badge">${tree.no}</span>
        <span>${tree.label}</span>
        <small style="opacity:0.85; font-size:11px; margin-left:4px;">(${indicator})</small>
      </button>
    `;
  }).join('');
}

window.chalSelectTree = (pos) => {
  chalState.selectedTreePos = pos;
  loadForecastMatrix();
};

function get21DaySchedule(startDateStr, interval = 21, bunchCount = 20) {
  const [y, m, d] = (startDateStr || DEFAULT_CYCLE_START).split('-').map(Number);
  const schedule = [];
  let curr = new Date(y, (m || 1) - 1, d || 1);

  const monthCounts = new Array(13).fill(0);
  const tempItems = [];

  for (let b = 1; b <= bunchCount; b++) {
    const itemYear = curr.getFullYear();
    const itemMonth = curr.getMonth() + 1; // 1 to 12
    const itemDay = curr.getDate();
    const dateStr = `${itemYear}-${String(itemMonth).padStart(2, '0')}-${String(itemDay).padStart(2, '0')}`;
    const thaiDate = `${itemDay} ${MONTH_NAMES[(itemMonth - 1) % 12]} ${itemYear + 543}`;

    const mappedMonth = itemMonth > 12 ? ((itemMonth - 1) % 12) + 1 : itemMonth;
    monthCounts[mappedMonth]++;

    tempItems.push({
      bunch_no: b,
      date: new Date(curr),
      dateStr,
      thaiDate,
      day: itemDay,
      month: mappedMonth,
      calendarMonth: itemMonth,
      year: itemYear,
      occurrenceInMonth: monthCounts[mappedMonth],
    });

    curr.setDate(curr.getDate() + interval);
  }

  return tempItems.map((item) => ({
    ...item,
    isDoubleMonth: monthCounts[item.month] >= 2,
    monthTotalBunches: monthCounts[item.month],
  }));
}

function getMatrixMonthBunchMapping(matrixMap = {}) {
  // Check actual recorded month for each bunch in matrixMap
  const recordedMonth = {};
  for (let b = 1; b <= 20; b++) {
    for (let m = 1; m <= 12; m++) {
      if (matrixMap[`${b}_${m}`] !== undefined && matrixMap[`${b}_${m}`] !== '') {
        recordedMonth[b] = m;
        break;
      }
    }
  }

  // Standard sequential mapping across the 12 calendar months of the survey year
  const isYear2569 = (chalState.forecastYear === 2569);
  const defaultMapping = isYear2569 ? {
    1: [],
    2: [],
    3: [],
    4: [],
    5: [],
    6: [],
    7: [],
    8: [],
    9: [],
    10: [],
    11: [16, 17],
    12: [18, 19, 20],
  } : {
    1: [1, 2],
    2: [3],
    3: [4, 5],
    4: [6],
    5: [7],
    6: [8, 9],
    7: [10],
    8: [11, 12],
    9: [13],
    10: [14, 15],
    11: [16, 17],
    12: [18, 19, 20],
  };

  const monthBunches = {};
  for (let m = 1; m <= 12; m++) monthBunches[m] = [];

  const bunchScheduledMonth = {};
  for (let b = 1; b <= 20; b++) {
    let m = recordedMonth[b];
    if (!m) {
      for (let dm = 1; dm <= 12; dm++) {
        if (defaultMapping[dm].includes(b)) {
          m = dm;
          break;
        }
      }
    }
    m = m || 12;
    bunchScheduledMonth[b] = m;
    monthBunches[m].push(b);
  }

  const monthBunchCount = new Array(13).fill(0);
  for (let m = 1; m <= 12; m++) {
    monthBunchCount[m] = monthBunches[m].length;
  }

  return { monthBunches, bunchScheduledMonth, monthBunchCount };
}

window.chalFocusBunchCell = (bunch, month) => {
  if (!bunch && month) {
    const first = document.querySelector(`.matrix-input.has-val[data-month="${month}"]`)
      || document.querySelector(`.matrix-cell.cycle-spotlight[data-month="${month}"] .matrix-input`)
      || document.querySelector(`.matrix-input[data-month="${month}"]`);
    if (first) { first.focus(); first.select(); }
    return;
  }
  let targetMonth = month;
  if (!targetMonth || targetMonth <= 0) {
    const matrixMap = chalState.forecastData?.matrixMap || {};
    for (let m = 1; m <= 12; m++) {
      if (matrixMap[`${bunch}_${m}`]) { targetMonth = m; break; }
    }
  }
  if (!targetMonth) {
    const startDateStr = cel('chalCycleStartDate')?.value || DEFAULT_CYCLE_START;
    const interval = Number(cel('chalCycleInterval')?.value) || 21;
    const schedule = get21DaySchedule(startDateStr, interval, 20);
    targetMonth = schedule[bunch - 1]?.month || 1;
  }
  const inp = document.querySelector(`.matrix-input[data-bunch="${bunch}"][data-month="${targetMonth}"]`);
  if (inp) {
    inp.focus();
    inp.select();
  }
};

function renderMatrixGrid(data) {
  const container = cel('chalMatrixTableWrap');
  if (!container) return;

  const currentPlot = (chalState.plots || []).find((p) => p.id === chalState.selectedPlotId);
  const canEditPlot = canUserEditPlot(chalState.user, currentPlot);

  const matrixMap = data.matrixMap || {};
  const monthlyTotals = data.monthlyTotals || new Array(12).fill(0);

  const startDateStr = cel('chalCycleStartDate')?.value || chalState.cycleStartDate || DEFAULT_CYCLE_START;
  const interval = Number(cel('chalCycleInterval')?.value) || chalState.cycleInterval || 21;
  const schedule = get21DaySchedule(startDateStr, interval, 20);

  const { bunchScheduledMonth, monthBunchCount } = getMatrixMonthBunchMapping(matrixMap);

  // Table header: 20 bunches (no redundant rightmost column!)
  let headerHtml = '<tr><th class="matrix-sticky-col matrix-th-month">เดือนเก็บเกี่ยว</th>';
  for (let b = 1; b <= 20; b++) {
    const s = schedule[b - 1];
    headerHtml += `<th class="matrix-th-bunch" data-bunch="${b}" title="ทะลายที่ ${b} (รอบตัดคาดการณ์: ${s ? s.thaiDate : ''})"><span class="th-bunch-sub">ทะลาย</span><span class="th-bunch-num">${b}</span></th>`;
  }
  headerHtml += '</tr>';

  // 12 rows for months
  const isYear2569 = (chalState.forecastYear === 2569);
  let rowsHtml = '';
  for (let m = 1; m <= 12; m++) {
    const isMonthDisabled = isYear2569 && (m < 11);
    const hasDouble = monthBunchCount[m] >= 2;
    let badgeHtml = '';
    if (isYear2569) {
      if (isMonthDisabled) {
        badgeHtml = '<span class="badge-disabled-month" style="font-size:9px; background:#e2e8f0; color:#64748b; padding:1px 4px; border-radius:3px; font-weight:600;">ปิดกรอก</span>';
      } else if (m === 11) {
        badgeHtml = '<span class="badge-double-month" style="background:#dbeafe; color:#1e40af; font-size:8.5px; padding:1px 4px; border-radius:3px; font-weight:700;">เปิดบันทึก</span>';
      } else {
        badgeHtml = '<span class="badge-double-month" style="background:#dcfce7; color:#065f46; font-size:8.5px; padding:1px 4px; border-radius:3px; font-weight:700;">ทะลาย 18-20 ⭐</span>';
      }
    } else {
      badgeHtml = hasDouble ? `<span class="badge-double-month" title="มี 2 ทะลายในรอบ 21 วัน">2 ทะลาย</span>` : '';
    }

    let rowSum = 0;
    let bunchCells = '';

    for (let b = 1; b <= 20; b++) {
      const key = `${b}_${m}`;
      const val = matrixMap[key] !== undefined && matrixMap[key] !== null ? matrixMap[key] : '';
      if (val !== '' && !isMonthDisabled) rowSum += Number(val);
      const isSpotlight = isYear2569
        ? (m === 11 ? (b === 16 || b === 17 || b === 18) : (b >= 18 && b <= 20))
        : (bunchScheduledMonth[b] === m);

      if (isMonthDisabled) {
        bunchCells += `
          <td class="matrix-cell cell-disabled-2569" data-bunch="${b}" data-month="${m}" style="background:#f1f5f9 !important; cursor:not-allowed;" title="ปี 2569: ไม่เปิดให้กรอกเดือน ม.ค. - ต.ค. (เริ่มเก็บ พ.ย. - ธ.ค.)">
            <input 
              type="text" 
              class="matrix-input matrix-input-disabled" 
              data-bunch="${b}" 
              data-month="${m}" 
              value="" 
              placeholder="—"
              disabled
              readonly
              tabindex="-1"
              style="background:#e2e8f0 !important; border-color:#cbd5e1 !important; color:#94a3b8 !important; cursor:not-allowed !important; pointer-events:none !important; opacity:0.6 !important;"
            />
          </td>
        `;
      } else {
        bunchCells += `
          <td class="matrix-cell ${isSpotlight ? 'cycle-spotlight' : ''}" data-bunch="${b}" data-month="${m}" title="${isSpotlight ? `รอบเก็บเกี่ยว: ทะลาย ${b} ตกเดือน ${MONTH_NAMES[m - 1]}` : ''}">
            <input 
              type="text" 
              inputmode="numeric"
              pattern="[0-9]*"
              class="matrix-input ${val ? 'has-val' : ''} ${!canEditPlot ? 'matrix-input-readonly' : ''}" 
              data-bunch="${b}" 
              data-month="${m}" 
              value="${val}" 
              placeholder="${isSpotlight ? '•' : '-'}"
              autocomplete="off"
              ${!canEditPlot ? 'disabled readonly tabindex="-1" style="cursor:not-allowed !important; background:#f8fafc;"' : 'onfocus="this.select()" oninput="window.chalOnMatrixInput(this)"'}
              title="${!canEditPlot ? 'โหมดดูอย่างเดียว (แปลงนี้อยู่นอกพื้นที่รับผิดชอบ)' : (isSpotlight ? `รอบเก็บเกี่ยว: ทะลาย ${b} ตกเดือน ${MONTH_NAMES[m - 1]}` : '')}"
            />
          </td>
        `;
      }
    }

    const rowCells = `
      <td class="matrix-sticky-col matrix-month-label ${isMonthDisabled ? 'month-disabled-label' : ''}" data-month="${m}" style="${isMonthDisabled ? 'background:#f1f5f9; color:#94a3b8;' : ''}">
        <div class="month-title-group">
          <strong style="${isMonthDisabled ? 'color:#94a3b8;' : ''}">${MONTH_NAMES[m - 1]}</strong>
          ${badgeHtml}
        </div>
      </td>
      ${bunchCells}
    `;
    rowsHtml += `<tr class="matrix-row-month ${isMonthDisabled ? 'month-row-disabled' : ''}" data-month="${m}" style="${isMonthDisabled ? 'background:#f8fafc;' : ''}">${rowCells}</tr>`;
  }

  // Pre-calculate bunch sums
  let grandTotal = 0;
  const bunchSums = new Array(21).fill(0);
  for (let b = 1; b <= 20; b++) {
    let bSum = 0;
    for (let m = 1; m <= 12; m++) {
      const key = `${b}_${m}`;
      if (matrixMap[key]) bSum += Number(matrixMap[key]);
    }
    bunchSums[b] = bSum;
    grandTotal += bSum;
  }

  // Summary row at bottom: "จำนวนผลที่เก็บเกี่ยว"
  let footerCells = `
    <td class="matrix-sticky-col font-bold text-success matrix-footer-label">
      <span>รวม</span> <span id="chalMatrixGrandTotal" class="matrix-grand-total">(${grandTotal.toLocaleString()} ผล)</span>
    </td>
  `;
  for (let b = 1; b <= 20; b++) {
    const bSum = bunchSums[b];
    footerCells += `<td class="matrix-bunch-sum font-bold" data-bunch="${b}" id="bSum_${b}">${bSum > 0 ? bSum : '-'}</td>`;
  }

  container.innerHTML = `
    <table class="matrix-table">
      <thead>${headerHtml}</thead>
      <tbody>${rowsHtml}</tbody>
      <tfoot>
        <tr class="matrix-footer-row">${footerCells}</tr>
      </tfoot>
    </table>
    <div class="month-chart" id="chalMonthChart"></div>
  `;
  refreshMonthChart(matrixMap);

  // Interactive hover: month row <-> month bar <-> bunch headers
  const setHl = (m, on) => {
    if (!m) return;
    container.querySelector(`.matrix-row-month[data-month="${m}"]`)?.classList.toggle('highlight-month-row', on);
    container.querySelector(`.month-bar[data-month="${m}"]`)?.classList.toggle('highlight-month', on);
    container.querySelectorAll(`.matrix-input.has-val[data-month="${m}"]`).forEach((inp) => {
      container.querySelector(`.matrix-th-bunch[data-bunch="${inp.dataset.bunch}"]`)?.classList.toggle('highlight-bunch-th', on);
    });
  };
  let hlMonth = null;
  container.onmouseover = (e) => {
    const el = e.target.closest('.matrix-row-month, .month-bar');
    const m = el ? el.dataset.month : null;
    if (m === hlMonth) return;
    setHl(hlMonth, false);
    hlMonth = m;
    setHl(m, true);
  };
  container.onmouseleave = () => {
    setHl(hlMonth, false);
    hlMonth = null;
  };

  // Render timeline schedule
  renderTimelineSchedule(data, schedule);

  // Update Save / Action Buttons based on plot permissions
  ['chalBtnSaveTop', 'chalBtnSaveBottom', 'chalBtnSaveTimelineBottom', 'chalBtnAutoProject', 'chalBtnApplyBaseline2569'].forEach((btnId) => {
    const btn = cel(btnId);
    if (btn) {
      btn.disabled = !canEditPlot;
      btn.style.opacity = canEditPlot ? '1' : '0.55';
      btn.style.cursor = canEditPlot ? 'pointer' : 'not-allowed';
    }
  });

  if (!canEditPlot && currentPlot) {
    const statusText = cel('chalSaveStatusText');
    if (statusText) {
      statusText.innerHTML = `<span style="color:#b45309;">🔒 โหมดดูอย่างเดียว (แปลงนี้อยู่นอกเขตรับผิดชอบ — ท่านมีสิทธิ์บันทึกเฉพาะ ${escapeHtml(chalState.user?.district_name || chalState.user?.province_label)})</span>`;
    }
  }
}

// 12 month bars: height = month total, chips = bunches that fall in that month. Rebuilt on every input.
function refreshMonthChart(matrixMap) {
  const el = cel('chalMonthChart');
  if (!el) return;
  const months = [];
  for (let m = 1; m <= 12; m++) {
    const bunches = [];
    let sum = 0;
    for (let b = 1; b <= 20; b++) {
      const v = Number(matrixMap[`${b}_${m}`]) || 0;
      if (v > 0) { bunches.push(b); sum += v; }
    }
    months.push({ m, bunches, sum });
  }
  const max = Math.max(...months.map((x) => x.sum), 1);
  el.innerHTML = months.map(({ m, bunches, sum }) => `
    <div class="month-bar ${sum > 0 ? 'has-val' : ''}" data-month="${m}" onclick="window.chalFocusBunchCell(${bunches[0] || 0}, ${m})"
         title="${MONTH_NAMES[m - 1]}: ${sum} ผล${bunches.length ? ' (ทะลาย ' + bunches.join(', ') + ')' : ''} — คลิกเพื่อแก้ไข">
      <span class="month-bar-val">${sum > 0 ? sum.toLocaleString() : '-'}</span>
      <div class="month-bar-track"><div class="month-bar-fill" style="height:${sum > 0 ? Math.max(4, Math.round((sum / max) * 100)) : 0}%"></div></div>
      <strong class="month-bar-name">${MONTH_NAMES[m - 1]}</strong>
      <span class="month-bar-chips">${bunches.length ? bunches.map((b) => `ท.${b}`).join(' ') : '&nbsp;'}</span>
    </div>`).join('');
}

function renderTimelineSchedule(data, schedule) {
  const container = cel('chalTimelineSchedule');
  if (!container) return;

  const matrixMap = data?.matrixMap || {};
  if (!schedule) {
    const startDateStr = cel('chalCycleStartDate')?.value || chalState.cycleStartDate || DEFAULT_CYCLE_START;
    const interval = Number(cel('chalCycleInterval')?.value) || chalState.cycleInterval || 21;
    schedule = get21DaySchedule(startDateStr, interval, 20);
  }

  // ปีเริ่มต้นรอบ (พ.ศ.) ใช้กำหนด badge "ในรอบปี" / "ข้ามปี" ให้ตรงกับปีที่ตั้งไว้เสมอ
  const startYearBE = (schedule[0]?.year ?? new Date().getFullYear()) + BE_OFFSET;

  // Pre-calculate grand total for percentage calculations
  let grandTotal = 0;
  const bunchData = schedule.map((item) => {
    let val = matrixMap[`${item.bunch_no}_${item.month}`];
    let actualMonth = item.month;
    if (val === undefined || val === '') {
      for (let m = 1; m <= 12; m++) {
        if (matrixMap[`${item.bunch_no}_${m}`] !== undefined && matrixMap[`${item.bunch_no}_${m}`] !== '') {
          val = matrixMap[`${item.bunch_no}_${m}`];
          actualMonth = m;
          break;
        }
      }
    }
    const numVal = (val !== undefined && val !== null && val !== '') ? Number(val) : 0;
    grandTotal += numVal;
    return {
      item,
      val: val !== undefined && val !== null ? val : '',
      numVal,
      actualMonth,
    };
  });

  let runningTotal = 0;
  const rowsHtml = bunchData.map(({ item, val, numVal, actualMonth }) => {
    runningTotal += numVal;
    const isDouble = item.isDoubleMonth;
    const isCrossYear = item.year > (schedule[0]?.year ?? item.year);
    const isMonthDisabled = (chalState.forecastYear === 2569) && actualMonth < 11;
    const pct = grandTotal > 0 && numVal > 0 ? ((numVal / grandTotal) * 100).toFixed(1) : 0;

    let cycleBadge = '';
    if (chalState.forecastYear === 2569) {
      if (actualMonth >= 11) {
        cycleBadge = `<span class="badge-double-month" style="background:#dcfce7; color:#065f46;">เก็บปลายปี 69 ⭐</span>`;
      } else {
        cycleBadge = `<span class="badge-cycle-single" style="background:#f1f5f9; color:#94a3b8;">นอกช่วงปี 69</span>`;
      }
    } else if (isDouble && item.occurrenceInMonth === 2) {
      cycleBadge = `<span class="badge-double-month" title="มี 2 ทะลายในเดือนนี้">รอบที่ 2 (2 ทะลาย/เดือน ⭐)</span>`;
    } else if (isDouble && item.occurrenceInMonth === 1) {
      cycleBadge = `<span class="badge-cycle-single">รอบที่ 1</span>`;
    } else {
      cycleBadge = `<span class="badge-cycle-single">รอบปกติ</span>`;
    }

    const statusBadge = (chalState.forecastYear === 2569)
      ? (actualMonth >= 11 ? `<span class="badge-status-inyear" style="background:#ecfdf5; color:#065f46;">🍂 บันทึกปลายปี 69</span>` : `<span class="badge-status-cross" style="background:#f1f5f9; color:#94a3b8; border-color:#cbd5e1;">🔒 ม.ค.-ต.ค. ปิด</span>`)
      : (isCrossYear
        ? `<span class="badge-status-cross">⏩ ข้ามปี ${startYearBE + 1}</span>`
        : `<span class="badge-status-inyear">🌿 ในรอบปี ${startYearBE}</span>`);

    return `
      <tr class="${isDouble ? 'is-double-row' : ''} ${isCrossYear ? 'is-cross-year-row' : ''}" data-bunch="${item.bunch_no}" data-month="${actualMonth}">
        <td class="text-center font-bold">
          <span class="tree-badge">${item.bunch_no}</span>
        </td>
        <td class="text-left">
          <span class="timeline-date-cell">📅 ${item.thaiDate}</span>
        </td>
        <td class="text-left">
          <strong>${MONTH_NAMES[item.month - 1]}</strong>
          <small class="text-muted" style="margin-left:4px;">${item.year + 543}</small>
        </td>
        <td class="text-left">
          ${cycleBadge}
        </td>
        <td class="text-center">
          <span class="badge-interval">+${chalState.cycleInterval || 21} วัน</span>
        </td>
        <td class="text-center">
          ${isMonthDisabled ? `
            <input 
              type="text" 
              class="matrix-input timeline-fruit-input" 
              disabled 
              readonly 
              tabindex="-1" 
              value="" 
              placeholder="—" 
              style="background:#e2e8f0; color:#94a3b8; cursor:not-allowed; opacity:0.6;" 
            />
          ` : `
            <input 
              type="text" 
              inputmode="numeric" 
              pattern="[0-9]*" 
              class="matrix-input timeline-fruit-input ${val ? 'has-val' : ''}" 
              data-bunch="${item.bunch_no}" 
              data-month="${actualMonth}" 
              value="${val}" 
              placeholder="-" 
              autocomplete="off" 
              onfocus="this.select()" 
              onkeydown="if(event.key==='Enter'||event.key==='ArrowDown'){event.preventDefault();const n=document.querySelector(\`.timeline-fruit-input[data-bunch='\${Number(this.dataset.bunch)+1}']\`);if(n){n.focus();n.select();}}else if(event.key==='ArrowUp'){event.preventDefault();const p=document.querySelector(\`.timeline-fruit-input[data-bunch='\${Number(this.dataset.bunch)-1}']\`);if(p){p.focus();p.select();}}"
              oninput="window.chalOnTimelineInput(this)" 
            />
          `}
        </td>
        <td class="text-right">
          <strong class="timeline-cumul-val text-success">${runningTotal > 0 ? runningTotal.toLocaleString() : '-'}</strong> <small class="text-muted">ผล</small>
        </td>
        <td class="text-left">
          <div class="timeline-progress-cell">
            <div class="timeline-progress-track">
              <div class="timeline-progress-fill" style="width: ${pct}%;"></div>
            </div>
            <span class="timeline-progress-text">${pct > 0 ? `${pct}%` : '-'}</span>
          </div>
        </td>
        <td class="text-center">
          ${statusBadge}
        </td>
      </tr>
    `;
  }).join('');

  const avgPerBunch = grandTotal > 0 ? (grandTotal / 20).toFixed(1) : '-';

  // นับจำนวนทะลาย "ในรอบปี" / "ข้ามปี" จากปีจริงของแต่ละแถว (ไม่ hardcode)
  const startYearCE = schedule[0]?.year ?? new Date().getFullYear();
  const inYearCount = schedule.filter((s) => s.year === startYearCE).length;
  const crossYearCount = schedule.length - inYearCount;
  const crossYearLabel = crossYearCount > 0
    ? ` / ข้ามปี ${startYearBE + 1}: ${crossYearCount} ทะลาย`
    : '';

  container.innerHTML = `
    <table class="data-table timeline-table">
      <thead>
        <tr>
          <th style="width:75px;" class="text-center">ทะลายที่</th>
          <th style="width:160px;" class="text-left">วันที่คาดการณ์เก็บเกี่ยว</th>
          <th style="width:140px;" class="text-left">เดือนที่ตก</th>
          <th style="width:190px;" class="text-left">รอบการตัดในเดือน</th>
          <th style="width:90px;" class="text-center">ระยะห่าง</th>
          <th style="width:130px;" class="text-center">ผลคาดการณ์ (ลูก)</th>
          <th style="width:130px;" class="text-right">ผลสะสม (ลูก)</th>
          <th style="width:160px;" class="text-left">สัดส่วน (%)</th>
          <th style="width:130px;" class="text-center">สถานะรอบ</th>
        </tr>
      </thead>
      <tbody>
        ${rowsHtml}
      </tbody>
      <tfoot>
        <tr class="timeline-footer-row font-bold">
          <td colspan="5" class="text-left" style="padding-left:16px;">
            <span>รวมทั้งหมด ${schedule.length} ทะลาย (ในรอบปี ${startYearBE}: ${inYearCount} ทะลาย${crossYearLabel})</span>
          </td>
          <td class="text-center">
            <strong id="chalTimelineGrandTotal" class="text-success" style="font-size:15px;">${grandTotal > 0 ? grandTotal.toLocaleString() : '-'}</strong> <small>ลูก</small>
          </td>
          <td class="text-right">
            <strong id="chalTimelineCumulTotal" class="text-success">${runningTotal > 0 ? runningTotal.toLocaleString() : '-'}</strong> <small>ลูก</small>
          </td>
          <td class="text-left">
            <span class="text-muted small">${grandTotal > 0 ? '100.0%' : '-'}</span>
          </td>
          <td class="text-center">
            <span id="chalTimelineAvgPerBunch" class="text-primary small font-bold">เฉลี่ย ${avgPerBunch} ลูก/ทะลาย</span>
          </td>
        </tr>
      </tfoot>
    </table>
  `;
}

function updateTimelineTableCalculations() {
  const table = document.querySelector('.timeline-table');
  if (!table) return;

  const matrixMap = chalState.forecastData?.matrixMap || {};
  let grandTotal = 0;
  const bunchVals = new Array(21).fill(0);

  for (let b = 1; b <= 20; b++) {
    for (let m = 1; m <= 12; m++) {
      const v = Number(matrixMap[`${b}_${m}`]) || 0;
      if (v > 0) {
        bunchVals[b] = v;
        break;
      }
    }
    grandTotal += bunchVals[b];
  }

  let running = 0;
  for (let b = 1; b <= 20; b++) {
    const v = bunchVals[b];
    running += v;
    const row = table.querySelector(`tr[data-bunch="${b}"]`);
    if (row) {
      const cumulEl = row.querySelector('.timeline-cumul-val');
      if (cumulEl) cumulEl.textContent = running > 0 ? running.toLocaleString() : '-';

      const pct = grandTotal > 0 && v > 0 ? ((v / grandTotal) * 100).toFixed(1) : 0;
      const fillEl = row.querySelector('.timeline-progress-fill');
      if (fillEl) fillEl.style.width = `${pct}%`;
      const textEl = row.querySelector('.timeline-progress-text');
      if (textEl) textEl.textContent = pct > 0 ? `${pct}%` : '-';
    }
  }

  const grandEl = cel('chalTimelineGrandTotal');
  if (grandEl) grandEl.textContent = grandTotal > 0 ? grandTotal.toLocaleString() : '-';

  const cumulTotalEl = cel('chalTimelineCumulTotal');
  if (cumulTotalEl) cumulTotalEl.textContent = grandTotal > 0 ? grandTotal.toLocaleString() : '-';

  const avgEl = cel('chalTimelineAvgPerBunch');
  if (avgEl) {
    avgEl.textContent = grandTotal > 0 ? `เฉลี่ย ${(grandTotal / 20).toFixed(1)} ลูก/ทะลาย` : 'เฉลี่ย - ลูก/ทะลาย';
  }
}

window.chalOnMatrixInput = (input) => {
  const isYear2569 = (chalState.forecastYear === 2569);
  const month = Number(input.dataset.month);
  if (isYear2569 && month < 11) {
    input.value = '';
    return;
  }
  input.value = input.value.replace(/[^0-9]/g, '');
  const val = input.value;
  const bunch = Number(input.dataset.bunch);

  input.classList.toggle('has-val', Number(val) > 0);

  if (!chalState.forecastData) chalState.forecastData = {};
  if (!chalState.forecastData.matrixMap) chalState.forecastData.matrixMap = {};

  // Rule: 1 bunch only ever belongs to 1 harvest month per tree!
  // If setting a positive count, clear this bunch in all other months
  if (val && Number(val) > 0) {
    for (let m = 1; m <= 12; m++) {
      if (m !== month) {
        chalState.forecastData.matrixMap[`${bunch}_${m}`] = '';
        const otherInp = document.querySelector(`#chalMatrixTableWrap .matrix-input[data-bunch="${bunch}"][data-month="${m}"]`);
        if (otherInp) {
          otherInp.value = '';
          otherInp.classList.remove('has-val');
        }
      }
    }
    chalState.forecastData.matrixMap[`${bunch}_${month}`] = Number(val);
  } else {
    chalState.forecastData.matrixMap[`${bunch}_${month}`] = '';
  }

  // Synchronize to timeline view input
  const timelineInp = document.querySelector(`.timeline-fruit-input[data-bunch="${bunch}"]`);
  if (timelineInp) {
    timelineInp.value = val;
    timelineInp.dataset.month = String(month);
    timelineInp.classList.toggle('has-val', Number(val) > 0);
  }

  recalculateAllForecastSums();
  updateSaveStatus('dirty');
  triggerDebouncedAutoSave();
};

window.chalOnTimelineInput = (input) => {
  const isYear2569 = (chalState.forecastYear === 2569);
  const month = Number(input.dataset.month);
  if (isYear2569 && month < 11) {
    input.value = '';
    return;
  }
  input.value = input.value.replace(/[^0-9]/g, '');
  const val = input.value;
  const bunch = Number(input.dataset.bunch);

  input.classList.toggle('has-val', Number(val) > 0);

  if (!chalState.forecastData) chalState.forecastData = {};
  if (!chalState.forecastData.matrixMap) chalState.forecastData.matrixMap = {};

  // Clear other months for this bunch in matrixMap & matrix table
  for (let m = 1; m <= 12; m++) {
    if (m !== month) {
      chalState.forecastData.matrixMap[`${bunch}_${m}`] = '';
      const otherInp = document.querySelector(`#chalMatrixTableWrap .matrix-input[data-bunch="${bunch}"][data-month="${m}"]`);
      if (otherInp) {
        otherInp.value = '';
        otherInp.classList.remove('has-val');
      }
    }
  }

  chalState.forecastData.matrixMap[`${bunch}_${month}`] = val ? Number(val) : '';

  // Synchronize to matrix view input
  const matrixInp = document.querySelector(`#chalMatrixTableWrap .matrix-input[data-bunch="${bunch}"][data-month="${month}"]`);
  if (matrixInp) {
    matrixInp.value = val;
    matrixInp.classList.toggle('has-val', Number(val) > 0);
  }

  recalculateAllForecastSums();
};

function recalculateAllForecastSums() {
  const matrixMap = chalState.forecastData?.matrixMap || {};

  // Recalculate row sums (months)
  const monthlyTotals = new Array(12).fill(0);
  for (let m = 1; m <= 12; m++) {
    let rowSum = 0;
    for (let b = 1; b <= 20; b++) {
      const v = Number(matrixMap[`${b}_${m}`]) || 0;
      rowSum += v;
    }
    monthlyTotals[m - 1] = rowSum;
  }

  // Recalculate column sums (bunches)
  let total = 0;
  const bunchSums = new Array(21).fill(0);
  for (let b = 1; b <= 20; b++) {
    let bSum = 0;
    for (let m = 1; m <= 12; m++) {
      bSum += Number(matrixMap[`${b}_${m}`]) || 0;
    }
    bunchSums[b] = bSum;
    total += bSum;
    const bSumEl = cel(`bSum_${b}`);
    if (bSumEl) bSumEl.textContent = bSum > 0 ? bSum : '-';
  }

  refreshMonthChart(matrixMap);

  const isYear2569 = (chalState.forecastYear === 2569);
  const grandEl = cel('chalMatrixGrandTotal');
  if (grandEl) {
    grandEl.textContent = total > 0 
      ? (isYear2569 ? `(${total.toLocaleString()} ผล ปลายปี 69)` : `(${total.toLocaleString()} ผล)`) 
      : '';
  }

  // Update KPI cards
  const treeTotalValEl = cel('chalTreeTotalVal');
  if (treeTotalValEl) {
    treeTotalValEl.textContent = isYear2569 ? `${total.toLocaleString()} ผล (ปลายปี 2569)` : `${total.toLocaleString()} ผล/ปี`;
  }

  const avgBunchEl = cel('chalTreeAvgBunchVal');
  if (avgBunchEl) {
    const activeBunches = bunchSums.filter((s, idx) => idx > 0 && s > 0).length;
    const divisor = isYear2569 ? Math.max(1, activeBunches) : 20;
    avgBunchEl.textContent = total > 0 ? `${(total / divisor).toFixed(1)} ผล/ทะลาย` : '-';
  }

  const plot = chalState.plots.find((p) => p.id === chalState.selectedPlotId);
  const treesPerRai = plot ? (plot.trees_per_rai || 35) : 35;
  const prodArea = plot ? (plot.productive_area_rai || 1) : 1;
  const estPlotTotal = Math.round(total * treesPerRai * prodArea);
  const plotEstEl = cel('chalPlotEstimatedYield');
  if (plotEstEl) {
    plotEstEl.textContent = isYear2569 
      ? `${estPlotTotal.toLocaleString()} ผล (ปลายปี 2569)` 
      : `${estPlotTotal.toLocaleString()} ผล/แปลง/ปี`;
  }

  const bTotalEl = cel('chalBottomGrandTotal');
  if (bTotalEl) bTotalEl.textContent = `${total.toLocaleString()} ผล`;
  const tTimelineTotalEl = cel('chalTimelineBottomGrandTotal');
  if (tTimelineTotalEl) tTimelineTotalEl.textContent = `${total.toLocaleString()} ผล`;

  if (chalState.forecastData) {
    chalState.forecastData.treeTotal = total;
    chalState.forecastData.monthlyTotals = monthlyTotals;
  }

  // Live comparison against 2569 Baseline
  const b = chalState.forecastData?.baseline2569;
  const badgeEl = cel('chalBaselineComparisonBadge');
  const diffEl = cel('chalBaselineComparisonDiff');
  if (b && badgeEl) {
    if (estPlotTotal > 0 && b.totalAnnualYield > 0) {
      const diff = estPlotTotal - b.totalAnnualYield;
      const diffPct = Math.round((diff / b.totalAnnualYield) * 100);
      const isAbove = diffPct >= 0;
      badgeEl.textContent = isAbove ? `+${diffPct}% เหนือเกณฑ์ 69` : `${diffPct}% ต่ำกว่าเกณฑ์ 69`;
      badgeEl.style.color = isAbove ? '#16a34a' : '#d97706';
      if (diffEl) {
        diffEl.textContent = `ผลนับจริง: ${estPlotTotal.toLocaleString()} vs ฐาน: ${b.totalAnnualYield.toLocaleString()} (ต่าง ${Math.abs(diff).toLocaleString()} ผล)`;
      }
    } else {
      badgeEl.textContent = 'รอผลการนับจริง';
      badgeEl.style.color = '#6b7280';
      if (diffEl) diffEl.textContent = '(ใช้ฐาน 69 เป็นตัวเลขประมาณการล่วงหน้า)';
    }
  }

  updateTimelineTableCalculations();
}

window.chalApplyBaseline2569ToTimeline = () => {
  const b = chalState.forecastData?.baseline2569;
  if (!b) {
    alert('ไม่พบข้อมูลฐานสถิติปี 2569 ของแปลงนี้');
    return;
  }

  const startDateStr = cel('chalCycleStartDate')?.value || DEFAULT_CYCLE_START;
  const interval = Number(cel('chalCycleInterval')?.value) || 21;
  const schedule = get21DaySchedule(startDateStr, interval, 20);

  // Expected fruits per tree across ~18 bunches per year based on 2569 official yield
  const annualTreeYield = b.yieldPerTree > 0 ? b.yieldPerTree : (b.totalAnnualYield / Math.max(1, (b.productiveAreaRai * (b.treesPerRai || 35))));
  const baseFruitPerBunch = Math.max(5, Math.round(annualTreeYield / 18));

  // Seasonality multiplier map from official 2569 monthly percentages
  const monthMap = {};
  if (Array.isArray(b.monthlyDistribution)) {
    b.monthlyDistribution.forEach((m) => {
      monthMap[m.month] = m.percent;
    });
  }

  // Clear existing matrix inputs
  document.querySelectorAll('.matrix-input').forEach((inp) => {
    inp.value = '';
    inp.classList.remove('has-val');
  });

  if (!chalState.forecastData) chalState.forecastData = {};
  chalState.forecastData.matrixMap = {};

  // Distribute based on 2569 seasonality
  for (const s of schedule) {
    const monthPct = monthMap[s.month] || (100 / 12);
    const multiplier = monthPct / (100 / 12);
    const bunchFruits = Math.max(3, Math.round(baseFruitPerBunch * multiplier));

    chalState.forecastData.matrixMap[`${s.bunch_no}_${s.month}`] = bunchFruits;
    const inp = document.querySelector(`.matrix-input[data-bunch="${s.bunch_no}"][data-month="${s.month}"]`);
    if (inp) {
      inp.value = bunchFruits;
      inp.classList.add('has-val');
    }
  }

  recalculateAllForecastSums();
  if (chalState.forecastViewMode === 'timeline') {
    renderTimelineSchedule(chalState.forecastData, schedule);
  } else {
    renderMatrixGrid(chalState.forecastData);
  }

  const sampleMode = b.isDemo === true || window.COCONUT_DEMO_MODE === true;
  const baselineLabel = sampleMode ? 'ข้อมูลจำลองสำหรับสาธิต' : `เกณฑ์ทางการ อ.${b.districtName}`;
  const distributionLabel = sampleMode ? 'สัดส่วนตัวอย่าง 12 เดือน' : 'สัดส่วนฤดูกาล 12 เดือน';
  alert(`⚡ นำฐานสถิติปี 2569 เป็นตัวตั้งต้นสำเร็จ!\n\n• อ้างอิง${baselineLabel}: ${b.yieldPerRai.toLocaleString()} ผล/ไร่/ปี\n• เฉลี่ยต้นนี้ประมาณ ${baseFruitPerBunch} ผล/ทะลาย (กระจายตาม${distributionLabel})\n• สามารถปรับแก้ตัวเลขตามการนับจริงหน้างาน แล้วกด "💾 บันทึกข้อมูลคาดการณ์" ได้เลย`);
};

window.chalAutoProject21Days = () => {
  const startDateStr = cel('chalCycleStartDate')?.value || DEFAULT_CYCLE_START;
  const interval = Number(cel('chalCycleInterval')?.value) || 21;
  const avgFruits = Number(cel('chalCycleAvgFruits')?.value) || 12;

  chalState.cycleStartDate = startDateStr;
  chalState.cycleInterval = interval;
  chalState.cycleAvgFruits = avgFruits;

  const schedule = get21DaySchedule(startDateStr, interval, 20);

  // Clear all matrix inputs for this tree
  document.querySelectorAll('.matrix-input').forEach((inp) => {
    inp.value = '';
    inp.classList.remove('has-val');
  });

  if (!chalState.forecastData) chalState.forecastData = {};
  chalState.forecastData.matrixMap = {};

  // Check if year 2569
  if (chalState.forecastYear === 2569) {
    // In Year 2569: Start recording in late year (พ.ย. - ธ.ค.) for late bunches (18-20)
    const lateBunches = [
      { bunch: 18, month: 11, fruits: avgFruits },
      { bunch: 19, month: 12, fruits: avgFruits },
      { bunch: 20, month: 12, fruits: avgFruits },
    ];
    for (const item of lateBunches) {
      chalState.forecastData.matrixMap[`${item.bunch}_${item.month}`] = item.fruits;
      const inp = document.querySelector(`#chalMatrixTableWrap .matrix-input[data-bunch="${item.bunch}"][data-month="${item.month}"]`);
      if (inp) {
        inp.value = item.fruits;
        inp.classList.add('has-val');
      }
    }
    recalculateAllForecastSums();
    updateSaveStatus('dirty');
    renderTimelineSchedule(chalState.forecastData, schedule);
    alert(`⚡ จัดรอบตัดปี 2569 สำเร็จ!\n\n• บันทึกเฉพาะช่วงปลายปี: เดือน พ.ย. และ ธ.ค. (ทะลายที่ 18, 19, 20 รวม 3 ทะลาย เฉลี่ย ${avgFruits} ผล/ทะลาย)\n• เดือน ม.ค. - ต.ค. ปิดไม่ให้กรอก\n• ยอดรวมบันทึกปลายปี: ${(avgFruits * 3).toLocaleString()} ผล\n• กด "💾 บันทึกข้อมูลคาดการณ์" เพื่อบันทึกข้อมูล`);
    return;
  }

  // Fill in according to 21-day schedule
  for (const s of schedule) {
    chalState.forecastData.matrixMap[`${s.bunch_no}_${s.month}`] = avgFruits;
    const inp = document.querySelector(`.matrix-input[data-bunch="${s.bunch_no}"][data-month="${s.month}"]`);
    if (inp) {
      inp.value = avgFruits;
      inp.classList.add('has-val');
    }
  }

  recalculateAllForecastSums();
  updateSaveStatus('dirty');
  renderTimelineSchedule(chalState.forecastData, schedule);

  const doubleMonths = [...new Set(schedule.filter(s => s.isDoubleMonth).map(s => MONTH_NAMES[s.month - 1]))];

  alert(`⚡ จัดรอบตัด 21 วันอัตโนมัติสำเร็จ!\n\n• ทะลายที่ 1-20 ได้รับการจัดวันตัดห่างกันทีละ ${interval} วัน\n• ใน 1 ปี (365 วัน) จะเก็บเกี่ยวได้ 18 ทะลาย\n• มี ${doubleMonths.length} เดือนที่มีรอบเก็บ 2 ทะลาย (${doubleMonths.join(', ')})\n• ยอดคาดการณ์รวมต้นนี้: ${(avgFruits * 18).toLocaleString()} - ${(avgFruits * 20).toLocaleString()} ผล/ปี`);
};

window.chalSwitchForecastView = (mode) => {
  chalState.forecastViewMode = mode;
  const btnMatrix = cel('chalViewBtnMatrix');
  const btnTimeline = cel('chalViewBtnTimeline');
  const matrixWrap = cel('chalMatrixViewWrap');
  const timelineWrap = cel('chalTimelineViewWrap');

  if (mode === 'timeline') {
    btnMatrix?.classList.remove('active');
    btnTimeline?.classList.add('active');
    if (matrixWrap) matrixWrap.hidden = true;
    if (timelineWrap) timelineWrap.hidden = false;
    if (chalState.forecastData) {
      renderTimelineSchedule(chalState.forecastData);
    }
  } else {
    btnMatrix?.classList.add('active');
    btnTimeline?.classList.remove('active');
    if (matrixWrap) matrixWrap.hidden = false;
    if (timelineWrap) timelineWrap.hidden = true;
  }
};

function renderForecastKPIs(data) {
  const plot = data.plot;
  const summary = data.plotSummary || {};
  const isYear2569 = (chalState.forecastYear === 2569);

  cel('chalTreeTotalVal').textContent = isYear2569
    ? `${(data.treeTotal || 0).toLocaleString()} ผล (ปลายปี 2569)`
    : `${(data.treeTotal || 0).toLocaleString()} ผล/ปี`;

  cel('chalTreeAvgBunchVal').textContent = data.treeTotal > 0
    ? (isYear2569 ? `${(data.treeTotal / 3).toFixed(1)} ผล/ทะลาย (ปลายปี)` : `${(data.treeTotal / 20).toFixed(1)} ผล/ทะลาย`)
    : '-';

  cel('chalPlotEstimatedYield').textContent = isYear2569
    ? `${(summary.estimatedPlotYieldPerYear || 0).toLocaleString()} ผล (ปลายปี 2569)`
    : `${(summary.estimatedPlotYieldPerYear || 0).toLocaleString()} ผล/แปลง/ปี`;
  cel('chalActiveTreesVal').textContent = `${summary.activeTreesCount || 0} จาก ${summary.totalTrees || 35} ต้น`;

  const activePointsSub = cel('chalActivePointsSub');
  if (activePointsSub) {
    activePointsSub.textContent = `(${summary.activePointsWithData || 0} จาก 7 จุดมีข้อมูล, สมบูรณ์ครบ 5 ต้นแล้ว ${summary.activePointsCompleted || 0} จุด)`;
  }

  renderBaseline2569Section(data);
}

function renderBaseline2569Section(data) {
  const b = data?.baseline2569;
  const box = cel('chalBaselineBox');
  if (!box) return;

  if (!b) {
    box.style.display = 'none';
    return;
  }
  box.style.display = '';

  const metaEl = cel('chalBaselinePlotMeta');
  if (metaEl) {
    metaEl.textContent = b.isDemo === true
      ? `${b.source} (${b.districtName || 'อำเภอ'}, จ.${b.provinceName || 'จังหวัด'})`
      : `อ้างอิงสถิติผลผลิตทางการรายอำเภอ ปี 2569 ของกรมส่งเสริมการเกษตร (${b.districtName || 'อำเภอ'}, จ.${b.provinceName || 'จังหวัด'})`;
  }

  const yieldRaiEl = cel('chalBaselineYieldRaiVal');
  if (yieldRaiEl) yieldRaiEl.textContent = `${(b.yieldPerRai || 0).toLocaleString()} ผล/ไร่/ปี`;

  // Populate District Dropdown with all districts in province
  const districtSelect = cel('chalBaselineDistrictSelect');
  if (districtSelect && Array.isArray(b.availableDistricts) && b.availableDistricts.length > 0) {
    districtSelect.innerHTML = b.availableDistricts.map((d) => {
      const isSel = (d.districtName === b.districtName) ? 'selected' : '';
      return `<option value="${escapeHtml(d.districtName)}" ${isSel}>อ.${escapeHtml(d.districtName)} (${d.yieldPerRai.toLocaleString()} ผล/ไร่)</option>`;
    }).join('');

    districtSelect.onchange = (e) => {
      chalState.selectedDistrict = e.target.value;
      loadForecastMatrix();
    };
  }

  const dNameEl = cel('chalBaselineDistrictName');
  if (dNameEl) {
    dNameEl.textContent = b.isDemo === true
      ? `ข้อมูลจำลอง ${b.isDistrictLevel ? `อ.${b.districtName}` : b.provinceName}`
      : b.isDistrictLevel ? `เกณฑ์ทางการ อ.${b.districtName}` : `เกณฑ์ทางการ ${b.provinceName}`;
  }

  const annualEl = cel('chalBaselineAnnualYieldVal');
  if (annualEl) annualEl.textContent = `${(b.totalAnnualYield || 0).toLocaleString()} ผล/ปี`;

  const plotAreaEl = cel('chalBaselinePlotArea');
  if (plotAreaEl) {
    plotAreaEl.textContent = `(คำนวณจากพื้นที่ให้ผล ${(b.productiveAreaRai || 0).toLocaleString()} ไร่ × เกณฑ์ อ.${b.districtName} ${(b.yieldPerRai || 0).toLocaleString()} ผล/ไร่)`;
  }

  const perCutEl = cel('chalBaselinePerCutVal');
  if (perCutEl) perCutEl.textContent = `${(b.perCutCycleYield || 0).toLocaleString()} ผล/รอบ`;

  // Compare actual counted estimate with 2569 baseline
  const sampleYield = data?.plotSummary?.estimatedPlotYieldPerYear || 0;
  const badgeEl = cel('chalBaselineComparisonBadge');
  const diffEl = cel('chalBaselineComparisonDiff');

  if (sampleYield > 0 && b.totalAnnualYield > 0) {
    const diff = sampleYield - b.totalAnnualYield;
    const diffPct = Math.round((diff / b.totalAnnualYield) * 100);
    const isAbove = diffPct >= 0;
    if (badgeEl) {
      badgeEl.textContent = isAbove ? `+${diffPct}% เหนือเกณฑ์ 69` : `${diffPct}% ต่ำกว่าเกณฑ์ 69`;
      badgeEl.style.color = isAbove ? '#16a34a' : '#d97706';
    }
    if (diffEl) {
      diffEl.textContent = `ผลนับจริง: ${sampleYield.toLocaleString()} vs ฐาน: ${b.totalAnnualYield.toLocaleString()} (ต่าง ${Math.abs(diff).toLocaleString()} ผล)`;
    }
  } else {
    if (badgeEl) {
      badgeEl.textContent = 'รอผลการนับจริง';
      badgeEl.style.color = '#6b7280';
    }
    if (diffEl) {
      diffEl.textContent = '(ใช้ฐาน 69 เป็นตัวเลขประมาณการล่วงหน้า)';
    }
  }

  // Render 12 months grid
  const gridEl = cel('chalBaselineMonthlyGrid');
  if (gridEl && Array.isArray(b.monthlyDistribution)) {
    gridEl.innerHTML = b.monthlyDistribution.map((m) => `
      <div style="background:#f0fdf4; border:1px solid #bbf7d0; border-radius:6px; padding:6px; text-align:center;">
        <span style="font-size:11px; font-weight:700; color:#14532d; display:block;">${escapeHtml(m.monthName)}</span>
        <strong style="font-size:12px; color:#16a34a; display:block;">${m.percent}%</strong>
        <small style="font-size:10px; color:#4b5563;">${m.estimatedFruits.toLocaleString()} ผล</small>
      </div>
    `).join('');
  }
}

async function onSaveForecastMatrix() {
  if (autoSaveTimer) clearTimeout(autoSaveTimer);
  const plotId = cel('chalForecastPlotSelect')?.value || cel('chalPlotSelect')?.value || chalState.selectedPlotId;
  if (!plotId) {
    alert('กรุณาเลือกแปลงก่อนบันทึก');
    return;
  }

  const entries = [];
  const bunchMap = new Map();
  const harvestYear = Number(chalState.forecastYear || 2570);
  const isYear2569 = (harvestYear === 2569);

  // Query ONLY inputs from the 12-month matrix table to prevent duplicates from timeline
  document.querySelectorAll('#chalMatrixTableWrap .matrix-input').forEach((inp) => {
    if (inp.disabled) return;
    const bunch_no = Number(inp.dataset.bunch);
    const harvest_month = Number(inp.dataset.month);
    const fruit_count = Number(inp.value) || 0;
    if (isYear2569 && (harvest_month < 11 || harvest_month > 12)) return;
    if (fruit_count > 0) {
      bunchMap.set(bunch_no, { bunch_no, harvest_month, fruit_count });
    }
  });

  // Fallback: If table is not rendered or user worked strictly from timeline
  if (bunchMap.size === 0 && chalState.forecastData?.matrixMap) {
    for (let b = 1; b <= 20; b++) {
      for (let m = 1; m <= 12; m++) {
        if (isYear2569 && (m < 11 || m > 12)) continue;
        const count = Number(chalState.forecastData.matrixMap[`${b}_${m}`]) || 0;
        if (count > 0) {
          bunchMap.set(b, { bunch_no: b, harvest_month: m, fruit_count: count });
        }
      }
    }
  }

  let totalFruits = 0;
  for (const item of bunchMap.values()) {
    entries.push(item);
    totalFruits += item.fruit_count;
  }

  const currentTree = SAMPLE_TREES.find((t) => t.pos === chalState.selectedTreePos) || SAMPLE_TREES[0];
  const pointLabel = chalState.selectedPointLabel || 'จุดที่ 1';

  try {
    updateSaveStatus('saving');
    await chalApi('/api/challenge/forecast', {
      method: 'POST',
      body: JSON.stringify({
        plot_id: Number(plotId),
        tree_no: currentTree.no,
        tree_position: currentTree.pos,
        point_label: pointLabel,
        harvest_year: harvestYear,
        entries,
      }),
    });
    updateSaveStatus('saved');
    showToastNotification(
      'บันทึกข้อมูลเข้าระบบเรียบร้อยแล้ว!',
      `[${pointLabel} • ${currentTree.label} • ปี ${harvestYear}] รวม ${totalFruits.toLocaleString()} ผล เข้าตู้เอกสารฐานข้อมูลหลัก (Cloudflare D1) เรียบร้อยแล้ว`,
      'success'
    );
    await loadForecastMatrix();
  } catch (err) {
    updateSaveStatus('dirty');
    showToastNotification('บันทึกไม่สำเร็จ', err.message, 'error');
    alert('เกิดข้อผิดพลาดในการบันทึก: ' + err.message);
  }
}

window.chalSaveForecastMatrix = onSaveForecastMatrix;
window.chalClearForecastMatrix = onClearForecastMatrix;

function onClearForecastMatrix() {
  if (!confirm('ต้องการล้างค่าตัวเลขในตารางทั้งหมดของต้นนี้หรือไม่?')) return;
  document.querySelectorAll('.matrix-input').forEach((inp) => {
    inp.value = '';
    inp.classList.remove('has-val');
  });
  for (let m = 1; m <= 12; m++) {
    const el = cel(`mSum_${m}`);
    if (el) el.textContent = '-';
  }
  for (let b = 1; b <= 20; b++) {
    const el = cel(`bSum_${b}`);
    if (el) el.textContent = '-';
  }
  const grandEl = cel('chalMatrixGrandTotal');
  if (grandEl) grandEl.textContent = '0';
  const treeTotalValEl = cel('chalTreeTotalVal');
  if (treeTotalValEl) treeTotalValEl.textContent = '0 ผล/ปี';
}

// ==========================================
// 3. แบบที่ 3: Harvest Cuts (ผลผลิตในรอบการตัด)
// ==========================================

function onApplyTotalTreesCalc() {
  const plotId = cel('chalHarvestPlotSelect')?.value || chalState.selectedPlotId;
  const plot = (chalState.plots || []).find((p) => String(p.id) === String(plotId));
  const prodArea = plot ? Number(plot.productive_area_rai || plot.total_area_rai || 0) : 0;
  const totalTrees = parseFloat(cel('chalCalcTotalTreesInPlot')?.value);

  const resEl = cel('chalCalcTotalTreesResult');
  if (isNaN(totalTrees) || totalTrees <= 0) {
    if (resEl) resEl.innerHTML = '<span style="color:#dc2626;">กรุณาระบุจำนวนต้นในสวนเป็นตัวเลขมากกว่า 0</span>';
    return;
  }
  if (!prodArea || prodArea <= 0) {
    if (resEl) resEl.innerHTML = '<span style="color:#dc2626;">ไม่พบข้อมูลพื้นที่แปลง กรุณาเลือกแปลงก่อน</span>';
    return;
  }

  const density = Math.round((totalTrees / prodArea) * 10) / 10;
  if (resEl) resEl.innerHTML = `✅ คำนวณได้: <strong>${density} ต้น/ไร่</strong> (${totalTrees} ต้น ÷ ${prodArea} ไร่)`;

  const treesInput = cel('chalCutTreesPerRai');
  if (treesInput) {
    treesInput.value = density;
    treesInput.dataset.autoFilled = 'false';
  }

  const densityBadge = cel('chalHarvestPlotDensityText');
  if (densityBadge) densityBadge.innerHTML = `ความหนาแน่นแปลง: <strong>${density} ต้น/ไร่</strong>`;
  const totalTreesBadge = cel('chalHarvestPlotTotalTreesText');
  if (totalTreesBadge) totalTreesBadge.innerHTML = `ประมาณการทั้งแปลง: <strong>~${totalTrees.toLocaleString()} ต้น</strong>`;

  recalcHarvestYields();
}

function onApplySpacingCalc() {
  const presetVal = parseFloat(cel('chalCalcSpacingPreset')?.value);
  const resEl = cel('chalCalcSpacingResult');
  if (isNaN(presetVal) || presetVal <= 0) {
    if (resEl) resEl.innerHTML = '<span style="color:#dc2626;">กรุณาเลือกระยะปลูกในรายการ</span>';
    return;
  }

  if (resEl) resEl.innerHTML = `✅ ใช้ค่าความหนาแน่น: <strong>${presetVal} ต้น/ไร่</strong>`;

  const treesInput = cel('chalCutTreesPerRai');
  if (treesInput) {
    treesInput.value = presetVal;
    treesInput.dataset.autoFilled = 'false';
  }

  const plotId = cel('chalHarvestPlotSelect')?.value || chalState.selectedPlotId;
  const plot = (chalState.plots || []).find((p) => String(p.id) === String(plotId));
  const prodArea = plot ? Number(plot.productive_area_rai || plot.total_area_rai || 0) : 0;
  const totalTrees = prodArea > 0 ? Math.round(prodArea * presetVal) : null;

  const densityBadge = cel('chalHarvestPlotDensityText');
  if (densityBadge) densityBadge.innerHTML = `ความหนาแน่นแปลง: <strong>${presetVal} ต้น/ไร่</strong>`;
  const totalTreesBadge = cel('chalHarvestPlotTotalTreesText');
  if (totalTreesBadge) totalTreesBadge.innerHTML = `ประมาณการทั้งแปลง: <strong>~${totalTrees ? totalTrees.toLocaleString() + ' ต้น' : '-'}</strong>`;

  recalcHarvestYields();
}

function updateHarvestPlotInfo() {
  const plotId = cel('chalHarvestPlotSelect')?.value || chalState.selectedPlotId;
  const plot = (chalState.plots || []).find((p) => String(p.id) === String(plotId));

  const areaText = cel('chalHarvestPlotAreaText');
  const sampleText = cel('chalHarvestSampleCountText');
  const densityText = cel('chalHarvestPlotDensityText');
  const totalTreesText = cel('chalHarvestPlotTotalTreesText');
  const treesPerRaiInput = cel('chalCutTreesPerRai');

  if (!plot) {
    if (areaText) areaText.innerHTML = 'พื้นที่ให้ผล: <strong>- ไร่</strong>';
    if (densityText) densityText.innerHTML = 'ความหนาแน่นแปลง: <strong>- ต้น/ไร่</strong>';
    if (totalTreesText) totalTreesText.innerHTML = 'ประมาณการทั้งแปลง: <strong>~- ต้น</strong>';
    return;
  }

  const prodArea = Number(plot.productive_area_rai || plot.total_area_rai || 0);
  const density = Number(plot.trees_per_rai || 0);
  const totalTrees = prodArea > 0 && density > 0 ? Math.round(prodArea * density) : null;

  if (areaText) areaText.innerHTML = `พื้นที่ให้ผล: <strong>${prodArea ? prodArea.toLocaleString() : '-'} ไร่</strong>`;
  if (sampleText) sampleText.innerHTML = '🔬 สุ่มวัดตัวอย่างวิจัย: 35 ต้น (7 จุด × 5 ต้น)';
  if (densityText) densityText.innerHTML = `ความหนาแน่นแปลง: <strong>${density > 0 ? `${density.toLocaleString()} ต้น/ไร่` : 'ยังไม่ระบุ (กดช่วยคำนวณ)'}</strong>`;
  if (totalTreesText) totalTreesText.innerHTML = `ประมาณการทั้งแปลง: <strong>~${totalTrees ? totalTrees.toLocaleString() + ' ต้น' : '-'}</strong>`;

  // Auto-populate trees_per_rai input if not touched or empty
  if (treesPerRaiInput && (!treesPerRaiInput.value || treesPerRaiInput.dataset.autoFilled === 'true' || treesPerRaiInput.value === '0')) {
    if (density > 0) {
      treesPerRaiInput.value = density;
      treesPerRaiInput.dataset.autoFilled = 'true';
    } else {
      treesPerRaiInput.value = '';
    }
  }

  // Pre-fill total trees calculator if plot total trees can be inferred
  if (cel('chalCalcTotalTreesInPlot')) {
    cel('chalCalcTotalTreesInPlot').value = totalTrees || '';
    if (cel('chalCalcTotalTreesResult')) cel('chalCalcTotalTreesResult').textContent = '';
  }

  recalcHarvestYields();

  // Enforce District write permissions on Harvest Form
  const canEditHarvest = canUserEditPlot(chalState.user, plot);
  const submitBtn = cel('chalHarvestSubmitBtn');
  if (submitBtn) {
    submitBtn.disabled = !canEditHarvest;
    submitBtn.style.opacity = canEditHarvest ? '1' : '0.55';
    submitBtn.style.cursor = canEditHarvest ? 'pointer' : 'not-allowed';
    submitBtn.innerHTML = canEditHarvest ? '➕ บันทึกข้อมูลรอบตัด' : '🔒 โหมดดูอย่างเดียว (แปลงนอกเขตรับผิดชอบ)';
  }
}

function recalcHarvestYields() {
  const plotId = cel('chalHarvestPlotSelect')?.value || chalState.selectedPlotId;
  const plot = (chalState.plots || []).find((p) => String(p.id) === String(plotId));
  const prodArea = plot ? Number(plot.productive_area_rai || plot.total_area_rai || 0) : 0;

  const totalYieldVal = parseFloat(cel('chalCutTotalYield')?.value);
  const treesPerRaiVal = parseFloat(cel('chalCutTreesPerRai')?.value);
  const priceVal = parseFloat(cel('chalCutPrice')?.value);

  const yieldRaiInput = cel('chalCutYieldPerRai');
  const yieldTreeInput = cel('chalCutYieldPerTree');
  const estRevInput = cel('chalCutEstRevenue');

  const bannerYieldRai = cel('chalCutBannerYieldRai');
  const bannerYieldTree = cel('chalCutBannerYieldTree');
  const bannerRev = cel('chalCutBannerRev');
  const bannerText = cel('chalCutCalcBannerText');

  if (isNaN(totalYieldVal) || totalYieldVal <= 0) {
    if (yieldRaiInput && yieldRaiInput.dataset.manual !== 'true') yieldRaiInput.value = '';
    if (yieldTreeInput && yieldTreeInput.dataset.manual !== 'true') yieldTreeInput.value = '';
    if (estRevInput) estRevInput.value = '';
    if (bannerYieldRai) bannerYieldRai.textContent = '🌾 - ผล/ไร่';
    if (bannerYieldTree) bannerYieldTree.textContent = '🥥 - ผล/ต้น';
    if (bannerRev) bannerRev.textContent = '💰 - บาท';
    if (bannerText) bannerText.innerHTML = 'กรอกผลผลิตรวมเพื่อคำนวณ <strong>ผลผลิต/ไร่</strong> และ <strong>ผลผลิต/ต้น</strong> แบบ Real-time';
    return;
  }

  // 1. Calculate yield per rai: totalYield / prodArea
  let yieldPerRai = null;
  if (prodArea > 0) {
    yieldPerRai = Math.round((totalYieldVal / prodArea) * 10) / 10;
    if (yieldRaiInput && yieldRaiInput.dataset.manual !== 'true') {
      yieldRaiInput.value = yieldPerRai;
    }
  } else if (yieldRaiInput && yieldRaiInput.value) {
    yieldPerRai = parseFloat(yieldRaiInput.value);
  }

  // 2. Calculate yield per tree: yieldPerRai / treesPerRai
  let yieldPerTree = null;
  const effectiveDensity = !isNaN(treesPerRaiVal) && treesPerRaiVal > 0 
    ? treesPerRaiVal 
    : (plot && plot.trees_per_rai ? Number(plot.trees_per_rai) : null);

  if (yieldPerRai !== null && effectiveDensity && effectiveDensity > 0) {
    yieldPerTree = Math.round((yieldPerRai / effectiveDensity) * 100) / 100;
  } else if (prodArea > 0 && effectiveDensity && effectiveDensity > 0) {
    const totalTrees = prodArea * effectiveDensity;
    if (totalTrees > 0) {
      yieldPerTree = Math.round((totalYieldVal / totalTrees) * 100) / 100;
    }
  }

  if (yieldTreeInput && yieldTreeInput.dataset.manual !== 'true') {
    yieldTreeInput.value = yieldPerTree !== null ? yieldPerTree : '';
  }

  // 3. Revenue
  let estRev = null;
  if (!isNaN(priceVal) && priceVal > 0) {
    estRev = Math.round(totalYieldVal * priceVal);
    if (estRevInput) {
      estRevInput.value = estRev.toLocaleString() + ' บาท';
    }
  } else if (estRevInput) {
    estRevInput.value = '';
  }

  // 4. Update banner
  if (bannerYieldRai) {
    bannerYieldRai.textContent = yieldPerRai !== null ? `🌾 ${yieldPerRai.toLocaleString()} ผล/ไร่` : '🌾 - ผล/ไร่';
  }
  if (bannerYieldTree) {
    bannerYieldTree.textContent = yieldPerTree !== null ? `🥥 ${yieldPerTree.toLocaleString()} ผล/ต้น` : '🥥 - ผล/ต้น';
  }
  if (bannerRev) {
    bannerRev.textContent = estRev !== null ? `💰 ${estRev.toLocaleString()} บาท` : '💰 - บาท';
  }
  if (bannerText) {
    const treeCountStr = prodArea > 0 && effectiveDensity > 0 ? `(~${Math.round(prodArea * effectiveDensity).toLocaleString()} ต้น)` : '';
    bannerText.innerHTML = `✅ ผลผลิต <strong>${totalYieldVal.toLocaleString()} ผล</strong> ในแปลง ${prodArea ? prodArea + ' ไร่' : ''} ${effectiveDensity ? effectiveDensity + ' ต้น/ไร่ ' + treeCountStr : ''}`;
  }
}

async function loadHarvestCuts(plotIdOverride) {
  const plotId = plotIdOverride !== undefined ? plotIdOverride : (cel('chalHarvestPlotSelect')?.value || chalState.selectedPlotId);
  const params = new URLSearchParams();
  if (plotId) params.set('plot_id', plotId);
  if (chalState.user.role !== 'admin') params.set('province_code', chalState.user.province_code);

  try {
    const data = await chalApi(`/api/challenge/harvest?${params}`);
    chalState.harvestData = data;
    renderHarvestKPIs(data.summary || {});
    renderHarvestTable(data.cuts || []);
  } catch (err) {
    console.error('Failed to load harvest cuts:', err);
  }
}

function renderHarvestKPIs(sum) {
  cel('chalHarvestCountVal').textContent = `${sum.totalCuts || 0} รอบ`;
  cel('chalHarvestYieldVal').textContent = `${(sum.totalYield || 0).toLocaleString()} ผล`;
  cel('chalHarvestRevenueVal').textContent = sum.totalRevenue ? `${sum.totalRevenue.toLocaleString()} ฿` : '-';
  cel('chalHarvestDamageVal').textContent = `${(sum.totalDamaged || 0).toLocaleString()} ผล (${sum.damagePercent || 0}%)`;
  cel('chalHarvestTwinVal').textContent = `${(sum.totalTwin || 0).toLocaleString()} ผล (${sum.twinPercent || 0}%)`;
}

function renderHarvestTable(cuts) {
  const tableBody = cel('chalHarvestTableBody');
  if (!tableBody) return;

  if (cuts.length === 0) {
    tableBody.innerHTML = `<tr><td colspan="13" class="text-center py-4 text-muted">ยังไม่มีข้อมูลรอบการตัดในแปลงนี้ บันทึกรอบแรกได้จากฟอร์มด้านบน</td></tr>`;
    return;
  }

  tableBody.innerHTML = cuts.map((c, idx) => {
    const goodFruits = (c.total_yield || 0) - (c.damaged_fruits || 0);
    const estRev = c.price_per_fruit ? Math.round((c.total_yield || 0) * c.price_per_fruit).toLocaleString() + ' ฿' : '-';
    const treesPerRaiText = c.trees_per_rai !== null && c.trees_per_rai !== undefined ? `${Number(c.trees_per_rai).toLocaleString()}` : '-';
    const yieldPerRaiText = c.yield_per_rai !== null && c.yield_per_rai !== undefined ? `${Number(c.yield_per_rai).toLocaleString()}` : '-';
    const yieldPerTreeText = c.yield_per_tree !== null && c.yield_per_tree !== undefined ? `${Number(c.yield_per_tree).toLocaleString()}` : '-';

    return `
      <tr>
        <td class="text-center font-bold">${c.cut_round}</td>
        <td><strong>${escapeHtml(c.plot_label || 'แปลง')}</strong></td>
        <td>${escapeHtml(c.farmer_profile_name || c.farmer_name)}</td>
        <td><span class="date-tag">📅 ${escapeHtml(c.cut_date || '-')}</span></td>
        <td class="text-right font-bold text-success">${Number(c.total_yield || 0).toLocaleString()}</td>
        <td class="text-right text-muted">${treesPerRaiText}</td>
        <td class="text-right font-bold">${yieldPerRaiText}</td>
        <td class="text-right font-bold text-primary">${yieldPerTreeText}</td>
        <td class="text-right text-primary font-bold">${c.price_per_fruit ? `${c.price_per_fruit.toFixed(1)} ฿` : '-'}</td>
        <td class="text-right text-warning">${c.twin_fruits ? Number(c.twin_fruits).toLocaleString() : '0'}</td>
        <td class="text-right text-danger">${c.damaged_fruits ? Number(c.damaged_fruits).toLocaleString() : '0'}</td>
        <td class="text-right font-bold">${estRev}</td>
        <td class="text-center" style="white-space:nowrap;">
          <button class="btn-icon text-primary" title="แก้ไข/ดูรอบนี้" onclick="window.chalEditHarvest(${c.id})">✏️</button>
          <button class="btn-icon text-danger" title="ลบรายการนี้" onclick="window.chalDeleteHarvest(${c.id})">🗑️</button>
        </td>
      </tr>
    `;
  }).join('');
  labelPlotCards(tableBody);
}

window.chalEditHarvest = (id) => {
  const cuts = chalState.harvestData?.cuts || [];
  const c = cuts.find((item) => item.id === Number(id));
  if (!c) return;

  if (cel('chalHarvestPlotSelect')) cel('chalHarvestPlotSelect').value = c.plot_id;
  if (cel('chalCutRound')) cel('chalCutRound').value = c.cut_round;
  if (cel('chalCutDate')) cel('chalCutDate').value = c.cut_date || '';
  if (cel('chalCutTotalYield')) cel('chalCutTotalYield').value = c.total_yield || 0;
  if (cel('chalCutTreesPerRai')) cel('chalCutTreesPerRai').value = c.trees_per_rai || '';
  if (cel('chalCutYieldPerRai')) {
    cel('chalCutYieldPerRai').value = c.yield_per_rai || '';
    cel('chalCutYieldPerRai').dataset.manual = 'true';
  }
  if (cel('chalCutYieldPerTree')) {
    cel('chalCutYieldPerTree').value = c.yield_per_tree || '';
    cel('chalCutYieldPerTree').dataset.manual = 'true';
  }
  if (cel('chalCutPrice')) cel('chalCutPrice').value = c.price_per_fruit || '';
  if (cel('chalCutTwin')) cel('chalCutTwin').value = c.twin_fruits || 0;
  if (cel('chalCutDamaged')) cel('chalCutDamaged').value = c.damaged_fruits || 0;
  if (cel('chalCutNotes')) cel('chalCutNotes').value = c.notes || '';

  recalcHarvestYields();
  const bannerText = cel('chalCutCalcBannerText');
  if (bannerText) {
    bannerText.innerHTML = `✏️ <strong>กำลังแก้ไขรอบที่ ${c.cut_round}</strong> (หากกดบันทึก ข้อมูลใหม่จะทับข้อมูลเดิมทันที)`;
  }
  cel('chalHarvestForm')?.scrollIntoView({ behavior: 'smooth' });
};

async function onSaveHarvestCut(e) {
  e.preventDefault();
  const plotId = cel('chalHarvestPlotSelect').value;
  if (!plotId) {
    alert('กรุณาเลือกแปลงเกษตรกร');
    return;
  }

  const payload = {
    plot_id: Number(plotId),
    cut_round: cel('chalCutRound').value,
    cut_date: cel('chalCutDate').value,
    total_yield: cel('chalCutTotalYield').value,
    trees_per_rai: cel('chalCutTreesPerRai')?.value || null,
    yield_per_rai: cel('chalCutYieldPerRai').value || null,
    yield_per_tree: cel('chalCutYieldPerTree')?.value || null,
    price_per_fruit: cel('chalCutPrice').value || null,
    twin_fruits: cel('chalCutTwin').value,
    damaged_fruits: cel('chalCutDamaged').value,
    notes: cel('chalCutNotes').value,
  };

  try {
    const res = await chalApi('/api/challenge/harvest', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    cel('chalHarvestForm').reset();
    if (cel('chalCutYieldPerRai')) cel('chalCutYieldPerRai').dataset.manual = 'false';
    if (cel('chalCutYieldPerTree')) cel('chalCutYieldPerTree').dataset.manual = 'false';
    // Default round to next round (capped at 20)
    const nextRound = Number(payload.cut_round) + 1;
    if (cel('chalCutRound')) {
      cel('chalCutRound').value = nextRound <= 20 ? String(nextRound) : '20';
    }
    cel('chalCutDate').value = new Date().toISOString().slice(0, 10);
    updateHarvestPlotInfo();
    const successMsg = res.isUpdated 
      ? `✅ บันทึกทับรอบที่ ${payload.cut_round} สำเร็จ!\n(ยึดตัวเลขที่กรอกล่าสุดเป็นข้อมูลสุดท้ายเรียบร้อยแล้ว)`
      : `✅ บันทึกข้อมูลรอบที่ ${payload.cut_round} สำเร็จ!`;
    alert(successMsg);
    loadHarvestCuts();
  } catch (err) {
    alert('เกิดข้อผิดพลาดในการบันทึก: ' + err.message);
  }
}

window.chalOnCutRoundChange = () => {
  const plotId = cel('chalHarvestPlotSelect')?.value;
  const round = Number(cel('chalCutRound')?.value);
  const cuts = chalState.harvestData?.cuts || [];
  const existing = cuts.find((c) => String(c.plot_id) === String(plotId) && Number(c.cut_round) === round);
  if (existing) {
    window.chalEditHarvest(existing.id);
  } else {
    // Clear fields for this round
    if (cel('chalCutTotalYield')) cel('chalCutTotalYield').value = '';
    if (cel('chalCutPrice')) cel('chalCutPrice').value = '';
    if (cel('chalCutTwin')) cel('chalCutTwin').value = '0';
    if (cel('chalCutDamaged')) cel('chalCutDamaged').value = '0';
    if (cel('chalCutNotes')) cel('chalCutNotes').value = '';
    if (cel('chalCutYieldPerRai')) {
      cel('chalCutYieldPerRai').value = '';
      cel('chalCutYieldPerRai').dataset.manual = 'false';
    }
    if (cel('chalCutYieldPerTree')) {
      cel('chalCutYieldPerTree').value = '';
      cel('chalCutYieldPerTree').dataset.manual = 'false';
    }
    recalcHarvestYields();
    const bannerText = cel('chalCutCalcBannerText');
    if (bannerText) {
      bannerText.innerHTML = `📝 <strong>บันทึกข้อมูลรอบการตัดที่ ${round}</strong>`;
    }
  }
};

window.chalDeleteHarvest = async (id) => {
  if (!confirm('ต้องการลบข้อมูลรอบการตัดนี้หรือไม่?')) return;
  try {
    await chalApi(`/api/challenge/harvest?id=${id}`, { method: 'DELETE' });
    alert('ลบข้อมูลรอบการตัดเรียบร้อยแล้ว');
    loadHarvestCuts();
  } catch (err) {
    alert('เกิดข้อผิดพลาดในการลบ: ' + err.message);
  }
};

// ==========================================
// 4. แบบที่ 4: Macro District Stats (สถิติ 2569)
// ==========================================

async function loadMacroData() {
  try {
    const data = await chalApi('/api/challenge/macro');
    chalState.macroData = data;
    renderMacroStats('all');
  } catch (err) {
    console.error('Failed to load macro data:', err);
  }
}

function renderMacroStats(provCode) {
  if (!chalState.macroData) return;
  const records = chalState.macroData.records || [];

  const filtered = records.filter((r) => {
    if (!provCode || provCode === 'all') return true;
    return r.province_code === provCode || (r.is_total && r.province_code === 'western_region');
  });

  // Preserve province headings and subtotals while sorting districts.
  const key = cel('macroSort').value;
  if (key) {
    const groups = new Map();
    for (const row of filtered) {
      if (row.is_total) continue;
      if (!groups.has(row.province_code)) groups.set(row.province_code, []);
      groups.get(row.province_code).push(row);
    }
    for (const group of groups.values()) {
      group.sort((a, b) => key === 'district_name'
        ? a[key].localeCompare(b[key], 'th') : b[key] - a[key]);
    }
    filtered.forEach((row, i) => {
      if (!row.is_total) filtered[i] = groups.get(row.province_code).shift();
    });
  }

  // Calculate Western region or province totals
  const totalRec = records.find((r) => r.is_total && (provCode === 'all' ? r.province_code === 'western_region' : r.province_code === provCode));
  if (totalRec) {
    cel('chalMacroStandingVal').textContent = `${totalRec.standing_area_rai.toLocaleString()} ไร่`;
    cel('chalMacroProductiveVal').textContent = `${totalRec.productive_area_rai.toLocaleString()} ไร่`;
    cel('chalMacroTotalYieldVal').textContent = `${totalRec.total_yield_fruit.toLocaleString()} ผล`;
    cel('chalMacroAvgYieldVal').textContent = `${totalRec.yield_per_productive_rai.toLocaleString()} ผล/ไร่`;
  }

  const tableBody = cel('chalMacroTableBody');
  if (!tableBody) return;

  const maxYieldPerRai = 3500;

  tableBody.innerHTML = filtered.map((r) => {
    const isSum = r.is_total === 1;
    const barWidth = Math.min(100, Math.round((r.yield_per_productive_rai / maxYieldPerRai) * 100));
    return `
      <tr class="${isSum ? 'macro-total-row' : ''}">
        <td class="macro-name-col">
          ${isSum ? `<strong>🌟 ${escapeHtml(r.district_name)}</strong>` : `&nbsp;&nbsp;&nbsp;&nbsp;• ${escapeHtml(r.district_name)}`}
        </td>
        <td class="text-right">${r.standing_area_rai.toLocaleString()}</td>
        <td class="text-right font-bold text-success">${r.productive_area_rai.toLocaleString()}</td>
        <td class="text-right font-bold">${r.total_yield_fruit.toLocaleString()}</td>
        <td class="text-right font-bold text-primary">${r.yield_per_productive_rai.toLocaleString()}</td>
        <td class="macro-bar-col">
          <div class="macro-bar-track">
            <div class="macro-bar-fill" style="width: ${barWidth}%;"></div>
          </div>
        </td>
      </tr>
    `;
  }).join('');

  renderBenchmarkComparison();
}

function renderBenchmarkComparison() {
  const plotId = cel('chalBenchmarkPlotSelect')?.value;
  const resultBox = cel('chalBenchmarkResult');
  if (!plotId || !resultBox || !chalState.macroData) return;

  const plot = chalState.plots.find((p) => p.id === Number(plotId));
  if (!plot) return;

  const provRecords = chalState.macroData.records.filter((r) => r.province_code === plot.province_code);
  const provSum = provRecords.find((r) => r.is_total === 1);
  const benchmarkYieldPerRai = provSum ? provSum.yield_per_productive_rai : 2400;

  // Find actual or estimated yield for this plot
  const plotYieldEstimate = (plot.trees_per_rai || 35) * 18 * 4; // rule of thumb approx or real
  const diffPct = Math.round(((plotYieldEstimate - benchmarkYieldPerRai) / benchmarkYieldPerRai) * 100);
  const isPositive = diffPct >= 0;

  resultBox.innerHTML = `
    <div class="benchmark-card ${isPositive ? 'benchmark-pos' : 'benchmark-neg'}">
      <div class="benchmark-head">
        <h4>📊 ${window.COCONUT_DEMO_MODE === true ? 'ผลเปรียบเทียบกับข้อมูลจำลอง' : 'ผลเปรียบเทียบกับเป้าหมายทางการปี 2569'}: ${escapeHtml(plot.plot_label)} (${escapeHtml(plot.full_name)})</h4>
        <span class="badge ${isPositive ? 'badge-success' : 'badge-warning'}">
          ${isPositive ? `+${diffPct}% สูงกว่าค่าเฉลี่ยจังหวัด` : `${diffPct}% ต่ำกว่าค่าเฉลี่ยจังหวัด`}
        </span>
      </div>
      <div class="benchmark-grid">
        <div>
          <span class="text-muted">ผลผลิตคาดการณ์ของแปลง:</span>
          <strong>${plotYieldEstimate.toLocaleString()} ผล/ไร่/ปี</strong>
        </div>
        <div>
          <span class="text-muted">${window.COCONUT_DEMO_MODE === true ? 'ค่าเฉลี่ยตัวอย่างระดับจังหวัด' : 'เกณฑ์เฉลี่ยทางการระดับจังหวัด'} (${provSum ? provSum.province_name : 'จังหวัด'}):</span>
          <strong>${benchmarkYieldPerRai.toLocaleString()} ผล/ไร่/ปี</strong>
        </div>
        <div>
          <span class="text-muted">ความแตกต่างสุทธิ:</span>
          <strong class="${isPositive ? 'text-success' : 'text-danger'}">${(plotYieldEstimate - benchmarkYieldPerRai).toLocaleString()} ผล/ไร่</strong>
        </div>
      </div>
    </div>
  `;
}

// ==========================================
// 5. Analytics Dashboard
// ==========================================

async function compareYield() {
  const target = cel('compareBars');
  const plotId = cel('comparePlot').value;
  const year = Number(cel('compareYear').value);
  if (!plotId) {
    target.textContent = 'ยังไม่มีแปลงให้เปรียบเทียบ';
    return;
  }
  const status = document.createElement('p');
  status.textContent = 'กำลังโหลดผลผลิต…';
  target.replaceChildren(status);
  try {
    const [forecast, harvest] = await Promise.all([
      chalApi('/api/challenge/forecast?plot_id=' + plotId + '&year=' + year),
      chalApi('/api/challenge/harvest?plot_id=' + plotId)
    ]);
    if (!target.contains(status)) return;
    const summary = forecast.plotSummary;
    const estimate = summary?.activeTreesCount && forecast.plot?.productive_area_rai > 0 && forecast.plot?.trees_per_rai > 0
      ? summary.estimatedPlotYieldPerYear : null;
    const cuts = harvest.cuts.filter(c => c.cut_date >= (year - 543) + (year === 2569 ? '-11-01' : '-01-01')
      && c.cut_date <= (year - 543) + '-12-31');
    const actual = cuts.length ? cuts.reduce((n, cut) => n + Number(cut.total_yield), 0) : null;
    const max = Math.max(estimate || 0, actual || 0, 1);
    target.replaceChildren();
    for (const [label, amount] of [['คาดการณ์จากต้นตัวอย่าง', estimate], ['ตัดจริงสะสม (' + cuts.length + ' รอบ)', actual]]) {
      const line = document.createElement('label');
      line.textContent = label + ' · ' + (amount == null ? 'ข้อมูลไม่เพียงพอ' : amount.toLocaleString() + ' ผล');
      if (amount != null) {
        const bar = document.createElement('progress');
        bar.max = max;
        bar.value = amount;
        line.append(bar);
      }
      target.append(line);
    }
  } catch {
    status.textContent = 'โหลดข้อมูลเปรียบเทียบไม่ได้ ลองเลือกแปลงอีกครั้ง';
  }
}

function renderChalDashboard() {
  compareYield();
  // Update dashboard visual cards and breakdown
  const plots = chalState.plots;
  const standardCounts = {};
  plots.forEach((p) => {
    const s = p.production_standard || 'ทั่วไป';
    standardCounts[s] = (standardCounts[s] || 0) + 1;
  });

  const stdListEl = cel('chalStandardBreakdown');
  if (stdListEl) {
    stdListEl.innerHTML = Object.entries(standardCounts).map(([std, count]) => {
      const pct = Math.round((count / (plots.length || 1)) * 100);
      return `
        <div class="std-row">
          <span>${escapeHtml(std)}</span>
          <div class="std-bar"><div class="std-bar-fill" style="width: ${pct}%;"></div></div>
          <strong>${count} แปลง (${pct}%)</strong>
        </div>
      `;
    }).join('');
  }
}

// ==========================================
// 6. Excel Import / Export
// ==========================================

async function onExcelFileSelected(e) {
  const file = e.target.files[0];
  const status = cel('chalImportStatus');
  const picker = cel('importPlotRow');
  const review = cel('reviewPlot');
  picker.hidden = review.hidden = true;
  picker.replaceChildren();
  review.onclick = null;
  status.textContent = '';
  if (!file) return;
  try {
    if (file.size > 10000000) throw new Error('ไฟล์ต้องไม่เกิน 10 MB');
    const xml = await file.text();
    if (file !== e.target.files[0]) return;
    if (/<!DOCTYPE/i.test(xml)) throw new Error('รูปแบบ XML ไม่รองรับ');
    const doc = new DOMParser().parseFromString(xml, 'application/xml');
    const rows = [...doc.querySelectorAll('Worksheet:first-of-type Table Row')];
    const cells = row => [...row.children].map(cell => cell.textContent.trim());
    if (doc.querySelector('parsererror') || !rows.length || cells(rows[0])[1] !== 'ชื่อ - สกุล'
        || cells(rows[0])[8] !== 'จำนวนต้น/ไร่' || rows.some(row => row.children.length !== 16 || row.querySelector('[*|Index]'))) {
      throw new Error('โปรดใช้ไฟล์ Excel XML แบบที่ 1 ตามรูปแบบที่ส่งออกจากระบบ');
    }
    const plots = rows.slice(2).map(cells).filter(row => row[1]);
    if (!plots.length) throw new Error('ไม่พบรายชื่อในแบบที่ 1');
    plots.forEach((row, i) => picker.add(new Option(row[0] + ' · ' + row[1], i)));
    status.textContent = 'พบ ' + plots.length + ' แถว ยังไม่ได้บันทึก';
    picker.hidden = review.hidden = false;
    review.onclick = () => {
      const row = plots[picker.selectedIndex];
      if (chalState.plots.some(p => p.full_name === row[1]) &&
          !confirm('พบชื่อนี้ในทะเบียนแล้ว ต้องการเปิดแบบฟอร์มสำหรับแปลงใหม่หรือไม่')) return;
      onOpenNewPlotModal();
      const fields = ['FarmerNo', 'FullName', 'Address', 'Age', 'Phone', 'TotalArea', 'ProductiveArea',
        'PlantAge', 'TreesPerRai', 'CoordZone', 'CoordX', 'CoordY', 'Standard', 'SoilSeries', 'CostPerRai', 'IncomePerRai'];
      fields.forEach((field, i) => { cel('chalPlot' + field).value = row[i]; });
      if (!cel('chalPlotProvince').disabled) cel('chalPlotProvince').value = '';
      if (!cel('chalPlotDistrict').disabled) cel('chalPlotDistrict').value = '';
      updatePlotCalcSummary();
    };
  } catch (err) {
    status.textContent = err.message;
  }
}

function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

// ==========================================
// 7. 2D Inspection Overview Board (กระดาน 2D ตรวจสอบแปลง)
// ==========================================

export async function loadBoard2D() {
  try {
    const tbody = cel('chalBoardMatrixTbody');
    if (tbody) {
      tbody.innerHTML = '<tr><td colspan="14" class="text-center py-4 text-muted">กำลังโหลดข้อมูลกระดาน 2D รายแปลงและจุดสำรวจ...</td></tr>';
    }
    const params = new URLSearchParams();
    if (chalState.filterProvince !== 'all') {
      params.set('province_code', chalState.filterProvince);
    }
    const data = await chalApi(`/api/challenge/board2d?${params.toString()}`);
    chalState.board2dData = data;
    renderBoard2D();
  } catch (err) {
    console.error('Failed to load board2d:', err);
    const tbody = cel('chalBoardMatrixTbody');
    if (tbody) {
      tbody.innerHTML = `<tr><td colspan="14" class="text-center py-4 text-danger">เกิดข้อผิดพลาดในการโหลดข้อมูลกระดาน 2D: ${escapeHtml(err.message)}</td></tr>`;
    }
  }
}

export function renderBoard2D() {
  if (!chalState.board2dData) return;
  const { plots = [], summary = {} } = chalState.board2dData;

  // Update KPI counters
  if (cel('chalBoardKpiTotalPlots')) cel('chalBoardKpiTotalPlots').textContent = `${summary.totalPlots || 0} แปลง`;
  if (cel('chalBoardKpiIncompletePlots')) cel('chalBoardKpiIncompletePlots').textContent = `${summary.incompletePlots || 0} แปลง`;
  if (cel('chalBoardKpiIncompleteSub')) {
    cel('chalBoardKpiIncompleteSub').textContent = (summary.incompletePlots || 0) > 0
      ? `⚠️ มี ${summary.incompletePlots} แปลงที่ยังตรวจไม่ครบ`
      : '✔️ ตรวจครบถ้วนทุกแปลงแล้ว';
  }
  if (cel('chalBoardKpiNotStartedPlots')) cel('chalBoardKpiNotStartedPlots').textContent = `${summary.notStartedPlots || 0} แปลง`;
  if (cel('chalBoardKpiCompletedPlots')) cel('chalBoardKpiCompletedPlots').textContent = `${summary.completedPlots || 0} แปลง`;
  if (cel('chalBoardKpiTotalTrees')) {
    cel('chalBoardKpiTotalTrees').textContent = `${summary.totalTreesChecked || 0} / ${summary.totalPossibleTrees || 0} ต้น`;
  }
  if (cel('chalBoardKpiPercent')) {
    cel('chalBoardKpiPercent').textContent = `ความสมบูรณ์ ${summary.overallPercent || 0}%`;
  }

  // Update Status Pill counts
  if (cel('pillCountAll')) cel('pillCountAll').textContent = plots.length;
  if (cel('pillCountIncomplete')) cel('pillCountIncomplete').textContent = summary.incompletePlots || 0;
  if (cel('pillCountNotStarted')) cel('pillCountNotStarted').textContent = summary.notStartedPlots || 0;
  if (cel('pillCountComplete')) cel('pillCountComplete').textContent = summary.completedPlots || 0;

  // Filter plots
  const statusFilter = chalState.board2dFilterStatus || 'all';
  const provFilter = chalState.board2dFilterProv || 'all';
  const search = (chalState.board2dSearchQuery || '').toLowerCase();

  const filteredPlots = plots.filter((p) => {
    // Status filter
    if (statusFilter !== 'all' && p.status !== statusFilter) return false;
    // Province filter
    if (provFilter !== 'all' && p.province_code !== provFilter) return false;
    // Search query
    if (search) {
      const matchLabel = (p.plot_label || '').toLowerCase().includes(search);
      const matchName = (p.full_name || '').toLowerCase().includes(search);
      const matchAddress = (p.address || '').toLowerCase().includes(search);
      const matchPhone = (p.phone || '').toLowerCase().includes(search);
      const matchProv = getProvinceLabel(p.province_code).toLowerCase().includes(search);
      if (!matchLabel && !matchName && !matchAddress && !matchPhone && !matchProv) return false;
    }
    return true;
  });

  renderBoard2DMatrix(filteredPlots);
  renderBoard2DCards(filteredPlots);
}

function renderBoard2DMatrix(plots) {
  const tbody = cel('chalBoardMatrixTbody');
  if (!tbody) return;

  const wrap = cel('chalBoardMatrixWrap');
  if (wrap) wrap.scrollLeft = 0;

  if (plots.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="14" class="text-center py-5" style="color:var(--muted); padding:30px;">
          <div style="font-size:28px; margin-bottom:8px;">🔍</div>
          <strong>ไม่พบแปลงตามเงื่อนไขที่เลือก</strong>
          <p style="font-size:12px; margin-top:4px;">ลองเปลี่ยนตัวกรองสถานะ หรือล้างคำค้นหา</p>
        </td>
      </tr>
    `;
    return;
  }

  const html = plots.map((p, idx) => {
    const provName = getProvinceLabel(p.province_code);
    const provPillClass = `prov-pill-${p.province_code}`;

    let statusPill = '';
    if (p.status === 'complete') {
      statusPill = '<span class="status-chip chip-complete">✅ ครบ 35/35</span>';
    } else if (p.status === 'incomplete') {
      statusPill = `<span class="status-chip chip-incomplete">⚠️ ${p.totalTreesChecked}/35 ต้น</span>`;
    } else {
      statusPill = '<span class="status-chip chip-notstarted">⏳ 0/35 ต้น</span>';
    }

    const progressFillClass = p.status === 'complete' ? 'fill-green' : p.totalTreesChecked > 0 ? 'fill-orange' : 'fill-gray';

    const pointCellsHtml = (p.points || []).map((pt) => {
      let cellClass = 'pt-missing';
      let badgeLabel = '0/5';
      let sym = '○';
      let tooltip = `จุดที่ ${pt.no}: ยังไม่ได้ตรวจ (0/5 ต้น)`;
      let subText = '';

      if (pt.status === 'done') {
        cellClass = 'pt-done';
        badgeLabel = '5/5';
        sym = '✓';
        tooltip = `จุดที่ ${pt.no}: ตรวจครบ 5/5 ต้น (${pt.treesChecked.join(', ')})`;
      } else if (pt.status === 'partial') {
        cellClass = 'pt-partial';
        badgeLabel = `${pt.activeTrees}/5`;
        sym = '•';
        tooltip = `จุดที่ ${pt.no}: ตรวจแล้ว ${pt.activeTrees}/5 ต้น (ขาด: ${pt.treesMissing.join(', ')})`;
        subText = `<span class="pt-sub-tag">ขาด ${pt.treesMissing.join(',')}</span>`;
      }

      return `
        <td class="text-center col-pt">
          <button type="button" class="board-point-btn ${cellClass}"
                  onclick="window.chalJumpToPoint(${p.id}, '${pt.label}', '${pt.treesMissing[0] || 'C'}')"
                  title="${tooltip} - คลิกเพื่อเปิดตรวจจุดนี้">
            <span class="pt-badge-row">
              <span class="pt-sym">${sym}</span>
              <span class="pt-val">${badgeLabel}</span>
            </span>
            ${subText}
          </button>
        </td>
      `;
    }).join('');

    let missingSummaryHtml = '';
    if (p.status === 'complete') {
      missingSummaryHtml = `
        <div class="board-summary-box summary-box-complete">
          <div class="summary-title-complete">
            <span class="summary-check-icon">✓</span> ครบถ้วน 35/35 ต้น
          </div>
          ${p.cutsCount > 0 ? `<div class="summary-cuts-pill">🥥 ตัดผลแล้ว ${p.cutsCount} รอบ (${Number(p.totalCutYield || 0).toLocaleString()} ผล)</div>` : ''}
        </div>
      `;
    } else if (p.status === 'not_started') {
      missingSummaryHtml = `
        <div class="board-summary-box summary-box-notstarted">
          <span class="summary-pending-label">⏳ ยังไม่ได้สำรวจ</span>
          <span class="summary-sub-gray">ค้างทั้ง 7 จุด (35 ต้น)</span>
        </div>
      `;
    } else {
      const missingPoints = (p.points || []).filter((pt) => pt.status !== 'done');
      const missingPills = missingPoints.map((pt) => {
        if (pt.status === 'missing') {
          return `<span class="m-pill m-pill-empty" title="จุด ${pt.no}: ยังไม่ได้ตรวจ">จุด ${pt.no} (0/5)</span>`;
        } else {
          return `<span class="m-pill m-pill-part" title="จุด ${pt.no}: ตรวจแล้ว ${pt.activeTrees}/5 (ขาด ${pt.treesMissing.join(',')})">จุด ${pt.no} (${pt.activeTrees}/5)</span>`;
        }
      }).join('');

      missingSummaryHtml = `
        <div class="board-summary-box summary-box-incomplete">
          <div class="summary-warn-header">
            <span class="badge-pending-count">⚠️ ค้างอีก ${35 - p.totalTreesChecked} ต้น</span>
            <span class="summary-pts-count">(ขาด ${missingPoints.length} จุด)</span>
          </div>
          <div class="missing-pills-wrap">
            ${missingPills}
          </div>
          ${p.cutsCount > 0 ? `<div class="summary-cuts-pill">🥥 ตัดผลแล้ว ${p.cutsCount} รอบ (${Number(p.totalCutYield || 0).toLocaleString()} ผล)</div>` : ''}
        </div>
      `;
    }

    const nextPendingPoint = p.points.find((pt) => pt.status !== 'done') || p.points[0];

    return `
      <tr class="board2d-row board-row-${p.status}">
        <td class="text-center text-muted col-sticky-1" style="font-size:12px; font-weight:600;">${idx + 1}</td>
        <td class="col-sticky-2">
          <div style="font-weight:700; color:var(--primary-strong); font-size:13px; line-height:1.25;">${escapeHtml(p.plot_label)}</div>
          <div style="font-size:12px; color:var(--ink); font-weight:600; margin-top:2px;">${escapeHtml(p.full_name)}</div>
          ${p.address ? `<div style="font-size:11px; color:var(--muted); line-height:1.2; margin-top:1px;">${escapeHtml(p.address)}</div>` : ''}
        </td>
        <td class="text-center">
          <span class="prov-badge ${provPillClass}">${provName}</span>
        </td>
        <td class="text-right" style="font-size:12px;">
          <strong>${Number(p.productive_area_rai || 0).toFixed(1)}</strong>
        </td>
        <td>
          <div class="board-progress-container">
            <div class="board-progress-bar">
              <div class="board-progress-bar-fill ${progressFillClass}" style="width: ${p.percentComplete}%;"></div>
            </div>
            <div class="board-progress-meta">
              <strong>${p.totalTreesChecked}/35 ต้น</strong>
              <span>${p.percentComplete}%</span>
            </div>
            <div style="margin-top:2px;">${statusPill}</div>
          </div>
        </td>
        ${pointCellsHtml}
        <td>
          ${missingSummaryHtml}
        </td>
        <td class="text-center">
          <button type="button" class="button primary small board-inspect-btn"
                  onclick="window.chalJumpToPoint(${p.id}, '${nextPendingPoint.label}', '${nextPendingPoint.treesMissing[0] || 'C'}')">
            ตรวจ
          </button>
        </td>
      </tr>
    `;
  }).join('');

  tbody.innerHTML = html;
}

function renderBoard2DCards(plots) {
  const grid = cel('chalBoardCardsGrid');
  if (!grid) return;

  if (plots.length === 0) {
    grid.innerHTML = `
      <div class="text-center py-5" style="grid-column:1/-1; color:var(--muted); padding:30px;">
        <div style="font-size:32px; margin-bottom:8px;">🔍</div>
        <strong>ไม่พบแปลงตามเงื่อนไขที่เลือก</strong>
      </div>
    `;
    return;
  }

  const html = plots.map((p) => {
    const provName = getProvinceLabel(p.province_code);
    const provPillClass = `prov-pill-${p.province_code}`;

    let statusHeaderBadge = '';
    if (p.status === 'complete') {
      statusHeaderBadge = '<span class="card-status-badge badge-green">✅ เช็คครบ 35/35 ต้น</span>';
    } else if (p.status === 'incomplete') {
      statusHeaderBadge = `<span class="card-status-badge badge-amber">⚠️ ยังเช็คไม่ครบ (ค้าง ${35 - p.totalTreesChecked} ต้น)</span>`;
    } else {
      statusHeaderBadge = '<span class="card-status-badge badge-slate">⏳ ยังไม่เริ่มสำรวจ</span>';
    }

    const pointsClustersHtml = (p.points || []).map((pt) => {
      const treeDotsHtml = ['C', 'L', 'R', 'F', 'B'].map((pos) => {
        const checked = pt.treesChecked.includes(pos);
        const dotClass = checked ? 'tree-dot-checked' : 'tree-dot-missing';
        const fruitCount = pt.treeTotals[pos] || 0;
        return `<span class="tree-mini-dot ${dotClass}" title="${pos}: ${checked ? `${fruitCount} ผล` : 'ยังไม่ได้ตรวจ'}"></span>`;
      }).join('');

      let clusterStatusClass = 'cluster-missing';
      if (pt.status === 'done') clusterStatusClass = 'cluster-done';
      else if (pt.status === 'partial') clusterStatusClass = 'cluster-partial';

      return `
        <div class="garden-point-cluster ${clusterStatusClass}"
             onclick="window.chalJumpToPoint(${p.id}, '${pt.label}', '${pt.treesMissing[0] || 'C'}')"
             title="จุดที่ ${pt.no} (${pt.activeTrees}/5 ต้น) - คลิกเพื่อเปิดตรวจ">
          <div class="cluster-label">จุด ${pt.no}</div>
          <div class="cluster-trees-grid">${treeDotsHtml}</div>
          <div class="cluster-status-text">${pt.activeTrees}/5</div>
        </div>
      `;
    }).join('');

    const nextPendingPoint = p.points.find((pt) => pt.status !== 'done') || p.points[0];

    return `
      <div class="board2d-plot-card card-status-${p.status}">
        <div class="plot-card-header">
          <div>
            <div style="display:flex; align-items:center; gap:6px; margin-bottom:4px; flex-wrap:wrap;">
              <span class="prov-badge ${provPillClass}">${provName}</span>
              ${statusHeaderBadge}
            </div>
            <h4 class="plot-card-title">${escapeHtml(p.plot_label)}: ${escapeHtml(p.full_name)}</h4>
            <div class="plot-card-meta">
              <span>🌾 ${Number(p.productive_area_rai || 0).toFixed(1)} ไร่</span>
              <span>🌴 ${p.trees_per_rai || 35} ต้น/ไร่</span>
              <span>🏷️ ${p.production_standard || 'GAP'}</span>
            </div>
          </div>
        </div>

        <!-- 2D Garden Visual Cluster -->
        <div class="garden-cluster-map">
          <div class="garden-map-title">📍 ผังจำลอง 7 จุดสำรวจ (จุดละ 5 ต้น):</div>
          <div class="garden-clusters-grid">
            ${pointsClustersHtml}
          </div>
          <div class="garden-map-legend">
            <span class="legend-item"><span class="legend-dot green"></span> ตรวจแล้ว</span>
            <span class="legend-item"><span class="legend-dot amber"></span> ยังไม่ตรวจ/ค้าง</span>
          </div>
        </div>

        <!-- Progress and Action Footer -->
        <div class="plot-card-footer">
          <div class="card-progress-bar-wrap">
            <div class="card-progress-bar">
              <div class="card-progress-fill ${p.status === 'complete' ? 'fill-green' : 'fill-orange'}" style="width:${p.percentComplete}%;"></div>
            </div>
            <div class="card-progress-numbers">
              <strong>ความคืบหน้า ${p.percentComplete}%</strong>
              <span>${p.totalTreesChecked}/35 ต้น (ครบ ${p.completedPoints}/7 จุด)</span>
            </div>
          </div>

          ${p.status === 'incomplete' ? `
            <div class="card-missing-alert">
              <strong>⚠️ จุดที่ยังค้าง:</strong> ${escapeHtml(p.missingSummary)}
            </div>
          ` : ''}

          <div style="display:flex; justify-content:space-between; align-items:center; margin-top:10px; gap:8px;">
            <button type="button" class="button primary small" style="flex:1; justify-content:center; display:flex; align-items:center; gap:6px;"
                    onclick="window.chalJumpToPoint(${p.id}, '${nextPendingPoint.label}', 'C')">
              🌴 ${p.status === 'complete' ? 'ดูข้อมูลคาดการณ์' : `ตรวจต่อที่ "${nextPendingPoint.label}"`}
            </button>
          </div>
        </div>
      </div>
    `;
  }).join('');

  grid.innerHTML = html;
}

window.chalJumpToPoint = function(plotId, pointLabel, treePos) {
  chalState.selectedPlotId = Number(plotId);
  chalState.selectedPointLabel = pointLabel || 'จุดที่ 1';
  chalState.selectedTreePos = treePos || 'C';

  // Switch to forecast tab
  showChalTab('forecast');

  const plotSelect = cel('chalForecastPlotSelect');
  if (plotSelect) {
    plotSelect.value = plotId;
  }

  loadForecastMatrix();

  // Scroll smoothly to forecast controls
  setTimeout(() => {
    cel('chalTab_forecast')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 100);
};

export function exportBoard2DCsv() {
  if (!chalState.board2dData || !chalState.board2dData.plots) {
    alert('ยังไม่มีข้อมูลกระดาน 2D สำหรับส่งออก');
    return;
  }

  const plots = chalState.board2dData.plots;
  const rows = [];
  rows.push([
    'ลำดับ',
    'จังหวัด',
    'แปลง',
    'เกษตรกรเจ้าของสวน',
    'เบอร์โทร',
    'ที่อยู่',
    'พื้นที่ให้ผล (ไร่)',
    'ต้น/ไร่',
    'สถานะความครบถ้วน',
    'ต้นที่ตรวจแล้ว (จาก 35)',
    'เปอร์เซ็นต์ความคืบหน้า (%)',
    'จุดที่ 1 (ตรวจ/5)',
    'จุดที่ 2 (ตรวจ/5)',
    'จุดที่ 3 (ตรวจ/5)',
    'จุดที่ 4 (ตรวจ/5)',
    'จุดที่ 5 (ตรวจ/5)',
    'จุดที่ 6 (ตรวจ/5)',
    'จุดที่ 7 (ตรวจ/5)',
    'รายละเอียดที่ยังค้างตรวจ',
    'จำนวนรอบตัดที่บันทึก (แบบที่ 3)',
    'ผลผลิตรอบตัดรวม (ผล)',
  ]);

  plots.forEach((p, idx) => {
    const provName = getProvinceLabel(p.province_code);
    const statusText = p.status === 'complete' ? 'ครบ 100%' : p.status === 'incomplete' ? 'ยังเช็คไม่ครบ' : 'ยังไม่เริ่มสำรวจ';
    const ptCounts = (p.points || []).map((pt) => `${pt.activeTrees}/5`);

    rows.push([
      idx + 1,
      provName,
      p.plot_label,
      p.full_name,
      p.phone || '',
      p.address || '',
      p.productive_area_rai || 0,
      p.trees_per_rai || 35,
      statusText,
      p.totalTreesChecked,
      p.percentComplete,
      ptCounts[0] || '0/5',
      ptCounts[1] || '0/5',
      ptCounts[2] || '0/5',
      ptCounts[3] || '0/5',
      ptCounts[4] || '0/5',
      ptCounts[5] || '0/5',
      ptCounts[6] || '0/5',
      p.missingSummary || '',
      p.cutsCount || 0,
      p.totalCutYield || 0,
    ]);
  });

  const csvContent = '\uFEFF' + rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `coconut_2d_inspection_board_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

window.chalShowKnowledge = function() {
  showChalTab('knowledge');
};
