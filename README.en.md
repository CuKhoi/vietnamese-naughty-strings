# Does your software accept the name H'Hen Niê?

[Tiếng Việt](README.md)

![The same sign-up form twice: the broken one rejects the name H'Hen Niê and gets 30 of 97 cases right; the fixed one gets 97 of 97](demo/images/bia.png)

`vietnamese-naughty-strings` is a set of 170 Vietnamese strings that often break software: names, diacritics, addresses, phone numbers, citizen IDs, plates, money, dates. Every case says **why it breaks things**. 111 cases have a **correct result** with sources; the other 59 depend on the product and list reasonable ways to handle them.

The picture shows a real run. The 97 cases that fit a field on the form were typed into both versions through a browser. The other 73 are not counted, because the form has nowhere to test them or because they have no single right answer.

## Two-minute start

You need Node 20 or later. Nothing to install.

```sh
git clone https://github.com/CuKhoi/vietnamese-naughty-strings.git
cd vietnamese-naughty-strings
node examples/node.mjs
```

It prints the names that a familiar validation pattern wrongly rejects or wrongly accepts, and why. Open `examples/node.mjs`, replace `acceptsName` with your own function and run it again. Explanations print in Vietnamese; use the `why_en` field for English.

| To test | See |
|---|---|
| A JavaScript function | [`examples/node.mjs`](examples/node.mjs) |
| A Python function | [`examples/python_example.py`](examples/python_example.py), run with `python3 examples/python_example.py` |
| A web page in a browser | [`examples/signup.spec.mjs`](examples/signup.spec.mjs), using Playwright |
| Just the data | [`dist/vietnamese-naughty-strings.json`](dist/vietnamese-naughty-strings.json) or [`.txt`](dist/vietnamese-naughty-strings.txt), one string per line |

The Playwright example also needs `npm install` and `npx playwright install chromium`, then `npx playwright test`.

## Let Claude Code check your project

In Claude Code:

```
/plugin marketplace add CuKhoi/vietnamese-naughty-strings
/plugin install vietnamese-naughty-strings@vietnamese-naughty-strings
```

Open your project and type: `check this project with Vietnamese data`.

The skill finds code that handles names, addresses, money and dates, runs it on your machine, and reports the file, line, failing case and fix. Reproduced bugs and mere suspicions are listed separately. It does not send data to live sites.

## Some of the bugs covered

| String | Familiar code | Wrong result |
|---|---|---|
| `H'Hen Niê` | `/^[a-zA-ZÀ-ỹ\s]+$/.test(s)` | rejected |
| `Hòa` (NFC) and `Hòa` (NFD) | `a === b` | `false` |
| `Đặng Đình Đức` | `s.normalize("NFD")`, then delete U+0300 to U+036F | `Đang Đinh Đuc` |
| `Đạt, Dũng, Em, An, Ánh` | `.sort()` | `Ánh` lands after `Em` |
| `1.500.000` | `parseFloat(s)` | `1.5` |

NFC and NFD are two ways to store accented letters in Unicode. NFC stores `ò` as one code point; NFD stores `o` plus a separate accent. They look identical but compare as different strings.

## What a case looks like

```json
{
  "id": "unicode-002",
  "category": "unicode",
  "input": "Đặng Đình Đức",
  "escaped": "\\u0110\\u1EB7ng \\u0110\\u00ECnh \\u0110\\u1EE9c",
  "why": "...",
  "why_en": "The usual trick is NFD followed by deleting combining marks, but Đ/đ has no decomposition, so the Đ stays behind.",
  "level": "fact",
  "check": { "op": "strip_marks", "expected": "Dang Dinh Duc" },
  "sources": [{ "title": "Unicode Character Database: UnicodeData.txt", "url": "https://www.unicode.org/Public/UCD/latest/ucd/UnicodeData.txt" }]
}
```

- `level: "fact"`: backed by a law, standard or document. Has a `check` with the correct result. `expected: null` means the input must be rejected.
- `level: "choice"`: depends on the product. No single answer, only `options` and `options_en` listing reasonable ways to handle it. Do not count these as bugs.

| Category | Cases | Covers |
|---|---|---|
| `name` | 32 | ethnic minority names, apostrophes ' and ’, very short, very long and blank names |
| `unicode` | 44 | NFC/NFD, Đ/đ, two tone-placement styles, case, sorting, diacritic removal, length, cutting, file names from a Mac, legacy TCVN3 and VNI encodings |
| `address` | 25 | two-level addresses since 1 July 2025, old three-level addresses, house numbers with /, abbreviations such as Q1 and TP.HCM |
| `identity` | 22 | phone numbers, citizen IDs, vehicle plates |
| `money` | 25 | 1.500.000, 1,5 triệu, 1tr5, ₫/đ/VND, amounts in words |
| `datetime` | 22 | dd/mm/yyyy, the ambiguous 03/04, UTC+7, lunar dates |

| `op` | Expected result |
|---|---|
| `same_text` (`other`) | whether the two strings are canonically equivalent |
| `nfc`, `upper`, `lower`, `strip_marks` | the converted string |
| `length` | letters (graphemes), code points, UTF-16 units, UTF-8 bytes |
| `truncate` (`max`) | the first `max` letters |
| `sort` (`others`) | the list in Vietnamese order |
| `valid_name` | whether the name should be accepted |
| `round_trip` | the string, unchanged after saving and reading |
| `parse_money` | whole dong, as an integer |
| `parse_date`, `to_utc` | ISO date, UTC time |
| `phone_e164`, `parse_citizen_id`, `parse_plate`, `split_address` (`levels`) | the parsed parts |

The full structure is in the [JSON Schema](schema/cases.schema.json).

## Safe use

- **Never call or text any phone number in this set.** We found no Vietnamese range reserved for testing, so the numbers may belong to real people. Turn off SMS sending before you test.
- Citizen IDs are made up. Plates may match real vehicles.
- Ethnic minority names combine clan names and gender markers from the sources with common given names, and are not meant to refer to anyone. H'Hen Niê is used only as an example of an apostrophe, with no personal details.
- Test only on your own machine or a staging environment.
- Reading gender and birth year from a citizen ID follows Decree 137/2015. We found no later document that republishes the code table.
- Boundaries and rules change. The data was researched in December 2026; cases with sources link to them so you can check again.

## Checks and contributions

`npm test` checks the schema, ids and escapes, then recomputes every expected result with two separately written implementations, one in Node and one in Python (3.11 or later). `npm run demo` reruns the demo and retakes the picture; it needs Playwright as above.

Adding a case takes about five minutes: see [CONTRIBUTING.md](CONTRIBUTING.md) (in Vietnamese; English contributions are welcome) or open a "Suggest a case" issue.

## Credits

Inspired by the [Big List of Naughty Strings](https://github.com/minimaxir/big-list-of-naughty-strings) by Max Woolf. The data here was written separately and is not copied from that project.

[MIT](LICENSE) licensed. The font in `demo/fonts` is Be Vietnam Pro, under the [SIL OFL 1.1](demo/fonts/OFL.txt).
