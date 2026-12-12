import {tr,language} from './locale.mjs';
import {h,button,color,kindName,row,empty} from './ui.mjs';

const structural=new Set(['declares','exports','imports','reexports','mounts_router']);
export const usable=(r,s)=>(s.showType||!r.typeOnly)&&(s.showInferred||r.provenance!=='inferred');
function svg(tag,attrs={},content=''){
  const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for(const [k,v] of Object.entries(attrs))el.setAttribute(k,String(v));
  if(content)el.textContent=content;return el;
}
function neighborhood(b,s) {
  const all=b.relations.filter(r=>usable(r,s)),entityById=new Map(b.entities.map(e=>[e.id,e]));
  const anchor=entityById.get(s.anchor)||entityById.get(b.relations.find(r=>r.id===s.anchor)?.source)||b.entities[0];
  if(!anchor)return {groups:[],edges:[]};
  let pool=all.filter(r=>!structural.has(r.kind));
  if(s.layer==='files') {
    const nodes=b.entities.filter(e=>e.kind==='file' && (!s.folder || (e.path.includes('/')?e.path.split('/')[0]:'(root)')===s.folder));
    const p=nodes.find(e=>e.path===anchor.path)||nodes[0];
    const neighbors=new Set([p?.id]);
    const links=all.filter(r=>['imports','reexports'].includes(r.kind)&&entityById.get(r.target)?.kind==='file');
    for(const r of links) if(r.source===p?.id||r.target===p?.id){neighbors.add(r.source);neighbors.add(r.target);}
    for(const e of nodes)if(neighbors.size<20)neighbors.add(e.id);
    const visible=nodes.filter(e=>neighbors.has(e.id)).slice(0,24);
    const ids=new Set(visible.map(e=>e.id));
    return {groups:Array.from({length:Math.ceil(visible.length/3)},(_,i)=>visible.slice(i*3,i*3+3)),edges:links.filter(r=>ids.has(r.source)&&ids.has(r.target))};
  }
  if(anchor.kind==='file'||!pool.some(r=>r.source===anchor.id||r.target===anchor.id))pool=all;
  const level=new Map([[anchor.id,0]]),queue=[[anchor.id,0,0]];
  for(let i=0;i<queue.length;i++){
    const [id,rank,d]=queue[i];if(d===2)continue;
    for(const r of pool){
      if(r.source!==id && r.target!==id)continue;
      const outgoing=r.source===id, next=outgoing?r.target:r.source;
      if(!level.has(next)&&level.size<18){const v=rank+(outgoing?1:-1);level.set(next,v);queue.push([next,v,d+1]);}
    }
  }
  const ranks=[...new Set(level.values())].sort((a,b)=>a-b);
  const groups=[];
  for(const k of ranks){const nodes=[...level].filter(([,v])=>v===k).map(([id])=>entityById.get(id));for(let i=0;i<nodes.length;i+=4)groups.push(nodes.slice(i,i+4));}
  return {groups,edges:pool.filter(r=>level.has(r.source)&&level.has(r.target))};
}
const shortKind={http_endpoint:'ENDPOINT',http_request:'REQUEST',external_dependency:'PACKAGE'};
const glyph={http_endpoint:'⇄',http_request:'↗',function:'ƒ',component:'◇',file:'≡',variable:'v',type:'T',class:'C',external_dependency:'⬡'};
const trim=(s,n)=>s.length<=n?s:s.slice(0,n-1)+'…';
export function drawMap(b,s,select) {
  const {groups,edges}=neighborhood(b,s),nodes=groups.flat();
  const names=new Map(b.entities.map(e=>[e.id,e.label])),overlays=new Map(b.overlays.map(o=>[o.target,o]));
  if(s.list) {
    return h('div',{class:'list'},h('div',{class:'section-label'},tr('Visible components')),nodes.map(e=>row(overlays.get(e.id)?.label||e.label,kindName(e.kind),()=>select(e.id),s.selected===e.id)),h('div',{class:'section-label'},tr('Visible relations')),edges.map(r=>row(names.get(r.source)+' → '+names.get(r.target),kindName(r.kind),()=>select(r.id),r.id===s.selected)),!nodes.length&&empty(tr('No parsed symbols in this snapshot.')));
  }
  const w=Math.max(502,Math.max(...groups.map(g=>g.length),1)*183+20),height=Math.max(390,groups.length*110+36);
  const box=h('div',{class:'canvas-area'}),canvas=svg('svg',{class:'map-svg',role:'group','aria-label':tr('Interactive code map')});
  const defs=svg('defs');
  for(const [name,fill] of [['static','#7b9e8e'],['inferred','#d5ad72']]){
    const marker=svg('marker',{id:'arrow-'+name,viewBox:'0 0 10 10',refX:9,refY:5,markerWidth:6,markerHeight:6,orient:'auto-start-reverse'});
    marker.append(svg('path',{d:'M 0 0 L 10 5 L 0 10 z',fill}));defs.append(marker);
  }
  canvas.append(defs);
  const coords=new Map();
  groups.forEach((g,iy)=>g.forEach((e,ix)=>coords.set(e.id,{x:w/2+(ix-(g.length-1)/2)*183,y:height/2+(iy-(groups.length-1)/2)*110})));
  const act=(g,id)=>{g.addEventListener('click',ev=>{ev.stopPropagation();select(id);});g.addEventListener('keydown',ev=>{if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();select(id);}});};
  for(const r of edges){
    const a=coords.get(r.source),z=coords.get(r.target);
    const down=z.y>=a.y?1:-1, y=a.y+down*26,ey=z.y-down*27,mid=(y+ey)/2;
    const d=a.y===z.y?'M'+a.x+' '+y+' Q'+((a.x+z.x)/2+30)+' '+(y+42)+' '+z.x+' '+y:'M'+a.x+' '+y+' C'+a.x+' '+mid+' '+z.x+' '+mid+' '+z.x+' '+ey;
    const g=svg('g',{class:'map-edge '+r.provenance+(r.id===s.selected?' selected':''),role:'button',tabindex:0,'aria-label':kindName(r.kind)+' '+tr('from')+' '+ names.get(r.source)+' '+tr('to')+' '+names.get(r.target)});
    g.append(svg('path',{d,stroke:'transparent','stroke-width':14,fill:'none'}),svg('path',{class:'wire',d,'marker-end':'url(#arrow-'+r.provenance+')'}));
    const mark=s.deltaMarks?.get(r.id), edgeLabel=(mark?(mark==='added'?'+ ':mark==='removed'?'− ':'~ '):'')+kindName(r.kind), width=edgeLabel.length*6+10;
    const lx=a.x===z.x?a.x+width/2+9:a.x+(z.x-a.x)*.8, ly=a.y===z.y?y+22:mid-4;
    g.append(svg('rect',{x:lx-width/2,y:ly-10,width,height:15,rx:3,fill:'#141a1b'}),svg('text',{x:lx,y:ly,'text-anchor':'middle'},edgeLabel));
    act(g,r.id);canvas.append(g);
  }
  for(const e of nodes) {
    const p=coords.get(e.id),label=overlays.get(e.id)?.label||e.label,c=color(e.kind);
    const g=svg('g',{class:'map-node'+(e.id===s.selected?' selected':''),transform:'translate('+(p.x-85)+' '+(p.y-26)+')',role:'button',tabindex:0,'aria-label':kindName(e.kind)+' '+label});
    g.append(svg('title',{},label+' · '+e.path),svg('rect',{class:'frame',width:170,height:52,rx:8}),svg('rect',{x:10,y:11,width:26,height:29,fill:c,opacity:0.12,rx:5}),svg('text',{x:23,y:31,'text-anchor':'middle',style:'fill:'+c+';font-size:17px'},glyph[e.kind]||'·'),svg('text',{class:'type',x:43,y:19},language()==='vi'?kindName(e.kind).toLocaleUpperCase('vi'):shortKind[e.kind]||e.kind.toUpperCase()),svg('text',{class:'name',x:43,y:37,style:label.length>15?'font-size:10.5px':''},trim(label,20)));
    if(s.deltaMarks?.has(e.id)){const mark=s.deltaMarks.get(e.id);g.append(svg('text',{x:163,y:13,'text-anchor':'end',style:'fill:#f0bb68;font-size:14px'},mark==='added'?'+':mark==='removed'?'−':'~'));}
    act(g,e.id);canvas.append(g);
  }
  const redraw=()=>{
    const v=s.viewport||{z:1,x:0,y:0};
    canvas.setAttribute('viewBox',[(w-w/v.z)/2+v.x,(height-height/v.z)/2+v.y,w/v.z,height/v.z].join(' '));
  };
  const zoom=factor=>{s.viewport.z=Math.min(4,Math.max(.4,s.viewport.z*factor));redraw();};
  let start=null;
  canvas.onpointerdown=e=>{if(e.target===canvas){start={x:e.clientX,y:e.clientY,px:s.viewport.x,py:s.viewport.y};canvas.setPointerCapture(e.pointerId);}};
  canvas.onpointermove=e=>{if(start){const factor=Math.max(w/canvas.clientWidth,height/canvas.clientHeight)/s.viewport.z;s.viewport.x=start.px-(e.clientX-start.x)*factor;s.viewport.y=start.py-(e.clientY-start.y)*factor;redraw();}};
  canvas.onpointerup=canvas.onpointercancel=()=>{start=null;};
  canvas.addEventListener('wheel',e=>{e.preventDefault();zoom(e.deltaY<0?1.1:1/1.1);},{passive:false});redraw();
  box.append(canvas,h('div',{class:'zoom'},button('−',()=>zoom(.82),{'aria-label':tr('Zoom out')}),button('+',()=>zoom(1.22),{'aria-label':tr('Zoom in')}),button(tr('Fit'),()=>{s.viewport={z:1,x:0,y:0};redraw();})));
  return h('div',{style:'display:flex;flex:1;min-height:0;flex-direction:column'},box,h('div',{class:'map-caption'},h('span',{},nodes.length+tr(' nodes · ')+edges.length+tr(' relations')),h('span',{},tr('Drag to pan · Scroll to zoom'))));
}
