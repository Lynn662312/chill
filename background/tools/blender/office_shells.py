"""Bake both walkable shells from the same floor plans used for collisions."""
import json
import math
import random
import subprocess
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from office_mesh import start, save, mesh, box, tube, lathe, text_front, INK, METAL, SAGE, MOSS, CREAM, OAK, BRASS

root=Path(__file__).resolve().parents[3]
rooms=json.loads(subprocess.check_output(["node","--input-type=module","-e",
    "import {salesRoom,studioRoom} from './background/src/config/dayOneRooms.js'; console.log(JSON.stringify({sales:salesRoom,studio:studioRoom}));"],cwd=root))
rng=random.Random(71)


def floor(zone, y):
    x0,x1,z0,z1=(zone[k] for k in ("minX","maxX","minZ","maxZ"))
    wood=zone["material"]=="timber"
    stone=zone["material"]=="stone"
    colors=(["#bca481","#c1aa89","#c6af90","#c5ae91"] if wood else
            ["#c0c2b8","#c5c7be","#bfc2bb"] if stone else
            ["#9daea4","#a5b2a8","#a3b1a8"] if zone["material"]=="meetingCarpet" else
            ["#aeb1ab","#b3b5b0","#aaaead","#afb3af"])
    w,d=(.27,1.82) if wood else (.84,.84)
    # Tiny grout gaps expose the continuous underlay. Coplanar zones are lifted by a few mm.
    box(((x0+x1)/2,y-.015,(z0+z1)/2),(x1-x0,.028,z1-z0),colors[0],0)
    for col in range(math.ceil((x1-x0)/w)):
        x=x0+col*w
        for row in range(-1,math.ceil((z1-z0)/d)+1):
            z=z0+row*d+(.5*d if wood and col%2 else 0)
            a,b=max(z,z0)+.003,min(z+d,z1)-.003
            right=min(x+w,x1)-.003
            if a>=b or right<=x+.003: continue
            mesh([(x+.003,y,a),(x+.003,y,b),(right,y,b),(right,y,a)],[(0,1,2,3)],rng.choice(colors),"wood" if wood else "matte" if stone else "carpet")
            if wood:
                gx=x+min(.045,(right-x)/2)
                mesh([(gx,y+.0002,a),(gx+.0015,y+.0002,b),(gx+.003,y+.0002,b),(gx+.0015,y+.0002,a)],[(0,1,2,3)],colors[0])


def wall(data,height):
    (x1,z1),(x2,z2)=data["from"],data["to"]
    along=z1==z2
    fixed=z1 if along else x1
    a,b=sorted((x1,x2) if along else (z1,z2))
    def run(s,e,lo,hi,color,depth,kind="matte",offset=0):
        if e<=s or hi<=lo:return
        mid=(s+e)/2
        pos=(mid,(hi+lo)/2,fixed+offset) if along else (fixed+offset,(hi+lo)/2,mid)
        dims=(e-s,hi-lo,depth) if along else (depth,hi-lo,e-s)
        box(pos,dims,color,0,kind,part="Glazing" if kind=="glass" else "Shell")
    def solid(s,e):
        run(s,e,0,height,"#e8e7dd",.17)
        run(s,e,.025,.12,"#90968b",.188)
        run(s,e,height-.11,height,"#dbded3",.19)
    def glazing(s,e,lo,hi,panel_width):
        segments=max(1,math.ceil((e-s)/panel_width))
        for i in range(segments):
            l=s+(e-s)*i/segments; r=s+(e-s)*(i+1)/segments
            run(l,r,lo,hi,"#b4d2cb",.014,"glass")
            run(l,l+.038,lo,hi,"#89958c",.07,"metal")
        run(e-.038,e,lo,hi,"#89958c",.07,"metal")
        for h in (lo,hi-.035):run(s,e,h,h+.035,METAL,.065,"metal")
    if data["kind"]=="feature":
        run(a,b,0,2.72,MOSS,.20)
        for i in range(24):
            s=a+.075+i*(b-a-.15)/24
            run(s,s+.028,.16,1.48,OAK,.03,offset=.108)
        text_front("B E L I F L O W",((a+b)/2,2.13,fixed+.108),.33,CREAM)
        text_front("KUALA LUMPUR   /   LEVEL 18",((a+b)/2,1.82,fixed+.109),.093,"#dec9a5")
        return
    glass=data["kind"]=="glass"
    def segment(s,e):
        if e<=s:return
        if glass:glazing(s,e,.04,min(height-.16,2.83),1.5)
        else:solid(s,e)
    edge=a
    for op in sorted(data.get("openings",[]),key=lambda o:o["from"]):
        l,r=op["from"],op["to"];segment(edge,l)
        if op["type"]=="window":
            run(l,r,0,.48,"#e8e7dd",.17);run(l,r,.47,.52,"#c3beaa",.24)
            run(l,r,height-.38,height,"#e8e7dd",.17)
            glazing(l,r,.52,height-.38,1.6)
        else:
            run(l,r,2.34,2.40,METAL,.082,"metal")
            for s in (l-.026,r-.026):run(s,s+.052,0,2.4,METAL,.082,"metal")
        edge=r
    segment(edge,b)


def skyline():
    for i in range(30):
        a=i*math.tau/30
        x,z=40*math.sin(a),40*math.cos(a)
        w,d=rng.uniform(3.2,6.8),rng.uniform(3,5)
        h=rng.uniform(9,25);base=-13
        box((x,base+h/2,z),(w,h,d),"#94aaa8",0)
        for j in range(1,int(h/1.05)):
            box((x,base+j*1.05,z),(w+.008,.31,d+.008),"#b7c8c3",0)
    for x in (-6,-2):
        for y,r in ((-1,1.4),(6,1.12),(10,.83),(13,.48)):
            lathe((x,y,-35),[(0,r),(4.0,r*.80)],"#b2c3bd","metal",n=12)
        tube([(x,16.4,-35),(x,19,-35)],.06,METAL,"metal")
    box((-4,9,-35),(3.1,.39,.64),"#b1c2b9",0)


for role,plan in rooms.items():
    start()
    room=plan["room"]; x0,x1,z0,z1=(room[k] for k in ("minX","maxX","minZ","maxZ"))
    h=room["height"]
    for i,zone in enumerate(plan["floorZones"]):floor(zone,i*.0027)
    for segment in plan["walls"]:wall(segment,h)
    box(((x1+x0)/2,h+.055,(z1+z0)/2),(x1-x0,.11,z1-z0),"#edece3",0,part="Ceiling")
    for x in range(math.ceil(x0)+2,int(x1),4):
        for z in range(math.ceil(z0)+2,int(z1),4):
            box((x,h-.042,z),(1.72,.066,.20),METAL,.015,"metal","Ceiling")
            box((x,h-.079,z),(1.62,.012,.148),"#fff1d5",.004,"glow","Ceiling")
            if z%3==0:
                for i in range(5):
                    box((x+1.05+i*.033,h-.005,z),(.012,.008,.46),"#a6aba2",0,part="Ceiling")
    if role=="sales":
        skyline()
        text_front("CLIENT LOUNGE",(-7,2.23,13.89),.19,MOSS,angle=math.pi)
        text_front("MEETING  01",(-8.1,2.18,-3.45),.13,INK)
    else:
        box((-1,-.35,-18),(39,.35,24),"#a9b6a1",0)
        box((-1,-.163,-9.1),(31,.035,1.35),"#c8c3b4",0)
        text_front("B E L I F L O W",(-9.148,2.31,.1),.28,MOSS,angle=math.pi/2)
        text_front("PRODUCT   /   STUDIO",(4.8,3.38,-6.65),.20,MOSS)
        text_front("RESEARCH LOUNGE",(11.7,3.38,-6.65),.15,MOSS)
        box((0,1.32,6.643),(1.55,2.65,.044),MOSS,.023)
        box((0,1.57,6.606),(1.30,1.75,.028),"#a4bbb1",.012)
        tube([(.55,1.10,6.58),(.55,1.10,6.51),(.38,1.10,6.51)],.017,BRASS,"metal")
        for i in range(26):
            x=9.3+i*.15
            box((x,1.38,6.637),(.069,2.58,.062),OAK,.012)
    save(role+"-shell")
