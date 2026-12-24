# One small drawn picture sheet for the landmarks (nothing copied from photos): 1024x1024, cells of 64.
from PIL import Image, ImageDraw, ImageFont
import math
S=2; im=Image.new('RGB',(1024*S,1024*S),'#e9e5db'); d=ImageDraw.Draw(im); C=64*S
F=lambda n,b='Sans-Bold': ImageFont.truetype(f'/usr/share/fonts/truetype/dejavu/DejaVu{b}.ttf',n*S)
R=lambda x0,y0,x1,y1:(x0*C,y0*C,x1*C,y1*C)
# lettering round the Balme arch: stretched because the band is unrolled
t='THE   BALME   LIBRARY'; f=F(64); w=d.textlength(t,font=f); L=Image.new('RGB',(int(w)+8,86*S),'#e9e5db'); ImageDraw.Draw(L).text((4,2*S),t,font=f,fill='#1a1715'); im.paste(L.resize((int(12.6*C),int(1.5*C)),1),(int(1.7*C),int(.25*C)))
for box,t in ((R(0,2,8,4),'GREAT HALL'),(R(8,2,16,4),'Established 1948')):
    d.rectangle(box,fill='#17130f'); d.rectangle([box[0]+8,box[1]+8,box[2]-8,box[3]-8],outline='#cfc8b8',width=5); d.text(((box[0]+box[2])/2,(box[1]+box[3])/2),t,font=F(62 if 'G' in t else 50),fill='#efeade',anchor='mm')
# clock face
x0,y0,x1,y1=R(0,4,8,12); d.rectangle((x0,y0,x1,y1),fill='#8d8a82')
for i in range(12):
    for j in range(12):
        if (i+j)%2 and not(1<i<10 and 1<j<10 and (i-5.5)**2+(j-5.5)**2<26): d.rectangle((x0+i*C*8/12+8,y0+j*C*8/12+8,x0+(i+1)*C*8/12-8,y0+(j+1)*C*8/12-8),fill='#4b4a48')
cx,cy=(x0+x1)/2,(y0+y1)/2; r=3.45*C; d.ellipse((cx-r,cy-r,cx+r,cy+r),fill='#f3f1ea',outline='#2a2826',width=14)
for i,n in enumerate(['XII','I','II','III','IIII','V','VI','VII','VIII','IX','X','XI']):
    a=math.radians(i*30); g=Image.new('L',(int(1.5*C),C)); ImageDraw.Draw(g).text((.75*C,.5*C),n,font=F(33,'Serif-Bold'),fill=255,anchor='mm'); g=g.rotate(-i*30,expand=True,resample=3); im.paste('#1c1a19',(int(cx+math.sin(a)*2.75*C-g.width/2),int(cy-math.cos(a)*2.75*C-g.height/2)),g)
for i in range(60): a=math.radians(i*6); d.line([(cx+math.sin(a)*k*C,cy-math.cos(a)*k*C) for k in (3.2,3.36)],fill='#1c1a19',width=7 if i%5 else 14)
for a,l,w in ((300+5,1.7,20),(60,2.5,13)): a=math.radians(a); d.line([(cx-math.sin(a)*.4*C,cy+math.cos(a)*.4*C),(cx+math.sin(a)*l*C,cy-math.cos(a)*l*C)],fill='#111',width=w)
# star panel of the Great Hall tower
x0,y0,x1,y1=R(8,4,12,8); d.rectangle((x0,y0,x1,y1),fill='#e6e2d8'); q=C*4
d.rectangle((x0+q*.05,y0+q*.05,x1-q*.05,y1-q*.05),fill='#6f7783')
for i in range(14):
    for j in range(14):
        if (i*3+j*5)%4<2: a=q*.9/14; d.rectangle((x0+q*.05+i*a+3,y0+q*.05+j*a+3,x0+q*.05+(i+1)*a-3,y0+q*.05+(j+1)*a-3),fill='#dedbd2')
cx,cy=(x0+x1)/2,(y0+y1)/2; r=q*.34; d.ellipse((cx-r,cy-r,cx+r,cy+r),fill='#e9e6dd',outline='#30343c',width=9)
d.polygon([(cx+math.sin(math.radians(i*36))*(r*.86 if i%2==0 else r*.35),cy-math.cos(math.radians(i*36))*(r*.86 if i%2==0 else r*.35)) for i in range(10)],fill='#1b2338')
# round plaque over the hall doors
x0,y0,x1,y1=R(8,8,12,12); d.rectangle((x0,y0,x1,y1),fill='#e6e2d8'); cx,cy=(x0+x1)/2,(y0+y1)/2
for r,c in ((1.8,'#1b1816'),(1.5,'#d9d3c4'),(1.3,'#1b1816')): d.ellipse((cx-r*C,cy-r*C,cx+r*C,cy+r*C),fill=c)
for i in range(4): a=math.radians(45+i*90); d.ellipse((cx+math.cos(a)*.6*C-.42*C,cy+math.sin(a)*.6*C-.42*C,cx+math.cos(a)*.6*C+.42*C,cy+math.sin(a)*.6*C+.42*C),fill='#d9d3c4')
# the door wall of Jean Nelson Aka Hall, and its name board
b=Image.open('jna-door.jpg').resize((8*C,4*C),1); im.paste(b,(0,12*C))
for y,bg,t in ((12,'#5b2a57','JEAN NELSON AKA'),(14,'#24408f','DR. HILLA LIMANN')):
    d.rectangle(R(8,y,16,y+2),fill=bg); d.text((12*C,(y+.62)*C),t,font=F(46,'SansCondensed-Bold'),fill='#f4f1ea',anchor='mm'); d.text((12*C,(y+1.45)*C),'HALL',font=F(62,'SansCondensed-Bold'),fill='#f4f1ea',anchor='mm')
im.resize((1024,1024),1).save('landmarks.jpg',quality=90)
