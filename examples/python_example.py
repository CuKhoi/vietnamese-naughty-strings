# Run: python3 examples/python_example.py
import json
from pathlib import Path

file = Path(__file__).parents[1] / "dist/vietnamese-naughty-strings.json"
cases = json.loads(file.read_text(encoding="utf-8"))


# Replace this with the function you want to test.
def parse_money(text):
    try:
        return int(float(text.replace(",", "")))
    except ValueError:
        return None


for case in cases:
    check = case.get("check", {})
    if check.get("op") == "parse_money" and parse_money(case["input"]) != check["expected"]:
        print(f'{case["id"]}  {case["input"]}  expected {check["expected"]}, got {parse_money(case["input"])}')
