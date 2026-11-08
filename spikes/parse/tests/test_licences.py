from email.message import Message
from importlib.metadata import distributions
from io import StringIO
from pathlib import Path

import pytest

from citadex_parse.licences import package_licence


@pytest.mark.parametrize(
    "licence,allowed",
    [
        ("MIT", True),
        ("Apache-2.0 OR BSD-2-Clause", True),
        ("OFL-1.1", True),
        ("ISC", True),
        ("CC0-1.0", True),
        ("BSD-3-Clause AND 0BSD AND MIT", True),
        ("MPL-2.0", False),
        ("Apache-2.0 AND CNRI-Python", False),
        ("MIT AND Zlib", False),
        ("MIT OR GPL-3.0-only", False),
        ("UNKNOWN", False),
    ],
)
def test_package_licence_checks_every_declared_spdx_term(licence: str, allowed: bool) -> None:
    metadata = Message()
    metadata["License-Expression"] = licence
    metadata["Classifier"] = "License :: OSI Approved :: MIT License"
    assert package_licence(metadata) == (licence, allowed)


def test_package_licence_reads_legacy_classifiers() -> None:
    metadata = Message()
    metadata["Classifier"] = "License :: OSI Approved"
    metadata["Classifier"] = "License :: OSI Approved :: BSD License"
    assert package_licence(metadata) == ("BSD License", True)


def test_package_licence_flags_missing_metadata() -> None:
    assert package_licence(Message()) == ("UNKNOWN", False)


def test_package_licence_keeps_proprietary_classifiers_for_review() -> None:
    metadata = Message()
    metadata["Classifier"] = "License :: OSI Approved :: MIT License"
    metadata["Classifier"] = "License :: Other/Proprietary License"
    assert package_licence(metadata) == ("MIT License AND Other/Proprietary License", False)


def test_report_lists_every_package_and_flags_unlisted_licences(tmp_path: Path) -> None:
    from citadex_parse.licences import report_licences

    for name, licence in (("allowed", "MIT"), ("unlisted", "MPL-2.0")):
        info = tmp_path / f"{name}-1.0.dist-info"
        info.mkdir()
        (info / "METADATA").write_text(
            f"Metadata-Version: 2.4\nName: {name}\nVersion: 1.0\nLicense-Expression: {licence}\n",
            encoding="utf-8",
        )
    output = StringIO()
    flagged = report_licences(distributions(path=[str(tmp_path)]), output)

    assert flagged == 1
    assert output.getvalue().splitlines() == [
        "package\tversion\tlicence\tstatus",
        "allowed\t1.0\tMIT\tALLOWED",
        "unlisted\t1.0\tMPL-2.0\tREVIEW",
        "Packages: 2; flagged: 1",
    ]
