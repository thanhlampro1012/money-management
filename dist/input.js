/** VND has no fractional unit in this ledger. Accept familiar grouping and
 * Vietnamese shorthand (35k, 1,5tr, 1.5m, 35k+15k) without ever interpreting
 * a Vietnamese thousands separator as a decimal point. */
const MAX_ADDITION_TERMS = 20;
const MAX_SAFE_BIGINT = BigInt(Number.MAX_SAFE_INTEGER);
const UNIT_POWERS = Object.freeze({
  k: 3,
  tr: 6,
  trieu: 6,
  m: 6,
  ty: 9,
  ti: 9,
});

function normalizeVi(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase();
}

function parseSingleVndTerm(raw, { allowSign = true } = {}) {
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/\s*(?:VND|₫|đ)\s*$/iu, '')
    .trim();
  if (!cleaned) throw new Error('Hãy nhập số tiền.');

  let sign = 1n;
  let body = cleaned;
  if (body[0] === '+' || body[0] === '-') {
    if (!allowSign) {
      throw new Error('Phép cộng chỉ hỗ trợ các số dương, ví dụ 35k+15k.');
    }
    sign = body[0] === '-' ? -1n : 1n;
    body = body.slice(1);
    if (!body || /^[\s+-]/.test(body)) {
      throw new Error('Nhập số tiền nguyên, ví dụ 85.000, 35k, 1,5tr hoặc 35k+15k.');
    }
  }

  const unitMatch = body.match(/^(.+?)\s*(k|tr|triệu|trieu|m|tỷ|ty|tỉ|ti)$/iu);
  let scaled;
  if (unitMatch) {
    const numberPart = unitMatch[1].trim();
    const unitKey = normalizeVi(unitMatch[2]);
    const power = UNIT_POWERS[unitKey];
    if (/^\d+$/.test(numberPart)) {
      scaled = BigInt(numberPart) * (10n ** BigInt(power));
    } else {
      const decimalMatch = numberPart.match(/^(\d+)[.,](\d+)$/);
      if (!decimalMatch) {
        throw new Error('Nhập số tiền nguyên, ví dụ 85.000, 35k, 1,5tr hoặc 35k+15k.');
      }
      const [, intPart, fracPart] = decimalMatch;
      // Reject sub-VND fractions and ambiguous 3-digit k fractions (e.g. 1.500k).
      if (fracPart.length > power || (power === 3 && fracPart.length === 3)) {
        throw new Error('Số tiền viết tắt phải quy ra số nguyên đồng và không gây nhầm dấu ngăn cách nghìn.');
      }
      scaled = BigInt(intPart) * (10n ** BigInt(power)) + BigInt(fracPart.padEnd(power, '0'));
    }
  } else if (/^\d+$/.test(body)) {
    scaled = BigInt(body);
  } else if (/^\d{1,3}([., ])\d{3}(?:\1\d{3})*$/.test(body)) {
    scaled = BigInt(body.replace(/[., ]/g, ''));
  } else {
    throw new Error('Nhập số tiền nguyên, ví dụ 85.000, 35k, 1,5tr hoặc 35k+15k. Không dùng số thập phân rời hay ký hiệu e.');
  }

  if (scaled > MAX_SAFE_BIGINT) {
    throw new Error('Số tiền vượt quá giới hạn tính toán chính xác.');
  }
  return sign * scaled;
}

export function parseVndAmount(value, { min = -1000000000000, max = 1000000000000 } = {}) {
  const text = String(value ?? '').trim().replace(/[\u00a0\u202f]/g, ' ').trim();
  if (!text) throw new Error('Hãy nhập số tiền.');

  let total;
  if (text.indexOf('+', 1) !== -1) {
    if (text[0] === '+' || text[0] === '-') {
      throw new Error('Biểu thức cộng chỉ hỗ trợ các khoản dương, ví dụ 35k+15k.');
    }
    const parts = text.split('+');
    if (parts.length > MAX_ADDITION_TERMS) {
      throw new Error(`Biểu thức cộng hỗ trợ tối đa ${MAX_ADDITION_TERMS} khoản.`);
    }
    total = 0n;
    for (const part of parts) {
      if (!part.trim()) throw new Error('Biểu thức cộng không hợp lệ. Ví dụ đúng: 35k+15k.');
      total += parseSingleVndTerm(part, { allowSign: false });
      if (total > MAX_SAFE_BIGINT) {
        throw new Error('Tổng số tiền vượt quá giới hạn tính toán chính xác.');
      }
    }
  } else {
    total = parseSingleVndTerm(text, { allowSign: true });
  }

  const amount = Number(total);
  if (!Number.isSafeInteger(amount) || amount < min || amount > max) {
    throw new Error(`Số tiền phải từ ${new Intl.NumberFormat('vi-VN').format(min)} đến ${new Intl.NumberFormat('vi-VN').format(max)} đồng.`);
  }
  return Object.is(amount, -0) ? 0 : amount;
}

export function formatVndInput(value) {
  if (value === '' || value === null || value === undefined) return '';
  return new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 0 }).format(parseVndAmount(value));
}

const AMOUNT_TOKEN = '(?:\\d{1,3}(?:[.,]\\d{3})+|\\d+(?:[.,]\\d+)?)(?:\\s*(?:k|tr|triệu|trieu|m|tỷ|ty|tỉ|ti|vnd|₫|đ))?';
const QUICK_AMOUNT_RE = new RegExp(
  `(^|[\\s(])(\\+?${AMOUNT_TOKEN}(?:\\s*\\+\\s*${AMOUNT_TOKEN})*)(?=$|[\\s,.;)!?])`,
  'giu',
);

const CATEGORY_KEYWORDS = Object.freeze([
  ['coffee', ['ca phe', 'cafe', 'cf', 'tra sua', 'tra chanh', 'matcha', 'highlands', 'phuc long', 'starbucks']],
  ['food', ['an uong', 'an sang', 'an trua', 'an toi', 'bua sang', 'bua trua', 'bua toi', 'di cho', 'sieu thi', 'thuc pham', 'do an', 'banh mi', 'bun', 'pho', 'com', 'lau', 'nuong', 'nhau', 'tra da', 'an']],
  ['housing', ['thue nha', 'tien nha', 'dien nuoc', 'tien dien', 'tien nuoc', 'internet', 'wifi', 'chung cu', 'gui xe', 'dien', 'nuoc', 'gas']],
  ['transport', ['do xang', 'xanh sm', 'xe buyt', 've may bay', 've xe', 'sua xe', 'rua xe', 'cau duong', 'grab', 'taxi', 'xang', 'di chuyen']],
  ['shopping', ['mua sam', 'quan ao', 'do dung', 'my pham', 'shopee', 'lazada', 'tiki', 'giay', 'dep', 'tui', 'mua']],
  ['health', ['suc khoe', 'benh vien', 'nha khoa', 'bac si', 'bao hiem y te', 'the thao', 'kham', 'thuoc', 'gym']],
  ['education', ['hoc tap', 'khoa hoc', 'hoc phi', 'tieng anh', 'sach', 'hoc']],
  ['entertainment', ['giai tri', 'xem phim', 'du lich', 'karaoke', 'netflix', 'spotify', 'phim', 'game', 'nhac']],
  ['gifts', ['qua tang', 'sinh nhat', 'mung cuoi', 'li xi', 'cuoi', 'bieu', 'tang', 'qua']],
  ['salary', ['luong', 'thuong', 'phu cap', 'hoa hong']],
  ['freelance', ['lam them', 'freelance', 'du an', 'day them', 'nhan viec']],
  ['investment', ['dau tu', 'co tuc', 'chung khoan', 'co phieu', 'lai tiet kiem', 'vang']],
  ['other-income', ['thu nhap', 'hoan tien', 'ban do', 'duoc cho', 'duoc tang', 'thu']],
]);

const WALLET_PREPOSITIONS = new Set(['bang', 'tu', 'vao', 'qua', 'vi', 'tai']);

function cleanToken(token) {
  return normalizeVi(token).replace(/^[,.;:()!?-]+|[,.;:()!?-]+$/g, '');
}

function findTokenSequence(normTokens, phraseTokens) {
  if (!phraseTokens.length || phraseTokens.length > normTokens.length) return -1;
  for (let i = 0; i <= normTokens.length - phraseTokens.length; i++) {
    let matched = true;
    for (let j = 0; j < phraseTokens.length; j++) {
      if (normTokens[i + j] !== phraseTokens[j]) { matched = false; break; }
    }
    if (matched) return i;
  }
  return -1;
}

function walletAliases(account) {
  const name = normalizeVi(account.name);
  const aliases = [name];
  if (name.includes('ngan hang') || account.icon === 'bank') {
    aliases.push('ngan hang', 'bank', 'chuyen khoan', 'ck', 'atm', 'the');
  }
  if (name.includes('tien mat') || account.id === 'cash' || account.icon === 'wallet') {
    aliases.push('tien mat', 'cash', 'tm');
  }
  if (name.includes('vi dien tu') || account.icon === 'smartphone' || account.icon === 'phone') {
    aliases.push('vi dien tu', 'ewallet', 'momo', 'zalopay', 'vnpay');
  }
  return [...new Set(aliases.filter(Boolean))];
}

function matchWallet(tokens, accounts) {
  if (!tokens.length || !Array.isArray(accounts) || !accounts.length) {
    return { account: null, remainingTokens: tokens };
  }
  const normTokens = tokens.map(cleanToken);
  const candidates = [];
  // Prefer exact normalized account names before short aliases.
  for (const acc of accounts) {
    const exact = normalizeVi(acc.name).split(/\s+/).filter(Boolean);
    if (exact.length) candidates.push({ account: acc, phrase: exact, priority: 2 });
  }
  for (const acc of accounts) {
    for (const alias of walletAliases(acc)) {
      const phrase = alias.split(/\s+/).filter(Boolean);
      if (phrase.length) candidates.push({ account: acc, phrase, priority: 1 });
    }
  }
  candidates.sort((a, b) => b.priority - a.priority || b.phrase.length - a.phrase.length);

  for (const candidate of candidates) {
    const index = findTokenSequence(normTokens, candidate.phrase);
    if (index === -1) continue;
    let start = index;
    const end = index + candidate.phrase.length;
    if (start > 0 && WALLET_PREPOSITIONS.has(normTokens[start - 1])) start -= 1;
    const stripped = [...tokens.slice(0, start), ...tokens.slice(end)];
    return {
      account: candidate.account,
      remainingTokens: stripped.length ? stripped : tokens,
    };
  }
  return { account: null, remainingTokens: tokens };
}

function matchCategory(tokens, categories, explicitIncome) {
  const usable = (Array.isArray(categories) ? categories : [])
    .filter(c => c && (c.type === 'expense' || c.type === 'income'));
  const byId = new Map(usable.map(c => [c.id, c]));
  const normTokens = tokens.map(cleanToken);

  // 1. Direct match against any built-in or custom category name (longest first).
  const byName = [...usable]
    .map(c => ({ category: c, phrase: normalizeVi(c.name).split(/\s+/).filter(Boolean) }))
    .filter(item => item.phrase.length > 0)
    .sort((a, b) => b.phrase.length - a.phrase.length);

  let matched = null;
  for (const item of byName) {
    if (findTokenSequence(normTokens, item.phrase) !== -1) {
      matched = item.category;
      break;
    }
  }

  // 2. Keyword match for familiar Vietnamese phrases.
  if (!matched) {
    let best = null;
    for (const [categoryId, phrases] of CATEGORY_KEYWORDS) {
      const category = byId.get(categoryId);
      if (!category) continue;
      for (const phraseText of phrases) {
        const phrase = phraseText.split(/\s+/).filter(Boolean);
        if (findTokenSequence(normTokens, phrase) !== -1) {
          if (!best || phrase.length > best.length) {
            best = { category, length: phrase.length };
          }
        }
      }
    }
    if (best) matched = best.category;
  }

  if (explicitIncome) {
    if (matched?.type === 'income') return { type: 'income', category: matched };
    const fallbackIncome = byId.get('other-income') || usable.find(c => c.type === 'income') || null;
    return { type: 'income', category: fallbackIncome };
  }
  if (matched) return { type: matched.type, category: matched };
  const fallbackExpense = byId.get('other-expense') || usable.find(c => c.type === 'expense') || null;
  return { type: 'expense', category: fallbackExpense };
}

/** Parse a 1-line Vietnamese transaction entry such as "cà phê 35k" or
 * "lương 25tr ngân hàng" into structured form defaults without side effects. */
export function parseQuickTransaction(input, { categories = [], accounts = [] } = {}) {
  const raw = String(input ?? '').replace(/[\u00a0\u202f]/g, ' ').trim();
  if (!raw) return null;

  let bestMatch = null;
  QUICK_AMOUNT_RE.lastIndex = 0;
  for (const match of raw.matchAll(QUICK_AMOUNT_RE)) {
    const prefix = match[1];
    const token = match[2];
    const start = match.index + prefix.length;
    const end = start + token.length;
    let amount;
    try {
      amount = parseVndAmount(token, { min: 1, max: 1_000_000_000_000 });
    } catch {
      continue;
    }
    const explicitIncome = token.startsWith('+');
    const hasUnitOrExpr = /[kmt₫đ+.,]|tr|triệu|trieu|tỷ|ty|tỉ|ti|vnd/iu.test(token);
    const score = hasUnitOrExpr ? 3 : amount >= 1000 ? 2 : 1;
    // Prefer higher-confidence amount tokens; break ties toward the rightmost amount.
    if (!bestMatch || score >= bestMatch.score) {
      bestMatch = { amount, explicitIncome, start, end, score };
    }
  }

  if (!bestMatch) {
    return {
      ok: false,
      error: 'Chưa nhận ra số tiền hợp lệ (ví dụ: 35k, 1,5tr, 85.000 hoặc 35k+15k).',
    };
  }

  const remainingText = `${raw.slice(0, bestMatch.start)} ${raw.slice(bestMatch.end)}`
    .replace(/\s+/g, ' ')
    .trim();
  const tokens = remainingText ? remainingText.split(/\s+/).filter(Boolean) : [];
  const { account, remainingTokens } = matchWallet(tokens, accounts);
  const { type, category } = matchCategory(remainingTokens, categories, bestMatch.explicitIncome);
  const note = remainingTokens
    .join(' ')
    .replace(/^[,.;:–—-]+|[,.;:–—-]+$/g, '')
    .trim();

  return {
    ok: true,
    type,
    amount: bestMatch.amount,
    categoryId: category?.id || '',
    categoryName: category?.name || '',
    accountId: account?.id || null,
    accountName: account?.name || null,
    note,
  };
}
