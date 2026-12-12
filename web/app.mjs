import {tr,language,selectLanguage} from './locale.mjs';
import { $,h,button,tag,row,field,empty,heading,modal,message,kindName,color,syntax,icon } from './ui.mjs';
import { api,local,sample,localSnapshot,validated } from './provider.mjs';
import { drawMap } from './map.mjs';
import { compare,lineDiff } from './shared/compare.mjs';
import { bundleLimit,exportReport,markdown,makeExcerpts,validateAuthored } from './shared/portable.mjs';

const tabs=['Overview','Code map','Walkthroughs','Changes'];
const labels={temperature:'Baseline · 70 °C','temperature-after':'Revised · 75 °C','temperature-comment':'Comment only',todo:'Todo API'};
const originLabel={'local-analysis':'Local analysis','reviewed-demo':'Sample project','imported-unverified':'Imported report — not re-analyzed'};
const cache=new Map(), opened=new Map();
let s={view:'Code map',selected:'',anchor:'',evidence:'',q:'',layer:'feature',showType:false,showInferred:true,list:false,filters:false,viewport:{z:1,x:0,y:0},closed:new Set(),step:0,story:'',base:'',diffPath:'',playing:false};
let active,versions=[],index,clock,job=null,comparison=null,loadNumber=0;
const report=()=>active.report;
const projectTitle=a=>a.sample?tr(a.report.title):a.project?.title||a.report.title;
const storyText=(a,story,text)=>a.sample && story?.revision===1?tr(text):text;
const display=o=>report().overlays.find(a=>a.target===o?.id)?.label||o?.label||kindName(o?.kind||'');
const brief=id=>id.slice(0,9);
const safe=fn=>async(...args)=>{try{await fn(...args);}catch(e){message(tr(e.message));if($('dialog').open){let note=$('modalError');if(!note){note=h('p',{id:'modalError',class:'warn',role:'alert'});$('modal').append(note);}note.textContent=tr(e.message);}}};
function lookups(){const b=report();index={objects:new Map([...b.entities,...b.relations].map(o=>[o.id,o])),evidence:new Map(b.evidence.map(v=>[v.id,v])),excerpts:new Map(b.sourceExcerpts.map(x=>[x.evidence,x]))};}
const obj=id=>index.objects.get(id),ev=id=>index.evidence.get(id);
function stop(){clearInterval(clock);s.playing=false;}
async function loadSample(key){if(!cache.has(key))cache.set(key,await sample(key));return cache.get(key);}
async function versionsFor(a) {
  if(a.project)return a.project.snapshots.map((x,i)=>({key:x.analysisId,name:tr('Snapshot ')+(i+1)+' · '+brief(x.snapshotId),get:()=>localSnapshot(a.project,x.analysisId)}));
  if(a.sample)return (a.sample==='todo'?['todo']:['temperature','temperature-after','temperature-comment']).map(key=>({key,name:tr(labels[key]),get:()=>loadSample(key)}));
  return [...opened].map(([key,v])=>({key,name:v.report.title+' · '+brief(v.report.snapshotId),get:()=>v}));
}
async function activate(a,keepView=false){
  ++loadNumber;stop();active=a;comparison=null;lookups();versions=await versionsFor(a);
  const b=report(),anchor=b.entities.find(e=>e.kind==='http_endpoint'&&e.label.startsWith('POST '))||b.entities.find(e=>e.kind==='function')||b.entities[0];
  Object.assign(s,{folder:'',deltaMarks:null,selected:anchor?.id||'',anchor:anchor?.id||'',evidence:anchor?.evidenceRefs[0]||'',story:b.stories[0]?.id||'',step:0,q:'',base:'',diffPath:'',closed:new Set(),viewport:{z:1,x:0,y:0}});
  if(!keepView)s.view='Code map';
  render();if(s.view==='Changes')await prepareCompare();if(s.view==='Walkthroughs')jump(0);
}
function choose(id,focus=false,ref=''){
  if(!obj(id))return;
  s.selected=id;s.evidence=ref||obj(id).evidenceRefs[0];
  if(focus){s.anchor=obj(id).source||id;s.viewport={z:1,x:0,y:0};}
  render();
}
function view(name){
  stop();s.view=name;
  if(name==='Walkthroughs'&&currentStory())jump(s.step);
  else render();
  if(name==='Changes')safe(prepareCompare)();
}
function render(){
  if(!active)return;
  const b=report();$('title').textContent=projectTitle(active);
  $('projectMenu').textContent=tr('Workspace  /  ')+projectTitle(active)+'  ⌄';
  $('origin').textContent=tr(originLabel[b.reportOrigin]);$('snapshot').replaceChildren(...versions.map(v=>h('option',{value:v.key},v.name)));
  $('snapshot').value=active.sample||active.reportKey||b.analysisId;
  $('nav').replaceChildren(...tabs.map(t=>button([icon(t),tr(t)],()=>view(t),{'aria-current':s.view===t?'page':null})));
  $('status').replaceChildren(h('span',{},h('span',{class:'dot'}),'  '+b.coverage.parsed+'/'+b.coverage.selected+tr(' source files parsed  ·  ')+b.coverage.errors+tr(' errors  ·  ')+b.coverage.skipped+tr(' skipped')),h('span',{},b.unresolvedReferences.length+tr(' unresolved references  ·  ')+brief(b.snapshotId)));
  explorer();inspector();center();
}
function explorer(){
  const b=report(),panel=$('explorer'),tree=h('div',{class:'tree'}),input=h('input',{id:'query',type:'search',placeholder:tr('Find file, symbol, story…'),'aria-label':tr('Search files, symbols and stories'),value:s.q});
  function content(){
    tree.replaceChildren();
    const q=s.q.toLowerCase();
    if(q){
      const matches=b.entities.filter(e=>(display(e)+' '+e.path).toLowerCase().includes(q));
      tree.append(heading(matches.length+tr(' components')),...matches.slice(0,70).map(e=>button([h('span',{class:'ft'},e.kind==='file'?'≡':'ƒ'),display(e)],()=>{s.view='Code map';choose(e.id,true);})));
      b.stories.filter(x=>storyText(active,x,x.title).toLowerCase().includes(q)).forEach(st=>tree.append(row(storyText(active,st,st.title),tr('story'),()=>{s.story=st.id;s.step=0;view('Walkthroughs');})));
      return;
    }
    if(s.view==='Walkthroughs'){
      tree.append(heading(tr('Walkthrough library')),...b.stories.map((st,i)=>row((i+1)+'. '+storyText(active,st,st.title),st.steps.length+tr(' steps'),()=>{stop();s.story=st.id;jump(0);},st.id===s.story)),button(tr('+ New walkthrough'),()=>editStory()));
      return;
    }
    const groups=new Map();
    for(const o of b.overlays.filter(o=>o.group)){if(!groups.has(o.group))groups.set(o.group,[]);groups.get(o.group).push(o);}
    if(groups.size){tree.append(heading(tr('Author groups')));for(const [name,items] of groups)tree.append(h('details',{open:true},h('summary',{},name),items.map(o=>row(display(obj(o.target)),tr('authored'),()=>choose(o.target,true)))));}
    tree.append(h('div',{class:'section-label'},tr('Source tree')));
    const roots=new Map([['',tree]]);
    function folder(path){
      if(roots.has(path))return roots.get(path);
      const at=path.lastIndexOf('/'), parent=folder(at<0?'':path.slice(0,at));
      const d=h('details',{open:!s.closed.has(path)},h('summary',{},path.slice(at+1)));
      d.ontoggle=()=>{if(d.isConnected){if(d.open)s.closed.delete(path);else s.closed.add(path);}};
      parent.append(d);roots.set(path,d);return d;
    }
    for(const e of b.entities.filter(e=>e.kind==='file').sort((a,c)=>a.path.localeCompare(c.path))){
      const at=e.path.lastIndexOf('/'),where=folder(at<0?'':e.path.slice(0,at));
      where.append(button([h('span',{class:'ft'},e.path.split('.').at(-1).toUpperCase()),e.label],()=>{s.view='Code map';choose(e.id,true);},{title:e.path,class:s.selected===e.id?'active':''}));
    }
  }
  input.oninput=()=>{s.q=input.value;content();};content();
  const legend=h('div',{class:'legend'},heading(tr('Map legend')),...['component','function','http_request','http_endpoint'].map(k=>h('span',{},h('i',{class:'swatch',style:'background:'+color(k)}),kindName(k))));
  panel.replaceChildren(h('div',{class:'panel-head'},h('strong',{},s.view==='Walkthroughs'?tr('Walkthroughs'):tr('Explorer')),h('span',{class:'count'},s.view==='Walkthroughs'?b.stories.length:b.coverage.parsed)),h('div',{class:'field'},input),tree,legend);
}
function sourceBox(v){
  const src=Object.hasOwn(active.sources||{},v.path)?active.sources[v.path]:undefined,x=index.excerpts.get(v.id);
  let lines=[],first;
  if(typeof src==='string'){const all=src.split(/\r?\n/);first=Math.max(1,v.line-2);lines=all.slice(first-1,Math.min(all.length,Math.max(v.line+3,Math.min(v.endLine+2,v.line+13))));}
  else if(x){first=x.line;lines=x.text.split(/\r?\n/).slice(0,17);}
  return h('div',{class:'evidence-box'},h('div',{class:'srcpath'},v.path+' · L'+v.line+':'+v.column),lines.length?h('div',{class:'code',tabindex:0},lines.map((l,i)=>h('div',{class:'line'+(first+i>=v.line&&first+i<=v.endLine?' hit':'')},h('span',{class:'ln'},first+i),h('code',{},syntax(l))))):empty(tr('Source not included in this report.')));
}
function inspector(){
  const panel=$('inspector'),item=obj(s.selected),head=h('div',{class:'panel-head'},h('strong',{},tr('Evidence inspector')),h('span',{class:'count'},item?.source?tr('Edge'):tr('Node')));
  if(!item){panel.replaceChildren(head,empty(tr('Select a component or relation.')));return;}
  const b=report(),v=ev(s.evidence)||ev(item.evidenceRefs[0]),isEdge=!!item.source;
  const provenance=item.provenance,overlay=b.overlays.find(o=>o.target===item.id);
  const refs=item.evidenceRefs.map(id=>ev(id)),details=h('div',{class:'inspect-body'});
  details.append(h('div',{},heading(isEdge?tr('Relation'):kindName(item.kind)),h('h2',{class:'inspect-name'},display(item))),h('div',{class:'split'},tag(provenance==='static'?tr('◆ From source'):tr('◇ Inferred'),provenance),isEdge&&item.typeOnly&&tag(tr('Type only'))));
  if(isEdge)details.append(h('p',{class:'rule'},display(obj(item.source))+' → '+display(obj(item.target)),item.reason&&h('span',{},' · '+tr(item.reason)),item.limitations&&h('span',{},' '+tr(item.limitations))));
  if(overlay)details.append(h('div',{class:'rule'},tag(tr('Author supplied'),'authored'),h('p',{},[overlay.label,overlay.group,overlay.note].filter(Boolean).join(' · '))));
  if(v){
    const picker=h('select',{'aria-label':tr('Evidence location')},refs.map((r,i)=>h('option',{value:r.id},tr('Location ')+(i+1)+' · L'+r.line)));
    picker.value=v.id;picker.onchange=()=>choose(item.id,false,picker.value);
    details.append(h('div',{},h('div',{class:'panel-head',style:'padding:0 0 8px;min-height:0;border:0'},h('h3',{},tr('Source evidence')),refs.length>1?picker:h('span',{class:'count'},tr('1 location'))),sourceBox(v)),h('div',{class:'info'},tr('Rule  ')+v.rule,h('br'),tr('Snapshot  ')+brief(v.snapshotId),h('br'),'SHA-256  '+brief(v.hash)));
  }
  const links=isEdge?[obj(item.source),obj(item.target)]:b.relations.filter(r=>r.source===item.id||r.target===item.id);
  details.append(h('div',{},heading(isEdge?tr('Endpoints'):tr('Connected relations')),links.slice(0,s.moreLinks===item.id?links.length:40).map(r=>isEdge?row(display(r),kindName(r.kind),()=>choose(r.id,true)):row((r.source===item.id?'↗ ':'↙ ')+display(obj(r.source===item.id?r.target:r.source)),kindName(r.kind),()=>choose(r.id))),links.length>40&&s.moreLinks!==item.id&&button(tr('Show all ')+links.length,()=>{s.moreLinks=item.id;inspector();}),!links.length&&h('span',{class:'muted'},tr('No resolved relations.'))));
  details.append(h('div',{class:'actions'},button(tr('Focus map'),()=>{s.view='Code map';choose(item.id,true);}),button(tr('Annotate'),()=>editOverlay()),button(tr('Create walkthrough'),()=>editStory())));
  const grip=h('div',{class:'resize-handle',role:'separator',tabindex:0,'aria-label':tr('Resize evidence inspector'),'aria-orientation':'vertical','aria-valuemin':235,'aria-valuemax':550,'aria-valuenow':Math.round(panel.getBoundingClientRect().width)});
  const resize=width=>{const v=Math.max(235,Math.min(width,550,window.innerWidth*.42));$('workspace').style.setProperty('--inspector-width',v+'px');grip.setAttribute('aria-valuenow',Math.round(v));};
  grip.onpointerdown=e=>{grip.setPointerCapture(e.pointerId);grip.onpointermove=event=>resize($('workspace').getBoundingClientRect().right-event.clientX);};
  grip.onpointerup=grip.onpointercancel=()=>{grip.onpointermove=null;};
  grip.onkeydown=e=>{if(['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();e.stopPropagation();resize(panel.clientWidth+(e.key==='ArrowLeft'?20:-20));}};
  panel.replaceChildren(grip,head,details);
}
function toolbar(title,extra=[]){return h('div',{class:'view-head'},h('h2',{},tr(title)),h('div',{class:'toolbar'},extra));}
function center(){
  const c=$('canvas'),b=report();c.replaceChildren();
  if(s.view==='Overview'){overview(c);return;}
  if(s.view==='Changes'){changes(c);return;}
  const story=currentStory(),storyMode=s.view==='Walkthroughs';
  if(storyMode&&!story){c.append(toolbar('Walkthroughs'),empty(tr('Create a walkthrough from a selected component or relation.')),button(tr('Create walkthrough'),()=>editStory()));return;}
  const layer=h('select',{'aria-label':tr('Map detail')},h('option',{value:'project'},tr('Project groups')),h('option',{value:'files'},tr('File map')),h('option',{value:'feature'},tr('Neighborhood')));layer.value=s.layer;layer.onchange=()=>{s.layer=layer.value;s.folder='';s.viewport={z:1,x:0,y:0};center();};
  c.append(toolbar(storyMode?tr('Walkthrough'):'Code map',[layer,button(tr('Filters'),()=>{s.filters=!s.filters;center();},{class:s.filters?'on':''}),button(s.list?tr('Canvas'):tr('List'),()=>{s.list=!s.list;center();})]));
  if(s.deltaMarks && !storyMode)c.append(h('div',{class:'graph-filter'},tr('Comparison marks · + added · ~ modified · − removed'),button(tr('Clear marks'),()=>{s.deltaMarks=null;center();})));
  if(s.filters)c.append(h('div',{class:'graph-filter'},...[[ 'showInferred',tr('Inferred candidates')],['showType',tr('Type-only imports')]].map(([key,name])=>h('label',{},h('input',{type:'checkbox',checked:s[key],onchange:e=>{s[key]=e.target.checked;center();}}),' '+name))));
  if(storyMode){
    const st=story.steps[s.step];c.append(h('div',{class:'step-band'},heading(tr('Illustrative walkthrough · Author supplied')),h('h3',{},storyText(active,story,story.title)),h('p',{},st.title+' — '+storyText(active,story,st.note)),st.example&&tag(tr('Illustrative data · ')+st.example,'authored')));
  }
  if(s.layer==='project' && !storyMode){
    const folders=new Map();for(const f of b.entities.filter(e=>e.kind==='file')){const key=f.path.includes('/')?f.path.split('/')[0]:'(root)';if(!folders.has(key))folders.set(key,[]);folders.get(key).push(f);}
    c.append(h('div',{class:'page'},heading(tr('Folders in this snapshot')),[...folders].map(([folder,items])=>row(folder==='(root)'?tr(folder):folder,items.length+tr(' files →'),()=>{s.folder=folder;s.layer='files';choose(items[0].id,true);})),!folders.size&&empty(tr('No parsed files.'))));return;
  }
  if(s.layer==='files'&&s.folder)c.append(h('div',{class:'graph-filter'},tr('Folder · ')+s.folder,button(tr('All files'),()=>{s.folder='';center();})));
  c.append(drawMap(b,s,id=>{if(storyMode)stop();choose(id);}));
  if(storyMode)c.append(h('div',{class:'playbar'},button(tr('Back'),()=>{stop();jump(s.step-1);},{disabled:s.step===0}),button(s.playing?tr('Pause'):tr('Play'),play),button(tr('Next'),()=>{stop();jump(s.step+1);},{disabled:s.step===story.steps.length-1}),button(tr('Edit'),()=>editStory(story)),h('span',{},(s.step+1)+' / '+story.steps.length)));
}
function overview(c){
  const b=report(),p=h('div',{class:'page'});
  c.append(toolbar(tr('Project overview'),[button(tr('Commit reference'),()=>{
    const input=h('input',{value:b.sourceRevision?.commitSha||'',placeholder:tr('Full Git commit SHA'),maxlength:64});
    modal(tr('Commit reference'),tag(tr('Author supplied'),'authored'),field(tr('Optional Git commit SHA'),input),button(tr('Save reference'),safe(async()=>{const sha=input.value.trim();await persist(b.stories,b.overlays,sha?{commitSha:sha,provenance:'authored'}:null);$('dialog').close();}),{class:'primary'}));
  })]),p);
  if(b.sourceRevision)p.append(h('div',{class:'card'},heading(tr('Author supplied · Git commit')),h('code',{},b.sourceRevision.commitSha)));
  p.append(h('div',{class:'cards'},...[[b.coverage.parsed,tr('Parsed files')],[b.entities.length,tr('Entities')],[b.relations.length,tr('Relations')]].map(([n,t])=>h('div',{class:'card'},h('b',{class:'metric'},n),t))),h('div',{class:'card'},heading(tr('Author supplied · README')),h('p',{},(active.sample?tr(b.description):b.description)||tr('No description supplied.'))),h('div',{},heading(tr('Entry points')),...b.entities.filter(e=>['component','http_endpoint'].includes(e.kind)).map(e=>row(display(e),kindName(e.kind),()=>{s.view='Code map';choose(e.id,true);}))),h('div',{class:'card'},heading(tr('Analysis coverage')),b.coverage.parsed+tr(' parsed · ')+b.coverage.errors+tr(' parse errors · ')+b.coverage.skipped+tr(' skipped'),h('p',{class:'info'},tr('Compiler scopes: ')+b.scopes.join(', ')),h('p',{class:'info'},tr('Languages: ')+[...new Set(b.entities.filter(e=>e.kind==='file').map(e=>e.path.split('.').at(-1)))].join(', '))),h('details',{},h('summary',{},tr('Diagnostics (')+b.diagnostics.length+')'),b.diagnostics.slice(0,100).map(d=>h('p',{class:'rule'},d.code+' · '+d.path+' — '+tr(d.message)))),h('details',{},h('summary',{},tr('Unresolved references (')+b.unresolvedReferences.length+')'),b.unresolvedReferences.slice(0,120).map(u=>row(u.spec,tr(u.kind),()=>{const v=ev(u.evidence);modal(tr('Unresolved reference'),h('p',{},tr(u.reason)),sourceBox(v));}))));
}
function currentStory(){return report().stories.find(x=>x.id===s.story);}
function jump(i){
  const st=currentStory();if(!st){render();return;}s.step=Math.min(st.steps.length-1,Math.max(0,i));const step=st.steps[s.step];
  s.layer='feature';choose(step.target,true,step.evidence);
}
function play(){
  if(s.playing){stop();render();return;}
  if(s.step===currentStory().steps.length-1)jump(0);
  s.playing=true;render();clock=setInterval(()=>{if(s.step>=currentStory().steps.length-1){stop();render();}else jump(s.step+1);},2600);
}
async function persist(stories,overlays,sourceRevision=report().sourceRevision??null) {
  const a=active;
  validateAuthored(a.report,stories,overlays,sourceRevision);
  if(a.project){
    const val=await api('projects/'+a.project.id+'/snapshots/'+a.report.analysisId+'/authored','PUT',{expectedRevision:a.revision,stories,overlays,sourceRevision});
    a.revision=val.revision;
  }
  a.report={...a.report,stories,overlays,sourceRevision};comparison=null;
  lookups();render();
}
function editOverlay(){
  const id=s.selected,old=report().overlays.find(o=>o.target===id),label=h('input',{value:old?.label||'',maxlength:150}),note=h('textarea',{},old?.note||''),group=h('input',{value:old?.group||'',maxlength:100});
  const rest=report().overlays.filter(o=>o.target!==id);
  modal(tr('Component annotation'),tag(tr('Author supplied'),'authored'),field(tr('Display label'),label),field(tr('Group'),group),field(tr('Note'),note),h('div',{class:'actions'},button(tr('Save annotation'),safe(async()=>{await persist(report().stories,[...rest,{target:id,label:label.value,note:note.value,group:group.value,revision:(old?.revision||0)+1,provenance:'authored'}]);$('dialog').close();}),{class:'primary'}),old&&button(tr('Reset annotation'),safe(async()=>{await persist(report().stories,rest);$('dialog').close();}))));
}
function editStory(old){
  if(!s.selected){message(tr('Choose an entity with source evidence first.'));return;}
  stop();
  const b=report(),template=id=>({title:display(obj(id)),note:tr('Inspect this source location.'),target:id,evidence:obj(id).evidenceRefs[0],example:'',provenance:'authored'});
  const steps=old?old.steps.map(st=>({...st,note:storyText(active,old,st.note)})):[template(s.selected)];
  const title=h('input',{value:storyText(active,old,old?.title)||tr('Explore ')+display(obj(s.selected)),maxlength:160}),goal=h('textarea',{},storyText(active,old,old?.goal)||'');
  const box=h('div');
  function forms(){box.replaceChildren(...steps.map((st,i)=>{
    const target=h('select',{'aria-label':tr('Step target')},...[...b.entities,...b.relations].map(e=>h('option',{value:e.id},e.source?display(obj(e.source))+' → '+display(obj(e.target))+' · '+kindName(e.kind):e.label+' · '+e.path)));
    target.value=st.target;target.onchange=()=>{Object.assign(st,template(target.value));forms();};
    const evidence=h('select',{'aria-label':tr('Step evidence')},obj(st.target).evidenceRefs.map(id=>h('option',{value:id},ev(id).path+' · L'+ev(id).line)));
    evidence.value=st.evidence;evidence.onchange=()=>st.evidence=evidence.value;
    const edit=(key,name)=>field(name,h('input',{value:st[key],oninput:e=>st[key]=e.target.value}));
    const move=d=>{[steps[i],steps[i+d]]=[steps[i+d],steps[i]];forms();};
    return h('div',{class:'card'},heading(tr('Step ')+(i+1)),field(tr('Target'),target),field(tr('Evidence'),evidence),edit('title',tr('Step title')),edit('note',tr('Explanation')),edit('example',tr('Illustrative data')),h('div',{class:'actions'},button('↑',()=>move(-1),{disabled:i===0,'aria-label':tr('Move step up')}),button('↓',()=>move(1),{disabled:i===steps.length-1,'aria-label':tr('Move step down')}),button(tr('Remove'),()=>{steps.splice(i,1);forms();},{disabled:steps.length===1})));
  }));}
  forms();
  modal(old?tr('Edit walkthrough'):tr('Create walkthrough'),tag(tr('Author supplied'),'authored'),field(tr('Walkthrough title'),title),field(tr('Goal'),goal),box,h('div',{class:'actions'},button(tr('+ Add step'),()=>{steps.push(template(s.selected));forms();}),button(tr('Save walkthrough'),safe(async()=>{
    const st={id:old?.id||crypto.randomUUID(),revision:(old?.revision||0)+1,title:title.value.trim(),goal:goal.value,analysisId:b.analysisId,steps,provenance:'authored'};
    await persist([...b.stories.filter(x=>x.id!==st.id),st],b.overlays);$('dialog').close();s.story=st.id;s.step=0;view('Walkthroughs');
  }),{class:'primary'})));
}

async function prepareCompare(leftKey,rightKey){
  if(versions.length<2){comparison=null;center();return;}
  const current=active.sample||active.reportKey||report().analysisId;
  const at=versions.findIndex(v=>v.key===current);
  leftKey??=versions[Math.max(0,at-1)].key;
  rightKey??=versions[at===0?1:Math.max(0,at)].key;
  const seq=++loadNumber;
  const get=key=>key===current?active:versions.find(v=>v.key===key).get();
  const [a,b]=await Promise.all([get(leftKey),get(rightKey)]);
  if(seq!==loadNumber||s.view!=='Changes')return;
  comparison={a,b,leftKey,rightKey,result:compare(a.report,b.report)};s.diffPath=comparison.result.files[0]?.id||'';center();
}
function changes(c){
  c.append(toolbar(tr('Version changes')));
  if(!comparison){c.append(empty(versions.length<2?tr('Add another snapshot to this project or open a second report to compare.'):tr('Preparing comparison…')));return;}
  const {a,b,result,leftKey,rightKey}=comparison,p=h('div',{class:'page'});
  const selector=(value,isLeft)=>{
    const el=h('select',{},versions.map(x=>h('option',{value:x.key},x.name)));el.value=value;el.onchange=safe(()=>prepareCompare(isLeft?el.value:leftKey,isLeft?rightKey:el.value));return field(isLeft?tr('Baseline'):tr('Compare to'),el);
  };
  p.append(h('div',{class:'split'},selector(leftKey,true),selector(rightKey,false)),h('div',{class:'cards'},...[[result.files,tr('Files')],[result.entities,tr('Symbols / entities')],[result.relations,tr('Relations')]].map(([items,t])=>h('div',{class:'card'},h('b',{class:'metric'},items.length),t+tr(' changed')))));
  const sign=k=>k==='added'?'+':k==='removed'?'−':'~';
  const openTarget=safe(async(entry,id)=>{await activate(entry);s.view='Code map';s.deltaMarks=new Map([...result.entities,...result.relations].filter(x=>entry===a?x.before:x.after).map(x=>[x.id,x.kind]));choose(id,true);});
  p.append(h('div',{},heading(tr('Content changes')),result.files.length?result.files.map(x=>row(sign(x.kind)+' '+x.id,tr(x.kind),()=>{s.diffPath=x.id;center();},x.id===s.diffPath)):empty(tr('Identical file content.'))));
  if(s.diffPath) {
    const f=result.files.find(x=>x.id===s.diffPath);
    const before=a.sources?.[s.diffPath],after=b.sources?.[s.diffPath];
    p.append(h('div',{},heading(tr('Source diff · ')+s.diffPath),(!f.before || typeof before==='string') && (!f.after || typeof after==='string')?h('div',{class:'diff'},h('table',{},h('thead',{},h('tr',{},h('th',{colspan:2},tr('Baseline')),h('th',{colspan:2},tr('Compared')))),h('tbody',{},lineDiff(before||'',after||'').slice(0,750).map(([ln,l,rn,r,k])=>h('tr',{class:k},h('td',{},ln??'·'),h('td',{},l),h('td',{},rn??'·'),h('td',{},r))))),h('small',{class:'muted'},tr('Up to 750 aligned lines.'))):empty(tr('Full source is unavailable for this comparison.'))));
  }
  for(const [label,items] of [[tr('Semantic changes'),result.entities],[tr('Relation changes'),result.relations]]){
    p.append(h('div',{},heading(label),items.length?items.map(x=>row(sign(x.kind)+' '+(x.after?.label||x.before?.label||kindName((x.after||x.before ).kind)),tr(x.kind),()=>openTarget(x.after?b:a,x.id))):h('p',{class:'info'},tr('No semantic delta.'))));
  }
  p.append(h('div',{class:'card'},heading(tr('Related components · review')),result.related.length?result.related.map(r=>{
    const find=id=>b.report.entities.find(e=>e.id===id)||a.report.entities.find(e=>e.id===id);
    return row(find(r.id)?.label||r.id,kindName(r.kind)+' · '+find(r.from)?.label,()=>openTarget(b.report.entities.some(e=>e.id===r.id)?b:a,r.id));
  }):h('span',{class:'muted'},tr('No one-hop related components.'))),h('div',{},heading(tr('Baseline walkthrough references')),result.stories.map(st=>row(storyText(a,a.report.stories.find(x=>x.id===st.id),st.title),tr(st.status),async()=>{await activate(a);s.story=st.id;s.step=0;view('Walkthroughs');}))));
  c.append(p);
}
function saveFile(name,text,type){
  const url=URL.createObjectURL(new Blob([text],{type})),a=h('a',{href:url,download:name});a.click();setTimeout(()=>URL.revokeObjectURL(url),4000);
}
function exportDialog(){
  const b=report(),a=active,format=h('select',{},h('option',{value:'json'},tr('JSON bundle')),h('option',{value:'md'},tr('Markdown report')));
  const include=h('input',{type:'checkbox'}),preview=h('pre',{class:'preview'}),summary=h('p',{class:'info'}),btn=button(tr('Download report'),()=>{}, {class:'primary'});
  let serial=0;
  const update=safe(async()=>{
    const seq=++serial;btn.disabled=true;
    const excerptList=include.checked?(b.sourceExcerpts.length?b.sourceExcerpts:await makeExcerpts(b,a.sources||{})):[];
    const fmt=format.value, used=new Set(b.stories.flatMap(st=>st.steps.map(step=>step.evidence)));
    const included=fmt==='md'?excerptList.filter(x=>used.has(x.evidence)):excerptList;
    const bundle=exportReport({...b,sourceExcerpts:included},include.checked);
    const text=fmt==='json'?JSON.stringify(bundle):markdown({...bundle,title:projectTitle(a),stories:bundle.stories.map(st=>({...st,title:storyText(a,st,st.title),goal:storyText(a,st,st.goal),steps:st.steps.map(step=>({...step,note:storyText(a,st,step.note)}))}))},include.checked,tr),bytes=new TextEncoder().encode(text).length;
    if(seq!==serial)return;
    if(fmt==='json'&&bytes>bundleLimit){summary.textContent=tr('JSON exceeds 10 MiB. Turn off excerpts to reduce its size.');return;}
    summary.textContent=b.entities.length+tr(' entities · ')+b.stories.length+tr(' walkthroughs · ') +included.length+tr(' source excerpts · ')+(bytes/1024).toFixed(1)+' KiB';
    preview.textContent=fmt==='md'?text.slice(0,2400):include.checked&&included.length?included.slice(0,3).map(x=>x.path+' · L'+x.line+'\n'+x.text).join('\n\n'):JSON.stringify({title:b.title,snapshot:b.snapshotId,coverage:b.coverage,sourceExcerpts:[]},null,2);
    btn.disabled=false;btn.onclick=()=>{saveFile('repostory-'+brief(b.snapshotId)+'.'+fmt,text,fmt==='json'?'application/json':'text/markdown');$('dialog').close();};
  });
  include.onchange=format.onchange=update;
  modal(tr('Export analysis'),field(tr('Format'),format),h('label',{},include,tr(' Include source excerpts')),summary,heading(tr('Export preview')),preview,btn);update();
}
async function watchJob(j,pid,file){
  job=j;let state=j;
  while(!['ready','partial','failed','cancelled'].includes(state.stage)){
    message(tr('Import · ')+tr(state.stage)+' · '+state.done+' / '+state.total);
    const cancel=button(tr('Cancel import'),safe(async()=>{await api('jobs/'+j.id,'DELETE');}));$('notice').append(' ',cancel);
    await new Promise(r=>setTimeout(r,230));state=await api('jobs/'+j.id);
  }
  job=null;
  if(state.stage==='ready'||state.stage==='partial'){
    const project=(await api('projects')).find(x=>x.id===pid);await activate(await localSnapshot(project,state.analysisId));
    message(state.stage==='partial'?tr('Partial analysis saved. See Overview for parse diagnostics.'):tr('Snapshot ready · ')+report().coverage.parsed+tr(' source files parsed.'));return;
  }
  message(tr('Import ')+tr(state.stage)+' · '+tr(state.message));
  if(file)$('notice').append(' ',button(tr('Retry'),safe(async()=>{const next=await api('projects/'+pid+'/imports?retryOf='+state.id,'POST',file);await watchJob(next,pid,file);})));
}
function fileField(caption,input){
  const filename=h('span',{class:'chosen-file'},tr('No file selected'));
  input.addEventListener('change',()=>{filename.textContent=input.files[0]?.name||tr('No file selected');});
  return h('label',{class:'formrow'},caption,h('span',{class:'file-picker'},input,h('span',{class:'file-action'},tr('Choose file')),filename));
}
async function openDialog(){
  const projects=local?await api('projects'):[];
  const sampleLinks=h('div',{class:'actions'},...['temperature','todo'].map(key=>button(tr(key==='todo'?'Todo API':'Temperature monitor'),safe(async()=>{await activate(await loadSample(key));$('dialog').close();message('');}))));
  const reportInput=h('input',{type:'file',accept:'.json,application/json','aria-label':tr('Open JSON report')});
  reportInput.onchange=safe(async()=>{const f=reportInput.files[0];if(!f)return;if(f.size>bundleLimit)throw Error(tr('Report exceeds 10 MiB'));const r=await validated(await f.arrayBuffer(),'imported-unverified');const key='report-'+crypto.randomUUID(),a={report:r,reportKey:key,sources:{}};opened.set(key,a);await activate(a);$('dialog').close();message('');});
  const blocks=[h('div',{class:'card'},heading(tr('Sample projects')),sampleLinks),fileField(tr('Open a portable JSON report'),reportInput)];
  if(local){
    const picker=h('select',{'aria-label':tr('Import destination')},h('option',{value:''},tr('Create a new project')),projects.map(p=>h('option',{value:p.id},p.title)));
    picker.value=active?.project?.id||'';
    const file=h('input',{type:'file',accept:'.zip,application/zip','aria-label':tr('Source ZIP')}),name=h('input',{placeholder:tr('Project name'),maxlength:160}),status=h('div',{class:'info'},tr('25 MiB ZIP · 100 MiB expanded · 1,000 JS/TS files. Dependencies, build folders and common credentials are excluded.'));
    let previewWorker;
    file.onchange=()=>{
      previewWorker?.terminate();
      const f=file.files[0];if(!f)return;
      name.value=f.name.replace(/\.zip$/i,'');status.textContent=tr('Reading archive directory…');
      const action=$('analyzeZip');action.disabled=true;
      const worker=new Worker(new URL('./zip-preview.mjs',import.meta.url),{type:'module'});previewWorker=worker;
      worker.onmessage=({data})=>{
        worker.terminate();if(data.error){status.textContent=tr(data.error);return;}
        status.replaceChildren(h('p',{},f.name+' · '+(f.size/1024).toFixed(1)+' KiB · '+data.code+tr(' source files · ')+data.metadata+tr(' metadata files · ')+data.skipped+tr(' excluded.')),data.examples.length?h('p',{},tr('Excluded examples · ')+data.examples.join(', ')):'');
        action.disabled=!!job;
      };
      worker.onerror=()=>{worker.terminate();status.textContent=tr('Archive preview unavailable. Reselect the file to retry.');};
      worker.postMessage(f);
    };
    blocks.push(h('div',{class:'card'},h('h3',{},tr('Analyze source ZIP')),field(tr('Destination'),picker),field(tr('New project name'),name),fileField(tr('Archive'),file),status,button(tr('Analyze ZIP'),safe(async e=>{
      const f=file.files[0];if(!f)throw Error(tr('Select a source ZIP.'));if(f.size>25*1024*1024)throw Error(tr('ZIP exceeds 25 MiB'));
      e.currentTarget.disabled=true;let pid=picker.value;
      try{if(!pid)pid=(await api('projects','POST',{title:name.value.trim()||tr('Untitled project')})).id;picker.value=pid;
      const j=await api('projects/'+pid+'/imports','POST',f);$('dialog').close();await watchJob(j,pid,f);}
      finally{if($('dialog').open)await openDialog();}
    }),{id:'analyzeZip',class:'primary',disabled:true})));
    if(projects.length)blocks.push(h('div',{},heading(tr('Saved local projects')),projects.map(p=>h('div',{class:'split'},button(p.title+' · '+p.snapshots.length+tr(' snapshots'),safe(async()=>{if(!p.active)throw Error(tr('This project has no snapshots. Choose it as the import destination.'));await activate(await localSnapshot(p,p.active));$('dialog').close();message('');})),button(tr('Manage'),()=>manageProject(p))))));
  }else blocks.push(h('div',{class:'card'},heading(tr('Analyze your own repository')),h('p',{},tr('The static workspace opens reviewed samples and portable reports. Start the local app to import ZIP files.')),h('pre',{class:'preview'},'npm ci --offline\nnpm start')));
  blocks.push(h('div',{class:'actions'},...['temperature','temperature-after','temperature-comment','todo'].map(k=>h('a',{href:'./samples/'+k+'.zip',download:''},k+'.zip'))));
  modal(tr('Open project'),...blocks);
}
function manageProject(p){
  const title=h('input',{value:p.title}),confirm=h('input',{placeholder:p.title});
  modal(tr('Manage local project'),field(tr('Display name'),title),button(tr('Rename project'),safe(async()=>{const fresh=await api('projects/'+p.id,'PATCH',{title:title.value,expectedRevision:p.revision});if(active.project?.id===p.id){active.project=fresh;render();}await openDialog();})),field(tr('Type the current name to delete all snapshots and source'),confirm),button(tr('Delete project'),safe(async()=>{if(confirm.value!==p.title)throw Error(tr('Enter the current project name.'));await api('projects/'+p.id,'DELETE');if(active.project?.id===p.id)await activate(await loadSample('temperature'));await openDialog();}),{class:'danger'}));
}
$('openBtn').onclick=$('projectMenu').onclick=safe(openDialog);$('exportBtn').onclick=exportDialog;
$('snapshot').onchange=safe(async e=>{
  const key=e.target.value,next=await versions.find(v=>v.key===key).get();
  if(next.project){next.project=await api('projects/'+next.project.id,'PATCH',{expectedRevision:next.project.revision,active:key});}
  await activate(next,true);
});
$('searchJump').onclick=()=>$('query')?.focus();
document.addEventListener('keydown',e=>{
  if($('dialog').open||['INPUT','TEXTAREA','SELECT'].includes(e.target.tagName))return;
  if(e.key==='/'){e.preventDefault();$('query')?.focus();}
  if(s.view==='Walkthroughs'&&currentStory()){
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();stop();jump(s.step+(e.key==='ArrowRight'?1:-1));}
    if(e.code==='Space' && e.target===document.body){e.preventDefault();play();}
  }
});
function applyLanguage(){
  document.documentElement.lang=language();
  document.title=tr('RepoStory · Code workspace');
  $('language').value=language();
  for(const el of document.querySelectorAll('[data-i18n]'))el.textContent=tr(el.dataset.i18n);
  for(const [id,key] of Object.entries({language:'Language',nav:'Workspace views',explorer:'Explorer',canvas:'Workspace view',inspector:'Evidence inspector'}))$(id).setAttribute('aria-label',tr(key));
  if(!active){$('origin').textContent=tr('Opening workspace');$('title').textContent=tr('Temperature monitor');}
}
$('language').onchange=safe(async e=>{
  selectLanguage(e.target.value);applyLanguage();
  if(active){versions=await versionsFor(active);render();}
});
applyLanguage();
await safe(async()=>{await activate(await loadSample('temperature'));})();
