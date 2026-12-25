"""Cycles reference for the jewel: the real hand, the real pane showing the converged picture, a path tracer. ref.py out az el d fov W H spp [mirror|pearl|clay]"""
import sys; sys.path.insert(0,'/home/claude/proto')
from loop_cycles import *
import mathutils
out,az,el,d,fov,W,H,spp=sys.argv[1],*map(float,sys.argv[2:6]),*map(int,sys.argv[6:9]); mode=sys.argv[9] if len(sys.argv)>9 else 'pearl'
at=np.array([float(x) for x in (sys.argv[10].split(',') if len(sys.argv)>10 else (49,22.5,33))])
sc,lm,(hw,hh)=setup(W=432,H=540,spp=spp,tex_size=2048)
B='/home/claude/jw/box/work/'; pic=np.fromfile(B+'pic_0.00.f32',np.float32).reshape(540,432,4)[...,:3]; lamp=np.fromfile(B+'lampdump_0.00.f32',np.float32).reshape(-1,4); mul,gain=lamp[181,:3],lamp[180,:3]
L=np.maximum(pic,0)*mul; px=np.ones((540,432,4),np.float32); px[...,:3]=L[::-1]; lm.pixels.foreach_set(px.ravel()); lm.update()
sc.render.resolution_x=W; sc.render.resolution_y=H; c=sc.cycles; c.samples=spp; c.max_bounces=8; c.diffuse_bounces=3; c.glossy_bounces=5; c.transmission_bounces=6; c.transparent_max_bounces=16; c.caustics_reflective=True; c.sample_clamp_indirect=0
p=bpy.data.materials['pearl'].node_tree.nodes['Principled BSDF']; g=bpy.data.materials['gold'].node_tree.nodes['Principled BSDF']
if mode=='mirror':
    p.inputs['Metallic'].default_value=1; p.inputs['Roughness'].default_value=0.0; p.inputs['Base Color'].default_value=(1,1,1,1); p.inputs['Coat Weight'].default_value=0; p.inputs['Subsurface Weight'].default_value=0; g.inputs['Roughness'].default_value=.02
elif mode=='body':
    p.inputs['Base Color'].default_value=(.93,.88,.82,1); p.inputs['Specular IOR Level'].default_value=0; p.inputs['Coat Weight'].default_value=0; p.inputs['Subsurface Weight'].default_value=1; p.inputs['Subsurface Radius'].default_value=(1,.9,.8); p.inputs['Subsurface Scale'].default_value=.002; p.inputs['Roughness'].default_value=1
elif mode=='pearl':
    p.inputs['Base Color'].default_value=(.93,.88,.82,1); p.inputs['Subsurface Weight'].default_value=1; p.inputs['Subsurface Radius'].default_value=(1,.9,.8); p.inputs['Subsurface Scale'].default_value=.002; p.inputs['Roughness'].default_value=.35; p.inputs['IOR'].default_value=2.2; p.inputs['Coat Weight'].default_value=1; p.inputs['Coat Roughness'].default_value=.04; p.inputs['Coat IOR'].default_value=1.6; g.inputs['Roughness'].default_value=.13
if mode=='mine':
    sys.path.insert(0,'/home/claude/jw'); import shape as SH
    o=bpy.data.objects['pearl']; old=o.data; V,F=SH.sphere(6); P=SH.surface(V); N=SH.normal(P); M=ring(0); P=P@M[:3,:3].T+M[:3,3]; N=N@M[:3,:3].T
    me=bpy.data.meshes.new('pearl2'); me.from_pydata((P*S).tolist(),[],F.tolist()); me.update(); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool)); me.normals_split_custom_set_from_vertices(N.astype(np.float32)); me.materials.append(old.materials[0]); o.data=me
    p.inputs['Base Color'].default_value=(.845,.752,.611,1); p.inputs['Subsurface Weight'].default_value=1; p.inputs['Subsurface Radius'].default_value=(1,.9,.75); p.inputs['Subsurface Scale'].default_value=.0022; p.inputs['Roughness'].default_value=.09; p.inputs['IOR'].default_value=1.82; p.inputs['Coat Weight'].default_value=1; p.inputs['Coat Roughness'].default_value=.05; p.inputs['Coat IOR'].default_value=1.6
    g.inputs['Base Color'].default_value=(1.,.64,.24,1); g.inputs['Roughness'].default_value=.14
cam=sc.camera; a,e=math.radians(az),math.radians(el); A=mathutils.Vector(at.tolist())*S; co=mathutils.Vector((math.sin(a)*math.cos(e),math.sin(e),math.cos(a)*math.cos(e)))*d*S+A
z=(co-A).normalized(); x=mathutils.Vector((0,1,0)).cross(z).normalized(); y=z.cross(x); cam.location=co; cam.rotation_mode='QUATERNION'; cam.rotation_quaternion=mathutils.Matrix((x,y,z)).transposed().to_quaternion(); cam.data.angle_y=math.radians(fov)
if out.startswith('film'):
    co=mathutils.Vector((70,38,300))*S; A=mathutils.Vector((44.5,26,34))*S; z=(co-A).normalized(); x=mathutils.Vector((0,1,0)).cross(z).normalized(); y=z.cross(x); cam.location=co; cam.rotation_quaternion=mathutils.Matrix((x,y,z)).transposed().to_quaternion(); cam.data.angle_y=math.radians(7.5)
sc.render.filepath=OUT+f'tmp_{out}.exr'; t=time.time(); bpy.ops.render.render(write_still=True); print('render',round(time.time()-t,1),'s')
im=bpy.data.images.load(OUT+f'tmp_{out}.exr',check_existing=False); q=np.empty(im.size[0]*im.size[1]*4,np.float32); im.pixels.foreach_get(q); q=q.reshape(im.size[1],im.size[0],4)[::-1,:,:3]
np.save(f'/home/claude/jw/ref_{out}.npy',q)
def curve(x): a=.72; return np.where(x<a,x,a+(1-a)*(1-np.exp(-(x-a)/(1-a))))
v=curve(np.maximum(q,0)/gain*np.array([1,.86,.72])*.92)
import cv2; cv2.imwrite(f'/home/claude/jw/ref_{out}.png',(srgb(v)[...,::-1]*255+.5).astype(np.uint8))
