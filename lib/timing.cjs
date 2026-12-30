"use strict";
// The core works in integer milliseconds. Active ranges include the start and exclude the end.
const MAX_TIME = 360000000; // 100 hours
const MAX_CUES = 12000;
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_SEGMENTS = 48000;

function parseTime(input) {
  const m = /^(?:(\d{1,3}):)?(\d{2}):(\d{2})[.,](\d{3})$/.exec(input);
  if (!m || +m[2] > 59 || +m[3] > 59 || +m[1] >= 100) throw Error("time");
  return (((+(m[1]||0) * 60) + +m[2]) * 60 + +m[3]) * 1000 + +m[4];
}

function clock(ms, separator = ".") {
  if (!Number.isSafeInteger(ms) || ms < 0 || ms >= MAX_TIME) throw Error("time");
  const two = x => String(Math.floor(x)).padStart(2,"0");
  return [two(ms/3600000),two(ms/60000%60),two(ms/1000%60)].join(":") +
    separator + String(ms%1000).padStart(3,"0");
}

function flattenLine(input) {
  return input
    .replace(/<v(?:\.[^\s>]+)*\s+([^>]+)>/gi, (_,voice) => voice.trim()+": ")
    .replace(/<\/?(?:b|i|u|font|c|v|lang|ruby|rt)(?:\.[^\s>]+)*(?:\s+[^>]*)?>/gi, "")
    .replace(/<(?:\d+:)?\d{2}:\d{2}\.\d{3}>/g,"")
    .replace(/&(amp|lt|gt|nbsp|lrm|rlm);/g,(_,k)=>({amp:"&",lt:"<",gt:">",nbsp:"\u00a0",lrm:"\u200e",rlm:"\u200f"})[k])
    .trim();
}

function readTrack(input) {
  if (typeof input !== "string" || input.includes("\u0000")) throw Error("encoding");
  const text = input.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").trim();
  if (!text) throw Error("empty");
  if (text.length > MAX_BYTES) throw Error("size");
  const blocks = text.split(/\n(?:[ \t]*\n)+/);
  const web = /^WEBVTT(?:[ \t\n]|$)/.test(text);
  const cues = [];
  let simplified = 0, outOfOrder = false;
  for (let k=0; k<blocks.length; k++) {
    const block = blocks[k].trim(), rows = block.split("\n");
    if (web && k===0) {
      if (block.includes("-->")) throw Error("spacing:1");
      continue;
    }
    if (web && /^(?:NOTE(?:[ \t]|$)|STYLE$|REGION$)/.test(rows[0]) && !rows[1]?.includes("-->")) continue;
    const t = rows[0].includes("-->") ? 0 : 1;
    const m = /^(\S+)\s+-->\s+(\S+)(?:\s+(.*))?$/.exec((rows[t] || "").trim());
    if (!m) throw Error("timing:"+(k+1));
    let start,end;
    try { start = parseTime(m[1]); end = parseTime(m[2]); }
    catch { throw Error("timing:"+(k+1)); }
    if (end <= start) throw Error("length:"+(k+1));
    const raw = rows.slice(t+1);
    if (raw.some(line => line.includes("-->"))) throw Error("spacing:"+(k+1));
    const body = raw.map(flattenLine).filter(Boolean).join("\n");
    if (!body) throw Error("body:"+(k+1));
    if (body.includes("-->")) throw Error("arrow:"+(k+1));
    if (body.length > 12000) throw Error("long:"+(k+1));
    if (raw.join("\n") !== body || m[3]) simplified++;
    if (cues.length && start < cues[cues.length-1].start) outOfOrder = true;
    cues.push({start,end,body,num:cues.length+1});
    if (cues.length > MAX_CUES) throw Error("size");
  }
  if (!cues.length) throw Error("empty");
  return {cues, simplified, outOfOrder, format:web ? "VTT" : "SRT"};
}

// Ratios multiply B timestamps before adding the offset. NTSC rates use
// 24000/1001 exactly, so 23.976-to-25 duration scaling is 960/1001.
const timeRatios=Object.freeze(["1","24/25","25/24","960/1001","1001/960","1000/1001","1001/1000"]);
function ratioValue(key){
  if(!timeRatios.includes(key))throw Error("rate");
  const [n,d=1]=key.split("/").map(Number);
  return n/d;
}
function edgeLists(a,b) {
  const edges=(cues,field)=>[...new Set(cues.map(c=>c[field]))].sort((x,y)=>x-y);
  return ["start","end"].map(k=>[edges(a,k),edges(b,k)]);
}

// Sample votes for a shift, then score distinct starts and ends one-to-one.
// The same clock model is used to measure rates and to apply the adjustment.
function alignment(groups) {
  const radius=120000, tolerance=110, step=50;
  const possible=groups.reduce((n,[x,y])=>n+Math.min(x.length,y.length),0);
  if (groups.some(([x,y])=>Math.min(x.length,y.length)<3))return null;
  const votes=new Map();
  function lowerBound(list,value) {
    let lo=0,hi=list.length;
    while(lo<hi) {
      const mid=(lo+hi)>>>1;
      if(list[mid]<value)lo=mid+1;else hi=mid;
    }
    return lo;
  }
  for(const [left,right] of groups) {
    const samples=Math.min(280,right.length);
    for(let k=0;k<samples;k++) {
      const t=right[Math.floor(k*right.length/samples)];
      const lo=lowerBound(left,t-radius),hi=lowerBound(left,t+radius+1);
      const stride=Math.max(1,Math.ceil((hi-lo)/640));
      for(let i=lo;i<hi;i+=stride) {
        const bin=Math.round((left[i]-t)/step);
        votes.set(bin,(votes.get(bin)||0)+1);
      }
    }
  }
  function score(shift) {
    const differences=[],bins=[0,0,0];
    let starts=0;
    for(const [group,[left,right]] of groups.entries()) {
      let i=0,j=0;
      while(i<left.length && j<right.length) {
        const diff=left[i]-right[j], delta=diff-shift;
        if(delta < -tolerance) {i++;continue;}
        if(delta > tolerance) {j++;continue;}
        if(i+1<left.length && Math.abs(left[i+1]-right[j]-shift)<Math.abs(delta)){i++;continue;}
        if(j+1<right.length && Math.abs(left[i]-right[j+1]-shift)<Math.abs(delta)){j++;continue;}
        differences.push(diff);
        const band=left.length<=right.length?Math.floor(i*3/left.length):Math.floor(j*3/right.length);
        bins[band]++;
        if(!group)starts++;
        i++;j++;
      }
    }
    const hits=differences.length;
    const weight=differences.reduce((n,d)=>n+1-Math.abs(d-shift)/(2*tolerance),0);
    return {differences,hits,starts,weight,shift,bins};
  }
  const peaks=[...votes].map(([bin,n])=>({
    shift:bin*step,weight:2*n+(votes.get(bin-1)||0)+(votes.get(bin+1)||0)
  })).sort((x,y)=>y.weight-x.weight || Math.abs(x.shift)-Math.abs(y.shift));
  const candidates=[];
  for(const peak of peaks) {
    if(candidates.some(p=>Math.abs(p.shift-peak.shift)<tolerance*2))continue;
    candidates.push(peak);
    if(candidates.length===24)break;
  }
  const ranked=candidates.map(p=>{
    const coarse=score(p.shift);
    if(!coarse.hits)return coarse;
    const diffs=coarse.differences.sort((x,y)=>x-y);
    return score(diffs[Math.floor(diffs.length/2)]);
  }).sort((x,y)=>y.weight-x.weight || Math.abs(x.shift)-Math.abs(y.shift));
  const best=ranked[0];
  if(!best||!best.hits)return null;
  const next=ranked.find(p=>Math.abs(p.shift-best.shift)>=2*tolerance);
  const clear=best.starts>=3 && best.hits-best.starts>=3 && best.hits>=possible*.6 &&
    best.weight>=possible*.5 && Math.abs(best.shift)<=radius && (!next||next.weight<best.weight*.86);
  const errors=best.differences.map(d=>Math.abs(d-best.shift)).sort((x,y)=>x-y);
  return {clear,weight:best.weight,bins:best.bins,offset:best.shift||0,matched:best.hits,
    possible,medianError:errors[Math.floor(errors.length/2)]};
}

function withRate(groups,scale){
  return scale===1?groups:groups.map(([a,b])=>[a,b.map(t=>Math.round(t*scale))]);
}
function estimateShift(a,b,scale=1){
  const found=alignment(withRate(edgeLists(a,b),scale));
  if(!found?.clear)return null;
  const {offset,matched,possible,medianError}=found;
  return {offset,matched,possible,medianError};
}

// Do not infer a video's actual frame rate. Compare seven timing hypotheses,
// including the strongest offset-only result, using no dialogue or cue IDs.
// A short clip often fits two nearby ratios. Decline those suggestions.
async function estimateDrift(a,b,tick=null){
  const groups=edgeLists(a,b);
  const thirds=[0,0,0];
  for(const [left,right] of groups){
    if([left,right].some(times=>times.length<18||times.at(-1)-times[0]<480000))return null;
    const n=Math.min(left.length,right.length);
    for(let k=0;k<n;k++)thirds[Math.floor(k*3/n)]++;
  }
  const candidates=[];
  for(const key of timeRatios){
    if(tick && !(await tick(candidates.length)))return null;
    const scale=ratioValue(key);
    const score=alignment(withRate(groups,scale));
    candidates.push({key,scale,weight:0,matched:0,...score});
  }
  const fixed=candidates[0];
  const [best,second]=candidates.sort((a,b)=>b.weight-a.weight);
  if(!best.clear||best===fixed||best.medianError>65||best.matched<best.possible*.68||
     best.matched-fixed.matched<Math.max(6,best.possible*.16)||second.weight>=best.weight*.86||
     best.bins.some((hits,i)=>hits<thirds[i]*.5))return null;
  const {key,scale,offset,matched,possible,medianError}=best;
  return {key,scale,offset,matched,possible,medianError,fixed:fixed.matched,
    bands:thirds.map((total,i)=>({total,matched:best.bins[i]}))};
}

// Two corresponding cue starts define a positive affine transform B -> A.
function fitAnchors(a,b,ids) {
  if (ids.length !== 4 || !ids.every(x => Number.isInteger(x) && x > 0)) throw Error("anchors");
  const [a1,b1,a2,b2] = [a[ids[0]-1],b[ids[1]-1],a[ids[2]-1],b[ids[3]-1]];
  if (!a1 || !b1 || !a2 || !b2 || a2.start <= a1.start || b2.start <= b1.start) throw Error("anchors");
  const scale = (a2.start-a1.start) / (b2.start-b1.start);
  if (scale < 0.5 || scale > 2) throw Error("rate");
  return {scale,offset:a1.start-b1.start*scale};
}
function snapEdges(a,tolerance) {
  if (!tolerance) return t=>t;
  const edges = [...new Set(a.flatMap(c=>[c.start,c.end]))].sort((x,y)=>x-y);
  return t => {
    let low=0, high=edges.length;
    while (low<high) {
      const mid = (low+high)>>>1;
      if (edges[mid] < t) low = mid+1;
      else high = mid;
    }
    const prev = edges[low-1] ?? -Infinity, next = edges[low] ?? Infinity;
    const close = t-prev <= next-t ? prev : next;
    return Math.abs(close-t) <= tolerance ? close : t;
  };
}
function adjustTrack(a,b,{scale=1,offset=0,tolerance=0}={}) {
  if (!Number.isFinite(scale) || scale<0.5 || scale>2 || !Number.isFinite(offset)) throw Error("offset");
  if (!Number.isInteger(tolerance) || tolerance<0 || tolerance>500) throw Error("offset");
  const snap = snapEdges(a,tolerance);
  const mapped = [], counts = {dropped:0,trimmed:0,snapped:0};
  for (const c of b) {
    let start=Math.round(c.start*scale+offset), end=Math.round(c.end*scale+offset);
    if (end<=0) { counts.dropped++; continue; }
    if (end>=MAX_TIME) throw Error("overflow");
    if (start<0) { start=0; counts.trimmed++; }
    if (end<=start) throw Error("collapse");
    const left=snap(start), right=snap(end);
    if (left<right && (start!==left || end!==right)) {
      counts.snapped++; start=left; end=right;
    }
    mapped.push({...c,start,end});
  }
  if (!mapped.length) throw Error("beforeZero");
  return {mapped,counts};
}

// Sweep the union of cue boundaries. A single sentence may span several translations.
function weave(trackA, trackB, config={}) {
  const {mapped,counts} = adjustTrack(trackA,trackB,config);
  const events = new Map();
  function push(t,side,c,on) {
    if (!events.has(t)) events.set(t,[]);
    events.get(t).push({side,c,on});
  }
  [trackA,mapped].forEach((list,s)=>list.forEach(c=>{
    push(c.start,s,c,true); push(c.end,s,c,false);
  }));
  const times = [...events.keys()].sort((x,y)=>x-y);
  const active = [new Map(),new Map()], segments=[];
  let totalChars=0;
  for (let i=0; i<times.length-1; i++) {
    const start=times[i], end=times[i+1];
    for (const {side,c,on} of events.get(start)) {
      if (on) active[side].set(c.num,c);
      else active[side].delete(c.num);
    }
    if (!active[0].size && !active[1].size) continue;
    if (active[0].size + active[1].size > 24) throw Error("crowded");
    const [a,b] = active.map(m=>[...m.values()].sort((x,y)=>x.num-y.num));
    const kind = !a.length ? "onlyB" : !b.length ? "onlyA" : "both";
    for (const c of [...a,...b]) totalChars+=c.body.length;
    if (totalChars > 8000000 || segments.length>=MAX_SEGMENTS) throw Error("size");
    segments.push({start,end,a,b,kind,short:end-start<300,stack:a.length>1||b.length>1});
  }
  const stats={both:0,onlyA:0,onlyB:0,short:0,stack:0,pairedMs:0,showMs:0};
  for (const s of segments) {
    stats[s.kind]++;
    if (s.short) stats.short++;
    if (s.stack) stats.stack++;
    if (s.kind==="both") stats.pairedMs+=s.end-s.start;
    stats.showMs+=s.end-s.start;
  }
  return {segments,counts,stats,mapped};
}
function exportTrack(segments, format, flip=false) {
  const web=format==="vtt", sep=web ? "." : ",";
  const chunks = segments.map((s,i)=>{
    const lines=(flip ? [...s.b,...s.a] : [...s.a,...s.b]).map(c=>c.body).join("\n");
    const output=web ? lines.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;") : lines;
    const timing=clock(s.start,sep)+" --> "+clock(s.end,sep);
    return (web ? "" : (i+1)+"\n") + timing + "\n" + output;
  });
  return (web ? "WEBVTT\n\n" : "") + chunks.join("\n\n")+"\n";
}
function timingReport(result,config) {
  return {
    format:"subtitle-weaver/1", unit:"ms", adjustmentB:config,
    counts:result.counts, stats:result.stats,
    segments:result.segments.map(s=>({
      start:s.start,end:s.end,trackA:s.a.map(c=>c.num),trackB:s.b.map(c=>c.num),
      short:s.short,overlapWithinTrack:s.stack
    }))
  };
}
const reviewFilters=Object.freeze(["all","both","single","onlyA","onlyB","short","stack"]);
function selectIntervals(segments,filter){
  if(!reviewFilters.includes(filter))throw Error("filter");
  const selected=[];
  segments.forEach((s,i)=>{
    if(filter==="all"||s.kind===filter||(filter==="single"&&s.kind!=="both")||
       (filter==="short"&&s.short)||(filter==="stack"&&s.stack))selected.push(i);
  });
  return selected;
}
// The edit list follows reference A in integer ms. Padding can include
// neighbouring cues. Merge touching windows to avoid replaying them twice.
function clipWindows(segments,filter,pad=0){
  if(!Number.isInteger(pad)||pad<0||pad>5000)throw Error("padding");
  const windows=[];
  const lastEnd=segments.at(-1)?.end??0;
  for(const i of selectIntervals(segments,filter)){
    const s=segments[i],start=Math.max(0,s.start-pad),end=Math.min(lastEnd,s.end+pad);
    const previous=windows.at(-1);
    if(previous&&start<=previous.end)previous.end=Math.max(previous.end,end);
    else windows.push({start,end});
  }
  const duration=windows.reduce((sum,w)=>sum+w.end-w.start,0);
  return {windows,duration};
}
function windowsCSV(windows){
  if(!windows.length)throw Error("noClips");
  return "in_ms,out_ms\n"+windows.map(w=>w.start+","+w.end).join("\n")+"\n";
}
// Each column covers a contiguous range of review indices. Both rows use
// the same denominator, so a split subtitle cannot occupy two slots at once.
function reviewBands(segments,indices){
  const n=indices.length,width=Math.min(n,96);
  const out=Array.from({length:width},()=>({a:0,b:0,count:0}));
  for(let i=0;i<n;i++){
    const entry=segments[indices[i]],band=out[Math.floor((i+.5)*width/n)];
    if(entry.a.length)band.a++;
    if(entry.b.length)band.b++;
    band.count++;
  }
  return out;
}
// A fictional field recording. Cue times are deliberately irregular. The B
// clock runs long. These cue bodies are for display only, never estimation.
function driftExample(){
  const notes=[
    [1750,3825,"Leave the tripod here.","把三脚架放在这儿。"],
    [27200,3100,"Can you see the red buoy?","你看见红浮标了吗？"],
    [83225,4500,"Across the water, near the willows.","在对岸，柳树旁边。"],
    [138800,3200,"That's our starting point.","就从那里开始。"],
    [157350,2950,"The wind has dropped.","风停了。"],
    [225400,4250,"Listen for the wings before you look.","先听振翅声，再抬头。"],
    [266750,3675,"There, above the reeds.","就在那儿，芦苇荡上方。"],
    [329100,4000,"Hold the camera still.","相机拿稳。"],
    [411850,3100,"I count six birds.","我数到六只鸟。"],
    [455025,4500,"One more behind the boat.","船后面还有一只。"],
    [472250,3150,"Seven, then.","那就是七只。"],
    [534500,4750,"Mark the time in the notebook.","把时间记在本子上。"],
    [611025,3350,"The smallest one is diving.","最小的那只潜下去了。"],
    [642175,3100,"Keep watching the ripples.","盯着那圈涟漪。"],
    [730725,4825,"It came up beside the buoy.","它在浮标旁边冒头了。"],
    [793450,2950,"Take a second reading.","再记录一次。"],
    [824500,3750,"This time, start on the left.","这次从左边数。"],
    [858725,4000,"Three close together, four apart.","三只靠得近，四只分散着。"],
    [915450,3550,"Still seven.","还是七只。"],
    [978825,4525,"A fishing boat is coming round the bend.","一艘渔船从拐弯处驶来。"],
    [1049125,3700,"Let's move back from the shore.","我们离岸边远一点。"],
    [1075350,4500,"The birds are following the wake.","鸟群正追着船尾的水波。"],
    [1177750,3550,"That's the last count for today.","今天就数到这里。"],
    [1228175,4100,"Don't forget the tripod.","别忘了三脚架。"]
  ];
  return [0,1].map(i=>{
    const time=t=>i?t:Math.round(t*24/25)+750;
    return exportTrack(notes.map(([start,duration,en,zh])=>({
      start:time(start),end:time(start+duration),a:[{body:i?zh:en}],b:[]
    })),i?"vtt":"srt");
  });
}

const samples = [
  "1\n00:00:00,800 --> 00:00:04,200\nWe set out before dawn.\n\n2\n00:00:04,600 --> 00:00:08,100\nBy first light, the lake was still.\n\n3\n00:00:08,500 --> 00:00:10,900\nThen a heron lifted off\n\n4\n00:00:10,900 --> 00:00:13,400\nand crossed the ridge.\n\n5\n00:00:14,000 --> 00:00:15,600\n[Wind in the reeds]\n\n6\n00:00:16,100 --> 00:00:19,900\nFor a moment, we saw two skies.",
  "WEBVTT\n\n00:01.250 --> 00:04.650\n天还没亮，我们就出发了。\n\n00:05.080 --> 00:08.500\n晨光初现，湖面静如镜。\n\n00:08.950 --> 00:13.850\n忽然，一只苍鹭振翅飞过山脊。\n\n00:16.550 --> 00:20.350\n那一刻，我们看到了两片天空。"
];

if(typeof module!=="undefined"&&module.exports)module.exports=Object.freeze({
  MAX_BYTES,clock,readTrack,estimateShift,estimateDrift,fitAnchors,timeRatios,ratioValue,
  weave,exportTrack,timingReport,selectIntervals,reviewFilters,clipWindows,windowsCSV,
  reviewBands,driftExample,samples
});
