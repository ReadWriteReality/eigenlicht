import numpy as np, cv2, scipy.fft as F, time
for n,size in (('dorsal',225.280710100629),('palmar',195.66148188416219)):
    t=time.time(); nx=np.load(f'{n}_nx.npy').astype(np.float32); ny=np.load(f'{n}_ny.npy').astype(np.float32); ppm=4096/size
    a=-(nx/255-.5)*2; b=-(ny/255-.5)*2      # gx/n , gy/n
    a[np.abs(a)<.006]=0; b[np.abs(b)<.006]=0
    k=np.sqrt(np.maximum(1-a*a-b*b,.02)); gx,gy=a/k,b/k       # slope mm/mm
    # Poisson with DCT; the map was made with central differences of a blurred height
    div=np.zeros_like(gx); div+= (np.roll(gx,-1,1)-np.roll(gx,1,1))*.5; div+=(np.roll(gy,-1,0)-np.roll(gy,1,0))*.5; div/=ppm
    N=4096; D=F.dctn(div,type=2,workers=2); w=np.sin(np.pi*np.arange(N)/N).astype(np.float32)**2; den=-(w[None]+w[:,None]).astype(np.float32); den2=-(2-2*np.cos(np.pi*np.arange(N)/N)); den=(den*0.85+0.15*(den2[None]+den2[:,None])).astype(np.float32); den[0,0]=1; D/=den; D[0,0]=0
    H=F.idctn(D,type=2,workers=2).astype(np.float32)
    c=np.load(f'{n}_cov.npy'); bg=cv2.GaussianBlur((c<3).astype(np.float32),(0,0),2); H-=np.median(H[c<3]); print(n,H.min(),H.max(),np.percentile(H,[1,50,99]),round(time.time()-t,1))
    np.save(f'{n}_H.npy',H)
H=np.load('dorsal_H.npy'); x0,y0,n,z=1500,1500,260,4
u=cv2.resize(H[y0:y0+n,x0:x0+n],None,fx=z,fy=z,interpolation=cv2.INTER_CUBIC); lo,hi=np.percentile(u,[1,99.5]); print(lo,hi); cv2.imwrite('H_d.png',(np.clip((u-lo)/(hi-lo),0,1)*255).astype(np.uint8))
