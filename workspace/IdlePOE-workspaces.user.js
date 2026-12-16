// ==UserScript==
// @name         IdlePOE 多工作区
// @namespace    idlepoe.wil
// @version      0.1.0
// @description  保留原游戏，组合独立的库存查询面板和多套桌面布局
// @match        https://poe.faith.wang/*
// @grant        none
// @noframes
// @run-at       document-idle
// @license      MIT
// ==/UserScript==
(() => {
  'use strict';
  const types = ['背包','仓库','技能石','异界地图'];
  const panel = type => ({type,page:1,query:'',scroll:0});
  const group = tab => ({tabs:[tab],active:0,x:40,y:24,w:400,h:440});
  const space = name => ({name,locked:false,width:390,root:null,floats:[]});
  const initial = () => ({
    version:1, enabled:false, current:0, spaces:[
      {...space('冒险'),root:group(panel(3))},
      {...space('整理'),root:{axis:'column',ratio:.5,a:group(panel(0)),b:group(panel(1))}}
    ]
  });
  function remove(node,target) {
    if (!node || node===target) return null;
    if (node.axis) {
      node.a=remove(node.a,target);
      node.b=remove(node.b,target);
      if (!node.a || !node.b) return node.a || node.b;
    }
    return node;
  }
  function insert(node,target,added,side) {
    if (!node) return added;
    if (node===target) {
      if (side==='center') {
        node.active=node.tabs.length;
        node.tabs.push(...added.tabs);
        return node;
      }
      const first=['left','top'].includes(side);
      return {axis:['left','right'].includes(side)?'row':'column',ratio:.5,
        a:first?added:node,b:first?node:added};
    }
    if (node.axis) {
      node.a=insert(node.a,target,added,side);
      node.b=insert(node.b,target,added,side);
    }
    return node;
  }
  function decode(raw) {
    const data=JSON.parse(raw);
    const valid=n=>n && (n.axis ? ['row','column'].includes(n.axis) && n.ratio>0 && n.ratio<1 &&
      valid(n.a) && valid(n.b) : Array.isArray(n.tabs) && Number.isInteger(n.active) && n.tabs[n.active] &&
      ['x','y','w','h'].every(k=>Number.isFinite(n[k])) &&
      n.tabs.every(t=>Number.isInteger(t.type)&&types[t.type]&&typeof t.query==='string'&&
        Number.isSafeInteger(t.page)&&t.page>0&&Number.isFinite(t.scroll)));
    if (data?.version!==1 || !Array.isArray(data.spaces) || !Number.isInteger(data.current) ||
      !data.spaces[data.current] || !data.spaces.every(s=>typeof s.name==='string' &&
      Number.isFinite(s.width) && (!s.root||valid(s.root)) && Array.isArray(s.floats) &&
      s.floats.every(g=>!g.axis&&valid(g)))) throw Error('布局格式错误');
    return data;
  }
  function pathFor({type,page}) {
    if (type===3) return 'atlas/backpack?page='+page+'&pageSize=20';
    if (type===2) return 'character/skillstones/'+page;
    return 'character/backpack/'+page+'?'+(type===1?'storage=true&':'')+'pageSize=30';
  }
  if (typeof document==='undefined') {
    module.exports={initial,decode,insert,remove,group,panel,pathFor};
    return;
  }
  if (window.top!==window || document.getElementById('ipoe-desk')) return;
  const host=document.createElement('div');
  host.id='ipoe-desk';
  document.body.append(host);
  const shadow=host.attachShadow({mode:'open'});
  const style=document.createElement('style');
  style.textContent=`
    *{box-sizing:border-box}button,input,select{font:inherit;color:inherit;background:#1c2a37;
      border:1px solid #344758;border-radius:5px;min-height:28px;padding:3px 8px;cursor:pointer}
    button:hover,select:hover{border-color:#8dd5be}button:disabled{opacity:.4;cursor:default}
    button.on,.primary{background:#9edccc;color:#112823;border-color:transparent;font-weight:600}
    input{min-width:45px;flex:1;cursor:text}button{white-space:nowrap}
    #desk{font:13px/1.5 system-ui;color:#e0e8ee}
    .bar,.launch,.float,.rail,.hint{position:fixed;box-shadow:0 6px 26px #0005;background:#101922}
    .bar,.launch{z-index:950;display:flex;align-items:center;gap:6px;padding:6px;overflow:auto}
    .launch{right:12px;bottom:14px;border-radius:9px;z-index:9999}
    .bar{top:0;left:0;right:0;height:46px;border-bottom:1px solid #334352}
    strong{white-space:nowrap;color:#a8dfcd;letter-spacing:1px;margin:0 6px}
    select{max-width:150px}.spacer{flex:1}.rail{right:0;top:46px;bottom:0;z-index:880;overflow:auto}
    .leaf,.split{display:flex;min-width:0;min-height:0;flex:1}
    .leaf{background:#111b25;border:1px solid #364957;flex-direction:column;overflow:hidden}
    .float{border-radius:10px;z-index:900;min-width:0}
    .head,.filters,.foot{padding:6px;display:flex;align-items:center;gap:4px;overflow:auto;flex:none}
    .head{background:#1b2834;cursor:move}.head button{padding:2px 6px}
    .filters,.foot{color:#bad0d9}.foot{font-size:12px;white-space:nowrap;border-top:1px solid #2a3b47}
    .list{overflow:auto;flex:1;padding:0 10px}.item{padding:9px 2px;border-bottom:1px solid #263947;overflow-wrap:anywhere}
    small{display:block;color:#99acbc;margin-top:3px}.grip{flex:none;background:#293945;touch-action:none}
    .grip:hover{background:#88cebc}.corner{position:absolute;bottom:0;right:0;cursor:nwse-resize;
      border:7px solid transparent;border-right-color:#9edccc;border-bottom-color:#9edccc}
    .hint{pointer-events:none;background:#6fd9bb38;border:2px solid #9edccc;z-index:980}
    .muted{padding:14px;color:#a6bbca}.bad{color:#ffad92;white-space:nowrap}
  `;
  const desk=document.createElement('div');
  desk.id='desk';
  shadow.append(style,desk);
  const layout=document.createElement('style');
  document.head.append(layout);
  function el(parent,cls='',text='',tag='div') {
    const e=document.createElement(tag);
    e.className=cls;e.textContent=text;parent.append(e);return e;
  }
  function btn(parent,label,fn,title=label) {
    const e=el(parent,'',label,'button');e.title=title;e.onclick=fn;return e;
  }
  const auth=()=>localStorage.getItem('token')||sessionStorage.getItem('token')||'';
  const role=()=>localStorage.getItem('character_id')||'';
  let key,session,state,active=false,zoom=null,cache=new Map(),timer,warning='';
  const current=()=>state.spaces[state.current];
  function load() {
    session=auth();
    let id=role();
    try {
      const claims=JSON.parse(atob(session.split('.')[1].replace(/-/g,'+').replace(/_/g,'/')));
      id=[claims.id,claims.characterId,id].join('-');
    } catch {}
    key='idlepoe.workspace.v1.'+(id||'local');
    state=initial();warning='';
    try {
      const raw=localStorage.getItem(key);
      if (raw) state=decode(raw);
      active=state.enabled===true;
    } catch {
      warning='布局异常，仅临时使用';
      key=null;
    }
  }
  function save() {
    clearTimeout(timer);
    if (!key) return;
    state.enabled=active;
    try {localStorage.setItem(key,JSON.stringify(state));}
    catch {warning='无法保存';const e=shadow.querySelector('.bad');if(e)e.textContent=warning;}
  }
  function commit(){save();render();}
  function closeGroup(g) {
    const s=current();
    s.root=remove(s.root,g);s.floats=s.floats.filter(f=>f!==g);
    if(zoom===g) zoom=null;
  }
  function detach(g,i) {
    const next=group(g.tabs.splice(i,1)[0]);
    if(!g.tabs.length) closeGroup(g);
    else g.active=Math.min(g.active,g.tabs.length-1);
    return next;
  }
  function add(type) {
    const s=current(),g=group(panel(type));
    g.x=50+s.floats.length%7*24;g.y=30+s.floats.length%7*24;
    s.floats.push(g);zoom=null;commit();
  }
  async function read(tab) {
    const token=auth(),character=role();
    if (!token || token!==session) throw Error('请先登录游戏');
    const headers={Authorization:'Bearer '+token.replace(/^Bearer\s+/i,'')};
    if(character)headers.CharacterId=character;
    const res=await fetch('/api/'+pathFor(tab),{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
    if (!res.ok) throw Error('读取失败 '+res.status);
    const json=await res.json(),d=json.data||json,rows=tab.type===3?d.maps:d.items;
    if(json.success===false||!Array.isArray(rows)||token!==auth()||character!==role()) throw Error('数据已变化，请刷新');
    return {rows,total:d.total,time:new Date().toLocaleTimeString()};
  }
  function contents(box,tab) {
    const filters=el(box,'filters'),q=el(filters,'','','input');
    q.placeholder='筛选本页';q.value=tab.query;
    const url=pathFor(tab);
    const refresh=()=>{cache.delete(url);render();};
    btn(filters,'刷新',refresh);
    const list=el(box,'list'),foot=el(box,'foot');
    function page(delta){cache.delete(url);tab.page+=delta;tab.scroll=0;commit();}
    btn(foot,'‹',()=>page(-1),'上一页').disabled=tab.page===1;
    const info=el(foot,'',tab.page+' 页');
    const next=btn(foot,'›',()=>page(1),'下一页');next.disabled=true;
    const stamp=el(foot,'');
    list.onscroll=()=>{tab.scroll=list.scrollTop;clearTimeout(timer);timer=setTimeout(save,200);};
    let rows=[];
    function paint(){
      list.replaceChildren();
      for(const item of rows) {
        const name=item.name||item.displayName||item.baseMap?.name||item.data?.name||item.skill?.name||item.baseName||'未命名';
        const tier=item.mapTier||item.tier||item.baseMap?.tier||item.data?.tier;
        const details=[tier?'T'+tier:'',item.baseName!==name?item.baseName:'',item.level?'Lv '+item.level:'',
          ...(Array.isArray(item.affixes)?item.affixes.map(a=>a.name):[])].filter(Boolean).join(' · ');
        if(!(name+' '+details).toLowerCase().includes(tab.query.trim().toLowerCase()))continue;
        const row=el(list,'item',name);if(details)el(row,'',details,'small');
      }
      if(!list.childElementCount)el(list,'muted',rows.length?'本页没有匹配项':'本页为空');
      list.scrollTop=tab.scroll;
    }
    q.oninput=()=>{tab.query=q.value;tab.scroll=0;paint();save();};
    el(list,'muted','读取中…');
    if(!cache.has(url)){
      if(cache.size>=40)cache.delete(cache.keys().next().value);
      cache.set(url,read(tab));
    }
    const pending=cache.get(url);
    pending.then(data=>{
      if(!list.isConnected)return;
      rows=data.rows;paint();
      info.textContent=tab.page+' 页 · 共 '+(data.total??'—');
      stamp.textContent=data.time;
      const size=tab.type===3?20:tab.type===2?null:30;
      next.disabled=!rows.length || (size!==null && tab.page*size>=data.total);
    }).catch(e=>{
      if(cache.get(url)===pending)cache.delete(url);
      list.textContent=e.message+'，可点刷新重试';
    });
  }
  const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));
  const px=x=>x+'px';
  function drag(e,move,end) {
    if(e.button!==0)return;
    e.preventDefault();
    const start=current();
    function step(p){if(current()===start)move(p.clientX-e.clientX,p.clientY-e.clientY,p);}
    function finish(p){
      window.removeEventListener('pointermove',step);
      window.removeEventListener('pointerup',finish);
      window.removeEventListener('pointercancel',finish);
      if(current()===start && p.type==='pointerup')end(p);else render();
    }
    window.addEventListener('pointermove',step);
    window.addEventListener('pointerup',finish);
    window.addEventListener('pointercancel',finish);
  }
  function rect(e,x,y,w,h){
    Object.assign(e.style,{left:px(x),top:px(y),width:px(w),height:px(h)});
  }
  function bounds(box,g) {
    const w=clamp(g.w,240,innerWidth),h=clamp(g.h,160,innerHeight-46);
    rect(box,clamp(g.x,0,innerWidth-w),46+clamp(g.y,0,innerHeight-46-h),w,h);
  }
  function moveGroup(e,box,g,index) {
    const s=current(),r=box.getBoundingClientRect();
    let hint,drop,x,y;
    drag(e,(dx,dy,p)=>{
      if(!hint && Math.hypot(dx,dy)<5)return;
      hint??=el(desk,'hint');
      x=p.clientX-clamp(e.clientX-r.left,0,200);
      y=r.top+dy-46;
      drop=null;
      if(p.clientX>=innerWidth-26) {
        drop={target:s.root,side:'bottom'};
        rect(hint,innerWidth-s.width,46,s.width,innerHeight-46);return;
      }
      for(const node of desk.querySelectorAll('.rail .leaf,.float')) {
        const target=node.group;
        if(target===g)continue;
        const b=node.getBoundingClientRect(),u=(p.clientX-b.left)/b.width,v=(p.clientY-b.top)/b.height;
        if(u<0||v<0||u>1||v>1)continue;
        const side=s.floats.includes(target)?'center':v<.24?'top':v>.76?'bottom':u<.24?'left':u>.76?'right':'center';
        drop={target,side};
        rect(hint,b.left+(side==='right'?b.width/2:0),b.top+(side==='bottom'?b.height/2:0),
          b.width/(['left','right'].includes(side)?2:1),b.height/(['top','bottom'].includes(side)?2:1));return;
      }
      bounds(hint,{x,y,w:g.w,h:g.h});
    },()=>{
      if(!hint)return;
      const added=index==null?g:detach(g,index);
      if(index==null)closeGroup(g);
      if(!drop){Object.assign(added,{x,y});s.floats.push(added);}
      else if(drop.side==='center')insert(drop.target,drop.target,added,'center');
      else if(drop.side==='bottom' && (!drop.target || drop.target===g || drop.target.axis))
        s.root=insert(s.root,s.root,added,'bottom');
      else s.root=insert(s.root,drop.target,added,drop.side);
      commit();
    });
  }
  function grip(parent,vertical,fn){
    const bar=el(parent,'grip');
    bar.style[vertical?'height':'width']='6px';
    if(!current().locked && !zoom){
      bar.style.cursor=vertical?'ns-resize':'ew-resize';
      bar.onpointerdown=fn;
    }
  }
  function draw(parent,g,floating=false) {
    const s=current();
    if(g.axis) {
      const split=el(parent,'split'),vertical=g.axis==='column';
      split.style.flexDirection=g.axis;
      const a=draw(split,g.a);
      a.style.flex='0 0 '+g.ratio*100+'%';
      grip(split,vertical,e=>{
        const size=vertical?split.clientHeight:split.clientWidth,start=g.ratio;
        drag(e,(dx,dy)=>{
          g.ratio=clamp(start+(vertical?dy:dx)/size,.15,.85);
          a.style.flexBasis=g.ratio*100+'%';
        },commit);
      });
      draw(split,g.b);return split;
    }
    const box=el(parent,'leaf'+(floating?' float':''));
    box.group=g;
    const head=el(box,'head');
    const mutable=!s.locked&&!zoom;
    if(floating) {
      bounds(box,g);
      box.addEventListener('pointerdown',()=>{
        desk.querySelectorAll('.float').forEach(e=>e.style.zIndex=e===box?'920':'900');
      },true);
      if(mutable){
        const corner=el(box,'corner');
        corner.onpointerdown=e=>{
          const r=box.getBoundingClientRect();
          drag(e,(dx,dy)=>{
            g.w=clamp(r.width+dx,240,innerWidth-r.left);
            g.h=clamp(r.height+dy,160,innerHeight-r.top);
            bounds(box,g);
          },commit);
        };
      }
    }
    const handle=el(head,'','⠿');
    handle.title='拖动整组，拖到屏幕右缘停靠';
    if(mutable)head.onpointerdown=e=>{
      if(e.target===head||e.target===handle||e.target.className==='spacer')moveGroup(e,box,g);
    };
    g.tabs.forEach((tab,i)=>{
      const b=btn(head,types[tab.type],()=>{g.active=i;commit();},'拖动标签拆出或合并');
      if(i===g.active)b.className='on';
      if(mutable)b.onpointerdown=e=>moveGroup(e,box,g,i);
    });
    el(head,'spacer');
    if(mutable)btn(head,floating?'⇥':'↗',()=>{
      closeGroup(g);
      if(floating)s.root=insert(s.root,s.root,g,'bottom');
      else s.floats.push(g);
      commit();
    },floating?'停靠在右栏':'整组浮动');
    btn(head,zoom?'还原':'□',()=>{zoom=zoom?null:g;render();},zoom?'还原':'最大化');
    if(!s.locked)btn(head,'×',()=>{detach(g,g.active);commit();},'关闭当前标签');
    contents(box,g.tabs[g.active]);return box;
  }
  function named(copy,rename) {
    const name=prompt('工作区名称',rename?current().name:copy?current().name+' 副本':'')?.trim();
    if(!name)return;
    if(state.spaces.some(s=>s.name===name))return alert('名称已存在');
    if(rename)current().name=name;
    else state.current=state.spaces.push(copy?{...structuredClone(current()),name}:space(name))-1;
    zoom=null;commit();
  }
  function render(){
    desk.replaceChildren();layout.textContent='';
    if(!active) {
      btn(el(desk,'launch'),'◫ 工作区',()=>{active=true;commit();}).className='primary';
      return;
    }
    const s=current(),bar=el(desk,'bar');
    el(bar,'','工作区','strong');
    const select=el(bar,'','','select');
    state.spaces.forEach((w,i)=>select.add(new Option(w.name,i,false,i===state.current)));
    select.onchange=()=>{state.current=Number(select.value);zoom=null;cache.clear();commit();};
    btn(bar,'新建',()=>named(false,false));
    btn(bar,'复制',()=>named(true,false));
    btn(bar,'改名',()=>named(false,true));
    btn(bar,'删除',()=>{
      if(confirm('删除工作区「'+s.name+'」及其布局？')){
        state.spaces.splice(state.current,1);state.current=0;zoom=null;commit();
      }
    }).disabled=state.spaces.length===1;
    btn(bar,s.locked?'解锁':'锁定',()=>{s.locked=!s.locked;commit();});
    btn(bar,'重置',()=>{
      if(confirm('将当前工作区恢复为默认地图布局？')){
        state.spaces[state.current]={...initial().spaces[0],name:s.name};zoom=null;commit();
      }
    }).disabled=s.locked;
    el(bar,'spacer');el(bar,'bad',warning);
    types.forEach((type,i)=>btn(bar,'＋'+type,()=>add(i)).disabled=s.locked);
    btn(bar,'返回原版',()=>{active=false;zoom=null;cache.clear();commit();}).className='primary';
    const width=s.root?clamp(s.width,Math.min(260,innerWidth),Math.max(260,innerWidth*.72)):0;
    layout.textContent='body{margin-top:46px!important;width:calc(100% - '+width+'px)!important;margin-left:0!important}';
    if(zoom){
      const box=draw(desk,zoom,true);rect(box,0,46,innerWidth,innerHeight-46);return;
    }
    if(s.root) {
      const rail=el(desk,'rail');
      Object.assign(rail.style,{width:px(width),display:'flex'});
      grip(rail,false,e=>drag(e,dx=>{
        s.width=clamp(width-dx,260,innerWidth*.72);
        rail.style.width=px(s.width);
      },commit));
      draw(rail,s.root);
    }
    s.floats.forEach(g=>draw(desk,g,true));
  }
  let lastRole=role(),resizeTimer;
  load();render();
  window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(render,120);});
  window.addEventListener('pagehide',save);
  setInterval(()=>{
    if(session!==auth() || lastRole!==role()){
      save();lastRole=role();cache.clear();zoom=null;active=false;load();render();
    }
  },750);
})();
