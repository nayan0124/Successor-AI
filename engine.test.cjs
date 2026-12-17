const test=require('node:test');
const assert=require('node:assert/strict');
const E=require('./engine.js');

for(const p of E.profiles){
  test(p.role+' | sample CSV round trip, holdout scores and counterexamples',()=>{
    const rows=E.sample(p);
    assert.deepEqual(E.csv(E.exportCSV(rows)),rows);
    const report=E.analyze(rows);
    assert.equal(report.length,3);
    assert.deepEqual(report.map(t=>t.base.hits),[6,7,6]);
    assert.deepEqual(report.map(t=>t.best.hits),[12,11,10]);
    for(const [i,t] of report.entries()){
      assert.equal(t.training.length,36);
      assert.equal(t.test.length,12);
      assert.equal(E.title(t.best.key),p.tasks[i][2]);
      assert.equal(t.best.rules.length,2);
      const [a,b]=E.compareCases(t.training,t.visible,t.best.key);
      for(const k of t.visible)assert.equal(a[k],b[k]);
      assert.notEqual(a.action,b.action);
      assert.notEqual(a[t.best.key],b[t.best.key]);
    }
  });
}
test('later labels cannot influence the selected feature or learned rules',()=>{
  const rows=E.sample(E.profiles[0]).slice(0,48);
  const original=E.analyze(rows)[0];
  rows.slice(36).forEach(r=>r.action='Review');
  const changed=E.analyze(rows)[0];
  assert.equal(changed.best.key,original.best.key);
  assert.deepEqual(changed.best.tree,original.best.tree);
  assert.equal(changed.best.hits,0);
});
test('a constant clue cannot create an improvement',()=>{
  const rows=Array.from({length:16},(_,i)=>({task:'Route',action:i%2?'A':'B',check_time:'same'}));
  const [t]=E.analyze(rows);
  assert.equal(t.best,null);
  assert.deepEqual(E.compareCases(t.training,[],'check_time'),[]);
});
test('visible field predicts well, no extra clue is needed',()=>{
  const rows=Array.from({length:24},(_,i)=>({task:'Pick',action:i%2?'A':'B',shown_route:i%2?'Left':'Right',check_time:i%2?'AM':'PM'}));
  const [t]=E.analyze(rows);
  assert.equal(t.best,null);
  assert.equal(t.base.hits,6);
  assert.equal(E.predict(t.base.tree,{shown_route:'Unseen'}),'B');
});
test('quoted fields, escaped quotes, BOM and blank lines',()=>{
  assert.deepEqual(E.csv('\ufefftask,action,check_route\r\n"Acme, Inc.","Ask ""Sam""",East\r\n\r\n'),[{task:'Acme, Inc.',action:'Ask "Sam"',check_route:'East'}]);
});
test('reject malformed input and unsafe column names',()=>{
  for(const bad of ['task,task,action\nA,B,C','task,__proto__,action\nA,B,C','task,action\n"a,c','task,action\nx,','task,action\na','task,action\n"a"b,c','task,action\nx,y,z','task,action\n'+('a'.repeat(81))+',b'])assert.throws(()=>E.csv(bad));
  assert.throws(()=>E.analyze([]));
  assert.throws(()=>E.analyze([{task:'One',action:'Yes',check_scan:'x'}]));
  assert.throws(()=>E.analyze(new Array(12).fill({task:'One',action:'Yes',check_scan:'x'})));
  assert.throws(()=>E.analyze(new Array(12).fill({task:'One',action:'Yes'})));
});
test('ignore ID-like candidates, allow input at maximum size',()=>{
  const rows=Array.from({length:5000},(_,i)=>({task:'Returns',action:i%2?'Verify':'Inspect',check_id:String(i),check_proof:i%2?'Yes':'No'}));
  const [t]=E.analyze(rows);
  assert.equal(t.candidates.length,1);
  assert.equal(t.best.key,'check_proof');
  assert.equal(t.best.hits,1250);
});
