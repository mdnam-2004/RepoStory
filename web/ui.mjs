import {tr} from './locale.mjs';
export const $=id=>document.getElementById(id);
export function h(tag,attrs={},...kids){
  const el=document.createElement(tag);
  for(const [k,v] of Object.entries(attrs)){
    if(v===null||v===undefined||v===false)continue;
    if(k.startsWith('on'))el.addEventListener(k.slice(2),v);
    else if(k==='class')el.className=v;
    else if(k==='checked')el.checked=!!v;
    else el.setAttribute(k,v===true?'':String(v));
  }
  for(const kid of kids.flat(Infinity)) if(kid!==null&&kid!==undefined&&kid!==false)el.append(kid instanceof Node?kid:document.createTextNode(String(kid)));
  return el;
}
export const button=(name,fn,attrs={})=>h('button',{type:'button',...attrs,onclick:fn},name);
export const tag=(s,cl='')=>h('span',{class:'chip '+cl},s);
export const row=(left,right,fn,active=false)=>button([h('span',{},left),h('small',{},right)],fn,{class:'rowbtn'+(active?' active':'')});
export const field=(name,el)=>h('label',{class:'formrow'},name,el);
export const empty=t=>h('p',{class:'empty'},t);
export const heading=t=>h('div',{class:'eyebrow'},t);
export function modal(title,...items){$('modal').replaceChildren(h('div',{class:'modal-head'},h('h2',{},title),button(tr('Close'),()=>$('dialog').close())),...items);if(!$('dialog').open)$('dialog').showModal();}
export function message(s){$('notice').hidden=!s;$('notice').textContent=s||'';}
export const kindName=k=>tr(k.replace(/_/g,' '));
export const color=k=>k==='http_request'?'#a6c5f1':k==='http_endpoint'?'#7ce3b3':k==='component'?'#c7aff0':k==='function'?'#e4c989':'#b0c0ba';
export function syntax(s) {
  return s.split(/(\/\/.*$|\b(?:export|import|from|const|let|function|async|await|return|if|throw|typeof|new|interface|number|boolean|true|false)\b|'[^']*'|"[^"]*"|\b\d+(?:\.\d+)?\b)/g).map((x,i)=>i%2?h('span',{class:x.startsWith('//')?'comment':/^['"\d]/.test(x)?'lit':'kw'},x):x);
}
export function icon(name){
  const icons={Overview:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z','Code map':'M4 4h5v5H4z M15 15h5v5h-5z M4 15h5v5H4z M6.5 9v6 M7 12h10v3',Walkthroughs:'M4 4h15v16H4z M9 8l5 4-5 4z',Changes:'M6 3v15 M5 18l2 2 2-2 M7 9h6a5 5 0 0 0 5-5 M15 6l3-3 3 3'};
  const ns='http://www.w3.org/2000/svg',el=document.createElementNS(ns,'svg'),p=document.createElementNS(ns,'path');
  el.setAttribute('viewBox','0 0 24 24');el.setAttribute('aria-hidden','true');p.setAttribute('d',icons[name]);p.setAttribute('fill','none');p.setAttribute('stroke','currentColor');p.setAttribute('stroke-width','1.6');el.append(p);return el;
}
