#!/usr/bin/env python3
"""Generate self-contained geometric SVG logo proposals for campEmpire.

Letterforms are constructed as filled paths (no webfonts). Re-run after tweaks:
    python3 docs/logo-proposals/build_logos.py
"""
from __future__ import annotations

from pathlib import Path

OUT = Path(__file__).resolve().parent

H = 120.0
STEM = 32.0
GAP = 4.5
ROW_GAP = 8.0
BAR_W = 132.0
BAR_TO_WORD = 10.0

W = {
    "C": 94,
    "A": 98,
    "M": 118,
    "P": 88,
    "E": 82,
    "I": 34,
    "R": 92,
}


def r(n: float) -> str:
    v = round(float(n), 2)
    return str(int(v)) if v == int(v) else f"{v:.2f}".rstrip("0").rstrip(".")


def rect(x, y, w, h) -> str:
    return f"M{r(x)} {r(y)}h{r(w)}v{r(h)}h{r(-w)}z"


def rrect(x, y, w, h, rad) -> str:
    rad = min(rad, w / 2.0, h / 2.0)
    if rad <= 0.05:
        return rect(x, y, w, h)
    return (
        f"M{r(x + rad)} {r(y)}"
        f"H{r(x + w - rad)}"
        f"A{r(rad)} {r(rad)} 0 0 1 {r(x + w)} {r(y + rad)}"
        f"V{r(y + h - rad)}"
        f"A{r(rad)} {r(rad)} 0 0 1 {r(x + w - rad)} {r(y + h)}"
        f"H{r(x + rad)}"
        f"A{r(rad)} {r(rad)} 0 0 1 {r(x)} {r(y + h - rad)}"
        f"V{r(y + rad)}"
        f"A{r(rad)} {r(rad)} 0 0 1 {r(x + rad)} {r(y)}Z"
    )


def poly(pts) -> str:
    bits = [f"M{r(pts[0][0])} {r(pts[0][1])}"]
    for x, y in pts[1:]:
        bits.append(f"L{r(x)} {r(y)}")
    bits.append("Z")
    return "".join(bits)


def letter_C(x, y):
    """Single closed contour: open on the right, no evenodd cut."""
    w, h, s = float(W["C"]), H, STEM
    ro, ri = 20.0, 10.0
    return (
        f"M{r(x + ro)} {r(y)}"
        f"H{r(x + w)}"
        f"V{r(y + s)}"
        f"H{r(x + s + ri)}"
        f"A{r(ri)} {r(ri)} 0 0 0 {r(x + s)} {r(y + s + ri)}"
        f"V{r(y + h - s - ri)}"
        f"A{r(ri)} {r(ri)} 0 0 0 {r(x + s + ri)} {r(y + h - s)}"
        f"H{r(x + w)}"
        f"V{r(y + h)}"
        f"H{r(x + ro)}"
        f"A{r(ro)} {r(ro)} 0 0 1 {r(x)} {r(y + h - ro)}"
        f"V{r(y + ro)}"
        f"A{r(ro)} {r(ro)} 0 0 1 {r(x + ro)} {r(y)}"
        f"Z"
    )


def letter_E(x, y):
    w, h, s = W["E"], H, STEM
    mid_h = 26
    mid_y = y + (h - mid_h) / 2
    # Single contour so overlapping bars never punch holes under evenodd.
    return poly(
        [
            (x, y),
            (x + w, y),
            (x + w, y + s),
            (x + s, y + s),
            (x + s, mid_y),
            (x + w - 8, mid_y),
            (x + w - 8, mid_y + mid_h),
            (x + s, mid_y + mid_h),
            (x + s, y + h - s),
            (x + w, y + h - s),
            (x + w, y + h),
            (x, y + h),
        ]
    )


def letter_I(x, y):
    return rect(x, y, W["I"], H)


def letter_P(x, y):
    w, h, s = float(W["P"]), H, STEM
    bowl_h = 80.0
    rad = 18.0
    outer = (
        f"M{r(x)} {r(y)}"
        f"H{r(x + w - rad)}"
        f"A{r(rad)} {r(rad)} 0 0 1 {r(x + w)} {r(y + rad)}"
        f"V{r(y + bowl_h - rad)}"
        f"A{r(rad)} {r(rad)} 0 0 1 {r(x + w - rad)} {r(y + bowl_h)}"
        f"H{r(x + s)}"
        f"V{r(y + h)}"
        f"H{r(x)}Z"
    )
    hole = rrect(x + s, y + s, w - 2 * s, bowl_h - 2 * s, 8)
    return outer + hole


def letter_R(x, y):
    """Bowl, stem and leg as one contour; counter is a single hole."""
    w, h, s = float(W["R"]), H, STEM
    bowl_h = 80.0
    ro = 16.0
    ri = 8.0
    leg_foot = s + 6
    outline = (
        f"M{r(x)} {r(y)}"
        f"H{r(x + w - ro)}"
        f"A{r(ro)} {r(ro)} 0 0 1 {r(x + w)} {r(y + ro)}"
        f"V{r(y + bowl_h - ro)}"
        f"A{r(ro)} {r(ro)} 0 0 1 {r(x + w - ro)} {r(y + bowl_h)}"
        f"L{r(x + w)} {r(y + h)}"
        f"H{r(x + w - leg_foot)}"
        f"L{r(x + s + 10)} {r(y + bowl_h)}"
        f"H{r(x + s)}"
        f"V{r(y + h)}"
        f"H{r(x)}"
        f"Z"
    )
    hole = rrect(x + s, y + s, w - 2 * s - 2, bowl_h - 2 * s, ri)
    return outline + hole


def letter_A(x, y):
    w, h, s = W["A"], H, STEM
    cx = x + w / 2
    peak = 7
    bar_top = y + 72
    bar_bot = y + 96
    # inner edges of the legs, interpolated
    def inner_left(yy):
        y0, y1 = y + h, y + s * 1.45
        x0, x1 = x + s * 1.12, cx
        u = (yy - y0) / (y1 - y0)
        return x0 + (x1 - x0) * u

    def inner_right(yy):
        y0, y1 = y + h, y + s * 1.45
        x0, x1 = x + w - s * 1.12, cx
        u = (yy - y0) / (y1 - y0)
        return x0 + (x1 - x0) * u

    outer = poly(
        [
            (x, y + h),
            (inner_left(y + h), y + h),
            (inner_left(bar_bot), bar_bot),
            (inner_right(bar_bot), bar_bot),
            (inner_right(y + h), y + h),
            (x + w, y + h),
            (cx + peak, y),
            (cx - peak, y),
        ]
    )
    hole = poly(
        [
            (cx, y + s * 1.7),
            (inner_right(bar_top), bar_top),
            (inner_left(bar_top), bar_top),
        ]
    )
    return outer + hole


def letter_M(x, y):
    w, h, s = W["M"], H, STEM
    valley = y + h * 0.68
    return poly(
        [
            (x, y + h),
            (x, y),
            (x + s, y),
            (x + w * 0.5, valley),
            (x + w - s, y),
            (x + w, y),
            (x + w, y + h),
            (x + w - s, y + h),
            (x + w - s, y + s * 1.25),
            (x + w * 0.5, y + h * 0.84),
            (x + s, y + s * 1.25),
            (x + s, y + h),
        ]
    )


DRAW = {
    "C": letter_C,
    "A": letter_A,
    "M": letter_M,
    "P": letter_P,
    "E": letter_E,
    "I": letter_I,
    "R": letter_R,
}


def word_width(text: str) -> float:
    return sum(W[ch] for ch in text) + GAP * (len(text) - 1)


def draw_word(text: str, x: float, y: float, ink: str) -> str:
    parts = []
    cx = x
    for ch in text:
        parts.append(f'<path fill="{ink}" fill-rule="evenodd" d="{DRAW[ch](cx, y)}"/>')
        cx += W[ch] + GAP
    return "".join(parts)


def bars(x, y, colors):
    gap = 7.0
    bh = (H - 2 * gap) / 3
    out = []
    for i, col in enumerate(colors):
        yy = y + i * (bh + gap)
        out.append(
            f'<rect x="{r(x)}" y="{r(yy)}" width="{r(BAR_W)}" height="{r(bh)}" fill="{col}"/>'
        )
    return "".join(out)


def particles(kind: str, ox: float, oy: float, colors: list[str]) -> str:
    specs = {
        "pine": [
            (0, 2, 14, 18, colors[2]),
            (20, -16, 10, -12, colors[1]),
            (34, -4, 7, 8, colors[2]),
            (26, -32, 6, 22, colors[0]),
            (46, -26, 8, -8, colors[1]),
            (56, -8, 5, 14, colors[2]),
        ],
        "spark": [
            (2, 0, 12, 12, colors[2]),
            (20, -18, 8, -8, colors[1]),
            (32, -4, 6, 20, colors[2]),
            (24, -34, 5, 6, colors[0]),
            (44, -24, 8, -16, colors[1]),
            (54, -6, 4.5, 10, colors[2]),
        ],
        "dusk": [
            (0, 2, 13, -10, colors[2]),
            (18, -16, 8, 8, colors[1]),
            (34, -4, 6, 16, colors[2]),
            (26, -32, 5, -4, colors[0]),
            (46, -26, 7, 12, colors[1]),
            (56, -10, 4.5, -18, colors[2]),
        ],
        "tent": [
            (1, 1, 13, 8, colors[2]),
            (20, -16, 8, -14, colors[1]),
            (34, -3, 6, 18, colors[2]),
            (25, -32, 5.5, 4, colors[0]),
            (45, -24, 7, -10, colors[1]),
            (55, -8, 4.5, 16, colors[2]),
        ],
    }[kind]
    bits = []
    for dx, dy, size, rot, col in specs:
        cx, cy = ox + dx, oy + dy
        bits.append(
            f'<rect x="{r(-size / 2)}" y="{r(-size / 2)}" width="{r(size)}" height="{r(size)}" '
            f'fill="{col}" transform="translate({r(cx)} {r(cy)}) rotate({r(rot)})"/>'
        )
    return "".join(bits)


def icon_van(x, y, s, fill, ink, accent) -> str:
    g = [f'<rect x="{r(x)}" y="{r(y)}" width="{r(s)}" height="{r(s)}" fill="{fill}"/>']
    # Side-view camper: tall box, short cab, two wheels. Kept chunky for 32px.
    body = poly(
        [
            (x + s * 0.12, y + s * 0.30),
            (x + s * 0.60, y + s * 0.30),
            (x + s * 0.74, y + s * 0.44),
            (x + s * 0.88, y + s * 0.44),
            (x + s * 0.88, y + s * 0.66),
            (x + s * 0.12, y + s * 0.66),
        ]
    )
    g.append(f'<path d="{body}" fill="{ink}"/>')
    g.append(
        f'<rect x="{r(x + s * 0.18)}" y="{r(y + s * 0.36)}" width="{r(s * 0.36)}" height="{r(s * 0.16)}" fill="{accent}"/>'
    )
    g.append(
        f'<path d="{poly([(x + s * 0.62, y + s * 0.36), (x + s * 0.74, y + s * 0.46), (x + s * 0.74, y + s * 0.54), (x + s * 0.62, y + s * 0.54)])}" fill="{accent}"/>'
    )
    wr = s * 0.085
    for wx in (x + s * 0.30, x + s * 0.72):
        g.append(f'<circle cx="{r(wx)}" cy="{r(y + s * 0.68)}" r="{r(wr)}" fill="{ink}"/>')
        g.append(f'<circle cx="{r(wx)}" cy="{r(y + s * 0.68)}" r="{r(wr * 0.38)}" fill="{fill}"/>')
    return "".join(g)


def icon_fire(x, y, s, fill, ink, accent) -> str:
    g = [f'<rect x="{r(x)}" y="{r(y)}" width="{r(s)}" height="{r(s)}" fill="{fill}"/>']
    cx, base = x + s * 0.5, y + s * 0.76
    g.append(
        f'<rect x="{r(x + s * 0.18)}" y="{r(base)}" width="{r(s * 0.64)}" height="{r(s * 0.08)}" rx="2" fill="{ink}" transform="rotate(-14 {r(x + s * 0.5)} {r(base + s * 0.04)})"/>'
    )
    g.append(
        f'<rect x="{r(x + s * 0.18)}" y="{r(base)}" width="{r(s * 0.64)}" height="{r(s * 0.08)}" rx="2" fill="{ink}" transform="rotate(14 {r(x + s * 0.5)} {r(base + s * 0.04)})"/>'
    )
    g.append(
        f'<path fill="{accent}" d="M{r(cx)} {r(y + s * 0.16)}'
        f'C{r(cx + s * 0.18)} {r(y + s * 0.36)} {r(cx + s * 0.22)} {r(y + s * 0.52)} {r(cx + s * 0.10)} {r(y + s * 0.64)}'
        f'C{r(cx + s * 0.04)} {r(y + s * 0.72)} {r(cx - s * 0.04)} {r(y + s * 0.72)} {r(cx - s * 0.10)} {r(y + s * 0.64)}'
        f'C{r(cx - s * 0.22)} {r(y + s * 0.52)} {r(cx - s * 0.18)} {r(y + s * 0.36)} {r(cx)} {r(y + s * 0.16)}Z"/>'
    )
    g.append(
        f'<path fill="{ink}" d="M{r(cx)} {r(y + s * 0.36)}'
        f'C{r(cx + s * 0.08)} {r(y + s * 0.48)} {r(cx + s * 0.09)} {r(y + s * 0.58)} {r(cx)} {r(y + s * 0.66)}'
        f'C{r(cx - s * 0.09)} {r(y + s * 0.58)} {r(cx - s * 0.08)} {r(y + s * 0.48)} {r(cx)} {r(y + s * 0.36)}Z"/>'
    )
    return "".join(g)


def icon_dusk(x, y, s, fill, ink, accent) -> str:
    """Mountains + sun: readable at favicon size. Pennant lives in the particles."""
    g = [f'<rect x="{r(x)}" y="{r(y)}" width="{r(s)}" height="{r(s)}" fill="{fill}"/>']
    g.append(f'<circle cx="{r(x + s * 0.70)}" cy="{r(y + s * 0.30)}" r="{r(s * 0.12)}" fill="{accent}"/>')
    g.append(
        f'<path fill="{ink}" d="M{r(x + s * 0.08)} {r(y + s * 0.78)}'
        f'L{r(x + s * 0.36)} {r(y + s * 0.28)}'
        f'L{r(x + s * 0.54)} {r(y + s * 0.54)}'
        f'L{r(x + s * 0.68)} {r(y + s * 0.34)}'
        f'L{r(x + s * 0.92)} {r(y + s * 0.78)}Z"/>'
    )
    g.append(
        f'<rect x="{r(x + s * 0.10)}" y="{r(y + s * 0.78)}" width="{r(s * 0.80)}" height="{r(s * 0.08)}" fill="{accent}"/>'
    )
    return "".join(g)


def icon_tent(x, y, s, fill, ink, accent) -> str:
    g = [f'<rect x="{r(x)}" y="{r(y)}" width="{r(s)}" height="{r(s)}" fill="{fill}"/>']
    cx = x + s * 0.5
    g.append(
        f'<path fill="{ink}" d="M{r(cx)} {r(y + s * 0.16)} L{r(x + s * 0.86)} {r(y + s * 0.78)} H{r(x + s * 0.14)} Z"/>'
    )
    g.append(
        f'<path fill="{accent}" d="M{r(cx)} {r(y + s * 0.42)} L{r(cx + s * 0.13)} {r(y + s * 0.78)} H{r(cx - s * 0.13)} Z"/>'
    )
    g.append(
        f'<rect x="{r(cx - s * 0.018)}" y="{r(y + s * 0.16)}" width="{r(s * 0.036)}" height="{r(s * 0.62)}" fill="{fill}"/>'
    )
    return "".join(g)


PROPOSALS = [
    {
        "id": "a-pine",
        "name": "A · 松林房车",
        "bars": ["#245C3C", "#3D8A58", "#8FCB7A"],
        "icon": "van",
        "icon_fill": "#2F6B48",
        "icon_ink": "#F3EEE3",
        "icon_accent": "#D7E8C8",
        "particles": "pine",
        "particle_colors": ["#245C3C", "#3D8A58", "#8FCB7A"],
    },
    {
        "id": "b-fire",
        "name": "B · 篝火琥珀",
        "bars": ["#6A2E14", "#C45A22", "#E8A03A"],
        "icon": "fire",
        "icon_fill": "#C45A22",
        "icon_ink": "#F6E7C8",
        "icon_accent": "#F2C14E",
        "particles": "spark",
        "particle_colors": ["#6A2E14", "#C45A22", "#E8A03A"],
    },
    {
        "id": "c-dusk",
        "name": "C · 晚霞公路",
        "bars": ["#4A3558", "#C46A52", "#E8B56A"],
        "icon": "dusk",
        "icon_fill": "#C46A52",
        "icon_ink": "#F4E6D4",
        "icon_accent": "#F0C98A",
        "particles": "dusk",
        "particle_colors": ["#4A3558", "#C46A52", "#E8B56A"],
    },
    {
        "id": "d-duskvalley",
        "name": "D · 暮色山谷",
        "bars": ["#2F5344", "#3F8F8B", "#F2A93C"],
        "icon": "tent",
        "icon_fill": "#3F8F8B",
        "icon_ink": "#FBF2E0",
        "icon_accent": "#F2A93C",
        "particles": "tent",
        "particle_colors": ["#2F5344", "#3F8F8B", "#F2A93C"],
    },
]


def lockup_svg(p: dict, ink: str) -> str:
    camp_w = word_width("CAMP")
    empire_w = word_width("EMPIRE")
    left = 10
    top = 40
    row2 = top + H + ROW_GAP
    camp_x = left
    empire_x = left + BAR_W + BAR_TO_WORD
    icon_s = 74
    icon_x = camp_x + camp_w + 14
    icon_y = top + 8
    part_x = icon_x + icon_s - 4
    part_y = icon_y + 4
    width = max(empire_x + empire_w, part_x + 62) + 18
    height = row2 + H + 18

    icon_fn = {"van": icon_van, "fire": icon_fire, "dusk": icon_dusk, "tent": icon_tent}[p["icon"]]
    letters = draw_word("CAMP", camp_x, top, ink) + draw_word("EMPIRE", empire_x, row2, ink)
    body = (
        bars(left, row2, p["bars"])
        + letters
        + icon_fn(icon_x, icon_y, icon_s, p["icon_fill"], p["icon_ink"], p["icon_accent"])
        + particles(p["particles"], part_x, part_y, p["particle_colors"])
    )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {r(width)} {r(height)}" '
        f'role="img" aria-label="campEmpire">'
        f"<title>campEmpire</title>{body}</svg>\n"
    )


def icon_svg(p: dict, bg: str) -> str:
    icon_fn = {"van": icon_van, "fire": icon_fire, "dusk": icon_dusk, "tent": icon_tent}[p["icon"]]
    body = f'<rect width="64" height="64" rx="8" fill="{bg}"/>' + icon_fn(
        6, 6, 52, p["icon_fill"], p["icon_ink"], p["icon_accent"]
    )
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="campEmpire">'
        f"{body}</svg>\n"
    )


def proof_svg() -> str:
    letters = "CAMPEIR"  # proof sheet; keep in sync with DRAW
    x = 10
    parts = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 160">',
             '<rect width="900" height="160" fill="#111"/>',
             ]
    for ch in letters:
        parts.append(f'<path fill="#F3EEE3" fill-rule="evenodd" d="{DRAW[ch](x, 20)}"/>')
        x += W[ch] + 16
    parts.append("</svg>\n")
    return "".join(parts)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "_letter-proof.svg").write_text(proof_svg(), encoding="utf-8")
    for p in PROPOSALS:
        (OUT / f'{p["id"]}-dark.svg').write_text(lockup_svg(p, "#F3EEE3"), encoding="utf-8")
        (OUT / f'{p["id"]}-light.svg').write_text(lockup_svg(p, "#1C241F"), encoding="utf-8")
        (OUT / f'{p["id"]}-icon.svg').write_text(icon_svg(p, "#1C241F"), encoding="utf-8")
        print("wrote", p["id"])


if __name__ == "__main__":
    main()
