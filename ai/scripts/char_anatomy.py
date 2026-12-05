import math
import heapq
from pathlib import Path
import bpy
import bmesh
from mathutils import Vector, Matrix, kdtree

AI_ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = AI_ROOT / ".raw_models"
OBJECTS_DIR = AI_ROOT / "objects"
CHAR_GLB_DIR = AI_ROOT / "characters" / "glb"
CHAR_VRM_DIR = AI_ROOT / "characters" / "vrm"

CHARACTERS = [
    {
        "id": "boss",
        "display_name": "Boss (Mr. Lim)",
        "raw_file": "boss.glb",
        "object_id": "boss",
        "glb_out": "boss.glb",
        "height": 1.78,
        "tex_max": 1024,
    },
    {
        "id": "manager",
        "display_name": "Manager (Puan Aisyah)",
        "raw_file": "manager.glb",
        "object_id": "manager",
        "glb_out": "manager.glb",
        "height": 1.67,
        "tex_max": 1024,
    },
    {
        "id": "customer-bakery",
        "display_name": "Auntie Mei (Bakery Customer)",
        "raw_file": "CustomerBakery.glb",
        "object_id": "customer-bakery",
        "glb_out": "CustomerBakery.glb",
        "height": 1.64,
        "tex_max": 1024,
    },
    {
        "id": "customer-cafe",
        "display_name": "Chloe (Cafe Customer)",
        "raw_file": "CustomerCafe.glb",
        "object_id": "customer-cafe",
        "glb_out": "CustomerCafe.glb",
        "height": 1.66,
        "tex_max": 1024,
    },
    {
        "id": "sales",
        "display_name": "Rachel (Sales Colleague)",
        "raw_file": "sales.glb",
        "object_id": "sales",
        "glb_out": "sales.glb",
        "height": 1.66,
        "tex_max": 1024,
    },
    {
        "id": "product-analyst",
        "display_name": "Maya (Product Analyst)",
        "raw_file": "product_analyst.glb",
        "object_id": "product-analyst",
        "glb_out": "product_analyst.glb",
        "height": 1.65,
        "tex_max": 1024,
    },
]

# VRM 1.0 snake_case key -> Blender bone name
VRM1_BONE_MAP = {
    "hips": "Hips",
    "spine": "Spine",
    "chest": "Chest",
    "upper_chest": "UpperChest",
    "neck": "Neck",
    "head": "Head",
    "jaw": "Jaw",
    "left_eye": "LeftEye",
    "right_eye": "RightEye",
    "left_shoulder": "LeftShoulder",
    "left_upper_arm": "LeftUpperArm",
    "left_lower_arm": "LeftLowerArm",
    "left_hand": "LeftHand",
    "right_shoulder": "RightShoulder",
    "right_upper_arm": "RightUpperArm",
    "right_lower_arm": "RightLowerArm",
    "right_hand": "RightHand",
    "left_upper_leg": "LeftUpperLeg",
    "left_lower_leg": "LeftLowerLeg",
    "left_foot": "LeftFoot",
    "left_toes": "LeftToes",
    "right_upper_leg": "RightUpperLeg",
    "right_lower_leg": "RightLowerLeg",
    "right_foot": "RightFoot",
    "right_toes": "RightToes",
    "left_thumb_metacarpal": "LeftThumbMetacarpal",
    "left_thumb_proximal": "LeftThumbProximal",
    "left_thumb_distal": "LeftThumbDistal",
    "left_index_proximal": "LeftIndexProximal",
    "left_index_intermediate": "LeftIndexIntermediate",
    "left_index_distal": "LeftIndexDistal",
    "left_middle_proximal": "LeftMiddleProximal",
    "left_middle_intermediate": "LeftMiddleIntermediate",
    "left_middle_distal": "LeftMiddleDistal",
    "left_ring_proximal": "LeftRingProximal",
    "left_ring_intermediate": "LeftRingIntermediate",
    "left_ring_distal": "LeftRingDistal",
    "left_little_proximal": "LeftLittleProximal",
    "left_little_intermediate": "LeftLittleIntermediate",
    "left_little_distal": "LeftLittleDistal",
    "right_thumb_metacarpal": "RightThumbMetacarpal",
    "right_thumb_proximal": "RightThumbProximal",
    "right_thumb_distal": "RightThumbDistal",
    "right_index_proximal": "RightIndexProximal",
    "right_index_intermediate": "RightIndexIntermediate",
    "right_index_distal": "RightIndexDistal",
    "right_middle_proximal": "RightMiddleProximal",
    "right_middle_intermediate": "RightMiddleIntermediate",
    "right_middle_distal": "RightMiddleDistal",
    "right_ring_proximal": "RightRingProximal",
    "right_ring_intermediate": "RightRingIntermediate",
    "right_ring_distal": "RightRingDistal",
    "right_little_proximal": "RightLittleProximal",
    "right_little_intermediate": "RightLittleIntermediate",
    "right_little_distal": "RightLittleDistal",
}

ALL_DEFORM_BONES = list(VRM1_BONE_MAP.values())
WELDED_CACHE_DIR = RAW_DIR / "_welded_cache"


def clear_scene():
    """Clear objects and ALL data blocks (including fake-user actions) while keeping extensions enabled."""
    import addon_utils
    if not hasattr(bpy.types.Armature, "vrm_addon_extension"):
        addon_utils.enable("bl_ext.blender_org.vrm", default_set=False)
    for o in list(bpy.data.objects):
        bpy.data.objects.remove(o, do_unlink=True)
    # Remove all actions unconditionally (use_fake_user would otherwise keep them and trigger .001 names!)
    for act in list(bpy.data.actions):
        act.use_fake_user = False
        bpy.data.actions.remove(act, do_unlink=True)
    for col in [
        bpy.data.meshes,
        bpy.data.armatures,
        bpy.data.materials,
        bpy.data.images,
        bpy.data.cameras,
        bpy.data.lights,
        bpy.data.worlds,
    ]:
        for item in list(col):
            bpy.data.batch_remove([item]) if False else col.remove(item)


def load_weld_and_decimate(raw_path: Path, name: str, target_h: float, target_tris: int = 15800, tex_max: int = 1024):
    """Import raw GLB (or load welded decimated cache), normalize (+Z up, feet Z=0, facing -Y), and ensure clean UVs."""
    clear_scene()
    WELDED_CACHE_DIR.mkdir(parents=True, exist_ok=True)
    cache_blend = WELDED_CACHE_DIR / f"{name}_t{target_tris}_img{tex_max}.blend"
    if cache_blend.exists():
        bpy.ops.wm.open_mainfile(filepath=str(cache_blend))
        for act in list(bpy.data.actions):
            act.use_fake_user = False
            bpy.data.actions.remove(act, do_unlink=True)
        clear_scene_extras = [o for o in bpy.context.scene.objects if o.type != "MESH"]
        for o in clear_scene_extras:
            bpy.data.objects.remove(o, do_unlink=True)
        if not hasattr(bpy.types.Armature, "vrm_addon_extension"):
            import addon_utils
            addon_utils.enable("bl_ext.blender_org.vrm", default_set=False)
        meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
        if meshes:
            return meshes[0]

    bpy.ops.import_scene.gltf(filepath=str(raw_path))
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    assert meshes, f"No mesh found in {raw_path}"
    m = meshes[0]
    m.name = f"{name}_Mesh"
    m.data.name = f"{name}_MeshData"
    bpy.context.view_layer.objects.active = m
    m.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Normalize scale/position: feet at Z=0, X centered at 0, Y centered at 0
    xs = [v.co.x for v in m.data.vertices]
    ys = [v.co.y for v in m.data.vertices]
    zs = [v.co.z for v in m.data.vertices]
    zmin, zmax = min(zs), max(zs)
    s = target_h / max(1e-5, zmax - zmin)
    cx = 0.5 * (min(xs) + max(xs))
    cy = 0.5 * (min(ys) + max(ys))
    for v in m.data.vertices:
        v.co.x = (v.co.x - cx) * s
        v.co.y = (v.co.y - cy) * s
        v.co.z = (v.co.z - zmin) * s

    # Weld coincident UV-seam vertices BEFORE decimation so nose/chin/jacket never split
    bm = bmesh.new()
    bm.from_mesh(m.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    bm.to_mesh(m.data)
    bm.free()
    m.data.update()

    # Decimate to browser budget while preserving UVs
    tris0 = sum(max(0, len(p.vertices) - 2) for p in m.data.polygons)
    if tris0 > target_tris:
        mod = m.modifiers.new("Decimate", "DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = max(0.001, min(1.0, float(target_tris) / float(tris0)))
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)

    bm = bmesh.new()
    bm.from_mesh(m.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0003)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(m.data)
    bm.free()
    m.data.update()

    for p in m.data.polygons:
        p.use_smooth = True

    # Downscale oversized 8K baked images in Blender so .vrm & .glb load ultra-fast
    for img in bpy.data.images:
        w, h = img.size[0], img.size[1]
        if w > tex_max or h > tex_max:
            scale = tex_max / float(max(w, h))
            nw = max(64, int(round(w * scale)))
            nh = max(64, int(round(h * scale)))
            img.scale(nw, nh)
            img.pack()

    # Save welded decimated mesh cache so re-runs take <1s
    bpy.ops.file.pack_all()
    bpy.ops.object.select_all(action="DESELECT")
    m.select_set(True)
    bpy.ops.wm.save_as_mainfile(filepath=str(cache_blend))
    return m


def _mean_pt(pts, fallback):
    if not pts:
        return Vector(fallback)
    return sum(pts, Vector((0.0, 0.0, 0.0))) / float(len(pts))


def _arm_inner_gap(verts, z_val, band, H, arm_center_x, min_abs_x=0.092):
    """Walk INWARD from arm inner wall toward torso; return midpoint of FIRST real air gap (>=0.0075*H)."""
    side_mids = []
    max_b = (arm_center_x / H) - 0.016
    for sgn in (1.0, -1.0):
        pts = [
            v for v in verts
            if abs(v.z - z_val) <= band and min_abs_x * H <= sgn * v.x <= (arm_center_x + 0.02 * H)
        ]
        if len(pts) < 6:
            continue
        xs = sorted((sgn * v.x) / H for v in pts)
        # Walk from arm inner side toward torso looking for a genuine air gap (>=0.0075*H) inside arm wall
        found = None
        for idx in range(len(xs) - 1, 0, -1):
            a, b = xs[idx - 1], xs[idx]
            mid = 0.5 * (a + b)
            if mid <= max_b and a >= min_abs_x and (b - a) >= 0.0075:
                found = mid * H
                break
        if found is not None:
            side_mids.append(found)
    if not side_mids:
        return None
    return sum(side_mids) / float(len(side_mids))


POSTURE_CORRECTIONS = {
    "manager": (0.041, 0.040, 0.011, -1.8, 0.0),
    "sales": (0.045, 0.041, 0.013, -2.2, 0.0),
    "customer-cafe": (0.041, 0.039, 0.012, -2.1, 0.006),
    "product-analyst": (0.049, 0.050, 0.019, -3.0, 0.022),
}


def correct_upper_body_posture(mesh_obj, height: float, character_id: str):
    """Retract the head and soften the rounded upper-back surface before fitting the rig."""
    torso_y = _mean_pt(
        [
            vertex.co for vertex in mesh_obj.data.vertices
            if 0.55 * height <= vertex.co.z <= 0.70 * height and abs(vertex.co.x) < 0.07 * height
        ],
        (0.0, 0.0, 0.0),
    ).y

    def smoothstep(start, end, value):
        t = min(1.0, max(0.0, (value - start) / (end - start)))
        return t * t * (3.0 - 2.0 * t)

    # The characters face -Y. Translate the head above the neck as a unit.
    head_shift, back_reduction, shoulder_shift, chest_pitch, coat_reduction = POSTURE_CORRECTIONS.get(
        character_id, (0.024, 0.022, 0.0, 0.0, 0.0)
    )
    for vertex in mesh_obj.data.vertices:
        p = vertex.co
        z = p.z / height
        x = abs(p.x) / height
        neck_center = 1.0 - smoothstep(0.055, 0.116, x)
        whole_head = smoothstep(0.845, 0.879, z)
        head_weight = smoothstep(0.790, 0.876, z) * max(neck_center, whole_head)

        back_height = smoothstep(0.590, 0.751, z) * (1.0 - smoothstep(0.784, 0.873, z))
        back_center = 1.0 - smoothstep(0.085, 0.163, x)
        back_surface = smoothstep(0.018, 0.078, (p.y - torso_y) / height)
        shoulder_band = smoothstep(0.688, 0.794, z) * (1.0 - smoothstep(0.798, 0.873, z))
        lower_coat = smoothstep(0.421, 0.527, z) * (1.0 - smoothstep(0.645, 0.779, z))
        p.y += height * (
            head_shift * head_weight
            + shoulder_shift * shoulder_band
            - back_reduction * back_height * back_center * back_surface
            - coat_reduction * lower_coat * back_center * back_surface
        )

    mesh_obj.data.update()
    return chest_pitch


def measure_landmarks(mesh_obj, H: float) -> dict:
    """Detect precise character-specific joint positions and compartment boundaries."""
    verts = [v.co.copy() for v in mesh_obj.data.vertices]

    # 1. Crotch height: scan Z=0.38..0.54 for center |x| < 0.014*H presence
    crotch_z = 0.465 * H
    for i in range(38, 54):
        z = (i / 100.0) * H
        cpts = [v for v in verts if abs(v.z - z) < 0.009 * H and abs(v.x) < 0.014 * H]
        if len(cpts) >= 4:
            crotch_z = z
            break

    # 2. Legs (+X = Left leg, -X = Right leg)
    legs = {}
    for side, sgn in [("L", 1.0), ("R", -1.0)]:
        def leg_band(z0, z1, min_x=0.012 * H, max_x=0.20 * H):
            return [v for v in verts if z0 <= v.z <= z1 and min_x <= sgn * v.x <= max_x]

        ankle_pts = leg_band(0.05 * H, 0.085 * H)
        knee_pts = leg_band(0.26 * H, 0.30 * H)
        thigh_pts = leg_band(0.37 * H, 0.43 * H)
        foot_pts = [v for v in verts if v.z <= 0.045 * H and sgn * v.x >= 0.01 * H]

        ankle_c = _mean_pt(ankle_pts, (sgn * 0.068 * H, 0.02 * H, 0.065 * H))
        knee_c = _mean_pt(knee_pts, (sgn * 0.064 * H, 0.015 * H, 0.28 * H))
        thigh_c = _mean_pt(thigh_pts, (sgn * 0.065 * H, 0.015 * H, 0.40 * H))

        hip_head = Vector((0.82 * thigh_c.x, 0.5 * (thigh_c.y + knee_c.y), crotch_z + 0.025 * H))
        knee_pos = Vector((knee_c.x, knee_c.y, 0.28 * H))
        ankle_pos = Vector((ankle_c.x, ankle_c.y, 0.055 * H))
        toe_min_y = min((v.y for v in foot_pts), default=-0.08 * H)
        ball_pos = Vector((ankle_c.x, ankle_c.y + 0.65 * (toe_min_y - ankle_c.y), 0.016 * H))
        toe_tip = Vector((ankle_c.x, toe_min_y, 0.012 * H))
        legs[side] = {
            "hip": hip_head,
            "knee": knee_pos,
            "ankle": ankle_pos,
            "ball": ball_pos,
            "toe": toe_tip,
        }

    # 3. Torso / Neck / Head / Face
    torso_c = _mean_pt([v for v in verts if 0.54 * H <= v.z <= 0.72 * H and abs(v.x) < 0.08 * H], (0, 0.01 * H, 0.63 * H))
    pelvis_center_y = 0.5 * (legs["L"]["hip"].y + legs["R"]["hip"].y)
    hips_head = Vector((0.0, pelvis_center_y, crotch_z + 0.02 * H))
    spine_head = Vector((0.0, 0.5 * (pelvis_center_y + torso_c.y), 0.57 * H))
    chest_head = Vector((0.0, torso_c.y, 0.665 * H))
    upper_chest_head = Vector((0.0, torso_c.y, 0.745 * H))

    neck_pts = [v for v in verts if 0.835 * H <= v.z <= 0.865 * H and abs(v.x) < 0.05 * H]
    neck_c = _mean_pt(neck_pts, (0.0, torso_c.y + 0.01 * H, 0.85 * H))
    neck_head = Vector((0.0, neck_c.y, 0.83 * H))

    nose_cands = [v for v in verts if abs(v.x) < 0.022 * H and 0.88 * H <= v.z <= 0.94 * H]
    nose = min(nose_cands, key=lambda v: v.y) if nose_cands else Vector((0.0, -0.075 * H, 0.905 * H))
    # Mouth crease detection on center strip below nose
    lip_band = [v for v in verts if abs(v.x) < 0.018 * H and (nose.z - 0.036 * H) <= v.z <= (nose.z - 0.014 * H)]
    if len(lip_band) >= 6:
        # Sort by Z descending and look near expected -0.023*H below nose
        mouth_z = nose.z - 0.023 * H
        mouth_front_y = min(v.y for v in lip_band)
    else:
        mouth_z = nose.z - 0.023 * H
        mouth_front_y = nose.y + 0.008 * H
    chin_z = nose.z - 0.044 * H
    eye_z = nose.z + 0.015 * H

    head_pts = [v for v in verts if v.z >= 0.88 * H and v.z <= 0.96 * H and abs(v.x) < 0.055 * H]
    head_c = _mean_pt(head_pts, (0.0, neck_c.y, 0.92 * H))
    head_head = Vector((0.0, 0.5 * (neck_c.y + head_c.y), nose.z - 0.040 * H))
    head_top = Vector((0.0, head_c.y, H * 0.992))

    # 4. First detect true outer hand extremity (0.40*H <= Z <= 0.65*H) BEFORE slicing,
    # so wide aprons/coats NEVER hijack arm tracing!
    rough_arms = {}
    for side, sgn in [("L", 1.0), ("R", -1.0)]:
        # Outer hand band: max |X| within hand height window 0.40..0.62*H
        band_pts = [v for v in verts if 0.40 * H <= v.z <= 0.62 * H and sgn * v.x > 0.135 * H]
        prelim_tip = max(band_pts, key=lambda v: sgn * v.x) if band_pts else Vector((sgn * 0.22 * H, 0.0, 0.47 * H))
        sh_z = 0.798 * H
        sh_pts = [v for v in verts if abs(v.z - sh_z) < 0.02 * H and sgn * v.x > 0.075 * H]
        sh_x_est = sgn * min(0.115 * H, max(0.090 * H, (abs(prelim_tip.x) * 0.48)))
        sh_y_est = _mean_pt(sh_pts, (sh_x_est, torso_c.y, sh_z)).y
        sh_pos_est = Vector((sh_x_est, sh_y_est, sh_z))
        # Restrict fingertip search strictly within 8% H (~13cm) sphere around prelim_tip!
        local_hand = [v for v in verts if (v - prelim_tip).length <= 0.085 * H and sgn * v.x >= abs(prelim_tip.x) - 0.055 * H]
        arm_axis_u = (prelim_tip - sh_pos_est).normalized()
        arm_axis_u = ((arm_axis_u + Vector((sgn * 0.25, 0.0, -0.95)).normalized()) * 0.5).normalized()
        tip = max(local_hand, key=lambda v: (v - sh_pos_est).dot(arm_axis_u)) if local_hand else prelim_tip
        rough_arms[side] = (sh_pos_est, tip)

    # Walk INWARD from rough arm centerline to find the FIRST real air gap between arm & coat/apron!
    knot_zs_f = [0.47, 0.53, 0.58, 0.63, 0.68, 0.715]
    knot_zs = [zf * H for zf in knot_zs_f]
    avg_sh_x = 0.5 * (abs(rough_arms["L"][0].x) + abs(rough_arms["R"][0].x))
    avg_tip_x = 0.5 * (abs(rough_arms["L"][1].x) + abs(rough_arms["R"][1].x))
    avg_tip_z = 0.5 * (rough_arms["L"][1].z + rough_arms["R"][1].z)
    knot_vals = []
    for zf in knot_zs_f:
        z = zf * H
        # Approximate arm X at height z along shoulder -> tip
        t_arm = max(0.0, min(1.0, (0.798 * H - z) / max(0.15 * H, 0.798 * H - avg_tip_z)))
        arm_cx = avg_sh_x * (1.0 - t_arm) + avg_tip_x * t_arm
        g = _arm_inner_gap(verts, z, 0.018 * H, H, arm_cx, min_abs_x=0.100 if zf < 0.58 else 0.092)
        fallback = min(arm_cx - 0.022 * H, max(0.098 * H, 0.125 * H - (zf - 0.47) * 0.09 * H))
        val = max(0.096 * H, g if g is not None else fallback)
        if zf >= 0.70:
            val = min(val, 0.106 * H)
        knot_vals.append(val)

    def torso_arm_split_x(z_val: float) -> float:
        if z_val <= knot_zs[0]:
            return knot_vals[0]
        for (z0, v0), (z1, v1) in zip(zip(knot_zs, knot_vals), zip(knot_zs[1:], knot_vals[1:])):
            if z_val <= z1:
                t = (z_val - z0) / max(1e-5, z1 - z0)
                return v0 * (1.0 - t) + v1 * t
        t = min(1.0, (z_val - knot_zs[-1]) / (0.115 * H))
        return knot_vals[-1] * (1.0 - 0.06 * t)

    def _dist_to_polyline(p: Vector, pts: list[Vector]) -> float:
        return min(_seg_dist_and_t(p, a, b)[0] for a, b in zip(pts[:-1], pts[1:]))

    arms = {}
    for side, sgn in [("L", 1.0), ("R", -1.0)]:
        sh_est, tip = rough_arms[side]
        shoulder_z = 0.798 * H
        sh_x = sgn * min(0.114 * H, max(0.088 * H, (knot_vals[-1] + 0.005 * H)))
        shoulder_pts = [v for v in verts if abs(v.z - shoulder_z) < 0.02 * H and sgn * v.x > 0.07 * H]
        sh_y = _mean_pt(shoulder_pts, (sh_x, torso_c.y, shoulder_z)).y
        shoulder_pos = Vector((sh_x, sh_y, shoulder_z))

        # Collect arm verts using BOTH split_fn(z) AND 3D capsule tube guard (never catches aprons/coats!)
        arm_verts = [
            v for v in verts
            if 0.37 * H <= v.z <= 0.845 * H
            and sgn * v.x > torso_arm_split_x(v.z)
            and (_dist_to_polyline(v, [shoulder_pos, tip]) <= 0.065 * H or sgn * v.x > torso_arm_split_x(v.z) + 0.025 * H)
        ]

        axis = tip - shoulder_pos
        arm_len = max(0.18 * H, axis.length)
        u = axis.normalized()

        def slice_along_arm(t_frac: float, radius: float = 0.028 * H):
            target_s = t_frac * arm_len
            cand = [v for v in arm_verts if abs((v - shoulder_pos).dot(u) - target_s) <= radius]
            if not cand:
                return shoulder_pos + u * target_s
            return _mean_pt(cand, shoulder_pos + u * target_s)

        # Typical arm proportions along full shoulder->fingertip length: elbow=0.39, wrist=0.73, palm=0.84, tip=1.00
        elbow_pos = slice_along_arm(0.39, 0.024 * H)
        wrist_pos = slice_along_arm(0.73, 0.020 * H)
        palm_pos = slice_along_arm(0.84, 0.018 * H)

        clav_head = Vector((sgn * 0.026 * H, 0.5 * (neck_c.y + sh_y), 0.788 * H))
        hand_dir = (tip - wrist_pos).normalized() if (tip - wrist_pos).length > 1e-4 else u

        # Forward (-Y) = thumb side; Backward (+Y) = little finger side
        fwd = Vector((0.0, -1.0, 0.0))
        fwd = (fwd - fwd.dot(hand_dir) * hand_dir)
        if fwd.length < 1e-4:
            fwd = Vector((0.0, -1.0, 0.0))
        fwd.normalize()
        inward = Vector((-sgn, 0.0, 0.0))
        inward = (inward - inward.dot(hand_dir) * hand_dir)
        inward.normalize()

        h_span = max(0.055 * H, (tip - wrist_pos).length)
        knuckle_base = wrist_pos + hand_dir * (h_span * 0.48)
        fingers = {}
        t0 = wrist_pos + hand_dir * (h_span * 0.16) + fwd * (0.013 * H) + inward * (0.005 * H)
        t_dir = (hand_dir * 0.78 + fwd * 0.52 + inward * 0.18).normalized()
        fingers["Thumb"] = [
            t0,
            t0 + t_dir * (h_span * 0.22),
            t0 + t_dir * (h_span * 0.40),
            t0 + t_dir * (h_span * 0.56),
        ]
        finger_offsets = [
            ("Index", +0.011 * H, 0.96),
            ("Middle", +0.002 * H, 1.00),
            ("Ring", -0.006 * H, 0.93),
            ("Little", -0.014 * H, 0.80),
        ]
        for fname, fy_fwd, flen_scale in finger_offsets:
            f0 = knuckle_base + fwd * fy_fwd
            flen = h_span * 0.50 * flen_scale
            fdir = (hand_dir + inward * 0.04).normalized()
            fingers[fname] = [
                f0,
                f0 + fdir * (flen * 0.40),
                f0 + fdir * (flen * 0.72),
                f0 + fdir * flen,
            ]

        arms[side] = {
            "clavicle": clav_head,
            "shoulder": shoulder_pos,
            "elbow": elbow_pos,
            "wrist": wrist_pos,
            "palm": palm_pos,
            "tip": tip,
            "hand_dir": hand_dir,
            "fingers": fingers,
        }

    return {
        "H": H,
        "crotch_z": crotch_z,
        "hips": hips_head,
        "spine": spine_head,
        "chest": chest_head,
        "upper_chest": upper_chest_head,
        "neck": neck_head,
        "head": head_head,
        "head_top": head_top,
        "nose": nose,
        "mouth_z": mouth_z,
        "mouth_front_y": mouth_front_y,
        "chin_z": chin_z,
        "eye_z": eye_z,
        "legs": legs,
        "arms": arms,
        "torso_arm_split_x": torso_arm_split_x,
    }


def build_armature(lm: dict, rig_name: str):
    """Build full VRM 1.0 humanoid armature cleanly oriented in Blender."""
    H = lm["H"]
    arm_data = bpy.data.armatures.new(f"{rig_name}_Data")
    arm_obj = bpy.data.objects.new(rig_name, arm_data)
    bpy.context.scene.collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    arm_obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    ebones = arm_data.edit_bones

    def add_bone(name, head, tail, parent_name=None, connect=False, roll_vec=(0.0, -1.0, 0.0), deform=True):
        eb = ebones.new(name)
        eb.head = Vector(head)
        if (Vector(tail) - Vector(head)).length < 0.005:
            eb.tail = Vector(head) + Vector((0.0, 0.0, 0.02))
        else:
            eb.tail = Vector(tail)
        eb.use_deform = deform
        if parent_name:
            eb.parent = ebones[parent_name]
            eb.use_connect = connect
        rv = Vector(roll_vec)
        eb.align_roll(rv)
        # Ensure bone +Z points into the SAME hemisphere as roll_vec (prevents Left/Right finger inversion!)
        if eb.z_axis.dot(rv) < 0.0:
            eb.roll += math.pi
        return eb

    # Trunk & Head
    add_bone("Hips", lm["hips"], lm["spine"], None, False, (0, -1, 0))
    add_bone("Spine", lm["spine"], lm["chest"], "Hips", True, (0, -1, 0))
    add_bone("Chest", lm["chest"], lm["upper_chest"], "Spine", True, (0, -1, 0))
    add_bone("UpperChest", lm["upper_chest"], lm["neck"], "Chest", True, (0, -1, 0))
    add_bone("Neck", lm["neck"], lm["head"], "UpperChest", True, (0, -1, 0))
    add_bone("Head", lm["head"], lm["head_top"], "Neck", True, (0, -1, 0))

    jaw_head = Vector((0.0, lm["nose"].y + 0.036 * H, lm["mouth_z"] + 0.022 * H))
    jaw_tail = Vector((0.0, lm["nose"].y + 0.010 * H, lm["chin_z"]))
    add_bone("Jaw", jaw_head, jaw_tail, "Head", False, (0, 0, 1))

    for side, sgn in [("Left", 1.0), ("Right", -1.0)]:
        eye_h = Vector((sgn * 0.019 * H, lm["nose"].y + 0.015 * H, lm["eye_z"]))
        eye_t = eye_h + Vector((0.0, -0.025 * H, 0.0))
        add_bone(f"{side}Eye", eye_h, eye_t, "Head", False, (0, 0, 1))

    # Legs
    for sk, full in [("L", "Left"), ("R", "Right")]:
        lg = lm["legs"][sk]
        add_bone(f"{full}UpperLeg", lg["hip"], lg["knee"], "Hips", False, (0, -1, 0))
        add_bone(f"{full}LowerLeg", lg["knee"], lg["ankle"], f"{full}UpperLeg", True, (0, -1, 0))
        add_bone(f"{full}Foot", lg["ankle"], lg["ball"], f"{full}LowerLeg", True, (0, 0, 1))
        add_bone(f"{full}Toes", lg["ball"], lg["toe"], f"{full}Foot", True, (0, 0, 1))

    # Arms + 5 fingers each side
    for sk, full in [("L", "Left"), ("R", "Right")]:
        ar = lm["arms"][sk]
        add_bone(f"{full}Shoulder", ar["clavicle"], ar["shoulder"], "UpperChest", False, (0, -1, 0))
        add_bone(f"{full}UpperArm", ar["shoulder"], ar["elbow"], f"{full}Shoulder", True, (0, -1, 0))
        add_bone(f"{full}LowerArm", ar["elbow"], ar["wrist"], f"{full}UpperArm", True, (0, -1, 0))
        add_bone(f"{full}Hand", ar["wrist"], ar["palm"], f"{full}LowerArm", True, (0, -1, 0))

        # Fingers
        tpts = ar["fingers"]["Thumb"]
        thumb_palm_dir = (-sgn * 0.75, 0.55, 0.0)
        add_bone(f"{full}ThumbMetacarpal", tpts[0], tpts[1], f"{full}Hand", False, thumb_palm_dir)
        add_bone(f"{full}ThumbProximal", tpts[1], tpts[2], f"{full}ThumbMetacarpal", True, thumb_palm_dir)
        add_bone(f"{full}ThumbDistal", tpts[2], tpts[3], f"{full}ThumbProximal", True, thumb_palm_dir)

        palm_dir = (-sgn, 0.0, 0.0)
        for fname in ["Index", "Middle", "Ring", "Little"]:
            fpts = ar["fingers"][fname]
            add_bone(f"{full}{fname}Proximal", fpts[0], fpts[1], f"{full}Hand", False, palm_dir)
            add_bone(f"{full}{fname}Intermediate", fpts[1], fpts[2], f"{full}{fname}Proximal", True, palm_dir)
            add_bone(f"{full}{fname}Distal", fpts[2], fpts[3], f"{full}{fname}Intermediate", True, palm_dir)

    bpy.ops.object.mode_set(mode="OBJECT")
    arm_obj.show_in_front = True
    return arm_obj


def _seg_dist_and_t(p: Vector, a: Vector, b: Vector) -> tuple[float, float]:
    ab = b - a
    l2 = ab.length_squared
    if l2 < 1e-10:
        return (p - a).length, 0.0
    t = max(0.0, min(1.0, (p - a).dot(ab) / l2))
    proj = a + ab * t
    return (p - proj).length, t


def _segment_weights_chain(p: Vector, segs: list[tuple[str, Vector, Vector, float]], sharpness: float = 1.6) -> dict[str, float]:
    """Smooth Gaussian RBF capsule weights within a single anatomical compartment chain."""
    scores = {}
    for bname, a, b, sigma in segs:
        d, t = _seg_dist_and_t(p, a, b)
        # Tight falloff along limb length so mid-limb sleeves/trousers keep rigid volume
        u = d / max(1e-4, sigma)
        w = math.exp(-(u * u) * sharpness)
        scores[bname] = max(scores.get(bname, 0.0), w)
    tot = sum(scores.values())
    if tot < 1e-12:
        best = min(segs, key=lambda s: _seg_dist_and_t(p, s[1], s[2])[0])[0]
        return {best: 1.0}
    return {k: v / tot for k, v in scores.items()}


def solve_skin_weights(mesh_obj, arm_obj, lm: dict):
    """Assign leak-proof compartment-isolated weights using split curve + 3D arm tube guard (NEVER deletes polygons)."""
    H = lm["H"]
    mesh = mesh_obj.data
    verts = mesh.vertices
    n_verts = len(verts)

    mesh_obj.vertex_groups.clear()
    vg_map = {}
    for bname in ALL_DEFORM_BONES:
        vg_map[bname] = mesh_obj.vertex_groups.new(name=bname)

    arm_data = arm_obj.data
    segs_info = {b.name: (b.head_local.copy(), b.tail_local.copy()) for b in arm_data.bones}

    split_fn = lm["torso_arm_split_x"]
    crotch_z = lm["crotch_z"]

    adj = [[] for _ in range(n_verts)]
    for e in mesh.edges:
        a, b = e.vertices[0], e.vertices[1]
        adj[a].append(b)
        adj[b].append(a)

    # Precompute 3D arm tube distance per side so flared coat hems / aprons / cardigans NEVER attach to hands/arms!
    arm_polylines = {
        sk: [
            lm["arms"][sk]["shoulder"],
            lm["arms"][sk]["elbow"],
            lm["arms"][sk]["wrist"],
            lm["arms"][sk]["tip"],
        ]
        for sk in ("L", "R")
    }

    def arm_tube_dist(p: Vector, sk: str) -> float:
        pts = arm_polylines[sk]
        return min(_seg_dist_and_t(p, a, b)[0] for a, b in zip(pts[:-1], pts[1:]))

    # Check if character has narrow/close arms near waist (like manager's trench coat): enable gentle seam blending above 0.56*H
    min_wrist_x = min(abs(lm["arms"]["L"]["wrist"].x), abs(lm["arms"]["R"]["wrist"].x))
    tight_arm_mode = min_wrist_x < 0.165 * H
    free_arm_cutoff_z = 0.56 * H if tight_arm_mode else 0.66 * H

    comp = [0] * n_verts
    v_weights = [{} for _ in range(n_verts)]

    trunk_segs = [
        ("Hips", *segs_info["Hips"], 0.12 * H),
        ("Spine", *segs_info["Spine"], 0.11 * H),
        ("Chest", *segs_info["Chest"], 0.11 * H),
        ("UpperChest", *segs_info["UpperChest"], 0.095 * H),
        ("Neck", *segs_info["Neck"], 0.055 * H),
        ("Head", *segs_info["Head"], 0.13 * H),
    ]

    def smooth01(t):
        t = max(0.0, min(1.0, t))
        return t * t * (3.0 - 2.0 * t)

    for i, v in enumerate(verts):
        p = v.co
        sk_cand = "L" if p.x >= 0.0 else "R"
        in_arm_x = 0.36 * H <= p.z <= 0.855 * H and abs(p.x) > split_fn(p.z)
        if in_arm_x:
            d_tube = arm_tube_dist(p, sk_cand)
            # Below 0.72*H, require vertex to actually lie near the 3D arm tube (never front coat pockets/aprons!)
            is_arm = (p.z >= 0.715 * H) or (d_tube <= 0.056 * H) or (abs(p.x) > split_fn(p.z) + 0.022 * H)
        else:
            is_arm = False

        if is_arm:
            sk, full = ("L", "Left") if p.x >= 0.0 else ("R", "Right")
            # Keep free forearm/hand strictly isolated below cutoff; allow soft coat/gusset weight blend above!
            comp[i] = (3 if sk == "L" else 4) if p.z < free_arm_cutoff_z else 0
            ar = lm["arms"][sk]
            wrist_pos = ar["wrist"]
            hand_dir = ar["hand_dir"]
            hand_progress = (p - wrist_pos).dot(hand_dir)
            if hand_progress <= 0.005 * H:
                arm_segs = [
                    (f"{full}Shoulder", *segs_info[f"{full}Shoulder"], 0.056 * H),
                    (f"{full}UpperArm", *segs_info[f"{full}UpperArm"], 0.046 * H),
                    (f"{full}LowerArm", *segs_info[f"{full}LowerArm"], 0.042 * H),
                    (f"{full}Hand", *segs_info[f"{full}Hand"], 0.036 * H),
                ]
                w = _segment_weights_chain(p, arm_segs, sharpness=2.2)
            else:
                finger_segs = [(f"{full}Hand", *segs_info[f"{full}Hand"], 0.022 * H)]
                finger_segs += [
                    (f"{full}ThumbMetacarpal", *segs_info[f"{full}ThumbMetacarpal"], 0.013 * H),
                    (f"{full}ThumbProximal", *segs_info[f"{full}ThumbProximal"], 0.011 * H),
                    (f"{full}ThumbDistal", *segs_info[f"{full}ThumbDistal"], 0.010 * H),
                ]
                for fname in ["Index", "Middle", "Ring", "Little"]:
                    finger_segs += [
                        (f"{full}{fname}Proximal", *segs_info[f"{full}{fname}Proximal"], 0.010 * H),
                        (f"{full}{fname}Intermediate", *segs_info[f"{full}{fname}Intermediate"], 0.009 * H),
                        (f"{full}{fname}Distal", *segs_info[f"{full}{fname}Distal"], 0.009 * H),
                    ]
                w = _segment_weights_chain(p, finger_segs, sharpness=2.4)

            dx_pit = abs(p.x) - split_fn(p.z)
            if 0.68 * H <= p.z <= 0.855 * H and dx_pit < 0.024 * H:
                b_sh = 0.45 * (1.0 - smooth01(dx_pit / (0.024 * H)))
                scaled = {k: val * (1.0 - b_sh) for k, val in w.items()}
                scaled["UpperChest"] = scaled.get("UpperChest", 0.0) + b_sh
                w = scaled
            # On tight-arm coats (manager), softly blend coat-grazing vertices (d_tube 0.040..0.056H) with Chest/Spine
            if tight_arm_mode and 0.54 * H <= p.z < 0.68 * H:
                dt = arm_tube_dist(p, sk)
                if dt > 0.038 * H:
                    bc = 0.50 * smooth01((dt - 0.038 * H) / (0.018 * H))
                    scaled = {k: val * (1.0 - bc) for k, val in w.items()}
                    scaled["Chest"] = scaled.get("Chest", 0.0) + bc
                    w = scaled
            v_weights[i] = w

        elif p.z < crotch_z + 0.055 * H:
            # Smooth Hip-to-Thigh crease across crotch_z - 0.065*H .. crotch_z + 0.055*H!
            # Keep L/R leg isolated strictly below crotch_z - 0.01*H
            if p.z < crotch_z - 0.055 * H:
                sk, full = ("L", "Left") if p.x >= 0.0 else ("R", "Right")
                comp[i] = 1 if sk == "L" else 2
                leg_segs = [
                    (f"{full}UpperLeg", *segs_info[f"{full}UpperLeg"], 0.050 * H),
                    (f"{full}LowerLeg", *segs_info[f"{full}LowerLeg"], 0.044 * H),
                    (f"{full}Foot", *segs_info[f"{full}Foot"], 0.032 * H),
                    (f"{full}Toes", *segs_info[f"{full}Toes"], 0.022 * H),
                ]
                v_weights[i] = _segment_weights_chain(p, leg_segs, sharpness=2.2)
            else:
                # Hip-pelvis crease transition band (crotch_z - 0.055H .. crotch_z + 0.055H)
                # Blend L/R smoothly across |x| < 0.012*H ONLY near crotch_z+ and fade leg->Hips cleanly upward!
                t_up = smooth01((p.z - (crotch_z - 0.055 * H)) / (0.110 * H))
                # Above crotch_z + 0.055*H: pure Hips/Trunk; at crotch_z - 0.055*H: pure UpperLeg
                hip_w = 0.12 + 0.88 * t_up
                # Front of thigh slightly keeps UpperLeg slightly higher so trouser crease bends cleanly when sitting
                leg_w = 1.0 - hip_w
                w = {"Hips": hip_w}
                if abs(p.x) < 0.010 * H and p.z >= crotch_z:
                    w["LeftUpperLeg"] = 0.5 * leg_w
                    w["RightUpperLeg"] = 0.5 * leg_w
                else:
                    full = "Left" if p.x >= 0.0 else "Right"
                    w[f"{full}UpperLeg"] = leg_w
                # Strict isolation below crotch_z - 0.01*H so opposite thigh never smears during smoothing
                if p.z < crotch_z - 0.01 * H:
                    comp[i] = 1 if p.x >= 0.0 else 2
                else:
                    comp[i] = 0
                v_weights[i] = w

        else:
            comp[i] = 0
            w = _segment_weights_chain(p, trunk_segs, sharpness=1.6)
            if 0.715 * H <= p.z <= 0.845 * H and abs(p.x) > 0.075 * H:
                full = "Left" if p.x >= 0 else "Right"
                dx = smooth01((abs(p.x) - 0.075 * H) / max(0.015 * H, (split_fn(p.z) - 0.075 * H)))
                s_blend = 0.42 * dx
                w = {k: val * (1.0 - s_blend) for k, val in w.items()}
                w[f"{full}Shoulder"] = w.get(f"{full}Shoulder", 0.0) + s_blend
            if p.z >= lm["neck"].z + 0.032 * H:
                jaw_d = (
                    (p.y < lm["nose"].y + 0.042 * H)
                    and (abs(p.x) < 0.032 * H)
                    and ((lm["mouth_z"] - 0.022 * H) <= p.z <= (lm["mouth_z"] + 0.001 * H))
                )
                w = {"Head": 0.45, "Jaw": 0.55} if jaw_d else {"Head": 1.0}
            v_weights[i] = w

    for _ in range(4):
        next_w = []
        for i in range(n_verts):
            ci = comp[i]
            nbs = [j for j in adj[i] if comp[j] == ci]
            if not nbs:
                next_w.append(v_weights[i])
                continue
            acc = {}
            for k, val in v_weights[i].items():
                acc[k] = acc.get(k, 0.0) + 0.52 * val
            nb_share = 0.48 / float(len(nbs))
            for j in nbs:
                for k, val in v_weights[j].items():
                    acc[k] = acc.get(k, 0.0) + nb_share * val
            top4 = sorted(acc.items(), key=lambda kv: kv[1], reverse=True)[:4]
            tot = sum(val for _, val in top4) or 1.0
            next_w.append({k: val / tot for k, val in top4})
        v_weights = next_w

    for i, wmap in enumerate(v_weights):
        top4 = sorted(wmap.items(), key=lambda kv: kv[1], reverse=True)[:4]
        tot = sum(val for _, val in top4) or 1.0
        for bname, val in top4:
            if val > 1e-4:
                vg_map[bname].add([i], val / tot, "REPLACE")


def create_facial_shapekeys(mesh_obj, lm: dict):
    """Build clean VRM 1.0 + glTF lip-sync & emotional morph targets on front face."""
    H = lm["H"]
    mesh = mesh_obj.data
    bpy.context.view_layer.objects.active = mesh_obj

    if not mesh.shape_keys:
        mesh_obj.shape_key_add(name="Basis", from_mix=False)

    nose = lm["nose"]
    # Mouth slit sits ~0.0195*H below nose tip (cleanly below nostril shadow); chin ~0.042*H below nose
    mouth_z = nose.z - 0.0195 * H
    chin_z = nose.z - 0.042 * H
    eye_z = lm["eye_z"]
    face_y_limit = nose.y + 0.044 * H
    pivot = Vector((0.0, nose.y + 0.036 * H, mouth_z + 0.015 * H))

    def smooth01(t):
        t = max(0.0, min(1.0, t))
        return t * t * (3.0 - 2.0 * t)

    def jaw_falloff(p: Vector) -> float:
        """Smooth rounded lower-lip/jaw drop (zero V-notch vertices near upper lip corners!)."""
        if p.y > face_y_limit or abs(p.x) > 0.036 * H:
            return 0.0
        top_cut = mouth_z + 0.0035 * H
        bot_cut = chin_z - 0.007 * H
        if p.z > top_cut or p.z < bot_cut:
            return 0.0
        fx = smooth01(1.0 - abs(p.x) / (0.035 * H))
        fy = smooth01((face_y_limit - p.y) / (0.028 * H))
        if p.z >= mouth_z - 0.0105 * H:
            fz = smooth01((top_cut - p.z) / (0.0140 * H))
        elif p.z >= chin_z + 0.006 * H:
            fz = 1.0
        else:
            fz = 0.55 + 0.45 * smooth01((p.z - bot_cut) / max(1e-4, chin_z + 0.006 * H - bot_cut))
        return fx * fy * fz

    def lip_corner_falloff(p: Vector) -> float:
        if p.y > nose.y + 0.036 * H:
            return 0.0
        dx = abs(p.x) / (0.034 * H)
        dz = abs(p.z - mouth_z) / (0.012 * H)
        if dx >= 1.0 or dz >= 1.0:
            return 0.0
        return smooth01(1.0 - dx) * smooth01(1.0 - dz)

    def add_key(name: str, fn):
        sk = mesh_obj.shape_key_add(name=name, from_mix=False)
        for i, v in enumerate(mesh.vertices):
            p = v.co
            sk.data[i].co = p + fn(p)
        return sk

    def open_mouth_delta(p: Vector, drop: float, forward: float, recess: float) -> Vector:
        jw = jaw_falloff(p)
        d = Vector((0.0, 0.0, 0.0))
        if jw > 0.0:
            # Smooth rounded anatomical mouth opening without sharp low-poly cheek triangle creases
            d.z -= 0.0085 * H * drop * jw
            d.y += (0.0024 * H * drop + 0.0020 * H * forward) * jw
        # Gentle shaded inner mouth crease
        if p.y < nose.y + 0.028 * H and abs(p.x) < 0.020 * H and abs(p.z - mouth_z) < 0.0075 * H:
            cw = smooth01(1.0 - abs(p.x) / (0.020 * H)) * smooth01(1.0 - abs(p.z - mouth_z) / (0.0075 * H))
            d.y += recess * 0.0038 * H * cw
        if p.y < nose.y + 0.028 * H and abs(p.x) < 0.020 * H and (mouth_z + 0.0005 * H) <= p.z <= (mouth_z + 0.0085 * H):
            uw = smooth01(1.0 - abs(p.x) / (0.020 * H)) * smooth01(1.0 - (p.z - mouth_z) / (0.0085 * H))
            d.z += 0.0028 * H * drop * uw
        return d

    add_key("aa", lambda p: open_mouth_delta(p, 1.0, 0.2, 1.0))
    add_key("jawOpen", lambda p: open_mouth_delta(p, 0.95, 0.2, 0.9))

    def ih_delta(p: Vector) -> Vector:
        d = open_mouth_delta(p, 0.42, 0.0, 0.6)
        w = lip_corner_falloff(p)
        if w > 0.0 and abs(p.x) > 0.005 * H:
            sx = 1.0 if p.x > 0 else -1.0
            edge = smooth01((abs(p.x) - 0.005 * H) / (0.028 * H))
            d.x += sx * 0.0038 * H * w * edge
            d.z += 0.0022 * H * w * edge
        return d

    add_key("ih", ih_delta)
    add_key("ee", ih_delta)

    def ou_delta(p: Vector) -> Vector:
        d = open_mouth_delta(p, 0.52, -0.5, 0.85)
        w = lip_corner_falloff(p)
        if w > 0.0:
            d.x -= p.x * 0.16 * w
            d.y -= 0.0055 * H * w
        return d

    add_key("ou", ou_delta)
    add_key("oh", ou_delta)

    def happy_delta(p: Vector) -> Vector:
        w = lip_corner_falloff(p)
        if w <= 0.0:
            return Vector((0, 0, 0))
        edge = smooth01(abs(p.x) / (0.028 * H))
        sx = 1.0 if p.x >= 0 else -1.0
        return Vector((sx * 0.003 * H * w * edge, 0.003 * H * w * edge, 0.0048 * H * w * edge))

    add_key("happy", happy_delta)

    def angry_delta(p: Vector) -> Vector:
        d = Vector((0, 0, 0))
        # Inner brows scowl down + mouth corners tighten down
        if p.y < nose.y + 0.032 * H and abs(p.x) < 0.025 * H and (eye_z + 0.003 * H) <= p.z <= (eye_z + 0.018 * H):
            bw = smooth01(1.0 - abs(p.x) / (0.025 * H)) * smooth01(1.0 - abs(p.z - (eye_z + 0.010 * H)) / (0.008 * H))
            d.z -= 0.0042 * H * bw
            d.y -= 0.0018 * H * bw
        mw = lip_corner_falloff(p)
        if mw > 0.0 and abs(p.x) > 0.010 * H:
            d.z -= 0.0025 * H * mw
        return d

    add_key("angry", angry_delta)

    def sad_delta(p: Vector) -> Vector:
        d = Vector((0, 0, 0))
        if p.y < nose.y + 0.032 * H and abs(p.x) < 0.018 * H and (eye_z + 0.003 * H) <= p.z <= (eye_z + 0.018 * H):
            bw = smooth01(1.0 - abs(p.x) / (0.018 * H))
            d.z += 0.0030 * H * bw
        mw = lip_corner_falloff(p)
        if mw > 0.0 and abs(p.x) > 0.012 * H:
            d.z -= 0.0038 * H * mw
        return d

    add_key("sad", sad_delta)

    def surprised_delta(p: Vector) -> Vector:
        d = open_mouth_delta(p, 0.72, -0.2, 0.8)
        if p.y < nose.y + 0.034 * H and 0.006 * H <= abs(p.x) <= 0.034 * H and (eye_z + 0.004 * H) <= p.z <= (eye_z + 0.022 * H):
            bw = smooth01(1.0 - abs(p.z - (eye_z + 0.012 * H)) / (0.009 * H))
            d.z += 0.0052 * H * bw
        return d

    add_key("surprised", surprised_delta)

    def blink_delta(p: Vector) -> Vector:
        if p.y > nose.y + 0.032 * H:
            return Vector((0, 0, 0))
        if not (0.009 * H <= abs(p.x) <= 0.031 * H):
            return Vector((0, 0, 0))
        if not ((eye_z - 0.001 * H) <= p.z <= (eye_z + 0.010 * H)):
            return Vector((0, 0, 0))
        wx = smooth01(1.0 - abs(abs(p.x) - 0.020 * H) / (0.011 * H))
        wz = smooth01(1.0 - abs(p.z - (eye_z + 0.004 * H)) / (0.006 * H))
        return Vector((0.0, 0.0, -0.0052 * H * wx * wz))

    add_key("blink", blink_delta)


def bind_vrm1_extension(arm_obj, mesh_obj, display_name: str):
    """Bind VRM 1.0 humanoid bones, expression presets, lookAt, and meta onto armature."""
    ext = arm_obj.data.vrm_addon_extension
    ext.spec_version = "1.0"
    vrm1 = ext.vrm1
    hb = vrm1.humanoid.human_bones
    for vrm_key, bname in VRM1_BONE_MAP.items():
        if bname in arm_obj.data.bones:
            prop = getattr(hb, vrm_key, None)
            if prop is not None:
                prop.node.bone_name = bname

    # Meta
    vrm1.meta.vrm_name = display_name
    vrm1.meta.authors.clear()
    a = vrm1.meta.authors.add()
    a.value = "CareerSim AI Character Pipeline"
    vrm1.meta.license_url = "https://vrm.dev/licenses/1.0/"

    # LookAt (bone eyes)
    vrm1.look_at.type = "bone"

    # Expressions preset -> morph target bindings
    presets = vrm1.expressions.preset
    preset_map = [
        ("aa", "aa"),
        ("ih", "ih"),
        ("ou", "ou"),
        ("ee", "ee"),
        ("oh", "oh"),
        ("happy", "happy"),
        ("angry", "angry"),
        ("sad", "sad"),
        ("surprised", "surprised"),
        ("blink", "blink"),
    ]
    for pname, sk_name in preset_map:
        expr = getattr(presets, pname, None)
        if expr is None:
            continue
        expr.morph_target_binds.clear()
        bind = expr.morph_target_binds.add()
        bind.node.bpy_object = mesh_obj
        bind.index = sk_name
        bind.weight = 1.0

    # Custom jawOpen expression too
    custom = vrm1.expressions.custom
    custom.clear()
    c = custom.add()
    c.custom_name = "jawOpen"
    cb = c.morph_target_binds.add()
    cb.node.bpy_object = mesh_obj
    cb.index = "jawOpen"
    cb.weight = 1.0
