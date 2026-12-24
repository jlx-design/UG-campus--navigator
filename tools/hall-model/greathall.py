# The Great Hall, shaped from the owner's photos (front, corners, portico). Sizes judged from doors and people; the back is a guess.
from kit import *
W=12.2; D=26.0; top=11.2
f=Face((-W,0),(W,0)); c=W
cl=[(c-8.85+i*1.38,c-7.9+i*1.38,9.75,10.75,'win') for i in range(13)]; sm=[(x-.35,x+.35,z,z+.75,'win') for x in (1.35,2*W-1.35) for z in (5.6,9.6)]
f.wall(0,top,cl+sm)
for fa in (Face((W,0),(W,-D)),Face((-W,-D),(-W,0))): fa.wall(0,top,[(3.2+i*1.5,4.2+i*1.5,9.75,10.75,'win') for i in range(13)])
Face((W,-D),(-W,-D)).wall(0,top,[(c-8.85+i*1.38,c-7.9+i*1.38,9.75,10.75,'win') for i in range(13)])
B,z=hip(-W,W,-D,0,top,7.2,(11.6,12.4),1.7,.45,.5)
cyl(0,-D/2,z-.3,z+.5,.95,CREAM,8,.75); cyl(0,-D/2,z+.5,z+.8,.9,CREAM,8,.9); cyl(0,-D/2,z+.8,z+1.7,.6,CREAM,10,.15); cyl(0,-D/2,z+1.7,z+2.9,.03,TRIM,5)
# side aisles with a falling roof
for k in (-1,1):
    a,b=sorted((k*W,k*(W+3.6))); Face((a,-3),(b,-3)).wall(0,6.2); Face((b,-D+2),(a,-D+2)).wall(0,6.2)
    fa=Face((b,-3),(b,-D+2)) if k>0 else Face((a,-D+2),(a,-3)); fa.wall(0,6.2,[(1.5+i*2.4,2.4+i*2.4,3.9,4.7,'win') for i in range(8)]); x=k*W; y=k*(W+4.6)
    quad(P(y,6.0,-2),P(y,6.0,-D+1),P(x,7.9,-D+1),P(x,7.9,-2),TILE,6); quad(P(y,5.7,-2),P(x,7.6,-2),P(x,7.9,-2),P(y,6.0,-2),TRIM); quad(P(y,5.7,-2),P(y,5.7,-D+1),P(y,6,-D+1),P(y,6,-2),TRIM); quad(P(y,5.7,-2),P(y,5.7,-D+1),P(x,7.6,-D+1),P(x,7.6,-2),TRIM)
    for o in (-3,-D+2): tri(P(x,6.2,o),P(k*(W+3.6),6.2,o),P(x,7.6,o),WALL)
P0_=len(T)
# portico: solid ends, three tall bays between round columns
Q=9.3; po=5.6; h=7.4; bw=5.8
fl=.55                                                                     # floor level, reached by steps
for a,b in ((-Q,-bw),(bw,Q)):
    Face((a,po),(b,po)).wall(0,h)
for s in (-bw,bw): quad(P(s,0,po),P(s,0,1.2),P(s,h,1.2),P(s,h,po),WALL)
for fa in (Face((Q,po),(Q,0)),Face((-Q,0),(-Q,po))): fa.wall(0,h)
for s in (-Q,Q): tri(P(s,h,po),P(s,h,0),P(s,8.9,0),WALL)
bk=Face((-bw,1.2),(bw,1.2)); xs=(-3.9,0,3.9)
bk.wall(fl,h,[(bw+x-1.05,bw+x+1.05,fl,3.3,'door') for x in xs]+[(bw+x+d-.42,bw+x+d+.42,5.3,5.95,'win') for x in xs for d in (-1.15,0,1.15)])
box(-bw,bw,0,fl,0,po,STONE); quad(P(-bw,h,po),P(bw,h,po),P(bw,h,1.2),P(-bw,h,1.2),WALL)
F=Face((-bw,po),(bw,po)); F.bar(0,2*bw,5.75,6.0,-.45,0,WALL); F.bar(0,2*bw,7.0,h,-.45,0,WALL)
for x in (-1.95,1.95): cyl(x,po-.45,fl,h,.42,WALL,24)
for x0,x1 in ((0,3.5),(4.2,7.4),(8.1,11.6)):
    F.q(x0,x1,6,7,-.5,DARK)
    for i in range(int((x1-x0)/.19)+1): F.q(x0+i*.19,x0+i*.19+.06,6,7,-.2,TRIM)
    for z in (6.05,6.5,6.95): F.bar(x0,x1,z-.05,z+.05,-.3,-.16,TRIM)
for x in xs: pic(bk.p(bw+x-.42,4.05,.05),bk.p(bw+x+.42,4.05,.05),bk.p(bw+x+.42,4.89,.05),bk.p(bw+x-.42,4.89,.05),8/16,8/16,12/16,12/16)
pic(bk.p(bw-1.1,3.42,.1),bk.p(bw+1.1,3.42,.1),bk.p(bw+1.1,3.88,.1),bk.p(bw-1.1,3.88,.1),0,2/16,8/16,4/16)
pic(F.p(bw-1.25,5.05,-.3),F.p(bw+1.25,5.05,-.3),F.p(bw+1.25,5.6,-.3),F.p(bw-1.25,5.6,-.3),8/16,2/16,1,4/16)
lean(-Q,Q,po+1.1,0,h-.35,9.0)
for i in range(4): box(-bw-1-i*.4,bw+1+i*.4,0,fl-.14*i+.0 if i else fl,po,po+.6+.4*i,STONE)
# the outer side has the same portico, without the boards and plaques
for t in list(T[P0_:]):
    if t[12]==2: continue
    r=list(t)
    for i in (0,3,6): r[i]=-t[i]; r[i+1]=-D-t[i+1]
    T.append(r)
    if len(T)>200000: break
# low covered walks either side
for k in (-1,1):
    a,b=sorted((k*(W+3.6),k*(W+20))); f=Face((a,-4),(b,-4)); f.wall(0,3.4,[(1.2+i*2.7,2.4+i*2.7,.5 if i%2 else 1.1,2.8,'shut') for i in range(6)])
    Face((b,-10),(a,-10)).wall(0,3.4,[(1.2+i*2.7,2.4+i*2.7,1.1,2.7,'shut') for i in range(6)]); e=k*(W+20); (Face((e,-4),(e,-10)) if k>0 else Face((e,-10),(e,-4))).wall(0,3.4,[(2.4,3.6,1.1,2.7,'shut')])
    for s in [a+1.2+i*2.95 for i in range(6)]: cyl(s,-1.4,0,3.0,.17,WALL,14)
    quad(P(a-.2,3.1,-.8),P(b+.8,3.1,-.8),P(b+.8,5.2,-7),P(a-.2,5.2,-7),TILE,6); quad(P(a-.2,3.0,-10.8),P(b+.8,3.0,-10.8),P(b+.8,5.2,-7),P(a-.2,5.2,-7),TILE,6)
    quad(P(a-.2,2.85,-.8),P(b+.8,2.85,-.8),P(b+.8,3.1,-.8),P(a-.2,3.1,-.8),TRIM); quad(P(a-.2,2.85,-.8),P(b+.8,2.85,-.8),P(b+.8,3.35,-4),P(a-.2,3.35,-4),TRIM); ridge(P(a,5.2,-7),P(b+.8,5.2,-7)); tri(P(e,3.4,-4),P(e,3.4,-10),P(e,5,-7),WALL)
# bell tower, slightly tapered
ts,to,h0,h1=-23.5,9.0,4.3,3.75; Ht=33.0; tz=[0,Ht]
def tp(i,z): r=h0+(h1-h0)*z/Ht; return [(ts-r,to+r),(ts+r,to+r),(ts+r,to-r),(ts-r,to-r)][i%4]
for i in range(4):
    quad((*tp(i,0),0),(*tp(i+1,0),0),(*tp(i+1,Ht),Ht),(*tp(i,Ht),Ht),WALL)
    for z in np.arange(4.5,31,3.3):
        a,b=np.array(tp(i,z)),np.array(tp(i+1,z)); m=(a+b)/2; u=(b-a)/np.linalg.norm(b-a); nn=np.array((-u[1],u[0])); p=lambda x,zz,d:(*(m+u*x+nn*d),zz)
        quad(p(-.3,z,.03),p(.3,z,.03),p(.3,z+.62,.02),p(-.3,z+.62,.02),DARK); quad(p(-.38,z-.09,.09),p(.38,z-.09,.09),p(.38,z,.09),p(-.38,z,.09),WALL)
r=h1+.35; box(ts-r,ts+r,Ht,Ht+.35,to-r,to+r,WALL)
for f in faces(ts-r,ts+r,to-r,to+r):
    f.bar(0,2*r,Ht+1.5,Ht+1.75,-.25,.02,WALL)
    for i in range(9): x=i*2*r/8; f.bar(max(0,x-.16),min(2*r,x+.16),Ht+.35,Ht+1.5,-.25,0,WALL)
    f.q(0,2*r,Ht+.35,Ht+1.5,-.3,DARK)
k=2.9
for f in faces(ts-k,ts+k,to-k,to+k):
    f.wall(Ht+.3,Ht+7.2); f.bar(0,2*k,Ht+6.9,Ht+7.2,0,.2,WALL)
    pic(f.p(.55,Ht+2.0,.06),f.p(2*k-.55,Ht+2.0,.06),f.p(2*k-.55,Ht+6.7,.06),f.p(.55,Ht+6.7,.06),8/16,4/16,12/16,8/16)
hip(ts-k,ts+k,to-k,to+k,Ht+7.2,2.3,(2.7,2.7),.9,.4,.3); cyl(ts,to,Ht+9.6,Ht+11.4,.06,TRIM,6)
bake('greathall')
