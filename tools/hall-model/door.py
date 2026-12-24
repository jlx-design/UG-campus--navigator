# Entrance wall of the Jean Nelson Aka design, drawn from scratch (no photo pixels).
from PIL import Image, ImageDraw, ImageFilter
W,H=1368,1016; im=Image.new('RGB',(W,H),'#d9ccb2'); d=ImageDraw.Draw(im)
d.rectangle((0,H-46,W,H),fill='#a5613c')
FR='#4a2a2c'; GL='#20242a'
def window(x0,y0,x1,y1,n):
    d.rectangle((x0-8,y0-8,x1+8,y1+8),fill=FR); w=(x1-x0)/n
    for i in range(n):
        a=x0+i*w; d.rectangle((a+7,y0+6,a+w-7,y1-6),fill=GL); d.line((a+7,(y0+y1)/2,a+w-7,(y0+y1)/2),fill=FR,width=9)
        for k in range(1,5): d.line((a+7+k*(w-14)/5,y0+6,a+7+k*(w-14)/5,y1-6),fill='#6d6663',width=2)
window(260,40,820,250,4); window(890,40,1090,250,1)
def door(x0,y0,x1,y1):
    d.rectangle((x0-12,y0-12,x1+12,y1),fill=FR); d.rectangle((x0+6,y0+4,x1-6,y0+80),fill=GL); m=(x0+x1)/2
    for a,b in ((x0,m),(m,x1)):
        d.rectangle((a+16,y0+112,b-16,y1-190),fill='#2b3038'); d.rectangle((a+16,y1-165,b-16,y1-26),fill='#5a3436')
        d.polygon([(a+16,y0+300),(b-16,y0+150),(b-16,y0+200),(a+16,y0+350)],fill='#3a414b')
    d.line((m,y0+92,m,y1),fill='#2c1719',width=6)
    for s in (-1,1): d.rectangle((m+s*18-4,y1-300,m+s*18+4,y1-215),fill='#c9c5bd')
door(420,500,700,H-46); door(770,500,1050,H-46)
im=im.filter(ImageFilter.GaussianBlur(.8)).resize((684,508),1); im.save('jna-door.jpg',quality=92)
