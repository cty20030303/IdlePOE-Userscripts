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
