"""Fast look at what the pearl mirrors, for choosing its relief. mirror.py out az el d fov [drop=i,j,..] [groove=1.0] [W H]"""
import numpy as np, json, sys, cv2
from numba import njit, prange
C=json.load(open('/home/claude/jw/consts.json')); G=np.array(C['g']); PC=np.array(C['PC']); PS=np.array(C['PS'])
m=json.load(open('/home/claude/dl/glove/scene.json')); M=np.array(m['ring'][0]).reshape(4,4).T; FO=np.array(m['focus'][0])
pic=np.fromfile('/home/claude/jw/box/work/pic_0.00.f32',np.float32).reshape(540,432,4)[...,:3]; L=np.fromfile('/home/claude/jw/box/work/lampdump_0.00.f32',np.float32).reshape(-1,4); mul,gain=L[181,:3],L[180,:3]
HH=np.tan(np.radians(10))*(750.7-75); HW=HH*.8
CAPS=np.array([[FO[i],FO[j]] for i,j in [[18,21],[21,24],[27,30],[30,33],[33,35],[9,12],[12,15],[46,49]]])
@njit(fastmath=True)
def rad(x,y,z,G,gr0):
    SH=np.floor(gr0)/100.; gr=gr0-np.floor(gr0); gr=1. if gr<.001 else gr
    k=min(max((x+.80)/.62,0.),1.); k=k*k*(3-2*k); u=(y-.20-.16*x+.10*np.sin(4*x)-SH*(1-k))/.15; r=1-.150*(gr+(1-gr)*k)*np.exp(-u*u)*(.45+.55*z)
    for i in range(len(G)): r+=G[i,4]*np.exp(-((x-G[i,0])**2+(y-G[i,1])**2+(z-G[i,2])**2)/G[i,3]**2)
    r+=.006*np.sin(17*y+7*x+2*np.sin(5*x))*np.exp(-((y-.38)/.34)**2)+.012*np.sin(6*x+1)*np.sin(7*y-2*z)
    return r*(1+.30*z) if z<0 else r
@njit(fastmath=True)
def F(p,PC,PS,G,gr):
    a=(p[0]-PC[0])/PS[0]; b=(p[1]-PC[1])/PS[1]; c=(p[2]-PC[2])/PS[2]; l=np.sqrt(a*a+b*b+c*c); return l-rad(a/l,b/l,c/l,G,gr)
@njit(parallel=True,fastmath=True)
def render(eye,X,Y,Z,tf,W,H,R,T,PC,PS,G,gr,pic,HW,HH,CAPS,ss):
    out=np.zeros((H,W,4))
    for j in prange(H):
        for i in range(W):
            for s in range(ss*ss):
                a=((i+(s%ss+.5)/ss)/W*2-1)*tf*W/H; b=(1-(j+(s//ss+.5)/ss)/H*2)*tf; d=X*a+Y*b-Z; d/=np.sqrt((d*d).sum()); o=R.T@(eye-T); q=R.T@d
                oc=o-PC; t=-(oc*q).sum()-11.; hit=False; pr=1.
                for k in range(90):
                    f=F(o+q*t,PC,PS,G,gr)
                    if f<1e-4: hit=True; break
                    t+=max(f*4.2,2e-4)
                    if t>-(oc*q).sum()+11.: break
                if not hit: continue
                p=o+q*t; n=np.zeros(3); h=1e-3
                for c in range(3):
                    e=np.zeros(3); e[c]=h; n[c]=F(p+e,PC,PS,G,gr)-F(p-e,PC,PS,G,gr)
                n/=np.sqrt((n*n).sum()); r=q-2*(q*n).sum()*n; w=R@p+T; r=R@r; out[j,i,3]+=1
                if r[2]<=.01: continue
                tt=(75-w[2])/r[2]; x=w[0]+r[0]*tt; y=w[1]+r[1]*tt
                if abs(x)>=HW or abs(y)>=HH: continue
                blk=False
                for c in range(len(CAPS)):
                    A=CAPS[c,0,:3]; ba=CAPS[c,1,:3]-A; ap=w-A; bb=(ba*ba).sum(); bl=(ba*r).sum(); u=((ap*ba).sum()-bl*(ap*r).sum())/(bb-bl*bl); u=min(max(u,0.),1.); cc=A+ba*u; t0=((cc-w)*r).sum()
                    if t0>0:
                        z=w+r*t0-cc
                        if np.sqrt((z*z).sum())<CAPS[c,0,3]*(1-u)+CAPS[c,1,3]*u: blk=True
                if blk: out[j,i,0]+=.03; continue
                u=(x/HW*.5+.5)*432-.5; v=(-y/HH*.5+.5)*540-.5; iu=min(max(int(u),0),430); iv=min(max(int(v),0),538); fu=u-iu; fv=v-iv
                out[j,i,:3]+=pic[iv,iu]*(1-fu)*(1-fv)+pic[iv,iu+1]*fu*(1-fv)+pic[iv+1,iu]*(1-fu)*fv+pic[iv+1,iu+1]*fu*fv
    return out/(ss*ss)
def view(az,el,d,fov,at=(49,22,34),W=540,H=675,drop=(),gr=1.,scale=None,ss=2,G0=G,Mx=M):
    a,e=np.radians(az),np.radians(el); at=np.array(at,float); eye=at+d*np.array([np.sin(a)*np.cos(e),np.sin(e),np.cos(a)*np.cos(e)]); Z=(eye-at)/d; X=np.cross([0,1,0],Z); X/=np.linalg.norm(X); Y=np.cross(Z,X)
    g=np.array([q for i,q in enumerate(G0) if i not in drop]); o=render(eye,X,Y,Z,np.tan(np.radians(fov/2)),W,H,Mx[:3,:3].copy(),Mx[:3,3].copy(),PC,PS,g,gr,pic.astype(np.float64),HW,HH,CAPS.astype(np.float64),ss)
    c=o[...,:3]/gain*np.array([1,.86,.72])+o[...,3:]*.05; c=np.clip(c,0,1); c=np.where(c<=.0031308,12.92*c,1.055*c**(1/2.4)-.055); return (c[...,::-1]*255).astype(np.uint8)
if __name__=='__main__':
    ims=[]; add=lambda *a: np.concatenate([G,np.array(a,float).reshape(-1,5)])
    D=(8,14,25,29,13,26)
    for name,az,kw in [('.30 .7',10,dict(drop=D,gr=30.7)),('+belly .05/.38',10,dict(drop=D,gr=30.7,G0=add([-.70,-.30,.65,.38,.05]))),('+belly .05/.55',10,dict(drop=D,gr=30.7,G0=add([-.66,-.30,.69,.55,.05]))),('.30 .6 +belly .04/.3',10,dict(drop=D,gr=30.6,G0=add([-.74,-.15,.65,.3,.04]))),('.27 .7 belly .05/.4 y-.2',10,dict(drop=D,gr=27.7,G0=add([-.72,-.2,.65,.4,.05]))),('.26 .8',10,dict(drop=D,gr=26.8))]:
        i=view(az,3,160,4.6,(46.5,22,34),W=290,H=430,ss=2,**kw); cv2.putText(i,name,(8,20),0,.45,(120,220,255),1,cv2.LINE_AA); ims.append(i)
    cv2.imwrite('/home/claude/jw/mirror.png',np.hstack(ims))
