"""Shared mesh tools for the Day One GLBs. Author in metres, Y up, front +Z."""
import math
from functools import lru_cache
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector

OUT = Path(__file__).resolve().parents[2] / "public/models/interiors"
OUT.mkdir(parents=True, exist_ok=True)
SURFACES = {"matte": (.76, 0), "metal": (.32, .72), "fabric": (.96, 0),
            "glass": (.18, .08), "glow": (.36, 0), "polymer": (.39, .07), "wood": (.66, 0), "carpet": (.96, 0)}
INK, DARK, METAL = "#24312f", "#374541", "#9ba7a0"
SAGE, MOSS, OAK, CREAM, BRASS = "#77998a", "#496a60", "#bd9166", "#eae7dc", "#bf9c65"
parts = {}
materials = {}


def start():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    parts.clear()
    materials.clear()


def shader(kind):
    if kind in materials:
        return materials[kind]
    m = bpy.data.materials.new(kind)
    m.use_nodes = True
    tree = m.node_tree
    bs = tree.nodes.get("Principled BSDF")
    bs.inputs["Roughness"].default_value, bs.inputs["Metallic"].default_value = SURFACES[kind]
    color = tree.nodes.new("ShaderNodeVertexColor")
    color.layer_name = "Pigment"
    tree.links.new(color.outputs["Color"], bs.inputs["Base Color"])
    if kind == "glass":
        bs.inputs["Alpha"].default_value = .16
        m.surface_render_method = "BLENDED"
    if kind == "glow":
        tree.links.new(color.outputs["Color"], bs.inputs["Emission Color"])
        bs.inputs["Emission Strength"].default_value = .65
    materials[kind] = m
    return m


@lru_cache(None)
def linear(hex_color):
    def conv(h):
        x = int(h, 16) / 255
        return x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4
    return tuple(conv(hex_color[i:i+2]) for i in (1, 3, 5)) + (1,)


def mesh(verts, faces, color, kind="matte", part="Body", smooth=False):
    vertices, polygons, groups = parts.setdefault(part, ([], [], []))
    offset = len(vertices)
    vertices.extend((x, -z, y) for x, y, z in verts)
    polygons.extend(tuple(i + offset for i in face) for face in faces)
    groups.extend([(kind, linear(color), smooth)] * len(faces))


@lru_cache(maxsize=512)
def rounded(size, radius, segments):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Diagonal((*size, 1)))
    if radius:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(radius, min(size)*.46),
                        segments=segments, affect="EDGES", profile=.5)
    bm.verts.index_update()
    value = ([v.co.copy() for v in bm.verts], [tuple(v.index for v in f.verts) for f in bm.faces])
    bm.free()
    return value


def box(pos, size, color, bevel=.008, kind="matte", part="Body", rot=0, segments=2):
    if kind=="matte" and color==OAK: kind="wood"
    verts, faces = rounded(tuple(size), bevel, segments)
    cs, sn = math.cos(rot), math.sin(rot)
    x, y, z = pos
    mesh([(x+a*cs+c*sn, y+b, z-a*sn+c*cs) for a,b,c in verts], faces, color, kind, part)


def lathe(pos, profile, color, kind="matte", part="Body", n=20):
    x,y,z = pos
    verts = [(x+r*math.cos(i*math.tau/n), y+h, z+r*math.sin(i*math.tau/n)) for h,r in profile for i in range(n)]
    faces = [(j*n+i, (j+1)*n+i, (j+1)*n+(i+1)%n, j*n+(i+1)%n) for j in range(len(profile)-1) for i in range(n)]
    faces += [tuple(range(n)), tuple(range(len(verts)-1,len(verts)-n-1,-1))]
    mesh(verts,faces,color,kind,part,True)


def tube(points, radius, color, kind="matte", part="Body", n=8):
    line = [Vector(p) for p in points]
    verts = []
    for j,p in enumerate(line):
        tangent = (line[min(j+1,len(line)-1)] - line[max(j-1,0)]).normalized()
        ref = Vector((0,1,0)) if abs(tangent.y)<.9 else Vector((1,0,0))
        a = tangent.cross(ref).normalized()
        b = tangent.cross(a)
        verts.extend(p+radius*(math.cos(i*math.tau/n)*a+math.sin(i*math.tau/n)*b) for i in range(n))
    faces=[(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i) for j in range(len(line)-1) for i in range(n)]
    mesh(verts,faces,color,kind,part,True)


def text_front(value,pos,size,color,part="Body",angle=0,flat=False):
    """Bake signage and key legends into the same material batches as the model."""
    curve=bpy.data.curves.new("Lettering","FONT")
    curve.body=value
    curve.align_x="CENTER"
    curve.align_y="CENTER"
    curve.size=size
    obj=bpy.data.objects.new("Typeface",curve)
    bpy.context.collection.objects.link(obj)
    data=obj.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
    data.calc_loop_triangles()
    cs,sn=math.cos(angle),math.sin(angle)
    verts=[]
    for v in data.vertices:
        a,b,h=v.co
        y,z=(h,-b) if flat else (b,h)
        verts.append((pos[0]+a*cs+z*sn,pos[1]+y,pos[2]-a*sn+z*cs))
    mesh(verts,[tuple(t.vertices) for t in data.loop_triangles],color,part=part)
    bpy.data.objects.remove(obj,do_unlink=True)
    bpy.data.curves.remove(curve)


def save(name):
    for part,(verts,faces,groups) in parts.items():
        data=bpy.data.meshes.new(part)
        data.from_pydata(verts,[],faces)
        data.update()
        obj=bpy.data.objects.new(part,data)
        bpy.context.collection.objects.link(obj)
        colors=data.color_attributes.new(name="Pigment",type="BYTE_COLOR",domain="CORNER")
        indices={}
        for poly,(kind,color,smooth) in zip(data.polygons,groups):
            if kind not in indices:
                indices[kind]=len(indices)
                data.materials.append(shader(kind))
            poly.material_index=indices[kind]
            poly.use_smooth=smooth
            for i in poly.loop_indices:
                colors.data[i].color=color
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+".glb")),export_format="GLB",
                              export_yup=True,export_animations=False,export_cameras=False,export_lights=False)
