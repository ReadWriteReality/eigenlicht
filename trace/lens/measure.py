"""measure.py png...: black level, code values used, banding along dark gradients, mean of the hand. Works on the 8-bit picture (what the eye gets)."""
import sys; sys.path.insert(0,'/home/claude/eigen/trace/lens'); from lib import *; import cv2
for f in sys.argv[1:]:
    im=cv2.imread(f)[...,::-1].astype(int); m=im.max(-1); hand=m>8
    print(f.split('/')[-1], im.shape[:2]); print('  pure #000 share %.3f   share with code 1..3 %.4f'%((m==0).mean(),((m>0)&(m<=3)).mean()))
    print('  hand (max>8): share %.3f mean code %s  mean linear %s'%(hand.mean(), im[hand].mean(0).round(1), lin(im[hand]/255).mean(0).round(4)))
    print('  255s: %.5f  >=250: %.5f'%((m==255).mean(),(m>=250).mean()))
