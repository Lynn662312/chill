import math
import bpy
from mathutils import Vector, Matrix, Quaternion
from char_anatomy import ALL_DEFORM_BONES

FPS = 24

# Exact 20 distinct anatomical motions
MOTION_NAMES = [
    "Idle_Stand",
    "Idle_Sit",
    "Walk",
    "Walk_Fast",
    "Point_Both_Hands",
    "Point_Right",
    "Fix_Clothes",
    "Scratch_Head",
    "Cross_Arms",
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

    def __init__(self, arm_obj, lm: dict):
        self.arm = arm_obj
        self.lm = lm
        self.H = lm["H"]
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
        hips_fwd = Vector((math.sin(math.radians(spine_yaw * 0.25)), -math.cos(math.radians(spine_yaw * 0.25)), 0.0))
        self.set_root_world(hips_shift, Vector((math.sin(math.radians(spine_roll * 0.3)), 0.0, 1.0)), hips_fwd)

        def rot_vec(v: Vector, pitch_d: float, yaw_d: float, roll_d: float) -> Vector:
            # pitch>0 tilts toward -Y (forward); yaw>0 turns toward +X (left); roll>0 tilts toward -X (right)
            m = (
                Matrix.Rotation(math.radians(yaw_d), 3, "Z")
                @ Matrix.Rotation(math.radians(pitch_d), 3, "X")
                @ Matrix.Rotation(math.radians(-roll_d), 3, "Y")
            )
            # Wait: Blender rotation around +X of (0,0,1): +X rot moves +Z -> -Y when angle > 0! Let's check: R_x(+a)*(0,0,1) = (0, -sin(a), cos(a)) -> YES moves toward -Y (forward)!
            return (m @ v).normalized()

        def aim_seg(bname, pitch_d, yaw_d, roll_d):
            up = rot_vec(Vector((0, 0, 1)), pitch_d, yaw_d, roll_d)
            fwd = rot_vec(Vector((0, -1, 0)), pitch_d, yaw_d, roll_d)
            self.aim_bone(bname, up, fwd)

        aim_seg("Spine", spine_pitch * 0.45, spine_yaw * 0.35, spine_roll * 0.4)
        aim_seg("Chest", spine_pitch * 0.75 + chest_pitch * 0.5, spine_yaw * 0.65 + chest_yaw * 0.4, spine_roll * 0.7 + chest_roll * 0.5)
        aim_seg("UpperChest", spine_pitch + chest_pitch, spine_yaw * 0.8 + chest_yaw * 0.75, spine_roll + chest_roll)
        aim_seg("Neck", (spine_pitch + chest_pitch) * 0.6 + head_pitch * 0.4, head_yaw * 0.45 + chest_yaw * 0.4, head_roll * 0.35)
        aim_seg("Head", head_pitch + chest_pitch * 0.3, head_yaw + chest_yaw * 0.3, head_roll)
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
        lower_dir = (wrist_target_world - elbow_pos).normalized()

        # Parallel transport across Shoulder -> UpperArm -> LowerArm -> Hand (ZERO candy-wrapper pinch!)
        self.aim_bone(f"{full}UpperArm", upper_dir, z_hint=None, twist_deg=0.0)
        self.aim_bone(f"{full}LowerArm", lower_dir, z_hint=None, twist_deg=sgn * forearm_twist_deg * 0.45)

        h_dir = hand_dir.normalized() if hand_dir.length > 1e-5 else lower_dir
        self.aim_bone(f"{full}Hand", h_dir, z_hint=None, twist_deg=sgn * forearm_twist_deg * 0.55)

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

    def pose_leg_ik(self, sk: str, ankle_target: Vector, thigh_pitch_hint: float = None, toe_pitch_deg: float = 0.0, knee_bend_out: float = 0.002):
        """Twist-free 2-bone leg IK so feet plant cleanly straight without cowboy bow."""
        full = "Left" if sk == "L" else "Right"
        sgn = 1.0 if sk == "L" else -1.0

        hip_pos = self.head_pos_world(f"{full}UpperLeg")
        l1 = self.bone_len[f"{full}UpperLeg"]
        l2 = self.bone_len[f"{full}LowerLeg"]

        vec = ankle_target - hip_pos
        d = max(abs(l1 - l2) + 0.015, min(l1 + l2 - 0.001, vec.length))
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
        shin_dir = (ankle_target - knee_pos).normalized()

        self.aim_bone(f"{full}UpperLeg", thigh_dir, z_hint=None)
        self.aim_bone(f"{full}LowerLeg", shin_dir, z_hint=None)

        pr = math.radians(toe_pitch_deg)
        foot_dir = Vector((sgn * 0.03, -math.cos(pr), -math.sin(pr) - 0.14)).normalized()
        self.aim_bone(f"{full}Foot", foot_dir, z_hint=None)
        self.aim_bone(f"{full}Toes", Vector((sgn * 0.03, -1.0, 0.0)).normalized(), z_hint=None)

    def insert_all_keys(self, frame: int):
        for bname in ALL_DEFORM_BONES:
            if bname in self.pb:
                p = self.pb[bname]
                p.keyframe_insert(data_path="rotation_quaternion", frame=frame)
                if bname == "Hips":
                    p.keyframe_insert(data_path="location", frame=frame)


def build_all_20_motions(arm_obj, lm: dict) -> list:
    """Create and keyframe all 20 distinct anatomical animations cleanly."""
    H = lm["H"]
    solver = PoseSolver(arm_obj, lm)
    actions = []

    if not arm_obj.animation_data:
        arm_obj.animation_data_create()

    nose_y = lm["nose"].y
    chest_z = lm["chest"].z
    sh_z = lm["arms"]["L"]["shoulder"].z
    waist_z = lm["spine"].z
    ankle_z = lm["legs"]["L"]["ankle"].z
    # Align standing ankles naturally straight right under hips (~0.064*H from center)
    ankle_lx = max(0.056 * H, abs(lm["legs"]["L"]["hip"].x) * 1.12)
    ankle_rx = -max(0.056 * H, abs(lm["legs"]["R"]["hip"].x) * 1.12)
    ankle_y = 0.5 * (lm["legs"]["L"]["hip"].y + lm["legs"]["L"]["ankle"].y)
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
        return act, frame_count

    def relaxed_arm_targets(t_sway=0.0, arm_lift_fwd=0.0):
        lw = Vector((+hip_x_l + 0.062 * H, -0.025 * H - arm_lift_fwd, 0.460 * H + 0.010 * H * math.sin(t_sway)))
        rw = Vector((-hip_x_r - 0.062 * H, -0.025 * H + arm_lift_fwd, 0.460 * H - 0.010 * H * math.sin(t_sway)))
        return lw, rw

    # 1. Idle_Stand (loop 0..72 = 3s)
    act, end_f = new_act("Idle_Stand", 72)
    for idx, f in enumerate([0, 18, 36, 54, 72]):
        ph = 2.0 * math.pi * (f / 72.0)
        solver.reset()
        solver.pose_spine_chain(
            hips_shift=Vector((0.004 * H * math.sin(ph), 0.0, 0.002 * H * math.sin(ph * 2.0))),
            spine_pitch=1.2 + 0.6 * math.sin(ph),
            chest_pitch=-0.6 * math.sin(ph),
            head_yaw=3.5 * math.sin(ph),
            head_pitch=1.0 * math.cos(ph),
        )
        lw, rw = relaxed_arm_targets(ph, 0.008 * H * math.sin(ph))
        solver.pose_arm_ik("L", lw, Vector((0.30, 0.85, -0.25)), Vector((0.06, -0.22, -1.0)), 0.0, 0.0, "relaxed")
        solver.pose_arm_ik("R", rw, Vector((-0.30, 0.85, -0.25)), Vector((-0.06, -0.22, -1.0)), 0.0, 0.0, "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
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
            spine_pitch=4.0 + 1.0 * math.sin(ph),
            chest_pitch=-2.0,
            head_yaw=3.0 * math.sin(ph),
            head_pitch=3.0,
        )
        sit_ankle_y = shift_back_y - thigh_len * 0.94
        solver.pose_leg_ik("L", Vector((ankle_lx, sit_ankle_y, ankle_z)), knee_bend_out=0.04)
        solver.pose_leg_ik("R", Vector((ankle_rx, sit_ankle_y, ankle_z)), knee_bend_out=0.04)
        lw = Vector((+0.135 * H, sit_ankle_y + 0.09 * H, seat_pelvis_z + 0.065 * H))
        rw = Vector((-0.135 * H, sit_ankle_y + 0.09 * H, seat_pelvis_z + 0.065 * H))
        solver.pose_arm_ik("L", lw, Vector((0.35, 0.75, -0.25)), Vector((-0.18, -0.92, -0.25)), 0.0, -25.0, "relaxed")
        solver.pose_arm_ik("R", rw, Vector((-0.35, 0.75, -0.25)), Vector((0.18, -0.92, -0.25)), 0.0, -25.0, "relaxed")
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 3. Walk & 4. Walk_Fast
    for act_name, total_f, stride_len, arm_swing, elbow_bend, lean in [
        ("Walk", 24, 0.155 * H, 0.115 * H, 18.0, 4.0),
        ("Walk_Fast", 18, 0.205 * H, 0.165 * H, 42.0, 7.5),
    ]:
        act, end_f = new_act(act_name, total_f)
        steps = 8
        for k in range(steps + 1):
            f = int(round(k * total_f / steps))
            ph = 2.0 * math.pi * (k / steps)
            s = math.sin(ph)
            c = math.cos(ph)
            bob = -0.015 * H + 0.012 * H * abs(c)
            solver.reset()
            solver.pose_spine_chain(
                hips_shift=Vector((0.010 * H * s, 0.0, bob)),
                spine_pitch=lean,
                spine_yaw=-5.0 * s,
                chest_yaw=8.0 * s,
                head_yaw=-2.5 * s,
            )
            ly = ankle_y - stride_len * s
            ry = ankle_y + stride_len * s
            lz = ankle_z + max(0.0, -c) * 0.052 * H
            rz = ankle_z + max(0.0, +c) * 0.052 * H
            solver.pose_leg_ik("L", Vector((ankle_lx, ly, lz)), toe_pitch_deg=12.0 * s)
            solver.pose_leg_ik("R", Vector((ankle_rx, ry, rz)), toe_pitch_deg=-12.0 * s)

            lw = Vector((+hip_x_l + 0.060 * H, -0.025 * H + arm_swing * s, 0.48 * H + 0.03 * H * (elbow_bend / 45.0) + max(0.0, -s) * 0.038 * H))
            rw = Vector((-hip_x_r - 0.060 * H, -0.025 * H - arm_swing * s, 0.48 * H + 0.03 * H * (elbow_bend / 45.0) + max(0.0, +s) * 0.038 * H))
            solver.pose_arm_ik("L", lw, Vector((0.35, 0.85, -0.25)), Vector((0.05, -0.35 + s * 0.32, -0.9)), 0.0, 0.0, "relaxed")
            solver.pose_arm_ik("R", rw, Vector((-0.35, 0.85, -0.25)), Vector((-0.05, -0.35 - s * 0.32, -0.9)), 0.0, 0.0, "relaxed")
            solver.insert_all_keys(f)
        actions.append((act, 0, end_f))

    # 5. Point_Both_Hands ("呐，这是什么？") 0..38
    act, end_f = new_act("Point_Both_Hands", 38)
    for f, k in [(0, 0.0), (10, 1.0), (26, 0.95), (38, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(spine_pitch=5.5 * k, chest_yaw=-6.0 * k, head_yaw=-8.0 * k, head_pitch=-3.0 * k)
        lw0, rw0 = relaxed_arm_targets()
        lw1 = Vector((+0.11 * H, -0.31 * H, chest_z + 0.03 * H))
        rw1 = Vector((-0.07 * H, -0.33 * H, chest_z + 0.01 * H))
        solver.pose_arm_ik("L", lw0.lerp(lw1, k), Vector((0.40, 0.30, -0.75)), Vector((-0.15, -1.0, 0.15)), 5.0 * k, 15.0 * k, "open" if k > 0.3 else "relaxed")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.40, 0.30, -0.75)), Vector((0.20, -1.0, 0.18)), 5.0 * k, 15.0 * k, "point" if k > 0.4 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 6. Point_Right 0..34
    act, end_f = new_act("Point_Right", 34)
    for f, k in [(0, 0.0), (9, 1.0), (24, 0.96), (34, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(chest_yaw=-7.0 * k, head_yaw=-10.0 * k)
        lw0, rw0 = relaxed_arm_targets()
        rw1 = Vector((-0.14 * H, -0.35 * H, sh_z - 0.03 * H))
        solver.pose_arm_ik("L", lw0, Vector((0.30, 0.85, -0.25)), Vector((0.06, -0.22, -1.0)), 0.0, 0.0, "relaxed")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.35, 0.30, -0.80)), Vector((-0.15, -1.0, 0.10)), 7.0 * k, 20.0 * k, "point" if k > 0.35 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 7. Fix_Clothes (arranging collar / tie / apron) 0..44
    act, end_f = new_act("Fix_Clothes", 44)
    lw0, rw0 = relaxed_arm_targets()
    keys_fc = [(0, 0.0, 0.0), (10, 1.0, 0.0), (18, 1.0, 1.0), (25, 1.0, 0.15), (33, 1.0, 0.95), (44, 0.0, 0.0)]
    for f, k, tug in keys_fc:
        solver.reset()
        solver.pose_spine_chain(head_pitch=14.0 * k)
        z_tug = (sh_z - 0.065 * H) - tug * 0.075 * H
        lw1 = Vector((+0.075 * H, -0.175 * H, z_tug))
        rw1 = Vector((-0.075 * H, -0.175 * H, z_tug))
        solver.pose_arm_ik("L", lw0.lerp(lw1, k), Vector((0.80, 0.10, -0.60)), Vector((-0.6, 0.55, -0.35)), 4.0 * k, 20.0 * k, "grip" if k > 0.3 else "relaxed")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.80, 0.10, -0.60)), Vector((0.6, 0.55, -0.35)), 4.0 * k, 20.0 * k, "grip" if k > 0.3 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 8. Scratch_Head 0..44
    act, end_f = new_act("Scratch_Head", 44)
    lw0, rw0 = relaxed_arm_targets()
    for f, k, rub in [(0, 0.0, 0.0), (11, 1.0, -1.0), (19, 1.0, 1.0), (27, 1.0, -1.0), (34, 1.0, 0.6), (44, 0.0, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(head_roll=10.0 * k, head_yaw=7.0 * k, head_pitch=4.0 * k)
        rw1 = Vector((-0.095 * H, -0.025 * H + rub * 0.012 * H, lm["head"].z + 0.08 * H + rub * 0.010 * H))
        solver.pose_arm_ik("L", lw0, Vector((0.30, 0.85, -0.25)), Vector((0.06, -0.22, -1.0)), 0.0, 0.0, "relaxed")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.90, -0.15, -0.15)), Vector((0.60, 0.25, 0.70)), 10.0 * k, 15.0 * k, "grip" if k > 0.35 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 9. Cross_Arms 0..52 (elbows comfortably lower, tucked cleanly over upper ribs)
    act, end_f = new_act("Cross_Arms", 52)
    lw0, rw0 = relaxed_arm_targets()
    for f, k in [(0, 0.0), (14, 1.0), (38, 1.0), (52, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(spine_pitch=-2.5 * k, chest_pitch=-1.5 * k, head_pitch=-3.0 * k)
        lw1 = Vector((-0.095 * H, -0.205 * H, waist_z + 0.095 * H))
        rw1 = Vector((+0.095 * H, -0.185 * H, waist_z + 0.075 * H))
        solver.pose_arm_ik("L", lw0.lerp(lw1, k), Vector((0.75, 0.15, -0.65)), Vector((-0.98, 0.10, 0.10)), 1.0 * k, -10.0 * k, "relaxed")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.75, 0.15, -0.65)), Vector((0.98, 0.10, -0.10)), 1.0 * k, -10.0 * k, "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 10. Hands_On_Hips 0..48
    act, end_f = new_act("Hands_On_Hips", 48)
    lw0, rw0 = relaxed_arm_targets()
    for f, k in [(0, 0.0), (12, 1.0), (36, 1.0), (48, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(spine_pitch=4.5 * k, head_pitch=-2.0 * k)
        lw1 = Vector((+0.145 * H, -0.040 * H, waist_z + 0.02 * H))
        rw1 = Vector((-0.145 * H, -0.040 * H, waist_z + 0.02 * H))
        solver.pose_arm_ik("L", lw0.lerp(lw1, k), Vector((1.0, 0.35, 0.0)), Vector((-0.65, -0.35, -0.65)), 3.0 * k, 0.0, "grip" if k > 0.3 else "relaxed")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-1.0, 0.35, 0.0)), Vector((0.65, -0.35, -0.65)), 3.0 * k, 0.0, "grip" if k > 0.3 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 11. Talk_Gesture & 12. Talk_Excited
    for tname, amp, open_width, z_boost in [
        ("Talk_Gesture", 0.042 * H, 0.165 * H, 0.02 * H),
        ("Talk_Excited", 0.088 * H, 0.265 * H, 0.105 * H),
    ]:
        act, end_f = new_act(tname, 48)
        for idx in range(5):
            f = idx * 12
            ph = 2.0 * math.pi * (idx / 4.0)
            s = math.sin(ph)
            c = math.cos(ph)
            solver.reset()
            solver.pose_spine_chain(spine_pitch=3.0, chest_yaw=6.0 * s, head_yaw=-5.0 * s, head_pitch=4.0 * c)
            lw = Vector((+open_width + 0.03 * H * c, -0.22 * H - amp * 0.5 * s, waist_z + 0.06 * H + z_boost + amp * s))
            rw = Vector((-open_width - 0.03 * H * s, -0.22 * H + amp * 0.5 * s, waist_z + 0.06 * H + z_boost - amp * s))
            solver.pose_arm_ik("L", lw, Vector((0.55, 0.45, -0.5)), Vector((0.1, -0.85, 0.45)), 4.0, 28.0, "open")
            solver.pose_arm_ik("R", rw, Vector((-0.55, 0.45, -0.5)), Vector((-0.1, -0.85, 0.45)), 4.0, 28.0, "open")
            solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, ankle_z)))
            solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, ankle_z)))
            solver.insert_all_keys(f)
        actions.append((act, 0, end_f))

    # 13. Nod_Agree 0..28
    act, end_f = new_act("Nod_Agree", 28)
    for f, p in [(0, 0.0), (6, 15.0), (12, 2.0), (19, 14.0), (28, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(head_pitch=p, spine_pitch=2.0)
        lw, rw = relaxed_arm_targets()
        solver.pose_arm_ik("L", lw, Vector((0.30, 0.85, -0.25)), Vector((0.06, -0.22, -1.0)), 0.0, 0.0, "relaxed")
        solver.pose_arm_ik("R", rw, Vector((-0.30, 0.85, -0.25)), Vector((-0.06, -0.22, -1.0)), 0.0, 0.0, "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 14. Shake_Head_No 0..32
    act, end_f = new_act("Shake_Head_No", 32)
    for f, y, k in [(0, 0.0, 0.0), (7, -18.0, 0.8), (15, 18.0, 1.0), (23, -14.0, 0.8), (32, 0.0, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(head_yaw=y, spine_pitch=-2.0 * k)
        lw0, rw0 = relaxed_arm_targets()
        rw1 = Vector((-0.16 * H, -0.24 * H, chest_z + 0.05 * H))
        solver.pose_arm_ik("L", lw0, Vector((0.30, 0.85, -0.25)), Vector((0.06, -0.22, -1.0)), 0.0, 0.0, "relaxed")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.35, 0.45, -0.60)), Vector((-0.1, -0.1, 1.0)), 4.0 * k, 10.0 * k, "open" if k > 0.3 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 15. Wave_Greeting 0..38
    act, end_f = new_act("Wave_Greeting", 38)
    lw0, rw0 = relaxed_arm_targets()
    for f, k, wv in [(0, 0.0, 0.0), (9, 1.0, -1.0), (16, 1.0, 1.0), (23, 1.0, -1.0), (29, 1.0, 0.8), (38, 0.0, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(head_roll=-5.0 * k, head_yaw=-6.0 * k, spine_pitch=2.0 * k)
        rw1 = Vector((-0.24 * H + wv * 0.045 * H, -0.14 * H, sh_z + 0.14 * H))
        solver.pose_arm_ik("L", lw0, Vector((0.30, 0.85, -0.25)), Vector((0.06, -0.22, -1.0)), 0.0, 0.0, "relaxed")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.85, 0.10, -0.65)), Vector((wv * 0.35, -0.15, 1.0)), 10.0 * k, 15.0 * k, "open" if k > 0.3 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 16. Facepalm_Sigh 0..44
    act, end_f = new_act("Facepalm_Sigh", 44)
    lw0, rw0 = relaxed_arm_targets()
    for f, k in [(0, 0.0), (12, 1.0), (30, 1.0), (44, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(spine_pitch=7.0 * k, chest_pitch=6.0 * k, head_pitch=16.0 * k)
        rw1 = Vector((-0.025 * H, nose_y - 0.075 * H, lm["eye_z"] - 0.02 * H))
        solver.pose_arm_ik("L", lw0, Vector((0.30, 0.85, -0.25)), Vector((0.06, -0.22, -1.0)), 0.0, 0.0, "relaxed")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.55, -0.25, -0.45)), Vector((0.05, 0.30, 0.95)), 6.0 * k, 0.0, "open" if k > 0.3 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 17. Thumbs_Up_Praise 0..36
    act, end_f = new_act("Thumbs_Up_Praise", 36)
    lw0, rw0 = relaxed_arm_targets()
    for f, k in [(0, 0.0), (10, 1.0), (26, 1.0), (36, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(chest_pitch=-3.0 * k, head_pitch=5.0 * (1.0 if f == 18 else 0.0) + 4.0 * k)
        rw1 = Vector((-0.14 * H, -0.28 * H, chest_z + 0.05 * H))
        solver.pose_arm_ik("L", lw0, Vector((0.30, 0.85, -0.25)), Vector((0.06, -0.22, -1.0)), 0.0, 0.0, "relaxed")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.45, 0.45, -0.55)), Vector((-0.10, -1.0, 0.05)), 4.0 * k, 0.0, "thumbs_up" if k > 0.35 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 18. Look_Watch_Impatient 0..40
    act, end_f = new_act("Look_Watch_Impatient", 40)
    lw0, rw0 = relaxed_arm_targets()
    for f, k in [(0, 0.0), (11, 1.0), (28, 1.0), (40, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(head_pitch=22.0 * k, head_yaw=-10.0 * k, spine_pitch=2.0 * k)
        lw1 = Vector((+0.02 * H, -0.22 * H, chest_z + 0.08 * H))
        rw1 = Vector((-hip_x_r - 0.02 * H, -0.02 * H, waist_z + 0.01 * H))
        solver.pose_arm_ik("L", lw0.lerp(lw1, k), Vector((0.55, 0.25, -0.60)), Vector((-0.90, -0.35, 0.25)), 3.0 * k, -18.0 * k, "relaxed")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.85, 0.35, -0.10)), Vector((0.50, -0.30, -0.70)), 2.0 * k, 0.0, "grip" if k > 0.3 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 19. Carry_Laptop (loop 0..48)
    act, end_f = new_act("Carry_Laptop", 48)
    for f in [0, 16, 32, 48]:
        ph = 2.0 * math.pi * (f / 48.0)
        bob = 0.004 * H * math.sin(ph)
        solver.reset()
        solver.pose_spine_chain(spine_pitch=-2.0, head_pitch=5.0)
        lw = Vector((+0.145 * H, -0.23 * H, waist_z + 0.055 * H + bob))
        rw = Vector((-0.145 * H, -0.23 * H, waist_z + 0.055 * H + bob))
        solver.pose_arm_ik("L", lw, Vector((0.35, 0.70, -0.45)), Vector((-0.10, -0.95, 0.20)), 0.0, -18.0, "grip")
        solver.pose_arm_ik("R", rw, Vector((-0.35, 0.70, -0.45)), Vector((0.10, -0.95, 0.20)), 0.0, -18.0, "grip")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    # 20. Plug_HDMI 0..48
    act, end_f = new_act("Plug_HDMI", 48)
    lw0, rw0 = relaxed_arm_targets()
    for f, k, push in [(0, 0.0, 0.0), (14, 1.0, 0.0), (24, 1.0, 1.0), (34, 1.0, 0.6), (48, 0.0, 0.0)]:
        solver.reset()
        solver.pose_spine_chain(spine_pitch=16.0 * k, chest_pitch=7.0 * k, head_pitch=10.0 * k)
        lw1 = Vector((+0.145 * H, -0.26 * H, waist_z + 0.01 * H))
        rw1 = Vector((-0.07 * H, -0.34 * H - push * 0.045 * H, waist_z + 0.03 * H))
        solver.pose_arm_ik("L", lw0.lerp(lw1, k), Vector((0.40, 0.45, -0.50)), Vector((0.0, -1.0, -0.1)), 3.0 * k, 20.0 * k, "grip" if k > 0.3 else "relaxed")
        solver.pose_arm_ik("R", rw0.lerp(rw1, k), Vector((-0.40, 0.35, -0.60)), Vector((-0.1, -1.0, 0.0)), 4.0 * k, 15.0 * k, "grip" if k > 0.3 else "relaxed")
        solver.pose_leg_ik("L", Vector((ankle_lx, ankle_y, standing_ankle_lz)))
        solver.pose_leg_ik("R", Vector((ankle_rx, ankle_y, standing_ankle_rz)))
        solver.insert_all_keys(f)
    actions.append((act, 0, end_f))

    return actions
