#!/usr/bin/env python3
"""Generate fused, game-weight SVG logo proposals for campEmpire.

Letterforms are filled vector paths. No webfonts. Holes use opposite winding
and fill-rule nonzero so overlapping cuts cannot punch stray blocks.
"""
from __future__ import annotations

from pathlib import Path

OUT = Path(__file__).resolve().parent

CAP = 112.0
XH = 78.0
STEM = 34.0
GAP = 5.0


def r(n: float) -> str:
    v = round(float(n), 2)
    return str(int(v)) if v == int(v) else f"{v:.2f}".rstrip("0").rstrip(".")


def rect(x, y, w, h) -> str:
    return f"M{r(x)} {r(y)}h{r(w)}v{r(h)}h{r(-w)}z"


def rrect(x, y, w, h, rad, ccw=False) -> str:
    rad = min(rad, w / 2.0, h / 2.0)
    if not ccw:
        return (
            f"M{r(x + rad)} {r(y)}H{r(x + w - rad)}"
            f"A{r(rad)} {r(rad)} 0 0 1 {r(x + w)} {r(y + rad)}"
            f"V{r(y + h - rad)}"
            f"A{r(rad)} {r(rad)} 0 0 1 {r(x + w - rad)} {r(y + h)}"
            f"H{r(x + rad)}"
            f"A{r(rad)} {r(rad)} 0 0 1 {r(x)} {r(y + h - rad)}"
            f"V{r(y + rad)}"
            f"A{r(rad)} {r(rad)} 0 0 1 {r(x + rad)} {r(y)}Z"
        )
    return (
        f"M{r(x + rad)} {r(y)}"
        f"A{r(rad)} {r(rad)} 0 0 0 {r(x)} {r(y + rad)}"
        f"V{r(y + h - rad)}"
        f"A{r(rad)} {r(rad)} 0 0 0 {r(x + rad)} {r(y + h)}"
        f"H{r(x + w - rad)}"
        f"A{r(rad)} {r(rad)} 0 0 0 {r(x + w)} {r(y + h - rad)}"
        f"V{r(y + rad)}"
        f"A{r(rad)} {r(rad)} 0 0 0 {r(x + w - rad)} {r(y)}Z"
    )


def poly(pts) -> str:
    bits = [f"M{r(pts[0][0])} {r(pts[0][1])}"]
    for x, y in pts[1:]:
        bits.append(f"L{r(x)} {r(y)}")
    bits.append("Z")
    return "".join(bits)


# --- letter widths ---
W = {
    "C": 96,
    "E": 82,
    "a": 86,
    "m": 124,
    "p": 90,
    "i": 38,
    "r": 64,
    "e": 86,
}


def L_C(x, y, h=CAP, s=STEM):
    w = W["C"]
    ro, ri = 22.0, 11.0
    return (
        f"M{r(x + ro)} {r(y)}H{r(x + w)}V{r(y + s)}"
        f"H{r(x + s + ri)}"
        f"A{r(ri)} {r(ri)} 0 0 0 {r(x + s)} {r(y + s + ri)}"
        f"V{r(y + h - s - ri)}"
        f"A{r(ri)} {r(ri)} 0 0 0 {r(x + s + ri)} {r(y + h - s)}"
        f"H{r(x + w)}V{r(y + h)}H{r(x + ro)}"
        f"A{r(ro)} {r(ro)} 0 0 1 {r(x)} {r(y + h - ro)}"
        f"V{r(y + ro)}"
        f"A{r(ro)} {r(ro)} 0 0 1 {r(x + ro)} {r(y)}Z"
    )


def L_E(x, y, h=CAP, s=STEM):
    """Bold E with open counters. Bars stay thick; gaps stay readable."""
    w = W["E"]
    bar = min(s, 28.0)
    mid_h = 20.0
    gap = (h - 2 * bar - mid_h) / 2
    mid_y = y + bar + gap
    arm = w - 10
    return poly(
        [
            (x, y),
            (x + w, y),
            (x + w, y + bar),
            (x + s, y + bar),
            (x + s, mid_y),
            (x + arm, mid_y),
            (x + arm, mid_y + mid_h),
            (x + s, mid_y + mid_h),
            (x + s, y + h - bar),
            (x + w, y + h - bar),
            (x + w, y + h),
            (x, y + h),
        ]
    )


def L_a(x, y, xh=XH, s=STEM):
    """Single-story a: round bowl fused to a right stem."""
    w = W["a"]
    bowl_w = w - 8
    outer = rrect(x, y, bowl_w, xh, 20)
    inset = 16
    hole = rrect(x + inset, y + inset, (w - s) - inset - 6, xh - 2 * inset, 10, ccw=True)
    stem = rect(x + w - s, y, s, xh)
    return outer + hole + stem


def L_e(x, y, xh=XH, s=STEM):
    """Lowercase e as one contour: open lower-right, crossbar cut from the right."""
    w = W["e"]
    ro, ri = 18.0, 8.0
    bar_top = y + 34
    bar_bot = y + 48
    return (
        f"M{r(x + ro)} {r(y)}"
        f"H{r(x + w - ro)}"
        f"A{r(ro)} {r(ro)} 0 0 1 {r(x + w)} {r(y + ro)}"
        f"V{r(bar_top)}"
        f"H{r(x + 16)}"
        f"V{r(bar_bot)}"
        f"H{r(x + w)}"
        f"V{r(y + xh - ro)}"
        f"A{r(ro)} {r(ro)} 0 0 1 {r(x + w - ro)} {r(y + xh)}"
        f"H{r(x + ro)}"
        f"A{r(ro)} {r(ro)} 0 0 1 {r(x)} {r(y + xh - ro)}"
        f"V{r(y + ro)}"
        f"A{r(ro)} {r(ro)} 0 0 1 {r(x + ro)} {r(y)}Z"
        f"M{r(x + 18)} {r(y + 14)}"
        f"V{r(bar_top)}"
        f"H{r(x + w - 18)}"
        f"V{r(y + 14)}Z"
    )


def L_m(x, y, xh=XH, s=STEM):
    """Three stems and two shoulders. Same-fill unions, no counters."""
    w = W["m"]
    stem = 28
    mid = x + (w - stem) / 2
    shoulder = 22
    return (
        rect(x, y, stem, xh)
        + rect(mid, y, stem, xh)
        + rect(x + w - stem, y, stem, xh)
        + rect(x, y, mid - x + stem, shoulder)
        + rect(mid, y, x + w - mid, shoulder)
    )


def L_p(x, y, xh=XH, s=STEM, desc=28):
    w = W["p"]
    rad = 16
    outer = (
        f"M{r(x)} {r(y)}H{r(x + w - rad)}"
        f"A{r(rad)} {r(rad)} 0 0 1 {r(x + w)} {r(y + rad)}"
        f"V{r(y + xh - rad)}"
        f"A{r(rad)} {r(rad)} 0 0 1 {r(x + w - rad)} {r(y + xh)}"
        f"H{r(x + s)}V{r(y + xh + desc)}H{r(x)}Z"
    )
    hole = rrect(x + s + 2, y + 16, w - s - 22, xh - 32, 8, ccw=True)
    return outer + hole


def L_i(x, y, xh=XH, s=STEM, tittle=True):
    # square tittle, stem drops to baseline of x-height
    t = 28
    stem = rect(x + 2, y, s, xh)
    if not tittle:
        return stem
    return rect(x + 2, y - 34, t, t) + stem


def L_r(x, y, xh=XH, s=STEM):
    w = W["r"]
    return (
        f"M{r(x)} {r(y)}H{r(x + s)}V{r(y + 18)}"
        f"H{r(x + w)}V{r(y + 18 + s - 6)}"
        f"H{r(x + s)}V{r(y + xh)}H{r(x)}Z"
    )


DRAW = {
    "C": L_C,
    "E": L_E,
    "a": L_a,
    "m": L_m,
    "p": L_p,
    "i": L_i,
    "r": L_r,
    "e": L_e,
}


def word_width(text: str) -> float:
    return sum(W[ch] for ch in text) + GAP * (len(text) - 1)


def draw_word(text: str, x: float, baseline: float, ink: str, scale=1.0, i_tittle=True) -> str:
    """baseline is the alphabetic baseline. Capitals sit on it; lowercase too."""
    parts = []
    cx = x
    for ch in text:
        if ch in ("C", "E"):
            y = baseline - CAP * scale
            path = DRAW[ch](cx, y, CAP * scale, STEM * scale)
        elif ch == "i":
            y = baseline - XH * scale
            path = L_i(cx, y, XH * scale, STEM * scale, tittle=i_tittle)
        elif ch == "p":
            y = baseline - XH * scale
            path = L_p(cx, y, XH * scale, STEM * scale, 26 * scale)
        else:
            y = baseline - XH * scale
            path = DRAW[ch](cx, y, XH * scale, STEM * scale)
        parts.append(f'<path fill="{ink}" fill-rule="nonzero" d="{path}"/>')
        cx += W[ch] * scale + GAP
    return "".join(parts)


def van(x, y, w, h, body, glass, wheel, hub) -> str:
    """Chunky side-view camper facing right. y is the roof."""
    body_h = h * 0.62
    cab_x = x + w * 0.62
    d = (
        f"M{r(x)} {r(y + h * 0.18)}"
        f"H{r(cab_x)}"
        f"L{r(x + w * 0.78)} {r(y + h * 0.38)}"
        f"H{r(x + w)}"
        f"V{r(y + body_h)}"
        f"H{r(x)}Z"
    )
    wr = h * 0.16
    wy = y + body_h
    bits = [
        f'<path d="{d}" fill="{body}"/>',
        f'<rect x="{r(x + w * 0.10)}" y="{r(y + h * 0.28)}" width="{r(w * 0.22)}" height="{r(h * 0.20)}" fill="{glass}"/>',
        f'<rect x="{r(x + w * 0.36)}" y="{r(y + h * 0.28)}" width="{r(w * 0.18)}" height="{r(h * 0.20)}" fill="{glass}"/>',
        f'<path d="{poly([(cab_x + 4, y + h * 0.28), (x + w * 0.78, y + h * 0.42), (x + w * 0.78, y + h * 0.52), (cab_x + 4, y + h * 0.52)])}" fill="{glass}"/>',
    ]
    for wx in (x + w * 0.24, x + w * 0.74):
        bits.append(f'<circle cx="{r(wx)}" cy="{r(wy)}" r="{r(wr)}" fill="{wheel}"/>')
        bits.append(f'<circle cx="{r(wx)}" cy="{r(wy)}" r="{r(wr * 0.42)}" fill="{hub}"/>')
    return "".join(bits)


def speed_bars(x, y, colors, widths) -> str:
    """Three tapering speed / road bars, dark to bright, biting rightward."""
    bits = []
    h = 22
    gap = 8
    for i, (col, w) in enumerate(zip(colors, widths)):
        yy = y + i * (h + gap)
        # right edge slanted so the bar cuts into the word
        bits.append(
            f'<path fill="{col}" d="M{r(x)} {r(yy)}H{r(x + w)}L{r(x + w - 16)} {r(yy + h)}H{r(x)}Z"/>'
        )
    return "".join(bits)


def particles(ox, oy, colors, kind) -> str:
    specs = {
        "leaf": [(0, 0, 13, 20), (18, -16, 9, -14), (32, -4, 7, 10), (24, -30, 6, 24), (44, -22, 8, -8)],
        "spark": [(0, 0, 12, 14), (16, -18, 8, -10), (30, -6, 6, 18), (22, -32, 5, 8), (42, -24, 7, -16)],
        "dust": [(0, 4, 11, -8), (16, -12, 8, 12), (30, 0, 6, -16), (22, -26, 5, 6), (40, -18, 7, 10)],
        "pine": [(0, 0, 12, 16), (17, -15, 8, -12), (31, -3, 6, 14), (23, -28, 5, 20), (42, -20, 7, -6)],
    }[kind]
    bits = []
    for i, (dx, dy, size, rot) in enumerate(specs):
        col = colors[i % len(colors)]
        bits.append(
            f'<rect x="{r(-size / 2)}" y="{r(-size / 2)}" width="{r(size)}" height="{r(size)}" fill="{col}" '
            f'transform="translate({r(ox + dx)} {r(oy + dy)}) rotate({r(rot)})"/>'
        )
    return "".join(bits)


def shadow_group(inner: str, dx=7, dy=8, color="#1a1612") -> str:
    return f'<g transform="translate({dx} {dy})" opacity="0.95">{inner}</g>'


PROPOSALS = {
    "a-pine": {
        "ink_dark": "#F4EFE4",
        "ink_light": "#1C241F",
        "shadow_dark": "#0E2418",
        "shadow_light": "#C9B89A",
        "bars": ["#1E4A32", "#2F7A4C", "#7BC47A"],
        "van_body": "#F4EFE4",
        "van_glass": "#7BC47A",
        "van_wheel": "#1C241F",
        "van_hub": "#7BC47A",
        "particles": ["#1E4A32", "#2F7A4C", "#7BC47A"],
        "accent": "#2F7A4C",
    },
    "b-fire": {
        "ink_dark": "#F7EBD4",
        "ink_light": "#2A1C14",
        "shadow_dark": "#3A1C10",
        "shadow_light": "#E2C7A4",
        "bars": ["#6A2E14", "#C45A22", "#E8A03A"],
        "van_body": "#F7EBD4",
        "van_glass": "#E8A03A",
        "van_wheel": "#2A1C14",
        "van_hub": "#E8A03A",
        "particles": ["#6A2E14", "#C45A22", "#F2C14E"],
        "accent": "#C45A22",
    },
    "c-dusk": {
        "ink_dark": "#F6EBDD",
        "ink_light": "#2A2230",
        "shadow_dark": "#2A1C28",
        "shadow_light": "#E0C8B4",
        "bars": ["#4A3558", "#C46A52", "#E8B56A"],
        "van_body": "#F6EBDD",
        "van_glass": "#E8B56A",
        "van_wheel": "#2A2230",
        "van_hub": "#E8B56A",
        "particles": ["#4A3558", "#C46A52", "#E8B56A"],
        "accent": "#C46A52",
    },
    "d-duskvalley": {
        "ink_dark": "#FBF2E0",
        "ink_light": "#24392E",
        "shadow_dark": "#1A2820",
        "shadow_light": "#E4D3B4",
        "bars": ["#2F5344", "#3F8F8B", "#F2A93C"],
        "van_body": "#FBF2E0",
        "van_glass": "#F2A93C",
        "van_wheel": "#24392E",
        "van_hub": "#F2A93C",
        "particles": ["#2F5344", "#3F8F8B", "#F2A93C"],
        "accent": "#3F8F8B",
    },
}


def lockup_a(p, ink, shadow) -> tuple[str, float, float]:
    """Van charges out of Camp; speed bars cut into Empire."""
    camp_base = 128
    emp_base = 268
    camp_x = 28
    bars_x = 18
    emp_x = 168
    camp = draw_word("Camp", camp_x, camp_base, ink, 1.0)
    empire = draw_word("Empire", emp_x, emp_base, ink, 1.0)
    camp_w = word_width("Camp")
    # van overlaps the p of Camp and sits on Empire
    vx = camp_x + camp_w - 36
    vy = 36
    van_svg = van(vx, vy, 168, 92, p["van_body"] if ink == p["ink_dark"] else p["ink_light"], p["van_glass"], p["van_wheel"], p["van_hub"])
    # recolor van body to match ink so it fuses with letters
    van_svg = van(vx, vy, 168, 92, ink, p["van_glass"], ink, p["van_hub"])
    bars = speed_bars(bars_x, 168, p["bars"], [150, 138, 126])
    parts = particles(vx + 150, vy + 8, p["particles"], "leaf")
    letters_shadow = draw_word("Camp", camp_x, camp_base, shadow, 1.0) + draw_word("Empire", emp_x, emp_base, shadow, 1.0)
    body = (
        bars
        + shadow_group(letters_shadow)
        + camp
        + empire
        + van_svg
        + parts
    )
    return body, 760, 310


def lockup_b(p, ink, shadow) -> tuple[str, float, float]:
    """Van sits on the wordmark as one silhouette; fire and sparks above."""
    camp_base = 168
    emp_base = 292
    x = 36
    camp = draw_word("Camp", x, camp_base, ink, 1.0)
    empire = draw_word("Empire", x - 4, emp_base, ink, 1.0)
    # van fused onto the top of Camp, same ink, overlapping letter tops
    vx, vy = 236, 34
    van_svg = van(vx, vy, 188, 92, ink, p["van_glass"], ink, p["van_hub"])
    # campfire on the roof: two logs and a two-tone flame
    fx, fy = vx + 78, vy + 4
    fire = (
        f'<path fill="{p["bars"][0]}" d="M{r(fx - 18)} {r(fy + 10)} L{r(fx + 16)} {r(fy + 2)} '
        f'L{r(fx + 18)} {r(fy + 10)} L{r(fx - 16)} {r(fy + 18)} Z"/>'
        f'<path fill="{p["bars"][1]}" d="M{r(fx - 16)} {r(fy + 2)} L{r(fx + 18)} {r(fy + 10)} '
        f'L{r(fx + 16)} {r(fy + 18)} L{r(fx - 18)} {r(fy + 10)} Z"/>'
        f'<path fill="{p["bars"][2]}" d="M{r(fx)} {r(fy - 46)} '
        f'C{r(fx + 18)} {r(fy - 22)} {r(fx + 20)} {r(fy - 4)} {r(fx + 8)} {r(fy + 6)} '
        f'C{r(fx + 2)} {r(fy + 12)} {r(fx - 2)} {r(fy + 12)} {r(fx - 8)} {r(fy + 6)} '
        f'C{r(fx - 20)} {r(fy - 4)} {r(fx - 18)} {r(fy - 22)} {r(fx)} {r(fy - 46)} Z"/>'
        f'<path fill="{p["bars"][0]}" d="M{r(fx)} {r(fy - 22)} '
        f'C{r(fx + 8)} {r(fy - 10)} {r(fx + 8)} {r(fy)} {r(fx)} {r(fy + 6)} '
        f'C{r(fx - 8)} {r(fy)} {r(fx - 8)} {r(fy - 10)} {r(fx)} {r(fy - 22)} Z"/>'
    )
    bars = speed_bars(16, 188, p["bars"], [118, 108, 98])
    # short stacked bars tucked under Camp, left of Empire's E — keep a color cue
    parts = particles(vx + 170, vy - 10, p["particles"], "spark")
    letters_shadow = draw_word("Camp", x, camp_base, shadow, 1.0) + draw_word("Empire", x - 4, emp_base, shadow, 1.0)
    body = bars + shadow_group(letters_shadow) + camp + empire + van_svg + fire + parts
    return body, 760, 330


def lockup_c(p, ink, shadow) -> tuple[str, float, float]:
    """Wordmark rides a dusk highway; wheels sit in the baseline."""
    camp_base = 132
    emp_base = 268
    x = 40
    camp = draw_word("Camp", x, camp_base, ink, 1.0)
    empire = draw_word("Empire", x + 8, emp_base, ink, 1.0)
    # highway runs under Empire and continues past the word
    road_y = 276
    road = (
        f'<path fill="{p["bars"][0]}" d="M12 {r(road_y)}H700L684 {r(road_y + 18)}H12Z"/>'
        f'<path fill="{p["bars"][1]}" d="M12 {r(road_y + 22)}H688L672 {r(road_y + 40)}H12Z"/>'
        f'<path fill="{p["bars"][2]}" d="M12 {r(road_y + 44)}H676L660 {r(road_y + 62)}H12Z"/>'
    )
    # wheels biting the baseline of Empire
    wheels = ""
    for wx in (120, 560):
        wheels += f'<circle cx="{wx}" cy="{r(emp_base + 6)}" r="28" fill="{ink}"/>'
        wheels += f'<circle cx="{wx}" cy="{r(emp_base + 6)}" r="12" fill="{p["bars"][2]}"/>'
    # tent peak rising from the C of Camp — a small ridge fused to the letter top
    peak = f'<path fill="{ink}" d="M{r(x + 18)} {r(camp_base - CAP)} L{r(x + 52)} {r(camp_base - CAP - 28)} L{r(x + 86)} {r(camp_base - CAP)} Z"/>'
    parts = particles(640, 70, p["particles"], "dust")
    letters_shadow = draw_word("Camp", x, camp_base, shadow, 1.0) + draw_word("Empire", x + 8, emp_base, shadow, 1.0)
    body = road + shadow_group(letters_shadow) + camp + empire + peak + wheels + parts
    return body, 740, 360


def lockup_d(p, ink, shadow) -> tuple[str, float, float]:
    """Game palette. Ridge sits in Camp; van parks in the valley; tent is the i."""
    camp_base = 148
    emp_base = 286
    x = 32
    camp = draw_word("Camp", x, camp_base, ink, 1.0)
    empire = draw_word("Empire", x + 16, emp_base, ink, 1.0, i_tittle=False)
    camp_w = word_width("Camp")
    # mountain ridge tucked behind Camp, peaks rising through the letter gaps
    ridge_y = camp_base - CAP + 8
    ridge = (
        f'<path fill="{p["bars"][0]}" d="M{r(x - 8)} {r(camp_base - 18)} '
        f'L{r(x + 70)} {r(ridge_y - 28)} L{r(x + 128)} {r(ridge_y + 10)} '
        f'L{r(x + 196)} {r(ridge_y - 36)} L{r(x + camp_w + 8)} {r(camp_base - 18)} Z"/>'
        f'<path fill="{p["bars"][1]}" d="M{r(x + 150)} {r(ridge_y + 4)} '
        f'L{r(x + 196)} {r(ridge_y - 36)} L{r(x + 236)} {r(ridge_y + 8)} Z"/>'
    )
    # van parked in the valley, wheels biting Empire, body overlapping p
    vx = x + camp_w - 92
    vy = camp_base - 8
    van_svg = van(vx, vy, 188, 96, ink, p["van_glass"], ink, p["van_hub"])
    # tent replaces the i tittle so the letter and the camp share one mark
    ix = x + 16 + word_width("Emp")
    tent_base = emp_base - CAP + 6
    tent = (
        f'<path fill="{ink}" d="M{r(ix + 18)} {r(tent_base - 40)} '
        f'L{r(ix + 50)} {r(tent_base)} L{r(ix - 14)} {r(tent_base)} Z"/>'
        f'<path fill="{p["bars"][2]}" d="M{r(ix + 18)} {r(tent_base - 18)} '
        f'L{r(ix + 32)} {r(tent_base)} H{r(ix + 4)} Z"/>'
    )
    bars = speed_bars(14, 188, p["bars"], [148, 136, 124])
    parts = particles(vx + 150, vy - 6, p["particles"], "pine")
    letters_shadow = draw_word("Camp", x, camp_base, shadow, 1.0) + draw_word("Empire", x + 16, emp_base, shadow, 1.0, i_tittle=False)
    body = ridge + bars + shadow_group(letters_shadow) + camp + empire + van_svg + tent + parts
    return body, 760, 330


BUILDERS = {
    "a-pine": lockup_a,
    "b-fire": lockup_b,
    "c-dusk": lockup_c,
    "d-duskvalley": lockup_d,
}


def wrap(body: str, w: float, h: float, skew=-6) -> str:
    # skew the whole mark for forward motion; pad the viewBox so nothing clips
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {r(w)} {r(h)}" role="img" aria-label="Camp Empire">'
        f"<title>Camp Empire</title>"
        f'<g transform="translate(18 0) skewX({skew})">{body}</g>'
        f"</svg>\n"
    )


def icon_svg(pid: str, p: dict) -> str:
    ink = "#F4EFE4"
    bg = "#1C241F"
    if pid == "b-fire":
        mark = van(8, 16, 48, 32, ink, p["van_glass"], ink, p["van_hub"])
        mark += f'<path fill="{p["bars"][2]}" d="M32 8 C38 16 38 22 32 26 C26 22 26 16 32 8Z"/>'
    elif pid == "c-dusk":
        mark = (
            f'<path fill="{p["bars"][2]}" d="M8 40 L24 16 L34 30 L44 14 L56 40 Z"/>'
            f'<circle cx="46" cy="16" r="6" fill="{p["bars"][2]}"/>'
            f'<circle cx="22" cy="46" r="7" fill="{ink}"/>'
            f'<circle cx="42" cy="46" r="7" fill="{ink}"/>'
        )
    elif pid == "d-duskvalley":
        mark = (
            f'<path fill="{ink}" d="M32 10 L52 46 H12 Z"/>'
            f'<path fill="{p["bars"][2]}" d="M32 24 L40 46 H24 Z"/>'
        )
    else:
        mark = van(8, 14, 48, 34, ink, p["van_glass"], ink, p["van_hub"])
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" role="img" aria-label="Camp Empire">'
        f'<rect width="64" height="64" rx="10" fill="{bg}"/>{mark}</svg>\n'
    )


def proof() -> str:
    ink = "#F4EFE4"
    parts = [
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 980 180">',
        '<rect width="980" height="180" fill="#111"/>',
        draw_word("Camp", 16, 130, ink),
        draw_word("Empire", 360, 140, ink),
        "</svg>\n",
    ]
    return "".join(parts)


def main():
    for pid, p in PROPOSALS.items():
        dark, w, h = BUILDERS[pid](p, p["ink_dark"], p["shadow_dark"])
        light, _, _ = BUILDERS[pid](p, p["ink_light"], p["shadow_light"])
        (OUT / f"{pid}-dark.svg").write_text(wrap(dark, w, h), encoding="utf-8")
        (OUT / f"{pid}-light.svg").write_text(wrap(light, w, h), encoding="utf-8")
        (OUT / f"{pid}-icon.svg").write_text(icon_svg(pid, p), encoding="utf-8")
        print("wrote", pid)


if __name__ == "__main__":
    main()
