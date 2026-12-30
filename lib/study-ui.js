"use strict";
// The surrounding page owns the tracks, timing edits and file read serial.
// Only build the phrase graph when its view is opened.
function setupStudy(){
  const S=StudyCards,pick=(en,cn)=>zh?cn:en;
  const words={
    timingMode:["Timing","时间轴"],cards:["Study cards","学习卡片"],jump:["Make study cards →","用当前字幕制卡 →"],
    title:["Pair subtitles for Anki","把双语字幕做成 Anki 卡片"],
    intro:["Review the phrases that timing alone cannot settle. Practise here or export a TSV file.","找出仅凭时间难以配对的台词，逐句核对、试背，再导入 Anki。"],
    load:["Open two tracks","打开两份字幕"],clear:["Clear","清空"],bike:["Borrow a bike","借自行车"],
    repeat:["Two thank-yous","两句谢谢"],lake:["At the lake","湖边对话"],
    timing:["Adjust timing","校准时间轴"],saveA:["↓ A · SRT","↓ A 轨 SRT"],saveCase:["↓ B · VTT","↓ B 轨 VTT"],
    waiting:["Choose a sample or drop two UTF-8 subtitle files together. You can also paste them in Timing.","选择示例，或同时拖入两份 UTF-8 字幕。也可在时间轴界面分别粘贴。"],
    boundary:["Move the cut in B","调整 B 轨分界"],zero:["Middle","正中"],
    undo:["Undo","撤销"],unlock:["Clear locks","全部解锁"],more:["Show more","显示更多"],
    limits:["Locking a choice recalculates the whole sequence. The cost is the change in the best total overlap.","锁定后重新计算整段对话。损失表示锁定后全局最优的重叠总分减少了多少。"],
    practice:["Try a card","试背"],flip:["Swap sides","交换正反面"],answer:["Show answer","查看答案"],
    previous:["← Back","← 上一张"],next:["Next →","下一张 →"],
    anki:["↓ Anki TSV","↓ Anki 表格"],json:["↓ Pairs JSON","↓ 配对 JSON"],
    import:["Import into Anki","如何导入 Anki"],
    resume:["Resume from a pairs JSON","从配对 JSON 恢复进度"],
    resumeHow:["Load the same two tracks with the same timing adjustments first. Only the grouping rules and locks will be restored. The JSON can verify cue times and numbers, but cannot check the dialogue. Confirm the lesson yourself.","请先打开同一课的两份字幕并还原时间校准。仅恢复分组规则与锁定。JSON 能核对时间和编号，无法核对台词，请自己确认课程。"],
    pickReview:["Open pairs JSON","打开配对 JSON"],applyReview:["Replace rules and locks","替换规则与锁定"],
    cancelReview:["Cancel","取消"],cardReport:["Choose a valid Subtitle Weaver pairs JSON.","请选择有效的字幕配对 JSON。"],
    cardMismatch:["Adjusted cue times or numbers differ. Check both tracks and the timing settings.","校准后的时间或编号不一致。请检查两份字幕和时间轴设置。"],
    restored:["Rules and locks restored. Recheck the text before importing into Anki.","已恢复规则与锁定。请在导入 Anki 前重新核对台词。"],
    howAnki:["In Anki Desktop, choose File → Import. Use a Basic note type, tab separator and HTML enabled. Map the first column to Front and the second to Back. Inspect the preview before importing.","在 Anki 桌面版选择「文件 → 导入」。使用基础笔记类型和制表符分隔，允许 HTML。第一列映射到正面，第二列映射到背面，导入前检查预览。"],
    importNote:["Cards include the subtitle text, cue numbers and start times. Use a distinct label per lesson so repeated phrases at the same time in another file stay separate. Reuse that label when updating. Check Anki’s duplicate policy before replacing notes.","卡片含台词、编号和起始时间。每课使用不同的标签，避免不同文件中恰好同位置的相同台词被合并。更新时沿用原标签，替换笔记前检查 Anki 的重复项处理选项。"],
    lesson:["Lesson label (optional)","课程标签（可选）"],index:["Review every cue","逐条核对"],show:["Filter","筛选"],
    prevPage:["← Previous","← 上一页"],nextPage:["Next →","下一页 →"],search:["Text or cue ID","台词或编号"],
    all:["All","全部"],choice:["Tied","待定"],single:["Unpaired","未配对"],fixed:["Stable","一致"],locked:["Locked","已锁定"],
    rules:["Pairing rules","分组规则"],maximum:["Max cues per side","每侧最多条数"],gap:["Max pause","最大停顿"],
    scope:["Each group has just one cue on at least one side. Every joined fragment must overlap that cue. Timing and rule changes clear your locks.","一侧只能有一条字幕，另一侧可合并连续的多条，每条都必须与对侧有时间交集。修改时间轴或分组规则会清空锁定。"],
    method:["What does “stable” mean?","怎样算「一致」？"],
    scoring:["Groups stay in order, without reusing cues. A plan scores the sum of A/B intersections inside its groups, in milliseconds. With overlapping cues on one track, the same instant can count more than once. The bilingual percentage counts each visible instant once.","配对顺序与时间轴一致，每条字幕只用一次。总分是组内所有 A/B 交集的毫秒数之和。同轨字幕同时出现时，同一毫秒可能多次计分。双语覆盖率按有字幕的播放时长计算，每毫秒只计一次。"],
    ties:["Stable groups occur in every highest-scoring plan under the current rules and locks. A lead measures the score difference to the next distinct plan. Even a unique best plan may pair the wrong words. Judge the meaning yourself.","「一致」表示在当前规则与锁定条件下，所有最优方案都包含这一组。「领先」表示得分与次优方案的差值。即使只有一个最优方案，也请核对语义。"],
    singleNote:["Ties show one possible deck. An unpaired cue in that preview may be paired in another equally good plan. The JSON contains times, choices and original cue positions, without subtitle text, lesson labels or file names.","存在并列时只预览其中一个方案，预览中落单的台词在其他并列方案里可能有配对。JSON 只记录时间、选择和字幕原序号，不含台词、课程标签或文件名。"],
    pairPlease:["Select exactly two subtitle files together.","请同时选择两份字幕文件。"],
    cardLimit:["The card limits were reached. Try one cue per side or a shorter section. The timing view can still be used.","超出制卡规模限制。请尝试每侧一条，或缩短片段。时间轴仍可使用。"],
    cardPin:["This choice conflicts with an existing lock. Unlock it and try again.","此选择与已有锁定冲突。请先解除相关锁定。"],
    cardOption:["Check the grouping rules or remove control characters from the lesson label.","请检查分组参数，或删除课程标签里的控制字符。"],
    cardEmpty:["No paired cues to export.","没有可导出的配对。"],cardChoice:["Resolve the ties first.","请先处理并列选择。"],
    problem:["Unable to verify the pairings. Reload the files or use a shorter section.","无法验证配对，请重新导入或尝试更短的片段。"]
  };
  const w=k=>pick(...words[k]);
  const set=(id,text)=>{$(id).textContent=text;};
  const press=(item,value)=>item.setAttribute("aria-pressed",String(value));
  const show=(id,value)=>{$(id).hidden=!value;};
  const btn=(label,action,cls)=>{
    const button=el("button",cls,label);button.type="button";button.onclick=action;return button;
  };
  const phrase=cues=>cues.map(c=>c.body).join("\n");
  const count=n=>{const s=String(n);return s.length<9?s:pick(s.length+" digits",s.length+" 位数");};
  const fmt=n=>n.toLocaleString(zh?"zh-CN":"en-US");
  const ms=n=>fmt(n)+" ms";
  const label=(n,en,cn)=>zh?fmt(n)+cn:fmt(n)+" "+en+(n===1?"":"s");
  const bodyLimit=str=>str.length>350?str.slice(0,347)+"…":str;
  // Give long, scrollable subtitles their own keyboard stop when needed.
  const reading=new ResizeObserver(entries=>{
    for(const {target} of entries)target.tabIndex=target.scrollHeight>target.clientHeight+1?0:-1;
  });
  function observeLines(){
    reading.disconnect();
    for(const line of $("studyView").querySelectorAll("#focusText,.choiceLine,#frontText,#backText"))reading.observe(line);
  }
  const active=()=>!$("studyView").hidden;
  let model=null,source=null,rules="",focus="",offered=null,lesson=null,fail=null;
  let candidate=null,reviewToken=0,notice="";
  let position=0,reverse=false,revealed=false,optionCount=8,offset=0,allRows=[];
  const pageSize=14;
  function localize(){
    document.querySelectorAll("[data-c]").forEach(n=>{n.textContent=w(n.dataset.c);});
    set("studyTitle",w("title"));
    $("cueQuery").placeholder=w("search");$("cueQuery").setAttribute("aria-label",w("search"));
    const previous=$("cueFilter").value||"all";
    $("cueFilter").replaceChildren();
    for(const name of ["all","choice","single","fixed","locked"]){
      const option=el("option",null,w(name));option.value=name;$("cueFilter").append(option);
    }
    $("cueFilter").value=previous;
    press($("toCards"),active());press($("toWeave"),!active());
    for(const [key,id] of [["bike","caseBike"],["lake","caseLake"],["thanks","caseRepeat"]])
      press($(id),lesson?.key===key);
    for(const id of ["saveA","caseSave"])show(id,lesson);
  }
  function message(err,prefix=""){
    const detail=Object.hasOwn(words,err.message)?w(err.message):prefix?issue(err):w("problem");
    set("studyError",prefix+detail);show("studyError",true);
  }
  function forget(){
    cancelReview();$("restoreHelp").open=false;
    reading.disconnect();
    model=offered=null;focus="";position=offset=0;allRows=[];revealed=false;optionCount=8;
    $("cueQuery").value="";$("cueFilter").value="all";$("allOptions").open=false;
    for(const id of ["cardTracks","topChoices","otherChoices","cardLocks","cueRows","cardStats",
        "cardLabel","cardHeadline","cardDescription","focusTitle","focusText","whyHere","frontText","backText",
        "faceIndex","faceStatus","frontTime","backTime","saveHint","checkGroup","indexNote","cardTrackHint",
        "cueRange","moreOptions","sceneStart","sceneEnd","splitTime"])$(id).replaceChildren();
    for(const id of ["getAnki","getStable","getGroups","cardPrev","cardNext","showAnswer"])$(id).disabled=true;
    show("studyContent",false);
  }
  const ruleKeyNow=()=>JSON.stringify([result&&config,$("groupSize").value,$("groupGap").value]);
  function sync(){
    const changed=source?.[0]!==tracks[0]||source?.[1]!==tracks[1];
    const ruleKey=ruleKeyNow();
    if(changed||ruleKey!==rules||!result)forget();
    if(changed){
      source=tracks.slice();$("lessonKey").value="";$("ankiHelp").open=false;
      if(!demo||lesson?.track!==tracks[0]){
        const lake=demo&&tracks[0]?.name==="lake-en.srt";
        lesson=lake?{key:"lake",pair:samples,track:tracks[0]}:null;
      }
    }
    rules=ruleKey;
    localize();
    set("studyError","");show("studyError",false);
    show("studyWaiting",!result);
    if(!active())return;
    if(fail){
      if(fail.busy){set("studyWaiting",t("reading"));return;}
      message(fail.error,fail.prefix);
    }
    if(!result){
      if(tracks.every(Boolean)&&$("error").textContent){
        set("studyError",$("error").textContent);show("studyError",true);
      }
      return;
    }
    try{
      if(!model){
        model=S.analyze(result,{max:Number($("groupSize").value),gap:Number($("groupGap").value)});
        allRows=Array.from(model.byCue.values()).sort((a,b)=>a.cue.start-b.cue.start||a.key.charCodeAt(0)-b.key.charCodeAt(0)||a.cue.num-b.cue.num);
        const initial=lesson?.key==="bike"?"A2":lesson?.key==="thanks"?"A2":lesson?.key==="lake"?"A3":"";
        focus=model.byCue.has(initial)?initial:model.ambiguous[0]?.key||model.plan[0]?.g.keys[0]||allRows[0].key;
        setPosition();
      }
      display();
    }catch(err){forget();message(err);}
  }
  function currentBike(){
    return lesson?.key==="bike"&&config.scale===1&&config.offset===0&&!config.tolerance;
  }
  function demoPair(key,delta=0,reset=true){
    fail=null;
    if(reset){$("groupSize").value="3";$("groupGap").value="750";reverse=false;}
    if(key==="lake"){loadExample();return;}
    serial++;demo=true;flip=false;
    const pair=key==="bike"?S.example(delta):S.repeated();
    tracks=pair.map((str,i)=>({...readTrack(str),name:key+(i?"-zh.vtt":"-en.srt")}));
    lesson={key,pair,delta,track:tracks[0]};
    defaults(false);run();
  }
  function clear(){
    fail=null;reverse=false;
    $("cardFiles").value="";$("lessonKey").value="";$("clear").click();
  }
  async function read(fileList){
    const files=Array.from(fileList);
    if(!files.length)return;
    clear();
    const token=++serial;
    let prefix="";
    fail={busy:true};sync();
    try{
      if(files.length!==2)throw Error("pairPlease");
      const batch=[];
      for(const [i,file] of files.entries()){
        prefix=i?"B · ":"A · ";
        if(file.size>MAX_BYTES)throw Error("size");
        const data=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
        batch.push([i,{...readTrack(data),name:file.name}]);
      }
      if(token!==serial)return;
      fail=null;
      accept(batch);
    }catch(error){
      if(token!==serial)return;
      fail={error,prefix};sync();
    }
  }
  function open(on,scroll=true){
    show("weaveView",!on);show("studyView",on);
    if(!on&&fail){serial++;fail=null;}
    sync();
    if(scroll)window.scrollTo({top:0,behavior:"instant"});
  }
  function start(){
    const deep=/^#(cards|earlier|later|thanks|joined)(-zh)?$/.exec(location.hash);
    if(!deep)return false;
    zh=Boolean(deep[2]);open(true,false);
    const key=deep[1];
    demoPair(key==="joined"?"lake":key==="thanks"?key:"bike",key==="earlier"?-1:key==="later"?1:0);
    return true;
  }
  function savePair(i){
    if(!lesson)return;
    save(lesson.pair[i],i?"text/vtt;charset=utf-8":"application/x-subrip;charset=utf-8",
      lesson.key+(i?"-zh.vtt":"-en.srt"));
  }
  function headline(){
    const {input,margin,ways,stable,plan,keep,score}=model;
    const tied=ways>1n;
    const ratio=100*result.stats.pairedMs/result.stats.showMs;
    const cover=(ratio===100?"100":ratio>99.94?"<100":ratio>0&&ratio<.05?"<0.1":String(+ratio.toFixed(1)))+"%";
    const groups=label(plan.length,"card"," 张卡");
    const notes=keep.length?[label(keep.length,"lock"," 项锁定")]:[];
    for(const [key,en,cn] of [["trimmed","trimmed"," 条裁剪"],["dropped","dropped"," 条移除"],["snapped","snapped"," 条吸附"]]){
      if(input[key])notes.push(zh?input[key]+cn:input[key]+" "+en);
    }
    if(config.scale!==1||config.offset)notes.push("B × "+(+config.scale.toFixed(6))+" "+(config.offset>=0?"+":"−")+ms(+Math.abs(config.offset).toFixed(1)));
    set("cardLabel",[pick("A / B  •  PHRASE REVIEW","A / B  •  分组检查"),...notes].join("   ·   "));
    let title=tied?pick(count(ways)+" equally good pairings",count(ways)+" 种分组并列"):
      plan.length?pick(groups+" in the best plan","当前方案有 "+groups):pick("No pairs to study","当前没有可配对的台词");
    let hint=tied?pick("Select a cue to see its alternatives. Resolve the ties before saving a complete deck.","选择待定台词，核对不同分组。解决并列后即可导出完整卡组。"):
      plan.length?pick("Check the meaning of each pair before you export. Select a cue below to compare alternatives.","导出前请核对译文。点选下方台词，可以比较其他配对。"):
      pick("Check your locks and timing. Each pair needs some time on screen together.","检查锁定条件和时间轴。配对的两句字幕必须同时出现过。");
    if(currentBike()&&input.options.max>1&&!keep.length){
      title=pick("Where does “Sure.” belong?","“Sure.” 应该跟哪一句？");
      hint=tied?pick("Both tracks are visible for all five seconds. The two best plans put “Sure.” on different cards.",
        "这 5 秒里双语一直同屏。两种最优分组的得分相同，却把 “Sure.” 放到了不同卡片上。"):
        pick("One millisecond broke the tie. Try the other side of the cut. The dialogue stays the same.",
          "移动 1 毫秒就打破了平局。试试向另一侧移动，台词没变，配对却反转了。");
    }else if(lesson?.key==="thanks"&&!keep.length){
      hint=pick("The same “Thanks!” appears twice. Confirm both translations. The bell cue has no translation.",
        "两句 “Thanks!” 的译法不同，用编号与时间把它们区分开。铃声单独出现，没有译文。");
    }
    set("cardHeadline",title);set("cardDescription",hint);
    $("cardStats").replaceChildren();
    for(const [n,text] of [[cover,pick("Bilingual","双语覆盖")],[count(ways),pick("Best plans","最优方案")],
        [margin===null?"—":ms(margin),pick("Lead","领先")],[fmt(stable.length),pick("Stable cards","一致卡片")]]){
      const div=el("div");div.append(el("strong",null,n),el("span",null,text));$("cardStats").append(div);
    }
    show("divider",currentBike());
    if(currentBike()){
      for(const [i,id] of ["earlierOne","equalSplit","laterOne"].entries())press($(id),lesson.delta===i-1);
      set("splitTime",clock(3500+lesson.delta));
    }
    set("cardTrackHint",pick("Plan score ","方案总分 ")+ms(score)+" · "+
      pick("Select a cue to compare","点选任一句比较"));
  }
  function timeline(){
    const {a,b}=model.input,target=model.byCue.get(focus).cue;
    let lo=Infinity,hi=0;
    for(const list of [a,b])for(const c of list){lo=Math.min(lo,c.start);hi=Math.max(hi,c.end);}
    if(hi-lo>18500){
      const extra=Math.max(1800,Math.floor((14000-target.end+target.start)/2));
      lo=Math.max(lo,target.start-extra);hi=Math.min(hi,target.end+extra);
    }
    set("sceneStart",clock(lo));set("sceneEnd",clock(hi));$("cardTracks").replaceChildren();
    for(const [side,cues] of [["A",a],["B",b]]){
      const row=el("div","cardTrack"),space=el("div","trackSpace");
      row.append(el("b",null,side),space);$("cardTracks").append(row);
      // Keep separate lanes for simultaneous cues. A dense passage can
      // always be navigated using the searchable chronological index.
      const ends=[];
      let omitted=false;
      const visible=cues.filter(c=>c.start<hi&&c.end>lo);
      if(focus[0]===side&&visible.length>20){
        const at=visible.indexOf(target);
        visible.splice(0,Math.max(0,at-10));
        omitted=true;
      }
      for(const cue of visible.slice(0,28)){
        const key=side+cue.num;
        let lane=ends.findIndex(n=>n<=cue.start);
        if(lane<0)lane=ends.length;
        if(lane>=3&&key!==focus){omitted=true;continue;}
        ends[lane]=cue.end;
        const start=(Math.max(lo,cue.start)-lo)/(hi-lo)*100;
        const width=(Math.min(hi,cue.end)-lo)/(hi-lo)*100-start;
        const title=key+" · "+clock(cue.start)+" – "+clock(cue.end)+" · "+bodyLimit(cue.body);
        const button=btn("",()=>select(key,false,"scene"),width<11?"brief tiny":width<17?"brief":"");
        press(button,key===focus);
        button.title=title;
        button.setAttribute("aria-description",clock(cue.start)+" – "+clock(cue.end));
        button.dataset.cue=key;
        button.append(el("b",null,key)," ",el("span",null,bodyLimit(cue.body)));
        button.style.left=start+"%";button.style.width="max(1px, calc("+width+"% - 3px))";
        button.style.top=lane*46+"px";space.append(button);
      }
      if(visible.length>28||omitted)row.firstChild.textContent=side+"…";
      space.style.height=Math.max(1,ends.length)*46-3+"px";
    }
  }
  function setPosition(){
    const chosen=model.byCue.get(focus)?.chosen;
    position=chosen?model.plan.indexOf(chosen):0;
    revealed=false;
  }
  function select(key,scroll=false,origin=""){
    if(!model?.byCue.has(key))return;
    focus=key;offered=null;optionCount=8;$("allOptions").open=false;
    setPosition();
    display();
    if(scroll){
      $("focusTitle").focus({preventScroll:true});
      $("placement").scrollIntoView({block:"start"});
    }else if(origin==="scene"){
      $("cardTracks").querySelector('[data-cue="'+key+'"]')?.focus({preventScroll:true});
    }
  }
  function lock(next){
    try{
      const updated=S.solve(model.input,next);
      cancelReview();
      model=updated;offered=null;optionCount=8;$("allOptions").open=false;
      allRows=allRows.map(c=>model.byCue.get(c.key));offset=0;
      setPosition();display();
      $("focusTitle").focus({preventScroll:true});
    }catch(err){message(err);}
  }
  const remove=id=>lock(model.keep.filter(x=>x!==id));
  function choiceBox(option){
    const {id,g,loss,uses}=option,locked=model.keep.includes(id);
    const box=el("article","choiceBox"+(locked?" fixedChoice":""));
    const head=el("div","bar"),cost=el("div","cost");
    const title=g?id:pick("Leave "+id+" out",id+" 不配对");
    const action=btn(locked?pick("Unlock","解锁"):pick("Lock","锁定"),
      ()=>locked?remove(id):lock([...model.keep,id]),locked?"":"main");
    action.dataset.group=id;action.setAttribute("aria-label",action.textContent+" · "+title);
    head.append(el("h3",null,title),action);
    cost.append(el("b",loss?"lost":"",loss?pick("Lose ","损失 ")+ms(loss):
      locked?w("locked"):uses===model.ways?pick("All best plans","所有最优方案"):pick("Tied for best","并列最优")),
      el("span",null,g?pick("Group ","本组 ")+ms(g.ms):pick("No study card","不生成卡片")));
    if(uses&&model.ways>1n)cost.append(el("span",null,count(uses)+" / "+count(model.ways)));
    box.append(head,cost);
    if(g)for(const [side,cues] of [["A",g.a],["B",g.b]]){
      const line=el("div","choiceLine");
      const body=el("span",null,phrase(cues));body.dir="auto";
      line.append(el("span","tag "+side.toLowerCase(),side),body);
      box.append(line);
    }
    return box;
  }
  function remaining(){
    $("otherChoices").replaceChildren(...offered.slice(2,2+optionCount).map(choiceBox));
    show("nextOptions",2+optionCount<offered.length);observeLines();
  }
  function choices(){
    const item=model.byCue.get(focus),{cue,pin}=item;
    if(!offered)offered=S.choices(model,focus);
    set("focusTitle",pick("Review ","核对 ")+focus);
    set("focusText",cue.body);
    set("whyHere",[clock(cue.start)+" – "+clock(cue.end),w(pin?"locked":item.state),label(offered.length,"option"," 个选择")].join(" · "));
    $("topChoices").replaceChildren(...offered.slice(0,2).map(choiceBox));
    const extra=offered.length-2;
    show("allOptions",extra>0);
    set("moreOptions",extra>0?pick("Other options","其他选择")+" ("+extra+")":"");
    $("otherChoices").replaceChildren();
    if(extra>0&&$("allOptions").open)remaining();
    $("cardUndo").disabled=$("cardUnlock").disabled=!model.keep.length;
    $("cardLocks").replaceChildren();
    // Keep long lock lists bounded. Every lock is also reachable via the index.
    for(const id of model.keep.slice(-10)){
      const cancel=btn(id+" ×",()=>remove(id));cancel.setAttribute("aria-label",pick("Unlock ","解除 ")+id);
      $("cardLocks").append(cancel);
    }
    if(model.keep.length>10)$("cardLocks").append(el("span","meta",pick("Last 10 locks","显示最近 10 项")));
  }
  function practice(){
    const item=model.plan[position];
    const tied=model.ways>1n;
    const uncertain=item&&item.uses!==model.ways;
    press($("cardFlip"),reverse);
    $("cardFlip").disabled=!item;
    $("cardFace").classList.toggle("previewChoice",!!uncertain);
    set("faceIndex",item?fmt(position+1)+" / "+fmt(model.plan.length):"0 / 0");
    set("faceStatus",item?(uncertain?pick("One possible pairing","并列方案预览"):item.fixed?w("locked"):w("fixed")):"");
    $("cardPrev").disabled=position<1;$("cardNext").disabled=position+1>=model.plan.length;
    $("checkGroup").disabled=!item;set("checkGroup",item?.g.id||"—");
    set("frontText",item?phrase(reverse?item.g.b:item.g.a):w("cardEmpty"));
    const marker=(side,cues)=>cues.map(c=>side+c.num).join(" + ")+" · "+clock(cues[0].start);
    const sides=item?[marker("A",item.g.a),marker("B",item.g.b)]:["",""];
    set("frontTime",sides[+reverse]);set("backTime",sides[+!reverse]);
    set("backText",item&&revealed?phrase(reverse?item.g.a:item.g.b):"");
    show("answerBox",item&&revealed);show("showAnswer",item&&!revealed);$("showAnswer").disabled=!item;
    $("getAnki").disabled=!item||tied;
    const partial=tied&&model.stable.length>0;
    show("getStable",partial);$("getStable").disabled=!partial;
    set("getStable",pick("↓ Stable only","↓ 仅导出一致项")+" ("+model.stable.length+")");
    $("getGroups").disabled=false;
    const direction=reverse?pick("B on front","B 轨为正面"):pick("A on front","A 轨为正面");
    let note=!item?w("cardEmpty"):direction+" · "+(tied?
      (zh?model.ambiguous.length+" 条字幕待定。锁定分组后再导出完整卡组。":model.ambiguous.length+" cues are tied. Lock a choice before exporting the full deck."):
      label(model.plan.length,"card"," 张卡")+" · "+(zh?model.singles.length+" 条未配对":model.singles.length+" unpaired"));
    set("saveHint",note+" "+pick("JSON omits the text.","JSON 不含台词。"));
  }
  function showReview(){
    const note=$("restoreNote");
    note.dataset.problem=String(!!notice&&!["reading","restored"].includes(notice));
    show("applyReview",candidate);show("cancelReview",candidate);
    if(candidate){
      const {max,gap}=candidate.input.options;
      note.textContent=pick("Timings match","时间一致")+" · "+label(candidate.keep.length,"lock"," 项锁定")+
        " · "+w("maximum")+" "+max+" · "+w("gap")+" "+ms(gap)+
        pick(". Check you have the right lesson before replacing your choices.","。请确认课程无误，再替换当前选择。");
    }else note.textContent=notice==="reading"?t("reading"):notice?w(notice):"";
    show("restoreNote",!!note.textContent);
  }
  function cancelReview(){
    reviewToken++;candidate=null;notice="";$("reviewFile").value="";showReview();
  }
  async function readReview(file){
    if(!file||!model)return;
    cancelReview();
    const id=reviewToken;
    notice="reading";showReview();
    try{
      if(file.size>S.limit)throw Error("cardLimit");
      const text=new TextDecoder("utf-8",{fatal:true}).decode(await file.arrayBuffer());
      if(id!==reviewToken)return;
      candidate=S.restore(result,text);
      notice="";
    }catch(err){
      if(id!==reviewToken)return;
      notice=Object.hasOwn(words,err.message)?err.message:"cardReport";
    }
    showReview();
  }
  function apply(){
    if(!candidate)return;
    model=candidate;cancelReview();notice="restored";
    const {max,gap}=model.input.options;
    $("groupSize").value=String(max);
    const picker=$("groupGap");
    picker.querySelector("option[data-temp]")?.remove();
    if(!Array.from(picker.options).some(o=>o.value===String(gap))){
      const custom=el("option",null,ms(gap));custom.dataset.temp="true";custom.value=String(gap);
      picker.append(custom);
    }
    picker.value=String(gap);
    rules=ruleKeyNow();
    allRows=allRows.map(r=>model.byCue.get(r.key));
    offset=0;$("cueQuery").value="";$("cueFilter").value="all";
    select(model.ambiguous[0]?.key||focus);
  }
  function download(kind){
    if(!model)return;
    try{
      if(kind==="json")save(S.json(model),"application/json","subtitle-pairs.json");
      else{
        const stableOnly=kind==="stable";
        const data=S.anki(model,{flip:reverse,stableOnly,label:$("lessonKey").value});
        save(data,"text/tab-separated-values;charset=utf-8",stableOnly?"study-stable.tsv":"study-cards.tsv");
      }
      show("studyError",false);
    }catch(error){message(error);$("studyError").scrollIntoView({block:"center"});}
  }
  function index(){
    if(!model)return;
    const name=$("cueFilter").value;
    const query=$("cueQuery").value.toLowerCase().trim();
    const rows=allRows.filter(item=>(name==="all"||name===item.state||(name==="locked"&&item.pin))&&
      (!query||item.key.toLowerCase().includes(query)||item.cue.body.toLowerCase().includes(query)));
    if(offset>=rows.length)offset=Math.max(0,Math.floor((rows.length-1)/pageSize)*pageSize);
    $("cueRows").replaceChildren();
    const end=Math.min(offset+pageSize,rows.length);
    for(const item of rows.slice(offset,end)){
      const {cue,key}=item;
      const row=btn("",()=>select(key,true),item.state==="choice"?"pickChoice":"");
      press(row,key===focus);row.dataset.key=key;
      const body=el("span",null,bodyLimit(cue.body));body.dir="auto";
      row.append(el("b","tag "+key[0].toLowerCase(),key),body,el("small",null,w(item.pin?"locked":item.state)));
      row.title=clock(cue.start)+" – "+clock(cue.end)+" · "+bodyLimit(cue.body);
      $("cueRows").append(row);
    }
    $("cuePrev").disabled=!offset;$("cueNext").disabled=end>=rows.length;
    set("cueRange",rows.length?(offset+1)+"–"+end+" / "+fmt(rows.length):"0");
    const unpaired=model.singles.reduce((n,c)=>n+Number(c.unmatched===model.ways),0);
    set("indexNote",rows.length?[
      cueCount(allRows.length),pick("Tied ","待定 ")+fmt(model.ambiguous.length),pick("Always unpaired ","始终未配对 ")+fmt(unpaired),
      pick("Locked groups or exclusions ","已锁定选择 ")+fmt(model.keep.length)
    ].join(" · "):pick("Nothing matches these filters.","没有符合条件的字幕。"));
  }
  function display(){
    show("studyError",false);show("studyContent",true);
    headline();timeline();choices();practice();index();observeLines();showReview();
  }
  $("focusTitle").tabIndex=-1;
  $("toCards").onclick=$("cardJump").onclick=()=>open(true);
  $("toWeave").onclick=$("seeTiming").onclick=()=>open(false);
  $("cardLoad").onclick=()=>$("cardFiles").click();
  $("cardFiles").onchange=()=>read($("cardFiles").files);
  $("cardClear").onclick=clear;
  $("caseBike").onclick=()=>demoPair("bike");
  $("caseRepeat").onclick=()=>demoPair("thanks");
  $("caseLake").onclick=()=>demoPair("lake");
  $("saveA").onclick=()=>savePair(0);$("caseSave").onclick=()=>savePair(1);
  for(const [i,id] of ["earlierOne","equalSplit","laterOne"].entries()){
    $(id).onclick=()=>{if(!currentBike()||lesson.delta!==i-1)demoPair("bike",i-1,false);};
  }
  $("allOptions").ontoggle=()=>{if(offered&&$("allOptions").open)remaining();};
  $("nextOptions").onclick=()=>{optionCount+=8;remaining();};
  $("cardUndo").onclick=()=>lock(model.keep.slice(0,-1));
  $("cardUnlock").onclick=()=>lock([]);
  $("cardFlip").onclick=()=>{reverse=!reverse;revealed=false;practice();};
  $("showAnswer").onclick=()=>{revealed=true;practice();$("backText").tabIndex=$("backText").scrollHeight>$("backText").clientHeight+1?0:-1;$("backText").focus({preventScroll:true});};
  $("cardPrev").onclick=()=>{position--;revealed=false;practice();};
  $("cardNext").onclick=()=>{position++;revealed=false;practice();};
  $("checkGroup").onclick=()=>select(model.plan[position].g.keys[0],true);
  $("pickReview").onclick=()=>$("reviewFile").click();
  $("reviewFile").onchange=()=>readReview($("reviewFile").files[0]);
  $("applyReview").onclick=apply;
  $("cancelReview").onclick=cancelReview;
  $("getAnki").onclick=()=>download("anki");
  $("getStable").onclick=()=>download("stable");
  $("getGroups").onclick=()=>download("json");
  $("cuePrev").onclick=()=>{offset=Math.max(0,offset-pageSize);index();};
  $("cueNext").onclick=()=>{offset+=pageSize;index();};
  $("cueFilter").onchange=$("cueQuery").oninput=()=>{offset=0;index();};
  $("groupSize").onchange=$("groupGap").onchange=sync;
  return {start,active,read,sync};
}
