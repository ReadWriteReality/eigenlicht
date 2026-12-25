import json,sys,numpy as np
azs=[round(-40-0.1*i,2) for i in range(12)]
cams=[dict(n='s%02d'%i,az=a,el=5.0,d=850) for i,a in enumerate(azs)]
if len(sys.argv)<2: print(json.dumps(cams)); sys.exit()
W,H=540,675; S='/tmp/pane/snap/work/'; F=[np.frombuffer(open(f'{S}shim_{c["n"]}.f16','rb').read(),np.float16).reshape(H,W,4).astype(np.float32)[...,:3].mean(-1) for c in cams]
def orb(az,el,d,at=(0,0,20)):
    a,e=np.radians([az,el]); at=np.array(at,float); eye=at+d*np.array([np.sin(a)*np.cos(e),np.sin(e),np.cos(a)*np.cos(e)]); z=(eye-at)/d; x=np.cross([0,1,0],z); x/=np.linalg.norm(x); return eye,x,np.cross(z,x),-z
def proj(c,p): eye,x,y,f=c; v=np.array(p,float)-eye; w=v@f; t=np.tan(np.radians(10)); return ((v@x)/w/t/(W/H)*.5+.5)*W,(.5-.5*(v@y)/w/t)*H
for name,pts,ax in (('top line',[(x,119.0,79) for x in (-60,-30,10,40,70)],0),('bottom line',[(x,-119.0,79) for x in (10,30,50,60)],0),('far edge lines',[(95.2,y,77) for y in (-80,-50,60,90)],1),('near edge',[(-95.3,y,77) for y in (-100,-60,0,60)],1)):
    for p in pts:
        v=[]
        for c,I in zip(cams,F):
            u=proj(orb(c['az'],c['el'],c['d']),p); X,Y=int(round(u[0])),int(round(u[1])); r=9 if name=='near edge' else 6
            v.append(I[Y-r:Y+r+1,X-2:X+3].sum(0).mean() if ax==0 else I[Y-2:Y+3,X-r:X+r+1].sum(1).mean())
        v=np.array(v); k=np.polyfit(range(12),v,2); d=v-np.polyval(k,range(12)); print(f'{name:15s}{str(p):22s} light {v.mean():.3f}   flicker rms {100*d.std()/v.mean():.1f} %  worst {100*abs(d).max()/v.mean():.1f} %')
