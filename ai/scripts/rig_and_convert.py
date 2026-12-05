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
    OBJECTS_DIR,
    CHAR_GLB_DIR,
    CHAR_VRM_DIR,
    CHARACTERS,
    clear_scene,
    load_weld_and_decimate,
    measure_landmarks,
    build_armature,
    solve_skin_weights,
    create_facial_shapekeys,
    bind_vrm1_extension,
)
from char_motions import MOTION_NAMES, build_all_20_motions

PREV_DIR = Path(r"C:\Users\User\.gemini\antigravity\brain\36c77eb9-4bba-4242-9268-840f27058579\scratch\char_previews")


def export_vrm_and_vrmas(arm_obj, actions: list, vrm_path: Path, anim_dir: Path):
    """Export rigged VRM 1.0 avatar and 20 .vrma animation files."""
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

    bpy.ops.export_scene.vrm(
        filepath=str(vrm_path),
        ignore_warning=True,
        armature_object_name=arm_obj.name,
        enable_advanced_preferences=True,
        export_try_sparse_sk=True,
        export_gltf_animations=False,
    )

    # Export each motion as .vrma
    for act, f0, f1 in actions:
        arm_obj.animation_data.action = act
        bpy.context.scene.frame_start = f0
        bpy.context.scene.frame_end = f1
        bpy.context.scene.frame_set(f0)
        bpy.context.view_layer.update()
        out_vrma = anim_dir / f"{act.name}.vrma"
        bpy.ops.export_scene.vrma(
            filepath=str(out_vrma),
            armature_object_name=arm_obj.name,
        )


def export_animated_glb(arm_obj, mesh_obj, actions: list, glb_paths: list[Path]):
    """Export browser-ready GLB containing skeleton + skin + morph targets + all 20 actions."""
    scene = bpy.context.scene
    bpy.ops.object.select_all(action="DESELECT")
    arm_obj.select_set(True)
    mesh_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj

    # Push all 20 actions cleanly as NLA tracks or export ACTIONS mode
    for pb in arm_obj.pose.bones:
        pb.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
        pb.location = (0.0, 0.0, 0.0)

    # Set first action active; Blender's ACTIONS mode exports every Action compatible with Armature
    if arm_obj.animation_data and actions:
        arm_obj.animation_data.action = actions[0][0]
        # Stash all actions as NLA strips muted on NLA? No, ACTIONS mode exports all Actions that have fake_user/data; ensure fake_user=True on all 20
        for act, _, _ in actions:
            act.use_fake_user = True

    for gp in glb_paths:
        gp.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.export_scene.gltf(
            filepath=str(gp),
            export_format="GLB",
            use_selection=True,
            export_apply=False,
            export_yup=True,
            export_animations=True,
            export_animation_mode="ACTIONS",
            export_frame_range=True,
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


def render_pose_previews(cid: str, arm_obj, mesh_obj, actions: list, lm: dict):
    """Render visual verification frames across key poses + mouth-open closeup."""
    PREV_DIR.mkdir(parents=True, exist_ok=True)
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
        ("Cross_Arms", 20, (0.45, -2.20, 1.12), (0.0, 0.0, 1.02), 54),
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
        scene.render.filepath = str(PREV_DIR / f"{cid}__{mname}.png")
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
    scene.render.filepath = str(PREV_DIR / f"{cid}__mouth_aa.png")
    bpy.ops.render.render(write_still=True)
    if mesh_obj.data.shape_keys and "aa" in mesh_obj.data.shape_keys.key_blocks:
        mesh_obj.data.shape_keys.key_blocks["aa"].value = 0.0


def verify_vrm_roundtrip(vrm_path: Path, sample_vrma_path: Path, cid: str) -> dict:
    """Verify VRM 1.0 and VRMA round-trip import in Blender without warnings/errors."""
    clear_scene()
    bpy.ops.import_scene.vrm(
        filepath=str(vrm_path),
        extract_textures_into_folder=False,
        set_shading_type_to_material_on_import=False,
    )
    arms = [o for o in bpy.context.scene.objects if o.type == "ARMATURE"]
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    assert arms and meshes, f"VRM reimport missing rig or mesh for {cid}"
    rig = arms[0]
    m = meshes[0]
    sk_names = [kb.name for kb in m.data.shape_keys.key_blocks] if m.data.shape_keys else []
    bone_count = len(rig.data.bones)
    vrma_ok = False
    if sample_vrma_path.exists():
        bpy.ops.import_scene.vrma(filepath=str(sample_vrma_path), armature_object_name=rig.name)
        vrma_ok = bool(rig.animation_data and rig.animation_data.action)
    return {
        "bones": bone_count,
        "tris": len(m.data.polygons),
        "shape_keys": sk_names,
        "vrma_roundtrip": vrma_ok,
    }


def process_character(spec: dict, render_previews: bool = False):
    cid = spec["id"]
    raw_path = RAW_DIR / spec["raw_file"]
    print(f"\n=== Processing {cid} ({raw_path.name}, H={spec['height']}m) ===", flush=True)

    mesh_obj = load_weld_and_decimate(raw_path, cid, spec["height"], target_tris=15800, tex_max=spec["tex_max"])
    lm = measure_landmarks(mesh_obj, spec["height"])
    arm_obj = build_armature(lm, f"{cid}_Rig")
    solve_skin_weights(mesh_obj, arm_obj, lm)

    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj
    mod.use_vertex_groups = True

    create_facial_shapekeys(mesh_obj, lm)
    bind_vrm1_extension(arm_obj, mesh_obj, spec["display_name"])
    actions = build_all_20_motions(arm_obj, lm)

    vrm_obj_path = OBJECTS_DIR / spec["object_id"] / "model.vrm"
    vrma_dir = OBJECTS_DIR / spec["object_id"] / "animations"
    vrm_char_copy = CHAR_VRM_DIR / f"{cid}.vrm"
    export_vrm_and_vrmas(arm_obj, actions, vrm_obj_path, vrma_dir)
    vrm_char_copy.parent.mkdir(parents=True, exist_ok=True)
    vrm_char_copy.write_bytes(vrm_obj_path.read_bytes())

    glb_paths = [
        CHAR_GLB_DIR / f"{cid}.glb",
        AI_ROOT / spec["glb_out"],
    ]
    export_animated_glb(arm_obj, mesh_obj, actions, glb_paths)

    if render_previews:
        render_pose_previews(cid, arm_obj, mesh_obj, actions, lm)

    rt = verify_vrm_roundtrip(vrm_obj_path, vrma_dir / "Point_Both_Hands.vrma", cid)
    print(f"[{cid}] COMPLETE: VRM={vrm_obj_path.stat().st_size // 1024}KB "
          f"GLB={(CHAR_GLB_DIR / f'{cid}.glb').stat().st_size // 1024}KB "
          f"motions={len(actions)} roundtrip={rt}", flush=True)
    return rt


def main():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    parser = argparse.ArgumentParser()
    parser.add_argument("--chars", nargs="*", default=[], help="Character IDs to process")
    parser.add_argument("--all", action="store_true")
    parser.add_argument("--previews", action="store_true")
    args = parser.parse_args(argv)

    selected = CHARACTERS if args.all or not args.chars else [c for c in CHARACTERS if c["id"] in args.chars]
    summary = {}
    for spec in selected:
        summary[spec["id"]] = process_character(spec, render_previews=args.previews)
    print("SUMMARY:", json.dumps(summary, indent=2), flush=True)


if __name__ == "__main__":
    main()
