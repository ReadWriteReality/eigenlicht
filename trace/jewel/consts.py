"""Everything about the ring that is a formula in the MIT-licensed tools/ring.py, as short tables for jewel.js. Prints JSON."""
import sys,os,json; os.chdir('/home/claude/src/lace-glove-webgpu'); sys.path.insert(0,'tools')
import numpy as np, ring as RG
r4=lambda a,n=4: np.round(np.asarray(a,float),n).tolist()
# pearl: named swellings and dimples + the 24 random ones of default_rng(12)
G=[([-.50,.72,.6],.36,.070),([.50,.74,.55],.30,.065),([.05,.95,.4],.3,.045),([.55,.30,.75],.24,.055),([.04,.60,.8],.15,-.070),([-.34,.36,.87],.12,-.055),([.30,.50,.85],.10,-.060),([-.12,.82,.6],.11,-.045),([-.62,.22,.75],.14,-.04),
   ([.15,-.40,.8],.50,.065),([-.30,-.62,.72],.16,-.055),([.48,-.60,.64],.14,-.045),([.62,-.10,.75],.17,-.030),([-.55,-.35,.75],.2,-.022)]
rg=np.random.default_rng(12)
for _ in range(24):
    c=[rg.uniform(-.75,.75), rg.uniform(-.55,.85) if rg.random()<.35 else rg.uniform(.10,.85), rg.uniform(.45,.95)]; w=rg.uniform(.065,.150); G.append((c,w,(-1 if rg.random()<.68 else .7)*rg.uniform(.12,.24)*w))
out=[]
for c,w,a in G: c=np.array(c)/np.linalg.norm(c); out.append(r4([*c,w,a],5))
def mine(d):
    x,y,z=d.T; r=1-.150*np.exp(-((y-.20-.16*x+.10*np.sin(4*x))/.15)**2)*(.45+.55*z)
    for g in out: r=r+g[4]*np.exp(-((d-np.array(g[:3]))**2).sum(1)/g[3]**2)
    r=r+.006*np.sin(17*y+7*x+2*np.sin(5*x))*np.exp(-((y-.38)/.34)**2)+.012*np.sin(6*x+1)*np.sin(7*y-2*z); return np.where(z<0,r*(1+.30*z),r)
d=np.random.default_rng(0).normal(size=(5000,3)); d/=np.linalg.norm(d,axis=1,keepdims=True); print('pearl formula error',np.abs(mine(d)-RG.pearl_dir(d)).max(),file=sys.stderr)
# gold: rim (closed), prongs, supports as chains of capsules; shank section tables over the angle
def resample(P,rad,n):
    P=np.asarray(P); s=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]); t=np.linspace(0,s[-1],n); return np.stack([np.interp(t,s,P[:,i]) for i in range(3)]+[np.interp(t,s,rad)],1)
rim=np.concatenate([RG.rim_pts,np.full((49,1),.74)],1); pr=[np.concatenate([q,r[:,None]],1) for q,r in RG.prongs]; sp=[resample(q,r,3) for q,r in RG.sup]
A=np.linspace(0,np.pi,33); hw=RG.PCH(A,[0,.5,.85,1.2,1.7,2.3,np.pi],[.92,1.00,1.20,1.62,1.42,1.12,1.02]); ht=RG.PCH(A,[0,.5,.9,1.45,2.2,np.pi],[1.0,1.1,1.15,1.0,.92,.90]); rk=RG.PCH(A,[0,.34,.6,.95,1.35,1.9],[3.0,2.95,2.3,1.15,.32,0])
C=dict(PC=r4(RG.PC),PS=r4(RG.PS),R=RG.R,ZC=RG.ZC,ZR=RG.ZR,RX=RG.RX,g=out,rim=r4(rim,3),prongs=[r4(p,3) for p in pr],sup=[r4(p,3) for p in sp],hw=r4(hw,3),ht=r4(ht,3),rk=r4(rk,3))
s=json.dumps(C,separators=(',',':')); print(len(s),'bytes',file=sys.stderr); open('/home/claude/jw/consts.json','w').write(s)
# how good is the simplified gold?
from sdf import smin
def gold2(p):
    x,y,z=p.T; q_=np.clip((RG.ZR-2.0-z)/9.,0,1); x=x*(1+(RG.R/RG.RX-1)*q_*q_*(3-2*q_)); zz=z-RG.ZC; ang=np.arctan2(np.abs(x),zz); rr=np.hypot(x,zz)
    s=np.clip((np.radians(74)-ang)/np.radians(50),0,1); s=.35*s*s*(3-2*s)+.65*s; c=3.55*s; h=np.interp(ang,A,hw); t=np.interp(ang,A,ht); Rk=RG.R+np.interp(ang,A,rk)
    a=(rr-Rk)/t; b=np.abs(np.abs(y)-c)/h; b2=np.abs(y)/(h+c); b=np.where(c<h*.8,np.minimum(b,b2),b); k=(np.abs(a)**2.9+b**2.9)**(1/2.9); d=(k-1)*np.minimum(t,h)*.85; d=np.where(ang<.42,np.maximum(d,(.42-ang)*rr),d)
    d=smin(d,RG.tube(p,rim[:,:3],rim[:,3]),1.1)
    for q in pr: d=smin(d,RG.tube(p,q[:,:3],q[:,3]),.8); d=smin(d,np.linalg.norm(p-q[-1,:3],axis=1)-.72,.25)
    for q in sp: d=smin(d,RG.tube(p,q[:,:3],q[:,3]),.8)
    return d
L=np.load('/home/claude/eigen/work/ring_lod.npz')['gold_hi_p'].astype(float); e=gold2(L); print('simplified gold: distance at the mesh vertices',np.percentile(e,[1,10,50,90,99]).round(3),file=sys.stderr)
