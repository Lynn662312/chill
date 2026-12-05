import argparse
import json
import sys
from pathlib import Path
import bpy
from mathutils import Vector

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from char_anatomy import (
    AI_ROOT,
    RAW_DIR,
    CHARACTERS,
    clear_scene,
    correct_upper_body_posture,
    load_weld_and_decimate,
    measure_landmarks,
    build_armature,
    solve_skin_weights,
    create_facial_shapekeys,
    bind_vrm1_extension,
)
from char_motions import MOTION_NAMES, build_motions

def export_vrm_and_vrmas(arm_obj, actions: list, vrm_path: Path, anim_dir: Path):
    """Export a rigged VRM 1.0 avatar and its VRMA clips."""
    vrm_path.parent.mkdir(parents=True, exist_ok=True)
    anim_dir.mkdir(parents=True, exist_ok=True)

    # Reset pose cleanly before VRM export
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)
    if arm_obj.animation_data:
        arm_obj.animation_data.action = None
    bpy.context.view_layer.update()

    result = bpy.ops.export_scene.vrm(
        filepath=str(vrm_path),
        ignore_warning=True,
        armature_object_name=arm_obj.name,
        enable_advanced_preferences=True,
        export_try_sparse_sk=True,
        export_gltf_animations=False,
    )
    if result != {"FINISHED"}:
        raise RuntimeError(f"VRM export failed: {vrm_path}")

    # Export each motion as .vrma
    for act, f0, f1 in actions:
        arm_obj.animation_data.action = act
        bpy.context.scene.frame_start = f0
        bpy.context.scene.frame_end = f1
        bpy.context.scene.frame_set(f0)
        bpy.context.view_layer.update()
        out_vrma = anim_dir / f"{act.name}.vrma"
        result = bpy.ops.export_scene.vrma(
            filepath=str(out_vrma),
            armature_object_name=arm_obj.name,
        )
        if result != {"FINISHED"}:
            raise RuntimeError(f"VRMA export failed: {out_vrma}")


def export_animated_glb(arm_obj, meshes: list, actions: list, glb_paths: list[Path]):
    """Export a browser-ready GLB with the rig, expressions, and motion library."""
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    for mesh in meshes:
        mesh.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)

    arm_obj.animation_data.action = actions[0]

    for gp in glb_paths:
        gp.parent.mkdir(parents=True, exist_ok=True)
        result = bpy.ops.export_scene.gltf(
            filepath=str(gp),
            export_format="GLB",
            use_selection=True,
            export_apply=False,
            export_yup=True,
            export_animations=True,
            export_animation_mode="ACTIONS",
            export_frame_range=False,
            export_force_sampling=True,
            export_optimize_animation_size=True,
            export_reset_pose_bones=True,
            export_def_bones=True,
            export_skins=True,
            export_morph=True,
            export_morph_normal=False,
            export_morph_tangent=False,
            export_materials="EXPORT",
            export_image_format="WEBP",
            export_image_quality=82,
        )
        if result != {"FINISHED"}:
            raise RuntimeError(f"GLB export failed: {gp}")


def render_pose_previews(cid: str, arm_obj, mesh_obj, actions: list, lm: dict, previews: Path):
    """Render visual verification frames across key poses + mouth-open closeup."""
    previews.mkdir(parents=True, exist_ok=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.render.resolution_x = 560
    scene.render.resolution_y = 720

    bpy.ops.object.light_add(type="SUN", location=(2.5, -4.5, 4.0))
    sun = bpy.context.active_object
    sun.data.energy = 3.2
    sun.rotation_euler = (1.0, 0.15, 0.35)

    bpy.ops.object.light_add(type="AREA", location=(-2.0, -2.5, 1.8))
    fill = bpy.context.active_object
    fill.data.energy = 80.0
    fill.rotation_euler = (1.2, 0.0, -0.6)

    if scene.world is None:
        scene.world = bpy.data.worlds.new("W")
    w = scene.world
    w.use_nodes = True
    bg = w.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.16, 0.18, 0.21, 1.0)
        bg.inputs[1].default_value = 0.85

    cam = bpy.data.objects.new("PrevCam", bpy.data.cameras.new("PrevCam"))
    scene.collection.objects.link(cam)
    scene.camera = cam

    H = lm["H"]
    def aim_cam(loc, target, lens=55):
        cam.location = Vector(loc)
        cam.data.lens = lens
        cam.rotation_euler = (Vector(target) - cam.location).to_track_quat("-Z", "Y").to_euler()

    act_map = {act.name: (act, f0, f1) for act, f0, f1 in actions}
    shots = [
        ("Idle_Stand", 18, (0.55, -2.65, 0.96), (0.0, 0.0, 0.88), 52),
        ("Idle_Sit", 24, (1.15, -2.35, 0.88), (0.0, 0.0, 0.72), 50),
        ("Walk", 6, (1.15, -2.45, 0.96), (0.0, 0.0, 0.88), 52),
        ("Point_Both_Hands", 12, (0.75, -2.35, 1.08), (0.0, -0.10, 0.98), 52),
        ("Fix_Clothes", 12, (0.50, -2.10, 1.15), (0.0, 0.0, 1.05), 55),
        ("Scratch_Head", 19, (0.55, -2.10, 1.18), (0.0, 0.0, 1.10), 55),
        ("Carry_Laptop", 16, (0.85, -2.30, 1.02), (0.0, -0.08, 0.92), 52),
        ("Plug_HDMI", 24, (1.15, -2.20, 1.02), (0.0, -0.15, 0.85), 50),
    ]
    for mname, fr, loc, tgt, lens in shots:
        if mname not in act_map:
            continue
        arm_obj.animation_data.action = act_map[mname][0]
        scene.frame_set(fr)
        bpy.context.view_layer.update()
        aim_cam(loc, tgt, lens)
        scene.render.filepath = str(previews / f"{cid}__{mname}.png")
        bpy.ops.render.render(write_still=True)

    # Mouth open closeup verification
    arm_obj.animation_data.action = act_map["Idle_Stand"][0]
    scene.frame_set(0)
    if mesh_obj.data.shape_keys and "aa" in mesh_obj.data.shape_keys.key_blocks:
        mesh_obj.data.shape_keys.key_blocks["aa"].value = 1.0
    bpy.context.view_layer.update()
    aim_cam((0.12, -0.52, lm["nose"].z + 0.01), (0.0, lm["nose"].y, lm["mouth_z"] + 0.015), 75)
    scene.render.resolution_x = 512
    scene.render.resolution_y = 512
    scene.render.filepath = str(previews / f"{cid}__mouth_aa.png")
    bpy.ops.render.render(write_still=True)
    if mesh_obj.data.shape_keys and "aa" in mesh_obj.data.shape_keys.key_blocks:
        mesh_obj.data.shape_keys.key_blocks["aa"].value = 0.0


def import_roundtrip(vrm_path: Path, animation_dir: Path):
    """Restore the avatar and the named humanoid clips from the exported VRM files."""
    clear_scene()
    result = bpy.ops.import_scene.vrm(
        filepath=str(vrm_path),
        extract_textures_into_folder=False,
        set_shading_type_to_material_on_import=False,
    )
    arms = [o for o in bpy.context.scene.objects if o.type == "ARMATURE"]
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if result != {"FINISHED"} or len(arms) != 1 or not meshes:
        raise RuntimeError(f"VRM reimport missing rig or mesh: {vrm_path}")
    rig = arms[0]
    actions = []
    for name in MOTION_NAMES:
        clip_path = animation_dir / f"{name}.vrma"
        result = bpy.ops.import_scene.vrma(filepath=str(clip_path), armature_object_name=rig.name)
        action = rig.animation_data.action if rig.animation_data else None
        if result != {"FINISHED"} or not action:
            raise RuntimeError(f"VRMA reimport did not create an action: {clip_path}")
        action.name = name
        action.use_fake_user = True
        actions.append(action)
    # The clips contain humanoid motion. Mouth shapes remain available for runtime lip-sync.
    rig.data.animation_data_clear()
    for action in list(bpy.data.actions):
        if action not in actions:
            bpy.data.actions.remove(action, do_unlink=True)
    return rig, meshes, actions


def process_character(spec: dict, output_root: Path, render_previews: bool = False):
    cid = spec["id"]
    raw_path = RAW_DIR / spec["raw_file"]
    print(f"\n=== Processing {cid} ({raw_path.name}, H={spec['height']}m) ===", flush=True)

    mesh_obj = load_weld_and_decimate(raw_path, cid, spec["height"], target_tris=15800, tex_max=spec["tex_max"])
    posture_pitch = correct_upper_body_posture(mesh_obj, spec["height"], cid)
    lm = measure_landmarks(mesh_obj, spec["height"])
    arm_obj = build_armature(lm, f"{cid}_Rig")
    solve_skin_weights(mesh_obj, arm_obj, lm)

    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    mod.use_vertex_groups = True

    create_facial_shapekeys(mesh_obj, lm)
    bind_vrm1_extension(arm_obj, mesh_obj, spec["display_name"])
    actions = build_motions(arm_obj, mesh_obj, lm, posture_pitch)

    vrm_obj_path = output_root / "objects" / spec["object_id"] / "model.vrm"
    vrma_dir = vrm_obj_path.parent / "animations"
    vrm_char_copy = output_root / "characters" / "vrm" / f"{cid}.vrm"
    export_vrm_and_vrmas(arm_obj, actions, vrm_obj_path, vrma_dir)
    vrm_char_copy.parent.mkdir(parents=True, exist_ok=True)
    vrm_char_copy.write_bytes(vrm_obj_path.read_bytes())

    if render_previews:
        render_pose_previews(cid, arm_obj, mesh_obj, actions, lm, output_root / ".previews")

    rig, meshes, imported = import_roundtrip(vrm_obj_path, vrma_dir)
    glb = output_root / "characters" / "glb" / f"{cid}.glb"
    export_animated_glb(rig, meshes, imported, [glb])
    (output_root / spec["glb_out"]).write_bytes(glb.read_bytes())
    rt = {"bones": len(rig.data.bones), "motions": [action.name for action in imported]}
    print(f"[{cid}] COMPLETE: VRM={vrm_obj_path.stat().st_size // 1024}KB "
          f"GLB={glb.stat().st_size // 1024}KB roundtrip={rt}", flush=True)
    return rt


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--chars", nargs="*", default=[], help="Character IDs to process")
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--previews", action="store_true")
    parser.add_argument("--output-dir", type=Path, default=AI_ROOT, help="Directory for generated assets")
    args = parser.parse_args(argv)

    selected = CHARACTERS if args.all or not args.chars else [c for c in CHARACTERS if c["id"] in args.chars]
    unknown = set(args.chars) - {spec["id"] for spec in CHARACTERS}
    if unknown:
        parser.error(f"Unknown character IDs: {', '.join(sorted(unknown))}")
    summary = {}
    for spec in selected:
        summary[spec["id"]] = process_character(spec, args.output_dir.resolve(), render_previews=args.previews)
    print("SUMMARY:", json.dumps(summary, indent=2), flush=True)


if __name__ == "__main__":
    main()
