"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const {readFileSync}=require("node:fs");
const {join}=require("node:path");
const vm=require("node:vm");
const page=readFileSync(join(__dirname,"index.html"),"utf8");
new vm.Script(page.split("<script>")[1].split("</script>")[0]);
const core=page.split('<script id="engine">')[1].split("</script>")[0];
const {readTrack,clock,parseTime,fitAnchors,estimateShift,weave,exportTrack,adjustTrack,timingReport,samples} =
  vm.runInNewContext(core+";({readTrack,clock,parseTime,fitAnchors,estimateShift,weave,exportTrack,adjustTrack,timingReport,samples})");
const {timeRatios,ratioValue,estimateDrift,driftExample,reviewBands}=vm.runInNewContext(
  core+";({timeRatios,ratioValue,estimateDrift,driftExample,reviewBands})");
const plain = a=>JSON.parse(JSON.stringify(a));
const make=(...spans)=>spans.map(([start,end,body],i)=>({num:i+1,start,end,body:body||String(i+1)}));
const a=readTrack(samples[0]).cues, b=readTrack(samples[1]).cues;

test("SRT supports BOM, CRLF, hours, multiline text and missing indices",()=>{
  const data=readTrack("\ufeff8\r\n02:03:04,005 --> 02:03:05,600\r\n<b>Hello!</b>\r\n山\r\n\r\n00:00:00,000 --> 00:00:01,000\r\nHi");
  assert.equal(data.cues[0].start,7384005);
  assert.equal(data.cues[0].body,"Hello!\n山");
  assert.equal(data.outOfOrder,true);
});
test("WebVTT accepts IDs, voice tags, cue settings and notes",()=>{
  const t=readTrack("WEBVTT\n\nNOTE a note\nSome text\n\nSTYLE\n::cue { color: blue }\n\nx-5\n00:12.005 --> 00:14.009 align:start\n<v Jo><i>Hi &amp; bye</i></v>");
  assert.equal(t.cues[0].body,"Jo: Hi & bye");
  assert.equal(t.simplified,1);
});
test("unsafe or ambiguous timings stop the entire import",()=>{
  for (const s of ["00:60.000","70:12,000","100:00:00.000","03:02.4","infinite","00:00:04,000x"])
    assert.throws(()=>parseTime(s),/time/);
  assert.throws(()=>readTrack("00:02.000 --> 00:02.000\nX"),/length/);
  assert.throws(()=>readTrack("bad data"),/timing/);
  assert.throws(()=>readTrack("00:00.000 --> 00:01.000\nx\n00:02.000 --> 00:03.000\ny"),/spacing/);
  assert.throws(()=>readTrack("WEBVTT\n00:00.000 --> 00:01.000\nx"),/spacing/);
  assert.throws(()=>readTrack("00:02.000 --> 00:03.000\n  "),/body/);
  assert.throws(()=>readTrack("\x00"),/encoding/);
});
test("integer milliseconds survive export precision",()=>{
  for(const m of [0,1,999,60000,3600000,359999999])
    for(const sep of [".",","])assert.equal(parseTime(clock(m,sep)),m);
});
test("demo aligns six cues to four and retains the sound caption",()=>{
  const cfg={offset:-450,tolerance:80};
  const r=weave(a,b,cfg);
  assert.equal(r.segments.length,6);
  assert.equal(r.stats.both,5);
  assert.equal(r.stats.onlyA,1);
  assert.equal(r.stats.short,0);
  assert.equal(r.stats.pairedMs,15600);
  assert.equal(r.stats.showMs,17200);
  assert.equal(r.segments[2].b[0].num,r.segments[3].b[0].num);
  assert.equal(r.counts.snapped,1);
  assert.equal(weave(a,b,{offset:-450}).stats.short,2);
  assert.doesNotMatch(JSON.stringify(timingReport(r,cfg)),/heron|苍鹭/);
});
test("two anchor pairs fix a constant offset and rate, without touching A",()=>{
  const A=make([200,400],[2300,2700]), B=make([400,650],[2400,2600]);
  const cfg=fitAnchors(A,B,[1,1,2,2]);
  assert.equal(cfg.scale,1.05);
  assert.equal(cfg.offset,-220);
  const r=weave(A,B,cfg);
  assert.equal(r.mapped[0].start,200);
  assert.equal(r.mapped[1].start,2300);
  assert.equal(B[0].start,400);
  assert.throws(()=>fitAnchors(A,B,[1,2,2,1]),/anchors/);
  assert.throws(()=>fitAnchors(A,B,[1,1,2,4]),/anchors/);
  assert.throws(()=>fitAnchors(A,make([0,10],[20,30]),[1,1,2,2]),/rate/);
});
test("clipped and entirely negative cues are counted",()=>{
  const r=adjustTrack(a,make([5,40],[45,200],[210,500]),{offset:-60});
  assert.equal(r.counts.trimmed,1);
  assert.equal(r.counts.dropped,1);
  assert.equal(r.mapped[0].start,0);
  assert.equal(r.mapped[1].start,150);
  assert.throws(()=>adjustTrack(a,b,{offset:-400000}),/beforeZero/);
  assert.throws(()=>adjustTrack(a,b,{scale:NaN}),/offset/);
  assert.throws(()=>adjustTrack(a,b,{offset:360000000}),/overflow/);
});
test("snapping never collapses a brief cue",()=>{
  const r=adjustTrack(make([100,300]),make([90,110]),{tolerance:60});
  assert.equal(r.mapped[0].start,90);
  assert.equal(r.mapped[0].end,110);
  assert.equal(r.counts.snapped,0);
});
test("simultaneous events and gaps cause no phantom cues",()=>{
  const r=weave(make([0,20],[20,40]),make([0,40],[60,80]));
  assert.deepEqual(plain(r.segments.map(s=>[s.start,s.end,s.kind])),[[0,20,"both"],[20,40,"both"],[60,80,"onlyB"]]);
  assert.equal(r.stats.showMs,60);
});
test("overlapping dialogue is preserved in file order, including reversed exports",()=>{
  const r=weave(make([0,200,"First"],[100,300,"Second"]),make([50,250,"甲"]));
  assert.equal(r.stats.stack,1);
  assert.match(exportTrack(r.segments,"srt",true),/甲\nFirst\nSecond/);
  assert.match(exportTrack(r.segments,"vtt"),/First\nSecond\n甲/);
});
test("VTT exports escape text, both formats parse back with matching intervals",()=>{
  const r=weave(make([1,1200,"x < y & z > 3"]),make([500,800,"一"]));
  assert.match(exportTrack(r.segments,"vtt"),/x &lt; y &amp; z &gt; 3/);
  for(const fmt of ["srt","vtt"]) {
    const saved=readTrack(exportTrack(r.segments,fmt));
    assert.deepEqual(plain(saved.cues.map(c=>[c.start,c.end,c.body])),
      plain(r.segments.map(c=>[c.start,c.end,[...c.a,...c.b].map(q=>q.body).join("\n")])));
  }
});
test("crowded or oversized tracks fail before excessive expansion",()=>{
  assert.throws(()=>weave(make(...Array(25).fill([0,100])),make([50,150])),/crowded/);
  assert.throws(()=>readTrack("00:00.000 --> 00:01.000\nA\n\n".repeat(12001)),/size/);
});
test("seeded interval oracle checks all boundaries in 300 overlapping timelines",()=>{
  let seed=37;
  const random=n=>((seed=(Math.imul(seed,1103515245)+12345)>>>0)%n);
  const generate=()=>make(...Array.from({length:random(8)+1},()=>{
    const t=random(35);return [t,t+random(10)+1];
  }));
  for(let k=0;k<300;k++){
    const A=generate(),B=generate(),r=weave(A,B);
    for (let i=0; i<r.segments.length;i++) {
      const s=r.segments[i];
      assert.ok(s.end>s.start);
      if(i)assert.ok(s.start>=r.segments[i-1].end);
    }
    for(let t=0;t<46;t++){
      const s=r.segments.find(q=>q.start<=t && t<q.end);
      for(const [key,list] of [["a",A],["b",B]]){
        const expected=list.filter(c=>c.start<=t && t<c.end).map(c=>c.num);
        assert.deepEqual(Array.from(s?.[key]||[],c=>c.num),expected);
      }
    }
  }
});

test("timestamp voting recovers the demo split without reading dialogue",()=>{
  const aTimes=a.map(({start,end})=>({start,end}));
  const bTimes=b.map(({start,end})=>({start,end}));
  const out=estimateShift(aTimes,bTimes);
  assert.equal(out.offset,-450);assert.equal(out.matched,8);assert.equal(out.medianError,0);
  assert.equal(estimateShift(bTimes,aTimes).offset,450);
  assert.equal(estimateShift(aTimes.slice(0,2),bTimes),null);
});
test("ambiguous periodic timing, sparse overlap and far-away tracks do not suggest a shift",()=>{
  const loop=Array.from({length:22},(_,i)=>({start:i*2800,end:i*2800+1200}));
  assert.equal(estimateShift(loop,loop.map(c=>({start:c.start+350,end:c.end+350}))),null);
  assert.equal(estimateShift(a,b.map(c=>({start:c.start+200000,end:c.end+200000}))),null);
  assert.equal(estimateShift(a,make([10,100],[2780,3572],[8910,11770],[18260,18532])),null);
});
test("100 jittered irregular timelines recover positive and negative shifts and preserve input",()=>{
  let seed=724;
  const rand=n=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)%n);
  for(let k=0;k<100;k++){
    const shift=rand(180000)-90000;
    let at=125000;
    const left=Array.from({length:48},()=>{
      const start=at+rand(1500), end=start+550+rand(2900);
      at=end+120;
      return {start,end};
    });
    const right=left.filter((_,i)=>i%7!==3).map(c=>({
      start:c.start-shift+rand(61)-30,end:c.end-shift+rand(61)-30
    })).reverse();
    const snapshot=JSON.stringify([left,right]);
    const hint=estimateShift(left,right);
    assert.ok(hint, "trial "+k);
    assert.ok(Math.abs(hint.offset-shift)<=30);
    assert.equal(hint.matched,2*right.length);
    assert.equal(JSON.stringify([left,right]),snapshot);
  }
});

test("the drift demo fits B × 24/25 + 750 ms and preserves all 24 cue pairs",async()=>{
  const pair=driftExample();
  for(const [i,name] of ["watch-en.srt","watch-zh.vtt"].entries())
    assert.equal(pair[i],readFileSync(join(__dirname,"examples",name),"utf8").replaceAll("\r\n","\n"));
  const [a,b]=pair.map(v=>readTrack(v).cues);
  const before=plain([a,b]),s=await estimateDrift(a,b);
  assert.deepEqual([s.key,s.scale,s.offset,s.matched,s.possible,s.fixed],["24/25",.96,750,48,48,3]);
  assert.deepEqual(plain(s.bands),Array(3).fill({matched:16,total:16}));
  assert.equal(estimateShift(a,b,s.scale).offset,750);
  assert.deepEqual(plain([a,b]),before);
  const config={offset:s.offset,scale:s.scale,tolerance:0};
  const result=weave(a,b,config);
  assert.equal(result.segments.length,24);
  assert.equal(result.stats.both,24);
  assert.equal(result.stats.pairedMs,result.stats.showMs);
  assert.doesNotMatch(JSON.stringify(timingReport(result,config)),/tripod|三脚架|watch-zh/);
  for(const fmt of ["srt","vtt"]){
    const output=readTrack(exportTrack(result.segments,fmt));
    assert.deepEqual(plain(output.cues.map(c=>[c.start,c.end])),plain(a.map(c=>[c.start,c.end])));
  }
});
test("all six ratios work with jitter, missing cues, different splits and shuffled display order",async()=>{
  let seed=15523;
  const random=max=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor((seed/2**32)*max);};
  assert.deepEqual(plain(timeRatios),["1","24/25","25/24","960/1001","1001/960","1000/1001","1001/1000"]);
  for(let turn=0;turn<24;turn++){
    const key=timeRatios[1+turn%6];
    const [n,d]=key.split("/").map(Number);
    const offset=random(120001)-60000;
    const at=v=>Math.round(v*n/d)+offset+random(81)-40;
    const left=[],right=[];
    let t=96000;
    for(let k=1;k<=46;k++){
      t+=11500+random(24700);
      const end=t+900+random(3800);
      if(k%17)right.push({start:t,end});
      if(k%11===0){
        const middle=at((t+end)/2);
        left.push({start:at(t),end:middle},{start:middle,end:at(end)});
      }else if(k%13)left.push({start:at(t),end:at(end)});
    }
    const s=await estimateDrift(left.reverse(),right);
    assert.ok(s,turn+" expected a reliable clock estimate");
    assert.equal(s.key,key);
    assert.equal(s.scale,n/d);
    assert.ok(Math.abs(s.offset-offset)<=40);
    assert.equal(s.matched,s.bands.reduce((n,x)=>n+x.matched,0));
    assert.equal(s.possible,s.bands.reduce((n,x)=>n+x.total,0));
    assert.ok(s.bands.every(b=>b.matched>=b.total*.5&&b.matched<=b.total));
  }
  for(const k of ["1/0","0","24.0","24/23.976","1;"])assert.throws(()=>ratioValue(k),/rate/);
});
test("reject constant offsets, short spans, uncertain repeats and a cut affecting the final third",async()=>{
  const [a,b]=driftExample().map(v=>readTrack(v).cues);
  const repeated=Array.from({length:71},(_,i)=>({start:i*14000,end:i*14000+2000}));
  const change=(items,fn)=>items.map(({start,end},i)=>({start:fn(start,i),end:fn(end,i)}));
  assert.equal(await estimateDrift(a,change(a,t=>t+2500)),null);
  assert.equal(await estimateDrift(a.slice(0,17),b),null);
  assert.equal(await estimateDrift(change(a,t=>t/10),change(b,t=>t/10)),null);
  assert.equal(await estimateDrift(repeated,change(repeated,t=>t*25/24+900)),null);
  assert.equal(await estimateDrift(change(a,(t,i)=>i>=16?t+4900:t),b),null);
  assert.equal(await estimateDrift(change(a,t=>t+235000),b),null);
  let ticks=0;
  assert.equal(await estimateDrift(a,b,async()=>++ticks<3),null);
  assert.equal(ticks,3);
});

test("the seek strip counts only filtered intervals and stays bounded on long tracks",()=>{
  for(const n of [0,1,12,24,64,95,96,97,108,194,1000,47999]){
    const segments=Array.from({length:n},(_,i)=>({a:i%3?[1]:[],b:i%2||i%3===0?[1]:[]}));
    const all=segments.map((_,i)=>i);
    for(const indexes of [all,all.filter(i=>i%5!==0)]){
      const bands=reviewBands(segments,indexes);
      assert.equal(bands.length,Math.min(96,indexes.length));
      let offset=0;
      for(const band of bands){
        assert.ok(band.count>0);
        const ids=indexes.slice(offset,offset+band.count);
        for(const key of ["a","b"])assert.equal(band[key],ids.filter(i=>segments[i][key].length>0).length);
        offset+=band.count;
      }
      assert.equal(offset,indexes.length);
    }
  }
});
