"""crop.py in.png x y w h scale out.png"""
import cv2,sys; f,x,y,w,h,s,o=sys.argv[1],*map(int,sys.argv[2:6]),float(sys.argv[6]),sys.argv[7]; i=cv2.imread(f)[y:y+h,x:x+w]; cv2.imwrite(o,cv2.resize(i,None,fx=s,fy=s,interpolation=cv2.INTER_CUBIC))
