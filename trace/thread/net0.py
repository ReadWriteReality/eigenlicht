import numpy as np, cv2
TALL=1.24
def warp_std(q,w=97.):
    x,y=q[:,0],q[:,1]; k=2*np.pi/w
    f=lambda a,b,c: np.sin(a*k*x+b*y/17.+c); g=lambda a,b,c: np.sin(a*k*x+b*y/4.+c)
    return np.column_stack([.42*f(3,1,0)+.20*f(7,-2.3,1)+.08*f(15,5.1,2)+.04*g(29,1.1,3)+.02*g(41,-2.2,.4), .42*f(2,1.4,2)+.20*f(9,1.7,4)+.08*f(13,-4.3,5)+.04*g(23,1.4,1)+.02*g(37,2.6,2.4)])
from scipy.special import erf
PULL={'dorsal':[], 'palmar':[(np.array([113.,143.]),np.radians(-47),7.5,34.,.85),(np.array([158.,142.]),np.radians(-17),5.,40.,.6)]}
SIZE={'dorsal':225.280710100629,'palmar':195.66148188416219}; PITCH={'dorsal':.80,'palmar':.92*.92}
def warp(q,piece):
    q=q+1.7*warp_std(q)
    for c_,a_,wd,ln,m_ in PULL[piece]:
        d_=np.array([np.cos(a_),np.sin(a_)]); k_,t_=(q-c_)@d_,(q-c_)@np.array([-d_[1],d_[0]]); q=q+d_*(m_*wd*.886*erf(k_/wd)*np.exp(-(t_/ln)**4))[:,None]
    return q
def net(piece):
    w=SIZE[piece]; p=PITCH[piece]; dy=p*1.5/np.sqrt(3)*TALL; nx,ny=int(w/p)+3,int(w/dy)+3; i,j=np.meshgrid(np.arange(nx),np.arange(ny),indexing='ij'); i,j=i.ravel(),j.ravel(); cx=(i+.5*(j%2))*p; cy=j*dy; R=p/np.sqrt(3); ang=np.radians([30,90,150,210,270,330]); out=[]
    for a,b in ((0,5),(0,1),(1,2)):
        A=np.column_stack([cx+R*np.cos(ang[a]),cy+R*TALL*np.sin(ang[a])]); B=np.column_stack([cx+R*np.cos(ang[b]),cy+R*TALL*np.sin(ang[b])]); out.append((warp(A,piece),warp(B,piece)))
    return i,j,out
if __name__=='__main__':
    for piece in ('dorsal','palmar'):
        c=np.load(f'{piece}_cov.npy'); s=SIZE[piece]; ppm=4096/s; i,j,W=net(piece)
        x0,y0,n,z=(1500,1500,260,4) if piece=='dorsal' else (1900,1800,260,4)
        im=cv2.cvtColor(cv2.resize(c[y0:y0+n,x0:x0+n],None,fx=z,fy=z,interpolation=cv2.INTER_CUBIC),cv2.COLOR_GRAY2BGR)
        for (A,B),col in zip(W,((0,0,255),(0,255,0),(255,128,0))):
            a=(A*ppm-[x0,y0])*z; b=(B*ppm-[x0,y0])*z; m=((a>0)&(a<n*z)).all(1)
            for p,q in zip(a[m],b[m]): cv2.line(im,tuple(p.astype(int)),tuple(q.astype(int)),col,1,cv2.LINE_AA)
        cv2.imwrite(f'net_{piece}.png',im)
