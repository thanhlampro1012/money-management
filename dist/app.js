import { getCategories, createEmptyState, createDemoState, localDate, monthKey, shiftMonth, daysInMonth, isValidDate, formatMoney, validateState, deriveMonthly, accountBalance, allTimeBalance, filterTransactions, createRecurringTransaction, skipRecurringOccurrence, uid } from './finance.js';

import { openDeviceBooks, ACTIVE_BOOK } from './device-books.js';
import { LedgerStore } from './storage.js';
import { makeExcel, EXCEL_MIME, excelFilename } from './export.js';
import { initTheme, getThemePreference, getResolvedTheme, setThemePreference } from './theme.js';
import { BackupManager } from './backup.js';
import { LocalVault, EncryptedBackupRepository, unlockVaultBeforeApp, VAULT_KEY } from './vault.js';
import { GitHubCloudSync } from './cloud.js';
import { FirebaseLedgerSync } from './firebase-sync.js';
import { parseVndAmount as parseAmount, formatVndInput as formatAmount } from './input.js';
import { parseQuick, expandMoney, frequentEntries, fold } from './quick.js';
import { ledgerDays, samePointComparison, dailyAllowance, monthElapsed, monthStory, recentMonths, goalPlan, budgetsToCopy, shiftDate, weekday } from './insight.js';
import { initPwa, renderPwaSettings } from './pwa.js';

initTheme();
let deviceStorage;
try { deviceStorage = globalThis.localStorage; } catch { /* Read-only mode reports storage failure. */ }
const books = openDeviceBooks(deviceStorage);
const vault = new LocalVault({storage:books.storage});
await unlockVaultBeforeApp(vault);
const secureStorage = vault.adapter;
let ledger = new LedgerStore(secureStorage);
const KEY = 'vi-minh:v1';
const $ = (selector, root = document) => root.querySelector(selector);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const paths = {
  wallet:'M20 8V5a2 2 0 0 0-2-2H6a3 3 0 0 0 0 6h14v11H6a3 3 0 0 1-3-3V6m17 6h-5v5h5m-3-2.5h.01',
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  exchange:'M5 7h14m-4-4 4 4-4 4M19 17H5m4-4-4 4 4 4',
  pie:'M12 3v9h9A9 9 0 1 1 12 3Zm4 0a9 9 0 0 1 5 5h-5Z',
  target:'M21 12a9 9 0 1 1-9-9m0 4a5 5 0 1 0 5 5m-5 0 9-9m-5 0h5v5',
  chart:'M4 3v17h17M8 14l4-5 4 3 5-7',
  settings:'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8m-2-5h4l.7 3 2.6 1.5 3-.8 2 3.5-2.3 2.1v3l2.3 2.1-2 3.5-3-.8-2.6 1.5-.7 3h-4l-.7-3-2.6-1.5-3 .8-2-3.5 2.3-2.1v-3L1.7 10l2-3.5 3 .8L9.3 6Z',
  plus:'M12 5v14M5 12h14', chevron:'m9 5 7 7-7 7', chevronLeft:'m15 5-7 7 7 7', down:'m6 9 6 6 6-6',
  close:'m6 6 12 12M18 6 6 18', menu:'M4 6h16M4 12h16M4 18h16', search:'M21 21l-5-5M10.5 3a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15',
  download:'M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5', upload:'M12 16V4m-5 5 5-5 5 5M4 16v5h16v-5',
  edit:'m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-4-4L5 15Z', trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  check:'m5 12 4 4L19 6', shield:'M12 3 3 7v5c0 5 9 9 9 9s9-4 9-9V7Zm-4 9 3 3 5-5',
  income:'M12 4v16m-6-6 6 6 6-6M4 4h16', expense:'M12 20V4m-6 6 6-6 6 6M4 20h16',
  book:'M5 3h13v18H7a2 2 0 0 1-2-2V3m3 5h7M8 12h7M8 16h4',
  moon:'M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z', sun:'M12 3V1m0 22v-2M3 12H1m22 0h-2M5 5 3.5 3.5M20.5 20.5 19 19M5 19l-1.5 1.5M20.5 3.5 19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
  calendar:'M4 5h16v16H4zM8 3v4m8-4v4M4 10h16', more:'M5 12h.01M12 12h.01M19 12h.01',
  utensils:'M5 3v7m3-7v7m-6-7v7h6m-3 0v11M17 3c-3 4-3 8 1 9v9m0-18v9',
  shopping:'M4 8h16l1 13H3ZM8 8V6a4 4 0 0 1 8 0v2', car:'m5 5-2 9v5h3v-3h12v3h3v-5l-2-9ZM4 11h16M7 14h.01M17 14h.01',
  home:'m3 10 9-7 9 7M5 9v12h14V9M9 21v-7h6v7', coffee:'M4 8h12v7a6 6 0 0 1-12 0Zm12 1h3a3 3 0 0 1 0 6h-3M6 3v2m4-2v2m4-2v2M3 21h15',
  heart:'M20 5c-4-4-8 1-8 1S8 1 4 5s0 9 8 15c8-6 12-11 8-15Z', book:'M3 4c4-1 7 0 9 2 2-2 5-3 9-2v15c-4-1-7 0-9 2-2-2-5-3-9-2Zm9 2v15',
  gift:'M3 8h18v4H3zM5 12v9h14v-9M12 8v13m0-13H7a2.5 2.5 0 1 1 2.5-2.5L12 8Zm0 0h5a2.5 2.5 0 1 0-2.5-2.5L12 8Z',
  briefcase:'M3 7h18v14H3zM8 7V3h8v4M3 12c6 4 12 4 18 0m-9 0v4', coins:'M12 3c5 0 8 2 8 4s-3 4-8 4-8-2-8-4 3-4 8-4Zm-8 4v6c0 5 16 5 16 0V7M4 13v4c0 5 16 5 16 0v-4',
  bank:'m2 8 10-5 10 5ZM4 10v9m5-9v9m6-9v9m5-9v9M2 21h20', phone:'M7 2h10v20H7zM11 18h2', plane:'m3 10 7 1 6-8 2 1-3 8 6 3-1 2-7-2-4 6-2-1 2-7-6-1Z',
  laptop:'M5 3h14v13H5zM2 20h20l-3-4H5Z', umbrella:'M12 3C6 3 2 7 2 12h20c0-5-4-9-10-9Zm0 9v7a2 2 0 0 0 4 0M12 1v2',
  play:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm-2 5 6 4-6 4Z', 'trending-up':'m3 17 6-6 4 4 8-10m-6 0h6v6', smartphone:'M7 2h10v20H7zM11 18h2',
  info:'M12 8h.01M12 11v6M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', reset:'M3 10a9 9 0 1 1 1 8M3 3v7h7', logout:'M10 3H3v18h7M8 12h13m-5-5 5 5-5 5'
};
const icon = (name, cls = '') => `<svg class="icon ${cls}" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name] || paths.wallet}"/></svg>`;
const money = amount => esc(formatMoney(amount));
const category = id => getCategories(state).find(c => c.id === id);
const account = id => state.accounts.find(a => a.id === id);
// Ô số tiền nào cũng hiểu cách viết tắt 85k, 1tr2.
const parseVndAmount = (value, limits) => parseAmount(expandMoney(value), limits);
const formatVndInput = value => formatAmount(expandMoney(value));
const clone = () => structuredClone(state);
const monthLabel = month => `Tháng ${Number(month.slice(5))}, ${month.slice(0,4)}`;
const dateLabel = date => `${date.slice(8,10)}/${date.slice(5,7)}/${date.slice(0,4)}`;
const percent = n => new Intl.NumberFormat('vi-VN', {maximumFractionDigits:1}).format(n);
const routes = [ ['overview','calendar','Tháng này'], ['transactions','book','Sổ ghi'], ['budgets','pie','Ngân sách'], ['goals','target','Để dành'], ['wallets','wallet','Ví'], ['recurring','calendar','Định kỳ'], ['reports','chart','Nhìn lại'], ['categories','grid','Danh mục'] ];
const ui = {month:monthKey(localDate()), route:'overview', query:'',type:'all',categoryId:'all',accountId:'all',page:1,allMonths:false,customRange:false,startDate:'',endDate:'',day:0,quickText:'',quickEdits:{},fresh:[],freshTimer:0,stamped:'',open:{},menu:false};
let storageIssue = '', corruptRaw = null, lastFocus = null;
let formDirty = false;
let pendingStorageRefresh = false;
let profileDraft = null;
let backupsReady = false, backupNeedsRecovery = false, backupNotice = '';
let importRequest = 0, dialogRevision = 0, updateInProgress = false;
let pendingEncryptedImport = null, cloudBusy = false;
const mobileNavigation = matchMedia('(max-width: 850px)');
const primaryMissingAtBoot = readPrimaryRaw() === null;
let state = loadState();
let backups = null, cloud = null, firebaseSync = null;
backups = new BackupManager({
  repository: new EncryptedBackupRepository(vault, undefined, books.prefix),
  storage: books.storage,
  encryptExternal: raw => vault.enabled ? vault.encryptExport(raw) : JSON.stringify(JSON.parse(raw),null,2),
  getCurrentRaw: readPrimaryRaw,
  getCurrentState: () => {
    const raw = readPrimaryRaw();
    if (raw === null) throw new Error('Bản lưu chính chưa sẵn sàng.');
    return validateState(JSON.parse(raw));
  },
  download: (content, filename) => download(content, filename, 'application/json;charset=utf-8'),
  onChange: () => { if (backups) refreshBackupStatus(); },
});
cloud = new GitHubCloudSync({ vault, readState: () => state, onChange: () => { if (cloud) refreshCloudStatus(); } });
firebaseSync = new FirebaseLedgerSync({
  vault, readState: () => state, automatic:true, storage:deviceStorage ?? null, bookStorage:books.storage,
  canUpload: () => backupsReady && !storageIssue && !backupNeedsRecovery && books.belongsTo(firebaseSync.config.projectId, firebaseSync.user?.uid),
  selectBook: (project, uid) => {
    if (books.select(project, uid, vault.getMetadata('firebase'))) return true;
    document.getElementById('app').inert = true;
    location.reload();
    return false;
  },
  // A remote revision may replace the ledger ONLY when local edits are clean.
  canApplyRemote: () => backupsReady && !savingLedger && !cloudBusy && !formDirty && !$('.modal') && !backupNeedsRecovery && !storageIssue && (profileDraft === null || profileDraft === state.profile.name) && !document.activeElement?.matches('#firebase-settings input, #firebase-settings textarea') && books.belongsTo(firebaseSync.config.projectId, firebaseSync.user?.uid),
  applyRemote: async remote => commit(remote, {replace: true, reason: 'Nhận sổ Firebase', cloudPush: false, firebasePush: false}),
  onChange: () => { if (firebaseSync) refreshFirebaseStatus(); },
});

function readPrimaryRaw() {
  try { return secureStorage.getItem(KEY); } catch { return undefined; }
}

function loadState() {
  const result = ledger.load();
  storageIssue = result.issue || '';
  corruptRaw = result.corruptRaw ?? null;
  return result.state;
}

async function applyStorageRefresh(notify = false) {
  if (vault.enabled) await vault.refresh();
  pendingStorageRefresh = false;
  const latest = ledger.refresh();
  state = latest.state; storageIssue = latest.issue; corruptRaw = latest.corruptRaw;
  sanitizeFilters(); render();
  if (notify) toast(latest.issue || 'Đã cập nhật dữ liệu từ tab khác.', Boolean(latest.issue));
}

function sanitizeFilters() {
  if (ui.accountId !== 'all' && !state.accounts.some(account => account.id === ui.accountId)) ui.accountId = 'all';
  if (ui.categoryId !== 'all' && !category(ui.categoryId)) ui.categoryId = 'all';
}

let savingLedger = false;
async function commit(next, { replace = false, reason = 'Cập nhật sổ', cloudPush = true, firebasePush = true } = {}) {
  if (deviceStorage && !books.isCurrent()) { location.reload(); return false; }
  if (savingLedger) { toast('Thay đổi trước đang được lưu. Hãy thử lại sau khi hoàn tất.', true); return false; }
  if (!backupsReady) { toast('Đang mở sổ và kiểm tra bản sao. Hãy lưu lại sau một chút.', true); return false; }
  if (backupNeedsRecovery && !replace) { toast('Có lịch sử của sổ trước. Hãy chọn khôi phục hoặc xác nhận dùng sổ trống trong Cài đặt trước khi ghi tiếp.', true); return false; }
  savingLedger = true;
  const previous = JSON.stringify(state);
  let previousPersistedState = null;
  try { const raw = readPrimaryRaw(); if (typeof raw === 'string') previousPersistedState = validateState(JSON.parse(raw)); } catch { /* Guard corrupt prior revisions. */ }
  try {
    state = ledger.save(next, { replace });
    // In encrypted mode LedgerStore writes into an in-memory adapter. Do not
    // report success until WebCrypto has encrypted and committed the revision.
    if (vault.enabled) await vault.flush();
    storageIssue = ''; corruptRaw = null;
    if (replace) { profileDraft = null; backupNeedsRecovery = false; }
  } catch (error) {
    if (vault.enabled) {
      vault.rollback();
      try { if (error.code === 'CONFLICT') await vault.refresh(); } catch (refreshError) { storageIssue = refreshError.message; }
      ledger = new LedgerStore(secureStorage);
      const snapshot = ledger.load(); state = snapshot.state;
      storageIssue = storageIssue || snapshot.issue;
      corruptRaw = snapshot.corruptRaw;
    }
    if (error.code === 'CONFLICT') {
      pendingStorageRefresh = false;
      if (!vault.enabled) await applyStorageRefresh();
      render(); refreshDraftChoices();
      const fieldError = $('#modal-error');
      if (fieldError) fieldError.textContent = 'Sổ vừa thay đổi ở tab khác. Nội dung bạn nhập vẫn được giữ. Kiểm tra lại biểu mẫu rồi bấm Lưu để áp dụng vào sổ mới nhất.';
    } else if (error.code) {
      storageIssue = error.message; render();
    }
    toast(error.message || 'Không lưu được thay đổi. Dữ liệu hiện tại vẫn được giữ.', true);
    savingLedger = false;
    return false;
  }
  savingLedger = false;
  if (JSON.stringify(state) !== previous) {
    if (firebasePush && firebaseSync?.status().signedIn) void firebaseSync.localChanged().catch(error => toast(error.message, true));
    try {
      if (previousPersistedState) backups.record(previousPersistedState, 'Trước khi thay đổi sổ', {historyOnly:true}).catch(()=>{});
      Promise.resolve(backups.record(state, reason)).catch(() => {
        backupNotice = 'Sổ đã lưu trên trình duyệt, nhưng bản sao tự động chưa hoàn tất. Mở Cài đặt để kiểm tra hoặc tải JSON.';
        refreshBackupStatus();
      });
      if (cloudPush && cloud?.connection) void cloud.push(state);
    } catch {
      backupNotice = 'Sổ đã lưu trên trình duyệt. Hãy kiểm tra lại sao lưu tự động trong Cài đặt.';
    }
  }
  sanitizeFilters(); render(); return true;
}

function toast(message, error = false, action = null) {
  const item = document.createElement('div'); item.className = `toast${error?' error':''}`;
  item.innerHTML = `<span>${esc(message)}</span>${action?`<button class="btn link" data-action="${action.action}" data-id="${esc(action.id)}">${action.label}</button>`:''}`;
  const region = $('#toast-region'); region.replaceChildren();
  region.append(item); setTimeout(() => item.remove(), error?7500:action?9000:4200);
}

function getRoute() { const r = location.hash.slice(1); return [...routes.map(r=>r[0]),'settings'].includes(r) ? r : 'overview'; }
function currentTransactions() { return filterTransactions(state,{month:ui.allMonths||ui.customRange?'':ui.month,startDate:ui.customRange?ui.startDate:'',endDate:ui.customRange?ui.endDate:'',type:ui.type,categoryId:ui.categoryId,accountId:ui.accountId,query:ui.query}); }
function transactionScope() { return ui.customRange?`${dateLabel(ui.startDate)} đến ${dateLabel(ui.endDate)}`:ui.allMonths?'Tất cả thời gian':monthLabel(ui.month); }
function transactionFilterLabel() { return [ui.type!=='all'?({income:'Thu nhập',expense:'Chi tiêu',transfer:'Chuyển giữa ví'}[ui.type]):'Tất cả loại giao dịch',ui.accountId!=='all'?account(ui.accountId)?.name:'Tất cả ví',ui.categoryId!=='all'?category(ui.categoryId)?.name:'Tất cả danh mục',ui.query?`Tìm kiếm: ${ui.query}`:''].filter(Boolean).join(', '); }
const num = amount => new Intl.NumberFormat('vi-VN').format(amount).replace('-', '−');
const spoken = amount => money(amount).replace('-', '−');
const WEEKDAYS = ['Chủ nhật','Thứ Hai','Thứ Ba','Thứ Tư','Thứ Năm','Thứ Sáu','Thứ Bảy'];
const dayName = date => `${WEEKDAYS[weekday(date)]}, ${Number(date.slice(8))}/${Number(date.slice(5,7))}`;
const shortDate = date => `${Number(date.slice(8))}/${Number(date.slice(5,7))}${date.slice(0,4)===localDate().slice(0,4)?'':`/${date.slice(0,4)}`}`;
function nearDay(date) {
  const today = localDate();
  if (date === today) return 'hôm nay';
  if (date === shiftDate(today,-1)) return 'hôm qua';
  return dayName(date).toLocaleLowerCase('vi') + (date.slice(0,4) === today.slice(0,4) ? '' : `/${date.slice(0,4)}`);
}
/** Số gọn cho nhãn biểu đồ: 5.700.000 thành "5,7tr". */
function brief(amount) {
  if (amount >= 1e9) return `${percent(amount/1e9)} tỷ`;
  if (amount >= 1e6) return `${percent(amount/1e6)}tr`;
  return `${percent(amount/1e3)}k`;
}

function monthControl(compact = false) {
  return `<div class="month-control${compact?' compact':''}"><button class="icon-btn" data-action="month-prev" aria-label="Tháng trước" ${ui.month==='1900-01'?'disabled':''}>${icon('chevronLeft')}</button><span class="month-input-wrap"><label class="visually-hidden" for="selected-month">Chọn tháng</label><span class="month-caption" aria-hidden="true">${compact?'Đổi tháng':monthLabel(ui.month)}</span><input type="month" id="selected-month" value="${ui.month}" min="1900-01" max="9999-12" required></span><button class="icon-btn" data-action="month-next" aria-label="Tháng sau" ${ui.month==='9999-12'?'disabled':''}>${icon('chevron')}</button></div>`;
}
function addButton(label='Ghi một khoản') { return `<button class="btn primary" data-action="add-transaction">${label}</button>`; }
function pageHeader(title, subtitle, actions='') { return `<header class="page-header"><div><h1 class="page-title" tabindex="-1">${title}</h1>${subtitle?`<p class="page-subtitle">${subtitle}</p>`:''}</div>${actions?`<div class="page-actions">${actions}</div>`:''}</header>`; }
function empty(title, detail, action='') { return `<div class="empty-state"><h3>${title}</h3><p>${detail}</p>${action}</div>`; }
function progress(value, { over = false, mark = null, label = 'Tiến độ' } = {}) {
  const safe = Math.min(100,Math.max(0,value));
  return `<div class="ruler${over?' is-over':''}" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${safe.toFixed(0)}" aria-valuetext="${percent(value)}%" aria-label="${esc(label)}"><span class="ruler-fill" style="width:${safe}%"></span>${mark!==null&&mark>0&&mark<100?`<span class="ruler-mark" style="left:${mark.toFixed(1)}%"></span>`:''}</div>`;
}

const DOCK = ['overview','transactions','budgets'];
function render() {
  ui.route = getRoute();
  const title = routes.find(r=>r[0]===ui.route)?.[2] || 'Cài đặt';
  document.title = `${title} | Money Management`;
  const typing = document.activeElement?.id === 'quick-input' ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  const dark = getResolvedTheme()==='dark', themeLabel = dark?'Bật chế độ sáng':'Bật chế độ tối';
  $('#app').innerHTML = `<div class="app-shell">
    <header class="cover"><a class="brand" href="#overview"><img src="./icon.svg" width="28" height="28" alt=""><span>Money Management</span></a><a class="storage-link" id="backup-save-status" href="#settings" aria-live="polite">${saveStatusMarkup()}</a><button class="icon-btn theme-toggle" data-action="toggle-theme" aria-label="${themeLabel}" title="${themeLabel}">${icon(dark?'sun':'moon')}</button></header>
    ${ui.menu?'<button class="mobile-overlay" data-action="close-menu" aria-label="Đóng mục lục"></button>':''}
    <nav id="navigation-panel" class="sidebar${ui.menu?' open':''}" aria-label="Các trang trong sổ" ${mobileNavigation.matches&&!ui.menu?'inert':''}>
      <div class="sheet-head"><strong>Mục lục</strong><button class="icon-btn sidebar-close" data-action="close-menu" aria-label="Đóng mục lục">${icon('close')}</button></div>
      ${[...routes,['settings','settings','Cài đặt']].map(([id,,label])=>`<a href="#${id}" class="nav-item${ui.route===id?' active':''}" ${ui.route===id?'aria-current="page"':''}>${label}</a>`).join('')}
    </nav>
    <main class="main" id="main-content" ${mobileNavigation.matches&&ui.menu?'inert':''}>
    <div class="page page-${ui.route}">${storageIssue?`<div class="storage-warning" role="alert"><span>${esc(storageIssue)}</span><a href="#settings">Mở cài đặt</a></div>`:''}<div id="backup-attention">${backupAttentionMarkup()}</div>${renderPage()}</div></main>
    <nav class="dock" aria-label="Lối tắt" ${ui.menu?'inert':''}>${DOCK.map((id,index)=>{const route=routes.find(r=>r[0]===id);return `<a href="#${id}" ${ui.route===id?'aria-current="page"':''}>${icon(route[1])}<span>${route[2]}</span></a>${index===1?`<button class="dock-add" data-action="focus-quick" aria-label="Ghi một khoản">${icon('plus')}</button>`:''}`;}).join('')}<button data-action="open-menu" aria-controls="navigation-panel" aria-expanded="${ui.menu}">${icon('menu')}<span>Mục lục</span></button></nav></div>`;
  document.body.style.overflow = $('.modal') || (mobileNavigation.matches && ui.menu) ? 'hidden' : '';
  if (typing) { const input=$('#quick-input'); if (input) { input.focus({preventScroll:true}); input.setSelectionRange(...typing); } }
  if (ui.fresh.length) { clearTimeout(ui.freshTimer); ui.freshTimer = setTimeout(()=>{ui.fresh=[];}, 1500); }
}

function renderPage() {
  return ({overview:renderOverview,transactions:renderTransactions,recurring:renderRecurring,categories:renderCategories,budgets:renderBudgets,goals:renderGoals,wallets:renderWallets,reports:renderReports,settings:renderSettings}[ui.route])();
}
function demoNotice() { return state.demo?`<div class="demo-notice"><span>Đây là sổ mẫu để xem thử.</span><button class="btn link" data-action="start-fresh">Mở sổ trắng của tôi</button></div>`:''; }

/* Ghi nhanh: một dòng chữ, đọc hiểu ngay trên máy. */
function quickEntries() {
  return parseQuick(ui.quickText, state, localDate()).map((entry,index)=>{
    const edit = ui.quickEdits[index]; if (!edit) return entry;
    const next = {...entry};
    if (edit.categoryId && category(edit.categoryId) && entry.type !== 'transfer') { next.categoryId = edit.categoryId; next.type = category(edit.categoryId).type; next.guessed = false; }
    if (edit.accountId && account(edit.accountId) && entry.type !== 'transfer') next.accountId = edit.accountId;
    return next;
  });
}
function quickPreview() {
  if (!ui.quickText.trim()) return '';
  return quickEntries().map((entry,index)=>{
    if (!entry.ok) return `<li class="quick-line is-missing"><span>${entry.note?`<b>${esc(entry.note)}</b> bao nhiêu tiền?`:'Chưa thấy số tiền.'} Thêm số vào câu, ví dụ 35k.</span></li>`;
    const sum = `<b class="${entry.type==='income'?'money-in':''}">${entry.type==='income'?'Thu':entry.type==='expense'?'Chi':'Chuyển'} ${money(entry.amount)}</b>`;
    if (entry.type === 'transfer') return `<li class="quick-line">${sum}<span>từ ${esc(account(entry.accountId)?.name)} sang ${esc(account(entry.transferToAccountId)?.name)}, ${nearDay(entry.date)}</span></li>`;
    const options = [['expense','Chi'],['income','Thu']].map(([type,label])=>`<optgroup label="${label}">${getCategories(state).filter(c=>c.type===type).map(c=>`<option value="${esc(c.id)}" ${c.id===entry.categoryId?'selected':''}>${esc(c.name)}</option>`).join('')}</optgroup>`).join('');
    const said = entry.note && fold(entry.note)!==fold(category(entry.categoryId)?.name) ? `<span class="quick-note">${esc(entry.note)}</span>` : '';
    return `<li class="quick-line">${sum}${said}<label><span class="visually-hidden">Danh mục</span><select class="inline-select" id="quick-category-${index}" data-quick="categoryId" data-index="${index}">${options}</select></label><label><span class="visually-hidden">Ví</span><select class="inline-select" id="quick-account-${index}" data-quick="accountId" data-index="${index}">${state.accounts.map(a=>`<option value="${esc(a.id)}" ${a.id===entry.accountId?'selected':''}>${esc(a.name)}</option>`).join('')}</select></label><span>${nearDay(entry.date)}</span></li>`;
  }).join('');
}
function quickMarkup() {
  const often = frequentEntries(state, localDate());
  return `<form id="quick-form" class="quick" autocomplete="off"><label for="quick-input">Ghi vào sổ</label><div class="quick-row"><input id="quick-input" type="text" value="${esc(ui.quickText)}" placeholder="cà phê 35k" maxlength="300" enterkeyhint="done" autocapitalize="off" spellcheck="false" aria-describedby="quick-help"><button class="btn primary" type="submit">Ghi</button></div><ul id="quick-preview" class="quick-preview" aria-live="polite">${quickPreview()}</ul><p id="quick-help" class="quick-help">${often.length?`Hay ghi: ${often.map(item=>`<button type="button" class="btn link" data-action="quick-fill" data-text="${esc(`${item.note} ${num(item.amount)}`)}">${esc(item.note)} ${brief(item.amount)}</button>`).join('')}`:'Viết như nói: “hôm qua grab 45k”, “lương 12tr”, “cà phê 35k, gửi xe 5k”.'}<button type="button" class="btn link" data-action="add-transaction">Ghi bằng phiếu đầy đủ</button></p></form>`;
}
function refreshQuick() {
  const list = $('#quick-preview'); if (list) list.innerHTML = quickPreview();
}
async function submitQuick() {
  const entries = quickEntries(), input = $('#quick-input');
  if (!entries.length) { input?.focus(); return; }
  if (entries.some(entry=>!entry.ok)) { refreshQuick(); input?.focus(); toast('Còn khoản chưa có số tiền. Thêm số vào câu rồi ghi lại.', true); return; }
  const next = clone(), stamp = Date.now();
  const records = entries.map((entry,index)=>{
    const record = {id:uid(),type:entry.type,amount:entry.amount,date:entry.date,categoryId:entry.categoryId,accountId:entry.accountId,note:entry.note,createdAt:new Date(stamp+index).toISOString()};
    if (entry.type==='transfer') record.transferToAccountId = entry.transferToAccountId;
    return record;
  });
  next.transactions.push(...records);
  try { validateState(next); } catch(error) { toast(error.message, true); return; }
  const text = ui.quickText, edits = ui.quickEdits;
  ui.quickText = ''; ui.quickEdits = {}; ui.fresh = records.map(item=>item.id);
  if (!await commit(next,{reason:'Ghi nhanh'})) { ui.quickText = text; ui.quickEdits = edits; ui.fresh = []; render(); return; }
  $('#quick-input')?.focus({preventScroll:true});
  const first = records[0], elsewhere = records.length===1 && first.date.slice(0,7)!==ui.month ? ` vào ${monthLabel(first.date.slice(0,7)).toLowerCase()}` : '';
  toast(records.length>1?`Đã ghi ${records.length} khoản.`:`Đã ghi ${first.note||category(first.categoryId)?.name}, ${formatMoney(first.amount)}${elsewhere}.`, false, {label:'Hoàn tác',action:'undo-entries',id:records.map(item=>item.id).join(',')});
}
async function undoEntries(ids, button) {
  const gone = new Set(ids.split(',')), next = clone();
  next.transactions = next.transactions.filter(item=>!gone.has(item.id));
  button.closest('.toast')?.remove();
  if (next.transactions.length===state.transactions.length) return;
  if (await commit(next,{reason:'Hoàn tác'})) toast('Đã bỏ khoản vừa ghi.');
}

/* Trang sổ kẻ cột: Diễn giải, Mục, Ví, Thu, Chi, Còn. */
function entryMarkup(t) {
  const c = category(t.categoryId), moving = t.type === 'transfer';
  const wallet = moving ? `${account(t.accountId)?.name || 'Ví'} sang ${account(t.transferToAccountId)?.name || 'Ví'}` : account(t.accountId)?.name || 'Ví';
  const amount = `${t.type==='income'?'+':''}${num(t.amount)}`;
  return `<li class="${ui.fresh.includes(t.id)?'is-new':''}"><button class="entry type-${t.type}" data-action="edit-transaction" data-id="${esc(t.id)}"><span class="e-note">${esc(t.note || c?.name || 'Giao dịch')}</span><span class="e-cat">${esc(c?.name || 'Khác')}</span><span class="e-wallet">${esc(wallet)}</span><span class="e-in">${t.type==='income'?amount:''}</span><span class="e-out">${t.type==='income'?'':amount}</span></button></li>`;
}
function ledgerMarkup(transactions, limit = Infinity) {
  const days = ledgerDays(state, transactions, ui.route==='transactions'?ui.accountId:'all');
  const today = localDate(), plain = ui.route==='overview' || (ui.type==='all'&&ui.categoryId==='all'&&!ui.query);
  return `<div class="ledger"><div class="ledger-head" aria-hidden="true"><span>Diễn giải</span><span>Mục</span><span>Ví</span><span>Thu</span><span>Chi</span><span>Còn</span></div>${days.slice(0,limit).map(day=>`<section class="day"><h3 class="day-head"><span class="d-date">${day.date===today?'Hôm nay, ':day.date===shiftDate(today,-1)?'Hôm qua, ':''}${day.date===today||day.date===shiftDate(today,-1)?shortDate(day.date):`${dayName(day.date)}${day.date.slice(0,4)===today.slice(0,4)?'':`/${day.date.slice(0,4)}`}`}</span><span class="d-in">${plain&&day.income&&day.items.length>1?num(day.income):''}</span><span class="d-out">${plain&&day.expense&&day.items.length>1?num(day.expense):''}</span><span class="d-left"><span class="d-word">còn </span>${num(day.closing)}</span></h3><ul>${day.items.map(entryMarkup).join('')}</ul></section>`).join('')}</div>`;
}

/* Cột chi theo ngày. Ngày trả tiền nhà quá cao thì cắt ngọn và ghi rõ số, để các ngày thường vẫn đọc được. */
function dayChart(m) {
  const values = m.daily.map(d=>d.expense), spent = values.filter(Boolean).sort((a,b)=>a-b);
  if (!spent.length) return '';
  const today = localDate(), current = ui.month===monthKey(today), typical = spent[Math.floor(spent.length/2)], top = spent.at(-1);
  const usual = spent.filter(v=>v<=typical*8), cap = spent.length > 4 && top > usual.at(-1)*1.8 ? usual.at(-1) : top;
  const picked = ui.day && ui.day<=values.length ? ui.day : current ? Number(today.slice(8)) : values.indexOf(top)+1;
  const cut = values.map((v,i)=>v>cap?i+1:0).filter(Boolean);
  return `<section class="days" aria-label="Chi theo ngày"><div class="day-chart" id="day-chart" role="group" aria-label="Mỗi cột là một ngày. Dùng phím mũi tên để chuyển ngày.">${values.map((v,i)=>{
    const day=i+1,date=`${ui.month}-${String(day).padStart(2,'0')}`,future=current&&date>today;
    return `<button type="button" class="day-col${day===picked?' is-picked':''}${future?' is-future':''}${v>cap?' is-cut':''}${[0,6].includes(weekday(date))?' is-weekend':''}" data-action="pick-day" data-day="${day}" tabindex="${day===picked?0:-1}" aria-pressed="${day===picked}" aria-label="${dayName(date)}: ${v?`chi ${money(v)}`:'không chi'}"><span class="day-bar" style="height:${v?Math.max(3,Math.min(1,v/cap)*100).toFixed(1):0}%">${v>cap&&(cut.length<4||v===top)?`<i>${brief(v)}</i>`:''}</span></button>`;}).join('')}</div>
    <div class="day-axis" aria-hidden="true">${[1,8,15,22,values.length].map(d=>`<span style="left:${((d-.5)/values.length*100).toFixed(2)}%">${d}</span>`).join('')}</div>
    <p class="day-readout" id="day-readout" aria-live="polite">${dayReadout(m,picked)}</p></section>`;
}
function dayReadout(m, day) {
  const date=`${ui.month}-${String(day).padStart(2,'0')}`, items=m.transactions.filter(t=>t.type==='expense'&&t.date===date).sort((a,b)=>b.amount-a.amount);
  if (!items.length) return `<b>${dayName(date)}</b> ${date>localDate()?'chưa tới.':'không chi đồng nào.'}`;
  const names=items.slice(0,3).map(t=>t.note||category(t.categoryId)?.name).join(', ');
  return `<b>${dayName(date)}</b> chi <b>${money(m.daily[day-1].expense)}</b>: ${esc(names)}${items.length>3?` và ${items.length-3} khoản nữa`:''}.`;
}
function pickDay(day, focus=false) {
  ui.day=day; const m=deriveMonthly(state,ui.month);
  document.querySelectorAll('.day-col').forEach(col=>{const on=Number(col.dataset.day)===day;col.classList.toggle('is-picked',on);col.setAttribute('aria-pressed',String(on));col.tabIndex=on?0:-1;if(on&&focus)col.focus({preventScroll:true});});
  const readout=$('#day-readout'); if(readout)readout.innerHTML=dayReadout(m,day);
}

function budgetRow(b, m, full=false) {
  const spent=m.categoryTotals.find(c=>c.categoryId===b.categoryId)?.amount||0, c=category(b.categoryId), p=spent/b.amount*100, mark=monthElapsed(ui.month,localDate());
  const pace = p>100?`Vượt ${money(spent-b.amount)}`:p===100?'Vừa hết':`Còn ${money(b.amount-spent)}`;
  const largest = full ? Math.max(0,...m.transactions.filter(t=>t.type==='expense'&&t.categoryId===b.categoryId).map(t=>t.amount)) : 0;
  // Tiền nhà trả một lần đầu tháng không phải là "tiêu nhanh".
  const fast = full && p<100 && mark<100 && p>mark+12 && largest<spent*.6 ? ', đang tiêu nhanh hơn ngày trong tháng' : '';
  return `<li class="budget-row"><div class="row-line"><span class="row-name">${esc(c?.name)}</span><span class="row-num ${p>100?'is-over':''}">${pace}${fast}</span></div>${progress(p,{over:p>100,mark,label:`Đã dùng ngân sách ${c?.name}`})}${full?`<div class="row-line row-sub"><span>${num(spent)} trên ${num(b.amount)} ₫</span><button class="btn link" data-action="edit-budget" data-id="${b.id}" aria-label="Sửa ngân sách ${esc(c?.name)}">Sửa</button></div>`:''}</li>`;
}

function stampCard(g, small=false) {
  const p=g.saved/g.target*100;
  return `<div class="stamps${small?' is-small':''}" style="--stamp:${g.color}" role="img" aria-label="Đã được ${percent(p)}%">${Array.from({length:10},(_,i)=>{const part=Math.max(0,Math.min(1,p/10-i));return `<span class="stamp${part>=.4?' is-full':''}${ui.stamped===g.id&&part>0&&(p/10-i)<=1.0001?' is-new':''}"><b>${(i+1)*10}</b>${part>0?`<i style="--part:${(part*100).toFixed(0)}%">${icon(g.icon==='smartphone'?'phone':g.icon)}</i>`:''}</span>`;}).join('')}</div>`;
}
function goalSentence(g) {
  const plan=goalPlan(g,localDate());
  if(!plan.missing) return `Đủ rồi. ${esc(g.name)} đang chờ bạn.`;
  if(plan.late) return `Đã qua hẹn ${dateLabel(g.deadline)}, còn thiếu ${money(plan.missing)}.`;
  return `Để kịp ${dateLabel(g.deadline)}, mỗi tháng cất khoảng ${money(plan.monthly)}.`;
}

function setupPanel() {
  return `<section class="blank-page"><h2>Trang đầu còn trắng</h2><p>Gõ khoản vừa tiêu vào dòng phía trên rồi bấm Ghi. Muốn số dư khớp với tiền thật, cho sổ biết bạn đang có bao nhiêu.</p><div class="settings-actions"><button class="btn secondary" data-action="edit-wallet" data-id="${state.accounts[0].id}">Nhập tiền đang có</button><button class="btn link" data-action="load-demo">Xem thử sổ mẫu</button></div></section>`;
}

function renderOverview() {
  const m=deriveMonthly(state,ui.month), today=localDate(), current=ui.month===monthKey(today);
  const head=`<header class="page-header"><h1 class="page-title" tabindex="-1">${monthLabel(ui.month)}</h1>${monthControl(true)}</header>`;
  if (!state.transactions.length) return `${head}${quickMarkup()}${setupPanel()}`;
  const same=samePointComparison(state,ui.month,today), allowance=dailyAllowance(state,ui.month,today), later=ui.month>monthKey(today);
  const compare=!same?'':same.difference===0?`Bằng đúng ${same.running?'cùng kỳ tháng trước':'tháng trước đó'}.`:`${same.difference>0?'Nhiều hơn':'Ít hơn'} ${same.running?`cùng ngày này tháng trước`:'tháng trước đó'} ${money(Math.abs(same.difference))}.`;
  const rows=[['Đã thu',num(m.income),'#transactions'],[allTimeBalance(state)<0&&!state.demo?'Ví đang âm, bấm để nhập tiền đang có':current?'Đang có trong các ví':'Hiện có trong các ví',num(allTimeBalance(state)),'#wallets']];
  if(allowance) rows.push([allowance.left>0?`Còn tiêu được mỗi ngày, ${allowance.daysLeft} ngày tới`:'Đã tiêu quá ngân sách',num(allowance.left>0?allowance.perDay:-allowance.left),'#budgets']);
  else if(m.income) rows.push([m.net>=0?'Giữ lại được':'Chi quá phần thu',num(Math.abs(m.net)),'#reports']);
  const due=state.recurring.filter(r=>r.active&&r.nextDate<=shiftDate(today,7)).sort((a,b)=>a.nextDate.localeCompare(b.nextDate));
  const budgets=state.budgets.filter(b=>b.month===ui.month).map(b=>({b,p:(m.categoryTotals.find(c=>c.categoryId===b.categoryId)?.amount||0)/b.amount})).sort((a,b)=>b.p-a.p).slice(0,4).map(x=>x.b);
  const goal=state.goals.find(g=>g.saved<g.target)||state.goals[0];
  const side=[
    due.length?`<section class="side-block"><div class="side-head"><h2>Sắp phải trả, sắp nhận</h2><a href="#recurring">Xem lịch</a></div><ul class="due-list">${due.slice(0,4).map(r=>`<li><div><span class="row-name">${esc(r.note||category(r.categoryId)?.name)}</span><span class="row-sub ${r.nextDate<=today?'is-over':''}">${r.nextDate<today?`quá hẹn từ ${shortDate(r.nextDate)}`:nearDay(r.nextDate)}</span></div><span class="row-num ${r.type==='income'?'money-in':''}">${r.type==='income'?'+':''}${num(r.amount)}</span>${r.nextDate<=today?`<button class="btn secondary small" data-action="post-recurring" data-id="${r.id}">Ghi</button>`:''}</li>`).join('')}</ul></section>`:'',
    `<section class="side-block"><div class="side-head"><h2>Ngân sách</h2>${budgets.length?'<a href="#budgets">Xem hết</a>':''}</div>${budgets.length?`<ul class="budget-rows">${budgets.map(b=>budgetRow(b,m)).join('')}</ul>${current?'<p class="mark-note">Vạch đứng là hôm nay trong tháng.</p>':''}`:`<p class="row-sub">Đặt mức cho vài mục hay tiêu, sổ sẽ tính mỗi ngày còn bao nhiêu.</p><button class="btn secondary small" data-action="add-budget">Đặt ngân sách</button>`}</section>`,
    goal?`<section class="side-block"><div class="side-head"><h2>${esc(goal.name)}</h2><a href="#goals">Để dành</a></div>${stampCard(goal,true)}<p class="row-sub">${num(goal.saved)} trên ${num(goal.target)} ₫. ${goalSentence(goal)}</p></section>`:'',
  ].join('');
  return `${head}${demoNotice()}${quickMarkup()}
    <section class="tally"><div class="tally-main"><p class="tally-word">${current?'Đã chi':later?'Đã ghi trước':'Chi cả tháng'}</p><p class="tally-sum">${spoken(m.expense)}</p>${compare?`<p class="tally-note">${compare}</p>`:''}</div><dl class="leaders">${rows.map(([label,value,href])=>`<div><dt><a href="${href}">${label}</a></dt><dd>${value}</dd></div>`).join('')}</dl></section>
    ${dayChart(m)}
    <div class="spread"><section class="spread-main"><div class="side-head"><h2>${current?'Mấy ngày gần đây':'Cuối tháng'}</h2><a href="#transactions">Mở cả trang sổ</a></div>${m.transactions.length?ledgerMarkup(m.transactions,6):empty('Tháng này chưa ghi khoản nào','Gõ vào dòng phía trên, hoặc đổi sang tháng khác.')}</section><div class="spread-side">${side}</div></div>`;
}

function renderTransactions() {
  const list=currentTransactions(), size=60;
  const pages=Math.max(1,Math.ceil(list.length/size));ui.page=Math.min(pages,ui.page);
  const income=list.filter(t=>t.type==='income').reduce((s,t)=>s+t.amount,0),expense=list.filter(t=>t.type==='expense').reduce((s,t)=>s+t.amount,0);
  const period=ui.customRange?'range':ui.allMonths?'all':'month', active=[period!=='month',ui.type!=='all',ui.categoryId!=='all',ui.accountId!=='all'].filter(Boolean).length;
  return `${pageHeader('Sổ ghi','',(period==='month'?monthControl():`<span class="scope">${esc(transactionScope())}</span>`))}${demoNotice()}${quickMarkup()}
    <div class="finder"><div class="search-box">${icon('search')}<input id="transaction-search" type="search" placeholder="Tìm trong sổ" aria-label="Tìm giao dịch theo ghi chú, danh mục hoặc ví" value="${esc(ui.query)}" autocomplete="off"></div><details id="filters" class="filters-box" data-keep="filters" ${ui.open.filters??active?'open':''}><summary>Lọc${active?` (${active})`:''}</summary><div class="filters">
      <label><span>Khoảng thời gian</span><select class="form-control" id="filter-period"><option value="month" ${period==='month'?'selected':''}>Theo tháng</option><option value="range" ${period==='range'?'selected':''}>Từ ngày đến ngày</option><option value="all" ${period==='all'?'selected':''}>Tất cả thời gian</option></select></label>
      <label><span>Loại</span><select class="form-control" id="filter-type" data-filter="type"><option value="all">Thu, chi và chuyển</option><option value="income" ${ui.type==='income'?'selected':''}>Chỉ khoản thu</option><option value="expense" ${ui.type==='expense'?'selected':''}>Chỉ khoản chi</option><option value="transfer" ${ui.type==='transfer'?'selected':''}>Chuyển giữa ví</option></select></label>
      <label><span>Danh mục</span><select class="form-control" id="filter-category" data-filter="categoryId"><option value="all">Tất cả danh mục</option>${getCategories(state).map(c=>`<option value="${c.id}" ${ui.categoryId===c.id?'selected':''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label><span>Ví</span><select class="form-control" id="filter-account" data-filter="accountId"><option value="all">Tất cả ví</option>${state.accounts.map(a=>`<option value="${a.id}" ${ui.accountId===a.id?'selected':''}>${esc(a.name)}</option>`).join('')}</select></label>
      ${ui.customRange?`<label><span>Từ ngày</span><input class="form-control" id="filter-start-date" type="date" min="1900-01-01" max="9999-12-31" value="${ui.startDate}" required></label><label><span>Đến ngày</span><input class="form-control" id="filter-end-date" type="date" min="1900-01-01" max="9999-12-31" value="${ui.endDate}" required></label>`:''}
      <button class="btn link" data-action="reset-filters">Bỏ lọc</button></div></details></div>
    <div class="sum-line"><p>${list.length} khoản. Thu <b class="money-in">${money(income)}</b>, chi <b>${money(expense)}</b>${income?`, ${income>=expense?'dư':'thiếu'} <b>${money(Math.abs(income-expense))}</b>`:''}.</p><button class="btn secondary small" data-action="export-excel" ${list.length?'':'disabled'}>Tải bảng Excel</button></div>
    ${list.length?ledgerMarkup(list.slice((ui.page-1)*size,ui.page*size)):empty(state.transactions.length?'Không có khoản nào khớp':'Sổ chưa có khoản nào',state.transactions.length?'Đổi tháng, bỏ bớt lọc hoặc tìm bằng từ khác.':'Gõ khoản đầu tiên vào dòng phía trên.')}
    ${pages>1?`<div class="pagination"><button class="btn secondary small" data-action="page-prev" ${ui.page<=1?'disabled':''}>Trang trước</button><span>Trang ${ui.page} trên ${pages}</span><button class="btn secondary small" data-action="page-next" ${ui.page>=pages?'disabled':''}>Trang sau</button></div>`:''}`;
}

function renderBudgets() {
  const m=deriveMonthly(state,ui.month),budgets=state.budgets.filter(b=>b.month===ui.month),total=budgets.reduce((s,b)=>s+b.amount,0),today=localDate();
  const spent=budgets.reduce((s,b)=>s+(m.categoryTotals.find(c=>c.categoryId===b.categoryId)?.amount||0),0), uncovered=m.expense-spent;
  const allowance=dailyAllowance(state,ui.month,today), copies=budgetsToCopy(state,ui.month);
  const copyButton=copies.length?`<button class="btn secondary" data-action="copy-budgets">Chép ${copies.length} mục từ tháng trước</button>`:'';
  return `${pageHeader('Ngân sách','',monthControl())}${demoNotice()}
  ${budgets.length?`<section class="tally"><div class="tally-main"><p class="tally-word">${spent>total?'Đã vượt':'Còn tiêu được'}</p><p class="tally-sum ${spent>total?'is-over':''}">${money(Math.abs(total-spent))}</p>${allowance&&allowance.left>0?`<p class="tally-note">Chia đều là ${money(allowance.perDay)} mỗi ngày, trong ${allowance.daysLeft} ngày tới.</p>`:''}</div><dl class="leaders"><div><dt>Mức cả tháng</dt><dd>${num(total)}</dd></div><div><dt>Đã tiêu trong mức</dt><dd>${num(spent)}</dd></div>${uncovered?`<div><dt>Tiêu ở mục chưa đặt mức</dt><dd>${num(uncovered)}</dd></div>`:''}</dl></section>
  <ul class="budget-rows is-full">${budgets.map(b=>budgetRow(b,m,true)).join('')}</ul>${ui.month===monthKey(today)?'<p class="mark-note">Vạch đứng trên mỗi thước là hôm nay trong tháng. Phần tô chưa chạm vạch nghĩa là đang tiêu chậm.</p>':''}<div class="settings-actions"><button class="btn primary" data-action="add-budget">Thêm mục</button>${copyButton}</div>`
  :empty('Tháng này chưa đặt mức nào','Chọn một mục hay tiêu, ví dụ Ăn uống, rồi viết số tiền tối đa cho cả tháng.',`<div class="settings-actions"><button class="btn primary" data-action="add-budget">Đặt mức đầu tiên</button>${copyButton}</div>`)}`;
}
async function copyBudgets() {
  const copies=budgetsToCopy(state,ui.month); if(!copies.length)return;
  const next=clone(); next.budgets.push(...copies.map(b=>({...b,id:uid(),month:ui.month})));
  if(await commit(next,{reason:'Chép ngân sách tháng trước'}))toast(`Đã chép ${copies.length} mục từ tháng trước.`);
}

function renderGoals() {
  return `${pageHeader('Để dành','Mỗi ô là một phần mười. Số ở đây theo dõi riêng, không trừ vào ví.',state.goals.length?'<button class="btn secondary" data-action="add-goal">Thêm món muốn có</button>':'')}${demoNotice()}
  ${state.goals.length?`<div class="goal-list">${state.goals.map(g=>`<article class="goal"><h2>${esc(g.name)}</h2><p class="goal-sum"><b>${num(g.saved)}</b> trên ${num(g.target)} ₫</p>${stampCard(g)}<p>${goalSentence(g)}</p><div class="settings-actions">${g.saved<g.target?`<button class="btn primary" data-action="contribute-goal" data-id="${g.id}">Cất thêm</button>`:''}<button class="btn link" data-action="edit-goal" data-id="${g.id}" aria-label="Sửa ${esc(g.name)}">Sửa</button></div></article>`).join('')}</div>`
  :empty('Bạn đang muốn có gì?','Một chuyến đi, cái máy mới, hay khoản phòng khi ốm. Viết tên và số tiền, sổ sẽ tính mỗi tháng cần cất bao nhiêu.','<button class="btn primary" data-action="add-goal">Viết món đầu tiên</button>')}`;
}

function renderWallets() {
  const kinds={bank:'Ngân hàng',phone:'Ví điện tử',smartphone:'Ví điện tử',wallet:'Tiền mặt'};
  return `${pageHeader('Ví','',`${state.accounts.length>1?'<button class="btn secondary" data-action="add-transfer">Chuyển giữa hai ví</button>':''}<button class="btn secondary" data-action="add-wallet">Thêm ví</button>`)}${demoNotice()}
  <section class="tally"><div class="tally-main"><p class="tally-word">Đang có tất cả</p><p class="tally-sum ${allTimeBalance(state)<0?'is-over':''}">${spoken(allTimeBalance(state))}</p></div></section>
  <ul class="wallet-list">${state.accounts.map(a=>{const count=state.transactions.filter(t=>t.accountId===a.id||t.transferToAccountId===a.id).length,balance=accountBalance(state,a.id);return `<li class="wallet"><div class="wallet-name"><h2>${esc(a.name)}</h2><p class="row-sub">${kinds[a.icon]||'Ví'}, ${count?`${count} khoản đã ghi`:'chưa có khoản nào'}</p></div><p class="wallet-sum ${balance<0?'is-over':''}">${spoken(balance)}</p><div class="settings-actions"><button class="btn secondary small" data-action="check-wallet" data-id="${a.id}">Đếm lại tiền</button>${count?`<button class="btn link" data-action="wallet-transactions" data-id="${a.id}">Xem các khoản</button>`:''}<button class="btn link" data-action="edit-wallet" data-id="${a.id}" aria-label="Sửa ví ${esc(a.name)}">Sửa</button></div></li>`;}).join('')}</ul>`;
}
function checkWalletModal(id) {
  const a=state.accounts.find(item=>item.id===id); if(!a)return;
  openModal(`Đếm lại ${a.name}`,`<form id="check-form" data-id="${a.id}"><p class="modal-intro">Theo sổ, ví này còn <b>${spoken(accountBalance(state,a.id))}</b>. Đếm tiền thật hoặc mở app ngân hàng xem số dư rồi viết vào đây.</p>${moneyField('actual','Số tiền thật','',{min:-1000000000000,helper:'Nếu lệch, sổ ghi thêm một khoản đúng phần chênh để hai bên khớp nhau.'})}${formFooter('So với sổ')}</form>`);
}

function renderReports() {
  const today=localDate(), story=monthStory(state,ui.month,today), m=story.monthly, categories=m.categoryTotals.filter(c=>c.amount>0), recent=recentMonths(state,ui.month), started=recent.findIndex(x=>x.income||x.expense), months=started<0?[]:recent.slice(Math.min(started,3));
  const name=Number(ui.month.slice(5)), top=categories[0], share=top?top.amount/m.expense*100:0;
  const part=share>=65?'quá nửa':share>=45?'khoảng một nửa':share>=30?'khoảng một phần ba':share>=22?'khoảng một phần tư':`${percent(Math.round(share))}%`;
  const lines=[];
  if(m.expense||m.income) lines.push(`Tháng ${name} ${story.finished?'':'tới giờ '}bạn chi <b>${money(m.expense)}</b>${m.income?`, thu <b>${money(m.income)}</b>, ${m.net>=0?`giữ lại được <b>${money(m.net)}</b>`:`hụt <b>${money(-m.net)}</b>`}`:''}.`);
  if(top) lines.push(`Tốn nhất là <b>${esc(category(top.categoryId)?.name)}</b>, ${money(top.amount)}, ${part} số đã chi.`);
  if(story.frequent) lines.push(`Lặp lại nhiều nhất: <b>${esc(category(story.frequent.categoryId)?.name)}</b>, ${story.frequent.count} lần, mỗi lần chừng ${money(Math.round(story.frequent.amount/story.frequent.count/1000)*1000)}.`);
  if(story.peak&&story.spending.length>3) {const date=`${ui.month}-${String(story.peak.day).padStart(2,'0')}`,item=story.peakItems[0];lines.push(`Ngày tốn nhất là ${dayName(date).toLocaleLowerCase('vi')}, hết ${money(story.peak.expense)}${item?`, ${story.peakItems.length>1&&item.amount<story.peak.expense*.5?'lớn nhất là':'chủ yếu cho'} “${esc(item.note||category(item.categoryId)?.name)}”`:''}.`);}
  if(story.spending.length) lines.push(story.quiet?`Có <b>${story.quiet} ngày</b> bạn không chi đồng nào.`:'Ngày nào cũng có khoản chi.');
  const max=Math.max(1,...months.flatMap(x=>[x.income,x.expense]));
  return `${pageHeader('Nhìn lại','',monthControl())}${demoNotice()}
  ${lines.length?`<section class="story">${lines.map(line=>`<p>${line}</p>`).join('')}</section>`:empty('Tháng này chưa có gì để kể','Ghi vài khoản rồi quay lại, hoặc xem tháng khác.')}
  ${categories.length?`<section class="report-block"><h2>Tiền đi đâu</h2><ul class="bars">${categories.map(c=>`<li><span class="row-name">${esc(category(c.categoryId)?.name||'Khác')}</span><span class="bar-track"><span class="bar" style="width:${Math.max(.6,c.amount/categories[0].amount*100).toFixed(1)}%"></span></span><span class="row-num">${num(c.amount)}</span><span class="row-sub">${percent(Math.round(c.amount/m.expense*1000)/10)}%</span></li>`).join('')}</ul></section>`:''}
  ${months.some(x=>x.income||x.expense)?`<section class="report-block"><h2>Các tháng gần đây</h2><p class="legend"><span class="key key-in"></span>Thu <span class="key key-out"></span>Chi</p><ol class="months">${months.map(x=>`<li ${x.month===ui.month?'class="is-now"':''}><button data-action="pick-month" data-month="${x.month}" aria-label="${monthLabel(x.month)}: thu ${money(x.income)}, chi ${money(x.expense)}"><span class="pair"><i class="in" style="height:${(x.income/max*100).toFixed(1)}%"></i><i class="out" style="height:${(x.expense/max*100).toFixed(1)}%"></i></span><span class="m-name">Thg ${Number(x.month.slice(5))}</span><span class="m-num">${x.expense?brief(x.expense):''}</span></button></li>`).join('')}</ol><p class="mark-note">Số dưới mỗi tháng là phần chi. Bấm để mở tháng đó.</p></section>`:''}
  ${m.transactions.length?`<div class="settings-actions"><button class="btn secondary" data-action="export-month">Tải bảng Excel tháng này</button></div>`:''}`;
}

function renderCategories() {
  const all=getCategories(state), used=new Map(); for(const t of state.transactions)used.set(t.categoryId,(used.get(t.categoryId)||0)+1);
  return `${pageHeader('Danh mục','Tên các mục để xếp khoản thu, chi. Dòng ghi nhanh cũng nhận ra tên mục bạn tự đặt.','<button class="btn secondary" data-action="add-category">Thêm danh mục</button>')}
  <div class="category-columns">${[['expense','Khoản chi'],['income','Khoản thu']].map(([type,label])=>`<section><h2>${label}</h2><ul>${all.filter(c=>c.type===type).map(c=>{const custom=state.customCategories.some(item=>item.id===c.id),count=used.get(c.id);return `<li><span class="row-name">${esc(c.name)}</span><span class="row-sub">${count?`${count} khoản`:'chưa dùng'}</span>${custom?`<button class="btn link" data-action="edit-category" data-id="${c.id}" aria-label="Sửa danh mục ${esc(c.name)}">Sửa</button>`:''}</li>`;}).join('')}</ul></section>`).join('')}</div>`;
}

function categoryModal(id) {
  const c=state.customCategories.find(item=>item.id===id);
  if(id&&!c)return;
  openModal(c?'Sửa danh mục':'Thêm danh mục',`<form id="category-form" data-id="${c?.id||''}"><div class="form-grid">${field('name','Tên danh mục',c?.name||'',{maxlength:60,span:true,helper:'Ví dụ: Hẹn hò, Thú cưng, Tiền thưởng.'})}${c?`<input type="hidden" name="type" value="${c.type}"><div class="form-group"><span class="form-label">Dùng cho</span><p>${c.type==='income'?'Khoản thu':'Khoản chi'}</p></div>`:selectField('type','Dùng cho',[['expense','Khoản chi'],['income','Khoản thu']],'expense')}<input type="hidden" name="icon" value="${esc(c?.icon||'more')}"><input type="hidden" name="color" value="${esc(c?.color||'#13705c')}"></div>${formFooter(c?'Lưu':'Thêm danh mục',c?'delete-category':'',c?.id)}</form>`);
}

const frequencyLabels={weekly:'Hằng tuần',monthly:'Hằng tháng',yearly:'Hằng năm'};
function renderRecurring() {
  const today=localDate();
  const records=[...state.recurring].sort((a,b)=>Number(b.active)-Number(a.active)||a.nextDate.localeCompare(b.nextDate));
  return `${pageHeader('Định kỳ','Tiền nhà, hóa đơn, lương. Tới ngày, sổ nhắc khi bạn mở; bấm Ghi thì mới tính vào sổ.',records.length?'<button class="btn secondary" data-action="add-recurring">Thêm khoản</button>':'')}${demoNotice()}
    ${records.length?`<ul class="recurring-list">${records.map(r=>{const c=category(r.categoryId),label=esc(r.note||c.name),due=r.active&&r.nextDate<=today;return `<li class="${!r.active?'is-paused':due?'is-due':''}"><p class="cal"><b>${Number(r.nextDate.slice(8))}</b><span>thg ${Number(r.nextDate.slice(5,7))}</span></p><div class="recurring-main"><h2>${label}</h2><p class="row-sub">${frequencyLabels[r.frequency]}, ${esc(c.name)}, ${esc(account(r.accountId)?.name)}${!r.active?'. Đang tạm dừng':r.nextDate<today?'. <b class="is-over">Đã quá hẹn</b>':r.nextDate===today?'. <b class="is-over">Hôm nay</b>':''}</p></div><p class="row-num ${r.type==='income'?'money-in':''}">${r.type==='income'?'+':''}${num(r.amount)}</p><div class="settings-actions">${r.active?`<button class="btn ${due?'primary':'secondary'} small" data-action="post-recurring" data-id="${r.id}" aria-label="Ghi ${label} vào sổ">Ghi vào sổ</button><button class="btn link" data-action="skip-recurring" data-id="${r.id}" aria-label="Bỏ qua một kỳ của ${label}">Bỏ kỳ này</button>`:''}<button class="btn link" data-action="toggle-recurring" data-id="${r.id}" aria-label="${r.active?'Tạm dừng':'Tiếp tục'} ${label}">${r.active?'Tạm dừng':'Tiếp tục'}</button><button class="btn link" data-action="edit-recurring" data-id="${r.id}" aria-label="Sửa ${label}">Sửa</button></div></li>`;}).join('')}</ul>`
    :empty('Có khoản nào tháng nào cũng gặp?','Ghi một lần ngày và số tiền, tới hẹn chỉ cần bấm Ghi.','<button class="btn primary" data-action="add-recurring">Thêm khoản đầu tiên</button>')}`;
}

function recurringModal(id) {
  const r=state.recurring.find(item=>item.id===id);if(id&&!r)return;
  openModal(r?'Sửa khoản định kỳ':'Thêm khoản định kỳ',`<form id="recurring-form" data-id="${r?.id||''}"><div class="form-grid">${field('note','Tên khoản',r?.note||'',{maxlength:2000,span:true,helper:'Ví dụ: Tiền thuê nhà, Internet, Lương hằng tháng.'})}${selectField('type','Thu hay chi',[['expense','Chi'],['income','Thu']],r?.type||'expense')}${moneyField('amount','Số tiền mỗi kỳ',r?.amount||'')}<div id="recurring-routing" class="form-grid span-2">${transactionRouting(r?.type||'expense',r)}</div>${selectField('frequency','Lặp lại',Object.entries(frequencyLabels),r?.frequency||'monthly')}${field('nextDate','Kỳ tới vào ngày',r?.nextDate||localDate(),{type:'date',min:'1900-01-01',max:'9999-12-31'})}<label class="checkbox-label span-2"><input type="checkbox" name="active" ${!r||r.active?'checked':''}> Nhắc tôi khi tới ngày</label></div><p class="helper-text">Tháng không có ngày 29, 30 hay 31 thì tính vào ngày cuối tháng.</p>${formFooter(r?'Lưu':'Thêm khoản',r?'delete-recurring':'',r?.id)}</form>`);
}

function postRecurringModal(id) {
  const r=state.recurring.find(item=>item.id===id);if(!r||!r.active)return;
  openModal(r.note||category(r.categoryId)?.name,`<form id="recurring-post-form" data-id="${r.id}" data-expected-date="${r.nextDate}"><p class="modal-intro">Kỳ ${dateLabel(r.nextDate)}. Sửa lại nếu lần này khác.</p><div class="form-grid">${moneyField('amount','Số tiền',r.amount,{span:true})}${transactionRouting(r.type,r)}${field('date','Ngày',localDate(),{type:'date',min:'1900-01-01',max:'9999-12-31'})}${field('note','Ghi chú',r.note,{required:false,maxlength:2000})}</div>${formFooter('Ghi vào sổ')}</form>`);
}

function skipRecurring(id) {
  const r=state.recurring.find(item=>item.id===id);if(!r||!r.active)return;
  confirmModal('Bỏ qua kỳ này?',`<p>Bỏ kỳ <strong>${dateLabel(r.nextDate)}</strong> của <strong>${esc(r.note||category(r.categoryId)?.name)}</strong> và chuyển sang kỳ kế tiếp.</p><p>Không tạo giao dịch và không thay đổi số dư.</p>`,async()=>{try{if(await commit(skipRecurringOccurrence(state,id,r.nextDate))){closeModal(true);toast('Đã bỏ qua một kỳ.');}}catch(error){toast(error.message,true);}},'Bỏ kỳ này');
}

function exportWorkbook(monthOnly=false) {
  try {
    const rows=monthOnly?filterTransactions(state,{month:ui.month}):currentTransactions();
    const scopeLabel=monthOnly?monthLabel(ui.month):transactionScope();
    const bytes=makeExcel(state,rows,{scopeLabel,filterLabel:monthOnly?'Tất cả loại giao dịch, ví và danh mục':transactionFilterLabel(),generatedAt:new Date(),timeZone:Intl.DateTimeFormat().resolvedOptions().timeZone,categories:getCategories(state)});
    download(bytes,excelFilename(monthOnly?ui.month:ui.customRange?`${ui.startDate}_${ui.endDate}`:ui.allMonths?'tat-ca':ui.month),EXCEL_MIME);
    toast(`Đã tạo Excel gồm ${rows.length} giao dịch, tổng theo ngày và tổng cuối kỳ. Kiểm tra mục tải xuống.`);
  } catch(error) { toast(error.message||'Không tạo được tệp Excel. Dữ liệu trong sổ vẫn được giữ.',true); }
}

function timestampLabel(value) {
  return value ? new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(value)) : 'Chưa xuất bản sao';
}

function backupTime(value) {
  return value ? new Intl.DateTimeFormat('vi-VN', {dateStyle:'short',timeStyle:'medium'}).format(new Date(value)) : 'Chưa có';
}

function saveStatusMarkup() {
  const s = backups?.getStatus();
  if (storageIssue || backupNeedsRecovery) return 'Kiểm tra dữ liệu';
  if (!backupsReady) return 'Đang mở sổ';
  const f = firebaseSync?.status();
  if (f?.signedIn) return esc(firebaseStatusLabel(f.status));
  if (s?.mode === 'file' && ['error','needs-permission'].includes(s.fileState)) return 'Kiểm tra sao lưu';
  if (s?.mode === 'file' && s.pendingWrites) return 'Đang ghi file';
  if (s?.mode === 'file' && s.lastFileWriteAt) return 'Đã ghi vào file';
  return 'Đã lưu trên máy';
}

function backupAttentionMarkup() {
  const s = backups?.getStatus();
  if (backupNeedsRecovery) return `<div class="storage-warning" role="alert"><span>Bản lưu chính không còn, nhưng vẫn có lịch sử của sổ trước. Hãy kiểm tra bản phục hồi trước khi ghi tiếp.</span><a href="#settings">Khôi phục sổ</a></div>`;
  const firebaseIssue = firebaseSync?.status()?.conflict ? 'Firebase đang có hai bản sổ khác nhau. App đã dừng ghi lên cloud; hãy chọn bản cần giữ trong Cài đặt.' : '';
  const cloudIssue = cloud?.status()?.remoteChanges ? 'Bản sao trên GitHub đã thay đổi. Đã tạm dừng tự đồng bộ; hãy xem mục Đám mây trong Cài đặt.' : '';
  const issue = firebaseIssue || cloudIssue || backupNotice || s?.historyIssue || (s?.mode === 'file' && ['error','needs-permission'].includes(s.fileState) ? s.fileIssue : '') || s?.downloadIssue;
  if (issue) return `<div class="storage-warning" role="status"><span>${esc(issue)}</span><a href="#settings">Kiểm tra sao lưu</a></div>`;
  if (!firebaseSync?.status().signedIn && backupsReady && s?.mode === 'off' && !state.demo && state.transactions.length >= 20 && ui.route === 'overview' && (!ledger.lastBackupAt() || Date.now()-Date.parse(ledger.lastBackupAt()) > 30*864e5)) return `<div class="backup-reminder"><span>Sổ đã có ${state.transactions.length} khoản mà ${ledger.lastBackupAt()?'hơn một tháng nay chưa tải':'chưa có'} bản sao nào ngoài máy này.</span><button class="btn link" data-action="backup">Tải một bản</button></div>`;
  return '';
}

function autoBackupMarkup() {
  const s = backups?.getStatus();
  if (!s?.initialized) return '<p class="helper-text" role="status">Đang kiểm tra các bản sao trên thiết bị…</p>';
  const fileLabels = {unconfigured:'Chưa chọn file',ready:'Đang tự động cập nhật',writing:'Đang ghi bản mới', 'needs-permission':'Cần cho phép ghi lại',error:'File chưa được cập nhật',paused:'Đã tạm ngừng ghi file'};
  return `${backupNeedsRecovery?`<div class="backup-recovery-callout"><strong>Tìm thấy ${s.snapshotCount} bản phục hồi của sổ trước</strong><p>Hãy xem lịch sử để khôi phục dữ liệu. Chỉ dùng sổ trống nếu bạn muốn bắt đầu lại.</p><div class="settings-actions"><button class="btn primary" data-action="backup-history">Xem lịch sử</button><button class="btn secondary" data-action="continue-empty">Dùng sổ trống</button></div></div>`:''}
    <div class="backup-option"><h3>Một file luôn mới</h3>
      ${s.fileSupported?`<p>Chọn chỗ lưu một lần, sau đó sổ tự ghi đè file ấy mỗi khi có thay đổi. Đợi góc trên hiện “Đã ghi vào file” rồi hãy đóng trang.</p><div class="backup-status"><span>${fileLabels[s.fileState]||'Kiểm tra liên kết file'}</span><strong>${esc(s.fileName||'Chưa thiết lập')}</strong></div><div class="settings-actions"><button class="btn ${s.fileName?'secondary':'primary'}" data-action="choose-backup-file">${s.fileName?'Đổi file':'Chọn chỗ lưu'}</button>${s.fileName?`<button class="btn secondary" data-action="resume-backup-file">${s.filePermission==='granted'&&s.mode==='file'?'Cập nhật file ngay':'Cho phép ghi file'}</button><button class="btn ghost" data-action="disconnect-backup-file">Ngừng liên kết</button>`:''}</div><p class="helper-text">Ghi file thành công gần nhất: <strong>${backupTime(s.lastFileWriteAt)}</strong>.</p>`:'<p>Trình duyệt này chưa cho ghi đè một file đã chọn. Bạn có thể bật tải từng bản ở dưới, hoặc gửi bản sao vào ứng dụng Tệp.</p>'}
      ${s.fileIssue?`<p class="field-error" role="status">${esc(s.fileIssue)}</p>`:''}
      ${s.fileName&&!s.filePersistent?'<p class="helper-text">Liên kết file chỉ được giữ trong phiên này; hãy chọn lại khi mở app lần sau.</p>':''}
    </div>
    <div class="backup-option"><label class="checkbox-label backup-toggle"><input id="auto-download-backup" type="checkbox" ${s.downloadEnabled?'checked':''}><span>Tải một bản sau mỗi lần lưu</span></label><p class="helper-text">Mỗi thay đổi thành một file mới trong mục tải xuống. Nếu trình duyệt hỏi, hãy cho phép tải nhiều file.</p>${s.downloadEnabled?`<p class="helper-text">Lần yêu cầu tải gần nhất: <strong>${backupTime(s.lastDownloadAt)}</strong>. Chế độ này thay cho cập nhật một file.</p>`:''}${s.downloadIssue?`<p class="field-error">${esc(s.downloadIssue)}</p>`:''}</div>
    <div class="backup-option"><h3>Lịch sử trên máy</h3><p>${s.historyAvailable?`Đã giữ ${s.snapshotCount} bản, tối đa 30 bản gần nhất. Bạn có thể tải hoặc khôi phục từng bản.`:'Lịch sử phục hồi chưa khả dụng trong trình duyệt này. Hãy giữ file JSON riêng.'}</p><div class="settings-actions"><button class="btn secondary" data-action="backup-history" ${s.snapshotCount?'':'disabled'}>Xem lịch sử phục hồi</button>${s.persistence==='granted'?'<span class="backup-persistence">Được ưu tiên giữ trên thiết bị</span>':`<button class="btn ghost" data-action="persist-storage">Ưu tiên giữ dữ liệu</button>`}</div><p class="helper-text">Lịch sử nằm cùng máy với sổ, nên vẫn cần một bản cất nơi khác như Drive hoặc iCloud.</p>${s.historyIssue?`<p class="field-error">${esc(s.historyIssue)}</p>`:''}</div>
    ${!s.optionsPersistent?'<p class="field-error">Trình duyệt chưa ghi nhớ được lựa chọn sao lưu. Hãy kiểm tra lại sau khi mở app.</p>':''}`;
}

function refreshBackupStatus() {
  const status = $('#backup-save-status'); if (status) status.innerHTML = saveStatusMarkup();
  const attention = $('#backup-attention'); if (attention) attention.innerHTML = backupAttentionMarkup();
  const panel = $('#automatic-backup-content');
  if (panel) {
    const focusedId = panel.contains(document.activeElement) ? document.activeElement.id : '';
    panel.innerHTML = autoBackupMarkup();
    if (focusedId) document.getElementById(focusedId)?.focus({preventScroll:true});
  }
}

function backupTask(task, success = '') {
  Promise.resolve(task).then(result => {
    if (result?.cancelled) return;
    backupNotice = ''; refreshBackupStatus();
    const s = backups.getStatus();
    const error = (s.mode==='file'&&['error','needs-permission'].includes(s.fileState)) ? s.fileIssue : '';
    if (error) toast(error, true); else if (success) toast(success);
  }).catch(error => { if (error?.name!=='AbortError') toast(error.message||'Không hoàn tất được sao lưu. Sổ trên trình duyệt vẫn được giữ.',true); });
}
function canWriteBackupFile() {
  if(!backupsReady||backupNeedsRecovery||storageIssue){toast('Hãy hoàn tất kiểm tra hoặc khôi phục sổ trong Cài đặt trước khi cập nhật file sao lưu.',true);return false;}
  return true;
}

async function showBackupHistory() {
  const revision = dialogRevision;
  const entries = await backups.listSnapshots();
  if (dialogRevision!==revision || formDirty) return;
  openModal('Lịch sử phục hồi', `<p class="modal-intro">Mỗi bản chứa toàn bộ sổ tại thời điểm lưu. Khôi phục sẽ thay sổ hiện tại sau khi bạn xác nhận.</p>${entries.length?`<div class="backup-history-list">${entries.map(entry=>`<article class="backup-history-item"><div><strong>${backupTime(entry.savedAt)}</strong><p>${esc(entry.reason)}</p><p class="helper-text">${entry.transactions} giao dịch, ${entry.accounts} ví, ${entry.goals} món để dành</p></div><div class="settings-actions"><button class="btn secondary small" data-action="download-snapshot" data-id="${esc(entry.id)}">Tải JSON</button><button class="btn secondary small" data-action="restore-snapshot" data-id="${esc(entry.id)}">Khôi phục</button></div></article>`).join('')}</div>`:'<p>Chưa có lịch sử phục hồi hợp lệ.</p>'}`);
}

async function useSnapshot(id, restore = false) {
  const revision = dialogRevision;
  try {
    const entry = await backups.getSnapshot(id);
    if (!entry) throw new Error('Không còn bản phục hồi này. Hãy mở lại lịch sử.');
    if (dialogRevision!==revision || formDirty) return;
    if (!restore) {
      download(JSON.stringify(entry.state,null,2),`money-management-history-${entry.savedAt.replace(/[:.]/g,'-')}.json`,'application/json;charset=utf-8');
      toast('Đã yêu cầu tải JSON. Kiểm tra mục tải xuống.'); return;
    }
    confirmModal('Khôi phục bản đã chọn?',`<p>Bản lúc <strong>${backupTime(entry.savedAt)}</strong> có <strong>${entry.state.transactions.length} giao dịch</strong> và <strong>${entry.state.accounts.length} ví</strong>.</p><p>Sổ hiện tại sẽ được thay thế. Bạn có thể tải bản sao hiện tại trước khi tiếp tục.</p>`,async()=>{
      if (await commit(entry.state,{replace:true,reason:'Khôi phục từ lịch sử'})) {closeModal(true);resetFilters();render();toast('Đã khôi phục sổ.');}
    },'Khôi phục sổ',true);
  } catch(error) {toast(error.message,true);}
}

async function shareBackup() {
  if (corruptRaw!==null) {backup();return;}
  const file = new File([JSON.stringify(state,null,2)],`money-management-backup-${localDate()}.json`,{type:'application/json'});
  if (!navigator.share || !navigator.canShare?.({files:[file]})) {backup();return;}
  try {
    await navigator.share({files:[file],title:'Bản sao Money Management'});
    ledger.markBackup();
    toast('Đã chuyển bản sao tới lựa chọn của bạn. Hãy kiểm tra nơi lưu.');
  } catch(error) {if(error?.name!=='AbortError')toast('Chưa chia sẻ được bản sao. Bạn có thể dùng nút Tải bản sao JSON.',true);}
}

function securityMarkup() {
  return `<section id="security-settings"><div>
    ${vault.enabled
      ? `<p><strong>Sổ đang khóa.</strong> Mỗi lần mở lại bạn cần nhập mật khẩu. Lịch sử và file tự ghi cũng được mã hóa (AES-256).</p><p class="helper-text">Quên mật khẩu thì không ai mở lại được. Những bản sao bạn tải trước khi khóa vẫn đọc được bình thường.</p><div class="settings-actions"><button class="btn secondary" data-action="backup-encrypted">Tải bản sao có khóa</button><button class="btn link" data-action="lock-vault">Khóa ngay</button></div>`
      : `<p>Người khác mượn máy sẽ không đọc được sổ. Quên mật khẩu thì không cách nào mở lại, nên hãy tải một bản sao trước khi khóa.</p><div class="form-group"><label for="vault-new-password">Mật khẩu, ít nhất 12 ký tự</label><input id="vault-new-password" class="form-control" type="password" autocomplete="new-password" minlength="12"></div><div class="form-group"><label for="vault-confirm-password">Nhập lại mật khẩu</label><input id="vault-confirm-password" class="form-control" type="password" autocomplete="new-password" minlength="12"></div><button class="btn primary" data-action="enable-vault">Khóa sổ</button>`}
  </div></section>`;
}
function cloudMarkup() {
  const c = cloud.status();
  return `<section id="cloud-settings"><div id="cloud-status-content">
    <p>Cất một bản đã khóa vào Gist riêng của bạn. Cần mã truy cập GitHub có quyền Gist; mã này chỉ nằm trong sổ đã khóa.</p>
    ${!vault.enabled ? `<p class="helper-text">Khóa sổ bằng mật khẩu ở mục trên trước, rồi mới nối được.</p>`
      : c.connected
        ? `<div class="backup-status"><span>Trạng thái đám mây</span><strong>${c.remoteChanges?'Có phiên bản mới cần xử lý':c.status==='syncing'?'Đang đồng bộ':c.status==='offline'?'Chưa có mạng':c.status==='error'?'Có lỗi đồng bộ':'Đã kết nối'}</strong></div><p class="helper-text">Gist ID: <code>${esc(c.gistId)}</code>. Lần đồng bộ hoàn thành: ${backupTime(c.lastSyncedAt)}. Sau mỗi lần lưu, app tự thử sao lưu khi có mạng.</p>${c.error?`<p class="field-error" role="status">${esc(c.error)}</p>`:''}
           <div class="settings-actions"><button class="btn secondary" data-action="cloud-check">Kiểm tra bản đám mây</button><button class="btn primary" data-action="cloud-pull">Xem & khôi phục bản đám mây</button><button class="btn secondary" data-action="cloud-push" ${c.remoteChanges?'disabled':''}>Sao lưu lên GitHub ngay</button><button class="btn ghost" data-action="cloud-disconnect">Ngắt kết nối</button></div><p class="helper-text">Trên thiết bị khác, bật mã hóa rồi dùng Gist ID ở trên để kết nối. Khi thấy dữ liệu khác nhau, app dừng ghi đè để bạn chọn bản cần giữ.</p>`
        : `<div class="form-group"><label for="cloud-token">Mã truy cập GitHub (quyền Gists: Read and write)</label><input id="cloud-token" type="password" class="form-control" autocomplete="off" spellcheck="false" placeholder="github_pat_…"></div><div class="form-group"><label for="cloud-password">Mật khẩu dành cho bản sao đám mây (ít nhất 12 ký tự)</label><input id="cloud-password" type="password" class="form-control" autocomplete="new-password" minlength="12"></div><div class="form-group"><label for="cloud-gist-id">Gist ID hoặc URL (bỏ trống để tạo mới)</label><input id="cloud-gist-id" class="form-control" autocomplete="off" spellcheck="false" placeholder="Dán ID Gist nếu kết nối thiết bị thứ hai"></div><div class="settings-actions"><button class="btn primary" data-action="cloud-connect">Nối với GitHub</button></div><p class="helper-text">Tạo mã có quyền <strong>Gists: Read and write</strong> tại <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">GitHub Personal Access Tokens</a>. Không dùng mật khẩu GitHub. Mã chỉ có hiệu lực với các quyền bạn cấp; Gist không công khai danh sách nhưng ai biết URL vẫn có thể truy cập nội dung mã hóa.</p>`}
    <p class="helper-text">Chỉ chạy khi trang đang mở và có mạng. Nếu hai máy cùng sửa, sổ dừng lại để bạn chọn bản cần giữ.</p>
  </div></section>`;
}
function refreshCloudStatus() {
  const panel = $('#cloud-settings');
  if (panel && !panel.contains(document.activeElement)) panel.outerHTML = cloudMarkup();
  const attention = $('#backup-attention'); if (attention) attention.innerHTML = backupAttentionMarkup();
}

/** Firebase Authentication + Firestore: optional, private to the signed-in UID. */
function firebaseStatusLabel(status) {
  return ({unconfigured:'Chưa thiết lập',ready:'Chưa kết nối',connecting:'Đang kết nối',
    'account-ready':'Đã bật tự động lưu','signed-out':'Chưa đăng nhập',checking:'Đang kiểm tra bản đám mây',
    'empty-remote':'Chưa có sổ trên Firebase','missing-remote':'Thiếu bản đám mây',
    'needs-key':'Cần mật khẩu mã hóa đám mây',incoming:'Cần xác nhận bản đám mây',
    conflict:'Xung đột hai thiết bị',pending:'Đang chờ đồng bộ',
    syncing:'Đang đồng bộ',synced:'Đã đồng bộ',offline:'Đã lưu trên máy, chờ có mạng',error:'Có lỗi'})[status] || status;
}
function firebaseMarkup() {
  const f = firebaseSync.status();
  // Trình duyệt báo lỗi tải module bằng tiếng Anh; người dùng chỉ cần biết là chưa có mạng.
  const offline = /dynamically imported|failed to fetch|importing a module|load failed/i.test(f.error || '');
  const label = offline ? 'Chưa nối được với Google' : firebaseStatusLabel(f.status);
  return `<section class="card settings-section" id="firebase-settings">
    <div class="card-header"><h2 class="card-title">Dùng trên nhiều máy</h2></div>
    <div class="card-body">
      <p>Đăng nhập cùng một tài khoản Google trên điện thoại và máy tính, hai bên sẽ thấy cùng một sổ. Không đăng nhập thì sổ chỉ ở máy này.</p>
      <div class="backup-status"><span>Hiện tại</span><strong id="firebase-live" role="status">${esc(label)}</strong></div>
      ${f.error ? `<p class="field-error" role="alert">${offline ? 'Kiểm tra mạng rồi thử lại. Sổ trên máy vẫn dùng bình thường.' : esc(f.error)}</p>` : ''}
      ${f.email ? `<p>Đã đăng nhập bằng <strong>${esc(f.email)}</strong></p>` : ''}
      ${f.lastSyncedAt ? `<p class="helper-text">Đồng bộ gần nhất lúc ${backupTime(f.lastSyncedAt)}, bản ${f.revision}</p>` : ''}
      ${!f.configured ? '<p class="helper-text">Trang này chưa kết nối Firebase. Sổ hiện được lưu trên thiết bị.</p>' : ''}
      ${f.configured && !f.signedIn ? `<div class="firebase-auth-fields">
        ${firebaseSync.transport ? '<button class="btn primary" data-action="firebase-google">Đăng nhập bằng Google</button>' : `<button class="btn secondary" data-action="firebase-retry" ${f.status==='connecting'?'disabled':''}>${f.status==='connecting'?'Đang kết nối…':'Nối với Google'}</button>`}
        ${!f.siteProject ? `<details><summary>Dùng email và mật khẩu</summary>
        <div class="form-group"><label for="firebase-email">Email đăng nhập</label><input id="firebase-email" class="form-control" type="email" autocomplete="username" inputmode="email" placeholder="email@example.com"></div>
        <div class="form-group"><label for="firebase-password">Mật khẩu tài khoản</label><input id="firebase-password" class="form-control" type="password" autocomplete="current-password" minlength="6"></div>
        <div class="settings-actions"><button class="btn primary" data-action="firebase-login">Đăng nhập</button><button class="btn secondary" data-action="firebase-register">Tạo tài khoản</button><button class="btn ghost" data-action="firebase-reset-password">Quên mật khẩu?</button></div>
      </details>` : ''}</div>` : ''}
      ${f.signedIn ? `<div class="settings-actions"><button class="btn secondary" data-action="firebase-check">Kiểm tra cập nhật</button><button class="btn ghost" data-action="firebase-logout">Đăng xuất</button></div>
      ${f.linked && !f.accountMode ? '<div class="settings-actions"><button class="btn secondary" data-action="firebase-push">Đồng bộ ngay</button><button class="btn ghost" data-action="firebase-disconnect">Ngắt sổ trên thiết bị</button></div>' : ''}
      ${f.status==='needs-key' && !vault.enabled ? '<p>Sổ này đã được khóa bằng mật khẩu từ trước. Bật mã hóa trên thiết bị rồi nhập mật khẩu sổ cũ để mở lần đầu.</p>' : ''}
      ${!f.accountMode && vault.enabled && (f.status==='empty-remote' || f.linked && f.status==='synced') ? '<button class="btn secondary" data-action="firebase-account-mode">Chuyển sang tự lưu bằng tài khoản Google</button>' : ''}
      ${vault.enabled && !f.accountMode && !f.linked && ['empty-remote','needs-key'].includes(f.status) ? `<div class="firebase-key-fields"><h3>${f.remoteExists?'Mở sổ đã có trên Firebase':'Tạo bản sổ Firebase đầu tiên'}</h3>
        <p>Nhập mật khẩu <strong>mã hóa đám mây riêng (ít nhất 12 ký tự)</strong>. Mật khẩu này phải giống nhau khi mở sổ trên thiết bị thứ hai và không thể lấy lại từ Firebase.</p>
        <div class="form-group"><label for="firebase-cloud-password">Mật khẩu giải mã sổ đám mây</label><input type="password" id="firebase-cloud-password" class="form-control" autocomplete="off" minlength="12" placeholder="Không dùng mật khẩu đăng nhập Firebase"></div>
        ${!f.remoteExists ? '<div class="form-group"><label for="firebase-cloud-confirm">Nhập lại mật khẩu mã hóa đám mây</label><input type="password" id="firebase-cloud-confirm" class="form-control" autocomplete="new-password" minlength="12"></div>' : ''}
        <div class="settings-actions"><button class="btn primary" data-action="${f.remoteExists?'firebase-connect-cloud':'firebase-create-cloud'}">${f.remoteExists?'Giải mã và xem bản cloud':'Tạo bản cloud từ sổ này'}</button></div></div>` : ''}
      ${f.incoming ? `<div class="firebase-conflict" role="status"><strong>${f.conflict?'Hai thiết bị cùng sửa sổ':'Bản đám mây có cập nhật cần nhận'}</strong><p>${f.remoteSummary ? `${f.remoteSummary.transactions} giao dịch, ${f.remoteSummary.accounts} ví trên mạng.` : ''} Chọn sổ muốn giữ. Ứng dụng sẽ dùng bản đó để tiếp tục đồng bộ.</p><div class="settings-actions"><button class="btn primary" data-action="firebase-use-cloud">Nhận bản Firebase</button>${f.conflict&&f.linked?'<button class="btn danger" data-action="firebase-keep-local">Ghi đè cloud bằng sổ máy này</button>':''}</div></div>` : ''}
      ${f.accountMode ? '<p class="helper-text">Mở app trên thiết bị khác và đăng nhập để tiếp tục. Khi mất mạng, thay đổi được giữ trên máy và gửi đi khi kết nối lại.</p>' : ''}` : ''}
      <details class="firebase-config"><summary>Ai đọc được sổ trên mạng, và phần cấu hình</summary>
        <p>Sổ được lưu ở Firebase của Google. Tài khoản của bạn mở được, và người quản trị cơ sở dữ liệu này về kỹ thuật cũng đọc được.</p>
        ${f.configured ? `<p>Dự án đang dùng <code>${esc(f.projectId)}</code></p>` : ''}
        <label for="firebase-web-config">Cấu hình Web App (JSON)</label>
        <textarea id="firebase-web-config" class="form-control" rows="4" autocomplete="off" spellcheck="false"></textarea>
        <div class="settings-actions"><button class="btn secondary" data-action="firebase-configure" ${f.signedIn || f.status==='connecting'?'disabled':''}>Lưu cấu hình</button></div>
        <a href="https://github.com/thanhlampro1012/money-management/blob/main/docs/FIREBASE-SETUP.md" target="_blank" rel="noopener noreferrer">Hướng dẫn cấu hình Firebase</a>
      </details>
    </div></section>`;
}
function refreshFirebaseStatus() {
  const panel = $('#firebase-settings');
  const f = firebaseSync.status();
  const badge = $('#backup-save-status'); if (badge) badge.innerHTML = saveStatusMarkup();
  const editing = panel?.contains(document.activeElement) && document.activeElement.matches('input, textarea');
  if (panel && !editing) panel.outerHTML = firebaseMarkup();
  else {
    const live = $('#firebase-live');
    if (live) live.textContent = f.error || firebaseStatusLabel(f.status);
  }
  const attention = $('#backup-attention'); if (attention) attention.innerHTML = backupAttentionMarkup();
}
async function startSync(wanted = ui.route === 'settings') {
  if (!firebaseSync?.status().configured || navigator.onLine === false) return;
  if (!wanted) {
    try { wanted = (await indexedDB.databases()).some(item => item.name === 'firebaseLocalStorageDb'); } catch { wanted = true; }
  }
  if (wanted) void firebaseSync.start();
}
async function firebaseAction(work, message='') {
  if (cloudBusy || savingLedger) {toast('Đang có thao tác khác. Hãy hoàn tất thao tác trước.',true);return;}
  cloudBusy = true;
  try { await work(); if(message)toast(message); render(); }
  catch(error) {
    const message = {
      'auth/popup-blocked':'Trình duyệt đã chặn cửa sổ Google. Hãy cho phép cửa sổ bật lên trên trang này rồi thử lại.',
      'auth/popup-closed-by-user':'Đã đóng cửa sổ Google. Bạn có thể đăng nhập lại bất cứ lúc nào.',
      'auth/cancelled-popup-request':'Yêu cầu đăng nhập đã được hủy.',
      'auth/unauthorized-domain':'Tên miền của trang chưa được thêm vào danh sách Authorized domains trong Firebase.',
      'auth/operation-not-allowed':'Phương thức đăng nhập này chưa được bật trong Firebase Authentication.',
      'auth/account-exists-with-different-credential':'Email này đang dùng phương thức đăng nhập khác. Hãy đăng nhập bằng phương thức đã dùng trước đây.',
      'auth/network-request-failed':'Mất kết nối khi đăng nhập. Hãy kiểm tra mạng rồi thử lại.',
    }[error.code];
    toast(message || error.message || 'Không thể kết nối Firebase.',true);
    render();
  }
  finally {
    cloudBusy=false;
    if (firebaseSync.status().accountMode && firebaseSync.status().incoming && !firebaseSync.status().conflict) void firebaseSync.check();
  }
}
function firebaseConfigure() {
  const config = $('#firebase-web-config')?.value || '';
  void firebaseAction(()=>firebaseSync.configure(config),'Đã lưu cấu hình Firebase trên trình duyệt này.');
}
function firebaseLogin(register=false) {
  const email=$('#firebase-email')?.value||'',password=$('#firebase-password')?.value||'';
  void firebaseAction(()=>firebaseSync.signIn(email,password,register),register?'Đã tạo tài khoản. Bạn có thể liên kết sổ.':'Đã đăng nhập Firebase.');
}
function firebaseResetPassword() {
  const email = $('#firebase-email')?.value || '';
  void firebaseAction(() => firebaseSync.resetPassword(email), 'Nếu tài khoản hợp lệ, Firebase đã gửi hướng dẫn đặt lại mật khẩu tới email. Kiểm tra hộp thư hoặc thư rác.');
}
function firebaseCloudAction(create=false) {
  if(!backupsReady || backupNeedsRecovery || storageIssue){toast('Hãy kiểm tra bản sổ và lịch sử phục hồi trước khi đưa dữ liệu lên Firebase.',true);return;}
  const password=$('#firebase-cloud-password')?.value||'';
  if(password.length<12){toast('Mật khẩu mã hóa đám mây phải có ít nhất 12 ký tự.',true);return;}
  if(create && password !== ($('#firebase-cloud-confirm')?.value || '')){
    toast('Hai lần nhập mật khẩu mã hóa đám mây chưa trùng nhau. Chưa tạo sổ trên Firebase.', true);return;
  }
  if(create && !window.confirm('Tạo sổ Firebase từ sổ trên thiết bị này? Hãy chắc chắn đây là sổ bạn muốn dùng làm bản gốc.'))return;
  void firebaseAction(()=>create?firebaseSync.createCloud(password):firebaseSync.connectCloud(password),
    create?'Đã tạo bản sao Firebase mã hóa. Thiết bị khác có thể đăng nhập và nhận sổ.':'Đã giải mã bản cloud. Hãy xác nhận Nhận bản Firebase để lưu lên thiết bị.');
}
function firebaseUseCloud() {
  const remote = firebaseSync.status().remoteSummary;
  if (!remote) {toast('Chưa giải mã được bản Firebase cần nhận.',true);return;}
  confirmModal('Nhận sổ Firebase về máy?', `<p>Đám mây hiện có <strong>${remote.transactions} giao dịch</strong>, <strong>${remote.accounts} ví</strong>.</p><p><strong>Thao tác sẽ thay toàn bộ sổ trên máy này.</strong> Các chỉnh sửa chỉ có trên máy này sẽ được thay bằng bản bạn chọn.</p>`, async()=>{
    closeModal(true);
    try { await firebaseSync.useRemote();resetFilters();render();toast('Đã nhận và lưu sổ từ Firebase.'); }
    catch(error){toast(error.message,true);}
  },'Nhận và thay sổ',true);
}
function firebaseKeepLocal() {
  if(!firebaseSync.status().conflict)return;
  confirmModal('Ghi đè bản Firebase?', '<p>Thiết bị khác có các giao dịch khác với sổ này. <strong>Ghi đè sẽ thay toàn bộ bản đám mây bằng sổ trên máy hiện tại.</strong> Các thay đổi từ thiết bị kia sẽ không được gộp vào.</p>',async()=>{
    closeModal(true);
    try {await firebaseSync.keepLocal();render();toast('Đã chủ động thay bản đám mây bằng sổ trên máy này.');}
    catch(error){toast(error.message,true);}
  },'Tôi xác nhận ghi đè Firebase',true);
}
async function enableVault() {
  if (cloudBusy || savingLedger || !backupsReady || backupNeedsRecovery || storageIssue) { toast('Hãy hoàn tất lưu và khôi phục sổ trước khi bật mã hóa.',true);return; }
  const password=$('#vault-new-password')?.value || '', confirm=$('#vault-confirm-password')?.value || '';
  if (password.length<12 || password!==confirm) {toast('Mật khẩu phải có ít nhất 12 ký tự và hai lần nhập phải trùng nhau.',true);return;}
  if (!window.confirm('Mã hóa sổ đang sử dụng? Nếu quên mật khẩu, bạn sẽ không thể mở lại bản mã hóa trên máy này. Hãy lưu bản sao JSON trước khi tiếp tục.')) return;
  cloudBusy=true;
  try {
    await backups.flush();
    const downloadBeforeEncryption = backups.getStatus().downloadEnabled;
    await vault.enable(password);
    // Automatic browser downloads cannot reliably preserve user activation after
    // asynchronous AES encryption. Stop exporting plaintext per edit silently.
    if (downloadBeforeEncryption) { backups.setDownloadMode(false); backupNotice = 'Đã tắt tải JSON tự động không mã hóa. Hãy dùng Tải bản sao mã hóa hoặc file tự cập nhật để giữ dữ liệu riêng.'; }
    // Re-encrypt old IndexedDB snapshots; avoid leaving recoverable cleartext history.
    try { await backups.repository.migratePlaintext(); }
    catch { backupNotice='Sổ chính đã mã hóa nhưng chưa hoàn tất mã hóa lịch sử cũ. Hãy xuất bản sao, kiểm tra lịch sử và mở lại ứng dụng.'; }
    toast('Đã bật mã hóa sổ. Hãy ghi nhớ mật khẩu và giữ thêm một bản sao mã hóa.');
    render();
  } catch(error) {toast(error.message || 'Chưa bật được mã hóa. Sổ vẫn được giữ nguyên.',true);}
  finally {cloudBusy=false;}
}
async function downloadEncryptedBackup() {
  try { const text=await vault.encryptExport(JSON.stringify(state)); download(text,`money-management-encrypted-${localDate()}.json`,'application/json');toast('Đã tạo bản JSON mã hóa. Kiểm tra thư mục Tải xuống.'); }
  catch(error){toast(error.message,true);}
}
async function cloudConnect() {
  if (cloudBusy || !vault.enabled) {toast('Hãy bật mã hóa trên thiết bị trước.',true);return;}
  const token=$('#cloud-token')?.value.trim(), password=$('#cloud-password')?.value || '', gist=$('#cloud-gist-id')?.value.trim();
  if(!token || !password || password.length<12){toast('Cần mã truy cập GitHub và mật khẩu đám mây ít nhất 12 ký tự.',true);return;}
  cloudBusy=true;
  try {
    if(gist){await cloud.connect(token,gist,password);toast('Đã kết nối. Hãy chọn Xem & khôi phục để nhận dữ liệu từ thiết bị trước.');}
    else {await cloud.create(token,password,state);toast('Đã tạo Gist mã hóa. Lưu lại Gist ID để dùng trên thiết bị khác.');}
    render();
  } catch(error){toast(error.message||'Kết nối GitHub không thành công.',true);}
  finally{cloudBusy=false;}
}
async function cloudPull() {
  if(cloudBusy||!cloud.connection)return;
  cloudBusy=true;
  try {
    await cloud.check();
    let latest=cloud.peekRemote();
    if(!latest){toast('Đám mây đang cùng phiên bản mà thiết bị đã đồng bộ.');return;}
    confirmModal('Nhận sổ từ đám mây?',`<p>Bản đám mây có <strong>${latest.state.transactions.length} giao dịch</strong>, <strong>${latest.state.accounts.length} ví</strong> và <strong>${latest.state.goals.length} mục tiêu</strong>.</p><p>Thao tác này <strong>thay sổ đang mở</strong>, không gộp giao dịch. Hãy tải bản sao hiện tại để phòng mất những thay đổi mới trên thiết bị.</p>`,async()=>{
      if(await commit(latest.state,{replace:true,reason:'Nhận sổ từ GitHub Gist',cloudPush:false})){
        try{await cloud.acknowledgePull(latest.revision);closeModal(true);resetFilters();render();toast('Đã nhận bản đám mây.');}
        catch(error){toast(`Sổ đã nhận nhưng chưa ghi nhớ phiên bản đám mây: ${error.message}`,true);}
      }
    },'Thay bằng bản đám mây',true);
  }catch(error){toast(error.message||'Không đọc được bản đám mây.',true);}
  finally{cloudBusy=false;}
}
async function cloudPush() {
  if(!cloud.connection)return;
  const okay=await cloud.push(state);
  if(okay)toast('Đã sao lưu dữ liệu mã hóa lên GitHub.');else toast(cloud.status().error||'Chưa đồng bộ. Kiểm tra mục Đám mây.',true);
}
async function cloudDisconnect() {
  if(!window.confirm('Ngắt liên kết GitHub khỏi thiết bị này? Gist mã hóa trên GitHub sẽ vẫn được giữ.'))return;
  try{await cloud.disconnect();render();toast('Đã ngắt liên kết.');}catch(error){toast(error.message,true);}
}

function renderSettings() {
  const recovery = ledger.getRecovery(), lastBackup = ledger.lastBackupAt(), s = backups?.getStatus();
  const needsLook = backupNeedsRecovery || Boolean(backupNotice) || ['error','needs-permission'].includes(s?.fileState) || Boolean(cloud?.status().remoteChanges);
  const more = (key,title,copy,content,force=false) => `<details class="more" id="more-${key}" data-keep="${key}" ${force||ui.open[key]?'open':''}><summary><span>${title}</span><small>${copy}</small></summary><div class="more-body">${content}</div></details>`;
  return `${pageHeader('Cài đặt','')}
  <div class="settings-grid">
    <section class="card settings-section"><div class="card-header"><h2 class="card-title">Giữ sổ khỏi mất</h2></div><div class="card-body"><p>Sổ nằm trong trình duyệt của máy này. Xóa dữ liệu duyệt web hay hỏng máy là mất, nên thỉnh thoảng tải một bản về và cất chỗ khác.</p><p class="row-sub">Bản tải gần nhất: <b>${lastBackup?timestampLabel(lastBackup):'chưa có'}</b></p><div class="settings-actions"><button class="btn primary" data-action="backup">${corruptRaw!==null?'Tải dữ liệu gốc bị lỗi':'Tải bản sao về máy'}</button><button class="btn secondary" data-action="share-backup">Gửi sang app khác</button><button class="btn secondary" data-action="import">Mở bản sao đã có</button></div><input id="import-file" type="file" accept=".json,application/json" hidden>${corruptRaw!==null?`<p class="helper-text">Sổ đang hiển thị có ${state.transactions.length} giao dịch. Bản sao của sổ này không chứa phần dữ liệu gốc bị lỗi.</p><button class="btn secondary" data-action="backup-visible">Tải sổ đang hiển thị</button>`:''}</div></section>
    ${firebaseMarkup()}
    <section class="card settings-section"><div class="card-header"><h2 class="card-title">Tên và màu giấy</h2></div><div class="card-body two-up"><form id="profile-form"><div class="form-group"><label for="profile-name">Tên chủ sổ</label><input id="profile-name" class="form-control" name="name" value="${esc(profileDraft ?? state.profile.name)}" required maxlength="60" autocomplete="name"></div><div class="settings-actions"><button class="btn secondary" type="submit">Lưu tên</button>${profileDraft!==null&&profileDraft!==state.profile.name?'<button class="btn link" type="button" data-action="discard-profile-draft">Bỏ sửa</button>':''}</div></form><div class="form-group"><label for="theme-preference">Màu giấy</label><select id="theme-preference" class="form-control">${[['system','Theo máy'],['light','Giấy xanh ban ngày'],['dark','Giấy tối ban đêm']].map(([value,label])=>`<option value="${value}" ${getThemePreference()===value?'selected':''}>${label}</option>`).join('')}</select></div></div></section>
    ${renderPwaSettings()}
    <section class="card settings-section"><div class="card-header"><h2 class="card-title">Khi cần thêm</h2></div><div class="card-body more-list">
      ${more('undo','Quay lại trước lần lưu gần nhất',recovery?timestampLabel(recovery.savedAt):'chưa có bản nào',recovery?`<p>Dùng khi lỡ sửa hoặc xóa nhầm. Bản này có ${recovery.state.transactions.length} giao dịch và ${recovery.state.accounts.length} ví.</p><div class="settings-actions"><button class="btn secondary" data-action="restore-recovery">Quay lại bản này</button><button class="btn link" data-action="download-recovery">Tải bản này về</button></div>`:'<p>Sổ sẽ giữ một bản ngay trước mỗi lần bạn lưu.</p>')}
      ${more('auto','Tự sao lưu và lịch sử 30 bản',s?.mode==='file'?'đang ghi vào file':s?.snapshotCount?`${s.snapshotCount} bản trên máy`:'',`<div id="automatic-backup-content">${autoBackupMarkup()}</div>`,needsLook)}
      ${more('lock','Khóa sổ bằng mật khẩu',vault.enabled?'đang khóa':'đang tắt',securityMarkup())}
      ${more('github','Cất bản khóa trên GitHub',cloud.status().connected?'đã nối':'cho người quen dùng GitHub',cloudMarkup(),Boolean(cloud.status().remoteChanges))}
      ${more('reset','Mở sổ mới',`sổ này có ${state.transactions.length} giao dịch`,`<p>Thay toàn bộ sổ đang có. Bạn sẽ được hỏi lại và có nút tải bản sao trước khi thay.</p><div class="settings-actions"><button class="btn danger" data-action="start-fresh">Xóa hết, mở sổ trắng</button><button class="btn secondary" data-action="load-demo">Nạp sổ mẫu</button></div>`)}
    </div></section>
    <p class="colophon">Money Management 1.8.0. Tiền tính bằng đồng Việt Nam.</p>
  </div>`;
}

let modalAction = null;
function openModal(title, content) {
  if (ui.menu) setMenu(false);
  dialogRevision++; $('#toast-region').replaceChildren();
  lastFocus = document.activeElement;
  formDirty = false;
  $('#modal-root').innerHTML = `<div class="modal-backdrop" data-action="backdrop"><section class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><div class="modal-header"><h2 id="modal-title">${esc(title)}</h2><button class="icon-btn modal-close" data-action="close-modal" aria-label="Đóng hộp thoại">${icon('close')}</button></div><div class="modal-body">${content}</div></section></div>`;
  $('#app').inert = true; document.body.style.overflow='hidden';
  requestAnimationFrame(()=>$('.modal input:not([type="hidden"]), .modal select, .modal textarea, .modal .btn, .modal-close')?.focus());
}
function closeModal(force = false) {
  if (formDirty && !force && !window.confirm('Bỏ các thay đổi chưa lưu?')) return;
  dialogRevision++;
  $('#modal-root').innerHTML=''; $('#app').inert=false;document.body.style.overflow=''; modalAction=null;formDirty=false;
  if (pendingStorageRefresh) applyStorageRefresh(true);
  if (firebaseSync?.status().accountMode && firebaseSync.status().incoming && !firebaseSync.status().conflict) void firebaseSync.check();
  if(lastFocus?.isConnected) lastFocus.focus(); else $('.page-title')?.focus();
}
function formFooter(save='Lưu', remove='', id='') { return `<p id="modal-error" class="field-error" role="alert"></p><div class="modal-footer">${remove?`<button type="button" class="btn link danger-link" data-action="${remove}" data-id="${esc(id)}">Xóa</button>`:''}<button type="button" class="btn secondary" data-action="close-modal">Thôi</button><button class="btn primary" type="submit">${save}</button></div>`; }
function field(name,label,value='',options={}) {
  const {type='text',required=true,min,max,maxlength,helper,span=false}=options;
  return `<div class="form-group ${span?'span-2':''}"><label for="field-${name}">${label}</label><input class="form-control" id="field-${name}" name="${name}" type="${type}" value="${esc(value)}" ${required?'required':''} ${min!==undefined?`min="${min}"`:''} ${max!==undefined?`max="${max}"`:''} ${maxlength?`maxlength="${maxlength}"`:''} ${type==='number'?'step="1" inputmode="numeric"':''}>${helper?`<p class="helper-text">${helper}</p>`:''}</div>`;
}
function moneyField(name,label,value='',options={}) {
  const {min=1,max=1000000000000,helper='Viết 85k, 85.000 hay 85000 đều được.',span=false}=options;
  return `<div class="form-group money-group ${span?'span-2':''}"><label for="field-${name}">${label}</label><input class="form-control" id="field-${name}" name="${name}" type="text" inputmode="decimal" data-money-input data-min="${min}" data-max="${max}" value="${esc(formatVndInput(value))}" maxlength="32" required autocomplete="off"><button type="button" class="zeros" data-action="add-zeros" data-for="field-${name}" aria-label="Thêm ba số không">000</button>${helper?`<p class="helper-text">${helper}</p>`:''}</div>`;
}
function validateMoneyInput(input) {
  try { parseVndAmount(input.value,{min:Number(input.dataset.min),max:Number(input.dataset.max)}); input.setCustomValidity(''); return true; }
  catch(error) { input.setCustomValidity(error.message); return false; }
}
function refreshDraftChoices() {
  const form=$('.modal form');if(!form)return;
  const type=form.elements.type?.value||state.recurring.find(r=>r.id===form.dataset.id)?.type||'expense';
  const replaceOptions=(name,options,label)=>{
    const select=form.elements[name];if(!select||select.tagName!=='SELECT')return;
    const value=select.value, exists=options.some(([id])=>id===value);
    select.innerHTML=`${exists?'':`<option value="" disabled selected>${label}</option>`}${options.map(([id,text])=>`<option value="${esc(id)}" ${id===value?'selected':''}>${esc(text)}</option>`).join('')}`;
  };
  replaceOptions('accountId',state.accounts.map(a=>[a.id,a.name]),'Chọn lại ví');
  replaceOptions('transferToAccountId',state.accounts.filter(a=>a.id!==form.elements.accountId?.value).map(a=>[a.id,a.name]),'Chọn lại ví nhận');
  replaceOptions('categoryId',getCategories(state).filter(c=>c.type===type).map(c=>[c.id,c.name]),'Chọn lại danh mục');
}
function selectField(name,label,options,value) {return `<div class="form-group"><label for="field-${name}">${label}</label><select class="form-control" id="field-${name}" name="${name}" required>${options.map(([v,l])=>`<option value="${esc(v)}" ${v===value?'selected':''}>${esc(l)}</option>`).join('')}</select></div>`;}
const colors=[['#13705c','Xanh ngọc'],['#6b78a4','Tím xám'],['#ad7542','Nâu cam'],['#4c7b9d','Xanh dương'],['#9d647b','Hồng'],['#84705a','Nâu']];

function transactionRouting(type, transaction = {}) {
  const source = transaction.accountId || state.accounts[0].id;
  const wallets = state.accounts.map(a => [a.id, a.name]);
  if (type === 'transfer') {
    const targets = wallets.filter(([id]) => id !== source);
    const target = targets.some(([id]) => id === transaction.transferToAccountId) ? transaction.transferToAccountId : targets[0]?.[0];
    return `<input type="hidden" name="categoryId" value="transfer">${selectField('accountId','Từ ví',wallets,source)}${selectField('transferToAccountId','Đến ví',targets,target)}`;
  }
  const categories = getCategories(state).filter(c => c.type === type).map(c => [c.id,c.name]);
  return `${selectField('categoryId','Danh mục',categories,transaction.categoryId)}${selectField('accountId',type==='income'?'Ví nhận tiền':'Ví thanh toán',wallets,source)}`;
}

function transactionModal(id, desiredType='expense') {
  const transaction = state.transactions.find(t => t.id === id);
  const type = transaction?.type || desiredType;
  if (type === 'transfer' && state.accounts.length < 2) { toast('Thêm ít nhất hai ví để ghi nhận chuyển tiền.', true); return; }
  const date = ui.month === monthKey(localDate()) ? localDate() : `${ui.month}-01`;
  openModal(transaction?'Sửa khoản này':'Ghi một khoản',`<form id="transaction-form" data-id="${transaction?.id || ''}"><input type="hidden" name="type" value="${type}"><div class="segmented transaction-type" aria-label="Loại giao dịch">${[['expense','Chi'],['income','Thu'],['transfer','Chuyển ví']].map(([value,label])=>`<button type="button" data-action="transaction-kind" data-type="${value}" class="${type===value?'active':''}" aria-pressed="${type===value}" ${value==='transfer'&&state.accounts.length<2?'disabled title="Cần ít nhất hai ví"':''}>${label}</button>`).join('')}</div><div class="form-grid">${moneyField('amount','Số tiền',transaction?.amount || '',{span:true})}${field('note','Ghi chú',transaction?.note || '',{required:false,maxlength:2000,span:true})}<div id="transaction-routing" class="form-grid span-2">${transactionRouting(type,transaction)}</div><p id="transfer-note" class="helper-text span-2" ${type==='transfer'?'':'hidden'}>Tiền đổi chỗ thôi, không tính là thu hay chi.</p>${field('date','Ngày',transaction?.date || date,{type:'date',min:'1900-01-01',max:'9999-12-31'})}</div>${formFooter(transaction?'Lưu':'Ghi vào sổ',transaction?'delete-transaction':'',transaction?.id)}</form>`);
  requestAnimationFrame(() => $('#field-amount')?.focus());
}

function budgetModal(id) {
  const b=state.budgets.find(b=>b.id===id);
  openModal(b?'Sửa ngân sách':'Đặt ngân sách',`<form id="budget-form" data-id="${b?.id||''}"><div class="form-grid">${selectField('categoryId','Danh mục',getCategories(state).filter(c=>c.type==='expense').map(c=>[c.id,c.name]),b?.categoryId||'')}${field('month','Cho tháng',b?.month||ui.month,{type:'month',min:'1900-01',max:'9999-12'})}${moneyField('amount','Tối đa cả tháng',b?.amount||'',{span:true})}</div>${formFooter(b?'Lưu':'Đặt mức này',b?'delete-budget':'',b?.id)}</form>`);
}
function goalModal(id) {
  const g=state.goals.find(g=>g.id===id);
  const defaultDeadline=`${shiftMonth(monthKey(localDate()),6)}-01`;
  const goalColors=[...colors]; if(g&&!goalColors.some(c=>c[0]===g.color)) goalColors.unshift([g.color,'Màu hiện tại']);
  openModal(g?'Sửa món để dành':'Bạn muốn có gì?',`<form id="goal-form" data-id="${g?.id||''}"><div class="form-grid">${field('name','Tên',g?.name||'',{maxlength:80,span:true})}${moneyField('target','Cần bao nhiêu',g?.target||'')}${moneyField('saved','Đã có sẵn',g?.saved||0,{min:0})}${field('deadline','Muốn có trước ngày',g?.deadline||defaultDeadline,{type:'date',min:'1900-01-01',max:'9999-12-31'})}${selectField('icon','Hình trên con dấu',[['plane','Chuyến đi'],['laptop','Thiết bị'],['shield','Dự phòng'],['home','Nhà cửa'],['book','Học tập'],['target','Dự định khác']],g?.icon||'target')}${selectField('color','Màu mực',goalColors,g?.color||'#13705c')}</div>${formFooter(g?'Lưu':'Bắt đầu để dành',g?'delete-goal':'',g?.id)}</form>`);
}
function walletModal(id) {
  const a=state.accounts.find(a=>a.id===id);
  openModal(a?'Sửa ví':'Thêm ví mới',`<form id="wallet-form" data-id="${a?.id||''}"><div class="form-grid">${field('name','Tên ví',a?.name||'',{maxlength:60,span:true})}${moneyField('initialBalance','Tiền có sẵn lúc bắt đầu ghi',a?.initialBalance||0,{min:-1000000000000,span:true,helper:'Không tính những khoản đã ghi trong sổ.'})}${selectField('icon','Loại ví',[['wallet','Tiền mặt'],['bank','Ngân hàng'],['phone','Ví điện tử']],a?.icon==='smartphone'?'phone':a?.icon||'wallet')}<input type="hidden" name="color" value="${esc(a?.color||'#13705c')}"></div>${formFooter(a?'Lưu':'Thêm ví',a&&state.accounts.length>1?'delete-wallet':'',a?.id)}</form>`);
}
function contributeModal(id) {
  const goal=state.goals.find(g=>g.id===id); if(!goal)return;
  openModal(goal.name,`<form id="contribute-form" data-id="${goal.id}"><p class="modal-intro">Đã cất ${money(goal.saved)} trên ${money(goal.target)}.</p>${moneyField('amount','Cất thêm bao nhiêu')}<p class="helper-text">Chỉ đóng dấu vào đây, không trừ ví nào.</p>${formFooter('Đóng dấu')}</form>`);
}
function confirmModal(title,copy,onConfirm,label='Xác nhận',backup=false) {
  openModal(title,`<div class="confirm-copy">${copy}</div>${backup?'<button class="btn secondary" data-action="backup">'+(corruptRaw!==null?'Tải dữ liệu gốc bị lỗi':'Tải bản sao hiện tại')+'</button>':''}<div class="modal-footer"><button class="btn secondary" data-action="close-modal">Thôi</button><button class="btn danger" data-action="confirm-action">${label}</button></div>`);
  modalAction=onConfirm;
}
function removeRecord(kind,id) {
  const list=state[kind],record=list.find(x=>x.id===id);if(!record)return;
  if(kind==='accounts') {
    if(state.accounts.length===1){toast('Cần giữ lại ít nhất một ví để ghi giao dịch.',true);return;}
    if(state.transactions.some(t=>t.accountId===id||t.transferToAccountId===id)){toast('Ví này còn giao dịch. Hãy chuyển giao dịch sang ví khác trước khi xóa.',true);return;}
    if(state.recurring.some(r=>r.accountId===id)){toast('Ví này đang được dùng trong khoản định kỳ. Hãy đổi ví của lịch trước khi xóa.',true);return;}
  }
  if(kind==='customCategories'&&(state.transactions.some(t=>t.categoryId===id)||state.budgets.some(b=>b.categoryId===id)||state.recurring.some(r=>r.categoryId===id))){toast('Danh mục đang được sử dụng. Hãy chuyển các giao dịch, ngân sách và khoản định kỳ sang danh mục khác trước khi xóa.',true);return;}
  const names={transactions:'giao dịch',budgets:'ngân sách',goals:'món để dành',accounts:'ví',customCategories:'danh mục',recurring:'khoản định kỳ'};
  const label=record.name||record.note||category(record.categoryId)?.name||names[kind];
  confirmModal(`Xóa ${names[kind]}?`,`<p>Bạn muốn xóa <strong>${esc(label)}</strong>?</p><p>${kind==='transactions'?'Số dư ví, ngân sách và báo cáo sẽ được cập nhật ngay.':'Các giao dịch đã ghi vẫn được giữ.'}</p>`,async()=>{const next=clone();next[kind]=next[kind].filter(x=>x.id!==id);if(await commit(next,{reason:`Xóa ${names[kind]}`})){closeModal();toast(`Đã xóa ${names[kind]}.`);}},'Xóa');
}

function download(content,name,type) {
  const url=URL.createObjectURL(new Blob([content],{type})),link=document.createElement('a');
  link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);
}
function backup() {
  if (corruptRaw !== null) {
    download(corruptRaw,`money-management-original-recovery-${localDate()}.json`,'application/json;charset=utf-8');
    toast('Đã tạo tệp dữ liệu gốc bị lỗi để phục hồi. Tệp này chưa phải bản sao JSON hợp lệ.');
    return;
  }
  download(JSON.stringify(state,null,2),`money-management-backup-${localDate()}.json`,'application/json;charset=utf-8');
  ledger.markBackup();
  if (ui.route === 'settings') render();
  toast('Đã tạo tệp JSON. Kiểm tra mục tải xuống để giữ bản sao.');
}
function restoreRecovery() {
  const recovery = ledger.getRecovery();
  if (!recovery) { toast('Không có bản phục hồi hợp lệ.', true); return; }
  confirmModal('Khôi phục trạng thái trước?',`<p>Bản phục hồi lúc <strong>${timestampLabel(recovery.savedAt)}</strong> có <strong>${recovery.state.transactions.length} giao dịch</strong>.</p><p>Sổ hiện tại sẽ được thay thế bằng trạng thái này.</p>`,async()=>{
    if (await commit(recovery.state,{replace:true,reason:'Khôi phục trạng thái trước'})) { closeModal(true); resetFilters(); render(); toast('Đã khôi phục trạng thái trước.'); }
  },'Khôi phục',true);
}
function confirmImportedState(imported) {
  confirmModal('Khôi phục sổ từ bản sao lưu?',`<p>Bản sao có <strong>${imported.transactions.length} giao dịch</strong>, <strong>${imported.accounts.length} ví</strong> và <strong>${imported.goals.length} mục tiêu</strong>, <strong>${imported.customCategories.length} danh mục tự tạo</strong> và <strong>${imported.recurring.length} khoản định kỳ</strong>.</p><p>Sổ hiện tại sẽ được thay thế hoàn toàn. Bạn có thể tải bản sao hiện tại trước khi tiếp tục.</p>`,async()=>{if(await commit(imported,{replace:true,reason:'Nhập bản sao JSON'})){closeModal();resetFilters();render();toast('Đã khôi phục dữ liệu thành công.');}},'Khôi phục dữ liệu',true);
}
async function decryptPendingImport() {
  const password=$('#encrypted-import-password')?.value||'';
  if(!pendingEncryptedImport)return;
  try{
    const raw=await vault.decryptExport(pendingEncryptedImport,password);
    const parsed=validateState(JSON.parse(raw));
    pendingEncryptedImport=null;
    confirmImportedState(parsed);
  }catch(error){const field=$('#encrypted-import-error');if(field)field.textContent=error.message;}
}
async function readImport(file) {
  if(!file)return;
  if(file.size>15*1024*1024){toast('Tệp lớn hơn 15 MB. Hãy chọn một bản sao lưu Money Management phù hợp.',true);return;}
  const request=++importRequest, revision=dialogRevision;
  try {
    const data=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
    if(request!==importRequest)return;
    if(dialogRevision!==revision||formDirty){toast('Bạn đang thao tác ở biểu mẫu khác. Hãy hoàn tất hoặc đóng biểu mẫu rồi chọn lại file JSON.',true);return;}
    if(data?.format==='money-management-export-encrypted-v1'){
      pendingEncryptedImport=data;
      openModal('Mở bản sao JSON mã hóa',`<p class="modal-intro">Nhập mật khẩu đã dùng khi tạo bản sao. Không gửi mật khẩu trong chat.</p><div class="form-group"><label for="encrypted-import-password">Mật khẩu giải mã</label><input id="encrypted-import-password" type="password" autocomplete="off" class="form-control"></div><p id="encrypted-import-error" class="field-error" role="alert"></p><button class="btn primary" data-action="decrypt-import">Mở bản sao</button>`);
      return;
    }
    confirmImportedState(validateState(data));
  } catch(error) {toast(`Không thể nhập bản sao: ${error.message||'Tệp JSON không hợp lệ.'}`,true);}
}

function freshBook(demo=false) {
  confirmModal(demo?'Mở sổ mẫu?':'Bắt đầu một sổ mới?',`<p>${demo?'Sổ hiện tại sẽ được thay bằng một sổ mẫu có sẵn vài chục khoản.':'Xóa sổ hiện tại, gồm ví, giao dịch, ngân sách, mục tiêu, danh mục tự tạo và khoản định kỳ.'}</p><p>Hãy tải bản sao nếu bạn muốn giữ lại dữ liệu đang có.</p>`,async()=>{const next=demo?createDemoState():createEmptyState();next.profile={...state.profile};if(await commit(next,{replace:true,reason:demo?'Nạp dữ liệu mẫu':'Tạo sổ mới'})){closeModal();ui.month=monthKey(localDate());resetFilters();location.hash=demo?'overview':'wallets';render();toast(demo?'Đã mở sổ mẫu.':'Đã tạo sổ mới. Bấm Sửa ở ví để nhập số tiền đang có.');}},demo?'Mở sổ mẫu':'Bắt đầu sổ mới',true);
}

function preserveRender() {
  const focused=document.activeElement,id=focused?.id,start=focused?.selectionStart,end=focused?.selectionEnd;
  render();
  if(id){const fresh=document.getElementById(id);if(fresh){fresh.focus();if(start!=null&&fresh.setSelectionRange)try{fresh.setSelectionRange(start,end);}catch{}}}
}
function resetFilters() { ui.query='';ui.type='all';ui.categoryId='all';ui.accountId='all';ui.allMonths=false;ui.customRange=false;ui.startDate='';ui.endDate='';ui.page=1; }
function setMenu(open) {
  ui.menu=Boolean(open&&mobileNavigation.matches); render();
  const target=ui.menu?$('.sidebar-close'):$('[data-action="open-menu"]');
  target?.focus({preventScroll:true});
}
function handleAction(event) {
  const button=event.target.closest('[data-action]');if(!button)return;
  const action=button.dataset.action,id=button.dataset.id;
  if(action==='backdrop'){if(event.target===button)closeModal();return;}
  const actions={
    'enable-vault':enableVault,'backup-encrypted':downloadEncryptedBackup,'lock-vault':()=>location.reload(),
    'cloud-connect':cloudConnect,'cloud-check':()=>cloud.check().then(()=>toast(cloud.status().remoteChanges?'Có thay đổi trên đám mây. Hãy xem và chọn bản cần giữ.':'Đám mây không có thay đổi mới.')),'cloud-pull':cloudPull,'cloud-push':cloudPush,'cloud-disconnect':cloudDisconnect,
    'firebase-account-mode':()=> {
      if (window.confirm('Cho phép lưu sổ riêng trong tài khoản Firebase? Các thiết bị đăng nhập cùng tài khoản sẽ mở được sổ mà không cần mật khẩu đám mây cũ.')) void firebaseAction(()=>firebaseSync.enableAccountSync(),'Đã bật tự lưu theo tài khoản.');
    },
    'firebase-configure':firebaseConfigure,
    'firebase-google':()=>firebaseAction(()=>firebaseSync.signInGoogle(),'Đã đăng nhập bằng Google.'),
    'firebase-retry':()=>firebaseAction(()=>firebaseSync.start()),
    'firebase-login':()=>firebaseLogin(false),'firebase-register':()=>firebaseLogin(true),'firebase-reset-password':firebaseResetPassword,
    'firebase-create-cloud':()=>firebaseCloudAction(true),'firebase-connect-cloud':()=>firebaseCloudAction(false),
    'firebase-use-cloud':firebaseUseCloud,'firebase-keep-local':firebaseKeepLocal,
    'firebase-check':()=>firebaseAction(()=>firebaseSync.check(),'Đã kiểm tra Firebase.'),
    'firebase-push':()=>firebaseAction(()=>firebaseSync.localChanged(),'Đã gửi yêu cầu đồng bộ.'),
    'firebase-logout':()=>firebaseAction(()=>firebaseSync.signOut(),'Đã đăng xuất Firebase trên thiết bị.'),
    'firebase-disconnect':()=>{
      if(window.confirm('Ngắt liên kết Firebase trên thiết bị này? Sổ Firebase sẽ không bị xóa.'))void firebaseAction(()=>firebaseSync.disconnect());
    },
    'decrypt-import':()=>decryptPendingImport(),
    'toggle-theme':()=>{const result=setThemePreference(getResolvedTheme()==='dark'?'light':'dark');if(!result.persisted)toast('Đã đổi giao diện cho phiên này. Trình duyệt chưa cho lưu lựa chọn.',true);},
    'open-menu':()=>setMenu(true),'close-menu':()=>setMenu(false),
    'month-prev':()=>{if(ui.month>'1900-01'){ui.month=shiftMonth(ui.month,-1);ui.page=1;ui.day=0;render();$('[data-action="month-prev"]')?.focus();}},
    'month-next':()=>{if(ui.month<'9999-12'){ui.month=shiftMonth(ui.month,1);ui.page=1;ui.day=0;render();$('[data-action="month-next"]')?.focus();}},
    'pick-day':()=>pickDay(Number(button.dataset.day)),'pick-month':()=>{ui.month=button.dataset.month;ui.page=1;ui.day=0;render();$('.page-title')?.focus({preventScroll:true});window.scrollTo({top:0,behavior:'instant'});},
    'focus-quick':()=>{if(!['overview','transactions'].includes(ui.route)){location.hash='overview';setTimeout(()=>$('#quick-input')?.focus(),60);}else{window.scrollTo({top:0,behavior:'instant'});$('#quick-input')?.focus();}},
    'quick-fill':()=>{ui.quickText=`${ui.quickText.trim()?`${ui.quickText.trim().replace(/[,;]$/,'')}, `:''}${button.dataset.text}`;const input=$('#quick-input');input.value=ui.quickText;refreshQuick();input.focus();},
    'undo-entries':()=>undoEntries(id,button),'copy-budgets':copyBudgets,'check-wallet':()=>checkWalletModal(id),
    'add-zeros':()=>{const input=document.getElementById(button.dataset.for),digits=expandMoney(input.value).replace(/\D/g,'');if(digits&&digits.length<=10){input.value=new Intl.NumberFormat('vi-VN').format(Number(digits)*1000);formDirty=true;validateMoneyInput(input);}input.focus();},
    'add-transaction':()=>transactionModal(),'add-transfer':()=>transactionModal(undefined,'transfer'),'edit-transaction':()=>transactionModal(id),'delete-transaction':()=>removeRecord('transactions',id),
    'add-budget':()=>budgetModal(),'edit-budget':()=>budgetModal(id),'delete-budget':()=>removeRecord('budgets',id),
    'add-goal':()=>goalModal(),'edit-goal':()=>goalModal(id),'delete-goal':()=>removeRecord('goals',id),'contribute-goal':()=>contributeModal(id),
    'add-wallet':()=>walletModal(),'edit-wallet':()=>walletModal(id),'delete-wallet':()=>removeRecord('accounts',id),
    'add-category':()=>categoryModal(),'edit-category':()=>categoryModal(id),'delete-category':()=>removeRecord('customCategories',id),
    'add-recurring':()=>recurringModal(),'edit-recurring':()=>recurringModal(id),'delete-recurring':()=>removeRecord('recurring',id),'post-recurring':()=>postRecurringModal(id),'skip-recurring':()=>skipRecurring(id),
    'toggle-recurring':async()=>{const next=clone(),rule=next.recurring.find(r=>r.id===id);if(!rule)return;rule.active=!rule.active;if(await commit(next))toast(rule.active?'Đã tiếp tục theo dõi khoản định kỳ.':'Đã tạm dừng khoản định kỳ.');},
    'wallet-transactions':()=>{resetFilters();ui.accountId=id;ui.allMonths=true;location.hash='transactions';},
    'page-prev':()=>{ui.page=Math.max(1,ui.page-1);render();},'page-next':()=>{ui.page++;render();},
    'reset-filters':()=>{resetFilters();ui.open.filters=true;render();},
    'close-modal':closeModal,'confirm-action':()=>modalAction?.(),'backup':backup,
    'share-backup':shareBackup,
    'choose-backup-file':()=>{if(canWriteBackupFile())backupTask(backups.chooseFile(state),'Đã liên kết file sao lưu. App sẽ cập nhật file sau mỗi lần lưu.');},
    'resume-backup-file':()=>{if(canWriteBackupFile())backupTask(backups.resumeFilePermission(state),'Đã cập nhật file sao lưu.');},
    'disconnect-backup-file':()=>backupTask(backups.disconnectFile(),'Đã ngừng liên kết. File đã lưu vẫn nằm ở nơi bạn chọn.'),
    'backup-history':()=>showBackupHistory().catch(error=>toast(error.message,true)),
    'download-snapshot':()=>useSnapshot(id),
    'restore-snapshot':()=>useSnapshot(id,true),
    'persist-storage':()=>backups.requestPersistence().then(()=>toast(backups.getStatus().persistence==='granted'?'Trình duyệt đã ưu tiên giữ dữ liệu trên thiết bị.':'Trình duyệt chưa cấp ưu tiên. Hãy giữ thêm file sao lưu riêng.')).catch(error=>toast(error.message,true)),
    'continue-empty':()=>confirmModal('Dùng sổ trống?', '<p>Lịch sử cũ vẫn được giữ trong giới hạn 30 bản. Những thay đổi mới sẽ tạo lịch sử mới và có thể thay nội dung file sao lưu đang liên kết.</p>',()=>{backupNeedsRecovery=false;closeModal(true);render();toast('Bạn có thể bắt đầu ghi vào sổ trống.');},'Dùng sổ trống'),
    'backup-visible':()=>{download(JSON.stringify(state,null,2),`money-management-visible-book-${localDate()}.json`,'application/json;charset=utf-8');toast(`Đã tạo JSON của sổ đang hiển thị (${state.transactions.length} giao dịch), không bao gồm dữ liệu gốc bị lỗi.`);},
    'discard-profile-draft':()=>{profileDraft=null;render();},
    'import':()=>$('#import-file')?.click(),
    'restore-recovery':restoreRecovery,
    'download-recovery':()=>{const recovery=ledger.getRecovery();if(recovery)download(JSON.stringify(recovery.state,null,2),`money-management-previous-${localDate()}.json`,'application/json;charset=utf-8');else toast('Không có bản phục hồi hợp lệ.',true);},
    'recover-raw':()=>download(corruptRaw||'',`money-management-recovery-${localDate()}.json`,'application/json;charset=utf-8'),
    'start-fresh':()=>freshBook(false),'load-demo':()=>freshBook(true),
    'export-excel':()=>exportWorkbook(false),'export-month':()=>exportWorkbook(true),
    'transaction-kind':()=>{
      const type=button.dataset.type,form=$('#transaction-form');
      if (type==='transfer'&&state.accounts.length<2) return;
      const draft=Object.fromEntries(new FormData(form));
      form.elements.type.value=type;
      form.querySelectorAll('[data-action="transaction-kind"]').forEach(b=>{b.classList.toggle('active',b.dataset.type===type);b.setAttribute('aria-pressed',String(b.dataset.type===type));});
      $('#transaction-routing').innerHTML=transactionRouting(type,draft);
      $('#transfer-note').hidden=type!=='transfer';
      formDirty=true;
    }
  };
  actions[action]?.();
}

document.addEventListener('click',handleAction);
document.addEventListener('click',event=>{
  if(ui.menu&&event.target.closest('.sidebar a[href^="#"]'))setMenu(false);
  if(event.target.closest('.skip-link')) {
    event.preventDefault();
    const main=$('#main-content'); main?.setAttribute('tabindex','-1'); main?.focus(); main?.scrollIntoView({block:'start'});
  }
});
document.addEventListener('input',event=>{
  if(event.target.closest('.modal form')) formDirty=true;
  if(event.target.id==='profile-name') profileDraft=event.target.value;
  if(event.target.id==='quick-input'){ui.quickText=event.target.value;if(!ui.quickText.trim())ui.quickEdits={};refreshQuick();}
  if(event.target.matches('[data-money-input]')&&!event.isComposing)validateMoneyInput(event.target);
  if(event.target.id==='transaction-search'&&!event.isComposing){ui.query=event.target.value;ui.page=1;preserveRender();}
});
document.addEventListener('compositionend',event=>{
  if(event.target.matches('[data-money-input]'))validateMoneyInput(event.target);
  if(event.target.id==='transaction-search'){ui.query=event.target.value;ui.page=1;preserveRender();}
});
document.addEventListener('focusout',event=>{
  if(event.target.matches('[data-money-input]')&&validateMoneyInput(event.target))event.target.value=formatVndInput(event.target.value);
});
document.addEventListener('change',event=>{
  const el=event.target;
  if(el.closest('.modal form')) formDirty=true;
  if(el.id==='profile-name') profileDraft=el.value;
  if(el.id==='theme-preference') {const result=setThemePreference(el.value);if(!result.persisted)toast('Đã đổi giao diện cho phiên này. Trình duyệt chưa cho lưu lựa chọn.',true);}
  else if(el.id==='auto-download-backup') {const enabled=el.checked;backupTask(backups.setDownloadMode(enabled),enabled?'Đã bật yêu cầu tải JSON sau mỗi lần lưu. Hãy cho phép tải nhiều file nếu trình duyệt hỏi.':'Đã tắt tải tự động. Lịch sử trên thiết bị vẫn được tạo.');}
  else if(el.id==='selected-month') {if(el.validity.valid&&/^\d{4}-\d{2}$/.test(el.value)){ui.month=el.value;ui.page=1;ui.day=0;render();}}
  else if(el.dataset.quick){(ui.quickEdits[el.dataset.index]||={})[el.dataset.quick]=el.value;const id=el.id;refreshQuick();document.getElementById(id)?.focus();}
  else if(el.dataset.filter){ui[el.dataset.filter]=el.value;ui.page=1;render();}
  else if(el.id==='filter-period') {ui.customRange=el.value==='range';ui.allMonths=el.value==='all';if(ui.customRange){ui.startDate=ui.startDate||`${ui.month}-01`;ui.endDate=ui.endDate||`${ui.month}-${String(daysInMonth(ui.month)).padStart(2,'0')}`;}ui.page=1;render();}
  else if(el.id==='filter-start-date'||el.id==='filter-end-date') {const start=el.id==='filter-start-date'?el.value:ui.startDate,end=el.id==='filter-end-date'?el.value:ui.endDate;if(!isValidDate(start)||!isValidDate(end)||start>end){toast('Ngày bắt đầu phải hợp lệ và không sau ngày kết thúc.',true);render();return;}ui.startDate=start;ui.endDate=end;ui.page=1;render();}
  else if(el.id==='field-type'&&$('#recurring-form')) {const form=$('#recurring-form');$('#recurring-routing').innerHTML=transactionRouting(el.value,Object.fromEntries(new FormData(form)));}
  else if(el.id==='field-accountId' && $('#transaction-form')?.elements.type.value==='transfer'){const form=$('#transaction-form');$('#transaction-routing').innerHTML=transactionRouting('transfer',Object.fromEntries(new FormData(form)));}
  else if(el.id==='import-file'){const file=el.files?.[0];el.value='';readImport(file);}
});
document.addEventListener('submit',async event=>{
  const form=event.target;
  if(form.id==='quick-form'){event.preventDefault();await submitQuick();return;}
  if(form.id==='check-form') {
    event.preventDefault();form.querySelectorAll('[data-money-input]').forEach(validateMoneyInput);if(!form.reportValidity())return;
    const wallet=account(form.dataset.id);if(!wallet){closeModal(true);return;}
    const actual=parseVndAmount(form.elements.actual.value,{min:-1000000000000,max:1000000000000}),gap=actual-accountBalance(state,wallet.id);
    if(!gap){closeModal(true);toast('Khớp từng đồng. Sổ không cần sửa.');return;}
    const next=clone();next.transactions.push({id:uid(),type:gap>0?'income':'expense',amount:Math.abs(gap),date:localDate(),categoryId:gap>0?'other-income':'other-expense',accountId:wallet.id,note:`Đếm lại ${wallet.name}`,createdAt:new Date().toISOString()});
    try{validateState(next);if(await commit(next,{reason:'Đếm lại tiền'})){closeModal(true);toast(`Lệch ${formatMoney(Math.abs(gap))}. Sổ đã ghi một khoản ${gap>0?'thu':'chi'} để khớp lại.`);}}catch(error){$('#modal-error').textContent=error.message;}
    return;
  }
  if(!['transaction-form','budget-form','goal-form','wallet-form','contribute-form','profile-form','category-form','recurring-form','recurring-post-form'].includes(form.id))return;
  event.preventDefault();form.querySelectorAll('[data-money-input]').forEach(validateMoneyInput);if(!form.reportValidity())return;
  const data=Object.fromEntries(new FormData(form)),id=form.dataset.id;let next=clone(),message='Đã lưu thay đổi.';
  const readAmount=name=>parseVndAmount(data[name],{min:Number(form.elements[name].dataset.min),max:Number(form.elements[name].dataset.max)});
  try {
    const editCollection={'transaction-form':'transactions','budget-form':'budgets','goal-form':'goals','wallet-form':'accounts','category-form':'customCategories','recurring-form':'recurring'}[form.id];
    if(id&&editCollection&&!next[editCollection].some(record=>record.id===id)) throw new Error('Mục này đã bị xóa ở tab khác. Hãy đóng biểu mẫu và tải lại danh sách.');
    if(form.id==='profile-form') {next.profile.name=data.name.trim();}
    if(form.id==='category-form') {
      const record={id:id||uid(),name:data.name.trim(),type:data.type,icon:data.icon,color:data.color};
      if(id)next.customCategories=next.customCategories.map(c=>c.id===id?record:c);else next.customCategories.push(record);
      message=id?'Đã cập nhật danh mục.':'Đã thêm danh mục mới.';
    }
    if(form.id==='recurring-form') {
      const previous=next.recurring.find(r=>r.id===id);
      const preserveAnchor=previous&&previous.nextDate===data.nextDate&&previous.frequency===data.frequency;
      const record={id:id||uid(),type:data.type,amount:readAmount('amount'),categoryId:data.categoryId,accountId:data.accountId,note:data.note.trim(),frequency:data.frequency,nextDate:data.nextDate,anchorDay:preserveAnchor?previous.anchorDay:Number(data.nextDate.slice(8)),anchorMonth:preserveAnchor?previous.anchorMonth:Number(data.nextDate.slice(5,7)),active:data.active==='on'};
      if(id)next.recurring=next.recurring.map(r=>r.id===id?record:r);else next.recurring.push(record);
      message=id?'Đã cập nhật khoản định kỳ.':'Đã thêm. Sổ chỉ ghi khi bạn bấm Ghi vào sổ.';
    }
    if(form.id==='recurring-post-form') {
      next=createRecurringTransaction(state,id,form.dataset.expectedDate,{date:data.date,amount:readAmount('amount'),categoryId:data.categoryId,accountId:data.accountId,note:data.note.trim()});
      message='Đã ghi giao dịch và chuyển lịch sang kỳ tiếp theo.';
    }
    if(form.id==='transaction-form') {
      const record={id:id||uid(),type:data.type,amount:readAmount('amount'),date:data.date,categoryId:data.categoryId,accountId:data.accountId,note:data.note.trim(),createdAt:state.transactions.find(t=>t.id===id)?.createdAt||new Date().toISOString()};
      if(data.type==='transfer') record.transferToAccountId=data.transferToAccountId;
      if(id) next.transactions=next.transactions.map(t=>t.id===id?record:t);else next.transactions.push(record);
      message=id?'Đã sửa khoản này.':'Đã ghi vào sổ.';
    }
    if(form.id==='budget-form') {
      if(next.budgets.some(b=>b.month===data.month&&b.categoryId===data.categoryId&&b.id!==id))throw new Error('Danh mục này đã có ngân sách trong tháng. Hãy sửa ngân sách hiện có.');
      const record={id:id||uid(),month:data.month,categoryId:data.categoryId,amount:readAmount('amount')};
      if(id)next.budgets=next.budgets.map(b=>b.id===id?record:b);else next.budgets.push(record);
      message=id?'Đã sửa mức.':'Đã đặt mức mới.';
    }
    if(form.id==='goal-form') {
      const record={id:id||uid(),name:data.name.trim(),target:readAmount('target'),saved:readAmount('saved'),deadline:data.deadline,icon:data.icon,color:data.color};
      if(id)next.goals=next.goals.map(g=>g.id===id?record:g);else next.goals.push(record);
      message=id?'Đã sửa.':'Đã thêm. Đóng dấu đầu tiên khi bạn cất được khoản nào.';
    }
    if(form.id==='wallet-form') {
      const record={id:id||uid(),name:data.name.trim(),initialBalance:readAmount('initialBalance'),icon:data.icon,color:data.color};
      if(id)next.accounts=next.accounts.map(a=>a.id===id?record:a);else next.accounts.push(record);
      message=id?'Đã cập nhật ví.':'Đã thêm ví mới.';
    }
    if(form.id==='contribute-form') {
      const goal=next.goals.find(g=>g.id===id);if(!goal)throw new Error('Mục tiêu không còn tồn tại.');
      const amount=readAmount('amount');if(!Number.isSafeInteger(amount)||amount<=0)throw new Error('Hãy nhập số tiền nguyên lớn hơn 0.');
      goal.saved+=amount;ui.stamped=goal.id;setTimeout(()=>{ui.stamped='';},1200);message=goal.saved>=goal.target?`Đủ rồi! ${goal.name} đã đóng kín dấu.`:`Đã đóng dấu thêm ${formatMoney(amount)}.`;
    }
    validateState(next);
    if(await commit(next,{reason:message})) { if(form.id==='profile-form')profileDraft=null;else closeModal(true); if(form.id==='transaction-form'||form.id==='recurring-post-form'){ui.month=data.date.slice(0,7);ui.page=1;} if(form.id==='budget-form')ui.month=data.month;render();toast(message); }
  } catch(error) {const errorEl=$('#modal-error');if(errorEl){errorEl.textContent=error.message;errorEl.scrollIntoView({block:'nearest'});}else toast(error.message,true);}
});
document.addEventListener('keydown',event=>{
  if(!$('.modal')){
    if(event.key==='Escape'&&ui.menu){setMenu(false);event.preventDefault();}
    if(event.key==='Tab'&&ui.menu&&mobileNavigation.matches){
      const focusable=[...$('.sidebar').querySelectorAll('button:not([disabled]),a[href]')].filter(el=>el.offsetParent!==null);
      const first=focusable[0],last=focusable.at(-1);
      if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
      else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
    }
    return;
  }
  if(event.key==='Escape'){closeModal();event.preventDefault();}
  if(event.key==='Tab') {
    const focusable=[...$('.modal').querySelectorAll('button:not([disabled]),input:not([type="hidden"]):not([disabled]),select:not([disabled]),textarea,a[href],[tabindex="0"]')].filter(el=>el.offsetParent!==null);
    const first=focusable[0],last=focusable.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  }
});
window.addEventListener('hashchange',()=>{ui.menu=false;ui.page=1;ui.day=0;render();window.scrollTo({top:0,behavior:'instant'});if(ui.route==='settings'&&backupsReady)void startSync(true);});
window.addEventListener('storage',async event=>{
  if (event.key===ACTIVE_BOOK && !books.isCurrent()) { location.reload(); return; }
  if(event.key!==books.key(vault.enabled?VAULT_KEY:KEY) && event.key!==null)return;
  if($('.modal')) {pendingStorageRefresh=true;toast('Sổ vừa thay đổi ở tab khác. App sẽ cập nhật khi đóng hộp thoại và kiểm tra xung đột trước khi lưu.',true);return;}
  try { await applyStorageRefresh(true); } catch(error) {storageIssue=error.message;render();toast(error.message,true);}
});
mobileNavigation.addEventListener('change',()=>{
  if(!mobileNavigation.matches)ui.menu=false;
  const sidebar=$('.sidebar'); if(sidebar){sidebar.inert=mobileNavigation.matches&&!ui.menu;sidebar.classList.toggle('open',ui.menu);}
  const main=$('#main-content'); if(main)main.inert=mobileNavigation.matches&&ui.menu;
  if(!ui.menu)$('.mobile-overlay')?.remove();
  document.body.style.overflow=$('.modal')||(ui.menu&&mobileNavigation.matches)?'hidden':'';
});
window.addEventListener('beforeunload',event=>{if(!updateInProgress&&(savingLedger||formDirty||(profileDraft!==null&&profileDraft!==state.profile.name)||(backups.getStatus().mode==='file'&&backups.getStatus().pendingWrites))){event.preventDefault();event.returnValue='';}});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden')backups.flush().catch(()=>{});});
window.addEventListener('pagehide',()=>{backups.flush().catch(()=>{});});
window.addEventListener('offline',()=>{ if(firebaseSync?.status().signedIn) void firebaseSync.check(); });
window.addEventListener('online',()=>{ if(cloud?.connection)void cloud.check(); if(firebaseSync?.status().configured){if(firebaseSync.status().signedIn)void firebaseSync.resume();else void startSync();} });
window.setInterval(()=>{
  const f = firebaseSync?.status();
  if (document.visibilityState==='visible' && navigator.onLine && f?.signedIn &&
      (f.status==='offline' || (f.status==='error' && f.dirty))) void firebaseSync.check();
}, 30000);
window.setInterval(()=>{ if(document.visibilityState==='visible'&&navigator.onLine&&cloud?.connection)void cloud.check(); },180000);
document.addEventListener('visibilitychange',()=>{ if(document.visibilityState==='visible'&&navigator.onLine&&firebaseSync?.status().signedIn)void firebaseSync.check(); });
window.addEventListener('money-management:themechange',()=>{
  const selector=$('#theme-preference');if(selector)selector.value=getThemePreference();
  const toggle=$('.theme-toggle');if(toggle){const label=getResolvedTheme()==='dark'?'Bật chế độ sáng':'Bật chế độ tối';toggle.setAttribute('aria-label',label);toggle.setAttribute('title',label);toggle.innerHTML=icon(getResolvedTheme()==='dark'?'sun':'moon');}
});
// Lướt ngón tay hay chuột trên biểu đồ để đọc từng ngày; phím mũi tên cũng được.
const dayAt=event=>{const chart=event.target.closest?.('#day-chart');if(!chart)return 0;const box=chart.getBoundingClientRect(),count=chart.children.length;return Math.min(count,Math.max(1,Math.ceil((event.clientX-box.left)/box.width*count)));};
document.addEventListener('pointermove',event=>{const day=dayAt(event);if(day&&day!==ui.day)pickDay(day);},{passive:true});
document.addEventListener('keydown',event=>{
  if(!event.target.closest?.('.day-col'))return;
  const now=Number(event.target.dataset.day),count=$('#day-chart').children.length;
  const day={ArrowLeft:now-1,ArrowRight:now+1,Home:1,End:count}[event.key];
  if(day===undefined)return;event.preventDefault();pickDay(Math.min(count,Math.max(1,day)),true);
});
document.addEventListener('toggle',event=>{const key=event.target.dataset?.keep;if(key)ui.open[key]=event.target.open;},true);
render();
backups.init().then(async()=>{
  backupNeedsRecovery=primaryMissingAtBoot&&!storageIssue&&backups.getStatus().snapshotCount>0;
  backupsReady=true;refreshBackupStatus();
  // Opening a blank or damaged primary must never overwrite the last good file.
  if(!primaryMissingAtBoot&&!storageIssue&&!backupNeedsRecovery)await backups.syncFile(state);
  if(cloud?.connection && navigator.onLine!==false)void cloud.check();
}).catch(()=>{
  backupsReady=true;backupNotice='Sổ có thể tiếp tục lưu trên trình duyệt. Chưa mở được sao lưu tự động; hãy tải một bản JSON trong Cài đặt.';refreshBackupStatus();
}).finally(()=>{
  void startSync();
});
initPwa({beforeUpdate:async()=>{
  if (savingLedger || cloudBusy) {
    toast('Đang lưu hoặc đồng bộ dữ liệu. Hãy cập nhật ứng dụng sau khi thao tác hoàn tất.', true);
    return false;
  }
  await backups.flush();
  await firebaseSync.flush();
  await cloud.flush();
  if (savingLedger || cloudBusy) return false;
  if((formDirty||(profileDraft!==null&&profileDraft!==state.profile.name))&&!window.confirm('Cập nhật sẽ tải lại app. Bỏ các thay đổi chưa lưu và cập nhật?'))return false;
  updateInProgress=true;
  $('#app').inert=true;$('#modal-root').inert=true;
  return true;
}});
window.addEventListener('money-management:pwa-change',event=>{
  if(!event.detail?.updating){updateInProgress=false;$('#app').inert=Boolean($('.modal'));$('#modal-root').inert=false;}
  const panel=$('#pwa-settings');if(panel)panel.outerHTML=renderPwaSettings();
});
