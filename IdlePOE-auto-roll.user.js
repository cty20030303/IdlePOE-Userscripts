// ==UserScript==
// @name         IdlePOE 自动洗图与续图
// @namespace    idlepoe.wil
// @version      1.2.1
// @description  常规地图按需加工、腐化复检、自动补位、废图预览、跨角色自动邮寄和手动批量兑换军团珠宝
// @match        https://poe.faith.wang/*
// @license      MIT
// @author       cty200303gmail.com
// @grant        none
// @noframes
// @run-at       document-idle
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
(() => {
'use strict';
const risks = [
 ['怪物反射物理伤害',7679,200034],['怪物反射元素伤害',7680,200035],
 ['玩家无法回复生命/魔力/护盾',7657,200045],['怪物无法被偷取',7669,200049],
 ['生命与护盾回复率降低',7684,200036],['非诅咒光环效果降低',7692,200077],
 ['玩家最大抗性降低',5014,200046,200083],['怪物免疫诅咒',7659,200018],
 ['技能冷却回复率降低',7690,200075],['怪物承受暴击伤害降低',7683,200051,200096],
 ['怪物避免中毒/流血/穿刺',7703,200059]
];
const defaults={tier:16,minutes:5,low:50,target:100,batch:10,qty:95,pack:30,rare:0,
 tries:50,orbs:'delirium_fine,delirium_fine',influence:'searing_exarch',
 wash:true,queue:true,vaal:true,clean:false,audio:false,bans:[7657,7669]};
const check=(ok,msg)=>{if(!ok)throw Error(msg)};
const dict=x=>x&&typeof x==='object'&&!Array.isArray(x);
const num=x=>typeof x==='number'&&Number.isFinite(x)?x:
 typeof x==='string'&&/^-?\d+(\.\d+)?$/.test(x)?Number(x):NaN;
const tier=m=>num(m.mapTier??m.tier??m.baseMap?.tier??m.data?.tier);
// Map lists and craft responses can omit false flags. Never infer a positive
// corruption state from missing fields, or allow ambiguous flags to trigger disposal.
function normalizeMap(row){
 const m={...row.data,...row};
 const layers=[row,row.data,row.raw,row.raw?.data].filter(Boolean);
 const flags=layers.flatMap(x=>[x.corrupted,x.isCorrupted,x.vaaled,x.isVaaled]).filter(v=>v!=null);
 const yes=v=>[true,1,'1','true'].includes(v);
 const no=v=>[false,0,'0','false'].includes(v);
 const positive=flags.some(yes);
 const implicit=layers.some(x=>yes(x.twiceCorrupted)||Object.keys(x.corruptedMagics??x.corrupted_magics??{}).length);
 const ambiguous=flags.some(v=>!yes(v)&&!no(v))||(positive&&flags.some(no))||(!positive&&implicit);
 m.corrupted=ambiguous?null:positive;
 return m;
}
function regular(m,c){
 if(typeof m?.id!=='string'||!m.id||tier(m)!==c.tier||![1,2,3].includes(num(m.rarity)))return false;
 if((m.mapKind??m.map_kind??m.data?.mapKind)!=='regular')return false;
 for(const x of [m,m.data,m.raw,m.raw?.data].filter(Boolean)){
  const base=x.baseMap?.id??x.baseMapId??x.base_map_id;
  if((x.mapKind??x.map_kind??'regular')!=='regular'||x.uniqueMapId||x.unique_map_id||x.isUnique||
     x.queued||x.isQueued||x.locked||x.isLocked||x.enchantments?.length||
     /guardian|conqueror|memory|cortex|vaal_temple|nightmare|blighted/.test(base||''))return false;
  for(const v of [x.magics,x.fixedMagics,x.fixed_magics,x.corruptedMagics,x.corrupted_magics]){
   if(Array.isArray(v)&&!v.length)continue;
   if(v!=null&&(!dict(v)||[19665,19658,19659].some(k=>Object.hasOwn(v,k))))return false;
  }
 }
 return typeof m.corrupted==='boolean';
}
function inspect(m,c){
 if(!regular(m,c)||!dict(m.magics))return null;
 if([m.prefixes,m.suffixes].some(a=>a!=null&&(!Array.isArray(a)||a.some(v=>!dict(v)))))return null;
 const values=[7644,5004,7645].map(k=>{
  const v=m.magics[k];return num(Array.isArray(v)&&v.length===1?v[0]:v);
 });
 if(values.some((n,i)=>(i!==2||c.rare>0)&&(!Number.isFinite(n)||n<0)))return null;
 const mods=[...(m.prefixes||[]),...(m.suffixes||[])];
 const sources=[m.magics,m.fixedMagics??m.fixed_magics,m.corruptedMagics??m.corrupted_magics,...mods.map(a=>a.magics)].filter(dict);
 const reasons=risks.filter(([,k,...ids])=>c.bans.includes(k)&&
  (sources.some(v=>Object.hasOwn(v,k))||mods.some(a=>ids.includes(num(a.id??a.affixId))))).map(r=>r[0]);
 [c.qty,c.pack,c.rare].forEach((min,i)=>{
  if(min&&values[i]<min)reasons.push(['数量','怪群','稀有度'][i]+values[i]+'% < '+min+'%');
 });
 return {reasons,values};
}
const orbCount=m=>{
 const p=num(m.deliriumPercent??m.delirium_percent);
 const a=m.deliriumOrbs??m.delirium_orbs;
 return p>0?p/20:Array.isArray(a)?a.length:0;
};
function sessionInfo(s,c){
 check(Array.isArray(s?.queue)&&s.queue.every(x=>x?.id)&&(!s.active?.map||s.active.map.id),'无法识别队列');
 const ids=new Set([...s.queue,s.active?.map].filter(Boolean).map(x=>x.id));
 const limit=num(s.max??s.queueCapacity??s.maxQueueSize);
 return {ids,n:s.queue.length,goal:Math.min(c.target,limit>0?limit:c.target)};
}
async function run(c,preview,api,log,held={},persist=()=>{},progress={}){
 const session=async()=>sessionInfo(await api('atlas/session'),c);
 const bag=async()=>{
  const maps=new Map();
  for(let p=1;p<=50;p++){
   const d=await api('atlas/backpack?page='+p+'&pageSize=100&excludeQueued=true');
   check(Array.isArray(d.maps)&&Number.isInteger(num(d.total))&&num(d.total)>=0,'无法识别地图背包');
   for(const m of d.maps)if(m?.id)maps.set(m.id,normalizeMap(m));
   if(!d.maps.length||maps.size>=+d.total||d.hasMore===false)break;
  }
  return maps;
 };
 const start=await session(),fill=start.n<start.goal&&(progress.once||progress.filling||start.n<c.low);
 progress.filling=!!(fill&&c.queue);
 let left=fill?start.goal-start.n:0,added=0,rolled=0,removed=0,bad=0,unknown=0,good=0,spent=0;
 const why=!c.queue?'入队关闭':start.n>=start.goal?'已达目标':fill?(progress.once?'手动补位':'定时补位'):'定时等待低于 '+c.low+' 张';
 let end=start.n;
 const summary=()=> '队列 '+start.n+(added?' → '+end:'')+' / 目标 '+start.goal+' · '+why+'｜达标 '+good+' · 不达标 '+bad+' · 待核对 '+unknown+
  (preview?'（只读）':'｜加工 '+rolled+' · 通货 '+spent+' · 入队 '+added+' · 丢弃 '+removed);
 if(!preview&&!fill&&!c.clean&&(!c.wash||c.queue))return summary();
 const pendingMail=new Set([...(mailState(id).pending?.ids||[]),...(oldMail(id).pending?.ids||[])]);
 const pool=[...(await bag()).values()].filter(m=>tier(m)===c.tier&&!start.ids.has(m.id)&&!pendingMail.has(m.id));
 const rows=pool.filter(m=>regular(m,c));
 const freshCount=rows.filter(m=>!m.corrupted).length;
 const unclear=pool.filter(m=>m.corrupted===null).length;
 log('未腐化 '+freshCount+' 张 · 排除特殊、受限或异常 '+(pool.length-rows.length)+' 张（腐化状态冲突 '+unclear+' 张）');
 log('T'+c.tier+' 常规 '+rows.length+' 张，已腐化 '+rows.filter(m=>m.corrupted).length+' 张');
 const rejects=new Map();
 async function judge(m){
  const result=inspect(m,c);
  if(!result){unknown++;log(m.id.slice(-6)+' 数据不全，保留');return;}
  if(result.reasons.length){
   if(m.corrupted){
    bad++;rejects.set(m.id,JSON.stringify(result));
    log(m.id.slice(-6)+' 已腐化 · '+result.reasons.join('，'));
   }
   return;
  }
  good++;
  if(preview||!c.queue||left<=0||added>=c.batch)return;
  const now=await session();
  if(now.n>=now.goal){left=0;return;}
  if(now.ids.has(m.id))return;
  const inherit={mode:'inherit'};
  await api('atlas/queue',{mapId:m.id,influence:c.influence,areaOverride:inherit,threadsOverride:inherit,
    strategyOverride:inherit,kiracCraftOverride:inherit,divineVesselOverride:'inherit'});
  added++;left--;log(m.id.slice(-6)+' 入队成功');
 }
 for(const m of rows)if(m.corrupted)await judge(m);
 if(preview){
  const slots=c.queue?Math.min(c.batch,Math.max(0,start.goal-start.n)):0;
  const plan=c.wash?Math.min(freshCount,c.queue?Math.max(0,slots-good):c.batch):0;
  return summary()+' · 未腐化 '+freshCount+' 张 · 手动预计先入队 '+Math.min(slots,good)+' 张，最多加工 '+plan+' 张';
 }
 const orbs=c.orbs?c.orbs.split(','):[];
 for(let m of rows){
  if((!left&&c.queue)||rolled>=c.batch||added>=c.batch)break;
  if(m.corrupted||held[m.id])continue;
  if(!c.queue&&(!c.wash||(!c.vaal&&orbCount(m)>=orbs.length&&inspect(m,c)?.reasons.length===0)))continue;
  if(!c.wash){
   if(!c.vaal&&orbCount(m)>=orbs.length)await judge(m);
   continue;
  }
  const now=await session();
  if(c.queue&&now.n>=now.goal)break;
  if(now.ids.has(m.id))continue;
  rolled++;
  const apply=async type=>{
   const d=await (typeof type==='string'?api('atlas/delirium',{mapId:m.id,orbIds:[type]}):
    api('atlas/craft',{mapId:m.id,modifyType:type}));
   const next=d?.map??d?.atlasMap;
   check(!d?.preview&&next?.id===m.id,'未确认加工结果，已停止');
   spent++;m=normalizeMap(next);
   check(typeof m.corrupted==='boolean'&&m.corrupted===(type===14),'腐化状态异常，已停止');
  };
  if(+m.rarity<3)await apply(+m.rarity===1?6:11);
  if(!regular(m,c)||+m.rarity!==3){unknown++;continue;}
  let r=inspect(m,c),tries=0;
  while(r?.reasons.length&&tries<c.tries){
   await apply(10);tries++;r=inspect(m,c);
  }
  if(!r||r.reasons.length){held[m.id]=true;persist(held);unknown++;log(m.id.slice(-6)+' 无法判定或已达洗炼上限，保留');continue;}
  while(orbCount(m)<orbs.length){
   const n=orbCount(m);
   check(Number.isInteger(n),'雾魇程度异常');
   await apply(orbs[n]);
   check(regular(m,c)&&orbCount(m)===n+1,'未确认宝珠施加，已停止');
  }
  if(c.vaal)await apply(14);
  await judge(m);
 }
 if(c.clean&&rejects.size){
  const fresh=await bag();
  for(const [id,signature] of rejects){
   if(removed>=c.batch)break;
   const m=fresh.get(id),r=m?.corrupted===true&&inspect(m,c);
   if(!r?.reasons.length||JSON.stringify(r)!==signature||(await session()).ids.has(id))continue;
   await api('atlas/destroy',{mapId:id});
   removed++;log(id.slice(-6)+' 已丢弃 · '+r.reasons.join('，'));
  }
 }
 if(added||progress.filling)end=(await session()).n;
 if(progress.filling)progress.filling=left>0&&end<start.goal;
 if(!rolled&&c.wash&&fill)log(added>=c.batch||!left?'已有成品满足本轮入队需求，未消耗通货':freshCount?'没有可继续加工的地图，请检查洗炼上限':'没有可加工的未腐化常规图');
 return summary();
}
const host=document.createElement('div');
host.style.cssText='position:fixed;right:14px;top:32%;z-index:2147483600';
document.body.append(host);
const ui=host.attachShadow({mode:'open'}),$=sel=>ui.querySelector(sel);
const fields=[
 ['tier','常规地图 T',1,17],['minutes','间隔 / 分钟',1,1440],['low','定时低于',1,400],['target','补至',1,400],
 ['batch','每轮各项上限',1,100],['tries','单图混沌上限',0,50],
 ['qty','物品数量 %',0,999],['pack','怪物群大小 %',0,999],['rare','物品稀有度 %',0,999]];
const flags={wash:'自动洗图',vaal:'仅收腐化图 · 达标后瓦尔',queue:'自动入队',clean:'丢弃未达标的已腐化图（含背包旧图）',audio:'低音量音频保活'};
ui.innerHTML=`<style>
*{box-sizing:border-box}section{width:min(380px,95vw);background:#11202b;color:#e3eced;font:13px/1.55 system-ui;border:1px solid #86714d;border-radius:10px;box-shadow:0 6px 24px #0006;overflow:hidden}
header{cursor:move;touch-action:none;display:flex;align-items:center;justify-content:space-between;padding:7px 10px;font-weight:600;color:#f5d597;background:#192e3d;user-select:none}
main{max-height:76vh;overflow:auto;padding:11px}section.mini{width:auto}section.mini main{display:none}
label{display:flex;align-items:center;gap:5px;margin:3px 0}fieldset{border:none;padding:0;margin:0;min-width:0}
input,select,button{color:inherit;background:#233b4b;border:1px solid #496072;border-radius:5px;padding:5px;font:inherit}
input[type=number]{width:63px;margin-left:auto}input[type=checkbox]{accent-color:#47c9af}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:0 10px}button,summary{cursor:pointer}button:hover{border-color:#f6cb80}
#start,.active,#mailStart{background:#186653}#stop,.danger{color:#ffb2a2}summary,b{color:#ecc880}details{margin:7px 0}
output,small{display:block;color:#a6c5cf;margin-top:6px}pre{max-height:140px;overflow:auto;white-space:pre-wrap;font:12px/1.6 system-ui;margin:6px 0 0}
footer{display:flex;gap:5px;margin-top:8px}footer button{flex:1}button:disabled{opacity:.5;cursor:default}
</style><section class="mini"><header><span>◇ 洗图</span><button id="fold">＋</button></header>
<main><div class="grid" style="grid-template-columns:repeat(3,1fr);gap:4px"><button id="tabRoll" class="active">洗图与续图</button><button id="tabMail">自动邮寄</button><button id="tabJewel">珠宝兑换</button></div>
<div id="rollView"><fieldset><div class="grid">${fields.map(([k,n,min,max])=>'<label>'+n+'<input required type="number" id="'+k+'" min="'+min+'" max="'+max+'"></label>').join('')}</div>
<small>执行一次直接补至目标，受每轮上限限制。仅定时任务检查启动线。腐化前后共用。关闭入队后，洗图独立按批次运行。队列满时仍可清理。达到洗炼上限后本次定时任务不再重洗该图，重新启动时重置。</small>
<details><summary>规避危险词缀</summary>${risks.map(([n,k])=>'<label><input type="checkbox" id="b'+k+'">'+n+'</label>').join('')}</details>
<label>影响<select id="influence"><option value="searing_exarch">红王</option><option value="eater_of_worlds">蓝王</option><option value="maven">贤主见证</option><option value="none">无影响</option></select>其余沿用装置</label>
<label>良好的雾魇宝珠<select id="orb">${[0,1,2,3,4,5].map(i=>'<option value="'+i+'">'+i+' 枚 · '+i*20+'%</option>').join('')}</select></label>
<small>普通点金 · 魔法富豪 · 混沌重铸 · 雾魇只补缺少的枚数</small>
${Object.entries(flags).map(([k,n])=>'<label class="'+(k==='clean'?'danger':'')+'"><input type="checkbox" id="'+k+'">'+n+'</label>').join('')}
<button id="import">读取洗图记忆中的门槛和禁词</button></fieldset>
<footer><button id="preview">只读预览</button><button id="once">执行一次</button><button id="start">定时启动</button><button id="stop">停止</button></footer>
<output></output><small id="bg"></small><pre></pre></div><div id="mailView" hidden>
<fieldset id="mailForm">
<label>收件角色<input id="mail_recipient" autocomplete="off" placeholder="另一角色完整名称"></label>
<label>常规地图 T<input type="number" id="mail_tier" required min="1" max="17"></label>
<label>背包达到（含队列）<input type="number" id="mail_high" required min="1" max="500"></label>
<label>保留可寄地图（张）<input type="number" id="mail_keep" required min="0" max="499"></label>
<label>检查间隔（分钟）<input type="number" id="mail_min" required min="1" max="1440"></label>
</fieldset><small>每轮最多一封，含已腐化常规图。跳过绑定、特殊、在刷和排队地图。同阶续图运行时至少预留队列缺口。</small>
<footer><button id="mailPreview">只读预览</button><button id="mailStart">保存并启动</button><button id="mailStop">停止邮寄</button></footer>
<output id="mailInfo"></output><small id="mailStatus"></small></div><div id="jewelView" hidden>
<fieldset id="jForm"><small>永恒珠宝换军团裂片 · 每颗 10 枚</small>
<div class="grid" id="jTypes"></div>
<label class="danger"><input id="jStorage" type="checkbox">包含储藏箱珠宝</label>
<footer><button id="jLoad">读取珠宝</button><button id="jAll">全选本页</button><button id="jClear">清空已选</button></footer>
<footer><button id="jPrev">上一页</button><small id="jPage"></small><button id="jNext">下一页</button></footer>
<div id="jList" style="overflow:auto;max-height:30vh;background:#0c1822;padding:4px 8px;margin:8px 0"></div>
<b id="jCount"></b><footer><button id="jTrade" class="danger">仅兑换本页勾选</button></footer>
<footer><button id="jBatch" class="danger">跨页兑换勾选类型</button></footer>
<small>跨页按上方类型兑换全部，不看单颗勾选。每批最多 64 颗。</small></fieldset>
<button hidden id="jStop" class="danger">停止后续批次</button>
<output id="jMsg">默认仅背包。跨页兑换会先读取库存并显示确认清单。</output></div></main></section>`;
function fit(x,y){
 const r=host.getBoundingClientRect();
 host.style.left=Math.max(0,Math.min(innerWidth-r.width,x))+'px';
 host.style.top=Math.max(0,Math.min(innerHeight-r.height,y))+'px';
 host.style.right='auto';
}
let drag;
$('header').onpointerdown=e=>{
 if(e.target.closest('button'))return;
 drag=[e.clientX-host.offsetLeft,e.clientY-host.offsetTop,e.clientX,e.clientY];
 e.currentTarget.setPointerCapture(e.pointerId);
};
$('header').onpointermove=e=>{if(drag)fit(e.clientX-drag[0],e.clientY-drag[1])};
$('header').onpointerup=e=>{
 if(drag&&Math.hypot(e.clientX-drag[2],e.clientY-drag[3])<4)$('#fold').click();
 drag=null;
};
$('header').onpointercancel=()=>drag=null;
$('#fold').onclick=()=>{
 const mini=$('section').classList.toggle('mini');
 $('#fold').textContent=mini?'＋':'−';fit(host.offsetLeft,host.offsetTop);
};
new ResizeObserver(()=>fit(host.offsetLeft,host.offsetTop)).observe(host);
window.addEventListener('resize',()=>fit(host.offsetLeft,host.offsetTop));
const say=t=>$('output').textContent=t;
function log(t){const p=$('pre');p.textContent=(new Date().toLocaleTimeString()+' '+t+'\n'+p.textContent).slice(0,16000)}
function show(c){
 for(const [k] of fields)$('#'+k).value=c[k];
 for(const k in flags)$('#'+k).checked=!!c[k];
 for(const [,k] of risks)$('#b'+k).checked=c.bans.includes(k);
 $('#influence').value=c.influence;
 $('#orb').value=c.orbs?c.orbs.split(',').length:0;
}
function read(){
 const c={...defaults};
 for(const [k,n] of fields){
  const el=$('#'+k);check(el.checkValidity(),'请检查'+n);c[k]=+el.value;
 }
 check(c.low<=c.target,'补至数量不能小于补位线');
 for(const k in flags)c[k]=$('#'+k).checked;
 c.bans=risks.map(r=>r[1]).filter(k=>$('#b'+k).checked);
 c.influence=$('#influence').value;
 c.orbs=Array(+$('#orb').value).fill('delirium_fine').join(',');
 return c;
}
$('#import').onclick=()=>{
 try{
  const name=document.querySelector('.name .sponsor-name-appearance')?.textContent.trim();
  const d=JSON.parse(localStorage.getItem('idlepoe.batchRoll.v1.'+(name||'local')));
  check(d?.flags&&d.nums,'请先在原生洗图窗口保存设置');
  const norm=s=>s.replace(/\s/g,'');
  const lookup=(o,key)=>Object.entries(o).find(([k])=>norm(k)===norm(key))?.[1];
  const c=read();c.bans=[];
  for(const [n,k] of risks){
   const v=lookup(d.flags,n);check(typeof v==='boolean','未识别 '+n);
   if(v)c.bans.push(k);
  }
  for(const [k,n] of [['qty','最低物品数量 %'],['pack','最低怪物群大小 %'],['tries','单图最大洗炼次数']]){
   c[k]=num(lookup(d.nums,n));check(Number.isFinite(c[k]),'未识别 '+n);
  }
  show(c);say('已读取禁词、数量、怪群和次数。宝珠与腐化请单独核对。');
 }catch(e){say(e.message)}
};
function owner(){
 let claim='';
 try{claim=JSON.parse(atob(token().split('.')[1].replace(/-/g,'+').replace(/_/g,'/'))).characterId||''}catch{}
 const stored=localStorage.character_id;
 if(stored&&claim&&stored!==claim)return '';
 return stored||claim||'';
}
const token=()=>localStorage.token||sessionStorage.token;
const key=id=>'idlepoe.roll.1.'+id;
const state=id=>JSON.parse(localStorage.getItem(key(id))||'{}');
const save=(id,s)=>localStorage.setItem(key(id),JSON.stringify(s));
let id='',busy=false,worker,sound,last='',retry=0;
function background(on,audio){
 if(!on||!audio){
  sound?.close().catch(()=>{});sound=null;
 }
 if(!on){worker?.terminate();worker=null;return;}
 if(!worker){
  let url;
  try{url=URL.createObjectURL(new Blob(['setInterval(()=>postMessage(1),15000)'],{type:'text/javascript'}));worker=new Worker(url);worker.onmessage=tick}catch{log('后台线程不可用，保留页面计时')}
  finally{if(url)URL.revokeObjectURL(url)}
 }
 if(audio&&!sound){
  try{
   const ctx=sound=new AudioContext(),b=ctx.createBuffer(1,ctx.sampleRate,ctx.sampleRate);
   const samples=b.getChannelData(0);
   for(let i=0;i<samples.length;i++)samples[i]=(Math.random()-.5)*.001;
   const source=ctx.createBufferSource();source.buffer=b;source.loop=true;
   source.connect(ctx.destination);source.start();ctx.resume().catch(()=>{});
  }catch{log('音频保活不可用')}
 }
}
function render(){
 const s=state(id),on=!!s.on;
 const running=busy||on;
 $('fieldset').disabled=running;
 for(const k of ['start','once','preview'])$('#'+k).disabled=running||!id;
 $('#stop').disabled=!running&&!s.once;
 $('header span').textContent=(running?'🟢':'◇')+' 洗图'+(busy?' · 处理中':'');
 paintMail();
 $('#bg').textContent=on?('下次 '+new Date(s.due).toLocaleTimeString()+(worker?' · 后台计时':'')+
  (s.c.audio?sound?.state==='running'?' · 音频开启':' · 点击面板恢复音频':'')):'';
}
ui.addEventListener('click',()=>{if(sound?.state==='suspended')sound.resume().catch(()=>{})});
function sync(){
 if(owner()!==id){
  id=owner();last='';retry=0;background(false,false);$('pre').textContent='';
  show(state(id).c||defaults);
  say(id?'当前角色 · 先预览再启动':'等待登录角色');
 }
 const s=state(id);
 background(s.on||mailState(id).on,s.on&&s.c?.audio);
 if(s.rev!==last){
  last=s.rev;
  if(s.c)show(s.c);

  if(s.msg)say(s.msg);
 }
 render();
}
async function execute(mode){
 if(busy)return;
 const who=id,auth=token(),preview=mode==='preview',requested=state(id).rev;
 let wrote=false;
 let rev;
 try{
  check(navigator.locks&&who&&auth&&owner()===who,'请登录并确认浏览器支持多页互斥');
  const settings=preview?read():null;
  busy=true;render();
  await navigator.locks.request('idlepoe.selfmail',{ifAvailable:true},async lock=>{
   if(!lock){if(mode==='once'&&state(who).once)save(who,{...state(who),once:false});retry=Date.now()+15000;say('邮寄或另一页任务进行中，稍后再试');return;}
   let s=state(who);
   if(requested!==s.rev||who!==owner()||mode==='once'&&!s.once)return;
   if(mode==='timer'&&(!s.on||Date.now()<s.due))return;
   if(mode!=='timer'&&s.on)return;
   rev=s.rev;
   const c=preview?settings:s.c;
   const guard=()=>check(owner()===who&&token()===auth&&state(who).rev===rev,'任务已停止或角色已切换');
   const api=async(path,body)=>{
    guard();
    check(!body||!preview,'只读模式禁止写入');
    const headers={Authorization:'Bearer '+auth.replace(/^Bearer\s+/i,''),CharacterId:who};
    if(body){wrote=true;headers['Content-Type']='application/json'}
    const res=await fetch('/api/'+path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
      redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
    const j=await res.json();guard();
    check(res.ok&&j.success!==false&&(!body||j.success===true),j.message||path+' 未确认成功');
    return j.data??j;
   };
   const whoami=await api('character');
   check(String(whoami.id??whoami._id)===who,'角色校验失败');
   say(whoami.name+' · '+(preview?'正在预览':'正在检查地图'));
   const held=s.held||{};
   const msg=await run(c,preview,api,log,held,h=>{
    guard();s.held=h;save(who,s);
   },s);
   guard();say(msg);log(msg);
   if(!preview)save(who,{...s,once:false,msg,due:Date.now()+c.minutes*60000});
  });
 }catch(e){
  if(!preview&&requested&&state(who).rev===requested){
   if(mode==='timer'&&!wrote&&owner()===who&&token()===auth&&/timeout|failed to fetch|load failed|network|timed out/i.test(e.name+' '+e.message)){
    save(who,{...state(who),due:Date.now()+30000,msg:'读取超时，30 秒后重查'});
    say('读取超时，30 秒后重查');return;
   }
   save(who,{...state(who),on:false,once:false,rev:crypto.randomUUID(),msg:'已暂停 · '+e.message});
  }
  say(e.message);log(e.message);
 }finally{
  busy=false;
  const s=state(who);
  if(mode==='once'&&s.once&&s.rev===rev)save(who,{...s,once:false});
  sync();
 }
}
function start(mode){
 try{
  const c=read();
  check(!state(id).on,'已有定时任务，请先停止');
  check(c.queue||c.wash||c.clean,'请至少选择一项操作');
  check(id&&id===owner(),'角色变化，请重新检查');
  if(c.clean&&!confirm('将永久丢弃背包中 T'+c.tier+' 常规已腐化地图，包括旧图。命中任一禁词、数量低于 '+c.qty+'%、怪群低于 '+c.pack+'% 或稀有度低于 '+c.rare+'% 即丢弃。'+(mode==='timer'?'定时模式每轮都会执行。':'')+'确认已预览规则？'))return;
  save(id,{c,on:mode==='timer',once:mode==='once',rev:crypto.randomUUID(),due:Date.now()});
  retry=0;sync();execute(mode);
 }catch(e){say(e.message)}
}
$('#preview').onclick=()=>execute('preview');
$('#once').onclick=()=>start('once');
$('#start').onclick=()=>start('timer');
$('#stop').onclick=()=>{
 save(id,{...state(id),rev:crypto.randomUUID(),on:false,once:false,msg:'已停止，已发出的请求仍可能完成'});
 sync();
};
function validRecipient(name,sender){
 return typeof name==='string'&&!!name.trim()&&name===name.trim()&&!!sender&&
  name.normalize('NFKC').toLowerCase()!==sender.normalize('NFKC').toLowerCase();
}
function allowed(m){
 return [m,m.data,m.baseMap,m.data?.baseMap].filter(Boolean).every(x=>
 !String(x.id||'').startsWith('bound_invitation:')&&
 !['isBoundInvitation','is_bound_invitation','bound','isBound','characterBound','isCharacterBound','accountBound','soulbound','isSoulbound','boundToCharacter','isUnique','inQueue','isQueued'].some(k=>[true,1,'1','true'].includes(x[k]))&&
 !['boundCharacterId','boundToCharacterId'].some(k=>x[k]&&!/^(0+|false)$/i.test(String(x[k])))&&
 !['canMail','mailable','canSend'].some(k=>[false,0,'0','false'].includes(x[k])));
}
const mailKey=who=>'idlepoe.roll.mail.'+who;
const legacy=who=>'idlepoe.selfmail.v16.sender.'+who;
const oldMail=who=>JSON.parse(localStorage.getItem(legacy(who))||'{}');
function mailState(who){
 const old=oldMail(who);
 return {high:old.high??450,keep:old.keep??20,min:old.min??5,tier:old.tier??16,
 recipient:old.recipient||'',on:false,next:0,...JSON.parse(localStorage.getItem(mailKey(who))||'{}')};
}
let mailing=false,mailRev='',mailRetry=0;
const mailSave=(who,m)=>localStorage.setItem(mailKey(who),JSON.stringify(m));
const mailText=t=>$('#mailInfo').textContent=t;
const mailFields=['recipient','tier','high','keep','min'];
function paintMail(){
 const m=mailState(id),rev=id+'|'+m.version;
 if(rev!==mailRev){
  mailRev=rev;
  for(const k of mailFields)$('#mail_'+k).value=m[k];
  mailText(m.msg||'邮寄独立启停。请先停用旧版地图自寄。');
 }
 $('#mailForm').disabled=!!(m.on||mailing);
 $('#mailStart').disabled=$('#mailPreview').disabled=!id||!!m.on||mailing;
 $('#mailStop').disabled=!m.on&&!mailing;
 $('#mailStatus').textContent=m.on?'运行中 · 下次 '+new Date(m.next).toLocaleTimeString():'已停';
 if(m.on||mailing)$('header span').textContent+=' · 🟢 邮寄';
}
function mailConfig(){
 const c={};
 for(const k of mailFields){
  const e=$('#mail_'+k);
  check(e.checkValidity(),'请检查邮寄参数');
  c[k]=k==='recipient'?e.value.trim():e.valueAsNumber;
 }
 return c;
}
function mailEdit(start){
 try{
  check(id&&owner()===id,'请重新核对角色');
  const c=mailConfig(),m=mailState(id);
  check(!m.on&&!mailing,'邮寄任务已开启');
  if(!start)return mailRun(c);
  check(c.recipient,'请填写收件角色全名');
  const old=oldMail(id);
  check(!old.pending,'旧版有未核对邮件，请先处理');
  check(!m.pending||c.recipient===m.pending.recipient,'上次邮寄待核对，不能更换收件人');
  if(!confirm('每 '+c.min+' 分钟检查。背包达到 '+c.high+' 张时，给「'+c.recipient+'」寄出可寄 T'+c.tier+' 常规图中超过 '+c.keep+' 张的部分（含腐化图）。'+(old.on?'同时停止旧版邮寄。':'')))return;
  if(old.on)localStorage.setItem(legacy(id),JSON.stringify({...old,on:false,version:crypto.randomUUID(),msg:'已切换到洗图整合版'}));
  mailSave(id,{...m,...c,version:crypto.randomUUID(),on:true,next:0,msg:'等待检查'});
  mailRetry=0;sync();mailRun();
 }catch(e){mailText(e.message)}
}
$('#mailPreview').onclick=()=>mailEdit(false);
$('#mailStart').onclick=()=>mailEdit(true);
$('#mailStop').onclick=()=>{
 mailSave(id,{...mailState(id),on:false,version:crypto.randomUUID(),msg:'已停止，已提交的邮件仍可能寄出'});
 sync();
};
function tab(name){
 for(const k of ['Roll','Mail','Jewel']){
  $('#'+k.toLowerCase()+'View').hidden=k!==name;
  $('#tab'+k).classList.toggle('active',k===name);
 }
}
for(const name of ['Roll','Mail','Jewel'])$('#tab'+name).onclick=()=>tab(name);

// Manual recipe only. Selection belongs to one filtered page, never to the scheduler.
(()=>{
 const types=new Map([['好战的信仰',278],['致命的骄傲',276],['残酷的约束',277],['优雅的狂妄',275],['光彩夺目',279]]);
 const recipeId='timeless_jewel_splinters',size=64;
 const form=$('#jForm'),list=$('#jList'),storage=$('#jStorage'),msg=$('#jMsg');
 const filters=new Map(),selected=new Set();
 let rows=[],page=0,role='',working=false;
 function box(parent,label,checked,change){
  const line=document.createElement('label'),el=document.createElement('input');
  el.type='checkbox';el.checked=checked;el.onchange=()=>change(el.checked);
  line.append(el,document.createTextNode(label));parent.append(line);
  return el;
 }
 function reset(){
  page=0;selected.clear();list.scrollTop=0;draw();
 }
 for(const name of types.keys())filters.set(name,box($('#jTypes'),name,true,reset));
 storage.onchange=reset;
 function filtered(){return rows.filter(x=>filters.get(x.name).checked&&(!x.stored||storage.checked))}
 function visible(){return filtered().slice(page*size,(page+1)*size)}
 function counts(){
  const chosen=visible().filter(x=>selected.has(x.id));
  $('#jTrade').disabled=!chosen.length||chosen.length>size;
  $('#jClear').disabled=!chosen.length;
  $('#jAll').disabled=chosen.length===visible().length;
  $('#jCount').textContent='已选 '+chosen.length+' / 64 · 储藏箱 '+chosen.filter(x=>x.stored).length+' · '+chosen.length*10+' 枚裂片';
 }
 function draw(){
  const pages=Math.max(1,Math.ceil(filtered().length/size));
  page=Math.max(0,Math.min(page,pages-1));
  $('#jPage').textContent=(page+1)+' / '+pages+' 页 · '+filtered().length+' 颗';
  $('#jPrev').disabled=!page;$('#jNext').disabled=page+1>=pages;
  list.replaceChildren();
  for(const x of visible()){
   box(list,x.name+' · '+(x.stored?'储藏箱':'背包')+' · 尾号 '+x.id.slice(-6),selected.has(x.id),on=>{
    if(on)selected.add(x.id);else selected.delete(x.id);counts();
   });
  }
  counts();
 }
 $('#jPrev').onclick=()=>{page--;selected.clear();draw();list.scrollTop=0};
 $('#jNext').onclick=()=>{page++;selected.clear();draw();list.scrollTop=0};
 $('#jAll').onclick=()=>{for(const x of visible())selected.add(x.id);draw()};
 $('#jClear').onclick=()=>{selected.clear();draw()};
 function materials(data){
  check(Array.isArray(data?.equipment),'材料列表格式变化');
  const seen=new Set(),out=[];
  for(const x of data.equipment){
   if(!types.has(x?.name)||x.base!=='永恒珠宝'||Number(x.rarity)!==4||
      x.locked||x.isLocked||x.equipped||x.isEquipped||x.favorite||x.isFavorite||
      ![false,true,0,1].includes(x.inStorage))continue;
   check(typeof x.id==='string'&&x.id.length>6&&!seen.has(x.id),'材料编号无效或重复');
   seen.add(x.id);out.push({id:x.id,name:x.name,stored:!!x.inStorage});
  }
  return out.sort((a,b)=>Number(a.stored)-Number(b.stored));
 }
 const halt=$('#jStop');
 let stopping=false;
 halt.onclick=()=>{stopping=true;halt.disabled=true;msg.textContent='正在停止，不再提交下一批…'};
 async function action(trade,all=false){
  if(working)return;
  working=true;form.disabled=true;
  const who=owner(),auth=token();
  let sent=false,done=0;stopping=false;
  try{
   check(who&&auth,'请先选择角色');
   const guard=()=>check(who===owner()&&auth===token(),'角色或登录状态变化，请重新读取');
   async function request(path,body){
    guard();
    const headers={CharacterId:who,Authorization:'Bearer '+auth.replace(/^Bearer\s+/i,''),'Content-Type':'application/json'};
    if(body)sent=true;
    const response=await fetch('/api/shop/recipes/'+path,{method:body?'POST':'GET',headers,
     body:JSON.stringify(body),signal:AbortSignal.timeout(15000),cache:'no-store',redirect:'error'});
    const result=await response.json();guard();
    check(response.ok&&result.success===true&&!result.temporary&&!result.data?.preview,result.message||'结果未确认');
    return result.data;
   }
   if(!trade){
    msg.textContent='正在读取材料…';
    rows=materials(await request('materials'));role=who;reset();
    msg.textContent='仅手动兑换。翻页或更改筛选会清空选择。';return;
   }
   if(all){
    check([...filters.values()].some(x=>x.checked),'请先勾选珠宝类型');
    msg.textContent='正在读取全部符合条件的珠宝…';
    rows=materials(await request('materials'));role=who;reset();
   }
   const chosen=all?filtered():visible().filter(x=>selected.has(x.id));
   if(!chosen.length){msg.textContent='当前范围没有可兑换的珠宝';return}
   check(role===who&&(all||(chosen.length<=size&&chosen.length===selected.size)),'请重新读取并选择珠宝');
   const batches=Math.ceil(chosen.length/size),summary=[];
   for(const name of types.keys()){
    const n=chosen.filter(x=>x.name===name).length;
    if(n)summary.push(name+' × '+n+' → '+n*10+' 枚');
   }
   if(!confirm([all?'跨页兑换全部勾选类型，不看单颗勾选。':'仅兑换本页勾选。',
     '共 '+batches+' 批，预计获得 '+chosen.length*10+' 枚裂片。','即将消耗 '+chosen.length+' 颗永恒珠宝，其中储藏箱 '+chosen.filter(x=>x.stored).length+' 颗。',
     ...summary,'不筛选种子，兑换后无法撤销。确认兑换？'].join('\n'))){msg.textContent='已取消';return}
   check(navigator.locks,'当前浏览器不支持跨页互斥');
   await navigator.locks.request('idlepoe.jewels.'+who,{ifAvailable:true},async lock=>{
    check(lock,'另一个页面正在兑换');
    msg.textContent='正在复核配方和已选材料…';
    const recipes=await request('trade');
    check(Array.isArray(recipes)&&recipes.filter(r=>r.id===recipeId&&r.equipment&&r.name==='永恒珠宝换军团裂片'&&/10/.test(r.materials)).length===1,'配方已变化');
    halt.hidden=batches===1;halt.disabled=false;
    const consumed=new Set();
    while(done<chosen.length&&!stopping){
     const batch=chosen.slice(done,done+size);
     const index=Math.floor(done/size)+1;
     msg.textContent='第 '+index+' / '+batches+' 批 · 已核实 '+done+' / '+chosen.length+' 颗';
     const latest=materials(await request('materials')),byId=new Map(latest.map(x=>[x.id,x]));
     if(stopping)break;
     check(batch.every(x=>byId.get(x.id)?.name===x.name&&byId.get(x.id).stored===x.stored),'已选材料或位置发生变化');
     const expected=new Map();
     for(const x of batch){
      const k=types.get(x.name);
      expected.set(k,(expected.get(k)||0)+10);
     }
     const data=await request('trade',{recipeId,equipmentIds:batch.map(x=>x.id),skillStoneIds:[],currencies:{}});
     for(const [k,n] of expected)check(Number(data?.currencies?.[k])===n,'裂片回报未确认');
     sent=false;done+=batch.length;
     for(const x of batch)consumed.add(x.id);
     rows=latest.filter(x=>!consumed.has(x.id));selected.clear();draw();list.scrollTop=0;
     if(done<chosen.length&&!stopping)await new Promise(resolve=>setTimeout(resolve,350));
    }
    msg.textContent=(done<chosen.length?'已停止 · ':'')+'已兑换 '+done+' 颗，获得 '+done*10+' 枚裂片。';
   });
  }catch(e){
   rows=[];role='';reset();msg.textContent='已核实 '+done+' 颗 · '+e.message+(sent?'。本批可能已消耗，请核对库存，未重试。':'。未提交本批。');
  }finally{halt.hidden=true;working=false;form.disabled=false}
 }
 $('#jLoad').onclick=()=>action(false);
 $('#jTrade').onclick=()=>action(true);
 $('#jBatch').onclick=()=>action(true,true);
 draw();
})();
async function mailRun(preview){
 if(mailing||!id||(!preview&&Date.now()<mailRetry))return;
 const who=id,auth=token(),version=mailState(who).version;
 const current=()=>mailState(who);
 const guard=()=>{
  check(owner()===who&&auth&&token()===auth&&current().version===version,'角色或任务已变化');
  if(!preview)check(!oldMail(who).on&&!oldMail(who).pending,'请先停止旧版邮寄并完成核对');
 };
 const update=patch=>{
  guard();mailSave(who,{...current(),...patch});
  if(patch.msg&&who===id)mailText(patch.msg);
 };
 const request=async(path,body)=>{
  guard();check(!body||!preview,'预览禁止发信');
  const headers={Authorization:'Bearer '+auth.replace(/^Bearer\s+/i,''),CharacterId:who};
  if(body)headers['Content-Type']='application/json';
  const res=await fetch('/api/'+path,{headers,method:body?'POST':'GET',body:body?JSON.stringify(body):undefined,
   redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
  const j=await res.json();guard();
  check(res.ok&&j.success!==false&&(!body||j.success===true),j.message||'未确认邮寄结果');
  return j.data??j;
 };
 async function snapshot(c){
  const records=new Map();
  let total;
  for(let page=1;page<=40;page++){
   const d=await request('atlas/backpack?page='+page+'&pageSize=100');
   total??=num(d.total);
   check(Number.isInteger(total)&&total>=0&&num(d.total)===total&&Array.isArray(d.maps),'背包数量变化，稍后重查');
   for(const m of d.maps){
    check(m?.id&&!records.has(m.id),'背包分页变化，稍后重查');
    records.set(m.id,m);
   }
   if(records.size===total)break;
   check(d.maps.length>0,'地图清单不完整');
  }
  check(records.size===total,'地图清单不完整');
  const s=sessionInfo(await request('atlas/session'),{target:400});
  const roll=state(who);
  const reserve=roll.on&&roll.c.queue&&roll.c.tier===c.tier?Math.max(0,roll.c.target-s.n):0;
  const pool=[...records.values()].filter(m=>regular(normalizeMap(m),c)&&allowed(m)&&!s.ids.has(m.id)).map(m=>m.id);
  const keep=Math.max(c.keep,reserve);
  const limit=total<c.high?0:Math.max(0,Math.min(500,pool.length-keep));
  return {records,pool,limit,summary:'背包 '+total+' · 可寄 '+pool.length+' · 预留 '+keep+' · 预计寄 '+limit};
 }
 try{
  mailing=true;render();
  check(navigator.locks,'浏览器不支持多页互斥');
  await navigator.locks.request('idlepoe.selfmail',{ifAvailable:true},async lock=>{
   if(!lock){mailRetry=Date.now()+15000;mailText('正在处理地图，稍后再试');return;}
   const c=preview||current();
   if(!preview&&(!c.on||Date.now()<c.next))return;
   const player=await request('character');
   check(String(player.id??player._id)===who&&player.name,'无法核实发件人');
   const next=Date.now()+c.min*60000;
   const a=await snapshot(c);
   if(preview)return mailText(player.name+' · '+a.summary+'（只读）');
   check(validRecipient(c.recipient,player.name),'收件人必须是其他角色');
   async function verify(p,b){
    const left=p.ids.filter(k=>b.records.has(k)).length;
    if(!left)return update({pending:null,next,msg:'寄往 '+p.recipient+' · '+p.ids.length+' 张已移出背包'});
    if(!p.scan)return update({pending:{...p,scan:Date.now()},next:Date.now()+30000,msg:'还有 '+left+' 张在背包，30 秒后复查'});
    update({on:false,next,pending:null,msg:'上次发送未确认，仍有 '+left+' 张在背包。已停，请核对后再启动'});
   }
   if(c.pending)return verify(c.pending,a);
   if(!a.limit)return update({next,msg:a.summary});
   const b=await snapshot(c),valid=new Set(b.pool);
   const ids=a.pool.filter(k=>valid.has(k)).slice(0,Math.min(a.limit,b.limit));
   if(!ids.length)return update({next,msg:'背包变化，本轮跳过'});
   const title='地图 T'+c.tier+' ×'+ids.length;
   const pending={ids,recipient:c.recipient};
   update({pending,next:Date.now()+30000,msg:'正在寄往 '+c.recipient});
   await request('mail/send',{receiverName:c.recipient,title,content:title,currencies:{},materials:{},
    equipmentIds:[],skillStoneIds:[],beastOrbIds:[],atlasMapIds:ids});
   await verify(pending,await snapshot(c));
  });
 }catch(e){
  if(current().version!==version||who!==owner())return;
  if(preview)mailText(e.message);
  else{
   const m=current(),stop=!navigator.locks||/旧版|收件人|角色/.test(e.message);
   const msg=e.message+(stop?' · 已停':m.pending?' · 只核对，不重复寄送':' · 稍后重查');
   mailSave(who,{...m,msg,on:!stop,next:Date.now()+(m.pending?30000:m.min*60000)});mailText(msg);
  }
 }finally{mailing=false;sync()}
}

function tick(){
 if(busy)return;
 sync();
 const s=state(id);
 if(id&&s.on&&Date.now()>=Math.max(s.due,retry))execute('timer');
 const mail=mailState(id);
 if(id&&mail.on&&Date.now()>=mail.next&&!busy)mailRun();
}
window.addEventListener('storage',e=>{if(e.key===mailKey(id)||e.key===key(id)||e.key==='character_id')tick()});
window.addEventListener('online',tick);
document.addEventListener('visibilitychange',tick);
window.addEventListener('pageshow',tick);
// Passive resource notifications supplement timers without wrapping game requests.
let wakeAt=0;
if(typeof PerformanceObserver==='function'){
 try{
  new PerformanceObserver(()=>{
   if(!busy&&!mailing&&id&&Date.now()>=wakeAt){
    wakeAt=Date.now()+20000;
    if(state(id).on||mailState(id).on)tick();
   }
  }).observe({entryTypes:['resource']});
 }catch{}
}
setInterval(tick,5000);
show(defaults);tick();
})();
