"""
generate_icons.py — KindPDF PWA icon generator
Run once to produce icon-192.png and icon-512.png in this folder.

Usage (with venv active):
  pip install pillow --quiet
  python frontend/public/icons/generate_icons.py
"""
from PIL import Image, ImageDraw, ImageFont
import os


def make_icon(size, path):
    """
    Draw a square PNG with:
      - Blue (#2563eb) circle background matching PWA theme_color
      - White "K" centred using the largest font that fits
    """
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img)

    # Blue circle background
    draw.ellipse([0, 0, size, size], fill=(37, 99, 235, 255))

    # White "K" — try a system font first, fall back to PIL default
    font_size = int(size * 0.55)
    font = None
    for font_path in [
        "arial.ttf",
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ]:
        try:
            font = ImageFont.truetype(font_path, font_size)
            break
        except Exception:
            pass
    if font is None:
        font = ImageFont.load_default()

    bbox = draw.textbbox((0, 0), "K", font=font)
    w = bbox[2] - bbox[0]
    h = bbox[3] - bbox[1]
    x = (size - w) / 2 - bbox[0]
    y = (size - h) / 2 - bbox[1]
    draw.text((x, y), "K", fill=(255, 255, 255, 255), font=font)

    img.save(path, "PNG")
    print(f"Created {path}  ({size}×{size}px)")


if __name__ == "__main__":
    here = os.path.dirname(os.path.abspath(__file__))
    os.makedirs(here, exist_ok=True)
    make_icon(192, os.path.join(here, "icon-192.png"))
    make_icon(512, os.path.join(here, "icon-512.png"))
    print("Done.")
