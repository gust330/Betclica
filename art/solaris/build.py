"""Blender 5.2. Run with blender -b --python art/solaris/build.py from the repository root."""
import bpy, math, random
from math import sin, cos, pi, tau
from mathutils import Vector
from pathlib import Path
out=Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene
sc.render.engine='CYCLES'
sc.cycles.samples=16
sc.cycles.use_denoising=True
sc.render.film_transparent=True
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGBA'
sc.render.resolution_percentage=100
sc.view_settings.view_transform='AgX'
sc.view_settings.look='AgX - Very High Contrast'
sc.world=bpy.data.worlds.new("Sky")
sc.world.use_nodes=True
sc.world.node_tree.nodes.get('Background').inputs[0].default_value=(.42,.51,.68,1)
sc.world.node_tree.nodes.get('Background').inputs[1].default_value=.5

def material(name,color,metal=0.25,rough=.19,glow=0):
    m=bpy.data.materials.new(name)
    m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,1)
    p.inputs['Metallic'].default_value=metal
    p.inputs['Roughness'].default_value=rough
    p.inputs['Coat Weight'].default_value=.28
    p.inputs['Emission Color'].default_value=(*color,1)
    p.inputs['Emission Strength'].default_value=glow
    return m

gold=material("Helios • gilt",(1,.48,.054),.88,.21)
hi=material("Sunrise • pale gold",(1,.73,.26),.8,.18)
bronze=material("Engraved bronze",(.32,.09,.015),.85,.29)
dark=material("Midnight enamel",(.004,.045,.083),.53,.22)
light=material("Starlight",(1,.86,.54),.5,.1,1.2)
gems=[]
for name,rgb in [('Sapphire',(.015,.16,1)),('Emerald',(.008,.63,.18)),('Amethyst',(.56,.022,1)),('Topaz',(1,.30,.012)),('Ruby',(.99,.012,.075)),('Lagoon',(.012,.65,.76))]:
    gems.append([material(name+str(i),tuple(v*k for v in rgb),.45,.16,.4) for i,k in enumerate([.17,.35,.63,.95,1.4])])

def group(name,x=0,y=0):
    global parent
    parent=bpy.data.objects.new(name,None)
    sc.collection.objects.link(parent)
    parent.location=(x,y,0)
    return parent

def finish(o,m,b=0):
    o.parent=parent
    o.data.materials.append(m)
    if b:
        bevel=o.modifiers.new('Polished edge','BEVEL')
        bevel.width=b
        bevel.segments=4
        bevel.harden_normals=True
        o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    return o

def solid(pts,m,z=.1,d=.12,b=.026):
    n=len(pts)
    v=[(x,y,h) for h in (z-d,z) for x,y in pts]
    f=[tuple(reversed(range(n))),tuple(range(n,2*n))]
    f += [(i,(i+1)%n,n+(i+1)%n,i+n) for i in range(n)]
    mesh=bpy.data.meshes.new(m.name)
    mesh.from_pydata(v,[],f)
    o=bpy.data.objects.new(m.name,mesh)
    sc.collection.objects.link(o)
    return finish(o,m,b)

def poly(n,r,phase=pi/2,alt=1):
    return [(cos(phase+i*tau/n)*r*(alt if i%2 else 1),sin(phase+i*tau/n)*r*(alt if i%2 else 1)) for i in range(n)]
def scale(pts,f,x=0,y=0):
    return [(a*f+x,b*f+y) for a,b in pts]
def ball(x,y,z,r,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=24,ring_count=12,radius=r,location=(x,y,z))
    o=finish(bpy.context.object,m)
    for p in o.data.polygons:p.use_smooth=True
    return o
def torus(r,w,z,m,x=0,y=0):
    bpy.ops.mesh.primitive_torus_add(major_radius=r,minor_radius=w,location=(x,y,z),major_segments=64,minor_segments=10)
    o=finish(bpy.context.object,m)
    for p in o.data.polygons:p.use_smooth=True
def gem(pts,index,x=0,y=0,z=.18):
    colors=gems[index]
    for f,h,m in [(1.13,-.09,bronze),(1.105,-.045,hi),(1.06,0,gold),(1.015,.034,bronze)]:
        solid(scale(pts,f,x,y),m,z+h,.11,.025)
    pts=[((a+c)/2,(b+d)/2) if i%2 else (a,b) for i,((a,b),(c,d)) in enumerate(zip([a for a in pts for j in range(2)],[v for k in range(len(pts)) for v in (pts[k],pts[(k+1)%len(pts)])]))]
    n=len(pts)
    v=[(a*k+x,b*k+y,z+h) for k,h in [(1,.04),(.78,.166),(.51,.227)] for a,b in pts]
    faces=[]
    for q in (0,n):
        for i in range(n):
            a=q+i;b=q+(i+1)%n
            faces += [(a,b,b+n),(a,b+n,a+n)] if i%2 else [(a,b,a+n),(b,b+n,a+n)]
    faces.append(tuple(range(n*2,n*3)))
    mesh=bpy.data.meshes.new("Cut")
    mesh.from_pydata(v,[],faces)
    o=bpy.data.objects.new("Brilliant",mesh)
    sc.collection.objects.link(o)
    finish(o,colors[0])
    for m in colors[1:]:mesh.materials.append(m)
    for i,p in enumerate(mesh.polygons):
        p.material_index=(i*3+i//3)%5 if i!=len(faces)-1 else 3
    a,b=pts[2]
    solid(scale(poly(8,.078,pi/2,.27),1,x+.72*a,y+.72*b),light,z+.255,.018,.002)

pieces=[]
for i,name in enumerate(['Safira','Esmeralda','Ametista','Topázio','Rubi','Cálice','Coroa','Sol alado']):
    pieces.append(group(name, (i%4-1.5)*2.25,(.5-i//4)*2.25))
    if i==0:gem([(.88,0),(0,.73),(-.88,0),(0,-.73)],0)
    if i==1:gem([(.78,.51),(.50,.73),(-.50,.73),(-.78,.51),(-.78,-.51),(-.5,-.73),(.5,-.73),(.78,-.51)],1)
    if i==2:gem(poly(6,.86),2)
    if i==3:gem([(.84,-.58),(.82,-.38),(.10,.82),(-.10,.82),(-.82,-.38),(-.84,-.58),(-.68,-.7),(.68,-.7)],3)
    if i==4:gem([(.83,.23),(.52,.67),(-.52,.67),(-.83,.23),(0,-.87)],4)
    if i==5:
        for x in (-.61,.61):
            torus(.284,.069,.04,gold,x,.29)
        for pts in [[(-.53,-.90),(.53,-.90),(.4,-.76),(.16,-.71),(.10,-.51),(.19,-.4),(.05,-.22),(-.05,-.22),(-.19,-.4),(-.10,-.51),(-.16,-.71),(-.40,-.76)],[(-.12,-.36),(.12,-.36),(.42,-.19),(.59,.12),(.72,.76),(-.72,.76),(-.59,.12),(-.42,-.19)]]:
            solid(pts,gold,.17,.3,.06)
        solid([(-.52,.24),(.52,.24),(.62,.54),(-.62,.54)],dark,.18)
        for k in range(-2,3):ball(.22*k,.38,.21,.067,hi)
        for y,w in [(.75,.77),(.6,.7),(-.81,.49),(-.57,.14)]:solid([(-w,y-.06),(w,y-.06),(w,y+.06),(-w,y+.06)],hi,.26)
        gem(poly(4,.25),4,y=.10,z=.23)
    if i==6:
        shape=[(-.70,-.70),(.70,-.70),(.97,.47),(.47,.02),(0,.84),(-.47,.02),(-.97,.47)]
        solid(shape,gold,.18,.26,.055)
        solid(scale(shape,.88),bronze,.20)
        solid(scale(shape,.8),gold,.22)
        for k in (-1,0,1):
            ball(.94*k,.49 if k else .86,.18,.09,hi)
            gem(poly(4,.27 if not k else .142),4 if not k else 5,x=k*.53,y=.05 if not k else -.20,z=.25)
        for y,w in [(-.47,.77),(-.73,.73)]:solid([(-w,y-.06),(w,y-.06),(w,y+.06),(-w,y+.06)],hi,.28)
        for k in range(-4,5):ball(.15*k,-.6,.24,.055,light)
    if i==7:
        solid(poly(24,.81,pi/2,.53),gold,.07,.19)
        for side in (-1,1):
            for j in range(4):
                points=[(.26,-.37+j*.16),(.57,-.41+j*.21),(.84-j*-.065,-.20+j*.255),(.60,-.28+j*.21),(.26,-.14+j*.16)]
                solid([(x*side,y) for x,y in points[::side]],hi if j%2 else gold,.15+.04*j)
        torus(.50,.074,.29,hi)
        gem(poly(12,.414),5,z=.31)
        solid(poly(8,.29,pi/2,.38),light,.57)
    parent.rotation_euler=(.075,.10 if i%2 else -.10,0)

def rig(name,xyz,power,size,col):
    bpy.ops.object.light_add(type='AREA',location=xyz)
    o=bpy.context.object;o.name=name;o.data.energy=power;o.data.shape='DISK';o.data.size=size;o.data.color=col
    o.rotation_euler=(Vector((0,0,0))-o.location).to_track_quat('-Z','Y').to_euler()
rig('Skylight',(-5,5,7),950,4,(1,.89,.73))
rig('Bounce',(5,-3,4),570,3,(.56,.80,1))
rig('Rim',(1,5,2),720,2.1,(1,.68,.33))
bpy.ops.object.camera_add(location=(0,0,15))
cam=bpy.context.object
sc.camera=cam;cam.data.type='ORTHO'
def render(name,w,h,width):
    cam.data.ortho_scale=width
    sc.render.resolution_x=w;sc.render.resolution_y=h
    sc.render.filepath=str(out/(name+'.png'))
    bpy.ops.render.render(write_still=True)
render('jewels',1280,640,9)
for obj in pieces:obj.location.y+=9
group("Solar altar")
def bar(x,y,w,h,z,m):
    solid([(x-w,y-h),(x+w,y-h),(x+w,y+h),(x-w,y+h)],m,z,.09,min(.035,min(w,h)*.8))
for s in (-1,1):
    bar(3.22*s,0,.175,2.74,.01,bronze)
    bar(3.22*s,0,.157,2.70,.065,gold)
    bar(3.22*s,0,.12,2.65,.12,dark)
    for j in (-1,0,1):
        bar((3.22+.087*j)*s,0,.025,2.60,.16,hi if j==0 else gold)
    bar(0,2.68*s,3.37,.135,.04,bronze)
    bar(0,2.68*s,3.34,.10,.10,gold)
    bar(0,2.68*s,3.30,.063,.17,dark)
    for t in (-1,1):
        bar(0,2.68*s+.065*t,3.32,.022,.21,hi)
        a,b=3.22*s,2.68*t
        for y in (2.12,2.24,2.41,2.50):bar(a,y*t,.215,.05,.22,gold)
        solid(scale(poly(8,.34,0,.74),1,a,b),gold,.26)
        gem(poly(4,.178),5,a,b,.30)
        for j in range(12):
            solid(scale(poly(4,.043),1,s*(.36+j*.22),b),hi,.227,.04,.008)
    for j in range(4):
        pts=[(.18,-.21+j*.088),(.65,-.18+j*.116),(1.28+j*.12,.02+j*.104),(.72,-.06+j*.116),(.18,-.08+j*.088)]
        solid([(x*s,y+2.72) for x,y in pts[::s]],gold if j%2 else hi,.27+.04*j)
torus(.326,.067,.41,hi,y=2.76)
gem(poly(12,.27),3,y=2.76,z=.46)
solid(scale(poly(12,.20,pi/2,.38),1,0,2.76),light,.74)
render('frame',1440,1280,7.2)
bpy.ops.wm.save_as_mainfile(filepath=str(out/'Solaris.blend'),compress=True)
