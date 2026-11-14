import json
import shutil
from pathlib import Path

import pytest
from PIL import Image
from openpyxl import Workbook
from docx import Document
from pptx import Presentation
from reportlab.pdfgen import canvas

from citadex_parse.cli import main
from citadex_parse.parser import parse_directory


def make_fixtures(directory: Path) -> None:
    directory.mkdir(parents=True, exist_ok=True)

    docx = Document()
    docx.add_heading("DOCX heading", level=1)
    table = docx.add_table(rows=1, cols=2)
    table.cell(0, 0).text = "Name"
    table.cell(0, 1).text = "Value"
    row = table.add_row()
    row.cells[0].text = "alpha"
    row.cells[1].text = "42"
    docx.save(directory / "sample.docx")

    presentation = Presentation()
    for title in ("First slide", "Second slide"):
        slide = presentation.slides.add_slide(presentation.slide_layouts[5])
        slide.shapes.title.text = title
    presentation.save(directory / "sample.pptx")

    workbook = Workbook()
    workbook.active.title = "First sheet"
    workbook.active["A1"] = "First sheet marker"
    second_sheet = workbook.create_sheet("Second sheet")
    second_sheet["A1"] = "Second sheet marker"
    workbook.save(directory / "sample.xlsx")

    pdf_path = directory / "sample.pdf"
    pdf = canvas.Canvas(str(pdf_path))
    pdf.drawString(72, 720, "PDF page one marker")
    pdf.showPage()
    pdf.drawString(72, 720, "PDF page two marker")
    pdf.save()


@pytest.mark.parametrize("formulas", [False, True])
def test_parse_directory_keeps_code_enrichment_disabled(tmp_path, monkeypatch, formulas):
    source = tmp_path / "input"
    source.mkdir()
    captured = {}

    class Converter:
        def __init__(self, **kwargs):
            captured.update(kwargs)

    monkeypatch.setattr("citadex_parse.parser.DocumentConverter", Converter)

    parse_directory(source, tmp_path / "output", formulas=formulas)

    options = captured["format_options"][next(iter(captured["format_options"]))].pipeline_options
    assert options.do_code_enrichment is False


@pytest.mark.parametrize(
    "suffix,location_type,markers",
    [
        (".docx", "document", {"DOCX heading": 1, "alpha": 1}),
        (".pptx", "slide", {"First slide": 1, "Second slide": 2}),
        (".xlsx", "sheet", {"First sheet marker": 1, "Second sheet marker": 2}),
        (".pdf", "page", {"PDF page one marker": 1, "PDF page two marker": 2}),
    ],
)
def test_parse_directory_writes_numbered_blocks_and_markdown_tables(
    tmp_path: Path, suffix: str, location_type: str, markers: dict[str, int]
) -> None:
    source = tmp_path / "input"
    output = tmp_path / "output"
    make_fixtures(source)
    for path in source.iterdir():
        if path.suffix != suffix:
            path.unlink()

    assert parse_directory(source, output) == 1

    name = f"sample{suffix}"
    markdown = (output / f"{name}.md").read_text(encoding="utf-8")
    payload = json.loads((output / f"{name}.json").read_text(encoding="utf-8"))
    assert payload["source"] == name
    blocks = payload["blocks"]
    assert blocks
    assert {block["location"]["number"] for block in blocks} == set(markers.values())
    assert all(block["location"]["type"] == location_type for block in blocks)
    for marker, number in markers.items():
        matching = [block for block in blocks if marker in block["text"]]
        assert matching, marker
        assert all(block["location"]["number"] == number for block in matching)
        assert marker in markdown
    if suffix == ".docx":
        tables = [block for block in blocks if block["type"] == "table"]
        assert len(tables) == 1
        assert tables[0]["table"]["num_rows"] == 2
        assert tables[0]["table"]["num_cols"] == 2
        assert "|" in markdown and "Name" in markdown


def test_parse_pdf_exports_equation_latex_and_full_resolution_figures(tmp_path: Path) -> None:
    source = tmp_path / "input"
    source.mkdir()
    shutil.copy2(
        Path(__file__).parent / "fixtures" / "fbioe-13-1659002-page-5.pdf",
        source / "equation.pdf",
    )

    output = tmp_path / "output"
    main([str(source), str(output), "--formulas", "--figures"])

    payload = json.loads((output / "equation.pdf.json").read_text(encoding="utf-8"))
    equations = [block for block in payload["blocks"] if block["type"] == "formula"]
    figures = [block for block in payload["blocks"] if block["type"] == "figure"]
    assert equations, [block["type"] for block in payload["blocks"]]
    assert all(token in equations[0]["text"] for token in (r"\frac", r"\mu", r"\sigma"))
    assert figures and figures[0]["location"]["number"] == 1
    assert "FIGURE 1" in figures[0]["caption"].upper()
    bbox = figures[0]["location"]["bbox"]
    with Image.open(output / figures[0]["image"]) as image:
        assert image.format == "PNG"
        assert image.width >= abs(bbox["r"] - bbox["l"]) * 1.9
        assert image.height >= abs(bbox["t"] - bbox["b"]) * 1.9
    markdown = (output / "equation.pdf.md").read_text(encoding="utf-8")
    assert equations[0]["text"] in markdown
    assert figures[0]["image"] in markdown
