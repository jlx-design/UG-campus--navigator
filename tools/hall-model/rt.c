#include <stdio.h>
#include <stdlib.h>
#include <math.h>
#include <pthread.h>
typedef struct{float x,y,z;}V;
static inline V add(V a,V b){return (V){a.x+b.x,a.y+b.y,a.z+b.z};}
static inline V sub(V a,V b){return (V){a.x-b.x,a.y-b.y,a.z-b.z};}
static inline V mul(V a,float s){return (V){a.x*s,a.y*s,a.z*s};}
static inline V had(V a,V b){return (V){a.x*b.x,a.y*b.y,a.z*b.z};}
static inline float dot(V a,V b){return a.x*b.x+a.y*b.y+a.z*b.z;}
static inline V cr(V a,V b){return (V){a.y*b.z-a.z*b.y,a.z*b.x-a.x*b.z,a.x*b.y-a.y*b.x};}
static inline V nz(V a){return mul(a,1.f/sqrtf(dot(a,a)+1e-20f));}
typedef struct{V p,e1,e2,col;float mat,uv[6];}T;
typedef struct{V lo,hi;int l,r,s,n;}N;
T*tr;int nt,*id;N*nd;int nn;unsigned char*tex;int TW,TH;
static float comp(V a,int k){return k==0?a.x:k==1?a.y:a.z;}
static void bounds(int i,V*lo,V*hi){T*t=&tr[i];V q[3]={t->p,add(t->p,t->e1),add(t->p,t->e2)};for(int k=0;k<3;k++){lo->x=fminf(lo->x,q[k].x);lo->y=fminf(lo->y,q[k].y);lo->z=fminf(lo->z,q[k].z);hi->x=fmaxf(hi->x,q[k].x);hi->y=fmaxf(hi->y,q[k].y);hi->z=fmaxf(hi->z,q[k].z);}}
static int AX;static int cmp(const void*a,const void*b){T*x=&tr[*(int*)a],*y=&tr[*(int*)b];float u=comp(x->p,AX)*3+comp(x->e1,AX)+comp(x->e2,AX),v=comp(y->p,AX)*3+comp(y->e1,AX)+comp(y->e2,AX);return u<v?-1:u>v;}
static int build(int s,int n){int me=nn++;V lo={1e9,1e9,1e9},hi={-1e9,-1e9,-1e9};for(int i=s;i<s+n;i++)bounds(id[i],&lo,&hi);nd[me]=(N){lo,hi,0,0,s,n};if(n>4){V d=sub(hi,lo);AX=d.x>d.y&&d.x>d.z?0:d.y>d.z?1:2;qsort(id+s,n,sizeof(int),cmp);int l=build(s,n/2),r=build(s+n/2,n-n/2);nd[me].l=l;nd[me].r=r;nd[me].n=0;}return me;}
static int hit(V o,V d,float*tm,int*hi_,float*bu,float*bv,int any){V inv={1/d.x,1/d.y,1/d.z};int st[128],sp=0,found=0;st[sp++]=0;while(sp){N*b=&nd[st[--sp]];float t0=0,t1=*tm;
#define SL(c) {float a=(b->lo.c-o.c)*inv.c,e=(b->hi.c-o.c)*inv.c;t0=fmaxf(t0,fminf(a,e));t1=fminf(t1,fmaxf(a,e));}
SL(x)SL(y)SL(z) if(t0>t1)continue;if(!b->n){st[sp++]=b->l;st[sp++]=b->r;continue;}
for(int i=b->s;i<b->s+b->n;i++){T*t=&tr[id[i]];V p=cr(d,t->e2);float det=dot(t->e1,p);if(fabsf(det)<1e-9f)continue;float f=1/det;V s=sub(o,t->p);float u=dot(s,p)*f;if(u<0||u>1)continue;V q=cr(s,t->e1);float v=dot(d,q)*f;if(v<0||u+v>1)continue;float x=dot(t->e2,q)*f;if(x>1e-3f&&x<*tm){*tm=x;*hi_=id[i];*bu=u;*bv=v;found=1;if(any)return 1;}}}return found;}
static inline float rnd(unsigned*s){*s^=*s<<13;*s^=*s>>17;*s^=*s<<5;return (*s>>8)*(1.f/16777216.f);}
static float h2(float x,float y){float s=sinf(x*127.1f+y*311.7f)*43758.5453f;return s-floorf(s);}
static float vn(float x,float y){float i=floorf(x),j=floorf(y),f=x-i,g=y-j;f=f*f*(3-2*f);g=g*g*(3-2*g);float a=h2(i,j),b=h2(i+1,j),c=h2(i,j+1),e=h2(i+1,j+1);return (a+(b-a)*f)*(1-g)+(c+(e-c)*f)*g;}
static float fbm(float x,float y){float s=0,a=.5f;for(int i=0;i<5;i++){s+=a*vn(x,y);x=x*2.03f+7.1f;y=y*2.03f+3.3f;a*=.5f;}return s;}
static V sky(V d){float z=fmaxf(d.z,0);float k=powf(1-z,3);V c={.19f+.34f*k,.36f+.30f*k,.64f+.16f*k};if(d.z>0.01f){float u=d.x/(d.z+.12f),v=d.y/(d.z+.12f);float n=fbm(u*.9f+3,v*1.6f);float cl=fminf(fmaxf((n-.56f)*4.2f,0),1);V w={.93f,.93f,.95f};c=add(mul(c,1-cl),mul(w,cl));}return c;}
V SUN,CAM,FWD,RT,UP;float F,CX,HY;int W,H,SPP;float*img;
static V albedo(T*t,V p,float u,float v){V c=t->col;int m=(int)t->mat;
 if(m==2){float a=t->uv[0]+(t->uv[2]-t->uv[0])*u+(t->uv[4]-t->uv[0])*v,b=t->uv[1]+(t->uv[3]-t->uv[1])*u+(t->uv[5]-t->uv[1])*v;int x=(int)(a*(TW-1)),y=(int)(b*(TH-1));x=x<0?0:x>=TW?TW-1:x;y=y<0?0:y>=TH?TH-1:y;unsigned char*q=tex+3*(y*TW+x);c=(V){powf(q[0]/255.f,2.2f),powf(q[1]/255.f,2.2f),powf(q[2]/255.f,2.2f)};}
 else if(m==3){float n=fbm(p.x*3,p.y*3+p.z*3);c=mul(c,.85f+.3f*n);}
 else if(m==4){float gx=p.x*3.6f,gy=p.y*3.6f;float row=floorf(gy);gx=gx*.5f+row*.5f;float fx=gx-floorf(gx),fy=gy-row;float e=fminf(fminf(fx,1-fx)*2,fminf(fy,1-fy));c=mul(c,(.8f+.35f*h2(floorf(gx),row))*(e<.08f?.6f:1));}
 else if(m==5){c=mul(c,.8f+.35f*fbm(p.x*9,p.y*9)+.3f*(h2(floorf(p.x*30),floorf(p.y*30))-.5f));}
 else if(m==6){float row=p.z*3.1f;c=mul(c,(row-floorf(row)<.22f?.55f:1)*(.8f+.4f*h2(floorf((p.x+p.y)*3),floorf(row))));}
 else if(m==0){c=mul(c,.95f+.09f*fbm((p.x+p.y)*1.3f,p.z*1.3f));}
 return c;}
static V trace(V o,V d,unsigned*s){V acc={0,0,0},thr={1,1,1};for(int depth=0;depth<4;depth++){float tm=1e9;int i=-1;float u,v;if(!hit(o,d,&tm,&i,&u,&v,0)){acc=add(acc,had(thr,mul(sky(d),depth?.95f:1)));break;}
 T*t=&tr[i];V p=add(o,mul(d,tm)),n=nz(cr(t->e1,t->e2));if(dot(n,d)>0)n=mul(n,-1);
 if((int)t->mat==1){float fr=.06f+.94f*powf(1-fabsf(dot(n,d)),5);V r=sub(d,mul(n,2*dot(n,d)));if(rnd(s)<fr+.05f){thr=had(thr,(V){.8f,.86f,.95f});d=r;o=add(p,mul(n,.002f));continue;}acc=add(acc,had(thr,t->col));break;}
 V al=albedo(t,p,u,v);thr=had(thr,al);
 V sd=nz(add(SUN,(V){(rnd(s)-.5f)*.03f,(rnd(s)-.5f)*.03f,(rnd(s)-.5f)*.03f}));float ndl=dot(n,sd);if((int)t->mat==7)ndl=fabsf(ndl)*.8f+.1f;
 if(ndl>0){float far=1e9;int j;float a,b;if(!hit(add(p,mul((int)t->mat==7&&dot(n,sd)<0?mul(n,-1):n,.003f)),sd,&far,&j,&a,&b,1))acc=add(acc,had(thr,mul((V){1.0f,.92f,.80f},2.5f*ndl)));}
 float r1=6.2831853f*rnd(s),r2=rnd(s),rs=sqrtf(r2);V a=fabsf(n.x)>.5f?(V){0,1,0}:(V){1,0,0};V b1=nz(cr(a,n)),b2=cr(n,b1);d=nz(add(add(mul(b1,cosf(r1)*rs),mul(b2,sinf(r1)*rs)),mul(n,sqrtf(1-r2))));o=add(p,mul(n,.002f));}
 return acc;}
static void*work(void*a){long k=(long)a;for(int y=k;y<H;y+=2)for(int x=0;x<W;x++){unsigned s=(y*W+x)*2654435761u+1;V c={0,0,0};for(int q=0;q<SPP;q++){float px=(x+rnd(&s))*1584.f/W,py=(y+rnd(&s))*1584.f/W;V d=nz(add(add(FWD,mul(RT,(px-CX)/F)),mul(UP,(HY-py)/F)));{V z=trace(CAM,d,&s);z.x=fminf(z.x,4);z.y=fminf(z.y,4);z.z=fminf(z.z,4);c=add(c,z);}}c=mul(c,1.f/SPP);float*o=img+3*(y*W+x);o[0]=c.x;o[1]=c.y;o[2]=c.z;}return 0;}
int main(int ac,char**av){FILE*f=fopen(av[3],"rb");float hd[18];fread(hd,4,18,f);nt=(int)hd[0];TW=(int)hd[1];TH=(int)hd[2];
 CAM=(V){hd[3],hd[4],hd[5]};FWD=(V){hd[6],hd[7],hd[8]};RT=(V){hd[9],hd[10],hd[11]};UP=(V){0,0,1};SUN=nz((V){hd[12],hd[13],hd[14]});F=hd[15];CX=hd[16];HY=hd[17];
 tr=malloc(sizeof(T)*nt);for(int i=0;i<nt;i++){float b[19];fread(b,4,19,f);tr[i].p=(V){b[0],b[1],b[2]};tr[i].e1=sub((V){b[3],b[4],b[5]},tr[i].p);tr[i].e2=sub((V){b[6],b[7],b[8]},tr[i].p);tr[i].col=(V){b[9],b[10],b[11]};tr[i].mat=b[12];for(int k=0;k<6;k++)tr[i].uv[k]=b[13+k];}
 tex=malloc(TW*TH*3);fread(tex,1,TW*TH*3,f);fclose(f);id=malloc(sizeof(int)*nt);for(int i=0;i<nt;i++)id[i]=i;nd=malloc(sizeof(N)*nt*2);build(0,nt);
 W=atoi(av[1]);H=W*660/1584;SPP=atoi(av[2]);img=malloc(sizeof(float)*3*W*H);pthread_t th[2];for(long k=0;k<2;k++)pthread_create(&th[k],0,work,(void*)k);for(int k=0;k<2;k++)pthread_join(th[k],0);
 FILE*o=fopen(av[4],"wb");fwrite(img,4,3*W*H,o);fclose(o);return 0;}
