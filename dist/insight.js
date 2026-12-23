/** Các phép tính đọc sổ. Chỉ đọc state, không ghi. */
import { allTimeBalance, accountBalance, daysInMonth, deriveMonthly, monthKey, shiftMonth } from './finance.js';
import { shiftDate, weekday } from './quick.js';

/** Gom giao dịch theo ngày, kèm số dư cuối ngày như cột "Tồn" trong sổ quỹ. */
export function ledgerDays(state, transactions, accountId = 'all') {
  const effect = item => {
    if (accountId === 'all') return item.type === 'income' ? item.amount : item.type === 'expense' ? -item.amount : 0;
    if (item.type === 'transfer') return item.accountId === accountId ? -item.amount : item.transferToAccountId === accountId ? item.amount : 0;
    return item.accountId !== accountId ? 0 : item.type === 'income' ? item.amount : -item.amount;
  };
  const totals = new Map();
  for (const item of state.transactions) totals.set(item.date, (totals.get(item.date) || 0) + effect(item));
  let balance = accountId === 'all' ? allTimeBalance(state) : accountBalance(state, accountId);
  const closing = new Map();
  for (const date of [...totals.keys()].sort().reverse()) { closing.set(date, balance); balance -= totals.get(date); }
  const days = new Map();
  for (const item of transactions) {
    if (!days.has(item.date)) days.set(item.date, { date: item.date, items: [], income: 0, expense: 0, closing: closing.get(item.date) });
    const day = days.get(item.date); day.items.push(item);
    if (item.type !== 'transfer') day[item.type] += item.amount;
  }
  return [...days.values()].sort((a, b) => b.date.localeCompare(a.date));
}

/** So với đúng số ngày đã qua của tháng trước, không so nửa tháng với cả tháng. */
export function samePointComparison(state, month, today) {
  if (month === '1900-01') return null;
  const previous = shiftMonth(month, -1), running = month === monthKey(today);
  const limit = running ? Math.min(Number(today.slice(8)), daysInMonth(previous)) : daysInMonth(previous);
  const rows = state.transactions.filter(item => item.type === 'expense' && item.date.startsWith(previous));
  if (!rows.length) return null;
  const before = rows.filter(item => Number(item.date.slice(8)) <= limit).reduce((sum, item) => sum + item.amount, 0);
  const now = state.transactions.filter(item => item.type === 'expense' && item.date.startsWith(month) && (!running || item.date <= today)).reduce((sum, item) => sum + item.amount, 0);
  return { before, now, difference: now - before, running, day: limit, previous };
}

/** Phần ngân sách còn lại chia đều cho những ngày chưa qua. */
export function dailyAllowance(state, month, today) {
  if (month !== monthKey(today)) return null;
  const budgets = state.budgets.filter(item => item.month === month);
  if (!budgets.length) return null;
  const ids = new Set(budgets.map(item => item.categoryId)), total = budgets.reduce((sum, item) => sum + item.amount, 0);
  const spent = state.transactions.filter(item => item.type === 'expense' && item.date.startsWith(month) && ids.has(item.categoryId)).reduce((sum, item) => sum + item.amount, 0);
  const daysLeft = daysInMonth(month) - Number(today.slice(8)) + 1;
  return { left: total - spent, daysLeft, perDay: Math.max(0, Math.floor((total - spent) / daysLeft / 1000) * 1000) };
}

/** Vị trí "đáng lẽ tới đây" trên thanh ngân sách: phần trăm tháng đã trôi qua. */
export function monthElapsed(month, today) {
  const current = monthKey(today);
  return month < current ? 100 : month > current ? 0 : Number(today.slice(8)) / daysInMonth(month) * 100;
}

export function monthStory(state, month, today) {
  const monthly = deriveMonthly(state, month);
  const spending = monthly.transactions.filter(item => item.type === 'expense');
  const current = monthKey(today), last = month < current ? daysInMonth(month) : month > current ? 0 : Number(today.slice(8));
  const first = state.transactions.reduce((min, item) => item.date < min ? item.date : min, '9999-12-31');
  const start = first.startsWith(month) ? Number(first.slice(8)) : first > `${month}-31` ? last + 1 : 1;
  const counted = monthly.daily.slice(start - 1, last);
  const quiet = counted.filter(day => !day.expense).length;
  const peak = counted.reduce((max, day) => day.expense > (max?.expense || 0) ? day : max, null);
  const peakItems = peak ? spending.filter(item => Number(item.date.slice(8)) === peak.day).sort((a, b) => b.amount - a.amount) : [];
  const biggest = [...spending].sort((a, b) => b.amount - a.amount)[0] || null;
  const habit = new Map();
  for (const item of spending) { const entry = habit.get(item.categoryId) || { categoryId: item.categoryId, count: 0, amount: 0 }; entry.count++; entry.amount += item.amount; habit.set(item.categoryId, entry); }
  const frequent = [...habit.values()].filter(item => item.count >= 3).sort((a, b) => b.count - a.count || a.amount - b.amount)[0] || null;
  const weekend = counted.filter(day => [0, 6].includes(weekday(`${month}-${String(day.day).padStart(2, '0')}`))).reduce((sum, day) => sum + day.expense, 0);
  return { monthly, spending, quiet, peak, peakItems, biggest, frequent, weekend, finished: month < current, counted: counted.length };
}

/** Sáu tháng gần nhất tính tới tháng đang xem. */
export function recentMonths(state, month, count = 6) {
  const months = [];
  for (let offset = count - 1; offset >= 0; offset--) {
    let key = month; let valid = true;
    for (let step = 0; step < offset; step++) { if (key === '1900-01') { valid = false; break; } key = shiftMonth(key, -1); }
    if (valid) { const { income, expense } = deriveMonthly(state, key); months.push({ month: key, income, expense }); }
  }
  return months;
}

/** Mỗi tháng cần để dành bao nhiêu để kịp hạn. Tháng này cũng được tính là một tháng. */
export function goalPlan(goal, today) {
  const missing = Math.max(0, goal.target - goal.saved);
  if (!missing) return { missing, months: 0, monthly: 0, late: false };
  if (goal.deadline < today) return { missing, months: 0, monthly: missing, late: true };
  const months = Math.max(1, (Number(goal.deadline.slice(0, 4)) - Number(today.slice(0, 4))) * 12 + Number(goal.deadline.slice(5, 7)) - Number(today.slice(5, 7)) + (Number(goal.deadline.slice(8)) >= Number(today.slice(8)) ? 1 : 0));
  return { missing, months, monthly: Math.ceil(missing / months / 1000) * 1000, late: false };
}

/** Hạn mức tháng trước cho những danh mục chưa có hạn mức ở tháng này. */
export function budgetsToCopy(state, month) {
  if (month === '1900-01') return [];
  const have = new Set(state.budgets.filter(item => item.month === month).map(item => item.categoryId));
  return state.budgets.filter(item => item.month === shiftMonth(month, -1) && !have.has(item.categoryId));
}

export { shiftDate, weekday };
