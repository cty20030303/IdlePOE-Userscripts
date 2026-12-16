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
test('无请求、模拟点击、复制或重建物品列表',()=>{
  const code=require('node:fs').readFileSync(__dirname+'/IdlePOE-workspaces.user.js','utf8');
  assert.doesNotMatch(code,/fetch\(|XMLHttpRequest|\.click\(|cloneNode|innerHTML|sessionStorage|\/api\//);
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
test('拒绝所有战斗区域均隐藏和重复编号',()=>{
  for(const hidden of [[0,1,2,3,4],[2,2],[5]]){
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
  for(const bad of [{width:400,parts:[]},{width:410,parts:[6]},{width:850,parts:[1]}]){
    next.spaces[0].companion=bad;
    assert.throws(()=>decode(JSON.stringify(next)));
  }
});
