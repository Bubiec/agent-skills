"""Shared Blender 5.x helpers for Biohac FOCUS levitating cage scenes."""

import math
import bpy
from mathutils import Euler, Vector


def smoothstep(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return t * t * (3.0 - 2.0 * t)


def ease_out_cubic(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 1.0 - (1.0 - t) ** 3


def ease_in_out_cubic(t: float) -> float:
    t = max(0.0, min(1.0, t))
    return 4.0 * t * t * t if t < 0.5 else 1.0 - ((-2.0 * t + 2.0) ** 3) / 2.0


def set_hide(name: str, hide: bool) -> None:
    o = bpy.data.objects.get(name)
    if o:
        o.hide_render = hide
        o.hide_viewport = hide


def add_pbr_surface(
    mat: bpy.types.Material | None,
    base_col: tuple[float, float, float],
    rough_min: float,
    rough_max: float,
    bump_str: float,
    metallic: float = 0.12,
    noise_scale: float = 55.0,
) -> None:
    if not mat:
        return
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Base Color"].default_value = (*base_col, 1.0)
    bsdf.inputs["Metallic"].default_value = metallic

    tc = nt.nodes.new("ShaderNodeTexCoord")
    noise = nt.nodes.new("ShaderNodeTexNoise")
    noise.inputs["Scale"].default_value = noise_scale
    noise.inputs["Detail"].default_value = 6.0
    noise.inputs["Roughness"].default_value = 0.55

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.30
    ramp.color_ramp.elements[0].color = (rough_min, rough_min, rough_min, 1.0)
    ramp.color_ramp.elements[1].position = 0.75
    ramp.color_ramp.elements[1].color = (rough_max, rough_max, rough_max, 1.0)

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = bump_str
    bump.inputs["Distance"].default_value = 0.001

    nt.links.new(tc.outputs["Object"], noise.inputs["Vector"])
    nt.links.new(noise.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Roughness"])
    nt.links.new(noise.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])


def setup_generated_screen(tex_path: str, mat_name: str, emit_strength: float, glass_alpha: float = 0.08) -> None:
    disp = bpy.data.objects.get("iPhone display")
    if disp:
        mat = bpy.data.materials.new(mat_name)
        nt = mat.node_tree
        nt.nodes.clear()

        out = nt.nodes.new("ShaderNodeOutputMaterial")
        emit = nt.nodes.new("ShaderNodeEmission")
        emit.inputs["Strength"].default_value = emit_strength

        tc = nt.nodes.new("ShaderNodeTexCoord")
        sep = nt.nodes.new("ShaderNodeSeparateXYZ")
        comb = nt.nodes.new("ShaderNodeCombineXYZ")

        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = bpy.data.images.load(tex_path, check_existing=True)
        tex.extension = "CLIP"

        nt.links.new(tc.outputs["Generated"], sep.inputs["Vector"])
        nt.links.new(sep.outputs["X"], comb.inputs["X"])
        nt.links.new(sep.outputs["Z"], comb.inputs["Y"])
        nt.links.new(comb.outputs["Vector"], tex.inputs["Vector"])
        nt.links.new(tex.outputs["Color"], emit.inputs["Color"])
        nt.links.new(emit.outputs["Emission"], out.inputs["Surface"])

        disp.data.materials.clear()
        disp.data.materials.append(mat)

    glass_mat = bpy.data.materials.get("iPhone glass black")
    if glass_mat:
        bsdf = glass_mat.node_tree.nodes.get("Principled BSDF")
        if bsdf:
            bsdf.inputs["Base Color"].default_value = (0.01, 0.01, 0.012, 1.0)
            bsdf.inputs["Roughness"].default_value = 0.03
            bsdf.inputs["Alpha"].default_value = glass_alpha


def add_side_padlock(root: bpy.types.Object, base_col: tuple = (0.14, 0.15, 0.17)) -> None:
    if "PADLOCK_BODY" in bpy.data.objects:
        return
    pmat = bpy.data.materials.new("PADLOCK_DARK_STEEL")
    add_pbr_surface(pmat, base_col, 0.24, 0.45, 0.08, metallic=0.92)

    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.070, -0.012, 0.132))
    body = bpy.context.active_object
    body.name = "PADLOCK_BODY"
    body.scale = (0.026, 0.018, 0.032)
    body.rotation_euler = Euler((math.radians(8), math.radians(-12), math.radians(-22)), "XYZ")
    bpy.ops.object.modifier_add(type="BEVEL")
    body.modifiers["Bevel"].width = 0.08
    body.modifiers["Bevel"].segments = 2
    body.data.materials.append(pmat)
    body.parent = root

    bpy.ops.mesh.primitive_torus_add(
        major_radius=0.011, minor_radius=0.0028, location=(0.068, -0.012, 0.153)
    )
    shackle = bpy.context.active_object
    shackle.name = "PADLOCK_SHACKLE"
    shackle.rotation_euler = Euler((math.radians(90), math.radians(-12), math.radians(-22)), "XYZ")
    shackle.data.materials.append(pmat)
    shackle.parent = root


def setup_cage_rig_and_camera(cam_pos: Vector, target: Vector, lens: float = 50.0, fstop: float = 4.5) -> bpy.types.Object:
    for name in ("BASE_CTRL", "BODY_CTRL", "GATE_CTRL", "PHONE_CTRL"):
        o = bpy.data.objects.get(name)
        if o and o.animation_data:
            o.animation_data_clear()

    root = bpy.data.objects.get("CAGE_LEVITATE_ROOT")
    if root is None:
        root = bpy.data.objects.new("CAGE_LEVITATE_ROOT", None)
        bpy.context.collection.objects.link(root)

    for name in ("BASE_CTRL", "BODY_CTRL", "GATE_CTRL", "PHONE_CTRL"):
        o = bpy.data.objects.get(name)
        if o:
            o.parent = root
            o.location = (0.0, 0.0, 0.0)
            o.rotation_euler = (0.0, 0.0, 0.0)

    cam_obj = bpy.data.objects.get("LEVITATE_CAM")
    if cam_obj is None:
        cam_data = bpy.data.cameras.new("LEVITATE_CAM")
        cam_obj = bpy.data.objects.new("LEVITATE_CAM", cam_data)
        bpy.context.collection.objects.link(cam_obj)

    cam_obj.data.lens = lens
    cam_obj.data.dof.use_dof = True
    cam_obj.data.dof.focus_distance = (target - cam_pos).length
    cam_obj.data.dof.aperture_fstop = fstop
    cam_obj.location = cam_pos
    cam_obj.rotation_euler = (target - cam_pos).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.camera = cam_obj
    return root


def apply_levitation_pose(f: int, total_frames: int) -> None:
    t = f / float(total_frames - 1)
    root = bpy.data.objects["CAGE_LEVITATE_ROOT"]
    gate = bpy.data.objects["GATE_CTRL"]
    phone = bpy.data.objects["PHONE_CTRL"]

    float_z = 0.008 * math.sin(2.0 * math.pi * t + 0.4)
    rot_z = math.radians(-22.0 + 30.0 * ease_in_out_cubic(t))
    rot_x = math.radians(6.0 - 3.0 * t)
    rot_y = math.radians(-2.5 * math.sin(math.pi * t))
    root.location = (0.0, 0.0, float_z)
    root.rotation_euler = Euler((rot_x, rot_y, rot_z), "XYZ")

    if f <= 4:
        u = smoothstep(f / 4.0)
        px, py, pz = 0.032, -0.13 + 0.015 * u, 0.135
        prx, pry, prz = math.radians(-12.0), math.radians(10.0), math.radians(12.0)
    elif f <= 24:
        u = ease_in_out_cubic((f - 4) / 20.0)
        u_rot = smoothstep((f - 4) / 15.0)
        px, py, pz = 0.032 * (1.0 - u), -0.115 * (1.0 - u), 0.135 * (1.0 - u)
        prx = math.radians(-12.0 * (1.0 - u_rot))
        pry = math.radians(10.0 * (1.0 - u_rot))
        prz = math.radians(12.0 * (1.0 - u_rot))
    else:
        px = py = pz = prx = pry = prz = 0.0

    phone.location = (px, py, pz)
    phone.rotation_euler = Euler((prx, pry, prz), "XYZ")

    if f <= 22:
        gz = 0.195
    elif f <= 36:
        gz = 0.195 * (1.0 - ease_out_cubic((f - 22) / 14.0))
    else:
        gz = 0.0
    gate.location = (0.0, 0.0, gz)
