import sys,json,base64; sys.path.insert(0,'/home/claude/eigen/bake')
import numpy as np
from decode import *
fl=json.load(open('/home/claude/eigen/data/flat.json')); HH=119.14; HW=95.31
R=ring(0)
for n,k in (('gloveD','vD'),('gloveP','vP')):
    m=mesh(n); P,N,_=pose('glove',0); Q=P[m['vid']]; f=np.frombuffer(base64.b64decode(fl[k]),np.uint16).reshape(-1,2)/65535.; F=(f*2-1)*[HW,HH]
    l=(Q-R[:3,3])@R[:3,:3]; s=(np.abs(l[:,1])<3)&(np.hypot(l[:,0],l[:,2]+1.2)<11)
    print(n,s.sum(),'flat x,y of the cloth under the ring: mean',F[s].mean(0).round(1),'y range',F[s,1].min().round(1),F[s,1].max().round(1),'worn mean',Q[s].mean(0).round(1))
def at(y,m): s=np.clip((y+85)/210,0,1); q=np.clip(m*1.55-.55*s,0,1); return q**3*(q*(q*6-15)+10)
for y in (0,20,40,60): print(y,[(m,round(float(at(y,m)),3)) for m in (.5,.6,.7,.75,.8,.85,.9)])
