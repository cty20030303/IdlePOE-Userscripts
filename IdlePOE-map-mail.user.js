// ==UserScript==
// @name IdlePOE 地图自寄
// @namespace idlepoe.wil
// @description 按背包总量定时将指定阶级的常规地图邮寄给指定角色，只寄超出保留量的部分，默认 T16
// @version 1.19
// @match https://poe.faith.wang/*
// @grant none
// @noframes
// @run-at document-idle
// @license MIT
// @author cty200303gmail.com
// @updateURL https://openuserjs.org/meta/cty200303gmail.com/IdlePOE_%E5%9C%B0%E5%9B%BE%E8%87%AA%E5%AF%84.meta.js
// @downloadURL https://openuserjs.org/install/cty200303gmail.com/IdlePOE_%E5%9C%B0%E5%9B%BE%E8%87%AA%E5%AF%84.user.js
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

const lockName='idlepoe.selfmail',legacyKey='idlepoe.selfmail.v16';
let key='',owner='',loading=false,busy=false;
function validRecipient(name,sender){
 return typeof name==='string'&&!!name.trim()&&name===name.trim()&&!!sender&&
  name.normalize('NFKC').toLowerCase()!==sender.normalize('NFKC').toLowerCase();
}
let selfName,activeId;
function get(){
 const defaults={policy:2,high:450,keep:20,cap:500,min:5,tier:16,on:false,next:0};
 const saved=key&&JSON.parse(localStorage.getItem(key)||'null');
 if(saved)return {...defaults,...saved};
 const old=JSON.parse(localStorage.getItem(legacyKey)||'null');
 if(old?.policy===2)for(const k of ['high','keep','min','tier'])defaults[k]=old[k]??defaults[k];
 return {...defaults,recipient:'',msg:'填写另一角色的完整名称后保存并启动'};
}
function limitFor(total,available,c){
 return total<c.high?0:Math.min(c.cap,Math.max(0,available-c.keep));
}
function save(changes){if(!key)return;localStorage.setItem(key,JSON.stringify({...get(),...changes}));render()}
const host=document.createElement('div');
host.style.cssText='position:fixed;right:12px;top:22%;z-index:2147483646';
document.body.append(host);
const ui=host.attachShadow({mode:'open'});
ui.innerHTML=`<style>details{background:#162330;color:#fff;padding:9px;border:1px solid #be9957;border-radius:7px;font:14px/2 sans-serif}summary{color:#f6cb81;cursor:pointer}input,button{background:#273c50;color:white;border:1px solid #789;padding:5px;border-radius:4px}input{width:48px}button{cursor:pointer}output{display:block;max-width:260px;line-height:1.6}
details{box-sizing:border-box;max-width:calc(100vw - 8px);max-height:calc(100vh - 8px);overflow:auto;box-shadow:0 3px 12px #0006}
details[open]{width:342px;padding-top:0}
summary{display:flex;align-items:center;gap:8px;cursor:grab;touch-action:none;user-select:none;list-style:none}
summary::-webkit-details-marker{display:none}
summary:active{cursor:grabbing}
summary svg{display:block;flex:none;pointer-events:none}
summary[data-on="true"]{--state:#56e5a0}
summary[data-on="false"]{--state:#ff827b}
summary[data-on="true"] .off,summary[data-on="false"] .on{display:none}
details:not([open]){border-radius:50%;padding:0;overflow:hidden;border-color:#8794a3}
details:not([open]) summary{width:36px;height:36px;justify-content:center}
details:not([open]) #caption{display:none}
details[open] summary{position:sticky;top:0;background:#162330;padding:5px 0;border-bottom:1px solid #456;margin-bottom:5px}
details[open] summary::after{content:"−";font-size:21px;margin-left:auto;line-height:1}
summary:focus-visible{outline:2px solid #f6cb81;outline-offset:-3px}
</style>
<details><summary><svg width="26" height="26" viewBox="0 0 28 28" aria-hidden="true">
<g fill="none" stroke="#f6d59a" stroke-width="1.8" stroke-linejoin="round"><rect x="2" y="5" width="23" height="17" rx="3"/><path d="M3 7l10.5 8L24 7"/></g>
<circle cx="21" cy="20" r="7.5" fill="#162330"/>
<path class="on" fill="var(--state)" d="M18 14.8L26 20l-8 5.2Z"/><rect class="off" x="17" y="16" width="8" height="8" rx="1" fill="var(--state)"/>
</svg><span id="caption"></span></summary><span id="who">当前角色</span> · 仅寄常规地图<br>
<label>收件人 <input id="recipient" type="text" autocomplete="off" style="width:215px" placeholder="另一个账号的完整角色名"></label>
<div id="route" style="color:#f6cb81;overflow-wrap:anywhere"></div>
<div id="stock" style="background:#0e1a25;padding:6px 9px;border-radius:5px;line-height:1.65;white-space:pre-line">正在统计…</div>
背包达到 <input type=number min=1 max=500> 张触发（含队列）<br>
可邮寄地图保留 <input type=number min=0 max=499> 张<br>
每 <input type=number> 分钟检查，只寄 T<input type=number><br>
每轮一封，最多 500 张，只寄符合条件的地图<br>

<button>后台试选</button> <button>保存并启动</button> <button>停止</button>
<br><button id="scan">识别地图（只读）</button> <button id="inspect">原始数据</button><br>
<div>按类型和阶级筛选，跳过绑定、特殊和待确认地图</div>
<pre id="report" style="max-height:32vh;overflow:auto;white-space:pre-wrap;margin:0;font:13px/1.6 sans-serif"></pre>
<output></output></details>`;
const fields=[...ui.querySelectorAll('input[type=number]')], [preview,start,stop]=ui.querySelectorAll('button');
const scan=ui.querySelector('#scan'),report=ui.querySelector('#report');
const panel=ui.querySelector('details'),bar=ui.querySelector('summary');
const positionKey='idlepoe.selfmail.position';
let anchor=null,drag=null,suppressClick=false;
try{
 const pos=JSON.parse(localStorage.getItem(positionKey));
 if(Number.isFinite(pos?.x)&&Number.isFinite(pos?.y))anchor=pos;
}catch{}
function positionPanel(){
 if(!anchor)return;
 const rect=host.getBoundingClientRect();
 const x=Math.max(4,Math.min(anchor.x,innerWidth-rect.width-4));
 const y=Math.max(4,Math.min(anchor.y,innerHeight-rect.height-4));
 Object.assign(host.style,{right:'auto',left:x+'px',top:y+'px'});
}
if(!anchor)anchor={x:innerWidth-host.offsetWidth-12,y:innerHeight*.22};
positionPanel();
new ResizeObserver(positionPanel).observe(panel);
window.addEventListener('resize',positionPanel);
panel.addEventListener('toggle',positionPanel);
bar.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0||drag)return;
 const r=host.getBoundingClientRect();
 suppressClick=false;
 drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:r.left,top:r.top};
 bar.setPointerCapture(e.pointerId);
});
bar.addEventListener('pointermove',e=>{
 if(drag?.id!==e.pointerId)return;
 const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
 if(!suppressClick&&Math.hypot(dx,dy)<5)return;
 suppressClick=true;
 anchor={x:drag.left+dx,y:drag.top+dy};
 positionPanel();
});
function finishDrag(e){
 if(drag?.id!==e.pointerId)return;
 drag=null;
 if(!suppressClick)return;
 const r=host.getBoundingClientRect();
 anchor={x:r.left,y:r.top};
 try{localStorage.setItem(positionKey,JSON.stringify(anchor))}catch{}
}
for(const event of ['pointerup','pointercancel','lostpointercapture'])bar.addEventListener(event,finishDrag);
bar.addEventListener('click',e=>{
 if(suppressClick&&e.detail){e.preventDefault();e.stopPropagation()}
 suppressClick=false;
});
const recipient=ui.querySelector('#recipient');
recipient.oninput=()=>{
 recipient.dataset.edited='1';
 if(get().on)save({on:false,version:crypto.randomUUID(),msg:'已暂停，请核对收件人并保存启动'});
 render();
};
function render(){
 const c=get();
 recipient.disabled=start.disabled=preview.disabled=stop.disabled=!key;
 if(!recipient.dataset.edited)recipient.value=c.recipient||'';
 ui.querySelector('#route').textContent=recipient.dataset.edited?'收件人修改后需保存并启动':c.recipient?(c.on?'正在寄往 ':'已保存目标 ')+c.recipient:'';
 const caption='地图邮寄 1.19 · '+(!c.on?'已停':c.pending?'自动核对中':'运行中');
 bar.dataset.on=String(!!c.on);
 bar.title=caption+'（点击展开或收起，拖动移位）';
 bar.setAttribute('aria-label',caption);
 ui.querySelector('#caption').textContent=caption;
 ui.querySelector('output').textContent=(c.msg||'试选不会发信')+(c.last?' · '+c.last:'')+(c.on?' · 下次 '+new Date(c.next).toLocaleTimeString():'');
 fields.forEach((x,i)=>{if(!x.dataset.edited&&ui.activeElement!==x)x.value=[c.high,c.keep,c.min,c.tier][i]});
}
fields.forEach(x=>x.oninput=()=>x.dataset.edited="1");
render();
window.addEventListener('storage',e=>{if(e.key===key)render()});
const stamp=msg=>new Date().toLocaleTimeString()+' '+msg;
const log=msg=>save({msg:stamp(msg)});
let doc,frame;
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const all=(s,r=doc)=>[...r.querySelectorAll(s)].filter(x=>x.getClientRects().length);
const one=(s,r)=>all(s,r)[0],txt=x=>x?.innerText.replace(/\s/g,'');
const button=(s,r)=>all('button',r).find(x=>txt(x)===s&&!x.disabled);
const sleep=n=>new Promise(resolve=>setTimeout(resolve,n));
async function read(path){
 const token=localStorage.token||sessionStorage.token;
 check(token,'请先登录');
 const headers={Authorization:'Bearer '+token.replace(/^Bearer\s+/i,'')};
 if(localStorage.character_id)headers.CharacterId=localStorage.character_id;
 const res=await fetch('/api/'+path,{headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(12000)});
 const j=await res.json();
 check(res.ok&&j.success!==false,j.message||'读取失败');
 return j.data||j;
}
async function identity(){
 const c=await read('character');
 const id=String(c.id||c._id||'');
 check(typeof c.name==='string'&&c.name.trim()&&c.name===c.name.trim()&&id&&(!localStorage.character_id||id===localStorage.character_id),'无法确认当前角色');
 check(!activeId||(activeId===id&&selfName===c.name),'角色变化，本轮取消');
 activeId=id;
 selfName=c.name;
 check(!owner||owner===id,'发件角色已变化');
 ui.querySelector('#who').textContent='发件人 '+selfName;
 return id;
}
async function count(){
 const d=await read('atlas/backpack?page=1&pageSize=20');
 check(Array.isArray(d.maps)&&Number.isInteger(+d.total)&&d.total!=null,'地图总数未知');
 return +d.total;
}
const title=()=>one('#form_item_title'),content=()=>one('#form_item_content');
const receiver=()=>one('#form_item_receiverName');
const selected=()=>receiver()?.closest('.ant-select')?.querySelector('.ant-select-selection-item');
const clean=()=>['货币','材料','装备','技能石','封魔之玉'].every(k=>doc.body.innerText.includes('未添加'+k));
const empty=()=>title()&&!title().value&&content()&&!content().value&&receiver()&&!receiver().value&&!selected()&&clean()&&doc.body.innerText.includes('未添加地图')&&!one('.ant-modal');

let version,deadline=0;
function notice(message){ui.querySelector('output').textContent=message}
function timeCheck(){
 if(deadline&&Date.now()>=deadline)throw Error('本轮超时，已退出 · '+(get().msg||'').slice(0,55));
}
function guard(){timeCheck();check(owner&&(!localStorage.character_id||owner===localStorage.character_id)&&get().version===version,'任务已取消')}
async function queued(){
 const s=await read('atlas/session');
 check(Array.isArray(s.queue),'队列读取失败');
 const maps=[...s.queue,s.active?.map].filter(Boolean);
 check(maps.every(x=>x.id),'队列编号缺失，本轮不寄');
 return new Set(maps.map(x=>String(x.id)));
}
async function wait(fn,msg){
 const until=Date.now()+12000;
 for(let i=0;i<90&&Date.now()<until;i++){guard();const x=fn();if(x)return x;await sleep(130)}
 throw Error(msg);
}
function fill(el,value){
 el.focus();el.value=value;el.dispatchEvent(new doc.defaultView.Event('input',{bubbles:true}));
}

// Always match the actual attachment IDs. Drops during delivery change the total.
async function inventory(records=new Map(),verify=guard,strict=false){
 const ids=new Set();
 let total,lastPage;
 for(let page=1;page<=40;page++){
  verify();
  const d=await read('atlas/backpack?page='+page+'&pageSize=100');
  if(page===1)total=Number(d.total);
  check(d.total!=null&&Number.isInteger(total)&&total>=0&&(!strict||Number(d.total)===total)&&Array.isArray(d.maps),'背包正在变化');
  for(const map of d.maps){
   if(!strict&&ids.size>=total)return ids;
   if(!strict&&map.id&&ids.has(String(map.id)))continue;
   check(map.id&&!ids.has(String(map.id)),'地图分页变化');
   ids.add(String(map.id));records.set(String(map.id),map);
  }
  if(!strict){
   if(page===1)lastPage=Math.ceil(total/Math.max(1,d.maps.length));
   if(!d.maps.length||page>=lastPage||ids.size>=total)return ids;
   continue;
  }
  if(ids.size===total)return ids;
  check(d.maps.length&&ids.size<total,'地图清单不完整');
 }
 throw Error('地图分页异常');
}
function remaining(batch,ids){return batch.filter(x=>ids.has(x)).length}

const kinds={
 "shaper_guardian": "塑界守卫",
 "blighted": "菌潮地图",
 "nightmare": "梦魇地图",
 "blight_ravaged": "菌潮灭绝地图",
 "first_one_lair": "初子领域",
 "timeless_domain": "永战之域",
 "incursion_temple": "阿佐亚特神庙",
 "syndicate_safehouse": "辛迪加安全屋",
 "mastermind_lair": "主脑之巢",
 "unique_map": "暗金地图",
 "expedition_logbook": "先祖秘藏日志",
 "elderGuardian": "裂界守卫",
 "conqueror": "征服者",
 "originatorMemory": "始源者回忆影响",
 "influenced": "受到任意影响",
 "synthesis": "虚空忆境地图",
 "vaal_temple": "瓦尔密殿",
 "valdo": "瓦尔多地图",
 "simulacrum": "梦魇拟像",
 "inscribed_ultimatum": "贪婪战书",
 "eldritch_invitation": "古灵之邀",
 "maven_invitation": "贤主邀请",
 "maven_pinnacle": "断情绝境",
 "shaper_realm": "塑界者领域",
 "elder_realm": "裂界者领域",
 "uber_elder_realm": "终极裂界者领域",
 "sirus_realm": "觉醒者希鲁斯领域",
 "memory_trace": "回忆丝缕",
 "memory_incarnation": "回忆化形",
 "atlas_anomaly": "异界异象"
};

function classify(m){
 const tags=new Set(),layers=[m,m.data,m.raw,m.raw?.data].filter(Boolean);
 let regular=false,unknown=false;
 for(const x of layers){
  const k=x.mapKind??x.map_kind;
  if(k==='regular')regular=true;
  else if(k){if(Object.hasOwn(kinds,k))tags.add(kinds[k]);else if(k==='untainted_paradise')tags.add('异界异象');else unknown=true}
  const base=x.baseMap?.id??x.baseMapId??x.base_map_id;
  if(base==='vaal_temple_map')tags.add('瓦尔密殿');
  if(base==='nightmare_map_key')tags.add('梦魇地图');
  if(/^shaper_guardian_/.test(base))tags.add('塑界守卫');
  if(['altered_distant_memory','augmented_distant_memory','twisted_distant_memory','rewritten_distant_memory','cortex'].includes(base))tags.add('虚空忆境地图');
  if(x.uniqueMapId||x.unique_map_id||x.isUnique===true||Number(x.rarity)===4)tags.add('暗金地图');
  const fx=x.fixedMagics??x.fixed_magics;
  if(fx!=null&&(typeof fx!=='object'||(Array.isArray(fx)&&fx.length)))unknown=true;
  for(const [id,label] of [['19665','回忆影响'],['19658','裂界守卫'],['19659','征服者']]){
   if([fx,x.magics,x.corruptedMagics,x.corrupted_magics].some(obj=>obj&&Object.hasOwn(obj,id)))tags.add(label);
  }
 }
 return tags.size?[...tags]:[regular&&!unknown?'常规':'待确认'];
}
function typeReport(records){
 const counts=new Map(),rows=[];
 for(const [id,m] of records){
  const labels=classify(m);
  for(const label of labels)counts.set(label,(counts.get(label)||0)+1);
  if(labels[0]==='常规')continue;
  const tier=m.mapTier??m.tier??m.baseMap?.tier??m.data?.mapTier??m.data?.tier??m.data?.baseMap?.tier;
  rows.push('T'+(tier??'?')+' · '+labels.join(' / ')+' · 尾号 '+String(id).slice(-6));
 }
 return ['全背包 '+records.size+' 张 · 多标签分别统计',...[...counts].map(([k,v])=>k+' '+v+' 张'),...rows].join('\n');
}
function eligible(m,t){
 const tier=Number(m.tier??m.mapTier??m.data?.tier??m.data?.mapTier??m.baseMap?.tier);
 const rarity=Number(m.rarity??m.data?.rarity);
 return tier===t&&[1,2,3].includes(rarity)&&classify(m)[0]==='常规'&&allowed(m);
}
function allowed(m){
 return [m,m.data,m.baseMap,m.data?.baseMap].filter(Boolean).every(x=>
 !String(x.id||'').startsWith('bound_invitation:')&&
 !['isBoundInvitation','is_bound_invitation','bound','isBound','characterBound','isCharacterBound','accountBound','soulbound','isSoulbound','boundToCharacter','isUnique','inQueue','isQueued'].some(k=>[true,1,'1','true'].includes(x[k]))&&
 !['boundCharacterId','boundToCharacterId'].some(k=>x[k]&&!/^(0+|false)$/i.test(String(x[k])))&&
 !['canMail','mailable','canSend'].some(k=>[false,0,'0','false'].includes(x[k])));
}
function rank(records,t,excluded,c,now){
 const pool=[...records].filter(([id,m])=>!excluded.has(id)&&eligible(m,t)&&!(c.block?.[id]>now)).map(([id])=>id);
 if(c.failed?.length){
  const old=new Set(c.failed);
  for(let i=pool.length-1;i>0;i--){
   const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]];
  }
  pool.sort((a,b)=>Number(old.has(a))-Number(old.has(b)));
 }
 return pool;
}
function rejection(p,now){
 const block=Object.fromEntries(Object.entries(get().block||{}).filter(([,until])=>until>now));
 const message=p.error||'';
 const named=p.ids.filter(x=>x.length>=12&&message.split(/[^a-zA-Z0-9_-]+/).includes(x));
 if(named.length===1&&/绑定|不可邮寄|无法邮寄|不能邮寄|不可交易|bound|not tradable/i.test(message))
  block[named[0]]=now+6*3600000;
 return {block,failed:p.ids};
}
// Learn only field names for a plain self-mail, never credentials or arbitrary attachments.
const schemaKey=legacyKey+'.verifiedFormat';
function validFormat(s){
 return s&&['receiverName','recipientName','toName'].includes(s.to)&&
 ['mapIds','atlasMapIds','maps','atlasMaps'].includes(s.maps)&&Array.isArray(s.extra)&&
 s.extra.every(k=>typeof k==='string'&&/^\w+$/.test(k)&&!['__proto__','constructor','prototype',s.to,s.maps,'title','content'].includes(k));
}
function readFormat(){
 try{const s=JSON.parse(localStorage.getItem(schemaKey));return validFormat(s)?s:null}catch{return null}
}
let schema;
function waitSelection(modal,n){
 const matches=()=>modal.textContent.replace(/\s/g,'').includes('已选'+n+'张');
 guard();
 if(matches())return;
 return new Promise((resolve,reject)=>{
  const observer=new MutationObserver(()=>{
   if(matches())finish();
  });
  const timer=setTimeout(()=>finish(Error('勾选数量不符，可能达到附件上限')),12000);
  function finish(error){
   clearTimeout(timer);observer.disconnect();
   try{guard();if(error)throw error;resolve()}catch(e){reject(e)}
  }
  observer.observe(modal,{childList:true,characterData:true,subtree:true});
 });
}
function learn(raw,p){
 try{
  const obj=JSON.parse(raw);
  const fields=Object.keys(obj);
  const to=fields.find(k=>/^(receiverName|recipientName|toName)$/.test(k)&&obj[k]===p.recipient);
  const maps=fields.find(k=>/^(mapIds|atlasMapIds|maps|atlasMaps)$/.test(k)&&Array.isArray(obj[k])&&obj[k].length===p.ids.length&&p.ids.every(x=>obj[k].includes(x)));
  const subject='地图 T'+p.tier+' ×'+p.ids.length;
  if(!to||!maps||obj.title!==subject||obj.content!==subject)return;
  const extra=fields.filter(k=>![to,maps,'title','content'].includes(k));
  if(extra.some(k=>!/^\w+$/.test(k)||!(obj[k]==null||obj[k]===''||obj[k]===false||obj[k]===0||(Array.isArray(obj[k])&&!obj[k].length))))return;
  // Only replay known empty attachment lists. Omit optional scalar defaults.
  for(let i=extra.length-1;i>=0;i--)if(!Array.isArray(obj[extra[i]]))extra.splice(i,1);
  p.shape={to,maps,extra};
  const pending=get().pending;
  if(pending?.id===p.id&&pending.due===p.due&&pending.recipient===p.recipient)save({pending:{...pending,shape:p.shape}});
 }catch{}
}
function observe(w,p){
 const matches=(url,method)=>{try{return String(method).toUpperCase()==='POST'&&new URL(url,w.location.href).href===location.origin+'/api/mail/send'}catch{return false}};
 const f=w.fetch;
 w.fetch=function(url,init){if(matches(url?.url||url,init?.method))learn(init.body,p);return f.apply(this,arguments)};
 const proto=w.XMLHttpRequest.prototype,open=proto.open,send=proto.send,requests=new WeakSet();
 proto.open=function(method,url){requests.delete(this);if(matches(url,method))requests.add(this);return open.apply(this,arguments)};
 proto.send=function(body){if(requests.has(this))learn(body,p);return send.apply(this,arguments)};
}
async function direct(c,id,ids){
 const {to,maps,extra}=schema;
 const latest=await snapshot(c);
 const valid=new Set(latest.pool);
 ids=ids.filter(x=>valid.has(x)).slice(0,latest.limit);
 if(!ids.length)return log('库存回落');
 check(await identity()===id,'角色变化');
 guard();
 check(validRecipient(c.recipient,selfName)&&get().recipient===c.recipient,'收件人变化');
 const subject='地图 T'+c.tier+' ×'+ids.length;
 const body={...Object.fromEntries(extra.map(k=>[k,[]])),[to]:c.recipient,[maps]:ids,title:subject,content:subject};
 const p={id,ids,recipient:c.recipient,tier:c.tier,due:Date.now()+c.min*60000};
 save({pending:p,next:Date.now()+30000,msg:stamp('寄给 '+c.recipient+' · '+ids.length+' 张')});
 const headers={'Content-Type':'application/json',Authorization:'Bearer '+(localStorage.token||sessionStorage.token).replace(/^Bearer\s+/i,'')};
 headers.CharacterId=id;
 const res=await fetch('/api/mail/send',{method:'POST',headers,body:JSON.stringify(body),redirect:'error',signal:AbortSignal.timeout(15000)});
 const j=await res.json();
 guard();
 if(!res.ok||j.success===false){p.error=String(j.message||j.error||res.status).slice(0,220);save({pending:p});if(!/绑定|邮寄|交易/.test(p.error)){schema=null;localStorage.removeItem(schemaKey)}}
 await reconcile(p,id);
}
async function reconcile(p,id){
 check(p.id===id,'等待原角色登录');
 const left=remaining(p.ids,await inventory(new Map(),guard,true));
 guard();
 const now=Date.now();
 if(!left){
  refreshStock();
  if(!p.error&&validFormat(p.shape))localStorage.setItem(schemaKey,JSON.stringify(p.shape));
  save({pending:null,failed:[],last:stamp('寄往 '+p.recipient+' · T'+p.tier+' ×'+p.ids.length+' 已移出背包'),msg:stamp('核对完成'),next:Math.max(now,p.due)});
  return;
 }
 // Never replay an uncertain request. Only allow a fresh selection after two scans.
 if(!p.scan||now-p.scan<30000){
  save({pending:{...p,scan:p.scan||now},next:(p.scan||now)+30000,msg:stamp('仍有 '+left+' 张在背包，稍后复查'+(p.error?' · '+p.error:''))});
  return;
 }
 save({...rejection(p,now),pending:null,next:Math.max(now+60000,p.due),last:stamp('上批仍有 '+left+' 张在背包'+(p.error?' · '+p.error:'')),msg:stamp('下轮重新选图')});
}
const stock=ui.querySelector('#stock');
function summarize(records,excluded,c){
 const pool=rank(records,c.tier,excluded,c,Date.now());
 let occupied=0,special=0;
 for(const [id,m] of records){
  if(excluded.has(id)||m.inQueue===true||m.isQueued===true)occupied++;
  else if(!allowed(m)||classify(m)[0]!=='常规')special++;
 }
 const total=records.size,limit=limitFor(total,pool.length,c);
 return {records,excluded,pool,total,occupied,special,other:total-occupied-special-pool.length,limit};
}
let serial=0,refreshing=false;
async function snapshot(c,verify=guard){
 const seq=++serial,records=new Map();
 await inventory(records,verify);
 verify();
 const excluded=await queued();
 verify();
 const data=summarize(records,excluded,c);
 const {total,occupied,special,other,pool,limit}=data;
 if(seq===serial)stock.textContent='背包 '+total+'/500　队列及在刷 '+occupied+
  '\n特殊、绑定及受限 '+special+'　其他阶级或暂跳 '+other+
  '\n可寄 T'+c.tier+' '+pool.length+' 张　预计寄出 '+limit+' 张'+
  '\n'+new Date().toLocaleTimeString()+' 更新 · 按当前规则估算';
 return data;
}
async function refreshStock(){
 if(!panel.open||document.hidden||refreshing)return;
 refreshing=true;
 const character=localStorage.character_id;
 try{await snapshot(get(),()=>check(character===localStorage.character_id,'角色已变化'))}
 catch(e){stock.textContent='统计失败 · '+e.message}
 finally{refreshing=false}
}
panel.addEventListener('toggle',refreshStock);
document.addEventListener('visibilitychange',refreshStock);
setInterval(refreshStock,30000);
async function round(c,dry,id){
 if(!dry&&!panel.open){
  const n=await count();
  if(n<c.high)return log('背包 '+n+' 张，未达到 '+c.high+' 张，本轮不寄');
 }
 const {records,excluded,pool,limit,total:n}=await snapshot(c);
 const info='背包 '+n+' 张，可寄 T'+c.tier+' '+pool.length+' 张';
 if(n<c.high)return log(info+'，未达到 '+c.high+' 张，本轮不寄');
 if(!limit)return log(info+'，未超过保留量 '+c.keep+' 张，本轮不寄');
 schema=readFormat();

 if(dry&&schema&&pool.length>0)return log(info+'，批量试选 '+Math.min(limit,pool.length)+' 张，未发信');
 if(!dry&&schema&&pool.length>0){
  log(info+'，批量提交前复核');
  return direct(c,id,pool.slice(0,limit));
 }

 log(info+'，核对可寄列表…');
 frame=document.createElement('iframe');
 frame.style.cssText='position:fixed;left:-3000px;top:0;width:1300px;height:900px;opacity:0;pointer-events:none';
 frame.tabIndex=-1;
 frame.setAttribute('aria-hidden','true');
 frame.src='/mail';
 document.body.append(frame);
 const tab=await wait(()=>{
  doc=frame.contentDocument;
  return doc&&all('[role=tab]').find(t=>txt(t)==='发送邮件');
 },'后台邮件页无法加载');
 tab.click();
 await wait(empty,'后台发件表单不可用');
 const tier=c.tier,batch=new Set();
 button('添加地图').click();
 const modal=await wait(()=>all('.ant-modal').find(x=>txt(x).includes('选择地图')),'找不到选择地图窗口');
 const rows=()=>all('tr[data-row-key]',modal);
 const ready=()=>!one('.ant-spin-spinning',modal)&&rows().length;

 // Apply the same inventory rules to the attachment picker.
 const candidates=new Map(),seen=new Set(),stats={other:0,queue:0,disabled:0,blocked:0,unknown:0};
 const pages=[];
 const nextButton=()=>one('.ant-pagination-next:not(.ant-pagination-disabled) button',modal);
 for(let page=1;page<=60;page++){
  await wait(ready,'没有可读的附件列表');
  const first=rows()[0].dataset.rowKey;
  for(const row of rows()){
   const key=row.dataset.rowKey,box=one('input[type=checkbox]',row);
   if(seen.has(key))continue;
   seen.add(key);
   const m=records.get(key);
   if(!m){stats.unknown++;continue}
   if(excluded.has(key)){stats.queue++;continue}
   if(!box||box.disabled||box.checked){stats.disabled++;continue}
   if(txt(one('.tier-badge',row))!=='T'+tier){stats.other++;continue}
   if(!eligible(m,tier)||c.block?.[key]>Date.now()){stats.blocked++;continue}
   candidates.set(key,m);
  }
  pages.push(first);
  if(page%5===0)log('核对附件第 '+page+' 页，已查 '+seen.size+' 张');
  if(candidates.size>=limit+c.keep&&!c.failed?.length)break;
  const next=nextButton();
  if(!next||next.disabled)break;
  next.click();await wait(()=>ready()&&rows()[0].dataset.rowKey!==first,'读取邮寄列表翻页失败');
 }
 const detail='背包 '+records.size+'，已查 '+seen.size+'，可选 T'+tier+' '+candidates.size+'，队列 '+stats.queue+'，不可勾选 '+stats.disabled+'，受限 '+stats.blocked+'，其他 '+stats.other+'，编号未匹配 '+stats.unknown;
 if(candidates.size===0)return log(detail+'，无符合条件的地图');
 const target=new Set(rank(candidates,tier,excluded,c,Date.now()).slice(0,Math.min(limit,limitFor(n,candidates.size,c))));
 if(target.size===0)return log(detail+'，无符合条件的地图');
 if(dry)return log(detail+'，试选 '+target.size+' 张，未发信');
 log(detail+'，正在添加附件');
 if(pages.length>1){
  const first=one('.ant-pagination-item-1',modal);
  check(first,'无法返回附件首页');
  first.click();
  await wait(()=>ready()&&one('.ant-pagination-item-1.ant-pagination-item-active',modal),'地图列表变化，重新核对');
 }
 const selectUntil=Date.now()+45000;
 for(let i=0;i<pages.length;i++){
  await wait(ready,'无法读取附件列表');
  const first=rows()[0].dataset.rowKey;
  const pageRows=rows();
  const header=one('thead input[type=checkbox]',modal);
  const canSelectPage=!get().singleSelect&&header&&!header.disabled&&!header.checked&&pageRows.length>1&&pageRows.every(row=>{
   const box=one('input[type=checkbox]',row),k=row.dataset.rowKey;
   return box&&!box.checked&&!box.disabled&&target.has(k)&&!batch.has(k)&&txt(one('.tier-badge',row))==='T'+tier;
  });
  if(canSelectPage){
   guard();
   const ids=pageRows.map(row=>row.dataset.rowKey);
   try{
   header.click();
   await waitSelection(modal,batch.size+ids.length);
   check(rows().length===ids.length&&rows().every((r,j)=>r.dataset.rowKey===ids[j]&&one('input[type=checkbox]',r)?.checked),'全选结果变化，取消本轮');
   ids.forEach(k=>batch.add(k));
   }catch(e){
    if(get().version===version)save({singleSelect:true});
    throw e;
   }
  }else for(const row of pageRows){
   if(batch.size&&Date.now()>=selectUntil)break;
   const box=one('input[type=checkbox]',row),key=row.dataset.rowKey;
   if(!target.has(key)||!box||box.disabled||box.checked||batch.has(key)||txt(one('.tier-badge',row))!=='T'+tier)continue;
   guard();
   box.click();batch.add(key);
   await waitSelection(modal,batch.size);
   if(batch.size%20===0){guard();log('已添加 '+batch.size+'/'+target.size+' 张');await sleep(0)}
  }
  guard();
  log('第 '+(i+1)+' 页，已添加 '+batch.size+'/'+target.size+' 张');
  if(batch.size===target.size||(batch.size&&Date.now()>=selectUntil))break;
  const next=nextButton();
  if(!next||next.disabled)break;
  next.click();await wait(()=>ready()&&rows()[0].dataset.rowKey!==first,'附件翻页失败');
 }
 if(batch.size===0)return log(detail+'，实际选中 '+batch.size+'，库存变化，下轮重查');
 button('确定',modal).click();
 await wait(()=>!one('.ant-modal'),'附件未确认');
 log('已选 '+batch.size+' 张，核对收件人');
 const field=receiver();
 field.closest('.ant-select-selector').dispatchEvent(new doc.defaultView.MouseEvent('mousedown',{bubbles:true}));
 fill(field,c.recipient);
 const option=await wait(()=>all('.ant-select-item-option').find(x=>{
  const label=x.innerText.trim();
  return label===c.recipient||(label.startsWith(c.recipient)&&/^\s+Lv\.?\s*\d+$/i.test(label.slice(c.recipient.length)));
 }),'未精确匹配收件角色');
 check(field.getAttribute('aria-expanded')==='true','收件人候选列表未展开');
 option.click();
 await wait(()=>field.getAttribute('aria-expanded')==='false','候选项未选中');
 title().focus();
 const matched=()=>{
  const input=receiver();
  return input===field && input.value===c.recipient &&
   input.getAttribute('aria-expanded')==='false' &&
   input.closest('.ant-select')?.classList.contains('ant-select-status-success');
 };
 await wait(matched,'收件人姓名或表单验证未通过');
 const subject='地图 T'+tier+' ×'+batch.size;
 fill(title(),subject);fill(content(),subject);

 

 log('发信前复核 '+batch.size+' 张附件');
 const latest=await snapshot(c);
 const valid=new Set(latest.pool);
 check([...batch].every(x=>valid.has(x)),'队列或可寄地图变化，未发信');
 check(await identity()===id,'角色变化');
 guard();
 const attachments=all('.atlas-map-ref',title().closest('form')||doc);
 check(matched()&&clean()&&title().value===subject&&content().value===subject&&attachments.length===batch.size&&attachments.every(x=>txt(one('.tier-badge',x))==='T'+tier),'附件或收件人校验失败');
 const send=button('发送',title().closest('form')||doc);
 check(send,'发送按钮不可用');


 if(batch.size>latest.limit)return log('库存回落，未发信');
 guard();
 check(get().on&&!get().pending,'已停止');
 const ids=[...batch];
 check(ids.every(x=>target.has(x))&&ids.length<=limit,'附件已变化');
 guard();
 check(matched()&&await identity()===id,'收件人或角色变化');
 guard();
 const now=Date.now();
 const p={id,ids,recipient:c.recipient,tier,due:now+c.min*60000};
 save({pending:p,next:now+30000,msg:stamp('已准备提交，自动核对中')});
 observe(frame.contentWindow,p);
 send.click();
 let confirmed=false;
 for(let i=0;i<32;i++){
  await sleep(250);
  guard();
  const error=one('.ant-message-error,.ant-form-item-explain-error,.ant-notification-notice-error');
  if(error){p.error=error.innerText.slice(0,220);save({pending:p});break}
  if(empty()||one('.ant-message-success')||!title())break;
  const dialog=one('.ant-modal-confirm,.ant-popconfirm');
  if(dialog&&!confirmed&&/发送|寄送/.test(txt(dialog))&&dialog.innerText.includes(c.recipient)&&matched()){
   const ok=button('确定',dialog)||button('确认',dialog)||button('确认发送',dialog);
   if(ok){confirmed=true;ok.click()}
  }
 }
 await reconcile(p,id);
}
async function run(dry=false,setup=false){
 if(!setup&&(!key||busy||loading||!get().on||Date.now()<get().next))return;
 if(!navigator.locks)return log('当前浏览器不支持多页互斥');
 await navigator.locks.request(lockName,{ifAvailable:true},async lock=>{
  if(!lock){if(setup)notice('邮寄任务执行中，未重复启动 · '+(get().msg||'等待进度'));return}
  if(!key||busy||loading){if(setup)notice('正在核对角色或处理邮件，请稍后再试');return}
  if(!setup&&(!get().on||Date.now()<get().next))return;
  busy=true;
  deadline=Date.now()+120000;
  try{
   const prior=get().version,requested=recipient.value;
   activeId=selfName=null;
   const sender=await identity();
   timeCheck();
   if(sender!==owner||prior!==get().version||(setup&&requested!==recipient.value))return;
   let c=get();
   if(setup){
    const [high,keep,min,tier]=fields.map(x=>x.valueAsNumber);
    if(![high,keep,min,tier].every(Number.isInteger)||high<1||high>500||keep<0||keep>499||min<1||min>1440||tier<1||tier>17)return notice('触发量 1～500，保留量 0～499，间隔 1～1440，阶级 1～17');
    const name=requested.trim();
    if(!dry&&!validRecipient(name,selfName))return notice('收件人必须是其他角色的完整名称');
    if(!dry&&c.pending&&c.pending.recipient!==name)return notice('上一封尚未核对，请先恢复原收件人并启动核对');
    const cap=500;
    if(!dry)fields.forEach(x=>delete x.dataset.edited);
    if(dry&&c.pending)return notice('上批还在核对，请启动或等待自动核对完成');
    if(!dry){
     delete recipient.dataset.edited;
     save({recipient:name,high,min,tier,keep,cap,onlyRegular:true,on:true,next:0,version:crypto.randomUUID()});
     c=get();
    }else c={...c,high,min,tier,keep,cap,onlyRegular:true};
   }
   if(!dry&&(!c.on||Date.now()<c.next))return;
   if(!dry&&!validRecipient(c.recipient,selfName))return save({on:false,msg:'收件人为空或与发件角色相同，已停止'});
   version=c.version;
   save({...(dry?{}:{next:Date.now()+c.min*60000}),msg:stamp('检查中…')});
   try{
    const id=sender;
    guard();
    if(c.pending)await reconcile(c.pending,id);
    else await round(c,dry,id);
   }
   catch(e){
    if(get().version===version){
     const retry=(get().pending||Date.now()>=deadline)?30000:c.min*60000;
     save({...(dry?{}:{next:Date.now()+retry}),msg:stamp(e.message+(!dry?' · 将自动重试':''))});
    }
   }
   finally{frame?.remove();frame=doc=null}
  }catch(e){if(setup)notice(e.message);else if(key)log(e.message)}
  finally{deadline=0;busy=false}
 });
}
// Read-only inspector. Keep the two source records separate from local labels.
async function inspectMap(records,id,verify){
 const item=records.get(id);
 check(item&&String(item.id)===id,'请先选择地图');
 verify();
 const data=await read('atlas/map/'+encodeURIComponent(id));
 verify();
 const detail=data.map??data.atlasMap??data;
 check(String(detail.id)===id,'详情编号不一致，请重新打开');
 return JSON.stringify({id,背包原始记录:item,单件详情原始数据:data},null,2);
}
ui.querySelector('#inspect').onclick=async()=>{
 const dialog=document.createElement('dialog');
 dialog.style.cssText='width:min(720px,88vw);background:#162330;color:white;border:1px solid #be9957;border-radius:8px;font:14px/1.7 sans-serif';
 dialog.innerHTML=`<button style="float:right" id="close">关闭</button><b>地图原始数据 · 只读</b>
 <p>列表中的分类为脚本初判。下方保留游戏返回的原字段，未合并或补值。</p>
 <input type="search" placeholder="名称、编号、标签或字段" style="width:60%"> <button id="copy" disabled>复制完整数据</button>
 <div id="status">读取背包中…</div>
 <select size="5" style="width:100%;background:#273c50;color:white"></select>
 <textarea readonly spellcheck="false" style="box-sizing:border-box;width:100%;height:42vh;background:#101923;color:white;font:13px/1.5 monospace"></textarea>`;
 ui.append(dialog);
 const find=q=>dialog.querySelector(q),query=find('input'),list=find('select'),out=find('textarea'),status=find('#status'),copy=find('#copy');
 const character=localStorage.character_id,records=new Map();
 let seq=0,rows=[];
 const verify=()=>check(dialog.open&&localStorage.character_id===character,'角色变化，请重新打开');
 find('#close').onclick=()=>dialog.close();
 dialog.onclose=()=>{seq++;dialog.remove()};
 dialog.showModal();
 copy.onclick=async()=>{
  try{await navigator.clipboard.writeText(out.value);status.textContent='已复制本张地图的两份数据'}
  catch{out.select();status.textContent='已全选，请按 ⌘C 或 Ctrl+C 复制'}
 };
 list.onchange=async()=>{
  const n=++seq,id=list.value;
  copy.disabled=true;out.value='';status.textContent='正在核对编号…';
  try{
   const json=await inspectMap(records,id,verify);
   if(seq!==n)return;
   out.value=json;out.scrollTop=0;copy.disabled=false;status.textContent='编号已核对 · '+id;
  }catch(e){if(seq===n)status.textContent=e.message}
 };
 function filter(){
  seq++;copy.disabled=true;out.value='';list.replaceChildren();
  const term=query.value.trim().toLowerCase();
  for(const [id,label,search] of rows)if(search.includes(term))list.add(new Option(label,id));
  list.selectedIndex=-1;status.textContent='匹配 '+list.length+' / '+rows.length+' 张，点选一张查看详情';
 }
 try{
  await inventory(records,verify);verify();
  rows=Array.from(records,([id,m])=>{
   const t=m.mapTier??m.tier??m.baseMap?.tier??m.data?.mapTier??m.data?.tier??m.data?.baseMap?.tier;
   const name=m.baseMap?.name||m.data?.baseMap?.name||m.baseName||m.name||m.data?.name||'未提供名称';
   const label=['T'+(t??'?'),name,classify(m).join('/'),id].join(' · ');
   return [id,label,(label+' '+JSON.stringify(m)).toLowerCase()];
  });
  query.oninput=filter;filter();
 }catch(e){status.textContent=e.message}
};
scan.onclick=async()=>{
 scan.disabled=true;report.textContent='正在读取地图…';
 try{
  const character=localStorage.character_id,records=new Map();
  const verify=()=>check(localStorage.character_id===character,'角色变化，请重新识别');
  const data=await snapshot(get(),verify);
  report.textContent=typeReport(data.records);
 }catch(e){report.textContent='识别失败 · '+e.message}
 finally{scan.disabled=false}
};
preview.onclick=()=>run(true,true);
start.onclick=()=>run(false,true);
stop.onclick=()=>save({on:false,version:crypto.randomUUID(),msg:stamp(get().pending?'已停，重启后自动核对':'已停止')});
async function loadRole(){
 if(busy||loading)return;
 loading=true;
 try{
  activeId=selfName=null;
  const old=owner;
  owner='';
  const id=await identity();
  owner=id;
  if(old!==id){
   key=legacyKey+'.sender.'+id;
   for(const x of [...fields,recipient])delete x.dataset.edited;
   report.textContent='';
   stock.textContent='展开时自动统计';
   render();
   refreshStock();
  }
 }catch(e){
  owner=key='';
  delete recipient.dataset.edited;
  ui.querySelector('#who').textContent='等待登录';
  render();
 }finally{loading=false}
}
async function tick(){
 if(busy||loading)return;
 if(!key||(localStorage.character_id&&localStorage.character_id!==owner))await loadRole();
 const c=get();if(key&&c.on&&Date.now()>=c.next)run();
}
window.addEventListener('storage',e=>{if(['character_id','token'].includes(e.key))loadRole()});
panel.addEventListener('toggle',()=>{if(panel.open&&(!key||owner!==localStorage.character_id))loadRole()});
loadRole();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)tick()});
setInterval(tick,15000);
setTimeout(tick,3000);
})();
