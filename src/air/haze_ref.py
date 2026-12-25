"""haze_ref.py view[,view] spp width [nohand | shadow]: the lit air traced in three dimensions (haze.c) -> /tmp/airdev/ref/t_<view>.npy, (H, W, variants, 3), airlight per unit of scattering density (mm x radiance).
shadow: the hand throws shadows but does not hide the air behind it (what a flat solution has to match)
variants: 0 isotropic, 1 g = .5, 2 isotropic in a ball of haze (200 mm), 3 g = .5 in the ball"""
import sys,os,math,time,ctypes,subprocess,numpy as np; HERE=os.path.dirname(os.path.abspath(__file__)); sys.path[:0]=[HERE+'/../../bake']; sys.argv,args=sys.argv[:1],sys.argv[1:]
import transport as T
so='/tmp/airdev/libhaze.so'; src=HERE+'/haze.c'
if not os.path.exists(so) or os.path.getmtime(so)<os.path.getmtime(src): subprocess.check_call(['gcc','-O3','-march=native','-ffast-math','-shared','-fPIC',src,'-o',so,'-lm'])
L=ctypes.CDLL(so); ptr=lambda a:a.ctypes.data_as(ctypes.c_void_p); T.L=L; OUT='/tmp/airdev/ref/'
VAR=[(0.,0.),(.5,0.),(0.,200.),(.5,200.)]
orb=lambda az,el,d,at:(np.array([math.sin(math.radians(az))*math.cos(math.radians(el)),math.sin(math.radians(el)),math.cos(math.radians(az))*math.cos(math.radians(el))])*d+at,np.array(at,float))
VIEWS={'hero':(np.array([0,0,750.7]),np.zeros(3)),'pixel':(np.array([0,0,750.7]),np.zeros(3)),'side':orb(-62,7,900,[0,0,20]),'edge':orb(-88,5,860,[0,0,20]),'behind':orb(-142,9,820,[0,0,10]),'s38':orb(-38,7,900,[0,0,20]),'s110':orb(-110,7,860,[0,0,20])}
def lamps(kind):
    pic=np.maximum(np.fromfile(OUT+'pic.f32',np.float32).reshape(540,432,4)[...,:3],0); mul=np.fromfile(OUT+'lamp.f32',np.float32)[724:727]; hw,hh=T.HW,T.HH
    gx,gy=np.meshgrid((np.arange(432)+.5)/432*2*hw-hw,hh-(np.arange(540)+.5)/540*2*hh); dA=(2*hw/432)*(2*hh/540)
    if kind=='pixel': P=np.array([[-52,26,75.]]); w=np.array([-1.]); c=np.array([[900,774,648.]])*math.pi
    else:
        P=np.stack([gx,gy,np.full_like(gx,75.)],-1).reshape(-1,3); c=(pic*mul).reshape(-1,3)*dA; w=np.full(len(P),-1.)
        if kind=='hero': P=np.concatenate([P,np.stack([gx,gy,np.full_like(gx,79.)],-1).reshape(-1,3)]); c=np.concatenate([c,pic.reshape(-1,3)*dA]); w=np.concatenate([w,np.ones(432*540)])
    l=c@np.array([.2126,.7152,.0722])+1e-9; return [np.ascontiguousarray(a,np.float32) for a in (P,w,c,np.cumsum(l)/l.sum())]
def render(v,spp,W,hand=3,seed=1):
    H=W*5//4; e,at=VIEWS[v]; z=e-at; z/=np.linalg.norm(z); x=np.cross([0,1,0],z); x/=np.linalg.norm(x); y=np.cross(z,x); t=math.tan(math.radians(10)); X,Y=np.meshgrid(((np.arange(W)+.5)/W*2-1)*t*.8,(1-(np.arange(H)+.5)/H*2)*t); d=X[...,None]*x+Y[...,None]*y-z; d/=np.linalg.norm(d,axis=-1,keepdims=True); d=np.ascontiguousarray(d.reshape(-1,3),np.float32)
    P,w,c,cdf=lamps(v); g,b=[np.array(a,np.float32) for a in zip(*VAR)]; o=np.empty((H*W,len(VAR),3),np.float32); L.haze(ptr(np.array(e,np.float32)),ptr(d),H*W,spp,ptr(P),ptr(w),ptr(c),ptr(cdf),len(P),ptr(g),ptr(b),len(VAR),int(hand),seed,ptr(o)); return o.reshape(H,W,len(VAR),3)
if __name__=='__main__':
    T.load(0); hand=0 if 'nohand' in args else 1 if 'shadow' in args else 3
    for v in args[0].split(','): t=time.time(); o=render(v,int(args[1]),int(args[2]),hand); np.save(f'{OUT}t_{v}{["_nohand","_shadow","",""][hand]}.npy',o); print(v,round(time.time()-t,1),'s mean',o.mean((0,1,3)).round(2),flush=True)
