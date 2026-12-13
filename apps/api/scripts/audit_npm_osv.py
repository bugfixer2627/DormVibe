"""Check every version in the pnpm lock, including development and optional packages."""

import json
from pathlib import Path
from urllib.request import Request, urlopen

import yaml

lock = Path(__file__).resolve().parents[3] / "pnpm-lock.yaml"
packages = sorted(yaml.safe_load(lock.read_text(encoding="utf-8"))["packages"])
pairs = [package.rsplit("@", 1) for package in packages]
queries = [{"package": {"ecosystem": "npm", "name": name}, "version": version}
           for name, version in pairs]
request = Request(
    "https://api.osv.dev/v1/querybatch",
    json.dumps({"queries": queries}).encode(),
    headers={"Content-Type": "application/json"},
    method="POST",
)
with urlopen(request, timeout=35) as response:
    results = json.load(response)["results"]
if len(results) != len(pairs):
    raise RuntimeError("The advisory response does not cover the full dependency graph.")

findings = {}
for (name, version), result in zip(pairs, results, strict=True):
    advisories = [entry["id"] for entry in result.get("vulns", [])]
    if advisories:
        findings[f"{name}@{version}"] = advisories
print(json.dumps({"packages": len(pairs), "findings": findings}, indent=2))
raise SystemExit(bool(findings))
