"use strict";
// The timing view is authored in index.html. Rebuild embedded modules,
// study view and synthetic fixtures without an HTML or JS bundler.
const fs=require("node:fs"),path=require("node:path");
const cards=require("./lib/cards.cjs");
const {driftExample,samples}=require("./lib/timing.cjs");
const read=name=>fs.readFileSync(path.join(__dirname,name),"utf8").replaceAll("\r\n","\n");
const page=read("index.html"),engine=read("lib/timing.cjs");
const pattern=/<script id="engine">[\s\S]*?<\/script>/g;
if((page.match(pattern)||[]).length!==1||/<\/script/i.test(engine))throw Error("Unexpected script boundary");
let output=page.replace(pattern,()=>'<script id="engine">\n'+engine+"</script>");
const blocks=[
  ["/* study styles */","/* end study styles */","study.css"],
  ["<!-- study pane -->","<!-- end study pane -->","study.html"],
  ['<script id="phraseEngine">',"</script>","phrase-matching.cjs"],
  ['<script id="cardsEngine">',"</script>","cards.cjs"],
  ['<script id="studyApp">',"</script>","study-ui.js"]
];
for(const [open,close,file] of blocks){
  const pos=output.indexOf(open),end=output.indexOf(close,pos);
  const body=read("lib/"+file).trimEnd();
  if(pos<0||pos!==output.lastIndexOf(open)||end<pos||body.toLowerCase().includes(close)||
      (file.endsWith(".css")&&/<\/style/i.test(body))||(file.endsWith("js")&&/<\/script/i.test(body)))
    throw Error("Unexpected boundary for "+file);
  output=output.slice(0,pos+open.length)+"\n"+body+"\n"+output.slice(end);
}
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
