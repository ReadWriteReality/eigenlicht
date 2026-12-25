"""The same hand, the same lamp, another renderer: Blender Cycles, a path tracer that knows nothing of tables, matrices or loops.
Lamp = the pane at z = 75 mm, 12 x 15 tents (a 12 x 15 picture, linearly interpolated, flat beyond the outermost centres). No other light."""
import sys, numpy as np, bpy, math, time; sys.path[:1]=['/home/claude/proto']; import loop_cycles as L
t=int(sys.argv[1]); spp=int(sys.argv[2]); W,H=432,540; key={0:0,5:12}[t]; out='/home/claude/eigen/audit/data/'
sc=L.setup(key=key,W=W,H=H,spp=spp) or bpy.context.scene; sc=bpy.context.scene
lamp=np.fromfile(f'{out}lamp_{t}.f32',np.float32).reshape(-1,4)[:180,:3].reshape(15,12,3)
im=bpy.data.images.new('tents',12,15,alpha=False,float_buffer=True); im.colorspace_settings.name='Non-Color'; px=np.ones((15,12,4),np.float32); px[...,:3]=lamp[::-1]; im.pixels.foreach_set(px.ravel()); im.update()
for m in bpy.data.materials:
    if m.name=='lamp':
        for n in m.node_tree.nodes:
            if n.type=='TEX_IMAGE': n.image=im; n.interpolation='Linear'; n.extension='EXTEND'
def fit(A): return 1.9-A+3.5*(A-.8)**2                 # Cycles' own fit: d = radius / (4 pi s)
alb=(.80,.50,.38); d=(1.0,.42,.22)
b=bpy.data.materials['skin'].node_tree.nodes['Principled BSDF']; b.subsurface_method='BURLEY'; b.inputs['Subsurface Weight'].default_value=1; b.inputs['Subsurface Scale'].default_value=.001; b.inputs['Subsurface Radius'].default_value=tuple(4*math.pi*fit(a)*q for a,q in zip(alb,d)); b.inputs['Specular IOR Level'].default_value=0.; b.inputs['Roughness'].default_value=1.
b=bpy.data.materials['nail'].node_tree.nodes['Principled BSDF']; b.inputs['Subsurface Weight'].default_value=0
c=sc.cycles; c.use_denoising=False; c.sample_clamp_indirect=0; c.max_bounces=6; c.diffuse_bounces=4; c.transparent_max_bounces=16; c.blur_glossy=0; c.pixel_filter_type='BOX'; c.use_adaptive_sampling=False
T=time.time(); sc.render.filepath=f'{out}cycles_{t}.exr'; bpy.ops.render.render(write_still=True); r=bpy.data.images.load(sc.render.filepath); a=np.empty(W*H*4,np.float32); r.pixels.foreach_get(a); np.save(f'{out}cycles_{t}.npy',a.reshape(H,W,4)[::-1,:,:3]); print('cycles',t,spp,'spp',round(time.time()-T),'s')
