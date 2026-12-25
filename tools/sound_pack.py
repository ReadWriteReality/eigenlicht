"""sound_pack.py: the measured room and the curves of the first tone, small enough to carry.
work/sound/room.f32 (3 x 180 x 180) and stand.f32 (20 instants x 180 x rgb), from tools/sound_room.mjs, if they are there  ->  tools/sound_room.npz, float16: what tools/sound_render.py works from, so the score can be made again without a GPU
tools/sound_room.npz + work/sound/first.npz (from tools/sound_render.py)  ->  data/score.js, 8 bits a number: what src/modules/sound.js plays from"""
import numpy as np, base64, json, os
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); W=R+'/work/sound/'; NPZ=R+'/tools/sound_room.npz'
if os.path.exists(W+'room.f32') and os.path.exists(W+'stand.f32'):
    A=np.fromfile(W+'room.f32',np.float32).reshape(3,180,180).astype(float); S=np.fromfile(W+'stand.f32',np.float32).reshape(20,180,3).astype(float)
    for c in range(3): A[c]/=np.abs(np.linalg.eigvals(A[c])).max()          # so that the photograph comes back exactly as strong as it went in
    np.savez_compressed(NPZ,A=(A*4).astype(np.float16),S=(S/S[0].sum()*180).astype(np.float16))
Z=np.load(NPZ); A=Z['A'].astype(float)/4; S=Z['S'].astype(float)/180
w=S.mean((0,1)); w/=w.sum(); M=np.einsum('c,cij->ij',w,A); M/=np.abs(np.linalg.eigvals(M)).max(); ev=np.sort(np.abs(np.linalg.eigvals(M)))[::-1]
lit=np.where(S.sum(2).max(0)>S.sum(2).max()*2e-4)[0]                        # places of the glass that ever hold light: only these have a string
q=np.sqrt(np.maximum(M[lit],0)); m=q.max(); U=np.round(q/m*255).astype(np.uint8); b=lambda a: base64.b64encode(a.tobytes()).decode()        # square root coding: small numbers matter
D=dict(note='measured by tools/sound_room.mjs, packed by tools/sound_pack.py. room: light sent from place j of the glass that comes back to lit place i, sqrt coded',cols=12,rows=15,lit=lit.tolist(),scale=float(m*m),second=round(float(ev[1]),4),room=b(U))
if os.path.exists(W+'first.npz'): F=np.load(W+'first.npz'); D['first']=dict(note='the first tone of the film, 50 numbers a second from 2 s on: level of the three lamps (dB*3+270), spacing (log2(Hz/.05)*6000), share the room hears (dB*2.5+225), way from the middle to its place (%)',rate=50,at=2,n=int(F['level'].shape[1]),level=b(F['level']),space=b(F['space'].astype('<u2')),send=b(F['send']),side=b(F['side']))
s='export default '+json.dumps(D,separators=(',',':'))+';\n'; open(R+'/data/score.js','w').write(s)
V=(U/255.*m)**2; x=np.zeros(180); x[62]=1; y=np.zeros(180); y[150]=1; o=[]
for k in range(1,17):
    for z in (x,y): t=V@z; z[:]=0; z[lit]=t/t.sum()
    if k in(1,2,4,8,16): o.append((k,round(float(np.abs(x-y).sum()/2),4)))
v=np.linalg.eig(M); v=v[1][:,np.argmax(np.abs(v[0]))].real; v/=v.sum(); print('lit places',len(lit),'| second/first eigenvalue',ev[1].round(4),'| 8-bit chord vs exact',np.abs(x-v).sum().round(4),'| two starts by pass',o,'| score.js',len(s),'bytes','with first tone' if 'first' in D else '')
