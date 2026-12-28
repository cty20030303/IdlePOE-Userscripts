// ==UserScript==
// @name         IdlePOE 多工作区
// @namespace    idlepoe.wil
// @version      0.4.0
// @description  首页可并排打开原生战斗页，自选统计、动画、状态、光环和日志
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
  const companion=()=>({parts:[2],width:410});
  const validSide=c=>c===undefined || (c && Number.isInteger(c.width)&&c.width>=320&&c.width<=720&&
    Array.isArray(c.parts)&&c.parts.length>0&&new Set(c.parts).size===c.parts.length&&
    c.parts.every(i=>Number.isInteger(i)&&i>=0&&i<battleNames.length));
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
       !d.spaces.every(s=>s && validSide(s.companion) && typeof s.name==='string' && typeof s.lock==='boolean' &&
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
    .side{position:fixed;right:4px;top:50px;bottom:62px;z-index:865;background:#14191e;
      color:#d0dbe5;border:1px solid #43515e;border-radius:8px;display:flex;flex-direction:column;
      overflow:hidden;font:13px/1.4 system-ui;box-shadow:0 5px 18px #0007}
    .sideRow{display:flex;gap:4px;padding:6px;align-items:center;background:#19222c;flex-wrap:wrap}
    .sideRow span{flex:1;color:#87cebb;text-align:right;padding-right:6px}
    .sideRow input{min-width:48px;flex:1}
    .side iframe{border:0;width:100%;min-height:0;flex:1;background:#141414}
    .side a{color:#87cebb;padding:12px}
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
  // This host survives toolbar renders. Never persist permission to open a second game.
  let side=null;
  const sideWidth=()=>Math.min(current().companion?.width??410,Math.max(320,Math.floor(innerWidth*.48)),innerWidth);
  const reserve=()=>side&&innerWidth>=960?sideWidth()+12:0;
  function stopSide(){
    if(!side)return;
    clearInterval(side.timer);
    side.frame.onload=null;
    side.box.remove();
    side=null;
  }
  function toggleSide(){
    if(side){stopSide();return;}
    if(!confirm('会额外加载一个同账号的原生战斗页。允许在子页面运行的其他助手可能重复启动，请先停用有此风险的自动任务。现在打开？'))return;
    current().companion??=companion();
    const box=add(ui,'aside','','side');
    const row=add(box,'div','','sideRow');
    add(row,'strong','实时战斗');
    const status=add(row,'span','连接中…');
    button(row,'×',stopSide,false,'关闭战斗侧栏');
    const opts=add(box,'div','','sideRow');
    const frame=document.createElement('iframe');
    frame.title='IdlePOE 原生战斗';
    const session=side={box,row,opts,frame,status,doc:null,style:null,started:Date.now(),text:null,last:0};
    frame.onload=()=>checkSide(session);
    frame.src='/battle';
    box.append(frame);
    session.timer=setInterval(()=>checkSide(session),1000);
  }
  function checkSide(session){
    if(!session||side!==session)return;
    const {frame,status}=session;
    const elapsed=(Date.now()-session.started)/1000;
    const fail=message=>{
      status.textContent=message;
      frame.hidden=true;
      clearInterval(session.timer);
      frame.onload=null;
      frame.remove();
      if(!session.box.querySelector('a')){
        const link=add(session.box,'a','单独打开原生战斗页');
        link.href='/battle';link.target='_blank';link.rel='noopener';
      }
    };
    try{
      const doc=frame.contentDocument;
      if(!doc || doc.URL==='about:blank'){
        if(elapsed>15)fail('未能内嵌，请关闭后重试');
        return;
      }
      if(doc.location.origin!==location.origin||!/^\/battle\/?$/.test(doc.location.pathname)){
        fail('战斗页已跳转，请检查登录');return;
      }
      if(session.doc!==doc){
        session.doc=doc;session.text=null;session.last=0;
        session.style=doc.createElement('style');doc.head.append(session.style);
        updateSideStyle();
      }
      const stats=doc.querySelector('.battle-stage > .dps-panel');
      if(!stats){
        session.text=null;session.last=0;
        status.textContent=doc.querySelector('.log-canvas-wrapper')?'等待战斗统计':elapsed>15?'未检测到战斗，请检查登录':'加载中…';
        return;
      }
      const text=stats.textContent;
      if(session.text!==null&&text!==session.text)session.last=Date.now();
      session.text=text;
      const age=Math.floor((Date.now()-session.last)/1000);
      status.textContent=!session.last?'已加载 · 等待数值变化':age<3?'统计有更新':'上次变化 '+age+' 秒前';
    }catch{fail('无法访问内嵌页面');}
  }
  function updateSideStyle(){
    if(!side?.style)return;
    const shown=current().companion.parts;
    const hide=(i,selector)=>shown.includes(i)?'':selector+'{display:none!important}';
    side.style.textContent=`
      body{overflow:auto!important}
      .wrapper{height:100vh!important;overflow:auto!important}
      .wrapper>.container{max-width:none!important;width:100%!important;padding:4px!important;box-sizing:border-box}
      .container:has(>.battle-stage){padding:0!important;overflow:visible!important}
      .battle-stage{display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:6px!important}
      .battle-stage>.arena-panel{display:contents!important}
      .battle-stage .arena-header{flex-wrap:wrap!important}
      .battle-stage .battle-arena{align-self:center}
      .battle-stage .arena-footer{flex-wrap:wrap!important;order:3}
      .battle-stage>.dps-panel{width:100%!important;min-width:0!important;box-sizing:border-box;order:2}
      .battle-stage .dps-card{min-width:0!important;overflow-wrap:anywhere}
      .log-canvas-wrapper{max-width:100%}
      [role=menu],.wrapper~footer{display:none!important}
      ${hide(0,'.auras-bar')}
      ${hide(2,'.battle-stage>.dps-panel')}
      ${hide(3,'.battle-stage .arena-footer')}
      ${hide(4,'.log-toolbar')}
      ${[1,4].filter(i=>!shown.includes(i)).map(i=>(i===1?'.battle-stage .battle-arena,.battle-stage .arena-header':'.log-canvas-wrapper')+
        '{position:fixed!important;visibility:hidden!important;pointer-events:none!important;left:-200vw!important;top:0!important;width:90vw!important}').join('')}
    `;
  }
  function renderSide(){
    if(!side)return;
    if(!nodes||battle||!data.enabled){stopSide();return;}
    const s=current(),config=s.companion??=companion();
    const {box,opts}=side;
    box.style.width=sideWidth()+'px';
    opts.replaceChildren();
    ['光环','动画','统计','状态','日志'].forEach((name,i)=>{
      const on=config.parts.includes(i);
      const b=button(opts,name,()=>{
        config.parts=on?config.parts.filter(n=>n!==i):[...config.parts,i];
      },s.lock||(on&&config.parts.length===1),'战斗侧栏 · '+battleNames[i]);
      if(on)b.className='on';
    });
    const width=add(opts,'input');width.type='range';width.title='战斗侧栏宽度';
    width.min=320;width.max=720;width.value=config.width;width.disabled=s.lock;
    width.oninput=()=>{
      config.width=Number(width.value);box.style.width=sideWidth()+'px';position();save();
    };
    updateSideStyle();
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
    if(reserve())rules.push(sel('container')+'{width:calc(100% - '+reserve()+'px)!important;margin-left:0!important;margin-right:auto!important;min-width:0!important;overflow-x:auto}');
    if(!battle&&cols.length===2&&innerWidth-reserve()>=1100)rules.push('@media(min-width:1100px){'+sel('main')+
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
    renderSide();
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
    if(!battle)button(bar,side?'关闭战斗':'＋战斗',toggleSide).className=side?'on':'';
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
  window.addEventListener('pagehide',stopSide);
  window.addEventListener('pageshow',render);
  window.addEventListener('resize',render);
  sync();
})();
