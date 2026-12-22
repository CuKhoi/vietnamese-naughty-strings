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
function isDuplicate(text) { return names.some(name => name === text); }
function sortNames() { names.sort(); }
function parseField(field, text) {
  if (field === 'name') {
    requireValue(/^[a-zA-ZÀ-ỹ\s]+$/.test(text) && text.length <= 50);
    return { name: text, nameUpper: text.toUpperCase(),
      namePlain: text.normalize('NFD').replace(/[\u0300-\u036f]/g, ''),
      nameLength: text.length, nameShort: text.slice(0, limit) };
  }
  if (field === 'phone') {
    requireValue(/^0\d{9}$/.test(text));
    return { phone: '+84' + text.slice(1) };
  }
  if (field === 'id') {
    const id = String(Number(text));
    requireValue(/^\d{12}$/.test(id));
    const code = Number(id[3]);
    return { id, province: id.slice(0, 3), gender: code % 2 ? 'female' : 'male',
      birth_year: 1900 + Math.floor(code / 2) * 100 + Number(id.slice(4, 6)) };
  }
  if (field === 'birthDate' || field === 'appointmentUtc') {
    const date = new Date(text);
    requireValue(!Number.isNaN(date.getTime()));
    return { [field]: field === 'birthDate' ? date.toISOString().slice(0, 10) : date.toISOString().replace('.000Z', 'Z') };
  }
  if (field === 'address') {
    const parts = text.split(',').map(part => part.trim());
    requireValue(parts.length === 4);
    const [detail, commune, district, addressProvince] = parts;
    return { detail, commune, district, addressProvince };
  }
  const deposit = parseFloat(text);
  requireValue(Number.isFinite(deposit));
  return { deposit };
}
