"""pane_check.py: the sheet of glass alone, path traced by Blender Cycles. The answer sheet for pane.wgsl.
python3 bake/pane_check.py out_dir name az el d zoom shiftx shifty [spp] [w h] : slab 190.62 x 238.28 x 4 mm, n 1.52, 0.4 mm bevels (ground), clear float absorption, lamps = the converged picture on its back face.
Reads pic.f16 (432x540 linear rgba half floats, the engine's own picture) and lamp.f32 from $PANE_DUMP (default work/), written by `node bake/pane_look.mjs --dump work --cams ...`. Writes name.npy (linear) and name.png (v0 lens curve).
Environment: FILL share of the layer taken by dies, ROUGH roughness of the bevels, BEVEL=diffuse fully ground bevels, NOVOL no absorption, SIGMA three numbers per mm. The picture side only: LEAK is not in it (multiply by 1 + LEAK mul to compare)."""
import bpy, bmesh, numpy as np, sys, math, os
from mathutils import Matrix, Vector
out,name=sys.argv[1],sys.argv[2]; az,el,d,zoom,sx,sy=map(float,sys.argv[3:9]); spp=int(sys.argv[9]) if len(sys.argv)>9 else 64; W,H=(int(sys.argv[10]),int(sys.argv[11])) if len(sys.argv)>11 else (540,675)
FILL=float(os.environ.get('FILL','0.2')); AT=[float(q) for q in os.environ.get('AT','0,0,20').split(',')]; ROUGH=float(os.environ.get('ROUGH','0.35'))
hw,hh,z0,z1=95.31,119.14,75.,79.
DUMP=os.environ.get('PANE_DUMP',os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','work')); SG=[float(q) for q in os.environ.get('SIGMA','.0048,.0023,.0030').split(',')]
pic=np.frombuffer(open(DUMP+'/pic.f16','rb').read(),np.float16).reshape(540,432,4).astype(np.float32); lamp=np.frombuffer(open(DUMP+'/lamp.f32','rb').read(),np.float32); gain,mul=lamp[720:723],lamp[724:727]
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
im=bpy.data.images.new('pic',432,540,float_buffer=True,alpha=True); im.colorspace_settings.name='Non-Color'; q=pic[::-1].copy(); q[...,3]=1; im.pixels.foreach_set(q.ravel()); im.update()
def mat(n): m=bpy.data.materials.new(n); m.use_nodes=True; m.node_tree.nodes.clear(); return m,m.node_tree.nodes,m.node_tree.links
def glass(n,rough):
    m,N,L=mat(n); o=N.new('ShaderNodeOutputMaterial'); g=N.new('ShaderNodeBsdfGlass'); g.inputs['IOR'].default_value=1.52; g.inputs['Roughness'].default_value=rough; g.inputs['Color'].default_value=(1,1,1,1); L.new(g.outputs[0],o.inputs['Surface'])
    v=N.new('ShaderNodeVolumeAbsorption'); v.inputs['Density'].default_value=SG[0]; v.inputs['Color'].default_value=(0,1-SG[1]/SG[0],1-SG[2]/SG[0],1); L.new(v.outputs[0],o.inputs['Volume']); return m
me=bpy.data.meshes.new('slab'); bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=(2*hw,2*hh,z1-z0),verts=bm.verts); bmesh.ops.translate(bm,vec=(0,0,(z0+z1)/2),verts=bm.verts)
bmesh.ops.bevel(bm,geom=list(bm.edges),offset=.4,segments=1,profile=.5,affect='EDGES'); bm.normal_update()
for f in bm.faces: f.material_index=0 if max(abs(c) for c in f.normal)>.999 else 1
bm.to_mesh(me); ob=bpy.data.objects.new('slab',me); sc.collection.objects.link(ob); me.materials.append(glass('polished',0)); me.materials.append(glass('ground',ROUGH))
if os.environ.get('BEVEL')=='diffuse':                 # a fully ground bevel: whatever arrives, on either side, leaves in all directions, half of it back, half of it through
    m,N,L=mat('ground2'); o=N.new('ShaderNodeOutputMaterial'); t=N.new('ShaderNodeBsdfTranslucent'); t.inputs[0].default_value=(1,1,1,1); r_=N.new('ShaderNodeBsdfDiffuse'); r_.inputs[0].default_value=(1,1,1,1); x_=N.new('ShaderNodeMixShader'); x_.inputs[0].default_value=float(os.environ.get('THROUGH','.5')); L.new(r_.outputs[0],x_.inputs[1]); L.new(t.outputs[0],x_.inputs[2]); L.new(x_.outputs[0],o.inputs['Surface']); me.materials[1]=m
    if not os.environ.get('NOVOL'): v=N.new('ShaderNodeVolumeAbsorption'); v.inputs['Density'].default_value=SG[0]; v.inputs['Color'].default_value=(0,1-SG[1]/SG[0],1-SG[2]/SG[0],1); L.new(v.outputs[0],o.inputs['Volume'])
if os.environ.get('NOVOL'):
    for m in me.materials:
        for n_ in list(m.node_tree.nodes):
            if n_.type=='VOLUME_ABSORPTION': m.node_tree.nodes.remove(n_)
def layer(n,z,front):
    v=[(-hw+.4,-hh+.4,z),(hw-.4,-hh+.4,z),(hw-.4,hh-.4,z),(-hw+.4,hh-.4,z)]; m2=bpy.data.meshes.new(n); m2.from_pydata(v,[],[(0,1,2,3)]); o2=bpy.data.objects.new(n,m2); sc.collection.objects.link(o2)
    m,N,L=mat(n); o=N.new('ShaderNodeOutputMaterial'); geo=N.new('ShaderNodeNewGeometry'); mp=N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value=(1.00205/(2*hw),1.00205/(2*hh),0); mp.inputs['Location'].default_value=(.5,.5,0); L.new(geo.outputs['Position'],mp.inputs['Vector'])
    t=N.new('ShaderNodeTexImage'); t.image=im; t.extension='CLIP'; L.new(mp.outputs[0],t.inputs[0]); e=N.new('ShaderNodeEmission'); clear=N.new('ShaderNodeBsdfTransparent'); clear2=N.new('ShaderNodeBsdfTransparent'); mix=N.new('ShaderNodeMixShader'); add=N.new('ShaderNodeAddShader'); L.new(geo.outputs['Backfacing'],mix.inputs[0])
    if front: L.new(t.outputs[0],e.inputs[0]); clear.inputs[0].default_value=(1-FILL,)*3+(1,); L.new(e.outputs[0],add.inputs[0]); L.new(clear.outputs[0],add.inputs[1]); L.new(add.outputs[0],mix.inputs[1]); L.new(clear2.outputs[0],mix.inputs[2])
    else:
        vm=N.new('ShaderNodeVectorMath'); vm.operation='MULTIPLY'; vm.inputs[1].default_value=tuple(float(x) for x in mul); L.new(t.outputs[0],vm.inputs[0]); L.new(vm.outputs[0],e.inputs[0]); L.new(e.outputs[0],add.inputs[0]); L.new(clear.outputs[0],add.inputs[1]); L.new(add.outputs[0],mix.inputs[2]); L.new(clear2.outputs[0],mix.inputs[1])
    L.new(mix.outputs[0],o.inputs['Surface']); m2.materials.append(m)
layer('lamps, glass side',z0+.01,True); layer('lamps, hand side',z0-.01,False)
a,e=math.radians(az),math.radians(el); at=Vector(AT); eye=at+Vector((math.sin(a)*math.cos(e),math.sin(e),math.cos(a)*math.cos(e)))*d
z=(eye-at).normalized(); x=Vector((0,1,0)).cross(z).normalized(); y=z.cross(x); cd=bpy.data.cameras.new('c'); cam=bpy.data.objects.new('c',cd); sc.collection.objects.link(cam); cam.matrix_world=Matrix(((x.x,y.x,z.x,eye.x),(x.y,y.y,z.y,eye.y),(x.z,y.z,z.z,eye.z),(0,0,0,1))); sc.camera=cam
cd.sensor_fit='VERTICAL'; cd.angle_y=math.radians(20); cd.clip_start=1; cd.clip_end=5000
r=sc.render; r.engine='CYCLES'; r.resolution_x=round(W*zoom); r.resolution_y=round(H*zoom); r.resolution_percentage=100; k=1/zoom
r.use_border=True; r.use_crop_to_border=True; r.border_min_x=max(0,(sx-k+1)/2); r.border_max_x=min(1,(sx+k+1)/2); r.border_min_y=max(0,(sy-k+1)/2); r.border_max_y=min(1,(sy+k+1)/2)
c=sc.cycles; c.samples=spp; c.use_denoising=False; c.max_bounces=c.glossy_bounces=c.transmission_bounces=c.transparent_max_bounces=c.diffuse_bounces=96; c.volume_bounces=0; c.use_adaptive_sampling=False; c.sample_clamp_indirect=0; c.pixel_filter_type='BOX'; c.film_exposure=1; c.blur_glossy=0; c.caustics_reflective=c.caustics_refractive=True; r.threads_mode='FIXED'; r.threads=2
sc.world=bpy.data.worlds.new('w'); sc.world.use_nodes=True; sc.world.node_tree.nodes['Background'].inputs[1].default_value=0
sc.view_settings.view_transform='Raw'; r.image_settings.file_format='OPEN_EXR'; r.image_settings.color_depth='32'; r.filepath=f'{out}/{name}.exr'; bpy.ops.render.render(write_still=True)
im2=bpy.data.images.load(f'{out}/{name}.exr'); w2,h2=im2.size; px=np.empty(w2*h2*4,np.float32); im2.pixels.foreach_get(px); px=px.reshape(h2,w2,4)[::-1,:,:3]; np.save(f'{out}/{name}.npy',px)
def show(c,ex=.92):
    c=np.maximum(c,0)/gain*np.array([1,.86,.72])*ex; c=np.where(c<.72,c,.72+.28*(1-np.exp(-(c-.72)/.28))); s=np.where(c<.0031308,12.92*c,1.055*np.maximum(c,1e-6)**(1/2.4)-.055); return (np.clip(s,0,1)*255+.5).astype(np.uint8)
from PIL import Image; Image.fromarray(show(px)).save(f'{out}/{name}.png'); print('[check]',name,px.shape,'max',px.max())
