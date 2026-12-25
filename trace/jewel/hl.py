import numpy as np, sys
W,H=2160,2700; a=np.fromfile('/home/claude/jw/box/shots/hi_hero.f32',np.float32).reshape(H,W,4)[...,:3]
import re
# pearl silhouette in the picture: from the formula
sys.path.insert(0,'/home/claude/jw'); import shape as SH, json
from scipy.spatial import ConvexHull; from matplotlib.path import Path
m=json.load(open('/home/claude/dl/glove/scene.json')); M=np.array(m['ring'][0]).reshape(4,4).T; V,F=SH.sphere(5); P=SH.surface(V)@M[:3,:3].T+M[:3,3]
HH=np.tan(np.radians(10))*(750.7-75); HW=HH*.8; k=(750.7-75)/(750.7-P[:,2]); uv=np.stack([P[:,0]*k/HW*.5+.5,-P[:,1]*k/HH*.5+.5],1); h=uv[ConvexHull(uv).vertices]; print('pearl on the picture: u',uv[:,0].min().round(4),uv[:,0].max().round(4),'v',uv[:,1].min().round(4),uv[:,1].max().round(4))
y,x=np.mgrid[0:H,0:W]; q=np.stack([(x+.5)/W,(y+.5)/H],-1).reshape(-1,2); inside=Path((h-h.mean(0))*.94+h.mean(0)).contains_points(q).reshape(H,W)
L=(a/np.array([1.64,1.075,.78])*np.array([1,.86,.72])*.92)@np.array([.2126,.7152,.0722]); L=np.where(inside,L,0)
import cv2
for s in (0,2,4,8): 
    B=cv2.GaussianBlur(L.astype(np.float32),(0,0),s) if s else L; j=np.unravel_index(B.argmax(),B.shape); print('blur',s,'px of 2160: brightest',round(float(B.max()),2),'at uv',((j[1]+.5)/W).round(4),((j[0]+.5)/H).round(4),'px at 1080x1350',(j[1]/2).round(1),(j[0]/2).round(1))
c=a[1050:1250,1520:1720]; 
