"use strict";
// The page outside the engine script is authored in place. Rebuild that
// script and both synthetic subtitle pairs from the Node timing module.
const fs=require("node:fs"),path=require("node:path");
const cards=require("./lib/cards.cjs");
const {driftExample,samples}=require("./lib/timing.cjs");
const read=name=>fs.readFileSync(path.join(__dirname,name),"utf8").replaceAll("\r\n","\n");
const page=read("index.html"),engine=read("lib/timing.cjs");
const pattern=/<script id="engine">[\s\S]*?<\/script>/g;
if((page.match(pattern)||[]).length!==1||/<\/script/i.test(engine))throw Error("Unexpected script boundary");
const output=page.replace(pattern,()=>'<script id="engine">\n'+engine+"</script>");
function write(name,content){
  const normalized=content.trimEnd()+"\n";
  if(process.argv.includes("--check")){
    if(read(name)!==normalized)throw Error("Run node build.cjs to refresh "+name);
  }else fs.writeFileSync(path.join(__dirname,name),normalized);
}
write("index.html",output);
for(const [name,pair] of [["watch",driftExample()],["lake",samples],["bike",cards.example()],["thanks",cards.repeated()]]){
  write("examples/"+name+"-en.srt",pair[0]);
  write("examples/"+name+"-zh.vtt",pair[1]);
}
