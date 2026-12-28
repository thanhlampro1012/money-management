/** Pure financial calculations and the versioned, portable backup format. */
export const CATEGORIES = Object.freeze([
  { id: 'food', name: 'Ăn uống', type: 'expense', icon: 'utensils', color: '#368073' },
  { id: 'housing', name: 'Nhà ở', type: 'expense', icon: 'home', color: '#5c7392' },
  { id: 'shopping', name: 'Mua sắm', type: 'expense', icon: 'shopping', color: '#ad8250' },
  { id: 'transport', name: 'Di chuyển', type: 'expense', icon: 'car', color: '#648a9a' },
  { id: 'coffee', name: 'Cà phê', type: 'expense', icon: 'coffee', color: '#90755f' },
  { id: 'health', name: 'Sức khỏe', type: 'expense', icon: 'heart', color: '#a06c80' },
  { id: 'education', name: 'Học tập', type: 'expense', icon: 'book', color: '#7e7195' },
  { id: 'entertainment', name: 'Giải trí', type: 'expense', icon: 'play', color: '#9b8d4b' },
  { id: 'gifts', name: 'Quà tặng', type: 'expense', icon: 'gift', color: '#a76868' },
  { id: 'other-expense', name: 'Chi tiêu khác', type: 'expense', icon: 'more', color: '#778390' },
  { id: 'salary', name: 'Lương', type: 'income', icon: 'briefcase', color: '#13705c' },
  { id: 'freelance', name: 'Làm thêm', type: 'income', icon: 'laptop', color: '#4c817a' },
  { id: 'investment', name: 'Đầu tư', type: 'income', icon: 'trending-up', color: '#657c9a' },
  { id: 'other-income', name: 'Thu nhập khác', type: 'income', icon: 'coins', color: '#738a61' },
  { id: 'transfer', name: 'Chuyển giữa ví', type: 'transfer', icon: 'exchange', color: '#64748b' },
].map(Object.freeze));

const CATEGORY_MAP = new Map(CATEGORIES.map(category => [category.id, category]));
const MAX_AMOUNT = 1_000_000_000_000;
const MAX_SAFE = Number.MAX_SAFE_INTEGER;
const MAX_TIMESTAMP = Date.parse('9999-12-31T23:59:59.999Z');
const ID_PATTERN = /^[A-Za-z0-9_-]{1,80}$/;
const moneyFormatter = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 });
const compactFormatter = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

/** Built-in category identities remain stable across backup schema upgrades. */
export function getCategories(state) {
  return [...CATEGORIES, ...(Array.isArray(state?.customCategories) ? state.customCategories.map(item => ({ ...item })) : [])];
}

function fail(message) { throw new Error(message); }
function validMonth(month) {
  return typeof month === 'string' && /^(?:19\d{2}|[2-9]\d{3})-(?:0[1-9]|1[0-2])$/.test(month);
}

/** A local calendar date, with no UTC conversion that could shift the day. */
export function localDate(date = new Date()) {
  if (!(date instanceof Date) || Number.isNaN(date.getTime())) fail('Ngày không hợp lệ.');
  return `${date.getFullYear().toString().padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function monthKey(date = localDate()) {
  const value = date instanceof Date ? localDate(date) : date;
  if (validMonth(value)) return value;
  if (!isValidDate(value)) fail('Ngày không hợp lệ.');
  return value.slice(0, 7);
}

export function shiftMonth(month, offset) {
  if (!validMonth(month) || !Number.isInteger(offset) || Math.abs(offset) > 120_000) fail('Tháng không hợp lệ.');
  const [year, number] = month.split('-').map(Number);
  const index = year * 12 + number - 1 + offset;
  const result = `${String(Math.floor(index / 12)).padStart(4, '0')}-${String(((index % 12) + 12) % 12 + 1).padStart(2, '0')}`;
  if (!validMonth(result)) fail('Tháng nằm ngoài khoảng năm 1900–9999.');
  return result;
}

export function daysInMonth(month) {
  if (!validMonth(month)) fail('Tháng không hợp lệ.');
  const [year, number] = month.split('-').map(Number);
  return new Date(Date.UTC(year, number, 0)).getUTCDate();
}

export function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || !validMonth(value.slice(0, 7))) return false;
  const day = Number(value.slice(8));
  return day >= 1 && day <= daysInMonth(value.slice(0, 7));
}

export function formatMoney(amount) {
  return moneyFormatter.format(Number.isFinite(amount) ? amount : 0);
}

export function formatCompact(amount) {
  if (!Number.isFinite(amount)) return '0';
  const absolute = Math.abs(amount);
  if (absolute >= 1e9) return `${compactFormatter.format(amount / 1e9)} tỷ`;
  if (absolute >= 1e6) return `${compactFormatter.format(amount / 1e6)} tr`;
  if (absolute >= 1e3) return `${compactFormatter.format(amount / 1e3)} k`;
  return compactFormatter.format(amount);
}

export function uid() {
  if (globalThis.crypto?.randomUUID) return `id-${globalThis.crypto.randomUUID()}`;
  if (globalThis.crypto?.getRandomValues) {
    const words = new Uint32Array(4);
    globalThis.crypto.getRandomValues(words);
    return `id-${Array.from(words, word => word.toString(16).padStart(8, '0')).join('')}`;
  }
  // IDs identify local records only; they are never used as access tokens.
  return `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

export function createEmptyState(today = localDate()) {
  if (!isValidDate(today)) fail('Ngày không hợp lệ.');
  return {
    version: 3,
    profile: { name: 'Bạn', currency: 'VND' },
    demo: false,
    accounts: [{ id: 'cash', name: 'Tiền mặt', initialBalance: 0, color: '#13705c', icon: 'wallet' }],
    transactions: [], budgets: [], goals: [], customCategories: [], recurring: [], debts: [],
  };
}

export function createDemoState(today = localDate()) {
  if (!isValidDate(today)) fail('Ngày không hợp lệ.');
  const current = monthKey(today);
  const previous = current === '1900-01' ? null : shiftMonth(current, -1);
  const elapsed = Number(today.slice(8));
  const date = (month, day) => `${month}-${String(Math.min(day, daysInMonth(month))).padStart(2, '0')}`;
  const currentDay = day => Math.max(1, Math.min(elapsed, Math.round(day * elapsed / 28)));
  const futureMonth = offset => {
    const [year, month] = current.split('-').map(Number);
    return shiftMonth(current, Math.min(offset, (9999 - year) * 12 + 12 - month));
  };
  const state = createEmptyState(today);
  state.demo = true;
  state.accounts = [
    { id: 'bank', name: 'Tài khoản ngân hàng', initialBalance: 5_400_000, color: '#13705c', icon: 'bank' },
    { id: 'cash', name: 'Tiền mặt', initialBalance: 3_800_000, color: '#ad8250', icon: 'wallet' },
    { id: 'ewallet', name: 'Ví điện tử', initialBalance: 1_800_000, color: '#7e7195', icon: 'smartphone' },
  ];
  const samples = [
    [1, 'income', 25_000_000, 'salary', 'bank', 'Lương tháng này'],
    [2, 'expense', 5_000_000, 'housing', 'bank', 'Tiền thuê nhà'],
    [3, 'expense', 680_000, 'housing', 'bank', 'Điện và nước'],
    [3, 'expense', 420_000, 'food', 'bank', 'Đi chợ đầu tuần'],
    [4, 'expense', 85_000, 'food', 'cash', 'Bữa trưa văn phòng'],
    [5, 'expense', 45_000, 'coffee', 'ewallet', 'Cà phê sáng'],
    [6, 'expense', 150_000, 'transport', 'cash', 'Đổ xăng'],
    [7, 'expense', 850_000, 'shopping', 'bank', 'Một đôi giày mới'],
    [8, 'expense', 72_000, 'food', 'cash', 'Bữa trưa cùng đồng nghiệp'],
    [9, 'expense', 49_000, 'coffee', 'ewallet', 'Cà phê cuối tuần'],
    [10, 'expense', 320_000, 'education', 'bank', 'Mua sách'],
    [11, 'expense', 129_000, 'entertainment', 'ewallet', 'Gói nghe nhạc'],
    [12, 'expense', 380_000, 'food', 'bank', 'Thực phẩm trong tuần'],
    [13, 'expense', 65_000, 'food', 'cash', 'Bữa sáng và bữa trưa'],
    [14, 'expense', 45_000, 'coffee', 'ewallet', 'Cà phê sáng'],
    [15, 'income', 3_500_000, 'freelance', 'bank', 'Dự án thiết kế nhỏ'],
    [16, 'expense', 490_000, 'shopping', 'bank', 'Đồ dùng cá nhân'],
    [17, 'expense', 420_000, 'health', 'bank', 'Khám sức khỏe'],
    [18, 'expense', 220_000, 'housing', 'bank', 'Internet hàng tháng'],
    [19, 'expense', 150_000, 'transport', 'cash', 'Đổ xăng'],
    [20, 'expense', 450_000, 'food', 'bank', 'Mua thực phẩm'],
    [21, 'expense', 55_000, 'coffee', 'ewallet', 'Một buổi cà phê'],
    [22, 'expense', 500_000, 'gifts', 'bank', 'Quà sinh nhật'],
    [23, 'expense', 180_000, 'entertainment', 'ewallet', 'Xem phim cuối tuần'],
    [24, 'expense', 86_000, 'food', 'cash', 'Bữa trưa'],
    [24, 'income', 350_000, 'other-income', 'bank', 'Bán sách đã đọc'],
    [25, 'expense', 45_000, 'coffee', 'ewallet', 'Cà phê sáng'],
    [26, 'expense', 245_000, 'food', 'bank', 'Ăn tối cùng bạn'],
    [27, 'expense', 62_000, 'transport', 'ewallet', 'Đặt xe về nhà'],
    [28, 'expense', 125_000, 'food', 'cash', 'Bữa trưa cuối tuần'],
  ];
  samples.forEach(([day, type, amount, categoryId, accountId, note], index) => {
    const transactionDate = date(current, currentDay(day));
    state.transactions.push({ id: `demo-current-${index + 1}`, type, amount, date: transactionDate, categoryId, accountId, note, createdAt: `${transactionDate}T${String(8 + index % 12).padStart(2, '0')}:00:00.000Z` });
  });
  const transferDate = date(current, currentDay(16));
  state.transactions.push({ id: 'demo-transfer-ewallet', type: 'transfer', amount: 800_000, date: transferDate, categoryId: 'transfer', accountId: 'bank', transferToAccountId: 'ewallet', note: 'Nạp tiền vào ví điện tử', createdAt: `${transferDate}T07:00:00.000Z` });
  const older = [
    [1, 'income', 24_000_000, 'salary', 'bank', 'Lương tháng trước'],
    [2, 'expense', 5_000_000, 'housing', 'bank', 'Tiền thuê nhà'],
    [5, 'expense', 2_400_000, 'food', 'bank', 'Ăn uống tháng trước'],
    [8, 'expense', 1_800_000, 'shopping', 'bank', 'Mua sắm tháng trước'],
    [12, 'income', 2_000_000, 'freelance', 'bank', 'Dự án làm thêm'],
    [16, 'expense', 920_000, 'housing', 'bank', 'Điện, nước và internet'],
    [20, 'expense', 600_000, 'transport', 'bank', 'Di chuyển tháng trước'],
    [22, 'expense', 1_500_000, 'education', 'bank', 'Khóa học trực tuyến'],
    [24, 'expense', 750_000, 'health', 'bank', 'Chăm sóc sức khỏe'],
    [25, 'expense', 550_000, 'entertainment', 'bank', 'Giải trí tháng trước'],
    [27, 'expense', 400_000, 'coffee', 'bank', 'Cà phê tháng trước'],
    [28, 'expense', 500_000, 'gifts', 'bank', 'Quà tặng gia đình'],
  ];
  if (previous) older.forEach(([day, type, amount, categoryId, accountId, note], index) => {
    const transactionDate = date(previous, day);
    state.transactions.push({ id: `demo-previous-${index + 1}`, type, amount, date: transactionDate, categoryId, accountId, note, createdAt: `${transactionDate}T08:00:00.000Z` });
  });
  state.budgets = [
    ['food', 3_000_000], ['housing', 6_000_000], ['shopping', 2_000_000],
    ['transport', 1_000_000], ['coffee', 500_000], ['entertainment', 700_000], ['health', 1_000_000],
  ].map(([categoryId, amount]) => ({ id: `demo-budget-${categoryId}`, month: current, categoryId, amount }));
  state.goals = [
    { id: 'demo-goal-travel', name: 'Chuyến đi Đà Lạt', target: 20_000_000, saved: 8_500_000, deadline: date(futureMonth(3), 15), icon: 'plane', color: '#13705c' },
    { id: 'demo-goal-emergency', name: 'Quỹ dự phòng', target: 60_000_000, saved: 21_000_000, deadline: date(futureMonth(9), 28), icon: 'shield', color: '#7e7195' },
    { id: 'demo-goal-laptop', name: 'Laptop mới', target: 30_000_000, saved: 12_000_000, deadline: date(futureMonth(5), 20), icon: 'laptop', color: '#ad8250' },
  ];
  return validateState(state);
}

function object(value, label, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value))) fail(`${label} không đúng định dạng.`);
  if (Object.keys(value).some(key => !keys.includes(key))) fail(`${label} có trường dữ liệu không được hỗ trợ.`);
  return value;
}
function string(value, label, max, allowEmpty = false) {
  if (typeof value !== 'string' || value.length > max || (!allowEmpty && !value.trim()) || /\u0000/.test(value)) fail(`${label} không hợp lệ (tối đa ${max} ký tự).`);
  return allowEmpty ? value : value.trim();
}
function identifier(value, label) {
  if (typeof value !== 'string' || !ID_PATTERN.test(value)) fail(`${label} không hợp lệ.`);
  return value;
}
function amount(value, label, minimum = 0) {
  if (!Number.isSafeInteger(value) || value < minimum || value > MAX_AMOUNT) fail(`${label} phải là số nguyên từ ${minimum.toLocaleString('vi-VN')} đến ${MAX_AMOUNT.toLocaleString('vi-VN')} đồng.`);
  return value;
}
function color(value) {
  if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) fail('Màu sắc không hợp lệ.');
  return value.toLowerCase();
}
function icon(value) {
  if (typeof value !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(value)) fail('Biểu tượng không hợp lệ.');
  return value;
}
function collection(value, label, maximum, minimum = 0) {
  if (!Array.isArray(value) || value.length < minimum || value.length > maximum) fail(`${label} phải có từ ${minimum} đến ${maximum.toLocaleString('vi-VN')} mục.`);
  return value;
}
function uniqueIds(items, label) {
  const ids = new Set();
  for (const item of items) {
    if (ids.has(item.id)) fail(`${label} có mã định danh bị trùng.`);
    ids.add(item.id);
  }
  return ids;
}
function timestamp(value) {
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value) || value < 0 || value > MAX_TIMESTAMP) fail('Thời điểm tạo giao dịch không hợp lệ.');
  } else if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:\.\d{1,3})?(?:Z|[+-](?:[01]\d|2[0-3]):[0-5]\d)$/.test(value) || !isValidDate(value.slice(0, 10))) {
    fail('Thời điểm tạo giao dịch không hợp lệ.');
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) fail('Thời điểm tạo giao dịch không hợp lệ.');
  const normalized = date.toISOString();
  if (!isValidDate(normalized.slice(0, 10))) fail('Thời điểm tạo giao dịch nằm ngoài khoảng năm 1900–9999.');
  return normalized;
}
function safeAdd(left, right) {
  const result = left + right;
  if (!Number.isSafeInteger(result) || Math.abs(result) > MAX_SAFE) fail('Tổng số tiền quá lớn để tính chính xác.');
  return result;
}

/** Validate an untrusted backup and migrate original v1/v2 data to v3. */
export function validateState(input) {
  object(input, 'Bản sao lưu', ['version', 'profile', 'demo', 'accounts', 'transactions', 'budgets', 'goals', 'customCategories', 'recurring', 'debts']);
  if (![1, 2, 3].includes(input.version)) fail('Phiên bản sao lưu chưa được hỗ trợ.');
  object(input.profile, 'Hồ sơ', ['name', 'currency']);
  if (input.profile.currency !== 'VND') fail('Bản sao lưu phải sử dụng đơn vị VND.');
  if (typeof input.demo !== 'boolean') fail('Trạng thái dữ liệu minh họa không hợp lệ.');
  const profile = { name: string(input.profile.name, 'Tên hiển thị', 60), currency: 'VND' };
  const rawCategories = Object.hasOwn(input, 'customCategories') ? input.customCategories : [];
  const rawRecurring = Object.hasOwn(input, 'recurring') ? input.recurring : [];
  const rawDebts = Object.hasOwn(input, 'debts') ? input.debts : [];
  collection(rawCategories, 'Danh mục tùy chỉnh', 200);
  collection(rawRecurring, 'Danh sách định kỳ', 500);
  collection(rawDebts, 'Sổ vay và cho vay', 500);
  if (input.version < 3 && (rawCategories.length || rawRecurring.length || rawDebts.length)) fail('Danh mục tùy chỉnh, lịch định kỳ và sổ vay yêu cầu bản sao phiên bản 3.');
  const categoryNames = new Set(CATEGORIES.map(item => `${item.type}:${normalizeSearch(item.name).trim().replace(/\s+/g, ' ')}`));
  const customCategories = rawCategories.map(item => {
    object(item, 'Danh mục tùy chỉnh', ['id', 'name', 'type', 'icon', 'color']);
    const id = identifier(item.id, 'Mã danh mục');
    if (CATEGORY_MAP.has(id) || id === 'all') fail('Mã danh mục trùng với danh mục có sẵn hoặc mã dành riêng.');
    if (!['income', 'expense'].includes(item.type)) fail('Danh mục tùy chỉnh chỉ dành cho thu nhập hoặc chi tiêu.');
    const name = string(item.name, 'Tên danh mục', 60);
    const nameKey = `${item.type}:${normalizeSearch(name).trim().replace(/\s+/g, ' ')}`;
    if (categoryNames.has(nameKey)) fail('Tên danh mục đã tồn tại trong cùng loại thu hoặc chi.');
    categoryNames.add(nameKey);
    return { id, name, type: item.type, icon: icon(item.icon), color: color(item.color) };
  });
  uniqueIds(customCategories, 'Danh mục tùy chỉnh');
  const categoryMap = new Map([...CATEGORIES, ...customCategories].map(item => [item.id, item]));
  const accounts = collection(input.accounts, 'Danh sách ví', 30, 1).map(item => {
    object(item, 'Ví', ['id', 'name', 'initialBalance', 'color', 'icon']);
    return { id: identifier(item.id, 'Mã ví'), name: string(item.name, 'Tên ví', 60), initialBalance: amount(item.initialBalance, 'Số dư ban đầu', -MAX_AMOUNT), color: color(item.color), icon: icon(item.icon) };
  });
  const accountIds = uniqueIds(accounts, 'Danh sách ví');
  const transactions = collection(input.transactions, 'Danh sách giao dịch', 50_000).map(item => {
    const keys = ['id', 'type', 'amount', 'date', 'categoryId', 'accountId', 'note', 'createdAt'];
    if (input.version >= 2) keys.push('transferToAccountId');
    if (input.version >= 3) keys.push('reimbursable', 'reimbursed');
    object(item, 'Giao dịch', keys);
    if (!['income', 'expense', ...(input.version >= 2 ? ['transfer'] : [])].includes(item.type)) fail('Loại giao dịch không hợp lệ.');
    if (!isValidDate(item.date)) fail('Ngày giao dịch không hợp lệ.');
    if (!categoryMap.has(item.categoryId) || categoryMap.get(item.categoryId).type !== item.type) fail('Danh mục không phù hợp với loại giao dịch.');
    if (!accountIds.has(item.accountId)) fail('Giao dịch tham chiếu đến một ví không tồn tại.');
    if (item.type === 'transfer') {
      if (!accountIds.has(item.transferToAccountId)) fail('Ví nhận của giao dịch chuyển tiền không tồn tại.');
      if (item.accountId === item.transferToAccountId) fail('Ví gửi và ví nhận phải khác nhau.');
    } else if (Object.hasOwn(item, 'transferToAccountId')) {
      fail('Chỉ giao dịch chuyển giữa ví mới có ví nhận.');
    }
    const hasReimbursable = Object.hasOwn(item, 'reimbursable');
    const hasReimbursed = Object.hasOwn(item, 'reimbursed');
    if (hasReimbursable || hasReimbursed) {
      if (item.type !== 'expense') fail('Chỉ giao dịch chi tiêu mới có cờ ứng trước / hoàn tiền.');
      if (hasReimbursable && typeof item.reimbursable !== 'boolean') fail('Trạng thái ứng trước không hợp lệ.');
      if (hasReimbursed && typeof item.reimbursed !== 'boolean') fail('Trạng thái hoàn tiền không hợp lệ.');
      if (item.reimbursed === true && item.reimbursable !== true) fail('Giao dịch đã hoàn tiền phải được đánh dấu ứng trước.');
    }
    const record = { id: identifier(item.id, 'Mã giao dịch'), type: item.type, amount: amount(item.amount, 'Số tiền giao dịch', 1), date: item.date, categoryId: item.categoryId, accountId: item.accountId, note: string(item.note, 'Ghi chú', 2000, true), createdAt: timestamp(item.createdAt) };
    if (item.type === 'transfer') record.transferToAccountId = item.transferToAccountId;
    if (item.type === 'expense' && item.reimbursable === true) {
      record.reimbursable = true;
      record.reimbursed = Boolean(item.reimbursed);
    }
    return record;
  });
  uniqueIds(transactions, 'Danh sách giao dịch');
  const budgetKeys = new Set();
  const budgets = collection(input.budgets, 'Danh sách ngân sách', 6000).map(item => {
    object(item, 'Ngân sách', ['id', 'month', 'categoryId', 'amount']);
    if (!validMonth(item.month)) fail('Tháng ngân sách không hợp lệ.');
    if (categoryMap.get(item.categoryId)?.type !== 'expense') fail('Ngân sách phải thuộc danh mục chi tiêu.');
    const key = `${item.month}:${item.categoryId}`;
    if (budgetKeys.has(key)) fail('Mỗi danh mục chỉ có một ngân sách trong cùng tháng.');
    budgetKeys.add(key);
    return { id: identifier(item.id, 'Mã ngân sách'), month: item.month, categoryId: item.categoryId, amount: amount(item.amount, 'Hạn mức ngân sách', 1) };
  });
  uniqueIds(budgets, 'Danh sách ngân sách');
  const goals = collection(input.goals, 'Danh sách mục tiêu', 100).map(item => {
    object(item, 'Mục tiêu', ['id', 'name', 'target', 'saved', 'deadline', 'icon', 'color']);
    if (!isValidDate(item.deadline)) fail('Hạn hoàn thành mục tiêu không hợp lệ.');
    return { id: identifier(item.id, 'Mã mục tiêu'), name: string(item.name, 'Tên mục tiêu', 80), target: amount(item.target, 'Số tiền mục tiêu', 1), saved: amount(item.saved, 'Số tiền đã tích lũy'), deadline: item.deadline, icon: icon(item.icon), color: color(item.color) };
  });
  uniqueIds(goals, 'Danh sách mục tiêu');
  const recurring = rawRecurring.map(item => {
    object(item, 'Khoản định kỳ', ['id', 'type', 'amount', 'categoryId', 'accountId', 'note', 'frequency', 'nextDate', 'anchorDay', 'anchorMonth', 'active']);
    if (!['income', 'expense'].includes(item.type)) fail('Khoản định kỳ chỉ hỗ trợ thu nhập hoặc chi tiêu.');
    if (categoryMap.get(item.categoryId)?.type !== item.type) fail('Danh mục của khoản định kỳ không phù hợp.');
    if (!accountIds.has(item.accountId)) fail('Khoản định kỳ tham chiếu đến một ví không tồn tại.');
    validateRecurringDates(item);
    if (typeof item.active !== 'boolean') fail('Trạng thái khoản định kỳ không hợp lệ.');
    return { id: identifier(item.id, 'Mã khoản định kỳ'), type: item.type, amount: amount(item.amount, 'Số tiền định kỳ', 1), categoryId: item.categoryId, accountId: item.accountId, note: string(item.note, 'Ghi chú định kỳ', 2000, true), frequency: item.frequency, nextDate: item.nextDate, anchorDay: item.anchorDay, anchorMonth: item.anchorMonth, active: item.active };
  });
  uniqueIds(recurring, 'Danh sách định kỳ');
  const debts = rawDebts.map(item => {
    object(item, 'Khoản vay / cho vay', ['id', 'direction', 'person', 'amount', 'date', 'dueDate', 'note', 'status', 'settledAt']);
    if (!['borrow', 'lend'].includes(item.direction)) fail('Loại sổ vay phải là đi vay hoặc cho vay.');
    if (!isValidDate(item.date)) fail('Ngày ghi nhận khoản vay không hợp lệ.');
    const dueDate = Object.hasOwn(item, 'dueDate') && item.dueDate !== '' ? item.dueDate : '';
    if (dueDate && !isValidDate(dueDate)) fail('Ngày hẹn trả không hợp lệ.');
    if (!['open', 'settled'].includes(item.status)) fail('Trạng thái khoản vay không hợp lệ.');
    const settledAt = Object.hasOwn(item, 'settledAt') && item.settledAt !== '' ? item.settledAt : '';
    if (item.status === 'settled') {
      if (settledAt && !isValidDate(settledAt)) fail('Ngày tất toán không hợp lệ.');
    } else if (settledAt) {
      fail('Khoản chưa trả không thể có ngày tất toán.');
    }
    return {
      id: identifier(item.id, 'Mã khoản vay'),
      direction: item.direction,
      person: string(item.person, 'Tên người liên quan', 80),
      amount: amount(item.amount, 'Số tiền vay / cho vay', 1),
      date: item.date,
      dueDate,
      note: string(item.note ?? '', 'Ghi chú khoản vay', 500, true),
      status: item.status,
      settledAt: item.status === 'settled' ? settledAt : '',
    };
  });
  uniqueIds(debts, 'Sổ vay và cho vay');
  // Check external totals and each wallet's credits/debits independently.
  // Transfers cancel globally but can still overflow a single wallet.
  let positive = 0, negative = 0;
  const walletTotals = new Map();
  for (const account of accounts) {
    if (account.initialBalance >= 0) positive = safeAdd(positive, account.initialBalance);
    else negative = safeAdd(negative, -account.initialBalance);
    walletTotals.set(account.id, { credit: Math.max(0, account.initialBalance), debit: Math.max(0, -account.initialBalance) });
  }
  for (const transaction of transactions) {
    const source = walletTotals.get(transaction.accountId);
    if (transaction.type === 'income') {
      positive = safeAdd(positive, transaction.amount);
      source.credit = safeAdd(source.credit, transaction.amount);
    } else {
      source.debit = safeAdd(source.debit, transaction.amount);
      if (transaction.type === 'expense') negative = safeAdd(negative, transaction.amount);
      else {
        const destination = walletTotals.get(transaction.transferToAccountId);
        destination.credit = safeAdd(destination.credit, transaction.amount);
      }
    }
  }
  safeAdd(positive, -negative);
  return { version: 3, profile, demo: input.demo, accounts, transactions, budgets, goals, customCategories, recurring, debts };
}

function validateRecurringDates(rule) {
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) fail('Khoản định kỳ không hợp lệ.');
  if (!['weekly', 'monthly', 'yearly'].includes(rule.frequency)) fail('Chu kỳ phải là hàng tuần, hàng tháng hoặc hàng năm.');
  if (!isValidDate(rule.nextDate)) fail('Ngày đến hạn không hợp lệ.');
  if (!Number.isInteger(rule.anchorDay) || rule.anchorDay < 1 || rule.anchorDay > 31) fail('Ngày gốc của lịch định kỳ phải từ 1 đến 31.');
  if (!Number.isInteger(rule.anchorMonth) || rule.anchorMonth < 1 || rule.anchorMonth > 12) fail('Tháng gốc của lịch định kỳ phải từ 1 đến 12.');
  if (rule.frequency !== 'weekly') {
    const expectedDay = Math.min(rule.anchorDay, daysInMonth(rule.nextDate.slice(0, 7)));
    if (Number(rule.nextDate.slice(8)) !== expectedDay) fail('Ngày đến hạn không khớp ngày gốc của lịch định kỳ.');
    if (rule.frequency === 'yearly' && Number(rule.nextDate.slice(5, 7)) !== rule.anchorMonth) fail('Ngày đến hạn không khớp tháng gốc của lịch định kỳ.');
  }
}

/** Advance one occurrence, retaining month-end/leap-day anchors. */
export function advanceRecurringDate(rule) {
  validateRecurringDates(rule);
  const [year, month, day] = rule.nextDate.split('-').map(Number);
  if (rule.frequency === 'weekly') {
    const next = new Date(Date.UTC(year, month - 1, day + 7));
    if (next.getUTCFullYear() > 9999) return null;
    return `${String(next.getUTCFullYear()).padStart(4, '0')}-${String(next.getUTCMonth() + 1).padStart(2, '0')}-${String(next.getUTCDate()).padStart(2, '0')}`;
  }
  if (rule.frequency === 'monthly' && rule.nextDate.slice(0, 7) === '9999-12') return null;
  if (rule.frequency === 'yearly' && year === 9999) return null;
  const nextMonth = rule.frequency === 'monthly' ? shiftMonth(rule.nextDate.slice(0, 7), 1) : `${year + 1}-${String(rule.anchorMonth).padStart(2, '0')}`;
  return `${nextMonth}-${String(Math.min(rule.anchorDay, daysInMonth(nextMonth))).padStart(2, '0')}`;
}

function pendingRecurring(state, ruleId, expectedDate) {
  const next = validateState(state);
  const rule = next.recurring.find(item => item.id === ruleId);
  if (!rule) fail('Khoản định kỳ không còn tồn tại.');
  if (!rule.active) fail('Khoản định kỳ đang tạm dừng.');
  if (!isValidDate(expectedDate) || rule.nextDate !== expectedDate) fail('Kỳ này đã được xử lý hoặc lịch đã thay đổi. Hãy xem lại ngày đến hạn mới nhất.');
  return { next, rule };
}

function moveRecurringForward(rule) {
  const nextDate = advanceRecurringDate(rule);
  if (nextDate) rule.nextDate = nextDate;
  else rule.active = false;
}

/** Create an actual ledger record only when the caller explicitly confirms. */
export function createRecurringTransaction(state, ruleId, expectedDate, overrides = {}) {
  object(overrides, 'Thông tin xác nhận định kỳ', ['date', 'amount', 'accountId', 'categoryId', 'note']);
  const { next, rule } = pendingRecurring(state, ruleId, expectedDate);
  const value = (key, fallback) => Object.hasOwn(overrides, key) ? overrides[key] : fallback;
  next.transactions.push({
    id: uid(), type: rule.type,
    amount: value('amount', rule.amount),
    date: value('date', rule.nextDate),
    categoryId: value('categoryId', rule.categoryId),
    accountId: value('accountId', rule.accountId),
    note: value('note', rule.note),
    createdAt: new Date().toISOString(),
  });
  moveRecurringForward(rule);
  return validateState(next);
}

/** Skip one pending occurrence without creating a transaction. */
export function skipRecurringOccurrence(state, ruleId, expectedDate) {
  const { next, rule } = pendingRecurring(state, ruleId, expectedDate);
  moveRecurringForward(rule);
  return validateState(next);
}

function normalizeSearch(value) {
  return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

function activeFilter(value) { return Boolean(value && value !== 'all'); }

export function filterTransactions(state, filters = {}) {
  const { month, type, categoryId, accountId, query, startDate, endDate, reimbursement } = filters;
  const hasStart = startDate !== undefined && startDate !== null && startDate !== '';
  const hasEnd = endDate !== undefined && endDate !== null && endDate !== '';
  if ((hasStart && !isValidDate(startDate)) || (hasEnd && !isValidDate(endDate))) fail('Khoảng ngày lọc không hợp lệ.');
  if (hasStart && hasEnd && startDate > endDate) fail('Ngày bắt đầu không được sau ngày kết thúc.');
  const search = normalizeSearch(query || '').trim();
  const accounts = new Map(state.accounts.map(account => [account.id, account.name]));
  const categories = new Map(getCategories(state).map(item => [item.id, item]));
  return state.transactions.filter(transaction => {
    if (hasStart && transaction.date < startDate) return false;
    if (hasEnd && transaction.date > endDate) return false;
    if (!hasStart && !hasEnd && activeFilter(month) && !transaction.date.startsWith(`${month}-`)) return false;
    if (activeFilter(type) && transaction.type !== type) return false;
    if (activeFilter(categoryId) && transaction.categoryId !== categoryId) return false;
    if (activeFilter(accountId) && transaction.accountId !== accountId && !(transaction.type === 'transfer' && transaction.transferToAccountId === accountId)) return false;
    if (activeFilter(reimbursement)) {
      if (transaction.type !== 'expense' || !transaction.reimbursable) return false;
      if (reimbursement === 'pending' && transaction.reimbursed) return false;
      if (reimbursement === 'reimbursed' && !transaction.reimbursed) return false;
    }
    if (!search) return true;
    const typeLabel = { income: 'Thu nhập', expense: 'Chi tiêu', transfer: 'Chuyển giữa ví' }[transaction.type];
    const reimbLabel = transaction.type === 'expense' && transaction.reimbursable
      ? (transaction.reimbursed ? 'Ứng trước Đã hoàn tiền Đã nhận lại' : 'Ứng trước Chờ hoàn tiền')
      : '';
    const text = [transaction.note, categories.get(transaction.categoryId)?.name, accounts.get(transaction.accountId), transaction.type === 'transfer' ? accounts.get(transaction.transferToAccountId) : '', transaction.amount, transaction.date, typeLabel, reimbLabel].join(' ');
    return normalizeSearch(text).includes(search);
  }).sort((a, b) => b.date.localeCompare(a.date) || new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime() || b.id.localeCompare(a.id));
}

function monthlyTotals(state, month) {
  let income = 0, expense = 0;
  for (const transaction of state.transactions) {
    if (transaction.date.slice(0, 7) !== month) continue;
    if (transaction.type === 'income') income += transaction.amount;
    else if (transaction.type === 'expense') expense += transaction.amount;
  }
  return { income, expense, net: income - expense };
}

export function deriveMonthly(state, month) {
  if (!validMonth(month)) fail('Tháng không hợp lệ.');
  const transactions = filterTransactions(state, { month });
  const totals = monthlyTotals(state, month);
  const categories = new Map();
  const daily = Array.from({ length: daysInMonth(month) }, (_, index) => ({ day: index + 1, income: 0, expense: 0 }));
  for (const transaction of transactions) {
    if (transaction.type === 'transfer') continue;
    const entry = daily[Number(transaction.date.slice(8)) - 1];
    entry[transaction.type] += transaction.amount;
    if (transaction.type === 'expense') categories.set(transaction.categoryId, (categories.get(transaction.categoryId) || 0) + transaction.amount);
  }
  const previous = month === '1900-01' ? { income: 0, expense: 0, net: 0 } : monthlyTotals(state, shiftMonth(month, -1));
  return {
    ...totals,
    savingsRate: totals.income > 0 ? (totals.net / totals.income) * 100 : 0,
    transactions,
    categoryTotals: Array.from(categories, ([categoryId, amount]) => ({ categoryId, amount })).sort((a, b) => b.amount - a.amount || a.categoryId.localeCompare(b.categoryId)),
    daily,
    previous,
  };
}

export function accountBalance(state, accountId) {
  const account = state.accounts.find(item => item.id === accountId);
  if (!account) fail('Không tìm thấy ví.');
  return state.transactions.reduce((balance, transaction) => {
    if (transaction.accountId === accountId) return safeAdd(balance, transaction.type === 'income' ? transaction.amount : -transaction.amount);
    if (transaction.type === 'transfer' && transaction.transferToAccountId === accountId) return safeAdd(balance, transaction.amount);
    return balance;
  }, account.initialBalance);
}

export function allTimeBalance(state) {
  // Summing external flows directly also avoids rounding from cancellation
  // between very large positive and negative wallet balances.
  const opening = state.accounts.reduce((balance, account) => safeAdd(balance, account.initialBalance), 0);
  return state.transactions.reduce((balance, transaction) => transaction.type === 'transfer' ? balance : safeAdd(balance, transaction.type === 'income' ? transaction.amount : -transaction.amount), opening);
}

function csvCell(value) {
  if (typeof value === 'number') return String(value);
  let text = String(value ?? '');
  // Quoting alone does not prevent formula execution in spreadsheet software.
  if (/^[\s\u0000-\u001f\u007f]*[=+@|-]/.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

export function makeCSV(transactions, state) {
  const accounts = new Map(state.accounts.map(account => [account.id, account.name]));
  const categories = new Map(getCategories(state).map(item => [item.id, item]));
  const rows = [['Ngày', 'Loại giao dịch', 'Danh mục', 'Ví', 'Ví nhận', 'Ghi chú', 'Số tiền (VND)']];
  for (const transaction of transactions) {
    const typeLabel = { income: 'Thu nhập', expense: 'Chi tiêu', transfer: 'Chuyển giữa ví' }[transaction.type];
    const destination = transaction.type === 'transfer' ? accounts.get(transaction.transferToAccountId) || transaction.transferToAccountId : '';
    rows.push([transaction.date, typeLabel, categories.get(transaction.categoryId)?.name || transaction.categoryId, accounts.get(transaction.accountId) || transaction.accountId, destination, transaction.note, transaction.type === 'expense' ? -transaction.amount : transaction.amount]);
  }
  return '\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
}

/** X-axis tick indices for the daily flow chart. Skips index 24 on short months
 * (e.g. 28-day February) so the penultimate label does not overlap the month end. */
export function chartTickIndices(dayCount) {
  if (!Number.isInteger(dayCount) || dayCount < 1) return [];
  const last = dayCount - 1;
  return [0, 4, 9, 14, 19, 24, last].filter((v, i, a) => {
    if (v >= dayCount || a.indexOf(v) !== i) return false;
    if (v === 24 && last - 24 < 4) return false;
    return true;
  });
}

/** Multi-month Income / Expense / Savings trend ending at endMonth (default 6 months).
 * Transfers are excluded so real external cashflow matches monthly reports. */
export function deriveMonthlyTrend(state, endMonth, count = 6) {
  if (!validMonth(endMonth)) fail('Tháng không hợp lệ.');
  if (!Number.isInteger(count) || count < 1 || count > 24) fail('Số tháng xu hướng phải từ 1 đến 24.');
  const [endYear, endNum] = endMonth.split('-').map(Number);
  const maxOffset = Math.min(count - 1, (endYear - 1900) * 12 + (endNum - 1));
  const months = [];
  const byMonth = new Map();
  for (let offset = -maxOffset; offset <= 0; offset++) {
    const key = shiftMonth(endMonth, offset);
    const entry = { month: key, income: 0, expense: 0, savings: 0, savingsRate: 0 };
    months.push(entry);
    byMonth.set(key, entry);
  }
  for (const transaction of state.transactions) {
    if (transaction.type === 'transfer') continue;
    const entry = byMonth.get(transaction.date.slice(0, 7));
    if (!entry) continue;
    if (transaction.type === 'income') entry.income = safeAdd(entry.income, transaction.amount);
    else if (transaction.type === 'expense') entry.expense = safeAdd(entry.expense, transaction.amount);
  }
  let totalIncome = 0, totalExpense = 0, maxAmount = 0;
  for (const entry of months) {
    entry.savings = safeAdd(entry.income, -entry.expense);
    entry.savingsRate = entry.income > 0 ? (entry.savings / entry.income) * 100 : 0;
    totalIncome = safeAdd(totalIncome, entry.income);
    totalExpense = safeAdd(totalExpense, entry.expense);
    maxAmount = Math.max(maxAmount, entry.income, entry.expense, Math.abs(entry.savings));
  }
  const totalSavings = safeAdd(totalIncome, -totalExpense);
  return {
    months,
    totalIncome,
    totalExpense,
    totalSavings,
    averageIncome: Math.round(totalIncome / months.length),
    averageExpense: Math.round(totalExpense / months.length),
    maxAmount,
  };
}

/** Forecast when a monthly budget may hit its ceiling at the current daily burn rate. */
export function forecastBudgetBurnRate({ spent, limit, month, today = localDate() }) {
  if (!validMonth(month)) fail('Tháng ngân sách không hợp lệ.');
  if (!isValidDate(today)) fail('Ngày hiện tại không hợp lệ.');
  if (!Number.isSafeInteger(spent) || spent < 0) fail('Số tiền đã chi không hợp lệ.');
  if (!Number.isSafeInteger(limit) || limit <= 0) fail('Hạn mức ngân sách không hợp lệ.');
  const totalDays = daysInMonth(month);
  const currentMonth = monthKey(today);
  if (month > currentMonth) {
    return { status: 'upcoming', elapsedDays: 0, totalDays, dailyRate: 0, projectedSpent: spent, hitDay: null, safeDailyBudget: Math.floor(limit / totalDays), message: '' };
  }
  if (month < currentMonth) {
    return { status: 'completed', elapsedDays: totalDays, totalDays, dailyRate: Math.round(spent / totalDays), projectedSpent: spent, hitDay: null, safeDailyBudget: 0, message: '' };
  }
  const elapsedDays = Number(today.slice(8));
  const remainingDays = Math.max(0, totalDays - elapsedDays);
  const dailyRateExact = spent / elapsedDays;
  const dailyRate = Math.round(dailyRateExact);
  const projectedSpent = Math.round(dailyRateExact * totalDays);
  const safeDailyBudget = remainingDays > 0 ? Math.max(0, Math.floor((limit - spent) / remainingDays)) : Math.max(0, limit - spent);
  if (spent >= limit) {
    return { status: 'exceeded', elapsedDays, totalDays, dailyRate, projectedSpent, hitDay: elapsedDays, safeDailyBudget: 0, message: 'Đã chạm hoặc vượt hạn mức ngân sách tháng này.' };
  }
  if (spent === 0) {
    return { status: 'no-spend', elapsedDays, totalDays, dailyRate: 0, projectedSpent: 0, hitDay: null, safeDailyBudget, message: '' };
  }
  if (elapsedDays < 3) {
    return { status: 'early', elapsedDays, totalDays, dailyRate, projectedSpent, hitDay: null, safeDailyBudget, message: '' };
  }
  const exactHitDay = limit / dailyRateExact;
  if (exactHitDay <= totalDays) {
    const hitDay = Math.min(totalDays, Math.max(elapsedDays, Math.ceil(exactHitDay)));
    return {
      status: 'at-risk',
      elapsedDays,
      totalDays,
      dailyRate,
      projectedSpent,
      hitDay,
      safeDailyBudget,
      message: `Với nhịp chi hiện tại, có thể chạm trần khoảng ngày ${hitDay}`,
    };
  }
  return {
    status: 'on-track',
    elapsedDays,
    totalDays,
    dailyRate,
    projectedSpent,
    hitDay: null,
    safeDailyBudget,
    message: `Nhịp chi ổn định · Dự kiến hết tháng khoảng ${formatCompact(projectedSpent)} đ`,
  };
}

/** Summarize lightweight reimbursable tracking flags without changing wallet balances or cashflow. */
export function summarizeReimbursements(transactions) {
  let pendingCount = 0, pendingAmount = 0, reimbursedCount = 0, reimbursedAmount = 0;
  for (const transaction of transactions) {
    if (transaction.type !== 'expense' || !transaction.reimbursable) continue;
    if (transaction.reimbursed) {
      reimbursedCount++;
      reimbursedAmount = safeAdd(reimbursedAmount, transaction.amount);
    } else {
      pendingCount++;
      pendingAmount = safeAdd(pendingAmount, transaction.amount);
    }
  }
  return { pendingCount, pendingAmount, reimbursedCount, reimbursedAmount };
}

/** Toggle the reimbursed flag on a reimbursable expense transaction. */
export function toggleTransactionReimbursed(state, transactionId) {
  const next = validateState(state);
  const record = next.transactions.find(item => item.id === transactionId);
  if (!record) fail('Không tìm thấy giao dịch.');
  if (record.type !== 'expense' || !record.reimbursable) fail('Giao dịch này chưa được đánh dấu ứng trước / chờ hoàn tiền.');
  record.reimbursed = !record.reimbursed;
  return validateState(next);
}

/** Restore a deleted transaction, budget, or goal cleanly for 1-click Undo. */
export function restoreDeletedRecord(currentState, { kind, record, index = 0, beforeState = null, sameRevision = false }) {
  if (!['transactions', 'budgets', 'goals', 'debts'].includes(kind)) fail('Không hỗ trợ hoàn tác mục này.');
  if (sameRevision && beforeState) return validateState(beforeState);
  const next = validateState(currentState);
  if (!record || typeof record !== 'object') fail('Không còn dữ liệu để hoàn tác.');
  if (!next[kind].some(item => item.id === record.id)) {
    const position = Math.min(Math.max(0, Number.isInteger(index) ? index : next[kind].length), next[kind].length);
    next[kind].splice(position, 0, structuredClone(record));
  }
  return validateState(next);
}

/** Summarize open and settled debt/loan balances without altering wallet balances. */
export function summarizeDebts(debts = []) {
  let borrowOpen = 0, lendOpen = 0, borrowSettled = 0, lendSettled = 0;
  let borrowOpenCount = 0, lendOpenCount = 0, settledCount = 0;
  for (const item of debts) {
    if (item.status === 'settled') {
      settledCount++;
      if (item.direction === 'borrow') borrowSettled = safeAdd(borrowSettled, item.amount);
      else lendSettled = safeAdd(lendSettled, item.amount);
    } else if (item.direction === 'borrow') {
      borrowOpenCount++;
      borrowOpen = safeAdd(borrowOpen, item.amount);
    } else {
      lendOpenCount++;
      lendOpen = safeAdd(lendOpen, item.amount);
    }
  }
  return {
    borrowOpen, lendOpen, borrowSettled, lendSettled,
    borrowOpenCount, lendOpenCount, settledCount,
    netPosition: safeAdd(lendOpen, -borrowOpen),
  };
}

/** Toggle a debt/loan entry between open (Chưa trả) and settled (Đã tất toán). */
export function toggleDebtSettled(state, debtId, settledDate = localDate()) {
  if (!isValidDate(settledDate)) fail('Ngày tất toán không hợp lệ.');
  const next = validateState(state);
  const record = next.debts.find(item => item.id === debtId);
  if (!record) fail('Không tìm thấy khoản vay / cho vay.');
  if (record.status === 'settled') {
    record.status = 'open';
    record.settledAt = '';
  } else {
    record.status = 'settled';
    record.settledAt = settledDate;
  }
  return validateState(next);
}

/* ---------- Bank Statement CSV Import (VN banks + UTF-8 BOM + dedup) ---------- */

function detectCsvDelimiter(sampleLines) {
  const candidates = [',', ';', '\t'];
  let best = ',', bestScore = -1;
  for (const delim of candidates) {
    let score = 0;
    for (const line of sampleLines) {
      let inQuotes = false, count = 0;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') inQuotes = !inQuotes;
        else if (!inQuotes && ch === delim) count++;
      }
      score += count;
    }
    if (score > bestScore) { bestScore = score; best = delim; }
  }
  return best;
}

function parseCsvRows(text, delimiter) {
  const rows = [];
  let row = [], cell = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i++; }
        else inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell.length === 0) { inQuotes = true; continue; }
    if (ch === delimiter) { row.push(cell); cell = ''; continue; }
    if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some(col => col.trim() !== '')) rows.push(row);
      row = []; cell = '';
      continue;
    }
    cell += ch;
  }
  row.push(cell);
  if (row.some(col => col.trim() !== '')) rows.push(row);
  return rows;
}

function parseStatementDate(raw) {
  const cleaned = String(raw ?? '').trim().replace(/^'+/, '');
  if (!cleaned) return null;
  const iso = cleaned.match(/(?:^|\D)((?:19|20)\d{2})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/);
  if (iso) {
    const d = `${iso[1]}-${iso[2].padStart(2, '0')}-${iso[3].padStart(2, '0')}`;
    return isValidDate(d) ? d : null;
  }
  const vn = cleaned.match(/(?:^|\D)(\d{1,2})[/.-](\d{1,2})[/.-]((?:19|20)\d{2})(?!\d)/);
  if (vn) {
    const d = `${vn[3]}-${vn[2].padStart(2, '0')}-${vn[1].padStart(2, '0')}`;
    return isValidDate(d) ? d : null;
  }
  return null;
}

function parseStatementAmount(raw) {
  let text = String(raw ?? '').trim();
  if (!text || text === '-' || text === '--' || text === '—') return null;
  let negative = false;
  if (/^\(.*\)$/.test(text)) { negative = true; text = text.slice(1, -1).trim(); }
  if (text.startsWith('+')) text = text.slice(1).trim();
  else if (text.startsWith('-') || text.startsWith('−')) { negative = true; text = text.slice(1).trim(); }
  text = text.replace(/^(?:VND|VNĐ|₫|đ)\s*/i, '').replace(/\s*(?:VND|VNĐ|₫|đ)$/i, '').replace(/[\s\u00a0]/g, '');
  if (text.startsWith('+')) text = text.slice(1);
  else if (text.startsWith('-') || text.startsWith('−')) { negative = true; text = text.slice(1); }
  if (!text || !/^\d[\d.,]*$/.test(text)) return null;

  const dots = (text.match(/\./g) || []).length;
  const commas = (text.match(/,/g) || []).length;
  let normalized = text;
  if (dots > 0 && commas > 0) {
    // Whichever separator appears last with <=2 digits after it is decimal
    const lastDot = text.lastIndexOf('.'), lastComma = text.lastIndexOf(',');
    if (lastDot > lastComma && text.length - lastDot - 1 <= 2) {
      normalized = text.replace(/,/g, '');
    } else if (lastComma > lastDot && text.length - lastComma - 1 <= 2) {
      normalized = text.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = text.replace(/[.,]/g, '');
    }
  } else if (dots === 1 && /^\d+\.\d{1,2}$/.test(text)) {
    normalized = text;
  } else if (commas === 1 && /^\d+,\d{1,2}$/.test(text)) {
    normalized = text.replace(',', '.');
  } else {
    normalized = text.replace(/[.,]/g, '');
  }
  const num = Number(normalized);
  if (!Number.isFinite(num)) return null;
  const rounded = Math.round(num);
  if (rounded > MAX_AMOUNT) return null;
  return negative ? -rounded : rounded;
}

function detectStatementColumns(headerCells) {
  const norm = headerCells.map(cell => normalizeSearch(String(cell ?? '')).replace(/[^a-z0-9/+\s-]/g, ' ').replace(/\s+/g, ' ').trim());
  const findIdx = (patterns, exclude = []) => norm.findIndex((h, idx) => !exclude.includes(idx) && patterns.some(re => re.test(h)));
  const dateIdx = findIdx([/^(ngay|date|thoi gian|time|posting date|value date|transaction date|ngay gd|ngay giao dich|ngay hach toan|ngay chung tu)\b/, /\b(ngay gd|ngay giao dich|transaction date|posting date)\b/]);
  const debitIdx = findIdx([/\b(ghi no|so tien ghi no|tien ra|rut ra|debit|withdrawal|chi tieu|phat sinh no)\b/, /^no$/], [dateIdx]);
  const creditIdx = findIdx([/\b(ghi co|so tien ghi co|tien vao|gui vao|credit|deposit|thu nhap|phat sinh co)\b/, /^co$/], [dateIdx, debitIdx]);
  const isDateLike = (h) => /\b(ngay|date|time|thoi gian)\b/.test(h);
  const amountIdx = norm.findIndex((h, idx) =>
    ![dateIdx, debitIdx, creditIdx].includes(idx) &&
    !isDateLike(h) &&
    /\b(so tien|amount|gia tri|phat sinh|value|so tien vnd|so tien \(vnd\))\b/.test(h)
  );
  const typeIdx = findIdx([/^(loai|loai giao dich|type|dr\/cr|d\/c|debit\/credit|chieu giao dich)$/], [dateIdx, debitIdx, creditIdx, amountIdx]);
  const descIdx = findIdx([/\b(mo ta|noi dung|dien giai|ghi chu|description|details|remark|narrative|memo|content|dien giai giao dich)\b/], [dateIdx, debitIdx, creditIdx, amountIdx, typeIdx]);
  const categoryIdx = findIdx([/^(danh muc|category|nhom)$/], [dateIdx, debitIdx, creditIdx, amountIdx, typeIdx, descIdx]);
  const hasMoney = amountIdx >= 0 || debitIdx >= 0 || creditIdx >= 0;
  if (dateIdx < 0 || !hasMoney) return null;
  return { dateIdx, descIdx, amountIdx, debitIdx, creditIdx, typeIdx, categoryIdx };
}

function transactionFingerprint({ date, type, amount: amt, note }) {
  const cleanNote = normalizeSearch(String(note ?? '')).trim().replace(/\s+/g, ' ');
  return `${date}|${type}|${amt}|${cleanNote}`;
}

/**
 * Parse a Vietnamese bank statement or Money Management CSV (UTF-8 BOM safe),
 * detect Date/Description/Amount/Type (or Debit/Credit) columns, and flag duplicates
 * against existing ledger transactions for preview before committing.
 */
export function parseBankStatementCSV(rawText, state, options = {}) {
  if (typeof rawText !== 'string') fail('Nội dung CSV không hợp lệ.');
  const stripped = rawText.replace(/^\uFEFF/, '');
  if (!stripped.trim()) fail('Tệp CSV đang trống.');
  const sampleLines = stripped.split(/\r\n|\n|\r/).filter(line => line.trim()).slice(0, 12);
  const delimiter = detectCsvDelimiter(sampleLines);
  const rawRows = parseCsvRows(stripped, delimiter);
  if (rawRows.length < 2) fail('Tệp CSV cần có dòng tiêu đề và ít nhất một dòng giao dịch.');

  let headerRowIdx = -1, columns = null;
  for (let i = 0; i < Math.min(rawRows.length, 15); i++) {
    const detected = detectStatementColumns(rawRows[i]);
    if (detected) { headerRowIdx = i; columns = detected; break; }
  }
  if (!columns) fail('Không nhận diện được cột Ngày và Số tiền (hoặc Ghi nợ / Ghi có) trong tệp CSV.');

  const accountId = options.accountId || state?.accounts?.[0]?.id || 'cash';
  const defaultExpenseCategoryId = options.defaultExpenseCategoryId || 'other-expense';
  const defaultIncomeCategoryId = options.defaultIncomeCategoryId || 'other-income';
  const categories = getCategories(state);
  const catByNormName = new Map(categories.map(c => [`${c.type}:${normalizeSearch(c.name).trim()}`, c.id]));

  const existingCounts = new Map();
  for (const tx of (state?.transactions || [])) {
    if (tx.type === 'transfer') continue;
    const fp = transactionFingerprint(tx);
    existingCounts.set(fp, (existingCounts.get(fp) || 0) + 1);
  }
  const seenCounts = new Map();

  const rows = [], errors = [];
  for (let r = headerRowIdx + 1; r < rawRows.length; r++) {
    const cells = rawRows[r];
    const lineNo = r + 1;
    const rawDate = cells[columns.dateIdx] ?? '';
    const date = parseStatementDate(rawDate);
    if (!date) {
      // Bỏ qua dòng tổng kết cuối sao kê (VD: "Tổng cộng", "Số dư cuối kỳ")
      const joined = normalizeSearch(cells.join(' '));
      if (/\b(tong cong|so du|ending balance|opening balance|total)\b/.test(joined)) continue;
      errors.push({ line: lineNo, reason: `Ngày không hợp lệ: "${String(rawDate).trim().slice(0, 32)}"` });
      continue;
    }

    let type = null, amt = null;
    if (columns.debitIdx >= 0 || columns.creditIdx >= 0) {
      const debitVal = columns.debitIdx >= 0 ? parseStatementAmount(cells[columns.debitIdx]) : null;
      const creditVal = columns.creditIdx >= 0 ? parseStatementAmount(cells[columns.creditIdx]) : null;
      const dAbs = debitVal !== null ? Math.abs(debitVal) : 0;
      const cAbs = creditVal !== null ? Math.abs(creditVal) : 0;
      if (dAbs > 0 && cAbs === 0) { type = 'expense'; amt = dAbs; }
      else if (cAbs > 0 && dAbs === 0) { type = 'income'; amt = cAbs; }
      else if (dAbs > 0 && cAbs > 0) {
        errors.push({ line: lineNo, reason: 'Cả hai cột Ghi nợ và Ghi có đều có giá trị.' });
        continue;
      }
    }
    if (amt === null && columns.amountIdx >= 0) {
      const parsedAmt = parseStatementAmount(cells[columns.amountIdx]);
      if (parsedAmt !== null && parsedAmt !== 0) {
        amt = Math.abs(parsedAmt);
        const typeRaw = columns.typeIdx >= 0 ? normalizeSearch(String(cells[columns.typeIdx] ?? '')).trim() : '';
        if (typeRaw) {
          if (/^(thu|thu nhap|income|credit|cr|\+|tien vao|in|gui vao|ghi co)$/.test(typeRaw)) type = 'income';
          else if (/^(chi|chi tieu|expense|debit|dr|-|tien ra|out|rut ra|ghi no)$/.test(typeRaw)) type = 'expense';
          else if (/^(chuyen|chuyen giua vi|transfer)$/.test(typeRaw)) {
            errors.push({ line: lineNo, reason: 'Bỏ qua dòng chuyển ví (hãy nhập thủ công để chọn 2 ví).' });
            continue;
          }
        }
        if (!type) type = parsedAmt < 0 ? 'expense' : 'income';
      }
    }

    if (!type || !amt || amt <= 0) {
      errors.push({ line: lineNo, reason: 'Không đọc được số tiền hợp lệ (> 0).' });
      continue;
    }

    let note = columns.descIdx >= 0 ? String(cells[columns.descIdx] ?? '') : '';
    note = note.replace(/\u0000/g, '').replace(/^'(?=[=+@|-])/, '').trim().slice(0, 2000);

    let categoryId = type === 'income' ? defaultIncomeCategoryId : defaultExpenseCategoryId;
    if (columns.categoryIdx >= 0) {
      const catKey = `${type}:${normalizeSearch(String(cells[columns.categoryIdx] ?? '')).trim()}`;
      if (catByNormName.has(catKey)) categoryId = catByNormName.get(catKey);
    }

    const fp = transactionFingerprint({ date, type, amount: amt, note });
    const seen = (seenCounts.get(fp) || 0) + 1;
    seenCounts.set(fp, seen);
    const duplicate = seen <= (existingCounts.get(fp) || 0);

    rows.push({ line: lineNo, date, type, amount: amt, note, accountId, categoryId, duplicate, fingerprint: fp });
  }

  const duplicateCount = rows.filter(r => r.duplicate).length;
  return {
    delimiter,
    columns,
    totalRows: rows.length + errors.length,
    validCount: rows.length,
    newCount: rows.length - duplicateCount,
    duplicateCount,
    errorCount: errors.length,
    rows,
    errors,
  };
}

/** Commit previewed bank CSV rows into the ledger with optional duplicate skipping. */
export function applyImportedTransactions(state, previewRows, { skipDuplicates = true, now = new Date() } = {}) {
  const next = validateState(state);
  const stampBase = now instanceof Date && !Number.isNaN(now.getTime()) ? now.getTime() : Date.now();
  let importedCount = 0, skippedDuplicates = 0;
  for (const row of (previewRows || [])) {
    if (skipDuplicates && row.duplicate) { skippedDuplicates++; continue; }
    next.transactions.push({
      id: uid(),
      type: row.type,
      amount: row.amount,
      date: row.date,
      categoryId: row.categoryId,
      accountId: row.accountId,
      note: String(row.note ?? '').replace(/\u0000/g, '').trim().slice(0, 2000),
      createdAt: new Date(stampBase + importedCount).toISOString(),
    });
    importedCount++;
  }
  return { state: validateState(next), importedCount, skippedDuplicates };
}
