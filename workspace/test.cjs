const test=require('node:test'), assert=require('node:assert/strict');
const {initial,decode,insert,remove,group,panel,pathFor}=require('./IdlePOE-workspaces.user.js');
test('双工作区保存与恢复',()=>{
  const data=initial();data.current=1;data.spaces[1].locked=true;
  assert.deepEqual(decode(JSON.stringify(data)),data);
});
test('复制后筛选与页码独立',()=>{
  const a=initial().spaces[0],b=structuredClone(a);
  Object.assign(b.root.tabs[0],{page:5,query:'T16'});
  assert.deepEqual(a.root.tabs[0],panel(3));
});
test('合并、嵌套分割与移除',()=>{
  const a=group(panel(0)),b=group(panel(1)),c=group(panel(2));
  let root=insert(a,a,b,'right');
  root=insert(root,b,c,'top');
  assert.equal(root.b.a,c);
  root=remove(root,c);assert.equal(root.b,b);
  insert(a,a,c,'center');assert.equal(a.tabs[a.active].type,2);
  assert.equal(remove(root,b),a);assert.equal(remove(a,a),null);
});
test('拒绝异常布局与未知版本',()=>{
  const data=initial();data.spaces[0].root.active=10;
  for(const v of ['{','{}',JSON.stringify(data),JSON.stringify({...initial(),version:2})])
    assert.throws(()=>decode(v));
});
test('只读分页路径',()=>{
  assert.deepEqual([0,1,2,3].map(type=>pathFor({type,page:3})),[
    'character/backpack/3?pageSize=30','character/backpack/3?storage=true&pageSize=30',
    'character/skillstones/3','atlas/backpack?page=3&pageSize=20']);
});
