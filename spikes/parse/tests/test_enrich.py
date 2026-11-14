import json
from pathlib import Path
from types import SimpleNamespace

import pytest
from PIL import Image
from docling.datamodel.base_models import ConversionStatus, InputFormat
from docling_core.types.doc import (
    BoundingBox, CodeLanguageLabel, CoordOrigin, DocItemLabel, DoclingDocument, ImageRef, ProvenanceItem,
    Size, TableCell, TableData,
)
from reportlab.pdfgen import canvas

from citadex_parse.cli import main
from citadex_parse.parser import document_blocks, enrich_pdf, parse_directory, rebuild_code_listing


FIXTURE = Path(__file__).parent / "fixtures" / "fbioe-13-1659002-page-5.pdf"


# Uses the prefetched offline Docling CPU models.
def test_enrich_cli_exports_fixture_equation_figure_and_ordered_progress(tmp_path, capsys):
    assert_equation_figure_and_progress(tmp_path, capsys)


def assert_equation_figure_and_progress(tmp_path, capsys):
    main(["enrich", str(FIXTURE), str(tmp_path)])

    payload = json.loads((tmp_path / "enrichment.json").read_text(encoding="utf-8"))
    assert payload["equations"]
    equation = payload["equations"][0]
    assert equation["page"] == 1
    assert all(symbol in equation["latex"] for symbol in (r"\frac", r"\mu", r"\sigma"))
    assert equation["text"].strip()
    assert equation["text"] != equation["latex"]
    figure = payload["figures"][0]
    assert figure["page"] == 1
    assert len(figure["bbox"]) == 4
    assert "FIGURE 1" in figure["caption"].upper()
    assert figure["image"] == "figure-001-page-1.png"
    assert (tmp_path / figure["image"]).is_file()
    progress = [json.loads(line) for line in capsys.readouterr().out.splitlines()]
    assert progress[:2] == [{"step": "equations"}, {"step": "tables"}]
    assert progress[2] == {"step": "code"}
    figures = progress[3:-1]
    assert figures[0] == {"step": "figures", "done": 0, "total": len(payload["figures"])}
    assert figures[-1] == {"step": "figures", "done": len(payload["figures"]), "total": len(payload["figures"])}
    assert progress[-1] == {"step": "done"}


def fake_converter(monkeypatch, document, expected_pdf=FIXTURE):
    class Converter:
        def __init__(self, **kwargs):
            assert not kwargs["format_options"][InputFormat.PDF].pipeline_options.do_code_enrichment

        def convert(self, source):
            assert source.read_bytes() == expected_pdf.read_bytes()
            return SimpleNamespace(status=ConversionStatus.SUCCESS, document=document)

    monkeypatch.setattr("citadex_parse.parser.DocumentConverter", Converter)


def table_document():
    document = DoclingDocument(name="table")
    cells = [TableCell(text=text, column_header=row == 0,
                       start_row_offset_idx=row, end_row_offset_idx=row + 1,
                       start_col_offset_idx=col, end_col_offset_idx=col + 1)
             for row, values in enumerate([["Model", "Accuracy"], ["CNN", "98%"], ["SVM", "95%"]])
             for col, text in enumerate(values)]
    document.add_table(data=TableData(num_rows=3, num_cols=2, table_cells=cells),
                       prov=ProvenanceItem(page_no=1, charspan=(0, 0),
                                           bbox=BoundingBox(l=0, t=100, r=100, b=0)))
    return document


def test_enrich_table_rows_include_headers_and_searchable_passage_text(tmp_path, monkeypatch):
    fake_converter(monkeypatch, table_document())
    result = enrich_pdf(FIXTURE, tmp_path)
    assert result["tableRows"] == [
        {"page": 1, "table": 1, "row": 2, "header": ["Model", "Accuracy"],
         "cells": ["CNN", "98%"], "text": "Model: CNN; Accuracy: 98%"},
        {"page": 1, "table": 1, "row": 3, "header": ["Model", "Accuracy"],
         "cells": ["SVM", "95%"], "text": "Model: SVM; Accuracy: 95%"},
    ]
    assert json.loads((tmp_path / "enrichment.json").read_text(encoding="utf-8")) == result


def test_enrich_exports_code_listing_exactly_with_language_and_line_numbers(tmp_path, monkeypatch):
    pdf = tmp_path / "code.pdf"
    page_width, page_height = 300, 200
    page = canvas.Canvas(str(pdf), pagesize=(page_width, page_height))
    page.setFont("Courier", 10)
    page.drawString(50, 150, "  40 | def fit(x):")
    page.drawString(50, 138, "  41 |     return x + 1")
    page.save()

    document = DoclingDocument(name="Code listing")
    document.add_page(page_no=1, size=Size(width=page_width, height=page_height))
    document.add_code(
        text="def fit(x): return x + 1",
        code_language=CodeLanguageLabel.PYTHON,
        prov=ProvenanceItem(page_no=1, charspan=(0, 0),
                            bbox=BoundingBox(l=45, t=40, r=260, b=70, coord_origin=CoordOrigin.TOPLEFT)),
    )
    fake_converter(monkeypatch, document, pdf)

    result = enrich_pdf(pdf, tmp_path)

    assert result["codeListings"] == [{
        "page": 1, "text": "def fit(x):\n    return x + 1", "language": "unknown", "lineNumbers": [40, 41],
    }]


def test_rebuild_code_listing_preserves_lines_indentation_and_math_unicode():
    chars = positioned_lines([
        (100, 40, "𝐑 = x"),
        (110, 52, "return 𝐑"),
    ])

    listing = rebuild_code_listing(chars, (95, 35, 150, 60))

    assert listing == {"text": "𝐑 = x\n  return 𝐑", "language": "unknown", "lineNumbers": [1, 2]}


def test_rebuild_code_listing_strips_numbers_and_joins_wrapped_continuations():
    chars = positioned_lines([
        (100, 40, "1 | first part"),
        (115, 52, "continuation"),
        (100, 64, "2 | next"),
    ])

    listing = rebuild_code_listing(chars, (95, 35, 180, 70))

    assert listing["text"] == "first part continuation\nnext"
    assert listing["lineNumbers"] == [1, 2]


@pytest.mark.parametrize("top", [10, 35])
def test_rebuild_code_listing_detects_file_name_language_and_omits_file_name(top):
    chars = positioned_lines([
        (100, 22, "simulation_sdk.py"),
        (100, 42, "def fit(x):"),
        (100, 54, "return x"),
    ])

    listing = rebuild_code_listing(chars, (95, top, 190, 65))

    assert listing == {"text": "def fit(x):\nreturn x", "language": "python", "lineNumbers": [1, 2]}


def test_rebuild_code_listing_detects_json_file_name():
    chars = positioned_lines([
        (100, 22, "scene.json"),
        (100, 42, "{\"scene\": true}"),
    ])

    listing = rebuild_code_listing(chars, (95, 35, 200, 50))

    assert listing == {"text": "{\"scene\": true}", "language": "json", "lineNumbers": [1]}


def test_rebuild_code_listing_uses_caption_language_when_file_name_is_absent():
    chars = positioned_lines([(100, 42, "print(value)")])

    listing = rebuild_code_listing(chars, (95, 35, 180, 50), "Python example")

    assert listing["language"] == "python"


@pytest.mark.parametrize("suffix,location_type", [(".docx", "document"), (".pptx", "slide")])
def test_document_blocks_keep_docling_code_labels_for_office_sources(suffix, location_type):
    document = DoclingDocument(name="Office code")
    code = "print('kept')"
    document.add_code(
        text=code,
        prov=ProvenanceItem(page_no=1, charspan=(0, len(code)),
                            bbox=BoundingBox(l=0, t=100, r=100, b=0)),
    )

    blocks = document_blocks(document, suffix)

    assert blocks == [{
        "type": "code", "text": code,
        "location": {"type": location_type, "number": 1, "numbers": [1]}, "caption": "",
    }]


def positioned_lines(lines):
    """Make five-point glyph boxes in top-left coordinates for reconstruction tests."""
    chars = []
    for left, baseline, text in lines:
        for index, character in enumerate(text):
            x = left + index * 5
            chars.append((character, x, baseline - 10, x + 5, baseline))
    return chars


@pytest.mark.parametrize('font,offsets,expected', [
    ('Courier', [0, 12, 24, 48], [0, 2, 4, 8]),
    ('Times-Roman', [0, 10, 20, 30], [0, 4, 8, 12]),
])
def test_enrich_pdf_keeps_printed_indentation_and_each_line_number(tmp_path, monkeypatch, font, offsets, expected):
    pdf = tmp_path / 'indents.pdf'
    page = canvas.Canvas(str(pdf), pagesize=(400, 250))
    page.setFont(font, 10)
    for index, offset in enumerate(offsets):
        page.drawString(40, 210 - index * 15, str(557 + index))
        page.drawString(75 + offset, 210 - index * 15, 'body()')
    page.save()
    document = DoclingDocument(name='Code listing')
    document.add_page(page_no=1, size=Size(width=400, height=250))
    document.add_code(text='flattened', prov=ProvenanceItem(
        page_no=1, charspan=(0, 0), bbox=BoundingBox(
            l=35, t=30, r=300, b=100, coord_origin=CoordOrigin.TOPLEFT)))
    fake_converter(monkeypatch, document, pdf)

    listing = enrich_pdf(pdf, tmp_path)['codeListings'][0]

    assert listing['text'].splitlines() == [' ' * indent + 'body()' for indent in expected]
    assert listing['lineNumbers'] == [557, 558, 559, 560]


def test_rebuild_code_listing_retains_headers_excerpt_lines_and_separate_number_ranges():
    chars = positioned_lines([
        (100, 20, 'Require: EMA fac\ufffe'),
        (115, 32, 'tor α'),
        (100, 44, 'Ensure: result'),
        (100, 56, '1 | first detec\u00ad'),
        (120, 68, 'tion}'),
        (100, 80, '2 | second'),
        (100, 92, '...'),
        (90, 104, '557 | next'),
        (100, 116, '…'),
    ])

    listing = rebuild_code_listing(chars, (85, 25, 250, 122))

    assert listing['text'] == 'Require: EMA factor α\nEnsure: result\nfirst detection}\nsecond\n...\nnext\n…'
    assert listing['lineNumbers'] == [None, None, 1, 2, None, 557, None]


def test_rebuild_code_listing_does_not_invent_spaces_in_words_or_double_pdf_spaces():
    chars = positioned_lines([(100, 40, 'is active prompt')])
    # An italic glyph's ink box starts farther right without changing the word.
    index = len('is active promp')
    character, left, top, right, bottom = chars[index]
    chars[index] = (character, left + 2, top, right, bottom)

    listing = rebuild_code_listing(chars, (95, 25, 220, 50))

    assert listing['text'] == 'is active prompt'


def test_rebuild_code_listing_infers_only_gaps_at_least_one_space_wide():
    from citadex_parse.parser import CharacterBox

    chars = [CharacterBox(character, left, 30, left + 5, 40, left, 40, 5, True, 5)
             for character, left in [('a', 100), ('b', 109), ('c', 119)]]

    listing = rebuild_code_listing(chars, (95, 25, 150, 50))

    assert listing['text'] == 'ab c'


def test_rebuild_code_listing_keeps_subscripts_on_their_line_before_joining_a_hyphenated_wrap():
    from citadex_parse.parser import CharacterBox

    chars = positioned_lines([(100, 40, '1 | valueema detec\ufffe'), (120, 52, 'tion}'), (100, 64, '2 | next')])
    boxes = []
    for index, (character, left, top, right, bottom) in enumerate(chars):
        baseline = bottom + (2 if 9 <= index < 12 else 0)
        boxes.append(CharacterBox(character, left, baseline - 4, right, baseline,
                                  left, baseline, 5, True, 5))

    listing = rebuild_code_listing(boxes, (95, 25, 250, 70))

    assert listing['text'] == 'valueema detection}\nnext'
    assert listing['lineNumbers'] == [1, 2]


def test_enrich_pdf_measures_spaces_in_transformed_font_coordinates(tmp_path, monkeypatch):
    pdf = tmp_path / 'scaled.pdf'
    page = canvas.Canvas(str(pdf), pagesize=(300, 250))
    page.scale(10, 10)
    page.setFont('Times-Roman', 1)
    page.drawString(5, 20, 'is active')
    page.drawString(5, 18, 'promp')
    page.drawString(5 + page.stringWidth('promp', 'Times-Roman', 1) + 0.08, 18, 't')
    page.save()
    document = DoclingDocument(name='Scaled text')
    document.add_page(page_no=1, size=Size(width=300, height=250))
    document.add_code(text='flattened', prov=ProvenanceItem(
        page_no=1, charspan=(0, 0), bbox=BoundingBox(
            l=45, t=35, r=150, b=85, coord_origin=CoordOrigin.TOPLEFT)))
    fake_converter(monkeypatch, document, pdf)

    listing = enrich_pdf(pdf, tmp_path)['codeListings'][0]

    assert listing['text'] == 'is active\nprompt'


def test_enrich_cli_exports_equation_context_and_figure_without_running_models(tmp_path, capsys, monkeypatch):
    document = DoclingDocument(name="Equation 1 and Figure 1")
    bbox = BoundingBox(l=0, t=100, r=100, b=0)

    def provenance(text):
        return ProvenanceItem(page_no=1, charspan=(0, len(text)), bbox=bbox)

    context = "Signals were standardized using Equation 1."
    document.add_text(label=DocItemLabel.TEXT, text=context, prov=provenance(context))
    latex = r"z = \frac{X - \mu}{\sigma}"
    document.add_formula(text=latex, prov=provenance("z"))
    caption = "Figure 1. The framework."
    caption_item = document.add_text(label=DocItemLabel.CAPTION, text=caption, prov=provenance(caption))
    document.add_picture(caption=caption_item, prov=provenance(""),
                         image=ImageRef.from_pil(Image.new("RGB", (200, 200)), dpi=144))
    fake_converter(monkeypatch, document)
    assert_equation_figure_and_progress(tmp_path, capsys)


@pytest.mark.parametrize("origin", [CoordOrigin.TOPLEFT, CoordOrigin.BOTTOMLEFT])
@pytest.mark.parametrize("label,caption,below", [
    (DocItemLabel.CAPTION, "The framework and its stages.", True),
    (DocItemLabel.TEXT, "Figure 1. The framework.", True),
    (DocItemLabel.TEXT, "FIGURE 1. The framework.", False),
])
def test_enrich_uses_nearest_same_page_caption_below_then_above(
    tmp_path, monkeypatch, origin, label, caption, below,
):
    document = DoclingDocument(name="Unlinked figure caption")
    for page in (1, 2):
        document.add_page(page_no=page, size=Size(width=600, height=800))

    def provenance(top, bottom, text="", page=1, left=100, right=300):
        bbox = BoundingBox(l=left, t=top, r=right, b=bottom)
        if origin == CoordOrigin.BOTTOMLEFT:
            bbox = bbox.to_bottom_left_origin(800)
        return ProvenanceItem(page_no=page, bbox=bbox, charspan=(0, len(text)))

    def add_caption(text, top, bottom, page=1, kind=DocItemLabel.TEXT):
        document.add_text(label=kind, text=text, prov=provenance(top, bottom, text, page))

    document.add_picture(prov=provenance(300, 400),
                         image=ImageRef.from_pil(Image.new("RGB", (400, 200)), dpi=144))
    # Another page and nearby ordinary text must never supply the caption.
    add_caption("Figure 7. Wrong page.", 401, 410, page=2)
    add_caption("Figure generation uses several stages.", 401, 410)
    if below:
        add_caption("Figure 9. Closer but above.", 280, 295)
        add_caption("Figure 8. Farther below.", 450, 470)
        add_caption(caption, 420, 440, kind=label)
    else:
        add_caption("Figure 8. Farther above.", 250, 270)
        add_caption(caption, 280, 295, kind=label)
    fake_converter(monkeypatch, document)

    result = enrich_pdf(FIXTURE, tmp_path)
    assert result["figures"][0]["caption"] == caption


@pytest.mark.parametrize("label,caption", [
    (DocItemLabel.CAPTION, "FIGURE 1 Proposed framework for stress and emotion detection."),
    (DocItemLabel.CAPTION, "Proposed framework for stress and emotion detection."),
    (DocItemLabel.TEXT, "Fig. 1 Proposed framework for stress and emotion detection."),
    (DocItemLabel.TEXT, "Figure1 Proposed framework for stress and emotion detection."),
])
def test_parse_exports_picture_child_caption_once(tmp_path, monkeypatch, label, caption):
    document = DoclingDocument(name="Caption inside picture")
    document.add_page(page_no=1, size=Size(width=600, height=800))

    def provenance(text, left, top, right, bottom):
        return ProvenanceItem(page_no=1, charspan=(0, len(text)),
                              bbox=BoundingBox(l=left, t=top, r=right, b=bottom))

    picture = document.add_picture(prov=provenance("", 48, 423, 546, 760),
                                   image=ImageRef.from_pil(Image.new("RGB", (996, 674)), dpi=144))
    document.add_text(label=DocItemLabel.TEXT, text="Axis label", parent=picture,
                      prov=provenance("Axis label", 62, 450, 237, 462))
    document.add_text(label=label, text=caption, parent=picture,
                      prov=provenance(caption, 62, 432, 237, 444))
    other_caption = "Figure 2. A nearby but unrelated figure."
    document.add_text(label=DocItemLabel.CAPTION, text=other_caption,
                      prov=provenance(other_caption, 62, 765, 237, 777))
    fake_converter(monkeypatch, document)
    source = tmp_path / "in"
    source.mkdir()
    (source / "source.pdf").write_bytes(FIXTURE.read_bytes())
    output = tmp_path / "out"

    parse_directory(source, output, figures=True)

    blocks = json.loads((output / "source.pdf.json").read_text(encoding="utf-8"))["blocks"]
    figures = [block for block in blocks if block["type"] == "figure"]
    assert figures[0]["caption"] == caption
    assert sum(block["text"].count(caption) for block in blocks) == 1


@pytest.mark.parametrize("step", ["equations", "tables", "figures"])
def test_cancel_during_enrichment_never_publishes_partial_json(tmp_path, monkeypatch, step):
    fake_converter(monkeypatch, table_document())
    progress = []

    def cancel(event):
        progress.append(event)
        if event["step"] == step:
            raise KeyboardInterrupt("simulated cancel")

    with pytest.raises(KeyboardInterrupt, match="simulated cancel"):
        enrich_pdf(FIXTURE, tmp_path, on_progress=cancel)
    assert not (tmp_path / "enrichment.json").exists()
    assert {"step": "done"} not in progress


def test_cancel_before_atomic_rename_leaves_no_enrichment_json(tmp_path, monkeypatch):
    fake_converter(monkeypatch, table_document())
    replace = Path.replace

    def cancel(path, target):
        if Path(target).name == "enrichment.json":
            assert not Path(target).exists()
            assert json.loads(path.read_text(encoding="utf-8"))["tableRows"]
            raise KeyboardInterrupt("simulated cancel before rename")
        return replace(path, target)

    monkeypatch.setattr(Path, "replace", cancel)
    with pytest.raises(KeyboardInterrupt, match="before rename"):
        enrich_pdf(FIXTURE, tmp_path)
    assert not (tmp_path / "enrichment.json").exists()
