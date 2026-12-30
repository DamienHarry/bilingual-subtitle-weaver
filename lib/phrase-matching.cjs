/* Exact, order-preserving groups for study cards. No text similarity.
 *
 * A group consumes one interval of cue indices on each side. Groups form
 * a chain under strict separation on BOTH sides. Unmatched cues are implicit
 * so the order in which somebody skips them never multiplies the count.
 */
"use strict";
const PhraseMatching=(()=>{
  const limits=Object.freeze({groups:70000,visits:1200000,bits:8192,decisions:12000});
  const countMax=1n<<BigInt(limits.bits);
  const bounded=n=>{if(n>=countMax)throw Error("cardLimit");return n;};
  function check(ok,code="cardOption"){if(!ok)throw Error(code);}
  const timeOrder=(x,y)=>x.start-y.start||x.num-y.num;
  const key=(side,n)=>side+n;
  const numberList=(side,cues)=>cues.map(c=>key(side,c.num)).join("+");
  const groupId=(a,b)=>numberList("A",a)+"/"+numberList("B",b);
  function indices(cues){
    return new Map(cues.map((c,i)=>[c.num,i]));
  }

  // All intersections can be recovered from the original event sweep.
  // A third active line may split a pair across several segments.
  function prepare(result,options={}){
    const max=options.max??3,gap=options.gap??750;
    check(Number.isInteger(max)&&max>=1&&max<=3);
    check(Number.isInteger(gap)&&gap>=0&&gap<=3000);
    const A=new Map(),B=new Map(),matched=new Map();
    let visits=0,pairTime=0;
    for(const s of result.segments){
      for(const c of s.a)A.set(c.num,c);
      for(const c of s.b)B.set(c.num,c);
      for(const a of s.a){
        if(!matched.has(a.num))matched.set(a.num,new Map());
        const map=matched.get(a.num);
        for(const b of s.b){
          check(++visits<=limits.visits,"cardLimit");
          const ms=s.end-s.start;
          map.set(b.num,(map.get(b.num)||0)+ms);
          pairTime+=ms;
        }
      }
    }
    const a=[...A.values()].sort(timeOrder),b=[...B.values()].sort(timeOrder);
    const ai=indices(a),bi=indices(b);
    const groups=[],byId=new Map(),byKey=new Map();
    for(const [side,cues] of [["A",a],["B",b]]){
      for(const cue of cues)byKey.set(key(side,cue.num),cue);
    }
    function add(x,y,na,nb,ms){
      check(groups.length<limits.groups,"cardLimit");
      const left=a.slice(x,x+na),right=b.slice(y,y+nb);
      const id=groupId(left,right);
      const keys=[...left.map(c=>key("A",c.num)),...right.map(c=>key("B",c.num))];
      const g={id,keys,a:left,b:right,x,y,endX:x+na-1,endY:y+nb-1,ms};
      groups.push(g);byId.set(id,g);
    }
    for(const [num,map] of matched){
      const x=ai.get(num);
      for(const [other,amount] of map){
        const y=bi.get(other);
        add(x,y,1,1,amount);
        // At most one side can contain several consecutive cues. Each
        // fragment must itself share real time with the opposite cue.
        for(const side of [0,1]){
          const list=side?b:a,start=side?y:x;
          let latest=list[start].end,sum=amount;
          for(let j=1;j<max&&start+j<list.length;j++){
            const next=list[start+j];
            if(next.start>latest+gap)break;
            const extra=side?map.get(next.num):matched.get(next.num)?.get(other);
            if(!extra)break;
            latest=Math.max(latest,next.end);sum+=extra;
            add(x,y,side?1:1+j,side?1+j:1,sum);
          }
        }
      }
    }
    return {a,b,byId,byKey,groups,options:{max,gap},pairTime,clock:result.stats.pairedMs,
      trimmed:result.counts.trimmed,dropped:result.counts.dropped,snapped:result.counts.snapped};
  }

  const empty=Object.freeze({score:0,ways:1n,edge:null});
  function better(p,q){
    if(!p)return q;
    if(!q)return p;
    if(p.score!==q.score)return p.score>q.score?p:q;
    return {score:p.score,ways:bounded(p.ways+q.ways),edge:p.edge};
  }
  // Sweep one dimension and query the best prefix in the other. Add a group
  // only after its *end* lies strictly before the next start. Each nonempty
  // path has a unique final group, including paths tied for first place.
  function scan(items,reverse){
    const sign=reverse?-1:1;
    const left=c=>reverse?-c.g.endX:c.g.x;
    const right=c=>reverse?-c.g.x:c.g.endX;
    const bottom=c=>reverse?-c.g.endY:c.g.y;
    const top=c=>reverse?-c.g.y:c.g.endY;
    const byStart=items.slice().sort((u,v)=>left(u)-left(v)||bottom(u)-bottom(v)||right(u)-right(v)||top(u)-top(v));
    const byEnd=items.slice().sort((u,v)=>right(u)-right(v)||top(u)-top(v)||left(u)-left(v)||bottom(u)-bottom(v));
    const coords=[...new Set(items.flatMap(c=>[c.g.y*sign,c.g.endY*sign]))].sort((a,b)=>a-b);
    const rank=new Map(coords.map((y,i)=>[y,i+1]));
    const tree=new Array(coords.length+1);
    function prefix(pos){
      let best=empty;
      for(let k=pos;k>0;k-=k&-k)best=better(best,tree[k]);
      return best;
    }
    const field=reverse?"after":"before";
    let index=0,best=empty;
    for(const c of byStart){
      while(index<byEnd.length&&right(byEnd[index])<left(c)){
        const earlier=byEnd[index++];
        const entry={score:earlier[field].score+earlier.g.ms,ways:earlier[field].ways,edge:earlier};
        for(let k=rank.get(top(earlier));k<tree.length;k+=k&-k)tree[k]=better(tree[k],entry);
      }
      c[field]=prefix(rank.get(bottom(c))-1);
      best=better(best,{score:c[field].score+c.g.ms,ways:c[field].ways,edge:c});
    }
    return best;
  }

  function band(items){
    const best=scan(items,false);
    const reverse=scan(items,true);
    check(best.score===reverse.score&&best.ways===reverse.ways,"cardInvariant");
    const plan=[];
    for(let edge=best.edge;edge;edge=edge.before.edge)plan.push(edge);
    plan.reverse();
    for(const c of items){
      c.loss=best.score-(c.before.score+c.g.ms+c.after.score);
      c.uses=c.loss?0n:bounded(c.before.ways*c.after.ways);
      c.before=c.after=null;
    }
    return {items,plan,score:best.score,ways:best.ways};
  }
  function partition(input,keep){
    check(Array.isArray(keep)&&keep.length<=limits.decisions);
    const fixed=[],single=new Set(),locked=new Map();
    for(const id of keep){
      const g=input.byId.get(id);
      if(g)fixed.push(g);
      else{
        check(input.byKey.has(id),"cardPin");
        single.add(id);
      }
      for(const k of g?g.keys:[id]){
        check(!locked.has(k),"cardPin");locked.set(k,id);
      }
    }
    fixed.sort((g,h)=>g.x-h.x);
    for(let i=1;i<fixed.length;i++){
      const left=fixed[i-1],right=fixed[i];
      check(left.endX<right.x&&left.endY<right.y,"cardPin");
    }
    const parts=Array.from({length:fixed.length+1},()=>[]);
    for(const g of input.groups){
      if(g.keys.some(k=>single.has(k)))continue;
      let lo=0,hi=fixed.length;
      while(lo<hi){
        const mid=(lo+hi)>>1;
        if(fixed[mid].endX<g.x)lo=mid+1;else hi=mid;
      }
      const next=fixed[lo],prior=fixed[lo-1];
      if(next&&(g.endX>=next.x||g.endY>=next.y))continue;
      if(prior&&g.y<=prior.endY)continue;
      parts[lo].push({g});
    }
    return {fixed,parts,locked};
  }
  function solve(input,keep=[]){
    const {fixed,parts,locked}=partition(input,keep);
    const bands=parts.map(band);
    const ways=bands.reduce((n,p)=>bounded(n*p.ways),1n);
    const plan=[],byCue=new Map(),groups=new Map();
    let score=0;
    for(const [key,cue] of input.byKey)byCue.set(key,{key,cue,options:[],unmatched:ways,chosen:null,pin:locked.get(key)||null});
    function offer(entry){
      groups.set(entry.g.id,entry);
      for(const k of entry.g.keys){
        const c=byCue.get(k);
        c.options.push(entry);c.unmatched-=entry.uses;
        check(c.unmatched>=0n,"cardInvariant");
      }
    }
    for(const [i,p] of bands.entries()){
      const outside=ways/p.ways;
      score+=p.score;
      for(const e of p.items){e.uses*=outside;offer(e);}
      plan.push(...p.plan);
      const g=fixed[i];
      if(g){
        const pin={g,loss:0,uses:ways,fixed:true};offer(pin);plan.push(pin);score+=g.ms;
      }
    }
    for(const e of plan)for(const k of e.g.keys)byCue.get(k).chosen=e;
    const singles=[],ambiguous=[],stable=[];
    for(const c of byCue.values()){
      if(!c.chosen)singles.push(c);
      if(c.unmatched===ways)c.state="single";
      else if(c.chosen?.uses===ways)c.state="fixed";
      else{c.state="choice";ambiguous.push(c);}
    }
    // The closest distinct plan either omits one selected, unlocked group
    // or contains at least one group outside the displayed plan.
    const ids=new Set(plan.map(e=>e.g.id));
    let margin=Infinity;
    for(const e of groups.values()){
      if(!ids.has(e.g.id))margin=Math.min(margin,e.loss);
      else{
        if(!e.fixed)margin=Math.min(margin,e.g.ms);
        if(e.uses===ways)stable.push(e);
      }
    }
    check((ways>1n)===(margin===0),"cardInvariant");
    return {input,keep:keep.slice(),plan,stable,byCue,groups,score,ways,singles,ambiguous,
      margin:Number.isFinite(margin)?margin:null};
  }

  // For one selected cue, force it out and recompute a single optimum. This
  // includes the alternative where the cue is omitted from all study cards.
  function choices(model,id){
    const cue=model.byCue.get(id);
    check(cue,"cardPin");
    const list=cue.options.map(e=>({id:e.g.id,g:e.g,loss:e.loss,uses:e.uses}));
    if(!cue.pin||cue.pin===id){
      const loss=cue.unmatched?0:model.score-solve(model.input,[...model.keep,id]).score;
      list.push({id,g:null,loss,uses:cue.unmatched});
    }
    list.sort((x,y)=>x.loss-y.loss||Number(!!y.g)-Number(!!x.g)||(x.id<y.id?-1:x.id===y.id?0:1));
    return list;
  }
  return Object.freeze({prepare,solve,choices,limits});
})();
if(typeof module!=="undefined"&&module.exports)module.exports=PhraseMatching;
