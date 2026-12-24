const rim = Array.from({length:16},(_,i)=>[Math.cos(i*Math.PI/8)*0.166,Math.sin(i*Math.PI/8)*0.166]);
const footprint=[[0,0],...rim,...rim.filter((_,i)=>!(i%2)).map(([x,z])=>[x/2,z/2])];
export function coilPlane(x:number,z:number,height:(x:number,z:number)=>number) {
  const samples=footprint.map(([dx,dz])=>height(x+dx,z+dz));
  let sx=0,sz=0;
  for(let i=0;i<rim.length;i++) {
    const d=samples[i+1]-samples[0];
    sx+=rim[i][0]*d; sz+=rim[i][1]*d;
  }
  const scale=1/Math.max(8*0.166**2,Math.hypot(sx,sz)/0.61);
  sx*=scale;sz*=scale;
  let y=samples[0];
  for(let i=1;i<samples.length;i++) y=Math.max(y,samples[i]-sx*footprint[i][0]-sz*footprint[i][1]);
  return {y,sx,sz};
}
