/*
  No Nonsense · FOH Run · AfterJinx 2026 (staff planning level)

  A playable front-of-house run on the Dec 28 scan of the planning venue: load-in, doors, set, strike.
  Room geometry, ring defaults, keep-outs and rotated-rectangle checks follow the staff venue map
  (/staff/venue/, planner/geometry.js conventions: metres from the scan origin, +X toward Room 3,
  +Z toward the far end, angle in degrees). Gear models are the public GearLab builders
  (gear/assets, wrapped by tools/build-venue-run.mjs). Game structure (phases, objectives, score,
  camera and card controls) is adapted from the Front of House game at mixmash.games/front-of-house/;
  no game source or assets are bundled.

  Everything marked UNRESOLVED is a warning, not a fact. Nothing here approves capacity, power,
  rigging or exits.
*/
(function(){'use strict';
const T=THREE, ft=.3048, inv=window.NNCRunInventory||{};
const $=id=>document.getElementById(id);
const fmtFt=m=>(m/ft).toFixed(1)+' ft';

/* ---------- venue (Dec 28 scan, metres) ---------- */
const rect=(x1,z1,x2,z2)=>({x:(x1+x2)/2,z:(z1+z2)/2,w:x2-x1,d:z2-z1,angle:0});
const WALLS=[[4.008,2.343,4.108,14.968],[-5.983,-4.351,-5.883,12.485],[4.022,-11.803,4.122,-3.755],[-3.336,-15.007,4.079,-14.907],[5.89,-15.007,6.014,-14.907],[4.022,-11.803,6.014,-11.703],[-5.883,-5.385,-5.386,-5.285],[-5.883,-4.401,-5.469,-4.301],[-5.983,-5.335,-5.883,-4.351],[-5.983,-13.884,-5.883,-5.335],[5.964,-15.007,14.74,-14.907],[11.54,-4.669,11.92,-4.289],[24.749,-14.957,24.849,-4.289],[22.879,-14.957,22.979,-10.6],[22.879,-9.68,22.979,-7.95],[22.879,-7.03,22.979,-6.45],[22.879,-6.45,24.799,-6.35],[24.749,-4.289,24.849,14.968],[14.74,-15.007,19.3,-14.907],[21.6,-15.007,24.799,-14.907],[4.072,-4.349,24.799,-4.229],[4.022,-3.755,4.122,2.343],[5.914,-14.907,6.014,-13.512],[5.914,-12.164,6.014,-11.803],[14.69,-14.907,14.79,-13.298],[14.69,-12.378,14.79,-4.289],[-5.983,-14.907,-5.883,-13.884],[-5.983,-15.007,-3.336,-14.907],[-5.983,12.485,-5.883,14.918],[-5.983,14.918,24.849,15.018]].map(a=>rect(...a));
const ROOMS={
 main:{name:'Main room',short:'MAIN',dims:'98.2 × 32.8 ft · scan',color:0x687f91},
 r2:{name:'Room 2',short:'ROOM 2',dims:'35 × 35 ft · estimate',color:0x388c87},
 r3:{name:'Room 3',short:'ROOM 3',dims:'≈33 × 35 ft · width placeholder',color:0xb48252}};
const FLOORS=[['main',rect(-5.933,-14.957,4.072,14.968)],['main',rect(4.072,-14.957,5.964,-11.753)],['r2',rect(5.964,-14.957,14.74,-11.753)],['r2',rect(4.072,-11.753,14.74,-4.289)],['r3',rect(14.74,-14.957,24.799,-4.289)]];
function roomOf(x,z){
 if(x<-5.933||x>24.799||z<-14.957||z>14.968)return null;
 if(x<4.072||(x<5.964&&z<-11.753))return 'main';
 if(z>-4.289)return 'field';
 return x<14.74?'r2':'r3';
}
const FIELD=rect(4.058,-4.289,24.8,15), BATH=rect(22.87,-15,24.8,-6.35);
const DOORS=[
 {id:'ent',label:'EVENT ENTRANCE ≈',x:4.98,z:-14.957,w:1.81,note:'Position and swing are estimates'},
 {id:'p1',label:'PASSAGE ≈',x:5.96,z:-12.84,w:1.35,note:'Main → Room 2, estimate'},
 {id:'p2',label:'GLASS DOOR ≈',x:14.74,z:-12.84,w:.92,note:'Room 2 → Room 3, estimate'},
 {id:'fx',label:'FIRE EXIT ≈',x:20.45,z:-14.957,w:2.3,note:'Daytime sports entrance only'},
 {id:'wc1',label:'WC ?',x:22.93,z:-10.14,w:.92,note:'Bathroom door, placeholder'},
 {id:'wc2',label:'WC ?',x:22.93,z:-7.49,w:.92,note:'Bathroom door, placeholder'}];
const CLEAR=[ // door aprons and queue zones: keep clear (soft)
 {id:'ent',label:'Entrance apron',r:rect(4.08,-14.957,5.89,-13.45)},
 {id:'p1',label:'Passage to Room 2',r:rect(5.28,-13.512,6.65,-12.164)},
 {id:'p2',label:'Glass door to Room 3',r:rect(14,-13.298,15.48,-12.378)},
 {id:'fx',label:'Fire exit apron',r:rect(19.3,-14.957,21.6,-13.45)},
 {id:'wcq',label:'Bathroom queue (placeholder)',r:rect(21.25,-11.4,22.86,-6.4)}];
const QUEUE_OUT=rect(4.05,-18.7,5.95,-14.97);
const WALKS=[
 {id:'entry',room:'main',label:'Entrance → main room',pts:[[4.98,-14.8],[4.98,-12.84],[2.2,-12.0]]},
 {id:'spine',room:'main',label:'Main room egress aisle',pts:[[3.2,-12.0],[3.2,13.9]]},
 {id:'to2',room:'r2',label:'Entrance → Room 2',pts:[[4.98,-12.84],[7.4,-12.84]]},
 {id:'to3',room:'r2',label:'Room 2 → Room 3',pts:[[7.4,-12.84],[16.2,-12.84]]},
 {id:'wc',room:'r3',label:'Room 3 → bathrooms',pts:[[16.2,-12.84],[21.7,-10.14],[21.7,-7.49]]},
 {id:'fire',room:'r3',label:'Fire exit lane',pts:[[20.45,-14.8],[20.45,-12.3]]}];
const WALK_W=1.22; // 4 ft planning aisle, not a code width
function segRect(a,b,w){const dx=b[0]-a[0],dz=b[1]-a[1],L=Math.hypot(dx,dz)||1e-6;return {x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,w:L+w*0 ,d:w,angle:Math.atan2(-dz,dx)*180/Math.PI}}
const walkRects=w=>w.pts.slice(1).map((p,i)=>{const r=segRect(w.pts[i],p,WALK_W);r.w+=WALK_W*.6;return r});

/* ---------- geometry (same convention as the venue map) ---------- */
function corners(t){const a=t.angle*Math.PI/180,C=Math.cos(a),S=Math.sin(a);return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[t.x+(i*t.w*C+j*t.d*S)/2,t.z+(j*t.d*C-i*t.w*S)/2])}
function overlaps(t,u){const A=corners(t),B=corners(u);for(const v of [t,u]){const a=v.angle*Math.PI/180;for(const [x,z] of [[Math.cos(a),-Math.sin(a)],[Math.sin(a),Math.cos(a)]]){const pr=([i,j])=>i*x+j*z,p=A.map(pr),q=B.map(pr);if(Math.max(...p)<=Math.min(...q)+1e-7||Math.max(...q)<=Math.min(...p)+1e-7)return false}}return true}
function inside(t,x,z){const a=t.angle*Math.PI/180,C=Math.cos(a),S=Math.sin(a),i=x-t.x,j=z-t.z;return Math.abs(i*C-j*S)<=t.w/2&&Math.abs(i*S+j*C)<=t.d/2}
function grow(t,m){return {...t,w:t.w+2*m,d:t.d+2*m}}
function ringRect(){const w=S.ring.size*ft;return {x:-.93+S.ring.across*(4.94-w/2)/100,z:S.ring.along*(14.9-w/2)/100,w,d:w,angle:0,h:3*ft}}

/* ---------- gear: public NNC packages (data/rentals.json, Dec 28 2026) ---------- */
// qty = count in the public packages. null = model is in the public gear explorer but has no public count.
const GEAR={
 'cdj-3000':{cat:'DJ',qty:2,role:'deck',pkg:'DJ booth package'},
 'djm-a9':{cat:'DJ',qty:1,role:'mixer',pkg:'DJ booth package'},
 'xdj-xz':{cat:'DJ',qty:1,role:'standalone',pkg:'DJ booth package (XDJ-XZ or PRIME 4, instead of CDJs)',alt:true},
 'prime-4':{cat:'DJ',qty:1,role:'standalone',pkg:'DJ booth package (XDJ-XZ or PRIME 4, instead of CDJs)',alt:true},
 'zlx-15bt':{cat:'PA',qty:2,role:'top',pkg:'Compact PA package'},
 's181':{cat:'PA',qty:4,role:'sub',passive:true,pkg:'Compact PA package (up to 4, needs an amp)'},
 'gx7':{cat:'PA',qty:2,role:'amp',pkg:'Compact PA package'},
 'gx5':{cat:'PA',qty:null,role:'amp'},
 'ekx-15sp':{cat:'PA',qty:null,role:'sub'},
 'cva-118':{cat:'PA',qty:null,role:'sub'},
 'vertigo-tri-led':{cat:'Lighting',qty:3,role:'light',pkg:'Dance-floor lighting package'},
 'j-six':{cat:'Lighting',qty:1,role:'light',pkg:'Dance-floor lighting package'},
 'haze-1dx':{cat:'Lighting',qty:1,role:'haze',pkg:'Atmosphere + accent package'},
 'lasercube-2w':{cat:'Lighting',qty:null,role:'light',tech:true},
 'tl60':{cat:'Lighting',qty:null,role:'ambient',battery:true},
 'sm58':{cat:'DJ',qty:null,role:'mic',unpowered:true}};
const PROPS={
 tripod:{name:'Tripod',ft:[4,6,4],cat:'Site',est:true,color:0x2b3445},
 ladder:{name:'Ladder truss',ft:[5,1,.2],cat:'Site',est:true,color:0x9cacc0},
 rollingbar:{name:'Rolling counter',ft:[6,3.5,2.5],cat:'Site',est:true,color:0xaf7845},
 stand:{name:'Stand',ft:[3,6,3],cat:'Site',est:true,color:0x385577},
 rack:{name:'Rack',ft:[2,3,2],cat:'Site',est:true,color:0x385577},
 truss:{name:'Truss',ft:[8,1,1],cat:'Site',est:true,color:0x9cacc0},
 staff:{name:'Staff table',ft:[4,2.5,2],cat:'Site',est:true,color:0x2b3445},
 generic:{name:'Footprint',ft:[2,2,2],cat:'Site',est:true,color:0x547283}, // footprints in ft like the venue map's props (W, H, D)
 table:{name:'DJ table',ft:[6,3,2.5],cat:'Site',qty:3,est:true,color:0x2b3445},
 checkin:{name:'Check-in station',ft:[5,3,2],cat:'Site',qty:2,est:true,color:0x1f6f8b},
 distro:{name:'Power distro · drop unresolved',ft:[1.5,1,1],cat:'Site',qty:6,est:true,color:0xd97706},
 security:{name:'Security position',ft:[2,5,2],cat:'Site',qty:4,est:true,color:0x7c3aed},
 barrier:{name:'Crowd barrier',ft:[6,3.5,1],cat:'Site',qty:6,est:true,color:0x64748b},
 top:{name:'Speaker top · hire-in (unconfirmed)',mm:[426,685,383],cat:'PA',qty:2,est:true,role:'top',sourced:true,color:0x334155}};
const CATS=['DJ','PA','Lighting','Site'];
function def(id){return GEAR[id]||PROPS[id]}
function nameOf(id){return PROPS[id]?PROPS[id].name:(inv[id]?inv[id].catalog.model:id)}
function dimsOf(id){
 if(PROPS[id])return PROPS[id].mm?PROPS[id].mm.map(v=>v/1000):PROPS[id].ft.map(v=>v*ft);
 const d=inv[id]&&inv[id].catalog.dimensions_mm;return d?d.map(v=>v/1000):[.5,.5,.5];
}
const roleOf=id=>(def(id)||{}).role||'';
const powered=id=>GEAR[id]?!(GEAR[id].passive||GEAR[id].battery||GEAR[id].unpowered):id==='top';
const onTable=id=>GEAR[id]&&GEAR[id].cat==='DJ';

/* ---------- state ---------- */
const DOORS_AT=23*60+45, LOADIN_AT=19*60+45, SET_END=6*60+24*60, STRIKE_END=7.5*60+24*60;
const S={phase:'load',plan:false,paused:false,clock:LOADIN_AT,items:[],ring:{size:18,along:80,across:-40},headcount:130,layoutName:'03 FOH Run Plan',score:0,result:null,doorsReport:null,nextId:1,strikeStart:0};
let pending=null,selected=null,lastEval=null;

/* ---------- three.js scene ---------- */
const canvas=$('view');
const renderer=new T.WebGLRenderer({canvas,antialias:true,preserveDrawingBuffer:true});
renderer.setPixelRatio(Math.min(2,window.devicePixelRatio||1));
renderer.outputColorSpace=T.SRGBColorSpace;
const scene=new T.Scene();scene.background=new T.Color(0x0b1520);
scene.add(new T.HemisphereLight(0xffffff,0x6b7a90,1.7));
const sun=new T.DirectionalLight(0xffffff,1.6);sun.position.set(8,20,6);scene.add(sun);
const cam=new T.OrthographicCamera(-10,10,10,-10,-200,400);
const view={tx:9.4,tz:0,az:-Math.PI/2+.5,el:.95,zoom:1,plan:false};
const groups={};for(const k of ['venue','walk','warn','cover','cable','gear','guests','fx'])scene.add(groups[k]=new T.Group());
const matCache={};
function mat(color,opts={}){const k=color+JSON.stringify(opts);return matCache[k]||(matCache[k]=new T.MeshStandardMaterial(Object.assign({color,roughness:.8,metalness:.05},opts)))}
function box(g,x,y,z,w,h,d,color,opts,angle=0){const m=new T.Mesh(new T.BoxGeometry(w,h,d),mat(color,opts));m.position.set(x,y,z);m.rotation.y=angle*Math.PI/180;g.add(m);return m}
function labelSprite(text,color='#ffffff',bg='rgba(16,32,48,.92)',scale=1){
 const c=document.createElement('canvas'),g=c.getContext('2d'),font='700 34px system-ui';g.font=font;
 const w=Math.ceil(g.measureText(text).width)+28;c.width=w;c.height=52;g.font=font;g.fillStyle=bg;g.fillRect(0,0,w,52);g.fillStyle=color;g.textBaseline='middle';g.fillText(text,14,27);
 const tex=new T.CanvasTexture(c);tex.colorSpace=T.SRGBColorSpace;
 const s=new T.Sprite(new T.SpriteMaterial({map:tex,depthTest:false,transparent:true}));s.renderOrder=10;s.scale.set(w/52*.95*scale,.95*scale,1);return s;
}
function flatRect(g,r,y,color,opacity){const m=new T.Mesh(new T.PlaneGeometry(r.w,r.d),new T.MeshBasicMaterial({color,transparent:true,opacity,depthWrite:false,side:T.DoubleSide}));m.rotation.x=-Math.PI/2;m.rotation.z=r.angle*Math.PI/180;m.position.set(r.x,y,r.z);g.add(m);return m}
function outline(g,r,y,color){const pts=corners(r).map(([x,z])=>new T.Vector3(x,y,z));pts.push(pts[0].clone());const l=new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color}));g.add(l);return l}

function buildVenue(){
 const g=groups.venue;g.clear();
 for(const [room,r] of FLOORS)box(g,r.x,-.05,r.z,r.w,.1,r.d,ROOMS[room].color);
 box(g,FIELD.x,-.06,FIELD.z,FIELD.w,.1,FIELD.d,0x324d42);
 for(let i=-30;i<22;i++){const off=i*.98,lo=Math.max(4.072,-4.289-off),hi=Math.min(24.8,14.968-off);if(hi>lo){const mid=(lo+hi)/2;box(g,mid,.005,mid+off,.04,.01,(hi-lo)*Math.SQRT2,0x5b7d68,{},45)}}
 for(let i=-9;i<=9;i++)box(g,-.93,.004,i*1.524,9.98,.004,.02,0x8fa3b0);
 for(let i=-3;i<=3;i++)box(g,-.93+i*1.524,.004,0,.02,.004,29.9,0x8fa3b0);
 for(const w of WALLS)box(g,w.x,.6,w.z,Math.max(w.w,.1),1.2,Math.max(w.d,.1),0xd6e3eb);
 box(g,BATH.x,.02,BATH.z+.0,BATH.w,.04,BATH.d,0x243046);
 for(const d of DOORS){const along=(d.id==='p1'||d.id==='p2'||d.id.startsWith('wc'));box(g,d.x,.03,d.z,along?.3:d.w,.06,along?d.w:.3,d.id==='fx'?0xff563f:d.id.startsWith('wc')?0x94a3b8:0x21e9c6)}
 const tags=[['MAIN ROOM',-.9,-1,'#ffffff'],['ROOM 2',9.4,-8.4,'#84fce0'],['ROOM 3',18.8,-9.0,'#ffcf91'],['TURF · OFF LIMITS',14.4,5.3,'#ffda9e'],['BATHROOMS ? placeholder',23.8,-11.6,'#ffd166']];
 for(const [t,x,z,c] of tags){const s=labelSprite(t,c);s.position.set(x,1.6,z);g.add(s)}
 for(const d of DOORS){const s=labelSprite(d.label,d.id==='fx'?'#ff8878':d.id.startsWith('wc')?'#ffd166':'#63ffdf','rgba(16,32,48,.9)',.8);s.position.set(d.x+(d.id==='p2'?0:0),1.1,d.z+(d.id==='ent'||d.id==='fx'?-1.1:.0));g.add(s)}
 // ring (stays in place; size adjustable)
 const rr=ringRect();const ring=new T.Group();ring.name='ring';
 box(ring,0,rr.h/2,0,rr.w,rr.h,rr.d,0x182530);box(ring,0,rr.h+.03,0,rr.w,.06,rr.d,0xffb456);
 for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]])box(ring,i*rr.w/2,rr.h+.6,j*rr.d/2,.12,1.2,.12,0xdddddd);
 ring.position.set(rr.x,0,rr.z);g.add(ring);
 const rs=labelSprite('RING ≈ '+S.ring.size+' ft · stays in place','#ffd090');rs.position.set(rr.x,rr.h+1.6,rr.z);g.add(rs);
 flatRect(g,grow(rr,.914),.02,0xff3b3b,.12);outline(g,grow(rr,.914),.03,0xff6b6b);
 // queue outside (unresolved)
 flatRect(g,QUEUE_OUT,.01,0xf59e0b,.18);outline(g,QUEUE_OUT,.02,0xf59e0b);
 const qs=labelSprite('QUEUE ? path unresolved','#ffd166');qs.position.set(QUEUE_OUT.x,.8,QUEUE_OUT.z-.6);g.add(qs);
 box(g,QUEUE_OUT.x,-.06,QUEUE_OUT.z,QUEUE_OUT.w+1,.1,QUEUE_OUT.d,0x3a4250);
}
function buildWalks(){
 const g=groups.walk;g.clear();
 for(const w of WALKS)for(const r of walkRects(w)){flatRect(g,r,.015,0x00f0ff,.16)}
 for(const c of CLEAR){flatRect(g,c.r,.018,c.id==='wcq'?0xf59e0b:0x00f0ff,.14);outline(g,c.r,.025,c.id==='wcq'?0xf59e0b:0x00f0ff)}
}
const WARN_PINS=[['Power drops ?',-3.5,-7,'outlets, circuits, amps'],['Ceiling ?',9.4,-6.5,'height not measured'],['Rigging ?',-1,3,'no rigging points known'],['Wrestling truss ?',-3.6,10.5,'position unknown'],['Bathrooms ?',23.8,-9,'count, location, route'],['Room 3 width ?',19.5,-5.4,'≈33 ft placeholder'],['Exits ?',-5.2,13.6,'only the entrance is known'],['Fire exit · daytime only',20.45,-13.6,'not an event entrance']];
function buildWarn(){const g=groups.warn;g.clear();for(const [t,x,z] of WARN_PINS){const s=labelSprite('⚠ '+t,'#1a1200','rgba(245,158,11,.95)',.8);s.position.set(x,2.3,z);g.add(s);box(g,x,1.1,z,.05,2.2,.05,0xf59e0b)}}

/* ---------- models ---------- */
const modelCache={};
function realModel(id){
 if(modelCache[id]!==undefined)return modelCache[id]?modelCache[id].clone():null;
 try{
  const unit=inv[id];if(!unit)throw 0;
  const sc=new T.Group(),E={root:{dataset:{}},dispose(){},scene:sc,catalog:unit.catalog,cfg:{views:{overview:{}}},partObjects:new Map(),mats:FMPBench.defaultMats(),label:FMPBench.labelPlane,rounded:(w,h,d,r,m)=>FMPBench.roundedBox(w,h,d,r,m),box:(w,h,d,m)=>new T.Mesh(new T.BoxGeometry(w,h,d),m),cyl:(r,h,m,seg=24)=>new T.Mesh(new T.CylinderGeometry(r,r,h,seg),m),addPart(k,o,parent){this.partObjects.set(k,o);(parent||sc).add(o);return o}};
  unit.buildModel(unit.catalog)(E);
  const obj=sc.children[0];obj.rotation.y=0;obj.updateMatrixWorld(true);
  const b=new T.Box3();obj.traverseVisible(o=>{if(o.isMesh&&!(o.material&&o.material.wireframe)){o.geometry.computeBoundingBox();b.union(o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld))}});
  const c=b.getCenter(new T.Vector3());obj.position.sub(new T.Vector3(c.x,b.min.y,c.z));
  const grp=new T.Group();grp.add(obj);grp.scale.setScalar(.001);modelCache[id]=grp;return grp.clone();
 }catch(e){modelCache[id]=null;return null}
}
function rigModel(t){
 const g=new T.Group()
 function tube(a,b,r,color=0xc9d4dd){
  const A=new T.Vector3(...a),B=new T.Vector3(...b),v=B.clone().sub(A)
  const o=new T.Mesh(new T.CylinderGeometry(r,r,v.length(),12),new T.MeshStandardMaterial({color,metalness:.27,roughness:.4}))
  o.position.copy(A).lerp(B,.5);o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.normalize());g.add(o)
 }
 if(t.id==='ladder'){
  for(const y of [.025,t.h-.025])tube([-t.w/2,y,0],[t.w/2,y,0],.025)
  for(let i=0;i<=8;i++){
   const x=t.w*(i/8-.5)*.97
   tube([x,.025,0],[x,t.h-.025,0],.014)
  }
 }else{
  const black=0x202b39
  tube([0,.21,0],[0,t.h*.64,0],.036,black)
  tube([0,t.h*.64,0],[0,t.h,0],.023)
  for(const y of [.23,.61,t.h*.64,t.h-.04])tube([0,y-.035,0],[0,y+.035,0],.056,black)
  for(let i=0;i<3;i++){
   const x=(t.w/2-.04)*Math.cos(i*2*Math.PI/3),q=(t.d/2-.04)*Math.sin(i*2*Math.PI/3)
   tube([0,.61,0],[x,.03,q],.025,black)
   tube([0,.23,0],[x*.71,.198,q*.71],.013)
   tube([x,.006,q],[x,.065,q],.04,black)
  }
 }
 return g
}

function makeObject(it){
 const g=new T.Group(),[w,h,d]=[it.w,it.h,it.d];
 let m=['ladder','tripod'].includes(it.id)?rigModel(it):GEAR[it.id]?realModel(it.id):null;
 if(!m){m=new T.Group();box(m,0,h/2,0,w,h,d,(PROPS[it.id]&&PROPS[it.id].color)||0x445566);if(it.id==='top')box(m,0,h*.62,d/2+.002,w*.8,w*.8,.004,0x111111)}
 g.add(m);
 const foot=flatRect(g,{x:0,z:0,w:w+.06,d:d+.06,angle:0},.012,0x22c55e,.35);foot.name='foot';
 if(PROPS[it.id]){const s=labelSprite(PROPS[it.id].name.split(' ·')[0],'#e6edf6','rgba(16,32,48,.85)',.55);s.position.set(0,h+.45,0);g.add(s)}
 if(['top','light','sub'].includes(roleOf(it.id))||it.id==='zlx-15bt'){const ar=new T.Mesh(new T.ConeGeometry(.12,.3,12),new T.MeshBasicMaterial({color:0x00f0ff}));ar.rotation.x=Math.PI/2;ar.position.set(0,.05,d/2+.25);g.add(ar)}
 g.position.set(it.x,it.y,it.z);g.rotation.y=it.angle*Math.PI/180;g.userData.uid=it.uid;return g;
}
function syncGear(){groups.gear.clear();for(const it of S.items){if(it.packed)continue;it.obj=makeObject(it);groups.gear.add(it.obj)}highlight()}
function highlight(){
 for(const it of S.items){if(!it.obj)continue;const f=it.obj.getObjectByName('foot');if(!f)continue;const bad=lastEval&&lastEval.flags[it.uid];f.material=new T.MeshBasicMaterial({color:it===selected?0x00f0ff:bad?0xef4444:0x22c55e,transparent:true,opacity:it===selected?.55:.35,depthWrite:false,side:T.DoubleSide})}
}

/* ---------- placement rules ---------- */
function footprint(it){return {x:it.x,z:it.z,w:it.w,d:it.d,angle:it.angle}}
function hardConflict(it,ignore){
 const f=footprint(it);
 if(corners(f).some(([x,z])=>!roomOf(x,z)))return 'Outside the building';
 if(corners(f).some(([x,z])=>roomOf(x,z)==='field')||overlaps(f,FIELD))return 'Turf is off-limits';
 if(overlaps(f,BATH))return 'Bathrooms (placeholder) are off-limits';
 if(WALLS.some(w=>overlaps(f,w)))return 'Wall or post';
 if(overlaps(f,ringRect()))return 'The ring stays in place';
 for(const o of S.items){
  if(o===it||o===ignore||o.packed)continue;
  if(onTable(it.id)&&o.id==='table'&&it.y>0)continue;
  if(it.id==='table'&&onTable(o.id)&&o.y>0)continue;
  if((it.y<o.y+o.h&&it.y+it.h>o.y)&&overlaps(f,footprint(o)))return 'Overlaps '+nameOf(o.id);
 }
 return '';
}
function tableUnder(it){return S.items.find(o=>o.id==='table'&&!o.packed&&inside(o,it.x,it.z))}
function countOf(id){return S.items.filter(o=>o.id===id).length}
function limitOf(id){const d=def(id);return d.qty==null?2:d.qty}

/* ---------- evaluation ---------- */
function facing(it){const a=it.angle*Math.PI/180;return [Math.sin(a),Math.cos(a)]}
function cone(it,x,z,range,half){const dx=x-it.x,dz=z-it.z,L=Math.hypot(dx,dz);if(L>range)return false;if(L<.3)return true;const [fx,fz]=facing(it);return (dx*fx+dz*fz)/L>=Math.cos(half*Math.PI/180)}
function floorSamples(room){
 const pts=[],step=.6,blocked=[...S.items.filter(i=>!i.packed).map(i=>grow(footprint(i),.25)),...WALKS.flatMap(walkRects),...CLEAR.map(c=>c.r)];
 const rr=grow(ringRect(),.914);
 const box_=room==='main'?[-5.6,-11.2,2.45,14.6]:room==='r2'?[4.4,-11.5,14.45,-4.6]:[15.1,-14.6,21.2,-4.6];
 for(let x=box_[0];x<=box_[2];x+=step)for(let z=box_[1];z<=box_[3];z+=step){
  if(roomOf(x,z)!==room)continue;if(room==='main'&&inside(rr,x,z))continue;
  if(blocked.some(b=>inside(b,x,z)))continue;pts.push([x,z]);
 }
 return pts;
}
function routeL(a,b,which){return which?[[a.x,a.z],[b.x,a.z],[b.x,b.z]]:[[a.x,a.z],[a.x,b.z],[b.x,b.z]]}
function crossings(path){
 const zones=[...WALKS.flatMap(w=>walkRects(w).map(r=>[w.label,r])),...CLEAR.map(c=>[c.label,c.r])];let hits=[];
 for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i];if(Math.hypot(b[0]-a[0],b[1]-a[1])<.01)continue;const s=segRect(a,b,.04);
  for(const [lab,r] of zones)if(overlaps(s,r))hits.push(lab);
  if(WALLS.some(w=>overlaps(s,w)))hits.push('a wall');}
 return [...new Set(hits)];
}
function bestRoute(a,b){const r0=routeL(a,b,0),r1=routeL(a,b,1),c0=crossings(r0),c1=crossings(r1);return c0.length<=c1.length?{path:r0,hits:c0}:{path:r1,hits:c1}}
const pathLen=p=>p.slice(1).reduce((s,q,i)=>s+Math.hypot(q[0]-p[i][0],q[1]-p[i][1]),0);
function evaluate(){
 const live=S.items.filter(i=>!i.packed),flags={},cables=[],obj=[];
 const flag=(it,msg)=>{(flags[it.uid]=flags[it.uid]||[]).push(msg)};
 const inRoom=r=>live.filter(i=>i.room===r);
 // walkway / apron intrusions
 const walkHits={},clearHits={};
 for(const it of live){const f=footprint(it);
  for(const w of WALKS)if(walkRects(w).some(r=>overlaps(f,r))){(walkHits[w.id]=walkHits[w.id]||[]).push(it);flag(it,'in '+w.label)}
  for(const c of CLEAR)if(overlaps(f,c.r)){(clearHits[c.id]=clearHits[c.id]||[]).push(it);flag(it,'in '+c.label)}
  if(overlaps(f,grow(ringRect(),.914))){(clearHits.ring=clearHits.ring||[]).push(it);flag(it,'inside the 3 ft ring apron')}
 }
 // cables
 const mixers=r=>inRoom(r).filter(i=>['mixer','standalone'].includes(roleOf(i.id))&&i.y>0);
 for(const it of live){
  if(powered(it.id)){const ds=inRoom(it.room).filter(i=>i.id==='distro');
   if(!ds.length){flag(it,'no power distro in '+ROOMS[it.room].name);cables.push({from:it,to:null,kind:'power',hits:['no distro in room'],path:null,len:0})}
   else{const d=ds.sort((a,b)=>Math.hypot(a.x-it.x,a.z-it.z)-Math.hypot(b.x-it.x,b.z-it.z))[0];if(!(onTable(it.id)&&it.y>0&&tableUnder(it)&&tableUnder(it)===tableUnder(d)) ){const r=bestRoute(it,d);cables.push({from:it,to:d,kind:'power',hits:r.hits,path:r.path,len:pathLen(r.path)});if(r.hits.length)flag(it,'power cable crosses '+r.hits.join(', '))}}}
  if(['top','amp'].includes(roleOf(it.id))||(roleOf(it.id)==='sub'&&!GEAR[it.id]?.passive)){const mx=mixers(it.room)[0];if(mx){const r=bestRoute(it,mx);cables.push({from:it,to:mx,kind:'signal',hits:r.hits,path:r.path,len:pathLen(r.path)});if(r.hits.length)flag(it,'signal cable crosses '+r.hits.join(', '))}}
 }
 const amps={};
 for(const it of live.filter(i=>GEAR[i.id]?.passive)){const a=inRoom(it.room).filter(i=>roleOf(i.id)==='amp').find(a=>(amps[a.uid]||0)<2&&Math.hypot(a.x-it.x,a.z-it.z)<15);
  if(!a){flag(it,'passive sub has no free amp channel in this room');continue}amps[a.uid]=(amps[a.uid]||0)+1;const r=bestRoute(it,a);cables.push({from:it,to:a,kind:'speaker',hits:r.hits,path:r.path,len:pathLen(r.path)});if(r.hits.length)flag(it,'speaker cable crosses '+r.hits.join(', '))}
 // coverage
 const cov={};
 for(const room of ['main','r2']){const pts=floorSamples(room),tops=inRoom(room).filter(i=>roleOf(i.id)==='top'),lights=inRoom(room).filter(i=>['light','ambient'].includes(roleOf(i.id)));
  let pa=0,lx=0;const cells=[];for(const [x,z] of pts){const p=tops.some(t=>cone(t,x,z,16,50)),l=lights.some(t=>roleOf(t.id)==='ambient'?Math.hypot(t.x-x,t.z-z)<3:cone(t,x,z,t.id==='lasercube-2w'?12:9.5,70));pa+=p;lx+=l;cells.push([x,z,p,l])}
  cov[room]={pa:pts.length?pa/pts.length:0,lx:pts.length?lx/pts.length:0,cells,n:pts.length}}
 // booths
 function booth(room){const on=inRoom(room).filter(i=>onTable(i.id)&&i.y>0&&tableUnder(i));const st=on.some(i=>roleOf(i.id)==='standalone');const decks=on.filter(i=>i.id==='cdj-3000').length,mix=on.some(i=>i.id==='djm-a9');return {ok:st||(decks>=2&&mix),txt:st?'standalone unit on a table':decks+' decks, '+(mix?'mixer':'no mixer')+' on a table'}}
 const subOK=room=>{const subs=inRoom(room).filter(i=>roleOf(i.id)==='sub');return subs.length>0&&subs.every(s=>!flags[s.uid]||!flags[s.uid].some(f=>f.includes('amp')))};
 const roomCables=room=>cables.filter(c=>c.from.room===room);
 const cableOK=room=>roomCables(room).every(c=>!c.hits.length);
 const pct=v=>Math.round(v*100)+'%';
 const P=(id,room,label,pass,detail)=>obj.push({id,room,label,pass:!!pass,detail});
 // main room
 const bm=booth('main');P('main-booth','main','DJ booth set on a table',bm.ok,bm.txt);
 const tm=inRoom('main').filter(i=>roleOf(i.id)==='top').length;P('main-pa','main','PA covers the dance floor (75%+) with a sub',tm>=2&&subOK('main')&&cov.main.pa>=.75,tm+' tops · '+(subOK('main')?'sub OK':'needs a working sub')+' · '+pct(cov.main.pa)+' covered');
 P('main-lx','main','Lights cover the dance floor (60%+)',cov.main.lx>=.6,pct(cov.main.lx)+' lit');
 P('main-ring','main','Ring and 3 ft apron stay clear',!(clearHits.ring||[]).length,(clearHits.ring||[]).length?(clearHits.ring.length+' item(s) on the apron'):'clear');
 P('main-egress','main','Egress aisle and entrance path clear',!(walkHits.spine||walkHits.entry),(walkHits.spine||walkHits.entry)?'blocked by '+[...(walkHits.spine||[]),...(walkHits.entry||[])].map(i=>nameOf(i.id)).join(', '):'clear 4 ft aisle');
 P('main-cable','main','Main room cables stay off walkways and reach power',cableOK('main'),cableOK('main')?roomCables('main').length+' runs':roomCables('main').filter(c=>c.hits.length).length+' run(s) cross or have no power');
 // room 2
 const b2=booth('r2');P('r2-booth','r2','Room 2 DJ booth set on a table',b2.ok,b2.txt);
 const t2=inRoom('r2').filter(i=>roleOf(i.id)==='top').length;P('r2-pa','r2','Room 2 PA covers its floor (75%+) with a sub',t2>=2&&subOK('r2')&&cov.r2.pa>=.75,t2+' tops · '+(subOK('r2')?'sub OK':'needs a working sub')+' · '+pct(cov.r2.pa)+' covered');
 P('r2-lx','r2','Room 2 lights cover its floor (50%+)',cov.r2.lx>=.5,pct(cov.r2.lx)+' lit');
 P('r2-flow','r2','Path through Room 2 to Room 3 clear',!(walkHits.to2||walkHits.to3||clearHits.p1||clearHits.p2),(walkHits.to2||walkHits.to3||clearHits.p1||clearHits.p2)?'blocked':'clear');
 P('r2-cable','r2','Room 2 cables stay off walkways and reach power',cableOK('r2'),cableOK('r2')?roomCables('r2').length+' runs':roomCables('r2').filter(c=>c.hits.length).length+' run(s) cross or have no power');
 // room 3
 P('r3-wc','r3','Bathroom route and queue clear',!(walkHits.wc||clearHits.wcq),(walkHits.wc||clearHits.wcq)?'blocked':'clear (route is a placeholder)');
 P('r3-fire','r3','Fire exit lane clear',!(walkHits.fire||clearHits.fx),(walkHits.fire||clearHits.fx)?'blocked':'clear · daytime sports entrance only');
 const r3lit=inRoom('r3').some(i=>['light','ambient'].includes(roleOf(i.id))&&WALKS.find(w=>w.id==='wc').pts.some(p=>Math.hypot(p[0]-i.x,p[1]-i.z)<6));
 P('r3-lit','r3','Bathroom route is lit',r3lit,r3lit?'fixture within 6 m of the route':'place a light near the route');
 P('r3-cable','r3','Room 3 cables stay off walkways and reach power',cableOK('r3'),cableOK('r3')?roomCables('r3').length+' runs':'run(s) cross or have no power');
 // whole venue
 const ci=live.find(i=>i.id==='checkin'&&Math.hypot(i.x-4.98,i.z+14.957)<6);
 P('door','all','Entrance, queue and check-in ready',ci&&!clearHits.ent&&!walkHits.entry,ci?(clearHits.ent?'entrance apron blocked':'check-in placed near the door'):'place a check-in station within 6 m of the entrance');
 const over=Object.keys({...GEAR,...PROPS}).filter(id=>countOf(id)>limitOf(id));
 P('manifest','all','Manifest reconciles with the public gear list',!over.length,over.length?'over the list: '+over.map(nameOf).join(', '):'no overage · '+manifest().filter(m=>m.flag).length+' line(s) to confirm');
 const allPass=obj.every(o=>o.pass);
 lastEval={obj,flags,cables,cov,allPass};return lastEval;
}
function manifest(){
 const ids=[...new Set(S.items.map(i=>i.id))];
 return ids.map(id=>{const d=def(id),n=countOf(id),q=d.qty;let flag='';
  if(q==null&&GEAR[id])flag='Model is on the public gear list with no public count. Confirm quantity.';
  if(d.alt)flag='Public list offers XDJ-XZ or PRIME 4 instead of CDJs. Confirm both are available.';
  if(d.tech)flag='Class 4 laser. Runs only with a technician.';
  if(d.sourced)flag='Hire-in, not on the public list. Confirm source.';
  if(d.est)flag=flag||'Estimated footprint.';
  if(q!=null&&n>q)flag='Over the public list ('+q+').';
  return {id,name:nameOf(id),placed:n,listed:q==null?'?':q,package:d.pkg||(PROPS[id]?'Site item':'Gear explorer'),flag,rooms:[...new Set(S.items.filter(i=>i.id===id).map(i=>ROOMS[i.room]?.short||i.room))].join(', ')}});
}

/* ---------- drawing overlays ---------- */
function drawCover(){const g=groups.cover;g.clear();if(!$('lyrCover').checked||!lastEval)return;
 const geo=new T.PlaneGeometry(.5,.5);geo.rotateX(-Math.PI/2);
 for(const room of ['main','r2']){const cells=lastEval.cov[room].cells;if(!cells.length)continue;const im=new T.InstancedMesh(geo,new T.MeshBasicMaterial({transparent:true,opacity:.45,depthWrite:false}),cells.length);const m4=new T.Matrix4(),col=new T.Color();
  cells.forEach(([x,z,p,l],i)=>{m4.makeTranslation(x,.03,z);im.setMatrixAt(i,m4);col.set(p&&l?0x22c55e:p?0x00b8d4:l?0xc084fc:0x7f1d1d);im.setColorAt(i,col)});g.add(im)}}
function drawCables(){const g=groups.cable;g.clear();if(!$('lyrCable').checked||!lastEval)return;
 for(const c of lastEval.cables){if(!c.path)continue;const col=c.hits.length?0xff3b3b:c.kind==='power'?0xf59e0b:c.kind==='speaker'?0xc084fc:0x38bdf8;const off=c.kind==='power'?.0:c.kind==='signal'?.08:.16;
  const pts=c.path.map(([x,z])=>new T.Vector3(x+off,.05+off*.1,z+off));g.add(new T.Line(new T.BufferGeometry().setFromPoints(pts),new T.LineBasicMaterial({color:col})))}}
function refresh(){evaluate();highlight();drawCover();drawCables();renderPanels();save();}

/* ---------- camera ---------- */
function resize(){const r=canvas.getBoundingClientRect();if(r.width<2||r.height<2)return;renderer.setSize(Math.max(1,r.width),Math.max(1,r.height),false);fit(false)}
const FOCUS={all:[-6.5,-19,25.5,15.5],main:[-6.5,-15.5,4.6,15.5],r2:[3.8,-15.5,15.2,-3.8],r3:[14.3,-15.6,25.3,-3.8]};
let focusKey='all';
function fit(reset=true){const [x1,z1,x2,z2]=FOCUS[focusKey];if(reset){view.tx=(x1+x2)/2;view.tz=(z1+z2)/2;view.zoom=1}
 const r=canvas.getBoundingClientRect(),asp=(r.width||1)/(r.height||1),span=Math.max(x2-x1,z2-z1)*(view.plan?.56:.62);let h=span,w=span*asp;if(w<span){w=span;h=span/asp}
 cam.left=-w/view.zoom;cam.right=w/view.zoom;cam.top=h/view.zoom;cam.bottom=-h/view.zoom;cam.updateProjectionMatrix();placeCam()}
function placeCam(){const el=view.plan?Math.PI/2-1e-4:view.el,R=80;cam.position.set(view.tx+R*Math.cos(el)*Math.cos(view.az),R*Math.sin(el),view.tz+R*Math.cos(el)*Math.sin(view.az));cam.up.set(0,1,0);cam.lookAt(view.tx,0,view.tz)}
function zoomBy(f){view.zoom=Math.min(8,Math.max(.5,view.zoom*f));fit(false)}

/* ---------- picking and input ---------- */
const ray=new T.Raycaster(),plane=new T.Plane(new T.Vector3(0,1,0),0);
function floorAt(cx,cy){const r=canvas.getBoundingClientRect(),v=new T.Vector2((cx-r.left)/r.width*2-1,-(cy-r.top)/r.height*2+1);ray.setFromCamera(v,cam);const p=new T.Vector3();return ray.ray.intersectPlane(plane,p)?p:null}
const snap=v=>Math.round(v/.1524)*.1524;
function itemAt(p){const live=S.items.filter(i=>!i.packed);let best=null;for(const it of live)if(inside(grow(footprint(it),.15),p.x,p.z)&&(!best||it.y>best.y||(it.w*it.d<best.w*best.d&&it.y===best.y)))best=it;return best}
function newItem(id,x,z,angle=0){const [w,h,d]=dimsOf(id);return {uid:S.nextId++,id,x,z,y:0,angle,w,h,d,room:roomOf(x,z)}}
function tryPlace(id,x,z,angle=0,quiet=false){
 if(S.phase!=='load'){if(!quiet)toast('Load-in is over. Gear moves only before doors.');return null}
 if(countOf(id)>=limitOf(id)){if(!quiet)toast(nameOf(id)+': all '+limitOf(id)+' on the list are placed');return null}
 const it=newItem(id,snap(x),snap(z),angle);
 if(onTable(id)){const t=tableUnder(it);if(t)it.y=t.h}
 it.room=roomOf(it.x,it.z);const why=hardConflict(it);if(why){if(!quiet)toast(why);return null}
 S.items.push(it);if(!quiet){syncGear();select(it);refresh()}return it;
}
let drag=null,pointers=new Map(),pinch=null;
canvas.addEventListener('pointerdown',e=>{canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pointers.size===2){const [a,b]=[...pointers.values()];pinch={d:Math.hypot(a.x-b.x,a.y-b.y),z:view.zoom};drag=null;return}
 const p=floorAt(e.clientX,e.clientY);if(!p)return;
 if(S.phase==='strike'){const it=itemAt(p);if(it)packItem(it);return}
 if(pending){tryPlace(pending,p.x,p.z);return}
 const it=S.phase==='load'?itemAt(p):null;
 if(it){select(it);drag={it,ox:it.x-p.x,oz:it.z-p.z,moved:false,start:{x:it.x,z:it.z,y:it.y}}}
 else{select(null);drag={pan:true,sx:e.clientX,sy:e.clientY,tx:view.tx,tz:view.tz,p0:p}}
});
canvas.addEventListener('pointermove',e=>{if(!pointers.has(e.pointerId))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
 if(pinch&&pointers.size===2){const [a,b]=[...pointers.values()];view.zoom=Math.min(8,Math.max(.5,pinch.z*Math.hypot(a.x-b.x,a.y-b.y)/pinch.d));fit(false);return}
 if(!drag)return;
 if(drag.pan){const p=floorAt(e.clientX,e.clientY);if(p){view.tx-=p.x-drag.p0.x;view.tz-=p.z-drag.p0.z;placeCam()}return}
 const p=floorAt(e.clientX,e.clientY);if(!p)return;const it=drag.it,ox=it.x,oz=it.z,oy=it.y;
 it.x=snap(p.x+drag.ox);it.z=snap(p.z+drag.oz);it.y=0;if(onTable(it.id)){const t=tableUnder(it);if(t)it.y=t.h}
 it.room=roomOf(it.x,it.z);
 const why=hardConflict(it);if(why){it.x=ox;it.z=oz;it.y=oy;it.room=roomOf(ox,oz);return}
 if(it.id==='table'){for(const o of S.items)if(onTable(o.id)&&o.y>0&&inside(grow({x:ox,z:oz,w:it.w,d:it.d,angle:it.angle},.01),o.x,o.z)){o.x+=it.x-ox;o.z+=it.z-oz;o.room=roomOf(o.x,o.z);if(o.obj)o.obj.position.set(o.x,o.y,o.z)}}
 drag.moved=true;it.obj&&it.obj.position.set(it.x,it.y,it.z);
});
function endPointer(e){pointers.delete(e.pointerId);if(pointers.size<2)pinch=null;if(drag&&drag.it&&drag.moved)refresh();if(pointers.size===0)drag=null}
canvas.addEventListener('pointerup',endPointer);canvas.addEventListener('pointercancel',endPointer);
canvas.addEventListener('wheel',e=>{e.preventDefault();zoomBy(e.deltaY<0?1.12:1/1.12)},{passive:false});
function rotateSel(step){if(!selected||S.phase!=='load')return;const t=selected,old=t.angle,norm=v=>((v%360)+360)%360;
 const riders=t.id==='table'?S.items.filter(o=>o!==t&&!o.packed&&onTable(o.id)&&o.y>0&&inside(grow(t,.01),o.x,o.z)):[];
 const saved=riders.map(o=>[o.x,o.z,o.angle,o.room]);
 t.angle=norm(old+step);const a=step*Math.PI/180;
 for(const o of riders){const dx=o.x-t.x,dz=o.z-t.z;o.x=t.x+dx*Math.cos(a)+dz*Math.sin(a);o.z=t.z-dx*Math.sin(a)+dz*Math.cos(a);o.angle=norm(o.angle+step);o.room=roomOf(o.x,o.z)}
 const why=hardConflict(t)||riders.map(o=>hardConflict(o)||(inside(grow(t,.01),o.x,o.z)?'':'Gear would leave the table')).find(Boolean)||'';
 if(why){t.angle=old;riders.forEach((o,i)=>{[o.x,o.z,o.angle,o.room]=saved[i]});toast(why);return}
 syncGear();refresh()}
function removeSel(){if(!selected||S.phase!=='load')return;const t=selected;S.items=S.items.filter(i=>i!==t&&!(t.id==='table'&&onTable(i.id)&&i.y>0&&inside(t,i.x,i.z)));select(null);syncGear();refresh()}
window.addEventListener('keydown',e=>{if(/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName))return;
 if(e.key==='r'||e.key==='R'){rotateSel(e.shiftKey?-15:15)}else if(e.key==='Delete'||e.key==='Backspace'){removeSel();e.preventDefault()}else if(e.key==='Escape'){setPending(null);select(null)}else if(e.key==='+'||e.key==='='){zoomBy(1.2)}else if(e.key==='-'){zoomBy(1/1.2)}});

/* ---------- UI ---------- */
let toastT;function toast(m){const t=$('toast');t.textContent=m;t.classList.add('on');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('on'),2200)}
function select(it){selected=it;$('selName').textContent=it?nameOf(it.id)+(it.y>0?' · on table':''):'Nothing selected';
 $('selInfo').textContent=it?(ROOMS[it.room]?.name||'')+' · '+fmtFt(it.w)+' × '+fmtFt(it.d)+' · '+it.angle+'°'+(lastEval&&lastEval.flags[it.uid]?' · ⚠ '+lastEval.flags[it.uid][0]:''):(pending?'Tap the floor to place '+nameOf(pending):'');
 for(const b of ['rotItemL','rotItemR','delItem'])$(b).disabled=!it||S.phase!=='load';highlight()}
function setPending(id){pending=pending===id?null:id;for(const b of document.querySelectorAll('.cardbtn'))b.setAttribute('aria-pressed',b.dataset.id===pending?'true':'false');$('hint').textContent=pending?'Tap the floor to place '+nameOf(pending)+'. Esc to stop.':'Pick gear, then tap the floor. Drag to move. Keep the cyan walkways clear.';select(selected)}
function buildCards(){const box_=$('cards');box_.replaceChildren();
 const ids=[...Object.keys(GEAR).filter(id=>inv[id]),...Object.keys(PROPS)];
 for(const cat of CATS){const h=document.createElement('div');h.className='cat';h.textContent=cat;box_.append(h);
  for(const id of ids.filter(i=>def(i).cat===cat)){const b=document.createElement('button');b.type='button';b.className='cardbtn';b.dataset.id=id;b.setAttribute('aria-pressed','false');
   const [w,,d]=dimsOf(id);b.innerHTML='<span></span><span class="q"></span><small></small>';b.children[0].textContent=nameOf(id).replace(/ \(.*\)$/,'');b.children[2].textContent=fmtFt(w)+' × '+fmtFt(d)+(def(id).est?' · estimate':'')+(def(id).qty==null&&GEAR[id]?' · count unconfirmed':'');
   b.onclick=()=>{if(S.phase!=='load'){toast('Gear is set. Load-in is over.');return}setPending(id)};box_.append(b)}}
}
function renderPanels(){
 for(const b of document.querySelectorAll('.cardbtn')){const id=b.dataset.id,n=countOf(id),d=def(id),q=b.querySelector('.q');q.textContent=n+' / '+(d.qty==null?'?':d.qty);q.className='q'+(d.qty!=null&&n>d.qty?' over':d.qty==null||d.est?' unk':'')}
 const ev=lastEval;if(!ev)return;const o=$('objectives');o.replaceChildren();
 for(const [room,label] of [['main','Main room · 98.2 × 32.8 ft'],['r2','Room 2 · 35 × 35 ft'],['r3','Room 3 · ≈33 × 35 ft (width placeholder)'],['all','Whole venue · flow and manifest']]){
  const sec=document.createElement('div');sec.className='room';const h=document.createElement('h3');h.textContent=label;sec.append(h);
  for(const x of ev.obj.filter(x=>x.room===room)){const d=document.createElement('div');d.className='obj'+(x.pass?' pass':'');d.innerHTML='<i></i><span></span><small></small>';d.children[0].textContent=x.pass?'✓':'✗';d.children[1].textContent=x.label;d.children[2].textContent=x.detail;sec.append(d)}
  o.append(sec)}
 const passN=ev.obj.filter(x=>x.pass).length;$('objCount').textContent=passN+'/'+ev.obj.length;
 const w=$('warnings');w.replaceChildren();const list=unresolved();for(const [t,d] of list){const li=document.createElement('li');li.innerHTML='<b></b> <span></span>';li.children[0].textContent='⚠ '+t;li.children[1].textContent=d;w.append(li)}
 $('warnCount').textContent=list.length;
 S.score=scoreNow();$('score').textContent=S.score;
 if(selected)select(selected);
}
function unresolved(){
 const base=[
  ['Outlets, circuits and amps','Not measured. Distro boxes mark where power is needed; no load check is done.'],
  ['Ceiling height','Not confirmed for any room. Nothing in this run is flown or stacked high.'],
  ['Rigging points','None known. No truss or hanging is planned here.'],
  ["Wrestling company's truss",'Position and size unknown. It may block sightlines or floor space.'],
  ['Bathrooms','Count, location and route not measured. Drawn as a placeholder off Room 3.'],
  ['Queue path and exits','Outside queue path is unresolved. Only the event entrance is a known way in; other exits are unconfirmed.'],
  ['Room 3 fire exit','Used as the daytime sports entrance only. Not treated as an event entrance.'],
  ['Door positions','Positions and swing are estimates from the scan.'],
  ['Room 3 width','≈33 ft is a placeholder.'],
  ['Ring','About '+S.ring.size+' ft square (12–24 ft) and about 3 ft high. Stays in place; position is an estimate.'],
  ['Capacity','Not approved. No occupancy certificate or assembly license on record. Planning comfort is about 300–400 dancing; about 130 marked going (Dec 28).'],
  ['Gear allocation','Counts come from the public package list. What goes to this show is unconfirmed.'],
  ['Coverage model','PA and light coverage is a planning heuristic (16 m / 100° tops, 9.5 m / 140° lights), not acoustic or photometric analysis.']];
 for(const m of manifest())if(m.flag&&!PROPS[m.id]?.est)base.push([m.name,m.flag]);
 if(S.items.some(i=>i.id==='top'))base.push(['Room 2 tops','The public list has one pair of tops. A second pair is a hire-in until confirmed.']);
 return base;
}

/* ---------- phases ---------- */
const fmtClock=m=>{m=((Math.round(m)%1440)+1440)%1440;let h=Math.floor(m/60),mm=m%60,ap=h>=12?'PM':'AM';h=h%12||12;return h+':'+String(mm).padStart(2,'0')+' '+ap};
function setPhase(p){S.phase=p;const el=$('phase');el.dataset.phase=p;el.textContent={load:'LOAD-IN',doors:'DOORS',set:'SET',strike:'STRIKE',done:'DONE'}[p];
 $('goBtn').textContent={load:'Open doors',doors:'Skip to set',set:'Skip to strike',strike:'Pack all',done:'New run'}[p];
 setPending(null);select(null);renderClock()}
function renderClock(){$('clock').textContent=fmtClock(S.clock);const c=$('countdown');
 if(S.phase==='load'){const left=DOORS_AT-S.clock;c.textContent=Math.floor(left/60)+':'+String(Math.floor(left%60)).padStart(2,'0')+' to doors'+(S.plan?' · paused (plan mode)':'');$('clock').parentElement.classList.toggle('late',left<30)}
 else if(S.phase==='strike'){const left=STRIKE_END-S.clock;c.textContent=Math.max(0,Math.floor(left))+' min to clear the room'}
 else if(S.phase==='done')c.textContent=S.result==='win'?'Run complete':'Run over';
 else c.textContent='show running';}
function scoreNow(){if(!lastEval)return 0;const ev=lastEval;let s=ev.obj.filter(o=>o.pass).length*100;s+=Math.round(((ev.cov.main.pa+ev.cov.main.lx+ev.cov.r2.pa+ev.cov.r2.lx)/4)*200);
 if(S.doorsReport)s+=S.doorsReport.spare*2;if(S.result==='win')s+=S.strikeBonus||0;return s}
function openDoors(force){
 const ev=evaluate();const fails=ev.obj.filter(o=>!o.pass);
 if(fails.length&&!S.plan&&!force){finish('lose','Doors opened at '+fmtClock(S.clock)+' with '+fails.length+' check(s) failing.',fails.map(f=>(ROOMS[f.room]?.name||'Venue')+': '+f.label+' — '+f.detail));return}
 if(fails.length&&S.plan){showResult('','Plan check: '+fails.length+' check(s) still failing',fails.map(f=>(ROOMS[f.room]?.name||'Venue')+': '+f.label+' — '+f.detail),'Keep planning',null);return}
 S.doorsReport={spare:Math.max(0,Math.round(DOORS_AT-S.clock)),at:S.clock};S.clock=DOORS_AT;setPhase('doors');spawnGuests();refresh();
}
function packItem(it){if(it.packed)return;it.packed=true;if(it.id==='table')for(const o of S.items)if(onTable(o.id)&&o.y>0&&inside(it,o.x,o.z))o.packed=true;syncGear();if(S.items.every(i=>i.packed))strikeDone();else{refreshStrike()}}
function refreshStrike(){const left=S.items.filter(i=>!i.packed).length;$('selName').textContent=left+' item(s) left to pack';$('selInfo').textContent='Tap gear to pack it, or Pack all.'}
function strikeDone(){S.strikeBonus=Math.max(0,Math.round(STRIKE_END-S.clock))*3;finish('win','Room cleared at '+fmtClock(S.clock)+'. Every check passed at doors and the strike finished on time.',lastEval.obj.map(o=>'✓ '+(ROOMS[o.room]?.name||'Venue')+': '+o.label))}
function finish(result,text,list){S.result=result;setPhase('done');S.score=scoreNow();$('score').textContent=S.score;const grade=result!=='win'?'—':S.score>=2400?'S':S.score>=2200?'A':S.score>=2000?'B':'C';
 showResult(result,(result==='win'?'WIN · grade '+grade+' · score '+S.score:'LOSE · score '+S.score),[text,...list],'Run again',()=>{resetRun(true)})}
function showResult(kind,title,list,primary,cb){const r=$('result');r.className='result'+(kind?' '+kind:'');$('resultTitle').textContent=title;$('resultText').textContent=list[0]||'';const ul=$('resultList');ul.replaceChildren();for(const t of list.slice(1)){const li=document.createElement('li');li.textContent=t;ul.append(li)}
 $('resultPrimary').textContent=primary;$('resultPrimary').onclick=()=>{r.hidden=true;cb&&cb()};$('resultSecondary').textContent=kind?'Close':'Close';$('resultSecondary').onclick=()=>{r.hidden=true;if(kind==='lose')resetRun(true)};r.hidden=false;$('resultPrimary').focus()}
function resetRun(keepLayout){S.phase='load';S.clock=LOADIN_AT;S.result=null;S.doorsReport=null;S.strikeBonus=0;for(const i of S.items)i.packed=false;if(!keepLayout)S.items=[];guests.length=0;groups.guests.clear();setPhase('load');syncGear();refresh()}

/* ---------- guests ---------- */
const guests=[];let guestMesh=null;
const WP={q:[4.98,-17.8],door:[4.98,-14.3],hall:[4.98,-12.84],main:[2.2,-12.0],p1:[7.4,-12.84],p2:[16.2,-12.84],wc:[21.7,-10.14],wcd:[22.5,-8.8]};
function spawnGuests(){guests.length=0;groups.guests.clear();const n=Math.min(400,S.headcount);const ci=S.items.find(i=>i.id==='checkin'&&!i.packed);
 const main=floorSamples('main'),r2=floorSamples('r2');
 for(let i=0;i<n;i++){const toR2=Math.random()<.4,dest=(toR2?r2:main)[Math.floor(Math.random()*((toR2?r2:main).length||1))]||[0,0];
  const path=[[WP.q[0]+(Math.random()-.5)*1.2,WP.q[1]-i*.05],WP.door,ci?[ci.x+.9,ci.z+.6]:WP.door,WP.hall,...(toR2?[WP.p1]:[WP.main]),dest];
  guests.push({path,seg:0,t:-i*.06,x:path[0][0],z:path[0][1],room:toR2?'r2':'main',home:dest,wc:false})}
 guestMesh=new T.InstancedMesh(new T.CylinderGeometry(.18,.18,1.1,8),new T.MeshStandardMaterial({color:0xf9a8d4}),n);guestMesh.instanceMatrix.setUsage(T.DynamicDrawUsage);groups.guests.add(guestMesh)}
function stepGuests(dt){if(!guestMesh)return;const m4=new T.Matrix4();const speed=1.4*(S.phase==='set'?3:4);
 guests.forEach((g,i)=>{g.t+=dt;if(g.t<0){m4.makeTranslation(g.x,.55,g.z);guestMesh.setMatrixAt(i,m4);return}
  const tgt=g.path[g.seg+1];
  if(tgt){const dx=tgt[0]-g.x,dz=tgt[1]-g.z,L=Math.hypot(dx,dz),st=speed*dt;if(L<=st){g.x=tgt[0];g.z=tgt[1];g.seg++}else{g.x+=dx/L*st;g.z+=dz/L*st}}
  else if(S.phase==='set'&&!g.wc&&Math.random()<dt*.02){g.wc=true;const back=g.room==='main'?[WP.main,WP.hall,WP.p1]:[WP.p1];g.path=[[g.x,g.z],...(g.room==='main'?[WP.main,WP.hall]:[]),WP.p1,WP.p2,WP.wc,WP.wcd,WP.wc,WP.p2,...back.reverse().slice(0,g.room==='main'?3:1),g.home];g.seg=0}
  const bob=S.phase==='set'&&!g.path[g.seg+1]?Math.abs(Math.sin(performance.now()/180+i))*.15:0;m4.makeTranslation(g.x,.55+bob,g.z);guestMesh.setMatrixAt(i,m4)});
 guestMesh.instanceMatrix.needsUpdate=true}

/* ---------- loop ---------- */
let last=performance.now(),phaseT=0;
let looping=false;
function tick(now){looping=true;if(document.hidden){looping=false;last=now;return}if(suspended){last=now;requestAnimationFrame(tick);return}const dt=Math.min(.1,(now-last)/1000);last=now;
 if(!S.paused&&$('result').hidden){
  if(S.phase==='load'&&!S.plan){S.clock+=dt;if(S.clock>=DOORS_AT){S.clock=DOORS_AT;openDoors()}renderClock()}
  else if(S.phase==='doors'){phaseT+=dt;S.clock=Math.min(DOORS_AT+60,S.clock+dt*3);stepGuests(dt);renderClock();if(phaseT>20){phaseT=0;setPhase('set')}}
  else if(S.phase==='set'){phaseT+=dt;S.clock=Math.min(SET_END,S.clock+dt*16);stepGuests(dt);renderClock();pulseLights(now);if(S.clock>=SET_END){phaseT=0;startStrike()}}
  else if(S.phase==='strike'){S.clock+=dt;renderClock();if(S.clock>=STRIKE_END){S.clock=STRIKE_END;finish('lose','Strike overran 7:30 AM with '+S.items.filter(i=>!i.packed).length+' item(s) still on the floor.',[])}}
 }
 renderer.render(scene,cam);if(document.hidden)looping=false;else requestAnimationFrame(tick)}
canvas.addEventListener('webglcontextlost',ev=>ev.preventDefault());
canvas.addEventListener('webglcontextrestored',()=>{resize();renderer.render(scene,cam)});
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!looping){last=performance.now();requestAnimationFrame(tick)}});
function pulseLights(now){
 if(!groups.fx.children.length&&lastEval){for(const it of S.items.filter(i=>!i.packed&&roleOf(i.id)==='light')){const r=it.id==='lasercube-2w'?12:9.5,a=it.angle*Math.PI/180;const g=new T.CircleGeometry(r,28,a-Math.PI/2-70*Math.PI/180,140*Math.PI/180);g.rotateX(-Math.PI/2);const m=new T.Mesh(g,new T.MeshBasicMaterial({color:0xffffff,transparent:true,opacity:.16,depthWrite:false,side:T.DoubleSide}));m.position.set(it.x,.06,it.z);m.userData.uid=it.uid;groups.fx.add(m)}}
 for(const m of groups.fx.children){m.material.color.setHSL((now/1000*.25+m.userData.uid*.17)%1,1,.55);m.material.opacity=.1+.08*Math.abs(Math.sin(now/240+m.userData.uid))}}
function startStrike(){S.clock=SET_END;guests.length=0;groups.guests.clear();groups.fx.clear();setPhase('strike');refreshStrike()}

/* ---------- presets (layouts) ---------- */
// Coordinates in metres on the Dec 28 scan. Planning suggestions only.
const BOOTH_MAIN=[['table',-2.0,5.4,180],['cdj-3000',-2.6,5.4,180],['djm-a9',-2.0,5.4,180],['cdj-3000',-1.4,5.4,180],['zlx-15bt',-5.2,4.9,170],['zlx-15bt',1.6,4.9,190],['s181',-4.5,5.1,180],['s181',.9,5.1,180],['gx7',-3.4,5.4,180],['distro',-4.0,5.85,0],['j-six',-.6,5.75,180],['vertigo-tri-led',-5.45,-2.0,90],['vertigo-tri-led',2.0,-6.0,270],['haze-1dx',-5.45,-9.5,90],['checkin',2.4,-14.3,0]];
const ROOM2_A=[['table',9.4,-5.0,180],['xdj-xz',9.4,-5.0,180],['top',6.0,-5.1,139],['top',12.8,-5.1,221],['cva-118',7.2,-5.05,180],['ekx-15sp',11.0,-5.05,180],['distro',8.0,-4.85,0],['vertigo-tri-led',4.45,-8.5,90],['lasercube-2w',14.35,-8.5,270],['tl60',17.0,-10.0,0]];
const ROOM2_B=[['table',4.65,-8.4,90],['xdj-xz',4.65,-8.4,90],['top',4.55,-5.1,125],['top',4.55,-11.4,55],['cva-118',4.6,-6.3,90],['ekx-15sp',4.6,-10.45,90],['distro',5.45,-7.0,0],['vertigo-tri-led',14.35,-6.0,250],['lasercube-2w',14.35,-10.5,290],['tl60',17.0,-10.0,0]];
const LAYOUTS={'01 Empty venue':[],'03 FOH Run Plan · Room 2 booth on the north wall':[...BOOTH_MAIN,...ROOM2_A],'03 FOH Run Plan · Room 2 booth on the west wall':[...BOOTH_MAIN,...ROOM2_B]};
function loadPlan(list,name){S.items=[];for(const [id,x,z,a] of list){if(!def(id))continue;const it=newItem(id,x,z,a);if(onTable(id)){const t=tableUnder(it);if(t)it.y=t.h}S.items.push(it)}if(name)S.layoutName=name;$('layoutName').value=S.layoutName;resetRun(true)}

/* ---------- export, import, print ---------- */
function exportData(){const ev=evaluate(),rr=ringRect();return {
 schema:'nnc-venue-run/1',exported:new Date().toISOString(),layoutName:S.layoutName,
 show:{name:'AfterJinx 2026',date:'2026-12-30',doors:'11:45 PM (public listing)',note:'Planning venue on the Dec 28 scan. The public listing is unchanged.'},
 units:'metres from the scan origin; +X toward Room 3, +Z toward the far end; angle in degrees',
 ring:{sizeFt:S.ring.size,along:S.ring.along,across:S.ring.across,x:rr.x,z:rr.z,status:'stays in place; position estimate'},
 planningHeadcount:S.headcount,
 items:S.items.map((i,n)=>({n:n+1,id:i.id,name:nameOf(i.id),room:i.room,x:+i.x.toFixed(4),z:+i.z.toFixed(4),y:+i.y.toFixed(4),angle:i.angle,w:+i.w.toFixed(4),h:+i.h.toFixed(4),d:+i.d.toFixed(4),estimate:!!PROPS[i.id],warnings:ev.flags[i.uid]||[]})),
 cables:ev.cables.filter(c=>c.path).map(c=>({kind:c.kind,from:S.items.indexOf(c.from)+1,to:S.items.indexOf(c.to)+1,lengthM:+c.len.toFixed(2),crosses:c.hits})),
 objectives:ev.obj.map(o=>({id:o.id,room:o.room,label:o.label,pass:o.pass,detail:o.detail})),
 manifest:manifest(),unresolved:unresolved().map(([t,d])=>({item:t,note:d})),
 planner:{version:2,ring:[true,S.ring.size,S.ring.along,S.ring.across],items:S.items.filter(i=>inv[i.id]||['table','checkin','security','barrier','distro','top'].includes(i.id)).slice(0,120).map(i=>{const pid=inv[i.id]?i.id:i.id==='distro'||i.id==='top'?'generic':i.id;return {id:pid,x:+i.x.toFixed(5),y:+i.y.toFixed(5),z:+i.z.toFixed(5),angle:i.angle,text:pid==='generic'?nameOf(i.id).slice(0,160):'',w:+i.w.toFixed(5),h:+i.h.toFixed(5),d:+i.d.toFixed(5),anchor:false}})}}}
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),3000)}
function importData(text){const v=JSON.parse(text);if(v.schema!=='nnc-venue-run/1'||!Array.isArray(v.items)||v.items.length>160)throw Error('Not a FOH run file');
 const items=[];for(const o of v.items){if(typeof o.id!=='string'||(!Object.hasOwn(PROPS,o.id)&&!Object.hasOwn(GEAR,o.id)))throw Error('Unknown item '+o.id);for(const k of ['x','z','angle'])if(!Number.isFinite(o[k]))throw Error('Bad coordinate');const it=newItem(o.id,o.x,o.z,((o.angle%360)+360)%360);it.y=Number.isFinite(o.y)?o.y:0;
 if(PROPS[o.id]&&[o.w,o.h,o.d].every(n=>Number.isFinite(n)&&n>0))Object.assign(it,{w:o.w,h:o.h,d:o.d})
 items.push(it)}
 if(v.ring&&Number.isInteger(v.ring.sizeFt)&&v.ring.sizeFt>=12&&v.ring.sizeFt<=24)S.ring.size=v.ring.sizeFt;for(const k of ['along','across'])if(Number.isInteger(v.ring?.[k])&&Math.abs(v.ring[k])<=100)S.ring[k]=v.ring[k];$('ringSize').value=S.ring.size;$('ringOut').textContent=S.ring.size+' ft';
 if(Number.isFinite(v.planningHeadcount))S.headcount=Math.min(400,Math.max(50,Math.round(v.planningHeadcount/10)*10));$('headcount').value=S.headcount;$('headOut').textContent=S.headcount;
 S.items=items;S.layoutName=String(v.layoutName||'Imported').slice(0,60);$('layoutName').value=S.layoutName;buildVenue();resetRun(true);toast('Imported '+items.length+' items')}
function esc(s){return String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function overheadSVG(){const ev=evaluate(),k=22,x0=-6.6,z0=-19.2,W=(25.6-x0)*k,H=(15.6-z0)*k,X=x=>((x-x0)*k).toFixed(1),Z=z=>((z-z0)*k).toFixed(1);
 const poly=(r,fill,stroke,extra='')=>'<polygon points="'+corners(r).map(([x,z])=>X(x)+','+Z(z)).join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" '+extra+'/>';
 let s='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+W.toFixed(0)+' '+H.toFixed(0)+'" font-family="system-ui,sans-serif">';
 s+='<rect width="100%" height="100%" fill="#fff"/>';
 for(const [room,r] of FLOORS)s+=poly(r,room==='main'?'#eef2f6':room==='r2'?'#e3f3f1':'#f6ece2','none');
 s+=poly(FIELD,'#e2ebe5','#9bb3a4','stroke-dasharray="4 3"');s+=poly(BATH,'#fff4d6','#c98a00','stroke-dasharray="4 3"');s+=poly(QUEUE_OUT,'#fff4d6','#c98a00','stroke-dasharray="4 3"');
 for(const w of WALKS)for(const r of walkRects(w))s+=poly(r,'rgba(0,170,200,.12)','none');
 for(const c of CLEAR)s+=poly(c.r,'rgba(0,170,200,.18)','#0aa','stroke-dasharray="3 2"');
 const rr=ringRect();s+=poly(grow(rr,.914),'none','#d33','stroke-dasharray="4 3"')+poly(rr,'#ffe2b8','#b46b00');
 for(const w of WALLS)s+=poly(w,'#334','#334');
 for(const d of DOORS){s+='<text x="'+X(d.x)+'" y="'+Z(d.z+(d.id==='ent'||d.id==='fx'?-.5:0))+'" font-size="10" text-anchor="middle" fill="'+(d.id==='fx'?'#b00':'#066')+'">'+esc(d.label)+'</text>'}
 for(const c of ev.cables)if(c.path)s+='<polyline points="'+c.path.map(([x,z])=>X(x)+','+Z(z)).join(' ')+'" fill="none" stroke="'+(c.hits.length?'#d00':c.kind==='power'?'#d97706':c.kind==='speaker'?'#8b5cf6':'#0284c7')+'" stroke-width="1.2" stroke-dasharray="'+(c.kind==='signal'?'4 2':'none')+'"/>';
 S.items.forEach((i,n)=>{const bad=ev.flags[i.uid];s+=poly(footprint(i),bad?'#fecaca':'#cfe8ff',bad?'#d00':'#1e3a8a','stroke-width="1"');const [fx,fz]=facing(i);if(['top','light'].includes(roleOf(i.id)))s+='<line x1="'+X(i.x)+'" y1="'+Z(i.z)+'" x2="'+X(i.x+fx*1.2)+'" y2="'+Z(i.z+fz*1.2)+'" stroke="#1e3a8a" stroke-width="1"/>';s+='<text x="'+X(i.x)+'" y="'+(+Z(i.z)+3)+'" font-size="8" text-anchor="middle" font-weight="700">'+(n+1)+'</text>'});
 for(const [t,x,z,c] of [['MAIN ROOM · 98.2 × 32.8 ft',-.9,-2],['ROOM 2 · 35 × 35 ft',9.4,-9.6],['ROOM 3 · ≈33 × 35 ft ?',18.8,-8],['TURF · OFF LIMITS',14.4,5.3],['RING ≈ '+S.ring.size+' ft',rr.x,rr.z],['BATHROOMS ?',23.8,-11.6],['QUEUE ?',4.98,-18.4]])s+='<text x="'+X(x)+'" y="'+Z(z)+'" font-size="11" font-weight="700" text-anchor="middle" fill="#223">'+esc(t)+'</text>';
 for(const [t,x,z] of WARN_PINS)s+='<text x="'+X(x)+'" y="'+Z(z+.7)+'" font-size="8.5" text-anchor="middle" fill="#8a5300">⚠ '+esc(t)+'</text>';
 const sb=10*ft;s+='<line x1="'+X(-6)+'" y1="'+Z(-18.6)+'" x2="'+X(-6+sb)+'" y2="'+Z(-18.6)+'" stroke="#000" stroke-width="2"/><text x="'+X(-6)+'" y="'+Z(-18.0)+'" font-size="9">10 ft</text>';
 s+='<text x="'+X(-6)+'" y="'+Z(15.3)+'" font-size="9">→ far end (+Z). Overhead, not to construction tolerance.</text></svg>';return s}
function printOverhead(){const ev=evaluate(),m=manifest(),p=$('print');
 const row=c=>'<tr>'+c.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>';
 p.innerHTML='<h1>AfterJinx 2026 · FOH run overhead · '+esc(S.layoutName)+'</h1><p>Wed Dec 30, 2026 · doors 11:45 PM (public listing) · planning venue, Dec 28 scan · printed '+esc(new Date().toLocaleString())+'</p><p class="warn"><b>PLANNING ONLY.</b> Capacity, power, rigging, exits and bathrooms are unresolved. Nothing here is approved.</p>'+overheadSVG()+
 '<h2 class="pb">Objectives</h2><table><tr><th>Room</th><th>Check</th><th>Result</th><th>Detail</th></tr>'+ev.obj.map(o=>row([ROOMS[o.room]?.name||'Venue',o.label,o.pass?'PASS':'FAIL',o.detail])).join('')+'</table>'+
 '<h2>Placed items</h2><table><tr><th>#</th><th>Item</th><th>Room</th><th>X m</th><th>Z m</th><th>Angle</th><th>W × D</th><th>Warnings</th></tr>'+S.items.map((i,n)=>row([n+1,nameOf(i.id),ROOMS[i.room]?.short||'',i.x.toFixed(2),i.z.toFixed(2),i.angle+'°',fmtFt(i.w)+' × '+fmtFt(i.d),(ev.flags[i.uid]||[]).join('; ')])).join('')+'</table>'+
 '<h2>Manifest vs public gear list</h2><table><tr><th>Item</th><th>Placed</th><th>Listed</th><th>Package</th><th>Rooms</th><th>Confirm</th></tr>'+m.map(r=>row([r.name,r.placed,r.listed,r.package,r.rooms,r.flag])).join('')+'</table>'+
 '<h2>Unresolved</h2><table>'+unresolved().map(([t,d])=>row(['⚠ '+t,d])).join('')+'</table>';
 setTimeout(()=>window.print(),50)}

/* ---------- persistence ---------- */
const embedded=(()=>{try{return window.parent!==window&&typeof window.parent.returnToVenue==='function'}catch{return false}})()
const KEY=embedded?'nnc-venue-run-map-copy-v1':'nnc-venue-run-v1'
if(embedded){view.az=Math.PI/2+1.18;view.el=.81}
let suspended=embedded,sourcePlan,firstOpen=true
function returnMode(mode){
 suspended=true
 window.parent.returnToVenue(mode)
}
if(embedded){
 for(const [id,mode] of [['returnMap','map'],['returnLaser','laser']]){
  $(id).onclick=e=>{e.preventDefault();returnMode(mode)}
 }
 document.querySelectorAll('a[href="/staff/venue/"]').forEach(a=>a.onclick=e=>{e.preventDefault();returnMode('map')})
 $('copyInfo').hidden=false
 $('useMap').onclick=()=>{
  if(confirm('Restart rehearsal with the latest map? This replaces the rehearsal copy only.'))copyMap()
 }
}
function copyMap(){
 const [visible,size,along,across]=sourcePlan.ring
 const accepted=sourcePlan.items.filter(t=>Object.hasOwn(GEAR,t.id)||Object.hasOwn(PROPS,t.id))
 const skipped=sourcePlan.items.length-accepted.length
 S.ring={size,along,across}
 S.items=accepted.map(t=>Object.assign(newItem(t.id,t.x,t.z,t.angle),{y:t.y,w:t.w,h:t.h,d:t.d}))
 S.layoutName='Map rehearsal'
 $('layoutName').value=S.layoutName
 $('ringSize').value=size;$('ringOut').textContent=size+' ft'
 S.plan=true;$('modeBtn').textContent='Plan mode';$('modeBtn').setAttribute('aria-pressed','true')
 S.paused=false;$('pauseBtn').textContent='Pause';pending=null;select(null)
 buildVenue();resetRun(true);fit(true)
 $('copyStatus').textContent=accepted.length+' copied · '+skipped+' map-only items · FX and presets stay on map'
}
window.resumeVenueRun=plan=>{
 sourcePlan=plan
 if(firstOpen&&!hadDraft)copyMap()
 else $('copyStatus').textContent='Saved rehearsal · Use latest map to replace this copy'
 firstOpen=false;suspended=false;resize()
 if(window.runUnsaved)$('copyStatus').textContent='Unsaved · export JSON'
}

function save(){try{localStorage.setItem(KEY,JSON.stringify({layoutName:S.layoutName,ring:S.ring.size,along:S.ring.along,across:S.ring.across,headcount:S.headcount,plan:S.plan,items:S.items.map(i=>[i.id,i.x,i.z,i.angle,i.y,i.w,i.h,i.d])}));window.runUnsaved=false}catch{window.runUnsaved=true;$('copyInfo').hidden=false;$('useMap').hidden=!embedded;$('copyStatus').textContent='Unsaved · export JSON'}}
function restore(){try{const v=JSON.parse(localStorage.getItem(KEY)||'null');if(!v||!Array.isArray(v.items))return false;S.layoutName=String(v.layoutName||S.layoutName).slice(0,60);if(Number.isInteger(v.ring)&&v.ring>=12&&v.ring<=24)S.ring.size=v.ring;if(Number.isFinite(v.headcount))S.headcount=Math.min(400,Math.max(50,v.headcount));S.plan=!!v.plan;
 for(const k of ['along','across'])if(Number.isInteger(v[k])&&Math.abs(v[k])<=100)S.ring[k]=v[k];
 S.items=v.items.filter(a=>def(a[0])).map(([id,x,z,a,y,w,h,d])=>{const it=newItem(id,x,z,a);it.y=y||0;if([w,h,d].every(n=>Number.isFinite(n)&&n>0))Object.assign(it,{w,h,d});return it});return true}catch{return false}}

/* ---------- wiring ---------- */
function wire(){
 const tabs=[...document.querySelectorAll('.tabs [role=tab]')];
 const show=t=>{for(const b of tabs)b.setAttribute('aria-selected',b.dataset.tab===t?'true':'false');for(const id of ['gear','obj','warn','files']){const el=$('tab-'+id);const desktop=matchMedia('(min-width:821px)').matches;el.hidden=id==='gear'?(!desktop&&t!=='gear'):id!==t}};
 for(const b of tabs)b.onclick=()=>show(b.dataset.tab);
 const initial=()=>show(matchMedia('(min-width:821px)').matches?'obj':'gear');initial();matchMedia('(min-width:821px)').addEventListener('change',initial);
 $('viewBtn').onclick=()=>{view.plan=!view.plan;$('viewBtn').textContent=view.plan?'3D':'Plan';fit(false)};
 $('rotL').onclick=()=>{view.az-=Math.PI/4;placeCam()};$('rotR').onclick=()=>{view.az+=Math.PI/4;placeCam()};
 $('zoomIn').onclick=()=>zoomBy(1.25);$('zoomOut').onclick=()=>zoomBy(1/1.25);$('fitBtn').onclick=()=>fit(true);
 $('focusSel').onchange=e=>{focusKey=e.target.value;fit(true)};
 for(const id of ['lyrCover','lyrCable'])$(id).onchange=()=>{drawCover();drawCables()};
 $('lyrFlow').onchange=e=>groups.walk.visible=e.target.checked;$('lyrWarn').onchange=e=>groups.warn.visible=e.target.checked;
 $('rotItemL').onclick=()=>rotateSel(-15);$('rotItemR').onclick=()=>rotateSel(15);$('delItem').onclick=removeSel;
 $('modeBtn').onclick=()=>{S.plan=!S.plan;$('modeBtn').setAttribute('aria-pressed',S.plan?'true':'false');$('modeBtn').textContent=S.plan?'Plan mode':'Run mode';renderClock();save()};
 $('pauseBtn').onclick=()=>{S.paused=!S.paused;$('pauseBtn').textContent=S.paused?'Resume':'Pause'};
 $('goBtn').onclick=()=>{if(S.phase==='load')openDoors();else if(S.phase==='doors'){phaseT=0;S.clock=DOORS_AT+60;setPhase('set')}else if(S.phase==='set'){phaseT=0;startStrike()}else if(S.phase==='strike'){for(const i of S.items)i.packed=true;syncGear();strikeDone()}else resetRun(true)};
 const sel=$('layoutSel');for(const k of Object.keys(LAYOUTS))sel.append(new Option(k,k));sel.value=Object.keys(LAYOUTS)[1];
 $('loadLayout').onclick=()=>{loadPlan(LAYOUTS[sel.value],sel.value.startsWith('01')?'01 Empty venue':'03 FOH Run Plan');toast('Loaded '+sel.value)};
 $('layoutName').oninput=e=>{S.layoutName=e.target.value.slice(0,60);save()};
 $('ringSize').oninput=e=>{S.ring.size=+e.target.value;$('ringOut').textContent=S.ring.size+' ft';buildVenue();refresh()};
 $('headcount').oninput=e=>{S.headcount=+e.target.value;$('headOut').textContent=S.headcount;save()};
 $('exportBtn').onclick=()=>download('NNC-foh-run-'+S.layoutName.replace(/[^a-z0-9]+/gi,'-').toLowerCase()+'.json',JSON.stringify(exportData(),null,2),'application/json');
 $('importBtn').onclick=()=>$('importFile').click();
 $('importFile').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{importData(await f.text())}catch(err){toast('Import rejected · '+err.message)}};
 $('printBtn').onclick=printOverhead;
 $('clearBtn').onclick=()=>{if(S.phase!=='load')return;S.items=[];select(null);syncGear();refresh()};
 window.addEventListener('resize',resize);if(window.ResizeObserver)new ResizeObserver(()=>resize()).observe(canvas);window.addEventListener('afterprint',resize);
}

/* ---------- boot ---------- */
buildVenue();buildWalks();buildWarn();buildCards();wire();
const hadDraft=restore();if(!hadDraft)loadPlan([],'03 FOH Run Plan');
$('ringSize').value=S.ring.size;$('ringOut').textContent=S.ring.size+' ft';$('headcount').value=S.headcount;$('headOut').textContent=S.headcount;$('layoutName').value=S.layoutName;
$('modeBtn').setAttribute('aria-pressed',S.plan?'true':'false');$('modeBtn').textContent=S.plan?'Plan mode':'Run mode';
buildVenue();setPhase('load');syncGear();resize();fit(true);refresh();requestAnimationFrame(tick);

// Test and automation hook (read-mostly). Used by tests/venue-run.mjs.
window.__fohRun={state:S,evaluate,exportData,overheadSVG,layouts:Object.keys(LAYOUTS),
 load(name){loadPlan(LAYOUTS[name],'03 FOH Run Plan')},rotate(uid,step){const it=S.items.find(i=>i.uid===uid);if(it){select(it);rotateSel(step)}},importText:t=>importData(t),place:(id,x,z,a)=>!!tryPlace(id,x,z,a||0),openDoors:()=>openDoors(),
 skip(){$('goBtn').click()},
 screenOf(x,z,y=0){const v=new T.Vector3(x,y,z).project(cam),r=canvas.getBoundingClientRect();return {x:r.left+(v.x+1)/2*r.width,y:r.top+(1-v.y)/2*r.height}},setClock(m){S.clock=m},manifest,unresolved};
})();
