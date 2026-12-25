"""The pearl of EIGENLICHT as a formula: tools/ring.py's baroque pearl (MIT, Maxim Esipov) with the waist lifted and levelled on the lamp side and six dimples taken out there, so that the lower swelling holds one whole image."""
import json, numpy as np
C=json.load(open('/home/claude/jw/consts.json')); DROP=(8,14,25,29,13,26); G=np.array([g for i,g in enumerate(C['g']) if i not in DROP]); PC=np.array(C['PC']); PS=np.array(C['PS']); SHIFT,DEPTH=.26,.80
def radius(d):
    x,y,z=d.T; k=np.clip((x+.80)/.62,0,1); k=k*k*(3-2*k); u=(y-.20-.16*x+.10*np.sin(4*x)-SHIFT*(1-k))/.15; r=1-.150*(DEPTH+(1-DEPTH)*k)*np.exp(-u*u)*(.45+.55*z)
    for g in G: r=r+g[4]*np.exp(-((d-g[:3])**2).sum(1)/g[3]**2)
    r=r+.006*np.sin(17*y+7*x+2*np.sin(5*x))*np.exp(-((y-.38)/.34)**2)+.012*np.sin(6*x+1)*np.sin(7*y-2*z); w=np.maximum(-z,0); return r*(1-.30*w*w/(w+.12))                       # flat underneath, without a crease at the equator
def surface(d): return PC+PS*d*radius(d)[:,None]
def implicit(p): q=(p-PC)/PS; l=np.linalg.norm(q,axis=1); return l-radius(q/l[:,None])
def normal(p,h=.02):
    e=np.eye(3)*h; g=np.stack([implicit(p+e[i])-implicit(p-e[i]) for i in range(3)],1); return g/np.linalg.norm(g,axis=1,keepdims=True)
def sphere(n):
    V=np.array([[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]],float); F=np.array([[0,2,4],[2,1,4],[1,3,4],[3,0,4],[2,0,5],[1,2,5],[3,1,5],[0,3,5]])
    for _ in range(n):
        idx={}; V=list(map(tuple,V)); N=[]
        def mid(a,b):
            k=(min(a,b),max(a,b))
            if k not in idx: v=np.array(V[a])+np.array(V[b]); v/=np.linalg.norm(v); idx[k]=len(V); V.append(tuple(v))
            return idx[k]
        for a,b,c in F.tolist(): ab,bc,ca=mid(a,b),mid(b,c),mid(c,a); N+=[[a,ab,ca],[b,bc,ab],[c,ca,bc],[ab,bc,ca]]
        V=np.array(V); F=np.array(N)
    return V,F
if __name__=='__main__':
    import sys,os; os.chdir('/home/claude/src/lace-glove-webgpu'); sys.path.insert(0,'tools'); import ring as RG
    for i,(q,r) in enumerate(RG.prongs):
        s=[]; 
        for j in (6,9,11,13): f=implicit(q[j][None])[0]*np.linalg.norm(PS*.6); s.append(round(float(f-r[j] if j<13 else f-.72),2))
        print('prong',i,'gap along it (mm, <0 = touches)',s)
    V,F=sphere(5); print(len(V),len(F)); p=surface(V); L=np.load('/home/claude/eigen/work/ring_lod.npz')['pearl_hi_p']; e=implicit(L.astype(float))*6.5; print('moved against the shipped mesh, mm: min/max',e.min().round(2),e.max().round(2))
