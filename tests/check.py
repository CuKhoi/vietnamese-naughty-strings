"""Independent Python reference checks; only the standard library is needed."""

from collections import Counter
from copy import deepcopy
from datetime import date, datetime, timezone
from fractions import Fraction
import json
from pathlib import Path
import re
import runpy
import subprocess
import sys
import tomllib
import unicodedata as ud
from urllib.parse import quote, unquote
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parents[1]
CATEGORIES = ("name", "unicode", "address", "identity", "money", "datetime")


def equal(a, b):
    if type(a) is not type(b):
        return False
    if isinstance(a, dict):
        return a.keys() == b.keys() and all(equal(a[k], b[k]) for k in a)
    if isinstance(a, list):
        return len(a) == len(b) and all(equal(x, y) for x, y in zip(a, b))
    return a == b


KEYWORDS = {"$schema", "type", "properties", "required", "additionalProperties",
            "enum", "const", "minItems", "minLength", "minimum", "pattern", "oneOf", "items"}


def schema_keywords(schema):
    if isinstance(schema, bool):
        return
    unknown = schema.keys() - KEYWORDS
    if unknown:
        raise ValueError(f"unknown schema keywords: {sorted(unknown)}")
    for child in schema.get("properties", {}).values():
        schema_keywords(child)
    for child in schema.get("oneOf", []):
        schema_keywords(child)
    if "items" in schema:
        schema_keywords(schema["items"])


def validate(value, schema, path="$"):
    if isinstance(schema, bool):
        return [] if schema else [f"{path}: forbidden"]
    unknown = schema.keys() - KEYWORDS
    if unknown:
        raise ValueError(f"unknown schema keywords: {sorted(unknown)}")
    errors = []
    types = {"array": list, "object": dict, "string": str, "integer": int, "boolean": bool, "null": type(None)}
    if "type" in schema:
        names = schema["type"] if isinstance(schema["type"], list) else [schema["type"]]
        if not any(type(value) is types[name] for name in names):
            return [f"{path}: expected type {names}"]
    if "const" in schema and not equal(value, schema["const"]):
        errors.append(f"{path}: wrong constant")
    if "enum" in schema and not any(equal(value, option) for option in schema["enum"]):
        errors.append(f"{path}: outside enum")
    if "oneOf" in schema and sum(not validate(value, branch, path) for branch in schema["oneOf"]) != 1:
        errors.append(f"{path}: expected exactly one matching branch")
    if isinstance(value, dict):
        errors.extend(f"{path}.{key}: required" for key in schema.get("required", []) if key not in value)
        properties = schema.get("properties", {})
        for key, child in value.items():
            if key in properties:
                errors.extend(validate(child, properties[key], f"{path}.{key}"))
            elif schema.get("additionalProperties") is False:
                errors.append(f"{path}.{key}: unknown property")
    if isinstance(value, list):
        if len(value) < schema.get("minItems", 0):
            errors.append(f"{path}: too few items")
        for index, child in enumerate(value):
            errors.extend(validate(child, schema.get("items", True), f"{path}[{index}]"))
    if isinstance(value, str):
        if len(value) < schema.get("minLength", 0) or ("pattern" in schema and not re.search(schema["pattern"], value)):
            errors.append(f"{path}: invalid string")
    if type(value) is int and "minimum" in schema and value < schema["minimum"]:
        errors.append(f"{path}: below minimum")
    return errors


def graphemes(text):
    groups = []
    for char in text:
        if ud.category(char).startswith("M") and groups:
            groups[-1] += char
        else:
            groups.append(char)
    return groups


def vi_key(text):
    alphabet = "aăâbcdđeêfghijklmnoôơpqrstuưvwxyz"
    tones = "\u0300\u0309\u0303\u0301\u0323"
    bases, accents, cases = [], [], []
    for group in graphemes(ud.normalize("NFD", text)):
        tone = next((tones.index(c) + 1 for c in group if c in tones), 0)
        base = ud.normalize("NFC", "".join(c for c in group if c not in tones)).lower()
        bases.append(0 if base == " " else alphabet.index(base) + 1 if base in alphabet else 1000 + ord(base[0]))
        accents.append(tone)
        cases.append(0 if group == group.lower() else 1)
    return bases, accents, cases


NUMBER = r"(?:[0-9]{1,3}(?:\.[0-9]{3})+|[0-9]+)(?:,[0-9]+)?"
UNITS = {"nghìn": 1000, "ngàn": 1000, "k": 1000, "triệu": 1000000, "tr": 1000000,
         "tỷ": 1000000000, "tỉ": 1000000000, "ty": 1000000000}
UNIT = "|".join(UNITS)
CURRENCY = r"(?:đồng|vnd|vnđ|₫|đ)"


def parse_money(text):
    text = ud.normalize("NFC", text).lower().strip()
    sign = -1 if text.startswith("-") else 1
    if sign == -1:
        text = text[1:].lstrip()
    prefix = re.match(CURRENCY, text)
    suffix = re.search(CURRENCY + r"$", text)
    if prefix:
        text = text[prefix.end():].strip()
    elif suffix:
        text = text[:suffix.start()].strip()
    if not text:
        return None
    total, previous, count = Fraction(0), 10**10, 0
    while text:
        match = re.match(NUMBER, text)
        if not match:
            return None
        number = Fraction(match[0].replace(".", "").replace(",", "."))
        rest = text[match.end():]
        unit_match = re.match(r"\s*(" + UNIT + ")", rest)
        if not unit_match:
            if rest.strip() or count:
                return None
            total += number
            break
        unit = UNITS[unit_match[1]]
        if unit >= previous:
            return None
        previous, count = unit, count + 1
        total += number * unit
        rest = rest[unit_match.end():]
        half = re.match(r"\s*rưỡi", rest)
        if half:
            total += Fraction(unit, 2)
            rest = rest[half.end():]
        else:
            tail = re.match(r"([0-9]{1,3})(?![0-9])", rest)
            if tail and not re.match(r"\s*(?:" + UNIT + ")", rest[tail.end():]):
                total += Fraction(int(tail[0]), 10 ** len(tail[0])) * unit
                rest = rest[tail.end():]
        text = rest.strip()
    return sign * total.numerator if total.denominator == 1 else None


def recompute(text, check):
    op = check["op"]
    if op == "same_text":
        return ud.normalize("NFC", text) == ud.normalize("NFC", check["other"])
    if op in ("nfc", "nfd"):
        return ud.normalize(op.upper(), text)
    if op == "strip_marks":
        return ud.normalize("NFC", "".join(c for c in ud.normalize("NFD", text) if ud.category(c) != "Mn").translate(str.maketrans("đĐ", "dD")))
    if op == "upper":
        return text.upper()
    if op == "lower":
        return text.lower()
    if op == "length":
        return {"graphemes": sum(not ud.category(c).startswith("M") for c in text), "codepoints": len(text), "utf16": len(text.encode("utf-16-le")) // 2, "utf8": len(text.encode("utf-8"))}
    if op == "truncate":
        return "".join(graphemes(text)[:check["max"]])
    if op == "sort":
        return sorted([text, *check["others"]], key=vi_key)
    if op == "valid_name":
        return any(ud.category(c).startswith("L") for c in text) and all(ud.category(c)[0] in "LM" or c in " -.'’ʼ" for c in text)
    if op == "round_trip":
        return unquote(quote(json.loads(json.dumps(text.encode("utf-8").decode("utf-8"))), safe=""), errors="strict")
    if op == "parse_money":
        return parse_money(text)
    if op == "parse_date":
        text = re.sub(r"^ngày ([0-9]{1,2}) tháng ([0-9]{1,2}) năm ([0-9]{4})$", r"\1/\2/\3", ud.normalize("NFC", text))
        match = re.fullmatch(r"([0-9]{1,2})([/.-])([0-9]{1,2})\2([0-9]{4})", text)
        try:
            return date(int(match[4]), int(match[3]), int(match[1])).isoformat() if match else None
        except ValueError:
            return None
    if op == "to_utc":
        if not re.fullmatch(r"[0-9]{2}/[0-9]{2}/[0-9]{4} [0-9]{2}:[0-9]{2}(?::[0-9]{2})?", text):
            raise ValueError("invalid local timestamp")
        local = datetime.strptime(text, "%d/%m/%Y %H:%M:%S" if text.count(":") == 2 else "%d/%m/%Y %H:%M")
        return local.replace(tzinfo=ZoneInfo("Asia/Ho_Chi_Minh")).astimezone(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")
    if op == "phone_e164":
        phone = re.sub(r"[ .()\-]", "", text)
        if phone.startswith("+84"):
            phone = phone[3:]
            if re.match(r"^\+84[ .\-]*\(0\)", text):
                phone = phone[1:]
        elif phone.startswith("84"):
            phone = phone[2:]
        elif phone.startswith("0"):
            phone = phone[1:]
        else:
            return None
        return "+84" + phone if re.fullmatch(r"(?:[35789][0-9]{8}|2[0-9]{9})", phone) else None
    if op == "parse_plate":
        match = re.fullmatch(r"([0-9]{2})([ABCDEFGHKLMNPSTUVXYZ]{1,2})([0-9]{5})", re.sub(r"[ .-]", "", text).upper())
        return dict(zip(("local", "series", "number"), match.groups())) if match else None
    if op == "parse_citizen_id":
        if not re.fullmatch(r"[0-9]{12}", text):
            return None
        code = int(text[3])
        return {"province": text[:3], "gender": "female" if code % 2 else "male", "birth_year": 1900 + (code // 2) * 100 + int(text[4:6])}
    if op == "split_address":
        parts = [part.strip() for part in text.split(",")]
        levels = check["levels"]
        if len(parts) < levels:
            return None
        result = {"detail": ", ".join(parts[:-levels]), "commune": parts[-levels]}
        if levels == 3:
            result["district"] = parts[-2]
        return {**result, "province": parts[-1]}
    raise ValueError(f"unknown op {op!r}")


def check_cases(cases, schema):
    failures, seen, executed = [], set(), 0
    if not isinstance(cases, list):
        return ["dataset: expected array"], 0
    for case in cases:
        case_id = case.get("id", "missing id") if isinstance(case, dict) else "invalid case"
        errors = validate(case, schema["items"])
        if case_id in seen:
            errors.append("duplicate id")
        seen.add(case_id)
        try:
            if case["id"].split("-")[0] != case["category"]:
                errors.append("id category mismatch")
            if json.loads('"' + case["escaped"] + '"') != case["input"]:
                errors.append("escaped does not decode to input")
            if "check" in case:
                actual = recompute(case["input"], case["check"])
                executed += 1
                if not equal(actual, case["check"]["expected"]):
                    errors.append(f"expected mismatch: recomputed {actual!r}, data {case['check']['expected']!r}")
        except (KeyError, TypeError, ValueError, OverflowError) as error:
            errors.append(str(error))
        failures.extend(f"{case_id}: {error}" for error in errors)
    return failures, executed


def self_tests(cases, schema):
    fact = deepcopy(next(case for case in cases if case["level"] == "fact"))
    choice = deepcopy(next(case for case in cases if case["level"] == "choice"))
    assert any("duplicate id" in error for error in check_cases([fact, fact], schema)[0])
    wrong = deepcopy(fact)
    wrong["check"]["expected"] = {"wrong": True}
    assert any("expected mismatch" in error for error in check_cases([wrong], schema)[0])
    choice["check"] = fact["check"]
    assert check_cases([choice], schema)[0]
    unknown = deepcopy(fact)
    unknown["check"]["op"] = "unknown"
    assert any("unknown op" in error for error in check_cases([unknown], schema)[0])
    build = runpy.run_path(str(ROOT / "scripts/build.py"))
    escaped = build["escape"]('"\\\n😀o\u0300')
    assert escaped == '\\"\\\\\\u000A\\uD83D\\uDE00o\\u0300'
    assert json.loads('"' + escaped + '"') == '"\\\n😀o\u0300'
    try:
        build["validate_source"]('id = "unicode-999"\ninput = "o\u0300"\n', "self-test.toml")
    except ValueError as error:
        assert "unicode-999" in str(error) and "U+0300" in str(error)
    else:
        raise AssertionError("raw combining mark was accepted")
    try:
        validate(None, {"unexpected": True})
    except ValueError:
        pass
    else:
        raise AssertionError("unknown schema keyword was accepted")
    assert not equal(True, 1)
    for text, check, expected in [
        ("o\u0300", {"op": "nfc"}, "ò"),
        ("ò", {"op": "nfd"}, "o\u0300"),
        ("O\u0300", {"op": "lower"}, "o\u0300"),
        ("o\u0300", {"op": "upper"}, "O\u0300"),
        ("Đo\u0300", {"op": "strip_marks"}, "Do"),
        ("o\u0300😀", {"op": "round_trip"}, "o\u0300😀"),
        ("😀", {"op": "length"}, {"graphemes": 1, "codepoints": 1, "utf16": 2, "utf8": 4}),
        ("a", {"op": "truncate", "max": 0}, ""),
        ("a", {"op": "sort", "others": ["A", "á", "à", "ả", "ã", "ạ", "ă", "â"]}, ["a", "A", "à", "ả", "ã", "á", "ạ", "ă", "â"]),
        ("A1", {"op": "valid_name"}, False),
        ("29/2/2024", {"op": "parse_date"}, "2024-02-29"),
        ("29/2/2025", {"op": "parse_date"}, None),
        ("3/4-2025", {"op": "parse_date"}, None),
        ("+84 (0)912-345.678", {"op": "phone_e164"}, "+84912345678"),
        ("028 1234 5678", {"op": "phone_e164"}, "+842812345678"),
        ("84912345678", {"op": "phone_e164"}, "+84912345678"),
        ("+840912345678", {"op": "phone_e164"}, None),
        ("001999000001", {"op": "parse_citizen_id"}, {"province": "001", "gender": "female", "birth_year": 2399}),
        ("１２３４５６７８９０１２", {"op": "parse_citizen_id"}, None),
        ("12, Ward, District, City", {"op": "split_address", "levels": 3}, {"detail": "12", "commune": "Ward", "district": "District", "province": "City"}),
        ("City", {"op": "split_address", "levels": 2}, None),
    ]:
        assert equal(recompute(text, check), expected), (text, check)
    assert validate({**fact, "input": "bad\n"}, schema["items"])
    for text, expected in [("0", 0), ("1tr5", 1500000), ("1tr25", 1250000), ("1tr250", 1250000),
                           ("2 tỷ 300 triệu", 2300000000), ("-1 triệu rưỡi", -1500000),
                           ("₫1.500,00", 1500), ("1,0001k", None), ("1.50.000", None), ("", None)]:
        assert equal(parse_money(text), expected), (text, parse_money(text), expected)
    print("self-tests: caught duplicate id, wrong expected, choice with check, raw combining mark")


def main():
    try:
        schema = json.loads((ROOT / "schema/cases.schema.json").read_text(encoding="utf-8"))
        schema_keywords(schema)
        raw = (ROOT / "dist/vietnamese-naughty-strings.json").read_bytes()
        cases = json.loads(raw)
        failures, executed = check_cases(cases, schema)
        text_bytes = (ROOT / "dist/vietnamese-naughty-strings.txt").read_bytes()
        if text_bytes != "".join(c["input"] + "\n" for c in cases).encode("utf-8"):
            failures.append("txt: lines differ from inputs in order")
        # Compare with the sources directly: build.py --check alone would miss a
        # normalization bug inside build.py itself.
        source = {}
        for category in CATEGORIES:
            for case in tomllib.loads((ROOT / f"data/{category}.toml").read_text(encoding="utf-8"))["case"]:
                source[case["id"]] = case["input"]
        failures += [f"{c['id']}: input differs from data/" for c in cases if source.get(c["id"]) != c["input"]]
        decomposed = 0
        for case in cases:
            units = re.findall(r"\\u([0-9A-Fa-f]{4})", case["escaped"])
            if any(ud.category(chr(int(unit, 16))).startswith("M") for unit in units):
                text = case["input"]
                # Some letters (ơ + breve) keep a combining mark even in NFC.
                decomposed += text != ud.normalize("NFC", text)
                if text.encode("utf-8") not in raw or text.encode("utf-8") not in text_bytes:
                    failures.append(f"{case['id']}: decomposed UTF-8 did not survive")
        if not decomposed or not any(c["id"] == "unicode-001" and c["input"] == "Ho\u0300a" for c in cases):
            failures.append("NFD: decomposed cases are missing")
        result = subprocess.run([sys.executable, str(ROOT / "scripts/build.py"), "--check"], capture_output=True, text=True)
        print((result.stdout + result.stderr).strip())
        if result.returncode:
            failures.append("build: --check failed")
        try:
            self_tests(cases, schema)
        except (AssertionError, StopIteration) as error:
            failures.append(f"self-tests: {error}")
        counts = Counter(c["category"] for c in cases)
        print(", ".join(f"{category}: {counts[category]}" for category in CATEGORIES))
        if failures:
            print("\n".join(f"FAIL: {failure}" for failure in failures), file=sys.stderr)
            return 1
        print(f"OK: {len(cases)} cases, {executed} recomputed")
        return 0
    except (OSError, ValueError, KeyError, TypeError) as error:
        print(f"FAIL: dataset: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
