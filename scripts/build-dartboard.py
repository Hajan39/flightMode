"""Draws games/darts/board.png (only needed when the board itself changes).

python3 scripts/build-dartboard.py   (needs Pillow)
"""
import math
from PIL import Image, ImageDraw, ImageFont

SIZE = 900  # final pixels
SS = 3  # drawn larger and scaled down for smooth edges
# Radius of the double ring as a share of half the picture. The rest is the
# black frame with the numbers. Keep in sync with BOARD_R in games/darts/index.tsx.
BOARD_R = 0.8
NUMBERS = [20, 1, 18, 4, 13, 6, 10, 15, 2, 17, 3, 19, 7, 16, 8, 11, 14, 9, 12, 5]
BLACK, CREAM, RED, GREEN = "#2b2140", "#ffe9bf", "#e8384f", "#17a673"
WIRE = "#e8e2f2"
FRAME, RIM = "#1a1330", "#b4234a"

n = SIZE * SS
c = n / 2
unit = c * BOARD_R / 170  # one millimetre
image = Image.new("RGBA", (n, n), (0, 0, 0, 0))
draw = ImageDraw.Draw(image)


def disc(r, fill):
    draw.ellipse([c - r, c - r, c + r, c + r], fill=fill)


disc(c - SS, RIM)
disc(c - 12 * SS, FRAME)
for outer, pair in (
    (170, (RED, GREEN)),
    (162, (BLACK, CREAM)),
    (107, (RED, GREEN)),
    (99, (BLACK, CREAM)),
):
    r = outer * unit
    for i in range(20):
        start = i * 18 - 99
        draw.pieslice([c - r, c - r, c + r, c + r], start, start + 18, fill=pair[i % 2])
for i in range(20):
    a = math.radians(i * 18 - 99)
    draw.line(
        [c + 15.9 * unit * math.cos(a), c + 15.9 * unit * math.sin(a),
         c + 170 * unit * math.cos(a), c + 170 * unit * math.sin(a)],
        fill=WIRE, width=SS)
for r in (170, 162, 107, 99):
    q = r * unit
    draw.ellipse([c - q, c - q, c + q, c + q], outline=WIRE, width=SS)
disc(15.9 * unit, GREEN)
disc(6.35 * unit, RED)

font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 56 * SS)
for i, number in enumerate(NUMBERS):
    a = math.radians(i * 18 - 90)
    r = c * (1 + BOARD_R) / 2 * 0.99
    draw.text((c + r * math.cos(a), c + r * math.sin(a)), str(number),
              fill="#ffffff", font=font, anchor="mm")

image = image.resize((SIZE, SIZE), Image.LANCZOS)
image.quantize(128, method=Image.Quantize.FASTOCTREE).save("games/darts/board.png", optimize=True)
