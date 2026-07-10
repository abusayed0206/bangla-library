#!/usr/bin/env python3
"""
generate_logo.py — বাংলা লাইব্রেরি (Bangla Library) logo generator

Renders a circular flag-inspired logo (Bangladesh green field + a subtle red
accent, echoing the flag's green field / red disc) with Bangla text set in a
font from your fonts folder, then exports the icon sizes Tauri/Windows need.

Requires: Pillow only (`pip install Pillow`). No network access needed.

USAGE
  1. Put a Bangla-capable .ttf/.otf in your fonts folder (the one you already
     saved), e.g.  assets/fonts/YourBanglaFont.ttf
  2. Edit the CONFIG block below (font path, text, colors) or pass CLI flags.
  3. Run:  python generate_logo.py --font "assets/fonts/YourBanglaFont.ttf"
  4. Output PNGs (32/128/256/512) + a multi-res .ico land in
     assets/logo/generated/

NOTE: This script was written for you to run locally — no font file or
existing logo was uploaded to this conversation, so it hasn't been executed
here. If "বাংলা" renders as boxes/tofu, the chosen font doesn't cover Bangla
glyphs; try Noto Sans Bengali / Noto Serif Bengali as a safe fallback.
"""

import argparse
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

# ---------------------------------------------------------------------------
# CONFIG — edit these, or override via CLI flags
# ---------------------------------------------------------------------------
DEFAULT_FONT_PATH = "assets/fonts/NotoSansBengali-Bold.ttf"  # change to your font
DEFAULT_TEXT = "বাংলা\nলাইব্রেরি"
DEFAULT_OUTPUT_DIR = "assets/logo/generated"

BD_GREEN = (0, 106, 78)       # #006A4E — flag field
BD_GREEN_DARK = (0, 84, 62)   # #00543E — subtle shadow / ring
BD_RED = (244, 42, 65)        # #F42A41 — flag disc, used as a small accent
BD_CREAM = (255, 248, 240)    # #FFF8F0 — text color on the green

SIZES = [32, 128, 256, 512]
CANVAS = 1024  # render large, downscale for crisp anti-aliasing


def load_font(font_path: str, size: int) -> ImageFont.FreeTypeFont:
    try:
        return ImageFont.truetype(font_path, size)
    except OSError as exc:
        raise SystemExit(
            f"Could not load font at '{font_path}'.\n"
            f"Point --font at a real .ttf/.otf in your fonts folder.\n"
            f"Original error: {exc}"
        )


def draw_base(canvas_size: int) -> Image.Image:
    """Green circular field with a soft darker ring and a small red accent
    disc in the upper-right, echoing the flag without copying it literally."""
    img = Image.new("RGBA", (canvas_size, canvas_size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    margin = int(canvas_size * 0.04)
    draw.ellipse(
        [margin, margin, canvas_size - margin, canvas_size - margin],
        fill=BD_GREEN,
        outline=BD_GREEN_DARK,
        width=max(2, canvas_size // 128),
    )

    # small red accent disc, offset like the flag's disc but scaled down
    # and tucked into a corner so it reads as a brand mark, not a flag copy
    accent_r = int(canvas_size * 0.10)
    accent_cx = int(canvas_size * 0.74)
    accent_cy = int(canvas_size * 0.28)
    draw.ellipse(
        [
            accent_cx - accent_r,
            accent_cy - accent_r,
            accent_cx + accent_r,
            accent_cy + accent_r,
        ],
        fill=BD_RED,
    )
    return img


def draw_text(img: Image.Image, text: str, font_path: str) -> Image.Image:
    draw = ImageDraw.Draw(img)
    w, h = img.size

    # binary-search-ish shrink to fit within ~70% of the circle's width
    size = int(h * 0.22)
    font = load_font(font_path, size)
    max_width = w * 0.68
    while size > 10:
        font = load_font(font_path, size)
        bbox = draw.multiline_textbbox((0, 0), text, font=font, align="center")
        text_w = bbox[2] - bbox[0]
        if text_w <= max_width:
            break
        size -= 4

    bbox = draw.multiline_textbbox((0, 0), text, font=font, align="center")
    text_w, text_h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    pos = ((w - text_w) / 2 - bbox[0], (h - text_h) / 2 - bbox[1])
    draw.multiline_text(pos, text, font=font, fill=BD_CREAM, align="center")
    return img


def export_sizes(img: Image.Image, out_dir: Path) -> list[Path]:
    out_dir.mkdir(parents=True, exist_ok=True)
    written = []
    for s in SIZES:
        resized = img.resize((s, s), Image.LANCZOS)
        path = out_dir / f"logo_{s}.png"
        resized.save(path)
        written.append(path)

    ico_path = out_dir / "app_icon.ico"
    ico_sizes = [(s, s) for s in SIZES]
    img.resize((256, 256), Image.LANCZOS).save(
        ico_path, format="ICO", sizes=ico_sizes
    )
    written.append(ico_path)
    return written


def main() -> None:
    parser = argparse.ArgumentParser(description="Generate the Bangla Library logo.")
    parser.add_argument("--font", default=DEFAULT_FONT_PATH, help="Path to a Bangla-capable .ttf/.otf")
    parser.add_argument("--text", default=DEFAULT_TEXT, help="Text to render (use \\n for a line break)")
    parser.add_argument("--out", default=DEFAULT_OUTPUT_DIR, help="Output directory")
    args = parser.parse_args()

    base = draw_base(CANVAS)
    logo = draw_text(base, args.text, args.font)
    written = export_sizes(logo, Path(args.out))

    print("Wrote:")
    for p in written:
        print(f"  {p}")


if __name__ == "__main__":
    main()
