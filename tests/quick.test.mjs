import test from 'node:test';
import assert from 'node:assert/strict';
import { parseQuick, expandMoney, fold, frequentEntries } from '../dist/quick.js';
import { ledgerDays, samePointComparison, dailyAllowance, monthStory, goalPlan, budgetsToCopy, recentMonths } from '../dist/insight.js';
import { createEmptyState, createDemoState, validateState, allTimeBalance, accountBalance } from '../dist/finance.js';

const today = '2026-12-22'; // thứ Ba
const book = () => {
  const state = createEmptyState(today);
  state.accounts = [
    { id: 'cash', name: 'Tiền mặt', initialBalance: 1_000_000, color: '#13705c', icon: 'wallet' },
    { id: 'bank', name: 'Vietcombank', initialBalance: 5_000_000, color: '#13705c', icon: 'bank' },
    { id: 'momo', name: 'MoMo', initialBalance: 0, color: '#13705c', icon: 'phone' },
  ];
  return state;
};
const one = (text, state = book()) => { const list = parseQuick(text, state, today); assert.equal(list.length, 1, text); return list[0]; };

test('số tiền nói thường ngày', () => {
  for (const [text, amount] of [['cà phê 35k', 35000], ['cà phê 35', 35000], ['phở 45 nghìn', 45000], ['gạo 180.000đ', 180000], ['gạo 180000', 180000], ['gạo 180 000', 180000], ['xe 1tr2', 1200000], ['xe 1tr250', 1250000], ['xe 1,5tr', 1500000], ['xe 1.5 triệu', 1500000], ['nhà 1 tỷ 2', 1200000000], ['trà sữa 2 ly 60k', 60000], ['nhà 5tr', 5000000], ['35k cà phê', 35000], ['áo 2 củ', 2000000], ['CÀ PHÊ 35K', 35000]])
    assert.equal(one(text).amount, amount, text);
  assert.equal(one('cà phê').ok, false);
  assert.equal(expandMoney('85k'), '85000'); assert.equal(expandMoney('1tr2'), '1200000'); assert.equal(expandMoney('85.000'), '85.000'); assert.equal(expandMoney('abc'), 'abc');
  assert.equal(fold('Đặt xe Ơ').length, 'Đặt xe Ơ'.length);
});

test('ngày tháng, kể cả ngày thuộc tháng trước', () => {
  for (const [text, date] of [['cơm 50k', today], ['hôm qua cơm 50k', '2026-12-21'], ['hôm kia cơm 50k', '2026-12-20'], ['cơm 50k thứ 2', '2026-12-21'], ['cơm 50k thứ sáu', '2026-12-18'], ['cơm 50k chủ nhật', '2026-12-20'], ['cơm 50k ngày 15', '2026-12-15'], ['cơm 50k ngày 28', '2026-11-28'], ['cơm 50k 3/12', '2026-12-03'], ['cơm 50k 3/2/2025', '2025-02-03'], ['cơm 50k 3 ngày trước', '2026-12-19']]) {
    const entry = one(text); assert.equal(entry.date, date, text); assert.equal(entry.amount, 50000, text); assert.equal(entry.note, 'Cơm', text);
  }
  assert.equal(parseQuick('vé 100k 30/12', book(), '2027-01-05')[0].date, '2026-12-30');
});

test('danh mục và ghi chú', () => {
  for (const [text, category] of [['trà sữa 45k', 'coffee'], ['ăn trưa 45k', 'food'], ['tiền điện 450k', 'housing'], ['tiền điện thoại 100k', 'shopping'], ['đổ xăng 80k', 'transport'], ['vé máy bay 2tr', 'transport'], ['học phí 5tr', 'education'], ['lương tháng 12 12tr', 'salary'], ['bán đồ cũ 200k', 'other-income'], ['mẹ cho 500k', 'other-income'], ['+200k', 'other-income'], ['linh tinh 20k', 'other-expense'], ['mừng cưới 500k', 'gifts'], ['mua sách 120k', 'education'], ['rửa xe 40k', 'transport'], ['ăn với bạn 200k', 'food'], ['mua bàn 500k', 'other-expense'], ['cơm thường 30k', 'food'], ['mua lại áo 50k', 'shopping'], ['đồ cho vợ 90k', 'other-expense'], ['nước 10k', 'food'], ['pho 45k', 'food'], ['luong 12tr', 'salary'], ['thưởng tết 5tr', 'salary'], ['bán sách 50k', 'other-income']])
    assert.equal(one(text).categoryId, category, text);
  assert.equal(one('lương 12tr').type, 'income');
  assert.equal(one('hôm qua grab về nhà 45k').note, 'Grab về nhà');
});

test('ví và chuyển tiền', () => {
  assert.deepEqual((({ accountId, note }) => ({ accountId, note }))(one('ăn tối 200k bằng momo')), { accountId: 'momo', note: 'Ăn tối' });
  assert.deepEqual((({ accountId, note }) => ({ accountId, note }))(one('áo 200k vietcombank')), { accountId: 'bank', note: 'Áo' });
  assert.equal(one('ăn tối 200k tiền mặt').accountId, 'cash');
  const move = one('chuyển 500k từ vietcombank sang tiền mặt');
  assert.deepEqual([move.type, move.accountId, move.transferToAccountId, move.amount], ['transfer', 'bank', 'cash', 500000]);
  assert.deepEqual([one('rút tiền 1tr').accountId, one('rút tiền 1tr').transferToAccountId], ['bank', 'cash']);
  assert.deepEqual([one('nạp momo 200k').accountId, one('nạp momo 200k').transferToAccountId], ['bank', 'momo']);
  assert.equal(one('nạp game 50k').type, 'expense');
  assert.equal(one('chuyển tiền nhà 3tr').type, 'expense');
});

test('nhiều khoản trong một dòng, học từ lần ghi trước, kết quả luôn hợp lệ', () => {
  const list = parseQuick('cà phê 35k, gửi xe 5k; ăn trưa 1,5tr', book(), today);
  assert.deepEqual(list.map(item => item.amount), [35000, 5000, 1500000]);
  assert.deepEqual(parseQuick('cà phê 35, xe 10', book(), today).map(item => item.amount), [35000, 10000]);
  const state = book();
  state.transactions.push({ id: 'a', type: 'expense', amount: 20000, date: '2026-12-01', categoryId: 'gifts', accountId: 'momo', note: 'Mèo', createdAt: '2026-12-01T00:00:00.000Z' });
  const learned = one('mèo 30k', state); assert.deepEqual([learned.categoryId, learned.accountId], ['gifts', 'momo']);
  state.customCategories.push({ id: 'pet', name: 'Thú cưng', type: 'expense', icon: 'more', color: '#13705c' });
  assert.equal(one('thú cưng 30k', state).categoryId, 'pet');
  for (const text of ['cà phê 35k', 'lương 12tr', 'rút tiền 1tr', 'chuyển 5 từ momo sang tiền mặt']) {
    const { ok, source, guessed, ...entry } = one(text, state); assert.ok(ok);
    const next = structuredClone(state); next.transactions.push({ id: 'n', createdAt: '2026-12-22T00:00:00.000Z', ...entry }); assert.doesNotThrow(() => validateState(next), text);
  }
});

test('số dư cuối ngày khớp số dư ví', () => {
  const state = createDemoState(today);
  const all = ledgerDays(state, state.transactions);
  assert.equal(all[0].closing, allTimeBalance(state));
  for (let i = 1; i < all.length; i++) assert.equal(all[i].closing, all[i - 1].closing - all[i - 1].income + all[i - 1].expense);
  assert.equal(ledgerDays(state, state.transactions, 'ewallet')[0].closing, accountBalance(state, 'ewallet'));
});

test('so cùng kỳ, mức mỗi ngày, kể lại tháng, kế hoạch để dành', () => {
  const state = book(), add = (id, date, amount, categoryId = 'food', type = 'expense') => state.transactions.push({ id, type, amount, date, categoryId, accountId: 'cash', note: id, createdAt: `${date}T00:00:00.000Z` });
  assert.equal(samePointComparison(state, '2026-12', today), null);
  add('a', '2026-11-10', 100000); add('b', '2026-11-30', 900000); add('c', '2026-12-05', 150000); add('d', '2026-12-05', 50000); add('e', '2026-12-20', 60000);
  assert.deepEqual((({ before, now }) => [before, now])(samePointComparison(state, '2026-12', today)), [100000, 260000]);
  assert.equal(dailyAllowance(state, '2026-12', today), null);
  state.budgets.push({ id: 'x', month: '2026-12', categoryId: 'food', amount: 1260000 }, { id: 'y', month: '2026-11', categoryId: 'coffee', amount: 5 }, { id: 'z', month: '2026-11', categoryId: 'food', amount: 5 });
  assert.deepEqual(dailyAllowance(state, '2026-12', today), { left: 1000000, daysLeft: 10, perDay: 100000 });
  assert.deepEqual(budgetsToCopy(state, '2026-12').map(item => item.id), ['y']);
  const story = monthStory(state, '2026-12', today);
  assert.equal(story.quiet, 20); assert.equal(story.peak.day, 5); assert.equal(story.frequent.count, 3); assert.equal(story.biggest.id, 'c');
  assert.equal(monthStory(state, '2026-11', today).quiet, 19, 'không tính những ngày trước lần ghi đầu tiên');
  assert.equal(monthStory(state, '2027-01', today).counted, 0);
  assert.equal(recentMonths(state, '2026-12').length, 6); assert.equal(recentMonths(state, '1900-02').length, 2);
  assert.deepEqual(goalPlan({ target: 12000000, saved: 0, deadline: '2027-05-30' }, today), { missing: 12000000, months: 6, monthly: 2000000, late: false });
  assert.equal(goalPlan({ target: 10, saved: 10, deadline: '2020-01-01' }, today).missing, 0);
  assert.equal(goalPlan({ target: 10, saved: 1, deadline: '2020-01-01' }, today).late, true);
  state.transactions.push(...Array.from({ length: 3 }, (_, i) => ({ id: `f${i}`, type: 'expense', amount: 35000, date: `2026-12-1${i}`, categoryId: 'coffee', accountId: 'cash', note: 'Cà phê', createdAt: '2026-12-10T00:00:00.000Z' })));
  assert.deepEqual(frequentEntries(state, today).map(item => [item.note, item.amount]), [['Cà phê', 35000]]);
});
