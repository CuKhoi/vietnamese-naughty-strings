const form = document.querySelector('form');
const names = [];
const shortParam = new URLSearchParams(location.search).get('short');
const limit = shortParam !== null && /^\d+$/.test(shortParam) ? Number(shortParam) : 12;
const labels = {
  name: 'Họ và tên', nameUpper: 'In trên thẻ', namePlain: 'Tên không dấu',
  nameLength: 'Số ký tự', nameShort: 'Tên rút gọn',
  phone: 'Điện thoại', id: 'Số căn cước', province: 'Mã tỉnh', gender: 'Giới tính', birth_year: 'Năm sinh',
  birthDate: 'Ngày sinh', appointmentUtc: 'Giờ hẹn (UTC)', detail: 'Số nhà, đường',
  commune: 'Xã / phường', district: 'Quận / huyện', addressProvince: 'Tỉnh / thành phố', deposit: 'Tiền cọc (đồng)',
};
const hints = {
  name: 'Họ tên không hợp lệ.', phone: 'Số điện thoại không hợp lệ.', id: 'Số căn cước không hợp lệ.',
  birthDate: 'Ngày sinh không hợp lệ.', appointmentUtc: 'Giờ hẹn không hợp lệ.',
  address: 'Địa chỉ không hợp lệ.', deposit: 'Số tiền không hợp lệ.',
};
function showStatus(kind, message) {
  const status = document.getElementById('status');
  status.className = `status ${kind}`;
  status.textContent = message;
  status.hidden = false;
}
function showError(field, message) {
  const count = form.querySelectorAll('[aria-invalid]').length + 1;
  showStatus('bad', `Chưa lưu được. Có ${count} mục cần sửa.`);
  document.getElementById(field + '-error').textContent = message;
  form.elements[field].setAttribute('aria-invalid', 'true');
}
form.addEventListener('submit', event => {
  event.preventDefault();
  document.querySelectorAll('.error').forEach(node => { node.textContent = ''; });
  form.querySelectorAll('input').forEach(node => node.removeAttribute('aria-invalid'));
  const result = document.getElementById('result');
  result.hidden = true;
  const values = Object.fromEntries(new FormData(form));
  if (!Object.values(values).some(value => value.length)) {
    showError('name', 'Vui lòng điền ít nhất một mục.');
    return;
  }
  const output = {};
  let invalid = false;
  for (const [field, text] of Object.entries(values)) {
    if (!text.length) continue;
    try {
      Object.assign(output, parseField(field, text));
    } catch {
      showError(field, hints[field]);
      invalid = true;
    }
  }
  if (invalid) return;
  if (values.name && isDuplicate(values.name)) {
    showError('name', 'Khách này đã có');
    return;
  }
  if (values.name) names.push(values.name);
  sortNames();
  document.getElementById('customers').replaceChildren(...names.map(name => {
    const li = document.createElement('li');
    li.textContent = name;
    return li;
  }));
  const dl = result.querySelector('dl');
  dl.replaceChildren();
  for (const [key, value] of Object.entries(output)) {
    const dt = document.createElement('dt');
    dt.textContent = labels[key];
    const dd = document.createElement('dd');
    dd.dataset.out = key;
    dd.textContent = key === 'gender' ? (value === 'female' ? 'Nữ' : 'Nam') : String(value);
    dl.append(dt, dd);
  }
  result.hidden = false;
  showStatus('good', values.name ? `Đã lưu hồ sơ của ${values.name}.` : 'Đã lưu hồ sơ.');
});
function requireValue(condition) {
  if (!condition) throw new Error('Invalid field');
}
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
    return null;
  }
  return Number(value);
}

function utcDate(year, month, day, hour = 0, minute = 0, second = 0) {
  const date = new Date(0);
  date.setUTCFullYear(year, month - 1, day);
  date.setUTCHours(hour, minute, second, 0);
  const actual = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate(),
    date.getUTCHours(), date.getUTCMinutes(), date.getUTCSeconds()];
  return year >= 1 && actual.every((value, i) => value === [year, month, day, hour, minute, second][i]) ? date : null;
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

const segmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });
const collator = new Intl.Collator('vi');
const graphemes = text => [...segmenter.segment(text)].map(part => part.segment);
function isDuplicate(text) { return names.some(name => name.normalize('NFC') === text.normalize('NFC')); }
function sortNames() { names.sort(collator.compare); }
function parseField(field, text) {
  // Names keep their original form until each output is computed; the rest is matched against NFC words.
  if (field !== 'name') text = text.normalize('NFC');
  if (field === 'name') {
    requireValue(/\p{L}/u.test(text) && /^[\p{L}\p{M} .\-'’ʼ]+$/u.test(text));
    return { name: text.normalize('NFC'), nameUpper: text.toUpperCase(),
      namePlain: text.normalize('NFD').replace(/\p{Mn}/gu, '').replaceAll('đ', 'd').replaceAll('Đ', 'D').normalize('NFC'),
      nameLength: graphemes(text).length, nameShort: graphemes(text).slice(0, limit).join('') };
  }
  if (field === 'phone') {
    let phone = text.replace(/[ .()\-]/g, '');
    if (phone.startsWith('+84')) {
      phone = phone.slice(3);
      if (/^\+84[ .\-]*\(0\)/.test(text)) phone = phone.slice(1);
    } else if (phone.startsWith('84')) phone = phone.slice(2);
    else if (phone.startsWith('0')) phone = phone.slice(1);
    else throw new Error('Invalid phone');
    requireValue(/^(?:[35789][0-9]{8}|2[0-9]{9})$/.test(phone));
    return { phone: '+84' + phone };
  }
  if (field === 'id') {
    requireValue(/^[0-9]{12}$/.test(text));
    const code = Number(text[3]);
    return { id: text, province: text.slice(0, 3), gender: code % 2 ? 'female' : 'male',
      birth_year: 1900 + Math.floor(code / 2) * 100 + Number(text.slice(4, 6)) };
  }
  if (field === 'birthDate') {
    const match = text.match(/^([0-9]{1,2})([/.-])([0-9]{1,2})\2([0-9]{4})$/);
    const written = text.match(/^ngày ([0-9]{1,2}) tháng ([0-9]{1,2}) năm ([0-9]{4})$/u);
    const date = match ? utcDate(Number(match[4]), Number(match[3]), Number(match[1]))
      : written ? utcDate(Number(written[3]), Number(written[2]), Number(written[1])) : null;
    requireValue(date);
    return { birthDate: date.toISOString().slice(0, 10) };
  }
  if (field === 'appointmentUtc') return { appointmentUtc: toUtc(text) };
  if (field === 'address') {
    const parts = text.split(',').map(part => part.trim());
    // Guesses levels from free text; a real product should offer a picker backed by the official list.
    if (/^việt nam$/iu.test(parts.at(-1))) parts.pop();
    requireValue(parts.length >= 2);
    const district = /^(?:(?:quận|huyện|thị xã|thành phố|q|h|tx|tp)(?=[\s.])|q\d)/iu.test(parts.at(-2));
    const levels = district ? 3 : 2;
    requireValue(parts.length >= levels && parts.slice(-levels).every(Boolean));
    const output = { detail: parts.slice(0, -levels).join(', '), commune: parts.at(-levels) };
    if (levels === 3) output.district = parts.at(-2);
    output.addressProvince = parts.at(-1);
    return output;
  }
  const deposit = parseMoney(text);
  requireValue(deposit !== null);
  return { deposit };
}
