"""Concept proof: the screen is the only lamp and it shows what the camera sees. Iterate render->lamp and look."""
import bpy, numpy as np, sys, os, time, math, json
sys.path.insert(0,'/home/claude/proto')
from decode import *
OUT='/home/claude/proto/out/'; os.makedirs(OUT,exist_ok=True)
S=0.001
def setup(key=0,z0=75.,W=216,H=270,spp=32,tex_size=2048):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc=bpy.context.scene
    def mkmesh(name,P,N,F,uv=None,mat=None):
        me=bpy.data.meshes.new(name); me.vertices.add(len(P)); me.vertices.foreach_set('co',(P*S).astype(np.float32).ravel())
        me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.astype(np.int32).ravel())
        me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,3,dtype=np.int32)); 
        me.update(calc_edges=True)
        if uv is not None:
            l=me.uv_layers.new(name='uv'); l.data.foreach_set('uv',np.stack([uv[F.ravel(),0],1-uv[F.ravel(),1]],1).astype(np.float32).ravel())
        me.polygons.foreach_set('use_smooth',np.ones(len(F),bool))
        me.normals_split_custom_set_from_vertices(N.astype(np.float32))
        o=bpy.data.objects.new(name,me); sc.collection.objects.link(o)
        if mat: me.materials.append(mat)
        return o
    def tex(name):
        p=f'{OUT}{name}_{tex_size}.png'
        if not os.path.exists(p):
            import cv2
            im=cv2.imread(f'{D}{name}.webp',cv2.IMREAD_UNCHANGED)       # b g r a = z y x w
            h=int(im.shape[0]*tex_size/im.shape[1]); im=cv2.resize(im,(tex_size,h),interpolation=cv2.INTER_AREA)
            cov=im[:,:,0]; cv2.imwrite(p,cov)
        i=bpy.data.images.load(p); i.colorspace_settings.name='Non-Color'; return i
    def princ(name,**k):
        m=bpy.data.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
        for a,v in k.items(): b.inputs[a.replace('_',' ')].default_value=v
        return m
    skin=princ('skin',Base_Color=(.80,.50,.38,1),Roughness=.42,Subsurface_Weight=1.,Subsurface_Radius=(1.,.35,.18),Subsurface_Scale=.0045,Specular_IOR_Level=.4)
    def lace(name,t,thr=(.93,.90,.86,1)):
        m=bpy.data.materials.new(name); m.use_nodes=True; nt=m.node_tree; nt.nodes.clear()
        out=nt.nodes.new('ShaderNodeOutputMaterial'); mix=nt.nodes.new('ShaderNodeMixShader'); tr=nt.nodes.new('ShaderNodeBsdfTransparent')
        d=nt.nodes.new('ShaderNodeBsdfDiffuse'); tl=nt.nodes.new('ShaderNodeBsdfTranslucent'); mm=nt.nodes.new('ShaderNodeMixShader'); mm.inputs[0].default_value=.35
        d.inputs[0].default_value=thr; tl.inputs[0].default_value=thr
        im=nt.nodes.new('ShaderNodeTexImage'); im.image=t; im.extension='REPEAT'
        nt.links.new(im.outputs[0],mix.inputs[0]); nt.links.new(tr.outputs[0],mix.inputs[1]); nt.links.new(d.outputs[0],mm.inputs[1]); nt.links.new(tl.outputs[0],mm.inputs[2])
        nt.links.new(mm.outputs[0],mix.inputs[2]); nt.links.new(mix.outputs[0],out.inputs[0]); return m
    gold=princ('gold',Base_Color=(1.0,.70,.29,1),Metallic=1.,Roughness=.16)
    pearl=princ('pearl',Base_Color=(.93,.88,.82,1),Roughness=.22,Coat_Weight=1.,Coat_Roughness=.05,Subsurface_Weight=.4,Subsurface_Radius=(1,.9,.8),Subsurface_Scale=.002)
    nailm=princ('nail',Base_Color=(.86,.60,.54,1),Roughness=.12,Subsurface_Weight=.5,Subsurface_Radius=(1.,.4,.3),Subsurface_Scale=.002,Coat_Weight=.6)
    T={n:tex(n) for n in ['dorsal','palmar','ruffle','band']}
    # one skin mesh
    P=[];N=[];F=[];o=0
    for n in ['skinD','skinP','skinA']:
        m=mesh(n); p,q,_=pose('skin',key); P.append(p[m['vid']]);N.append(q[m['vid']]);F.append(m['index']+o);o+=len(m['vid'])
    # weld by pool id
    ids=np.concatenate([mesh(n)['vid'] for n in ['skinD','skinP','skinA']]); p,q,_=pose('skin',key)
    FF=ids[np.concatenate(F)]; mkmesh('skin',p,q,FF,None,skin)
    for n,t in [('gloveD','dorsal'),('gloveP','palmar'),('fold','palmar'),('ruffle','ruffle'),('band','band')]:
        m=mesh(n); p,q,_=pose(m['pool'],key); mkmesh(n,p[m['vid']],q[m['vid']],m['index'],m['uv'],lace(n,T[t]))
    m=mesh('nail'); p,q,_=pose('nail',key); mkmesh('nail',p[m['vid']],q[m['vid']],m['index'],None,nailm)
    M=ring(key)
    for n,mt in [('gold',gold),('pearl',pearl)]:
        m=mesh(n); mkmesh(n,m['position']@M[:3,:3].T+M[:3,3],m['normal']@M[:3,:3].T,m['index'],None,mt)
    # camera
    cam=bpy.data.cameras.new('cam'); co=bpy.data.objects.new('cam',cam); sc.collection.objects.link(co); sc.camera=co
    dist=750.7; co.location=(0,0,dist*S); cam.sensor_fit='VERTICAL'; cam.angle_y=math.radians(20); cam.clip_start=.01
    # lamp: the screen. Every pixel sits where the camera ray through it crosses z0
    hh=math.tan(math.radians(10))*(dist-z0); hw=hh*W/H
    lm=bpy.data.images.new('lamp',W,H,alpha=False,float_buffer=True); lm.colorspace_settings.name='Non-Color'
    mt=bpy.data.materials.new('lamp'); mt.use_nodes=True; nt=mt.node_tree; nt.nodes.clear()
    out=nt.nodes.new('ShaderNodeOutputMaterial'); em=nt.nodes.new('ShaderNodeEmission'); ti=nt.nodes.new('ShaderNodeTexImage'); ti.image=lm; ti.interpolation='Linear'; ti.extension='EXTEND'
    nt.links.new(ti.outputs[0],em.inputs[0]); geo=nt.nodes.new('ShaderNodeNewGeometry'); mx=nt.nodes.new('ShaderNodeMixShader'); tr=nt.nodes.new('ShaderNodeBsdfTransparent')
    nt.links.new(geo.outputs['Backfacing'],mx.inputs[0]); nt.links.new(em.outputs[0],mx.inputs[1]); nt.links.new(tr.outputs[0],mx.inputs[2]); nt.links.new(mx.outputs[0],out.inputs[0])
    me=bpy.data.meshes.new('lamp'); v=np.array([[-hw,-hh,z0],[-hw,hh,z0],[hw,hh,z0],[hw,-hh,z0]])*S; me.from_pydata(v.tolist(),[],[(0,1,2,3)]); u=me.uv_layers.new(name='uv')
    for i,c in enumerate([(0,0),(0,1),(1,1),(1,0)]): u.data[i].uv=c
    me.materials.append(mt); lo=bpy.data.objects.new('lamp',me); sc.collection.objects.link(lo); lo.visible_camera=False; lo.visible_diffuse=True
    # normal check: must face -z
    me.update(); 
    if me.polygons[0].normal.z>0: me.flip_normals()
    w=bpy.data.worlds.new('w'); w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=0; sc.world=w
    r=sc.render; r.engine='CYCLES'; r.resolution_x=W; r.resolution_y=H; r.resolution_percentage=100; r.film_transparent=False
    c=sc.cycles; c.device='CPU'; c.samples=spp; c.use_denoising=True; c.denoiser='OPENIMAGEDENOISE'; c.max_bounces=5; c.diffuse_bounces=2; c.transparent_max_bounces=12; c.caustics_reflective=False; c.caustics_refractive=False; c.sample_clamp_indirect=6
    r.threads_mode='FIXED'; r.threads=2
    sc.view_settings.view_transform='Raw'; r.image_settings.file_format='OPEN_EXR'; r.image_settings.color_depth='32'
    return sc,lm,(hw,hh)
def render(sc,lm,lamp):
    H,W=lamp.shape[:2]
    if lm.size[0]!=W: lm.scale(W,H)
    px=np.ones((H,W,4),np.float32); px[...,:3]=lamp[::-1]; lm.pixels.foreach_set(px.ravel()); lm.update()
    p=OUT+'tmp.exr'; sc.render.filepath=p; bpy.ops.render.render(write_still=True)
    im=bpy.data.images.load(p,check_existing=False); a=np.empty(im.size[0]*im.size[1]*4,np.float32); im.pixels.foreach_get(a); a=a.reshape(im.size[1],im.size[0],4)[::-1,:,:3].copy(); bpy.data.images.remove(im); return a
def srgb(x): x=np.clip(x,0,1); return np.where(x<=.0031308,12.92*x,1.055*x**(1/2.4)-.055)
def save(a,name):
    import cv2; cv2.imwrite(OUT+name,(srgb(a)[...,::-1]*255+.5).astype(np.uint8))
