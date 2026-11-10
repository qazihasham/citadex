"""Command-line arguments for the parsing sidecar."""

import argparse
import json
import sys
from pathlib import Path


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    argv = list(sys.argv[1:] if argv is None else argv)
    if argv[:1] == ["enrich"]:
        parser = argparse.ArgumentParser(description="Enrich one local PDF offline on the CPU.")
        parser.add_argument("operation", choices=["enrich"])
        parser.add_argument("pdf", type=Path)
        parser.add_argument("out_dir", type=Path)
        parser.add_argument("--artifacts-path", type=Path, help="Prefetched Docling model folder")
        return parser.parse_args(argv)
    parser = argparse.ArgumentParser(description="Parse local Sources offline on the CPU.")
    parser.add_argument("in_dir", type=Path)
    parser.add_argument("out_dir", type=Path)
    parser.add_argument("--artifacts-path", type=Path, help="Prefetched Docling model folder")
    parser.add_argument("--formulas", action="store_true", help="Enrich PDF equations as LaTeX")
    parser.add_argument("--figures", action="store_true", help="Export PDF figures as PNG files")
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> None:
    args = parse_args(argv)
    if getattr(args, "operation", None) == "enrich":
        from .parser import enrich_pdf

        enrich_pdf(args.pdf, args.out_dir, args.artifacts_path,
                   on_progress=lambda event: print(json.dumps(event), flush=True))
        return
    from .parser import parse_directory

    count = parse_directory(
        args.in_dir, args.out_dir, args.artifacts_path,
        formulas=args.formulas, figures=args.figures,
    )
    print(f"Parsed {count} Source{'s' if count != 1 else ''}.")


if __name__ == "__main__":
    main()
