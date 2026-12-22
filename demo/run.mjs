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
    const mapped = check && mapping[check.op];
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
  const compare = new URL('compare.html', here);
  let html = await readFile(compare, 'utf8');
  for (const [side, result] of Object.entries(results)) {
    const text = `Đúng ${result.passed} trên ${result.passed + result.failed} mẫu`;
    html = html.replace(new RegExp(`(data-count="${side}">)[^<]*`), `$1${text}`);
  }
  await writeFile(compare, html);
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(compare.href);
  for (const side of ['before', 'after']) {
    const frame = page.frameLocator(`iframe[src="${side}.html"]`);
    for (const [field, value] of Object.entries({
      name: "H'Hen Niê",
      appointmentUtc: '15/01/2025 08:30', address: '20A Trần Phú, Phường 1 Bảo Lộc, Tỉnh Lâm Đồng', deposit: '1.500.000 ₫',
    })) await frame.locator(`#${field}`).fill(value);
    await frame.locator('button').click();
  }
  await page.screenshot({ path: fileURLToPath(new URL('screenshot.png', here)) });
  process.exitCode = after.failed > 0 || before.failed === 0 ? 1 : 0;
} catch (error) {
  console.error(error.message);
  if (/executable.*exist|browser.*install/i.test(error.message)) console.error('npm install && npx playwright install chromium');
  process.exitCode = 1;
} finally {
  await browser?.close();
}
