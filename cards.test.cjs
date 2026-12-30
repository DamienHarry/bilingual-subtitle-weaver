"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),os=require("node:os");
const {spawnSync}=require("node:child_process");
const T=require("./lib/timing.cjs");
const M=require("./lib/phrase-matching.cjs");
const C=require("./lib/cards.cjs");
const cue=(num,start,end,body="line "+num)=>({num,start,end,body});
const tracks=(a,b,adjust)=>T.weave(a,b,adjust);
const result=(text,adjust={})=>tracks(...text.map(file=>T.readTrack(file).cues),adjust);
const bike=(delta=0,opts={})=>C.analyze(result(C.example(delta)),opts);
const ids=plan=>plan.map(e=>e.g.id);
const keys=list=>list.map(c=>c.key);
const signature=(model,cue)=>C.choices(model,cue).map(c=>[c.id,c.loss,c.uses]);
const fail=(fn,name)=>assert.throws(fn,{message:name});

test("every instant is bilingual yet there are two maximum-overlap groupings",()=>{
  const playback=result(C.example());
  assert.equal(playback.stats.showMs,5000);
  assert.equal(playback.stats.pairedMs,5000);
  assert.equal(playback.segments.length,4);
  const r=C.analyze(playback);
  assert.deepEqual([r.score,r.margin,r.ways],[4500,0,2n]);
  assert.equal(r.stable.length,0);
  assert.deepEqual(keys(r.ambiguous),["A1","A2","A3","B1","B2"]);
  assert.deepEqual(signature(r,"A2"),[
    ["A1+A2/B1",0,1n],["A2+A3/B2",0,1n],["A2",500,0n],
    ["A2/B1",2000,0n],["A2/B2",2000,0n],["A2/B1+B2",3500,0n]
  ]);
  assert.throws(()=>C.anki(r),/cardChoice/);
  fail(()=>C.anki(r,{stableOnly:true}),"cardEmpty");
  assert.equal(C.review(r).alternatives.length,4);
});
test("moving one boundary by a millisecond flips the leader with the same shared clock",()=>{
  const left=bike(-1),right=bike(1);
  for(const r of [left,right]){
    assert.deepEqual([r.input.clock,r.score,r.ways,r.margin],[5000,4501,1n,2]);
    assert.equal(r.stable.length,2);
    assert.equal(signature(r,"A2")[1][1],2);
  }
  assert.deepEqual(ids(left.plan),["A1/B1","A2+A3/B2"]);
  assert.deepEqual(ids(right.plan),["A1+A2/B1","A3/B2"]);
  const pinned=C.solve(right.input,["A2+A3/B2"]);
  assert.equal(pinned.score,4499);
  assert.deepEqual(ids(pinned.plan),ids(left.plan));
  assert.deepEqual(signature(pinned,"A2"),[["A2+A3/B2",0,1n]]);
  assert.equal(C.solve(right.input).score,4501);
  fail(()=>C.example(501),"cardOption");
});
test("pin a full group or keep an individual cue as a single, never both",()=>{
  const src=bike().input;
  const lock=C.solve(src,["A2+A3/B2"]);
  assert.equal(lock.ways,1n);
  assert.deepEqual(ids(lock.stable),["A1/B1","A2+A3/B2"]);
  assert.match(C.anki(lock),/Sure\.<br>Bring it back by six\./);
  const hold=C.solve(src,["A2"]);
  assert.deepEqual(ids(hold.plan),["A1/B1","A3/B2"]);
  assert.equal(hold.score,4000);
  assert.deepEqual(keys(hold.singles),["A2"]);
  assert.deepEqual(signature(hold,"A2"),[["A2",0,1n]]);
  for(const pins of [["A2","A2"],["A2","A2/B1"],["A1/B1","A2/B1"],["A1/B2"],["B0"],["A2/B1","A2/B2"]])
    fail(()=>C.solve(src,pins),"cardPin");
  fail(()=>C.choices(lock,"A0"),"cardPin");
  const fixed=C.solve(src,["A3/B2","A1/B1","A2"]);
  assert.equal(fixed.margin,null);
  assert.deepEqual(ids(fixed.plan),["A1/B1","A3/B2"]);
});
test("the exact playback export can repeat a translation while its learning card includes it once",()=>{
  const v=result(T.samples,{offset:-450,tolerance:80});
  const r=C.analyze(v),anki=C.anki(r);
  assert.deepEqual(ids(r.plan),["A1/B1","A2/B2","A3+A4/B3","A6/B4"]);
  assert.deepEqual(C.review(r).alwaysUnpaired,["A5"]);
  assert.equal(r.score,v.stats.pairedMs);
  assert.equal((T.exportTrack(v.segments,"srt").match(/苍鹭/g)||[]).length,2);
  assert.equal((anki.match(/苍鹭/g)||[]).length,1);
  assert.equal((anki.match(/<small>/g)||[]).length,8);
  assert.ok(!anki.includes("Wind in the reeds"));
  assert.match(anki,/A3 \+ A4 · 00:00:08.500/);
});
test("Anki separates repeated dialogue, preserves labels, and supports either direction",()=>{
  const r=C.analyze(result(C.repeated()));
  assert.deepEqual(ids(r.plan),["A1/B1+B2","A2/B3","A4/B4"]);
  const rows=C.anki(r,{label:"Lesson 5"}).trimEnd().split("\n");
  assert.deepEqual(rows.slice(0,3),["#separator:Tab","#html:true","#columns:Front\tBack"]);
  assert.equal(rows.length,6);
  const fields=rows.slice(3).map(s=>s.split("\t"));
  assert.ok(fields.every(r=>r.length===2));
  assert.match(fields[1][0],/Thanks!.*Lesson 5 · A2/);
  assert.match(fields[2][0],/Thanks!.*Lesson 5 · A4/);
  assert.notEqual(fields[1][0],fields[2][0]);
  assert.match(fields[0][1],/车铃<br>我修好了/);
  assert.deepEqual(C.anki(r,{label:"Lesson 5",flip:true}).trimEnd().split("\n").slice(3),
    fields.map(([left,right])=>right+"\t"+left));
  fail(()=>C.anki(r,{label:"x\ty"}),"cardOption");
  fail(()=>C.anki(r,{label:"x".repeat(81)}),"cardOption");
});
test("only generated markup and headers can control Anki fields",()=>{
  const body='=HYPERLINK("PRIVATE")\t#separator:Comma\n<img src=x> [sound:a] {{c1::zero}} & \\\\(';
  const r=C.analyze(tracks([cue(1,0,2,body)],[cue(1,0,2,"你好\n<script>x</script>")]));
  const raw=C.anki(r,{label:"[test] & more"}),rows=raw.trimEnd().split("\n");
  assert.equal(rows.length,4);
  assert.equal(rows[3].split("\t").length,2);
  assert.ok(rows[3].startsWith("<span>="));
  assert.doesNotMatch(rows[3],/<script|<img|\[sound|{{c1|\\\(/);
  assert.ok(rows[3].includes("&#9;"));
  assert.ok(rows[3].includes("&#91;test&#93;"));
  assert.doesNotMatch(C.json(r),/PRIVATE|separator|你好|sound|script|label/);
});
test("support counts distinguish guaranteed cards, possible cards and always-single cues",()=>{
  const [a,b]=C.example().map(t=>T.readTrack(t).cues);
  const r=C.analyze(tracks([...a,cue(4,8000,9000,"extra"),cue(5,10000,11000,"lone")],
    [...b,cue(3,8000,9000,"额外")]));
  assert.equal(r.ways,2n);
  assert.deepEqual(ids(r.stable),["A4/B3"]);
  assert.equal(r.byCue.get("A5").state,"single");
  assert.deepEqual(signature(r,"A5"),[["A5",0,2n]]);
  assert.equal(r.byCue.get("A2").state,"choice");
  assert.equal(r.byCue.get("B3").state,"fixed");
  assert.equal(C.review(r).stable,1);
  assert.doesNotMatch(C.anki(r,{stableOnly:true}),/Sure|lone|bike/);
  assert.match(C.anki(r,{stableOnly:true}),/extra/);
});
test("there is one empty plan regardless of how many unused lines are interleaved",()=>{
  const r=C.analyze(tracks([cue(1,0,1),cue(2,9,10)],[cue(1,1,5),cue(2,5,9)]));
  assert.equal(r.ways,1n);assert.equal(r.margin,null);
  assert.equal(r.score,0);assert.equal(r.plan.length,0);
  assert.deepEqual(C.review(r).alwaysUnpaired,["A1","A2","B1","B2"]);
  fail(()=>C.anki(r),"cardEmpty");
});
test("a long pause inside a group is optional and can only be bridged by an active partner",()=>{
  const v=tracks([cue(1,0,1000),cue(2,1751,2751)],[cue(1,0,2751)]);
  const defaults=C.analyze(v);
  assert.equal(defaults.ways,2n);assert.equal(defaults.score,1000);
  assert.deepEqual(signature(defaults,"A1"),[["A1/B1",0,1n],["A1",0,1n]]);
  assert.equal(C.review(defaults).alwaysUnpaired.length,0);
  assert.equal(C.review(defaults).unpairedInExample.length,1);
  const wide=C.analyze(v,{gap:751});
  assert.deepEqual(ids(wide.plan),["A1+A2/B1"]);
  assert.equal(wide.score,2000);
  assert.equal(C.analyze(v,{max:1,gap:751}).ways,2n);
  const hidden=C.analyze(tracks([cue(1,0,3000),cue(2,500,600),cue(3,2400,2600)],[cue(1,0,3000)]),{gap:0});
  assert.deepEqual(ids(hidden.plan),["A1+A2+A3/B1"]);
  assert.equal(hidden.input.pairTime,3300);
  assert.equal(hidden.input.clock,3000);
  for(const opts of [{max:0},{max:4},{gap:3001},{gap:1.2}])fail(()=>C.analyze(v,opts),"cardOption");
});
test("simultaneous and unsorted cues use chronological order with original file numbers",()=>{
  const v=tracks([cue(1,100,500),cue(2,0,1000)],[cue(1,0,1000),cue(2,100,900)]);
  const input=C.prepare(v);
  assert.deepEqual(input.a.map(c=>c.num),[2,1]);
  assert.equal(input.byId.get("A2/B1").ms,1000);
  assert.equal(input.byId.get("A2+A1/B1").ms,1400);
  assert.equal(input.clock,1000);
  assert.equal(input.pairTime,2600);
  fail(()=>C.solve(input,["A2/B2","A1/B1"]),"cardPin");
  const pinned=C.solve(input,["A1/B2","A2/B1"]);
  assert.equal(pinned.score,1400);
  assert.deepEqual(ids(pinned.plan),["A2/B1","A1/B2"]);
});
test("a cue removed before zero cannot reappear under a different ID",()=>{
  const v=tracks([cue(1,0,10)],[cue(1,0,4),cue(2,4,12)],{offset:-5});
  const r=C.analyze(v);
  assert.deepEqual(ids(r.plan),["A1/B2"]);
  assert.equal(r.input.dropped,1);assert.equal(r.input.trimmed,1);
  fail(()=>C.solve(r.input,["B1"]),"cardPin");
});
test("independent ambiguities multiply, including counts beyond Number precision",()=>{
  const a=[],b=[];
  for(let i=0;i<80;i++){
    const k=i*10;
    a.push(cue(2*i+1,k,k+1),cue(2*i+2,k+1,k+2));
    b.push(cue(i+1,k,k+2));
  }
  const r=C.analyze(tracks(a,b),{max:1});
  assert.equal(r.ways,2n**80n);
  assert.equal(C.review(r).ways,"1208925819614629174706176");
  assert.equal(r.byCue.get("A1").unmatched,2n**79n);
  assert.equal(C.solve(r.input,["A1/B1","B80"]).ways,2n**78n);
});

function invoke(pair,args,status=0){
  const run=spawnSync(process.execPath,["weave.cjs",...pair,...args],
    {cwd:__dirname,encoding:"utf8",timeout:10000});
  assert.ifError(run.error);
  assert.equal(run.status,status,run.stderr);
  assert.doesNotMatch(run.stderr,/PRIVATE|Thanks!|自行车|\/examples\//);
  return run.stdout;
}
const files=name=>["examples/"+name+"-en.srt","examples/"+name+"-zh.vtt"];
test("CLI and browser engine use the same timing and exact choices",()=>{
  const pair=files("bike");
  assert.equal(invoke(pair,["--format","cards","--check"],1),C.json(bike()));
  assert.equal(invoke(pair,["--format","anki"],1),"");
  assert.equal(invoke(pair,["--format","anki","--stable-only"],1),"");
  const choice=["--keep","A2+A3/B2"];
  assert.equal(invoke(pair,["--format","cards","--check",...choice]),C.json(bike(0,{keep:["A2+A3/B2"]})));
  assert.equal(invoke(pair,["--format","anki",...choice,"--flip","--label","Lesson"]),
    C.anki(bike(0,{keep:["A2+A3/B2"]}),{flip:true,label:"Lesson"}));
  const base=["--format","cards","--check","--min-lead"];
  const regular=invoke(files("thanks"),[...base,"1000"]);
  assert.equal(regular,invoke(files("thanks"),[...base,"1001"],1));
  assert.equal(JSON.parse(regular).margin,1000);
  const auto=invoke(files("lake"),["--format","cards","--auto","offset","--snap","80"]);
  assert.equal(auto,C.json(C.analyze(result(T.samples,{offset:-450,tolerance:80}))));
});
test("CLI rejects ambiguous output or invalid pins before writing any file",t=>{
  const folder=fs.mkdtempSync(path.join(os.tmpdir(),"weaver-cards-"));
  t.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
  const dest=path.join(folder,"PRIVATE.txt"),pair=files("bike"),out=["--format","anki","-o",dest];
  invoke(pair,out,1);
  assert.equal(fs.existsSync(dest),false);
  invoke(pair,[...out,"--keep","A2+A3/B2"]);
  const a=fs.readFileSync(dest,"utf8");
  assert.match(a,/Sure\./);
  invoke(pair,[...out,"--keep","A1+A2/B1"],2);
  assert.equal(fs.readFileSync(dest,"utf8"),a);
  for(const more of [["--format","cards","--keep","A2,B2,A3/B2"],["--format","anki","--keep","A1/A2"],
    ["--format","anki","--keep","A1/B2"],["--check"],["--format","anki","--check"],["--format","cards","--min-lead","1"],
    ["--format","cards","--label","PRIVATE"],["--stable-only"],["--format","cards","--join-gap","3001"],
    ["--format","srt","--group","3"],["--format","anki","--group","0"]]){
    assert.equal(invoke(pair,more,2),"");
  }
});

test("a text-free review replays after translation edits, recomputing all scores",()=>{
  const model=bike(0,{keep:["A2+A3/B2"],gap:610}),review=C.review(model);
  const [left,right]=C.example();
  const changed=result([left.replace("Sure.","PRIVATE text"),right]);
  const tampered={...review,ways:"400",score:3,stable:0,example:[{group:"A3/B1"}],alternatives:["fake"]};
  const restored=C.restore(changed,JSON.stringify(tampered));
  assert.equal(C.json(restored),C.json(model));
  assert.match(C.anki(restored),/PRIVATE text/);
  assert.doesNotMatch(C.json(restored),/PRIVATE text/);
  for(const d of [-1,1])fail(()=>C.restore(result(C.example(d)),C.json(model)),"cardMismatch");
  const raw=result([left,right]);
  const restore=edit=>C.restore(raw,JSON.stringify({...review,...edit}));
  for(const invalid of [{format:"next"},{unit:"sec"},{options:{}},{keep:[null]},{timeline:[null,2]},{keep:"A3"}]){
    fail(()=>restore(invalid),"cardReport");
  }
  fail(()=>restore({options:{max:5,gap:0}}),"cardOption");
  fail(()=>restore({keep:["A1","A1/B1"]}),"cardPin");
  fail(()=>restore({timeline:[review.timeline[1],review.timeline[0]]}),"cardMismatch");
  fail(()=>restore({adjusted:{dropped:1}}),"cardMismatch");
  fail(()=>C.restore(raw,"{"),"cardReport");
  fail(()=>C.restore(raw,"x".repeat(C.limit+1)),"cardReport");
});
test("unpaired times and original cue positions are part of the review check",()=>{
  const [left,right]=C.repeated();
  const model=C.analyze(result([left,right]),{keep:["A3"]});
  const edit=left.replace("15,000","15,001");
  assert.deepEqual(ids(C.analyze(result([edit,right])).plan),ids(model.plan));
  fail(()=>C.restore(result([edit,right]),C.json(model)),"cardMismatch");
  const blocks=left.trim().split("\n\n");
  [blocks[0],blocks[1]]=[blocks[1],blocks[0]];
  fail(()=>C.restore(result([blocks.join("\n\n"),right]),C.json(model)),"cardMismatch");
});
test("CLI resumes a browser review only on matching adjusted tracks",t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"subtitle-replay-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const pathIn=path.join(dir,"saved pairs.json");
  const model=bike(0,{keep:["A2+A3/B2"],gap:610});
  fs.writeFileSync(pathIn,C.json(model));
  const read=["--restore",pathIn];
  assert.equal(invoke(files("bike"),["--format","cards",...read,"--check"]),C.json(model));
  assert.equal(invoke(files("bike"),["--format","anki",...read]),C.anki(model));
  for(const bad of [["--keep","A2"],["--group","2"],["--join-gap","610"],["--shift","1"]])
    invoke(files("bike"),["--format","cards",...read,...bad],2);
  invoke(files("bike"),read,2);
  invoke(files("lake"),["--format","cards",...read],2);
  fs.writeFileSync(pathIn,"PRIVATE invalid");
  invoke(files("bike"),["--format","anki",...read],2);
});
