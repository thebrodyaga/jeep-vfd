// Input masks from geometry.py. Resistances in ohms, pad-to-pad excitation 1 mV.
// J1.2 equipotential plated ring; D1 equipotential solder. Cross-links approximate
// 0.30 mm drilled vias, 20 um plating, 0.21/1.39 mm layer distances.
#include <cmath>
#include <vector>
#include <cstdio>
#include <algorithm>
#include <utility>
using namespace std;
int main(){
 int w,h,s,n;FILE* f=fopen("masks.bin","rb");
 fscanf(f,"%d%d%d%d",&w,&h,&s,&n); int wh=w*h, N=4*wh;
 vector<double>x(n),y(n);for(int j=0;j<n;j++)fscanf(f,"%lf%lf",&x[j],&y[j]);
 fgetc(f);vector<unsigned char> m(N);if(fread(m.data(),1,N,f)!=N)return 1;fclose(f);
 double sig[]={35e-6/1.724e-8,18e-6/1.724e-8,35e-6/1.724e-8,35e-6/1.724e-8};
 vector<int>id(N,-1);vector<double>v(N+3*n,0);int z=3*n;vector<int> cnt(n);
 for(int i=0;i<N;i++)if(m[i]){
 int l=i/wh,r=i%wh/w,c=i%w;
 if(l<3)for(int j=0;j<n;j++)if(hypot(x[j]-c-.5,y[j]-r-.5)<.24*s){id[i]=3*j+l;break;}
 if(id[i]<0)id[i]=z++;
 v[id[i]]=m[i]==2?1:(m[i]==3?0:0.5);
 }
 vector<vector<pair<int,double>>> a(z);
 auto edge=[&](int i,int j,double g){if(i==j||i<0||j<0)return;a[i].push_back({j,g});a[j].push_back({i,g});};
 for(int i=0;i<N;i++)if(m[i]){
 if(i%w)edge(id[i],id[i-1],sig[i/wh]);if(i%wh>=w)edge(id[i],id[i-w],sig[i/wh]);}
 for(int j=0;j<n;j++){double k=3.14159*.30e-3*20e-6/1.724e-8;edge(3*j,3*j+1,k/.00021);edge(3*j+1,3*j+2,k/.00139);}
 vector<bool> fixed(z,false);for(int i=0;i<N;i++)if(m[i]>1)fixed[id[i]]=true;
 struct Row{int i,start,end;double factor;};
 vector<Row> rows;vector<int> adj;vector<double> weight;
 for(int i=0;i<z;i++)if(!fixed[i]&&!a[i].empty()){
 int start=adj.size();double sum=0;for(auto [j,g]:a[i]){sum+=g;adj.push_back(j);weight.push_back(g);}
 rows.push_back({i,start,int(adj.size()),1/sum});}
 double omega=2.-.19/s;
 for(int it=0;it<900*s;it++){
 double err=0;for(auto r:rows){double val=0;for(int t=r.start;t<r.end;t++)val+=v[adj[t]]*weight[t];
 double diff=val*r.factor-v[r.i];v[r.i]+=omega*diff;err=max(err,abs(diff));}
 if(err<2e-9||it==900*s-1){printf("iterations %d max_delta %.2g\n",it,err);break;}}
 auto I=[&](int i,int k){if(!m[i]||!m[k])return 0.;return sig[i/wh]*(v[id[i]]-v[id[k]])*.001;};
 double src[4]={},sink[4]={};
 for(int i=0;i<N;i++)if(m[i]>1)for(auto [j,g]:a[id[i]])(m[i]==2?src:sink)[i/wh]+=.001*g*(v[id[i]]-v[j]);
 double tot=src[0]+src[1]+src[2];
 printf("R+ %.4f mOhm Rg %.4f mOhm, balance %.5f %.5f\n",1/src[3],1/tot,-sink[3]/src[3],-sink[0]/tot);
 for(int l=0;l<3;l++){
 double L=0,R=0,U=0,D=0;int u=round((128.1-108)*s),r=round((124.1-115)*s),b=round(1.14*s),c=round(.88*s);
 for(int t=-s/2;t<s/2;t++){
 int j=l*wh+(r+t)*w+u;L+=I(j-b,j-b-1);R+=I(j+b-1,j+b);
 j=l*wh+r*w+u+t;U+=I(j-c*w,j-(c+1)*w);D+=I(j+(c-1)*w,j+c*w);}
 printf("J1.2 layer %d %.4f L R U D %.4f %.4f %.4f %.4f\n",l,src[l]/tot,L/tot,R/tot,U/tot,D/tot);}
 double L=0,R=0,U=0,D=0;
 int p=round((115.8-108)*s),q=round((125.55-115)*s),b=round(5.025*s),c=round(5.475*s);
 for(int t=-s/2;t<s/2;t++){
 int j=(q+t)*w+p;L+=I(j-b-1,j-b);R+=I(j+b,j+b-1);
 j=q*w+p+t;U+=I(j-(c+1)*w,j-c*w);D+=I(j+c*w,j+(c-1)*w);}
 printf("D1.2 L R U D %.4f %.4f %.4f %.4f\n",L/tot,R/tot,U/tot,D/tot);
 for(int j=0;j<n;j++){
 double k=3.14159*.30e-3*20e-6/1.724e-8;
 printf("via %.1f %.1f %.4f %.4f\n",108+x[j]/s,115+y[j]/s,(v[3*j]-v[3*j+1])*k/.21/tot,(v[3*j+1]-v[3*j+2])*k/1.39/tot);}

#include "heat.inc"
}
