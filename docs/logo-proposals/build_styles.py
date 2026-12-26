#!/usr/bin/env python3
"""Nine logo proposals in three reference styles.

Wordmarks are Inter Bold / Inter Bold Italic outlines shaped with HarfBuzz,
then written as SVG paths. The SVG files do not depend on installed fonts.
Marks are original geometric cuts for Camp Empire.
"""
from __future__ import annotations

from pathlib import Path

import uharfbuzz as hb
from fontTools.misc.transform import Transform
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont

OUT = Path(__file__).resolve().parent
FONT_BOLD = "/usr/share/fonts/truetype/macos/Inter-Bold.ttf"
FONT_ITALIC = "/usr/share/fonts/truetype/macos/Inter-BoldItalic.ttf"

PAPER = "#FBF2E0"
INK = "#141414"
CREAM = "#F4F0E6"
PINE = "#2F7A4C"
AMBER = "#F2A93C"
DUSK = "#C46A52"


def r(n: float) -> str:
    v = round(float(n), 2)
    return str(int(v)) if v == int(v) else f"{v:.2f}".rstrip("0").rstrip(".")


class Face:
    def __init__(self, path: str):
        self.path = path
        self.tt = TTFont(path)
        self.gs = self.tt.getGlyphSet()
        self.order = self.tt.getGlyphOrder()
        self.hb_face = hb.Face(Path(path).read_bytes())
        self.hb_font = hb.Font(self.hb_face)
        self.upem = self.hb_face.upem

    def shape(self, text: str):
        buf = hb.Buffer()
        buf.add_str(text)
        buf.guess_segment_properties()
        hb.shape(self.hb_font, buf)
        return list(zip(buf.glyph_infos, buf.glyph_positions))

    def width(self, text: str, size: float, tracking: float = 0.0) -> float:
        scale = size / self.upem
        glyphs = self.shape(text)
        if not glyphs:
            return 0.0
        adv = sum(pos.x_advance for _, pos in glyphs) * scale
        return adv + tracking * size * max(len(text) - 1, 0)

    def paths(self, text: str, x: float, baseline: float, size: float, tracking: float = 0.0) -> str:
        scale = size / self.upem
        glyphs = self.shape(text)
        parts = []
        cx = x
        for i, (info, pos) in enumerate(glyphs):
            name = self.order[info.codepoint]
            pen = SVGPathPen(self.gs)
            transform = Transform(
                scale,
                0,
                0,
                -scale,
                cx + pos.x_offset * scale,
                baseline - pos.y_offset * scale,
            )
            self.gs[name].draw(TransformPen(pen, transform))
            d = pen.getCommands()
            if d:
                parts.append(d)
            cx += pos.x_advance * scale
            if i < len(glyphs) - 1:
                cx += tracking * size
        return " ".join(parts)


BOLD = Face(FONT_BOLD)
ITALIC = Face(FONT_ITALIC)


def text_path(face: Face, text: str, x: float, baseline: float, size: float, fill: str, tracking: float = 0.0) -> str:
    d = face.paths(text, x, baseline, size, tracking)
    return f'<path fill="{fill}" d="{d}"/>'


def svg(body: str, w: float, h: float, label: str = "Camp Empire") -> str:
    return (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {r(w)} {r(h)}" '
        f'role="img" aria-label="{label}">'
        f"<title>{label}</title>{body}</svg>\n"
    )


def chamfer_rect(x, y, w, h, cut) -> str:
    """Shadow-studio block: 45° cuts on top-left and bottom-right."""
    return (
        f"M{r(x + cut)} {r(y)}H{r(x + w)}V{r(y + h - cut)}"
        f"L{r(x + w - cut)} {r(y + h)}H{r(x)}V{r(y + cut)}Z"
    )


def circle(cx, cy, rad) -> str:
    return (
        f"M{r(cx + rad)} {r(cy)}"
        f"A{r(rad)} {r(rad)} 0 1 0 {r(cx - rad)} {r(cy)}"
        f"A{r(rad)} {r(rad)} 0 1 0 {r(cx + rad)} {r(cy)}Z"
    )


def van_hole(x, y, w, h) -> str:
    """Side-view camper facing right, used as a negative-space cut."""
    body_b = y + h * 0.70
    cab = x + w * 0.62
    d = (
        f"M{r(x)} {r(y + h * 0.22)}"
        f"H{r(cab)}"
        f"L{r(x + w * 0.78)} {r(y + h * 0.42)}"
        f"H{r(x + w)}"
        f"V{r(body_b)}"
        f"H{r(x)}Z"
    )
    win1 = (
        f"M{r(x + w * 0.10)} {r(y + h * 0.32)}"
        f"H{r(x + w * 0.32)}V{r(y + h * 0.52)}H{r(x + w * 0.10)}Z"
    )
    win2 = (
        f"M{r(x + w * 0.38)} {r(y + h * 0.32)}"
        f"H{r(x + w * 0.56)}V{r(y + h * 0.52)}H{r(x + w * 0.38)}Z"
    )
    wind = (
        f"M{r(cab + w * 0.04)} {r(y + h * 0.32)}"
        f"L{r(x + w * 0.76)} {r(y + h * 0.46)}"
        f"V{r(y + h * 0.56)}H{r(cab + w * 0.04)}Z"
    )
    wheels = circle(x + w * 0.26, body_b, h * 0.16) + circle(x + w * 0.74, body_b, h * 0.16)
    # windows are filled back in the mark color by drawing them after the hole,
    # so the hole path only punches body + wheels.
    return d + wheels, win1 + win2 + wind


# --- Style 1: Shadow Studio -------------------------------------------------

def style_s(kind: str, ink: str, hole: str, accent: str | None) -> tuple[str, float, float]:
    mark = 168.0
    cut = 28.0
    gap = 28.0
    pad = 24.0
    size_top = 54.0
    size_bot = 54.0
    tracking = -0.03
    camp_w = BOLD.width("Camp", size_top, tracking)
    emp_w = BOLD.width("Empire", size_bot, tracking)
    text_w = max(camp_w, emp_w)
    mark_x = pad + text_w + gap
    mark_y = 28.0
    w = mark_x + mark + pad
    h = mark_y + mark + 28.0
    # right-align both lines to the mark
    camp_x = mark_x - gap - camp_w
    emp_x = mark_x - gap - emp_w
    camp_base = mark_y + 68
    emp_base = mark_y + 136
    words = (
        text_path(BOLD, "Camp", camp_x, camp_base, size_top, ink, tracking)
        + text_path(BOLD, "Empire", emp_x, emp_base, size_bot, ink, tracking)
    )
    block = chamfer_rect(mark_x, mark_y, mark, mark, cut)
    ix, iy, iw, ih = mark_x + 24, mark_y + 42, 120, 84
    extras = ""
    if kind == "s1":
        holes, windows = van_hole(ix, iy, iw, ih)
        mark_svg = (
            f'<path fill="{ink}" fill-rule="evenodd" d="{block}{holes}"/>'
            f'<path fill="{ink}" d="{windows}"/>'
        )
    elif kind == "s2":
        # geometric C opening right, camp window in the counter, tent peak above
        c_hole = (
            f"M{r(mark_x + 42)} {r(mark_y + 52)}"
            f"H{r(mark_x + 126)}V{r(mark_y + 74)}"
            f"H{r(mark_x + 68)}V{r(mark_y + 108)}"
            f"H{r(mark_x + 126)}V{r(mark_y + 130)}"
            f"H{r(mark_x + 42)}Z"
        )
        window = (
            f"M{r(mark_x + 80)} {r(mark_y + 82)}"
            f"H{r(mark_x + 112)}V{r(mark_y + 100)}H{r(mark_x + 80)}Z"
        )
        tent = (
            f"M{r(mark_x + 84)} {r(mark_y + 18)}"
            f"L{r(mark_x + 112)} {r(mark_y + 44)}"
            f"H{r(mark_x + 56)}Z"
        )
        mark_svg = (
            f'<path fill="{ink}" fill-rule="evenodd" d="{block}{c_hole}{window}{tent}"/>'
        )
    else:
        tent = (
            f"M{r(mark_x + 84)} {r(mark_y + 32)}"
            f"L{r(mark_x + 124)} {r(mark_y + 96)}"
            f"H{r(mark_x + 44)}Z"
        )
        door = (
            f"M{r(mark_x + 84)} {r(mark_y + 62)}"
            f"L{r(mark_x + 98)} {r(mark_y + 96)}"
            f"H{r(mark_x + 70)}Z"
        )
        ridge = (
            f"M{r(mark_x + 26)} {r(mark_y + 128)}"
            f"L{r(mark_x + 58)} {r(mark_y + 100)}"
            f"L{r(mark_x + 84)} {r(mark_y + 118)}"
            f"L{r(mark_x + 116)} {r(mark_y + 92)}"
            f"L{r(mark_x + 144)} {r(mark_y + 128)}Z"
        )
        wheel = circle(mark_x + 84, mark_y + 146, 11)
        mark_svg = f'<path fill="{ink}" fill-rule="evenodd" d="{block}{tent}{ridge}{wheel}"/>'
        if accent:
            extras = f'<path fill="{accent}" d="{door}"/>'
        else:
            extras = f'<path fill="{hole}" d="{door}"/>'
    return words + mark_svg + extras, w, h


def icon_s(kind: str, bg: str, ink: str, accent: str | None) -> str:
    body, _, _ = style_s(kind, ink, bg, accent)
    # icon uses only the mark, recentered
    mark = 48.0
    cut = 8.0
    x = y = 8.0
    block = chamfer_rect(x, y, mark, mark, cut)
    if kind == "s1":
        holes, windows = van_hole(x + 8, y + 14, 32, 22)
        mark_svg = (
            f'<path fill="{ink}" fill-rule="evenodd" d="{block}{holes}"/>'
            f'<path fill="{ink}" d="{windows}"/>'
        )
    elif kind == "s2":
        c_hole = f"M{r(x + 14)} {r(y + 14)}H{r(x + 36)}V{r(y + 20)}H{r(x + 20)}V{r(y + 28)}H{r(x + 36)}V{r(y + 34)}H{r(x + 14)}Z"
        window = f"M{r(x + 23)} {r(y + 22)}H{r(x + 32)}V{r(y + 27)}H{r(x + 23)}Z"
        tent = f"M{r(x + 24)} {r(y + 10)}L{r(x + 33)} {r(y + 19)}H{r(x + 15)}Z"
        mark_svg = (
            f'<path fill="{ink}" fill-rule="evenodd" d="{block}{c_hole}{window}{tent}"/>'
        )
    else:
        tent = f"M{r(x + 24)} {r(y + 10)}L{r(x + 38)} {r(y + 32)}H{r(x + 10)}Z"
        ridge = (
            f"M{r(x + 8)} {r(y + 36)}L{r(x + 18)} {r(y + 24)}L{r(x + 26)} {r(y + 32)}"
            f"L{r(x + 36)} {r(y + 20)}L{r(x + 42)} {r(y + 36)}Z"
        )
        wheel = circle(x + 24, y + 40, 4.5)
        door = f"M{r(x + 24)} {r(y + 20)}L{r(x + 29)} {r(y + 32)}H{r(x + 19)}Z"
        mark_svg = f'<path fill="{ink}" fill-rule="evenodd" d="{block}{tent}{ridge}{wheel}"/>'
        mark_svg += f'<path fill="{accent or bg}" d="{door}"/>'
    return svg(f'<rect width="64" height="64" rx="10" fill="{bg}"/>{mark_svg}', 64, 64)


# --- Style 2: Krakken -------------------------------------------------------

def word_stack(ink: str, x: float, y: float, size: float = 52.0) -> tuple[str, float]:
    tracking = -0.02
    camp = text_path(BOLD, "CAMP", x, y, size, ink, tracking)
    emp = text_path(BOLD, "EMPIRE", x, y + size * 1.02, size, ink, tracking)
    w = max(BOLD.width("CAMP", size, tracking), BOLD.width("EMPIRE", size, tracking))
    return camp + emp, w


def style_k(kind: str, ink: str, accent: str | None) -> tuple[str, float, float]:
    pad = 28.0
    if kind == "k1":
        # chunky camper totem: solid body, windshield cut, wheel-arch bites
        totem = (
            "M28 28H268L348 112H430V214H28Z"
            "M72 214A34 34 0 0 1 140 214Z"
            "M312 214A34 34 0 0 1 380 214Z"
            "M68 68H176V128H68Z"
            "M196 68H252V128H196Z"
            "M286 118L340 158V184H286Z"
        )
        # evenodd: body minus windows, windshield, wheel arches
        mark = f'<path fill="{ink}" fill-rule="evenodd" d="{totem}"/>'
        mark_w, mark_h = 430, 228
    elif kind == "k2":
        # solid block, C cut from the right, tent peak rising from the top
        block = "M36 78H300V250H36Z"
        c_cut = "M150 112H300V142H186V186H300V216H150Z"
        tent = "M156 78L214 16L272 78Z"
        peak = "M214 16L242 78H186Z"
        mark = (
            f'<path fill="{ink}" fill-rule="evenodd" d="{block}{c_cut}"/>'
            f'<path fill="{ink}" d="{tent}"/>'
        )
        if accent:
            mark += f'<path fill="{accent}" d="{peak}"/>'
        mark_w, mark_h = 300, 250
    else:
        # CE monogram block with a road slash and a wheel
        block = "M36 48H340V236H36Z"
        c_cut = "M78 84H168V108H106V176H168V200H78Z"
        e_cut = (
            "M196 84H300V108H224V124H286V148H224V176H300V200H196Z"
        )
        road = "M36 236L340 188V236Z"
        wheel = circle(292, 214, 22)
        hub = circle(292, 214, 8)
        mark = f'<path fill="{ink}" fill-rule="evenodd" d="{block}{c_cut}{e_cut}{road}{wheel}"/>'
        mark += f'<path fill="{accent or ink}" d="{hub}"/>'
        mark_w, mark_h = 340, 236
    words, text_w = word_stack(ink, pad, mark_h + 78)
    w = max(mark_w, text_w + pad) + pad
    h = mark_h + 78 + 52 * 1.02 + 36
    return mark + words, w, h


def icon_k(kind: str, bg: str, ink: str, accent: str | None) -> str:
    # reuse the totem, scaled into 64
    body, w, h = style_k(kind, ink, accent)
    # strip the word stack by rebuilding mark-only via a clipped group
    # simpler: draw a compact version
    if kind == "k1":
        d = (
            "M8 16H34L44 28H56V46H8Z"
            "M14 46A5 5 0 0 1 24 46Z"
            "M42 46A5 5 0 0 1 52 46Z"
            "M14 22H26V32H14Z"
            "M29 22H36V32H29Z"
            "M40 28L48 34V38H40Z"
        )
        mark = f'<path fill="{ink}" fill-rule="evenodd" d="{d}"/>'
    elif kind == "k2":
        block = "M10 22H50V52H10Z"
        c_cut = "M28 28H50V33H34V41H50V46H28Z"
        tent = "M30 22L38 12L46 22Z"
        mark = (
            f'<path fill="{ink}" fill-rule="evenodd" d="{block}{c_cut}"/>'
            f'<path fill="{ink}" d="{tent}"/>'
        )
    else:
        block = "M8 12H56V50H8Z"
        c_cut = "M14 18H28V22H18V38H28V42H14Z"
        e_cut = "M32 18H50V22H37V26H47V30H37V38H50V42H32Z"
        road = "M8 50L56 40V50Z"
        wheel = circle(48, 46, 5)
        mark = f'<path fill="{ink}" fill-rule="evenodd" d="{block}{c_cut}{e_cut}{road}{wheel}"/>'
    return svg(f'<rect width="64" height="64" rx="10" fill="{bg}"/>{mark}', 64, 64)


# --- Style 3: re-forma ------------------------------------------------------

def style_r(kind: str, sticker: str, type_fill: str, accent: str | None) -> tuple[str, float, float]:
    if kind == "r1":
        top = "M78 36L292 18L318 92L96 118Z"
        bot = "M42 128L430 108L456 214L28 248Z"
        camp_w = ITALIC.width("camp-", 52, -0.02)
        emp_w = ITALIC.width("empire", 64, -0.025)
        words = (
            f'<g transform="rotate(-8 190 70)">{text_path(ITALIC, "camp-", 118, 86, 52, type_fill, -0.02)}</g>'
            f'<g transform="rotate(-3 240 180)">{text_path(ITALIC, "empire", 78, 196, 64, type_fill, -0.025)}</g>'
        )
        body = f'<path fill="{sticker}" d="{top}"/><path fill="{sticker}" d="{bot}"/>{words}'
        return body, 490, 280
    if kind == "r2":
        # sticker silhouette is a charging camper; type sits in the body
        van = "M28 64H248L322 128H448V208H28Z"
        wheels = circle(112, 208, 28) + circle(356, 208, 28)
        hubs = circle(112, 208, 11) + circle(356, 208, 11)
        wind = "M262 80L312 122V150H262Z"
        body = (
            f'<path fill="{sticker}" fill-rule="evenodd" d="{van}{wheels}{wind}"/>'
            f'<path fill="{type_fill}" d="{hubs}"/>'
            + text_path(ITALIC, "camp", 52, 118, 34, type_fill, -0.02)
            + text_path(ITALIC, "empire", 52, 176, 42, type_fill, -0.025)
        )
        return body, 490, 270
    # r3: road-sign sticker plus a tent tab
    top = "M70 42L300 22L324 100L88 124Z"
    bot = "M36 136L448 112L470 220L22 252Z"
    tent = "M404 54L462 128H346Z"
    door = "M404 86L426 128H382Z"
    body = (
        f'<path fill="{sticker}" d="{top}"/>'
        f'<path fill="{sticker}" d="{bot}"/>'
        f'<path fill="{accent or sticker}" d="{tent}"/>'
        f'<path fill="{sticker}" d="{door}"/>'
        f'<g transform="rotate(-7 180 74)">{text_path(ITALIC, "camp", 112, 90, 50, type_fill, -0.02)}</g>'
        f'<g transform="rotate(-3 240 184)">{text_path(ITALIC, "empire", 70, 200, 62, type_fill, -0.025)}</g>'
    )
    return body, 500, 284


def icon_r(kind: str, bg: str, sticker: str, type_fill: str, accent: str | None) -> str:
    if kind == "r2":
        van = "M6 20H28L40 32H58V44H6Z"
        wheels = circle(18, 44, 6) + circle(46, 44, 6)
        wind = "M32 24L40 32V36H32Z"
        mark = f'<path fill="{sticker}" fill-rule="evenodd" d="{van}{wheels}{wind}"/>'
    else:
        top = "M14 10L40 6L44 22L16 26Z"
        bot = "M8 28L54 24L58 48H6Z"
        mark = f'<path fill="{sticker}" d="{top}"/><path fill="{sticker}" d="{bot}"/>'
        if kind == "r3" and accent:
            mark += f'<path fill="{accent}" d="M46 16L56 30H36Z"/>'
    return svg(f'<rect width="64" height="64" rx="10" fill="{bg}"/>{mark}', 64, 64)


PROPOSALS = {
    "s1": "s",
    "s2": "s",
    "s3": "s",
    "k1": "k",
    "k2": "k",
    "k3": "k",
    "r1": "r",
    "r2": "r",
    "r3": "r",
}


def build_one(pid: str) -> None:
    family = PROPOSALS[pid]
    if family == "s":
        accent = PINE if pid == "s3" else None
        dark, w, h = style_s(pid, CREAM, "#0B0B0B", accent)
        light, _, _ = style_s(pid, INK, PAPER, accent)
        (OUT / f"{pid}-dark.svg").write_text(svg(dark, w, h), encoding="utf-8")
        (OUT / f"{pid}-light.svg").write_text(svg(light, w, h), encoding="utf-8")
        (OUT / f"{pid}-icon.svg").write_text(icon_s(pid, "#141414", CREAM, accent), encoding="utf-8")
    elif family == "k":
        accent = AMBER if pid == "k3" else None
        dark, w, h = style_k(pid, CREAM, accent)
        light, _, _ = style_k(pid, INK, accent if pid == "k3" else None)
        (OUT / f"{pid}-dark.svg").write_text(svg(dark, w, h), encoding="utf-8")
        (OUT / f"{pid}-light.svg").write_text(svg(light, w, h), encoding="utf-8")
        (OUT / f"{pid}-icon.svg").write_text(icon_k(pid, "#141414", CREAM, accent), encoding="utf-8")
    else:
        accent = AMBER if pid in ("r2", "r3") else None
        # dark page: cream stickers, dark type; light page: black stickers, white type
        dark, w, h = style_r(pid, CREAM, INK, accent)
        light, _, _ = style_r(pid, INK, "#FFFFFF", accent)
        (OUT / f"{pid}-dark.svg").write_text(svg(dark, w, h), encoding="utf-8")
        (OUT / f"{pid}-light.svg").write_text(svg(light, w, h), encoding="utf-8")
        (OUT / f"{pid}-icon.svg").write_text(icon_r(pid, "#141414", CREAM, INK, accent), encoding="utf-8")
    print("wrote", pid)


def main():
    for pid in PROPOSALS:
        build_one(pid)


if __name__ == "__main__":
    main()
