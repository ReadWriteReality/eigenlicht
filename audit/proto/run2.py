import sys; sys.path.insert(0,'/home/claude/proto')
from loop_cycles import *
import cv2
W,H=216,270
sc,lm,(hw,hh)=setup(W=W,H=H,spp=32)
wb=np.array([1,.86,.72],np.float32)
def run(px,n=6,g=1.):
    L=np.zeros((H,W,3),np.float32); L[px[1],px[0]]=2500.; tr=[]
    for k in range(n):
        A=render(sc,lm,L); I=A/np.maximum(np.percentile(A,99.3,axis=(0,1)),1e-9); tr.append(I); L=np.maximum(I,0)**g*wb*8
    return tr
starts=[(60,150),(190,20),(20,250),(170,120)]
R=[run(p) for p in starts]
np.save(OUT+'starts.npy',np.array([r[-1] for r in R]))
for k in range(6):
    d=[np.abs(R[i][k]-R[0][k]).mean()/R[0][k].mean() for i in range(1,4)]; print('after',k+1,'passes, difference from start 0:',np.round(d,4),flush=True)
rows=[np.hstack([ (srgb(np.clip(r[k]*wb*.9,0,1))[...,::-1]*255).astype(np.uint8) for k in range(5)]) for r in R]
cv2.imwrite(OUT+'starts.png',np.vstack(rows))
# side views, pane visible
I=R[0][-1]; L=np.maximum(I,0)*wb*8
px=np.ones((H,W,4),np.float32); px[...,:3]=L[::-1]; lm.pixels.foreach_set(px.ravel()); lm.update()
lo=bpy.data.objects['lamp']; lo.visible_camera=True
nt=lo.data.materials[0].node_tree
# seen from the front the pane shows the picture at its own brightness; from the back it throws the gained-up light
em=[n for n in nt.nodes if n.type=='EMISSION'][0]; ti=[n for n in nt.nodes if n.type=='TEX_IMAGE'][0]; mx=[n for n in nt.nodes if n.type=='MIX_SHADER'][0]
em2=nt.nodes.new('ShaderNodeEmission'); em2.inputs[1].default_value=1/8.; nt.links.new(ti.outputs[0],em2.inputs[0]); nt.links.new(em2.outputs[0],mx.inputs[2])
lp=nt.nodes.new('ShaderNodeLightPath'); 
sc.render.resolution_x=480; sc.render.resolution_y=600; sc.cycles.samples=40
cam=sc.camera
import mathutils
for az,el,d in [(-38,6,820),(-62,8,820),(-78,5,760)]:
    a,e=math.radians(az),math.radians(el); at=mathutils.Vector((0,0,.03)); co=mathutils.Vector((math.sin(a)*math.cos(e),math.sin(e),math.cos(a)*math.cos(e)))*d*S+at
    cam.location=co; cam.rotation_mode='QUATERNION'; cam.rotation_quaternion=(at-co).to_track_quat('-Z','Y'); cam.data.angle_y=math.radians(24)
    sc.render.filepath=OUT+'tmp.exr'; bpy.ops.render.render(write_still=True)
    im=bpy.data.images.load(OUT+'tmp.exr',check_existing=False); a_=np.empty(im.size[0]*im.size[1]*4,np.float32); im.pixels.foreach_get(a_); a_=a_.reshape(im.size[1],im.size[0],4)[::-1,:,:3]; bpy.data.images.remove(im)
    save(a_*.95,f'side{abs(az)}.png')
ims=[cv2.imread(OUT+f'side{a}.png') for a in (38,62,78)]; cv2.imwrite(OUT+'sides.png',np.hstack(ims))
