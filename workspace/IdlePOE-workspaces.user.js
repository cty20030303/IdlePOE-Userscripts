// ==UserScript==
// @name         IdlePOE 多工作区
// @namespace    idlepoe.wil
// @version      0.3.0
// @description  首页与战斗页原生面板独立布局，保留原生标签与操作
// @match        https://poe.faith.wang/*
// @grant        none
// @noframes
// @run-at       document-idle
// @license      MIT
// ==/UserScript==
(() => {
  'use strict';
  const homeNames=['角色概览','装备与属性','物品与冒险'];
  const battleNames=['光环','战斗动画','伤害统计','增益与减益','战斗日志'];
  let names=homeNames,battle=false;
  const limit=(n,min,max)=>Math.max(min,Math.min(n,max));
  const preset=(name,hidden=[],count=names.length)=>({
    name,hidden,reverse:false,split:count===5?60:40,lock:false,windows:Array(count).fill(null)
  });
  const initial=(combat=false)=>({version:2,enabled:false,index:0,spaces:combat?[
    preset('战斗全览',[],5),preset('仅看统计',[0,1,3,4],5),preset('统计与日志',[0,1,3],5)
  ]:[
    preset('并排对照'),preset('物品优先',[0,1])
  ]});
  function decode(raw,count=names.length){
    const d=JSON.parse(raw);
    const valid=w=>w===null || (w && ['x','y','w','h'].every(k=>Number.isFinite(w[k])));
    if(d?.version!==2 || typeof d.enabled!=='boolean'|| !Array.isArray(d.spaces) ||
       !Number.isInteger(d.index)|| !d.spaces[d.index] ||
       !d.spaces.every(s=>s && typeof s.name==='string' && typeof s.lock==='boolean' &&
         typeof s.reverse==='boolean' && Number.isInteger(s.split) && s.split>=25 && s.split<=75 &&
         Array.isArray(s.windows)&&s.windows.length===count&&s.windows.every(valid)&&
         Array.isArray(s.hidden)&&s.hidden.every(i=>Number.isInteger(i)&&i>=0&&i<count)&&new Set(s.hidden).size===s.hidden.length&&s.hidden.length<count))
      throw Error('无法恢复布局');
    return d;
  }
  function fit(r,width,height){
    const w=limit(r.w,Math.min(360,width),width),h=limit(r.h,Math.min(180,height),height);
    return {w,h,x:limit(r.x,0,width-w),y:limit(r.y,0,height-h)};
  }
  function columns(s){
    const visible=[1,2].filter(i=>!s.hidden.includes(i)&&!s.windows[i]);
    if(s.reverse)visible.reverse();
    return visible;
  }
  if(typeof document==='undefined'){
    module.exports={decode,fit,columns,initial};return;
  }
  if(window.top!==window||document.getElementById('ipoe-native'))return;
  // Keep all React-owned nodes and their parents intact.
  function locateBattle(){
    const stage=document.querySelector('.battle-stage');
    const outer=stage?.parentElement?.parentElement;
    const arena=stage?.querySelector(':scope > .arena-panel');
    if(!arena || !outer?.matches('.container'))return null;
    const targets=[
      outer.querySelector(':scope > .auras-bar'),
      arena.querySelector(':scope > .battle-arena'),
      stage.querySelector(':scope > .dps-panel'),
      arena.querySelector(':scope > .arena-footer'),
      outer.querySelector(':scope > .log-canvas-wrapper')
    ];
    if(!targets[1]||!targets[2])return null;
    return [outer,stage,...targets];
  }
  function locate(){
    const summary=document.querySelector('.main > .character-card');
    if(!summary)return null;
    const main=summary.parentElement,container=main.parentElement;
    const cards=Array.from(main.children);
    const stats=cards.find(e=>e.querySelector('.character-panels [role="tablist"]'));
    const inventory=cards.find(e=>e.matches('.bottom') &&
      e.querySelector('[role="tab"][aria-controls$="-panel-backpack"]'));
    if(!container.matches('.container')||!stats||!inventory||
       new Set([summary,stats,inventory]).size!==3)return null;
    return [container,main,summary,stats,inventory];
  }
  let key;
  let data=initial(),error='',nodes=null,front=2,focus=null;
  function load(){
    key=battle?'idlepoe.native.battle.v1':'idlepoe.native.layout.v2';
    data=initial(battle);error='';
    try{
      const raw=localStorage.getItem(key);
      if(raw)data=decode(raw);
    }catch{error='原布局无法读取，本次不覆盖';}
  }
  function save(){
    if(error)return;
    try{localStorage.setItem(key,JSON.stringify(data));}
    catch{error='布局保存失败';}
  }
  const host=document.createElement('div');
  host.id='ipoe-native';document.body.append(host);
  const ui=host.attachShadow({mode:'open'});
  const css=document.createElement('style');
  document.head.append(css);
  const theme=document.createElement('style');
  theme.textContent=`
    *{box-sizing:border-box}
    .bar,.title,.open{position:fixed;display:flex;align-items:center;gap:5px;background:#19222c;
      font:13px/1.4 system-ui;color:#eee;padding:5px;box-shadow:0 2px 9px #0005}
    .bar,.open{bottom:6px;left:8px;z-index:905;border:1px solid #465363;border-radius:8px;
      overflow:auto;max-width:calc(100vw - 16px);white-space:nowrap}
    button,select{font:inherit;color:inherit;background:#263542;border:1px solid #445564;
      border-radius:5px;padding:4px 7px;cursor:pointer;white-space:nowrap}
    select{max-width:155px}button:hover{border-color:#80caba}button.on{background:#87cebb;color:#102529}
    button:disabled{opacity:.46;cursor:default}input{width:85px;accent-color:#87cebb}
    .title{height:36px;cursor:move;touch-action:none;border-radius:8px 8px 0 0}
    .title span{margin-right:auto;padding-left:6px}.grip{position:fixed;cursor:nwse-resize;
      border:9px solid transparent;border-bottom-color:#87cebb;border-right-color:#87cebb;touch-action:none}
    .pair{display:flex;gap:1px}.pair button+button{padding:3px}
  `;
  const controls=document.createElement('div');ui.append(theme,controls);
  const current=()=>data.spaces[data.index];
  const add=(parent,tag,label='',cls='')=>{
    const e=document.createElement(tag);e.className=cls;e.textContent=label;parent.append(e);return e;
  };
  function button(parent,label,fn,disabled=false,title=label){
    const b=add(parent,'button',label);b.disabled=disabled;b.title=title;
    b.onclick=()=>{fn();save();render();};return b;
  }
  const mark='data-ipoe-native';
  const sel=i=>'['+mark+'="'+i+'"]';
  const viewport=()=>[innerWidth,Math.max(180,innerHeight-110)];
  // Leave the native header, controls and event ancestry in place.
  function battleRules(s,cols){
    const toolbar=sel('container')+'>.log-toolbar';
    const rules=[
      sel('container')+'{max-width:none!important;padding-bottom:76px!important}',
      sel('main')+'{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:12px!important;align-items:start!important}',
      sel('main')+'>.arena-panel{display:contents!important}',
      sel('main')+' .arena-header,'+sel(3)+'{grid-column:1/-1!important;min-width:0;flex-wrap:wrap}',
      sel(1)+'{justify-self:center}',
      sel(2)+'{min-width:0!important;width:100%!important;box-sizing:border-box;align-content:start}',
      sel(3)+'{flex-wrap:wrap;align-content:start}',
      toolbar+'{flex-wrap:wrap}'
    ];
    if(cols.length===2){
      rules.push('@media(min-width:900px){'+sel('main')+
        '{grid-template-columns:minmax(0,'+s.split+'fr) minmax(0,'+(100-s.split)+'fr)!important}'+
        cols.map((i,j)=>sel('main')+' '+sel(i)+'{grid-column:'+(j+1)+'!important;grid-row:2!important}').join('')+'}');
    }else if(cols.length===1){
      rules.push(sel(cols[0])+'{grid-row:2!important}');
    }
    if(s.hidden.includes(4))rules.push(toolbar+'{display:none!important}');
    return rules;
  }
  function position(){
    const s=current(),cols=columns(s);
    const rules=battle?battleRules(s,cols):[
      sel('container')+'{width:100%!important;max-width:none!important;box-sizing:border-box;padding-bottom:72px!important}',
      sel('main')+'{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:10px!important;align-items:start!important}',
      sel('main')+'>*{min-width:0!important;grid-column:1/-1}',
      sel(2)+' > .ant-card{width:100%!important;min-width:0!important;flex:auto!important}'
    ];
    if(!battle&&cols.length===2)rules.push('@media(min-width:1100px){'+sel('main')+
      '{grid-template-columns:minmax(0,'+s.split+'fr) minmax(0,'+(100-s.split)+'fr)!important}'+
      cols.map((i,j)=>sel('main')+'>'+sel(i)+'{grid-column:'+(j+1)+'!important;grid-row:2!important}').join('')+'}');
    names.forEach((_,i)=>{
      if(!nodes[i+2])return;
      if(s.hidden.includes(i)){
        // Keep the canvas measurable even while the game is updating it.
        const hide=battle && (i===1||i===4)
          ? 'position:fixed!important;visibility:hidden!important;pointer-events:none!important;left:-200vw!important;top:0!important;width:min(90vw,520px)!important;'
          : 'display:none!important';
        rules.push(sel(i)+'{'+hide+'}');return;
      }
      const r=s.windows[i];
      if(!r)return;
      const [width,height]=viewport();
      const box=focus===i?{x:0,y:0,w:width,h:height}:fit(r,width,height);
      if(battle&&i===1){
        box.w=Math.min(box.w,box.h-36);
        box.h=box.w+36;
        if(focus===i)box.x=(width-box.w)/2;
      }
      const {x,y,w,h}=box,z=front===i?890:870+i*4;
      const log=battle&&i===4;
      if(log)rules.push(sel('container')+'>.log-toolbar{position:fixed!important;top:'+(y+86)+
        'px!important;left:'+x+'px!important;width:'+w+'px!important;height:30px!important;box-sizing:border-box;'+
        'margin:0!important;padding:4px 8px;background:#141414;z-index:'+z+'!important}');
      rules.push(sel(i)+'{position:fixed!important;inset:auto!important;left:'+x+'px!important;top:'+(y+86+(log?30:0))+
        'px!important;width:'+w+'px!important;height:'+(h-36-(log?30:0))+'px!important;max-height:none!important;max-width:none!important;'+
        'margin:0!important;overflow:auto!important;background:#141414;z-index:'+z+'!important;box-sizing:border-box!important}');
      const title=ui.querySelector('#head'+i),grip=ui.querySelector('#grip'+i);
      if(title)Object.assign(title.style,{left:x+'px',top:y+50+'px',width:w+'px',zIndex:z+1});
      if(grip)Object.assign(grip.style,{left:x+w-18+'px',top:y+h+32+'px',zIndex:z+2});
    });
    const next=rules.join('\n');
    if(css.textContent!==next)css.textContent=next;
  }
  function drag(e,i,resize){
    const s=current();
    front=i;position();
    if(s.lock||focus===i||e.button!==0||e.target.closest('button'))return;
    const r=fit(s.windows[i],...viewport()),target=e.currentTarget;
    target.setPointerCapture(e.pointerId);
    target.onpointermove=p=>{
      const dx=p.clientX-e.clientX,dy=p.clientY-e.clientY;
      s.windows[i]=fit(resize?{...r,w:r.w+dx,h:r.h+dy}:{...r,x:r.x+dx,y:r.y+dy},...viewport());
      position();
    };
    target.onlostpointercapture=()=>{target.onpointermove=null;save();};
  }
  function windowBar(i){
    const s=current(),bar=add(controls,'div','','title');bar.id='head'+i;
    add(bar,'span','⠿  '+names[i]);
    bar.onpointerdown=e=>drag(e,i,false);
    button(bar,focus===i?'还原':'放大',()=>{focus=focus===i?null:i;front=i;});
    button(bar,'归位',()=>{s.windows[i]=null;focus=null;},s.lock);
    if(!s.lock&&focus!==i){
      const grip=add(controls,'div','','grip');grip.id='grip'+i;
      grip.onpointerdown=e=>drag(e,i,true);
    }
  }
  function edit(mode){
    const s=current(),name=prompt('工作区名称',mode==='改名'?s.name:mode==='复制'?s.name+' 副本':'')?.trim();
    if(!name||name===s.name)return;
    if(data.spaces.some(v=>v.name===name))return alert('已有同名工作区');
    if(mode==='改名')s.name=name;
    else data.index=data.spaces.push(mode==='复制'?{...structuredClone(s),name}:preset(name))-1;
    focus=null;
  }
  function render(){
    controls.replaceChildren();
    if(!nodes||!data.enabled){
      css.textContent='';
      if(nodes)button(add(controls,'div','','open'),battle?'◫ 战斗工作区':'◫ 工作区',()=>{data.enabled=true;});
      return;
    }
    const s=current(),bar=add(controls,'div','','bar');
    const select=add(bar,'select');select.title='切换工作区';
    data.spaces.forEach((v,i)=>select.add(new Option(v.name,i,false,data.index===i)));
    select.onchange=()=>{data.index=Number(select.value);focus=null;save();render();};
    const visible=names.filter((_,i)=>nodes[i+2]&&!s.hidden.includes(i));
    names.forEach((label,i)=>{
      if(!nodes[i+2])return;
      const pair=add(bar,'div','','pair'),hidden=s.hidden.includes(i);
      const toggle=button(pair,label,()=>{
        if(hidden)s.hidden=s.hidden.filter(n=>n!==i);else s.hidden.push(i);
        focus=null;front=i;
      },s.lock||(!hidden&&visible.length===1),'显示或收起'+label);
      if(!hidden)toggle.className='on';
      button(pair,s.windows[i]?'↙':'↗',()=>{
        s.windows[i]=s.windows[i]?null:{x:36+i*55,y:30+i*35,w:battle?[600,520,400,520,760][i]:Math.round(innerWidth*.62),h:battle?[180,556,300,340,306][i]:530};
        front=i;focus=null;
      },s.lock||hidden,(s.windows[i]?'归位':'浮动')+label);
      if(!hidden&&s.windows[i])windowBar(i);
    });
    if(columns(s).length===2&&innerWidth>=(battle?900:1100)){
      button(bar,'互换',()=>{s.reverse=!s.reverse;},s.lock);
      const split=add(bar,'input');split.type='range';split.min=25;split.max=75;
      split.value=s.split;split.disabled=s.lock;split.title='左栏宽度';
      split.oninput=()=>{s.split=Number(split.value);position();save();};
    }
    button(bar,s.lock?'解锁':'锁定',()=>{s.lock=!s.lock;});
    button(bar,'原版',()=>{data.enabled=false;focus=null;});
    for(const mode of ['新建','复制','改名'])button(bar,mode,()=>edit(mode));
    button(bar,'重置',()=>{
      if(confirm('重置当前工作区布局？')){data.spaces[data.index]=preset(s.name);focus=null;}
    },s.lock);
    button(bar,'删除',()=>{
      if(confirm('删除工作区「'+s.name+'」？')){data.spaces.splice(data.index,1);data.index=0;focus=null;}
    },s.lock||data.spaces.length===1);
    if(error)add(bar,'span',error);
    position();
  }
  function sync(){
    const combat=locateBattle(),next=combat||locate();
    if(next===nodes || next?.every((e,i)=>nodes?.[i]===e))return;
    nodes?.forEach(e=>e?.removeAttribute(mark));
    if(next && (!nodes||battle!==!!combat)){
      battle=!!combat;names=battle?battleNames:homeNames;load();front=2;
    }
    nodes=next;focus=null;
    nodes?.forEach((e,i)=>e?.setAttribute(mark,i===0?'container':i===1?'main':i-2));
    render();
  }
  document.addEventListener('pointerdown',e=>{
    if(!nodes||!data.enabled)return;
    const i=battle&&e.target.closest?.('.log-toolbar')?4:nodes.slice(2).findIndex(n=>n?.contains(e.target));
    if(i>=0&&current().windows[i]&&front!==i){front=i;position();}
  },true);
  let queued=false;
  new MutationObserver(records=>{
    if(queued)return;
    if(nodes && nodes.every(n=>!n||n.isConnected)){
      if(!battle && nodes[4].querySelector('[aria-controls$="-panel-backpack"]'))return;
      // Ignore changing damage numbers, counters and individual buff icons.
      if(battle && !records.some(r=>r.target===nodes[0] || r.target===nodes[1] ||
        r.target===nodes[3].parentElement))return;
    }
    queued=true;requestAnimationFrame(()=>{queued=false;sync();});
  }).observe(document.body,{subtree:true,childList:true});
  window.addEventListener('resize',render);
  sync();
})();
