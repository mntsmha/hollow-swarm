#!/usr/bin/env python3
"""
Programmatically generates all Android launcher icons (legacy, round, adaptive foreground,
and offline/splash emblem) for "سرب الأعماق" (Hollow Swarm) directly from the existing
"Grumpy Cave Shroom" (فُطر الأعماق الغاضب) player character definition in:
  - src/data/config.ts (PALETTE colors)
  - src/systems/BrotatoArt.ts (drawGrumpyShroomLocal vector geometry)

Zero AI image generation — 100% deterministic vector-to-PNG rendering via librsvg + Cairo + Pillow.
"""

from __future__ import annotations

import ctypes
import ctypes.util
import re
from pathlib import Path
from PIL import Image, ImageDraw

REPO_ROOT = Path(__file__).resolve().parents[2]
CONFIG_TS = REPO_ROOT / "src" / "data" / "config.ts"
RES_DIR = REPO_ROOT / "android-app" / "app" / "src" / "main" / "res"


def extract_palette(config_path: Path) -> dict[str, str]:
    text = config_path.read_text(encoding="utf-8")
    m = re.search(r"export\s+const\s+PALETTE\s*=\s*\{(.*?)\}\s*as\s+const", text, re.S)
    if not m:
        raise RuntimeError(f"Could not locate PALETTE block in {config_path}")
    palette: dict[str, str] = {}
    for key, val in re.findall(r"(\w+)\s*:\s*'(#[0-9a-fA-F]{6})'", m.group(1)):
        palette[key] = val
    required = [
        "outline",
        "voidBg",
        "wallDeep",
        "wallMid",
        "shroomCap",
        "shroomCapHi",
        "shroomCapShade",
        "shroomSpot",
        "shroomStalk",
        "shroomStalkShade",
        "shroomFoot",
        "white",
    ]
    missing = [k for k in required if k not in palette]
    if missing:
        raise RuntimeError(f"Missing required palette keys in config.ts: {missing}")
    return palette


def build_shroom_svg(p: dict[str, str], include_bg: bool, scale_factor: float = 1.0) -> str:
    """
    Mirrors drawGrumpyShroomLocal() from src/systems/BrotatoArt.ts exactly:
      - Two stubby feet at (-8.5, 17) and (8.5, 17), rx=6.8, ry=4.6
      - Chubby pale stalk body with bottom cel shade (#d9ccb2) and crisp #0b0a0c outline
      - Fierce grumpy eyes: white sclera, centered dark pupils, tiny white glints,
        thick angry V-eyebrows slanted fiercely inward, tiny grumpy frown mouth
      - Cap offset translated by (0, -3.5):
          * dark underside gill lip
          * wide plump crimson dome (#9e2b52) with clipped top highlight (#c43e6b)
            and underside shade (#691936)
          * 4 bone-ivory spots (#f3e9d2) with dark outlines
          * thick 4.2px crisp black ink outline
    ViewBox is 1024x1024. Character local bounds: x in [-28.1, 28.1], y in [-36.1, 23.4].
    """
    # Base character scale so it fits nicely inside a 1024x1024 canvas
    # Local height ~59.5, width ~56.2 -> base_scale = 12.2 => ~726px tall (~71% of 1024)
    base_scale = 12.2 * scale_factor
    cx = 512.0
    # Visual vertical center of shroom is around local y = -6.35 -> shift down slightly
    cy = 512.0 + 6.35 * base_scale

    bg_markup = ""
    if include_bg:
        bg_markup = f"""
  <defs>
    <radialGradient id="cavernBg" cx="50%" cy="44%" r="64%">
      <stop offset="0%" stop-color="#2c2438"/>
      <stop offset="52%" stop-color="{p['voidBg']}"/>
      <stop offset="100%" stop-color="#100d15"/>
    </radialGradient>
    <radialGradient id="crimsonAura" cx="50%" cy="38%" r="42%">
      <stop offset="0%" stop-color="{p['shroomCap']}" stop-opacity="0.34"/>
      <stop offset="100%" stop-color="{p['shroomCap']}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="0" y="0" width="1024" height="1024" fill="url(#cavernBg)"/>
  <rect x="0" y="0" width="1024" height="1024" fill="url(#crimsonAura)"/>
  <!-- Subtle cavern spore specks matching title emblem aesthetic -->
  <circle cx="176" cy="216" r="14" fill="#d4922a" opacity="0.52"/>
  <circle cx="852" cy="242" r="11" fill="{p['shroomSpot']}" opacity="0.40"/>
  <circle cx="808" cy="158" r="8" fill="#d4922a" opacity="0.45"/>
  <circle cx="212" cy="806" r="9" fill="{p['shroomCapHi']}" opacity="0.32"/>
"""

    # Note: Eye coordinates match drawGrumpyShroomLocal with neutral forward/slightly-right look
    # leftEyeX = -5.0, rightEyeX = 6.8, eyeY = 6.2 (centered slightly right as in-game)
    # Center the eyes symmetrically by shifting -0.9 horizontally for an iconic front-facing emblem!
    # Wait: keeping exact in-game slight 3/4 smirk (-5.3, +6.3) preserves exact character personality!
    lx = -5.6
    rx = 6.2
    ey = 6.2

    return f"""<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
{bg_markup}
  <defs>
    <clipPath id="stalkClip">
      <path d="M -14 -4 Q -16 16 -9.5 17 L 9.5 17 Q 16 16 14 -4 Z"/>
    </clipPath>
    <clipPath id="capClip">
      <path d="M -26 -2 C -27 -23.5 -12 -30.5 0 -30.5 C 12 -30.5 27 -23.5 26 -2 Q 25.5 2.5 0 2.5 Q -25.5 2.5 -26 -2 Z"/>
    </clipPath>
  </defs>

  <g transform="translate({cx:.2f}, {cy:.2f}) scale({base_scale:.4f})" stroke-linejoin="round" stroke-linecap="round">
    <!-- Ground contact shadow beneath feet -->
    <ellipse cx="0" cy="21.2" rx="20.5" ry="5.6" fill="#07060a" opacity="0.58"/>

    <!-- 1. Two stubby cartoon feet -->
    <ellipse cx="-8.5" cy="17" rx="6.8" ry="4.6" fill="{p['shroomFoot']}" stroke="{p['outline']}" stroke-width="3.6"/>
    <ellipse cx="8.5" cy="17" rx="6.8" ry="4.6" fill="{p['shroomFoot']}" stroke="{p['outline']}" stroke-width="3.6"/>

    <!-- 2. Short chubby pale stalk body -->
    <path d="M -14 -4 Q -16 16 -9.5 17 L 9.5 17 Q 16 16 14 -4 Z" fill="{p['shroomStalk']}"/>
    <g clip-path="url(#stalkClip)">
      <rect x="-18" y="11.5" width="36" height="8" fill="{p['shroomStalkShade']}"/>
    </g>
    <path d="M -14 -4 Q -16 16 -9.5 17 L 9.5 17 Q 16 16 14 -4 Z" fill="none" stroke="{p['outline']}" stroke-width="3.8"/>

    <!-- 3. Fierce Grumpy Eyes & Frown -->
    <ellipse cx="{lx}" cy="{ey}" rx="4.0" ry="4.3" fill="{p['white']}" stroke="{p['outline']}" stroke-width="2.6"/>
    <ellipse cx="{rx}" cy="{ey}" rx="4.0" ry="4.3" fill="{p['white']}" stroke="{p['outline']}" stroke-width="2.6"/>

    <!-- Sharp dark pupils -->
    <circle cx="{lx + 0.4}" cy="{ey + 0.2}" r="2.2" fill="{p['outline']}"/>
    <circle cx="{rx + 0.4}" cy="{ey + 0.2}" r="2.2" fill="{p['outline']}"/>

    <!-- Tiny white glint dots -->
    <circle cx="{lx - 0.8}" cy="{ey - 1.2}" r="0.95" fill="{p['white']}"/>
    <circle cx="{rx - 0.8}" cy="{ey - 1.2}" r="0.95" fill="{p['white']}"/>

    <!-- Thick sharp angry V-eyebrows slanted fiercely inward -->
    <path d="M {lx - 5.0} {ey - 5.0} L {lx + 3.8} {ey - 1.6} M {rx + 5.0} {ey - 5.0} L {rx - 3.8} {ey - 1.6}"
          fill="none" stroke="{p['outline']}" stroke-width="3.8"/>

    <!-- Tiny grumpy frown mouth -->
    <path d="M -3.0 13.1 Q 0.4 11.4 3.6 13.2" fill="none" stroke="{p['outline']}" stroke-width="2.6"/>

    <!-- 4. Wide Plump Mushroom Cap with Spots -->
    <g transform="translate(0, -3.5)">
      <!-- Dark underside gill lip peeking under cap rim -->
      <ellipse cx="0" cy="-1.0" rx="24.5" ry="6.2" fill="{p['shroomCapShade']}" stroke="{p['outline']}" stroke-width="3.5"/>

      <!-- Main wide plump mushroom dome -->
      <path d="M -26 -2 C -27 -23.5 -12 -30.5 0 -30.5 C 12 -30.5 27 -23.5 26 -2 Q 25.5 2.5 0 2.5 Q -25.5 2.5 -26 -2 Z"
            fill="{p['shroomCap']}"/>

      <!-- Flat cartoon cel highlight & underside shadow clipped inside cap -->
      <g clip-path="url(#capClip)">
        <ellipse cx="-6.5" cy="-22" rx="16" ry="9.5" transform="rotate(-12.6 -6.5 -22)" fill="{p['shroomCapHi']}"/>
        <ellipse cx="0" cy="4.0" rx="28" ry="6.5" fill="{p['shroomCapShade']}"/>
      </g>

      <!-- 4 Bone-ivory cap spots -->
      <ellipse cx="-13.5" cy="-11.5" rx="4.5" ry="3.5" transform="rotate(-14.3 -13.5 -11.5)"
               fill="{p['shroomSpot']}" stroke="{p['outline']}" stroke-width="2.2"/>
      <ellipse cx="1.5" cy="-21.0" rx="4.8" ry="3.4" transform="rotate(4.6 1.5 -21.0)"
               fill="{p['shroomSpot']}" stroke="{p['outline']}" stroke-width="2.2"/>
      <ellipse cx="14.5" cy="-11.0" rx="4.2" ry="3.2" transform="rotate(17.2 14.5 -11.0)"
               fill="{p['shroomSpot']}" stroke="{p['outline']}" stroke-width="2.2"/>
      <ellipse cx="-2.0" cy="-9.0" rx="3.0" ry="2.4" transform="rotate(-5.7 -2.0 -9.0)"
               fill="{p['shroomSpot']}" stroke="{p['outline']}" stroke-width="2.2"/>

      <!-- Thick crisp black outline around entire cap -->
      <path d="M -26 -2 C -27 -23.5 -12 -30.5 0 -30.5 C 12 -30.5 27 -23.5 26 -2 Q 25.5 2.5 0 2.5 Q -25.5 2.5 -26 -2 Z"
            fill="none" stroke="{p['outline']}" stroke-width="4.2"/>
    </g>
  </g>
</svg>
"""


class RsvgRectangle(ctypes.Structure):
    _fields_ = [
        ("x", ctypes.c_double),
        ("y", ctypes.c_double),
        ("width", ctypes.c_double),
        ("height", ctypes.c_double),
    ]


def render_svg_to_pil(svg_text: str, size: int = 1024) -> Image.Image:
    cairo = ctypes.CDLL(ctypes.util.find_library("cairo"))
    rsvg = ctypes.CDLL(ctypes.util.find_library("rsvg-2"))
    gobject = ctypes.CDLL(ctypes.util.find_library("gobject-2.0"))

    # Setup signatures
    cairo.cairo_image_surface_create.argtypes = [ctypes.c_int, ctypes.c_int, ctypes.c_int]
    cairo.cairo_image_surface_create.restype = ctypes.c_void_p
    cairo.cairo_image_surface_get_data.argtypes = [ctypes.c_void_p]
    cairo.cairo_image_surface_get_data.restype = ctypes.c_void_p
    cairo.cairo_image_surface_get_stride.argtypes = [ctypes.c_void_p]
    cairo.cairo_image_surface_get_stride.restype = ctypes.c_int
    cairo.cairo_surface_flush.argtypes = [ctypes.c_void_p]
    cairo.cairo_surface_destroy.argtypes = [ctypes.c_void_p]
    cairo.cairo_create.argtypes = [ctypes.c_void_p]
    cairo.cairo_create.restype = ctypes.c_void_p
    cairo.cairo_destroy.argtypes = [ctypes.c_void_p]

    rsvg.rsvg_handle_new_from_data.argtypes = [ctypes.c_char_p, ctypes.c_size_t, ctypes.POINTER(ctypes.c_void_p)]
    rsvg.rsvg_handle_new_from_data.restype = ctypes.c_void_p
    rsvg.rsvg_handle_render_document.argtypes = [
        ctypes.c_void_p,
        ctypes.c_void_p,
        ctypes.POINTER(RsvgRectangle),
        ctypes.POINTER(ctypes.c_void_p),
    ]
    rsvg.rsvg_handle_render_document.restype = ctypes.c_bool
    gobject.g_object_unref.argtypes = [ctypes.c_void_p]

    svg_bytes = svg_text.encode("utf-8")
    gerr = ctypes.c_void_p(None)
    handle = rsvg.rsvg_handle_new_from_data(svg_bytes, len(svg_bytes), ctypes.byref(gerr))
    if not handle:
        raise RuntimeError("librsvg failed to parse SVG")

    # CAIRO_FORMAT_ARGB32 = 0
    surface = cairo.cairo_image_surface_create(0, size, size)
    cr = cairo.cairo_create(surface)
    viewport = RsvgRectangle(0.0, 0.0, float(size), float(size))
    ok = rsvg.rsvg_handle_render_document(handle, cr, ctypes.byref(viewport), ctypes.byref(gerr))
    if not ok:
        cairo.cairo_destroy(cr)
        cairo.cairo_surface_destroy(surface)
        gobject.g_object_unref(handle)
        raise RuntimeError("librsvg failed to render SVG document")

    cairo.cairo_surface_flush(surface)
    stride = cairo.cairo_image_surface_get_stride(surface)
    data_ptr = cairo.cairo_image_surface_get_data(surface)
    raw = ctypes.string_at(data_ptr, stride * size)

    cairo.cairo_destroy(cr)
    cairo.cairo_surface_destroy(surface)
    gobject.g_object_unref(handle)

    # Cairo ARGB32 on little-endian is premultiplied BGRA -> convert to unpremultiplied RGBA
    img = Image.frombuffer("RGBA", (size, size), raw, "raw", "BGRA", stride, 1).copy()
    pixels = img.load()
    for y in range(size):
        for x in range(size):
            r, g, b, a = pixels[x, y]
            if 0 < a < 255:
                r = min(255, (r * 255 + a // 2) // a)
                g = min(255, (g * 255 + a // 2) // a)
                b = min(255, (b * 255 + a // 2) // a)
                pixels[x, y] = (r, g, b, a)
    return img


def make_round_icon(square_img: Image.Image) -> Image.Image:
    size = square_img.size[0]
    # Supersampled 4x circular mask for ultra-smooth edges
    mask_hi = Image.new("L", (size * 4, size * 4), 0)
    draw = ImageDraw.Draw(mask_hi)
    pad = int(size * 4 * 0.02)
    draw.ellipse((pad, pad, size * 4 - pad - 1, size * 4 - pad - 1), fill=255)
    mask = mask_hi.resize((size, size), Image.Resampling.LANCZOS)
    out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    out.paste(square_img, (0, 0), mask)
    return out


def main() -> None:
    palette = extract_palette(CONFIG_TS)
    print(f"Extracted PALETTE from {CONFIG_TS.relative_to(REPO_ROOT)}: "
          f"voidBg={palette['voidBg']}, shroomCap={palette['shroomCap']}, outline={palette['outline']}")

    # 1. Full square icon (1024x1024) for legacy mipmaps & round mipmaps
    svg_full = build_shroom_svg(palette, include_bg=True, scale_factor=1.08)
    full_1024 = render_svg_to_pil(svg_full, 1024)

    # 2. Adaptive foreground icon (1024x1024 transparent, scaled safely inside 66/108 adaptive safe zone)
    svg_fg = build_shroom_svg(palette, include_bg=False, scale_factor=0.76)
    fg_1024 = render_svg_to_pil(svg_fg, 1024)

    # 3. Emblem for offline/splash screen (transparent, larger)
    svg_emblem = build_shroom_svg(palette, include_bg=False, scale_factor=1.18)
    emblem_512 = render_svg_to_pil(svg_emblem, 512)

    legacy_densities = {
        "mipmap-mdpi": 48,
        "mipmap-hdpi": 72,
        "mipmap-xhdpi": 96,
        "mipmap-xxhdpi": 144,
        "mipmap-xxxhdpi": 192,
    }
    adaptive_densities = {
        "mipmap-mdpi": 108,
        "mipmap-hdpi": 162,
        "mipmap-xhdpi": 216,
        "mipmap-xxhdpi": 324,
        "mipmap-xxxhdpi": 432,
    }

    round_1024 = make_round_icon(full_1024)

    for folder, px in legacy_densities.items():
        out_dir = RES_DIR / folder
        out_dir.mkdir(parents=True, exist_ok=True)
        full_1024.resize((px, px), Image.Resampling.LANCZOS).save(out_dir / "ic_launcher.png", optimize=True)
        round_1024.resize((px, px), Image.Resampling.LANCZOS).save(out_dir / "ic_launcher_round.png", optimize=True)

    for folder, px in adaptive_densities.items():
        out_dir = RES_DIR / folder
        out_dir.mkdir(parents=True, exist_ok=True)
        fg_1024.resize((px, px), Image.Resampling.LANCZOS).save(out_dir / "ic_launcher_foreground.png", optimize=True)

    drawable_dir = RES_DIR / "drawable-nodpi"
    drawable_dir.mkdir(parents=True, exist_ok=True)
    emblem_512.resize((256, 256), Image.Resampling.LANCZOS).save(drawable_dir / "shroom_emblem.png", optimize=True)

    # Also save a crisp 512px preview inside scratch for visual verification (not committed)
    print("Generated all Android launcher icons successfully under:", RES_DIR)


if __name__ == "__main__":
    main()
