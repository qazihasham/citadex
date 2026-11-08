import json
from pathlib import Path

from docx import Document
from pptx import Presentation

from citadex_parse.bench import run_benchmark


def test_benchmark_records_unsupported_sources_as_skipped(tmp_path: Path) -> None:
    source = tmp_path / "private"
    source.mkdir()
    (source / "rows.csv").write_text("x,y\n1,2\n", encoding="utf-8")

    json_path, markdown_path = run_benchmark(source, tmp_path / "parsed", tmp_path / "results")

    payload = json.loads(json_path.read_text(encoding="utf-8"))
    assert payload["records"] == []
    assert payload["skipped"] == [{
        "source": "rows.csv", "reason": "Unsupported Source type: .csv"
    }]
    assert "rows.csv" in markdown_path.read_text(encoding="utf-8")


def test_benchmark_records_timings_and_resident_ram_for_a_source(tmp_path: Path) -> None:
    source = tmp_path / "private"
    source.mkdir()
    document = Document()
    document.add_paragraph("Benchmark Source")
    document.save(source / "sample.docx")

    json_path, _ = run_benchmark(source, tmp_path / "parsed", tmp_path / "results")

    record = json.loads(json_path.read_text(encoding="utf-8"))["records"][0]
    assert record["errors"] == []
    assert record["wall_time_without_formulas_seconds"] > 0
    assert record["wall_time_with_formulas_seconds"] > 0
    assert record["peak_ram_mb"] > 0


def test_benchmark_counts_slides_even_when_they_have_no_blocks(tmp_path: Path) -> None:
    source = tmp_path / "private"
    source.mkdir()
    presentation = Presentation()
    slide = presentation.slides.add_slide(presentation.slide_layouts[5])
    slide.shapes.title.text = "First slide"
    presentation.slides.add_slide(presentation.slide_layouts[6])
    presentation.save(source / "blank-slide.pptx")

    json_path, _ = run_benchmark(source, tmp_path / "parsed", tmp_path / "results")

    record = json.loads(json_path.read_text(encoding="utf-8"))["records"][0]
    assert record["errors"] == []
    assert record["slides"] == 2
