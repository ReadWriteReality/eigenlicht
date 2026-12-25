import json,sys,subprocess,numpy as np
sys.path.insert(0,'/tmp/pane'); azs=[-76,-80,-82,-83,-84,-84.8,-85.4,-85.7,-85.9,-86.05,-86.2,-86.35,-86.6,-87,-87.6,-88.5,-90,-93]
cams=[]
for g in (1,0):
    for a in azs: cams.append(dict(n=f'g{g}_{-a:06.2f}'.replace('.','_'),az=a,el=5,d=860,set={'glassOn':g}))
if len(sys.argv)<2: print(json.dumps(cams)); sys.exit()
W,H=map(int,sys.argv[2].split('x')); S='/tmp/pane/snap/work/'; tag=sys.argv[1]
def rd(n): return np.frombuffer(open(f'{S}{tag}_{n}.f16','rb').read(),np.float16).reshape(H,W,4).astype(np.float32)[...,:3]
g=np.frombuffer(open(f"{S}{tag}_{cams[0]['n']}.lamp",'rb').read(),np.float32)[720:723]
print(' az    light of the pane (row H*.45..H*.6, sum over x, mm x display white)   widest run above .05 (px)   peak')
for a in azs:
    k=f'{-a:06.2f}'.replace('.','_'); A,B=rd('g1_'+k)/g,rd('g0_'+k)/g; D=(A-B)[int(.45*H):int(.6*H)]; mm=2*860*np.tan(np.radians(10))/H; l=D@np.array([.2126,.7152,.0722]); r=l.mean(0); print('%7.2f  R %6.2f G %6.2f B %6.2f   width %3d   peak %.2f'%(a,*(D.sum(1).mean(0)*mm),(r>.05).sum(),r.max()))
