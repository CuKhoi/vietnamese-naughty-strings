// Independent Node reference checks using native Unicode and locale facilities.
import { readFileSync } from 'node:fs';
import { isDeepStrictEqual as equal } from 'node:util';

const root = new URL('../', import.meta.url);
const categories = ['name', 'unicode', 'address', 'identity', 'money', 'datetime'];
const segmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });
const collator = new Intl.Collator('vi');
const graphemes = text => [...segmenter.segment(text)].map(part => part.segment);

const units = new Map([
  ['nghìn', 1000n], ['ngàn', 1000n], ['k', 1000n],
  ['triệu', 1000000n], ['tr', 1000000n],
  ['tỷ', 1000000000n], ['tỉ', 1000000000n], ['ty', 1000000000n],
]);
const unitPattern = [...units.keys()].join('|');
const unitRegex = new RegExp(`^\\s*(${unitPattern})`);
const numberRegex = /^(?:[0-9]{1,3}(?:\.[0-9]{3})+|[0-9]+)(?:,[0-9]+)?/;
const currency = '(?:đồng|vnd|vnđ|₫|đ)';

function parseMoney(input) {
  let text = input.normalize('NFC').toLowerCase().trim();
  const sign = text.startsWith('-') ? -1n : 1n;
  if (sign < 0n) text = text.slice(1).trimStart();
  const prefix = text.match(new RegExp(`^${currency}`));
  const suffix = text.match(new RegExp(`${currency}$`));
  if (prefix) text = text.slice(prefix[0].length).trim();
  else if (suffix) text = text.slice(0, suffix.index).trim();
  if (!text) return null;
  let numerator = 0n;
  let denominator = 1n;
  let previous = 10000000000n;
  let count = 0;
  function add(n, d = 1n) {
    numerator = numerator * d + n * denominator;
    denominator *= d;
  }
  while (text) {
    const number = text.match(numberRegex);
    if (!number) return null;
    const [whole, fraction = ''] = number[0].replaceAll('.', '').split(',');
    const scale = 10n ** BigInt(fraction.length);
    const amount = BigInt(whole + fraction);
    let rest = text.slice(number[0].length);
    const match = rest.match(unitRegex);
    if (!match) {
      if (rest.trim() || count) return null;
      add(amount, scale);
      break;
    }
    const unit = units.get(match[1]);
    if (unit >= previous) return null;
    previous = unit;
    count++;
    add(amount * unit, scale);
    rest = rest.slice(match[0].length);
    const half = rest.match(/^\s*rưỡi/);
    if (half) {
      add(unit, 2n);
      rest = rest.slice(half[0].length);
    } else {
      const tail = rest.match(/^([0-9]{1,3})(?![0-9])/);
      if (tail && !unitRegex.test(rest.slice(tail[0].length))) {
        add(BigInt(tail[0]) * unit, 10n ** BigInt(tail[0].length));
        rest = rest.slice(tail[0].length);
      }
    }
    text = rest.trim();
  }
  if (numerator % denominator !== 0n) return null;
  const value = sign * numerator / denominator;
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) {
    throw new Error('money result exceeds exact JSON integer range');
  }
  return Number(value);
}

function utcDate(year, month, day, hour = 0, minute = 0, second = 0) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);
  const actual = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(),
    date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds()];
  return year >= 1 && equal(actual, [year, month, day, hour, minute, second]) ? date : null;
}

const localFormatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Ho_Chi_Minh', numberingSystem: 'latn', hourCycle: 'h23',
  year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit',
});

function localParts(date) {
  const parts = Object.fromEntries(localFormatter.formatToParts(date)
    .filter(part => part.type !== 'literal').map(part => [part.type, Number(part.value)]));
  return [parts.year, parts.month, parts.day, parts.hour, parts.minute, parts.second];
}

function toUtc(text) {
  const match = text.match(/^([0-9]{2})\/([0-9]{2})\/([0-9]{4}) ([0-9]{2}):([0-9]{2})(?::([0-9]{2}))?$/);
  if (!match) throw new Error('invalid local timestamp');
  const [, day, month, year, hour, minute, second = '0'] = match;
  const desired = [year, month, day, hour, minute, second].map(Number);
  const target = utcDate(...desired);
  if (!target) throw new Error('invalid local timestamp');
  let guess = new Date(target);
  // Invert the native time-zone formatter instead of assuming a fixed offset.
  for (let i = 0; i < 4; i++) {
    const local = utcDate(...localParts(guess));
    const difference = target.getTime() - local.getTime();
    if (!difference) return guess.toISOString().replace('.000Z', 'Z');
    guess = new Date(guess.getTime() + difference);
  }
  throw new Error('local timestamp has no resolved time-zone mapping');
}

function recompute(text, check) {
  switch (check.op) {
    case 'same_text': return text.normalize('NFC') === check.other.normalize('NFC');
    case 'nfc': return text.normalize('NFC');
    case 'nfd': return text.normalize('NFD');
    case 'strip_marks': return text.normalize('NFD').replace(/\p{Mn}/gu, '')
      .replaceAll('đ', 'd').replaceAll('Đ', 'D').normalize('NFC');
    case 'upper': return text.toUpperCase();
    case 'lower': return text.toLowerCase();
    case 'length': return {
      graphemes: graphemes(text).length, codepoints: [...text].length,
      utf16: text.length, utf8: Buffer.byteLength(text, 'utf8'),
    };
    case 'truncate': return graphemes(text).slice(0, check.max).join('');
    case 'sort': return [text, ...check.others].sort(collator.compare);
    case 'valid_name': return /\p{L}/u.test(text) && /^[\p{L}\p{M} .\-'’ʼ]+$/u.test(text);
    case 'round_trip': return decodeURIComponent(encodeURIComponent(JSON.parse(
      JSON.stringify(Buffer.from(text, 'utf8').toString('utf8')))));
    case 'parse_money': return parseMoney(text);
    case 'parse_date': {
      const plain = text.normalize('NFC')
        .replace(/^ngày ([0-9]{1,2}) tháng ([0-9]{1,2}) năm ([0-9]{4})$/, '$1/$2/$3');
      const match = plain.match(/^([0-9]{1,2})([/.-])([0-9]{1,2})\2([0-9]{4})$/);
      if (!match) return null;
      const date = utcDate(Number(match[4]), Number(match[3]), Number(match[1]));
      return date ? date.toISOString().slice(0, 10) : null;
    }
    case 'to_utc': return toUtc(text);
    case 'phone_e164': {
      let phone = text.replace(/[ .()\-]/g, '');
      if (phone.startsWith('+84')) {
        phone = phone.slice(3);
        if (/^\+84[ .\-]*\(0\)/.test(text)) phone = phone.slice(1);
      } else if (phone.startsWith('84')) phone = phone.slice(2);
      else if (phone.startsWith('0')) phone = phone.slice(1);
      else return null;
      return /^(?:[35789][0-9]{8}|2[0-9]{9})$/.test(phone) ? '+84' + phone : null;
    }
    case 'parse_plate': {
      const match = text.toUpperCase().replace(/[ .-]/g, '').match(/^(\d{2})([A-HK-NPSTUVXYZ]{1,2})(\d{5})$/);
      return match ? { local: match[1], series: match[2], number: match[3] } : null;
    }
    case 'parse_citizen_id': {
      if (!/^[0-9]{12}$/.test(text)) return null;
      const code = Number(text[3]);
      return { province: text.slice(0, 3), gender: code % 2 ? 'female' : 'male',
        birth_year: 1900 + Math.floor(code / 2) * 100 + Number(text.slice(4, 6)) };
    }
    case 'split_address': {
      const parts = text.split(',').map(part => part.trim());
      if (parts.length < check.levels) return null;
      const result = { detail: parts.slice(0, -check.levels).join(', '), commune: parts.at(-check.levels) };
      if (check.levels === 3) result.district = parts.at(-2);
      result.province = parts.at(-1);
      return result;
    }
    default: throw new Error(`unknown op ${JSON.stringify(check.op)}`);
  }
}

function selfTests() {
  let unknownRejected = false;
  try { recompute('test', { op: 'unknown' }); } catch (error) {
    unknownRejected = error.message.includes('unknown op');
  }
  if (!unknownRejected) throw new Error('unknown op was accepted');
  for (const [text, check, expected] of [
    ['o\u0300', { op: 'nfc' }, 'ò'],
    ['ò', { op: 'nfd' }, 'o\u0300'],
    ['O\u0300', { op: 'lower' }, 'o\u0300'],
    ['o\u0300', { op: 'upper' }, 'O\u0300'],
    ['Đo\u0300', { op: 'strip_marks' }, 'Do'],
    ['o\u0300😀', { op: 'round_trip' }, 'o\u0300😀'],
    ['😀', { op: 'length' }, { graphemes: 1, codepoints: 1, utf16: 2, utf8: 4 }],
    ['a', { op: 'truncate', max: 0 }, ''],
    ['a', { op: 'sort', others: ['A', 'á', 'à', 'ả', 'ã', 'ạ', 'ă', 'â'] }, ['a', 'A', 'à', 'ả', 'ã', 'á', 'ạ', 'ă', 'â']],
    ['A1', { op: 'valid_name' }, false],
    ['29/2/2024', { op: 'parse_date' }, '2024-02-29'],
    ['29/2/2025', { op: 'parse_date' }, null],
    ['3/4-2025', { op: 'parse_date' }, null],
    ['+84 (0)912-345.678', { op: 'phone_e164' }, '+84912345678'],
    ['028 1234 5678', { op: 'phone_e164' }, '+842812345678'],
    ['84912345678', { op: 'phone_e164' }, '+84912345678'],
    ['+840912345678', { op: 'phone_e164' }, null],
    ['001999000001', { op: 'parse_citizen_id' }, { province: '001', gender: 'female', birth_year: 2399 }],
    ['１２３４５６７８９０１２', { op: 'parse_citizen_id' }, null],
    ['12, Ward, District, City', { op: 'split_address', levels: 3 }, { detail: '12', commune: 'Ward', district: 'District', province: 'City' }],
    ['City', { op: 'split_address', levels: 2 }, null],
  ]) {
    if (!equal(recompute(text, check), expected)) {
      throw new Error(`${check.op} self-test failed: ${text}`);
    }
  }
  for (const [text, expected] of [
    ['0', 0], ['1tr5', 1500000], ['1tr25', 1250000], ['1tr250', 1250000],
    ['2 tỷ 300 triệu', 2300000000], ['-1 triệu rưỡi', -1500000],
    ['₫1.500,00', 1500], ['1,0001k', null], ['1.50.000', null], ['', null],
  ]) {
    if (!equal(parseMoney(text), expected)) throw new Error(`money self-test failed: ${text}`);
  }
}

function main() {
  const raw = readFileSync(new URL('dist/vietnamese-naughty-strings.json', root));
  const cases = JSON.parse(raw.toString('utf8'));
  const txt = readFileSync(new URL('dist/vietnamese-naughty-strings.txt', root));
  const failures = [];
  const seen = new Set();
  let executed = 0;
  let decomposed = 0;
  for (const item of cases) {
    const fail = message => failures.push(`${item.id}: ${message}`);
    if (seen.has(item.id)) fail('duplicate id');
    seen.add(item.id);
    try {
      if (JSON.parse('"' + item.escaped + '"') !== item.input) fail('escaped does not decode to input');
      if (Object.hasOwn(item, 'check')) {
        const actual = recompute(item.input, item.check);
        executed++;
        if (!equal(actual, item.check.expected)) {
          fail(`expected mismatch: recomputed ${JSON.stringify(actual)}, data ${JSON.stringify(item.check.expected)}`);
        }
      }
      const units = [...item.escaped.matchAll(/\\u([0-9a-f]{4})/gi)];
      if (units.some(unit => /\p{M}/u.test(String.fromCharCode(parseInt(unit[1], 16))))) {
        // Some letters (ơ + breve) keep a combining mark even in NFC.
        if (item.input !== item.input.normalize('NFC')) decomposed++;
        const bytes = Buffer.from(item.input, 'utf8');
        if (!raw.includes(bytes) || !txt.includes(bytes)) {
          fail('decomposed UTF-8 did not survive');
        }
      }
    } catch (error) {
      fail(error.message);
    }
  }
  if (!decomposed || cases.find(item => item.id === 'unicode-001')?.input !== 'Ho\u0300a') {
    failures.push('NFD: decomposed cases are missing');
  }
  if (!txt.equals(Buffer.from(cases.map(item => item.input + '\n').join(''), 'utf8'))) {
    failures.push('txt: lines differ from inputs in order');
  }
  try { selfTests(); } catch (error) { failures.push(`self-tests: ${error.message}`); }
  console.log(categories.map(category => `${category}: ${cases.filter(item => item.category === category).length}`).join(', '));
  if (failures.length) {
    for (const failure of failures) console.error(`FAIL: ${failure}`);
    return 1;
  }
  console.log(`OK: ${cases.length} cases, ${executed} recomputed`);
  return 0;
}

try {
  process.exitCode = main();
} catch (error) {
  console.error(`FAIL: dataset: ${error.message}`);
  process.exitCode = 1;
}
