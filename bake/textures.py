"""Lace maps -> one grey picture each: coverage on top, height below (lossy WebP touches luma only, so the two never bleed into each other)."""
import cv2, numpy as np, os
D='/home/claude/dl/glove/'; O='../data/'
def pack(n,w,out,q=88):
    im=cv2.imread(D+n+'.webp',cv2.IMREAD_UNCHANGED); h=int(round(im.shape[0]*w/im.shape[1])); c,a=[cv2.resize(im[:,:,i],(w,h),interpolation=cv2.INTER_AREA) if w<im.shape[1] else im[:,:,i] for i in (0,3)]
    g=np.vstack([c,a]); cv2.imwrite(O+out,cv2.cvtColor(g,cv2.COLOR_GRAY2BGR),[cv2.IMWRITE_WEBP_QUALITY,q]); b=cv2.imread(O+out,0); print(out,g.shape,round(os.path.getsize(O+out)/1e6,2),'MB, mean abs err',np.abs(b.astype(int)-g).mean().round(2))
for n in ('dorsal','palmar'): pack(n,2048,f'lace_{n}.webp',86); pack(n,4096,f'lace_{n}_hq.webp',80)
pack('ruffle',2048,'lace_ruffle.webp',86); pack('band',1024,'lace_band.webp',86)
im=cv2.imread(D+'skin.webp'); im=cv2.resize(im,(1024,1024)); cv2.imwrite(O+'skin.webp',im,[cv2.IMWRITE_WEBP_QUALITY,90]); print('skin',os.path.getsize(O+'skin.webp')/1e6)
