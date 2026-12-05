"""
Sales-module props, modelled procedurally in Blender (tested with 4.2 LTS).

Run headless (no UI needed):
    blender -b --factory-startup -P tools/blender/sales_props.py -- public/models/sales

Each prop is exported as its own GLB, real-world scale (metres), base on the
floor/desk plane, FRONT facing Blender -Y (becomes +Z in glTF / three.js —
the convention used by src/config/assets.js). Open the .py in Blender's
Scripting tab to tweak shapes, then re-run.
"""
import math
import os
import sys

import bpy
import bmesh

OUT = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else os.path.join(os.getcwd(), "public/models/sales")
os.makedirs(OUT, exist_ok=True)


# ── helpers ──────────────────────────────────────────────────────────────────
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, rough=0.6, metal=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = (*srgb_to_linear(color), 1)
    bsdf.inputs["Roughness"].default_value = rough
    bsdf.inputs["Metallic"].default_value = metal
    return m


def srgb_to_linear(hex_color):
    h = hex_color.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def finish(obj, mat, bevel=0.0, segments=2, smooth=False, subsurf=0):
    obj.data.materials.clear()
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Bevel", "BEVEL")
        mod.width = bevel
        mod.segments = segments
        mod.limit_method = "ANGLE"
    if subsurf:
        mod = obj.modifiers.new("Subsurf", "SUBSURF")
        mod.levels = subsurf
        mod.render_levels = subsurf
    if smooth:
        for p in obj.data.polygons:
            p.use_smooth = True
    return obj


def cube(name, size, loc, mat, bevel=0.002, **kw):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    return finish(o, mat, bevel=bevel, **kw)


def cylinder(name, r, h, loc, mat, verts=32, bevel=0.0, rot=(0, 0, 0), **kw):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=r, depth=h, location=loc, rotation=rot)
    o = bpy.context.active_object
    o.name = name
    return finish(o, mat, bevel=bevel, smooth=True, **kw)


def text(name, body, size, loc, mat, extrude=0.0006, rot=(math.radians(90), 0, 0), align="CENTER"):
    bpy.ops.object.text_add(location=loc, rotation=rot)
    t = bpy.context.active_object
    t.name = name
    t.data.body = body
    t.data.size = size
    t.data.extrude = extrude
    t.data.align_x = align
    t.data.align_y = "CENTER"
    bpy.ops.object.convert(target="MESH")
    return finish(t, mat)


def export(name):
    # Apply modifiers in the export, join nothing (keeps materials separate).
    bpy.ops.object.select_all(action="SELECT")
    path = os.path.join(OUT, name + ".glb")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", use_selection=True,
                              export_apply=True, export_yup=True)
    tris = 0
    deps = bpy.context.evaluated_depsgraph_get()
    for o in bpy.context.scene.objects:
        if o.type == "MESH":
            m = o.evaluated_get(deps).to_mesh()
            m.calc_loop_triangles()
            tris += len(m.loop_triangles)
            o.evaluated_get(deps).to_mesh_clear()
    print(f"[sales_props] {name}.glb  {tris} tris  {os.path.getsize(path) / 1024:.0f} KB")


# ── 1. Product sample set: 3 coffee pouches on a wooden tray ────────────────
def coffee_pouch(x, label_color, roast, mats):
    w, d, h = 0.12, 0.065, 0.2
    bpy.ops.mesh.primitive_cube_add(size=1, location=(x, 0, 0.012 + h / 2))
    bag = bpy.context.active_object
    bag.name = "pouch_" + roast
    bag.scale = (w, d, h)
    bpy.ops.object.transform_apply(scale=True)
    # Pinch the top into a heat-sealed crimp.
    bm = bmesh.new()
    bm.from_mesh(bag.data)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) > 0.1], cuts=4)
    top = 0.012 + h
    for v in bm.verts:
        t = (v.co.z - 0.012) / h
        if t > 0.55:
            v.co.y *= max(0.08, 1 - (t - 0.55) * 2.1)
        if t < 0.15:
            v.co.y *= 1.12  # gusseted base bulges out
    bm.to_mesh(bag.data)
    bm.free()
    finish(bag, mats["kraft"], smooth=True, subsurf=1)
    cube("crimp_" + roast, (w * 1.01, 0.006, 0.018), (x, 0, top - 0.006), mats["kraft_dark"], bevel=0.001)
    # Front label + type
    cube("label_" + roast, (0.088, 0.002, 0.085), (x, -d * 0.53, 0.012 + h * 0.42), mats[label_color], bevel=0.0005)
    text("brand_" + roast, "KOPI KITA", 0.016, (x, -d * 0.53 - 0.0018, 0.012 + h * 0.48), mats["ink_light"])
    text("roast_" + roast, roast, 0.011, (x, -d * 0.53 - 0.0018, 0.012 + h * 0.36), mats["ink_light"])
    cylinder("valve_" + roast, 0.007, 0.003, (x, -d * 0.5 - 0.001, 0.012 + h * 0.68), mats["ink_dark"],
             verts=16, rot=(math.radians(90), 0, 0))


def product_samples():
    reset()
    mats = {
        "kraft": material("Kraft paper", "#b58a5c", 0.85),
        "kraft_dark": material("Kraft seal", "#8d6640", 0.8),
        "green": material("Label green", "#2f5d4e", 0.6),
        "red": material("Label red", "#8c3b2e", 0.6),
        "black": material("Label black", "#2a2622", 0.6),
        "ink_light": material("Ink cream", "#f3e6c8", 0.5),
        "ink_dark": material("Valve", "#1c1a18", 0.4),
        "wood": material("Tray teak", "#8a5a34", 0.55),
    }
    # Tray
    cube("tray_base", (0.44, 0.17, 0.012), (0, 0, 0.006), mats["wood"], bevel=0.002)
    for sx in (-1, 1):
        cube(f"tray_side_{sx}", (0.012, 0.17, 0.03), (sx * 0.214, 0, 0.015), mats["wood"], bevel=0.002)
    for sy in (-1, 1):
        cube(f"tray_lip_{sy}", (0.44, 0.012, 0.022), (0, sy * 0.079, 0.011), mats["wood"], bevel=0.002)
    coffee_pouch(-0.135, "green", "HOUSE", mats)
    coffee_pouch(0.0, "red", "ESPRESSO", mats)
    coffee_pouch(0.135, "black", "KAMPUNG", mats)
    export("product_samples")


# ── 2. Deal bell: brass counter bell on a timber plinth ─────────────────────
def deal_bell():
    reset()
    brass = material("Brass", "#c9a043", 0.28, 1.0)
    steel = material("Steel", "#9aa0a6", 0.35, 1.0)
    wood = material("Walnut", "#5b3a24", 0.5)
    plaque = material("Plaque", "#d8c08a", 0.3, 0.9)
    cube("plinth", (0.14, 0.14, 0.03), (0, 0, 0.015), wood, bevel=0.004, segments=3)
    cylinder("bell_base", 0.05, 0.012, (0, 0, 0.036), steel, verts=48, bevel=0.002)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48, ring_count=24, radius=0.052, location=(0, 0, 0.042))
    dome = bpy.context.active_object
    dome.name = "bell_dome"
    bm = bmesh.new()
    bm.from_mesh(dome.data)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -0.001], context="VERTS")
    bm.to_mesh(dome.data)
    bm.free()
    dome.scale = (1, 1, 0.78)
    bpy.ops.object.transform_apply(scale=True)
    finish(dome, brass, smooth=True)
    sol = dome.modifiers.new("Thickness", "SOLIDIFY")
    sol.thickness = 0.002
    cylinder("plunger", 0.005, 0.03, (0, 0, 0.094), steel, verts=16)
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24, ring_count=12, radius=0.011, location=(0, 0, 0.112))
    knob = bpy.context.active_object
    knob.name = "knob"
    knob.scale = (1, 1, 0.6)
    finish(knob, steel, smooth=True)
    cube("plaque", (0.09, 0.003, 0.018), (0, -0.0715, 0.016), plaque, bevel=0.0008)
    text("plaque_text", "RING WHEN YOU CLOSE", 0.0075, (0, -0.0735, 0.016), wood)
    export("deal_bell")


# ── 3. Contract folder: open leather folio, agreement and pen ───────────────
def contract_folder():
    reset()
    leather = material("Leather", "#2b3a36", 0.55)
    paper = material("Paper", "#f7f5ee", 0.9)
    ink = material("Ink", "#4a5250", 0.6)
    accent = material("Accent", "#2f8f7a", 0.5)
    pen_body = material("Pen lacquer", "#1d2326", 0.25, 0.3)
    gold = material("Pen trim", "#c9a043", 0.3, 1.0)
    for sx in (-1, 1):
        cube(f"cover_{sx}", (0.235, 0.32, 0.006), (sx * 0.119, 0, 0.003), leather, bevel=0.003, segments=3)
    cube("spine", (0.012, 0.32, 0.008), (0, 0, 0.004), leather, bevel=0.002)
    cube("pad", (0.21, 0.297, 0.004), (0.119, 0, 0.008), paper, bevel=0.0005)
    cube("pocket_sheet", (0.2, 0.28, 0.002), (-0.119, 0.004, 0.0072), paper, bevel=0.0004)
    cube("header_bar", (0.17, 0.012, 0.0006), (0.119, 0.12, 0.0102), accent, bevel=0)
    text("title", "MERCHANT AGREEMENT", 0.0105, (0.119, 0.098, 0.0103), ink, rot=(0, 0, 0))
    for i in range(9):
        cube(f"line_{i}", (0.15 - (i % 3) * 0.02, 0.0025, 0.0005), (0.11 - (i % 3) * 0.01, 0.07 - i * 0.017, 0.0102), ink, bevel=0)
    cube("sign_line", (0.08, 0.0015, 0.0005), (0.16, -0.11, 0.0102), ink, bevel=0)
    # Pen lying across the pad
    pen = cylinder("pen", 0.0045, 0.14, (0.11, -0.075, 0.016), pen_body, verts=20, rot=(0, math.radians(90), math.radians(22)))
    cylinder("pen_clip", 0.0047, 0.018, (0.11 - 0.06 * math.cos(math.radians(22)), -0.075 - 0.06 * math.sin(math.radians(22)), 0.016),
             gold, verts=20, rot=(0, math.radians(90), math.radians(22)))
    export("contract_folder")


# ── 4. Brochure stand for reception ─────────────────────────────────────────
def brochure_stand():
    reset()
    acrylic = material("Acrylic", "#dfe8ea", 0.08)
    covers = [material("Brochure teal", "#2f6f62", 0.5), material("Brochure sand", "#e3c98f", 0.5),
              material("Brochure coral", "#c86b4f", 0.5)]
    ink = material("Brochure ink", "#fbf7ee", 0.5)
    cube("stand_base", (0.36, 0.14, 0.008), (0, 0, 0.004), acrylic, bevel=0.002)
    back = cube("stand_back", (0.36, 0.006, 0.24), (0, 0.04, 0.12), acrylic, bevel=0.002)
    back.rotation_euler.x = math.radians(-12)
    for i, x in enumerate((-0.12, 0.0, 0.12)):
        b = cube(f"brochure_{i}", (0.1, 0.004, 0.2), (x, 0.012, 0.108), covers[i], bevel=0.0008)
        b.rotation_euler.x = math.radians(-12)
        t = text(f"brochure_title_{i}", ["Sell more", "Ship faster", "Grow with us"][i], 0.011, (x, 0.0085, 0.17), ink,
                 rot=(math.radians(90 - 12), 0, 0))
        cube(f"lip_{i}", (0.1, 0.02, 0.03), (x, -0.012, 0.015), acrylic, bevel=0.001)
    text("brand", "BeliFlow for Sellers", 0.012, (0, -0.0715, 0.004), covers[0], rot=(math.radians(90), 0, 0))
    export("brochure_stand")


product_samples()
deal_bell()
contract_folder()
brochure_stand()
print("[sales_props] done ->", OUT)
