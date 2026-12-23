/** Hiểu một câu ghi tiền tiếng Việt: "cà phê 35k", "hôm qua grab 45k", "lương 12tr".
 *  Không gọi mạng, không đoán bừa: thiếu số tiền thì trả ok:false để người dùng bổ sung. */
import { getCategories, isValidDate } from './finance.js';

const MAX = 1000000000000;
const L = '(?<![\\p{L}\\p{N}])', R = '(?![\\p{L}\\p{N}])';
const re = (body, flags = 'u') => new RegExp(L + '(?:' + body + ')' + R, flags);

/** Bỏ dấu từng ký tự, giữ nguyên độ dài để vị trí khớp với câu gốc. */
export function fold(text) {
  return Array.from(String(text ?? '').normalize('NFC')).map(char => {
    const plain = char.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace('đ', 'd');
    return plain.length === char.length ? plain : char;
  }).join('');
}

const UNIT = { k: 1e3, ng: 1e3, nghin: 1e3, ngan: 1e3, tr: 1e6, trieu: 1e6, cu: 1e6, m: 1e6, ty: 1e9, ti: 1e9 };
const UNITS = 'nghin|ngan|ng|k|trieu|tr|cu|m|ty|ti';
const SHORT = `(\\d+)(?:[.,](\\d{1,3}))?\\s?(${UNITS})(?:\\s?(\\d{1,3}))?(?:\\s?(?:dong|vnd|d|₫))?`;
const GROUPED = '(\\d{1,3}(?:[., ]\\d{3})+|\\d{4,13})(?:\\s?(?:dong|vnd|d|₫))?';

function shortValue(match) {
  const unit = UNIT[match[3]];
  let value = Number(match[1]) * unit;
  if (match[2]) value += Number(`0.${match[2]}`) * unit;
  // "1tr2" là 1.200.000; "1tr250" là 1.250.000; "1 tỷ 2" là 1.200.000.000.
  if (match[4]) value += Number(`0.${match[4]}`) * unit;
  return Math.round(value);
}

/** Cho ô số tiền thường: "85k" thành "85000". Chữ không nhận ra được trả lại nguyên vẹn. */
export function expandMoney(text) {
  const match = fold(text).trim().match(new RegExp(`^${SHORT}$`, 'u'));
  return match ? String(shortValue(match)) : text;
}

const iso = date => `${String(date.getUTCFullYear()).padStart(4, '0')}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
export function shiftDate(day, offset) {
  const date = new Date(`${day}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + offset); return iso(date);
}
export const weekday = day => new Date(`${day}T00:00:00Z`).getUTCDay();

function findDate(plain, today) {
  let match;
  if ((match = plain.match(re('hom nay|bua nay')))) return [match, today];
  if ((match = plain.match(re('(?:hom|bua) kia')))) return [match, shiftDate(today, -2)];
  if ((match = plain.match(re('(?:hom|bua|toi|sang|trua|chieu|dem) qua')))) return [match, shiftDate(today, -1)];
  if ((match = plain.match(re('(\\d{1,2}) ngay truoc')))) return [match, shiftDate(today, -Number(match[1]))];
  if ((match = plain.match(re('(?:ngay )?(\\d{1,2})/(\\d{1,2})(?:/(\\d{4}))?')))) {
    const day = year => `${year}-${match[2].padStart(2, '0')}-${match[1].padStart(2, '0')}`;
    let value = day(match[3] || today.slice(0, 4));
    if (!match[3] && isValidDate(value) && value > shiftDate(today, 31)) value = day(String(Number(today.slice(0, 4)) - 1).padStart(4, '0'));
    if (isValidDate(value)) return [match, value];
  }
  if ((match = plain.match(re('(?:ngay|hom|mung|mong) (\\d{1,2})')))) {
    const number = Number(match[1]);
    // Số ngày lớn hơn hôm nay được hiểu là của tháng trước gần nhất có ngày đó.
    for (let back = 0; back < 62; back++) { const day = shiftDate(today, -back); if (Number(day.slice(8)) === number) return [match, day]; }
  }
  if ((match = plain.match(re('(?:thu (?:([2-7])|(hai|ba|tu|nam|sau|bay))|(chu nhat|cn))(?: truoc| tuan truoc)?')))) {
    const target = match[3] ? 0 : match[1] ? Number(match[1]) - 1 : { hai: 1, ba: 2, tu: 3, nam: 4, sau: 5, bay: 6 }[match[2]];
    const back = (weekday(today) - target + 7) % 7;
    return [match, shiftDate(today, -(back + (/truoc$/.test(match[0]) && back === 0 ? 7 : 0)))];
  }
  return null;
}

function findAmount(plain) {
  const short = [...plain.matchAll(new RegExp(`(?<![\\p{L}\\p{N}.,])${SHORT}${R}`, 'gu'))];
  if (short.length) { const match = short.at(-1); return [match, shortValue(match)]; }
  const grouped = [...plain.matchAll(new RegExp(`(?<![\\p{L}\\p{N}.,])${GROUPED}${R}`, 'gu'))];
  if (grouped.length) { const match = grouped.at(-1); return [match, Number(match[1].replace(/\D/g, ''))]; }
  // "cà phê 35" trong lời nói hằng ngày là 35 nghìn. Phần xem trước luôn ghi rõ số đã hiểu.
  const bare = [...plain.matchAll(re('(\\d{1,3})(?:\\s?d)?', 'gu'))];
  if (bare.length) { const match = bare.at(-1); return [match, Number(match[1]) * 1000]; }
  return null;
}

/** Từ dài hơn thắng từ ngắn hơn: "tiền điện thoại" không bị nhận là "tiền điện".
 *  Từ viết có dấu ở đây chỉ khớp đúng dấu ("bán" khác "bạn", "thưởng" khác "thường"),
 *  trừ khi cả câu được gõ không dấu. */
const WORDS = {
  coffee: 'ca phe|cafe|cf|cfe|bac xiu|tra sua|tra dao|tra chanh|highlands|phuc long|katinat|starbucks|sinh to|nuoc mia|nuoc ep',
  food: 'an|an sang|an trua|an toi|an vat|com|com tam|phở|bun|bun bo|bun cha|banh mi|mi cay|mi quang|hu tieu|xoi|cháo|lẩu|nướng|nhậu|bia|chợ|di cho|sieu thi|thịt|cá|rau|trai cay|hoa qua|sữa|trứng|gạo|mi tom|gia vi|banh|kem|chè|pizza|ga ran|shopeefood|nước|nuoc suoi|bach hoa xanh|winmart|do an|bua sang|bua trua|bua toi',
  housing: 'nhà|tien nha|thue nha|tien tro|trọ|điện|tien dien|tien nuoc|wifi|internet|mạng|gas|chung cu|phi quan ly|sua nha|rác|giat ui|giat do|dien nuoc',
  transport: 'grab|xe om|taxi|xăng|do xang|gui xe|giu xe|xe buyt|xe bus|ve xe|ve tau|ve may bay|may bay|rua xe|sua xe|thay nhot|cau duong|gojek|xanh sm|tàu|metro|bao duong xe|dat xe',
  shopping: 'quan ao|áo|quần|giày|dép|túi|balo|shopee|lazada|tiki|tiktok shop|my pham|kem chong nang|dau goi|bot giat|do dung|mua sam|mua do|dien thoai|tai nghe|op lung|noi that|mũ|váy',
  health: 'thuốc|kham|kham benh|bac si|benh vien|nha khoa|răng|vitamin|gym|tap gym|bao hiem|xet nghiem|kinh mat|cat toc|spa',
  education: 'hoc phi|sách|mua sach|vở|bút|khoa hoc|hoc them|tieng anh|photo|in tai lieu|le phi thi|tai lieu',
  entertainment: 'phim|xem phim|ve phim|cgv|netflix|spotify|youtube|game|nap game|karaoke|du lich|chơi|concert|bida|steam|ve so',
  gifts: 'quà|mung cuoi|dam cuoi|sinh nhat|li xi|phung dieu|tu thien|biếu|mua hoa|hoa hong|thoi noi',
  salary: 'lương|tien luong|thưởng|tien thuong|thuong tet|luong thuong',
  freelance: 'lam them|part time|parttime|freelance|tien cong|du an|nhuan but|tien hoa hong',
  investment: 'lãi|tien lai|co tuc|lai tiet kiem|ban co phieu|lai ngan hang',
  'other-income': 'bán|ban do|ban sach|hoan tien|duoc cho|duoc tang|nhan tien|me cho|bo cho|ba me cho|trung thuong|thu no|duoc li xi',
};
const INCOME = new Set(['salary', 'freelance', 'investment', 'other-income']);
const DICTIONARY = Object.entries(WORDS).flatMap(([id, words]) => words.split('|').map(word => ({ id, word, exact: fold(word) !== word, test: re(word), plain: re(fold(word)) })))
  .sort((a, b) => b.word.length - a.word.length);

/** `text` còn dấu, viết thường; `plain` đã bỏ dấu; câu gõ không dấu thì chỉ xét `plain`. */
const hits = (item, text, plain) => item.exact && text !== plain ? item.test.test(text) : item.plain.test(plain);

const has = (plain, phrase) => phrase && plain.match(re(phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
const kind = account => account.icon === 'bank' ? 'bank' : ['smartphone', 'phone'].includes(account.icon) ? 'phone' : 'cash';
const ALIASES = { bank: 'chuyen khoan|ck|ngan hang|quet the|banking', phone: 'momo|zalopay|zalo pay|vnpay|shopeepay|vi dien tu', cash: 'tien mat|tm' };

function matchAccounts(plain, accounts) {
  const found = [];
  for (const account of [...accounts].sort((a, b) => b.name.length - a.name.length)) {
    const match = has(plain, fold(account.name));
    if (match && !found.some(item => match.index < item.end && match.index + match[0].length > item.index)) found.push({ account, index: match.index, end: match.index + match[0].length });
  }
  for (const [type, words] of Object.entries(ALIASES)) {
    const match = plain.match(re(words)); if (!match) continue;
    if (found.some(item => match.index < item.end && match.index + match[0].length > item.index)) continue;
    const account = accounts.find(item => kind(item) === type && has(fold(item.name), match[0])) || accounts.find(item => kind(item) === type);
    if (account && !found.some(item => item.account.id === account.id)) found.push({ account, index: match.index, end: match.index + match[0].length });
  }
  return found.sort((a, b) => a.index - b.index);
}

const tidy = text => {
  const clean = text.replace(/\s+/g, ' ').replace(/^[\s,.;:+-]+|[\s,;:+-]+$/g, '').trim();
  return clean ? clean[0].toLocaleUpperCase('vi') + clean.slice(1) : '';
};

function parseOne(source, state, today) {
  let text = source.normalize('NFC').trim();
  const plus = /^\+/.test(text); if (plus) text = text.slice(1).trim();
  const cut = (index, length) => { text = `${text.slice(0, index)} ${text.slice(index + length)}`; };
  let date = today;
  const dated = findDate(fold(text), today);
  if (dated) { date = dated[1]; cut(dated[0].index, dated[0][0].length); }
  const money = findAmount(fold(text));
  let amount = 0;
  if (money) { amount = money[1]; cut(money[0].index, money[0][0].length); }

  const plain = fold(text), wallets = matchAccounts(plain, state.accounts);
  const moving = /^\s*(chuyen|rut|nap|gui tiet kiem)(?![\p{L}\p{N}])/u.exec(plain);
  let type, categoryId, accountId, transferToAccountId;
  if (moving && state.accounts.length > 1 && !has(plain, 'nap game')) {
    const bank = state.accounts.find(item => kind(item) === 'bank'), cash = state.accounts.find(item => kind(item) === 'cash');
    if (wallets.length >= 2) [accountId, transferToAccountId] = [wallets[0].account.id, wallets[1].account.id];
    else if (moving[1] === 'rut' && bank && cash) [accountId, transferToAccountId] = [wallets[0] && kind(wallets[0].account) !== 'cash' ? wallets[0].account.id : bank.id, cash.id];
    else if (moving[1] === 'nap' && wallets.length === 1 && bank && bank.id !== wallets[0].account.id) [accountId, transferToAccountId] = [bank.id, wallets[0].account.id];
    if (accountId && transferToAccountId && accountId !== transferToAccountId) { type = 'transfer'; categoryId = 'transfer'; }
    else { accountId = undefined; transferToAccountId = undefined; }
  }
  if (type !== 'transfer' && wallets.length) {
    const wallet = wallets.at(-1); accountId = wallet.account.id;
    // Chỉ cắt tên ví khỏi ghi chú khi người dùng nói rõ "bằng / từ / qua / vào ví…" hoặc đặt ở cuối câu.
    const before = plain.slice(0, wallet.index).match(/(?:^|\s)((?:bang|tu|qua|vao|trong|tra|dung)?\s*(?:vi\s*)?)$/u);
    const rest = plain.slice(0, wallet.index).trim();
    if (rest && (before?.[1].trim() || !plain.slice(wallet.end).trim())) {
      const start = wallet.index - (before ? before[1].length : 0); cut(start, wallet.end - start);
    }
  }
  const note = tidy(text), key = fold(note);
  const past = key && state.transactions.filter(item => item.type !== 'transfer' && fold(item.note) === key)
    .sort((a, b) => b.date.localeCompare(a.date) || String(b.createdAt).localeCompare(String(a.createdAt)))[0];
  const categories = getCategories(state);
  if (!type) {
    if (past && (!plus || past.type === 'income')) categoryId = past.categoryId;
    if (!categoryId) {
      const custom = categories.filter(item => item.type !== 'transfer' && has(key, fold(item.name))).sort((a, b) => b.name.length - a.name.length)[0];
      const words = DICTIONARY.filter(item => (!plus || INCOME.has(item.id)) && hits(item, note.normalize('NFC').toLocaleLowerCase('vi'), key));
      // "tiền lương tháng 12" và "thưởng" thắng những từ chi tiêu ngắn nằm trong cùng câu.
      const word = words[0];
      categoryId = custom && (!word || custom.name.length >= word.word.length) ? custom.id : word?.id;
      if (plus && categoryId && categories.find(item => item.id === categoryId)?.type !== 'income') categoryId = undefined;
    }
    categoryId ||= plus ? 'other-income' : 'other-expense';
    type = categories.find(item => item.id === categoryId)?.type || 'expense';
    if (!accountId) {
      const recent = [...state.transactions].filter(item => item.type === type).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))[0];
      accountId = [past?.accountId, recent?.accountId, state.accounts[0]?.id].find(id => state.accounts.some(item => item.id === id));
    }
  }
  const entry = { type, amount, date, categoryId, accountId, note };
  if (type === 'transfer') entry.transferToAccountId = transferToAccountId;
  return { ...entry, source: source.trim(), ok: amount > 0 && amount <= MAX, guessed: categoryId === 'other-expense' || categoryId === 'other-income' };
}

/** Một dòng có thể có nhiều khoản, cách nhau bằng dấu phẩy, chấm phẩy hoặc xuống dòng. */
export function parseQuick(text, state, today) {
  return String(text ?? '').split(/[;\n]+|,(?!\d)|(?<=\D),/u).map(part => part.trim()).filter(Boolean).slice(0, 12).map(part => parseOne(part, state, today));
}

/** Những khoản hay lặp lại trong 60 ngày, để chạm một lần là xong. */
export function frequentEntries(state, today, limit = 4) {
  const since = shiftDate(today, -60), groups = new Map();
  for (const item of state.transactions) {
    if (item.type !== 'expense' || !item.note || item.date < since || item.date > today) continue;
    const key = fold(item.note), group = groups.get(key) || { note: item.note, count: 0, last: '', amount: 0 };
    group.count++;
    if (item.date >= group.last) { group.last = item.date; group.amount = item.amount; group.note = item.note; }
    groups.set(key, group);
  }
  return [...groups.values()].filter(item => item.count > 1).sort((a, b) => b.count - a.count || b.last.localeCompare(a.last)).slice(0, limit);
}
