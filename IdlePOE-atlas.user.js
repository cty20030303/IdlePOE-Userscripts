// ==UserScript==
// @name IdlePOE 地图天赋
// @namespace idlepoe.wil
// @version 0.3
// @description IdlePOE 地图天赋分类选点与路径预览
// @match https://poe.faith.wang/*
// @grant none
// @noframes
// @license MIT
// @author cty200303gmail.com
// @updateURL https://openuserjs.org/meta/cty200303gmail.com/IdlePOE_%E5%9C%B0%E5%9B%BE%E5%A4%A9%E8%B5%8B.meta.js
// @downloadURL https://openuserjs.org/install/cty200303gmail.com/IdlePOE_%E5%9C%B0%E5%9B%BE%E5%A4%A9%E8%B5%8B.user.js
// ==/UserScript==
/*
MIT License
Copyright (c) 2026 cty200303gmail.com

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
(()=>{
'use strict';
// 从所有已点节点同时出发，每轮连接最近的剩余目标，复用之前的路径。
function plan(graph,active,targets){
 const tree=new Set(active),todo=new Set(targets.filter(x=>!tree.has(x))),edges=[],added=[];
 while(todo.size){
  const queue=[...tree],prev=new Map(queue.map(x=>[x,null]));
  let end;
  for(const x of queue){
   if(todo.has(x)){end=x;break}
   for(const y of graph.get(x)||[])if(!prev.has(y)){prev.set(y,x);queue.push(y)}
  }
  if(end===undefined)return null;
  const path=[];
  while(!tree.has(end)){path.push(end);end=prev.get(end)}
  for(const x of path.reverse()){edges.push([end,x]);tree.add(x);todo.delete(x);added.push(x);end=x}
 }
 return {edges,added};
}
  function walkNativeTree(visit) {
    const seen = new Set();
    const walk = (vnode, owner) => {
      if (!vnode || typeof vnode !== 'object' || seen.has(vnode)) return;
      seen.add(vnode);
      if (Array.isArray(vnode)) { for (const child of vnode) { const found = walk(child, owner); if (found) return found; } return; }
      const instance = vnode.component || owner;
      const found = visit(vnode, instance); if (found) return found;
      return walk(vnode.component?.subTree, instance) || walk(vnode.suspense?.activeBranch, instance) || walk(vnode.children, instance);
    };
    const root = document.querySelector('#app');
    return walk(root?._vnode || root?.__vue_app__?._instance?.vnode, null);
  }
function mount(){
 const menu=[...document.querySelectorAll('li[role=menuitem]')];
 const left=menu.find(e=>e.textContent.trim()==='天赋'),right=menu.find(e=>e.textContent.trim()==='万神殿');
 if(left&&right&&!document.getElementById('wil-atlas-link')){
  const li=document.createElement('li');
  li.id='wil-atlas-link';li.className=left.className.replace('ant-menu-item-selected','');
  li.style.cssText='opacity:1;flex:none;order:'+right.style.order;
  const a=document.createElement('a');a.href='/atlas-tree';a.textContent='地图天赋';
  a.style.color=location.pathname==='/atlas-tree'?'#d9ad65':'inherit';
  li.append(a);right.before(li);
 }
 const canvas=document.querySelector('#atlasTreeCanvas');
 if(!canvas||canvas===bound||!document.querySelector('.atlas-toolbar'))return;
 const tree=walkNativeTree(v=>v.props?.tree?.setAtlasNodes&&v.props.tree);
 if(!tree?.allNodes||tree.canvas!==canvas)return;
 attach(tree,canvas);bound=canvas;
}
let bound;
function network(t){
 const graph=new Map(),groups=new Map(),nodes=t.allNodes;
 for(const [id,n] of Object.entries(nodes)){
  if(n.isMastery||(!n.allocatable&&id!==t.startNode))continue;
  graph.set(id,new Set());
  if(!n.isStart&&n.group!=null){
   const key=String(n.group);
   if(!groups.has(key))groups.set(key,[]);
   groups.get(key).push(id);
  }
 }
 for(const [id,links] of graph){
  const n=nodes[id];
  for(const x of [...n.in||[],...n.out||[],t.gatewayPartners.get(id)]){
   const other=String(x);
   if(graph.has(other)){links.add(other);graph.get(other).add(id)}
  }
 }
 return {graph,groups};
}
function attach(t,c){
 const {graph,groups}=network(t),nodes=t.allNodes;
 const ids=new WeakMap(Object.entries(nodes).map(([id,n])=>[n,id]));
 const categories=new Map();
 for(const n of Object.values(nodes)){
  if(!n.isMastery||!n.icon)continue;
  if(!categories.has(n.icon))categories.set(n.icon,new Set());
  categories.get(n.icon).add(String(n.group));
 }
 const layer=document.createElement('canvas'),label=document.createElement('div');
 layer.style.cssText='position:fixed;pointer-events:none;z-index:1050;display:block;background:transparent';
 label.style.cssText='position:absolute;bottom:12px;left:50%;transform:translateX(-50%);background:#12171fee;color:#ffda82;border:1px solid #997c50;padding:5px 12px;border-radius:6px;pointer-events:none;z-index:4;white-space:nowrap;font:14px sans-serif';
 if(getComputedStyle(c.parentElement).position==='static')c.parentElement.style.position='relative';
 document.body.append(layer);c.after(label);
 let points=new Map(),pending=null,frame=0,mouse,down,drag=false,last='',preview,notice=0;
 const ctx=layer.getContext('2d');
 function say(msg){label.textContent=msg;label.hidden=!msg}
 function flash(msg){say(msg);notice=Date.now()+2200}
 function route(id){
  const n=nodes[id],group=n?.isMastery;
  if(!n||n.isStart||(!group&&(!graph.has(id)||t.selectedNodesSet.has(id))))return;
  if(!group&&n.choices?.length)return;
  const clusters=categories.get(n.icon)||new Set([String(n.group)]);
  const targets=group?[...clusters].flatMap(g=>groups.get(g)||[]).filter(x=>!nodes[x].choices?.length):[id];
  if(!targets.length)return;
  const key=id+'|'+t.selectedNodes.join(',');
  if(preview?.key===key)return preview;
  // 已手选的节点保留，未选效果的节点不能用来抄近路。
  const active=new Set(t.selectedNodes.map(String)),safe=new Map();
  for(const [x,links] of graph)safe.set(x,[...links].filter(y=>active.has(y)||!nodes[y].choices?.length));
  const reachable=new Set(active);
  for(const x of reachable)for(const y of safe.get(x)||[])reachable.add(y);
  const available=targets.filter(x=>reachable.has(x));
  if(!available.length)return {id,key,error:'需先手动连接可选天赋'};
  const p=plan(safe,[...active],available);
  return {...p,key,id,targets,group,clusters:clusters.size,skip:targets.length-available.length};
 }
 function apply(p){
  if(!p||p.error||!p.added.length||t.readOnly||t.disposed)return;
  if(p.added.length>t.getRemainingPassivePoints()&&!t.allowPlanning)return flash('剩余点数不足，未修改');
  const before=t.selectedNodes.join(','),choices={...t.atlasChoices};
  if(p.added.some(x=>nodes[x].choices?.length)||p.key!==p.id+'|'+before)return;
  const next=[...t.getAllocatedAtlasNodeIds(),...p.added];
  const connected=t.collectStartConnected(next);
  if(!next.every(id=>connected.has(String(id))))return flash('路径未连通，未修改');
  t.setAtlasNodes(next,true,choices);
  t.onSelectedNodesChange?.();
  flash('草稿已增加 '+p.added.length+' 点 · 保存后生效');
  last='';paint();
 }
 function hit(){
  if(!mouse||drag)return;
  const rect=c.getBoundingClientRect();
  let best=Infinity,id;
  for(const [key,p] of points){
   const d=Math.hypot(mouse.clientX-rect.left-p.x*rect.width/c.width,mouse.clientY-rect.top-p.y*rect.height/c.height);
   if(d<=p.r&&d<best){best=d;id=key}
  }
  return id;
 }
 function paint(){
  const rect=c.getBoundingClientRect(),id=hit(),key=[rect.left,rect.top,rect.width,rect.height,id,t.selectedNodes.join(','),c.width,c.height].join('|');
  if(key===last)return;
  last=key;preview=route(id);
  layer.width=c.width;layer.height=c.height;
  Object.assign(layer.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
  const p=preview,scale=c.width/(rect.width||1);
  if(Date.now()>=notice)say(p?.error||(p?(p.group?'同类 '+p.clusters+' 组'+(p.skip?' · 暂不可达 '+p.skip+' 点':''):'路径')+' · 新增 '+p.added.length+' 点 · 剩余 '+(t.getRemainingPassivePoints()-p.added.length):''));
  if(!p||p.error)return;
  ctx.strokeStyle=p.added.length>t.getRemainingPassivePoints()?'#ff8368':'#ffda70';
  ctx.lineWidth=3*scale;ctx.shadowBlur=5;ctx.shadowColor='#a65a00';
  for(const [a,b] of p.edges){
   const u=points.get(a),v=points.get(b);
   if(!u||!v)continue;
   ctx.setLineDash(t.gatewayPartners.get(a)===b?[6*scale,6*scale]:[]);
   ctx.beginPath();ctx.moveTo(u.x,u.y);ctx.lineTo(v.x,v.y);ctx.stroke();
  }
  ctx.setLineDash([]);
  for(const x of [...p.added,id]){
   const q=points.get(x);if(!q)continue;
   ctx.beginPath();ctx.arc(q.x,q.y,q.r*scale,0,Math.PI*2);ctx.stroke();
  }
 }
 // 记录游戏绘制图标时的实际坐标，跟随缩放、拖动和像素比。
 function wrap(name,fn){
  const old=t[name];if(typeof old!=='function')return;
  t[name]=function(...args){fn(...args);return old.apply(this,args)};
 }
 let current;
 const identify=n=>ids.get(n)??(nodes[n?.skill]?String(n.skill):undefined);
 // 对照已知图标位置补全同一坐标系中的普通节点。
 function complete(map){
  for(const prop of ['pos','position','potion','nodePos',null]){
   const xy=n=>prop?n[prop]:n;
   const samples=[...map].filter(([id,p])=>{
    const q=xy(nodes[id]);return q&&Math.abs(q.x-p.rawX)<0.1&&Math.abs(q.y-p.rawY)<0.1;
   });
   if(samples.length<2)continue;
   const m=samples[0][1].matrix;
   for(const [id,n] of Object.entries(nodes)){
    const q=xy(n);if(map.has(id)||!q||!Number.isFinite(q.x+q.y))continue;
    const v=new DOMPoint(q.x,q.y).matrixTransform(m);
    map.set(id,{x:v.x,y:v.y,r:n.isMastery?16:n.isNotable?11:7});
   }
   break;
  }
  return map;
 }
 wrap('getNodeIconSprite',n=>{current=identify(n)});
 wrap('drawMasteryNode',n=>{current=identify(n)});
 wrap('resolvePassiveNodeFrameName',n=>{if(identify(n))current=identify(n)});
 wrap('drawSpriteFrame',(kind,icon,x,y)=>{
  const id=icon==='AtlasPassiveSkillScreenStart'?t.startNode:current;
  if(!id||!Number.isFinite(x+y))return;
  const n=nodes[id];
  if(id===t.startNode&&icon!=='AtlasPassiveSkillScreenStart')return;
  if(id!==t.startNode&&icon!==n.icon&&!(n.isWormhole&&icon==='Wormhole')&&!(kind==='frame'&&!n.isMastery))return;
  const m=t.ctx.getTransform(),pos=new DOMPoint(x,y).matrixTransform(m);
  if(!pending)pending=new Map();
  const width=t.coords?.[kind]?.[icon]?.w;
  const radius=width?width*Math.hypot(m.a,m.b)*c.clientWidth/c.width/2:0;
  if(kind==='frame'&&pending.has(id))return;
  pending.set(id,{matrix:m,rawX:x,rawY:y,x:pos.x,y:pos.y,r:Math.max(5,Math.min(35,radius||(n.isMastery?19:n.isNotable?13:8)))});
  if(!frame)frame=requestAnimationFrame(()=>{
   frame=0;points=complete(pending);pending=null;last='';paint();
  });
 });
 const original=t.activateNode;
 t.activateNode=function(id,...args){
  const p=route(String(id));
  if(p&&!p.error&&!p.group&&p.added.length>1)return apply(p);
  if(!p?.group)return original.call(this,id,...args);
 };
 c.addEventListener('pointerdown',e=>{down=e;drag=false;mouse=e},true);
 function move(e){
  mouse=e;if(e.buttons&&down&&Math.hypot(e.clientX-down.clientX,e.clientY-down.clientY)>4)drag=true;
  if(!e.buttons)drag=false;
  paint();
 }
 c.addEventListener('pointermove',move,true);
 c.addEventListener('mousemove',move,true);
 c.addEventListener('pointerleave',()=>{mouse=null;paint()});
 c.addEventListener('click',e=>{
  if(drag||!down||e.button||Math.hypot(e.clientX-down.clientX,e.clientY-down.clientY)>4)return;
  mouse=e;const id=hit();
  if(!nodes[id]?.isMastery)return;
  const p=route(id);if(!p)return;
  e.stopImmediatePropagation();apply(p);
 },true);
 const timer=setInterval(()=>{
  if(!c.isConnected||t.disposed){clearInterval(timer);layer.remove();label.remove();return}
  if(notice&&Date.now()>=notice){notice=0;last=''}
  if(!points.size&&!pending) say('地图天赋 · 暂未识别图标坐标');
  else paint();
 },350);
 t.needsRedraw=true;
}
mount();setInterval(mount,900);
})();
