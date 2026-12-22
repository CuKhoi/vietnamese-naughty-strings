"""Build the dataset without changing the spelling or normalization of any value."""

import argparse
import json
from pathlib import Path
import re
import sys
import tomllib
import unicodedata as ud

ROOT = Path(__file__).resolve().parents[1]
CATEGORIES = ("name", "unicode", "address", "identity", "money", "datetime")


def validate_source(text, filename):
    case_id = "source"
    for number, line in enumerate(text.splitlines(), 1):
        match = re.match(r'\s*id\s*=\s*"([^"]+)"', line)
        if match:
            case_id = match[1]
        for char in line:
            category = ud.category(char)
            if (category.startswith("M") or category == "Cf"
                    or (category == "Zs" and char != " ")):
                raise ValueError(
                    f"{filename}:{number} [{case_id}]: raw U+{ord(char):04X}; use a Unicode escape"
                )
        if ud.normalize("NFC", line) != line:
            raise ValueError(f"{filename}:{number} [{case_id}]: raw text is not NFC")


def read_source(path):
    text = path.read_bytes().decode("utf-8")
    validate_source(text, path)
    return tomllib.loads(text)


def escape(value):
    result = []
    for char in value:
        if char in '\\"':
            result.append("\\" + char)
        elif " " <= char <= "~":
            result.append(char)
        else:
            units = char.encode("utf-16-be")
            result.extend(f"\\u{int.from_bytes(units[i:i + 2], 'big'):04X}"
                          for i in range(0, len(units), 2))
    return "".join(result)


def generate(root=ROOT):
    source_file = root / "data/sources.toml"
    sources = read_source(source_file)
    cases = []
    for category in CATEGORIES:
        path = root / f"data/{category}.toml"
        for raw in read_source(path)["case"]:
            case_id = raw.get("id", "missing id")
            if not isinstance(case_id, str) or not re.fullmatch(re.escape(category) + r"-[0-9]{3}", case_id):
                raise ValueError(f"{path} [{case_id}]: id must be {category}-NNN")
            case = {"id": case_id, "category": category, "input": raw["input"],
                    "escaped": escape(raw["input"])}
            for key in ("why", "why_en", "level", "check", "options", "options_en"):
                if key in raw:
                    case[key] = raw[key]
            # TOML has no null: `reject = true` means the input must be refused.
            if case.get("check", {}).get("reject") is True:
                case["check"] = {k: v for k, v in case["check"].items() if k != "reject"} | {"expected": None}
            case["sources"] = []
            for key in raw.get("sources", []):
                if key not in sources:
                    raise ValueError(f"{path} [{case_id}]: unknown source key {key!r}")
                source = sources[key]
                case["sources"].append({"title": source["title"], "url": source["url"]})
            cases.append(case)
    return {
        "vietnamese-naughty-strings.json": (json.dumps(cases, ensure_ascii=False, indent=2) + "\n").encode("utf-8"),
        "vietnamese-naughty-strings.txt": "".join(c["input"] + "\n" for c in cases).encode("utf-8"),
    }


def readme(text, cases):
    """Refresh the case counts, so adding a case never means editing a README."""
    count = lambda key, value: sum(case[key] == value for case in cases)
    rules = [(rf"(`{name}`\)? \| )\d+", count("category", name)) for name in dict.fromkeys(case["category"] for case in cases)]
    rules += [(r"(\*\*|a set of )\d+(?= (?:mẫu tiếng Việt|Vietnamese strings))", len(cases)),
              (r"(`fact`, |breaks things\*\*\. )\d+(?= (?:mẫu|cases))", count("level", "fact")),
              (r"(`choice`, |the other )\d+(?= (?:mẫu|depend))", count("level", "choice"))]
    for pattern, number in rules:
        text, found = re.subn(pattern, rf"\g<1>{number}", text)
        if found != 1:
            raise ValueError(f"README: expected one match for {pattern}, found {found}")
    return text


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--check", action="store_true", help="compare dist without writing")
    args = parser.parse_args()
    try:
        outputs = generate()
        cases = json.loads(outputs["vietnamese-naughty-strings.json"])
        outputs = {f"dist/{name}": content for name, content in outputs.items()}
        for name in ("README.md", "README.en.md"):
            outputs[name] = readme((ROOT / name).read_text(encoding="utf-8"), cases).encode()
        different = []
        for name, content in outputs.items():
            path = ROOT / name
            if args.check:
                if not path.exists() or path.read_bytes() != content:
                    different.append(name)
            else:
                path.parent.mkdir(exist_ok=True)
                path.write_bytes(content)
        if different:
            raise ValueError("generated files differ: " + ", ".join(different))
    except (ValueError, OSError, KeyError) as error:
        print(f"build: {error}", file=sys.stderr)
        return 1
    print("build: dist and README counts are current" if args.check else "build: wrote dist and README counts")
    return 0


if __name__ == "__main__":
    sys.exit(main())
