import{r as ve,j as Gi}from"./react-_-wbOtcB.js";import{c6 as ie,M as H,V as w,an as T,c7 as F,al as ne,am as V,c8 as Kt,C as K,c9 as ns,ca as os,cb as bt,cc as ei,av as Xt,cd as ji,ak as xe,ce as ti,cf as Vi,cg as Wt,ch as si,b_ as ii,L as Ve,a3 as ce,a1 as Ee,ci as it,aG as Ki,B as Xi,aE as Mt,b as ft,H as Wi,U as Yi,n as Yt,m as $t,cj as J,bO as It,bj as $i,g as P,ck as rs,cl as qi,cm as j,ab as Zi,a as qt,bK as Me,D as st,bJ as ni,e as oi,cn as C,co as Tt,cp as Qi,ag as Ji,cq as as,cr as cs,cs as en,ct as _t,cu as X,bC as de,cv as tn,cw as ri,cx as ai,S as ke,cy as ls,cz as ci,cA as sn,cB as Qe,cC as li,cD as le,f as ue,cE as nn,cF as on,cG as hi,cH as rn,cI as an,a4 as cn,a2 as ln,a5 as hn,a6 as di,$ as dn,a0 as un,cJ as Lt,cK as fn,cL as pn,cM as mn,cN as gn,P as ui,cO as yn,cP as xn,cQ as vn,cR as wn,cS as fi,cT as bn,b$ as Zt,cU as vs,cV as ws,cW as bs,d as Ms,cX as Mn,cY as Tn,cZ as _n,c_ as Ue,c$ as Ce,d0 as mt,d1 as An,af as Sn,I as En,_ as kn,Z as Ts,bp as Rn,d2 as pi,d3 as mi,i as In,aB as gi,bV as Ln,d4 as Pn,d5 as _s,d6 as zn,bs as nt,d7 as We,d8 as ot,d9 as Dn}from"./three-core-CCodYl9d.js";import{A as Cn,w as Nn,S as As,x as Ie,y as Ss,j as Fn,z as Es,l as On,h as Un,F as Hn,B as Bn,g as Gn,C as jn,D as Vn,E as Kn,d as Xn,H as ks}from"./sortie-BoPgGizr.js";import{I as Y,H as Je,J as Wn,B as k,aE as yi,aF as Yn,aG as $n,g as he,a5 as He,al as qn,aH as Zn,a as $,R as gt,aa as Ye,aI as Qn,aJ as Jn,aK as se,aL as je,aM as Rs,ae as hs,ai as Se,aN as Is,aO as eo,aw as ds,aP as to,aQ as so,aR as ge,aS as ee,aT as Te,aU as xi,aV as vi,aW as io,ay as no,ao as oo,T as ro,Q as ao,aX as co,aY as lo}from"./index-DLwiQqSn.js";import{W as ho}from"./three-renderer-CvVfxe93.js";const Qt=8e3,uo=150/Qt;function wi(a){return a*uo}function Nc(a){const e=wi(a);return[Qt*(1-Math.cos(e)),6150,Qt*Math.sin(e)-2700]}const Ls=new WeakMap;function fo(a){const e=Ls.get(a);if(e)return e;a.updateWorldMatrix(!0,!0);const t=a.matrixWorld.clone().invert(),s=new H,n=new w,o=[];a.traverse(r=>{if(!(r instanceof T))return;const c=r.geometry.getAttribute("position");s.multiplyMatrices(t,r.matrixWorld);for(let l=0;l<c.count;++l)n.fromBufferAttribute(c,l).applyMatrix4(s),o.push(n.x,n.y,n.z)});const i=Float32Array.from(o);return Ls.set(a,i),i}function po(a,e,t,s,n,o){const i=fo(e),r=Math.tan(a.fov*Math.PI/360)/n,c=t*.92*r,l=s*.86*r,d=new ie().copy(a.quaternion).invert().multiply(e.quaternion),h=new H().makeRotationFromQuaternion(d).scale(e.scale).elements;let u=1/0,f=-1/0,p=1/0,g=-1/0,y=-1/0;for(let E=0;E<i.length;E+=3){const I=i[E],z=i[E+1],U=i[E+2],W=I*h[0]+z*h[4]+U*h[8],fe=I*h[1]+z*h[5]+U*h[9],B=I*h[2]+z*h[6]+U*h[10];u=Math.min(u,W-c*B),f=Math.max(f,W+c*B),p=Math.min(p,fe-l*B),g=Math.max(g,fe+l*B),y=Math.max(y,B)}if(!i.length)return;const m=Math.max((f-u)/(2*c),(g-p)/(2*l),y+2*a.near),x=(f+u)/2,v=(g+p)/2;if(a.position.set(x,v,m).applyQuaternion(a.quaternion).add(e.position),!o||!a.view||o.view.zoom===1&&a.zoom===1)return;const{zoom:b,x:_,y:A}=o.view;let M=_*t,R=A*s;if(b>1){const E=b/(2*r);let I=1/0,z=0,U=0;for(let W=0;W<i.length;W+=3){const fe=i[W],B=i[W+1],Re=i[W+2],Ke=E/(m-(fe*h[2]+B*h[6]+Re*h[10])),Xe=M+(fe*h[0]+B*h[4]+Re*h[8]-x)*Ke,xs=R-(fe*h[1]+B*h[5]+Re*h[9]-v)*Ke,Et=Xe-Math.min(.27*t,Math.max(-.27*t,Xe)),kt=xs-Math.min(.27*s,Math.max(-.27*s,xs)),Rt=Et*Et+kt*kt;if(Rt<I&&(I=Rt,z=Et,U=kt,!Rt))break}M-=z,R-=U,z&&(o.view.x=M/t),U&&(o.view.y=R/s)}a.zoom=b,a.view.offsetX=o.offsetX-M,a.view.offsetY=o.offsetY-R,a.updateProjectionMatrix()}function mo(a,e){const t=Math.tan(19*Math.PI/360);return Math.min(42,Math.atan(t*e/a)*360/Math.PI)}function go(a,e,t,s,n,o){const i=Math.max(t,s);a.setViewOffset(e,i,e/2-n,i/2-o,e,t)}function yo(a,e,t){return Math.max(t,Math.min(1,Math.sqrt(32e4/(a*e))))}class xo extends F{positions=new Float32Array(768);tips=new Float32Array(384);lines;points;constructor(){super();const e=new ne,t=new ne;e.setAttribute("position",new V(this.positions,3).setUsage(Kt)),t.setAttribute("position",new V(this.tips,3).setUsage(Kt));const s=new Float32Array(this.positions.length),n=new K(16736797),o=new K(16773557);for(let i=0;i<s.length;i+=6)n.toArray(s,i),o.toArray(s,i+3);e.setAttribute("color",new V(s,3)),this.lines=new ns(e,new os({vertexColors:!0,toneMapped:!1})),this.points=new bt(t,new ei({color:16736544,size:2.6,sizeAttenuation:!1,toneMapped:!1})),this.lines.frustumCulled=this.points.frustumCulled=!1,this.add(this.lines,this.points),this.visible=!1}dispose(){for(const e of[this.lines,this.points])e.geometry.dispose(),e.material.dispose()}update(e){let t=0;const s=(n,o)=>{if(t*3>=this.tips.length)return;const{position:i,velocity:r}=n,c=Math.min(o,n.age),l=t*6;this.positions[l]=i.x-c*r.x,this.positions[l+1]=i.y-c*r.y,this.positions[l+2]=i.z-c*r.z,i.toArray(this.positions,l+3),i.toArray(this.tips,t*3),t++};if(e)for(const n of e.particles)s(n,n.source==="AAA"?.085:.18);if(this.visible=t>0,this.lines.geometry.setDrawRange(0,t*2),this.points.geometry.setDrawRange(0,t),t)for(const n of[this.lines,this.points])n.geometry.attributes.position.needsUpdate=!0}}const bi=1536;function vo(a){const[e,t,,s,n]=a,o=Math.min(e,t,s,n);return o===s?"aft":o===n?"body":o===e?"left":"right"}const wo=`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  uniform float seconds;
  attribute vec4 originTime;
  attribute vec4 flow;
  attribute vec4 shape;
  varying vec2 coord;
  varying vec4 plume;
  void main() {
    float age = seconds - originTime.w;
    if (age < 0. || age > shape.x) {
      gl_Position = vec4(2.,2.,2.,1.);
      return;
    }
    float t = age/shape.x;
    float heat = shape.y;
    float seed = shape.w;
    float angle = seed + age*(seed*.34 - 1.);
    float width = flow.w * (.68 + .34*sin(seed*3.7));
    float radius = width * (.52 + 1.63*sqrt(t) + .8*t);
    float trail = .061 * (1. - exp(-age/.061));
    vec3 centre = originTime.xyz + flow.xyz*trail;
    centre += vec3(.67+sin(seed)*.65,.22+heat*3.05,cos(seed)*.72) * age;
    vec4 eye = viewMatrix * vec4(centre,1.);
    // Fade near the eye so close inspection cannot fill the view with a single card.
    float proximity = smoothstep(.24,1.8,-eye.z/radius);
    eye.xy += position.xy * radius * 2.;
    gl_Position = projectionMatrix * eye;
    coord = mat2(cos(angle),-sin(angle),sin(angle),cos(angle)) * (uv*2.-1.);
    plume = vec4(t,heat,shape.z * proximity,seed);
    #include <logdepthbuf_vertex>
  }
`,bo=`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  uniform highp sampler3D turbulence;
  varying vec2 coord;
  varying vec4 plume;
  void main() {
    #include <logdepthbuf_fragment>
    float r2 = dot(coord,coord);
    if (r2 > 1.) discard;
    float t = plume.x;
    float heat = plume.y;
    vec3 p = vec3(coord*.48,plume.w+t*.41);
    float n = texture(turbulence,p).r;
    float fine = texture(turbulence,p*2.7).r;
    float edge = r2 + (.52 - n)*.63 + (.48 - fine)*.32;
    float cloud = 1. - smoothstep(.02,1.,edge);
    float opacity = plume.z*cloud*(1.-t)*(1.-t);
    float flame = heat * (1.-smoothstep(.0,.071,t)) * (1.-smoothstep(.01,.55,edge));
    vec3 smoke = mix(vec3(.67,.7,.71),vec3(.052,.043,.038),smoothstep(.0,.53,heat));
    smoke *= .6 + .56*n + .36*fine + .12*coord.y;
    vec3 fire = mix(vec3(2.4,.25,.025),vec3(5.3,2.,.27),smoothstep(.24,.84,flame));
    gl_FragColor = vec4(mix(smoke,fire,flame),min(1.,opacity*(1.+flame)));
  }
`;class Mo extends T{origin=Pt();flow=Pt();shape=Pt();last=new Map;next=0;end=0;at=new w;velocity=new w;constructor(e){const t=new Xt,s=new ji;s.setIndex(t.index),s.setAttribute("position",t.getAttribute("position")),s.setAttribute("uv",t.getAttribute("uv")),super(s,new xe({uniforms:{seconds:{value:0},turbulence:{value:e}},vertexShader:wo,fragmentShader:bo,transparent:!0,depthWrite:!1})),s.setAttribute("originTime",this.origin),s.setAttribute("flow",this.flow),s.setAttribute("shape",this.shape),this.frustumCulled=!1,this.reset()}reset(){this.visible=!1,this.geometry.instanceCount=this.next=this.end=0,this.last.clear()}update(e){this.visible&&e>this.end&&this.reset(),this.material.uniforms.seconds.value=e}emit(e,t,s,n,o,i){const r=this.last.get(e),c=r?s-r.time:0;if(r&&!c)return;const l=r?t.distanceTo(r.position):0,d=.95+1.65*n,h=r&&c>0&&c<=.25&&l<=120;if(h&&c<.05&&l<.58*d)return;const u=h?Math.min(48,Math.max(1,Math.ceil(l/(.72*d)))):1;h?this.velocity.subVectors(t,r.position).divideScalar(c):this.velocity.setScalar(0);const f=i?4.5:1.2+n*2.1;for(let p=1;p<=u;p++){const g=p/u,y=h?r.time+c*g:s;h?this.at.lerpVectors(r.position,t,g):this.at.copy(t);const m=this.next,x=m*2.399963%(2*Math.PI);this.origin.setXYZW(m,this.at.x,this.at.y,this.at.z,y),this.flow.setXYZW(m,this.velocity.x,this.velocity.y,this.velocity.z,d),this.shape.setXYZW(m,f,n,o,x),this.next=(m+1)%bi,this.geometry.instanceCount=Math.max(this.geometry.instanceCount,m+1)}this.visible=!0,this.end=Math.max(this.end,s+f),this.origin.needsUpdate=this.flow.needsUpdate=this.shape.needsUpdate=!0,r?(r.time=s,r.position.copy(t)):this.last.set(e,{time:s,position:t.clone()})}dispose(){this.removeFromParent(),this.geometry.dispose(),this.material.dispose()}}function Pt(){return new ti(new Float32Array(bi*4),4).setUsage(Kt)}class Ps{scale=1;frameTimeMs=16;last;samples=0;stalls=0;changeAfter=0;raiseAfter=0;sceneryLimit=2;detail=!0;flightPixels(e,t,s){const n=Math.min(s,this.sceneryLimit),o=Math.min(1,Math.sqrt(45e4/(e*t)));return{scenery:n,output:this.detail&&o>n*1.15?o:n}}pause(){this.last=void 0,this.samples=0,this.stalls=0}sample(e,t,s,n){const o=this.last;if(this.last=e,o===void 0||e<=o)return!1;const i=Math.min(100,e-o);if(this.frameTimeMs+=(i-this.frameTimeMs)*.1,s)return!1;this.samples++,this.stalls=i>=60?this.stalls+1:0;const r=t>=1.5?1:1.5,c=this.samples>=18&&this.frameTimeMs>26&&e>=this.changeAfter,l=this.samples>=90&&this.frameTimeMs<17.5&&e>=this.raiseAfter;if(c||this.stalls>=3){if(this.scale>.5)this.scale-=.25;else if(n&&c&&this.frameTimeMs>36)if(n.scenery>.5)this.sceneryLimit=Math.max(.5,n.scenery-.25);else if(n.output>n.scenery)this.detail=!1;else return!1;else return!1;this.raiseAfter=e+8e3}else if(l){if(!this.detail)this.detail=!0;else if(this.sceneryLimit<2)this.sceneryLimit+=.25,this.sceneryLimit>=Math.min(t,2)*.5&&(this.sceneryLimit=2);else if(this.scale<r)this.scale+=.25;else return!1;this.raiseAfter=e+1500}else return!1;return this.changeAfter=e+1100,this.frameTimeMs=16,this.pause(),!0}}const rt=(a,e)=>Math.hypot(a.x-e.x,a.y-e.y);class To{contacts=new Map;lastTap;started=0;camera=!1;moved=!1;pinched=!1;start(e,t,s,n=!1){return this.contacts.has(e)||this.contacts.size>=2?!1:(this.contacts.size?(this.pinched=!0,this.lastTap=void 0):(this.started=s,this.camera=n,this.moved=this.pinched=!1),this.contacts.set(e,t),!0)}move(e,t){const s=this.contacts.get(e);if(s){if(this.contacts.size===2){const[n,o]=this.contacts.values(),i=s===n?o:n;return this.contacts.set(e,t),{zoom:Math.max(24,rt(s,i))/Math.max(24,rt(t,i)),from:{x:(s.x+i.x)/2,y:(s.y+i.y)/2},to:{x:(t.x+i.x)/2,y:(t.y+i.y)/2}}}if(!(this.pinched||!this.moved&&rt(t,s)<6))return this.contacts.set(e,t),this.moved=!0,{dx:t.x-s.x,dy:t.y-s.y}}}end(e,t,s){const n=this.contacts.get(e);if(!n||(this.contacts.delete(e),this.contacts.size))return;const o=this.lastTap;return this.lastTap=void 0,!s||this.pinched||this.moved?"release":this.camera?"cycle":t-this.started>300?"release":o&&t-o.time<=330&&rt(o,n)<=30?"reset":(this.lastTap={...n,time:t},"release")}cancel(){this.contacts.clear(),this.lastTap=void 0}}const Ne={zoom:1,x:0,y:0};function zt(a,e,t,s=t){const n=Y(a.zoom*e,1,3.5);if(n===1)return Ne;const o=n/a.zoom,i=(n-1)/2;return{zoom:n,x:Y(s.x+(a.x-t.x)*o,-i,i),y:Y(s.y+(a.y-t.y)*o,-i,i)}}function _o(a,e,t,s){let n=Ne,o;const i=new To,r={signal:e},c=(h,u=!1)=>{!u&&n.zoom===h.zoom&&n.x===h.x&&n.y===h.y||(n=h,s(n,u))},l=(h,u,f=u,p=n)=>{const g=a.getBoundingClientRect();if(!g.width||!g.height)return;const y=m=>({x:(m.x-g.left)/g.width-.5,y:(m.y-g.top)/g.height-.5});c(zt(p,h,y(u),y(f)))};a.addEventListener("keydown",h=>{if(h.metaKey||h.ctrlKey||h.altKey)return;const u=+(h.key==="ArrowRight")-+(h.key==="ArrowLeft"),f=+(h.key==="ArrowDown")-+(h.key==="ArrowUp");if(u||f)h.shiftKey&&n.zoom>1?c(zt(n,1,{x:0,y:0},{x:u*.08,y:f*.08})):t(u*20/n.zoom,f*30/n.zoom);else if(["+","=","-"].includes(h.key))c(zt(n,h.key==="-"?.8:1.25,{x:0,y:0}));else if(h.key==="Home"||h.key==="0")c(Ne,!0);else return;h.preventDefault()},r),a.addEventListener("pointerdown",h=>{h.button!==0||!i.start(h.pointerId,{x:h.clientX,y:h.clientY},h.timeStamp)||(o=void 0,a.setPointerCapture(h.pointerId))},r),a.addEventListener("pointermove",h=>{const u={x:h.clientX,y:h.clientY},f=i.move(h.pointerId,u);f&&(f.zoom!==void 0?(o??={start:n,from:f.from,factor:1},o.factor/=f.zoom,l(o.factor,o.from,f.to,o.start)):h.shiftKey&&n.zoom>1?l(1,{x:u.x-f.dx,y:u.y-f.dy},u):t(f.dx/n.zoom,f.dy/n.zoom))},r);function d(h){i.end(h.pointerId,h.timeStamp,h.type==="pointerup")==="reset"&&c(Ne,!0)}return a.addEventListener("pointerup",d,r),a.addEventListener("pointercancel",d,r),a.addEventListener("lostpointercapture",d,r),a.addEventListener("wheel",h=>{if(h.ctrlKey||h.metaKey)return;const u=h.deltaMode===1?16:h.deltaMode===2?a.clientHeight:1,f=Y(h.deltaY*u,-320,320);f>=0&&n.zoom===1||(h.preventDefault(),l(Math.exp(-.0025*f),{x:h.clientX,y:h.clientY}))},{signal:e,passive:!1}),window.addEventListener("blur",()=>i.cancel(),r),()=>{i.cancel(),c(Ne)}}function At(a,e=!1){const t=a[0].index!==null,s=new Set(Object.keys(a[0].attributes)),n=new Set(Object.keys(a[0].morphAttributes)),o={},i={},r=a[0].morphTargetsRelative,c=new ne;let l=0;for(let d=0;d<a.length;++d){const h=a[d];let u=0;if(t!==(h.index!==null))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+d+". All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them."),null;for(const f in h.attributes){if(!s.has(f))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+d+'. All geometries must have compatible attributes; make sure "'+f+'" attribute exists among all geometries, or in none of them.'),null;o[f]===void 0&&(o[f]=[]),o[f].push(h.attributes[f]),u++}if(u!==s.size)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+d+". Make sure all geometries have the same number of attributes."),null;if(r!==h.morphTargetsRelative)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+d+". .morphTargetsRelative must be consistent throughout all geometries."),null;for(const f in h.morphAttributes){if(!n.has(f))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+d+".  .morphAttributes must be consistent throughout all geometries."),null;i[f]===void 0&&(i[f]=[]),i[f].push(h.morphAttributes[f])}if(e){let f;if(t)f=h.index.count;else if(h.attributes.position!==void 0)f=h.attributes.position.count;else return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+d+". The geometry must have either an index or a position attribute"),null;c.addGroup(l,f,d),l+=f}}if(t){let d=0;const h=[];for(let u=0;u<a.length;++u){const f=a[u].index;for(let p=0;p<f.count;++p)h.push(f.getX(p)+d);d+=a[u].attributes.position.count}c.setIndex(h)}for(const d in o){const h=zs(o[d]);if(!h)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the "+d+" attribute."),null;c.setAttribute(d,h)}for(const d in i){const h=i[d][0].length;if(h===0)break;c.morphAttributes=c.morphAttributes||{},c.morphAttributes[d]=[];for(let u=0;u<h;++u){const f=[];for(let g=0;g<i[d].length;++g)f.push(i[d][g][u]);const p=zs(f);if(!p)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the "+d+" morphAttribute."),null;c.morphAttributes[d].push(p)}}return c}function zs(a){let e,t,s,n=-1,o=0;for(let l=0;l<a.length;++l){const d=a[l];if(e===void 0&&(e=d.array.constructor),e!==d.array.constructor)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes."),null;if(t===void 0&&(t=d.itemSize),t!==d.itemSize)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes."),null;if(s===void 0&&(s=d.normalized),s!==d.normalized)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes."),null;if(n===-1&&(n=d.gpuType),n!==d.gpuType)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes."),null;o+=d.count*t}const i=new e(o),r=new V(i,t,s);let c=0;for(let l=0;l<a.length;++l){const d=a[l];if(d.isInterleavedBufferAttribute){const h=c/t;for(let u=0,f=d.count;u<f;u++)for(let p=0;p<t;p++){const g=d.getComponent(u,p);r.setComponent(u+h,p,g)}}else i.set(d.array,c);c+=d.count*t}return n!==void 0&&(r.gpuType=n),r}function Ds(a,e){if(e===Vi)return console.warn("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Geometry already defined as triangles."),a;if(e===Wt||e===si){let t=a.getIndex();if(t===null){const i=[],r=a.getAttribute("position");if(r!==void 0){for(let c=0;c<r.count;c++)i.push(c);a.setIndex(i),t=a.getIndex()}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Undefined position attribute. Processing not possible."),a}const s=t.count-2,n=[];if(e===Wt)for(let i=1;i<=s;i++)n.push(t.getX(0)),n.push(t.getX(i)),n.push(t.getX(i+1));else for(let i=0;i<s;i++)i%2===0?(n.push(t.getX(i)),n.push(t.getX(i+1)),n.push(t.getX(i+2))):(n.push(t.getX(i+2)),n.push(t.getX(i+1)),n.push(t.getX(i)));n.length/3!==s&&console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unable to generate correct amount of triangles.");const o=a.clone();return o.setIndex(n),o.clearGroups(),o}else return console.error("THREE.BufferGeometryUtils.toTrianglesDrawMode(): Unknown draw mode:",e),a}function Ao(a){a.updateWorldMatrix(!0,!0);const e=a.matrixWorld.clone().invert(),t=new H,s=new Map;a.traverseVisible(o=>{if(!(o instanceof T))return;const{material:i,geometry:r}=o,c=s.get(i)??[];c.length||s.set(i,c);const l=r.clone();l.applyMatrix4(t.multiplyMatrices(e,o.matrixWorld)),l.index||l.setIndex(Array.from({length:l.getAttribute("position").count},(d,h)=>h)),c.push(l)});const n=a.clone(!1);for(const[o,i]of s){const r=i.length===1?i[0]:At(i);n.add(new T(r,o))}return n}const Mi={pitch:0,roll:0,yaw:0};function Ti(a,e){if((a.name==="Rudder_L"||a.name==="Rudder_R")&&a.userData.hingeAxis)return{section:"aft",axis:new w().fromArray(a.userData.hingeAxis).normalize(),angle:u=>u.yaw*e.surfaces.rudderMaxRad};const{elevatorMaxRad:t,elevatorDownRad:s=t,aileronMaxRad:n}=e.surfaces,o=(u,f=0)=>Y(u*t+f,-s,t);if(a.name==="Canard_L"||a.name==="Canard_R")return{section:"nose",axis:new w(1,0,0),angle:u=>-o(u.pitch)};const i=a.name==="Elevon_L"||a.name==="Elevon_R",r=(a.name==="Aileron_L"||a.name==="Aileron_R")&&!!a.userData.hingeAxis;if(!i&&!r&&a.name!=="Stabilator_L"&&a.name!=="Stabilator_R")return;const c=e.modelYawDeg===180?-1:1,l=c*a.position.x>0,d=l?-1:1;if(r||i){const u=d*n;return{section:l?"left":"right",axis:new w().fromArray(a.userData.hingeAxis).normalize(),angle:i?f=>o(f.pitch,f.roll*u):f=>f.roll*u}}const h=d*(e.surfaces.differentialTailRad??.5*n);return{section:"aft",axis:new w(c,0,0),angle:u=>o(u.pitch,u.roll*h)}}function So(a,e){const t=[];if(a.traverse(s=>{const n=Ti(s,e);n&&t.push((o=Mi)=>{s.quaternion.setFromAxisAngle(n.axis,n.angle(o))})}),t.length)return s=>{for(const n of t)n(s)}}function Eo(a,e,t,s){const n=new w().setFromMatrixPosition(t).sub(s),o=e.axis.clone().transformDirection(t);return a.matrixAutoUpdate=!1,(i=Mi)=>{a.quaternion.setFromAxisAngle(o,e.angle(i)),a.position.copy(n).applyQuaternion(a.quaternion).negate().add(n),a.updateMatrix()}}function Cs(a,e,t){const s=a.getObjectByName(e),n=a.getObjectByName(e+"Sleeve"),o=a.getObjectByName(e+"Ram");if(!s||!n||!o)return;const i=o.position.clone().sub(s.position),r=o.position.clone().sub(n.position).normalize(),c=new w;return l=>{s.rotation.x=t*l,o.position.copy(i).applyQuaternion(s.quaternion).add(s.position),c.subVectors(o.position,n.position).normalize(),n.quaternion.setFromUnitVectors(r,c),o.quaternion.copy(n.quaternion)}}function ko(a,e){const t=a.getObjectByName("SpeedbrakeAssembly");if(!t)return;const{degrees:s,lowerDegrees:n}=Cn[e],o=Cs(t,"Speedbrake",Je(s));if(!o)return;const i=n?Cs(t,"SpeedbrakeLower",-Je(n)):void 0;a.attach(t);let r=0;return c=>{if(c===r)return;r=c;const l=c/Wn;o(l),i?.(l)}}const Q=new w(-9,11,6).normalize(),_i={bottom:1350,top:2450,period:35840},Ai={bottom:3700,top:5550,period:47360},O=192,Fe=16,yt={x:11,y:5},_e=O*O;let $e;function Ns(a,e,t,s,n){function o(){return n=Math.imul(n,1664525)+1013904223>>>0,n/4294967296}const i=g=>(g+O)%O,r=e.period/O,c=(e.top-e.bottom)/Fe;function l(g,y,m,x,v,b){for(let _=Math.floor(m);_<Math.min(Fe,m+b);_++){const A=(_+.5-m)/b;if(A<=0||A>=1)continue;const M=A<.22?(A-.22)/.22:(A-.22)/.78,R=1-M*M,E=g+A*b*.14,I=y+A*b*.06;for(let z=Math.floor(I-v);z<I+v;z++){const U=(z+.5-I)/v,W=R-U*U;if(W<=0)continue;const fe=_*_e+i(z)*O;for(let B=Math.floor(E-x);B<E+x;B++){const Re=(B+.5-E)/x,Ke=W-Re*Re;if(Ke<=0)continue;const Xe=4*(fe+i(B))+t;a[Xe]=Math.max(a[Xe],Math.round(255*Math.min(1,Ke*1.07)))}}}}for(let g=0;g<s;g++){const y=o()*O,m=o()*O,x=1.3+4.05*o()**1.7,v=(3+x*(.88+o()*.91))*(t===0?1:.74),b=1+o()*1.4,_=o()*Math.PI,A=.88+o()*1.3;for(let M=0;M<11;M++){const R=o()*Math.PI*2,E=M===0?0:Math.sqrt(o())*x,I=E*A*Math.cos(R),z=E*.74*Math.sin(R),U=M===0?.85:.3+.51*o(),W=v*U*(1.15-.38*E/x);l(y+I*Math.cos(_)-z*Math.sin(_),m+I*Math.sin(_)+z*Math.cos(_),b+o()*1.36,x*U*1.12,x*U,W)}}const d=Q.x/Q.y*c/r,h=Q.z/Q.y*c/r,u=d-Math.floor(d),f=h-Math.floor(h),p=c/Q.y*(t===0?.0045:.0031);for(let g=Fe-1;g>=0;g--)for(let y=0;y<O;y++){const m=g*_e+y*O,x=(g+1)*_e+i(y+Math.floor(h))*O,v=(g+1)*_e+i(y+Math.floor(h)+1)*O;for(let b=0;b<O;b++){let _=255;if(g<Fe-1){const M=i(b+Math.floor(d)),R=i(b+Math.floor(d)+1),E=t+1,I=a[(x+M)*4+E]*(1-u)+a[(x+R)*4+E]*u,z=a[(v+M)*4+E]*(1-u)+a[(v+R)*4+E]*u;_=I*(1-f)+z*f}const A=4*(m+b)+t;a[A+1]=Math.round(_*Math.exp(-p*a[A]/255))}}}function Ro(){$e||($e=new Uint8Array(_e*Fe*4),Ns($e,_i,0,73,159832932),Ns($e,Ai,2,37,201763885));const a=new ii($e,O,O,Fe);return a.minFilter=Ve,a.magFilter=ce,a.wrapS=a.wrapT=Ee,a.generateMipmaps=!0,a.needsUpdate=!0,a}function Io(a){const e=new Uint8Array(2*_e),t=a.image.data;for(let n=0;n<_e;n++)e[n*2]=t[n*4+1],e[n*2+1]=t[n*4+3];const s=new it(e,O,O,Ki);return s.wrapS=s.wrapT=Ee,s.minFilter=s.magFilter=ce,s.needsUpdate=!0,s}const Fs=a=>`vec3(${a.bottom}., ${a.top}., ${a.period}.)`,us=`
  const vec3 low = ${Fs(_i)};
  const vec3 high = ${Fs(Ai)};
  uniform highp sampler3D weather;
  vec2 weatherAt(vec3 uv, bool upper, float lod) {
    vec4 field = textureLod(weather, uv, lod);
    return upper ? field.ba : field.rg;
  }
`,St=`
  float thinAir() {
    return smoothstep(0., 9200., cameraPosition.y);
  }
  vec3 horizonLight(vec3 ray, vec3 sun, float high) {
    vec3 haze = mix(vec3(.59,.69,.81), vec3(.405,.575,.76), high);
    float facing = max(0., dot(ray, sun));
    return haze + vec3(.27,.217,.145) * pow(facing, 6.);
  }
  vec3 skyRadiance(vec3 ray, vec3 sun, float high) {
    float elevation = max(0., ray.y);
    vec3 zenith = mix(vec3(.016,.125,.356), vec3(.003,.048,.177), high);
    // Meet the haze with zero slope at the horizon.
    float depth = exp(-elevation * (4.6 + 5.3 * high) * elevation / (elevation + .012));
    return mix(zenith, horizonLight(ray, sun, high), depth);
  }
  vec3 airTint(vec3 ray, vec3 sun, float high, float visibility) {
    vec3 scattered = horizonLight(ray, sun, high);
    return scattered * (1. - visibility * vec3(.58,.38,.108));
  }
`;function Lo(){return new xe({side:Xi,depthWrite:!1,uniforms:{sun:{value:Q}},vertexShader:`
      varying vec3 vDirection;
      void main() {
        vDirection = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,fragmentShader:`
      uniform vec3 sun;
      varying vec3 vDirection;
      ${St}
      void main() {
        vec3 ray = normalize(vDirection);
        float high = thinAir();
        float elevation = max(0., ray.y);
        vec3 colour = skyRadiance(ray, sun, high);
        float glow = max(dot(ray, sun), 0.);
        vec3 solar = vec3(1.,.91,.77);
        colour += solar * smoothstep(0., .24, elevation)
                * (.30 * pow(glow, 13.) + .78 * pow(glow, 480.) + 9. * smoothstep(.99996,.99999,glow));
        gl_FragColor = vec4(colour, 1.);
      }`})}function fs(a,e,t){const s=new it(a,e,t,Mt);return s.magFilter=ce,s.minFilter=Ve,s.generateMipmaps=!0,s.anisotropy=4,s.needsUpdate=!0,s}function Po(){const t=new Uint8Array(524288),s=256/(2*k.halfWidth),n=2048/k.halfLength,o=(i,r,c,l)=>{const d=(i+k.halfWidth-c/2)*s,h=d+c*s,u=(r-l/2)*n,f=u+l*n;for(let p=Math.max(0,Math.floor(u));p<Math.min(2048,f);p++){const g=Math.min(p+1,f)-Math.max(p,u);for(let y=Math.max(0,Math.floor(d));y<Math.min(256,h);y++){const m=Math.round(255*g*(Math.min(y+1,h)-Math.max(y,d))),x=p*256+y;t[x]=Math.max(t[x],m)}}};for(let i=0;i<=1300;i+=65)o(0,k.halfLength-i,1,36);for(const i of[1,-1]){o(i*(k.halfWidth-1.2),k.halfLength/2,1,k.halfLength);for(let r=0;r<8;r++)o(i*(4+r*4.2),40,2.55,46);o(i*16,k.halfLength-yi,6.5,46);for(const[r,c]of[[150,3],[450,2],[600,2],[750,1],[900,1]])for(let l=0;l<c;l++)o(i*(14+l*4),r,1.95,23)}return fs(t,256,2048)}const zo=[[[0,58],[3,60],[8,60],[8,0],[2.5,0],[2.5,50],[0,50]]],Do=[[[0,60],[20,60],[20,43],[12,36],[20,29],[20,0],[0,0],[0,10],[14.5,10],[14.5,25.5],[3,36],[14.5,46.5],[14.5,50],[0,50]]],Co=[[[0,0],[20,0],[20,35],[5.5,35],[5.5,47],[15,56],[15,63],[0,50]],[[5.5,10],[14.5,10],[14.5,25],[5.5,25]]],No=[[[0,60],[20,60],[20,39],[15.5,34.5],[20,30],[20,0],[0,0],[0,30],[4.5,34.5],[0,39]],[[5.5,10],[14.5,10],[14.5,28],[5.5,28]],[[5.5,39],[14.5,39],[14.5,50],[5.5,50]]],Si=24,Fo=93.6;function Ei(a,e,t,s,n){const o=new Float32Array(e),i=[];for(let r=t;r<s;r++){o.fill(0);for(let c=0;c<4;c++){const l=r+(c+.5)/4;i.length=0;for(const d of n)for(let h=0;h<d.length;h++){const u=d[h],f=d[(h+1)%d.length];u[1]>l!=f[1]>l&&i.push(u[0]+(f[0]-u[0])*(l-u[1])/(f[1]-u[1]))}i.sort((d,h)=>d-h);for(let d=0;d+1<i.length;d+=2){const h=i[d],u=i[d+1];for(let f=Math.floor(h);f<u;f++)o[f]=o[f]+Math.min(f+1,u)-Math.max(f,h)}}for(let c=0;c<e;c++)o[c]&&(a[r*e+c]=Math.round(o[c]*255/4))}}function Oo(){const e=new Uint8Array(524288),t=512/Si*.3048,s=(n,o,i)=>{const r=(n+.5)*512-31.5*t,c=i.map(l=>l.map(([d,h])=>[512/2+(o+d)*t,r+h*t]));Ei(e,512,n*512,(n+1)*512,c)};return s(0,-27.5,Do),s(0,7.5,Co),s(1,-21.5,zo),s(1,1.5,No),fs(e,512,512*2)}function Uo(){const t=new Uint8Array(34560),s=(o,i,r,c)=>Array.from({length:24},(l,d)=>[o+r*Math.cos(d*Math.PI/12),i+c*Math.sin(d*Math.PI/12)]),n=[[[17,87],[19,96],[24,102],[32,105],[41,105],[49,102],[54,95],[56,85],[55,76],[51,68],[46,63],[53,58],[56,50],[57,41],[55,28],[51,21],[44,16],[36,14],[28,15],[22,19],[17,26],[15,37],[25,40],[27,31],[31,26],[37,25],[43,28],[46,36],[46,48],[43,54],[38,57],[31,57],[31,68],[37,68],[42,72],[45,80],[45,87],[42,93],[37,95],[31,93],[27,89],[26,84]],[[112,99],[101,106],[90,95],[81,82],[74,67],[70,53],[69,42],[71,30],[75,22],[81,17],[90,14],[99,15],[105,19],[111,28],[114,40],[113,52],[110,61],[104,68],[96,71],[88,70],[85,68],[89,78],[98,89]],s(91.5,42.5,11.5,17.5),[[128,54],[159,54],[159,65],[128,65]],[[174,86],[187,104],[198,104],[198,16],[186,16],[186,88],[174,72]],[[226,84],[228,94],[234,102],[244,106],[253,105],[261,101],[266,94],[268,84],[267,74],[260,64],[267,56],[270,47],[270,36],[267,26],[261,19],[254,15],[244,14],[235,17],[228,23],[224,33],[223,43],[225,53],[230,60],[234,64],[228,73]],s(247,82,10,13),s(247,41,12,16)];return Ei(t,288,0,120,n),fs(t,288,120)}function Ho(){return{markings:{value:Po()},designators:{value:Oo()},holdLetters:{value:Uo()},resolvePaint:{value:!1}}}const ki=`
    vec2 r = abs(local);
    float inward = ${k.halfLength}. - r.y;
    vec2 strip = vec2(local.x / ${2*k.halfWidth}. + .5, inward / ${k.halfLength}.);
    vec2 alongX = dFdx(strip), alongY = dFdy(strip);
    vec2 glyph = vec2(local.x * sign(local.y), inward - ${Fo}) / ${Si}.;
    vec2 glyphX = dFdx(glyph) * vec2(1.,.5), glyphY = dFdy(glyph) * vec2(1.,.5);
`,Ri=`
    float paint = textureGrad(markings, strip, alongX, alongY).r;
    if (max(abs(glyph.x), abs(glyph.y)) < .5) {
      vec2 uv = vec2(glyph.x + .5, glyph.y*.5 + (local.y < 0. ? .75 : .25));
      paint = max(paint, textureGrad(designators, uv, glyphX, glyphY).r);
    }
`;function Os({x:a,z:e,w:t,d:s}){return`lineInk(local.x - (${a}.), ${t}., footprint.x) * lineInk(local.y - (${e}.), ${s}., footprint.y)`}const Bo=`
    vec2 local = p - vec2(${k.x}.0, ${k.z}.0);
    ${ki}
    float paintDelta = 0.;
    vec2 pixelX = dFdx(local), pixelY = dFdy(local);
    vec2 footprint = max(abs(pixelX)+abs(pixelY),vec2(.002));
    float aggregate = .013*grit.r + .015*detail.g;
    float seal = paintRoad(p, pixelX, pixelY, aggregate, trees.x, colour);
    if (local.x > -60. && local.x < 275. && r.y < 1500.) {
      vec2 taxiPoint = vec2(local.x, r.y);
      float taxi = lineInk(local.x-162., 26., footprint.x) * insideEdge(r.y-1480.,footprint.y);
      float crossLane = lineInk(local.x-83.5, 167., footprint.x)
                      * lineInk(r.y-1300.,26.,footprint.y);
      float apron = lineInk(local.x-187.5,145.,footprint.x) * insideEdge(r.y-520.,footprint.y);
      vec2 corner = junction(taxiPoint,footprint);
      crossLane = max(crossLane,corner.x);
      float service = 0.;
      if (local.x > 180. && local.y < -500. && local.y > -650.)
        service = max(${Os(Yn)}, ${Os($n)});
      float hardstand = max(max(taxi, service), max(crossLane, apron));
      float fade = .89 + .18 * grit.r + .14 * detail.g + .09 * basin.g;
      vec3 yellow = vec3(.74,.445,.044) * fade;
      if (hardstand > 0.) {
        // Slight changes in the tone of concrete on either side of a joint.
        vec2 cell = (local - vec2(162., 0.)) / 6. + .5;
        vec2 dist = (fract(cell) - .5) * 6.;
        float joint = max(lineInk(dist.x,.034,footprint.x), lineInk(dist.y,.034,footprint.y));
        float stain = textureLod(grain,(floor(cell)+.5)/256.,0.).g - .5;
        stain *= 1. / (1.+.19*max(footprint.x,footprint.y));
        vec3 slab = vec3(.178,.171,.161) + aggregate + .033*stain + .028*outcrop.x + .026*grit.g;
        vec2 ink = taxiPaint(taxiPoint, footprint, corner.y);
        slab = slab*(1.-ink.x) + vec3(.026)*(ink.x-ink.y) + yellow*ink.y;
        if (abs(taxiPoint.y-1300.) < 15. && abs(taxiPoint.x-98.5) < 5.)
          slab = holdSigns(slab, local, footprint, pixelX, pixelY, fade);
        if (apron>0.) slab = standClearance(slab,taxiPoint,footprint);
        if (service>0.) {
          float parking = lineInk(local.x-192.8, 5.6, footprint.x)
             * lineInk(local.y+608., 15.5, footprint.y)
             * lineInk(mod(local.y+609.5,3.)-1.5,.12,footprint.y);
          slab = mix(slab, vec3(.51), parking);
        }
        colour = mix(colour, slab * (1.-.46*joint), hardstand);
      }
      float rw = ${k.halfWidth}.;
      float runway = lineInk(local.x, 2.*(rw+6.), footprint.x)
                   * insideEdge(-inward, footprint.y);
      if (runway > 0.) {
        // Directional rubber streaks and narrow paving joins carry through
        // the white paint. Keep the mineral grain achromatic at ground level.
        vec2 streak = field(local * vec2(8.5,.14), 1.).rg;
        vec2 fine = field(local * vec2(26.,.31), 1.).rg;
        float asphalt = .086 + aggregate + .024*field(p,16.).r
                      + .014*streak.g + .012*fine.x;
        float joint = abs(mod(local.x + 7.5, 5.) - 2.5);
        float seam = (1.-smoothstep(0., .014+footprint.x, joint)) * .014/(.014+footprint.x);
        float track = r.x - 3.5 - streak.x*.75 - scrub.z*1.15;
        float trackbed = exp(-track*track*.20);
        float deposits = smoothstep(50.,255.,inward) * (1.-smoothstep(365.,1120.,inward));
        float wear = trackbed * (.13 + deposits*.43) * clamp(.88+streak.x*.46+fine.y*.55, .25, 1.3);
        float shoulder = smoothstep(rw-footprint.x,rw+footprint.x,r.x);
        vec3 surface = vec3(1.,.99,1.01) * (asphalt + .046*shoulder);
        surface = mix(surface, yellow, runwayTurn(taxiPoint, footprint));
        float pigment = .56 + .07*grit.r + .04*detail.g + .065*fine.y;
        if (resolvePaint) {
          // Carry the change in brightness over the worn asphalt in
          // scenery alpha. Extend it into the shoulder for filtering.
          paintDelta = (pigment - asphalt) * (1.-wear) * (1.-.42*seam);
        } else if (r.x <= rw) {
          ${Ri}
          surface = mix(surface, vec3(1.,.985,.924)*pigment, paint);
        }
        colour = mix(colour, surface * (1.-wear) * (1.-.42*seam), runway);
      }
    }
`,Oe=1,te=48;let Dt;function Go(){if(Dt)return Dt;const a=new Uint8Array(te**3);for(const e of[4,8,16,24]){const t=new Float32Array(e**3);for(let i=0;i<t.length;i++){let r=Math.imul(i+97*e,2654435761);r=Math.imul(r^r>>>16,569420461),t[i]=((r^r>>>15)>>>0)/2**32}const s=Array.from({length:te},(i,r)=>{const c=r/te*e,l=Math.floor(c),d=c-l;return{low:l,high:(l+1)%e,weight:d**2*(3-2*d)}}),n=(i,r,c)=>t[i+e*(r+e*c)],o=255*(e===24?.07:2/e);for(let i=0;i<te;i++){const r=s[i];for(let c=0;c<te;c++){const l=s[c];for(let d=0;d<te;d++){const h=s[d],u=(g,y)=>j.lerp(n(h.low,y,g),n(h.high,y,g),h.weight),f=j.lerp(u(r.low,l.low),u(r.low,l.high),l.weight),p=j.lerp(u(r.high,l.low),u(r.high,l.high),l.weight);a[d+te*(c+te*i)]+=Math.round(j.lerp(f,p,r.weight)*o)}}}}return Dt=a,a}class jo{constructor(e,t){this.renderer=e,this.paint=t,this.target=new ft(1,1,{depthTexture:new Yt(1,1,$t),type:e.extensions.has("EXT_color_buffer_float")?Wi:Yi}),this.noise.format=Mt,this.noise.minFilter=this.noise.magFilter=ce,this.noise.wrapS=this.noise.wrapT=this.noise.wrapR=Ee,this.noise.needsUpdate=!0,this.geometry.setAttribute("position",new J([-1,-1,0,3,-1,0,-1,3,0],3)),this.material=new xe({glslVersion:It,depthTest:!1,depthWrite:!1,uniforms:{sceneDepth:{value:this.target.depthTexture},weather:{value:this.weather},densityNoise:{value:this.noise},inverseProjection:{value:new H},cameraWorld:{value:new H},farPlane:{value:1},shellSpacing:{value:.036},windOffset:{value:this.windOffset},sunlight:{value:Q}},vertexShader:`
        out vec2 screenUv;
        void main() {
          screenUv = position.xy * 0.5 + 0.5;
          gl_Position = vec4(position, 1.0);
        }`,fragmentShader:`
        precision highp sampler3D;
        in vec2 screenUv;
        out vec4 fragment;
        #define gl_FragColor fragment
        uniform sampler2D sceneDepth;
        uniform sampler3D densityNoise;
        uniform mat4 inverseProjection;
        uniform mat4 cameraWorld;
        uniform float farPlane;
        uniform float shellSpacing;
        uniform vec2 windOffset;
        uniform vec3 sunlight;

        ${us}
        ${St}

        void marchDeck(vec3 deck, bool upper, vec3 eye, vec3 ray, float limit, inout vec4 clouds) {
          float vertical = abs(ray.y) < .00001 ? (ray.y < 0. ? -.00001 : .00001) : ray.y;
          vec2 crossings = (deck.xy - eye.y) / vertical;
          float start = max(0., min(crossings.x, crossings.y));
          float end = min(limit, max(crossings.x, crossings.y));
          if (end <= start || clouds.a > .99) return;

          // Sample concentric shells so adjacent rays cross a bank at
          // comparable distances, including the clipped steps at each end.
          float scatter = pow(max(dot(ray, sunlight), 0.), 8.);
          vec3 hazeLight = horizonLight(ray, sunlight, thinAir());
          float gain = shellSpacing;
          float radius = 880.;
          float shell = floor(log2(1. + start / radius) / gain);
          float edge = radius * exp2(shell * gain);
          float ratio = exp2(gain);
          // At the finest spacing 160 shells reach the 46 km cutoff.
          for (int i = 0; i < 166; i++) {
            float nearM = max(start, edge - radius);
            if (nearM >= end) break;
            edge *= ratio;
            float farM = min(end, edge - radius);
            float lengthM = farM - nearM;
            float distance = .5 * (nearM + farM);
            vec3 point = eye + ray * distance;
            float level = (point.y - deck.x) / (deck.y - deck.x);
            vec3 moving = vec3(point.xz - windOffset, point.y);
            // Filter cells over the distance travelled in one integration
            // step. Shallow rays can cover kilometres in a single sample.
            float lod = min(2., log2(max(1., lengthM * ${O}. / (1.85 * deck.z))));
            vec2 mass = weatherAt(vec3(moving.xy / deck.z, level), upper, lod);
            if (mass.x < .038) continue;
            // Keep broad billows on the horizon. Drop the smallest wisps
            // when a step is too long to resolve them.
            float detail = 1. - smoothstep(160., 900., lengthM);
            float amount = smoothstep(.12, .85, mass.x);
            if (detail > 0.) {
              float roll = texture(densityNoise, moving / 2370.).r;
              float fold = texture(densityNoise, moving / 930.).r;
              float wisp = texture(densityNoise, moving / 290.).r;
              float fine = 1. - smoothstep(60., 260., lengthM);
              float erode = mix(roll, mix(fold, wisp, .37 * fine + .07), .71 * detail);
              float shape = smoothstep(.17, .59, mass.x + (erode - .537) * 3.45);
              amount = mix(amount, shape * smoothstep(.04, .28, mass.x), detail);
            }
            if (amount < .006) continue;
            float light = clamp(mass.y + (mass.x - amount) * .14, 0., 1.);
            vec3 ambient = mix(vec3(.08,.113,.154), vec3(.19,.26,.36), level);
            vec3 direct = vec3(1.32,1.20,1.08) * (.83 + .44 * level + scatter * .70);
            vec3 colour = ambient + light * mix(.15, light, .85) * direct;
            float haze = 1. - exp(-distance * .000029);
            colour = mix(colour, hazeLight, haze);
            float fade = 1. - smoothstep(22000., 46000., distance);
            float alpha = 1. - exp(-amount * lengthM * (upper ? .0031 : .005) * fade);
            clouds += (1. - clouds.a) * alpha * vec4(colour, 1.);
            if (clouds.a > .99) break;
          }
        }

        void main() {
          vec4 view = inverseProjection * vec4(screenUv * 2.0 - 1.0, 0.0, 1.0);
          vec3 viewRay = normalize(view.xyz);
          vec3 ray = mat3(cameraWorld) * viewRay;
          vec3 eye = cameraWorld[3].xyz;
          // The scene uses Three's logarithmic perspective depth.
          float logDepth = texture(sceneDepth, screenUv).r;
          float axialDepth = exp2(logDepth * log2(farPlane + 1.0)) - 1.0;
          float limit = min(axialDepth / -viewRay.z, 46000.0);
          vec4 clouds = vec4(0.0);
          if (ray.y >= 0.0) {
            marchDeck(low, false, eye, ray, limit, clouds);
            marchDeck(high, true, eye, ray, limit, clouds);
          } else {
            marchDeck(high, true, eye, ray, limit, clouds);
            marchDeck(low, false, eye, ray, limit, clouds);
          }
          gl_FragColor = vec4(clouds.rgb * .5, clouds.a);
        }`}),this.composite=new xe({depthTest:!1,depthWrite:!1,uniforms:{windOffset:this.material.uniforms.windOffset,sceneColour:{value:this.target.texture},turbulence:{value:this.noise},edgeDepth:{value:0},sceneDepth:{value:this.target.depthTexture},mist:{value:this.mist.texture}},glslVersion:It,vertexShader:this.material.vertexShader,fragmentShader:`
        in vec2 screenUv;
        out vec4 fragment;
        #define gl_FragColor fragment
        uniform vec2 windOffset;
        uniform sampler2D sceneColour;
        uniform highp sampler3D turbulence;
        uniform sampler2D sceneDepth;
        uniform sampler2D mist;
        uniform float edgeDepth;

        // Compare brightness after compressing specular highlights. Filtering raw
        // HDR values would let one glint illuminate the adjacent dark pixels.
        vec3 compress(vec3 light) {
          vec3 positive = max(light, vec3(0.));
          return positive / (positive + .24);
        }

        float brightness(vec3 colour) {
          return dot(colour, vec3(.25, .65, .10));
        }

        vec3 neighbour(vec2 uv) {
          return compress(textureLod(sceneColour, uv, 0.).rgb);
        }

        vec3 smoothEdge(vec2 uv, vec3 colour) {
          vec2 stepUv = 1. / vec2(textureSize(sceneColour, 0));
          vec3 centre = compress(colour);
          vec3 n = neighbour(uv + vec2(0., stepUv.y));
          vec3 e = neighbour(uv + vec2(stepUv.x, 0.));
          vec3 s = neighbour(uv - vec2(0., stepUv.y));
          vec3 w = neighbour(uv - vec2(stepUv.x, 0.));
          vec4 taps = vec4(brightness(n), brightness(e), brightness(s), brightness(w));
          float mid = brightness(centre);
          float lo = min(mid, min(min(taps.x, taps.z), min(taps.y, taps.w)));
          float hi = max(mid, max(max(taps.x, taps.z), max(taps.y, taps.w)));
          float span = hi - lo;
          float curve = abs(dot(taps, vec4(.25)) - mid);
          if (span < max(.048, hi * .095) || curve < .125 * span) return colour;

          // Clockwise pairs on either side of a pixel. Give diagonal steps extra
          // weight where their corners disagree, keeping straight rules sharp.
          vec4 corners = vec4(brightness(neighbour(uv + stepUv)),
                              brightness(neighbour(uv + stepUv * vec2(1., -1.))),
                              brightness(neighbour(uv - stepUv)),
                              brightness(neighbour(uv + stepUv * vec2(-1., 1.))));
          vec4 edge = smoothstep(.24, .83, abs(taps - mid) / span);
          vec4 corner = abs(corners - mid) / span;
          vec4 turn = .6 * (edge.yzwx + edge.wxyz) + 1.25 * abs(corner - corner.wxyz) + .33 * edge.zwxy;
          vec4 weight = edge * min(turn, 1.);
          float total = dot(weight, vec4(1.));
          if (total < .08) return colour;
          float blend = smoothstep(.048, .17, span) * min(.41, .15 * total) * smoothstep(.125, .485, curve / span);
          vec3 mean = (weight.x * n + weight.y * e + weight.z * s + weight.w * w) / total;
          vec3 result = mix(centre, mean, blend);
          return .24 * result / max(vec3(.0001), 1. - result);
        }

        void main() {
          vec2 dims = vec2(textureSize(mist, 0));
          vec2 sampleUv = screenUv;
          vec4 scene = texture(sceneColour, screenUv);
          if (scene.a < .999) {
            vec2 size = vec2(textureSize(sceneColour, 0));
            // Two cuts through the same moving noise volume as the exhaust.
            vec3 p = vec3(screenUv * size * .019, windOffset.y * .49);
            vec2 wobble = vec2(textureLod(turbulence, p, 0.).r,
                               textureLod(turbulence, p + .37, 0.).r) - .5;
            sampleUv += (1. - scene.a) * wobble * 6.4 / size;
            scene = texture(sceneColour, sampleUv);
          }
          vec2 coord = sampleUv * dims - .5;
          float depth = texture(sceneDepth, sampleUv).r;
          float nearestDepth = depth;
          vec4 clouds = vec4(0.);
          float total = 0.;
          for (int i = 0; i < 4; ++i) {
            vec2 offset = vec2(i % 2, i / 2);
            vec2 uv = (floor(coord) + offset + .5) / dims;
            vec2 blend = 1. - abs(fract(coord) - offset);
            float tap = texture(sceneDepth, uv).r;
            nearestDepth = min(nearestDepth, tap);
            float gap = abs(tap - depth);
            float weight = blend.x * blend.y * (1. - smoothstep(.025, .115, gap));
            clouds += texture(mist, uv) * weight;
            total += weight;
          }
          clouds /= max(.001, total);
          clouds.rgb *= 2.;
          // Reuse the four depths to include both sides of silhouettes.
          // Keep heat haze and dense cloud edges on their own sampling path.
          if (nearestDepth < edgeDepth && clouds.a < .01 && scene.a >= .999) {
            scene.rgb = smoothEdge(sampleUv, scene.rgb);
          }
          gl_FragColor = vec4(clouds.rgb + (1.0 - clouds.a) * scene.rgb, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}),this.landscape=new ft(1,1,{depthTexture:new Yt(1,1,$t),type:this.target.texture.type}),this.enlarge=new xe({depthFunc:$i,defines:t?{RUNWAY:1}:{},uniforms:{...t,inverseProjection:this.material.uniforms.inverseProjection,cameraWorld:this.material.uniforms.cameraWorld,terrainColour:{value:this.landscape.texture},terrainDepth:{value:this.landscape.depthTexture}},glslVersion:It,vertexShader:this.material.vertexShader,fragmentShader:`
        in vec2 screenUv;
        out vec4 fragment;
        uniform sampler2D terrainColour;
        uniform highp sampler2D terrainDepth;
        #ifdef RUNWAY
          uniform sampler2D markings, designators;
          uniform mat4 inverseProjection, cameraWorld;

          vec3 resolveMarkings(vec4 surface) {
            // The same plane as the simulator's flat airport pad. The
            // terrain pass supplies coverage of the actual visible strip.
            vec3 ray = mat3(cameraWorld) * (inverseProjection * vec4(screenUv * 2. - 1., 1., 1.)).xyz;
            vec3 eye = cameraWorld[3].xyz;
            float t = (eye.y - ${k.height}.) / max(-ray.y, .00001);
            vec2 local = eye.xz - vec2(${k.x}., ${k.z}.) + ray.xz * t;
            ${ki}
            if (surface.a >= .999 || ray.y >= 0. || t < 0. || r.x > ${k.halfWidth}. || inward < 0.) return surface.rgb;
            ${Ri}
            // The lighting term is a scalar. Approximate the chroma
            // of the off-white pigment minus the neutral tar below it.
            return surface.rgb + paint * (1. - surface.a) * vec3(1., .985, .91);
          }
        #endif

        void main() {
          fragment = texture(terrainColour, screenUv);
          #ifdef RUNWAY
            fragment = vec4(resolveMarkings(fragment), 1.);
          #endif
          gl_FragDepth = texture(terrainDepth, screenUv).r;
        }`}),this.triangle=new T(this.geometry,this.material),this.triangle.frustumCulled=!1,this.screen.add(this.triangle)}renderer;paint;size=new P;screen=new rs;screenCamera=new qi;geometry=new ne;target;material;mist=new ft(1,1,{depthBuffer:!1});landscape;enlarge;composite;triangle;windOffset=new P;weather=Ro();noise=new ii(Go(),te,te,te);drawScene(e,t,s,n){const o=this.renderer;if(s===this.size.x&&n===this.size.y){this.landscape.setSize(1,1),o.setRenderTarget(this.target),o.render(e,t);return}const i=t.layers.mask,r=o.autoClear;try{this.landscape.setSize(s,n),this.paint&&(this.paint.resolvePaint.value=!0),t.layers.set(Oe),o.setRenderTarget(this.landscape),o.render(e,t),o.setRenderTarget(this.target),this.triangle.material=this.enlarge,o.render(this.screen,this.screenCamera),t.layers.mask=i,t.layers.disable(Oe),o.autoClear=!1,o.render(e,t)}finally{this.paint&&(this.paint.resolvePaint.value=!1),t.layers.mask=i,o.autoClear=r}}render(e,t,s,n,o){this.renderer.getDrawingBufferSize(this.size),this.composite.uniforms.edgeDepth.value=Math.log2(151)/Math.log2(t.far+1),this.windOffset.set(s*yt.x,s*yt.y),this.target.setSize(this.size.x,this.size.y);const i=o?.x??this.size.x,r=o?.y??this.size.y,{inverseProjection:c,cameraWorld:l,farPlane:d}=this.material.uniforms;c.value=t.projectionMatrixInverse,l.value=t.matrixWorld,d.value=t.far,this.drawScene(e,t,i,r);const h=j.clamp(n,.5,1);this.material.uniforms.shellSpacing.value=.036/h;const u=Math.min(.5,960/i,600/r)*h;this.mist.setSize(Math.ceil(i*u),Math.ceil(r*u)),this.renderer.setRenderTarget(this.mist),this.triangle.material=this.material,this.renderer.render(this.screen,this.screenCamera),this.renderer.setRenderTarget(null),this.triangle.material=this.composite,this.renderer.render(this.screen,this.screenCamera)}dispose(){this.target.dispose(),this.landscape.dispose(),this.enlarge.dispose(),this.mist.dispose(),this.composite.dispose(),this.material.dispose(),this.geometry.dispose(),this.noise.dispose(),this.weather.dispose()}}const et=36,ye=512,Vo=160;function Ko(){const{x:a,y:e,z:t}=Q,s=2/et;return new H().set(s,-s*a/e,0,0,0,-s*t/e,s,0,0,-s,0,0,0,0,0,1)}const Xo=`
  uniform vec4 caster;
  uniform sampler2D silhouette;

  float sunlightAt(vec3 point) {
    if (caster.w <= 0.) return 1.;
    vec3 d = point - caster.xyz;
    vec2 uv = (d.xz - d.y * (sun.xz / sun.y)) / ${et}. + .5;
    if (any(greaterThan(abs(uv - .5), vec2(.499)))) return 1.;

    // The angular width of the sun softens the outline with altitude.
    // Use the mip chain to keep the footprint bounded even far from land.
    float radius = max(.058, -d.y * .006);
    float level = log2(radius * ${ye}. / ${et}.);
    vec2 offset = vec2(.62, .32) * radius / ${et}.;
    float cover = textureLod(silhouette, uv, level).r * .4;
    cover += textureLod(silhouette, uv + offset, level).r * .15;
    cover += textureLod(silhouette, uv - offset, level).r * .15;
    cover += textureLod(silhouette, uv + vec2(-offset.y, offset.x), level).r * .15;
    cover += textureLod(silhouette, uv - vec2(-offset.y, offset.x), level).r * .15;
    return 1. - .91 * caster.w * cover;
  }
`,Wo=`
  uniform highp sampler2DShadow airDepth;
  uniform vec4 nearJet;
  varying vec3 sunCoords;
  vec3 filterWeights(float t) {
    return vec3(3.-2.*t,4.,1.+2.*t);
  }
  vec3 tapPosition(float t, vec3 weight) {
    return vec3(-2.+(2.-t)/weight.x,.5,2.+t/weight.z) - t;
  }
  float localLight() {
    vec3 slope = cross(dFdx(sunCoords),dFdy(sunCoords));
    // A back-facing receiver gets no direct illumination. Fade the
    // comparison at grazing incidence to protect smooth bevel normals.
    if (nearJet.w <= .0 || slope.z >= 0. || any(greaterThan(abs(sunCoords - .5), vec3(.493)))) return 1.;
    float fade = smoothstep(.01,.15,-slope.z / max(1.e-12,length(slope)));
    vec2 gradient = slope.xy / (max(1.e-12, -slope.z) * ${ye}.);
    float bias = abs(gradient.x) + abs(gradient.y);
    vec2 f = fract(sunCoords.xy * ${ye}. - .5);
    vec3 u = filterWeights(f.x), v = filterWeights(f.y);
    vec3 x = tapPosition(f.x,u), y = tapPosition(f.y,v);
    float light = 0.;
    for (int j=0; j<3; j++) {
      for (int i=0; i<3; i++) {
        vec2 tap = vec2(x[i],y[j]);
        float dz = dot(gradient,tap) - bias;
        light += u[i]*v[j] * texture(airDepth,sunCoords + vec3(tap / ${ye}., dz));
      }
    }
    return mix(1., light / 64., fade * nearJet.w);
  }
`;function Yo(a,e,t){for(let s=0;s<15;s++)if(!(t&&s>=4&&s<12)&&Math.abs(a.elements[s]-e.elements[s])>(s<12?7e-4:.008))return!0;return!1}class $o{constructor(e){if(this.ground=e,this.depth.compareFunction=Zi,this.depth.needsUpdate=!0,this.depth.minFilter=this.depth.magFilter=ce,this.camera.projectionMatrix.copy(Ko()),this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert(),this.scene.background=new K(0),this.scene.matrixWorldAutoUpdate=!1,!e){this.target.texture.generateMipmaps=!1,this.target.texture.minFilter=ce;return}e.uniforms.caster={value:this.origin},e.uniforms.silhouette={value:this.target.texture}}ground;nearJet=new qt(0,0,0,0);depth=new Yt(ye,ye,$t);target=new ft(ye,ye,{format:Mt,depthTexture:this.depth,generateMipmaps:!0,minFilter:Ve});solid=new Me({color:16777215,side:st,toneMapped:!1});glass=new Me({color:16777215,side:st,depthWrite:!1,depthTest:!1,toneMapped:!1});scene=new rs;camera=new ni;parts=[];relative=new H;origin=new qt(0,0,0,0);dirty=!0;invalidate(){this.dirty=!0}update(e,t,s){if(this.origin.w=this.nearJet.w=0,!t)return;const{x:n,y:o,z:i}=t.position;if(s&&t.visible){const d=s.distanceTo(t.position);this.nearJet.set(n,o,i,1-j.smoothstep(d,66,125))}if(this.ground){const d=o-he(n,i);this.origin.set(n,o,i,1-j.smoothstep(d,60,Vo))}if(!this.origin.w&&!this.nearJet.w)return;let r=0;t.updateWorldMatrix(!0,!0);const c=d=>{if(!(d instanceof T))return;const h=d.material.transparent?this.glass:this.solid;let u=this.parts[r++];u||(u=new T(d.geometry,this.solid),this.parts.push(u),this.scene.add(u),this.dirty=!0);const f=this.relative.copy(d.matrixWorld).elements;f[12]-=n,f[13]-=o,f[14]-=i,(!u.visible||u.material!==h||u.geometry!==d.geometry||Yo(u.matrixWorld,this.relative,d.name==="tyre"))&&(this.dirty=!0,u.material=h,u.geometry=d.geometry,u.visible=!0,u.matrixWorld.copy(this.relative))};c(t);for(const d of t.children)d.traverseVisible(c);for(let d=r;d<this.parts.length&&this.parts[d].visible;d++)this.parts[d].visible=!1,this.dirty=!0;if(!this.dirty)return;const l=e.getRenderTarget();try{e.setRenderTarget(this.target),e.render(this.scene,this.camera),this.dirty=!1}finally{e.setRenderTarget(l)}}dispose(){this.scene.clear(),this.parts.length=0,this.solid.dispose(),this.glass.dispose(),this.depth.dispose(),this.target.dispose()}}const Ii=`
  uniform vec3 lightDir;
  uniform vec2 windOffset;
  varying float sunlight;
  ${us}
`,qo=`
  ${Ii}
  uniform vec4 nearJet;
  varying vec3 sunCoords;
  float sunAt(vec3 p, vec3 layer, bool upper) {
    if (p.y >= layer.y) return 1.;
    vec2 crossing = p.xz - windOffset + (lightDir.xz / lightDir.y) * max(0., layer.x - p.y);
    float level = (p.y - layer.x) / (layer.y - layer.x);
    return weatherAt(vec3(crossing / layer.z, level), upper, 0.).y;
  }
`,Zo=`
  vec3 reflectDeck(vec3 colour, vec3 ray, vec3 deck, bool upper) {
    float vertical = abs(ray.y) < .0001 ? .0001 : ray.y;
    vec2 hits = (deck.xy - cameraPosition.y) / vertical;
    float nearM = max(0., min(hits.x,hits.y));
    float farM = min(26000., max(hits.x,hits.y));
    if (farM <= nearM) return colour;
    for (int i=0; i<2; i++) {
      float distanceM = mix(farM,nearM,.3 + float(i)*.4);
      vec3 p = cameraPosition + ray * distanceM;
      float level = (p.y - deck.x) / (deck.y - deck.x);
      float lod = clamp(distanceM * .00022, .2, 2.);
      vec2 mass = weatherAt(vec3((p.xz - windOffset) / deck.z,level), upper,lod);
      vec3 tint = vec3(.13,.18,.25) + vec3(1.04,.98,.93) * mass.y * mass.y;
      float opacity = smoothstep(.035,.44,mass.x) * (1. - smoothstep(9000.,26000.,distanceM));
      colour = mix(colour,tint,opacity * min(1., (farM-nearM) * .002));
    }
    return colour;
  }
`;function Us(a,e,t){const s=/^canopy/i.test(a.name)&&!/seal/i.test(a.name),n=/airframe paint/i.test(a.name),o=/titanium|steel|nozzle|^exhaust/i.test(a.name),i=/recess|interior|burnished|ceramic/i.test(a.name);s&&(a.depthWrite=!0,a.side=oi);const r=s?"GLASS":n?"PAINT":i?"LINER":o?"METAL":"PLAIN";a.customProgramCacheKey=()=>"finish-"+r,a.onBeforeCompile=c=>{c.uniforms.skyNoise={value:e.noise},c.uniforms.weather={value:e.weather},c.uniforms.windOffset={value:e.windOffset},c.uniforms.airDepth={value:t.depth},c.uniforms.nearJet={value:t.nearJet},c.uniforms.lightDir={value:Q},c.vertexShader=`
      ${qo}
      ${i?"varying float wall;":""}
      varying vec3 surfacePoint;
      #ifdef FINISH_SPLIT
        attribute vec3 skinPoint;
      #endif
      #ifdef FINISH_DAMAGE
        varying vec3 sectionPoint;
      #endif
    `+c.vertexShader.replace("#include <begin_vertex>",`
      #include <begin_vertex>
      vec3 point = (modelMatrix * vec4(transformed,1.)).xyz;
      vec3 delta = point - nearJet.xyz;
      sunCoords = vec3(delta.xz - delta.y * lightDir.xz / lightDir.y, -delta.y - .012) / ${et}. + .5;
      sunlight = sunAt(point, low, false) * sunAt(point, high, true);
      ${i?"wall = 1. - abs(normal.z);":""}
      #ifdef FINISH_SPLIT
        surfacePoint = skinPoint;
      #else
        surfacePoint = position;
      #endif
      #ifdef FINISH_DAMAGE
        sectionPoint = position;
      #endif
    `),c.fragmentShader=`
      #define FINISH_${r}
      uniform highp sampler3D skyNoise;
      ${Ii}
      ${St}
      ${Wo}
      ${s?Zo:""}
      ${i?"varying float wall;":""}
      varying vec3 surfacePoint;
    `+c.fragmentShader.replace("#include <roughnessmap_fragment>",`
      #include <roughnessmap_fragment>
      #ifdef FINISH_GLASS
        diffuseColor.rgb *= vec3(.43,.51,.59);
      #elif defined(FINISH_LINER)
        roughnessFactor = .81;
      #elif defined(FINISH_PAINT) || defined(FINISH_METAL)
        float grain = texture(skyNoise, surfacePoint * vec3(.84, 1.6, .105)).r - .48;
        roughnessFactor = clamp(roughnessFactor + grain * .31, .25, .72);
        #ifdef FINISH_METAL
          float bands = surfacePoint.z * 64.;
          float width = fwidth(bands);
          float brushing = sin(bands) * .045 * (1. - smoothstep(1.,3.1,width))
                         + sin(bands * 3.7) * .023 * (1. - smoothstep(.27,.84,width));
          float stain = smoothstep(-.34,.21, grain + sin(bands * .25) * .2 * (1. - smoothstep(4.,12.,width)));
          diffuseColor.rgb *= mix(vec3(.67,.79,.97),vec3(1.05,.91,.77),stain) + brushing;
          roughnessFactor += .13 * stain;
        #else
          diffuseColor.rgb *= 1. + grain * .095;
        #endif
      #endif
    `).replace("#include <metalnessmap_fragment>",`
      #include <metalnessmap_fragment>
      #ifdef FINISH_DAMAGE
        // A scar sits on the skin in section space. The rim exposes metal,
        // with soot spreading back from the opening along the airflow.
        vec3 cut = sectionPoint - damageSite.xyz;
        float damage = damageSite.w;
        float scale = .16 + .71 * sqrt(damage);
        float charred = 0.;
        if (damage > .0 && dot(cut,cut) < 12. * scale * scale) {
          float noiseA = texture(skyNoise, cut * .72).r - .5;
          float noiseB = texture(skyNoise, cut * 1.83).r - .5;
          vec3 d = cut / scale;
          float ragged = length(d) + .32 * noiseA + .16 * noiseB;
          float back = max(0., -d.z);
          d.xy += vec2(noiseA,noiseB) * back * .28;
          d.z += back * .72;
          float trail = length(d) + .4 * noiseA + .14 * noiseB;
          float coverage = smoothstep(0., .14, damage);
          charred = coverage * (1. - smoothstep(.13, .93, trail));
          float metal = coverage * (1. - smoothstep(.18, .24, ragged));
          float hole = coverage * (1. - smoothstep(.11, .165, ragged));
          diffuseColor.rgb *= mix(vec3(1.), vec3(.068,.047,.031),charred);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.27,.235,.20),metal);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.004,.003,.002),hole);
          roughnessFactor = mix(roughnessFactor,.92,charred);
          roughnessFactor = mix(roughnessFactor,.38,metal - hole);
          metalnessFactor = mix(metalnessFactor,.71,metal - hole);
        }
      #endif
    `).replace("#include <aomap_fragment>",`
      #include <aomap_fragment>
      #ifdef FINISH_LINER
        reflectedLight.indirectDiffuse *= .32;
      #endif
      float beam = sunlight * localLight();
      reflectedLight.directDiffuse *= .1 + .9 * beam;
      reflectedLight.directSpecular *= beam;
    `).replace("#include <opaque_fragment>",`
      #ifdef FINISH_LINER
        // Local normals keep the recess shaded as the camera circles.
        float phase = surfacePoint.z * 83.;
        float rib = smoothstep(.46,.93,sin(phase)) * (1. - smoothstep(1.,3.1,fwidth(phase)));
        outgoingLight += vec3(.011,.008,.006) * (.16 + rib) * wall;
      #elif !defined(FINISH_PLAIN)
        vec3 viewRay = normalize(vViewPosition);
        vec3 worldRay = inverseTransformDirection(reflect(-viewRay, normal), viewMatrix);
        float grazing = pow(1. - clamp(dot(normal, viewRay),0.,1.), 4.);
        float altitude = thinAir();
        vec3 sky = skyRadiance(worldRay, lightDir, altitude);
        vec3 ground = mix(vec3(.062,.077,.065),vec3(.105,.16,.208),altitude);
        vec3 env = mix(ground, sky, smoothstep(-.34,.03,worldRay.y));
        #ifdef FINISH_GLASS
          bool upwards = worldRay.y > 0.;
          env = reflectDeck(env,worldRay,upwards ? high : low,upwards);
          env = reflectDeck(env,worldRay,upwards ? low : high,!upwards);
          float coat = sqrt(grazing);
          float gleam = beam * pow(max(0., dot(worldRay,lightDir)),55.);
          outgoingLight += vec3(.27,.239,.19) * gleam + env * (.23 + coat * .65);
          diffuseColor.a = mix(.58, .98, coat);
        #else
          #if defined(USE_COLOR) || defined(USE_COLOR_ALPHA)
            env *= vColor.r;
          #endif
          #ifdef FINISH_METAL
            outgoingLight += env * (.16 + .46*grazing) * (1.08 - .37 * stain);
          #else
            outgoingLight += env * (.056 + .30*grazing) * (1.16 - roughnessFactor);
          #endif
        #endif
      #endif
      #ifdef FINISH_DAMAGE
        outgoingLight *= 1. - .64 * charred;
      #endif
      #include <opaque_fragment>
    `)}}function Qo(a,e,t){e.customProgramCacheKey=()=>a.customProgramCacheKey()+"-damaged",e.onBeforeCompile=(s,n)=>{a.onBeforeCompile(s,n),s.uniforms.skyNoise&&(s.vertexShader=`#define FINISH_SPLIT
`+s.vertexShader,/airframe paint/i.test(a.name)&&(s.vertexShader=`#define FINISH_DAMAGE
`+s.vertexShader,s.uniforms.damageSite={value:t},s.fragmentShader=`
      #define FINISH_DAMAGE
      varying vec3 sectionPoint;
      uniform vec4 damageSite;
    `+s.fragmentShader))}}function Jo(a){const e=new Map,t=i=>[i.x,i.y,i.z].map(r=>Math.round(r*1e4)).join("/"),s=a.map(([i,r],c)=>{const l=[t(i),t(r)];for(const d of l){let h=e.get(d);h||e.set(d,h=[]),h.push(c)}return l}),n=new Set,o=[];for(let i=0;i<a.length;i++){if(n.has(i))continue;const r=[],c=[i];for(;c.length;){const l=c.pop();if(!n.has(l)){n.add(l),r.push(a[l]);for(const d of s[l])for(const h of e.get(d))n.has(h)||c.push(h)}}o.push(r)}return o}function er(a,e,t){const s=e==="left"?new w(1,0,0):e==="right"?new w(-1,0,0):e==="nose"?new w(0,0,1):e==="aft"?new w(0,0,-1):new w(0,1,0);a!==e&&s.negate();const n=[],o=[];function i(c,l,d,h){for(const u of[c,l,d])n.push(u.x,u.y,u.z),o.push(h,h*.89,h*.79)}for(const c of Jo(t)){if(c.length<2)continue;const l=new w;let d=0;for(const[m,x]of c){const v=m.distanceTo(x);l.addScaledVector(m,.5*v).addScaledVector(x,.5*v),d+=v}if(d<.01)continue;l.divideScalar(d);const h=Math.min(.29,.046*d),u=l.clone().addScaledVector(s,h),f=a!==e&&e!=="aft"&&e!=="nose",p=m=>.5+.5*Math.sin(19*m.x+47*m.y+29*m.z),g=m=>{const x=p(m);return m.clone().lerp(l,.027+.051*x).addScaledVector(s,h*(f?.26-.29*x:.23-.52*x))},y=m=>{const x=m.clone().lerp(l,.16+.13*p(m));return x.addScaledVector(s,u.dot(s)-x.dot(s))};for(const[m,x]of c){const v=g(m),b=g(x),_=y(m),A=y(x),M=p(m),R=.084+.31*M;i(m,x,b,R),i(m,b,v,R*.78);const E=.019+.045*M;if(i(v,b,A,E),i(v,A,_,E*.77),i(_,A,u,.012),M>.77&&m.distanceToSquared(x)>.0025){const I=v.clone().lerp(b,.31).lerp(l,.23).addScaledVector(s,(f?-.02:-.18)*h);i(v,b,I,.16+.18*p(x))}}}if(!n.length)return;const r=new ne;return r.setAttribute("position",new J(n,3)),r.setAttribute("color",new J(o,3)),r.computeVertexNormals(),r}function tr(a,e,t){const s=[],n=[];let o=a.at(-1),i=e(o.p);for(const r of a){const c=e(r.p);if(i*c<0){const l=i/(i-c),d={p:o.p.clone().lerp(r.p,l),skin:o.skin.clone().lerp(r.skin,l),n:o.n.clone().lerp(r.n,l).normalize(),uv:o.uv.clone().lerp(r.uv,l),paint:o.paint&&r.paint?o.paint.clone().lerp(r.paint,l):void 0,edge:t};s.push(d),n.push(d)}c>=0&&s.push(r),c<=0&&n.push(r),o=r,i=c}return[s,n]}const Jt={left:1,right:2,fin:4,finRight:8,nose:16,aft:32,body:0};function sr(a,e,t){for(let s=2;s<e.length;s++)for(const n of[e[0],e[s-1],e[s]]){const{p:o,skin:i,n:r,uv:c,edge:l}=n;if(a.positions.push(o.x,o.y,o.z),a.skin.push(i.x,i.y,i.z),a.normals.push(r.x,r.y,r.z),a.uvs.push(c.x,c.y),a.paint){const h=n.paint;a.paint.push(h?.r??1,h?.g??1,h?.b??1)}const d=Math.sin(9*o.x+11*o.y+3*o.z)*Math.sin(4*o.z-5*o.x);a.wear.push(.55+.35*d),a.cut.push(l?Jt[l==="fin"&&t&&o.x<0?"finRight":l]:0)}}function*ir(a,e){const t=new Map,s=new Map,n=Nn(e),o=(r,c,l,d)=>{if(l.length<3)return;r==="fin"&&e.placeholder.fins===2&&l[0].p.x<0&&(r="finRight");for(let p=0;p<l.length;p++){const g=l[p],y=l[(p+1)%l.length];if(!g.edge||g.edge!==y.edge)continue;const m=g.edge==="fin"&&e.placeholder.fins===2&&g.p.x<0?"finRight":g.edge;let x=s.get(r);x||s.set(r,x=new Map);let v=x.get(m);v||x.set(m,v=[]),v.push([g.p,y.p])}let h=t.get(r);h||t.set(r,h=new Map);const u=d??c;let f=h.get(u);f||h.set(u,f={material:c,panel:d,positions:[],skin:[],normals:[],uvs:[],wear:[],cut:[],paint:c.vertexColors?[]:void 0}),sr(f,l,e.placeholder.fins===2)};function*i(r,c){r.matrixAutoUpdate&&r.updateMatrix();const l=Ti(r,e),d=l?new H().makeTranslation(r.position):r.matrix,h=new H().multiplyMatrices(c,d),u=l&&{name:r.name,hinge:l,rest:h};for(const M of r.children)yield*i(M,h);if(!(r instanceof T))return;const f=r.geometry,p=f.getAttribute("position"),g=f.getAttribute("normal"),y=f.getAttribute("uv"),m=f.getAttribute("color"),x=new Ji().getNormalMatrix(h),v=h.determinant()<0,b=[];for(let M=0;M<p.count;M++){M&&M%256===0&&(yield);const R=new w().fromBufferAttribute(p,M);b.push({skin:R,p:R.clone().applyMatrix4(h),n:g?new w().fromBufferAttribute(g,M).applyNormalMatrix(x):new w(0,1,0),uv:y?new P(y.getX(M),y.getY(M)):new P,paint:m?new K(m.getX(M),m.getY(M),m.getZ(M)):void 0})}const _=M=>b[f.index?f.index.getX(M):M],A=f.index?.count??p.count;for(let M=0;M<A;M+=3){M%288===0&&(yield);const R=Array.isArray(r.material)?r.material[f.groups.find(I=>M>=I.start&&M<I.start+I.count)?.materialIndex??0]:r.material;let E=v?[_(M),_(M+2),_(M+1)]:[_(M),_(M+1),_(M+2)];if(u){o(u.hinge.section,R,E,u);continue}for(let I=0;I<n.length&&E.length>=3;I++){const[z,U]=tr(E,n[I],As[I]);o(As[I],R,z),E=U}o("body",R,E)}}return yield*i(a,new H),{sections:t,edges:s}}function*nr(a,e,t){const s=e.getSize(new w).multiply(new w(.04,.37,.045));(a.name==="fin"||a.name==="finRight")&&(s.x=a.name==="fin"?.28:-.28,s.y=0),a.name==="nose"&&(s.x=.52);const n=new Qi,o=new w;let i=1/0;for(const r of a.children){if(!(r instanceof T)||!/airframe paint/i.test(r.material.name))continue;const c=r.geometry.getAttribute("position");for(let l=0;l<c.count;l+=3){l&&l%768===0&&(yield),n.a.fromBufferAttribute(c,l),n.b.fromBufferAttribute(c,l+1),n.c.fromBufferAttribute(c,l+2),n.closestPointToPoint(s,o);const d=o.distanceToSquared(s);d<i&&(i=d,t.set(o.x,o.y,o.z,0))}}}class Li{root=new F;parts=new Map;surfaces=new Set;marks=new Map;joints=new Map;lining=new C({vertexColors:!0,side:st,metalness:.31,roughness:.64});panels=[];exposed=0;shades=new Map;work;constructor(e,t,s=!1){this.work=this.build(e,t),s||this.prepare(1/0)}prepare(e){if(!this.work)return!0;const t=performance.now()+e;do if(this.work.next().done)return this.work=void 0,!0;while(e===1/0||performance.now()<t);return!1}*build(e,t){const{sections:s,edges:n}=yield*ir(e,t);for(const[o,i]of s){const r=new F;r.name=o,this.parts.set(o,r);const c=new Tt,l=new qt(0,0,0,0);this.marks.set(o,l);const d=new Map;for(const h of i.values()){const u=h.material,f=new ne;f.setAttribute("position",new J(h.positions,3)),f.setAttribute("skinPoint",new J(h.skin,3)),f.setAttribute("normal",new J(h.normals,3)),f.setAttribute("uv",new J(h.uvs,2));const p=h.paint&&new Float32Array(h.paint);p&&(f.userData.baseColour=p),f.setAttribute("color",new V(p?.slice()??new Float32Array(h.positions.length).fill(1),3)),f.userData.wear=new Float32Array(h.wear),f.userData.cuts=new Uint8Array(h.cut),f.computeBoundingBox(),c.union(f.boundingBox);const g=u.clone();g.vertexColors=!0,Qo(u,g,l),this.surfaces.add(g);const y=new T(f,g);h.panel&&d.set(y,h.panel),r.add(y),yield}for(const[h,u]of n.get(o)??[]){if(o===h){const g=new w;let y=0;for(const[m,x]of u){const v=m.distanceTo(x);g.addScaledVector(m,.5*v).addScaledVector(x,.5*v),y+=v}y&&this.joints.set(o,g.divideScalar(y))}const f=er(o,h,u);if(!f)continue;const p=new T(f,this.lining);p.visible=!1,p.userData.cut=h,r.add(p),yield}c.getCenter(r.position);for(const h of r.children)h.geometry.translate(-r.position.x,-r.position.y,-r.position.z);for(const[h,u]of d){h.name=u.name;const f=Eo(h,u.hinge,u.rest,r.position);this.panels.push(p=>{r.parent===this.root&&f(p)})}yield*nr(r,c,l),this.root.add(r),yield}}pose(e){for(const t of this.panels)t(e)}expose(e){this.exposed|=Jt[e];for(const[t,s]of this.parts){let n=!1;for(const o of s.children){const i=o.userData.cut;i&&!o.visible&&(i===e||t===e)&&(o.visible=!0,n=!0)}n&&this.tint(t,this.shades.get(t)??0)}}emitter(e){const t=this.parts.get(e);if(t?.parent===this.root){const s=this.marks.get(e);return t.localToWorld(new w(s.x,s.y,s.z))}for(const s of this.root.children)for(const n of s.children)if(!(!(n instanceof T)||n.userData.cut!==e))return n.geometry.boundingBox||n.geometry.computeBoundingBox(),n.localToWorld(n.geometry.boundingBox.getCenter(new w));return this.root.getWorldPosition(new w)}scorch(e,t,s=!1,n=t){const o=Math.max(s?this.shades.get(e)??0:0,Math.round(t*32)/32),i=this.marks.get(e);i&&(i.w=Math.max(s?i.w:0,n)),(this.shades.get(e)??0)!==o&&(this.shades.set(e,o),this.tint(e,o))}tint(e,t){const s=this.exposed&Jt[e]?255:this.exposed;for(const n of this.parts.get(e)?.children??[]){if(n.userData.cut)continue;const o=n.geometry,i=o.userData.wear,r=o.userData.cuts,c=o.userData.baseColour,l=o.getAttribute("color");for(let d=0;d<l.count;d++){const h=s&r[d]?.032+.14*i[d]:1-t*t*i[d]*.76;c?l.setXYZ(d,c[3*d]*h,c[3*d+1]*h**1.18,c[3*d+2]*h**1.3):l.setXYZ(d,h,h**1.18,h**1.3)}l.needsUpdate=!0}}dispose(){this.work=void 0,this.lining.dispose(),this.root.removeFromParent();for(const e of this.parts.values()){e.removeFromParent();for(const t of e.children)t.geometry.dispose()}for(const e of this.surfaces.values())e.dispose()}}class Hs{constructor(e,t,s,n,o,i=He,r=new w){this.mass=o,this.floor=i,this.centre=r,this.rotation=e.quaternion.clone();const c=r.clone().applyQuaternion(this.rotation);this.position=e.position.clone().add(c),this.velocity=s.clone().add(n.clone().cross(c)),this.spin=n.clone();const l=new Tt;for(const h of t){const u=e===h?new w:h.position.clone().sub(r);for(const f of h.children){if(!(f instanceof T)||!f.visible)continue;const p=f.matrixAutoUpdate?f.geometry:f.geometry.clone().applyMatrix4(f.matrix);p.boundingBox||p.computeBoundingBox(),l.union(p.boundingBox.clone().translate(u)),this.surfaces.push({vertices:p.getAttribute("position").array,offset:u,lowest:0})}}const d=l.getSize(new w);this.radius=Math.hypot(...["x","y","z"].map(h=>Math.max(Math.abs(l.min[h]),Math.abs(l.max[h])))),this.inertia=o*Math.max(.05,d.lengthSq()/12),this.crossSection=new w(d.y*d.z,d.x*d.z,d.x*d.y).multiplyScalar(.46)}mass;floor;centre;position;rotation;velocity;spin;surfaces=[];radius;inertia;crossSection;contacts=Array.from({length:7},()=>new w);delta=new ie;local=new w;quietTime=0;resting=!1;impactSpeed=0;impacted=!1;pose(e){e.position.copy(this.centre).applyQuaternion(this.rotation).negate().add(this.position),e.quaternion.copy(this.rotation)}impulseAt(e,t){this.velocity.addScaledVector(e,1/this.mass),this.spin.addScaledVector(t.clone().sub(this.position).cross(e),1/this.inertia),this.resting=!1,this.quietTime=0}resist(e,t,s,n=0){const o=e.clone().cross(t),i=this.velocity.dot(t)+this.spin.dot(o),r=1/this.mass+o.lengthSq()/this.inertia,c=Math.max(0,Math.min(s,-(1+n)*i/r));return this.velocity.addScaledVector(t,c/this.mass),this.spin.addScaledVector(o,c/this.inertia),c}support(e){let t=1/0;for(const s of this.surfaces){const{vertices:n,offset:o}=s;let i=1/0,r=0;for(let c=0;c<n.length;c+=3){const l=n[c]*e.x+n[c+1]*e.y+n[c+2]*e.z;l<i&&(i=l,r=c)}s.lowest=i+o.dot(e),s.lowest<t&&(t=s.lowest,this.contacts[0].fromArray(n,r).add(o))}return t}contactPatch(e,t){const s=this.contacts;for(let o=1;o<s.length;++o)s[o].copy(s[0]);for(const{vertices:o,offset:i,lowest:r}of this.surfaces){if(r>t)continue;const c=t-i.dot(e);for(let l=0;l<o.length;l+=3){if(o[l]*e.x+o[l+1]*e.y+o[l+2]*e.z>c)continue;const d=o[l]+i.x,h=o[l+1]+i.y,u=o[l+2]+i.z;d<s[1].x&&s[1].set(d,h,u),d>s[2].x&&s[2].set(d,h,u),h<s[3].y&&s[3].set(d,h,u),h>s[4].y&&s[4].set(d,h,u),u<s[5].z&&s[5].set(d,h,u),u>s[6].z&&s[6].set(d,h,u)}}let n=0;for(const o of s){let i=!1;for(let r=0;r<n;++r)o.distanceToSquared(s[r])<1e-6&&(i=!0);i||s[n++].copy(o)}for(let o=0;o<n;++o)s[o].applyQuaternion(this.rotation);return n}step(e){if(this.resting)return;this.velocity.y-=qn*e;const t=this.velocity.length(),s=this.local.copy(this.velocity).applyQuaternion(this.delta.copy(this.rotation).invert());s.set(Math.abs(s.x),Math.abs(s.y),Math.abs(s.z));const n=.5*Zn(this.position.y)*s.dot(this.crossSection)/this.mass;this.velocity.divideScalar(1+n*e),this.position.addScaledVector(this.velocity,e);const o=this.spin.length();o>1e-9&&(this.delta.setFromAxisAngle(this.local.copy(this.spin).divideScalar(o),o*e),this.rotation.premultiply(this.delta).normalize(),this.spin.multiplyScalar(Math.exp(-e*(.06+.18*n))));const i=this.floor(this.position.x,this.position.z);if(this.position.y>i+this.radius)return;const r=Pi(this.floor,this.position),c=this.local.copy(r).applyQuaternion(this.delta.copy(this.rotation).invert()),l=this.support(c),d=(this.position.y-i)*r.y+l;if(d>0){d>.006&&(this.quietTime=0);return}this.impacted||(this.impactSpeed=zi(this.velocity,r)),this.impacted=!0,this.position.addScaledVector(r,-d);const h=this.contactPatch(c,l+.006);for(let f=0;f<4;f++)for(let p=0;p<h;p++){const g=this.contacts[p],y=this.resist(g,r,1/0,f===0&&t>3?.09:0);if(!y)continue;const m=this.spin.clone().cross(g).add(this.velocity).projectOnPlane(r);m.lengthSq()>1e-10&&this.resist(g,m.normalize().negate(),.65*y)}this.velocity.multiplyScalar(Math.exp(-e*(i<=0?5:.9))),this.spin.multiplyScalar(Math.exp(-e*3.8));const u=this.velocity.lengthSq()+this.spin.lengthSq()*this.inertia/this.mass;this.quietTime=u<.04?this.quietTime+e:0,this.quietTime>=.45&&(this.resting=!0,this.spin.setScalar(0),this.velocity.setScalar(0))}}function Pi(a,{x:e,z:t}){const s=(a(e+1,t)-a(e-1,t))*.5,n=(a(e,t+1)-a(e,t-1))*.5;return new w(-s,1,-n).normalize()}function zi(a,e){const t=Math.max(0,-a.dot(e)),s=Math.max(0,a.lengthSq()-a.dot(e)**2);return Math.sqrt(t**2+.23*s)}const or={left:.075,right:.075,fin:.04,finRight:.04,aft:.18,nose:.18,body:.45};class rr{constructor(e,t,s,n,o,i){this.mesh=e,this.world=t,this.floor=o,this.lastTime=n,this.skin=e.children[0];const r=$(s.airframe);this.mass=r.mass.emptyKg,this.sections=i??new Li(this.skin,r),this.sections.prepare(1/0),this.skin.visible=!1,e.add(this.sections.root)}mesh;world;floor;sections;separated=new Map;disabled;broken=!1;wreck;impactTime;impactSeverity=0;removedMoment=new w;reactions=[];skin;mass;lastTime;accumulator=0;release(e,t,s,n){const o=this.sections.parts.get(e);if(!o||this.separated.has(e))return;const i=o.position.clone().applyQuaternion(this.mesh.quaternion),r=e==="fin"||e==="finRight",c=e==="left"?1:e==="right"?-1:r&&this.sections.parts.has("finRight")?e==="fin"?.54:-.54:0,l=new w(c,r?1:.22,e==="nose"?1:e==="aft"?-1:-.18).applyQuaternion(this.mesh.quaternion).multiplyScalar(n),d=t.clone().add(s.clone().cross(i)),h=r&&this.sections.parts.has("finRight")?.02:or[e],u=this.mass*h;this.removedMoment.addScaledVector(o.position,u),o.position.copy(this.mesh.position).add(i),o.quaternion.copy(this.mesh.quaternion),this.world.add(o),this.sections.expose(e),this.sections.scorch(e,.86,!0,0);const f=new Hs(o,[o],d,s,u,this.floor),p=this.sections.joints.get(e),g=p?p.clone().applyQuaternion(this.mesh.quaternion).add(this.mesh.position):this.mesh.position.clone().addScaledVector(i,.5),y=l.multiplyScalar(u);f.impulseAt(y,g),this.reactions.push({point:g,impulse:y.negate()}),this.separated.set(e,f)}core(e,t){const s=this.sections.root.children,n=[...this.separated.values()].reduce((c,l)=>c+l.mass,0),o=this.mass-n,i=this.removedMoment.clone().multiplyScalar(-1/o),r=new Hs(this.mesh,s,e,t,o,this.floor,i);for(const{impulse:c,point:l}of this.reactions)r.impulseAt(c,l);return this.reactions.length=0,r}lose(e,t,s){if(e.loss==="breakup"){this.broken=!0;const n=Ie("left",e.condition),o=Ie("right",e.condition),i=Ie("fin",e.condition),r=Ie("aft",e.condition),c=Ie("nose",e.condition),l=n<o?"left":"right";if((Math.min(n,o)<.65||!e.condition)&&this.release(l,t,s,4),(i<.6||r<.55||!e.condition)&&(this.release("fin",t,s,5),this.release("finRight",t,s,4.1)),(r<.55||!e.condition&&e.integrity===0)&&this.release("aft",t,s,3),c<.45&&this.release("nose",t,s,3.2),!this.separated.size){const d=Math.min(n,o,i,r,c);d===r&&(this.release("fin",t,s,2.4),this.release("finRight",t,s,2.6)),this.release(d===r?"aft":d===c?"nose":d===i?"fin":l,t,s,3)}}this.wreck=this.core(t,s)}impact(e){if(!this.wreck||this.impactTime!==void 0)return;const{spin:t,position:s}=this.wreck,n=this.wreck.velocity.clone().add(t.clone().cross(this.mesh.position.clone().sub(s)));this.impactTime=e;const o=this.wreck.impacted?this.wreck.impactSpeed:zi(n,Pi(this.floor,s));this.impactSeverity=Math.min(1,(o/65)**2),this.sections.scorch("body",.95*this.impactSeverity,!0);for(const[i,r]of[["fin",18],["finRight",22],["left",32],["right",40],["aft",57],["nose",74]])o>r&&this.release(i,n,t,Math.min(10,o*.08));this.wreck=this.core(n,t),this.wreck.impacted=!0}damageSkin(e,t,s,n){for(const o of this.sections.parts.keys()){if(this.separated.has(o))continue;const i=1-Ie(o,e);this.sections.scorch(o,n?Math.max(.56,i):i,!1,i),Ss(o,e)&&this.release(o,t,s,1.4)}}continueFlight(e){this.disabled={...structuredClone(e),position:e.position.clone(),velocity:e.velocity.clone(),acceleration:e.acceleration.clone(),orientation:e.orientation.clone(),angularVelocity:e.angularVelocity.clone(),commandedControls:{pitch:0,roll:0,yaw:0,fire:!1,throttle:e.controls.throttle},alive:!0}}advanceDisabled(e,t){const{position:s,orientation:n,velocity:o,angularVelocity:i,damage:r}=e,c=this.floor(s.x,s.z);Fn(e,Ye,{groundHeightM:c,weightOnWheels:!1,dragAreaM2:0}),this.mesh.position.copy(s),this.mesh.quaternion.copy(n);const l=gt(r),d=Es(i.x,i.y,i.z).applyQuaternion(n),h=s.y-c<=$(e.airframe).geometry.lengthM&&On(e,Un(n),this.floor),u=r.integrity<=0||!r.subsystems["left-wing"]&&!r.subsystems["right-wing"];this.sections.pose(e.flcs),this.damageSkin(l,o,d,u),h||u?(this.disabled=void 0,this.lose({loss:h?"impact":"breakup",integrity:r.integrity,condition:l},o,d),h&&this.impact(t)):this.reactions.length=0}stale(e,t,s,n){if(this.mesh!==t||s<this.lastTime||(this.wreck||this.disabled)&&!n)return!0;if(!this.wreck&&e.alive){for(const o of this.separated.keys())if(!Ss(o,e.condition))return!0}return!1}update(e,t,s){if(!this.wreck&&!this.disabled){const n=new w().fromArray(e.velocity??[0,0,0]),[o,i,r]=e.angularVelocity??[0,0,0],c=Es(o,i,r).applyQuaternion(this.mesh.quaternion);this.sections.pose(e.surfaces),this.damageSkin(e.condition,n,c,e.loss==="breakup"),s&&e.loss?e.loss==="disabled"&&e.disabled?(this.continueFlight(e.disabled),this.reactions.length=0):(this.lose(e,n,c),e.loss==="impact"&&this.impact(t)):this.reactions.length=0}for(this.accumulator+=Math.min(.25,Math.max(0,t-this.lastTime)),this.lastTime=t;this.accumulator+1e-12>=Ye;){this.accumulator-=Ye;for(const n of this.separated.values())n.step(Ye);this.disabled?this.advanceDisabled(this.disabled,t-this.accumulator):this.wreck&&(this.wreck.step(Ye),this.wreck.impacted&&this.impactTime===void 0&&(this.wreck.pose(this.mesh),this.impact(t-this.accumulator)))}this.disabled&&(this.mesh.position.copy(this.disabled.position),this.mesh.quaternion.copy(this.disabled.orientation)),this.wreck?.pose(this.mesh);for(const[n,o]of this.separated)o.pose(this.sections.parts.get(n))}dispose(){this.skin.visible=!0,this.sections.dispose(),this.separated.clear()}}const xt=16012832,vt=16116688,ps=3489862,Bs=10368790;function Ae(a,e){const t=a.index?a.toNonIndexed():a,s=t.getAttribute("position"),n=new V(new Float32Array(s.count*3),3),o=new K;for(let i=0;i<s.count;i+=3){o.setHex(typeof e=="number"?e:e((s.getX(i)+s.getX(i+1)+s.getX(i+2))/3,(s.getY(i)+s.getY(i+1)+s.getY(i+2))/3,(s.getZ(i)+s.getZ(i+1)+s.getZ(i+2))/3));for(let r=i;r<i+3;r++)n.setXYZ(r,o.r,o.g,o.b)}return t.deleteAttribute("uv"),t.setAttribute("color",n),t}function ar(){const a=[Ae(new X(17,18,3,48,1,!0).translate(0,-.6,0),ps)],e=[0,3.7,7.5,11,14.5,17];for(let t=1;t<e.length;t++){const s=t===1?new tn(e[t],48):new ri(e[t-1],e[t],48);a.push(Ae(s.rotateX(-Math.PI/2).translate(0,.9,0),t%2?xt:vt))}return At(a)}function cr(){const a=new _t(12,32,16),e=a.getAttribute("position");for(let t=0;t<e.count;t++){const s=e.getY(t),o=(t%33%4===0?.968:1)*(1+.022*Math.min(s,0));e.setXYZ(t,e.getX(t)*o,s*1.17,e.getZ(t)*o)}return a.computeVertexNormals(),At([Ae(a,(t,s,n)=>{if(s<-12.5)return Bs;if(Math.abs(s)<3)return xt;const o=Math.floor(Math.atan2(n,t)*4/Math.PI);return Math.abs(o)%2?xt:vt}),Ae(new X(3,1,3,16).translate(0,-14,0),Bs),Ae(new X(.7,1,2,8).translate(0,-16.5,0),ps),Ae(new de(1.2,10,.3).rotateX(-.5).translate(0,-21,2.4),vt)])}function lr(){return Ae(new en(Jn+2.6,2.6,8,96),(e,t)=>{const s=Math.floor(Math.atan2(t,e)*48/Math.PI+96)%24;return s===0||s===23?ps:Math.floor(s/4)%2?xt:vt})}function hr(a){const e=a==="Ring"?lr():a==="Balloon"?cr():ar(),t=new C({vertexColors:!0,roughness:.74,metalness:.04}),s=new cs(e,t,Qn);return s.name=a,s.count=0,s}const dr=new w(0,1,0);class ur extends F{batches=new Map;previous=[];pose=new as;update(e){const t=e.filter(n=>"id"in n&&n.cleared===void 0);if(t.length===this.previous.length&&t.every((n,o)=>{const i=this.previous[o];return n.kind===i.kind&&n.x===i.x&&n.y===i.y&&n.z===i.z&&n.yaw===i.yaw}))return;this.previous=t;for(const n of this.batches.values())n.count=0;const s=this.pose;for(const n of t){let o=this.batches.get(n.kind);if(o||(o=hr(n.kind),this.batches.set(n.kind,o),this.add(o)),s.position.set(n.x,n.y,n.z),n.kind==="Bullseye"){const i={dx:0,dz:0};he(n.x,n.z,i),s.quaternion.setFromUnitVectors(dr,new w(-i.dx,1,-i.dz).normalize())}else s.rotation.set(0,n.yaw,0);s.updateMatrix(),o.setMatrixAt(o.count++,s.matrix)}for(const n of this.batches.values())n.visible=n.count>0,n.instanceMatrix.needsUpdate=!0,n.computeBoundingSphere()}}const Di=[-.0087,-.0029,.0029,.0087].map((a,e)=>({x:k.x+k.halfWidth+16+9*(3-e),z:k.z-yi,slope:Hn+a})),fr=`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  attribute vec2 lamp;
  varying vec4 ink;

  void main() {
    vec3 delta = cameraPosition - position;
    float range = max(1., length(delta));
    float along = abs(delta.z)/range;
    float fade = smoothstep(.45, .94, along) * (1. - smoothstep(5800., 9400., range));
    vec3 warm = vec3(1., .84, .58);
    vec3 red = vec3(1., .017, .001);
    float power = 1.65;
    float diameter = 2.7;
    // One paired fixture at each runway end. Colour depends on which
    // face is visible, even with the pilot looking back down the strip.
    if (lamp.x == 1.) {
      warm = delta.z*lamp.y > 0. ? vec3(.05,1.,.36) : red;
      power = 2.3;
      diameter = 3.6;
    } else if (lamp.x == 2.) {
      float front = max(1., -delta.z);
      float slope = delta.y / front;
      warm = mix(red, vec3(1.,.97,.84), smoothstep(lamp.y-.00035,lamp.y+.00035,slope));
      fade *= smoothstep(0.,50.,-delta.z) * (1. - smoothstep(.19,.25,abs(delta.x)/front));
      power = 6.;
      diameter = 5.;
    }
    float size = 490. * projectionMatrix[1][1]/range;
    ink = vec4(warm * power, fade);
    gl_PointSize = clamp(diameter + size*.55, 1., 18.);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    #include <logdepthbuf_vertex>
  }
`,pr=`
  #include <logdepthbuf_pars_fragment>
  varying vec4 ink;
  void main() {
    #include <logdepthbuf_fragment>
    vec2 uv = gl_PointCoord*2.-1.;
    float r2 = dot(uv,uv);
    float lens = .84*(1.-smoothstep(.01,.21,r2)) + .16*exp(-3.*r2);
    if (r2>1. || ink.a<.01) discard;
    gl_FragColor = vec4(ink.rgb, ink.a*lens);
  }
`;function mr(){const a=[],e=[],t=(i,r,c,l)=>{a.push(i,k.height+.75,r),e.push(c,l)};for(const i of[-1,1]){for(let r=-1440;r<=1440;r+=60)t(k.x+i*40,k.z+r,0,i);for(let r=-35;r<=35;r+=5)t(k.x+r,k.z+i*k.halfLength,1,i)}for(const i of Di)t(i.x,i.z-.52,2,i.slope);const s=new ne;s.setAttribute("position",new J(a,3)),s.setAttribute("lamp",new J(e,2));const n=new xe({vertexShader:fr,fragmentShader:pr,transparent:!0,depthWrite:!1}),o=new bt(s,n);return o.name="Runway lights",o}const ms=[935,393,935,393],gr=[12,16,236,264],yr=[268,16,436,280],Le=[496,18,1008,273],xr=[16,316,544,665],tt=[16,708,514,1004],vr=[592,323,816,465],Gs=[578,521,768,1005];class wr{x=0;z=0;positions=[];colours=[];coords=[];index=[];colour=new K;face(e,t,s,n,o,i=ms,r=i[1],c=i[1]){const l=this.positions.length/3,[d,,h,u]=i,f=this.colour.setHex(o);for(const p of[e,t,s,n])this.positions.push(this.x+p[0],p[1],this.z+p[2]),this.colours.push(f.r,f.g,f.b);this.coords.push(d/1024,1-u/1024,h/1024,1-u/1024,h/1024,1-c/1024,d/1024,1-r/1024),this.index.push(l,l+1,l+2,l,l+2,l+3)}box(e,t,s,n,o,i,r){const c=e-n/2,l=e+n/2,d=s-i/2,h=s+i/2,u=t+o/2,f=t-o/2;this.face([c,f,d],[c,f,h],[c,u,h],[c,u,d],r),this.face([l,f,h],[l,f,d],[l,u,d],[l,u,h],r),this.face([l,f,d],[c,f,d],[c,u,d],[l,u,d],r),this.face([c,f,h],[l,f,h],[l,u,h],[c,u,h],r),this.face([c,u,h],[l,u,h],[l,u,d],[c,u,d],r),this.face([c,f,d],[l,f,d],[l,f,h],[c,f,h],r)}finish(){const e=new ne;return e.setAttribute("position",new J(this.positions,3)),e.setAttribute("color",new J(this.colours,3)),e.setAttribute("uv",new J(this.coords,2)),e.setIndex(this.index),e.computeVertexNormals(),e}}const at=4541780,Ct=5859704,be=16251391,Pe=4539713;function br(a,e,t){const s=(i,r,c,l,d,h,u=ms)=>a.face([i,l,r],[i,l,c],[i,d,c],[i,d,r],h,u),n=i=>12+.12*(38-Math.abs(i)),o=e===2||e===6?15459542:be;for(const i of[-1,1]){const r=i<0?-39:0,c=r+39,l=-27.3,d=26.8,h=n(r),u=n(c);a.face([l,u+.34,c],[d,u+.34,c],[d,h+.34,r],[l,h+.34,r],o,xr),a.face([l,h,r],[d,h,r],[d,u,c],[l,u,c],t?Pe:at),a.face([l,h,r],[l,u,c],[l,u+.34,c],[l,h+.34,r],at),a.face([d,u,c],[d,h,r],[d,h+.34,r],[d,u+.34,c],at);const f=39*i,p=i<0?d:l,g=n(f),y=i<0?l:d;a.face([p,g,f],[y,g,f],[y,g+.34,f],[p,g+.34,f],at);const m=i<0?-38:0,x=m+38;a.face([-26,10.4,m],[-26,10.4,x],[-26,n(x),x],[-26,n(m),m],o,Le,260-20*(n(m)-10.4),260-20*(n(x)-10.4)),a.face([26,0,x],[26,0,m],[26,n(m),m],[26,n(x),x],o,Le,273-15*n(x),273-15*n(m));for(const A of[-26,0]){const M=i<0?A+26:A,R=i<0?A:A+26;a.face([M,0,i*38],[R,0,i*38],[R,12,i*38],[M,12,i*38],o,tt)}for(const A of[-25.85,0,25.85])a.box(A,5.96,38.1*i,.24,11.92,.23,6646634);a.box(0,11.85,38.85*i,54.36,.35,.39,Ct);const v=34*i;s(-26,v-4,v+4,0,10.4,be,yr);const b=822+102*((e-1)%2),_=530+120*Math.floor((e-1)/2);a.box(-26.052,7.16,v,.116,3.36,2.91,12435898),s(-26.118,v-1.39,v+1.39,5.54,8.78,o,[b,_,b+80,_+94]),a.box(-26.12,5.25,30.06*i,.54,10.5,.28,Ct),a.box(-27.12,.63,30.34*i,.21,1.26,.21,14197304)}a.box(-26.31,10.48,0,.93,.36,61.1,Ct),a.box(-26.32,10.29,0,.95,.09,61.14,2633010);for(const i of[-22,0,22])a.box(-26.34,11.73,i,.79,.26,1.06,3555401),a.box(-26.63,11.59,i,.35,.08,.78,14868419);for(const i of[-1,1])for(let r=0;r<3;r++){const c=(25-(t?2.55:10)*r)*i,l=-25.84+r*.21,d=r===2?5:5.04;s(l,c-d,c+d,0,10.45,o,gr),(r!==2||i===1||t)&&a.box(l+.05,5.2,c-i*d,.14,10.39,.094,4673365)}if(t){s(25.9,-24,24,.6,7,4803921,Le);for(const i of[-1,1]){const r=i<0?-38:0,c=r+38;a.face([25.99,0,r],[25.99,0,c],[25.99,11.89,c],[25.99,11.89,r],Pe,tt),a.face([25.99,11.89,r],[25.99,11.89,c],[25.99,n(c),c],[25.99,n(r),r],Pe,Le),a.face([-25.1,10.3,c],[-25.1,10.3,r],[-25.1,n(r),r],[-25.1,n(c),c],Pe,Le);const l=25.98*i;a.face([l,0,37.98*i],[-l,0,37.98*i],[-l,12,37.98*i],[l,12,37.98*i],Pe,tt);for(const u of[-21,-9,3,15,25])a.box(u,5.96,37.5*i,.35,11.95,.91,2764597);const d=i===1?14.9:-38,h=i===1?38:-14.9;a.face([-25.18,0,h],[-25.18,0,d],[-25.18,10.31,d],[-25.18,10.31,h],Pe,Le),a.box(-25.35,5.2,14.9*i,.38,10.4,.14,3290682)}for(const i of[-21,-9,3,15,25])a.box(i,11.89,0,.38,.31,76,2237737)}}function Mr(a){for(const o of[-1,1]){const i=5.75*o;a.face([-i,0,-i],[-i,0,i],[-i,29.1,i],[-i,29.1,-i],be,Gs),a.face([-i,0,i],[i,0,i],[i,29.1,i],[-i,29.1,i],be,Gs),a.box(-i,14.5,i,.22,29,.22,10001045),a.box(i,14.5,i,.22,29,.22,10001045)}a.box(0,29.3,0,12.86,.59,12.86,12170924),a.box(13.04,2.25,3.4,14.6,4.5,24,11181966),a.box(13.04,4.64,3.4,15.12,.31,24.52,6647152);for(const o of[-1,1]){const i=3.4+o*12.02,r=o>0?5.74:20.34,c=o>0?20.34:5.74;a.face([r,0,i],[c,0,i],[c,4.53,i],[r,4.53,i],be,tt),a.box(13,5.17,o*5.3,3.2,.97,3.6,9015185),a.box(13,5.66,o*5.3,2.7,.24,2.8,4804690)}a.face([5.7,0,5.73],[5.7,0,15.4],[5.7,4.52,15.4],[5.7,4.52,5.73],be,tt);for(const o of[-4,-2,2,4,7,9,11,13])a.box(o<6?-7:4.77,.57,o,.17,1.14,.17,14129461);const t=(o,i,r)=>{const c=(o+.5)*Math.PI/4;return[Math.cos(c)*r,i,Math.sin(c)*r]},s=(o,i,r,c,l,d=ms)=>{for(let h=0;h<8;h++)a.face(t(h+1,o,i),t(h,o,i),t(h,r,c),t(h+1,r,c),l,d)},n=(o,i,r,c,l)=>{s(o,i,r,c,l);for(let d=0;d<8;d+=2)a.face([0,r,0],t(d+2,r,c),t(d+1,r,c),t(d,r,c),l),a.face([0,o,0],t(d,o,i),t(d+1,o,i),t(d+2,o,i),l)};n(29.54,6.72,30.35,8.75,4212554),s(30.34,5.87,31.87,5.87,2370095),s(31.87,5.87,36.7,7.29,be,vr),n(36.7,7.29,38,7.29,4212554),n(37.96,7.47,38.15,7.47,9870748);for(let o=0;o<8;o++)a.face(t(o-.026,31.8,5.91),t(o-.055,31.8,5.91),t(o-.055,36.8,7.37),t(o-.026,36.8,7.37),4212554),a.face(t(o+.026,31.8,5.94),t(o-.026,31.8,5.94),t(o-.026,36.8,7.38),t(o+.026,36.8,7.38),9278357);for(const[o,i]of[[30.35,8.57],[38.15,7.15]]){for(const r of[o+.58,o+1.13]){s(r-.098,i,r,i,4212554);for(let c=0;c<8;c++){const l=i-.07;a.face(t(c,r-.098,l),t(c+1,r-.098,l),t(c+1,r,l),t(c,r,l),4212554),a.face(t(c+1,r,i),t(c,r,i),t(c,r,l),t(c+1,r,l),4212554)}}for(let r=0;r<8;r++){const[c,l,d]=t(r,o+.57,i);a.box(c,l,d,.114,1.19,.114,4212554),a.box(...t(r+.5,o+.57,i*Math.cos(Math.PI/8)),.086,1.19,.086,4212554)}}a.box(0,38.6,0,3.84,1,3.94,8290940);for(const[o,i,r]of[[1.1,-.9,6.1],[-3.65,3.82,3.2],[2.8,3.62,2.21]])a.box(o,38.12+r*.5,i,.14,r,.14,7831425),a.box(o,38.17+r,i,.22,.21,.22,11817271)}function Tr(a){a.x=a.z=0;for(let e=-1440;e<=1440;e+=60)for(const t of[-1,1])a.box(t*40,.24,e,.65,.48,.65,16770214),a.box(t*42,.55,e,.22,1.1,.22,13813155);for(const e of Di){const t=e.x-k.x,s=e.z-k.z;a.box(t,.29,s,.15,.58,.15,9079943),a.box(t,.73,s,1.2,.45,.82,14540239),a.box(t,.73,s-.43,1.14,.31,.06,2499877)}}function _r(){const a=new wr;a.x=se.x;for(let e=-3;e<=3;e++)a.z=e*se.pitch,br(a,e+4,se.open.includes(e));return a.x=je.x,a.z=je.z,Mr(a),Tr(a),a.finish()}function Ar(){const a=new ai().load(new URL("/assets/apron-BG0xuMAJ.webp",import.meta.url).href);a.colorSpace=ke,a.anisotropy=4;const e=new T(_r(),new C({map:a,vertexColors:!0,roughness:.76}));return e.name="Airfield structures",e.position.set(k.x,k.height,k.z),e}class gs{pieces=[];add(e,t,s,n,o){const i=e.index?e.toNonIndexed():e;i.translate(s,n,o);const r=new V(new Float32Array(i.getAttribute("position").count*3),3),c=new K(t);for(let l=0;l<r.count;l++)r.setXYZ(l,c.r,c.g,c.b);i.setAttribute("color",r),this.pieces.push(i)}box(e,t,s,n,o,i,r){this.add(new de(n,o,i),r,e,t,s)}finish(){const e=At(this.pieces);return new T(e,new C({vertexColors:!0,roughness:.82}))}}function Sr(a){const e=new gs,t=a==="Tank"?6514764:8810056;e.box(0,1,0,3.4,1.7,7.7,t);for(const s of[-1.7,1.7]){e.box(s,.64,0,.77,1.3,7.4,2566180);for(let n=-3;n<=3;n++)e.add(new X(.48,.48,.85,10).rotateZ(Math.PI/2),4342584,s,.6,n)}if(a==="SAM"){e.box(0,2.5,2.5,3.25,1.65,2.5,t),e.box(0,2.9,3.8,2.9,.6,.1,2436145);for(const s of[-1,0,1])e.add(new de(.88,1.2,5).rotateX(-.44),6713174,s,3.4,-1)}else if(e.add(new X(1.28,1.83,1.3,8),t,0,2.22,.1),a==="Tank")e.box(0,2.44,3.6,.28,.28,5.2,4672827);else for(const s of[-.72,.72])e.add(new de(.22,.22,4).rotateX(-.65),3750198,s,3.45,1.4);return e.finish()}const Er=new w(0,-1,0);function kr(a){const e=new gs,t=(n,o,i,r)=>e.add(new X(n,n,i-o,12),r,0,-(o+i)/2,0);t(.19*a,0,.58,11778488),t(.23*a,.51,.59,6647410),t(.125*a,.59,.91,14081759),t(.18*a,.88,1,9147545);const s=e.finish();return s.material.metalness=.4,s.material.roughness=.38,s}function Rr(a){const e=new gs,t=[[.5,-.26],[.61,-.32],[.82,-.32],[.95,-.26],[1,-.17],[1,.17],[.95,.26],[.82,.32],[.61,.32],[.5,.26],[.5,-.26]].map(([o,i])=>new P(o*a,i*a));e.add(new ls(t,24).rotateZ(Math.PI/2),2105379,0,0,0);const s=(o,i,r,c,l,d)=>e.add(new X(a*o,a*o,a*i,20).rotateZ(Math.PI/2),d,r*a,c*a,l*a);s(.54,.55,0,0,0,12369849),s(.43,.56,0,0,0,6120550),s(.18,.68,0,0,0,10461855);for(let o=0;o<8;o++){const i=Math.PI*o/4;e.add(new X(.05*a,.05*a,.59*a,6).rotateZ(Math.PI/2),11053991,0,.32*a*Math.sin(i),.32*a*Math.cos(i))}const n=e.finish();return n.name="tyre",n.material.roughness=.66,n}class js extends F{legs;direction=new w;constructor(e){super(),this.name="landing-gear",this.legs=Bn(e).map(t=>{const s=Rr(t.radius),n=kr(t.radius);return n.position.set(-t.mountRight,t.mountUp,t.forward),this.add(n,s),{station:t,wheel:s,leg:n,folded:void 0}})}foldAtGround(e,t,s,n){const o=t.clone().add(s).applyQuaternion(e.quaternion).add(e.position),i={dx:0,dz:0},r=he(o.x,o.z,i),c=new w(-i.dx,1,-i.dz).normalize(),l=(o.y-r)*c.y-n;if(l>=-1e-7)return!1;c.applyQuaternion(e.quaternion.clone().invert());const d=s.length(),h=j.clamp(s.dot(c)-l,-d,d);return s.projectOnPlane(c),s.lengthSq()<1e-8&&s.set(0,0,-1).projectOnPlane(c),s.lengthSq()<1e-8&&s.set(1,0,0).projectOnPlane(c),s.setLength(Math.sqrt(Math.max(0,d*d-h*h))).addScaledVector(c,h),!0}update(e,t,s=!1){const n=Gn(e);this.visible=n>0,this.legs.forEach((o,i)=>{const{station:r,wheel:c,leg:l}=o;if(t||(o.folded=void 0),l.visible=c.visible=!s||!r.steerable,!this.visible||!l.visible)return;const d=jn(r,n,e.compression[i]);c.position.set(-d.right,-d.down,d.forward),c.rotation.set(e.wheelAngle[i],r.steerable?e.steering:0,0,"YXZ"),this.direction.subVectors(c.position,l.position),t&&(o.folded&&this.direction.copy(o.folded),this.foldAtGround(t,l.position,this.direction,r.radius)&&(o.folded??=new w).copy(this.direction),c.position.copy(l.position).add(this.direction)),l.scale.y=this.direction.length(),l.quaternion.setFromUnitVectors(Er,this.direction.normalize())})}}class Ir extends F{practice;structures=Ar();units=[];constructor(){super(),this.add(this.structures,mr())}update(e,t,s=!1,n=!1){if(e.freeFlight&&!this.practice&&(this.practice=new ur,this.add(this.practice)),this.practice?.update(e.vehicles),e.freeFlight||e.vehicles.forEach((r,c)=>{if("id"in r)return;this.units[c]||(this.units[c]=Sr(r.kind),this.add(this.units[c]));const l=this.units[c];l.position.set(r.x,r.y,r.z);const d=Math.atan2(Rs(r.z+1)-Rs(r.z-1),2),h=(he(r.x,r.z+2)-he(r.x,r.z-2))/4;l.rotation.set(-Math.atan(h),d,0,"YXZ"),l.scale.y=r.cleared===void 0?1:.47,l.material.color.setHex(r.cleared===void 0?16777215:4670013)}),!t)return;const o=t.getObjectByName("landing-gear"),i=o instanceof js?o:new js(t.userData.airframe);o||t.add(i),i.update(e,s?t:void 0,n)}}const Be=128;function Lr(a){const e=document.createElement("canvas");e.width=e.height=512;const t=e.getContext("2d",{alpha:!1}),s=a.getAttribute("position"),n=a.index,o=e.width/Be,i=Q;t.globalCompositeOperation="lighter";const r=(l,d,h)=>{const u=new Path2D,f=new P,p=new P,g=new P,y=(m,x)=>{const v=n.getX(m),b=s.getY(v)/i.y;x.set((s.getX(v)-l-b*i.x+Be/2)*o,(s.getZ(v)-d-b*i.z+Be/2)*o)};for(let m=0;m<n.count;m+=3){const x=n.getX(m);Math.abs(s.getX(x)-l)>48||Math.abs(s.getZ(x)-d)>48||(y(m,f),y(m+1,p),y(m+2,g),u.moveTo(f.x,f.y),(p.x-f.x)*(g.y-f.y)>(g.x-f.x)*(p.y-f.y)?(u.lineTo(p.x,p.y),u.lineTo(g.x,g.y)):(u.lineTo(g.x,g.y),u.lineTo(p.x,p.y)),u.closePath())}t.fillStyle=h,t.fill(u)};r(se.x,0,"#ff0000"),r(se.x,se.open[0]*se.pitch,"#00ff00"),r(je.x,je.z,"#0000ff");const c=new ci(e);return c.flipY=!1,c.anisotropy=2,c}const Pr=`
  uniform sampler2D structures;
  float ambientFalloff(vec2 delta,vec2 bounds) {
    vec2 v = max(vec2(0.),abs(delta)-bounds);
    return 1. - .41*exp(-1.18*length(v)) - .15*exp(-.23*length(v));
  }
  // The red, green and blue projections represent the closed bay, open
  // bay and control tower respectively. Only direct light is occluded.
  vec2 buildingLight(vec2 local, vec2 dx, vec2 dy) {
    bool tower = local.y < -530.;
    float i = round(local.y / ${se.pitch}.);
    vec2 centre = tower ? vec2(${je.x}.,${je.z}.) : vec2(${se.x}.,i*${se.pitch}.);
    vec2 d = local - centre;
    if ((!tower && abs(i)>3.) || max(abs(d.x),abs(d.y)) > 56.) return vec2(1.);
    vec3 shadow = textureGrad(structures,d/${Be}.+.5,dx/${Be}.,dy/${Be}.).rgb;
    float cover = shadow.b;
    float shade;
    if (tower) {
      shade = min(ambientFalloff(d,vec2(5.75)),ambientFalloff(d-vec2(13.04,3.4),vec2(7.3,12.)));
    } else {
      bool openBay = ${se.open.map(a=>"i=="+a+".").join(" || ")};
      cover = openBay ? shadow.g : shadow.r;
      if (openBay && abs(d.y)<14.9) {
        shade = ambientFalloff(vec2(d.x,abs(d.y)-26.45),vec2(26.,11.55));
      } else shade = ambientFalloff(d,vec2(26.,38.));
      if (openBay) shade *= 1. - .41*smoothstep(-23.,19.,d.x)*(1.-smoothstep(37.,39.,abs(d.y)))
                           * (1.-smoothstep(26.,28.,d.x));
    }
    return vec2(shade, 1.-.925*cover);
  }
`;class Ci extends sn{constructor(e){super(e),this.dracoLoader=null,this.ktx2Loader=null,this.meshoptDecoder=null,this.pluginCallbacks=[],this.register(function(t){return new Fr(t)}),this.register(function(t){return new Or(t)}),this.register(function(t){return new Wr(t)}),this.register(function(t){return new Yr(t)}),this.register(function(t){return new $r(t)}),this.register(function(t){return new Hr(t)}),this.register(function(t){return new Br(t)}),this.register(function(t){return new Gr(t)}),this.register(function(t){return new jr(t)}),this.register(function(t){return new Nr(t)}),this.register(function(t){return new Vr(t)}),this.register(function(t){return new Ur(t)}),this.register(function(t){return new Xr(t)}),this.register(function(t){return new Kr(t)}),this.register(function(t){return new Dr(t)}),this.register(function(t){return new qr(t)}),this.register(function(t){return new Zr(t)})}load(e,t,s,n){const o=this;let i;if(this.resourcePath!=="")i=this.resourcePath;else if(this.path!==""){const l=Qe.extractUrlBase(e);i=Qe.resolveURL(l,this.path)}else i=Qe.extractUrlBase(e);this.manager.itemStart(e);const r=function(l){n?n(l):console.error(l),o.manager.itemError(e),o.manager.itemEnd(e)},c=new li(this.manager);c.setPath(this.path),c.setResponseType("arraybuffer"),c.setRequestHeader(this.requestHeader),c.setWithCredentials(this.withCredentials),c.load(e,function(l){try{o.parse(l,i,function(d){t(d),o.manager.itemEnd(e)},r)}catch(d){r(d)}},s,r)}setDRACOLoader(e){return this.dracoLoader=e,this}setKTX2Loader(e){return this.ktx2Loader=e,this}setMeshoptDecoder(e){return this.meshoptDecoder=e,this}register(e){return this.pluginCallbacks.indexOf(e)===-1&&this.pluginCallbacks.push(e),this}unregister(e){return this.pluginCallbacks.indexOf(e)!==-1&&this.pluginCallbacks.splice(this.pluginCallbacks.indexOf(e),1),this}parse(e,t,s,n){let o;const i={},r={},c=new TextDecoder;if(typeof e=="string")o=JSON.parse(e);else if(e instanceof ArrayBuffer)if(c.decode(new Uint8Array(e,0,4))===Ni){try{i[S.KHR_BINARY_GLTF]=new Qr(e)}catch(h){n&&n(h);return}o=JSON.parse(i[S.KHR_BINARY_GLTF].content)}else o=JSON.parse(c.decode(e));else o=e;if(o.asset===void 0||o.asset.version[0]<2){n&&n(new Error("THREE.GLTFLoader: Unsupported asset. glTF versions >=2.0 are supported."));return}const l=new da(o,{path:t||this.resourcePath||"",crossOrigin:this.crossOrigin,requestHeader:this.requestHeader,manager:this.manager,ktx2Loader:this.ktx2Loader,meshoptDecoder:this.meshoptDecoder});l.fileLoader.setRequestHeader(this.requestHeader);for(let d=0;d<this.pluginCallbacks.length;d++){const h=this.pluginCallbacks[d](l);h.name||console.error("THREE.GLTFLoader: Invalid plugin found: missing name"),r[h.name]=h,i[h.name]=!0}if(o.extensionsUsed)for(let d=0;d<o.extensionsUsed.length;++d){const h=o.extensionsUsed[d],u=o.extensionsRequired||[];switch(h){case S.KHR_MATERIALS_UNLIT:i[h]=new Cr;break;case S.KHR_DRACO_MESH_COMPRESSION:i[h]=new Jr(o,this.dracoLoader);break;case S.KHR_TEXTURE_TRANSFORM:i[h]=new ea;break;case S.KHR_MESH_QUANTIZATION:i[h]=new ta;break;default:u.indexOf(h)>=0&&r[h]===void 0&&console.warn('THREE.GLTFLoader: Unknown extension "'+h+'".')}}l.setExtensions(i),l.setPlugins(r),l.parse(s,n)}parseAsync(e,t){const s=this;return new Promise(function(n,o){s.parse(e,t,n,o)})}}function zr(){let a={};return{get:function(e){return a[e]},add:function(e,t){a[e]=t},remove:function(e){delete a[e]},removeAll:function(){a={}}}}const S={KHR_BINARY_GLTF:"KHR_binary_glTF",KHR_DRACO_MESH_COMPRESSION:"KHR_draco_mesh_compression",KHR_LIGHTS_PUNCTUAL:"KHR_lights_punctual",KHR_MATERIALS_CLEARCOAT:"KHR_materials_clearcoat",KHR_MATERIALS_DISPERSION:"KHR_materials_dispersion",KHR_MATERIALS_IOR:"KHR_materials_ior",KHR_MATERIALS_SHEEN:"KHR_materials_sheen",KHR_MATERIALS_SPECULAR:"KHR_materials_specular",KHR_MATERIALS_TRANSMISSION:"KHR_materials_transmission",KHR_MATERIALS_IRIDESCENCE:"KHR_materials_iridescence",KHR_MATERIALS_ANISOTROPY:"KHR_materials_anisotropy",KHR_MATERIALS_UNLIT:"KHR_materials_unlit",KHR_MATERIALS_VOLUME:"KHR_materials_volume",KHR_TEXTURE_BASISU:"KHR_texture_basisu",KHR_TEXTURE_TRANSFORM:"KHR_texture_transform",KHR_MESH_QUANTIZATION:"KHR_mesh_quantization",KHR_MATERIALS_EMISSIVE_STRENGTH:"KHR_materials_emissive_strength",EXT_MATERIALS_BUMP:"EXT_materials_bump",EXT_TEXTURE_WEBP:"EXT_texture_webp",EXT_TEXTURE_AVIF:"EXT_texture_avif",EXT_MESHOPT_COMPRESSION:"EXT_meshopt_compression",EXT_MESH_GPU_INSTANCING:"EXT_mesh_gpu_instancing"};class Dr{constructor(e){this.parser=e,this.name=S.KHR_LIGHTS_PUNCTUAL,this.cache={refs:{},uses:{}}}_markDefs(){const e=this.parser,t=this.parser.json.nodes||[];for(let s=0,n=t.length;s<n;s++){const o=t[s];o.extensions&&o.extensions[this.name]&&o.extensions[this.name].light!==void 0&&e._addNodeRef(this.cache,o.extensions[this.name].light)}}_loadLight(e){const t=this.parser,s="light:"+e;let n=t.cache.get(s);if(n)return n;const o=t.json,c=((o.extensions&&o.extensions[this.name]||{}).lights||[])[e];let l;const d=new K(16777215);c.color!==void 0&&d.setRGB(c.color[0],c.color[1],c.color[2],ue);const h=c.range!==void 0?c.range:0;switch(c.type){case"directional":l=new hi(d),l.target.position.set(0,0,-1),l.add(l.target);break;case"point":l=new on(d),l.distance=h;break;case"spot":l=new nn(d),l.distance=h,c.spot=c.spot||{},c.spot.innerConeAngle=c.spot.innerConeAngle!==void 0?c.spot.innerConeAngle:0,c.spot.outerConeAngle=c.spot.outerConeAngle!==void 0?c.spot.outerConeAngle:Math.PI/4,l.angle=c.spot.outerConeAngle,l.penumbra=1-c.spot.innerConeAngle/c.spot.outerConeAngle,l.target.position.set(0,0,-1),l.add(l.target);break;default:throw new Error("THREE.GLTFLoader: Unexpected light type: "+c.type)}return l.position.set(0,0,0),ae(l,c),c.intensity!==void 0&&(l.intensity=c.intensity),l.name=t.createUniqueName(c.name||"light_"+e),n=Promise.resolve(l),t.cache.add(s,n),n}getDependency(e,t){if(e==="light")return this._loadLight(t)}createNodeAttachment(e){const t=this,s=this.parser,o=s.json.nodes[e],r=(o.extensions&&o.extensions[this.name]||{}).light;return r===void 0?null:this._loadLight(r).then(function(c){return s._getNodeRef(t.cache,r,c)})}}class Cr{constructor(){this.name=S.KHR_MATERIALS_UNLIT}getMaterialType(){return Me}extendParams(e,t,s){const n=[];e.color=new K(1,1,1),e.opacity=1;const o=t.pbrMetallicRoughness;if(o){if(Array.isArray(o.baseColorFactor)){const i=o.baseColorFactor;e.color.setRGB(i[0],i[1],i[2],ue),e.opacity=i[3]}o.baseColorTexture!==void 0&&n.push(s.assignTexture(e,"map",o.baseColorTexture,ke))}return Promise.all(n)}}class Nr{constructor(e){this.parser=e,this.name=S.KHR_MATERIALS_EMISSIVE_STRENGTH}extendMaterialParams(e,t){const n=this.parser.json.materials[e];if(!n.extensions||!n.extensions[this.name])return Promise.resolve();const o=n.extensions[this.name].emissiveStrength;return o!==void 0&&(t.emissiveIntensity=o),Promise.resolve()}}class Fr{constructor(e){this.parser=e,this.name=S.KHR_MATERIALS_CLEARCOAT}getMaterialType(e){const s=this.parser.json.materials[e];return!s.extensions||!s.extensions[this.name]?null:le}extendMaterialParams(e,t){const s=this.parser,n=s.json.materials[e];if(!n.extensions||!n.extensions[this.name])return Promise.resolve();const o=[],i=n.extensions[this.name];if(i.clearcoatFactor!==void 0&&(t.clearcoat=i.clearcoatFactor),i.clearcoatTexture!==void 0&&o.push(s.assignTexture(t,"clearcoatMap",i.clearcoatTexture)),i.clearcoatRoughnessFactor!==void 0&&(t.clearcoatRoughness=i.clearcoatRoughnessFactor),i.clearcoatRoughnessTexture!==void 0&&o.push(s.assignTexture(t,"clearcoatRoughnessMap",i.clearcoatRoughnessTexture)),i.clearcoatNormalTexture!==void 0&&(o.push(s.assignTexture(t,"clearcoatNormalMap",i.clearcoatNormalTexture)),i.clearcoatNormalTexture.scale!==void 0)){const r=i.clearcoatNormalTexture.scale;t.clearcoatNormalScale=new P(r,r)}return Promise.all(o)}}class Or{constructor(e){this.parser=e,this.name=S.KHR_MATERIALS_DISPERSION}getMaterialType(e){const s=this.parser.json.materials[e];return!s.extensions||!s.extensions[this.name]?null:le}extendMaterialParams(e,t){const n=this.parser.json.materials[e];if(!n.extensions||!n.extensions[this.name])return Promise.resolve();const o=n.extensions[this.name];return t.dispersion=o.dispersion!==void 0?o.dispersion:0,Promise.resolve()}}class Ur{constructor(e){this.parser=e,this.name=S.KHR_MATERIALS_IRIDESCENCE}getMaterialType(e){const s=this.parser.json.materials[e];return!s.extensions||!s.extensions[this.name]?null:le}extendMaterialParams(e,t){const s=this.parser,n=s.json.materials[e];if(!n.extensions||!n.extensions[this.name])return Promise.resolve();const o=[],i=n.extensions[this.name];return i.iridescenceFactor!==void 0&&(t.iridescence=i.iridescenceFactor),i.iridescenceTexture!==void 0&&o.push(s.assignTexture(t,"iridescenceMap",i.iridescenceTexture)),i.iridescenceIor!==void 0&&(t.iridescenceIOR=i.iridescenceIor),t.iridescenceThicknessRange===void 0&&(t.iridescenceThicknessRange=[100,400]),i.iridescenceThicknessMinimum!==void 0&&(t.iridescenceThicknessRange[0]=i.iridescenceThicknessMinimum),i.iridescenceThicknessMaximum!==void 0&&(t.iridescenceThicknessRange[1]=i.iridescenceThicknessMaximum),i.iridescenceThicknessTexture!==void 0&&o.push(s.assignTexture(t,"iridescenceThicknessMap",i.iridescenceThicknessTexture)),Promise.all(o)}}class Hr{constructor(e){this.parser=e,this.name=S.KHR_MATERIALS_SHEEN}getMaterialType(e){const s=this.parser.json.materials[e];return!s.extensions||!s.extensions[this.name]?null:le}extendMaterialParams(e,t){const s=this.parser,n=s.json.materials[e];if(!n.extensions||!n.extensions[this.name])return Promise.resolve();const o=[];t.sheenColor=new K(0,0,0),t.sheenRoughness=0,t.sheen=1;const i=n.extensions[this.name];if(i.sheenColorFactor!==void 0){const r=i.sheenColorFactor;t.sheenColor.setRGB(r[0],r[1],r[2],ue)}return i.sheenRoughnessFactor!==void 0&&(t.sheenRoughness=i.sheenRoughnessFactor),i.sheenColorTexture!==void 0&&o.push(s.assignTexture(t,"sheenColorMap",i.sheenColorTexture,ke)),i.sheenRoughnessTexture!==void 0&&o.push(s.assignTexture(t,"sheenRoughnessMap",i.sheenRoughnessTexture)),Promise.all(o)}}class Br{constructor(e){this.parser=e,this.name=S.KHR_MATERIALS_TRANSMISSION}getMaterialType(e){const s=this.parser.json.materials[e];return!s.extensions||!s.extensions[this.name]?null:le}extendMaterialParams(e,t){const s=this.parser,n=s.json.materials[e];if(!n.extensions||!n.extensions[this.name])return Promise.resolve();const o=[],i=n.extensions[this.name];return i.transmissionFactor!==void 0&&(t.transmission=i.transmissionFactor),i.transmissionTexture!==void 0&&o.push(s.assignTexture(t,"transmissionMap",i.transmissionTexture)),Promise.all(o)}}class Gr{constructor(e){this.parser=e,this.name=S.KHR_MATERIALS_VOLUME}getMaterialType(e){const s=this.parser.json.materials[e];return!s.extensions||!s.extensions[this.name]?null:le}extendMaterialParams(e,t){const s=this.parser,n=s.json.materials[e];if(!n.extensions||!n.extensions[this.name])return Promise.resolve();const o=[],i=n.extensions[this.name];t.thickness=i.thicknessFactor!==void 0?i.thicknessFactor:0,i.thicknessTexture!==void 0&&o.push(s.assignTexture(t,"thicknessMap",i.thicknessTexture)),t.attenuationDistance=i.attenuationDistance||1/0;const r=i.attenuationColor||[1,1,1];return t.attenuationColor=new K().setRGB(r[0],r[1],r[2],ue),Promise.all(o)}}class jr{constructor(e){this.parser=e,this.name=S.KHR_MATERIALS_IOR}getMaterialType(e){const s=this.parser.json.materials[e];return!s.extensions||!s.extensions[this.name]?null:le}extendMaterialParams(e,t){const n=this.parser.json.materials[e];if(!n.extensions||!n.extensions[this.name])return Promise.resolve();const o=n.extensions[this.name];return t.ior=o.ior!==void 0?o.ior:1.5,Promise.resolve()}}class Vr{constructor(e){this.parser=e,this.name=S.KHR_MATERIALS_SPECULAR}getMaterialType(e){const s=this.parser.json.materials[e];return!s.extensions||!s.extensions[this.name]?null:le}extendMaterialParams(e,t){const s=this.parser,n=s.json.materials[e];if(!n.extensions||!n.extensions[this.name])return Promise.resolve();const o=[],i=n.extensions[this.name];t.specularIntensity=i.specularFactor!==void 0?i.specularFactor:1,i.specularTexture!==void 0&&o.push(s.assignTexture(t,"specularIntensityMap",i.specularTexture));const r=i.specularColorFactor||[1,1,1];return t.specularColor=new K().setRGB(r[0],r[1],r[2],ue),i.specularColorTexture!==void 0&&o.push(s.assignTexture(t,"specularColorMap",i.specularColorTexture,ke)),Promise.all(o)}}class Kr{constructor(e){this.parser=e,this.name=S.EXT_MATERIALS_BUMP}getMaterialType(e){const s=this.parser.json.materials[e];return!s.extensions||!s.extensions[this.name]?null:le}extendMaterialParams(e,t){const s=this.parser,n=s.json.materials[e];if(!n.extensions||!n.extensions[this.name])return Promise.resolve();const o=[],i=n.extensions[this.name];return t.bumpScale=i.bumpFactor!==void 0?i.bumpFactor:1,i.bumpTexture!==void 0&&o.push(s.assignTexture(t,"bumpMap",i.bumpTexture)),Promise.all(o)}}class Xr{constructor(e){this.parser=e,this.name=S.KHR_MATERIALS_ANISOTROPY}getMaterialType(e){const s=this.parser.json.materials[e];return!s.extensions||!s.extensions[this.name]?null:le}extendMaterialParams(e,t){const s=this.parser,n=s.json.materials[e];if(!n.extensions||!n.extensions[this.name])return Promise.resolve();const o=[],i=n.extensions[this.name];return i.anisotropyStrength!==void 0&&(t.anisotropy=i.anisotropyStrength),i.anisotropyRotation!==void 0&&(t.anisotropyRotation=i.anisotropyRotation),i.anisotropyTexture!==void 0&&o.push(s.assignTexture(t,"anisotropyMap",i.anisotropyTexture)),Promise.all(o)}}class Wr{constructor(e){this.parser=e,this.name=S.KHR_TEXTURE_BASISU}loadTexture(e){const t=this.parser,s=t.json,n=s.textures[e];if(!n.extensions||!n.extensions[this.name])return null;const o=n.extensions[this.name],i=t.options.ktx2Loader;if(!i){if(s.extensionsRequired&&s.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setKTX2Loader must be called before loading KTX2 textures");return null}return t.loadTextureImage(e,o.source,i)}}class Yr{constructor(e){this.parser=e,this.name=S.EXT_TEXTURE_WEBP}loadTexture(e){const t=this.name,s=this.parser,n=s.json,o=n.textures[e];if(!o.extensions||!o.extensions[t])return null;const i=o.extensions[t],r=n.images[i.source];let c=s.textureLoader;if(r.uri){const l=s.options.manager.getHandler(r.uri);l!==null&&(c=l)}return s.loadTextureImage(e,i.source,c)}}class $r{constructor(e){this.parser=e,this.name=S.EXT_TEXTURE_AVIF}loadTexture(e){const t=this.name,s=this.parser,n=s.json,o=n.textures[e];if(!o.extensions||!o.extensions[t])return null;const i=o.extensions[t],r=n.images[i.source];let c=s.textureLoader;if(r.uri){const l=s.options.manager.getHandler(r.uri);l!==null&&(c=l)}return s.loadTextureImage(e,i.source,c)}}class qr{constructor(e){this.name=S.EXT_MESHOPT_COMPRESSION,this.parser=e}loadBufferView(e){const t=this.parser.json,s=t.bufferViews[e];if(s.extensions&&s.extensions[this.name]){const n=s.extensions[this.name],o=this.parser.getDependency("buffer",n.buffer),i=this.parser.options.meshoptDecoder;if(!i||!i.supported){if(t.extensionsRequired&&t.extensionsRequired.indexOf(this.name)>=0)throw new Error("THREE.GLTFLoader: setMeshoptDecoder must be called before loading compressed files");return null}return o.then(function(r){const c=n.byteOffset||0,l=n.byteLength||0,d=n.count,h=n.byteStride,u=new Uint8Array(r,c,l);return i.decodeGltfBufferAsync?i.decodeGltfBufferAsync(d,h,u,n.mode,n.filter).then(function(f){return f.buffer}):i.ready.then(function(){const f=new ArrayBuffer(d*h);return i.decodeGltfBuffer(new Uint8Array(f),d,h,u,n.mode,n.filter),f})})}else return null}}class Zr{constructor(e){this.name=S.EXT_MESH_GPU_INSTANCING,this.parser=e}createNodeMesh(e){const t=this.parser.json,s=t.nodes[e];if(!s.extensions||!s.extensions[this.name]||s.mesh===void 0)return null;const n=t.meshes[s.mesh];for(const l of n.primitives)if(l.mode!==Z.TRIANGLES&&l.mode!==Z.TRIANGLE_STRIP&&l.mode!==Z.TRIANGLE_FAN&&l.mode!==void 0)return null;const i=s.extensions[this.name].attributes,r=[],c={};for(const l in i)r.push(this.parser.getDependency("accessor",i[l]).then(d=>(c[l]=d,c[l])));return r.length<1?null:(r.push(this.parser.createNodeMesh(e)),Promise.all(r).then(l=>{const d=l.pop(),h=d.isGroup?d.children:[d],u=l[0].count,f=[];for(const p of h){const g=new H,y=new w,m=new ie,x=new w(1,1,1),v=new cs(p.geometry,p.material,u);for(let b=0;b<u;b++)c.TRANSLATION&&y.fromBufferAttribute(c.TRANSLATION,b),c.ROTATION&&m.fromBufferAttribute(c.ROTATION,b),c.SCALE&&x.fromBufferAttribute(c.SCALE,b),v.setMatrixAt(b,g.compose(y,m,x));for(const b in c)if(b==="_COLOR_0"){const _=c[b];v.instanceColor=new ti(_.array,_.itemSize,_.normalized)}else b!=="TRANSLATION"&&b!=="ROTATION"&&b!=="SCALE"&&p.geometry.setAttribute(b,c[b]);as.prototype.copy.call(v,p),this.parser.assignFinalMaterial(v),f.push(v)}return d.isGroup?(d.clear(),d.add(...f),d):f[0]}))}}const Ni="glTF",qe=12,Vs={JSON:1313821514,BIN:5130562};class Qr{constructor(e){this.name=S.KHR_BINARY_GLTF,this.content=null,this.body=null;const t=new DataView(e,0,qe),s=new TextDecoder;if(this.header={magic:s.decode(new Uint8Array(e.slice(0,4))),version:t.getUint32(4,!0),length:t.getUint32(8,!0)},this.header.magic!==Ni)throw new Error("THREE.GLTFLoader: Unsupported glTF-Binary header.");if(this.header.version<2)throw new Error("THREE.GLTFLoader: Legacy binary file detected.");const n=this.header.length-qe,o=new DataView(e,qe);let i=0;for(;i<n;){const r=o.getUint32(i,!0);i+=4;const c=o.getUint32(i,!0);if(i+=4,c===Vs.JSON){const l=new Uint8Array(e,qe+i,r);this.content=s.decode(l)}else if(c===Vs.BIN){const l=qe+i;this.body=e.slice(l,l+r)}i+=r}if(this.content===null)throw new Error("THREE.GLTFLoader: JSON content not found.")}}class Jr{constructor(e,t){if(!t)throw new Error("THREE.GLTFLoader: No DRACOLoader instance provided.");this.name=S.KHR_DRACO_MESH_COMPRESSION,this.json=e,this.dracoLoader=t,this.dracoLoader.preload()}decodePrimitive(e,t){const s=this.json,n=this.dracoLoader,o=e.extensions[this.name].bufferView,i=e.extensions[this.name].attributes,r={},c={},l={};for(const d in i){const h=es[d]||d.toLowerCase();r[h]=i[d]}for(const d in e.attributes){const h=es[d]||d.toLowerCase();if(i[d]!==void 0){const u=s.accessors[e.attributes[d]],f=Ge[u.componentType];l[h]=f.name,c[h]=u.normalized===!0}}return t.getDependency("bufferView",o).then(function(d){return new Promise(function(h,u){n.decodeDracoFile(d,function(f){for(const p in f.attributes){const g=f.attributes[p],y=c[p];y!==void 0&&(g.normalized=y)}h(f)},r,l,ue,u)})})}}class ea{constructor(){this.name=S.KHR_TEXTURE_TRANSFORM}extendTexture(e,t){return(t.texCoord===void 0||t.texCoord===e.channel)&&t.offset===void 0&&t.rotation===void 0&&t.scale===void 0||(e=e.clone(),t.texCoord!==void 0&&(e.channel=t.texCoord),t.offset!==void 0&&e.offset.fromArray(t.offset),t.rotation!==void 0&&(e.rotation=t.rotation),t.scale!==void 0&&e.repeat.fromArray(t.scale),e.needsUpdate=!0),e}}class ta{constructor(){this.name=S.KHR_MESH_QUANTIZATION}}class Fi extends Mn{constructor(e,t,s,n){super(e,t,s,n)}copySampleValue_(e){const t=this.resultBuffer,s=this.sampleValues,n=this.valueSize,o=e*n*3+n;for(let i=0;i!==n;i++)t[i]=s[o+i];return t}interpolate_(e,t,s,n){const o=this.resultBuffer,i=this.sampleValues,r=this.valueSize,c=r*2,l=r*3,d=n-t,h=(s-t)/d,u=h*h,f=u*h,p=e*l,g=p-l,y=-2*f+3*u,m=f-u,x=1-y,v=m-u+h;for(let b=0;b!==r;b++){const _=i[g+b+r],A=i[g+b+c]*d,M=i[p+b+r],R=i[p+b]*d;o[b]=x*_+v*A+y*M+m*R}return o}}const sa=new ie;class ia extends Fi{interpolate_(e,t,s,n){const o=super.interpolate_(e,t,s,n);return sa.fromArray(o).normalize().toArray(o),o}}const Z={POINTS:0,LINES:1,LINE_LOOP:2,LINE_STRIP:3,TRIANGLES:4,TRIANGLE_STRIP:5,TRIANGLE_FAN:6},Ge={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},Ks={9728:di,9729:ce,9984:hn,9985:ln,9986:cn,9987:Ve},Xs={33071:un,33648:dn,10497:Ee},Nt={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16},es={POSITION:"position",NORMAL:"normal",TANGENT:"tangent",TEXCOORD_0:"uv",TEXCOORD_1:"uv1",TEXCOORD_2:"uv2",TEXCOORD_3:"uv3",COLOR_0:"color",WEIGHTS_0:"skinWeight",JOINTS_0:"skinIndex"},pe={scale:"scale",translation:"position",rotation:"quaternion",weights:"morphTargetInfluences"},na={CUBICSPLINE:void 0,LINEAR:fi,STEP:wn},Ft={OPAQUE:"OPAQUE",MASK:"MASK",BLEND:"BLEND"};function oa(a){return a.DefaultMaterial===void 0&&(a.DefaultMaterial=new C({color:16777215,emissive:0,metalness:1,roughness:1,transparent:!1,depthTest:!0,side:oi})),a.DefaultMaterial}function we(a,e,t){for(const s in t.extensions)a[s]===void 0&&(e.userData.gltfExtensions=e.userData.gltfExtensions||{},e.userData.gltfExtensions[s]=t.extensions[s])}function ae(a,e){e.extras!==void 0&&(typeof e.extras=="object"?Object.assign(a.userData,e.extras):console.warn("THREE.GLTFLoader: Ignoring primitive type .extras, "+e.extras))}function ra(a,e,t){let s=!1,n=!1,o=!1;for(let l=0,d=e.length;l<d;l++){const h=e[l];if(h.POSITION!==void 0&&(s=!0),h.NORMAL!==void 0&&(n=!0),h.COLOR_0!==void 0&&(o=!0),s&&n&&o)break}if(!s&&!n&&!o)return Promise.resolve(a);const i=[],r=[],c=[];for(let l=0,d=e.length;l<d;l++){const h=e[l];if(s){const u=h.POSITION!==void 0?t.getDependency("accessor",h.POSITION):a.attributes.position;i.push(u)}if(n){const u=h.NORMAL!==void 0?t.getDependency("accessor",h.NORMAL):a.attributes.normal;r.push(u)}if(o){const u=h.COLOR_0!==void 0?t.getDependency("accessor",h.COLOR_0):a.attributes.color;c.push(u)}}return Promise.all([Promise.all(i),Promise.all(r),Promise.all(c)]).then(function(l){const d=l[0],h=l[1],u=l[2];return s&&(a.morphAttributes.position=d),n&&(a.morphAttributes.normal=h),o&&(a.morphAttributes.color=u),a.morphTargetsRelative=!0,a})}function aa(a,e){if(a.updateMorphTargets(),e.weights!==void 0)for(let t=0,s=e.weights.length;t<s;t++)a.morphTargetInfluences[t]=e.weights[t];if(e.extras&&Array.isArray(e.extras.targetNames)){const t=e.extras.targetNames;if(a.morphTargetInfluences.length===t.length){a.morphTargetDictionary={};for(let s=0,n=t.length;s<n;s++)a.morphTargetDictionary[t[s]]=s}else console.warn("THREE.GLTFLoader: Invalid extras.targetNames length. Ignoring names.")}}function ca(a){let e;const t=a.extensions&&a.extensions[S.KHR_DRACO_MESH_COMPRESSION];if(t?e="draco:"+t.bufferView+":"+t.indices+":"+Ot(t.attributes):e=a.indices+":"+Ot(a.attributes)+":"+a.mode,a.targets!==void 0)for(let s=0,n=a.targets.length;s<n;s++)e+=":"+Ot(a.targets[s]);return e}function Ot(a){let e="";const t=Object.keys(a).sort();for(let s=0,n=t.length;s<n;s++)e+=t[s]+":"+a[t[s]]+";";return e}function ts(a){switch(a){case Int8Array:return 1/127;case Uint8Array:return 1/255;case Int16Array:return 1/32767;case Uint16Array:return 1/65535;default:throw new Error("THREE.GLTFLoader: Unsupported normalized accessor component type.")}}function la(a){return a.search(/\.jpe?g($|\?)/i)>0||a.search(/^data\:image\/jpeg/)===0?"image/jpeg":a.search(/\.webp($|\?)/i)>0||a.search(/^data\:image\/webp/)===0?"image/webp":a.search(/\.ktx2($|\?)/i)>0||a.search(/^data\:image\/ktx2/)===0?"image/ktx2":"image/png"}const ha=new H;class da{constructor(e={},t={}){this.json=e,this.extensions={},this.plugins={},this.options=t,this.cache=new zr,this.associations=new Map,this.primitiveCache={},this.nodeCache={},this.meshCache={refs:{},uses:{}},this.cameraCache={refs:{},uses:{}},this.lightCache={refs:{},uses:{}},this.sourceCache={},this.textureCache={},this.nodeNamesUsed={};let s=!1,n=-1,o=!1,i=-1;if(typeof navigator<"u"){const r=navigator.userAgent;s=/^((?!chrome|android).)*safari/i.test(r)===!0;const c=r.match(/Version\/(\d+)/);n=s&&c?parseInt(c[1],10):-1,o=r.indexOf("Firefox")>-1,i=o?r.match(/Firefox\/([0-9]+)\./)[1]:-1}typeof createImageBitmap>"u"||s&&n<17||o&&i<98?this.textureLoader=new ai(this.options.manager):this.textureLoader=new rn(this.options.manager),this.textureLoader.setCrossOrigin(this.options.crossOrigin),this.textureLoader.setRequestHeader(this.options.requestHeader),this.fileLoader=new li(this.options.manager),this.fileLoader.setResponseType("arraybuffer"),this.options.crossOrigin==="use-credentials"&&this.fileLoader.setWithCredentials(!0)}setExtensions(e){this.extensions=e}setPlugins(e){this.plugins=e}parse(e,t){const s=this,n=this.json,o=this.extensions;this.cache.removeAll(),this.nodeCache={},this._invokeAll(function(i){return i._markDefs&&i._markDefs()}),Promise.all(this._invokeAll(function(i){return i.beforeRoot&&i.beforeRoot()})).then(function(){return Promise.all([s.getDependencies("scene"),s.getDependencies("animation"),s.getDependencies("camera")])}).then(function(i){const r={scene:i[0][n.scene||0],scenes:i[0],animations:i[1],cameras:i[2],asset:n.asset,parser:s,userData:{}};return we(o,r,n),ae(r,n),Promise.all(s._invokeAll(function(c){return c.afterRoot&&c.afterRoot(r)})).then(function(){for(const c of r.scenes)c.updateMatrixWorld();e(r)})}).catch(t)}_markDefs(){const e=this.json.nodes||[],t=this.json.skins||[],s=this.json.meshes||[];for(let n=0,o=t.length;n<o;n++){const i=t[n].joints;for(let r=0,c=i.length;r<c;r++)e[i[r]].isBone=!0}for(let n=0,o=e.length;n<o;n++){const i=e[n];i.mesh!==void 0&&(this._addNodeRef(this.meshCache,i.mesh),i.skin!==void 0&&(s[i.mesh].isSkinnedMesh=!0)),i.camera!==void 0&&this._addNodeRef(this.cameraCache,i.camera)}}_addNodeRef(e,t){t!==void 0&&(e.refs[t]===void 0&&(e.refs[t]=e.uses[t]=0),e.refs[t]++)}_getNodeRef(e,t,s){if(e.refs[t]<=1)return s;const n=s.clone(),o=(i,r)=>{const c=this.associations.get(i);c!=null&&this.associations.set(r,c);for(const[l,d]of i.children.entries())o(d,r.children[l])};return o(s,n),n.name+="_instance_"+e.uses[t]++,n}_invokeOne(e){const t=Object.values(this.plugins);t.push(this);for(let s=0;s<t.length;s++){const n=e(t[s]);if(n)return n}return null}_invokeAll(e){const t=Object.values(this.plugins);t.unshift(this);const s=[];for(let n=0;n<t.length;n++){const o=e(t[n]);o&&s.push(o)}return s}getDependency(e,t){const s=e+":"+t;let n=this.cache.get(s);if(!n){switch(e){case"scene":n=this.loadScene(t);break;case"node":n=this._invokeOne(function(o){return o.loadNode&&o.loadNode(t)});break;case"mesh":n=this._invokeOne(function(o){return o.loadMesh&&o.loadMesh(t)});break;case"accessor":n=this.loadAccessor(t);break;case"bufferView":n=this._invokeOne(function(o){return o.loadBufferView&&o.loadBufferView(t)});break;case"buffer":n=this.loadBuffer(t);break;case"material":n=this._invokeOne(function(o){return o.loadMaterial&&o.loadMaterial(t)});break;case"texture":n=this._invokeOne(function(o){return o.loadTexture&&o.loadTexture(t)});break;case"skin":n=this.loadSkin(t);break;case"animation":n=this._invokeOne(function(o){return o.loadAnimation&&o.loadAnimation(t)});break;case"camera":n=this.loadCamera(t);break;default:if(n=this._invokeOne(function(o){return o!=this&&o.getDependency&&o.getDependency(e,t)}),!n)throw new Error("Unknown type: "+e);break}this.cache.add(s,n)}return n}getDependencies(e){let t=this.cache.get(e);if(!t){const s=this,n=this.json[e+(e==="mesh"?"es":"s")]||[];t=Promise.all(n.map(function(o,i){return s.getDependency(e,i)})),this.cache.add(e,t)}return t}loadBuffer(e){const t=this.json.buffers[e],s=this.fileLoader;if(t.type&&t.type!=="arraybuffer")throw new Error("THREE.GLTFLoader: "+t.type+" buffer type is not supported.");if(t.uri===void 0&&e===0)return Promise.resolve(this.extensions[S.KHR_BINARY_GLTF].body);const n=this.options;return new Promise(function(o,i){s.load(Qe.resolveURL(t.uri,n.path),o,void 0,function(){i(new Error('THREE.GLTFLoader: Failed to load buffer "'+t.uri+'".'))})})}loadBufferView(e){const t=this.json.bufferViews[e];return this.getDependency("buffer",t.buffer).then(function(s){const n=t.byteLength||0,o=t.byteOffset||0;return s.slice(o,o+n)})}loadAccessor(e){const t=this,s=this.json,n=this.json.accessors[e];if(n.bufferView===void 0&&n.sparse===void 0){const i=Nt[n.type],r=Ge[n.componentType],c=n.normalized===!0,l=new r(n.count*i);return Promise.resolve(new V(l,i,c))}const o=[];return n.bufferView!==void 0?o.push(this.getDependency("bufferView",n.bufferView)):o.push(null),n.sparse!==void 0&&(o.push(this.getDependency("bufferView",n.sparse.indices.bufferView)),o.push(this.getDependency("bufferView",n.sparse.values.bufferView))),Promise.all(o).then(function(i){const r=i[0],c=Nt[n.type],l=Ge[n.componentType],d=l.BYTES_PER_ELEMENT,h=d*c,u=n.byteOffset||0,f=n.bufferView!==void 0?s.bufferViews[n.bufferView].byteStride:void 0,p=n.normalized===!0;let g,y;if(f&&f!==h){const m=Math.floor(u/f),x="InterleavedBuffer:"+n.bufferView+":"+n.componentType+":"+m+":"+n.count;let v=t.cache.get(x);v||(g=new l(r,m*f,n.count*f/d),v=new an(g,f/d),t.cache.add(x,v)),y=new bn(v,c,u%f/d,p)}else r===null?g=new l(n.count*c):g=new l(r,u,n.count*c),y=new V(g,c,p);if(n.sparse!==void 0){const m=Nt.SCALAR,x=Ge[n.sparse.indices.componentType],v=n.sparse.indices.byteOffset||0,b=n.sparse.values.byteOffset||0,_=new x(i[1],v,n.sparse.count*m),A=new l(i[2],b,n.sparse.count*c);r!==null&&(y=new V(y.array.slice(),y.itemSize,y.normalized)),y.normalized=!1;for(let M=0,R=_.length;M<R;M++){const E=_[M];if(y.setX(E,A[M*c]),c>=2&&y.setY(E,A[M*c+1]),c>=3&&y.setZ(E,A[M*c+2]),c>=4&&y.setW(E,A[M*c+3]),c>=5)throw new Error("THREE.GLTFLoader: Unsupported itemSize in sparse BufferAttribute.")}y.normalized=p}return y})}loadTexture(e){const t=this.json,s=this.options,o=t.textures[e].source,i=t.images[o];let r=this.textureLoader;if(i.uri){const c=s.manager.getHandler(i.uri);c!==null&&(r=c)}return this.loadTextureImage(e,o,r)}loadTextureImage(e,t,s){const n=this,o=this.json,i=o.textures[e],r=o.images[t],c=(r.uri||r.bufferView)+":"+i.sampler;if(this.textureCache[c])return this.textureCache[c];const l=this.loadImageSource(t,s).then(function(d){d.flipY=!1,d.name=i.name||r.name||"",d.name===""&&typeof r.uri=="string"&&r.uri.startsWith("data:image/")===!1&&(d.name=r.uri);const u=(o.samplers||{})[i.sampler]||{};return d.magFilter=Ks[u.magFilter]||ce,d.minFilter=Ks[u.minFilter]||Ve,d.wrapS=Xs[u.wrapS]||Ee,d.wrapT=Xs[u.wrapT]||Ee,d.generateMipmaps=!d.isCompressedTexture&&d.minFilter!==di&&d.minFilter!==ce,n.associations.set(d,{textures:e}),d}).catch(function(){return null});return this.textureCache[c]=l,l}loadImageSource(e,t){const s=this,n=this.json,o=this.options;if(this.sourceCache[e]!==void 0)return this.sourceCache[e].then(h=>h.clone());const i=n.images[e],r=self.URL||self.webkitURL;let c=i.uri||"",l=!1;if(i.bufferView!==void 0)c=s.getDependency("bufferView",i.bufferView).then(function(h){l=!0;const u=new Blob([h],{type:i.mimeType});return c=r.createObjectURL(u),c});else if(i.uri===void 0)throw new Error("THREE.GLTFLoader: Image "+e+" is missing URI and bufferView");const d=Promise.resolve(c).then(function(h){return new Promise(function(u,f){let p=u;t.isImageBitmapLoader===!0&&(p=function(g){const y=new Zt(g);y.needsUpdate=!0,u(y)}),t.load(Qe.resolveURL(h,o.path),p,void 0,f)})}).then(function(h){return l===!0&&r.revokeObjectURL(c),ae(h,i),h.userData.mimeType=i.mimeType||la(i.uri),h}).catch(function(h){throw console.error("THREE.GLTFLoader: Couldn't load texture",c),h});return this.sourceCache[e]=d,d}assignTexture(e,t,s,n){const o=this;return this.getDependency("texture",s.index).then(function(i){if(!i)return null;if(s.texCoord!==void 0&&s.texCoord>0&&(i=i.clone(),i.channel=s.texCoord),o.extensions[S.KHR_TEXTURE_TRANSFORM]){const r=s.extensions!==void 0?s.extensions[S.KHR_TEXTURE_TRANSFORM]:void 0;if(r){const c=o.associations.get(i);i=o.extensions[S.KHR_TEXTURE_TRANSFORM].extendTexture(i,r),o.associations.set(i,c)}}return n!==void 0&&(i.colorSpace=n),e[t]=i,i})}assignFinalMaterial(e){const t=e.geometry;let s=e.material;const n=t.attributes.tangent===void 0,o=t.attributes.color!==void 0,i=t.attributes.normal===void 0;if(e.isPoints){const r="PointsMaterial:"+s.uuid;let c=this.cache.get(r);c||(c=new ei,Lt.prototype.copy.call(c,s),c.color.copy(s.color),c.map=s.map,c.sizeAttenuation=!1,this.cache.add(r,c)),s=c}else if(e.isLine){const r="LineBasicMaterial:"+s.uuid;let c=this.cache.get(r);c||(c=new os,Lt.prototype.copy.call(c,s),c.color.copy(s.color),c.map=s.map,this.cache.add(r,c)),s=c}if(n||o||i){let r="ClonedMaterial:"+s.uuid+":";n&&(r+="derivative-tangents:"),o&&(r+="vertex-colors:"),i&&(r+="flat-shading:");let c=this.cache.get(r);c||(c=s.clone(),o&&(c.vertexColors=!0),i&&(c.flatShading=!0),n&&(c.normalScale&&(c.normalScale.y*=-1),c.clearcoatNormalScale&&(c.clearcoatNormalScale.y*=-1)),this.cache.add(r,c),this.associations.set(c,this.associations.get(s))),s=c}e.material=s}getMaterialType(){return C}loadMaterial(e){const t=this,s=this.json,n=this.extensions,o=s.materials[e];let i;const r={},c=o.extensions||{},l=[];if(c[S.KHR_MATERIALS_UNLIT]){const h=n[S.KHR_MATERIALS_UNLIT];i=h.getMaterialType(),l.push(h.extendParams(r,o,t))}else{const h=o.pbrMetallicRoughness||{};if(r.color=new K(1,1,1),r.opacity=1,Array.isArray(h.baseColorFactor)){const u=h.baseColorFactor;r.color.setRGB(u[0],u[1],u[2],ue),r.opacity=u[3]}h.baseColorTexture!==void 0&&l.push(t.assignTexture(r,"map",h.baseColorTexture,ke)),r.metalness=h.metallicFactor!==void 0?h.metallicFactor:1,r.roughness=h.roughnessFactor!==void 0?h.roughnessFactor:1,h.metallicRoughnessTexture!==void 0&&(l.push(t.assignTexture(r,"metalnessMap",h.metallicRoughnessTexture)),l.push(t.assignTexture(r,"roughnessMap",h.metallicRoughnessTexture))),i=this._invokeOne(function(u){return u.getMaterialType&&u.getMaterialType(e)}),l.push(Promise.all(this._invokeAll(function(u){return u.extendMaterialParams&&u.extendMaterialParams(e,r)})))}o.doubleSided===!0&&(r.side=st);const d=o.alphaMode||Ft.OPAQUE;if(d===Ft.BLEND?(r.transparent=!0,r.depthWrite=!1):(r.transparent=!1,d===Ft.MASK&&(r.alphaTest=o.alphaCutoff!==void 0?o.alphaCutoff:.5)),o.normalTexture!==void 0&&i!==Me&&(l.push(t.assignTexture(r,"normalMap",o.normalTexture)),r.normalScale=new P(1,1),o.normalTexture.scale!==void 0)){const h=o.normalTexture.scale;r.normalScale.set(h,h)}if(o.occlusionTexture!==void 0&&i!==Me&&(l.push(t.assignTexture(r,"aoMap",o.occlusionTexture)),o.occlusionTexture.strength!==void 0&&(r.aoMapIntensity=o.occlusionTexture.strength)),o.emissiveFactor!==void 0&&i!==Me){const h=o.emissiveFactor;r.emissive=new K().setRGB(h[0],h[1],h[2],ue)}return o.emissiveTexture!==void 0&&i!==Me&&l.push(t.assignTexture(r,"emissiveMap",o.emissiveTexture,ke)),Promise.all(l).then(function(){const h=new i(r);return o.name&&(h.name=o.name),ae(h,o),t.associations.set(h,{materials:e}),o.extensions&&we(n,h,o),h})}createUniqueName(e){const t=fn.sanitizeNodeName(e||"");return t in this.nodeNamesUsed?t+"_"+ ++this.nodeNamesUsed[t]:(this.nodeNamesUsed[t]=0,t)}loadGeometries(e){const t=this,s=this.extensions,n=this.primitiveCache;function o(r){return s[S.KHR_DRACO_MESH_COMPRESSION].decodePrimitive(r,t).then(function(c){return Ws(c,r,t)})}const i=[];for(let r=0,c=e.length;r<c;r++){const l=e[r],d=ca(l),h=n[d];if(h)i.push(h.promise);else{let u;l.extensions&&l.extensions[S.KHR_DRACO_MESH_COMPRESSION]?u=o(l):u=Ws(new ne,l,t),n[d]={primitive:l,promise:u},i.push(u)}}return Promise.all(i)}loadMesh(e){const t=this,s=this.json,n=this.extensions,o=s.meshes[e],i=o.primitives,r=[];for(let c=0,l=i.length;c<l;c++){const d=i[c].material===void 0?oa(this.cache):this.getDependency("material",i[c].material);r.push(d)}return r.push(t.loadGeometries(i)),Promise.all(r).then(function(c){const l=c.slice(0,c.length-1),d=c[c.length-1],h=[];for(let f=0,p=d.length;f<p;f++){const g=d[f],y=i[f];let m;const x=l[f];if(y.mode===Z.TRIANGLES||y.mode===Z.TRIANGLE_STRIP||y.mode===Z.TRIANGLE_FAN||y.mode===void 0)m=o.isSkinnedMesh===!0?new pn(g,x):new T(g,x),m.isSkinnedMesh===!0&&m.normalizeSkinWeights(),y.mode===Z.TRIANGLE_STRIP?m.geometry=Ds(m.geometry,si):y.mode===Z.TRIANGLE_FAN&&(m.geometry=Ds(m.geometry,Wt));else if(y.mode===Z.LINES)m=new ns(g,x);else if(y.mode===Z.LINE_STRIP)m=new mn(g,x);else if(y.mode===Z.LINE_LOOP)m=new gn(g,x);else if(y.mode===Z.POINTS)m=new bt(g,x);else throw new Error("THREE.GLTFLoader: Primitive mode unsupported: "+y.mode);Object.keys(m.geometry.morphAttributes).length>0&&aa(m,o),m.name=t.createUniqueName(o.name||"mesh_"+e),ae(m,o),y.extensions&&we(n,m,y),t.assignFinalMaterial(m),h.push(m)}for(let f=0,p=h.length;f<p;f++)t.associations.set(h[f],{meshes:e,primitives:f});if(h.length===1)return o.extensions&&we(n,h[0],o),h[0];const u=new F;o.extensions&&we(n,u,o),t.associations.set(u,{meshes:e});for(let f=0,p=h.length;f<p;f++)u.add(h[f]);return u})}loadCamera(e){let t;const s=this.json.cameras[e],n=s[s.type];if(!n){console.warn("THREE.GLTFLoader: Missing camera parameters.");return}return s.type==="perspective"?t=new ui(j.radToDeg(n.yfov),n.aspectRatio||1,n.znear||1,n.zfar||2e6):s.type==="orthographic"&&(t=new ni(-n.xmag,n.xmag,n.ymag,-n.ymag,n.znear,n.zfar)),s.name&&(t.name=this.createUniqueName(s.name)),ae(t,s),Promise.resolve(t)}loadSkin(e){const t=this.json.skins[e],s=[];for(let n=0,o=t.joints.length;n<o;n++)s.push(this._loadNodeShallow(t.joints[n]));return t.inverseBindMatrices!==void 0?s.push(this.getDependency("accessor",t.inverseBindMatrices)):s.push(null),Promise.all(s).then(function(n){const o=n.pop(),i=n,r=[],c=[];for(let l=0,d=i.length;l<d;l++){const h=i[l];if(h){r.push(h);const u=new H;o!==null&&u.fromArray(o.array,l*16),c.push(u)}else console.warn('THREE.GLTFLoader: Joint "%s" could not be found.',t.joints[l])}return new yn(r,c)})}loadAnimation(e){const t=this.json,s=this,n=t.animations[e],o=n.name?n.name:"animation_"+e,i=[],r=[],c=[],l=[],d=[];for(let h=0,u=n.channels.length;h<u;h++){const f=n.channels[h],p=n.samplers[f.sampler],g=f.target,y=g.node,m=n.parameters!==void 0?n.parameters[p.input]:p.input,x=n.parameters!==void 0?n.parameters[p.output]:p.output;g.node!==void 0&&(i.push(this.getDependency("node",y)),r.push(this.getDependency("accessor",m)),c.push(this.getDependency("accessor",x)),l.push(p),d.push(g))}return Promise.all([Promise.all(i),Promise.all(r),Promise.all(c),Promise.all(l),Promise.all(d)]).then(function(h){const u=h[0],f=h[1],p=h[2],g=h[3],y=h[4],m=[];for(let v=0,b=u.length;v<b;v++){const _=u[v],A=f[v],M=p[v],R=g[v],E=y[v];if(_===void 0)continue;_.updateMatrix&&_.updateMatrix();const I=s._createAnimationTracks(_,A,M,R,E);if(I)for(let z=0;z<I.length;z++)m.push(I[z])}const x=new xn(o,void 0,m);return ae(x,n),x})}createNodeMesh(e){const t=this.json,s=this,n=t.nodes[e];return n.mesh===void 0?null:s.getDependency("mesh",n.mesh).then(function(o){const i=s._getNodeRef(s.meshCache,n.mesh,o);return n.weights!==void 0&&i.traverse(function(r){if(r.isMesh)for(let c=0,l=n.weights.length;c<l;c++)r.morphTargetInfluences[c]=n.weights[c]}),i})}loadNode(e){const t=this.json,s=this,n=t.nodes[e],o=s._loadNodeShallow(e),i=[],r=n.children||[];for(let l=0,d=r.length;l<d;l++)i.push(s.getDependency("node",r[l]));const c=n.skin===void 0?Promise.resolve(null):s.getDependency("skin",n.skin);return Promise.all([o,Promise.all(i),c]).then(function(l){const d=l[0],h=l[1],u=l[2];u!==null&&d.traverse(function(f){f.isSkinnedMesh&&f.bind(u,ha)});for(let f=0,p=h.length;f<p;f++)d.add(h[f]);return d})}_loadNodeShallow(e){const t=this.json,s=this.extensions,n=this;if(this.nodeCache[e]!==void 0)return this.nodeCache[e];const o=t.nodes[e],i=o.name?n.createUniqueName(o.name):"",r=[],c=n._invokeOne(function(l){return l.createNodeMesh&&l.createNodeMesh(e)});return c&&r.push(c),o.camera!==void 0&&r.push(n.getDependency("camera",o.camera).then(function(l){return n._getNodeRef(n.cameraCache,o.camera,l)})),n._invokeAll(function(l){return l.createNodeAttachment&&l.createNodeAttachment(e)}).forEach(function(l){r.push(l)}),this.nodeCache[e]=Promise.all(r).then(function(l){let d;if(o.isBone===!0?d=new vn:l.length>1?d=new F:l.length===1?d=l[0]:d=new as,d!==l[0])for(let h=0,u=l.length;h<u;h++)d.add(l[h]);if(o.name&&(d.userData.name=o.name,d.name=i),ae(d,o),o.extensions&&we(s,d,o),o.matrix!==void 0){const h=new H;h.fromArray(o.matrix),d.applyMatrix4(h)}else o.translation!==void 0&&d.position.fromArray(o.translation),o.rotation!==void 0&&d.quaternion.fromArray(o.rotation),o.scale!==void 0&&d.scale.fromArray(o.scale);if(!n.associations.has(d))n.associations.set(d,{});else if(o.mesh!==void 0&&n.meshCache.refs[o.mesh]>1){const h=n.associations.get(d);n.associations.set(d,{...h})}return n.associations.get(d).nodes=e,d}),this.nodeCache[e]}loadScene(e){const t=this.extensions,s=this.json.scenes[e],n=this,o=new F;s.name&&(o.name=n.createUniqueName(s.name)),ae(o,s),s.extensions&&we(t,o,s);const i=s.nodes||[],r=[];for(let c=0,l=i.length;c<l;c++)r.push(n.getDependency("node",i[c]));return Promise.all(r).then(function(c){for(let d=0,h=c.length;d<h;d++)o.add(c[d]);const l=d=>{const h=new Map;for(const[u,f]of n.associations)(u instanceof Lt||u instanceof Zt)&&h.set(u,f);return d.traverse(u=>{const f=n.associations.get(u);f!=null&&h.set(u,f)}),h};return n.associations=l(o),o})}_createAnimationTracks(e,t,s,n,o){const i=[],r=e.name?e.name:e.uuid,c=[];pe[o.path]===pe.weights?e.traverse(function(u){u.morphTargetInfluences&&c.push(u.name?u.name:u.uuid)}):c.push(r);let l;switch(pe[o.path]){case pe.weights:l=ws;break;case pe.rotation:l=bs;break;case pe.translation:case pe.scale:l=vs;break;default:s.itemSize===1?l=ws:l=vs;break}const d=n.interpolation!==void 0?na[n.interpolation]:fi,h=this._getArrayFromAccessor(s);for(let u=0,f=c.length;u<f;u++){const p=new l(c[u]+"."+pe[o.path],t.array,h,d);n.interpolation==="CUBICSPLINE"&&this._createCubicSplineTrackInterpolant(p),i.push(p)}return i}_getArrayFromAccessor(e){let t=e.array;if(e.normalized){const s=ts(t.constructor),n=new Float32Array(t.length);for(let o=0,i=t.length;o<i;o++)n[o]=t[o]*s;t=n}return t}_createCubicSplineTrackInterpolant(e){e.createInterpolant=function(s){const n=this instanceof bs?ia:Fi;return new n(this.times,this.values,this.getValueSize()/3,s)},e.createInterpolant.isInterpolantFactoryMethodGLTFCubicSpline=!0}}function ua(a,e,t){const s=e.attributes,n=new Tt;if(s.POSITION!==void 0){const r=t.json.accessors[s.POSITION],c=r.min,l=r.max;if(c!==void 0&&l!==void 0){if(n.set(new w(c[0],c[1],c[2]),new w(l[0],l[1],l[2])),r.normalized){const d=ts(Ge[r.componentType]);n.min.multiplyScalar(d),n.max.multiplyScalar(d)}}else{console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.");return}}else return;const o=e.targets;if(o!==void 0){const r=new w,c=new w;for(let l=0,d=o.length;l<d;l++){const h=o[l];if(h.POSITION!==void 0){const u=t.json.accessors[h.POSITION],f=u.min,p=u.max;if(f!==void 0&&p!==void 0){if(c.setX(Math.max(Math.abs(f[0]),Math.abs(p[0]))),c.setY(Math.max(Math.abs(f[1]),Math.abs(p[1]))),c.setZ(Math.max(Math.abs(f[2]),Math.abs(p[2]))),u.normalized){const g=ts(Ge[u.componentType]);c.multiplyScalar(g)}r.max(c)}else console.warn("THREE.GLTFLoader: Missing min/max properties for accessor POSITION.")}}n.expandByVector(r)}a.boundingBox=n;const i=new Tn;n.getCenter(i.center),i.radius=n.min.distanceTo(n.max)/2,a.boundingSphere=i}function Ws(a,e,t){const s=e.attributes,n=[];function o(i,r){return t.getDependency("accessor",i).then(function(c){a.setAttribute(r,c)})}for(const i in s){const r=es[i]||i.toLowerCase();r in a.attributes||n.push(o(s[i],r))}if(e.indices!==void 0&&!a.index){const i=t.getDependency("accessor",e.indices).then(function(r){a.setIndex(r)});n.push(i)}return Ms.workingColorSpace!==ue&&"COLOR_0"in s&&console.warn(`THREE.GLTFLoader: Converting vertex colors from "srgb-linear" to "${Ms.workingColorSpace}" not supported.`),ae(a,e),ua(a,e,t),Promise.all(n).then(function(){return e.targets!==void 0?ra(a,e.targets,t):a})}const Ys={type:"change"},ys={type:"start"},Oi={type:"end"},ct=new An,$s=new Sn,fa=Math.cos(70*j.DEG2RAD),N=new w,G=2*Math.PI,L={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},Ut=1e-6;class pa extends _n{constructor(e,t=null){super(e,t),this.state=L.NONE,this.target=new w,this.cursor=new w,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.keyRotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:"ArrowLeft",UP:"ArrowUp",RIGHT:"ArrowRight",BOTTOM:"ArrowDown"},this.mouseButtons={LEFT:Ue.ROTATE,MIDDLE:Ue.DOLLY,RIGHT:Ue.PAN},this.touches={ONE:Ce.ROTATE,TWO:Ce.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._domElementKeyEvents=null,this._lastPosition=new w,this._lastQuaternion=new ie,this._lastTargetPosition=new w,this._quat=new ie().setFromUnitVectors(e.up,new w(0,1,0)),this._quatInverse=this._quat.clone().invert(),this._spherical=new mt,this._sphericalDelta=new mt,this._scale=1,this._panOffset=new w,this._rotateStart=new P,this._rotateEnd=new P,this._rotateDelta=new P,this._panStart=new P,this._panEnd=new P,this._panDelta=new P,this._dollyStart=new P,this._dollyEnd=new P,this._dollyDelta=new P,this._dollyDirection=new w,this._mouse=new P,this._performCursorZoom=!1,this._pointers=[],this._pointerPositions={},this._controlActive=!1,this._onPointerMove=ga.bind(this),this._onPointerDown=ma.bind(this),this._onPointerUp=ya.bind(this),this._onContextMenu=_a.bind(this),this._onMouseWheel=wa.bind(this),this._onKeyDown=ba.bind(this),this._onTouchStart=Ma.bind(this),this._onTouchMove=Ta.bind(this),this._onMouseDown=xa.bind(this),this._onMouseMove=va.bind(this),this._interceptControlDown=Aa.bind(this),this._interceptControlUp=Sa.bind(this),this.domElement!==null&&this.connect(this.domElement),this.update()}connect(e){super.connect(e),this.domElement.addEventListener("pointerdown",this._onPointerDown),this.domElement.addEventListener("pointercancel",this._onPointerUp),this.domElement.addEventListener("contextmenu",this._onContextMenu),this.domElement.addEventListener("wheel",this._onMouseWheel,{passive:!1}),this.domElement.getRootNode().addEventListener("keydown",this._interceptControlDown,{passive:!0,capture:!0}),this.domElement.style.touchAction="none"}disconnect(){this.domElement.removeEventListener("pointerdown",this._onPointerDown),this.domElement.removeEventListener("pointermove",this._onPointerMove),this.domElement.removeEventListener("pointerup",this._onPointerUp),this.domElement.removeEventListener("pointercancel",this._onPointerUp),this.domElement.removeEventListener("wheel",this._onMouseWheel),this.domElement.removeEventListener("contextmenu",this._onContextMenu),this.stopListenToKeyEvents(),this.domElement.getRootNode().removeEventListener("keydown",this._interceptControlDown,{capture:!0}),this.domElement.style.touchAction="auto"}dispose(){this.disconnect()}getPolarAngle(){return this._spherical.phi}getAzimuthalAngle(){return this._spherical.theta}getDistance(){return this.object.position.distanceTo(this.target)}listenToKeyEvents(e){e.addEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=e}stopListenToKeyEvents(){this._domElementKeyEvents!==null&&(this._domElementKeyEvents.removeEventListener("keydown",this._onKeyDown),this._domElementKeyEvents=null)}saveState(){this.target0.copy(this.target),this.position0.copy(this.object.position),this.zoom0=this.object.zoom}reset(){this.target.copy(this.target0),this.object.position.copy(this.position0),this.object.zoom=this.zoom0,this.object.updateProjectionMatrix(),this.dispatchEvent(Ys),this.update(),this.state=L.NONE}update(e=null){const t=this.object.position;N.copy(t).sub(this.target),N.applyQuaternion(this._quat),this._spherical.setFromVector3(N),this.autoRotate&&this.state===L.NONE&&this._rotateLeft(this._getAutoRotationAngle(e)),this.enableDamping?(this._spherical.theta+=this._sphericalDelta.theta*this.dampingFactor,this._spherical.phi+=this._sphericalDelta.phi*this.dampingFactor):(this._spherical.theta+=this._sphericalDelta.theta,this._spherical.phi+=this._sphericalDelta.phi);let s=this.minAzimuthAngle,n=this.maxAzimuthAngle;isFinite(s)&&isFinite(n)&&(s<-Math.PI?s+=G:s>Math.PI&&(s-=G),n<-Math.PI?n+=G:n>Math.PI&&(n-=G),s<=n?this._spherical.theta=Math.max(s,Math.min(n,this._spherical.theta)):this._spherical.theta=this._spherical.theta>(s+n)/2?Math.max(s,this._spherical.theta):Math.min(n,this._spherical.theta)),this._spherical.phi=Math.max(this.minPolarAngle,Math.min(this.maxPolarAngle,this._spherical.phi)),this._spherical.makeSafe(),this.enableDamping===!0?this.target.addScaledVector(this._panOffset,this.dampingFactor):this.target.add(this._panOffset),this.target.sub(this.cursor),this.target.clampLength(this.minTargetRadius,this.maxTargetRadius),this.target.add(this.cursor);let o=!1;if(this.zoomToCursor&&this._performCursorZoom||this.object.isOrthographicCamera)this._spherical.radius=this._clampDistance(this._spherical.radius);else{const i=this._spherical.radius;this._spherical.radius=this._clampDistance(this._spherical.radius*this._scale),o=i!=this._spherical.radius}if(N.setFromSpherical(this._spherical),N.applyQuaternion(this._quatInverse),t.copy(this.target).add(N),this.object.lookAt(this.target),this.enableDamping===!0?(this._sphericalDelta.theta*=1-this.dampingFactor,this._sphericalDelta.phi*=1-this.dampingFactor,this._panOffset.multiplyScalar(1-this.dampingFactor)):(this._sphericalDelta.set(0,0,0),this._panOffset.set(0,0,0)),this.zoomToCursor&&this._performCursorZoom){let i=null;if(this.object.isPerspectiveCamera){const r=N.length();i=this._clampDistance(r*this._scale);const c=r-i;this.object.position.addScaledVector(this._dollyDirection,c),this.object.updateMatrixWorld(),o=!!c}else if(this.object.isOrthographicCamera){const r=new w(this._mouse.x,this._mouse.y,0);r.unproject(this.object);const c=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),this.object.updateProjectionMatrix(),o=c!==this.object.zoom;const l=new w(this._mouse.x,this._mouse.y,0);l.unproject(this.object),this.object.position.sub(l).add(r),this.object.updateMatrixWorld(),i=N.length()}else console.warn("WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled."),this.zoomToCursor=!1;i!==null&&(this.screenSpacePanning?this.target.set(0,0,-1).transformDirection(this.object.matrix).multiplyScalar(i).add(this.object.position):(ct.origin.copy(this.object.position),ct.direction.set(0,0,-1).transformDirection(this.object.matrix),Math.abs(this.object.up.dot(ct.direction))<fa?this.object.lookAt(this.target):($s.setFromNormalAndCoplanarPoint(this.object.up,this.target),ct.intersectPlane($s,this.target))))}else if(this.object.isOrthographicCamera){const i=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),i!==this.object.zoom&&(this.object.updateProjectionMatrix(),o=!0)}return this._scale=1,this._performCursorZoom=!1,o||this._lastPosition.distanceToSquared(this.object.position)>Ut||8*(1-this._lastQuaternion.dot(this.object.quaternion))>Ut||this._lastTargetPosition.distanceToSquared(this.target)>Ut?(this.dispatchEvent(Ys),this._lastPosition.copy(this.object.position),this._lastQuaternion.copy(this.object.quaternion),this._lastTargetPosition.copy(this.target),!0):!1}_getAutoRotationAngle(e){return e!==null?G/60*this.autoRotateSpeed*e:G/60/60*this.autoRotateSpeed}_getZoomScale(e){const t=Math.abs(e*.01);return Math.pow(.95,this.zoomSpeed*t)}_rotateLeft(e){this._sphericalDelta.theta-=e}_rotateUp(e){this._sphericalDelta.phi-=e}_panLeft(e,t){N.setFromMatrixColumn(t,0),N.multiplyScalar(-e),this._panOffset.add(N)}_panUp(e,t){this.screenSpacePanning===!0?N.setFromMatrixColumn(t,1):(N.setFromMatrixColumn(t,0),N.crossVectors(this.object.up,N)),N.multiplyScalar(e),this._panOffset.add(N)}_pan(e,t){const s=this.domElement;if(this.object.isPerspectiveCamera){const n=this.object.position;N.copy(n).sub(this.target);let o=N.length();o*=Math.tan(this.object.fov/2*Math.PI/180),this._panLeft(2*e*o/s.clientHeight,this.object.matrix),this._panUp(2*t*o/s.clientHeight,this.object.matrix)}else this.object.isOrthographicCamera?(this._panLeft(e*(this.object.right-this.object.left)/this.object.zoom/s.clientWidth,this.object.matrix),this._panUp(t*(this.object.top-this.object.bottom)/this.object.zoom/s.clientHeight,this.object.matrix)):(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - pan disabled."),this.enablePan=!1)}_dollyOut(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale/=e:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_dollyIn(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale*=e:(console.warn("WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled."),this.enableZoom=!1)}_updateZoomParameters(e,t){if(!this.zoomToCursor)return;this._performCursorZoom=!0;const s=this.domElement.getBoundingClientRect(),n=e-s.left,o=t-s.top,i=s.width,r=s.height;this._mouse.x=n/i*2-1,this._mouse.y=-(o/r)*2+1,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()}_clampDistance(e){return Math.max(this.minDistance,Math.min(this.maxDistance,e))}_handleMouseDownRotate(e){this._rotateStart.set(e.clientX,e.clientY)}_handleMouseDownDolly(e){this._updateZoomParameters(e.clientX,e.clientX),this._dollyStart.set(e.clientX,e.clientY)}_handleMouseDownPan(e){this._panStart.set(e.clientX,e.clientY)}_handleMouseMoveRotate(e){this._rotateEnd.set(e.clientX,e.clientY),this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);const t=this.domElement;this._rotateLeft(G*this._rotateDelta.x/t.clientHeight),this._rotateUp(G*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd),this.update()}_handleMouseMoveDolly(e){this._dollyEnd.set(e.clientX,e.clientY),this._dollyDelta.subVectors(this._dollyEnd,this._dollyStart),this._dollyDelta.y>0?this._dollyOut(this._getZoomScale(this._dollyDelta.y)):this._dollyDelta.y<0&&this._dollyIn(this._getZoomScale(this._dollyDelta.y)),this._dollyStart.copy(this._dollyEnd),this.update()}_handleMouseMovePan(e){this._panEnd.set(e.clientX,e.clientY),this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd),this.update()}_handleMouseWheel(e){this._updateZoomParameters(e.clientX,e.clientY),e.deltaY<0?this._dollyIn(this._getZoomScale(e.deltaY)):e.deltaY>0&&this._dollyOut(this._getZoomScale(e.deltaY)),this.update()}_handleKeyDown(e){let t=!1;switch(e.code){case this.keys.UP:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(G*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,this.keyPanSpeed),t=!0;break;case this.keys.BOTTOM:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(-G*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,-this.keyPanSpeed),t=!0;break;case this.keys.LEFT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(G*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(this.keyPanSpeed,0),t=!0;break;case this.keys.RIGHT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(-G*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(-this.keyPanSpeed,0),t=!0;break}t&&(e.preventDefault(),this.update())}_handleTouchStartRotate(e){if(this._pointers.length===1)this._rotateStart.set(e.pageX,e.pageY);else{const t=this._getSecondPointerPosition(e),s=.5*(e.pageX+t.x),n=.5*(e.pageY+t.y);this._rotateStart.set(s,n)}}_handleTouchStartPan(e){if(this._pointers.length===1)this._panStart.set(e.pageX,e.pageY);else{const t=this._getSecondPointerPosition(e),s=.5*(e.pageX+t.x),n=.5*(e.pageY+t.y);this._panStart.set(s,n)}}_handleTouchStartDolly(e){const t=this._getSecondPointerPosition(e),s=e.pageX-t.x,n=e.pageY-t.y,o=Math.sqrt(s*s+n*n);this._dollyStart.set(0,o)}_handleTouchStartDollyPan(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enablePan&&this._handleTouchStartPan(e)}_handleTouchStartDollyRotate(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enableRotate&&this._handleTouchStartRotate(e)}_handleTouchMoveRotate(e){if(this._pointers.length==1)this._rotateEnd.set(e.pageX,e.pageY);else{const s=this._getSecondPointerPosition(e),n=.5*(e.pageX+s.x),o=.5*(e.pageY+s.y);this._rotateEnd.set(n,o)}this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);const t=this.domElement;this._rotateLeft(G*this._rotateDelta.x/t.clientHeight),this._rotateUp(G*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd)}_handleTouchMovePan(e){if(this._pointers.length===1)this._panEnd.set(e.pageX,e.pageY);else{const t=this._getSecondPointerPosition(e),s=.5*(e.pageX+t.x),n=.5*(e.pageY+t.y);this._panEnd.set(s,n)}this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd)}_handleTouchMoveDolly(e){const t=this._getSecondPointerPosition(e),s=e.pageX-t.x,n=e.pageY-t.y,o=Math.sqrt(s*s+n*n);this._dollyEnd.set(0,o),this._dollyDelta.set(0,Math.pow(this._dollyEnd.y/this._dollyStart.y,this.zoomSpeed)),this._dollyOut(this._dollyDelta.y),this._dollyStart.copy(this._dollyEnd);const i=(e.pageX+t.x)*.5,r=(e.pageY+t.y)*.5;this._updateZoomParameters(i,r)}_handleTouchMoveDollyPan(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enablePan&&this._handleTouchMovePan(e)}_handleTouchMoveDollyRotate(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enableRotate&&this._handleTouchMoveRotate(e)}_addPointer(e){this._pointers.push(e.pointerId)}_removePointer(e){delete this._pointerPositions[e.pointerId];for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId){this._pointers.splice(t,1);return}}_isTrackingPointer(e){for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId)return!0;return!1}_trackPointer(e){let t=this._pointerPositions[e.pointerId];t===void 0&&(t=new P,this._pointerPositions[e.pointerId]=t),t.set(e.pageX,e.pageY)}_getSecondPointerPosition(e){const t=e.pointerId===this._pointers[0]?this._pointers[1]:this._pointers[0];return this._pointerPositions[t]}_customWheelEvent(e){const t=e.deltaMode,s={clientX:e.clientX,clientY:e.clientY,deltaY:e.deltaY};switch(t){case 1:s.deltaY*=16;break;case 2:s.deltaY*=100;break}return e.ctrlKey&&!this._controlActive&&(s.deltaY*=10),s}}function ma(a){this.enabled!==!1&&(this._pointers.length===0&&(this.domElement.setPointerCapture(a.pointerId),this.domElement.addEventListener("pointermove",this._onPointerMove),this.domElement.addEventListener("pointerup",this._onPointerUp)),!this._isTrackingPointer(a)&&(this._addPointer(a),a.pointerType==="touch"?this._onTouchStart(a):this._onMouseDown(a)))}function ga(a){this.enabled!==!1&&(a.pointerType==="touch"?this._onTouchMove(a):this._onMouseMove(a))}function ya(a){switch(this._removePointer(a),this._pointers.length){case 0:this.domElement.releasePointerCapture(a.pointerId),this.domElement.removeEventListener("pointermove",this._onPointerMove),this.domElement.removeEventListener("pointerup",this._onPointerUp),this.dispatchEvent(Oi),this.state=L.NONE;break;case 1:const e=this._pointers[0],t=this._pointerPositions[e];this._onTouchStart({pointerId:e,pageX:t.x,pageY:t.y});break}}function xa(a){let e;switch(a.button){case 0:e=this.mouseButtons.LEFT;break;case 1:e=this.mouseButtons.MIDDLE;break;case 2:e=this.mouseButtons.RIGHT;break;default:e=-1}switch(e){case Ue.DOLLY:if(this.enableZoom===!1)return;this._handleMouseDownDolly(a),this.state=L.DOLLY;break;case Ue.ROTATE:if(a.ctrlKey||a.metaKey||a.shiftKey){if(this.enablePan===!1)return;this._handleMouseDownPan(a),this.state=L.PAN}else{if(this.enableRotate===!1)return;this._handleMouseDownRotate(a),this.state=L.ROTATE}break;case Ue.PAN:if(a.ctrlKey||a.metaKey||a.shiftKey){if(this.enableRotate===!1)return;this._handleMouseDownRotate(a),this.state=L.ROTATE}else{if(this.enablePan===!1)return;this._handleMouseDownPan(a),this.state=L.PAN}break;default:this.state=L.NONE}this.state!==L.NONE&&this.dispatchEvent(ys)}function va(a){switch(this.state){case L.ROTATE:if(this.enableRotate===!1)return;this._handleMouseMoveRotate(a);break;case L.DOLLY:if(this.enableZoom===!1)return;this._handleMouseMoveDolly(a);break;case L.PAN:if(this.enablePan===!1)return;this._handleMouseMovePan(a);break}}function wa(a){this.enabled===!1||this.enableZoom===!1||this.state!==L.NONE||(a.preventDefault(),this.dispatchEvent(ys),this._handleMouseWheel(this._customWheelEvent(a)),this.dispatchEvent(Oi))}function ba(a){this.enabled!==!1&&this._handleKeyDown(a)}function Ma(a){switch(this._trackPointer(a),this._pointers.length){case 1:switch(this.touches.ONE){case Ce.ROTATE:if(this.enableRotate===!1)return;this._handleTouchStartRotate(a),this.state=L.TOUCH_ROTATE;break;case Ce.PAN:if(this.enablePan===!1)return;this._handleTouchStartPan(a),this.state=L.TOUCH_PAN;break;default:this.state=L.NONE}break;case 2:switch(this.touches.TWO){case Ce.DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchStartDollyPan(a),this.state=L.TOUCH_DOLLY_PAN;break;case Ce.DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchStartDollyRotate(a),this.state=L.TOUCH_DOLLY_ROTATE;break;default:this.state=L.NONE}break;default:this.state=L.NONE}this.state!==L.NONE&&this.dispatchEvent(ys)}function Ta(a){switch(this._trackPointer(a),this.state){case L.TOUCH_ROTATE:if(this.enableRotate===!1)return;this._handleTouchMoveRotate(a),this.update();break;case L.TOUCH_PAN:if(this.enablePan===!1)return;this._handleTouchMovePan(a),this.update();break;case L.TOUCH_DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchMoveDollyPan(a),this.update();break;case L.TOUCH_DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchMoveDollyRotate(a),this.update();break;default:this.state=L.NONE}}function _a(a){this.enabled!==!1&&a.preventDefault()}function Aa(a){a.key==="Control"&&(this._controlActive=!0,this.domElement.getRootNode().addEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}function Sa(a){a.key==="Control"&&(this._controlActive=!1,this.domElement.getRootNode().removeEventListener("keyup",this._interceptControlUp,{passive:!0,capture:!0}))}const Ea={f16c:{liner:[3.4,.824,.024],cells:[.14,.064,.047],depth:1.56,streaks:.25},f15c:{liner:[1.66,.36,.025],cells:[.097,.027,.033],depth:1.58,streaks:.34},fa18c:{liner:[1.06,.235,.075],cells:[.079,.032,.026],depth:1.32,streaks:.16},mig29a:{liner:[1.56,.318,.064],cells:[.16,.032,.021],depth:1.06,streaks:.81},su27s:{liner:[1.23,.223,.056],cells:[.123,.028,.026],depth:1.31,streaks:.51},m2000c:{liner:[1.39,.284,.056],cells:[.056,.014,.028],depth:1.55,streaks:.125},f5e:{liner:[.83,.186,.041],cells:[.052,.019,.018],depth:1.33,streaks:.21},jas39c:{liner:[2.24,.65,.182],cells:[.11,.043,.04],depth:1.07,streaks:.22}},ka=`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 entry;
  varying vec3 eye;
  void main() {
    entry = position;
    eye = (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
    #include <logdepthbuf_vertex>
  }
`,Ra=`
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 entry;
  varying vec3 eye;
  uniform highp sampler3D turbulence;
  uniform float seconds;
  uniform float power;

  uniform vec3 liner, cells;
  uniform float depth, streaks;

  // A view into the lit liner through the opening at local z = 0.
  // As the camera moves sideways the bright area slips behind the lip.
  vec3 throat(vec3 ray) {
    if (ray.z <= .12) return vec3(0.);
    vec2 slope = ray.xy / ray.z;
    vec2 mouth = entry.xy - entry.z * slope;
    float aperture = 1. - smoothstep(.95, 1., length(mouth));
    if (aperture == 0.) return vec3(0.);

    vec2 back = mouth + slope * depth;
    float n = textureLod(turbulence, vec3(back * .41, seconds * 1.25), 0.).r - .48;
    float radius = length(back);
    // Sample along the radius so the light breaks into irregular streaks.
    vec2 uv = back / max(.21, radius) * .92 + n * .26;
    float streak = textureLod(turbulence, vec3(uv, seconds * .43 + .14 * radius), 0.).r - .49;
    float radial = smoothstep(.10, .28, radius);
    radius += n * .37;
    float glow = 1. - smoothstep(.53, 1.16, radius);
    float ring = 1. - smoothstep(0., .29, abs(radius - .48));
    float reflection = .035 * (1. - smoothstep(.82, 3.6, radius));
    float light = .73 + .27 * ring + 1.96 * n;
    light += streaks * mix(-.68, streak * 3.9, radial);
    return liner * mix(reflection, max(.16, light), glow) * aperture;
  }

  float haze(vec3 p) {
    return (1. - smoothstep(.32, 1.52, length(p.xy))) * (1. - smoothstep(2., 15., -p.z));
  }

  void main() {
    #include <logdepthbuf_fragment>
    vec3 ray = normalize(entry - eye);
    vec3 side = step(vec3(0.), ray);
    vec3 farCorner = mix(vec3(-1.65, -1.65, -15.), vec3(1.65, 1.65, 0.), side);
    vec3 distances = abs(farCorner - entry) / max(abs(ray), vec3(.00001));
    float path = min(distances.x, min(distances.y, distances.z));
    float heat = 0.;
    // Use the same heat mask through ignition and shutdown. The existing
    // composite refracts the scene with it, with no extra render pass.
    for (int i = 0; i < 4; ++i) heat += haze(entry + (float(i) + .5) * .25 * path * ray);
    heat = min(.68 + .25 * power, heat * .25 * path * (.105 + .19 * power));
    if (power < .001) {
      gl_FragColor = vec4(0., 0., 0., heat);
      return;
    }

    float stride = path / 16.;
    vec3 p = entry + .5 * stride * ray;
    vec3 colour = vec3(0.);
    for (int i = 0; i < 16; ++i, p += stride * ray) {
      float z = -p.z;
      float n = textureLod(turbulence, p * vec3(.22, .22, .086) + vec3(0., 0., seconds * 1.7), 0.).r - .48;
      float t = z / 12.;
      float r = length(p.xy) + n * (.11 + .58 * t);
      float fade = 1. - smoothstep(.08, 1.14, t);
      float wave = abs(fract(.35 * z + .13 + n * .073) * 2. - 1.);
      float edge = .73 + .17 * wave - .11 * t;
      float plume = 1. - smoothstep(edge - .23 - t * .27, edge + .16, r);
      float cell = 1. - smoothstep(.02, .34 + .33 * t, abs(r - wave * .69));
      float veil = 1. - smoothstep(.02, .26 + .35 * t, abs(r - edge));
      colour += fade * (cells * plume * cell +
        vec3(.033, .032, .055) * veil + cells * .17 * plume) * (1. + n * .74);
    }
    // Limit light from overlapping cells when looking down the flow.
    float spread = 1. - .92 * smoothstep(.697, 1., abs(ray.z));
    vec3 light = throat(ray) + colour * (stride * spread);
    gl_FragColor = vec4(power * light, heat);
  }
`;class Ia extends T{constructor(e,t,s,n="f16c"){super(new de(3.3,3.3,15).translate(0,0,-7.5),new xe({vertexShader:ka,fragmentShader:Ra,transparent:!0,depthWrite:!1,blending:Rn,blendSrc:Ts,blendDst:Ts,blendSrcAlpha:kn,blendDstAlpha:En})),this.phase=s;const{liner:o,cells:i,depth:r,streaks:c}=Ea[n];this.material.uniforms={power:this.power,seconds:this.seconds,turbulence:{value:t},liner:{value:o},cells:{value:i},depth:{value:r},streaks:{value:c}},this.scale.setScalar(e)}phase;lastTime;power={value:0};seconds={value:0};update(e,t,s=!0){if(this.visible=s,!s){this.power.value=0,this.lastTime=void 0;return}const n=this.lastTime===void 0?1/0:e-this.lastTime;this.lastTime=e,this.seconds.value=e+this.phase;const o=t?1:0,i=n<0||n>.5?1:1-Math.exp(-n*(t?9:6));this.power.value+=(o-this.power.value)*i}dispose(){this.removeFromParent(),this.geometry.dispose(),this.material.dispose()}}function qs(a){const e=a.placeholder,t=a.geometry.lengthM,s=t/2,n=e.fuselageRadiusM,o=new C({color:10134445,roughness:.6,metalness:.2,side:st}),i=new C({color:2764081,roughness:.7,metalness:.3}),r=new C({color:1778736,roughness:.1,metalness:.6}),c=new F;c.name=a.id;const l=[[.02,s],[n*.45,s-t*.07],[n*.85,s-t*.17],[n,s-t*.28],[n,-s+t*.12],[n*.8,-s]].reverse().map(([v,b])=>new P(v,b));c.add(new T(new ls(l,16).rotateX(Math.PI/2),o));const d=new T(new _t(1,16,10,0,Math.PI*2,0,Math.PI/2),r);d.scale.set(n*.62,n*.75,t*.09),d.position.set(0,a.cockpitEye[1]*.55,a.cockpitEye[2]),c.add(d);const h=a.geometry.wingSpanM/2-n*.8,u=s-e.wingRootAt*t,f=Math.tan(e.wingSweepDeg*Math.PI/180),p=u-f*h,g=lt([[0,u],[h,p],[h,p-e.wingTipChordM],[0,u-e.wingRootChordM]]);if(Ht(c,g,o,n*.8,-n*.25),e.tailplane){const v=a.geometry.wingSpanM*.3,b=-s+t*.2;Ht(c,lt([[0,b],[v,b-v*.7],[v,b-v*.7-.8],[0,b-2.2]]),o,n*.7,-n*.1)}if(e.canards){const v=a.cockpitEye[2]-1;Ht(c,lt([[0,v],[1.3,v-1.1],[1.3,v-1.5],[0,v-1.4]]),o,n*.85,n*.2)}const y=-s+t*.27,m=lt([[0,y],[e.finHeightM,y-e.finHeightM*1.1],[e.finHeightM,y-e.finHeightM*1.1-1],[0,-s+.6]]),x=e.fins===1?[0]:[-n*1.1,n*1.1];for(const v of x){const b=new T(m,o),_=e.fins===1?0:Math.sign(v)*(e.finCantDeg*Math.PI/180);b.rotation.z=Math.PI/2+_,b.position.set(v,n*.7,0),c.add(b)}for(const[v,b,_]of a.nozzles){const A=new T(new X(a.nozzleRadiusM,a.nozzleRadiusM*1.1,1,16,1,!0).rotateX(Math.PI/2),i);if(A.position.set(-v,b,_+.5),c.add(A),a.nozzles.length>1){const M=new T(new X(a.nozzleRadiusM*1.25,a.nozzleRadiusM*1.25,t*.45,12).rotateX(Math.PI/2),o);M.position.set(-v,b,_+1+t*.225),c.add(M)}}return c}function lt(a){const e=new pi(a.map(([t,s])=>new P(t,s)));return new mi(e,{depth:.08,bevelEnabled:!1}).translate(0,0,-.04).rotateX(Math.PI/2)}function Ht(a,e,t,s,n){for(const o of[1,-1]){const i=new T(e,t);i.scale.x=o,i.position.set(o*s,n,0),a.add(i)}}const Ui=2.85,D=.0635,Hi=Ui/2,re=Hi,pt=re-.8,De=pt-.165,Zs=De-.29,q=-Hi,ze={rootFront:.2,strakeBreak:{along:.36,span:.045},tip:{along:.64,span:.256},rootBack:.7},oe={rootFront:.47,tipFront:.2,span:.25,rootBack:.03};function Ze(a,e=24){const s=(a[0][1]>a.at(-1)[1]?[...a].reverse():a).map(([n,o])=>new P(n,o));return new ls(s,e).rotateX(Math.PI/2)}const La=new H().set(0,0,1,0,1,0,0,0,0,1,0,0,0,0,0,1);function Qs(a,e){const t=new pi(a.map(([s,n])=>new P(s,n)));return new mi(t,{depth:e,bevelEnabled:!1}).translate(0,0,-e/2).applyMatrix4(La)}function Bt(a,e){return Ze([[D*1.003,a],[D*1.003,e]])}function Pa(){return{body:new C({color:13948624,roughness:.5,metalness:.25}),guidance:new C({color:3882820,roughness:.45,metalness:.35}),dome:new C({color:1909288,roughness:.05,metalness:.7}),window:new C({color:3818832,roughness:.1,metalness:.7}),warheadBand:new C({color:14262811,roughness:.6}),motorBand:new C({color:7293482,roughness:.7}),nozzle:new C({color:2829099,roughness:.8,metalness:.4})}}function za(a){const e=new F;e.name="AIM-9M";const t=new T(new _t(D*.985,24,12,0,Math.PI*2,0,Math.PI/2).rotateX(Math.PI/2),a.dome);t.position.z=re-D,e.add(t),e.add(new T(Ze([[D,re-D],[D,pt]]),a.guidance)),e.add(new T(Bt(re-D-.004,re-D-.018),a.body)),e.add(new T(Ze([[D,pt],[D,De]]),a.body));const s=new de(.018,.004,.03);for(let l=0;l<8;l+=1){const d=l*Math.PI/4+Math.PI/8,h=new T(s,a.window);h.position.set(Math.cos(d)*D,Math.sin(d)*D,(pt+De)/2),h.rotation.z=d-Math.PI/2,e.add(h)}e.add(new T(Ze([[D,De],[D,q+.03]]),a.body)),e.add(new T(Bt(De-.02,De-.075),a.warheadBand)),e.add(new T(Bt(Zs-.03,Zs-.085),a.motorBand)),e.add(new T(Ze([[D,q+.03],[D*.9,q],[D*.6,q],[D*.55,q+.04]]),a.nozzle));const n=new de(.03,.022,.05);for(const l of[re-.95,-.15,q+.62]){const d=new T(n,a.body);d.position.set(0,D+.009,l),e.add(d)}const o=Qs([[0,re-ze.rootFront],[ze.strakeBreak.span,re-ze.strakeBreak.along],[ze.tip.span,re-ze.tip.along],[0,re-ze.rootBack]].map(([l,d])=>[l+D-.004,d]),.006),i=.055,r=Qs([[0,q+oe.rootFront],[oe.span,q+oe.tipFront],[oe.span,q+oe.rootBack+i],[oe.span-i,q+oe.rootBack],[0,q+oe.rootBack]].map(([l,d])=>[l+D-.004,d]),.008),c=new X(.038,.038,.014,20).rotateZ(Math.PI/2);for(let l=0;l<4;l+=1){const d=new F;d.rotation.z=Math.PI/4+l*Math.PI/2,d.add(new T(o,a.body)),d.add(new T(r,a.body));const h=new T(c,a.body);h.position.set(0,D+oe.span-i*.75,q+oe.rootBack+i*.75),d.add(h),e.add(d)}return e}function Da(a){if(a?.length)return a.map(e=>({station:e.station,store:e.store,count:e.count,loaded:Array.from({length:e.count},(t,s)=>hs[e.store].kind==="rockets"||s>=e.count-e.remaining)}))}const Ca=new C({color:10133670,roughness:.6,metalness:.2,flatShading:!0});function Na(a){const e=hs[a],t=new X(e.diameterM/2,e.diameterM/2,e.lengthM,12).rotateX(Math.PI/2);return new T(t,Ca)}class Fa{constructor(e=()=>{}){this.prepare=e}prepare;templates=new Map;pending=new Set;failed=new Set;version=0;load(e){this.templates.has(e)||this.pending.has(e)||this.failed.has(e)||(this.pending.add(e),new Ci().loadAsync(e).then(t=>{t.scene.traverse(s=>{s instanceof T&&(s.castShadow=!0,s.receiveShadow=!0)}),this.prepare(t.scene),this.templates.set(e,t.scene)},()=>this.failed.add(e)).finally(()=>{this.pending.delete(e),this.version++}))}part(e,t){const s=e==="stores"?`/stores/${t}.glb`:`/stores/mounts/${t}.glb`,n=this.templates.get(s);if(n)return n.clone(!0);if(this.load(s),!!this.failed.has(s))return e==="stores"?Na(t):new F}dispose(){for(const e of this.templates.values())e.traverse(t=>{if(t instanceof T){t.geometry.dispose();const s=Array.isArray(t.material)?t.material:[t.material];for(const n of s)n.dispose()}});this.templates.clear()}}function Gt([a,e,t]){return new w(-a,e,t)}function Oa(a,e,t){let s,n="";const o=i=>{const r=[];for(const l of i){const d=Vn(e.id,l.station,l.store,l.count),h=new F;h.name=`station-${l.station}`;const u=[],f=d.carriage;f.pylon&&u.push([t.part("mounts",f.pylon),d.top]),f.launcher&&u.push([t.part("mounts",f.launcher),d.foot]),f.rack&&f.rack!=="single"&&u.push([t.part("mounts",f.rack),d.foot]);const p=[];for(let y=0;y<l.count;y++){const m=Kn(d,l.store,y),x=t.part("stores",l.store);if(!x)return;x.position.copy(Gt(Se(e,m.centre))),x.rotation.z=-(m.rollDeg*Math.PI)/180,p.push(x),h.add(x)}for(const[y,m]of u){if(!y)return;y.position.copy(Gt(Se(e,m))),y.rotation.z=-(d.rollDeg*Math.PI)/180,h.add(y)}const g=d.top[0];r.push({station:l.station,side:Math.abs(g)<.3?"centre":g<0?"left":"right",group:h,stores:p})}const c=new Set(i.map(l=>l.station));for(const l of i){const d=Is(e.id,l.station)?.host,h=d&&Is(e.id,d)?.pylon;if(!d||!h||c.has(d))continue;c.add(d);const u=t.part("mounts",h);if(!u)return;const f=eo(e.id,d);u.position.copy(Gt(Se(e,f)));const p=new F;p.name=`station-${d}`,p.add(u),r.push({station:d,side:f[0]<0?"left":"right",group:p,stores:[]})}for(const l of r)a.add(l.group);return r};return(i,r)=>{const c=i?.map(l=>`${l.station}:${l.store}:${l.count}`).join(",")??"";if(c!==n){for(const l of s??[])a.remove(l.group);s=void 0,n=c}if(!i?.length)return!1;if(s??=o(i),!s)return!0;for(const l of s){const d=i.find(h=>h.station===l.station);l.group.visible=l.side==="centre"||!r?.has(l.side),l.stores.forEach((h,u)=>{h.visible=d?.loaded[u]??!1})}return!0}}const Ua=.25,Bi=.01;function Js(a,e,t){const s=a.getAttribute("position");for(let d=0;d<s.count;++d){const h=s.getX(d),u=s.getZ(d),f=e(h,u);s.setY(d,f),t?.(h,u,f)}const n=a.getAttribute("normal"),o=new Int32Array(s.count).fill(-1);let i=0;const r=a.index.array;for(let d=0;d<r.length;d+=3){const h=r[d],u=r[d+1],f=r[d+2];Math.max(s.getY(h),s.getY(u),s.getY(f))<ds-Ua||(r[i++]=h,r[i++]=u,r[i++]=f,o[h]=o[u]=o[f]=0)}if(!i)return;let c=0;for(let d=0;d<s.count;++d){if(o[d]===-1)continue;const h=s.getX(d),u=s.getZ(d);s.setXYZ(c,h,s.getY(d),u),n.setXYZ(c,...to(h,u,25,e)),o[d]=c++}for(let d=0;d<i;++d)r[d]=o[r[d]];const l=new ne;return l.setAttribute("position",new V(s.array.slice(0,c*3),3)),l.setAttribute("normal",new V(n.array.slice(0,c*3),3)),l.setIndex(new V(r.slice(0,i),1))}function Ha(){const{side:a}=ge,{cells:e}=so(),t=e.reduce((r,c)=>r+(c?.length??0),0),s=a+Math.ceil(2*t/a),n=new Float32Array(4*s*a);let o=a*a;e.forEach((r,c)=>{if(r){n[4*c]=o,n[4*c+1]=r.length;for(const l of r)n.set([l.x,l.z,l.dx,l.dz,l.length,l.offset,l.halfWidth,0],4*o),o+=2}});const i=new it(n,a,s,In,gi);return i.needsUpdate=!0,i}const Ba=`
  uniform highp sampler2D network;

  vec4 roadData(int i) {
    return texelFetch(network, ivec2(i % ${ge.side}, i / ${ge.side}), 0);
  }

  float paintRoad(vec2 p, vec2 pixelX, vec2 pixelY, float aggregate, float wear, inout vec3 colour) {
    vec2 location = (p - vec2(${ge.x}., ${ge.z}.)) / ${ge.spacing}.;
    if (any(lessThan(location, vec2(0.))) || any(greaterThanEqual(location, vec2(${ge.side}.)))) return 0.;
    ivec2 span = ivec2(texelFetch(network, ivec2(location), 0).xy);
    if (span.y == 0) return 0.;

    // The signed distance from the edge takes the union at junctions,
    // including the narrow access road next to the control tower.
    float edge = ${ge.margin}.;
    float along = 0., halfWidth = 0.;
    vec2 tangent = vec2(0.,1.);
    for (int j=0; j<span.y; ++j) {
      vec4 line = roadData(span.x + j*2);
      vec3 info = roadData(span.x + j*2 + 1).xyz;
      vec2 d = p - line.xy;
      float u = clamp(dot(d, line.zw), 0., info.x);
      float border = length(d - u * line.zw) - info.z;
      if (border < edge) {
        edge = border;
        tangent = line.zw;
        along = u + info.y;
        halfWidth = info.z;
      }
    }
    if (edge > 17.) return 0.;
    vec2 normal = vec2(-tangent.y,tangent.x);
    float across = max(.01, abs(dot(pixelX,normal)) + abs(dot(pixelY,normal)));
    float lengthPx = max(.01, abs(dot(pixelX,tangent)) + abs(dot(pixelY,tangent)));
    float road = edge + halfWidth;
    float seal = lineInk(road, 2.*halfWidth, across);
    float fade = 1. - smoothstep(9., 30., across);
    float shoulder = lineInk(road, 2.*halfWidth+3.6, across);
    float dust = .59 + wear*.17;
    colour = mix(colour, vec3(.22,.188,.139) + aggregate, dust * shoulder * fade);

    float paint = 0.;
    if (halfWidth > 5.) {
      paint = lineInk(edge+1.3, .14, across) +
        lineInk(road, .17, across) * dashes(along, 4.5, 12., lengthPx);
    }
    float tracks = lineInk(abs(road-2.35)-.79, .54, across);
    float margin = smoothstep(-1.7, .6, edge+wear*.45);
    vec3 surface = vec3(.099,.096,.093) + aggregate + .019*wear + .027*margin - .013*tracks;
    colour = mix(colour, surface + vec3(.35,.34,.30) * paint, seal*fade);
    return seal;
  }
`,Ga=`
  // Pixel coverage of a finite stripe. In the distance its energy falls
  // with width, even when the pixel centre lands exactly on the stripe.
  float lineInk(float at, float width, float pixel) {
    return clamp(min(width, (width + pixel) * .5 - abs(at)) / pixel, 0., 1.);
  }
  float insideEdge(float d, float pixel) {
    return clamp(.5 - d / pixel, 0., 1.);
  }
  float dashes(float along, float lengthOn, float period, float pixel) {
    vec2 ends = (along + vec2(-.5, .5) * pixel) / period;
    vec2 ink = floor(ends) * lengthOn + min(fract(ends) * period, lengthOn);
    return clamp((ink.y - ink.x) / pixel, 0., 1.);
  }

  // The high-curvature sections are quarter circles tangent to the
  // straight lines. Project the pixel footprint onto each local normal.
  float bend(vec2 delta, float radius, vec2 pixel) {
    float d = length(delta);
    float span = dot(abs(delta), pixel) / max(.01, d);
    return lineInk(d - radius, .30, max(.002, span));
  }

  // Return total coverage and yellow coverage separately. The base is a
  // dark outline like the one on the concrete around a taxiway centreline.
  vec2 guide(float d, float pixel) {
    return vec2(lineInk(d,.60,pixel), lineInk(d,.30,pixel));
  }

  // The departure line leaves the centre of the parking stand along
  // a smooth S bend. The steering input remains entirely with the pilot.
  float standOffset(float t) {
    return ${ee.x-162}. * (1. - smoothstep(0.,1.,t));
  }

  // Distance to the rounded inside edge, and painted edging along it.
  // The straight section is tangent to the four 16 m corner fillets.
  vec2 junction(vec2 at, vec2 pixel) {
    float along = 29. - abs(at.y-1300.);
    if (along<=0. || at.x < 42. || at.x > 155.) return vec2(0.);
    vec2 delta = vec2(at.x-clamp(at.x,60.,133.),along);
    float r = length(delta);
    float span = max(.002,dot(abs(delta),pixel)/max(.001,r));
    float pair = lineInk(r-16.35,.15,span) + lineInk(r-16.65,.15,span);
    return vec2(insideEdge(16.-r,span),pair);
  }

  vec2 taxiPaint(vec2 at, vec2 pixel, float border) {
    float lateral = at.x - 162.;
    float exitLane = abs(at.y - 1300.);
    vec2 ink = guide(lateral,pixel.x);
    float edge = abs(lateral) - 12.5;
    float pair = lineInk(edge-.15,.15,pixel.x) + lineInk(edge+.15,.15,pixel.x);
    if (at.y < 520.) pair *= dashes(at.y, 4.5, 12., pixel.y);
    if (lateral < 0. && exitLane < 29.) pair = border;
    float stand = at.y - ${ee.z}.;
    if (lateral > -1. && stand > -14. && stand < ${ee.straight+ee.turn}.) {
      float t = max(0., (stand-${ee.straight}.) / ${ee.turn}.);
      float slope = ${6*(ee.x-162)}. * t*(1.-t) / ${ee.turn}.;
      float normal = inversesqrt(1.+slope*slope);
      float centre = lateral-standOffset(t);
      float spread = pixel.x + slope*pixel.y;
      float extent = insideEdge(-stand-11.,pixel.y);
      ink = max(ink,extent*guide(centre*normal,spread*normal));
      if (lateral > 0. && abs(centre) < 1.5) pair = 0.;
    }
    ink = max(ink,vec2(pair));
    if (exitLane < 46. && lateral <= 0.) {
      if (at.x >= 133. && exitLane < 29.) {
        vec2 delta = vec2(at.x-133.,exitLane-29.);
        ink = max(ink, guide(length(delta)-29.,max(.002,dot(abs(delta)/29.,pixel))));
      }
      // Enhanced centreline from the two-way bend to the paired bars.
      if (at.x <= 133. && abs(at.x - 94.) > 1.4) {
        ink = max(ink,guide(exitLane,pixel.y));
        if (at.x > 94.) {
          float dash = dashes(at.x-95.4, 3., 4., pixel.x);
          ink = max(ink,dash * vec2(lineInk(exitLane-.435,.44,pixel.y),
                                    lineInk(exitLane-.435,.15,pixel.y)));
        }
      }
      if (lateral < -12.5) {
        // The two unbroken lines face the apron.
        float x = abs(at.x-94.);
        float bars = lineInk(x-.3,.3,pixel.x) + lineInk(x-.9,.3,pixel.x);
        if (at.x < 94.) bars *= dashes(exitLane+.45,.9,1.8,pixel.y);
        ink = max(ink,vec2(lineInk(x,2.74,pixel.x), bars));
      }
    }
    return min(ink, vec2(1.));
  }

  // Stand clearance lines. YVR Airside Traffic Directives, p.49.
  // https://www.yvr.ca/-/media/files/airside-traffic-directives-2022.pdf#page=49
  vec3 standClearance(vec3 base, vec2 at, vec2 pixel) {
    vec2 d = abs(at-vec2(${ee.x}.,${ee.z}.));
    float tail = lineInk(at.y-${ee.z-13}.,.16,pixel.y) * lineInk(d.x,20.,pixel.x);
    float side = lineInk(d.x-10.,.16,pixel.x) * lineInk(d.y,26.,pixel.y);
    return mix(base,vec3(.605,.596,.556),max(tail,side));
  }

  uniform sampler2D holdLetters;
  vec3 holdSigns(vec3 base, vec2 local, vec2 pixel, vec2 dx, vec2 dy, float fade) {
    float across = local.y - sign(local.y) * 1300.;
    // Use the signed offset from each panel. Mirroring either axis
    // would reverse the inscription on one side or one runway end.
    vec2 offset = vec2(across - sign(across) * 6.48, local.x - 98.5);
    vec2 size = vec2(9.48,4.14);
    float bed = lineInk(offset.x,size.x+.62,pixel.y) * lineInk(offset.y,size.y+.62,pixel.x);
    if (bed <= 0.) return base;
    float fill = lineInk(offset.x,size.x,pixel.y) * lineInk(offset.y,size.y,pixel.x);
    float label = textureGrad(holdLetters, .5 - offset / size, -dx.yx/size, -dy.yx/size).r;
    vec3 red = mix(vec3(.40,.026,.022), vec3(.74,.72,.665), label);
    return base*(1.-bed) + vec3(.036)*(bed-fill) + fade*red*fill;
  }

  float runwayTurn(vec2 at, vec2 pixel) {
    if (at.x < 0. || at.y > 1302. || at.y < 1220.) return 0.;
    if (at.y < 1262.) return lineInk(at.x-1.7,.30,pixel.x);
    if (at.x > 39.7) return lineInk(at.y-1300.,.30,pixel.y);
    // Keep the white touchdown-zone markings clear on both headings.
    if (at.y > 1288. && abs(mod(at.x,4.)-2.) < 1.24 && at.x > 12. && at.x < 24.) return 0.;
    return bend(at - vec2(39.7,1262.),38.,pixel);
  }
`;function ja(){const e=new Uint8Array(262144);let t=120171235;for(let n=0;n<e.length;n++)t=Math.imul(t,1664525)+1013904223,e[n]=t>>>24;const s=new it(e,256,256);return s.wrapS=s.wrapT=Ee,s.magFilter=ce,s.minFilter=Ve,s.generateMipmaps=!0,s.needsUpdate=!0,s}const Va=`
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 world;
  varying vec3 slope;
  void main() {
    world = (modelMatrix * vec4(position, 1.0)).xyz;
    slope = normal;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
    #include <logdepthbuf_vertex>
  }
`,Ka=`
  varying vec3 ray;
  void main() {
    vec2 eye = (position.xy + projectionMatrix[2].xy)
             / vec2(projectionMatrix[0][0], projectionMatrix[1][1]);
    ray = transpose(mat3(viewMatrix)) * vec3(eye, -1.);
    gl_Position = vec4(position.xy, 0., 1.);
  }
`,Xa=`
  #ifdef OCEAN
    uniform float logDepthBufFC;
    varying vec3 ray;
    vec3 world;
  #else
    #include <logdepthbuf_pars_fragment>
    varying vec3 world;
    varying vec3 slope;
  #endif
  uniform vec3 sun;
  uniform sampler2D grain;
  uniform float seconds;
  ${us}
  ${St}
  const float seaLevel = ${ds.toFixed(1)};

  // World coordinates keep colour, shading and detail continuous across chunks.
  vec3 field(vec2 p, float metres) {
    return texture2D(grain, p / (256.0 * metres)).rgb - 0.5;
  }
  // Carry the same wet sand and broken surf across the waterline on both meshes.
  vec3 shoreline(vec2 p, float depth, vec3 base) {
    float swell = field(p, 91.).x * 3. + field(p + seconds * .6, 14.).y * 1.6;
    float wave = depth + swell;
    vec3 wet = vec3(.255, .204, .125);
    vec3 wash = mix(wet, vec3(.066, .225, .218), smoothstep(-2., 3., wave));
    float foam = 1. - smoothstep(.1, 2.1, abs(wave - 1.45));
    wash += vec3(.42, .47, .45) * foam * (.65 + field(p + seconds * .5, 3.).b);
    return mix(wash, base, smoothstep(1.5, 8., abs(depth)));
  }
  vec3 atmosphere(vec3 lit) {
    vec3 delta = world - cameraPosition;
    float d = length(delta);
    vec3 ray = delta / max(.01, d);
    float high = thinAir();
    float thickness = d * (.000011 - .000004 * high) + d*d * .00000000037;
    float visibility = exp(-thickness);
    return mix(airTint(ray, sun, high, visibility), lit, visibility);
  }
  uniform sampler2D groundLight;
  float daylight() {
    vec2 xz = world.xz - seconds * vec2(${yt.x}., ${yt.y}.);
    vec2 sunSlope = sun.xz / sun.y;
    vec2 atLow = xz + sunSlope * (low.x - world.y);
    vec2 atHigh = xz + sunSlope * (high.x - world.y);
    float a = texture2D(groundLight, atLow / low.z).r;
    float b = texture2D(groundLight, atHigh / high.z).g;
    #ifndef OCEAN
      if (world.y > low.x) {
        float height = (world.y - low.x) / (low.y - low.x);
        a = weatherAt(vec3(xz / low.z, height), false, 0.).y;
      }
      if (world.y > high.x) {
        float height = (world.y - high.x) / (high.y - high.x);
        b = weatherAt(vec3(xz / high.z, height), true, 0.).y;
      }
    #endif
    return .55 + .45 * a * b;
  }
`,Wa=a=>`
  ${a?"uniform sampler2D markings, designators; uniform bool resolvePaint;"+Xo+Ga+Ba+Pr:""}
  void main() {
    #include <logdepthbuf_fragment>
    // Do not let quantised depth make the submerged beach peek through.
    if (world.y < seaLevel - ${Bi}) discard;
    vec2 p = world.xz;
    vec3 broad = field(p, 1750.0);
    vec2 warped = p + broad.xy * 470.0 + field(p, 265.0).yz * 110.0;
    vec3 basin = field(warped, 410.0);
    vec3 scrub = field(warped, 104.0);
    vec3 outcrop = field(warped, 32.0);
    vec2 canopy = p + field(p, 8.).xy * 4.;
    vec3 trees = field(canopy, 5.0);
    vec3 grit = field(p, 1.2);
    vec3 detail = field(p, .25);
    vec3 variation = .52 * basin + .28 * scrub + .15 * outcrop + .08 * trees;
    vec3 n = normalize(slope);
    float grade = 1.0 - n.y;
    float altitude = world.y + variation.r * 390.0 + broad.y * 160.0;
    float moisture = broad.b + variation.y + .22 * trees.x - .00018 * altitude - n.x * .25;
    float forest = smoothstep(-.07, .17, moisture) * (1.0 - smoothstep(1040., 1550., altitude));
    vec3 earth = mix(vec3(.175,.132,.078), vec3(.36,.266,.144), .5 + variation.b);
    vec3 grass = mix(vec3(.092,.111,.048), vec3(.215,.202,.083), .54 + variation.x);
    vec3 colour = mix(earth, grass, smoothstep(-.33, -.03, moisture));
    colour = mix(colour, vec3(.031,.053,.029) * (1.0 + trees.b * .9 + grit.y * .54), forest);
    float rock = smoothstep(.037,.19, grade + .12 * variation.x + .045 * outcrop.z);
    float strata = field(vec2(dot(p, vec2(.8, .6)), world.y * 4.0) + scrub.xy * 18., 37.).y;
    colour = mix(colour, vec3(.22,.188,.155) * (1.0 + .47 * strata + variation.z), rock);
    float snow = smoothstep(1420., 1660., altitude - grade * 820.0 + 135.0 * outcrop.y);
    colour = mix(colour, vec3(.74,.81,.86), snow);
    colour = mix(vec3(.49,.39,.235), colour, smoothstep(2., 15., world.y + scrub.r * 16. + basin.x * 9.));
    colour *= 1.0 + .37 * variation.y + .26 * outcrop.r + .24 * trees.g + .36 * grit.b + .37 * detail.y;
    n.xz += (.20 + .45 * rock) * (scrub.yz + .7 * outcrop.xy + .6 * trees.xy + .35 * grit.xy);
    ${a}
    float direct = max(dot(normalize(n), sun), 0.0);
    ${a?`
      direct *= sunlightAt(world);
      if (local.x > 142. && local.x < 286. && local.y > -684. && local.y < 460.) {
        vec2 yard = buildingLight(local, pixelX, pixelY);
        colour *= yard.x;
        direct *= yard.y;
      }`:""}
    float ridge = clamp(.5 + .45 * (variation.x + outcrop.g + grit.b), 0., 1.);
    float shade = mix(.88, 1.09, ridge);
    colour *= shade;
    float exposure = daylight();
    vec3 light = vec3(.28,.34,.43) + exposure * direct * vec3(1.21,1.12,.98);
    vec3 lit = colour * light;
    if (world.y < seaLevel + 8.) lit = shoreline(p, seaLevel - world.y, lit / exposure) * exposure;
    float alpha = 1.;
    ${a?"alpha -= paintDelta * shade * light.g;":""}
    gl_FragColor = vec4(atmosphere(lit), alpha);
  }
`,Ya=`
  uniform highp sampler2D seabed;
  uniform float extent;

  // Use the same anti-diagonal and barycentric weights as sampledElevation.
  // Hardware bilinear filtering moves the shoreline in non-planar cells.
  float depthAt(vec2 uv) {
    ivec2 n = textureSize(seabed, 0) - 1;
    vec2 grid = clamp(uv, 0., 1.) * vec2(n);
    ivec2 cell = min(ivec2(grid), n - 1);
    vec2 f = grid - vec2(cell);
    bool nearCorner = f.x + f.y <= 1.;
    float a = texelFetch(seabed, nearCorner ? cell : cell + 1, 0).r;
    float b = texelFetch(seabed, cell + ivec2(1, 0), 0).r;
    float c = texelFetch(seabed, cell + ivec2(0, 1), 0).r;
    return a + dot(vec2(b,c) - a, nearCorner ? f : 1. - f.yx);
  }
  void main() {
    if (cameraPosition.y <= seaLevel || ray.y >= 0.) discard;
    float axial = (seaLevel - cameraPosition.y) / ray.y;
    world = cameraPosition + ray * axial;
    if (max(abs(world.x), abs(world.z)) > 260000.) discard;
    gl_FragDepth = log2(1. + axial) * logDepthBufFC * .5;
    vec2 p = world.xz;
    vec2 worldUv = p / extent + .5;
    float edge = max(abs(worldUv.x - .5), abs(worldUv.y - .5));
    float depth = depthAt(worldUv);
    if (edge < .47 && depth < -${Bi}) discard;
    vec2 ripples = field(p + seconds * vec2(3., 1.), 19.).xy
                 + field(p * vec2(.75, 1.7) - seconds * .7, 5.).yz
                 + field(p + seconds * .45, .86).xz;
    vec3 n = normalize(vec3(.082 * ripples.x, 1., .082 * ripples.y));
    vec3 eye = normalize(cameraPosition - world);
    float fresnel = pow(1. - clamp(dot(n, eye), 0., 1.), 4.);
    float glint = pow(max(dot(reflect(-sun, n), eye), 0.), 210.);
    vec3 water = mix(vec3(.005,.032,.075), vec3(.22,.42,.67), fresnel);
    float shoal = 1. - smoothstep(0., 55., depth);
    shoal *= 1. - smoothstep(.47, .50, edge);
    water = mix(water, vec3(.014,.20,.228), shoal * .72);
    water += vec3(1.,.91,.74) * glint * 3.2;
    if (depth < 8. && shoal > 0.) water = mix(water, shoreline(p, depth, water), shoal);
    gl_FragColor = vec4(atmosphere(water * daylight()), 1.);
  }
`;function $a(a,e){const t=ja(),s=Io(a),n={value:0},o=xi*vi+1,i=new Float32Array(o*o),r=new it(i,o,o,Mt,gi);r.needsUpdate=!0;const c=p=>new xe({uniforms:{grain:{value:t},sun:{value:Q},seconds:n,weather:{value:a},groundLight:{value:s}},vertexShader:Va,fragmentShader:Xa+p}),l=c(Wa(e?Bo:"")),d=new $o(e?l:void 0),h={value:null},u=e?Ha():void 0;e&&Object.assign(l.uniforms,e,{structures:h,network:{value:u}});const f=c(Ya);return f.vertexShader=Ka,f.defines={OCEAN:1},f.uniforms.seabed={value:r},f.uniforms.extent={value:Te},{terrain:l,water:f,seconds:n,shadow:d,structures:h,recordDepth(p,g,y){const m=Math.round((p/Te+.5)*(o-1)),x=Math.round((g/Te+.5)*(o-1));i[m+x*o]=ds-y},dispose(){l.dispose(),e?.markings.value.dispose(),e?.designators.value.dispose(),e?.holdLetters.value.dispose(),u?.dispose(),h.value?.dispose(),d.dispose(),f.dispose(),t.dispose(),s.dispose(),r.dispose()}}}const qa=.018;function Za(a){const e=new w,t=new Tt().setFromObject(a).getCenter(new w);return a.worldToLocal(t),()=>a.localToWorld(e.copy(t))}const Qa=["chase","track","arena","cockpit"],Ja=new w(0,0,1),ss=new w(0,1,0),me=new w(0,1,0),ec=new ie().setFromAxisAngle(ss,Math.PI),ht=.005,dt=.35,tc=4,sc=18,ic=75,nc=62,oc=.22,rc=.07,ac=.1,cc=46,lc=.05,hc=200,dc=26,uc=60,fc=.55,pc=200,mc=1100,gc=6,yc=1.6;class xc{constructor(e,t,s=He){this.camera=e,this.controls=t,this.floor=s,this.baseFov=e.fov,this.applyControlAvailability()}camera;controls;floor;view="free";inspecting=!1;mouseSteering=!1;framing=1;viewportWidth=0;viewportHeight=0;lastFrameMs=0;placed=!1;offset=new w;lookYaw=0;lookPitch=0;baseFov;get mode(){return this.view}get automatic(){return Qa.includes(this.view)}setView(e){e!==this.view&&(this.view=e,this.resetView(),this.applyControlAvailability())}resetView(){this.framing=1,this.setFov(this.baseFov),this.reset()}setViewport(e,t){this.viewportWidth=e,this.viewportHeight=t}setMouseSteering(e){this.mouseSteering!==e&&(this.mouseSteering=e,this.applyControlAvailability())}reset(){this.placed=!1,this.holdLook(!1)}holdLook(e,t=0,s=0){if(!e||this.inspecting){this.lookYaw=this.lookPitch=0;return}if(!this.automatic){(t||s)&&this.orbitBy(t,s);return}this.lookYaw=(this.lookYaw-t*ht)%(2*Math.PI),this.lookPitch=Y(this.lookPitch-s*ht,-1.45,1.45)}lookAround(e){if(!this.lookYaw&&!this.lookPitch)return;if(this.view==="cockpit"){this.camera.rotateY(this.lookYaw).rotateX(this.lookPitch);return}const t=this.camera.position.clone().sub(e),s=new mt().setFromVector3(t),n=s.phi;s.theta+=this.lookYaw,s.phi=Y(s.phi+this.lookPitch,.04,Math.PI-.04),this.camera.position.copy(t.setFromSpherical(s)).add(e);const o=this.camera.position;o.y=Math.max(o.y,this.floor(o.x,o.z)+1);const i=s.setFromVector3(t.copy(o).sub(e)).phi;this.camera.rotateOnWorldAxis(me,this.lookYaw).rotateX(i-n)}applyControlAvailability(){this.controls.enabled=this.inspecting||!this.automatic&&!this.mouseSteering}orbitBy(e,t){if(this.automatic&&!this.inspecting)return;const s=this.camera.position.clone().sub(this.controls.target),n=new mt().setFromVector3(s);n.theta-=e*ht,n.phi=Y(n.phi-t*ht,this.controls.minPolarAngle,this.controls.maxPolarAngle),this.camera.position.copy(this.controls.target).add(s.setFromSpherical(n)),this.camera.lookAt(this.controls.target)}zoomBy(e){if(this.view==="cockpit"&&!this.inspecting){this.setFov(Y(this.camera.fov*e,sc,ic));return}if(this.automatic&&!this.inspecting){this.framing=Y(this.framing*e,dt,tc);return}const t=this.camera.position.clone().sub(this.controls.target),s=Y(t.length()*e,this.controls.minDistance,this.controls.maxDistance);this.camera.position.copy(this.controls.target).add(t.setLength(s))}setFov(e){this.camera.fov!==e&&(this.camera.fov=e,this.camera.updateProjectionMatrix())}inspectWreck(e,t,s){if(this.inspecting)this.camera.position.sub(this.controls.target).add(t);else{this.inspecting=!0,this.setFov(this.baseFov),this.controls.enabled=!0,this.controls.enableZoom=!0;const o=new w().fromArray(e.velocity??[0,0,0]).negate();o.y=0,o.lengthSq()<1&&o.set(0,0,1),o.normalize().applyAxisAngle(me,.64),o.y=.35;const i=$(e.airframe).geometry.lengthM*1.95/Math.min(1,this.camera.aspect);this.camera.position.copy(t).addScaledVector(o,i),this.camera.up.copy(me)}this.controls.target.copy(t),this.controls.update();const n=this.camera.position;n.y=Math.max(n.y,s(n.x,n.z)+1.5),this.camera.lookAt(t)}stopInspecting(){this.inspecting&&(this.inspecting=!1,this.controls.enableZoom=!1,this.applyControlAvailability(),this.reset())}update(e,t,s){switch(this.view){case"cockpit":return this.placeCockpit(e),this.lookAround(t),!0;case"chase":this.placeChase(e,t);break;case"track":s?this.placeTrack(t,s):this.placeChase(e,t);break;case"arena":s?this.placeArena(t,s):this.placeChase(e,t);break;default:return this.placeFree(e,t),this.controls.update(),!1}return this.lookAround(t),!1}place(e,t,s,n){const o=performance.now(),i=this.lastFrameMs>0?Math.min((o-this.lastFrameMs)/1e3,.1):0;this.lastFrameMs=o,!this.placed||!Number.isFinite(n)?(this.offset.copy(t),this.placed=!0):this.offset.lerp(t,1-Math.exp(-n*i)),this.camera.position.copy(e).add(this.offset),this.camera.up.copy(me),this.camera.lookAt(s),this.controls.target.copy(s)}chaseDistance(e){const t=this.viewportWidth,s=this.viewportHeight;if(!t||!s)return nc*this.framing;const{wingSpanM:n,lengthM:o}=$(e.airframe).geometry,i=(1-j.smoothstep(s,430,720))*j.smoothstep(t/s,1.5,2.15),r=Math.min(t*.38,s*(.265+.08*i)),c=s/(2*Math.tan(Je(this.baseFov)/2)),l=n*c/r+o*.065;if(this.framing>=1)return l*this.framing;const d=Math.max(l*dt,o*.93);return j.lerp(d,l,(this.framing-dt)/(1-dt))}placeChase(e,t){const s=new ie().fromArray(e.orientation),n=Ja.clone().applyQuaternion(s),o=Y((Math.abs(n.y)-.7)/.25,0,1),i=me.clone().lerp(ss.clone().applyQuaternion(s),o).normalize(),r=this.chaseDistance(e);this.place(t,n.clone().multiplyScalar(-r).addScaledVector(i,r*oc),t.clone().addScaledVector(i,r*rc),gc)}placeTrack(e,t){const s=e.clone().sub(t),n=s.length();s.normalize(),n<1&&s.set(0,0,-1);const o=Math.min(cc+n*lc,hc)*this.framing,i=new w().crossVectors(s,me).cross(s);i.lengthSq()<1e-6&&i.copy(ss),i.normalize(),this.place(e,s.clone().multiplyScalar(o).addScaledVector(i,o*ac),t,Number.POSITIVE_INFINITY)}placeArena(e,t){const s=e.clone().add(t).multiplyScalar(.5),n=e.distanceTo(t),o=Math.tan(Je(this.camera.fov)/2)*fc,i=Y(n/2/o,pc,mc)*this.framing,r=e.clone().add(s.clone().sub(e).clampLength(0,i*o)),c=new w(t.z-e.z,0,e.x-t.x);c.lengthSq()<1e-6&&c.set(1,0,0),c.normalize();const l=Je(dc),d=c.clone().multiplyScalar(i*Math.cos(l)).addScaledVector(me,i*Math.sin(l)),h=He(r.x+d.x,r.z+d.z)+uc;d.y=Math.max(d.y,h-r.y),this.place(r,d,r,yc)}placeCockpit(e){const t=new ie().fromArray(e.orientation),s=$(e.airframe),[n,o,i]=Se(s,s.cockpitEye);this.camera.position.set(-n,o,i).applyQuaternion(t).add(new w().fromArray(e.position)),this.camera.quaternion.copy(t).multiply(ec),this.placed=!1}placeFree(e,t){if(this.placed)this.camera.position.add(t.clone().sub(this.controls.target));else{const s=new ie().fromArray(e.orientation);this.camera.position.copy(t).add(new w(18,8,-32).applyQuaternion(s)),this.camera.up.copy(me),this.placed=!0}this.controls.target.copy(t)}}function vc(a){const e=a.getObjectByName("F16_Clean")??a;for(const t of[...e.children])/^REF\b/i.test(t.name)&&e.remove(t);return e}function Fc(a,e=a.events.length,t=a.events){const s=new Map(a.aircraft.map(i=>[i.id,i])),n=[],o=t.slice(e);for(const i of o){if(i.type==="detonation"&&i.position){n.push([...i.position,i.radiusM??10]);continue}if(i.type!=="scene-impact"&&i.type!=="hit"&&i.type!=="kill"&&i.type!=="ground-impact"||a.sortie&&i.type==="ground-impact")continue;if(i.position){n.push([...i.position]);continue}const r=s.get(i.targetId??i.actorId??"");r&&n.push(r.position.toArray())}return{time:a.time,sortie:a.sortie&&{...a.sortie,freeFlight:a.sortie.freeFlight&&{...a.sortie.freeFlight},compression:a.sortie.compression.slice(),rimSpeed:a.sortie.rimSpeed.slice(),wheelAngle:a.sortie.wheelAngle.slice(),items:a.sortie.items.map(ks),vehicles:a.sortie.vehicles.map(i=>({...i})),stores:lo(a.sortie.stores),particles:a.sortie.particles.map(ks)},aircraft:a.aircraft.map(i=>({id:i.id,team:i.team,position:i.position.toArray(),orientation:i.orientation.toArray(),airframe:i.airframe,alive:i.alive,afterburner:i.engine.afterburner,...i.alive&&i.roundsThisBurst>0?{muzzle:co($(i.airframe),i.ammo+1)}:{},integrity:i.damage.integrity,fuelKg:i.engine.fuelKg,condition:gt(i.damage),loss:ao(i),disabled:!i.alive&&i.damage.pilotIncapacitated?i:void 0,velocity:i.velocity.toArray(),angularVelocity:i.angularVelocity.toArray(),airbrakeTicks:i.airbrakeTicks,surfaces:{pitch:i.flcs.pitch,roll:i.flcs.roll,yaw:i.flcs.yaw},rails:wc(i.stores.missileStations,i.stores.missiles),stations:Da(a.sortie&&i.id===a.aircraft[0]?.id?a.sortie.stores.inventory:i.stores.inventory)})),tracers:a.projectiles.filter(i=>{const r=a.aircraft.find(c=>c.id===i.ownerId);return!r||ro($(r.airframe).gun,i.id,i.age)}).slice(-is).map(i=>{const r=i.velocity.length(),c=Math.min(qa*r,r*i.age),l=i.velocity.clone().divideScalar(Math.max(r,1e-6));return{from:i.position.clone().addScaledVector(l,-c).toArray(),to:i.position.toArray()}}),impacts:n,missiles:a.missiles.map(i=>({id:i.id,kind:i.kind,position:i.position.toArray(),velocity:i.velocity.toArray(),motor:i.motorRemainingS>0})),flares:a.flares.map(i=>i.position.toArray()),bursts:_c(o)}}function wc(a,e){return Array.from({length:a},(t,s)=>s>=a-e)}function jt(a,e){const t=new F;return e.position.copy(wt(a.cg).negate()),t.add(e),t}const bc=new C({color:9080724,roughness:.7,metalness:.2,flatShading:!0}),ut=[new C({color:10133667,roughness:.55,metalness:.4}),new C({color:4936512,roughness:.7})];function Mc(a){const e=hs[a];if(e.kind!=="rockets")return;const t=e.rocket.diameterM/2,s=t*40,n=new F,o=new T(new X(t,t,s*.68,10),ut[0]);o.rotation.x=Math.PI/2,o.position.z=-s*.16;const i=new T(new X(t,t,s*.2,10),ut[1]);i.rotation.x=Math.PI/2,i.position.z=s*.28;const r=new T(new Dn(t,s*.12,10),ut[1]);r.rotation.x=Math.PI/2,r.position.z=s*.44,n.add(o,i,r);for(let c=0;c<2;c++){const l=new T(new de(t*5,t*.15,s*.09),ut[0]);l.rotation.z=Math.PI/4+c*Math.PI/2,l.position.z=-s*.46,n.add(l)}return n}function wt([a,e,t]){return new w(-a,e,t)}function Tc(a,e,t){const s=e.rails.map((n,o)=>{const i=t.clone(!0);i.name=`rail-${o}`,i.position.copy(wt(Se(e,n))),i.visible=!1,a.add(i);let r;if(e.pylonHeightM){const l=e.pylonHeightM+.04;r=new T(new de(.08,l,1.6),bc),r.name="carrier",r.position.copy(i.position),r.position.y+=.05+l/2,r.position.z+=.1,r.visible=!1,a.add(r)}const c=n[0]<0?"left":"right";return{carried:i,carrier:r,side:c}});return(n,o)=>{for(let i=0;i<s.length;++i){const{carried:r,carrier:c,side:l}=s[i],d=i<(n?.length??0)&&!o?.has(l);c&&(c.visible=d),r.visible=d&&n?.[i]===!0}}}function _c(a){const e=[];for(const t of a)t.position&&(t.type==="missile-detonation"&&e.push({position:t.position,time:t.time,kind:"warhead"}),t.type==="missile-expired"&&t.detail!=="hit the ground"&&e.push({position:t.position,time:t.time,kind:"self-destruct"}));return e}function Ac(){const e=document.createElement("canvas");e.width=64,e.height=64;const t=e.getContext("2d"),s=t.createRadialGradient(64/2,64/2,0,64/2,64/2,64/2);return s.addColorStop(0,"rgba(255,255,255,1)"),s.addColorStop(.45,"rgba(255,255,255,0.55)"),s.addColorStop(1,"rgba(255,255,255,0)"),t.fillStyle=s,t.fillRect(0,0,64,64),new ci(e)}const is=420;function Sc(){if(typeof location>"u")return;const a=new URLSearchParams(location.search).get("render-scale"),e=a===null?Number.NaN:Number(a);return Number.isFinite(e)&&e>0&&e<=1?e:void 0}const Vt=9,Ec=240,kc=.07,Rc=2400;class Ic{constructor(e,t=!1){this.host=e,this.renderer=new ho({antialias:!1,powerPreference:"high-performance",logarithmicDepthBuffer:!0}),this.renderer.outputColorSpace=ke,this.renderer.toneMapping=Ln,this.renderer.toneMappingExposure=1.05,this.renderer.info.autoReset=!1;const s=t?Ho():void 0;this.clouds=new jo(this.renderer,s),this.ground=$a(this.clouds.weather,s),t&&(this.field=new Ir,this.ground.structures.value=Lr(this.field.structures.geometry),this.scene.add(this.field)),e.appendChild(this.renderer.domElement),this.controls=new pa(this.camera,this.renderer.domElement),this.controls.enableDamping=!0,this.controls.dampingFactor=.08,this.controls.enablePan=!1,this.controls.minDistance=12,this.controls.maxDistance=240,this.controls.minPolarAngle=.08,this.controls.maxPolarAngle=Math.PI-.08,this.controls.rotateSpeed=.65,this.controls.enableZoom=!1,this.director=new xc(this.camera,this.controls,t?he:He),this.scene.fog=new Pn(10468816,195e-7),this.scene.add(new _s(14675967,7035450,1.6));const n=new hi(16773584,3);n.position.copy(Q),this.scene.add(n),this.scene.add(new zn(11388636,1)),this.tracerGeometry.setAttribute("position",new V(this.tracerPositions,3)),this.tracerLines=new ns(this.tracerGeometry,this.tracerMaterial),this.tracerLines.frustumCulled=!1,this.scene.add(this.tracerLines),t&&this.scene.add(this.course=new xo),this.scene.add(this.effectGroup),this.createSky(),this.createTerrain(),this.resize(),addEventListener("resize",this.onResize),typeof ResizeObserver<"u"&&(this.resizeObserver=new ResizeObserver(()=>this.resize()),this.resizeObserver.observe(e)),this.watchPixelRatio();const o=this.renderer.domElement;o.addEventListener("webglcontextlost",this.onContextLost),o.addEventListener("webglcontextrestored",this.onContextRestored)}host;renderer;scene=new rs;camera=new ui(55,1,.3,4e5);controls;director;clouds;ground;preview=!1;stage;reducedMotion;stageWidth=0;stageHeight=0;crop={view:Ne,offsetX:0,offsetY:0};clearInspection;bearing=1.02;elevation=.165;dragEvents=new AbortController;lastStill;damage=new Map;prepared=new Map;aftermathClock;cameraTargets=new WeakMap;wingDetails=new WeakMap;stationMounts=new WeakMap;storeModels=new Fa(e=>e.traverse(t=>{t instanceof T&&t.material instanceof C&&Us(t.material,this.clouds,this.ground.shadow)}));storeModelVersion=0;itemMeshes=new Map;surfaces=new WeakMap;speedbrakes=new WeakMap;aircraftMeshes=new Map;tracerGeometry=new ne;tracerPositions=new Float32Array(is*6);tracerLines;effectGroup=new F;course;sky;plumes=new Map;muzzleFlashes=new Map;effects=[];lastFrameTime=-1/0;lastImpactTime=-1/0;damageTrail;lastSortieTime=0;smokeFrom=new Map;lastFlareSmokeTime=0;missileMeshes=[];flareSprites=[];drawnBursts=new Set;models=new Map;loading=new Set;followId="blue-1";tracerMaterial=new os({color:16765034,transparent:!0,opacity:.95,blending:nt,depthWrite:!1});puffTexture=Ac();aim9Materials=Pa();aim9Template=Ao(za(this.aim9Materials));missileFlameMaterial=new We({map:this.puffTexture,color:16761466,transparent:!0,blending:nt,depthWrite:!1});flareMaterial=new We({map:this.puffTexture,color:16773577,transparent:!0,blending:nt,depthWrite:!1});missileSmokeMaterial=new We({map:this.puffTexture,color:15000286,transparent:!0,opacity:.5,depthWrite:!1});sparkMaterial=new We({map:this.puffTexture,color:16757335,transparent:!0,blending:nt,depthWrite:!1});smokeMaterial=new We({map:this.puffTexture,color:7169376,transparent:!0,opacity:.3,depthWrite:!1});onResize=()=>this.resize();resizeObserver;resolution=new Ps;flightPixels;scenerySize;pinnedScale=Sc();pixelRatioQuery;field;async loadModel(e){if(!(this.models.has(e.id)||this.loading.has(e.id))){if(!e.model){this.models.set(e.id,jt(e,qs(e))),this.lastStill=void 0;return}this.loading.add(e.id);try{const t=await new Ci().loadAsync(e.model);if(this.dragEvents.signal.aborted)return;const s=vc(t.scene);s.traverse(n=>{if(!(n instanceof T))return;const o=n.material;o instanceof C&&(o.map&&(o.map.anisotropy=Math.min(4,this.renderer.capabilities.getMaxAnisotropy())),Us(o,this.clouds,this.ground.shadow))}),s.rotation.y=(e.modelYawDeg??0)*Math.PI/180,this.models.set(e.id,jt(e,s))}catch{this.models.set(e.id,jt(e,qs(e)))}finally{this.loading.delete(e.id),this.lastStill=void 0}}}setFollow(e){this.lastStill=void 0,this.followId=e,this.director.reset()}beginFlight(e){this.lastStill=void 0,this.aftermathClock=void 0,this.director.stopInspecting(),this.director.reset(),this.resetEffects(),this.lastSortieTime=e;for(const t of this.damage.values())t.dispose();this.damage.clear()}showHangar(e){this.stage=e,this.reducedMotion=matchMedia("(prefers-reduced-motion: reduce)"),this.controls.enabled=!1,this.resizeObserver?.observe(e),this.showPreview(),this.scene.add(new _s(16775924,9142644,1.12)),this.clearInspection=_o(e,this.dragEvents.signal,(t,s)=>{this.bearing-=t*.008,this.elevation=j.clamp(this.elevation+s*.004,-.38,1.05),this.lastStill=void 0},(t,s)=>{this.crop.view=t,s&&(this.bearing=1.02,this.elevation=.165),this.lastStill=void 0})}showPreview(){this.preview=!0,this.resize()}get wreckMotion(){const e=this.damage.get(this.followId),t=e?.disabled;if(t)return{speed:t.velocity.length(),impacted:!1,severity:0,power:t.engine.fuelKg?t.damage.subsystems.engine*Math.min(1,t.engine.power):0};if(e?.wreck)return{speed:e.wreck.velocity.length(),impacted:e.wreck.impacted,severity:e.impactSeverity,power:0}}setView(e){this.lastStill=void 0,this.director.setView(e)}setMouseSteering(e){this.director.setMouseSteering(e)}orbitBy(e,t){this.director.orbitBy(e,t)}holdLook(e,t,s){this.director.holdLook(e,t,s)}zoomBy(e){this.director.zoomBy(e)}resetView(){this.director.resetView()}get viewMode(){return this.director.mode}createSky(){this.sky=new T(new _t(4e4,48,32),Lo()),this.camera.layers.enable(Oe),this.sky.layers.set(Oe),this.sky.frustumCulled=!1,this.sky.renderOrder=-1,this.scene.add(this.sky)}createTerrain(){const e=this.field?io:no,t=new ri(Te*.48,26e4,96,28).rotateX(-Math.PI/2),s=Js(t,e),n=l=>{if(!l)return;const d=new T(l,this.ground.terrain);d.layers.set(Oe),this.scene.add(d)};n(s);const o=xi,i=vi,r=Te/o;for(let l=0;l<o;l+=1)for(let d=0;d<o;d+=1){const h=(d+.5)*r-Te/2,u=(l+.5)*r-Te/2,f=new Xt(r,r,i,i).rotateX(-Math.PI/2).translate(h,0,u);n(Js(f,e,this.ground.recordDepth))}const c=new T(new Xt(2,2),this.ground.water);c.layers.set(Oe),c.frustumCulled=!1,c.renderOrder=1,this.scene.add(c)}ensureAircraft(e){for(const t of e.aircraft){const s=$(t.airframe),n=this.aircraftMeshes.get(t.id);if(n?.userData.airframe===s.id)continue;const o=this.models.get(s.id);if(!o){this.loadModel(s);continue}if(n){this.clearInspection?.(),this.damage.get(t.id)?.dispose(),this.damage.delete(t.id),this.prepared.get(t.id)?.dispose(),this.prepared.delete(t.id);for(const l of n.children)l instanceof T&&l.name==="carrier"&&l.geometry.dispose(),l.name==="landing-gear"&&l.traverse(d=>{d instanceof T&&(d.geometry.dispose(),d.material.dispose())});this.scene.remove(n),this.aircraftMeshes.delete(t.id)}const i=o.clone(!0);i.userData.airframe=s.id,i.name=t.id,this.cameraTargets.set(i,Za(i));const r=ko(i,s.id);r&&this.speedbrakes.set(i,r);const c=So(i,s);c&&this.surfaces.set(i,c),this.wingDetails.set(i,Tc(i,s,this.aim9Template)),this.stationMounts.set(i,Oa(i,s,this.storeModels)),this.aircraftMeshes.set(t.id,i),this.scene.add(i)}}render(e,t,s=!1){if(this.contextLost)return;const n=s||this.preview;if(this.storeModelVersion!==this.storeModels.version&&(this.storeModelVersion=this.storeModels.version,this.lastStill=void 0),n&&e===this.lastStill){this.resolution.pause();return}s?this.resolution.pause():!this.reducedMotion?.matches&&this.resolution.sample(performance.now(),devicePixelRatio,this.pinnedScale!==void 0,this.flightPixels)&&this.resize(),this.lastStill=n?e:void 0;const o=!!t&&!!e.aircraft.find(h=>h.id===this.followId)?.loss,i=o&&t==="hold"&&this.aftermathClock!==void 0;if(o){const h=performance.now(),u=this.aftermathClock??={previous:h,elapsed:0};t==="watch"&&(u.elapsed+=Math.min(.1,(h-u.previous)/1e3)),u.previous=h,e={...e,time:e.time+u.elapsed,tracers:[],missiles:[],flares:[],impacts:u.elapsed||e.aircraft.some(f=>f.id===this.followId&&f.loss==="impact")?[]:e.impacts,bursts:u.elapsed?[]:e.bursts}}else this.aftermathClock&&(this.aftermathClock=void 0,this.director.stopInspecting(),this.resetEffects());e.time<this.lastFrameTime&&(e.time===0||e.time+.4<this.lastFrameTime)&&(this.resetEffects(),this.lastSortieTime=e.time),this.lastFrameTime=e.time,this.ensureAircraft(e);let r=!this.stage&&!this.preview&&!o;for(const h of e.aircraft){const u=this.aircraftMeshes.get(h.id);if(!u||u.userData.airframe!==$(h.airframe).id)continue;this.speedbrakes.get(u)?.(h.airbrakeTicks??0),this.surfaces.get(u)?.(h.surfaces),u.position.fromArray(h.position),u.quaternion.fromArray(h.orientation);const f=o&&h.id===this.followId;u.visible=h.alive||!!h.loss,this.aftermathClock&&!f&&h.velocity&&u.position.addScaledVector(new w().fromArray(h.velocity),this.aftermathClock.elapsed);let p=this.damage.get(h.id);if(p&&(!h.condition&&!f||p.stale(h,u,e.time,f))&&(p.dispose(),this.damage.delete(h.id),p=void 0),!p&&(h.condition||f))p=new rr(u,this.effectGroup,h,e.time,this.field?he:He,this.prepared.get(h.id)),this.prepared.delete(h.id),this.damage.set(h.id,p);else if(!p&&r){let x=this.prepared.get(h.id);x||(x=new Li(u.children[0],$(h.airframe),!0),this.prepared.set(h.id,x)),r=x.prepare(.65)}const g=p?.impactTime;if(p?.update(h,e.time,f),p?.impactTime!==void 0&&g===void 0){const x=p.impactSeverity;x>.1&&this.addEffect(this.sparkMaterial,u.position,e.time,{life:.58,grow:3,size:8*x,peak:.92*x}),this.addEffect(this.smokeMaterial,u.position,e.time,{life:1+4*x,grow:2+2*x,size:1+8*x,peak:.14+.54*x})}const y=this.stationMounts.get(u)?.(f?void 0:h.stations,p?.separated);this.wingDetails.get(u)?.(f||y?void 0:h.rails,p?.separated);const m=p?.disabled;this.stage||this.updatePlume(m?{...h,alive:!0,afterburner:m.engine.afterburner,fuelKg:m.engine.fuelKg,condition:gt(m.damage)}:h,e.time),this.updateMuzzleFlash(h,u,e.time)}if(this.renderer.info.reset(),e.sortie&&this.field){const h=this.aircraftMeshes.get("blue-1"),u=this.damage.get("blue-1");this.field.update(e.sortie,h,u?.impactTime!==void 0,u?.separated.has("nose"));for(const f of e.sortie.vehicles){if(f.kind==="Ring"||f.cleared===void 0||f.cleared<=this.lastSortieTime||f.cleared>e.time)continue;const p=new w(f.x,f.y+4,f.z);this.addEffect(this.sparkMaterial,p,e.time,{life:.7,grow:2.5,size:16,peak:1}),this.addEffect(this.smokeMaterial,p,e.time,{life:6,grow:3.6,size:18,peak:.9})}this.lastSortieTime=e.time}this.course?.update(o?void 0:e.sortie),this.spawnEffects(e),this.drawMissiles(e),this.drawItems(e),this.drawFlares(e),this.drawBursts(e),this.ageEffects(e.time);let c=0;for(const h of e.tracers){if(c>=is*6)break;const[u,f,p]=h.from,[g,y,m]=h.to;(u-g)**2+(f-y)**2+(p-m)**2<.25||(this.tracerPositions[c++]=u,this.tracerPositions[c++]=f,this.tracerPositions[c++]=p,this.tracerPositions[c++]=g,this.tracerPositions[c++]=y,this.tracerPositions[c++]=m)}this.tracerGeometry.setDrawRange(0,c/3),this.tracerGeometry.attributes.position.needsUpdate=!0;const l=this.aircraftMeshes.get(this.field?"blue-1":this.followId),d=l?.visible?l:void 0;i||this.positionCamera(e),this.ground.shadow.update(this.renderer,d,this.camera.position),this.sky?.position.copy(this.camera.position),this.ground.seconds.value=e.time,this.clouds.render(this.scene,this.camera,e.time,this.pinnedScale??this.resolution.scale,this.scenerySize)}positionCamera(e){const t=e.aircraft.find(r=>r.id===this.followId)??e.aircraft[0];if(!t)return;const s=this.aircraftMeshes.get(t.id);if(this.aftermathClock&&s){this.director.inspectWreck(t,s.position,this.field?he:He);return}if(this.stage){this.camera.rotation.set(-this.elevation,wi(e.time)+this.bearing,0,"YXZ"),s?po(this.camera,s,this.stageWidth,this.stageHeight,this.camera.view.fullHeight,this.crop):this.camera.position.fromArray(t.position);return}const n=s?this.cameraTargets.get(s)():new w().fromArray(t.position);if(this.preview){const r=this.camera.aspect*(this.host.clientWidth>720?.48:1),c=$(t.airframe).geometry.lengthM*Math.max(.98,.72/r),l=new ie().fromArray(t.orientation);this.camera.position.set(.73,.46,.83).multiplyScalar(c).applyQuaternion(l).add(n),this.camera.up.set(0,1,0).applyQuaternion(l),this.camera.lookAt(n);return}const o=e.aircraft.find(r=>r.id!==t.id),i=o?new w().fromArray(o.position):e.sortie?new w().copy(Xn(e.sortie,t.position[2])):void 0;if(this.director.update(t,n,i)&&s&&(s.visible=!1),this.field){const r=this.camera.position;r.y=Math.max(r.y,he(r.x,r.z)+1)}}updatePlume(e,t){const s=$(e.airframe);let n=this.plumes.get(e.id);if(!n||n.length!==s.nozzles.length||n[0]?.userData.airframe!==s.id){for(const r of n??[])r.dispose();n=s.nozzles.map((r,c)=>{const l=new Ia(s.nozzleRadiusM,this.clouds.noise,c*.37,s.id);return l.userData.airframe=s.id,this.effectGroup.add(l),l}),this.plumes.set(e.id,n)}const o=e.alive&&(e.fuelKg??1)>0&&(e.condition?.[3]??1)>.02,i=o&&e.afterburner===!0;n.forEach((r,c)=>{if(r.update(t,i,o),!o)return;const l=this.aircraftMeshes.get(e.id);r.quaternion.copy(l.quaternion),r.position.copy(l.position).add(wt(Se(s,s.nozzles[c])).applyQuaternion(r.quaternion))})}updateMuzzleFlash(e,t,s){let n=this.muzzleFlashes.get(e.id);if(!e.muzzle||this.stage){n&&(n.visible=!1);return}n||(n=new ot(this.missileFlameMaterial),this.effectGroup.add(n),this.muzzleFlashes.set(e.id,n));const o=$(e.airframe),[i,r,c]=Se(o,e.muzzle),l=.55+.45*Math.abs(Math.sin(s*913.7+i*40));n.visible=!0,n.scale.setScalar(o.gun.projectileDiameterM*42*l),n.position.copy(t.position).add(wt([i,r,c+.35]).applyQuaternion(t.quaternion))}resetEffects(){for(const e of this.effects)e.mesh.removeFromParent(),e.mesh.material.dispose();this.effects.length=0,this.drawnBursts.clear(),this.smokeFrom.clear(),this.damageTrail?.reset(),this.lastSortieTime=this.lastFlareSmokeTime=0,this.lastFrameTime=this.lastImpactTime=-1/0}spawnEffects(e){if(e.impacts?.length&&this.lastImpactTime!==e.time){this.lastImpactTime=e.time;for(const[t,s,n,o]of e.impacts){if(o===void 0){this.addEffect(this.sparkMaterial,[t,s,n],e.time,{life:.55,grow:9,size:3,peak:.9});continue}this.addEffect(this.sparkMaterial,[t,s+o*.3,n],e.time,{life:.7+o*.015,grow:2.4,size:o*1.2,peak:1}),this.addEffect(this.smokeMaterial,[t,s+o*.5,n],e.time,{life:6+o*.2,grow:1.8,size:o*1.8,peak:.9,rise:o*.25})}}this.damageTrail?.update(e.time);for(const t of e.aircraft){const s=this.damage.get(t.id);if(!s)continue;const n=s.disabled?gt(s.disabled.damage):t.condition,o=s.impactTime!==void 0,i=o?Math.exp(-(e.time-s.impactTime)/8):1,r=Math.max(n?.[7]??0,s.broken?.83:0,.9*s.impactSeverity)*i,c=!!n?.[6]&&(s.disabled?.engine.fuelKg??t.fuelKg??1)>0;if(i<.02||r<.01&&!c)continue;this.damageTrail||(this.damageTrail=new Mo(this.clouds.noise),this.effectGroup.add(this.damageTrail),this.damageTrail.update(e.time));const l=o||s.broken?"body":r>.02||!n?"aft":vo(n),d=s.sections.emitter(l);this.damageTrail.emit(t.id,d,e.time,r,.12*i+.55*r,o);const h=s.separated.get("aft");h&&r>.35&&!h.impacted&&this.damageTrail.emit(t.id+"-aft",h.position,e.time,r*.72,.35*r,!1)}}addEffect(e,t,s,n){if(this.effects.length>=Rc)return;const o=new ot(e.clone());Array.isArray(t)?o.position.fromArray(t):o.position.copy(t),o.scale.setScalar(n.size),n.rise&&(o.userData.startHeight=o.position.y),this.effectGroup.add(o),this.effects.push({mesh:o,born:s,...n})}drawItems(e){const t=e.sortie?.items??[],s=new w(0,0,1),n=new Set;for(const o of t){n.add(o.id);let i=this.itemMeshes.get(o.id);if(!i){if(i=o.kind==="rocket"?Mc(o.store):this.storeModels.part("stores",o.store),!i)continue;this.itemMeshes.set(o.id,i),this.scene.add(i)}i.position.copy(o.position);const r=o.velocity.length();r>1&&i.quaternion.setFromUnitVectors(s,o.velocity.clone().divideScalar(r))}for(const[o,i]of this.itemMeshes)n.has(o)||(this.scene.remove(i),this.itemMeshes.delete(o))}missileMesh(e,t){let s=this.missileMeshes[e];if(s&&s.userData.kind===t)return s;if(s&&t&&oo(t)){const o=this.storeModels.part("stores",t);return o&&(s.children.filter(i=>i.name!=="flame").forEach(i=>s.remove(i)),s.add(o),s.userData.kind=t),s}if(s)return s;s=new F,s.add(this.aim9Template.clone(!0));const n=new ot(this.missileFlameMaterial);return n.name="flame",n.position.z=-Ui/2-.5,n.scale.setScalar(1.6),s.add(n),this.scene.add(s),this.missileMeshes[e]=s,s}drawMissiles(e){const t=e.missiles??[],s=new w(0,0,1),n=new Set;let o=Ec;t.forEach((i,r)=>{const c=this.missileMesh(r,i.kind);c.visible=!0,c.position.fromArray(i.position);const l=new w().fromArray(i.velocity),d=l.length();d>1&&c.quaternion.setFromUnitVectors(s,l.clone().divideScalar(d));const h=c.getObjectByName("flame");h&&(h.visible=i.motor,h.scale.setScalar(1.3+Math.random()*.7)),n.add(i.id);const u=new w().fromArray(i.position),f=this.smokeFrom.get(i.id),p=f&&e.time>f.time&&u.distanceTo(f.position)<d*(e.time-f.time)*1.5+50;if(i.motor&&f&&p){const g=u.clone().sub(f.position),y=g.length(),m=Math.min(Math.floor(y/Vt),o);for(let x=1;x<=m;x+=1){const v=x*Vt/y;this.addEffect(this.missileSmokeMaterial,f.position.clone().addScaledVector(g,v),f.time+(e.time-f.time)*v,{life:6,grow:4,size:3.5,peak:.6})}if(o-=m,m>0){const x=m*Vt/y;f.position.addScaledVector(g,x),f.time+=(e.time-f.time)*x}}else this.smokeFrom.set(i.id,{position:u,time:e.time})});for(const i of this.smokeFrom.keys())n.has(i)||this.smokeFrom.delete(i);for(let i=t.length;i<this.missileMeshes.length;i+=1)this.missileMeshes[i].visible=!1}drawFlares(e){const t=e.flares??[],s=e.time-this.lastFlareSmokeTime>=kc||e.time<this.lastFlareSmokeTime;s&&(this.lastFlareSmokeTime=e.time),t.forEach((n,o)=>{let i=this.flareSprites[o];i||(i=new ot(this.flareMaterial),this.effectGroup.add(i),this.flareSprites[o]=i),i.visible=!0,i.position.fromArray(n),i.scale.setScalar(5+Math.random()*3),s&&this.addEffect(this.smokeMaterial,n,e.time,{life:2.4,grow:3,size:2,peak:.28})});for(let n=t.length;n<this.flareSprites.length;n+=1)this.flareSprites[n].visible=!1}drawBursts(e){for(const t of e.bursts??[]){const s=`${t.time.toFixed(3)}:${t.position.map(o=>o.toFixed(0)).join(",")}`;if(this.drawnBursts.has(s))continue;this.drawnBursts.add(s),this.drawnBursts.size>64&&this.drawnBursts.delete(this.drawnBursts.values().next().value);const n=t.kind==="warhead";this.addEffect(this.sparkMaterial,t.position,e.time,{life:n?.8:.5,grow:n?6:3,size:n?7:3,peak:1}),this.addEffect(this.smokeMaterial,t.position,e.time,{life:n?5:3,grow:n?4:2.5,size:n?9:4,peak:.55})}}ageEffects(e){for(let t=this.effects.length-1;t>=0;t--){const s=this.effects[t],n=e-s.born;if(n<0||n>s.life){this.effectGroup.remove(s.mesh),s.mesh.material.dispose(),this.effects.splice(t,1);continue}s.rise&&(s.mesh.position.y=s.mesh.userData.startHeight+n*s.rise);const o=n/s.life;s.mesh.scale.setScalar(s.size*(1+o*s.grow)),s.mesh.material.opacity=(1-o)*s.peak}}get stats(){return{frameTimeMs:this.resolution.frameTimeMs,renderScale:this.resolution.scale,drawCalls:this.renderer.info.render.calls,triangles:this.renderer.info.render.triangles,programs:this.renderer.info.programs?.length??0}}project(e){const t=e.clone().project(this.camera),s=e.clone().sub(this.camera.position),n=new w;return this.camera.getWorldDirection(n),{x:(t.x+1)/2,y:(1-t.y)/2,behind:s.dot(n)<=0}}getFollowFraming(){const e=this.aircraftMeshes.get(this.followId);if(!e)return;e.updateMatrixWorld(!0),this.camera.updateMatrixWorld(!0);let t=1/0,s=-1/0,n=1/0,o=-1/0;const i=new w;if(e.traverse(l=>{if(!(l instanceof T))return;const d=l.geometry.attributes.position;if(d)for(let h=0;h<d.count;h++)i.fromBufferAttribute(d,h).applyMatrix4(l.matrixWorld).project(this.camera),t=Math.min(t,i.x),s=Math.max(s,i.x),n=Math.min(n,i.y),o=Math.max(o,i.y)}),!Number.isFinite(t))return;const r=(t+s)/2,c=(n+o)/2;return{distanceM:this.camera.position.distanceTo(e.position),x:(r+1)/2,y:(1-c)/2,minX:(t+1)/2,maxX:(s+1)/2,minY:(1-o)/2,maxY:(1-n)/2}}dispose(){for(const o of this.damage.values())o.dispose();this.damage.clear(),this.damageTrail?.dispose();for(const o of this.prepared.values())o.dispose();this.prepared.clear();for(const o of this.effects)o.mesh.geometry.dispose(),o.mesh.material.dispose();this.effects.length=0,this.aim9Template.traverse(o=>{o instanceof T&&o.geometry.dispose()});for(const o of Object.values(this.aim9Materials))o.dispose();this.dragEvents.abort(),this.controls.dispose();const e=new Set,t=new Set,s=new Set,n=o=>{if(o instanceof T||o instanceof bt){o instanceof cs&&o.dispose(),t.add(o.geometry);for(const i of[o.material].flat()){e.add(i);for(const r of Object.values(i))r instanceof Zt&&s.add(r)}}};this.field?.traverse(n);for(const o of this.models.values())o.traverse(n);for(const o of this.aircraftMeshes.values())o.traverse(n);for(const o of s)o.dispose();for(const o of e)o.dispose();for(const o of t)o.dispose();for(const o of this.plumes.values())for(const i of o)i.dispose();this.course?.dispose(),this.tracerGeometry.dispose(),this.tracerMaterial.dispose(),this.puffTexture.dispose(),this.sparkMaterial.dispose(),this.smokeMaterial.dispose(),this.flareMaterial.dispose(),this.missileFlameMaterial.dispose(),this.missileSmokeMaterial.dispose(),this.ground.dispose(),this.clouds.dispose(),this.renderer.dispose(),this.renderer.domElement.remove(),this.renderer.domElement.removeEventListener("webglcontextlost",this.onContextLost),this.renderer.domElement.removeEventListener("webglcontextrestored",this.onContextRestored),this.resizeObserver?.disconnect(),this.pixelRatioQuery?.removeEventListener("change",this.onPixelRatioChange),removeEventListener("resize",this.onResize)}watchPixelRatio(){typeof matchMedia>"u"||(this.pixelRatioQuery?.removeEventListener("change",this.onPixelRatioChange),this.pixelRatioQuery=matchMedia(`(resolution: ${devicePixelRatio}dppx)`),this.pixelRatioQuery.addEventListener("change",this.onPixelRatioChange))}contextLost=!1;onContextLost=e=>{e.preventDefault(),this.contextLost=!0};onContextRestored=()=>{this.contextLost=!1,this.lastStill=void 0,this.ground.shadow.invalidate(),this.resize()};onPixelRatioChange=()=>{this.resolution=new Ps,this.resize(),this.watchPixelRatio()};resize(){this.lastStill=void 0;const e=this.host.clientWidth,t=this.host.clientHeight;if(e<=0||t<=0)return;const s=this.pinnedScale??this.resolution.scale,n=Math.max(.5,Math.min(Math.min(devicePixelRatio,2)*s,2)),o=this.pinnedScale===void 0,i=this.flightPixels=o&&!this.stage?this.resolution.flightPixels(e,t,n):void 0,r=o&&this.stage?yo(e,t,n):i?.output??n;if(this.scenerySize=i&&i.output>i.scenery?new P(Math.max(1,Math.floor(e*i.scenery)),Math.max(1,Math.floor(t*i.scenery))):void 0,this.renderer.setDrawingBufferSize(e,t,r),this.director.setViewport(e,t),this.camera.aspect=e/t,this.stage){const c=this.stage.getBoundingClientRect();this.stageWidth=Math.max(1,c.width),this.stageHeight=Math.max(1,c.height);const l=this.host.getBoundingClientRect();this.camera.fov=mo(this.stageWidth,Math.max(t,window.innerHeight)),go(this.camera,e,t,window.innerHeight,c.left-l.left+c.width/2,c.top-l.top+c.height/2),this.crop.offsetX=this.camera.view.offsetX,this.crop.offsetY=this.camera.view.offsetY}else if(this.preview){const c=e>720?Math.min(e*.27,292):0;this.camera.setViewOffset(e,t,-c,0,e,t)}this.camera.updateProjectionMatrix()}}function Oc({sortie:a=!1,paused:e=!1,aftermath:t,snapshotRef:s,followId:n,onReady:o}){const i=ve.useRef(null),r=ve.useRef(void 0),c=ve.useRef(e);c.current=e;const l=ve.useRef(t);l.current=t;const d=ve.useRef(o);return d.current=o,ve.useEffect(()=>{if(!i.current)return;const h=new Ic(i.current,a);r.current=h;let u=0,f=!0;const p=()=>{f&&(f=!1,d.current?.(h));const g=s.current;g&&h.render(g,l.current,c.current),u=requestAnimationFrame(p)};return u=requestAnimationFrame(p),()=>{cancelAnimationFrame(u),h.dispose(),r.current=void 0}},[s,a]),ve.useEffect(()=>{r.current?.setFollow(n)},[n]),Gi.jsx("div",{id:"viewport",ref:i})}export{To as C,qa as T,Oc as V,Nc as a,_c as b,wi as h,wc as r,Fc as s,Da as v};
