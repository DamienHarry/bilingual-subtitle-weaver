#!/usr/bin/env node
"use strict";
const fs=require("node:fs");
const core=require("./lib/timing.cjs");

const help=[
  "Usage: node weave.cjs A.srt B.vtt [options]",
  "",
  "Review two UTF-8 subtitle tracks without uploading them. A is fixed.",
  "Default: print timing counts as JSON, with no dialogue or filenames.",
  "",
  "--shift MS             Integer offset added to B after scaling",
  "--scale N/D            B time multiplier ("+core.timeRatios.join(", ")+")",
  "--auto offset|drift    Estimate and apply one supported model, or stop",
  "--anchors A1,B1,A2,B2  Fit two matching cue pairs by 1-based file order",
  "--snap MS              Snap B edges to A within 0–500 ms",
  "--format TYPE          summary, timing, srt, vtt or clips",
  "--flip                 Put B on top in SRT or VTT",
  "--filter NAME          Required for clips. "+core.reviewFilters.join(", "),
  "--pad MS               Extend each selected clip by 0–5000 ms per side",
  "-o FILE                Create a new file. Never replace an existing path",
  "--                     Treat all following arguments as paths",
  "",
  "Use one alignment mode. --scale and --shift may be combined.",
  "Exit 0 for success, 1 for uncertain alignment or empty clips, 2 for errors."
].join("\n")+"\n";

const messages={
  args:"Check the options and file count. Use --help.",
  conflict:"Choose manual settings, --auto or --anchors.",
  file:"Cannot read an input. Choose a regular subtitle file.",
  size:"An input or the merged output exceeds its limit.",
  encoding:"Use UTF-8 SRT or WebVTT files.",
  output:"Cannot create this output. Use a new writable path.",
  rate:"Use a supported time scale or valid anchor pairs.",
  anchors:"Choose two increasing cue pairs in the input files.",
  uncertain:"No clear timing estimate. Check the tracks or set the alignment manually.",
  noClips:"No intervals match the selected filter.",
  collapse:"A cue is too short for the selected time scale.",
  overflow:"An adjusted time exceeds the 100-hour limit.",
  beforeZero:"All adjusted cues end before the start.",
  crowded:"Too many simultaneous cues."
};
function check(ok,code="args"){if(!ok)throw Error(code);}
function integer(raw,low,high){
  check(typeof raw==="string"&&/^[+-]?\d{1,10}$/.test(raw));
  const n=Number(raw);
  check(n>=low&&n<=high);
  return n;
}
function options(args){
  const files=[],values=new Map();
  let literal=false;
  for(let i=0;i<args.length;i++){
    const name=args[i];
    if(!literal&&name==="--"){literal=true;continue;}
    if(literal||!name.startsWith("-")){files.push(name);continue;}
    check(["--shift","--scale","--auto","--anchors","--snap","--format","--flip","--filter","--pad","-o"].includes(name));
    check(!values.has(name));
    if(name==="--flip"){values.set(name,true);continue;}
    const value=args[++i];
    check(value&&!value.startsWith("--")&&value!=="-o");
    values.set(name,value);
  }
  check(files.length===2);
  const has=name=>values.has(name);
  const format=values.get("--format")??"summary",auto=values.get("--auto");
  check(["summary","timing","srt","vtt","clips"].includes(format));
  check(!has("--flip")||format==="srt"||format==="vtt");
  check(format==="clips"?core.reviewFilters.includes(values.get("--filter")):!has("--filter")&&!has("--pad"));
  check(!auto||["offset","drift"].includes(auto));
  check(Number(has("--shift")||has("--scale"))+Number(!!auto)+Number(has("--anchors"))<=1,"conflict");
  const anchors=has("--anchors")?values.get("--anchors").split(",").map(x=>integer(x,1,12000)):null;
  check(!anchors||anchors.length===4,"anchors");
  return {files,format,auto,anchors,flip:has("--flip"),output:values.get("-o"),filter:values.get("--filter"),
    scale:core.ratioValue(values.get("--scale")??"1"),offset:integer(values.get("--shift")??"0",-359999999,359999999),
    tolerance:integer(values.get("--snap")??"0",0,500),pad:integer(values.get("--pad")??"0",0,5000)};
}

function read(file){
  let fd,data;
  try{
    fd=fs.openSync(file,fs.constants.O_RDONLY|(fs.constants.O_NONBLOCK||0));
    const st=fs.fstatSync(fd);
    check(st.isFile(),"file");
    check(st.size<=core.MAX_BYTES,"size");
    data=Buffer.alloc(st.size);
    for(let offset=0;offset<data.length;){
      const count=fs.readSync(fd,data,offset,data.length-offset,null);
      check(count>0,"file");offset+=count;
    }
    check(!fs.readSync(fd,Buffer.alloc(1),0,1,null),"file");
  }catch(err){throw Error(err.message==="size"?"size":"file");}
  finally{if(fd!==undefined)fs.closeSync(fd);}
  let text;
  try{text=new TextDecoder("utf-8",{fatal:true}).decode(data);}
  catch{throw Error("encoding");}
  return core.readTrack(text).cues;
}

async function render(opts){
  const [a,b]=opts.files.map(read);
  let config={scale:opts.scale,offset:opts.offset};
  let estimate;
  if(opts.anchors)config=core.fitAnchors(a,b,opts.anchors);
  if(opts.auto){
    const s=opts.auto==="drift"?await core.estimateDrift(a,b):core.estimateShift(a,b);
    check(s,"uncertain");
    config={scale:s.scale??1,offset:s.offset};
    estimate={mode:opts.auto,...s};
  }
  config.tolerance=opts.tolerance;
  const result=core.weave(a,b,config);
  switch(opts.format){
    case "srt":
    case "vtt":return core.exportTrack(result.segments,opts.format,opts.flip);
    case "clips":return core.windowsCSV(core.clipWindows(result.segments,opts.filter,opts.pad).windows);
    case "timing":return JSON.stringify(core.timingReport(result,config),null,2)+"\n";
    case "summary":return JSON.stringify({format:"subtitle-weaver-counts/1",unit:"ms",
      adjustmentB:config,estimate,cues:[a.length,b.length],intervals:result.segments.length,
      counts:result.counts,stats:result.stats},null,2)+"\n";
  }
}
async function main(args){
  if(args.length===1&&args[0]==="--help"){process.stdout.write(help);return;}
  const opts=options(args),body=await render(opts);
  if(!opts.output){process.stdout.write(body);return;}
  try{fs.writeFileSync(opts.output,body,{encoding:"utf8",flag:"wx",mode:0o600});}
  catch{throw Error("output");}
}
if(require.main===module)main(process.argv.slice(2)).catch(err=>{
  const code=err.message;
  const text=Object.hasOwn(messages,code)?messages[code]:"Invalid subtitle data. Check cue order, times and text.";
  process.stderr.write("Subtitle Weaver · "+text+"\n");
  process.exitCode=["uncertain","noClips"].includes(code)?1:2;
});
module.exports={options,render};
