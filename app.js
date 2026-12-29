'use strict';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
const {scores, agents, curves, cite} = PATH_DATA;
const params = new URLSearchParams(location.search);
let zh = params.has('lang') ? params.get('lang') === 'zh' : navigator.language.startsWith('zh');
const tr = (en, cn) => zh ? cn : en;
const translations = $$('[data-zh]').map(el => [el, el.innerHTML]);
const state = {base:0, curves:0, board:0, history:0, metric:0, ascending:false};
const metrics = ['AP', 'FWT', 'BWT', 'FGT'];
const lowerIsBetter = i => metrics[i] === 'FGT';
const signed = (v, digits=2) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(digits);
const label = i => i ? agents[i] : tr('No memory', '无记忆基线');
const score = (dataset, agent, history, metric=0) => scores[dataset][agent][4*history+metric];

function showGains() {
  const d = state.base;
  const limit = d ? 4 : 6;
  const base = [score(d,0,0),score(d,0,1)];
  const rows = agents.slice(1).map((name,i) => {
    const values = base.map((b,h) => Math.round(100*(score(d,i+1,h)-b))/100);
    const pair = values.map(v => '<i style="left:'+ (50+50*Math.min(0,v)/limit) +'%;width:'+50*Math.abs(v)/limit+'%"></i>').join('');
    return '<div class="gainRow"><span>'+name+'</span><div class="gainTrack">'+pair+'</div><b>'+signed(values[0])+'</b><b>'+signed(values[1])+'</b></div>';
  });
  $('#gains').innerHTML='<div class="axis"><span>'+tr('Agent','智能体')+'</span><div><span>−'+limit+'</span><span>0</span><span>+'+limit+'</span></div><small>ΔAP (pp)</small></div>'+rows.join('');
  const [a,b] = base.map(v=>v.toFixed(2)+'%');
  $('#gainsCaption').textContent=tr('Memory-free AP is '+a+' in positive-dominant histories and '+b+' in negative-dominant histories. Changes use the rounded means in Table 1.','无记忆基线在正、负迁移为主的历史下，AP 分别为 '+a+' 和 '+b+'。图中差值按表 1 的两位小数计算，单位为百分点。');
  $('#gainsText').innerHTML=d
    ?tr('In tool use, <strong>Clin and SimpleMem</strong> beat the baseline by more than three percentage points in both histories. Three other agents fall below it in both, including AutoSkill, the leading agent in code generation.','在工具调用中，<strong>Clin 和 SimpleMem</strong> 在两类历史下都比基线高出 3 个百分点以上。也有三个智能体在两类历史下都低于基线，包括代码生成中平均分最高的 AutoSkill。')
    :tr('In code generation, <strong>four of the eight agents</strong> score below the baseline in both histories. AWM loses more than four percentage points in each. AutoSkill gains more than three.','在代码生成中，<strong>8 个智能体里有 4 个</strong>在两类历史下的平均分都低于基线。AWM 在两类历史下都低了 4 个百分点以上，AutoSkill 则都高了 3 个百分点以上。');
}

const smallScreen = matchMedia('(max-width:620px)');
let group=0, tick=10, timer=null, paused=false;
const groupSize=()=>smallScreen.matches?2:4;
const plotLeft=32, stepX=14;
const xPos=i=>plotLeft+i*stepX;
const plotHeight=81;
const plotBottom=10+plotHeight;
const yPos=v=>10+((state.curves ? 4 : 10)-v)*plotHeight/(state.curves?12:30);
const colors=['#214fd4','#e15328'];
function stopReplay() {
  clearInterval(timer);
  timer=null;paused=false;
  $('#play').textContent=tr('Replay','回放曲线');
}
function showTick(i,progress=false) {
  tick=Math.max(0,Math.min(i,10));
  $('#probeReadout').textContent=tr('Probe ','第 ')+(tick+2)+tr('',' 次探测');
  $$('.curve').forEach(card=>{
    const pair=curves[state.curves][+card.dataset.agent];
    const x=xPos(tick);
    const marker=card.querySelector('.marker');
    marker.setAttribute('x1',x);
    marker.setAttribute('x2',x);
    const lines=card.querySelectorAll('.series');
    const points=card.querySelectorAll('circle');
    pair.forEach((list,h)=>{
      const value=signed(list[tick],1);
      card.querySelector(h?'.minus':'.plus').textContent=value;
      points[h].setAttribute('cx',x);
      points[h].setAttribute('cy',yPos(list[tick]));
      lines[h].setAttribute('points',list.slice(0,progress ? tick+1 : 11).map((v,j)=>xPos(j)+','+yPos(v)).join(' '));
    });
    const graph=card.querySelector('svg');
    graph.setAttribute('aria-valuenow',tick+2);
    graph.setAttribute('aria-valuetext',$('#probeReadout').textContent+' · '+pair.map((l,h)=>tr(h?'Negative ':'Positive ',h?'负迁移为主 ':'正迁移为主 ')+signed(l[tick],1)+' pp').join(' · '));
  });
}
function showCurves() {
  stopReplay();
  const d=state.curves, count=groupSize(), start=group*count;
  const ticks=d?[4,0,-4,-8]:[10,0,-10,-20];
  const grid=ticks.map(n=>'<line class="'+(n?'guide':'zero')+'" x1="'+xPos(0)+'" x2="'+xPos(10)+'" y1="'+yPos(n)+'" y2="'+yPos(n)+'"/><text x="26" y="'+(yPos(n)+5)+'" text-anchor="end">'+signed(n,0)+'</text>').join('');
  const axis=[0,2,4,6,8,10].map(i=>'<text x="'+xPos(i)+'" y="'+(plotBottom+19)+'" text-anchor="middle">'+(i+2)+'</text>').join('');
  const graphs=agents.slice(1+start,1+start+count).map((name,k)=>{
    const lines=colors.map((color,h)=>'<polyline stroke="'+color+'" class="series" '+(h?'stroke-dasharray="4 3"':'')+'/><circle r="3.8" stroke="white" stroke-width="1.2" fill="'+color+'"/>').join('');
    return '<div class="curve" data-agent="'+(k+start)+'"><div class="curveHead">'+name+'<span><b class="plus"></b><b class="minus"></b></span></div><svg viewBox="0 0 184 '+(plotBottom+25)+'" role="slider" aria-label="'+name+' '+tr('probe occurrence','探测次数')+'" aria-valuemin="2" aria-valuemax="12" tabindex="0">'+grid+axis+'<line class="marker" y1="8" y2="'+plotBottom+'"/>'+lines+'</svg></div>';
  });
  $('#curves').innerHTML=graphs.join('');
  $('#curveGroup').textContent=(start+1)+'–'+(start+count)+' / 8';
  $('#curveText').innerHTML=d
    ?tr('On WildToolBench the curves stay closer to the warm-up score. For AWM the negative-dominant curve even ends <strong>1.5 percentage points above</strong> that score. A predicted source of interference can affect agents differently.','WildToolBench 的曲线离热身后的分数更近。以 AWM 为例，负迁移为主时，第 12 次探测的平均分反而比热身后<strong>高出 1.5 个百分点</strong>。预计会产生干扰的任务，实际影响因智能体而异。')
    :tr('In negative-dominant coding histories, <strong>all eight agents</strong> finish the shared window below their warm-up scores. At the twelfth probe BGE-M3 RAG is 18.4 points below its reference, while AutoSkill is just 0.4 points below.','在负迁移为主的代码生成路径上，<strong>8 个智能体</strong>在第 12 次探测时的平均分都低于热身后。BGE-M3 RAG 低了 18.4 个百分点，AutoSkill 只低了 0.4 个百分点。');
  $$('.curve svg').forEach(svg=>{
    const inspect=e=>{
      const point=svg.createSVGPoint();
      point.x=e.clientX;point.y=e.clientY;
      const pos=point.matrixTransform(svg.getScreenCTM().inverse());
      stopReplay();showTick(Math.round((pos.x-plotLeft)/stepX));
    };
    svg.onpointerdown=inspect;
    svg.onpointermove=e=>{if(!timer&&(e.pointerType==='mouse'||e.buttons))inspect(e)};
    svg.onpointerleave=e=>{if(e.pointerType==='mouse'&&!timer)showTick(10)};
    svg.onkeydown=e=>{
      const next={ArrowRight:tick+1,ArrowUp:tick+1,ArrowLeft:tick-1,ArrowDown:tick-1,Home:0,End:10}[e.key];
      if(next!==undefined){e.preventDefault();stopReplay();showTick(next)}
    };
  });
  showTick(10);
}
function changeGroup(dir) {
  const max=8/groupSize();
  group=(group+dir+max)%max;
  showCurves();
}
$('#previous').onclick=()=>changeGroup(-1);
$('#next').onclick=()=>changeGroup(1);
$('#play').onclick=()=>{
  if(timer){
    clearInterval(timer);timer=null;paused=true;
    $('#play').textContent=tr('Resume','继续');return;
  }
  if(!paused)showTick(0,true);
  paused=false;
  $('#play').textContent=tr('Pause','暂停');
  timer=setInterval(()=>{showTick(tick+1,true);if(tick===10)stopReplay()},390);
};
smallScreen.addEventListener('change',()=>{group=0;showCurves()});

function showBoard(){
  const {board:d,history:h,metric:m,ascending}=state;
  const val=i=>score(d,i,h,m);
  const ids=agents.map((_,i)=>i).filter(i=>val(i)!==null).sort((i,j)=>(val(i)-val(j))*(ascending?1:-1));
  const bestFirst=ascending===lowerIsBetter(m);
  const best=ids[bestFirst?0:ids.length-1];
  const max=Math.max(...ids.map(i=>Math.abs(val(i))));
  $('#standings').innerHTML=ids.map((id,index)=>{
    const cells=metrics.map((_,j)=>{
      const n=score(d,id,h,j);
      if(n===null)return '<td>–</td>';
      let attr='';
      if(m===j && !lowerIsBetter(j)){
        const width=(100*Math.abs(n)/max).toFixed(2);
        attr=' class="selected'+(n<0?' negative':'')+'" style="--bar:'+width+'%"';
      }
      return '<td'+attr+'>'+n.toFixed(2).replace('-','−')+(j===0?'%':'')+'</td>';
    }).join('');
    const rank=bestFirst?index+1:ids.length-index;
    return '<tr class="'+(id===best?'winner':'')+'"><td><span>'+rank+'</span>'+label(id)+'</td>'+cells+'</tr>';
  }).join('');
  $$('.board th button').forEach((b,i)=>{
    b.parentNode.removeAttribute('aria-sort');
    if(m===i)b.parentNode.setAttribute('aria-sort',ascending?'ascending':'descending');
    b.setAttribute('aria-label',tr('Sort by '+metrics[i],'按 '+metrics[i]+' 排序'));
  });
  $('#stat').textContent=label(best)+' · '+tr(lowerIsBetter(m)?'Lowest ':'Highest ',lowerIsBetter(m)?'最低 ':'最高 ')+metrics[m]+' '+val(best).toFixed(2)+(m===0?'%':' pp');
  const defs=[
    [tr('Average performance','平均表现'),tr('Mean score across every task in the sequence.','整条序列中所有任务的平均得分。')],
    [tr('Forward transfer','前向迁移'),tr('Mean change on later probes relative to the initial score.','后续探测分数相对初始分数的平均变化。')],
    [tr('Backward transfer','后向迁移'),tr('Mean gain over the warm-up score, counting declines as zero.','后续探测分数高于热身后分数的平均幅度。未提高时记零。')],
    [tr('Forgetting','遗忘量'),tr('Mean shortfall from the warm-up score, counting gains as zero. Lower is better.','后续探测分数低于热身后分数的平均幅度。未降低时记零，越低越好。')]
  ];
  $('#definitions').innerHTML=defs.map(([name,desc],i)=>'<div><dt>'+metrics[i]+' · '+name+'</dt><dd>'+desc+'</dd></div>').join('');
}
$$('.board th button').forEach((button,m)=>button.onclick=()=>{
  state.ascending=state.metric===m?!state.ascending:lowerIsBetter(m);
  state.metric=m;showBoard();
});
function syncTabs(){
  $$('[data-key]').forEach(el=>{
    const k=el.dataset.key;
    el.setAttribute('aria-label',k==='history'?tr('History','历史条件'):tr('Benchmark','数据集'));
    [...el.children].forEach((b,i)=>b.setAttribute('aria-pressed',state[k]===i));
  });
}
$$('[data-key]').forEach(el=>[...el.children].forEach((button,i)=>{
  const key=el.dataset.key;
  button.onclick=()=>{
    state[key]=i;syncTabs();
    ({base:showGains,curves:showCurves,board:showBoard,history:showBoard})[key]();
  };
}));
function menu(open){
  $('#sections').setAttribute('aria-expanded',open);
  $('#contents').classList.toggle('open',open);
}
$('#sections').onclick=()=>menu(!$('#contents').classList.contains('open'));
document.addEventListener('click',e=>{if(!e.target.closest('#sections'))menu(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false)});
const compactNav=matchMedia('(max-width:795px)');
const resources=$('.toplinks');
function positionResources(){
  if(compactNav.matches) $('#contents').append(resources);
  else $('.scorelink').before(resources);
}
compactNav.addEventListener('change',positionResources);
positionResources();
const chapters=$$('article section');
const navLinks=$$('#contents > a');
function updateProgress(){
  const active=window.scrollY+innerHeight>=document.documentElement.scrollHeight-3?chapters.length-1:
    Math.max(0,chapters.filter(s=>s.getBoundingClientRect().top<innerHeight*.3).length-1);
  navLinks.forEach((link,i)=>{
    if(active===i)link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('scroll',updateProgress,{passive:true});
window.addEventListener('resize',updateProgress);
$('#bib').textContent=cite;
let copyTimer;
$('#copy').onclick=async()=>{
  let copied=false;
  try{await navigator.clipboard.writeText(cite);copied=true}
  catch{
    const r=document.createRange();r.selectNodeContents($('#bib'));
    const s=getSelection();s.removeAllRanges();s.addRange(r);
    try{copied=document.execCommand('copy')}catch{}
  }
  $('#copy span').textContent=copied?tr('Copied','已复制'):tr('Select & copy','请手动复制');
  clearTimeout(copyTimer);
  copyTimer=setTimeout(()=>$('#copy span').textContent=tr('Copy citation','复制引用'),1700);
};
function translate(){
  document.documentElement.lang=tr('en','zh-CN');
  translations.forEach(([element,en])=>element.innerHTML=tr(en,element.dataset.zh));
  $('#zh').setAttribute('aria-pressed',zh);
  $('#en').setAttribute('aria-pressed',!zh);
  $('#sections').setAttribute('aria-label',tr('Contents','目录'));
  $('.hero-art').alt=tr('An agent climbs toward the third orange gate after a dip in the staircase. Each gate represents the same probe task.','智能体沿起伏的阶梯走向第三道橙色拱门。每道门都代表同一道探测题。');
  syncTabs();showGains();showCurves();showBoard();updateProgress();
}
['en','zh'].forEach(lang=>$('#'+lang).onclick=()=>{
  const current=chapters.find(s=>s.getBoundingClientRect().top<100&&s.getBoundingClientRect().bottom>90);
  const offset=current?.getBoundingClientRect().top;
  zh=lang==='zh';
  if(location.protocol.startsWith('http')){
    const url=new URL(location.href);url.searchParams.set('lang',lang);history.replaceState(null,'',url);
  }
  translate();
  if(current)window.scrollBy({top:current.getBoundingClientRect().top-offset,behavior:'instant'});
});
translate();
