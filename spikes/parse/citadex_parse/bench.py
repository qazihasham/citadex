"""Measure Docling parsing cost for each local Source."""

import json
import argparse
import os
import shutil
import threading
import time
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from xml.etree import ElementTree
from zipfile import ZipFile

from .parser import FORMATS, parse_directory


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="Measure local Source parsing costs.")
    parser.add_argument("in_dir", type=Path)
    parser.add_argument("out_dir", type=Path)
    args = parser.parse_args(argv)
    results_dir = Path(__file__).resolve().parents[2] / "results"
    json_path, markdown_path = run_benchmark(args.in_dir, args.out_dir, results_dir)
    print(f"Benchmark written to {json_path} and {markdown_path}.")


def _working_set_mb() -> float:
    """Read this process' current resident working set without extra packages."""
    if os.name == "nt":
        import ctypes
        from ctypes import wintypes

        class MemoryCounters(ctypes.Structure):
            _fields_ = [
                ("cb", wintypes.DWORD), ("PageFaultCount", wintypes.DWORD),
                ("PeakWorkingSetSize", ctypes.c_size_t), ("WorkingSetSize", ctypes.c_size_t),
                ("QuotaPeakPagedPoolUsage", ctypes.c_size_t), ("QuotaPagedPoolUsage", ctypes.c_size_t),
                ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t), ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
                ("PagefileUsage", ctypes.c_size_t), ("PeakPagefileUsage", ctypes.c_size_t),
            ]

        counters = MemoryCounters()
        counters.cb = ctypes.sizeof(counters)
        kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
        psapi = ctypes.WinDLL("psapi", use_last_error=True)
        kernel32.GetCurrentProcess.restype = wintypes.HANDLE
        psapi.GetProcessMemoryInfo.argtypes = [wintypes.HANDLE, ctypes.c_void_p, wintypes.DWORD]
        psapi.GetProcessMemoryInfo.restype = wintypes.BOOL
        process = kernel32.GetCurrentProcess()
        if not psapi.GetProcessMemoryInfo(process, ctypes.byref(counters), counters.cb):
            raise ctypes.WinError(ctypes.get_last_error())
        return counters.WorkingSetSize / (1024 * 1024)

    import resource

    value = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
    return value / (1024 * 1024) if value > 1024 * 1024 else value / 1024


def _measure(source: Path, destination: Path, artifacts_path: Path | None, formulas: bool) -> tuple[float, float, dict]:
    destination.mkdir(parents=True, exist_ok=True)
    samples = [_working_set_mb()]
    done = threading.Event()

    def sample_memory() -> None:
        while not done.wait(0.1):
            samples.append(_working_set_mb())

    sampler = threading.Thread(target=sample_memory, daemon=True)
    sampler.start()
    started = time.perf_counter()
    try:
        parse_directory(
            source.parent, destination, artifacts_path,
            formulas=formulas, figures=True,
        )
    finally:
        elapsed = time.perf_counter() - started
        done.set()
        sampler.join()
        samples.append(_working_set_mb())
    payload = json.loads((destination / f"{source.name}.json").read_text(encoding="utf-8"))
    return elapsed, max(samples), payload


def _source_counts(source: Path) -> tuple[int | None, int | None, int | None]:
    """Count Source locations, including pages/slides/sheets with no blocks."""
    suffix = source.suffix.lower()
    if suffix == ".pdf":
        import pypdfium2 as pdfium

        with pdfium.PdfDocument(source) as document:
            return len(document), None, None
    if suffix == ".pptx":
        with ZipFile(source) as archive:
            root = ElementTree.fromstring(archive.read("ppt/presentation.xml"))
        return None, len(root.findall("./{*}sldIdLst/{*}sldId")), None
    if suffix == ".xlsx":
        with ZipFile(source) as archive:
            root = ElementTree.fromstring(archive.read("xl/workbook.xml"))
        return None, None, len(root.findall("./{*}sheets/{*}sheet"))
    return None, None, None


def run_benchmark(in_dir: Path, out_dir: Path, results_dir: Path) -> tuple[Path, Path]:
    if not in_dir.is_dir():
        raise ValueError(f"Input directory does not exist: {in_dir}")
    out_dir.mkdir(parents=True, exist_ok=True)
    results_dir.mkdir(parents=True, exist_ok=True)
    artifacts_path = Path(os.environ.get("DOCLING_ARTIFACTS_PATH", r"C:\Citadex\docling-models"))
    records = []
    skipped = []

    for source in sorted(in_dir.iterdir()):
        if not source.is_file():
            continue
        suffix = source.suffix.lower()
        if suffix not in FORMATS:
            skipped.append({"source": source.name, "reason": f"Unsupported Source type: {suffix or 'no extension'}"})
            continue

        record = {
            "source": source.name,
            "type": suffix[1:].upper(),
            "pages": None, "slides": None, "sheets": None,
            "wall_time_without_formulas_seconds": None,
            "wall_time_with_formulas_seconds": None,
            "peak_ram_mb": None,
            "figures_found": 0,
            "equations_found": 0,
            "errors": [],
        }
        try:
            for key, value in zip(("pages", "slides", "sheets"), _source_counts(source)):
                record[key] = value
        except Exception as error:
            record["errors"].append(f"counts: {type(error).__name__}: {error}")
        with TemporaryDirectory(prefix="citadex-parse-bench-") as temp_name:
            temp = Path(temp_name)
            isolated = temp / "input" / source.name
            isolated.parent.mkdir(parents=True)
            shutil.copy2(source, isolated)
            peaks = []
            payload_with_formulas = None
            for formulas, label in ((False, "without_formulas"), (True, "with_formulas")):
                destination = out_dir / source.name / label
                try:
                    elapsed, peak, payload = _measure(isolated, destination, artifacts_path, formulas)
                    record[f"wall_time_{label}_seconds"] = round(elapsed, 3)
                    peaks.append(peak)
                    if formulas:
                        payload_with_formulas = payload
                except Exception as error:  # Continue measuring the remaining Sources.
                    record["errors"].append(f"{label}: {type(error).__name__}: {error}")
            if peaks:
                record["peak_ram_mb"] = round(max(peaks), 1)
            if payload_with_formulas:
                blocks = payload_with_formulas["blocks"]
                record["figures_found"] = sum(block["type"] == "figure" for block in blocks)
                record["equations_found"] = sum(block["type"] == "formula" for block in blocks)
        records.append(record)

    payload = {
        "date": date.today().isoformat(),
        "input_directory": str(in_dir),
        "records": records,
        "skipped": skipped,
    }
    stem = f"parse-bench-{payload['date']}"
    json_path = results_dir / f"{stem}.json"
    markdown_path = results_dir / f"{stem}.md"
    json_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    markdown = [
        f"# Parse benchmark — {payload['date']}", "",
        f"Input: `{in_dir.as_posix()}` ({len(records)} supported Sources; {len(skipped)} skipped).", "",
        "| Source | Type | Pages | Slides | Sheets | Without formulas (s) | With formulas (s) | Peak RAM (MB) | Figures | Equations | Errors |",
        "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |",
    ]
    for row in records:
        values = [row["source"], row["type"], row["pages"], row["slides"], row["sheets"],
                  row["wall_time_without_formulas_seconds"], row["wall_time_with_formulas_seconds"],
                  row["peak_ram_mb"], row["figures_found"], row["equations_found"],
                  "; ".join(row["errors"]) or "—"]
        markdown.append("| " + " | ".join("—" if value is None else str(value) for value in values) + " |")
    markdown.extend(["", "## Skipped", ""])
    if skipped:
        markdown.extend(f"- {item['source']}: {item['reason']}" for item in skipped)
    else:
        markdown.append("None.")
    markdown_path.write_text("\n".join(markdown) + "\n", encoding="utf-8")
    return json_path, markdown_path
