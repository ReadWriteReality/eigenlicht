"""dof_truth.py tag: my depth of field against the average over the pupil (truth.mjs). Prints errors, writes a side by side and a difference picture"""
import sys; sys.path.insert(0,'/home/claude/eigen/trace/lens'); from curves import *; import subprocess, json
tag=sys.argv[1] if len(sys.argv)>1 else 't_ring'; j=json.load(open(ROOT+tag+'.json')); w,h=j['w'],j['h']
for k in ['rgba','aux','pic0']: np.fromfile(f'{ROOT}{tag}.{k}.f32','f4').astype('f2').tofile(f'{ROOT}{tag}.{k}.f16')
r=subprocess.run(['node','/home/claude/eigen/trace/lens/bench.mjs','--jobs','/dev/stdin'],input=json.dumps([{"out":tag+"_mine","src":tag,"raw":1,"set":{"aperture":j["aperture"]/11,"focus":j['focus']}},{"out":tag+"_pin","src":tag,"raw":1,"set":{"aperture":0}}]),capture_output=True,text=True); print([l for l in (r.stdout+r.stderr).split('\n') if 'gpu]' in l or 'mine' in l][:4])
g=np.array(j['gain']); T=np.fromfile(ROOT+tag+'.truth.f32','f4').reshape(h,w,3)/g*W*.92; M,Pn=[np.fromfile(ROOT+tag+f'_{k}.raw.f32','f4').reshape(h,w,4)[...,:3] for k in ('mine','pin')]
e=lambda a,b: np.sqrt(((film(np.maximum(a,0))-film(np.maximum(b,0)))**2).mean())
print('rms (after the curve)  pinhole vs truth %.4f   mine vs truth %.4f   ratio %.2f   mean light: truth %.4f mine %.4f pin %.4f'%(e(Pn,T),e(M,T),e(M,T)/e(Pn,T),T.mean(),M.mean(),Pn.mean()))
b=lambda a:(srgb(np.clip(hp(a,film,.12),0,1))[...,::-1]*255+.5).astype('u1'); d=np.clip(.5+(film(np.maximum(M,0))-film(np.maximum(T,0)))*3,0,1)[...,::-1]*255
cv2.imwrite('/home/claude/eigen/shots/lens_truth.png',np.hstack([b(T),b(M),d.astype('u1')]))
