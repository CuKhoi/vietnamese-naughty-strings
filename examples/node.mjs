// Run: node examples/node.mjs
import { readFileSync } from 'node:fs';

const file = new URL('../dist/vietnamese-naughty-strings.json', import.meta.url);
const cases = JSON.parse(readFileSync(file, 'utf8'));

// Replace this with the function you want to test.
const acceptsName = name => /^[a-zA-ZÀ-ỹ\s]+$/.test(name);

for (const { id, input, why, check } of cases) {
  if (check?.op !== 'valid_name') continue;
  if (acceptsName(input) !== check.expected) console.log(`${id}  ${input}\n    ${why}`);
}
