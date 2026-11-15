"""Shared compositing, typography, phone-rig, and encoding primitives for Biohac Reels.

Extracted per DRY/SOLID so variant builders stay declarative and focused on pacing/layout.
"""

import os
import subprocess

import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFont

PROJECT_ROOT = r"C:\Projects\video-editor\Artifacts\biohac-focus-nowa-reklama-20261109"
LOOKDEV_DIR = os.path.join(PROJECT_ROOT, "09_lookdev", "v005", "P0")
LOGO_WHITE_PATH = os.path.join(PROJECT_ROOT, "07_assets", "biohac-logo-white.png")

W, H, FPS = 1080, 1920, 30
TILE_W, TILE_H = 540, 1170

FONT_BOLD = r"C:\Windows\Fonts\segoeuib.ttf"
FONT_SEMIBOLD = r"C:\Windows\Fonts\seguisb.ttf"
FONT_REGULAR = r"C:\Windows\Fonts\segoeui.ttf"
FONT_FALLBACK = r"C:\Windows\Fonts\arial.ttf"

SCREEN_DST_QUAD = np.float32([
    [393.5, 645.2],
    [683.8, 643.0],
    [685.2, 1271.5],
    [392.5, 1271.5],
])
SCREEN_SRC_QUAD = np.float32([
    [0.0, 0.0],
    [float(TILE_W), 0.0],
    [float(TILE_W), float(TILE_H)],
    [0.0, float(TILE_H)],
])


def pick_font(preferred: str, size: int) -> ImageFont.FreeTypeFont:
    for path in (preferred, FONT_REGULAR, FONT_FALLBACK):
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    raise FileNotFoundError("No TrueType font found")


def smoothstep(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)


def ease_in_out_cubic(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 4.0 * t * t * t if t < 0.5 else 1.0 - ((-2.0 * t + 2.0) ** 3) / 2.0


def zoom_frame(img_bgr: np.ndarray, scale: float, cx: float = W / 2.0, cy: float = H / 2.0) -> np.ndarray:
    if abs(scale - 1.0) < 1e-5:
        return img_bgr
    mat = np.float32([
        [scale, 0.0, cx * (1.0 - scale)],
        [0.0, scale, cy * (1.0 - scale)],
    ])
    return cv2.warpAffine(img_bgr, mat, (W, H), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT_101)


def find_tiles_dir(project_root: str = PROJECT_ROOT) -> str:
    for d in (
        os.path.join(project_root, "06_screens", "tiles"),
        os.path.join(project_root, "06_screens"),
    ):
        if os.path.exists(os.path.join(d, "tile_00.jpg")):
            return d
    raise FileNotFoundError("Could not locate tile_00.jpg in 06_screens")


def build_feed_strip(tiles_dir: str, count: int = 16) -> np.ndarray:
    tiles = []
    for idx in range(count):
        p = os.path.join(tiles_dir, f"tile_{idx:02d}.jpg")
        tile = cv2.imread(p, cv2.IMREAD_COLOR)
        if tile is None:
            raise FileNotFoundError(f"Missing screen tile: {p}")
        if tile.shape[:2] != (TILE_H, TILE_W):
            tile = cv2.resize(tile, (TILE_W, TILE_H), interpolation=cv2.INTER_AREA)
        tiles.append(tile)
    tiles.extend(tiles[:3])
    return np.vstack(tiles)


def prepare_phone_rig(p0_a_bgr: np.ndarray, tiles_dir: str, project_root: str = PROJECT_ROOT) -> dict:
    """Calibrate screen homography, Dynamic Island cutout, AgX curve, and seamless side columns."""
    homography = cv2.getPerspectiveTransform(SCREEN_SRC_QUAD, SCREEN_DST_QUAD)

    mask_img = Image.new("L", (TILE_W, TILE_H), 0)
    ImageDraw.Draw(mask_img).rounded_rectangle([0, 0, TILE_W - 1, TILE_H - 1], radius=68, fill=255)
    mask_warped = cv2.warpPerspective(
        np.array(mask_img, dtype=np.float32) / 255.0, homography, (W, H), flags=cv2.INTER_LINEAR
    )

    island = Image.new("L", (W, H), 255)
    ImageDraw.Draw(island).rounded_rectangle([501, 667, 577, 687], radius=10, fill=0)
    island_np = cv2.GaussianBlur(np.array(island, dtype=np.float32) / 255.0, (3, 3), 0.7)
    alpha = np.clip(mask_warped * island_np, 0.0, 1.0)[..., None]

    hero_path = os.path.join(tiles_dir, "hero.jpg")
    if not os.path.exists(hero_path):
        hero_path = os.path.join(project_root, "06_screens", "hero.jpg")
    hero = cv2.imread(hero_path, cv2.IMREAD_COLOR)
    if hero.shape[:2] != (TILE_H, TILE_W):
        hero = cv2.resize(hero, (TILE_W, TILE_H), interpolation=cv2.INTER_AREA)
    warped_hero = cv2.warpPerspective(hero, homography, (W, H), flags=cv2.INTER_AREA).astype(np.float32)
    p0_f = p0_a_bgr.astype(np.float32)

    valid = alpha[..., 0] > 0.95
    coefs = []
    pred = np.zeros_like(warped_hero)
    for ch in range(3):
        wc = warped_hero[valid, ch] / 255.0
        pc = p0_f[valid, ch] / 255.0
        mat_a = np.column_stack([wc, wc * wc, np.ones_like(wc)])
        coef, *_ = np.linalg.lstsq(mat_a, pc, rcond=None)
        coefs.append(coef)
        wf = warped_hero[..., ch] / 255.0
        pred[..., ch] = np.clip(coef[0] * wf + coef[1] * (wf * wf) + coef[2], 0.0, 1.0) * 255.0

    resid = p0_f - pred
    num = cv2.GaussianBlur(resid * alpha, (0, 0), 15.0)
    den = cv2.GaussianBlur(alpha[..., 0], (0, 0), 15.0)[..., None] + 1e-6
    refl_veil = num / den

    col_mask = np.zeros((H, W), dtype=np.float32)
    col_mask[:, :345] = 1.0
    col_mask[:, 735:] = 1.0
    col_mask = cv2.GaussianBlur(col_mask, (0, 0), 16.0)[..., None]

    def make_loop_col(x0: int, x1: int) -> np.ndarray:
        col = p0_f[:, x0:x1].copy()
        blend = 96
        w = np.linspace(0.0, 1.0, blend, dtype=np.float32)[:, None, None]
        top, bot = col[:blend], col[-blend:]
        col[:blend] = top * w + bot * (1.0 - w)
        col[-blend:] = bot * (1.0 - w) + top * w
        return col

    return {
        "p0_f": p0_f,
        "H": homography,
        "alpha": alpha,
        "coefs": coefs,
        "refl_veil": refl_veil,
        "col_mask": col_mask,
        "left_col": make_loop_col(0, 360),
        "right_col": make_loop_col(720, W),
    }


def build_clock_pill_overlay(font: ImageFont.FreeTypeFont) -> dict:
    dummy = ImageDraw.Draw(Image.new("RGBA", (10, 10)))
    digit_w = max(dummy.textlength(str(d), font=font) for d in range(10)) + 2.0
    colon_w = dummy.textlength(":", font=font) + 8.0
    total_w = 4.0 * digit_w + colon_w

    cx, cy = W // 2, 150
    pill_w = int(round(total_w + 68))
    pill_h = 98
    x0, y0 = cx - pill_w // 2, cy - pill_h // 2
    x1, y1 = x0 + pill_w, y0 + pill_h

    mask = Image.new("L", (pill_w, pill_h), 0)
    ImageDraw.Draw(mask).rounded_rectangle([0, 0, pill_w - 1, pill_h - 1], radius=pill_h // 2, fill=255)
    mask_np = (np.array(mask, dtype=np.float32) / 255.0)[..., None]

    border = Image.new("RGBA", (pill_w, pill_h), (0, 0, 0, 0))
    ImageDraw.Draw(border).rounded_rectangle(
        [0, 0, pill_w - 1, pill_h - 1], radius=pill_h // 2, outline=(255, 255, 255, 48), width=2
    )

    return {
        "x0": x0, "y0": y0, "x1": x1, "y1": y1,
        "pill_w": pill_w, "pill_h": pill_h,
        "digit_w": digit_w, "colon_w": colon_w,
        "mask_np": mask_np,
        "border_np": np.array(border, dtype=np.float32),
        "font": font,
        "cache": {},
    }


def apply_clock_overlay(frame_bgr: np.ndarray, f: int, pill: dict, clock_slots: list[tuple[int, int, str]]) -> np.ndarray:
    ts = next(label for a, b, label in clock_slots if a <= f < b)
    if ts not in pill["cache"]:
        txt_img = Image.new("RGBA", (pill["pill_w"], pill["pill_h"]), (0, 0, 0, 0))
        d = ImageDraw.Draw(txt_img)
        total_w = 4.0 * pill["digit_w"] + pill["colon_w"]
        x_cur = pill["pill_w"] / 2.0 - total_w / 2.0
        bbox = d.textbbox((0, 0), "04", font=pill["font"])
        y_top = pill["pill_h"] / 2.0 - (bbox[3] - bbox[1]) / 2.0 - bbox[1]
        for ch in ts:
            sw = pill["colon_w"] if ch == ":" else pill["digit_w"]
            cw = d.textlength(ch, font=pill["font"])
            d.text((x_cur + (sw - cw) / 2.0, y_top - (4.0 if ch == ":" else 0.0)), ch, font=pill["font"], fill=(248, 250, 252, 255))
            x_cur += sw
        comp = Image.alpha_composite(Image.fromarray(pill["border_np"].astype(np.uint8)), txt_img)
        rgba = np.array(comp, dtype=np.float32)
        pill["cache"][ts] = (np.stack([rgba[..., 2], rgba[..., 1], rgba[..., 0]], axis=-1), rgba[..., 3:4] / 255.0)

    x0, y0, x1, y1 = pill["x0"], pill["y0"], pill["x1"], pill["y1"]
    roi = frame_bgr[y0:y1, x0:x1].astype(np.float32)
    frosted = cv2.GaussianBlur(roi, (0, 0), 7.5) * 0.32 + 12.0 * 0.68
    m = pill["mask_np"]
    out_roi = roi * (1.0 - m * 0.86) + frosted * (m * 0.86)
    fg_bgr, fg_a = pill["cache"][ts]
    out_roi = out_roi * (1.0 - fg_a) + fg_bgr * fg_a

    res = frame_bgr.copy()
    res[y0:y1, x0:x1] = np.clip(out_roi, 0.0, 255.0).astype(np.uint8)
    return res


def render_oled_shutoff(last_bgr: np.ndarray, k: int) -> np.ndarray:
    canvas = np.zeros((H, W, 3), dtype=np.float32)
    if k == 0:
        sy, sx, white_mix, glow = 0.25, 1.03, 0.40, 0.50
    elif k == 1:
        sy, sx, white_mix, glow = 0.055, 1.05, 0.78, 0.78
    else:
        sy = 0.0

    if sy > 0.0:
        nh = max(4, int(round(H * sy)))
        nw = int(round(W * sx))
        sq = cv2.resize(last_bgr, (nw, nh), interpolation=cv2.INTER_AREA).astype(np.float32)
        xs = (nw - W) // 2
        sq = sq[:, xs : xs + W] * (1.0 - white_mix) + 255.0 * white_mix
        ys = (H - nh) // 2
        canvas[ys : ys + nh] = sq
        bloom = cv2.GaussianBlur(canvas, (0, 0), 12.0 if k == 1 else 8.0)
        canvas = np.clip(canvas + bloom * glow, 0.0, 255.0)
        canvas[H // 2 - 1 : H // 2 + 2] = np.clip(canvas[H // 2 - 1 : H // 2 + 2] + 180.0 * glow, 0.0, 255.0)
        return canvas.astype(np.uint8)

    specs = {2: (1.0, 4, 1.0, 10.0, 0.7), 3: (0.75, 3, 1.0, 7.0, 0.6), 4: (0.4, 2, 1.0, 5.0, 0.5), 5: (0.12, 2, 0.9, 4.0, 0.4), 6: (0.01, 2, 0.4, 3.0, 0.25)}
    wf, th, inten, bsig, bgain = specs[k]
    lw = max(2, int(round(W * wf)))
    x0, y0 = (W - lw) // 2, (H - th) // 2
    canvas[y0 : y0 + th, x0 : x0 + lw] = 255.0 * inten
    halo = cv2.GaussianBlur(canvas, (0, 0), bsig)
    return np.clip(canvas + halo * bgain * 4.5, 0.0, 255.0).astype(np.uint8)


def encode_silent_mp4(seq_dir: str, out_mp4: str, dur_sec: float, fps: int = FPS) -> None:
    os.makedirs(os.path.dirname(out_mp4), exist_ok=True)
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-framerate", str(fps), "-i", os.path.join(seq_dir, "%04d.png"),
        "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "15", "-preset", "slow",
        "-an", "-t", f"{dur_sec:.2f}", out_mp4,
    ]
    subprocess.run(cmd, check=True)
