import test from 'node:test';
import assert from 'node:assert/strict';
import { parseVndAmount, formatVndInput, parseQuickTransaction } from '../dist/input.js';
import { CATEGORIES } from '../dist/finance.js';

test('Vietnamese grouping never turns 85.000 VND into 85 VND', () => {
  for (const text of ['85000', '85.000', '85,000', '85 000', '85\u00a0000', '85\u202f000', '85.000 ₫', '85.000 VND', '85.000 đ']) assert.equal(parseVndAmount(text), 85000);
  assert.equal(parseVndAmount('1.250.000'), 1250000);
  assert.equal(parseVndAmount('-1.250.000'), -1250000);
  assert.equal(parseVndAmount('+2,000'), 2000);
});

test('ambiguous fractions, mixed grouping, exponents and incomplete values fail', () => {
  for (const text of ['', ' ', '1.5', '1,50', '1.000,000', '1 00', '12.34.567', '1e5', '0x100', 'Infinity', 'NaN', '100abc', '--100', '1..000', '.000', '100.0000']) assert.throws(() => parseVndAmount(text), Error, text);
});

test('zero, negative balances, range bounds and overflow have explicit rules', () => {
  assert.equal(parseVndAmount('0'), 0);
  assert.equal(Object.is(parseVndAmount('-0'), -0), false);
  assert.equal(parseVndAmount('1.000.000.000.000'), 1000000000000);
  assert.throws(() => parseVndAmount('1.000.000.000.001'));
  assert.throws(() => parseVndAmount('9007199254740993'));
  assert.throws(() => parseVndAmount('-1000', {min: 0}));
  assert.throws(() => parseVndAmount('0', {min: 1}));
  assert.equal(parseVndAmount('1', {min: 1}), 1);
});

test('formatted edit values round-trip exactly', () => {
  for (const amount of [0, 1, 85, 85000, 1250000, -650000, 1000000000000]) assert.equal(parseVndAmount(formatVndInput(amount)), amount);
  assert.equal(formatVndInput(''), '');
});

test('Vietnamese shorthand amounts and simple + additions parse to exact integer VND', () => {
  assert.equal(parseVndAmount('35k'), 35000);
  assert.equal(parseVndAmount('35K'), 35000);
  assert.equal(parseVndAmount('35 k'), 35000);
  assert.equal(parseVndAmount('35k đ'), 35000);
  assert.equal(parseVndAmount('1,5k'), 1500);
  assert.equal(parseVndAmount('1.25k'), 1250);
  assert.equal(parseVndAmount('-50k'), -50000);
  assert.equal(parseVndAmount('1,5tr'), 1500000);
  assert.equal(parseVndAmount('1.5tr'), 1500000);
  assert.equal(parseVndAmount('1.5m'), 1500000);
  assert.equal(parseVndAmount('1,15tr'), 1150000);
  assert.equal(parseVndAmount('25tr'), 25000000);
  assert.equal(parseVndAmount('1,25 triệu'), 1250000);
  assert.equal(parseVndAmount('1,5tỷ'), 1500000000);
  assert.equal(parseVndAmount('35k+15k'), 50000);
  assert.equal(parseVndAmount('35k + 15k + 5.000'), 55000);
  assert.equal(parseVndAmount('1,5tr + 250k'), 1750000);
});

test('invalid shorthand decimals, ambiguous k separators and malformed expressions are rejected', () => {
  for (const bad of [
    '35.1234k', '1.500k', '1.1234567tr', '.5k', 'k', 'tr', 'm',
    '35k+', '+35k+15k', '-35k+15k', '35k++15k', '35k + ', '35k+-15k',
    '35k-15k', '35k*2', '1.000,5tr', '1000001tr', '(35k+15k)',
  ]) {
    assert.throws(() => parseVndAmount(bad), Error, bad);
  }
});

test('1-line quick transaction parser resolves Vietnamese type, amount, category, wallet and note', () => {
  const accounts = [
    { id: 'bank', name: 'Tài khoản ngân hàng', icon: 'bank' },
    { id: 'cash', name: 'Tiền mặt', icon: 'wallet' },
    { id: 'momo', name: 'MoMo', icon: 'smartphone' },
  ];
  const categories = [...CATEGORIES, { id: 'tuition', name: 'Học phí', type: 'expense', icon: 'book', color: '#123abc' }];

  assert.equal(parseQuickTransaction('   ', { categories, accounts }), null);

  const coffee = parseQuickTransaction('cà phê 35k', { categories, accounts });
  assert.equal(coffee.ok, true);
  assert.equal(coffee.type, 'expense');
  assert.equal(coffee.amount, 35000);
  assert.equal(coffee.categoryId, 'coffee');
  assert.equal(coffee.accountId, null);
  assert.equal(coffee.note, 'cà phê');

  const salary = parseQuickTransaction('lương 25tr ngân hàng', { categories, accounts });
  assert.equal(salary.ok, true);
  assert.equal(salary.type, 'income');
  assert.equal(salary.amount, 25000000);
  assert.equal(salary.categoryId, 'salary');
  assert.equal(salary.accountId, 'bank');
  assert.equal(salary.note, 'lương');

  const sumLunch = parseQuickTransaction('ăn trưa 35k+15k tiền mặt', { categories, accounts });
  assert.equal(sumLunch.ok, true);
  assert.equal(sumLunch.type, 'expense');
  assert.equal(sumLunch.amount, 50000);
  assert.equal(sumLunch.categoryId, 'food');
  assert.equal(sumLunch.accountId, 'cash');
  assert.equal(sumLunch.note, 'ăn trưa');

  const quantityAndPrice = parseQuickTransaction('2 ly cà phê 70k', { categories, accounts });
  assert.equal(quantityAndPrice.ok, true);
  assert.equal(quantityAndPrice.amount, 70000);
  assert.equal(quantityAndPrice.categoryId, 'coffee');
  assert.equal(quantityAndPrice.note, '2 ly cà phê');

  const dateAndAmount = parseQuickTransaction('12/11 ăn trưa 85k', { categories, accounts });
  assert.equal(dateAndAmount.ok, true);
  assert.equal(dateAndAmount.amount, 85000);

  const customCatAndWallet = parseQuickTransaction('đóng học phí 1,5tr MoMo', { categories, accounts });
  assert.equal(customCatAndWallet.ok, true);
  assert.equal(customCatAndWallet.categoryId, 'tuition');
  assert.equal(customCatAndWallet.accountId, 'momo');
  assert.equal(customCatAndWallet.amount, 1500000);

  const plusIncome = parseQuickTransaction('+500k thưởng tết', { categories, accounts });
  assert.equal(plusIncome.ok, true);
  assert.equal(plusIncome.type, 'income');
  assert.equal(plusIncome.amount, 500000);
  assert.equal(plusIncome.categoryId, 'salary');

  const missingAmount = parseQuickTransaction('cà phê sáng', { categories, accounts });
  assert.equal(missingAmount.ok, false);
  const badShorthand = parseQuickTransaction('cà phê 1.500k', { categories, accounts });
  assert.equal(badShorthand.ok, false);
});
