const test=require('node:test'),assert=require('node:assert/strict');
const {initial,decode,columns,fit}=require('./IdlePOE-workspaces.user.js');
test('独立布局和恢复',()=>{
  const s=initial();s.index=1;s.enabled=true;s.spaces[1].windows[2]={x:1,y:2,w:500,h:320};
  assert.equal(s.spaces[0].windows[2],null);
  assert.deepEqual(decode(JSON.stringify(s)),s);
});
test('布局顺序与收起',()=>{
  const [a,b]=initial().spaces;assert.deepEqual(columns(a),[1,2]);
  a.reverse=true;assert.deepEqual(columns(a),[2,1]);
  a.windows[1]={};assert.deepEqual(columns(a),[2]);assert.deepEqual(columns(b),[2]);
});
test('缩屏后标题栏仍可见',()=>{
  assert.deepEqual(fit({x:3000,y:-50,w:920,h:510},800,490),{x:0,y:0,w:800,h:490});
});
test('拒绝损坏记录及异常尺寸',()=>{
  const d=initial();d.spaces[0].windows[0]={x:'invalid'};
  for(const raw of ['{','{}',JSON.stringify(d),JSON.stringify({...initial(),index:5})])assert.throws(()=>decode(raw));
});
test('仅允许原生标签导航，无请求、复制或重建物品列表',()=>{
  const code=require('node:fs').readFileSync(__dirname+'/IdlePOE-workspaces.user.js','utf8');
  assert.deepEqual(code.match(/\w+\.click\(/g),['tab.click(']);
  assert.match(code,/tab\.matches\('\[role=tab\]\[aria-controls\]'/);
  assert.doesNotMatch(code,/fetch\(|XMLHttpRequest|cloneNode|innerHTML|sessionStorage|\/api\//);
});
test('战斗区三套预设互相独立，保留旧首页格式',()=>{
  const battle=initial(true),home=initial();
  assert.deepEqual(battle.spaces.map(columns),[[1,2],[2],[2]]);
  assert.deepEqual(battle.spaces[1].hidden,[0,1,3,4]);
  assert.deepEqual(battle.spaces[2].hidden,[0,1,3]);
  battle.spaces[1].windows[2]={x:40,y:60,w:400,h:300};
  assert.equal(battle.spaces[0].windows[2],null);
  assert.deepEqual(decode(JSON.stringify(battle),5),battle);
  assert.deepEqual(decode(JSON.stringify(home)),home);
  assert.throws(()=>decode(JSON.stringify(home),5));
  assert.throws(()=>decode(JSON.stringify(battle)));
});
test('空画布可保存，拒绝越界与重复编号',()=>{
  for(const count of [3,5]){
    const d=initial(count===5),s=d.spaces[0];
    s.hidden=Array.from({length:count},(_,i)=>i);
    if(count===3){s.atlas={...require("./IdlePOE-workspaces.user.js").atlasPreset(),hidden:[0,1,2,3,4]};s.companion={width:400,parts:[]};}
    assert.deepEqual(decode(JSON.stringify(d),count),d);
  }
  for(const hidden of [[2,2],[5]]){
    const data=initial(true);data.spaces[0].hidden=hidden;
    assert.throws(()=>decode(JSON.stringify(data),5));
  }
});
test('侧栏选项按工作区保存，不保存自动启动许可',()=>{
  const state=initial();
  state.spaces[0].companion={parts:[2,3,4],width:420};
  const next=decode(JSON.stringify(state));
  assert.deepEqual(next.spaces[0].companion,{parts:[2,3,4],width:420});
  assert.equal(next.spaces[1].companion,undefined);
  for(const bad of [{width:410,parts:[6]},{width:850,parts:[1]}]){
    next.spaces[0].companion=bad;
    assert.throws(()=>decode(JSON.stringify(next)));
  }
});
const {resolveBattle,inheritedContext}=require('./IdlePOE-workspaces.user.js');
test('普通战斗路由支持首次加载、已解析组件和模块导出',async()=>{
  const component={setup(){}};
  for(const view of [component,async()=>component,async()=>({default:component})]){
    const router={resolve:path=>({path,matched:[{path,components:{default:view}}]})};
    assert.equal(await resolveBattle(router),component);
  }
});
test('不加载重定向、受限或未知路由',async()=>{
  let calls=0;
  for(const extra of [{path:'/missing'},{redirect:'/'},{meta:{requiresAdmin:true}},{meta:{requiresSponsor:true}}]){
    const router={resolve:path=>({path,matched:[{path,...extra,components:{default:()=>calls++}}]})};
    await assert.rejects(resolveBattle(router));
  }
  assert.equal(calls,0);
});
test('沿用页面注入，缺失角色或离开首页则拒绝挂载',()=>{
  const provides={character:{value:{}}};
  const root={_context:{provides:{}}};
  const current={path:'/',matched:[{instances:{default:{$:{provides}}}}]};
  const router={currentRoute:{value:current}};
  assert.equal(inheritedContext(root,router),provides);
  current.path='/battle';assert.throws(()=>inheritedContext(root,router));
  current.path='/';current.matched=[];assert.throws(()=>inheritedContext(root,router));
  root._container={_vnode:{component:{provides}}};
  assert.equal(inheritedContext(root,router),provides);
});
test('无额外网页、全局路由安装或自行建立的战斗连接',()=>{
  const code=require('node:fs').readFileSync(__dirname+'/IdlePOE-workspaces.user.js','utf8');
  assert.doesNotMatch(code,/iframe|window\.open\(|\.use\(router|new (WebSocket|EventSource)|router\.(push|replace)\(/);
});
test('异界布局兼容旧记录，复制后独立保存区域与窗口',()=>{
  const {atlasPreset}=require('./IdlePOE-workspaces.user.js');
  const data=initial();
  const a=data.spaces[0].atlas=atlasPreset();
  a.enabled=true;a.windows[4]={x:4,y:5,w:380,h:450};a.hidden=[0,2];
  const next=decode(JSON.stringify(data));
  assert.deepEqual(next.spaces[0].atlas,a);
  assert.equal(next.spaces[1].atlas,undefined);
  for(const bad of [{hidden:[1,1]},{windows:[]},{hidden:[5]},{enabled:1}]){
    next.spaces[0].atlas={...a,...bad};
    assert.throws(()=>decode(JSON.stringify(next)));
  }
});
