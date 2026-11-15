---
name: biohac-reel-compositor
description: Production-grade 1080x1920 vertical Reel compositing using pure CPU NumPy, OpenCV, Pillow, and FFmpeg (perspective phone-screen inlay, AgX tone-curve calibration, frosted clock pill, OLED shutoff, and CRF-15 encoding). Use when building or modifying short-form Reels/Shorts/TikTok ads without re-rendering 3D backgrounds.
---

# Biohac Reel Compositor

Reusable 2D/FFmpeg compositing primitives for 1080×1920 vertical Reels (`30fps`, `yuv420p`, `crf 15`, `preset slow`).

## Included Module
- `scripts/reel_common.py`:
  - `prepare_phone_rig(p0_a_bgr, tiles_dir)` — calibrates screen homography (`SCREEN_DST_QUAD`), Dynamic Island cutout, 2nd-order AgX tone curve against `hero.jpg`, reflection veil, and seamless vertical counter-scrolling side columns.
  - `build_feed_strip(tiles_dir, count=16)` — builds loopable vertical tile strips.
  - `build_clock_pill_overlay(font)` & `apply_clock_overlay(...)` — frosted-glass racing clock pill.
  - `render_oled_shutoff(last_bgr, k)` — 7-frame OLED collapse-to-hairline transition.
  - `encode_silent_mp4(seq_dir, out_mp4, dur_sec, fps=30)` — deterministic silent H.264 encode (`-an`) ready for external ElevenLabs/Suno/FFmpeg audio muxing.

## Quick Usage
```powershell
uv run --python 3.12 --no-project --with numpy --with "opencv-python-headless<5" --with pillow `
  python -I your_reel_builder.py
```
Always add `sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))` when invoking with `python -I` so local `reel_common` imports resolve cleanly.
