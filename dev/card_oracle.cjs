"use strict";
// Brute-force small tracks in raw time. Build the candidate set independently
// of the event sweep, then enumerate every subset in chronological order.
const assert=require("node:assert/strict");
const {weave}=require("../lib/timing.cjs");
const cards=require("../lib/cards.cjs");
let seed=0x731be5a;
function random(n){
  seed=(1664525*seed+1013904223)>>>0;
  return Math.floor(n*seed/4294967296);
}
function make(n){
  const cues=[];
  for(let i=1;i<=n;i++){
    const start=random(12);
    cues.push({num:i,start,end:start+1+random(6),body:"x"});
  }
  return cues;
}
const byTime=(a,b)=>a.start-b.start||a.num-b.num;
function enumerate(a,b,max,gap){
  a=a.slice().sort(byTime);b=b.slice().sort(byTime);
  const universe=[],all=[];
  function valid(piece){
    for(let k=1;k<piece.length;k++){
      if(piece[k].start-Math.max(...piece.slice(0,k).map(c=>c.end))>gap)return false;
    }
    return true;
  }
  for(let x=0;x<a.length;x++)for(let y=0;y<b.length;y++){
    for(let p=1;p<=max&&x+p<=a.length;p++)for(let q=1;q<=max&&y+q<=b.length;q++){
      if(p>1&&q>1)continue;
      const left=a.slice(x,x+p),right=b.slice(y,y+q);
      if(!valid(left)||!valid(right))continue;
      const spans=left.flatMap(i=>right.map(j=>Math.min(i.end,j.end)-Math.max(i.start,j.start)));
      if(Math.min(...spans)<=0)continue;
      const L=left.map(c=>"A"+c.num),R=right.map(c=>"B"+c.num);
      universe.push({id:L.join("+")+"/"+R.join("+"),keys:L.concat(R),
        x,y,xe:x+p,ye:y+q,score:spans.reduce((x,y)=>x+y,0)});
    }
  }
  const options=new Map(universe.map(g=>[g.id,g]));
  function walk(path,x,y,score){
    const groups=new Set(path.map(c=>c.id)),paired=new Set(path.flatMap(c=>c.keys));
    all.push({groups,paired,score});
    for(const g of universe)if(g.x>=x&&g.y>=y)walk(path.concat(g),g.xe,g.ye,score+g.score);
  }
  walk([],0,0,0);
  all.sort((p,q)=>q.score-p.score);
  return {options,all};
}
const totals={trials:0,plans:0,checked:0,locked:0,tied:0,groups:0,choices:0};
function verify(source,oracle,keep){
  const model=cards.solve(source,keep);
  const allowed=oracle.all.filter(p=>keep.every(id=>id.includes("/")?p.groups.has(id):!p.paired.has(id)));
  assert.ok(allowed.length);
  const best=allowed.filter(p=>p.score===allowed[0].score);
  assert.equal(model.score,best[0].score);
  assert.equal(model.ways,BigInt(best.length));
  assert.equal(model.margin,allowed.length<2?null:allowed[0].score-allowed[1].score);
  const chosen=new Set(model.plan.map(e=>e.g.id));
  assert.ok(best.some(p=>p.groups.size===chosen.size&&[...p.groups].every(id=>chosen.has(id))));
  const possible=new Set(allowed.flatMap(p=>[...p.groups]));
  assert.deepEqual(new Set(model.groups.keys()),possible);
  for(const id of possible){
    const entry=model.groups.get(id);
    assert.equal(entry.g.ms,oracle.options.get(id).score);
    assert.equal(entry.loss,model.score-allowed.find(p=>p.groups.has(id)).score);
    assert.equal(entry.uses,BigInt(best.filter(p=>p.groups.has(id)).length));
    totals.groups++;
  }
  const fixed=Array.from(best[0].groups).filter(id=>best.every(p=>p.groups.has(id)));
  assert.deepEqual(new Set(model.stable.map(e=>e.g.id)),new Set(fixed));
  for(const [id,c] of model.byCue){
    const drops=best.filter(p=>!p.paired.has(id));
    assert.equal(c.unmatched,BigInt(drops.length));
    const unanimous=fixed.some(g=>oracle.options.get(g).keys.includes(id));
    assert.equal(c.state,unanimous?"fixed":drops.length===best.length?"single":"choice");
    const candidates=cards.choices(model,id);
    assert.equal(candidates.reduce((s,o)=>s+o.uses,0n),model.ways);
    const single=candidates.find(o=>o.id===id);
    const skip=allowed.find(p=>!p.paired.has(id));
    assert.equal(single?.loss,skip?model.score-skip.score:undefined);
    totals.choices+=candidates.length;
  }
  totals.checked++;
  if(keep.length)totals.locked++;
  if(best.length>1)totals.tied++;
}
const trials=Number(process.argv[2]||700);
if(!Number.isInteger(trials)||trials<1||trials>50000)throw RangeError("choose 1–50000 trials");
for(let round=0;round<trials;round++){
  const a=make(1+random(5)),b=make(1+random(5)),max=1+random(3),gap=random(4);
  const source=cards.prepare(weave(a,b),{max,gap});
  const oracle=enumerate(a,b,max,gap);
  totals.trials++;totals.plans+=oracle.all.length;
  verify(source,oracle,[]);
  const path=oracle.all[random(oracle.all.length)];
  const decisions=[...path.groups,...[...source.byKey.keys()].filter(id=>!path.paired.has(id))];
  const keep=decisions.filter(()=>random(2));
  verify(source,oracle,keep.length?keep:[decisions[0]]);
}
console.log(JSON.stringify(totals));
