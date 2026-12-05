import math
import bpy
from mathutils import Vector, Matrix, Quaternion
from char_anatomy import ALL_DEFORM_BONES

FPS = 24

MOTION_NAMES = [
    "Idle_Stand",
    "Idle_Sit",
    "Walk",
    "Walk_Fast",
    "Point_Both_Hands",
    "Point_Right",
    "Fix_Clothes",
    "Scratch_Head",
    "Hands_On_Hips",
    "Talk_Gesture",
    "Talk_Excited",
    "Nod_Agree",
    "Shake_Head_No",
    "Wave_Greeting",
    "Facepalm_Sigh",
    "Thumbs_Up_Praise",
    "Look_Watch_Impatient",
    "Carry_Laptop",
    "Plug_HDMI",
    "Walk_Carry_Laptop",
    "Walk_Fast_Carry_Laptop",
]


def _ortho_basis(y_dir: Vector, z_hint: Vector) -> Matrix:
    """Right-handed 3x3 world rotation whose +Y aligns with y_dir and +Z aligns closest to z_hint."""
    y = y_dir.normalized()
    z = z_hint - z_hint.dot(y) * y
    if z.length < 1e-5:
        fallback = Vector((0.0, -1.0, 0.0)) if abs(y.y) < 0.9 else Vector((0.0, 0.0, 1.0))
        z = fallback - fallback.dot(y) * y
    z.normalize()
    x = y.cross(z).normalized()
    # Columns are x, y, z
    return Matrix((
        (x.x, y.x, z.x),
        (x.y, y.y, z.y),
        (x.z, y.z, z.z),
    ))


class PoseSolver:
    """Character-normalized world-space top-down pose & 2-bone IK solver for Blender armatures."""

    def __init__(self, arm_obj, mesh_obj, lm: dict, posture_pitch: float):
        self.arm = arm_obj
        self.lm = lm
        self.H = lm["H"]
        self.posture_pitch = posture_pitch
        arm_data = arm_obj.data
        self.pb = arm_obj.pose.bones
        for p in self.pb:
            p.rotation_mode = "QUATERNION"
        self.rest_world = {}
        self.rest_local = {}
        self.bone_len = {}
        self.parent_name = {}
        for b in arm_data.bones:
            self.rest_world[b.name] = b.matrix_local.copy()
            self.bone_len[b.name] = b.length
            if b.parent:
                self.parent_name[b.name] = b.parent.name
                self.rest_local[b.name] = b.parent.matrix_local.inverted() @ b.matrix_local
            else:
                self.parent_name[b.name] = None
                self.rest_local[b.name] = b.matrix_local.copy()

        self.pose_mats = {}
        self.previous_quaternions = {}
        inverse_rest = {name: matrix.inverted() for name, matrix in self.rest_world.items()}
        groups = [group.name for group in mesh_obj.vertex_groups]
        self.sole_points = [
            [(groups[group.group], inverse_rest[groups[group.group]] @ vertex.co, group.weight)
             for group in vertex.groups if group.weight > 0]
            for vertex in mesh_obj.data.vertices
            if vertex.co.z < 0.07 * self.H and any(
                groups[group.group].endswith(("Foot", "Toes")) and group.weight >= 0.4
                for group in vertex.groups
            )
        ]
        if not self.sole_points:
            raise RuntimeError(f"{arm_obj.name}: no weighted sole vertices")

    def reset(self):
        self.pose_mats.clear()
        for bname in ALL_DEFORM_BONES:
            if bname in self.pb:
                p = self.pb[bname]
                p.rotation_mode = "QUATERNION"
                p.rotation_quaternion = Quaternion((1.0, 0.0, 0.0, 0.0))
                p.location = Vector((0.0, 0.0, 0.0))
                p.scale = Vector((1.0, 1.0, 1.0))
        self.pose_mats["Hips"] = self.rest_local["Hips"].copy()

    def _get_parent_mat(self, bname: str) -> Matrix:
        pn = self.parent_name.get(bname)
        if not pn:
            return Matrix.Identity(4)
        if pn in self.pose_mats:
            return self.pose_mats[pn]
        # Compute identity fallback up hierarchy
        mp = self._get_parent_mat(pn)
        m = mp @ self.rest_local[pn]
        self.pose_mats[pn] = m
        return m

    def set_root_world(self, world_offset: Vector, aim_dir: Vector, fwd_dir: Vector):
        bname = "Hips"
        m_rest = self.rest_local[bname]
        r_rest = m_rest.to_3x3()
        r_target = _ortho_basis(aim_dir, fwd_dir)
        q = (r_rest.inverted() @ r_target).to_quaternion()
        p = self.pb[bname]
        p.rotation_quaternion = q
        p.location = r_rest.inverted() @ world_offset

        m_pose = Matrix.Translation(m_rest.translation + world_offset) @ r_target.to_4x4()
        self.pose_mats[bname] = m_pose

    def aim_bone(self, bname: str, aim_dir: Vector, z_hint: Vector = None, twist_deg: float = 0.0):
        """Orient bone using zero-torsion parallel transport (shortest arc from parent-transported rest axis)."""
        mp = self._get_parent_mat(bname)
        m_neutral = mp @ self.rest_local[bname]
        r_base = m_neutral.to_3x3()
        u_target = aim_dir.normalized()

        if z_hint is not None:
            r_target = _ortho_basis(u_target, z_hint)
            q = (r_base.inverted() @ r_target).to_quaternion()
        else:
            cur_dir = (r_base @ Vector((0.0, 1.0, 0.0))).normalized()
            q_world_swing = cur_dir.rotation_difference(u_target)
            if abs(twist_deg) > 1e-4:
                q_twist = Quaternion(u_target, math.radians(twist_deg))
                r_target = (q_twist @ q_world_swing).to_matrix() @ r_base
            else:
                r_target = q_world_swing.to_matrix() @ r_base
            q = (r_base.inverted() @ r_target).to_quaternion()

        self.pb[bname].rotation_quaternion = q
        m_pose = mp @ self.rest_local[bname] @ q.to_matrix().to_4x4()
        self.pose_mats[bname] = m_pose
        return m_pose

    def set_local_euler(self, bname: str, rx_deg: float = 0.0, ry_deg: float = 0.0, rz_deg: float = 0.0):
        mp = self._get_parent_mat(bname)
        eul = Matrix.Rotation(math.radians(rx_deg), 3, "X") @ Matrix.Rotation(math.radians(ry_deg), 3, "Y") @ Matrix.Rotation(math.radians(rz_deg), 3, "Z")
        q = eul.to_quaternion()
        self.pb[bname].rotation_quaternion = q
        self.pose_mats[bname] = mp @ self.rest_local[bname] @ q.to_matrix().to_4x4()

    def head_pos_world(self, bname: str) -> Vector:
        if bname in self.pose_mats:
            return self.pose_mats[bname].translation.copy()
        mp = self._get_parent_mat(bname)
        m = mp @ self.rest_local[bname]
        return m.translation.copy()

    def tail_pos_world(self, bname: str) -> Vector:
        m = self.pose_mats.get(bname)
        if m is None:
            m = self._get_parent_mat(bname) @ self.rest_local[bname]
        return (m @ Vector((0.0, self.bone_len[bname], 0.0))).copy()

    def posed_point(self, bname: str, rest_point: Vector) -> Vector:
        return self.pose_mats[bname] @ (self.rest_world[bname].inverted() @ rest_point)

    def pose_spine_chain(
        self,
        hips_shift=Vector((0, 0, 0)),
        spine_pitch=0.0,
        spine_yaw=0.0,
        spine_roll=0.0,
        chest_pitch=0.0,
        chest_yaw=0.0,
        chest_roll=0.0,
        head_pitch=0.0,
        head_yaw=0.0,
        head_roll=0.0,
    ):
        """Orient Hips -> Spine -> Chest -> UpperChest -> Neck -> Head intuitively (pitch>0 leans forward -Y)."""
        spine_pitch += self.posture_pitch
        chest_pitch += self.posture_pitch
        hips_fwd = Vector((math.sin(math.radians(spine_yaw * 0.25)), -math.cos(math.radians(spine_yaw * 0.25)), 0.0))
        self.set_root_world(hips_shift, Vector((math.sin(math.radians(spine_roll * 0.3)), 0.0, 1.0)), hips_fwd)

        def rotation(pitch_d: float, yaw_d: float, roll_d: float) -> Matrix:
            return (
                Matrix.Rotation(math.radians(yaw_d), 3, "Z")
                @ Matrix.Rotation(math.radians(pitch_d), 3, "X")
                @ Matrix.Rotation(math.radians(-roll_d), 3, "Y")
            )

        def aim_seg(bname, pitch_d, yaw_d, roll_d):
            basis = rotation(pitch_d, yaw_d, roll_d)
            self.aim_bone(bname, basis @ Vector((0, 0, 1)), basis @ Vector((0, -1, 0)))

        aim_seg("Spine", spine_pitch * 0.45, spine_yaw * 0.35, spine_roll * 0.4)
        aim_seg("Chest", spine_pitch * 0.75 + chest_pitch * 0.5, spine_yaw * 0.65 + chest_yaw * 0.4, spine_roll * 0.7 + chest_roll * 0.5)
        aim_seg("UpperChest", spine_pitch + chest_pitch, spine_yaw * 0.8 + chest_yaw * 0.75, spine_roll + chest_roll)
        aim_seg("Neck", (spine_pitch + chest_pitch) * 0.6 + head_pitch * 0.4, head_yaw * 0.45 + chest_yaw * 0.4, head_roll * 0.35)
        # Apply head motion relative to the sculpt's own face angle.
        head = rotation(head_pitch, head_yaw + chest_yaw * 0.3, head_roll) @ self.rest_world["Head"].to_3x3()
        self.aim_bone("Head", head.col[1], head.col[2])
        self.set_local_euler("Jaw", 0.0, 0.0, 0.0)
        self.set_local_euler("LeftEye", 0.0, 0.0, 0.0)
        self.set_local_euler("RightEye", 0.0, 0.0, 0.0)

    def pose_arm_ik(
        self,
        sk: str,
        wrist_target_world: Vector,
        elbow_pole_world: Vector,
        hand_dir: Vector,
        clavicle_lift_deg: float = 0.0,
        forearm_twist_deg: float = 0.0,
        finger_pose: str = "relaxed",
    ):
        """Twist-free 2-bone parallel-transport arm IK + anatomical +X finger curls."""
        full = "Left" if sk == "L" else "Right"
        sgn = 1.0 if sk == "L" else -1.0

        # Smooth clavicle aim via shortest arc (no sudden axial twist)
        clav_rest_dir = (self.lm["arms"][sk]["shoulder"] - self.lm["arms"][sk]["clavicle"]).normalized()
        clav_dir = (clav_rest_dir + Vector((0.0, -0.05 * math.sin(math.radians(clavicle_lift_deg)), math.sin(math.radians(clavicle_lift_deg))))).normalized()
        self.aim_bone(f"{full}Shoulder", clav_dir, z_hint=None)

        sh_pos = self.head_pos_world(f"{full}UpperArm")
        l1 = self.bone_len[f"{full}UpperArm"]
        l2 = self.bone_len[f"{full}LowerArm"]

        vec = wrist_target_world - sh_pos
        d = max(abs(l1 - l2) + 0.015, min(l1 + l2 - 0.004, vec.length))
        u = vec.normalized() if vec.length > 1e-5 else Vector((sgn * 0.2, 0, -1)).normalized()
        cos_a = max(-0.999, min(0.999, (l1 * l1 + d * d - l2 * l2) / (2.0 * l1 * d)))
        sin_a = math.sqrt(max(0.0, 1.0 - cos_a * cos_a))

        pole = elbow_pole_world - elbow_pole_world.dot(u) * u
        if pole.length < 1e-5:
            pole = Vector((sgn, 0.7, -0.2))
            pole = pole - pole.dot(u) * u
        pole.normalize()

        elbow_pos = sh_pos + u * (l1 * cos_a) + pole * (l1 * sin_a)
        upper_dir = (elbow_pos - sh_pos).normalized()
        lower_dir = (sh_pos + u * d - elbow_pos).normalized()

        # Parallel transport across Shoulder -> UpperArm -> LowerArm -> Hand (ZERO candy-wrapper pinch!)
        self.aim_bone(f"{full}UpperArm", upper_dir, z_hint=None, twist_deg=0.0)
        self.aim_bone(f"{full}LowerArm", lower_dir, z_hint=None, twist_deg=sgn * forearm_twist_deg * 0.45)

        h_dir = hand_dir.normalized() if hand_dir.length > 1e-5 else lower_dir
        self.aim_bone(f"{full}Hand", h_dir, z_hint=None, twist_deg=sgn * forearm_twist_deg * 0.55)
        self.pose_fingers(full, finger_pose)

    def pose_standing_arm(self, sk: str):
        """Let the arm hang beside the body with a slight outward angle and soft elbow."""
        full = "Left" if sk == "L" else "Right"
        side = 1.0 if sk == "L" else -1.0
        clavicle = self.lm["arms"][sk]["shoulder"] - self.lm["arms"][sk]["clavicle"]
        clavicle.y += 0.08 * clavicle.length
        upper = Vector((side * 0.10, 0.015, -1.0))
        lower = Vector((side * 0.09, -0.065, -1.0))

        self.aim_bone(f"{full}Shoulder", clavicle)
        self.aim_bone(f"{full}UpperArm", upper)
        self.aim_bone(f"{full}LowerArm", lower)
        self.aim_bone(f"{full}Hand", lower)
        self.pose_fingers(full, "relaxed")

    def pose_fingers(self, full: str, finger_pose: str):
        # Articulated 5-finger curl around bone local +X (aligned into palm!)
        curls = {
            "relaxed": {"Thumb": (5, 7), "Index": (6, 8, 5), "Middle": (9, 12, 7), "Ring": (12, 16, 10), "Little": (15, 20, 12)},
            "open": {"Thumb": (-3, -2), "Index": (1, 1, 1), "Middle": (1, 1, 1), "Ring": (1, 1, 1), "Little": (1, 1, 1)},
            "point": {"Thumb": (32, 36), "Index": (0, 2, 2), "Middle": (62, 72, 48), "Ring": (66, 76, 52), "Little": (68, 78, 54)},
            "fist": {"Thumb": (36, 40), "Index": (66, 76, 52), "Middle": (70, 78, 55), "Ring": (72, 80, 56), "Little": (74, 82, 58)},
            "thumbs_up": {"Thumb": (-12, -6), "Index": (66, 76, 52), "Middle": (70, 78, 55), "Ring": (72, 80, 56), "Little": (74, 82, 58)},
            "grip": {"Thumb": (18, 22), "Index": (30, 38, 24), "Middle": (34, 42, 26), "Ring": (36, 44, 28), "Little": (38, 46, 30)},
        }.get(finger_pose, {})

        t_c = curls.get("Thumb", (10, 14))
        self.set_local_euler(f"{full}ThumbMetacarpal", t_c[0] * 0.45, 0.0, 0.0)
        self.set_local_euler(f"{full}ThumbProximal", t_c[0], 0.0, 0.0)
        self.set_local_euler(f"{full}ThumbDistal", t_c[1], 0.0, 0.0)
        for fname in ["Index", "Middle", "Ring", "Little"]:
            c1, c2, c3 = curls.get(fname, (14, 18, 12))
            self.set_local_euler(f"{full}{fname}Proximal", c1, 0.0, 0.0)
            self.set_local_euler(f"{full}{fname}Intermediate", c2, 0.0, 0.0)
            self.set_local_euler(f"{full}{fname}Distal", c3, 0.0, 0.0)

    def pose_leg_ik(
        self, sk: str, ankle_target: Vector, toe_pitch_deg: float = 0.0,
        knee_bend_out: float = 0.002, max_flexion_deg: float = 170.0,
    ):
        """Twist-free 2-bone leg IK so feet plant cleanly straight without cowboy bow."""
        full = "Left" if sk == "L" else "Right"
        sgn = 1.0 if sk == "L" else -1.0

        hip_pos = self.head_pos_world(f"{full}UpperLeg")
        l1 = self.bone_len[f"{full}UpperLeg"]
        l2 = self.bone_len[f"{full}LowerLeg"]

        vec = ankle_target - hip_pos
        minimum_reach = math.sqrt(l1 * l1 + l2 * l2 + 2.0 * l1 * l2 * math.cos(math.radians(max_flexion_deg)))
        d = max(abs(l1 - l2) + 0.015, minimum_reach, min(l1 + l2 - 0.001, vec.length))
        u = vec.normalized()
        cos_a = max(-0.999, min(0.999, (l1 * l1 + d * d - l2 * l2) / (2.0 * l1 * d)))
        sin_a = math.sqrt(max(0.0, 1.0 - cos_a * cos_a))

        pole = Vector((sgn * knee_bend_out, -1.0, 0.0))
        pole = pole - pole.dot(u) * u
        if pole.length < 1e-5:
            pole = Vector((0.0, -1.0, 0.0))
        pole.normalize()

        knee_pos = hip_pos + u * (l1 * cos_a) + pole * (l1 * sin_a)
        thigh_dir = (knee_pos - hip_pos).normalized()
        shin_dir = (hip_pos + u * d - knee_pos).normalized()

        self.aim_bone(f"{full}UpperLeg", thigh_dir, z_hint=None)
        self.aim_bone(f"{full}LowerLeg", shin_dir, z_hint=None)

        pitch = Matrix.Rotation(math.radians(toe_pitch_deg), 3, "X")
        for name in (f"{full}Foot", f"{full}Toes"):
            sole_basis = pitch @ self.rest_world[name].to_3x3()
            self.aim_bone(name, sole_basis.col[1], sole_basis.col[2])

    def insert_all_keys(self, frame: int):
        # Solve foot contact against weighted shoe vertices in the current pose.
        floor = min(
            sum(weight * (self.pose_mats[name] @ point).z for name, point, weight in vertex)
            for vertex in self.sole_points
        )
        self.pb["Hips"].location += self.rest_local["Hips"].to_3x3().inverted() @ Vector((0, 0, -floor))
        for bname in ALL_DEFORM_BONES:
            if bname in self.pb:
                p = self.pb[bname]
                quaternion = p.rotation_quaternion.copy()
                previous = self.previous_quaternions.get(bname)
                if previous is not None and previous.dot(quaternion) < 0:
                    quaternion.negate()
                    p.rotation_quaternion = quaternion
                self.previous_quaternions[bname] = quaternion
                p.keyframe_insert(data_path="rotation_quaternion", frame=frame)
                if bname == "Hips":
                    p.keyframe_insert(data_path="location", frame=frame)


def build_motions(arm_obj, mesh_obj, lm: dict, posture_pitch: float) -> list:
    """Keyframe the catalogue, including both paces with a laptop in hand."""
    H = lm["H"]
    solver = PoseSolver(arm_obj, mesh_obj, lm, posture_pitch)
    actions = []

    if not arm_obj.animation_data:
        arm_obj.animation_data_create()

    nose_y = lm["nose"].y
    chest_z = lm["chest"].z
    sh_z = lm["arms"]["L"]["shoulder"].z
    waist_z = lm["spine"].z
    ankle_z = lm["legs"]["L"]["ankle"].z
    chest_surface = sorted(
        v.co.y for v in mesh_obj.data.vertices
        if 0.66 * H <= v.co.z <= 0.76 * H and abs(v.co.x) < 0.09 * H
    )
    chest_front = chest_surface[len(chest_surface) // 8] if chest_surface else lm["chest"].y - 0.09 * H
    # Align standing ankles naturally straight right under hips (~0.064*H from center)
    ankle_lx = max(0.056 * H, abs(lm["legs"]["L"]["hip"].x) * 1.12)
    ankle_rx = -max(0.056 * H, abs(lm["legs"]["R"]["hip"].x) * 1.12)
    ankle_y = 0.5 * (lm["legs"]["L"]["hip"].y + lm["legs"]["R"]["hip"].y)
    # Keep each standing leg straight along its own hip->ankle length
    rest_leg_reach_l = (lm["legs"]["L"]["hip"] - lm["legs"]["L"]["knee"]).length + (lm["legs"]["L"]["knee"] - lm["legs"]["L"]["ankle"]).length
    rest_leg_reach_r = (lm["legs"]["R"]["hip"] - lm["legs"]["R"]["knee"]).length + (lm["legs"]["R"]["knee"] - lm["legs"]["R"]["ankle"]).length
    dlx = ankle_lx - lm["legs"]["L"]["hip"].x
    dly = ankle_y - lm["legs"]["L"]["hip"].y
    drx = ankle_rx - lm["legs"]["R"]["hip"].x
    dry = ankle_y - lm["legs"]["R"]["hip"].y
    standing_ankle_lz = lm["legs"]["L"]["hip"].z - math.sqrt(max(0.05, (rest_leg_reach_l - 0.001) ** 2 - dlx * dlx - dly * dly))
    standing_ankle_rz = lm["legs"]["R"]["hip"].z - math.sqrt(max(0.05, (rest_leg_reach_r - 0.001) ** 2 - drx * drx - dry * dry))
    hip_x_l = max(0.115 * H, abs(lm["legs"]["L"]["hip"].x) * 1.65)
    hip_x_r = max(0.115 * H, abs(lm["legs"]["R"]["hip"].x) * 1.65)

    def new_act(name: str, frame_count: int):
        act = bpy.data.actions.new(name=name)
        arm_obj.animation_data.action = act
        solver.previous_quaternions.clear()
        return act, frame_count

    def standing_pose(ph=0.0):
        solver.reset()
        solver.pose_spine_chain(
            hips_shift=Vector((0.002 * H * math.sin(ph), 0.0, 0.001 * H * math.sin(ph * 2.0))),
            spine_pitch=-0.8 + 0.25 * math.sin(ph),
            chest_pitch=-2.5 - 0.25 * math.sin(ph),
            head_yaw=2.5 * math.sin(ph),
            head_pitch=0.5 * math.cos(ph),
        )
        solver.pose_standing_arm("L")
        solver.pose_standing_arm("R")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))

    standing_pose()
    resting_wrists = (solver.head_pos_world("LeftHand"), solver.head_pos_world("RightHand"))

    def relaxed_arm_targets():
        return resting_wrists

    def key_gesture(frame, final_frame):
        if frame in (0, final_frame):
            standing_pose()
        solver.insert_all_keys(frame)

    def pose_laptop_grip(height_offset=0.0):
        for side, sign in [("L", 1), ("R", -1)]:
            wrist = Vector((sign * 0.094 * H, chest_front - 0.109 * H, waist_z + 0.046 * H + height_offset))
            solver.pose_arm_ik(
                side, wrist, Vector((sign * 0.4, 0.78, -0.49)),
                Vector((-sign * 0.18, -1.0, 0.06)), 0.0, -25.0, "grip",
            )

    # 1. Idle_Stand (loop 0..72 = 3s)
    act, end_f = new_act("Idle_Stand", 72)
    for f in [0, 18, 36, 54, 72]:
        standing_pose(2.0 * math.pi * f / end_f)
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 2. Idle_Sit (loop 0..72 = 3s, 0.46m chair surface)
    act, end_f = new_act("Idle_Sit", 72)
    shin_len = solver.bone_len["LeftLowerLeg"]
    thigh_len = solver.bone_len["LeftUpperLeg"]
    seat_pelvis_z = ankle_z + shin_len + 0.018 * H
    drop_z = seat_pelvis_z - lm["legs"]["L"]["hip"].z
    shift_back_y = 0.14 * H
    for f in [0, 24, 48, 72]:
        ph = 2.0 * math.pi * (f / 72.0)
        solver.reset()
        solver.pose_spine_chain(
            hips_shift=Vector((0.0, shift_back_y, drop_z)),
            spine_pitch=0.5 + 0.65 * math.sin(ph),
            chest_pitch=-1.5,
            head_yaw=2.0 * math.sin(ph),
            head_pitch=0.75,
        )
        sit_ankle_y = shift_back_y - thigh_len * 0.94
        solver.pose_leg_ik("L", Vector((ankle_lx, sit_ankle_y, ankle_z)), knee_bend_out=0.04)
        solver.pose_leg_ik("R", Vector((ankle_rx, sit_ankle_y, ankle_z)), knee_bend_out=0.04)
        lw = Vector((+0.12 * H, sit_ankle_y + 0.07 * H, seat_pelvis_z + 0.038 * H))
        rw = Vector((-0.12 * H, sit_ankle_y + 0.07 * H, seat_pelvis_z + 0.038 * H))
        solver.pose_arm_ik("L", lw, Vector((0.35, 0.75, -0.25)), Vector((-0.18, -0.92, -0.25)), 0.0, -25.0, "relaxed")
        solver.pose_arm_ik("R", rw, Vector((-0.35, 0.75, -0.25)), Vector((0.18, -0.92, -0.25)), 0.0, -25.0, "relaxed")
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # Walk on alternating planted feet, with the pelvis carried by the stance leg.
    for act_name, total_f, stride, arm_swing, lean, support, carrying in [
        ("Walk", 24, 0.235 * H, 0.057 * H, 1.0, 0.64, False),
        ("Walk_Fast", 18, 0.288 * H, 0.083 * H, 2.3, 0.60, False),
        ("Walk_Carry_Laptop", 24, 0.235 * H, 0.0, 1.0, 0.64, True),
        ("Walk_Fast_Carry_Laptop", 18, 0.288 * H, 0.0, 2.3, 0.60, True),
    ]:
        act, end_f = new_act(act_name, total_f)
        def foot(y, z, phase):
            phase %= 1.0
            if phase < support:
                return y + stride * (phase / support - 0.5), z, 0.0, 17.0
            swing = (phase - support) / (1.0 - support)
            eased = swing * swing * (3.0 - 2.0 * swing)
            lift = math.sin(math.pi * swing) ** 2
            return y + stride * (0.5 - eased), z + 0.026 * H * lift, -6.0 * lift, 17.0 + 12.0 * lift

        for f in range(total_f + 1):
            ph = 2.0 * math.pi * f / total_f
            s = math.sin(ph)
            ly, lz, lp, lflex = foot(ankle_y, standing_ankle_lz, f / total_f)
            ry, rz, rp, rflex = foot(ankle_y, standing_ankle_rz, f / total_f + 0.5)
            ceiling_l = lz - lm["legs"]["L"]["hip"].z + math.sqrt(
                (rest_leg_reach_l - 0.003) ** 2 - dlx**2 - (ly - lm["legs"]["L"]["hip"].y) ** 2
            )
            ceiling_r = rz - lm["legs"]["R"]["hip"].z + math.sqrt(
                (rest_leg_reach_r - 0.003) ** 2 - drx**2 - (ry - lm["legs"]["R"]["hip"].y) ** 2
            )
            bob = min(ceiling_l, ceiling_r) - 0.002 * H * math.cos(ph) ** 2
            solver.reset()
            solver.pose_spine_chain(
                hips_shift=Vector((0.005 * H * s, 0.0, bob)),
                spine_pitch=lean,
                chest_pitch=-1.6,
                spine_yaw=(-1.5 if carrying else -3.2) * s,
                chest_yaw=(1.7 if carrying else 4.0) * s,
                head_yaw=-1.5 * s,
            )
            solver.pose_leg_ik("L", Vector((ankle_lx, ly, lz)), toe_pitch_deg=lp, max_flexion_deg=lflex)
            solver.pose_leg_ik("R", Vector((ankle_rx, ry, rz)), toe_pitch_deg=rp, max_flexion_deg=rflex)

            if carrying:
                pose_laptop_grip()
            else:
                lw = resting_wrists[0] + Vector((0, arm_swing * s, 0.010 * H * abs(s)))
                rw = resting_wrists[1] + Vector((0, -arm_swing * s, 0.010 * H * abs(s)))
                solver.pose_arm_ik("L", lw, Vector((0.24, 0.85, -0.25)), Vector((0.05, -0.16 + s * 0.24, -1.0)))
                solver.pose_arm_ik("R", rw, Vector((-0.24, 0.85, -0.25)), Vector((-0.05, -0.16 - s * 0.24, -1.0)))
            solver.insert_all_keys(f)
        actions.append((act, 0, end_f))

    # 5. Point_Both_Hands ("呐，这是什么？") 0..38
    act, end_f = new_act("Point_Both_Hands", 38)
    for f, k in [(0, 0.0), (10, 1.0), (26, 0.95), (38, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(spine_pitch=2.5 * k, chest_yaw=-4.0 * k, head_yaw=-7.0 * k)
        lw0, rw0 = relaxed_arm_targets()
        lw1 = Vector((+0.065 * H, chest_front - 0.13 * H, chest_z - 0.015 * H))
        rw1 = Vector((-0.115 * H, chest_front - 0.15 * H, chest_z + 0.01 * H))
        direction = Vector((-0.30, -1.0, 0.10))
        solver.pose_arm_ik("L", lw0.lerp(lw1, k), Vector((0.40, 0.30, -0.75)), direction, 3.0 * k, 12.0 * k, "open" if k > 0.3 else "relaxed")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.40, 0.30, -0.75)), direction, 3.0 * k, 12.0 * k, "point" if k > 0.4 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        key_gesture(f, end_f)
    actions.append((act, 0, end_f))

    # 6. Point_Right 0..34
    act, end_f = new_act("Point_Right", 34)
    for f, k in [(0, 0.0), (9, 1.0), (24, 0.96), (34, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(chest_yaw=-7.0 * k, head_yaw=-10.0 * k)
        lw0, rw0 = relaxed_arm_targets()
        rw1 = Vector((-0.29 * H, chest_front - 0.11 * H, sh_z - 0.045 * H))
        solver.pose_standing_arm("L")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.35, 0.30, -0.80)), Vector((-0.90, -0.62, 0.10)), 4.0 * k, 12.0 * k, "point" if k > 0.35 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        key_gesture(f, end_f)
    actions.append((act, 0, end_f))

    # 7. Fix_Clothes (arranging collar / tie / apron) 0..44
    act, end_f = new_act("Fix_Clothes", 44)
    lw0, rw0 = relaxed_arm_targets()
    keys_fc = [(0, 0.0, 0.0), (10, 1.0, 0.0), (18, 1.0, 1.0), (25, 1.0, 0.15), (33, 1.0, 0.95), (44, 0.0, 0.0)]
    for f, k, tug in keys_fc:
        solver.reset()
        solver.pose_spine_chain(head_pitch=8.0 * k)
        for side, sign, rest in (("L", 1, lw0), ("R", -1, rw0)):
            target = Vector((sign * 0.078 * H, chest_front - 0.025 * H, sh_z - (0.040 + 0.012 * tug) * H))
            solver.pose_arm_ik(side, rest.lerp(target, k), Vector((sign * 0.14, -0.14, -1.0)),
                               Vector((-sign * 0.24, 0.32, 0.78)), 0.0, 2.0 * k, "grip" if k > 0.3 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        key_gesture(f, end_f)
    actions.append((act, 0, end_f))

    # 8. Scratch_Head 0..44
    act, end_f = new_act("Scratch_Head", 44)
    lw0, rw0 = relaxed_arm_targets()
    for f, k, rub in [(0, 0.0, 0.0), (4, 0.19, 0.0), (8, 0.52, 0.0), (12, 0.81, -0.5), (15, 1.0, -1.0), (21, 1.0, 1.0), (27, 1.0, -1.0), (32, 1.0, 0.6), (36, 0.81, 0.2), (39, 0.52, 0.0), (42, 0.19, 0.0), (44, 0.0, 0.0)]:
        standing_pose()
        temple = solver.posed_point("Head", Vector((-0.050 * H, nose_y + 0.063 * H, lm["eye_z"] + (0.014 + rub * 0.005) * H)))
        direction = Vector((0.92, 0.29, -0.18)).normalized()
        reach = (solver.rest_world["RightIndexDistal"].translation - solver.rest_world["RightHand"].translation).length + solver.bone_len["RightIndexDistal"]
        wrist = temple - direction * reach
        lift = math.sin(k * math.pi)
        path = rw0.lerp(wrist, k) + Vector((-0.036, -0.080, 0.045)) * (lift * H)
        # Rotate the fingers through the forward direction as the elbow folds.
        hand_direction = Vector((0, 0, -1)).lerp(direction, k) + Vector((0, -0.93, 0)) * lift
        solver.pose_arm_ik("R", path, Vector((-0.85, -0.20, -0.40)), hand_direction, 4.0 * k, 3.0 * k, "relaxed")
        if k == 1.0:
            for finger, height_offset in (("Index", 0.005), ("Middle", 0.0), ("Ring", -0.005), ("Little", -0.010)):
                contact = temple + Vector((0.0, 0.0, height_offset * H))
                for joint in ("Proximal", "Intermediate", "Distal"):
                    bone = f"Right{finger}{joint}"
                    solver.aim_bone(bone, contact - solver.head_pos_world(bone))
        key_gesture(f, end_f)
    actions.append((act, 0, end_f))

    # 10. Hands_On_Hips 0..48
    act, end_f = new_act("Hands_On_Hips", 48)
    lw0, rw0 = relaxed_arm_targets()
    for f, k in [(0, 0.0), (12, 1.0), (36, 1.0), (48, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(spine_pitch=1.0 * k, chest_pitch=-1.8 * k)
        lw1 = Vector((hip_x_l + 0.009 * H, -0.030 * H, waist_z + 0.008 * H))
        rw1 = Vector((-hip_x_r - 0.009 * H, -0.030 * H, waist_z + 0.008 * H))
        solver.pose_arm_ik("L", lw0.lerp(lw1, k), Vector((0.75, 0.15, -0.44)), Vector((-0.76, -0.18, -0.48)), 1.5 * k)
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.75, 0.15, -0.44)), Vector((0.76, -0.18, -0.48)), 1.5 * k)
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        key_gesture(f, end_f)
    actions.append((act, 0, end_f))

    # 11. Talk_Gesture & 12. Talk_Excited
    for tname, amp, open_width, z_boost in [
        ("Talk_Gesture", 0.026 * H, 0.145 * H, 0.012 * H),
        ("Talk_Excited", 0.063 * H, 0.205 * H, 0.076 * H),
    ]:
        act, end_f = new_act(tname, 48)
        for idx in range(5):
            f = idx * 12
            ph = 2.0 * math.pi * (idx / 4.0)
            s = math.sin(ph)
            c = math.cos(ph)
            solver.reset()
            solver.pose_spine_chain(spine_pitch=1.2, chest_yaw=3.0 * s, head_yaw=-2.8 * s, head_pitch=2.0 * c)
            lw = Vector((+open_width + 0.018 * H * c, chest_front - 0.105 * H - amp * 0.5 * s, waist_z + 0.055 * H + z_boost + amp * s))
            rw = Vector((-open_width - 0.018 * H * s, chest_front - 0.105 * H + amp * 0.5 * s, waist_z + 0.055 * H + z_boost - amp * s))
            solver.pose_arm_ik("L", lw, Vector((0.55, 0.45, -0.5)), Vector((0.1, -0.85, 0.45)), 4.0, 28.0, "open")
            solver.pose_arm_ik("R", rw, Vector((-0.55, 0.45, -0.5)), Vector((-0.1, -0.85, 0.45)), 4.0, 28.0, "open")
            solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
            solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
            key_gesture(f, end_f)
        actions.append((act, 0, end_f))

    # 13. Nod_Agree 0..28
    act, end_f = new_act("Nod_Agree", 28)
    for f, p in [(0, 0.0), (6, 11.5), (12, 1.5), (19, 9.0), (28, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(head_pitch=p, spine_pitch=-0.8, chest_pitch=-2.5)
        solver.pose_standing_arm("L")
        solver.pose_standing_arm("R")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        key_gesture(f, end_f)
    actions.append((act, 0, end_f))

    # 14. Shake_Head_No 0..32
    act, end_f = new_act("Shake_Head_No", 32)
    for f, y in [(0, 0.0), (7, -15.0), (15, 15.0), (23, -10.0), (32, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(head_yaw=y, spine_pitch=-0.8, chest_pitch=-2.5)
        solver.pose_standing_arm("L")
        solver.pose_standing_arm("R")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        key_gesture(f, end_f)
    actions.append((act, 0, end_f))

    # 15. Wave_Greeting 0..38
    act, end_f = new_act("Wave_Greeting", 38)
    lw0, rw0 = relaxed_arm_targets()
    for f, k, wv in [(0, 0.0, 0.0), (5, 0.42, 0.0), (11, 1.0, -1.0), (16, 1.0, 1.0), (22, 1.0, -1.0), (27, 1.0, 0.8), (33, 0.46, 0.0), (38, 0.0, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(head_roll=-5.0 * k, head_yaw=-6.0 * k, spine_pitch=2.0 * k)
        rw1 = Vector(((-0.173 + wv * 0.017) * H, chest_front - 0.068 * H, sh_z + 0.064 * H))
        solver.pose_standing_arm("L")
        fingers = Vector((wv * 0.33, -0.04, 1.0))
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.44, -0.15, -0.96)), fingers, 1.0 * k, 0.0, "open")
        if k == 1.0:
            # Map the anatomical palm plane onto the forward-facing wave plane.
            hand = solver.rest_world["RightHand"].to_3x3()
            along = hand.col[1].normalized()
            across = solver.rest_world["RightIndexProximal"].translation - solver.rest_world["RightLittleProximal"].translation
            normal = along.cross(across).normalized()
            if normal.x < 0:
                normal.negate()
            rotation = _ortho_basis(fingers, Vector((0, -1, 0))) @ _ortho_basis(along, normal).transposed() @ hand
            solver.aim_bone("RightHand", rotation.col[1], rotation.col[2])
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        key_gesture(f, end_f)
    actions.append((act, 0, end_f))

    # 16. Facepalm_Sigh 0..44
    act, end_f = new_act("Facepalm_Sigh", 44)
    lw0, rw0 = relaxed_arm_targets()
    for f, k in [(0, 0.0), (12, 1.0), (30, 1.0), (44, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(spine_pitch=3.8 * k, chest_pitch=2.0 * k, head_pitch=10.0 * k)
        rw1 = solver.posed_point("Head", Vector((-0.019 * H, nose_y - 0.042 * H, lm["eye_z"] + 0.051 * H)))
        solver.pose_standing_arm("L")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.55, -0.25, -0.45)), Vector((0.60, 0.18, -0.70)), 4.0 * k, 0.0, "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        key_gesture(f, end_f)
    actions.append((act, 0, end_f))

    # 17. Thumbs_Up_Praise 0..36
    act, end_f = new_act("Thumbs_Up_Praise", 36)
    lw0, rw0 = relaxed_arm_targets()
    for f, k in [(0, 0.0), (10, 1.0), (26, 1.0), (36, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(chest_pitch=-2.0 * k, head_pitch=3.5 * k)
        rw1 = Vector((-0.117 * H, chest_front - 0.124 * H, chest_z + 0.062 * H))
        solver.pose_standing_arm("L")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.45, 0.36, -0.63)), Vector((-0.04, -0.77, 0.36)), 2.5 * k, -11.0 * k, "thumbs_up" if k > 0.35 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        key_gesture(f, end_f)
    actions.append((act, 0, end_f))

    # 18. Look_Watch_Impatient 0..40
    act, end_f = new_act("Look_Watch_Impatient", 40)
    lw0, rw0 = relaxed_arm_targets()
    for f, k in [(0, 0.0), (11, 1.0), (28, 1.0), (40, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(head_pitch=15.0 * k, head_yaw=5.0 * k, spine_pitch=1.3 * k)
        lw1 = Vector((+0.048 * H, chest_front - 0.093 * H, chest_z + 0.063 * H))
        solver.pose_arm_ik("L", lw0.lerp(lw1, k), Vector((0.55, 0.25, -0.60)), Vector((-0.90, -0.35, 0.25)), 3.0 * k, -18.0 * k, "relaxed")
        solver.pose_standing_arm("R")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        key_gesture(f, end_f)
    actions.append((act, 0, end_f))

    # 19. Carry_Laptop (loop 0..48)
    act, end_f = new_act("Carry_Laptop", 48)
    for f in [0, 16, 32, 48]:
        ph = 2.0 * math.pi * (f / 48.0)
        bob = 0.002 * H * math.sin(ph)
        solver.reset()
        solver.pose_spine_chain(spine_pitch=-0.6, chest_pitch=-1.8, head_pitch=3.0)
        pose_laptop_grip(bob)
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 20. Plug_HDMI 0..48
    act, end_f = new_act("Plug_HDMI", 48)
    lw0, rw0 = relaxed_arm_targets()
    for f, k, push in [(0, 0.0, 0.0), (14, 1.0, 0.0), (24, 1.0, 1.0), (34, 1.0, 0.6), (48, 0.0, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(spine_pitch=11.0 * k, chest_pitch=1.5 * k, head_pitch=6.5 * k)
        lw1 = Vector((+0.10 * H, chest_front - 0.098 * H, waist_z + 0.017 * H))
        rw1 = Vector((-0.061 * H, chest_front - 0.165 * H - push * 0.028 * H, waist_z + 0.025 * H))
        solver.pose_arm_ik("L", lw0.lerp(lw1, k), Vector((0.40, 0.45, -0.50)), Vector((0.0, -1.0, -0.1)), 3.0 * k, 20.0 * k, "grip" if k > 0.3 else "relaxed")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.40, 0.35, -0.60)), Vector((-0.1, -1.0, 0.0)), 4.0 * k, 15.0 * k, "grip" if k > 0.3 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        key_gesture(f, end_f)
    actions.append((act, 0, end_f))

    return actions
