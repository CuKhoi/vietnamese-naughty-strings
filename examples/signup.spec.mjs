// Run: npm install && npx playwright install chromium && npx playwright test
import { test, expect } from 'playwright/test';
import { readFileSync } from 'node:fs';

const read = path => new URL(path, import.meta.url);
const cases = JSON.parse(readFileSync(read('../dist/vietnamese-naughty-strings.json'), 'utf8'));

// Replace with your own page on localhost or staging, never a live site.
const pageUrl = read('../demo/after.html').href;

for (const { id, input, check } of cases.filter(c => c.check?.op === 'valid_name')) {
  test(`${id}: ${input}`, async ({ page }) => {
    await page.goto(pageUrl);
    await page.getByLabel('Họ và tên').fill(input);
    await page.getByRole('button', { name: 'Đăng ký' }).click();
    await expect(page.getByText('Hồ sơ đã lưu')).toBeVisible({ visible: check.expected });
  });
}
