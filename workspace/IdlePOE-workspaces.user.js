// ==UserScript==
// @name         IdlePOE 多工作区
// @namespace    idlepoe.wil
// @version      0.8.4
// @description  物品与冒险子页浮窗、多级菜单、原生异界地图五区拆分、固定页独立加载、战斗浮窗
// @match        https://poe.faith.wang/*
// @grant        none
// @noframes
// @run-at       document-idle
// @license      MIT
// ==/UserScript==
(() => {
  'use strict';
  const homeNames=['角色概览','装备与属性','物品与冒险'];
  const atlasNames=['特殊入口','地图筛选与列表','当前地图','刷图队列','装置配置'];
  const atlasPreset=()=>({enabled:false,windows:Array(5).fill(null),hidden:[]});
  const battleNames=['光环','战斗动画','伤害统计','增益与减益','战斗日志'];
  let names=homeNames,battle=false;
  const limit=(n,min,max)=>Math.max(min,Math.min(n,max));
  const preset=(name,hidden=[],count=names.length)=>({
    name,hidden,reverse:false,split:count===5?60:40,lock:false,windows:Array(count).fill(null)
  });
  const companion=()=>({parts:[2],width:410});
  const validSide=c=>c===undefined || (c && Number.isInteger(c.width)&&c.width>=320&&c.width<=720&&
    (!c.rect||['x','y','w','h'].every(k=>Number.isFinite(c.rect[k])))&&Array.isArray(c.parts)&&new Set(c.parts).size===c.parts.length&&
    c.parts.every(i=>Number.isInteger(i)&&i>=0&&i<battleNames.length));
  const initial=(combat=false)=>({version:2,enabled:false,index:0,spaces:combat?[
    preset('战斗全览',[],5),preset('仅看统计',[0,1,3,4],5),preset('统计与日志',[0,1,3],5)
  ]:[
    preset('并排对照'),preset('物品优先',[0,1])
  ]});
  function decode(raw,count=names.length){
    const d=JSON.parse(raw);
    const valid=w=>w===null || (w && ['x','y','w','h'].every(k=>Number.isFinite(w[k])));
    const validAtlas=a=>a===undefined||(a&&typeof a.enabled==='boolean'&&
      Array.isArray(a.windows)&&a.windows.length===5&&a.windows.every(valid)&&
      Array.isArray(a.hidden)&&new Set(a.hidden).size===a.hidden.length&&
      a.hidden.every(i=>Number.isInteger(i)&&i>=0&&i<5));
    if(d?.version!==2 || typeof d.enabled!=='boolean'|| !Array.isArray(d.spaces) ||
       !Number.isInteger(d.index)|| !d.spaces[d.index] ||
       !d.spaces.every(s=>s && validAtlas(s.atlas) &&
         (s.pages===undefined||Array.isArray(s.pages)&&s.pages.every(p=>p&&typeof p.key==='string'&&p.rect&&valid(p.rect))) && validSide(s.companion) && typeof s.name==='string' && typeof s.lock==='boolean' &&
         typeof s.reverse==='boolean' && Number.isInteger(s.split) && s.split>=25 && s.split<=75 &&
         Array.isArray(s.windows)&&s.windows.length===count&&s.windows.every(valid)&&
         Array.isArray(s.hidden)&&s.hidden.every(i=>Number.isInteger(i)&&i>=0&&i<count)&&new Set(s.hidden).size===s.hidden.length))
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
    module.exports={atlasPreset,decode,fit,columns,initial,resolveBattle,inheritedContext};return;
  }
  if(window.top!==window||document.getElementById('ipoe-native'))return;
  // Keep all Vue-owned nodes and their parents intact.
  function locateBattle(){
    const stage=document.querySelector('.battle-stage:not(#ipoe-native *)');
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
      // Retire only the old outer inventory window, never the battle statistics.
      if(!battle)for(const space of data.spaces)space.windows[2]=null;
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
    .sideRow:first-child{cursor:move;touch-action:none;user-select:none;flex-wrap:nowrap}
    .sideRow:first-child button{padding:3px 4px}
    .sideRow:first-child strong,.sideRow span{white-space:nowrap;min-width:0;overflow:hidden;text-overflow:ellipsis}
    .side .grip{position:absolute;right:0;bottom:0;z-index:1}
    .sideRow span{flex:1;color:#87cebb;text-align:right;padding-right:6px}
    .sideRow input{min-width:48px;flex:1}
    .bar{bottom:6px;left:50%;transform:translateX(-50%);gap:4px;padding:4px}
    .bar button{min-width:55px}
    .rail{position:fixed;left:4px;top:50%;transform:translateY(-50%);z-index:905;display:flex;flex-direction:column;gap:4px;padding:4px;width:64px;max-height:calc(100dvh - 100px);overflow:auto;background:#19222c;color:#eee;font:13px/1.35 system-ui;border-radius:8px;border:1px solid #465363}
    .rail button{min-height:44px;padding:6px 3px;white-space:normal;text-wrap:balance;flex-shrink:0}
    .rail button[aria-expanded=true]{background:#87cebb;color:#102529}
    .menu:not(.fromRail){left:50%;top:auto;bottom:56px;transform:translateX(-50%);max-width:calc(100vw - 12px)}
    .menu.fromRail details:not([open]){display:none}
    .menu.fromRail summary{pointer-events:none;list-style:none}
    .bar button{height:32px;flex-shrink:0;border-color:transparent;background:transparent}
    .bar button:hover{background:#284353}
    .bar button[aria-expanded=true]{background:#87cebb;color:#102529}
    .title span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
    .title button{padding:3px 5px}
    .waiting{position:fixed;background:#17212b;color:#d4e2ec;padding:12px;font:13px system-ui;overflow:auto}
    .side.folded{bottom:auto}
    .side.folded>:not(:first-child){display:none!important}
    .menu{position:fixed;left:72px;top:50%;transform:translateY(-50%);z-index:906;width:310px;max-width:calc(100vw - 78px);
      max-height:calc(100dvh - 62px);overflow:auto;background:#17212b;border:1px solid #477466;
      border-radius:9px;box-shadow:0 6px 24px #0008;padding:7px;font:13px/1.5 system-ui;color:#d4e2ec}
    .menu:not([hidden]){display:grid;gap:5px}
    .menu summary{cursor:pointer;padding:6px;color:#9edbcb;background:#21323b;border-radius:5px}
    .menu select,.menu input{width:100%;max-width:none}
    .menu .pair{display:flex;gap:4px;margin-top:4px}
    .pair button:first-child{flex:1;min-width:0;text-align:left;white-space:normal}
    .pair button:last-child{min-width:30px}
    .menu small{display:block;padding:6px;color:#b7c5d0}
    .bar button{padding-inline:1px}
    @media(max-width:300px){.bar{gap:2px;font-size:11px}}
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
  // Keep one live component across home layout changes.
  let side=null;
  function battleBox(){
    const c=current().companion,[w,h]=viewport();
    return fit(c.rect||{x:w-c.width-8,y:6,w:c.width,h:h-12},w,h);
  }
  function positionBattle(){
    if(!side||side.failed)return;
    const c=current().companion,box=side.box,[w,h]=viewport();
    const r=side.large?{x:0,y:0,w,h}:battleBox();
    Object.assign(box.style,{left:(innerWidth-w+r.x)+'px',top:(50+r.y)+'px',width:r.w+'px',
      height:c.fold?'auto':r.h+'px',bottom:'auto',right:'auto',zIndex:front===-1?'899':c.pin?'897':'865'});
    side.grip.hidden=!!(c.fold||side.large||current().lock);
    side.max.textContent=side.large?'还原':'放大';
  }
  function moveBattle(e,resize){
    if(e.button!==0||e.target.closest('button')||current().lock||side.large)return;
    const t=e.currentTarget,c=current().companion,r=battleBox();
    t.setPointerCapture(e.pointerId);
    t.onpointermove=p=>{
      const x=p.clientX-e.clientX,y=p.clientY-e.clientY;
      c.rect=fit(resize?{...r,w:r.w+x,h:r.h+y}:{...r,x:r.x+x,y:r.y+y},...viewport());
      positionBattle();
    };
    t.onlostpointercapture=()=>{t.onpointermove=null;save();};
  }
  // Resolve only the game's public, ordinary battle route, without navigating.
  async function resolveBattle(router){
    const target=router.resolve('/battle');
    const record=target.matched?.at(-1);
    if(target.path!=='/battle'||record?.path!=='/battle'||record.redirect||
       target.matched.some(r=>r.meta?.requiresAdmin||r.meta?.requiresSponsor))
      throw Error('无法确认普通战斗路由');
    let view=record.components?.default;
    // Vue Router replaces lazy loaders with resolved components after first visit.
    if(typeof view==='function'&&!view.displayName&&!view.props&&!view.__vccOpts){
      if(view.length!==0)throw Error('无法识别战斗加载器');
      view=await view();
    }
    view=view?.default??view;
    if(!view||typeof view!=='object'||(!view.setup&&!view.render&&!view.__vccOpts))
      throw Error('战斗组件格式已变化');
    return view;
  }
  async function vueFactory(){
    // Reuse the same hashed module already requested by the page.
    const urls=new Set([...document.querySelectorAll('link[rel=modulepreload]')].map(l=>l.href));
    for(const entry of performance.getEntriesByType('resource'))urls.add(entry.name);
    for(const url of urls){
      const asset=new URL(url,location.href);
      if(asset.origin!==location.origin||!/^\/assets\/vue-core[-.\w]*\.js$/.test(asset.pathname))continue;
      const mod=await import(asset.href);
      const factory=mod.createApp??Object.values(mod).find(v=>typeof v==='function'&&
        /\.createApp\(/.test(Function.prototype.toString.call(v)));
      if(typeof factory==='function')return factory;
    }
    throw Error('未识别本站 Vue 运行时');
  }
  function inheritedContext(root,router){
    const current=router.currentRoute.value;
    if(current.path!=='/')throw Error('请先返回首页');
    // The Home route owns character and shared providers. Do not copy character data.
    for(const record of current.matched){
      const owner=record.instances?.default?.$;
      if(owner?.provides?.character&&!owner.isUnmounted)return owner.provides;
    }
    if(root._context.provides?.character)return root._context.provides;
    const seen=new Set();
    function visit(v){
      if(!v||typeof v!=='object'||seen.has(v))return;
      seen.add(v);
      const instance=v.component;
      if(instance?.isUnmounted)return;
      if(instance?.provides?.character)return instance.provides;
      const found=visit(instance?.subTree)||visit(v.suspense?.activeBranch);
      if(found)return found;
      if(Array.isArray(v.children))for(const item of v.children){
        const context=visit(item);if(context)return context;
      }
    }
    const provides=visit(root._container?._vnode);
    if(!provides)throw Error('未找到角色上下文');
    return provides;
  }
  function release(session){
    clearInterval(session.timer);clearTimeout(session.timeout);
    session.off?.();session.off=null;
    const app=session.app;session.app=null;
    try{app?.unmount();}catch{console.warn('战斗面板卸载异常，请刷新页面');}
    session.mount.remove();session.style.remove();
  }
  function stopSide(){
    const session=side;if(!session)return;
    side=null;release(session);session.box.remove();
  }
  function failSide(session,message){
    if(side!==session||session.failed)return;
    session.failed=true;release(session);
    session.status.textContent=message;
    session.opts.replaceChildren();
    const hint=add(session.box,'div','请关闭侧栏后使用原生战斗日志。未打开其他页面。','sideRow');
    hint.setAttribute('role','alert');
  }
  function readStats(session){
    if(side!==session||session.failed)return;
    const text=session.mount.querySelector('.battle-stage > .dps-panel')?.textContent;
    if(!text){
      session.text=null;session.last=0;
      session.status.textContent=session.mount.querySelector('.log-canvas-wrapper')?'等待战斗统计':'等待原生组件';
      return;
    }
    if(session.text!==null&&text!==session.text)session.last=Date.now();
    session.text=text;
    const age=Math.floor((Date.now()-session.last)/1000);
    session.status.textContent=!session.last?'已加载 · 等待数值变化':age<3?'统计有更新':'上次变化 '+age+' 秒前';
  }
  async function mountBattle(session){
    const root=document.querySelector('#app')?.__vue_app__;
    const router=root?.config?.globalProperties?.$router;
    if(!router?.resolve||!router.afterEach)return failSide(session,'未识别游戏路由');
    try{
      session.off=router.afterEach((to,from,failure)=>{
        if(!failure&&to.path!=='/'&&side===session){stopSide();render();}
      });
      const [view,factory]=await Promise.all([resolveBattle(router),vueFactory()]);
      if(side!==session||session.failed||!session.mount.isConnected)return;
      const provides=inheritedContext(root,router);
      const app=factory(view);
      if(!app?.mount||app.version!==root.version)throw Error('运行时版本不匹配');
      // A component root only. Never install another router, store, or game shell.
      Object.assign(app._context.components,root._context.components);
      Object.assign(app._context.directives,root._context.directives);
      app._context.provides=Object.create(provides);
      // Vue looks up global properties as own keys. Preserve the live $route getter.
      Object.defineProperties(app.config.globalProperties,
        Object.getOwnPropertyDescriptors(root.config.globalProperties));
      app.config.errorHandler=()=>queueMicrotask(()=>failSide(session,'原生战斗组件运行异常'));
      session.app=app;
      app.mount(session.mount);
      if(side!==session)return;
      readStats(session);
      session.timer=setInterval(()=>readStats(session),1000);
      session.timeout=setTimeout(()=>{
        if(!session.mount.querySelector('.battle-stage,.log-canvas-wrapper'))failSide(session,'未出现战斗区域');
      },15000);
    }catch(e){
      failSide(session,/^(未识别|未找到|无法|请先|战斗组件|运行时)/.test(e.message)?e.message:'加载战斗组件失败');
    }
  }
  function toggleSide(){
    if(side){stopSide();return;}
    current().companion??=companion();
    const box=add(ui,'aside','','side');
    const row=add(box,'div','','sideRow');
    add(row,'strong','原生战斗');
    const status=add(row,'span','加载中…');
    const pin=button(row,'Pin',()=>{const c=current().companion;c.pin=!c.pin;},false,'固定战斗侧栏');
    const fold=button(row,'折叠',()=>{const c=current().companion;c.fold=!c.fold;},false,'折叠战斗侧栏');
    const max=button(row,'放大',()=>{side.large=!side.large;current().companion.fold=false;},false,'放大战斗窗口');
    button(row,'归位',()=>{delete current().companion.rect;side.large=false;},false,'归位战斗窗口');
    row.onpointerdown=e=>moveBattle(e,false);
    box.addEventListener('pointerdown',()=>{front=-1;position();},true);
    button(row,'×',stopSide,false,'关闭战斗侧栏');
    const opts=add(box,'div','','sideRow');
    // Project the light DOM into the sidebar so the game's original CSS still applies.
    const slot=add(box,'slot');slot.name='battle';
    const mount=add(host,'div');mount.id='ipoe-battle-root';mount.slot='battle';
    const style=add(document.head,'style');
    const grip=add(box,'div','','grip');
    grip.onpointerdown=e=>moveBattle(e,true);
    front=-1;
    const session=side={box,pin,fold,max,grip,opts,mount,style,status,text:null,last:0};
    mountBattle(session);
  }
  function updateSideStyle(){
    if(!side?.style||side.failed)return;
    const shown=current().companion.parts;
    const scope='#ipoe-battle-root';
    const rules=[
      scope+'{min-width:0;min-height:0;flex:1;overflow:auto;background:#141414}',
      scope+' .container{max-width:100%!important;width:100%!important;height:auto!important;padding:4px!important;box-sizing:border-box}',
      scope+' .battle-stage{display:flex!important;flex-direction:column!important;align-items:stretch!important;gap:6px!important}',
      scope+' .battle-stage>.arena-panel{display:contents!important}',
      scope+' .arena-header{flex-wrap:wrap!important}',
      scope+' .battle-arena{align-self:center}',
      scope+' .arena-footer{flex-wrap:wrap!important;order:3}',
      scope+' .dps-panel{width:100%!important;min-width:0!important;box-sizing:border-box;order:2}',
      scope+' .dps-card{min-width:0!important;overflow-wrap:anywhere}',
      scope+' .log-canvas-wrapper{max-width:100%}'
    ];
    ['.auras-bar','.battle-arena,.arena-header','.dps-panel','.arena-footer','.log-toolbar,.log-canvas-wrapper'].forEach((group,i)=>{
      if(shown.includes(i))return;
      for(const selector of group.split(',')){
        const canvas=selector==='.battle-arena'||selector==='.log-canvas-wrapper';
        rules.push(scope+' '+selector+(canvas?
          '{position:fixed!important;visibility:hidden!important;pointer-events:none!important;left:-200vw!important;top:0!important;width:410px!important}':
          '{display:none!important}'));
      }
    });
    side.style.textContent=rules.join('\n');
  }
  function renderSide(){
    if(!side)return;
    if(!nodes||battle||!data.enabled){stopSide();return;}

    if(side.failed)return;
    const s=current(),config=s.companion??=companion();
    const {box,opts}=side;
    box.classList.toggle('folded',!!config.fold);
    box.style.zIndex=config.pin?'897':'865';
    side.pin.classList.toggle('on',!!config.pin);
    side.pin.setAttribute('aria-pressed',String(!!config.pin));
    side.fold.textContent=config.fold?'展开':'折叠';
    positionBattle();
    opts.replaceChildren();
    ['光环','动画','统计','状态','日志'].forEach((name,i)=>{
      const on=config.parts.includes(i);
      const b=button(opts,name,()=>{
        config.parts=on?config.parts.filter(n=>n!==i):[...config.parts,i];
      },s.lock,'战斗侧栏 · '+battleNames[i]);
      if(on)b.className='on';
    });
    updateSideStyle();
  }
  const mark='data-ipoe-native';
  const sel=i=>'['+mark+'="'+i+'"]';
  // Keep the native tab state and Vue event ownership intact. Only the layout changes.
  let atlasNodes=null;
  const atlasKey=3;
  const atlasMark='data-ipoe-atlas';
  function locateAtlas(home){
    const root=home?.querySelector('[role="tabpanel"][id$="-panel-realm"] .atlas-backpack');
    if(!root)return null;
    const query=s=>root.querySelector(s);
    const group=query('.atlas-endgame-bar > .endgame-bar-group');
    const list=query(':scope > .atlas-main');
    const active=query('.atlas-side > .active-map-card');
    const queue=query('.device-panels > #atlas-device-panel-queue');
    const config=query('.device-panels > #atlas-device-panel-config');
    if(!group||!list||!queue||!config||queue.parentElement!==config.parentElement)return null;
    return [group,list,active,queue,config,root];
  }
  const atlasOn=()=>atlasNodes&&!battle&&!current().hidden.includes(2)&&current().atlas?.enabled;
  let activeMenu='',activeGroup='',railGroup='';
  function updateRail(){
    const panel=controls.querySelector('[data-menu="组件"]');
    if(!panel)return;
    panel.classList.toggle('fromRail',!!railGroup);
    controls.querySelectorAll('.rail button').forEach(b=>b.setAttribute('aria-expanded',String(b.textContent===railGroup)));
    if(railGroup)for(const d of panel.querySelectorAll('details'))d.open=d.firstChild.textContent===railGroup;
  }
  function showMenu(name,category=''){
    railGroup=category;
    if(category)activeGroup=category;
    activeMenu=name;
    controls.querySelectorAll('.menu').forEach(m=>m.hidden=m.dataset.menu!==name);
    controls.querySelectorAll('.bar [aria-expanded]').forEach(b=>b.setAttribute('aria-expanded',String(!category&&b.textContent===name)));
    updateRail();
  }
  document.addEventListener('pointerdown',e=>{
    if(activeMenu&&!e.composedPath().some(n=>n.getRootNode?.()===ui&&n.matches?.('.bar,.rail,.menu')))showMenu('');
  },true);
  document.addEventListener('keydown',e=>{
    if(activeMenu&&e.key==='Escape'){
      e.stopPropagation();
      controls.querySelector('[aria-expanded="true"]')?.focus();
      showMenu('');
    }
  },true);
  function menu(bar,name){
    const b=add(bar,'button',name);
    b.setAttribute('aria-expanded',String(!railGroup&&activeMenu===name));
    b.onclick=()=>showMenu(activeMenu===name&&!railGroup?'':name);
    const panel=add(controls,'div','','menu');
    panel.dataset.menu=name;panel.hidden=activeMenu!==name;
    return panel;
  }
  function group(parent,name){
    const el=add(parent,'details');
    add(el,'summary',name);
    el.open=activeGroup===name;
    el.ontoggle=()=>{
      if(!el.isConnected)return;
      if(el.open){
        activeGroup=name;
        for(const other of parent.children)if(other!==el)other.open=false;
      }else if(activeGroup===name)activeGroup='';
    };
    return el;
  }
  function componentRow(parent,label,i,state,j){
    const pair=add(parent,'div','','pair'),hidden=state.hidden.includes(j);
    const locked=current().lock;
    const locate=button(pair,(hidden?'○ ':state.windows[j]&&!(i===2&&atlasOn())?'↗ ':'✓ ')+label,()=>{
      if(hidden)state.hidden=state.hidden.filter(v=>v!==j);
      front=i;focus=null;activeMenu='';
      const target=isAtlas(i)?atlasNodes[j]:nodes[i+2];
      requestAnimationFrame(()=>{
        if(!target?.isConnected)return;
        if(getComputedStyle(target).position!=='fixed')target.scrollIntoView({block:'nearest'});
        target.animate([{outline:'3px solid #87cebb',outlineOffset:'-3px'},
          {outline:'3px solid transparent',outlineOffset:'-3px'}],{duration:1100});
      });
    },hidden&&locked,'定位'+label);
    if(!hidden)locate.className='on';
    if(!hidden&&state.windows[j]&&!(i===2&&atlasOn()))locate.dataset.floating=label;
    button(pair,hidden?'显示':'隐藏',()=>{
      if(hidden)state.hidden=state.hidden.filter(v=>v!==j);else state.hidden.push(j);
      focus=null;front=i;
    },locked,'显示或收起'+label);
    return pair;
  }
  // Navigation only. The game owns lazy loading and all gameplay commands.
  function openPage(s,page){
    if(!page||s.lock&&s.hidden.includes(2))return false;
    recovery++;
    const tab=page.tab;
    if(!tab.isConnected||!nodes[4].contains(tab)||!tab.matches('[role=tab][aria-controls]')||
       tab.closest('[aria-disabled=true],.ant-tabs-tab-disabled,:disabled'))return false;
    s.hidden=s.hidden.filter(i=>i!==2);
    focus=null;
    if(tab.getAttribute('aria-selected')!=='true')tab.click();
    return true;
  }
  function atlasToolbar(bar,s,parent){
    const section=group(parent,'异界');
    const mapTab=pages.find(p=>p.key==='realm');
    if(!atlasNodes||s.hidden.includes(2)||(!s.atlas?.enabled&&mapTab?.tab.getAttribute('aria-selected')==='false')){
      const realm=pages.find(p=>p.key==='realm');
      if(!realm){add(section,'small','未识别异界地图标签。');return;}
      button(section,'打开并拆分异界',()=>{
        if(openPage(s,realm)){
          (s.atlas??=atlasPreset()).enabled=true;
          activeGroup='异界';
        }
      },s.lock);
      if(s.lock)add(section,'small','请先解锁工作区。');
      else if(realm.tab.getAttribute('aria-selected')==='true')add(section,'small','等待游戏加载异界区域。');
      return;
    }

    const a=s.atlas??=atlasPreset();
    const main=button(bar,a.enabled?'合回异界':'拆分异界',()=>{
      a.enabled=!a.enabled;focus=null;
    },s.lock);
    if(!a.enabled){button(section,'展开异界五区',()=>{a.enabled=true;focus=null;},s.lock);return;}
    main.className='on';
    const tray=add(section,'div','','atlasBar');
    atlasNames.forEach((label,j)=>{
      if(!atlasNodes[j]){add(tray,'small',label+' · 暂无地图卡片');return;}
      const i=j+atlasKey,hidden=a.hidden.includes(j);
      const pair=componentRow(tray,label,i,a,j);
      button(pair,a.windows[j]?'↙':'↗',()=>{
        const width=[610,780,380,390,440][j],height=[185,630,365,485,620][j];
        a.windows[j]=a.windows[j]?null:{
          x:j===1?24:Math.max(0,innerWidth-width-24-(j===3?400:0)),
          y:[12,32,42,76,106][j],w:width,h:height
        };
        focus=null;front=i;
      },s.lock||hidden,(a.windows[j]?'归位':'浮动')+label);
      if(!hidden&&a.windows[j])windowBar(i);
    });
    button(bar,'全部归位',()=>{s.atlas=atlasPreset();s.atlas.enabled=true;focus=null;},s.lock);
  }
  function atlasRules(rules,s){
    const a=s.atlas,root='['+atlasMark+']';
    const docked=j=>atlasNodes[j]&&!a.hidden.includes(j)&&!a.windows[j];
    const deviceVisible=[3,4].some(j=>atlasNodes[j]&&!a.hidden.includes(j));
    const sideVisible=docked(2)||deviceVisible;
    const both=docked(1)&&sideVisible;
    rules.push(
      root+'{container-type:normal;grid-template-columns:minmax(0,1fr)!important;grid-template-rows:auto!important;align-items:start!important}',
      root+' > .atlas-endgame-bar{flex-wrap:wrap;gap:6px;grid-area:auto / 1 / auto / -1!important}',
      root+' .endgame-bar-group{flex-wrap:wrap;align-content:flex-start}',
      root+' > .atlas-main,'+root+' > .atlas-side{grid-area:auto!important;min-width:0!important;width:100%!important;box-sizing:border-box}',
      root+' > .atlas-main{order:1}',root+' > .atlas-side{order:2}',
      root+' .device-panels{display:flex!important;flex-direction:column;gap:10px;height:auto!important}',
      root+' .device-panels > [role=tabpanel]{min-width:0;box-sizing:border-box;padding:8px;max-height:56vh;overflow:auto;border:1px solid #3c4855;border-radius:6px}',
      root+' .device-panels > [role=tabpanel]::before{display:block;font-weight:600;color:#a0d9ca;margin-bottom:8px}',
      sel(6)+'::before{content:"刷图队列"}',sel(7)+'::before{content:"装置配置"}',
      root+' .toolbox, '+root+' .toolbox-filters, '+root+' .toolbox-actions{flex-wrap:wrap;max-width:100%;height:auto!important}',
      root+' .maps-grid{min-width:0;grid-template-columns:repeat(auto-fit,minmax(min(100%,330px),1fr))!important}',
      root+' .atlas-side .side-card{min-width:0;box-sizing:border-box}',
      root+' .device-panel-inner{min-width:0}'
    );
    // Container width tracks the actual inventory column, including a docked battle sidebar.
    if(both)rules.push(
      sel(2)+' [role=tabpanel][id$="-panel-realm"]{container-type:inline-size;container-name:ipoeAtlas}',
      '@container ipoeAtlas (min-width:790px){'+root+'{grid-template-columns:minmax(0,1fr) minmax(330px,31%)!important}'+
      root+' > .atlas-main{grid-area:2/1!important}'+root+' > .atlas-side{grid-area:2/2!important}}'
    );
    if(!deviceVisible)rules.push(root+' .device-card{display:none!important}');
    else if(!docked(3)&&!docked(4))rules.push(root+' .device-panels{display:contents!important}');
    if(!sideVisible)rules.push(root+' > .atlas-side{display:contents!important}');
    for(let j=0;j<5;j++){
      const target=sel(atlasKey+j);
      if(a.hidden.includes(j))rules.push(target+'{display:none!important}');
      else if(j>=3)rules.push(root+' .device-panels > '+target+'{display:block!important}');
    }
  }
  // Keep each native tab pane in its original Vue tree, even when another tab is selected.
  const pageBase=8;
  let pages=[];
  // Lazy tab panes can be present before Vue mounts their contents.
  function populated(panel){
    if(!panel||panel.querySelector(':scope > .state-loading'))return false;
    if(panel.textContent.trim())return true;
    return !!panel.querySelector('input,select,textarea,button,canvas,img,svg,video,table,[role=grid],[role=list]');
  }
  // Retain a component definition, never a detached DOM tree. Only mount a
  // second instance once Vue has actually removed the original tab contents.
  // The game's top-level tabs keep a shell and remove its slot on deactivation.
  // Guard only that instance, not the tab list or the shared component definition.
  const guards=new Map();
  function guardPane(page){
    const panel=page.panel;
    if(!panel||!page.ready||panel.querySelector(':scope > .state-loading'))return;
    const existing=guards.get(page.key);
    if(existing?.panel===panel&&!existing.vm.isUnmounted)return;
    const seen=new Set();
    function find(v){
      if(!v||typeof v!=='object'||seen.has(v))return;
      seen.add(v);
      const vm=v.component;
      if(vm&&!vm.isUnmounted&&vm.subTree?.el===panel&&typeof vm.subTree.type==='string'&&
         typeof vm.render==='function'&&vm.props&&typeof vm.props.active==='boolean')return vm;
      const child=find(vm?.subTree)||find(v.suspense?.activeBranch);
      if(child)return child;
      if(Array.isArray(v.children))for(const item of v.children){const node=find(item);if(node)return node;}
    }
    const vm=find(document.querySelector('#app')?._vnode);
    if(!vm)return;
    existing?.release();
    const original=vm.render;
    function keepContent(...args){
      if(!vm.props.active&&vm.subTree?.el===panel&&panel.isConnected&&populated(panel))return vm.subTree;
      return original.apply(this,args);
    }
    vm.render=keepContent;
    guards.set(page.key,{panel,vm,release(){
      if(vm.render!==keepContent)return;
      vm.render=original;
      if(!vm.isUnmounted&&panel.isConnected)vm.proxy?.$forceUpdate?.();
    }});
  }
  const retained=new Map();
  function paneComponent(panel){
    const root=document.querySelector('#app')?._vnode;
    const seen=new Set(),matches=[];
    function visit(v){
      if(!v||typeof v!=='object'||seen.has(v))return;
      seen.add(v);
      const vm=v.component,el=v.el;
      if(vm&&!vm.isUnmounted&&el&&el!==panel&&panel.contains(el)&&
         !vm.type.__asyncLoader&&typeof vm.type==='object'&&
         !/^(?:A?TabPane|Transition|KeepAlive|RouterView|A?Spin|A?Button)$/i.test(vm.type.name||'')){
        const end=vm.subTree?.anchor;
        let top=panel;
        while(top!==el&&top.childElementCount===1)top=top.firstElementChild;
        if((el.nodeType===1&&el===top)||
           (el===panel.firstChild&&end===panel.lastChild)){
          matches.push({type:vm.type,props:{...v.props},provides:vm.parent?.provides});
          return;
        }
      }
      visit(vm?.subTree);visit(v.suspense?.activeBranch);
      if(Array.isArray(v.children))v.children.forEach(visit);
    }
    visit(root);
    if(matches.length!==1)return null;
    const info=matches[0];
    for(const key of Object.keys(info.props))if(/^ref$|^ref_|^onVnode|^key$/.test(key))delete info.props[key];
    return info;
  }
  function releasePane(rec){
    const app=rec.app;rec.app=null;
    try{app?.unmount();}catch{console.warn('子页释放失败');}
    rec.mount?.remove();rec.mount=null;
  }
  async function revive(rec){
    rec.pending=true;
    try{
      const factory=await vueFactory();
      if(retained.get(rec.key)!==rec||!rec.home.isConnected||!data.enabled||battle||
         populated(document.getElementById(rec.id)))return;
      const root=document.querySelector('#app')?.__vue_app__;
      if(!root||root!==rec.root)return;
      const app=factory(rec.info.type,rec.info.props);
      if(app.version!==root.version)throw Error('版本不符');
      Object.assign(app._context.components,root._context.components);
      Object.assign(app._context.directives,root._context.directives);
      app._context.provides=Object.create(rec.info.provides||root._context.provides);
      Object.defineProperties(app.config.globalProperties,Object.getOwnPropertyDescriptors(root.config.globalProperties));
      const mount=add(rec.home,'div','','ant-tabs-tabpane');
      mount.id='ipoe-live-panel-'+rec.key;mount.setAttribute('role','tabpanel');
      rec.mount=mount;rec.app=app;
      app.config.errorHandler=()=>queueMicrotask(()=>{if(rec.app===app){rec.failed=true;releasePane(rec);sync();}});
      app.mount(mount);
    }catch{rec.failed=true;releasePane(rec);}
    finally{rec.pending=false;queueMicrotask(sync);}
  }
  function retainPages(home,found){
    const s=current(),wanted=new Set();
    if(home&&data.enabled&&!battle&&!s.hidden.includes(2))for(const p of found){
      const split=p.key==='realm'&&s.atlas?.enabled;
      if(!(split?s.atlas.windows.some((r,i)=>r?.pin&&!s.atlas.hidden.includes(i)):pageRect(s,p)?.pin))continue;
      wanted.add(p.key);
      guardPane(p);
      let rec=retained.get(p.key);
      if(rec&&(rec.home!==home||rec.space!==s)){releasePane(rec);retained.delete(p.key);rec=null;}
      if(p.ready){
        if(rec?.mount)releasePane(rec);
        if(rec?.source===p.panel&&rec.first===p.panel.firstChild&&!rec.failed)continue;
        const info=paneComponent(p.panel);
        if(info)retained.set(p.key,{info,home,space:s,source:p.panel,first:p.panel.firstChild,id:p.panel.id,key:p.key,root:document.querySelector('#app')?.__vue_app__});
        else retained.delete(p.key);
      }else if(rec&&!rec.failed){
        if(rec.mount&&!rec.mount.isConnected)releasePane(rec);
        if(!rec.mount&&!rec.pending)revive(rec);
        if(rec.mount){p.panel=rec.mount;p.ready=populated(p.panel);}
      }
    }
    for(const [key,guard] of guards)if(!wanted.has(key)||!guard.panel.isConnected||guard.vm.isUnmounted){
      guards.delete(key);guard.release();
    }
    for(const [key,rec] of retained)if(!wanted.has(key)){retained.delete(key);releasePane(rec);}
  }
  function findPages(home){
    const list=home?.querySelector('[role=tab][aria-controls$="-panel-backpack"]')?.closest('[role=tablist]');
    if(!list)return [];
    const result=[];
    for(const tab of list.querySelectorAll('[role=tab][aria-controls]')){
      const id=tab.getAttribute('aria-controls'),key=id.split('-panel-')[1];
      if(!key||result.some(p=>p.key===key))continue;
      const node=document.getElementById(id);
      const panel=home.contains(node)?node:null;
      const label=(tab.getAttribute('aria-label')||tab.textContent).trim()||key;
      result.push({key,label,panel,tab,ready:populated(panel)});
    }
    return result;
  }
  const isPage=i=>!battle&&i>=pageBase;
  const isAtlas=i=>!battle&&i>=atlasKey&&i<pageBase;
  const pageRect=(s,page)=>s.pages?.find(p=>p.key===page.key)?.rect;
  const pageVisible=(s,page)=>(page.ready||pageRect(s,page)?.pin)&&!s.hidden.includes(2)&&!(page.key==='realm'&&atlasOn())&&pageRect(s,page);
  function pageMenu(parent,windows,s){
    const section=group(parent,'物品与冒险');

    const hidden=s.hidden.includes(2);
    button(section,hidden?'显示标签区':'收起标签区',()=>{
      if(hidden)s.hidden=s.hidden.filter(i=>i!==2);else s.hidden.push(2);
      focus=null;
    },s.lock,'显示或收起物品与冒险');
    add(section,'small','点名称独立打开或定位。归位后由游戏标签切换。');
    pages.forEach((page,j)=>{
      const i=pageBase+j,open=pageVisible(s,page),saved=pageRect(s,page);
      const split=page.key==='realm'&&atlasOn();
      const launch=()=>{
        // Opening a whole map tab must not silently re-enable the saved split layout.
        if(page.key==='realm'&&s.atlas)s.atlas.enabled=false;
        if(!page.ready){
          if(!openPage(s,page))return;
        }
        if(hidden)s.hidden=s.hidden.filter(k=>k!==2);
        if(!saved){
          const n=s.pages?.length||0;
          const w=Math.round(innerWidth*.48);
          setRect(s,i,{x:n%2?innerWidth-w-20:12,y:20+(n%6)*28,w,h:560});
        }
        focus=null;front=i;
      };
      const row=add(section,'div','','pair');
      const locate=button(row,(open?'↗ ':'')+page.label,()=>{
        if(open&&!page.ready){launch();return;}
        if(!open){launch();return;}
        front=i;focus=null;activeMenu='';
        page.panel.animate([{outline:'3px solid #87cebb'},{outline:'3px solid transparent'}],{duration:1000});
      },!open&&s.lock&&(split||!saved||hidden),(open?'定位子页':'打开子页')+page.label);
      if(open){locate.dataset.floating=page.label;locate.className='on';windowBar(i);}
      if(saved&&!page.ready)add(section,'small',page.label+' 尚无内容，点名称重新打开原生标签。');
      button(row,saved?'归位':split?'请先合回异界':!page.ready?'打开并浮动':'浮动',()=>{
        if(!saved){launch();return;}
        setRect(s,i,null);focus=null;restorePinned(s,page.key);
      },s.lock||(!saved&&split),(saved?'归位子页':'浮动子页')+page.label);
    });
    if(s.pages?.length)button(windows,'子页全部归位',()=>{s.pages=[];focus=null;},s.lock);
  }
  const rectFor=(s,i)=>isPage(i)?pageRect(s,pages[i-pageBase]):isAtlas(i)?s.atlas.windows[i-atlasKey]:s.windows[i];
  function setRect(s,i,rect){
    if(isPage(i)){
      const key=pages[i-pageBase].key;
      s.pages=(s.pages||[]).filter(p=>p.key!==key);
      if(rect)s.pages.push({key,rect});
      return;
    }
    if(isAtlas(i))s.atlas.windows[i-atlasKey]=rect;else s.windows[i]=rect;
  }
  const viewport=()=>[innerWidth-(innerWidth>=480?72:0),Math.max(180,innerHeight-110)];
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
    positionBattle();
    const s=current(),cols=columns(s);
    const rules=battle?battleRules(s,cols):[
      sel('container')+'{width:100%!important;max-width:none!important;box-sizing:border-box;padding-bottom:72px!important}',
      sel('main')+'{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:10px!important;align-items:start!important}',
      sel('main')+'>*{min-width:0!important;grid-column:1/-1}',
      sel(2)+' > .ant-card{width:100%!important;min-width:0!important;flex:auto!important}'
    ];
    if(innerWidth>=480)rules.push(sel('container')+'{padding-left:74px!important;box-sizing:border-box!important}');
    if(!battle&&cols.length===2&&innerWidth>=1100)rules.push('@media(min-width:1100px){'+sel('main')+
      '{grid-template-columns:minmax(0,'+s.split+'fr) minmax(0,'+(100-s.split)+'fr)!important}'+
      cols.map((i,j)=>sel('main')+'>'+sel(i)+'{grid-column:'+(j+1)+'!important;grid-row:2!important}').join('')+'}');
    const splitAtlas=atlasOn();
    if(splitAtlas){
      atlasRules(rules,s);
      // Keep the split map host visible without changing the game's selected tab.
      rules.push(sel(2)+' [role=tabpanel][id$="-panel-realm"]{display:block!important;visibility:visible!important;opacity:1!important;transform:none!important;pointer-events:auto!important;height:auto!important}');
    }
    const ids=(splitAtlas?names.concat(atlasNames):names).map((_,i)=>i);
    for(const wait of controls.querySelectorAll('.waiting')){
      const i=Number(wait.id.slice(4));if(!ids.includes(i))ids.push(i);
    }
    if(!battle)pages.forEach((page,j)=>{
      if(!pageVisible(s,page))return;
      if(!ids.includes(pageBase+j))ids.push(pageBase+j);
      // A translated Ant tab strip otherwise clips fixed panes to the empty strip.
      const path=sel(2)+' :is(.ant-tabs-content,.ant-tabs-content-holder):has('+sel(pageBase+j)+')';
      rules.push(path+'{transform:none!important;contain:none!important;overflow:visible!important}');
    });
    ids.forEach(i=>{
      const wait=ui.querySelector('#wait'+i);
      if(wait){
        // No live node. Preserve only the pinned frame, never stale game controls.
      }else if(isPage(i)){
        rules.push(sel(i).repeat(5)+'{display:block!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important;transform:none!important;min-width:0!important;min-height:0!important}');
      }else if(isAtlas(i)){
        if(!atlasNodes[i-atlasKey]||s.atlas.hidden.includes(i-atlasKey))return;
      }else if(!nodes[i+2])return;
      if(!isPage(i)&&!isAtlas(i)&&s.hidden.includes(i)){
        // Keep the canvas measurable even while the game is updating it.
        const hide=battle && (i===1||i===4)
          ? 'position:fixed!important;visibility:hidden!important;pointer-events:none!important;left:-200vw!important;top:0!important;width:min(90vw,520px)!important;'
          : 'display:none!important';
        rules.push(sel(i)+'{'+hide+'}');return;
      }
      const r=rectFor(s,i);
      if(!r||(splitAtlas&&i===2))return;
      const [width,height]=viewport();
      const box=focus===i?{x:0,y:0,w:width,h:height}:fit(r,width,height);
      if(battle&&i===1){
        box.w=Math.min(box.w,box.h-36);
        box.h=box.w+36;
        if(focus===i)box.x=(width-box.w)/2;
      }
      const {y,w,h}=box,x=innerWidth>=480?box.x+72:box.x;
      const z=front===i?899:r.pin?894:870+(i%8)*3;
      const log=battle&&i===4;
      if(wait)Object.assign(wait.style,{left:x+'px',top:y+86+'px',width:w+'px',height:h-36+'px',zIndex:z});
      if(r.fold||wait){
        rules.push(sel(i).repeat(7)+'{display:none!important}');
        if(log)rules.push(sel('container').repeat(6)+'>.log-toolbar{display:none!important}');
      }
      if(log)rules.push(sel('container')+'>.log-toolbar{position:fixed!important;top:'+(y+86)+
        'px!important;left:'+x+'px!important;width:'+w+'px!important;height:30px!important;box-sizing:border-box;'+
        'margin:0!important;padding:4px 8px;background:#141414;z-index:'+z+'!important}');
      rules.push(sel(i).repeat(5)+'{position:fixed!important;inset:auto!important;left:'+x+'px!important;top:'+(y+86+(log?30:0))+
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
    const r=fit(rectFor(s,i),...viewport()),target=e.currentTarget;
    target.setPointerCapture(e.pointerId);
    target.onpointermove=p=>{
      const dx=p.clientX-e.clientX,dy=p.clientY-e.clientY;
      Object.assign(rectFor(s,i),fit(resize?{...r,w:r.w+dx,h:r.h+dy}:{...r,x:r.x+dx,y:r.y+dy},...viewport()));
      position();
    };
    target.onlostpointercapture=()=>{target.onpointermove=null;save();};
  }
  // A close can coincide with Vue retiring the previous tab. Re-read the actual
  // panels after the patch, and navigate at most once per user action.
  let recovery=0;
  function restorePinned(s,closed){
    const token=++recovery,home=nodes[4];
    requestAnimationFrame(()=>{
      if(token!==recovery||!data.enabled||battle||current()!==s||nodes?.[4]!==home||s.hidden.includes(2))return;
      const live=findPages(home);
      const pins=(s.pages||[]).filter(p=>p.rect?.pin&&!p.rect.fold).map(p=>p.key).reverse();
      if(s.atlas?.enabled&&s.atlas.windows.some((r,j)=>r?.pin&&!r.fold&&!s.atlas.hidden.includes(j)))pins.push('realm');
      for(const key of new Set(pins)){
        const rec=retained.get(key);
        if(key===closed||rec&&!rec.failed)continue;
        const page=live.find(p=>p.key===key);
        if(!page||page.ready&&!(key==='realm'&&s.atlas?.enabled&&!locateAtlas(home)))continue;
        if(page.tab.getAttribute('aria-selected')!=='true'&&openPage(s,page))break;
      }
    });
  }
  function windowBar(i){
    const s=current(),bar=add(controls,'div','','title');bar.id='head'+i;
    add(bar,'span','⠿  '+(isPage(i)?pages[i-pageBase].label:isAtlas(i)?atlasNames[i-atlasKey]:names[i]));
    const r=rectFor(s,i),name=bar.firstChild.textContent.trim().slice(1).trim();
    const pin=button(bar,'Pin',()=>{r.pin=!r.pin;front=i;},false,'固定'+name);
    pin.classList.toggle('on',!!r.pin);
    pin.setAttribute('aria-pressed',String(!!r.pin));
    button(bar,r.fold?'展开':'折叠',()=>{r.fold=!r.fold;focus=null;front=i;},false,(r.fold?'展开':'折叠')+name);
    bar.onpointerdown=e=>{if(!e.target.closest('button'))drag(e,i,false);};
    button(bar,focus===i?'还原':'放大',()=>{r.fold=false;focus=focus===i?null:i;front=i;});
    button(bar,'归位',()=>{setRect(s,i,null);focus=null;if(isPage(i))restorePinned(s,pages[i-pageBase].key);},s.lock);
    button(bar,'×',()=>{
      focus=null;
      if(isPage(i))setRect(s,i,null);
      else{
        const state=isAtlas(i)?s.atlas:s,j=isAtlas(i)?i-atlasKey:i;
        r.pin=r.fold=false;
        if(!state.hidden.includes(j))state.hidden.push(j);
      }
      if(!battle)restorePinned(s,isPage(i)?pages[i-pageBase].key:null);
    },false,'关闭'+name);
    const missing=isPage(i)?!pages[i-pageBase].ready:isAtlas(i)?!atlasNodes?.[i-atlasKey]:!nodes[i+2];
    if(missing){
      const page=isPage(i)?pages[i-pageBase]:isAtlas(i)?pages.find(p=>p.key==='realm'):null;
      const wait=add(controls,'div','游戏已卸载此页，窗口位置已保留。 ','waiting');wait.id='wait'+i;
      wait.hidden=!!r.fold;
      if(page)button(wait,'重新加载',()=>openPage(s,page));
    }
    if(!s.lock&&!r.fold&&focus!==i){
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
    if(nodes&&!battle)retainPages(nodes[4],findPages(nodes[4]));
    renderSide();
    controls.replaceChildren();
    if(!nodes||!data.enabled){
      activeMenu=activeGroup='';
      css.textContent='';
      if(nodes)button(add(controls,'div','','open'),battle?'◫ 战斗工作区':'◫ 工作区',()=>{data.enabled=true;});
      return;
    }
    if(activeMenu!=='组件'||(battle&&railGroup!=='战斗'))railGroup='';
    const rail=add(controls,'nav','','rail');
    for(const name of battle?['战斗']:['首页','物品与冒险','异界','战斗']){
      const b=add(rail,'button',name);
      b.onclick=()=>railGroup===name?showMenu(''):showMenu('组件',name);
    }
    const s=current(),bar=add(controls,'div','','bar');
    const components=menu(bar,'组件'),spaces=menu(bar,'工作区'),windows=menu(bar,'窗口'),settings=menu(bar,'设置');
    const primary=group(components,battle?'战斗':'首页');
    if(!battle){
      pageMenu(components,windows,s);
      atlasToolbar(windows,s,components);
      const companionMenu=group(components,'战斗');
      button(companionMenu,side?'关闭战斗':'＋战斗',toggleSide).className=side?'on':'';
      add(companionMenu,'small','拖动标题栏移动战斗窗口，拖右下角调整大小。');
    }
    add(spaces,'small','当前工作区');
    const select=add(spaces,'select');select.title='切换工作区';
    data.spaces.forEach((v,i)=>select.add(new Option(v.name,i,false,data.index===i)));
    select.onchange=()=>{data.index=Number(select.value);focus=null;save();render();};
    names.forEach((label,i)=>{
      if(!nodes[i+2]||(!battle&&i===2))return;
      const hidden=s.hidden.includes(i);
      const pair=componentRow(primary,label,i,s,i);

      if(i===2&&atlasOn())return;
      button(pair,s.windows[i]?'↙':'↗',()=>{
        s.windows[i]=s.windows[i]?null:{x:36+i*55,y:30+i*35,w:battle?[600,520,400,520,760][i]:Math.round(innerWidth*.62),h:battle?[180,556,300,340,306][i]:530};
        front=i;focus=null;
      },s.lock||hidden,(s.windows[i]?'归位':'浮动')+label);
      if(!hidden&&s.windows[i])windowBar(i);
    });
    if(!battle&&s.atlas?.enabled&&!s.hidden.includes(2)){
      s.atlas.windows.forEach((r,j)=>{
        if(r?.pin&&!atlasNodes?.[j]&&!s.atlas.hidden.includes(j))windowBar(atlasKey+j);
      });
    }
    if(battle)s.windows.forEach((r,i)=>{
      if(r?.pin&&!nodes[i+2]&&!s.hidden.includes(i))windowBar(i);
    });
    components.querySelectorAll('[data-floating]').forEach(entry=>{
      const shortcut=add(windows,'button','定位 · '+entry.dataset.floating);
      shortcut.onclick=entry.onclick;
    });
    if(side)button(windows,'定位 · 战斗',()=>{front=-1;current().companion.fold=false;activeMenu='';});
    if(!windows.childElementCount)add(windows,'small','暂无浮窗。在「组件」中点 ↗ 浮动。');
    add(settings,'small',s.lock?'布局已锁定，可从工作区解锁。':'布局未锁定');
    if(columns(s).length===2&&innerWidth>=(battle?900:1100)){
      button(settings,'互换',()=>{s.reverse=!s.reverse;},s.lock);
      add(settings,'small','左栏宽度');
      const split=add(settings,'input');split.type='range';split.min=25;split.max=75;
      split.value=s.split;split.disabled=s.lock;split.title='左栏宽度';
      split.oninput=()=>{s.split=Number(split.value);position();save();};
    }
    button(spaces,s.lock?'解锁':'锁定',()=>{s.lock=!s.lock;});
    button(spaces,'全部收起',()=>{
      s.hidden=names.map((_,i)=>i);
      if(side)stopSide();
      focus=null;
    },s.lock);
    button(settings,'原版',()=>{data.enabled=false;focus=null;});
    for(const mode of ['新建','复制','改名'])button(spaces,mode,()=>edit(mode));
    button(spaces,'重置',()=>{
      if(confirm('重置当前工作区布局？')){data.spaces[data.index]=preset(s.name);focus=null;}
    },s.lock);
    button(spaces,'删除',()=>{
      if(confirm('删除工作区「'+s.name+'」？')){data.spaces.splice(data.index,1);data.index=0;focus=null;}
    },s.lock||data.spaces.length===1);
    if(error)add(settings,'span',error);
    updateRail();
    bar.title='当前工作区 · '+s.name;
    position();
  }
  function sync(){
    const combat=locateBattle(),next=combat||locate();

    const found=next&&!combat?findPages(next[4]):[];
    if(next&&!combat&&nodes&&next[4]===nodes[4]){
      for(const old of pages){
        if(pageRect(current(),old)?.pin&&!found.some(p=>p.key===old.key))
          found.push({...old,panel:null,ready:false});
      }
    }
    retainPages(next&&!combat&&next[4]===nodes?.[4]?next[4]:null,found);
    const atlas=next&&!combat?locateAtlas(next[4]):null;
    if(found.length===pages.length&&found.every((p,j)=>p.ready===pages[j].ready&&p.tab===pages[j].tab&&p.panel===pages[j].panel&&p.key===pages[j].key&&p.label===pages[j].label)&&
       (next===nodes || next?.every((e,i)=>nodes?.[i]===e))&&
       (atlas===atlasNodes||atlas?.every((e,i)=>atlasNodes?.[i]===e)))return;
    pages.forEach(p=>p.panel?.removeAttribute(mark));
    pages=found;
    pages.forEach((p,j)=>p.panel?.setAttribute(mark,pageBase+j));
    atlasNodes?.forEach(e=>{e?.removeAttribute(mark);e?.removeAttribute(atlasMark);});
    atlasNodes=atlas;
    atlasNodes?.forEach((e,i)=>i===5?e.setAttribute(atlasMark,''):e?.setAttribute(mark,i+atlasKey));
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
    if(atlasOn()){
      const j=atlasNodes.slice(0,5).findIndex(n=>n?.contains(e.target));
      if(j>=0&&current().atlas.windows[j]){
        if(front!==atlasKey+j){front=atlasKey+j;position();}
        return;
      }
    }
    const index=pages.findIndex(p=>pageVisible(current(),p)&&p.panel?.contains(e.target));
    if(index>=0){
      if(front!==pageBase+index){front=pageBase+index;position();}
      return;
    }
    const i=battle&&e.target.closest?.('.log-toolbar')?4:nodes.slice(2).findIndex(n=>n?.contains(e.target));
    if(i>=0&&!(i===2&&atlasOn())&&current().windows[i]&&front!==i){front=i;position();}
  },true);
  let queued=false;
  new MutationObserver(records=>{
    if(retained.size&&records.some(r=>r.type==='childList'&&
       [...retained.values()].some(rec=>r.target===rec.source||!rec.source.isConnected&&r.target===rec.home))){
      queueMicrotask(sync);return;
    }
    if(queued)return;
    if(nodes && nodes.every(n=>!n||n.isConnected)){
      if(!battle && !records.some(r=>nodes[4].contains(r.target)))return;
      // Ignore changing damage numbers, counters and individual buff icons.
      if(battle && !records.some(r=>r.target===nodes[0] || r.target===nodes[1] ||
        r.target===nodes[3].parentElement))return;
    }
    queued=true;requestAnimationFrame(()=>{queued=false;sync();});
  }).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['aria-hidden','aria-selected','hidden']});
  window.addEventListener('pagehide',()=>{stopSide();retainPages(null,[]);});
  window.addEventListener('pageshow',render);
  window.addEventListener('resize',render);
  sync();
})();
