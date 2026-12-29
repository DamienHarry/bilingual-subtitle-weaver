"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const path=require("node:path"),os=require("node:os"),fs=require("node:fs");
const {spawnSync}=require("node:child_process");
const core=require("./lib/timing.cjs");
const {options}=require("./weave.cjs");
const marker="PRIVATE_WEAVER";
const inputs=base=>["examples/"+base+"-en.srt","examples/"+base+"-zh.vtt"];
const lake=inputs("lake"),watch=inputs("watch");
function invoke(args,status=0,allowText=false){
  const p=spawnSync(process.execPath,["weave.cjs",...args],{encoding:"utf8",cwd:__dirname,timeout:12000});
  assert.ifError(p.error);
  assert.equal(p.status,status,p.stderr);
  if(status)assert.equal(p.stdout,"");else assert.equal(p.stderr,"");
  assert.ok(!p.stderr.includes(marker));
  if(!allowText)assert.ok(!p.stdout.includes(marker));
  return p.stdout;
}
function temp(t){
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),"weave-test-"));
  t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  return path.join(dir,marker);
}

test("the checked-in HTML uses the CLI timing engine and both example pairs",()=>{
  const run=spawnSync(process.execPath,["build.cjs","--check"],{cwd:__dirname});
  assert.equal(run.status,0,String(run.stderr));
  assert.match(invoke(["--help"]),/--auto offset/);
});
test("a CLI drift check and manual settings agree on the complete reference timeline",()=>{
  const summary=JSON.parse(invoke([...watch,"--auto","drift"]));
  assert.equal(summary.estimate.key,"24/25");
  assert.equal(summary.estimate.matched,48);
  assert.equal(summary.stats.both,24);
  assert.doesNotMatch(JSON.stringify(summary),/watch-zh|tripod|三脚架/);
  const timing=["--format","timing"];
  const auto=invoke([...watch,"--auto","drift",...timing]);
  assert.equal(auto,invoke([...watch,"--scale","24/25","--shift","750",...timing]));
  assert.equal(auto,invoke([...watch,"--anchors","1,1,24,24",...timing]));
  assert.equal(JSON.parse(auto).segments.length,24);
  const vtt=invoke([...watch,"--auto","drift","--flip","--format","vtt"]);
  assert.match(vtt,/^WEBVTT\n/);
  assert.ok(vtt.indexOf("三脚架")<vtt.indexOf("tripod"));
});
test("clip CSV follows the selected review filter and merges padded ranges just once",()=>{
  const args=[...lake,"--auto","offset","--format","clips","--pad","250","--filter"];
  assert.equal(invoke([...args,"short"]),"in_ms,out_ms\n4350,4880\n7800,8350\n");
  assert.equal(invoke([...args,"single","--snap","80"]),"in_ms,out_ms\n13750,15850\n");
  invoke([...args,"short","--snap","80"],1);
  const data=JSON.parse(invoke([...lake,"--shift","-450","--snap","80"]));
  assert.equal(data.intervals,6);
  assert.equal(data.stats.short,0);
  invoke([...lake,"--auto","drift"],1);
  invoke([...watch,"--auto","offset"],1);
});
test("400 randomized local timelines give exactly the selected padded milliseconds",()=>{
  let seed=23;
  const rand=n=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed%n;};
  for(let trial=0;trial<400;trial++){
    const pad=rand(11),segs=[];
    let end=0;
    for(let i=0,n=1+rand(28);i<n;i++){
      const start=end+rand(12);
      end=start+1+rand(15);
      segs.push({start,end,kind:["both","onlyA","onlyB"][rand(3)],short:rand(5)<2,stack:rand(10)<3});
    }
    for(const mode of core.reviewFilters){
      const masks={both:s=>s.kind==="both",onlyA:s=>s.kind==="onlyA",onlyB:s=>s.kind==="onlyB",
        single:s=>s.kind!=="both",all:()=>true,short:s=>s.short,stack:s=>s.stack};
      const selected=segs.filter(masks[mode]);
      const oracle=Array.from({length:end},(_,i)=>selected.some(s=>s.start-pad<=i&&s.end+pad>i));
      const {windows,duration}=core.clipWindows(segs,mode,pad);
      const actual=Array(end).fill(false);
      let previous=-1;
      for(const w of windows){
        assert.ok(w.start>previous&&w.start<w.end&&w.end<=end);
        actual.fill(true,w.start,w.end);previous=w.end;
      }
      assert.deepEqual(actual,oracle);
      assert.equal(duration,oracle.filter(Boolean).length);
    }
  }
});
test("bad combinations, duplicate flags and out-of-range calibrations are rejected",()=>{
  for(const more of [
    ["--shift","2.5"],["--scale","0"],["--shift","0","--auto","drift"],["--scale","24/25","--anchors","1,1,2,2"],
    ["--auto","none"],["--auto","offset","--anchors","1,2,3,4"],["--filter","short"],["--pad","2"],
    ["--snap","501"],["--format","clips"],["--format","clips","--filter","none"],["--format","timing","--flip"],
    ["--format","clips","--filter","short","--pad","5001"],["--shift","1","--shift","1"],["-o"],["--unknown"]
  ])assert.throws(()=>options([...lake,...more]));
  invoke([...lake,"--anchors","1,1,44,44"],2);
  invoke([...lake,"--format","bad"],2);
  invoke([...lake,"--shift","-1000000"],2);
});
test("filenames, cue text, unreadable inputs and existing outputs stay protected",t=>{
  const input=temp(t),other=input+".srt",out=input+".json";
  fs.writeFileSync(input,"1\n00:00:01,250 --> 00:00:02,000\n"+marker+"\n");
  fs.copyFileSync(input,other);
  for(const format of ["summary","timing","clips"])
    invoke([input,other,"--format",format,...(format==="clips"?["--filter","both"]:[])]);
  const original=fs.readFileSync(input,"utf8");
  invoke([input,other,"--format","srt","-o",input],2);
  assert.equal(fs.readFileSync(input,"utf8"),original);
  assert.equal(invoke([input,other,"-o",out]),"");
  assert.equal(JSON.parse(fs.readFileSync(out)).stats.both,1);
  invoke([input,other,"--format","srt","-o",out],2);
  assert.equal(JSON.parse(fs.readFileSync(out)).stats.both,1);
  fs.writeFileSync(other,Buffer.from([0xff,0xff]));
  invoke([input,other],2);
  fs.writeFileSync(other,marker);invoke([input,other],2);
  fs.truncateSync(other,core.MAX_BYTES+1);invoke([input,other],2);
  invoke([input,other+".absent"],2);
  invoke([input,path.dirname(other)],2);
});
