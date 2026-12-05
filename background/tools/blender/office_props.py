"""Rebuild the interactive devices and furniture with Blender 4.2 LTS or later.
blender -b -P background/tools/blender/office_props.py
"""
import math
import sys
from pathlib import Path
sys.dont_write_bytecode = True
sys.path.insert(0, str(Path(__file__).resolve().parent))
from office_mesh import (start, save, box, lathe, tube, mesh, text_front, INK, DARK,
                         METAL, SAGE, MOSS, OAK, CREAM, BRASS)


def laptop():
    box((0,.009,0),(.46,.018,.31),"#99a5a6",.008,"metal")
    box((0,.018,-.025),(.414,.003,.17),INK,.006)
    for row,keys in enumerate(["1234567890-=", "QWERTYUIOP[]", "ASDFGHJKL;'", "ZXCVBNM,./"]):
        z=-.09+row*.033
        for col,key in enumerate(keys):
            x=(col-(len(keys)-1)/2)*.033
            box((x,.021,z),(.029,.006,.025),DARK,.002,"polymer")
            text_front(key,(x,.0242,z),.0105,CREAM,flat=True)
    box((0,.021,.042),(.17,.005,.019),DARK,.002)
    box((0,.0185,.10),(.138,.002,.071),"#667779",.004,"metal")
    box((0,.0198,.10),(.134,.001,.067),"#b0b8b6",.003,"metal")
    for x in (-.15,.15):
        tube([(x-.035,.022,-.142),(x+.035,.022,-.142)],.009,DARK,"metal")
    for z in (-.083,-.052,.055):
        box((.2302,.01,z),(.001,.006,.019),INK,.001)
    # Lid local coordinates pivot at the hinge. The game poses the same part open or shut.
    box((0,.149,0),(.46,.298,.012),"#a6b1b0",.005,"metal","Lid")
    box((0,.149,.006),(.452,.288,.006),INK,.003,"polymer","Lid")
    box((0,.149,.0094),(.425,.255,.001),"#15212b",0,"polymer","Lid")
    box((0,.287,.0094),(.010,.004,.001),DARK,.001,"polymer","Lid")
    text_front("BELIFLOW",(0,.014,.0095),.009,METAL,"Lid")
    text_front("B",(0,.15,-.0065),.045,"#53645f","Lid",math.pi)


def desk_inlay():
    # A continuous top fills the occluded section of the scan beneath the removed laptop.
    box((0,-.019,0),(2.50,.052,1.15),OAK,.023,"wood",segments=4)
    box((-.89,.009,-.16),(.64,.004,.73),"#6e756a",.0018,"fabric")
    for x in (-1.20,-.58):
        box((x,.0112,-.16),(.0012,.0003,.70),"#a0a799",0)
    for z in (-.51,.19):
        box((-.89,.0112,z),(.62,.0003,.0012),"#a0a799",0)


def dock():
    box((0,.018,0),(.128,.036,.065),METAL,.007,"metal")
    box((0,.018,.033),(.115,.026,.002),DARK,.002)
    for x in (-.038,-.012,.023):
        box((x,.017,.035),(.014,.006,.0015),INK,.001)
    tube([(-.06,.017,-.01),(-.08,.006,-.023),(-.105,.006,-.04)],.003,DARK)


def smartphone():
    box((0,.0055,0),(.084,.011,.165),METAL,.005,"metal")
    box((0,.0111,0),(.080,.002,.160),"#15292f",.001,"polymer")
    box((0,.0123,-.062),(.017,.001,.004),INK,.0005)
    text_front("09:00",(0,.0124,-.03),.018,CREAM,flat=True)
    for i,c in enumerate([SAGE,BRASS,"#6d8db2","#b98676"]):
        box((-.025+i*.017,.0124,.052),(.011,.001,.011),c,.0004)
    box((.043,.006,-.028),(.002,.004,.021),BRASS,.0005,"metal")


def telephone():
    box((0,.025,0),(.235,.05,.226),INK,.014,"polymer")
    box((.029,.054,0),(.154,.012,.202),DARK,.005,"polymer")
    box((.032,.062,-.061),(.104,.005,.044),"#79a69f",.002,"polymer")
    text_front("BeliFlow  201",(.032,.065,-.062),.010,INK,flat=True)
    for row in range(4):
        for col in range(3):
            x,z=.001+col*.03,-.012+row*.026
            box((x,.064,z),(.025,.008,.02),"#586963",.003,"polymer")
            text_front("123456789*0#"[row*3+col],(x,.0683,z),.012,CREAM,flat=True)
    for i in range(4):
        box((.093,.064,-.03+i*.026),(.012,.006,.014),SAGE,.002)
    points=[(-.098-.022*math.sin(i/42*math.pi)+.005*math.sin(i*math.pi/2),
             .024+.003*math.cos(i*math.pi/2),-.08+i*.004) for i in range(43)]
    tube(points,.0028,INK)
    # Receiver has its own origin for pick-up and ringing animation.
    points=[(0,.002,-.096),(0,.016,-.072),(0,.029,-.045),(0,.029,.045),(0,.016,.073),(0,.002,.096)]
    tube(points,.016,"#293733","polymer","Handset",12)
    for z in (-.082,.082):
        box((0,0,z),(.057,.036,.061),DARK,.015,"polymer","Handset",3)
        for j in range(3):
            box((0,.0184,z+(j-1)*.008),(.025,.001,.002),INK,0,"matte","Handset")


def notebook():
    for y in (.002,.024):
        box((0,y,0),(.225,.004,.295),"#8d5234",.002,"fabric")
    box((.002,.013,0),(.215,.019,.282),CREAM,.003)
    box((-.103,.014,0),(.016,.027,.293),"#76482f",.006,"fabric")
    for y in (.008,.013,.018):
        box((.109,y,0),(.0008,.0008,.27),"#c0b7a0",0)
    box((.079,.0268,0),(.016,.002,.292),MOSS,.001,"fabric")
    text_front("DAY ONE",(-.013,.0263,-.043),.032,"#f0ce93",flat=True)
    text_front("FIELD NOTES",(-.013,.0263,.003),.014,CREAM,flat=True)
    box((-.053,.027,.144),(.014,.001,.024),BRASS,.0004)


def pen():
    tube([(-.08,.006,0),(.061,.006,0)],.0055,DARK,"polymer",n=12)
    tube([(.047,.006,0),(.073,.006,0)],.0043,BRASS,"metal",n=12)
    tube([(.073,.006,0),(.08,.006,0)],.0015,METAL,"metal")
    tube([(-.073,.009,0),(-.066,.015,0),(-.035,.013,0)],.0016,BRASS,"metal")


def hdmi():
    box((0,.012,0),(.22,.024,.14),METAL,.007,"metal")
    box((0,.024,0),(.20,.003,.122),INK,.001)
    box((-.04,.026,0),(.037,.002,.012),DARK,.001)
    text_front("HDMI",(.012,.0265,.028),.017,CREAM,flat=True)


def cable(connected=False):
    end=(.232,.012,.0) if connected else (0,.012,.104)
    start=(.32,.012,-.30) if connected else (.08,.008,-.24)
    points=[]
    for j in range(33):
        t=j/32
        points.append((start[0]*(1-t)+end[0]*t+.05*math.sin(t*math.tau),
                       .009+.006*math.sin(t*math.pi),start[2]*(1-t)+end[2]*t))
    tube(points,.005,INK,"polymer",n=10)
    box(end,(.038,.018,.046),DARK,.004,"polymer")
    box((end[0],.012,end[2]+.027),(.027,.010,.016),BRASS,.002,"metal")
    for j in range(4):
        box((end[0],.0213,end[2]-.013+j*.006),(.027,.001,.0015),INK,0)


def display():
    box((0,0,-.055),(1.15,.31,.11),DARK,.015,"metal")
    box((0,0,0),(3.38,1.94,.074),INK,.031,"metal",segments=3)
    box((0,0,.038),(3.24,1.83,.009),"#111b21",.004,"polymer")
    text_front("B E L I F L O W",(0,-.939,.039),.02,METAL)


def monitor():
    box((0,.016,0),(.38,.032,.215),DARK,.012,"metal")
    box((0,.21,-.023),(.056,.39,.05),METAL,.01,"metal")
    box((0,.53,-.028),(.72,.424,.035),INK,.012,"polymer")
    box((0,.535,-.0085),(.69,.390,.005),"#23343b",.002,"polymer")
    text_front("BELIFLOW",(0,.330,-.009),.009,METAL)


def seat(width=2.28):
    box((0,.29,0),(width,.29,.84),MOSS,.105,"fabric",segments=4)
    count=3 if width>1.5 else 1
    for i in range(count):
        x=(i-(count-1)/2)*(width-.27)/count
        w=(width-.27)/count-.013
        for y,z,h,d in [(.48,.052,.17,.66),(.73,-.335,.55,.19)]:
            box((x,y,z),(w,h,d),SAGE,.075,"fabric",segments=4)
        tube([(x-w*.4,.505,.383),(x,.505,.385),(x+w*.4,.505,.383)],.003,"#a5b5a6","fabric")
    for side in (-1,1):
        box((side*(width/2-.075),.54,.0),(.17,.40,.86),MOSS,.065,"fabric",segments=4)
        for z in (-.29,.29):
            tube([(side*(width/2-.17),.03,z),(side*(width/2-.20),.24,z)],.027,OAK,"matte",n=10)


def coffee_table():
    box((0,.436,0),(1.36,.07,.68),OAK,.034,segments=4)
    for x in (-.49,.49):
        for z in (-.20,.20):
            tube([(x*1.1,.015,z*1.1),(x,.41,z)],.026,INK,"metal")
    box((0,.19,0),(1.02,.024,.42),MOSS,.01)


def plant(variant=0):
    lathe((0,0,0),[(0,.16),(.04,.17),(.40,.21),(.43,.205),(.43,.185),(.39,.18)],"#cebba4",n=28)
    lathe((0,.40,0),[(0,.181),(.008,.182)],"#463c32")
    for i in range(13 if variant else 10):
        a=i*2.399+variant*.7
        length=.29+.19*(.5+.5*math.sin(i*3.17))
        h=.62+.61*((i*7)%13)/13
        sx,sz=.055*math.cos(a),.055*math.sin(a)
        points=[(sx,.40,sz),(sx*1.35,h-.12,sz*1.35),(sx+length*.32*math.cos(a),h,sz+length*.32*math.sin(a))]
        tube(points,.006 if variant else .008,"#587147",n=6)
        verts=[]; faces=[]
        for j in range(11):
            t=j/10; radial=length*(.31+t*.9); y=h+.22*math.sin(t*math.pi)-.09*t
            span=(.055 if variant else .114)*math.sin(t*math.pi)**.7+.001
            for k in (-1,0,1):
                verts.append((sx+radial*math.cos(a)-k*span*math.sin(a),y-(.033*math.sin(t*math.pi) if k else 0),sz+radial*math.sin(a)+k*span*math.cos(a)))
        for j in range(10):
            for k in range(2):
                p=j*3+k;faces.append((p,p+1,p+4,p+3))
        mesh(verts,faces,["#43755a","#618964","#759968","#5b815a"][i%4],smooth=True)
        tube([verts[3*j+1] for j in range(10)],.0018,"#9dab72",n=4)


def cabinet(w=1.54,h=1.06):
    box((0,.055,0),(w-.10,.11,.46),DARK,.018,"metal")
    box((0,h/2+.034,0),(w,h-.06,.52),MOSS,.018)
    for i in range(3):
        x=(i-1)*w/3
        box((x,h/2+.039,.271),(w/3-.014,h-.11,.024),SAGE,.008)
        box((x+w/6-.058,h*.72,.293),(.012,.116,.025),BRASS,.005,"metal")
    box((0,h+.016,0),(w+.045,.044,.57),OAK,.012)


def counter():
    cabinet(2.9,.91)
    box((0,.958,0),(3.03,.06,.74),CREAM,.018)
    for i in range(2):
        box((-.45+i*.14,.992,-.10),(.11,.002,.29),"#91a29c",0,"metal")


def reception():
    box((0,.10,0),(3.45,.16,.88),INK,.03)
    box((0,.53,0),(3.55,.85,.95),MOSS,.045)
    for j in range(50):
        box((-1.69+j*.068,.53,.478),(.027,.73,.027),OAK,.004)
    box((0,1.035,0),(3.66,.09,1.015),CREAM,.025)
    box((.18,.63,.501),(1.24,.26,.022),MOSS,.008)
    text_front("BELIFLOW",(.18,.635,.513),.17,CREAM)


def coffee_machine():
    box((0,.035,0),(.44,.07,.37),INK,.024,"polymer")
    box((0,.23,-.095),(.38,.43,.16),METAL,.025,"metal")
    box((0,.408,0),(.43,.15,.35),DARK,.027,"metal")
    box((0,.418,.178),(.12,.048,.004),"#779790",.002)
    for x in (-.132,.132):
        tube([(x,.415,.174),(x,.415,.192)],.018,BRASS,"metal",n=18)
    tube([(0,.345,.09),(0,.285,.09)],.025,METAL,"metal")
    for i in range(8):
        box((-.13+i*.038,.074,.057),(.011,.007,.19),METAL,.002,"metal")
    tube([(.155,.346,.105),(.161,.255,.16),(.17,.176,.14)],.005,METAL,"metal")


def mug():
    lathe((0,0,0),[(0,.033),(.008,.038),(.091,.047),(.099,.045),(.098,.039),(.017,.03)],"#eadfc9",kind="polymer",n=22)
    pts=[(.039+.038*math.sin(t*math.pi/18),.056+.029*math.cos(t*math.pi/18),0) for t in range(19)]
    tube(pts,.006,"#eadfc9","polymer",n=9)
    lathe((0,.083,0),[(0,.039),(.001,.039)],"#513c29")


def printer():
    box((0,.43,0),(.70,.82,.59),CREAM,.031,"polymer")
    for y in (.23,.41):
        box((0,y,.299),(.638,.158,.02),"#d4d8cf",.009)
        box((0,y+.041,.312),(.19,.021,.006),DARK,.003)
    box((0,.69,.301),(.45,.105,.013),INK,.006)
    box((0,.84,-.044),(.70,.078,.52),DARK,.021)
    box((-.035,.917,-.07),(.51,.09,.40),CREAM,.024)
    box((.22,.828,.206),(.146,.018,.082),"#6b9992",.007)


def cooler():
    box((0,.45,0),(.37,.86,.38),CREAM,.034,"polymer")
    box((0,.59,.188),(.275,.22,.018),DARK,.008)
    for x,c in [(-.056,"#91806d"),(.056,"#597e92")]:
        box((x,.676,.209),(.058,.035,.04),c,.006)
    lathe((0,.86,0),[(0,.064),(.07,.07),(.10,.123),(.145,.149),(.36,.149),(.39,.133)],"#8faeac","polymer",n=28)
    for y in (1.04,1.11,1.18):
        lathe((0,y,0),[(0,.15),(.007,.153),(.014,.15)],"#a8c3be","polymer",n=24)


def board():
    for x in (-1.45,1.45):
        box((x,1.18,0),(.044,2.33,.045),METAL,.008,"metal")
        box((x,.065,0),(.11,.08,.49),DARK,.022)
    box((0,1.84,0),(3.38,1.44,.061),METAL,.026,"metal")
    box((0,1.84,.036),(3.32,1.378,.014),"#f4f2e7",.005)
    box((0,1.11,.059),(2.91,.031,.105),METAL,.008,"metal")
    for i,c in enumerate([MOSS,BRASS,"#b77267"]):
        tube([(.83+i*.15,1.136,.074),(.94+i*.15,1.136,.074)],.009,c,n=8)


def papers():
    for j in range(4):
        box((.003*j,.002+j*.003,0),(.19,.003,.254),CREAM,.001,rot=.018*j)
    for j in range(7):
        box((-.012,.0133,-.087+j*.019),(.122 if j else .079,.0005,.003),METAL,0)


def lamp():
    lathe((0,0,0),[(0,.09),(.014,.10),(.023,.075)],INK,"metal")
    tube([(0,.015,0),(.012,.29,0),(.12,.37,-.014)],.008,BRASS,"metal")
    lathe((.12,.30,-.014),[(0,.083),(.014,.077),(.064,.036)],MOSS,"metal")
    lathe((.12,.299,-.014),[(0,.072),(.002,.071)],"#f0dda9","glow")


ASSETS={"desk-inlay":desk_inlay,"laptop":laptop,"dock":dock,"smartphone":smartphone,"telephone":telephone,"handbook":notebook,
       "pen":pen,"hdmi-hub":hdmi,"hdmi-loose":cable,"hdmi-connected":lambda:cable(True),
       "presentation-display":display,"monitor":monitor,"sofa":seat,"armchair":lambda:seat(.90),
       "coffee-table":coffee_table,"plant-broad":plant,"plant-fine":lambda:plant(1),"cabinet":cabinet,
       "pantry-counter":counter,"reception":reception,"espresso":coffee_machine,"mug":mug,
       "printer":printer,"water-cooler":cooler,"planning-board":board,"documents":papers,"reading-lamp":lamp}
selected = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else ASSETS
for name in selected:
    build = ASSETS[name]
    start()
    build()
    save(name)
