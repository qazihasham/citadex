"""Audit installed package metadata against the licence families in VISION."""

from email.message import Message
from importlib.metadata import Distribution, distributions
import re
import sys
from typing import Iterable, TextIO


ALIASES = {
    "MIT License": "MIT",
    "Apache Software License": "Apache-2.0",
    "Apache 2.0 License": "Apache-2.0",
    "BSD": "BSD-3-Clause",
    "BSD License": "BSD-3-Clause",
    "ISC License (ISCL)": "ISC",
    "Public Domain": "CC0-1.0",
}
ALLOWED = re.compile(
    r"(?:MIT(?:-CMU)?|Apache-2\.0|BSD-[234]-Clause|0BSD|ISC|"
    r"OFL-1\.[01](?:-(?:no-RFN|RFN))?|CC0-1\.0|Unlicense)"
)


def package_licence(metadata: Message) -> tuple[str, bool]:
    """Prefer SPDX expressions, then legacy classifiers, then the licence field.

    Conservatively flag every expression mentioning an unlisted term, even
    when an OR branch might offer an allowed alternative. No legal inference.
    """
    expression = metadata.get("License-Expression")
    if not expression:
        classifiers = [
            value.rsplit(" :: ", 1)[-1]
            for value in metadata.get_all("Classifier", [])
            if value.startswith("License :: ")
            and value != "License :: OSI Approved"
        ]
        expression = " AND ".join(classifiers) or metadata.get("License") or "UNKNOWN"
    expression = expression.strip()
    terms = re.split(r"\s+(?:AND|OR)\s+|[()]", ALIASES.get(expression, expression))
    terms = [term.strip() for term in terms if term.strip()]
    allowed = bool(terms) and all(
        ALLOWED.fullmatch(ALIASES.get(term, term)) is not None for term in terms
    )
    return expression, allowed


def report_licences(packages: Iterable[Distribution], output: TextIO) -> int:
    """Print one row per installed package/version and return the flagged count."""
    rows = set()
    for package in packages:
        licence, allowed = package_licence(package.metadata)
        name = package.metadata.get("Name", "UNKNOWN")
        # Editable installs can be discovered both in site-packages and cwd.
        rows.add((name, package.version, licence, allowed))
    print("package\tversion\tlicence\tstatus", file=output)
    flagged = 0
    for name, version, licence, allowed in sorted(rows, key=lambda row: row[0].lower()):
        label = " ".join(licence.split())
        if len(label) > 200:
            label = label[:197] + "..."
        status = "ALLOWED" if allowed else "REVIEW"
        print(f"{name}\t{version}\t{label}\t{status}", file=output)
        flagged += not allowed
    print(f"Packages: {len(rows)}; flagged: {flagged}", file=output)
    return flagged


def main() -> int:
    return 1 if report_licences(distributions(), sys.stdout) else 0


if __name__ == "__main__":
    raise SystemExit(main())
