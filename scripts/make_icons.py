from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
PUBLIC = ROOT / "public"
PUBLIC.mkdir(exist_ok=True)

EMERALD = (5, 150, 105, 255)
WHITE = (255, 255, 255, 255)
FONT_PATH = Path(r"C:\Windows\Fonts\segoeuib.ttf")
if not FONT_PATH.exists():
    FONT_PATH = Path(r"C:\Windows\Fonts\arialbd.ttf")

def make_icon(size: int) -> Image.Image:
    scale = 4
    big = size * scale
    image = Image.new("RGBA", (big, big), WHITE)
    draw = ImageDraw.Draw(image)
    # A quiet emerald ring gives the white icon a crisp edge on white screens.
    margin = round(big * 0.055)
    ring_width = max(2, round(big * 0.012))
    draw.rounded_rectangle(
        (margin, margin, big - margin, big - margin),
        radius=round(big * 0.22),
        outline=EMERALD,
        width=ring_width,
    )
    # The "9" is drawn as a solid bold numeral so it stays readable at 192px.
    font = ImageFont.truetype(str(FONT_PATH), round(big * 0.55))
    text = "9"
    bbox = draw.textbbox((0, 0), text, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    x = (big - tw) / 2 - bbox[0]
    y = (big - th) / 2 - bbox[1] - big * 0.015
    draw.text((x, y), text, font=font, fill=EMERALD)
    return image.resize((size, size), Image.Resampling.LANCZOS)

for size in (512, 192, 180):
    icon = make_icon(size)
    path = PUBLIC / f"icon-{size}.png"
    icon.save(path, "PNG", optimize=True)
    print(f"Wrote {path} ({path.stat().st_size:,} bytes)")
