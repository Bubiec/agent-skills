---
name: biohac-blender-product
description: Blender 5.x Cycles GPU helpers for Biohac 3D product renders and levitating hero animations (procedural PBR surface grit, UV-less Generated screen mapping, side padlock attachment, camera/rig setup, and levitation keyframes). Use when scripting Blender 5.x product shots or animations.
---

# Biohac Blender Product

Reusable Blender 5.x Cycles GPU Python API helpers for product renders and short-form 3D hero shots.

## Included Module
- `scripts/cage_scene_common.py`:
  - `add_pbr_surface(mat, base_col, rough_min, rough_max, bump_str, ...)` — procedural `Noise` roughness + micro-bump without `use_nodes` deprecation churn.
  - `setup_generated_screen(tex_path, mat_name, emit_strength, glass_alpha)` — maps 2D lockscreen PNGs onto UV-less display meshes via `Texture Coordinate (Generated) -> SeparateXYZ (X, Z) -> CombineXYZ`.
  - `add_side_padlock(root)` — attaches a beveled steel padlock + shackle to the cage side.
  - `setup_cage_rig_and_camera(cam_pos, target, lens=50.0, fstop=4.5)` — unifies `BASE_CTRL`, `BODY_CTRL`, `GATE_CTRL`, `PHONE_CTRL` under `CAGE_LEVITATE_ROOT` with DOF tracking.
  - `apply_levitation_pose(f, total_frames)` — mid-air levitation float + phone fly-in + gate slam choreography.

## Quick Usage
```powershell
& "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background `
  "scene.blend" --python "render_scene.py" -- --preview
```
Remember to insert `os.path.dirname(os.path.abspath(__file__))` into `sys.path` inside Blender scripts so `cage_scene_common` imports cleanly.
