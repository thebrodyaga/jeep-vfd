// Linear step response to 1 A, in-plane diffusion, insulated boundaries.
// Joule heat split between edge endpoints. No local vertical loss or gain.
 double dx=.001/s, dt=0.2*dx*dx*8960*385/390;
 vector<double> u(N),un(N),pwr(N);
 struct Elem{int i,j,k,l,b;};
 vector<Elem> cells;
 for(int i=0;i<N;i++)if(m[i]){
  int lay=i/wh;
  double P=0.;
  for(int k:{i-1,i+1,i-w,i+w}) if(k>=0&&k<N&&m[k]&&k/wh==lay&&abs(k%w-i%w)<=1)
    P+=.5*pow(I(i,k)/(lay==3?src[3]:tot),2)/sig[lay];
  pwr[i]=P*dt/(8960*385*dx*dx*1.724e-8*sig[lay]);
  cells.push_back({i,i%w&&m[i-1]?i-1:i,i%w<w-1&&m[i+1]?i+1:i,i%wh>=w&&m[i-w]?i-w:i,i%wh<wh-w&&m[i+w]?i+w:i});
 }
 int t=0;
 for(double ms:{.15,.225,.45,.9,1.8,3.6,7.2,10.,14.4,25.,40.}){
  for(;t*dt<ms/1000;t++){
   for(auto a:cells)un[a.i]=pwr[a.i]+.2*(u[a.i]+u[a.j]+u[a.k]+u[a.l]+u[a.b]);
   u.swap(un);
  }
  auto p=max_element(u.begin(),u.end());
  int j=p-u.begin();
  printf("ms %.4f peak_K_per_A2 %.8g layer %d xy %.3f %.3f\n",t*dt*1000,*p,j/wh,108+(j%w+.5)/s,115+(j%wh/w+.5)/s);fflush(stdout);
 }
