from pathlib import Path
import subprocess
import sys

from docx import Document

from citadex_parse.cli import parse_args


def test_cli_arguments_accept_local_directories_and_model_folder() -> None:
    args = parse_args(["input sources", "output", "--artifacts-path", "local models"])
    assert args.in_dir == Path("input sources")
    assert args.out_dir == Path("output")
    assert args.artifacts_path == Path("local models")


def test_cli_arguments_enable_formula_and_figure_extraction() -> None:
    args = parse_args(["input", "output", "--formulas", "--figures"])

    assert args.formulas is True
    assert args.figures is True


def test_cli_writes_outputs_for_a_source(tmp_path: Path) -> None:
    source = tmp_path / "input sources"
    source.mkdir()
    document = Document()
    document.add_heading("CLI heading", level=1)
    document.save(source / "source.docx")
    output = tmp_path / "output"

    result = subprocess.run(
        [sys.executable, "-m", "citadex_parse.cli", str(source), str(output)],
        capture_output=True, text=True, check=False,
    )

    assert result.returncode == 0, result.stderr
    assert "Parsed 1 Source" in result.stdout
    assert (output / "source.docx.json").is_file()
    assert "CLI heading" in (output / "source.docx.md").read_text(encoding="utf-8")
