// ==UserScript==
// @name         IdlePOE 通货分类标签
// @namespace    idlepoe.wil
// @version      1.4.0
// @description  首页通货按原生分组切换，军团裂片快捷兑换、印记记忆及永战之域连续开启
// @match        https://poe.faith.wang/*
// @grant        none
// @run-at       document-idle
// @noframes
// @license MIT
// @author cty200303gmail.com
// @updateURL https://openuserjs.org/meta/cty200303gmail.com/IdlePOE_%E9%80%9A%E8%B4%A7%E5%88%86%E7%B1%BB%E6%A0%87%E7%AD%BE.meta.js
// @downloadURL https://openuserjs.org/install/cty200303gmail.com/IdlePOE_%E9%80%9A%E8%B4%A7%E5%88%86%E7%B1%BB%E6%A0%87%E7%AD%BE.user.js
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
  if (document.getElementById('wil-currency-style')) return;
  const style = document.createElement('style');
  style.id = 'wil-currency-style';
  style.textContent = `
  #wil-currency {display:flex;flex-wrap:wrap;gap:5px;margin:10px 0;padding:0 0 10px;border-bottom:1px solid #99855e66}
  #wil-currency button {font:inherit;font-size:13px;line-height:20px;padding:4px 10px;color:inherit;background:transparent;border:1px solid #99855e77;border-radius:5px;cursor:pointer}
  #wil-currency button:hover {border-color:#d3ae69;background:#b8914522}
  #wil-currency button[aria-pressed=true] {background:#e1bf83;border-color:#e1bf83;color:#211b12;font-weight:600}
  .currency-columns.wil-single {display:block!important;columns:auto!important}
  .currency-columns.wil-single > .currency-section {width:100%!important;max-width:none!important;box-sizing:border-box}
  .currency-columns > .currency-section.wil-off {display:none!important}
  .wil-single > .currency-section > .currency:not(.currency--named) > [data-wil-name]::after {
    content:attr(data-wil-name);display:block;font-size:12px;line-height:16px;opacity:.84;overflow-wrap:anywhere;text-align:center}
  .wil-single > .currency-section > .currency:not(.currency--named):has(> [data-wil-name]) {
    display:grid!important;grid-template-columns:repeat(auto-fill,minmax(min(108px,100%),1fr))!important;gap:8px!important}
  .wil-single > .currency-section > .currency > [data-wil-name] {
    display:flex!important;flex-direction:column;align-items:center;justify-content:center;width:auto!important;height:auto!important;min-height:58px;gap:4px;padding:5px;white-space:normal;background:#99855e10;border-radius:5px}
  `;
  document.head.append(style);
  const key = 'wil.currency.tab.v1';
  let selected = '普通通货';
  try { selected = localStorage.getItem(key) || selected; } catch {}
  const bar = document.createElement('nav');
  bar.id = 'wil-currency';
  bar.setAttribute('aria-label','通货分类');
  let signature, list;
  function render() {
    const current = document.querySelector('[role="tabpanel"] > .currency-columns');
    if (!current) { bar.remove(); list = null; return; }
    list = current;
    mountDomain(list.querySelector('.legion-domain'));
    const groups = [...list.querySelectorAll(':scope > .currency-section')];
    const titles = groups.map(g => {
      const title = g.querySelector(':scope > .section-title');
      return (title?.firstElementChild?.matches('span') ? title.firstElementChild : title)?.textContent.trim();
    });
    if (!titles.length || titles.some(x => !x)) {
      list.classList.remove('wil-single');
      groups.forEach(g => g.classList.remove('wil-off'));
      bar.remove();
      return;
    }
    const names = ['全部', ...new Set(titles)];
    if (signature !== JSON.stringify(names)) {
      signature = JSON.stringify(names);
      bar.replaceChildren(...names.map(name => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = name;
        btn.onclick = () => {
          selected = name;
          try { localStorage.setItem(key,name); } catch {}
          render();
        };
        return btn;
      }));
    }
    if (bar.nextElementSibling !== list) list.before(bar);
    const active = names.includes(selected) ? selected : '全部';
    for (const btn of bar.children) btn.setAttribute('aria-pressed',String(btn.textContent === active));
    list.classList.toggle('wil-single',active !== '全部');
    groups.forEach((group,i) => {
      group.classList.toggle('wil-off',active !== '全部' && titles[i] !== active);
      if (titles[i] !== active) return;
      for (const item of group.querySelectorAll(':scope > .currency:not(.currency--named) > div[tabindex]')) {
        const name = item.querySelector(':scope > .currency-with-icon > img[alt]')?.alt;
        if (name && /^[\d,.\s]+$/.test(item.textContent)) item.dataset.wilName = name;
        else delete item.dataset.wilName;
      }
    });
  }
  style.textContent += `
    .wil-single .currency > .legion-domain {grid-column:1/-1;width:100%!important;box-sizing:border-box}
    .wil-batch {display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:8px 0;font-size:13px}
    .wil-batch input {width:78px;color:inherit;background:transparent;border:1px solid #99855e99;border-radius:4px;padding:4px}
    .wil-batch button {cursor:pointer;background:#e1bf83;color:#211b12;border:0;border-radius:4px;padding:5px 10px}
    .wil-batch small {flex-basis:100%;font-size:12px}
    .wil-batch input[type=checkbox]{width:auto;accent-color:#c59954}
    .wil-batch label{display:inline-flex;gap:5px;align-items:center;cursor:pointer}
    .legion-domain.wil-custom{display:block!important;width:100%!important;max-width:none!important;min-width:0;grid-column:1/-1;flex:1 0 100%;box-sizing:border-box}
    .legion-domain.wil-custom .wil-batch{width:100%;max-width:580px;min-width:0;box-sizing:border-box}
    .wil-batch .choices{display:grid;grid-template-columns:minmax(0,1fr);gap:3px;width:100%;min-width:0;container-type:inline-size}
    .wil-batch .wil-row{display:grid;grid-template-columns:1fr auto;gap:6px 14px;align-items:center;padding:6px 0;border-bottom:1px solid #99855e33}
    .wil-row .wil-identity{display:flex;align-items:center;gap:7px;white-space:nowrap;width:auto!important;min-width:max-content;line-height:22px}
    .wil-identity input[type=checkbox]{flex:none;width:15px;height:15px;padding:0;margin:0}
    .wil-identity img{flex:none;width:24px;height:24px;object-fit:contain}
    .wil-identity .wil-held{font-variant-numeric:tabular-nums;font-weight:600;margin-left:auto;padding-left:3px}
    .wil-row .wil-actions{display:flex;gap:5px;justify-content:flex-end}
    @container (max-width:440px){
      .wil-batch .wil-row{grid-template-columns:minmax(0,1fr)}
      .wil-row .wil-actions{justify-content:flex-start;flex-wrap:wrap;padding-left:22px}
    }
    @container (max-width:240px){
      .wil-row .wil-identity{min-width:0;flex-wrap:wrap;gap:4px}
      .wil-identity .wil-held{margin-left:0}
      .wil-row .wil-actions{padding-left:0}
    }
    .wil-batch .wil-exchange{background:transparent;color:inherit;border:1px solid #99855e88;padding:4px 8px;white-space:nowrap}
    .wil-batch .wil-exchange:hover{background:#b8914533}
    .wil-batch .wil-exchange:disabled{opacity:.5;cursor:wait}
    .wil-batch .wil-result{width:100%;font-size:12px}
    .legion-domain.wil-custom > :is(.ant-checkbox-group,button,.legion-domain-title){display:none!important}
  `;
  const memory='wil.legion.emblems.v1';
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  let batch=null;
  // Locate the game's own command and its array setter, including production Vue builds.
  function command(root) {
    const group=root.querySelector(':scope > .ant-checkbox-group');
    const button=root.querySelector(':scope > button');
    if(!group || !button || button.textContent.replace(/\s/g,'')!=='开启') return;
    const stack=[], seen=new Set();
    for(let e=root;e;e=e.parentElement) if(e._vnode) stack.unshift(e._vnode);
    let set,send,value;
    while(stack.length) {
      const v=stack.pop();
      if(!v || typeof v!=='object' || seen.has(v)) continue;
      seen.add(v);
      const p=v.props;
      if(v.el===group && typeof p?.['onUpdate:value']==='function') {set=p['onUpdate:value'];value=p.value;}
      if(v.el===button && v.component && typeof p?.onClick==='function') send=p.onClick;
      if(set && send) return {set,send,value};
      if(v.component) stack.push(v.component.subTree);
      else if(Array.isArray(v.children)) for(const child of v.children) stack.push(child);
      if(v.suspense) stack.push(v.suspense.activeBranch);
    }
  }
  // Learn only the matching same-origin JSON command. Never save headers or credentials.
  function learn(ids) {
    const xhr=XMLHttpRequest.prototype, oldOpen=xhr.open, oldSend=xhr.send, oldFetch=window.fetch;
    const urls=new WeakMap();
    let template;
    function inspect(method,url,body) {
      try {
        if(template || String(method).toUpperCase()!=='POST' || typeof body!=='string') return;
        const u=new URL(url,location.href);
        if(u.origin!==location.origin || !u.pathname.startsWith('/api/') || u.search || !/legion|timeless|emblem/i.test(u.pathname)) return;
        const data=JSON.parse(body);
        const values=Array.isArray(data)?data:Object.keys(data).length===1?Object.values(data)[0]:null;
        if(Array.isArray(values) && values.length===ids.length && ids.every(id=>values.map(String).includes(id))) template={path:u.pathname,body};
      } catch {}
    }
    function open(method,url,...args){urls.set(this,[method,url]);return oldOpen.call(this,method,url,...args)}
    function send(body){const pair=urls.get(this);if(pair)inspect(...pair,body);return oldSend.call(this,body)}
    function request(url,opts){inspect(opts?.method,url?.url||url,opts?.body);return oldFetch.apply(this,arguments)}
    xhr.open=open;xhr.send=send;window.fetch=request;
    return ()=>{
      if(xhr.open===open) xhr.open=oldOpen;
      if(xhr.send===send) xhr.send=oldSend;
      if(window.fetch===request) window.fetch=oldFetch;
      return template;
    };
  }
  async function post(template) {
    const token=localStorage.token||sessionStorage.token;
    if(!token) throw Error('请重新登录');
    const headers={'Content-Type':'application/json',Authorization:'Bearer '+token.replace(/^Bearer\s+/i,'')};
    if(localStorage.character_id) headers.CharacterId=localStorage.character_id;
    const res=await fetch(template.path,{method:'POST',headers,body:template.body,redirect:'error',signal:AbortSignal.timeout(15000)});
    if([401,403,404,429].includes(res.status)||res.status>=500) throw Error('请求暂停 HTTP '+res.status);
    const data=await res.json();
    return !res.ok || data.success===false ? data.message||'服务端拒绝' : '';
  }
  const emblems={
    280:['永恒帝国印记',275],281:['永恒卡鲁印记',276],282:['永恒马拉克斯印记',277],
    283:['永恒圣堂印记',278],284:['永恒瓦尔印记',279]
  };
  let trading=false;
  async function exchange(ui,id,quantity){
    if(trading || !Object.hasOwn(emblems,id) || ![1,5,10].includes(quantity))return;
    const [name,fragment]=emblems[id], info=ui.querySelector('.wil-result');
    const token=localStorage.token||sessionStorage.token, character=localStorage.character_id;
    if(!token || !character){info.textContent='请先登录并选择角色';return}
    const headers={Authorization:'Bearer '+token.replace(/^Bearer\s+/i,''),CharacterId:character};
    const options=()=>({headers,redirect:'error',cache:'no-store',signal:AbortSignal.timeout(15000)});
    const buttons=ui.querySelectorAll('.wil-exchange');
    trading=true;
    buttons.forEach(b=>b.disabled=true);
    let sent=false;
    try{
      info.textContent='正在核对'+name+'配方…';
      const catalog=await fetch('/api/shop',options());
      const shop=await catalog.json();
      if(!catalog.ok || !shop?.success || !Array.isArray(shop.data))throw Error(shop?.message||'无法读取商店配方');
      const matches=shop.data.filter(x=>Number(x.type)===2 && String(x.itemId)===id);
      const price=matches[0]?.price;
      if(matches.length!==1 || !price || Object.keys(price).length!==1 || Number(price[fragment])!==100)
        throw Error('商店配方与预期不符，未兑换');
      if(!ui.isConnected || character!==localStorage.character_id || token!==(localStorage.token||sessionStorage.token))
        throw Error('页面或角色已变化，未兑换');
      info.textContent='正在兑换'+name+' × '+quantity;
      sent=true;
      const response=await fetch('/api/shop/buy',{...options(),method:'POST',
        headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({itemId:id,quantity})});
      const result=await response.json();
      if(!response.ok || result?.success!==true || result.temporary){
        info.textContent=name+' · '+(result?.message||'未确认兑换结果，请核对库存');
        return;
      }
      info.textContent='已兑换'+name+' × '+quantity+'，消耗 '+quantity*100+' 裂片';
      if(character===localStorage.character_id){
        try{window.PubSub?.publish?.('currencyChanged')}catch{}
      }
    }catch(e){
      info.textContent=sent?'兑换结果未知，请刷新核对后再操作':'未提交 · '+e.message;
    }finally{
      trading=false;
      buttons.forEach(b=>b.disabled=false);
    }
  }
  function syncEmblems(root,ui){
    for(const row of ui.querySelectorAll('.wil-row')){
      const id=row.querySelector('input').value;
      const native=root.querySelector(':scope > .ant-checkbox-group input[value="'+id+'"]')?.closest('label');
      const name=row.querySelector('.wil-name').textContent;
      const tile=[...root.closest('.currency-section').querySelectorAll('img.currency-icon')].find(img=>img.alt===name);
      const src=native?.querySelector('.item-icon-img')?.getAttribute('src')||tile?.getAttribute('src');
      const icon=row.querySelector('img');
      if(src && icon.getAttribute('src')!==src)icon.src=src;
      icon.hidden=!src;
      const raw=native?.querySelector('.legion-domain-count')?.textContent || tile?.parentElement?.querySelector('.text-white')?.textContent;
      const value='× '+(raw?.replace(/^[×xX\s]+/,'').trim()||'—');
      const held=row.querySelector('.wil-held');
      if(held.textContent!==value)held.textContent=value;
    }
  }
  function mountDomain(root){
    if(!root) return;
    const existing=root.querySelector('.wil-batch');
    if(existing){syncEmblems(root,existing);return}
    const inputs=[...root.querySelectorAll(':scope > .ant-checkbox-group input[type=checkbox]')];
    if(inputs.length!==5) return;
    const ui=document.createElement('div');
    ui.className='wil-batch';
    ui.innerHTML='<strong>永战之域 · 选 3～5 枚印记</strong><div class="choices"></div><label>开启数量 <input type="number" value="1" min="1" step="1"></label><button type="button">连续开启</button><button type="button">清空</button><small role="status">按次数尝试，不检查库存</small>';
    const [start,clear]=ui.querySelectorAll('button'),status=ui.querySelector('small'),count=ui.querySelector('input');
    let saved=[];
    try{const v=JSON.parse(localStorage.getItem(memory));if(Array.isArray(v))saved=v.map(String)}catch{}
    const boxes=inputs.map(input=>{
      const label=document.createElement('label'),box=document.createElement('input');
      box.type='checkbox';box.value=input.value;box.checked=saved.includes(box.value);
      label.className='wil-identity';
      const icon=document.createElement('img'),name=document.createElement('span'),held=document.createElement('span');
      icon.alt='';
      name.className='wil-name';
      name.textContent=input.closest('label').querySelector('.item-name-text')?.textContent.trim()||input.value;
      held.className='wil-held';
      held.title='持有数量';
      label.append(box,icon,name,held);
      const actions=document.createElement('div');
      actions.className='wil-actions';
      const row=document.createElement('div');
      row.className='wil-row';
      row.append(label,actions);
      ui.querySelector('.choices').append(row);
      const id=input.value;
      if(Object.hasOwn(emblems,id) && label.textContent.trim()===emblems[id][0]){
        for(const quantity of [1,5,10]){
          const btn=document.createElement('button');
          btn.type='button';
          btn.className='wil-exchange';
          btn.textContent='兑 '+quantity;
          btn.title='消耗 '+quantity*100+' 个同势力裂片，兑换 '+quantity+' 个'+emblems[id][0];
          btn.setAttribute('aria-label',btn.title);
          btn.onclick=()=>exchange(ui,id,quantity);
          actions.append(btn);
        }
      }
      return box;
    });
    const info=document.createElement('div');
    info.className='wil-result';
    info.setAttribute('role','status');
    info.textContent='每枚消耗 100 个同势力裂片 · 点击直接兑换';
    ui.querySelector('.choices').after(info);
    const chosen=()=>boxes.filter(b=>b.checked).map(b=>b.value);
    function save(){try{localStorage.setItem(memory,JSON.stringify(chosen()))}catch{}}
    ui.querySelector('.choices').onchange=save;
    clear.onclick=()=>{for(const b of boxes)b.checked=false;save()};
    root.prepend(ui);
    syncEmblems(root,ui);
    root.classList.add('wil-custom');
    start.onclick=async()=>{
      if(batch){batch.stop=true;start.textContent='正在停止';return}
      const ids=chosen(),total=count.valueAsNumber;
      if(ids.length<3 || ids.length>5){status.textContent='请选择 3～5 枚印记';return}
      if(!Number.isSafeInteger(total)||total<1){status.textContent='请输入正整数';return}
      const job=batch={stop:false},character=localStorage.character_id;
      const controls=[...boxes,count,clear];
      controls.forEach(x=>x.disabled=true);
      start.textContent='停止';
      let tried=0,template,last='';
      const progress=msg=>status.textContent='尝试 '+tried+' / '+total+' · '+msg+(last?' · '+last:'');
      try{
        while(tried<total && !job.stop){
          if(!root.isConnected || character!==localStorage.character_id)throw Error('页面或角色已切换');
          if(template){
            tried++;
            progress('直接发送');
            const refusal=await post(template);
            if(refusal)last=String(refusal).slice(0,90);
          }else{
            const api=command(root);
            if(!api)throw Error('未找到游戏开启方法，未发送');
            api.set(ids.map(Number));
            await wait(0);
            if(job.stop)break;
            const current=command(root);
            if(!current || character!==localStorage.character_id)throw Error('游戏状态变化');
            if(Array.isArray(current.value) && (current.value.length!==ids.length || !ids.every(id=>current.value.map(String).includes(id)))) throw Error('组合未完整传入，未发送');
            const release=learn(ids);
            try{
              tried++;
              progress('调用开启方法');
              const result=current.send();
              if(!result?.then)await wait(900);
              else await result;
            }catch(e){
              const code=e?.response?.status;
              if(code && ![400,409,422].includes(code))throw e;
              last=String(e?.message||'开启被拒绝').slice(0,90);
            }finally{template=release()}
          }
          if(tried<total && !job.stop)await wait(450);
        }
        progress(job.stop?'已停止':'尝试结束，请刷新查看库存');
      }catch(e){progress(e.message||'发送异常')}
      finally{batch=null;controls.forEach(x=>x.disabled=false);start.textContent='连续开启'}
    };
  }
  let timer;
  new MutationObserver(records => {
    if (timer || (list?.isConnected && bar.isConnected && !records.some(r => list.contains(r.target)))) return;
    timer = setTimeout(() => { timer = null; render(); },100);
  }).observe(document.body,{childList:true,subtree:true,characterData:true});
  render();
})();
