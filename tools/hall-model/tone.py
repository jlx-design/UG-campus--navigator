import numpy as np, cv2, sys
W=int(sys.argv[1]); H=W*660//1584
a=np.fromfile(sys.argv[4],np.float32).reshape(H,W,3)*float(sys.argv[2])
a=(a*(2.51*a+.03))/(a*(2.43*a+.59)+.14)
b=(np.clip(a,0,1)**(1/2.2)*255).astype(np.uint8)[...,::-1]
b=cv2.fastNlMeansDenoisingColored(b,None,5,6,5,17)
cv2.imwrite(sys.argv[3],b,[1,93])
