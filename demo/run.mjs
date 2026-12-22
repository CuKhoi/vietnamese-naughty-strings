import { readFile, writeFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.error('npm install && npx playwright install chromium');
  process.exit(1);
}
const here = new URL('./', import.meta.url);
const cases = JSON.parse(await readFile(new URL('../dist/vietnamese-naughty-strings.json', here), 'utf8'));
const mapping = {
  valid_name: ['name'], same_text: ['name'], sort: ['name'],
  nfc: ['name', 'name'], upper: ['name', 'nameUpper'],
  strip_marks: ['name', 'namePlain'],
  length: ['name'], truncate: ['name', 'nameShort'],
  phone_e164: ['phone', 'phone'], parse_citizen_id: ['id'],
  parse_date: ['birthDate', 'birthDate'], to_utc: ['appointmentUtc', 'appointmentUtc'],
  split_address: ['address'], parse_money: ['deposit', 'deposit'],
};
async function submit(page, field, text) {
  await page.fill(`#${field}`, text);
  await page.locator('button[type="submit"]').click();
}
async function readOutput(page) {
  return page.locator('#result [data-out]').evaluateAll(nodes =>
    Object.fromEntries(nodes.map(node => [node.dataset.out, node.textContent])));
}
async function checkSide(browser, side) {
  // A fixed zone keeps results.json the same on every machine.
  const page = await browser.newPage({ timezoneId: 'Asia/Ho_Chi_Minh', locale: 'vi-VN' });
  const results = { passed: 0, failed: 0, skipped: 0, cases: [] };
  for (const item of cases) {
    const { check } = item;
    // Duplicate detection is tried on the name field, so file names and districts do not belong there.
    const mapped = check && !(check.op === 'same_text' && /\d/.test(item.input)) && mapping[check.op];
    if (item.level === 'choice' || !mapped) {
      results.skipped++;
      results.cases.push({ id: item.id, status: 'skipped', reason: item.level === 'choice'
        ? 'Product choice; no reference result.'
        : `No form field for ${check?.op ?? 'missing check'}${check?.op === 'round_trip' ? ' (encoding and transport pipeline)' : ''}.` });
      continue;
    }
    let got;
    try {
      const url = new URL(`${side}.html`, here);
      if (check.op === 'truncate') url.searchParams.set('short', check.max);
      await page.goto(url.href);
      const [field, key] = mapped;
      if (check.op === 'same_text') await submit(page, field, check.other);
      if (check.op === 'sort') {
        for (const text of check.others) await submit(page, field, text);
      }
      await submit(page, field, item.input);
      const accepted = await page.locator('#result').isVisible();
      const errors = (await page.locator('.error').allTextContents()).filter(Boolean);
      const out = accepted ? await readOutput(page) : {};
      if (check.op === 'valid_name') got = accepted;
      else if (check.op === 'same_text') {
        const duplicate = errors.includes('Khách này đã có');
        got = duplicate || accepted ? duplicate : { rejected: errors };
      } else if (check.op === 'sort') got = await page.locator('#customers li').allTextContents();
      else if (!accepted) got = errors.length ? null : { error: 'No result or inline error' };
      else if (check.op === 'length') got = Number(out.nameLength);
      else if (check.op === 'parse_citizen_id') got = out.id === item.input
        ? { province: out.province, gender: out.gender === 'Nữ' ? 'female' : 'male', birth_year: Number(out.birth_year) }
        : { id: out.id };
      else if (check.op === 'split_address') {
        got = { detail: out.detail, commune: out.commune };
        if (out.district !== undefined) got.district = out.district;
        got.province = out.addressProvince;
      } else got = check.op === 'parse_money' ? Number(out[key]) : out[key];
    } catch (error) {
      got = { error: error.message };
    }
    // The form shows one count, so only the number of letters is comparable.
    const expected = check.op === 'length' ? check.expected.graphemes : check.expected;
    const passed = isDeepStrictEqual(got, expected);
    results[passed ? 'passed' : 'failed']++;
    results.cases.push({ id: item.id, status: passed ? 'passed' : 'failed', got, expected });
  }
  await page.close();
  return results;
}
async function updateReadmes({ before, after }) {
  const score = ({ cases }, groups) => {
    const run = cases.filter(item => item.status !== 'skipped' && (!groups || groups.includes(item.id.split('-')[0])));
    return `${run.filter(item => item.status === 'passed').length}/${run.length}`;
  };
  const total = before.passed + before.failed;
  const rows = { 'Tên người': 'name', 'Dấu tiếng Việt': 'unicode', 'Địa chỉ': 'address', 'Điện thoại, căn cước': 'identity', 'Tiền': 'money', 'Ngày giờ': 'datetime' };
  const rules = {
    'README.md': [
      ...Object.entries(rows).map(([label, group]) => [new RegExp(`(\\| ${label} \\| )\\d+/\\d+ \\| \\d+/\\d+`), `$1${score(before, [group])} | ${score(after, [group])}`]),
      [/(\| \*\*Tổng\*\* \| ).*/, `$1**${score(before)}** | **${score(after)}** |`],
      [/đúng \d+ trên \d+ mẫu; (.*?)đúng \d+ trên \d+ mẫu/, `đúng ${before.passed} trên ${total} mẫu; $1đúng ${after.passed} trên ${total} mẫu`],
      [/^\d+( mẫu còn lại không tính điểm.*?nên )\d+\/\d+/m, `${before.skipped}$1${score(after)}`],
    ],
    'README.en.md': [
      [/gets \d+ of \d+ cases right; the fixed one gets \d+ of \d+/, `gets ${before.passed} of ${total} cases right; the fixed one gets ${after.passed} of ${total}`],
      [/The \d+ cases that fit/, `The ${total} cases that fit`],
      [/The other \d+ are not counted/, `The other ${before.skipped} are not counted`],
    ],
  };
  for (const [name, list] of Object.entries(rules)) {
    const file = new URL(`../${name}`, here);
    let text = await readFile(file, 'utf8');
    for (const [pattern, value] of list) {
      if (!pattern.test(text)) throw new Error(`${name}: no match for ${pattern}`);
      text = text.replace(pattern, value);
    }
    await writeFile(file, text);
  }
}
async function takePictures(browser, results) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 }, deviceScaleFactor: 2, timezoneId: 'Asia/Ho_Chi_Minh' });
  const record = { name: "H'Hen Niê", appointmentUtc: '15/01/2026 08:30',
    address: '20A Trần Phú, Phường 1 Bảo Lộc, Tỉnh Lâm Đồng', deposit: '1.500.000 ₫' };
  // The cover shows only the top of each form; the comparison stops after the saved record.
  for (const [name, values, height] of [['bia', { name: record.name }, 372], ['so-sanh', record], ['loi-thuong-gap'], ['bao-cao']]) {
    await page.goto(new URL(`${name}.html`, here).href);
    for (const side of values ? ['before', 'after'] : []) {
      const { passed, failed } = results[side];
      await page.locator(`[data-score="${side}"]`).evaluate((node, text) => { node.textContent = text; }, `${passed}/${passed + failed}`);
      const frame = page.frameLocator(`iframe[src="${side}.html"]`);
      for (const [field, value] of Object.entries(values)) await frame.locator(`#${field}`).fill(value);
      await frame.locator('button').click();
      await frame.locator('button').blur();
      const bottom = await frame.locator('main').evaluate(node => (node.querySelector('#result:not([hidden])') ?? node).getBoundingClientRect().bottom + scrollY + 20);
      await page.locator('iframe').evaluateAll((nodes, px) => { for (const node of nodes) node.style.height = `${px}px`; }, height ?? bottom);
      await frame.locator('html').evaluate(() => scrollTo(0, 0));
    }
    await page.mouse.move(0, 0);
    await page.evaluate(() => document.fonts.ready);
    await page.locator('.poster').screenshot({ path: fileURLToPath(new URL(`images/${name}.png`, here)) });
  }
}
let browser;
try {
  browser = await chromium.launch({ headless: true });
  const [before, after] = await Promise.all(['before', 'after'].map(side => checkSide(browser, side)));
  const results = { before, after };
  await writeFile(new URL('results.json', here), JSON.stringify(results, null, 2) + '\n');
  for (const [side, result] of Object.entries(results)) {
    console.log(`${side}: ${result.passed} passed / ${result.failed} failed / ${result.skipped} skipped`);
    for (const item of result.cases) {
      if (item.status === 'failed') console.log(`  ${item.id}: got ${JSON.stringify(item.got)} vs expected ${JSON.stringify(item.expected)}`);
      if (item.status === 'skipped') console.log(`  ${item.id}: skipped — ${item.reason}`);
    }
  }
  await updateReadmes(results);
  await takePictures(browser, results);
  process.exitCode = after.failed > 0 || before.failed === 0 ? 1 : 0;
} catch (error) {
  console.error(error.message);
  if (/executable.*exist|browser.*install/i.test(error.message)) console.error('npm install && npx playwright install chromium');
  process.exitCode = 1;
} finally {
  await browser?.close();
}
