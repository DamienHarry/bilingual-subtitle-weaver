/* Study exports are separate from the timing-exact SRT/VTT output. */
"use strict";
const StudyCards=((match,stamp)=>{
  const limit=32*1024*1024;
  const size=s=>{if(s.length>limit)throw Error("cardLimit");return s;};
  function example(delta=0){
    if(!Number.isInteger(delta)||Math.abs(delta)>500)throw Error("cardOption");
    const time=stamp(3500+delta);
    return [
      "1\n00:00:01,000 --> 00:00:03,000\nCan I borrow the blue bike?\n\n"+
      "2\n00:00:03,000 --> 00:00:04,000\nSure.\n\n"+
      "3\n00:00:04,000 --> 00:00:06,000\nBring it back by six.\n",
      "WEBVTT\n\n00:00:01.000 --> "+time+"\n蓝色那辆车能借我吗？\n\n"+
      time+" --> 00:00:06.000\n行。六点前还回来。\n"
    ];
  }
  function repeated(){
    return [
      "1\n00:00:10,000 --> 00:00:12,800\nI fixed the bell.\n\n"+
      "2\n00:00:13,000 --> 00:00:14,000\nThanks!\n\n"+
      "3\n00:00:15,000 --> 00:00:16,500\n[The bell rings]\n\n"+
      "4\n00:00:17,000 --> 00:00:18,000\nThanks!\n",
      "WEBVTT\n\n00:00:10.000 --> 00:00:11.500\n车铃\n\n"+
      "00:00:11.500 --> 00:00:12.800\n我修好了。\n\n"+
      "00:00:13.000 --> 00:00:14.000\n谢谢！\n\n00:00:17.000 --> 00:00:18.000\n多谢！\n"
    ];
  }
  function analyze(result,options={}){
    return match.solve(match.prepare(result,options),options.keep||[]);
  }
  const span=cues=>({start:Math.min(...cues.map(c=>c.start)),end:Math.max(...cues.map(c=>c.end))});
  const timings=cues=>cues.map(c=>[c.num,c.start,c.end]);
  function review(model){
    const {input,ways,keep,score,ambiguous,stable,plan,singles,margin}=model;
    const stableIds=new Set(stable.map(e=>e.g.id));
    const ties=[];
    let budget=0;
    for(const e of model.groups.values()){
      if(!e.uses||e.uses===ways)continue;
      const count=String(e.uses);
      budget+=count.length;
      if(budget>6000000)throw Error("cardLimit");
      ties.push({group:e.g.id,uses:count});
    }
    return {
      format:"subtitle-weaver/cards-1",unit:"ms",
      cues:[input.a.length,input.b.length],adjusted:{trimmed:input.trimmed,dropped:input.dropped,snapped:input.snapped},
      timeline:[timings(input.a),timings(input.b)],
      options:input.options,keep,sharedClock:input.clock,pairTime:input.pairTime,score,margin,
      ways:String(ways),stable:stable.length,choiceCues:ambiguous.map(c=>c.key),
      alternatives:ties,
      example:plan.map(e=>({group:e.g.id,stable:stableIds.has(e.g.id),overlap:e.g.ms,
        a:span(e.g.a),b:span(e.g.b)})),
      unpairedInExample:singles.map(c=>c.key),
      alwaysUnpaired:singles.filter(c=>c.unmatched===ways).map(c=>c.key)
    };
  }
  function json(model){return size(JSON.stringify(review(model),null,2)+"\n");}
  // A review can be shared without transferring the dialogue. Match exact
  // adjusted timelines, then recalculate every result from the local tracks.
  // Deliberately allow a translation edit that leaves cue timings unchanged.
  function restore(result,text){
    let saved;
    function valid(ok){if(!ok)throw Error("cardReport");}
    valid(typeof text==="string"&&text.length<=limit);
    try{saved=JSON.parse(text);}catch{throw Error("cardReport");}
    valid(saved?.format==="subtitle-weaver/cards-1"&&saved.unit==="ms");
    const {options,keep,timeline}=saved;
    valid(Array.isArray(timeline)&&timeline.length===2&&timeline.every(Array.isArray));
    valid(Number.isInteger(options?.max)&&Number.isInteger(options.gap));
    valid(Array.isArray(keep)&&keep.length<=match.limits.decisions&&
      keep.every(k=>typeof k==="string"&&k.length>0&&k.length<=32));
    const input=match.prepare(result,{max:options.max,gap:options.gap});
    for(const [i,cues] of [input.a,input.b].entries()){
      const rows=timeline[i];
      if(cues.length!==rows.length||!cues.every((cue,j)=>{
        const r=rows[j];
        return Array.isArray(r)&&r.length===3&&cue.num===r[0]&&cue.start===r[1]&&cue.end===r[2];
      }))throw Error("cardMismatch");
    }
    if(saved.adjusted?.dropped!==input.dropped)throw Error("cardMismatch");
    return match.solve(input,keep);
  }
  // Anki treats [sound:...], LaTeX and cloze markers specially. The only
  // HTML emitted by the exporter consists of our own fixed field markup.
  function escape(s){
    return s.replace(/[&<>"'\t\[\]{}\\]/g,c=>"&#"+c.charCodeAt(0)+";").replace(/\r\n?|\n/g,"<br>");
  }
  function field(side,cues,label){
    const ref=cues.map(c=>side+c.num).join(" + ")+" · "+stamp(cues[0].start);
    const tag=label?escape(label)+" · ":"";
    return "<span>"+cues.map(c=>escape(c.body)).join("<br>")+"</span><br><small>"+tag+ref+"</small>";
  }
  function anki(model,{flip=false,stableOnly=false,label=""}={}){
    if(typeof label!=="string"||label.length>80||/[\u0000-\u001f\u007f]/.test(label))throw Error("cardOption");
    label=label.trim();
    if(model.ways!==1n&&!stableOnly)throw Error("cardChoice");
    const entries=stableOnly?model.stable:model.plan;
    if(!entries.length)throw Error("cardEmpty");
    const lines=["#separator:Tab","#html:true","#columns:Front\tBack"];
    let units=0;
    for(const {g} of entries){
      const left=field("A",g.a,label),right=field("B",g.b,label);
      units+=left.length+right.length+2;
      if(units>limit)throw Error("cardLimit");
      lines.push(flip?right+"\t"+left:left+"\t"+right);
    }
    return size(lines.join("\n")+"\n");
  }
  return Object.freeze({analyze,review,json,restore,limit,anki,example,repeated,choices:match.choices,prepare:match.prepare,solve:match.solve});
})(...(typeof module!=="undefined"&&module.exports?[require("./phrase-matching.cjs"),require("./timing.cjs").clock]:
  [PhraseMatching,clock]));
if(typeof module!=="undefined"&&module.exports)module.exports=StudyCards;
