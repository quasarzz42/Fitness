/* Fitness PWA · 无第三方脚本、无账号、无远程个人数据上传 */
(()=>{'use strict';
const C=window.RankeCore,$=id=>document.getElementById(id),STORE='ranke-mobile-v1';
let state=C.defaults(),storageBlocked=false,corruptRaw=null,conflictBlocked=false,route='today',trainTab=0,scheduleDay=C.dayKey(),foodFilter='all',foodQuery='',homeFoodQuery='',foodsOrigin='diet',scheduleView='day',optionDraft=null,offlineReady=false,waitingWorker=null,toastTimeout,exportUrl=null;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const n=x=>Number(x||0).toLocaleString('zh-CN',{maximumFractionDigits:1});
const n2=x=>Number(x||0).toLocaleString('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const btn=(a,l,d={},cls='')=>`<button type="button" data-action="${a}" ${Object.entries(d).map(([k,v])=>`data-${k}="${esc(v)}"`).join(' ')} class="${cls}" ${['diet-type','train-tab','schedule-view','meal-tab','food-filter','theme'].includes(a)?'aria-pressed="'+(cls==='active')+'"':''}>${l}</button>`;
const field=(label,name,value='',type='text',attrs='')=>`<div class="field"><label for="f-${name}">${label}</label><input id="f-${name}" name="${name}" type="${type}" value="${esc(value)}" ${attrs}></div>`;
const area=(label,name,value='',attrs='')=>`<div class="field full"><label for="f-${name}">${label}</label><textarea id="f-${name}" name="${name}" ${attrs}>${esc(value)}</textarea></div>`;
const select=(label,name,opts,value)=>`<div class="field"><label for="f-${name}">${label}</label><select id="f-${name}" name="${name}">${opts.map(([v,l])=>`<option value="${esc(v)}" ${String(v)===String(value)?'selected':''}>${esc(l)}</option>`).join('')}</select></div>`;
const heading=(title,sub='',right='')=>`<div class="page-heading"><div><h1>${title}</h1><p>${sub}</p></div>${right}</div>`;
const empty=(title,sub,action='')=>`<div class="empty"><div class="empty-icon" aria-hidden="true">＋</div><h3>${title}</h3><p>${sub}</p>${action}</div>`;
const currentPlan=()=>state.strength.plans[4];
const currentDay=()=>currentPlan().days[trainTab]||currentPlan().days[0];
const todayData=()=>state.daily[C.dateKey()]||(state.daily[C.dateKey()]={checks:[],choices:{},nuts:false});
const mealKey=(m,k,t=state.dietType)=>`${t}_${m}_${k}`;
const currentChoice=(m,k,t=state.dietType)=>{const ops=state.recipes[t][m][k],id=todayData().choices[mealKey(m,k,t)];return ops.find(o=>o.id===id)||ops[0];};
function toast(msg){
 const inModal=$('editor').open;
 const el=$(inModal?'dialogMsg':'toast');
 $('toast').hidden=$('dialogMsg').hidden=true;
 el.textContent=msg;el.hidden=false;clearTimeout(toastTimeout);
 toastTimeout=setTimeout(()=>{el.hidden=true;},inModal?4600:3000);
}
function save(){C.refreshGoals(state);state.updatedAt=new Date().toISOString();if(corruptRaw||conflictBlocked){$('saveState').textContent='当前修改未保存';return false;}try{localStorage.setItem(STORE,JSON.stringify(state));storageBlocked=false;$('saveState').textContent='已保存在本机';$('critical').hidden=true;return true;}catch(e){storageBlocked=true;$('saveState').textContent='尚未保存';$('critical').textContent='本机存储不可用或已满。当前修改仅在内存中，请立即到设置导出备份，勿关闭页面。';$('critical').hidden=false;return false;}}
function load(){try{const raw=localStorage.getItem(STORE);if(raw){try{state=C.normalize(C.validateFullState(JSON.parse(raw)));}catch(e){corruptRaw=raw;$('critical').textContent='本机已有数据无法读取，已停止自动覆盖。请到设置下载原始数据，再导入有效备份恢复。';$('critical').hidden=false;}}$('saveState').textContent=corruptRaw?'数据需恢复':'本机存储';}catch(e){storageBlocked=true;$('critical').textContent='无法访问本机存储，请使用非无痕模式。当前可编辑，但请导出备份保存。';$('critical').hidden=false;}}
function dialog(title,body){
 $('dialogMsg').hidden=true;
 $('editorBody').innerHTML=`<div class="dialog-head"><h2 id="dialogTitle">${title}</h2><button type="button" class="icon-close" data-action="close" aria-label="关闭">${icon('close')}</button></div><div class="dialog-body">${body}</div>`;
 if(!$('editor').open)$('editor').showModal();
 $('editor').scrollTop=0;
 const titleEl=$('dialogTitle');titleEl.tabIndex=-1;titleEl.focus({preventScroll:true});
}
function form(title,kind,body,data={}){dialog(title,`<form data-form="${kind}" ${Object.entries(data).map(([k,v])=>`data-${k}="${esc(v)}"`).join(' ')}><div class="form-grid">${body}</div><div class="dialog-footer">${btn('close','取消')}<button class="primary" type="submit">${kind==='food-use'?'下一步':kind==='copy-schedule'?'复制':'保存'}</button></div></form>`);}
function close(){if($('editor').open)$('editor').close();optionDraft=null;pendingImport=null;}
function splitSums(t=state.dietType){return ['carbs','protein'].map(k=>C.mealsFor(t).reduce((sum,m)=>sum+Number(state.mealSplits[t][m][k]||0),0));}
function splitStatus(t=state.dietType){const [carbs,protein]=splitSums(t),complete=value=>Math.abs(value-100)<.001,label=value=>complete(value)?'已分配完整':value<100?`未分配 ${n(100-value)}%`:`超出 ${n(value-100)}%`;return `<div class="split-summary"><span class="${complete(carbs)?'':'attention'}">碳水合计 ${n(carbs)}% · ${label(carbs)}</span><span class="${complete(protein)?'':'attention'}">蛋白质合计 ${n(protein)}% · ${label(protein)}</span></div>`;}
function updateSplitTotals(){
 const box=$('splitTotals');if(!box)return;
 const t=state.dietType;
 const input=(m,k)=>Number($('f-'+m+'_'+k).value||0);
 const sums=['carbs','protein'].map(k=>C.mealsFor(t).reduce((sum,m)=>sum+input(m,k),0));
 const complete=x=>Math.abs(x-100)<.001;
 const label=x=>complete(x)?'分配完整':x<100?`还差 ${n(100-x)}%`:`超出 ${n(x-100)}%`;
 box.innerHTML=sums.map((v,i)=>`<span class="${complete(v)?'':'attention'}">${i?'蛋白质':'碳水'} <b>${n(v)}%</b> · ${label(v)}</span>`).join('');
}
function editSplits(){
 const t=state.dietType;
 form(mealCountText(t)+'分配 · '+dayName(t),'splits',`<div class="notice field full">调整各餐的碳水、蛋白质比例。${fatAllocationText(t)}</div>
 <div id="splitTotals" class="split-summary live field full" aria-live="polite"></div>`+C.mealsFor(t).map(m=>`<div class="field full meal-divider split-meal"><strong>${C.MEAL_NAMES[m]}</strong><span>脂肪目标 ${C.MEAL_FAT[m]} g</span></div>${field('碳水占比 / %',m+'_carbs',state.mealSplits[t][m].carbs,'number','required min="0" max="100" step="0.1" inputmode="decimal" data-split-macro="carbs"')}${field('蛋白质占比 / %',m+'_protein',state.mealSplits[t][m].protein,'number','required min="0" max="100" step="0.1" inputmode="decimal" data-split-macro="protein"')}`).join('')+'<small class="field full muted">两列比例各以 100% 为目标。未分足或超出时会提示。</small>');
 updateSplitTotals();
}
function sessionDate(s){const d=new Date(s);return Number.isFinite(d.getTime())?d.toLocaleDateString('zh-CN',{year:'numeric',month:'short',day:'numeric'}):'未知日期';}
function fullDate(s){const d=new Date(s+'T12:00:00');return Number.isFinite(d.getTime())?d.toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric'}):'—';}
const APP_VERSION='3.5.0';
const LAUNCHER_ICON='./icons/mint32/touch-180.png';
const icon=k=>`<svg class="ico" aria-hidden="true"><use href="#i-${k}"/></svg>`;
const action=(a,key,label,d={},cls='')=>btn(a,icon(key)+label,d,cls);
const textLink=(a,label,d={})=>btn(a,label+icon('right'),d,'text-link');
const sectionHead=(label,control='')=>`<div class="row spread section-head"><h2>${label}</h2>${control}</div>`;
const warning=s=>`<div class="notice warning">${s}</div>`;
const dayName=t=>t==='train'?'训练日':'休息日';
const mealCountText=t=>t==='train'?'四餐':'三餐';
const mealChoices=t=>C.mealsFor(t).map(m=>[m,C.MEAL_NAMES[m]]);
const fatAllocationText=t=>t==='train'
  ? `训练日共四餐。早、午、晚餐的脂肪目标各为 ${C.MEAL_FAT.breakfast} g，练前餐为 ${C.MEAL_FAT.preworkout} g。`
  : `休息日只有早、午、晚三餐，每餐脂肪目标为 ${C.MEAL_FAT.breakfast} g。`;
const preworkoutFatLabel = food => food.fat > 0 ? '含脂肪' : food.referenceEstimate ? '脂肪待核对' : '标签脂肪 0 g';
const preworkoutFatOverTarget = (meal, result) => meal === 'preworkout' && result.totals.fat > C.MEAL_FAT[meal];
const setCount=d=>d.exercises.reduce((sum,e)=>sum+e.sets,0);
const labelDay=day=>C.DAY_NAMES[C.DAYS.indexOf(day)];
const dietSwitch=()=>`<div class="segment mini" role="group" aria-label="选择食谱类型">${['train','rest'].map(t=>btn('diet-type',dayName(t),{t},state.dietType===t?'active':'')).join('')}</div>`;
let selectedMeal='breakfast',showAllMeals=false,appearance='auto',realDay=C.dateKey(),swFailure=false;
const appearanceMedia=matchMedia('(prefers-color-scheme: dark)');
function setAppearance(mode,persist=true){
  appearance=['auto','light','dark'].includes(mode)?mode:'auto';
  const dark=appearance==='dark'||(appearance==='auto'&&appearanceMedia.matches);
  document.documentElement.dataset.theme=dark?'dark':'light';
  $('docTheme').content=getComputedStyle(document.documentElement).getPropertyValue('--paper').trim()||'#f9faf7';
  if(persist)try{localStorage.setItem('fitness-ui-theme',appearance)}catch(_){toast('外观仅在本次使用时生效');}
}
try{setAppearance(localStorage.getItem('fitness-ui-theme'),false);}catch(_){setAppearance('auto',false);}
appearanceMedia.addEventListener?.('change',()=>setAppearance(appearance,false));
function renderMacros(g){
  const values=[['carbs','碳水'],['protein','蛋白质'],['fat','脂肪']];
  return `<div class="macros">${values.map(([k,l])=>`<div class="macro ${k}"><span>${icon(k)}${l}</span><strong>${k==='fat'?C.DAILY_FAT:g?n(g[k]):'—'}<small> g</small></strong></div>`).join('')}</div>`;
}
function nutritionCard(home){
  const t=state.dietType,g=C.calcGoals(state)?.[t],over=g&&g.protein*4+C.FAT_KCAL>g.calories;
  return `<section class="card nutrition">
    ${sectionHead('营养目标',dietSwitch())}
    ${g?`<div class="daily-energy"><strong>${n(g.calories)}</strong><span>kcal / 天</span>${home?'':textLink('profile','调整参数')}</div>`:''}
    ${renderMacros(g)}
    <p class="fat-allocation">早午晚每餐脂肪 ${C.MEAL_FAT.breakfast} g${t==='train'?`<span>练前餐脂肪 ${C.MEAL_FAT.preworkout} g</span>`:''}</p>
    ${g?'':`<div class="setup-line"><span>填写身体参数后，可查看热量、碳水和蛋白质目标。</span>${btn('profile','填写参数',{},'small primary')}</div>`}
    ${over?warning('蛋白质与脂肪已超过目标热量。碳水暂按 0 g 显示，请核对参数。'):''}
    <div class="nutrition-actions">${home?textLink('go','查看食谱',{route:'diet'}):`${action('edit-splits','tune',mealCountText(t)+'分配',{},'small')}${btn('formula','计算方式',{},'small ghost')}`}</div>
    ${!home&&!splitSums(t).every(x=>Math.abs(x-100)<.001)?splitStatus(t):''}
  </section>`;
}
function homeGoal(){
 const g=C.weightGoal(state);if(!g)return '';
 return `<section class="card home-goal">
   ${sectionHead('减脂计划',textLink('profile','调整目标'))}
   <div class="row spread wrap"><div class="goal-weight">${n(state.profile.weight)}${icon('arrow')}<strong>${n(state.profile.targetWeight)}<small> kg</small></strong></div><span class="tag accent">${goalStatus(g)}</span></div>
   <div class="progress" role="progressbar" aria-label="计划时间进度" aria-valuenow="${Math.round(g.progress)}" aria-valuemin="0" aria-valuemax="100"><div style="width:${g.progress}%"></div></div>
   <div class="row spread wrap smalltext muted date-range"><span>${g.start.replaceAll('-','.')} – ${g.end.replaceAll('-','.')}</span><span>已过 ${g.elapsed} / ${g.days} 天</span></div></section>`;
}
function fatReminder(){
 const checked=todayData().nuts;
 return `<details class="nuts-notice">
   <summary>脂肪补充提醒<span>${checked?'今日已补充':'按需补充'}</span></summary>
   <p>${C.FAT_REMINDER_CONDITION}，当天可选一项。</p>
   <ul class="fat-options">${C.FAT_REMINDER_OPTIONS.map(option=>`<li>${option}</li>`).join('')}</ul>
   <small>${C.FAT_REMINDER_NOTE}</small>
   <label class="inline-check"><input type="checkbox" data-nuts ${checked?'checked':''}>今天已按提醒补充</label>
 </details>`;
}
function homeTraining(){
 const p=currentPlan(),assigned=p.days.find(d=>d.id===p.week[C.dayKey()]),active=state.strength.active;
 const hasPlan=p.days.some(d=>d.exercises.length),day=active||assigned;
 const last=[...state.strength.history].reverse().find(a=>a.endedAt&&C.dateKey(new Date(a.endedAt))===C.dateKey());
 const progress=active?C.sessionStats(active):null;
 const title=active?active.name:last?'今天已训练':assigned?assigned.name:hasPlan?'今日未排训练':'安排第一练';
 const detail=active?`已完成 ${progress.done} / ${progress.total} 组`:last?`${last.name} · ${C.sessionStats(last).done} 组 · ${duration(last)}`:
  assigned?(assigned.exercises.length?`${assigned.exercises.length} 个动作 · ${setCount(assigned)} 组`:'还没有添加动作'):hasPlan?'可以休息，也可以临时选一练。':'先添加动作，再安排每周训练。';
 const main=active?action('go','play','继续训练',{route:'session'},'primary'):
  last?action('go','history','查看记录',{route:'history'},'primary'):
  assigned?.exercises.length?action('start','play','开始训练',{id:assigned.id},'primary'):
  action('open-plan',hasPlan?'training':'plus',assigned?'添加动作':hasPlan?'选择训练':'设置训练',{id:assigned?.id||''},'primary');
 const summary=[day?.parts&&(active||!last)?day.parts:'',detail].filter(Boolean).join(' · ');
 return `<section class="card training-summary home-training">
   <p class="training-caption">${icon('training')}${active?'正在训练':'今日训练'}</p>
   <h2>${esc(title||'力量训练')}</h2>
   <p class="training-detail">${esc(summary)}</p>
   <div class="training-actions">${main}${active||assigned?.exercises.length||last?textLink('open-plan','查看计划',{id:day?.id||''}):''}</div>
 </section>`;
}
function homeSchedule(){
 const rows=C.sortedEvents(state.schedule.days[C.dayKey()]),daily=todayData(),done=rows.filter(r=>daily.checks.includes(r.id)).length;
 const status=C.scheduleStatus(state),current=status.active[0],next=status.next;
 const focus=current?esc(current.event.title):next?.daysAway===0?esc(next.event.title):'';
 return `<section class="card home-schedule">${sectionHead('今日作息',textLink('go',rows.length?'管理作息':'添加作息',{route:'schedule'}))}
  ${rows.length?`<div class="row spread muted smalltext"><span>已完成 ${done} / ${rows.length} 项</span><div class="progress inline"><div style="width:${100*done/rows.length}%"></div></div></div>`:''}
  ${focus?`<div class="schedule-focus"><span class="eyebrow">${current?(current.startedYesterday?'昨夜延续':'正在进行'):'接下来'}</span><strong>${focus}</strong><small>${current?'至 '+(current.event.end<current.event.start&&!current.startedYesterday?'次日 ':'')+esc(current.event.end):esc(next.event.start)+' 开始'}</small></div>`:''}
  ${rows.length?`<div class="day-timeline">${rows.map(r=>timeline(r,true)).join('')}</div>`:'<p class="no-rows">今天还没有安排。添加后可以在这里逐项勾选。</p>'}</section>`;
}
function homeMeals(){
 return `<section class="card home-meals">${sectionHead('今日食谱',textLink('go',dayName(state.dietType)+'食谱',{route:'diet'}))}
  ${C.mealsFor(state.dietType).map(m=>{
   const labels=['carbs','protein'].map(k=>currentChoice(m,k)).filter(Boolean).flatMap(o=>o.components.map(c=>C.food(state,c.foodId)?.name||'缺失食物'));
   const preview=labels.slice(0,2).join(' + '),remaining=labels.length-2;
   return `<button class="meal-summary" data-action="open-meal" data-meal="${m}"><strong>${C.MEAL_NAMES[m]}</strong><span>${esc(preview||'待安排')}${remaining>0?` 等 ${labels.length} 项`:''}</span>${icon('right')}</button>`;
  }).join('')}${fatReminder()}</section>`;
}
function renderToday(){
 const now=new Date();
 return `<div class="today-title"><h1>今日计划</h1><span>${icon('schedule')}${now.getMonth()+1}月${now.getDate()}日&ensp;${labelDay(C.dayKey())}</span></div>
 <div class="home-search">
   <div class="search-strip"><div class="search-field">${icon('search')}<input type="search" id="homeFoodSearch" value="${esc(homeFoodQuery)}" placeholder="搜索食物和营养信息" aria-label="搜索食品库" autocomplete="off"></div>${action('open-foods','book','食品库',{},'small')}</div>
   <div id="homeFoodResults" aria-live="polite">${homeFoodResults()}</div>
 </div>
 <div class="dashboard-grid"><div class="dash-stack">${homeTraining()}${nutritionCard(true)}${homeGoal()}</div><div class="dash-stack">${homeSchedule()}${homeMeals()}</div></div>`;
}
function trainingWeek(p){
 return `<section class="card train-week">${sectionHead('每周安排',textLink('edit-week','编辑排期'))}
 <div class="training-days">${C.DAYS.map((k,i)=>{
   const ix=p.days.findIndex(d=>d.id===p.week[k]);
   return `<button type="button" class="${k===C.dayKey()?'today ':''}${ix>=0?'planned':''}" data-action="${ix>=0?'train-tab':'edit-week'}" data-i="${ix}" data-day="${k}" aria-label="${labelDay(k)} · ${ix>=0?esc(p.days[ix].name):'安排训练'}"><span>${k===C.dayKey()?'今天':labelDay(k)}</span><strong>${ix>=0?String(ix+1).padStart(2,'0'):'–'}</strong></button>`;
 }).join('')}</div>
 <p class="muted smalltext">数字对应第几练，留空表示休息或待定。点数字查看训练，点空位安排。</p></section>`;
}
function renderTraining(){
 const p=currentPlan(),d=currentDay(),active=state.strength.active;
 const sub=active?'当前训练已单独保存，编辑计划不影响本次记录。':'四分化计划';
 return heading('力量训练',sub,action('go','history','记录',{route:'history'},'small'))+
 `${active?`<div class="notice row spread"><div>训练中 · ${esc(active.name)}<small>已完成 ${C.sessionStats(active).done} / ${C.sessionStats(active).total} 组</small></div>${btn('go','继续训练',{route:'session'},'small primary')}</div>`:''}
 <div class="segment train-picker" aria-label="四个训练日">${p.days.map((item,i)=>btn('train-tab',`<span>${esc(item.name||'第 '+(i+1)+' 练')}</span>`,{i},trainTab===i?'active':'')).join('')}</div>
 <div class="training-layout"><div>
 <section class="card training-summary">
 <h2>${esc(d.name)}</h2>
 <p class="training-detail">${esc([d.parts,d.exercises.length?`${d.exercises.length} 个动作 · ${setCount(d)} 组`:'待添加动作'].filter(Boolean).join(' · '))}</p>
 <div class="training-actions">${d.exercises.length?(active?action('go','play','继续训练',{route:'session'},'primary'):action('start','play','开始训练',{id:d.id},'primary')):action('edit-exercise','plus','添加动作',{},'primary')}${action('edit-day','edit','编辑计划',{},'ghost training-edit')}</div>
 ${d.notes?`<p class="training-note">${esc(d.notes)}</p>`:''}</section>
 <div class="section-title"><h2>训练动作</h2>${d.exercises.length?action('edit-exercise','plus','添加动作',{},'small'):''}</div>
 ${d.exercises.length?`<div class="card exercise-list">${d.exercises.map((e,i)=>`<article class="exercise-card">
 <div class="exercise-head"><span class="exercise-index">${String(i+1).padStart(2,'0')}</span><div><h3>${esc(e.name||'未命名动作')}</h3><p>${e.sets} 组 × ${esc(e.reps||'待填')} 次 · ${e.unit==='自重'?'自重':esc(e.weight||'待填')+' '+e.unit}</p></div>${btn('edit-exercise','编辑',{id:e.id},'small ghost')}</div>
 ${e.notes?`<p class="exercise-notes">${esc(e.notes)}</p>`:''}
 <div class="exercise-tools"><span>${icon('time')}休息 ${e.rest} 秒</span>${d.exercises.length>1?[-1,1].map(dir=>`<button type="button" data-action="move-exercise" data-id="${esc(e.id)}" data-dir="${dir}" class="small" aria-label="${dir<0?'上移':'下移'}${esc(e.name)}" ${i+dir<0||i+dir>=d.exercises.length?'disabled':''}>${dir<0?'↑ 上移':'↓ 下移'}</button>`).join(''):''}</div></article>`).join('')}</div>`:
 `<div class="card blank-line">${icon('training')}<div><h3>还没有动作</h3><p>点上方「添加动作」，设置组数、次数、重量和休息时长。</p></div></div>`}</div>
 <div>${trainingWeek(p)}<p class="footnote">可为同一练安排多天。开始训练后，每组记录会单独保存。</p></div></div>`;
}

function renderDiet(){
 const t=state.dietType,meals=C.mealsFor(t);
 if(!meals.includes(selectedMeal))selectedMeal=meals[0];
 return heading('我的食谱','',action('open-foods','book','食品库',{},'small'))+
 `${nutritionCard(false)}
 <section class="meal-section" aria-labelledby="mealSectionTitle">
 <div class="section-title"><h2 id="mealSectionTitle">${mealCountText(t)}安排</h2>${btn('show-meals',showAllMeals?'按餐查看':'展开'+mealCountText(t),{},'text-link')}</div>
 ${showAllMeals?'':`<div class="segment meal-tabs" aria-label="选择餐次">${meals.map(m=>btn('meal-tab',C.MEAL_NAMES[m],{meal:m},selectedMeal===m?'active':'')).join('')}</div>`}
 <div class="recipe-grid ${showAllMeals?'all-meals':''}">${(showAllMeals?meals:[selectedMeal]).map(mealCard).join('')}</div>
 </section>
 <div class="diet-support">
   <section class="card diet-notes" aria-label="饮食提醒">
     ${fatReminder()}
     <details class="explain"><summary>怎样看配餐结果</summary><ul>
       <li>每餐从碳水组和蛋白质组各选一套。同一套里的食物一起吃。</li>
       <li>默认选用首套方案，也可以为今天另选一套。</li>
       <li>重量按目标折算并向下取整。「已知部分」只统计这套食物，烹调油和额外吃的食物另计。</li>
     </ul></details>
   </section>
   <section class="card meal-actions">${sectionHead('食谱工具')}
     <div class="actions">${action('export-image','backup','导出食谱图',{kind:'diet'},'small')}${btn('copy-diet','复制到'+(t==='train'?'休息日':'训练日'),{},'small')}</div>
   </section>
 </div>`;
}
function formulaBody(){
 const d=C.calcDetails(state);
 return `<div class="formula-body">
 <div class="formula-highlight">${icon('fat')}<div><strong>脂肪每天固定 ${C.DAILY_FAT} g</strong><span>${C.DAILY_FAT} × 9 = ${C.FAT_KCAL} kcal。</span></div></div>
 <h3>每日目标怎么算</h3>
 <ol><li>基础代谢（kcal）= 体重（kg）× 9.99 + 身高（cm）× 6.25 − 年龄 × 4.92 + 性别参数（男 5，女 −161）。</li>
 <li>平衡热量 = 基础代谢 ÷ 0.7 + 有氧热量。训练日再加上力量训练热量。</li><li>目标热量 = 平衡热量 × 64%，向下取整。</li>
 <li>蛋白质（g）= 体重 × 蛋白质系数，向下取整。</li><li>碳水（g）=（目标热量 − ${C.FAT_KCAL} − 蛋白质克数 × 4）÷ 4，向下取整，最低为 0。</li></ol>
 ${d?`<h3>按当前参数计算碳水</h3><div class="calculation">${['train','rest'].map(t=>{const g=d.goals[t];return `<p><b>${dayName(t)}</b>（${g.calories} − ${C.FAT_KCAL} − ${g.protein} × 4）÷ 4<br>取整并限制下限后为 <strong>${g.carbs} g</strong></p>`;}).join('')}</div>`:''}
 <h3>各餐目标怎么算</h3><p>${fatAllocationText('train')}</p><p>${fatAllocationText('rest')}</p><p>每餐的碳水和蛋白质各按填写的百分比计算，克数向下取整。</p><p>每餐目标热量 = 碳水克数 × 4 + 蛋白质克数 × 4 + 脂肪克数 × 9。</p><p class="muted">碳水和蛋白质各占 100% 时，取整可能造成少量热量差异。计划日期只影响时间进度和平均每周目标。</p></div>`;
}
function formulaResults(){
 const d=C.calcDetails(state);
 if(!d)return `<div class="profile-empty"><p>填写身体参数后，查看两类日子的热量和营养目标。脂肪每天固定 ${C.DAILY_FAT} g。</p>${btn('formula','查看计算方式',{},'small ghost')}</div>`;
 const p=state.profile;
 return `<div class="result-grid">${[[n(d.bmi),'BMI'],[n(Math.floor(d.bmr)),'基础代谢'],[n(Math.floor(d.base)),'日常消耗']].map(([v,l],i)=>`<div class="metric"><span>${l}</span><strong>${v}</strong><small>${i?'kcal / 天':d.bmiText}</small></div>`).join('')}</div>
 <table class="compare"><thead><tr><th>每日目标</th><th>训练日</th><th>休息日</th></tr></thead><tbody>
 ${[['平衡热量','kcal','base'],['目标热量','kcal','calories'],['碳水','g','carbs'],['蛋白质','g','protein'],['脂肪','g','fat']].map(([l,u,k])=>`<tr class="value-${k}"><td>${l}<small> / ${u}</small></td>${['train','rest'].map(t=>`<td>${n(k==='base'?Math.floor(d.balances[t]):d.goals[t][k])}</td>`).join('')}</tr>`).join('')}</tbody></table>
 <p class="smalltext muted">两类日子都计入有氧 ${p.aerobic} kcal，训练日另计力量训练 ${p.level} kcal。脂肪每天固定 ${C.DAILY_FAT} g。</p>
 ${d.fixedCalories>d.goals.rest.calories||d.fixedCalories>d.goals.train.calories?warning('固定热量超过目标的日子，碳水按 0 g 计算。请核对参数。'):''}
 ${action('formula','info','查看计算方式',{},'small ghost')}`;
}
function renderSettings(){
 const standalone=matchMedia('(display-mode: standalone)').matches||navigator.standalone;
 return heading('设置与数据','数据仅保存在当前设备。')+
 `<div class="settings-layout"><div>
 <section class="card settings-card">
 ${sectionHead('应用与更新',`<span class="tag">Fitness ${APP_VERSION}</span>`)}
 <p class="status-line">${icon('phone')}<span id="offlineStatus" role="status">${offlineLabel()}</span></p>
 <div class="actions">${action('check-update','refresh','检查应用更新',{},'small primary')}${btn('install-help','安装与图标',{},'small')}</div>
 <div class="theme-controls"><span>${icon('moon')}外观</span><div class="segment mini" aria-label="切换外观">${[['auto','自动'],['light','浅色'],['dark','深色']].map(([k,l])=>btn('theme',l,{mode:k},appearance===k?'active':'')).join('')}</div></div>
 </section>
 <section class="card settings-card">
 ${sectionHead('备份与迁移')}
 <p class="muted smalltext">应用没有云同步。更新、换设备或清理网站数据前，请先导出完整备份。</p>
 <div class="actions">${action('backup','backup','导出全部数据',{},'small primary')}${action('import','upload','导入 JSON 备份',{},'small')}</div>
 ${corruptRaw?`<div class="actions">${btn('raw-backup','下载无法读取的原始数据',{},'danger')}</div>`:''}
 <details class="explain"><summary>查看本机记录概况</summary><p>${esc(summary(state))}。</p><p>支持此前的完整 JSON 备份。导入会整份替换本机数据，请在确认前核对预览。</p></details></section>
 <section class="card settings-card desktop-only-info">
 <details><summary>隐私与数据管理</summary><p class="muted smalltext">当前为${standalone?'独立应用':'网页'}模式。个人表单和备份仅在本机处理。托管平台可能记录正常访问日志。请妥善保存含个人信息的备份。</p><p class="muted smalltext">计算结果用于个人记录，不能替代医疗或营养建议。参考食品请核对包装。</p>${btn('reset','清空本机数据',{},'danger small ghost')}</details></section>
 </div><div>
 <section class="card settings-card settings-nutrition">${sectionHead('身体参数与目标',btn('profile',state.profileReady?'编辑参数':'填写参数',{},'small'))}
 ${formulaResults()}</section>
 ${state.profileReady?`<section class="card settings-card">${weightGoalResults()}<div class="actions">${btn('profile','调整体重与日期',{},'small')}</div></section>`:''}
 </div></div>`;
}
function installHelp(){
 dialog('安装与刷新图标', `<div class="formula-body install-guide">
 <div class="launcher-preview"><img src="${LAUNCHER_ICON}" width="44" height="44" alt="薄荷绿 Fitness 图标"><strong>安装图标预览</strong></div>
 <h3>先让网页更新</h3>
 <p>将新版文件发布到原站点。联网从旧图标打开，点「设置 → 检查应用更新」，然后选择「保存并更新」，确认版本显示 Fitness ${APP_VERSION}。换到 GitHub Pages 新网址时，先从旧图标导出 JSON，再在新安装的应用内导入。</p>
 <h3>如果主屏幕还在显示旧图标</h3>
 <ol>
   <li>从存有记录的旧图标进入「设置 → 导出全部数据」，将 JSON 保存到「文件」。</li>
   <li>iPhone 用 Safari 打开原 HTTPS 网址，再从共享菜单选择「添加到主屏幕」。预览显示薄荷绿图标后再添加。如有「作为网页 App 打开」，请开启。</li>
   <li>从新图标打开并核对记录。如需恢复，选择「导入 JSON 备份」。核对以后再移除旧图标。如果系统要求先移除旧图标，先确认备份可读取。</li>
 </ol>
 <h3>安卓与首次安装</h3>
 <p>安卓 Chrome 用原网址打开后，可等待已安装应用更新图标。若一直显示旧图标，先备份，再用 Chrome 菜单重新安装。首次安装时，从 GitHub Pages 等托管平台提供的正式 HTTPS 网址添加，随后联网等到设置显示「已缓存核心文件」。</p>
 </div>`);
}


function goalDuration(g){return g.weeks?(g.weeks+' 周'+(g.extraDays?' '+g.extraDays+' 天':'')):g.days+' 天';}
function goalStatus(g){return g.status==='upcoming'?`还有 ${g.startsIn} 天开始`:g.status==='ended'?'计划日期已结束':`还剩 ${g.remaining} 天（含今天）`;}
function weightGoalResults(){
  const goal=C.weightGoal(state);if(!state.profileReady)return '';
  if(!goal)return '<div class="notice warning">请设置低于当前体重的目标体重，以及有效的起止日期。</div>';
  return `<div class="row spread wrap"><h3>减脂目标与时间</h3><span class="tag ${goal.weeklyRate>1?'warn':'accent'}">${goal.pace}</span></div><div class="goal-grid"><div class="metric"><strong>${n(state.profile.targetWeight)}<small> kg</small></strong><span>目标体重</span></div><div class="metric"><strong>${n(goal.loss)}<small> kg</small></strong><span>计划减重</span></div><div class="metric"><strong>${n2(goal.weekly)}<small> kg</small></strong><span>平均每 7 天目标</span></div><div class="metric"><strong>${n2(goal.weeklyRate)}<small> %</small></strong><span>平均每 7 天体重比例</span></div></div><div class="goal-dates"><div><small>开始日期</small><strong>${fullDate(goal.start)}</strong></div><span aria-hidden="true">→</span><div><small>结束日期</small><strong>${fullDate(goal.end)}</strong></div></div><div class="row spread smalltext wrap"><span>共 ${goal.days} 天 · ${goalDuration(goal)}</span><strong>${goalStatus(goal)}</strong></div><div class="progress" aria-label="计划时间进度 ${Math.round(goal.progress)}%"><div style="width:${goal.progress}%"></div></div><p class="muted smalltext">首尾日期都计入天数，进度条表示已过的时间。${goal.weeklyRate>1?'平均每 7 天的目标超过当前体重的 1%。':''}</p>`;
}

function duration(a){const mins=Math.max(0,Math.floor(((a.endedAt?new Date(a.endedAt).getTime():Date.now())-new Date(a.startedAt).getTime())/60000));return mins>=60?Math.floor(mins/60)+'小时'+mins%60+'分':mins+'分钟';}
function render(){route=location.hash.slice(1).split('?')[0]||'today';if(!['today','training','session','history','diet','foods','schedule','settings'].includes(route))route='today';const fn={today:renderToday,training:renderTraining,session:renderSession,history:renderHistory,diet:renderDiet,foods:renderFoods,schedule:renderSchedule,settings:renderSettings};const el=$('app');const openDetails=[...el.querySelectorAll('details[open]')].map(d=>d.className).filter(Boolean);
el.dataset.route=route;el.innerHTML=fn[route]();
for(const detail of el.querySelectorAll('details'))if(openDetails.includes(detail.className))detail.open=true;
document.title=el.querySelector('h1')?.textContent+' · Fitness';document.querySelectorAll('[data-tab]').forEach(a=>{const active=a.dataset.tab===({session:'training',history:'training',foods:foodsOrigin}[route]||route);a.classList.toggle('active',active);if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current');});renderTimer();}
function homeFoodResults(){
  if(!homeFoodQuery.trim())return '';
  const results=C.searchFoods(state,homeFoodQuery);
  return `<div class="row spread search-count"><span>${results.length?'找到 '+results.length+' 项':'没有找到匹配食物'}</span>${results.length>4?btn('open-foods','查看全部',{query:homeFoodQuery},'small ghost'):''}</div>${results.slice(0,4).map(f=>`<button type="button" data-action="food-detail" data-id="${esc(f.id)}" class="quick-food"><span><strong>${esc(f.name)}</strong><small>${foodNutrition(f)}</small></span><span class="quick-arrow" aria-hidden="true">↗</span></button>`).join('')}${results.length?'':'<p class="muted smalltext">换个关键词，或到食品库添加自定义食物。</p>'}`;
}
function eventTone(r){return /睡|午休|休息/.test(r.title)?'rest':/餐|饭|吃/.test(r.title)?'meal':/练|运动|跑步|健身/.test(r.title)?'train':'routine';}
function durationLabel(mins){return mins>=60?Math.floor(mins/60)+'小时'+(mins%60?mins%60+'分':''):mins+'分钟';}
function timeline(r,check){
  const done=check&&todayData().checks.includes(r.id),status=C.scheduleStatus(state),isNow=(check||scheduleDay===C.dayKey())&&status.active.some(x=>x.day===C.dayKey()&&x.event.id===r.id);
  return `<div class="timeline-row tone-${eventTone(r)} ${isNow?'is-now':''} ${done?'is-done':''}"><div class="timeline-time"><strong>${esc(r.start||'—')}</strong><small>${r.end&&r.start&&r.end<r.start?'次日 ':''}${esc(r.end)}</small></div><div class="timeline-node" aria-hidden="true"></div><div class="timeline-body"><div class="row wrap"><strong class="${done?'done-title':''}">${esc(r.title||'未命名事项')}</strong>${isNow?'<span class="tag accent">此刻</span>':''}</div>${C.eventMinutes(r)?`<small class="event-duration">${durationLabel(C.eventMinutes(r))}</small>`:''}${r.notes?`<p>${esc(r.notes)}</p>`:''}</div>${check?`<button type="button" data-action="check-schedule" data-id="${esc(r.id)}" class="check-button ${done?'done':''}" aria-label="${esc(r.title)}${done?'，取消完成':'，标记完成'}" aria-pressed="${!!done}">${done?icon('check'):'<span class="ring"></span>'}</button>`:btn('edit-event','编辑',{id:r.id},'small ghost')}</div>`;
}

function renderSession(){const a=state.strength.active;if(!a)return heading('训练中')+`<section class="card">${empty('现在没有进行中的训练','从计划里选择一练开始。',btn('go','打开计划',{route:'training'},'primary'))}</section>`;const stats=C.sessionStats(a);return heading(esc(a.name),esc(a.parts||'完成一组后自动开始设定的休息计时。'),btn('go','收起',{route:'training'},'small'))+`<section class="card"><div class="row spread"><div><div class="eyebrow">本次进度</div><strong id="sessionProgress">${stats.done} / ${stats.total} 组已完成</strong></div><span class="tag">${a.exercises.length} 个动作</span></div><div class="progress"><div id="sessionProgressBar" style="width:${stats.total?stats.done/stats.total*100:0}%"></div></div><p class="muted smalltext" style="margin:0">按实际情况修改预填值，再勾选完成。次数填范围时不计入训练量。</p>${a.planNotes?`<p class="exercise-notes">${esc(a.planNotes)}</p>`:''}</section>${a.exercises.map((e,i)=>`<section class="card"><div class="exercise-head"><span class="exercise-index">${i+1}</span><div><h3>${esc(e.name)}</h3><p>${e.sets} 组 × ${esc(e.reps||'—')} 次 · ${e.unit==='自重'?'自重':esc(e.weight||'—')+' '+e.unit}</p></div>${e.rest?action('rest','time',e.rest+' 秒',{seconds:e.rest,label:e.name},'small'):''}</div>${e.notes?`<p class="exercise-notes">${esc(e.notes)}</p>`:''}<div class="set-grid labels"><span>组</span><span>实际次数</span><span>${e.unit==='自重'?'附加重量':'实际重量 / '+e.unit}</span><span>完成</span></div>${e.setsLog.map((s,j)=>`<div class="set-grid ${s.done?'completed':''}"><span class="set-no">${j+1}</span><input type="text" inputmode="numeric" maxlength="30" data-log="reps" data-e="${i}" data-s="${j}" value="${esc(s.reps)}" aria-label="${esc(e.name)}第${j+1}组实际次数"><input type="text" inputmode="decimal" maxlength="20" data-log="weight" data-e="${i}" data-s="${j}" value="${esc(s.weight)}" aria-label="${esc(e.name)}第${j+1}组实际重量"><button class="check-button ${s.done?'done':''}" type="button" data-action="set-done" data-e="${i}" data-s="${j}" aria-pressed="${!!s.done}" aria-label="${esc(e.name)}第${j+1}组，${s.done?'取消完成':'标记完成'}">${s.done?icon('check'):'<span class="ring"></span>'}</button></div>`).join('')}</section>`).join('')}<section class="card"><div class="field"><label for="sessionNotes">本次训练备注</label><textarea id="sessionNotes" maxlength="3000" placeholder="状态、动作感受、下次需要调整的地方…">${esc(a.notes)}</textarea></div><div class="actions">${btn('finish-session','结束并保存记录',{},'primary')}</div><div class="actions">${btn('discard-session','放弃本次训练',{},'danger ghost small')}</div></section><p class="muted smalltext">编辑计划不会改动这次记录。锁屏或切到后台后，返回即可查看剩余时间。</p>`;}
function renderHistory(){const hist=state.strength.history.slice().reverse();return heading('训练记录','按完成时间从近到远排列。',btn('go','返回',{route:'training'},'small'))+`<div class="grid3" style="margin-bottom:18px"><div class="metric"><strong>${hist.length}</strong><span>累计训练</span></div><div class="metric"><strong>${hist.reduce((n,a)=>n+C.sessionStats(a).done,0)}</strong><span>完成组数</span></div><div class="metric"><strong>${hist.filter(a=>Date.now()-new Date(a.endedAt).getTime()<7*86400000).length}</strong><span>近 7 天训练</span></div></div><section class="card">${hist.length?hist.map(a=>{const s=C.sessionStats(a);return `<div class="history-row"><div><h3>${esc(a.name)}</h3><p>${sessionDate(a.startedAt)} · ${s.done}/${s.total} 组 · ${duration(a)}</p><span class="muted smalltext">${esc(a.parts)}</span></div>${btn('history-detail','查看',{id:a.id},'small')}</div>`;}).join(''):empty('还没有训练记录','完成一练后，实际次数、重量和备注会出现在这里。')}</section>`;}
function mealCard(m){
  const t=state.dietType,target=C.mealTarget(state,t,m);
  return `<section class="card meal-card" id="meal-${m}">${sectionHead(C.MEAL_NAMES[m],`<span class="tag accent">${target?target.calories+' kcal':'脂肪目标 '+C.MEAL_FAT[m]+' g'}</span>`)}
  ${target?`<div class="meal-target">${[['carbs','碳水'],['protein','蛋白质'],['fat','脂肪']].map(([key,label])=>`<span class="${key}">${icon(key)}${label} <b>${target[key]} g</b></span>`).join('')}</div>`:''}
  ${m==='preworkout'?`<p class="preworkout-note">${icon('info')}<span>脂肪按食品标签核对。${target?'':'练前餐的脂肪目标为 0 g。'}</span></p>`:''}
  ${['carbs','protein'].map(k=>{
    const ops=state.recipes[t][m][k],chosen=currentChoice(m,k);
    return `<section class="meal-group"><div class="row spread meal-group-head"><h3>${k==='carbs'?'碳水组合':'蛋白质组合'}</h3>${btn('edit-option',ops.length?'新增备选':'添加组合',{meal:m,macro:k},'small ghost')}</div>${ops.length>1?'<p class="sort-hint">拖动 ⠿ 或用 ↑ ↓ 排序</p>':''}<div class="option-list" data-type="${t}" data-meal="${m}" data-macro="${k}">${ops.map((o,i)=>{
      const r=C.optionResult(state,o,k,target?.[k]||0),label=o.name||'方案 '+(i+1);
      return `<div class="option ${chosen?.id===o.id?'selected':''}" data-option-id="${esc(o.id)}"><div class="option-header"><div class="option-title">${ops.length>1?`<button type="button" class="drag-handle" data-drag-handle aria-label="拖动排序：${esc(label)}" title="拖动调整顺序">⠿</button>`:''}<span>${esc(label)}${chosen?.id===o.id?'<small class="chosen-label">今日选用</small>':''}</span></div>${btn('edit-option','编辑',{meal:m,macro:k,id:o.id},'small ghost')}</div>${r.items.map(x=>`<div class="food-quantity"><span>${esc(x.name)}${x.estimated?' <span class="tag">估算</span>':''}</span><strong>${target&&!x.missing?n(x.quantity)+x.unit:'—'}</strong></div>`).join('')}${target&&r.fixedExceeded?'<p class="split-alert">固定份数已超过本组目标，请核对。</p>':''}${r.items.some(x=>x.missing||x.invalid)?'<p class="split-alert">有食物缺失或不含目标营养素，请编辑修复。</p>':''}${preworkoutFatOverTarget(m,r)?'<p class="split-alert">此组合含脂肪，超过练前餐脂肪目标。</p>':''}${target?`<p class="muted smalltext" style="margin:8px 0 0">已知部分 · 碳 ${n(r.totals.carbs)} g / 蛋 ${n(r.totals.protein)} g / 脂 ${n(r.totals.fat)} g</p>`:''}${ops.length>1?`<div class="option-controls"><div class="sort-buttons"><button type="button" data-action="move-option" data-meal="${m}" data-macro="${k}" data-id="${esc(o.id)}" data-dir="-1" ${i===0?'disabled':''} aria-label="上移${esc(label)}">↑</button><button type="button" data-action="move-option" data-meal="${m}" data-macro="${k}" data-id="${esc(o.id)}" data-dir="1" ${i===ops.length-1?'disabled':''} aria-label="下移${esc(label)}">↓</button></div>${chosen?.id!==o.id?btn('choose-option','选作今天',{meal:m,macro:k,id:o.id},'small'):'<span class="muted smalltext">已选用</span>'}</div>`:''}</div>`;
    }).join('')}</div></section>`;
  }).join('')}</section>`;
}
function foodNutrition(f){return f.referenceEstimate?`${f.referenceMacro==='carbs'?'碳水':'蛋白质'} ${esc(f.referenceValue||n(f[f.referenceMacro])+'g')} · 参考估算`:`每${f.measure==='perItem'?'1'+esc(f.referenceUnit):'100g'} · 碳 ${n(f.carbs)}g / 蛋 ${n(f.protein)}g / 脂 ${n(f.fat)}g`;}
function foodDetail(fid){
  const f=C.food(state,fid);if(!f)return toast('未找到这项食物');
  dialog(esc(f.name),`<span class="tag">${esc(f.referenceGroup||'自定义')}</span><p class="food-detail-nutrition">${foodNutrition(f)}</p>${!f.referenceEstimate?`<p class="muted smalltext">热量 ${n(f.kcal)} kcal</p>`:''}${f.referenceGi?`<p class="muted smalltext">GI：${esc(f.referenceGi)} · 原资料</p>`:''}<p class="notes-text">${esc(f.referenceNote||f.note||'暂无额外说明')}</p>${f.referenceEstimate?'<div class="notice smalltext">参考资料的营养信息可能不完整，实际包装优先。</div>':''}<div class="actions">${btn('food-use','加入食谱',{id:f.id},'primary')}${f.referenceEstimate?btn('clone-food','复制并补全',{id:f.id}):btn('edit-food','编辑食物',{id:f.id})}</div>`);
}

function renderFoods(){return heading('食品库',`搜索 ${C.foods(state).length} 项食物，查看营养与配餐。`,btn('go','返回',{route:foodsOrigin},'small'))+`<div class="search-area"><div class="search-field">${icon('search')}<input type="search" id="foodSearch" value="${esc(foodQuery)}" placeholder="搜索名称、类别或说明" aria-label="搜索食品库" autocomplete="off"></div><div class="segment">${[['all','全部'],['carbs','碳水'],['protein','蛋白质'],['custom','自定义']].map(([k,l])=>btn('food-filter',l,{k},foodFilter===k?'active':'')).join('')}</div></div><div class="row spread" style="margin:10px 0"><span id="foodCount" class="muted smalltext" aria-live="polite"></span>${btn('edit-food','＋ 自定义食物',{},'small')}</div><section class="card food-list" id="foodResults">${foodResults()}</section><p class="muted smalltext">参考资料可能只包含一种营养素。缺少的数据不代表真实为零。请核对食品包装的计量、生熟状态与完整营养。</p>`;}

function foodResults(){
  const list=C.searchFoods(state,foodQuery,foodFilter);
  setTimeout(()=>{if($('foodCount'))$('foodCount').textContent=`${list.length} 项结果`;},0);
  return list.length?list.map(f=>`<article class="food-card"><div class="row"><div><h3><button type="button" data-action="food-detail" data-id="${esc(f.id)}" class="food-title-button">${esc(f.name)}</button></h3><div class="row wrap"><span class="tag">${esc(f.referenceGroup||'自定义')}</span>${f.referenceGi?`<span class="tag">${esc(f.referenceGi)} GI</span>`:''}</div></div>${btn('food-use','配餐',{id:f.id},'small primary')}</div><p>${foodNutrition(f)}</p><details><summary>查看说明</summary><p>${esc(f.referenceNote||f.note||'暂无额外说明')}</p>${!f.referenceEstimate?btn('edit-food','编辑食物',{id:f.id},'small'):btn('clone-food','复制为自定义，补全营养',{id:f.id},'small')}</details></article>`).join(''):empty('没有找到食物','试试缩短关键词，或创建自定义食物。');
}
function weekDate(day){const today=C.dateKey(),offset=C.DAYS.indexOf(C.dayKey());return C.addDays(today,C.DAYS.indexOf(day)-offset);}
function weekOverview(){
  return `<div class="week-overview">${C.DAYS.map((d,i)=>{const rows=C.sortedEvents(state.schedule.days[d]),today=d===C.dayKey(),date=weekDate(d);return `<section class="week-day-card ${today?'today':''}"><button type="button" class="week-day-heading" data-action="open-schedule-day" data-day="${d}"><span><strong>${C.DAY_NAMES[i]}${today?' · 今天':''}</strong><small>${Number(date.slice(5,7))}/${Number(date.slice(8))} · ${rows.length} 项</small></span><span aria-hidden="true">↗</span></button>${rows.length?rows.map(r=>`<button type="button" class="week-event tone-${eventTone(r)}" data-action="edit-week-event" data-day="${d}" data-id="${esc(r.id)}"><span class="week-event-time">${esc(r.start||'—')} — ${r.end<r.start?'次日 ':''}${esc(r.end)}</span><strong>${esc(r.title)}</strong>${r.notes?`<small>${esc(r.notes)}</small>`:''}</button>`).join(''):`<button type="button" class="week-empty" data-action="open-schedule-day" data-day="${d}">＋ 安排这一天</button>`}</section>`;}).join('')}</div>`;
}
function daySchedule(){
  const rows=C.sortedEvents(state.schedule.days[scheduleDay]),isToday=scheduleDay===C.dayKey(),status=C.scheduleStatus(state),current=isToday?status.active[0]:null;
  return `<div class="day-tabs schedule-days">${C.DAYS.map((d,i)=>{const date=weekDate(d);return `<button type="button" data-action="schedule-day" data-day="${d}" class="${scheduleDay===d?'active':''}" aria-pressed="${scheduleDay===d}"><span>${d===C.dayKey()?'今天':C.DAY_NAMES[i]}</span><small>${Number(date.slice(5,7))}/${Number(date.slice(8))}</small><span class="day-dot ${state.schedule.days[d].length?'has-events':''}" aria-hidden="true"></span></button>`;}).join('')}</div><section class="card schedule-card"><div class="row spread"><div><h2>${C.DAY_NAMES[C.DAYS.indexOf(scheduleDay)]}${isToday?' · 今天':''}</h2><p class="muted smalltext">${fullDate(weekDate(scheduleDay))} · ${rows.length} 项安排</p></div>${btn('edit-event','＋ 添加',{},'small primary')}</div>${current?`<div class="schedule-focus"><span class="eyebrow">正在进行${current.startedYesterday?' · 承接昨夜':''}</span><strong>${esc(current.event.title)}</strong><small>至 ${esc(current.event.end)}${current.event.end<current.event.start&&!current.startedYesterday?'（次日）':''}</small></div>`:''}<div class="day-timeline">${rows.length?rows.map(r=>timeline(r,false)).join(''):empty('当天还没有作息','点「添加」设置起止时间，或先填入示例。')}</div><div class="actions">${rows.length?btn('copy-schedule','复制到其他日期',{},'small ghost'):btn('schedule-example','填入示例',{},'small ghost')}</div></section>`;
}

function renderSchedule(){return heading('作息安排','按周重复，支持跨夜安排。',btn('export-image','导出图',{kind:'schedule'},'small'))+`<div class="segment">${btn('schedule-view','按天查看',{view:'day'},scheduleView==='day'?'active':'')}${btn('schedule-view','一周总览',{view:'week'},scheduleView==='week'?'active':'')}</div>${scheduleView==='week'?weekOverview():daySchedule()}<section class="card"><div class="row spread"><h2>一周备注</h2>${btn('schedule-notes','编辑',{},'small')}</div><p class="notes-text">${esc(state.schedule.notes||'记下需要灵活调整的安排。')}</p><p class="muted smalltext">这些安排每周重复。结束时间早于开始时间时，按跨夜显示“次日”。</p></section>`;}

function editProfile(){
  const p=state.profile,days=C.dateDiff(p.goalStartDate,p.goalEndDate)+1;
  form('身体与计划参数','profile',`<div class="notice field full">${state.profileReady?'':'当前是示例参数，请先按实际情况修改。'}脂肪每天固定 ${C.DAILY_FAT} g（${C.FAT_KCAL} kcal），其余目标按下方参数计算。</div>${select('性别参数','gender',[['male','男'],['female','女']],p.gender)}${field('当前体重 / kg','weight',p.weight,'number','required min="30" max="400" step="0.1" inputmode="decimal"')}${field('身高 / cm','height',p.height,'number','required min="100" max="250" step="0.1" inputmode="decimal"')}${field('年龄','age',p.age,'number','required min="14" max="100" step="1"')}${select('力量训练热量 / kcal','level',[[150,'150'],[200,'200'],[250,'250']],p.level)}${field('有氧热量 / kcal','aerobic',p.aerobic,'number','min="0" max="3000" step="1" required')}${field('蛋白质系数 / g·kg⁻¹','protein',p.protein,'number','min="0" max="4" step="0.1" required')}${field('目标体重 / kg','targetWeight',p.targetWeight,'number','required min="30" max="400" step="0.1"')}<div class="field full meal-divider"><h3>减脂日期</h3><small>从你选择的当天开始。直接选结束日期，或按时长计算。</small></div>${field('开始日期','goalStartDate',p.goalStartDate,'date','required')}${field('结束日期','goalEndDate',p.goalEndDate,'date',`required min="${esc(p.goalStartDate)}" max="${esc(C.addDays(p.goalStartDate,1819))}"`)}<div class="duration-inputs field full"><div class="field"><label for="goalDurationWeeks">周数</label><input type="number" id="goalDurationWeeks" value="${Math.floor(days/7)}" min="0" max="260" step="1" inputmode="numeric"></div><span>＋</span><div class="field"><label for="goalDurationDays">天数</label><input type="number" id="goalDurationDays" value="${days%7}" min="0" max="6" step="1" inputmode="numeric"></div></div><div id="goalDateSummary" class="notice field full" aria-live="polite"></div><div class="field full"><small>支持 1 至 1820 天。目标热量按平衡热量的 64% 计算，计划时长用于计算平均每 7 天的减重目标。</small></div>`);
  updateGoalDates();
}
function updateGoalDates(source){
  const form=document.querySelector('[data-form="profile"]');if(!form)return;
  const start=form.elements.goalStartDate,end=form.elements.goalEndDate,weeks=$('goalDurationWeeks'),extra=$('goalDurationDays'),box=$('goalDateSummary');
  if(!C.dateValid(start.value)){box.textContent='请选择有效的开始日期。';return;}
  end.min=start.value;end.max=C.addDays(start.value,1819);
  if(source==='duration'){
    weeks.setCustomValidity('');extra.setCustomValidity('');
    const count=Number(weeks.value)*7+Number(extra.value);
    if(!weeks.validity.valid||!extra.validity.valid||!Number.isInteger(count)||count<1||count>1820){weeks.setCustomValidity('请设置 1—1820 天的时长');box.textContent='时长需为 1—1820 天。';return;}
    end.value=C.addDays(start.value,count-1);
  }
  const days=C.dateValid(end.value)?C.dateDiff(start.value,end.value)+1:0;
  end.setCustomValidity(days<1||days>1820?'结束日期需在开始日期之后或同一天，且时长不超过 1820 天。':'');
  if(days<1||days>1820){box.textContent='请检查结束日期，时长需为 1—1820 天。';return;}
  if(source!=='duration'){weeks.setCustomValidity('');extra.setCustomValidity('');weeks.value=Math.floor(days/7);extra.value=days%7;}
  box.textContent=`共 ${days} 天，${Math.floor(days/7)} 周 ${days%7} 天。首尾日期都计算在内。`;
}

function editExercise(eid){const e=currentDay().exercises.find(x=>x.id===eid)||{name:'',sets:3,reps:'',weight:'',unit:'kg',rest:90,notes:''};form(eid?'编辑动作':'添加动作','exercise',`${field('动作名称','name',e.name,'text','required maxlength="80" placeholder="例如：杠铃卧推"')}${field('组数','sets',e.sets,'number','required min="1" max="30" step="1"')}${field('每组次数','reps',e.reps,'text','maxlength="30" placeholder="例如：8–12"')}${field('重量','weight',e.weight,'text','inputmode="decimal" maxlength="20" placeholder="例如：40"')}${select('重量单位','unit',[['kg','kg'],['lb','lb'],['自重','自重']],e.unit)}${field('组间休息 / 秒','rest',e.rest,'number','required min="0" max="3600" step="1"')}${area('动作备注','notes',e.notes,'maxlength="2000" placeholder="动作要点、热身组、器械设置等"')}${eid?`<div class="field full">${btn('delete-exercise','删除这个动作',{id:eid},'danger')}</div>`:''}`,{id:eid||''});}
function editFood(fid,clone=false){const original=C.food(state,fid),f=original?C.copy(original):{name:'',measure:'per100g',carbs:0,protein:0,fat:0,kcal:0,referenceUnit:'份',note:''};if(clone){f.name+='（自定义）';f.note='源自参考资料。请核对并补全营养标签。\n'+(f.referenceNote||'');}form(clone?'补全参考食物':fid?'编辑食物':'自定义食物','food',`<div class="notice field full">请填写同一计量单位的完整营养。按“每份”录入时，可将一份定义成一个、一盒或一袋。食谱将取整数份。</div>${field('食物名称','name',f.name,'text','required maxlength="60"')}${select('计量基准','measure',[['per100g','每 100g'],['perItem','每 1 份']],f.measure)}${field('份的显示单位','referenceUnit',f.referenceUnit||'份','text','maxlength="12" placeholder="个 / 盒 / 袋"')}${select('食物分类','category',[['staple','主食'],['protein','肉蛋'],['dairy','乳制品'],['fruitveg','蔬果'],['fat','脂肪来源'],['mixed','混合食物']],f.category||'mixed')}${['carbs','protein','fat','kcal'].map((k,i)=>field(['碳水 / g','蛋白质 / g','脂肪 / g','热量 / kcal（0 则自动计算）'][i],k,f[k],'number','required min="0" max="50000" step="0.1"')).join('')}${area('备注','note',f.note||'','maxlength="1500"')}${fid&&!clone?`<div class="field full">${btn('delete-food','删除自定义食物',{id:fid},'danger')}</div>`:''}`,{id:clone?'':fid||''});}
function optionEditor(m,k,oid,foodId,type=state.dietType){if(!C.mealsFor(type).includes(m))return toast('请选择对应日型中的餐次');const existing=state.recipes[type][m][k].find(o=>o.id===oid);optionDraft={meal:m,macro:k,type,option:existing?C.copy(existing):{id:C.uid(),name:'',components:[]},isNew:!existing};if(foodId)optionDraft.option.components.push({id:C.uid(),foodId,share:100,fixedCount:0});renderOptionEditor();}
function syncOptionDraft(){if(!optionDraft)return;const form=document.querySelector('[data-form="option"]');if(!form)return;optionDraft.option.name=form.elements.name.value;form.querySelectorAll('[data-component]').forEach(el=>{const c=optionDraft.option.components.find(c=>c.id===el.dataset.component);if(c){c.share=C.num(el.querySelector('[name="share"]').value,0,100,100);c.fixedCount=C.num(el.querySelector('[name="fixedCount"]')?.value||0,0,1000);}});}
function renderOptionEditor(){const d=optionDraft,o=d.option;dialog(`${dayName(d.type)} · ${C.MEAL_NAMES[d.meal]} · ${d.macro==='carbs'?'碳水':'蛋白质'}组合`,`<form data-form="option"><div class="form-grid">${field('方案名称（可选）','name',o.name,'text','maxlength="80" placeholder="例如：米饭＋红薯"')}</div><p class="muted smalltext" style="margin-top:14px">此方案中的食物一起吃。自动分配按“份额”比例分摊本组目标，按比例分配即可。按份计量的食物可固定数量，0 表示自动。</p>${o.components.map(c=>{const f=C.food(state,c.foodId);return `<div class="component" data-component="${esc(c.id)}"><div class="row spread"><h3>${esc(f?.name||'食物已缺失')}</h3>${btn('remove-component','移除',{id:c.id},'small ghost')}</div>${d.meal==='preworkout'&&f?`<p class="ingredient-fat ${f.fat>0?'attention':''}">${preworkoutFatLabel(f)}</p>`:''}<div class="form-grid"><div class="field"><label for="share-${esc(c.id)}">自动分配份额</label><input id="share-${esc(c.id)}" name="share" value="${c.share}" type="number" required min="0" max="100" step="0.1"></div>${f?.measure==='perItem'?`<div class="field"><label for="fixed-${esc(c.id)}">固定数量 / ${esc(f.referenceUnit||'份')}</label><input id="fixed-${esc(c.id)}" name="fixedCount" value="${c.fixedCount}" type="number" required min="0" max="1000" step="1"></div>`:''}</div></div>`;}).join('')}<div class="actions">${btn('pick-food','＋ 从食品库加入食物',{},'primary')}</div><div class="dialog-footer">${btn('close','取消')}<button type="submit" class="primary">保存组合</button></div>${!d.isNew?`<div class="actions">${btn('delete-option','删除此备选方案',{},'danger small ghost')}</div>`:''}</form>`);}
function picker(){syncOptionDraft();dialog('选择食物',`<input type="search" id="pickerSearch" placeholder="搜索参考资料与自定义食物" aria-label="搜索可用食物"><p class="muted smalltext" style="margin:10px 0">只显示可用于${optionDraft.macro==='carbs'?'碳水':'蛋白质'}组的食物。</p><div id="pickerResults">${pickerRows('')}</div><div class="actions">${btn('back-option','返回组合',{},'ghost')}</div>`);}
function pickerRows(q){return C.foods(state).filter(f=>C.eligible(f,optionDraft.macro)&&f.name.toLowerCase().includes(q.toLowerCase())).map(f=>`<div class="food-card row spread"><div><strong>${esc(f.name)}</strong><p>${f.referenceEstimate?'参考估算 · '+esc(f.referenceValue):'每'+(f.measure==='perItem'?'1'+esc(f.referenceUnit):'100g')+' · '+n(f[optionDraft.macro])+'g'}</p>${optionDraft.meal==='preworkout'?`<span class="ingredient-fat ${f.fat>0?'attention':''}">${preworkoutFatLabel(f)}</span>`:''}</div>${btn('add-component','加入',{id:f.id},'small')}</div>`).join('')||empty('没有找到','可到食品库添加自定义食物。');}
function foodUse(fid){const f=C.food(state,fid),opts=['carbs','protein'].filter(k=>C.eligible(f,k));if(!opts.length)return toast('此食物不含可配餐的碳水或蛋白质，可记录在备注里。');form('用这项食物建立食谱','food-use',`<div class="field full"><h3>${esc(f.name)}</h3><p class="muted smalltext">下一步可加入其他食物，组成新的备选方案。</p></div>${select('日型','type',[['train','训练日'],['rest','休息日']],state.dietType)}${select('哪一餐','meal',mealChoices(state.dietType),'breakfast')}${select('营养组','macro',opts.map(k=>[k,k==='carbs'?'碳水':'蛋白质']),opts[0])}`,{id:fid});}
function editEvent(eid){const r=state.schedule.days[scheduleDay].find(r=>r.id===eid)||{start:'',end:'',title:'',notes:''};form('编辑'+C.DAY_NAMES[C.DAYS.indexOf(scheduleDay)]+'作息','event',`${field('开始时间','start',r.start,'time','required')}${field('结束时间','end',r.end,'time','required')}${field('事项','title',r.title,'text','required maxlength="150"')}${area('备注','notes',r.notes,'maxlength="1000"')}${eid?`<div class="field full">${btn('delete-event','删除此事项',{id:eid},'danger')}</div>`:''}`,{id:eid||''});}
function renderTimer(){
 const el=$('timerBar'),t=state.timer;el.hidden=!t;document.body.classList.toggle('has-timer',!!t);
 if(!t){el.replaceChildren();return;}
 const remain=Math.max(0,Math.ceil((t.endAt-Date.now())/1000));
 el.classList.toggle('ready',remain===0);
 if(!el.childElementCount)el.innerHTML=`<div class="timer-label"><small></small><strong></strong></div><div class="row">${btn('timer-add','＋30 秒')}${btn('timer-stop','结束')}</div>`;
 el.querySelector('small').textContent=t.label||'组间休息';
 el.querySelector('strong').textContent=remain?String(Math.floor(remain/60)).padStart(2,'0')+':'+String(remain%60).padStart(2,'0'):'休息结束';
 el.querySelector('[data-action="timer-stop"]').textContent=remain?'结束':'收起';
}
function startRest(sec,label){if(!Number(sec))return toast('这个动作没有设置休息时间');state.timer={endAt:Date.now()+Number(sec)*1000,label};save();renderTimer();}
function historyDetail(id){const a=state.strength.history.find(x=>x.id===id);if(!a)return;const st=C.sessionStats(a);dialog(esc(a.name),`<p class="muted smalltext">${sessionDate(a.startedAt)} · ${duration(a)} · 完成 ${st.done}/${st.total} 组</p><p class="muted smalltext">记录训练量 ${n(st.volumeKg)} kg·次${st.volumeLb?' / '+n(st.volumeLb)+' lb·次':''}。仅统计已勾选且实际次数为单一数字的负重组，不包含自重。</p>${a.exercises.map(e=>`<h3>${esc(e.name)}</h3><div class="table-scroll"><table><thead><tr><th>组</th><th>次数</th><th>${e.unit}</th><th>状态</th></tr></thead><tbody>${e.setsLog.map((s,i)=>`<tr><td>${i+1}</td><td>${esc(s.reps||'—')}</td><td>${esc(s.weight||'—')}</td><td>${s.done?'完成':'未完成'}</td></tr>`).join('')}</tbody></table></div>${e.notes?`<p class="notes-text">${esc(e.notes)}</p>`:''}`).join('')}<h3 style="margin-top:18px">训练备注</h3><p class="prewrap muted">${esc(a.notes||'无')}</p><div class="actions">${btn('delete-history','删除这条记录',{id:a.id},'danger small')}${btn('close','关闭',{},'primary')}</div>`);}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
function exportBackup(){download(new Blob([JSON.stringify(C.backup(state))],{type:'application/json'}),`Fitness_备份_${C.dateKey()}.json`);toast('已发起下载，请确认文件已保存');}
function summary(s){return `${s.foods.length} 项自定义食物、${C.DAYS.reduce((n,d)=>n+s.schedule.days[d].length,0)} 条作息、${Object.values(s.recipes).flatMap(t=>Object.values(t)).reduce((n,m)=>n+m.carbs.length+m.protein.length,0)} 个配餐方案、${s.strength.history.length} 条训练记录${s.strength.active?'，以及 1 次进行中的训练':''}`;}
async function importFile(file){if(!file)return;if(file.size>32*1024*1024)return toast('备份超过 32 MB，未导入');try{const result=C.importBackup(JSON.parse(await file.text()));dialog('确认导入备份',`<p>${esc(summary(result.state))}</p><div class="notice warning">这会替换当前设备的全部应用数据。请先导出当前备份。${result.legacy?'此备份不含力量训练记录。':''}</div><p class="muted smalltext">训练计划只保留四分化，已有训练记录可继续查看。脂肪目标按每天 ${C.DAILY_FAT} g 重新计算。缺失的食物会提示修复。</p><div class="actions">${btn('backup','先备份当前数据')}${btn('confirm-import','确认替换',{},'primary')}</div>`);pendingImport=result.state;}catch(e){toast('导入失败：'+e.message);}finally{$('importFile').value='';}}
let pendingImport=null;
document.addEventListener('click',async event=>{const b=event.target.closest('[data-action]');if(!b)return;const d=b.dataset,a=d.action;try{switch(a){
case 'go':if(d.route==='foods')foodsOrigin=route==='today'?'today':'diet';if(route==='today'&&d.route==='schedule'){scheduleDay=C.dayKey();scheduleView='day';}close();location.hash=d.route;break;
case 'close':close();break;
case 'profile':editProfile();break;
case 'open-foods':foodsOrigin=route==='today'?'today':'diet';foodFilter='all';foodQuery=d.query??(route==='today'?homeFoodQuery:'');close();if(route==='foods')render();else location.hash='foods';break;
case 'food-detail':foodDetail(d.id);break;
case 'move-option':{const list=state.recipes[state.dietType][d.meal][d.macro],index=list.findIndex(o=>o.id===d.id);if(C.reorderOption(state,state.dietType,d.meal,d.macro,d.id,index+Number(d.dir))){save();render();toast('顺序已调整');}break;}
case 'schedule-view':scheduleView=d.view;render();break;
case 'open-schedule-day':scheduleDay=d.day;scheduleView='day';render();window.scrollTo(0,0);break;
case 'edit-week-event':scheduleDay=d.day;editEvent(d.id);break;
case 'theme':setAppearance(d.mode);render();break;
case 'formula':dialog('营养目标的计算方式',formulaBody());break;
case 'install-help':installHelp();break;
case 'open-plan':{
 const plan=currentPlan();const i=plan.days.findIndex(x=>x.id===d.id);
 trainTab=i>=0?i:Math.max(0,plan.days.findIndex(x=>x.exercises.length));location.hash='training';break;
}
case 'meal-tab':{
 const offset=document.querySelector('.meal-tabs')?.getBoundingClientRect().top;
 selectedMeal=d.meal;render();
 if(offset!==undefined&&offset<10)document.querySelector('.meal-tabs').scrollIntoView({block:'start'});
 break;
}
case 'open-meal':selectedMeal=d.meal;showAllMeals=false;location.hash='diet';break;
case 'show-meals':showAllMeals=!showAllMeals;render();break;
case 'train-tab':trainTab=Number(d.i);render();if(d.day)window.scrollTo(0,0);break;
case 'edit-day':{const x=currentDay();form('训练日信息','day',`${field('训练日名称','name',x.name,'text','required maxlength="80"')}${field('训练部位','parts',x.parts,'text','maxlength="150" placeholder="例如：胸部 / 肱三头肌"')}${area('训练日备注','notes',x.notes,'maxlength="3000"')}`);break;}
case 'edit-exercise':editExercise(d.id);break;
case 'delete-exercise':if(confirm('删除这个计划动作？已有训练记录不受影响。')){currentDay().exercises=currentDay().exercises.filter(e=>e.id!==d.id);save();close();render();}break;
case 'move-exercise':{const es=currentDay().exercises,i=es.findIndex(e=>e.id===d.id),j=i+Number(d.dir);if(j>=0&&j<es.length){[es[i],es[j]]=[es[j],es[i]];save();render();}break;}
case 'edit-week':{const p=currentPlan();form('安排一周训练','week',C.DAYS.map((d,i)=>select(C.DAY_NAMES[i],d,[['','休息 / 待定'],...p.days.map(x=>[x.id,x.name+(x.parts?' · '+x.parts:'')])],p.week[d])).join(''));if(d.day)$('f-'+d.day)?.focus();break;}
case 'start':if(state.strength.active){location.hash='session';toast('先继续或结束当前训练');break;}state.strength.active=C.startSession(currentPlan().days.find(x=>x.id===d.id));save();location.hash='session';break;
case 'set-done':{const e=state.strength.active.exercises[Number(d.e)],s=e.setsLog[Number(d.s)];s.done=!s.done;if(s.done&&e.rest)startRest(e.rest,e.name);
 else if(!s.done&&state.timer?.label===e.name)state.timer=null;
 save();render();const target=document.querySelector(`[data-action="set-done"][data-e="${d.e}"][data-s="${d.s}"]`);target?.focus({preventScroll:true});
 if(target&&target.getBoundingClientRect().bottom>innerHeight-(state.timer?166:84))target.scrollIntoView({block:'center'});break;}
case 'rest':startRest(d.seconds,d.label);break;
case 'timer-add':if(state.timer){state.timer.endAt=Math.max(Date.now(),state.timer.endAt)+30000;save();renderTimer();}break;
case 'timer-stop':state.timer=null;save();renderTimer();break;
case 'finish-session':{if(state.strength.history.length>=5000){toast('历史已达 5000 条，请先备份并整理记录');break;}const a=state.strength.active,st=C.sessionStats(a);if(!confirm(st.done<st.total?`仅完成 ${st.done}/${st.total} 组，仍要结束并保存记录吗？`:'结束并保存这次训练吗？'))break;a.endedAt=new Date().toISOString();state.strength.history.push(a);state.strength.active=null;state.timer=null;const ok=save();location.hash='history';toast(ok?'训练记录已保存':'训练记录仅在内存中，请立即备份');break;}
case 'discard-session':if(confirm('放弃这次训练？本次实际记录将删除，计划保留。')){state.strength.active=null;state.timer=null;save();location.hash='training';}break;
case 'history-detail':historyDetail(d.id);break;
case 'delete-history':if(confirm('永久删除这条训练记录？可从你此前导出的备份恢复。')){state.strength.history=state.strength.history.filter(x=>x.id!==d.id);save();close();render();}break;
case 'diet-type':state.dietType=d.t;save();render();break;
case 'edit-splits':editSplits();break;
case 'edit-option':optionEditor(d.meal,d.macro,d.id);break;
case 'pick-food':picker();break;
case 'back-option':renderOptionEditor();break;
case 'add-component':if(optionDraft.option.components.length>=50)return toast('每个组合最多 50 项食物');optionDraft.option.components.push({id:C.uid(),foodId:d.id,share:100,fixedCount:0});renderOptionEditor();break;
case 'remove-component':syncOptionDraft();optionDraft.option.components=optionDraft.option.components.filter(c=>c.id!==d.id);renderOptionEditor();break;
case 'delete-option':if(confirm('删除此备选方案？')){const x=optionDraft;state.recipes[x.type][x.meal][x.macro]=state.recipes[x.type][x.meal][x.macro].filter(o=>o.id!==x.option.id);save();close();render();}break;
case 'choose-option':todayData().choices[mealKey(d.meal,d.macro)]=d.id;save();render();break;
case 'copy-diet':{
 const from=state.dietType,to=from==='train'?'rest':'train';
 if(confirm('将早餐、午餐和晚餐的食谱组合复制到'+dayName(to)+'？对应的原有组合会被覆盖。')){
   for(const meal of C.mealsFor('rest'))state.recipes[to][meal]=C.copy(state.recipes[from][meal]);
   save();toast('三餐食谱已复制');
 }
 break;
}
case 'food-filter':foodFilter=d.k;render();break;
case 'edit-food':editFood(d.id);break;
case 'clone-food':editFood(d.id,true);break;
case 'food-use':foodUse(d.id);break;
case 'delete-food':if(confirm('删除此自定义食物？已引用的食谱会显示缺失，需重新选择食物。')){state.foods=state.foods.filter(f=>f.id!==d.id);save();close();render();}break;
case 'schedule-day':scheduleDay=d.day;render();break;
case 'check-schedule':{const v=todayData(),i=v.checks.indexOf(d.id);if(i<0)v.checks.push(d.id);else v.checks.splice(i,1);save();render();break;}
case 'edit-event':editEvent(d.id);break;
case 'delete-event':if(confirm('删除这条作息？')){state.schedule.days[scheduleDay]=state.schedule.days[scheduleDay].filter(r=>r.id!==d.id);save();close();render();}break;
case 'copy-schedule':form('复制当前作息','copy-schedule',`<div class="notice field full">将用${C.DAY_NAMES[C.DAYS.indexOf(scheduleDay)]}的作息替换勾选日期。原有内容会被覆盖。</div><div class="field full stack">${C.DAYS.filter(d=>d!==scheduleDay).map(d=>`<label class="inline-check"><input type="checkbox" name="targets" value="${d}">${C.DAY_NAMES[C.DAYS.indexOf(d)]}</label>`).join('')}</div>`);break;
case 'schedule-example':{
 const t=scheduleDay===C.dayKey()?state.dietType:currentPlan().week[scheduleDay]?'train':'rest';
 if(confirm('填入'+dayName(t)+'的作息示例？填入后可修改时间与事项。')){
   const evening=t==='train'
     ? [['18:00','18:30','练前餐'],['19:00','20:30','训练（按计划调整）'],['20:30','21:00','晚餐']]
     : [['18:30','19:00','晚餐']];
   state.schedule.days[scheduleDay]=[['07:30','08:00','起床与洗漱'],['08:00','08:30','早餐'],['12:30','13:00','午餐'],...evening,['23:30','07:30','睡觉']]
     .map(([start,end,title])=>({id:C.uid(),start,end,title,notes:''}));
   save();render();
 }
 break;
}
case 'schedule-notes':form('一周备注','schedule-notes',area('备注','notes',state.schedule.notes,'maxlength="3000"'));break;
case 'backup':exportBackup();break;
case 'raw-backup':download(new Blob([corruptRaw],{type:'application/json'}),'Fitness_待恢复原始数据.json');break;
case 'import':$('importFile').click();break;
case 'confirm-import':if(!pendingImport)break;if(!confirm('确认已备份，替换本机数据？'))break;state=pendingImport;trainTab=0;pendingImport=null;corruptRaw=null;conflictBlocked=false;save();close();render();toast(storageBlocked?'已读取备份，但未能保存到本机':'导入完成，请核对目标和食谱');break;
case 'reset':if(confirm('清空此应用在本机的所有计划和训练记录？请先导出备份。')&&confirm('再次确认：清空后只能从你自己的备份恢复。')){state=C.defaults();trainTab=0;corruptRaw=null;conflictBlocked=false;save();render();toast(storageBlocked?'本机未能写入清空结果，请检查存储权限':'本机数据已清空。可从已有备份恢复');}break;
case 'check-update':await checkUpdate();break;
case 'update-app':if($('editor').open){toast('请先保存或关闭正在编辑的表单，再更新');break;}if(waitingWorker&&save()){waitingWorker.postMessage({type:'SKIP_WAITING'});}else toast('请先保存或导出备份，再更新');break;
case 'export-image':await exportImage(d.kind);break;
case 'download-image':if(exportBlob)download(exportBlob,exportName);break;
case 'share-image':if(exportBlob&&navigator.canShare?.({files:[new File([exportBlob],exportName,{type:'image/png'})]}))await navigator.share({files:[new File([exportBlob],exportName,{type:'image/png'})]});else toast('当前浏览器不支持图片分享，请下载或长按图片');break;
}}catch(e){toast(e.message||'操作未完成，请稍后重试');}});
document.addEventListener('submit',event=>{const f=event.target.closest('[data-form]');if(!f)return;event.preventDefault();const v=Object.fromEntries(new FormData(f)),kind=f.dataset.form;try{switch(kind){
case 'profile':{const p=C.copy(state.profile);for(const k of ['gender','goalStartDate','goalEndDate'])p[k]=v[k];for(const k of ['weight','height','age','targetWeight','level','aerobic','protein'])p[k]=Number(v[k]);const days=C.dateDiff(p.goalStartDate,p.goalEndDate)+1;if(!C.dateValid(p.goalStartDate)||!C.dateValid(p.goalEndDate)||days<1||days>1820)return toast('请检查减脂起止日期');if(p.targetWeight>=p.weight)return toast('目标体重需低于当前体重');p.goalWeeks=days/7;state.profile=p;state.profileReady=true;break;}
case 'day':if(!v.name.trim())return toast('请填写训练日名称');Object.assign(currentDay(),{name:v.name.trim(),parts:v.parts.trim(),notes:v.notes});break;
case 'exercise':{if(!v.name.trim())return toast('请填写动作名称');const es=currentDay().exercises,e=C.normalizeExercise({...v,id:f.dataset.id||C.uid()}),i=es.findIndex(x=>x.id===e.id);if(i>=0)es[i]=e;else if(es.length>=100)return toast('每练最多 100 个动作');else es.push(e);break;}
case 'week':for(const d of C.DAYS)currentPlan().week[d]=v[d];break;
case 'splits':{
 const t=state.dietType;
 for(const m of C.mealsFor(t))state.mealSplits[t][m]={carbs:Number(v[m+'_carbs']),protein:Number(v[m+'_protein'])};
 break;
}
case 'option':{syncOptionDraft();const d=optionDraft;if(!d.option.components.length)return toast('请至少加入一种食物');if(d.option.components.some(c=>!C.food(state,c.foodId)))return toast('请移除缺失食物后保存');const arr=state.recipes[d.type][d.meal][d.macro],i=arr.findIndex(o=>o.id===d.option.id);if(i<0&&arr.length>=50)return toast('每组最多 50 个方案');state.dietType=d.type;selectedMeal=d.meal;if(i>=0)arr[i]=C.copy(d.option);else arr.push(C.copy(d.option));break;}
case 'food-use':optionEditor(v.meal,v.macro,null,f.dataset.id,v.type);return;
case 'food':{const max=v.measure==='perItem'?5000:100;if(['carbs','protein','fat'].some(k=>Number(v[k])>max))return toast(`此计量方式下每项营养素不能超过 ${max}g`);const food=C.normalizeFood({...v,id:f.dataset.id||C.uid()}),i=state.foods.findIndex(x=>x.id===food.id);if(i>=0)state.foods[i]=food;else if(state.foods.length>=5000)return toast('自定义食物最多 5000 项');else state.foods.push(food);break;}
case 'event':{if(!v.title.trim())return toast('请填写事项名称');if(v.start===v.end)return toast('开始和结束时间不能相同');const rows=state.schedule.days[scheduleDay],r={id:f.dataset.id||C.uid(),start:v.start,end:v.end,title:v.title.trim(),notes:v.notes},i=rows.findIndex(x=>x.id===r.id);if(i>=0)rows[i]=r;else if(rows.length>=150)return toast('每天最多 150 项作息');else rows.push(r);rows.sort((a,b)=>a.start.localeCompare(b.start));break;}
case 'copy-schedule':{const days=new FormData(f).getAll('targets');if(!days.length)return toast('请至少选择一天');if(!confirm('确认替换所选日期的作息？'))return;for(const d of days)state.schedule.days[d]=state.schedule.days[scheduleDay].map(r=>({...C.copy(r),id:C.uid()}));break;}
case 'schedule-notes':state.schedule.notes=v.notes;break;
}save();close();render();toast(storageBlocked||corruptRaw||conflictBlocked?'修改仅在内存中，请导出备份':'已保存');}catch(e){toast('保存失败：'+e.message);}});
document.addEventListener('input',event=>{const el=event.target;if(el.dataset.log){const e=state.strength.active?.exercises[Number(el.dataset.e)],s=e?.setsLog[Number(el.dataset.s)];if(s){s[el.dataset.log]=el.value;save();}}if(el.dataset.splitMacro)updateSplitTotals();if(el.id==='sessionNotes'&&state.strength.active){state.strength.active.notes=el.value;save();}if(el.id==='homeFoodSearch'){homeFoodQuery=el.value;$('homeFoodResults').innerHTML=homeFoodResults();}if(['f-goalStartDate','f-goalEndDate','goalDurationWeeks','goalDurationDays'].includes(el.id))updateGoalDates(el.id.startsWith('goalDuration')?'duration':'date');if(el.id==='foodSearch'){foodQuery=el.value;$('foodResults').innerHTML=foodResults();}if(el.id==='pickerSearch')$('pickerResults').innerHTML=pickerRows(el.value);});
document.addEventListener('change',event=>{
 const el=event.target;
 if(el.matches('[data-nuts]')){
   todayData().nuts=el.checked;
   save();
   const text=el.closest('details')?.querySelector('summary span');
   if(text)text.textContent=el.checked?'今日已补充':'按需补充';
 }
 if(el.id==='f-type'&&el.closest('[data-form="food-use"]')){
   const meal=$('f-meal'),previous=meal.value;
   meal.replaceChildren(...mealChoices(el.value).map(([value,label])=>new Option(label,value)));
   meal.value=C.mealsFor(el.value).includes(previous)?previous:'breakfast';
 }
 if(el.id==='importFile')importFile(el.files[0]);
});
window.addEventListener('hashchange',()=>{close();render();window.scrollTo(0,0);$('app').focus({preventScroll:true});});
document.querySelectorAll('[data-tab]').forEach(tab=>tab.addEventListener('click',()=>{if(location.hash===tab.hash)window.scrollTo(0,0);}));
window.addEventListener('storage',event=>{if(event.key!==STORE&&event.key!==null)return;conflictBlocked=true;$('critical').textContent='另一窗口更改了本机数据，已暂停本窗口自动保存。请先导出当前备份，再刷新读取最新数据。避免在多个窗口同时编辑。';$('critical').hidden=false;$('saveState').textContent='多窗口冲突 · 未保存';});
document.addEventListener('visibilitychange',()=>{if(!document.hidden){rollDate();renderTimer();if(!document.querySelector('dialog[open]')&&['today','schedule'].includes(route)&&!document.activeElement.matches('input,textarea,select'))render();}});
// Optional wide image exports use local Canvas. No remote capture library.
// Pointer events support touch and mouse without making the whole card block page scrolling.
let optionDrag=null;
function stopOptionDrag(commit){
  const d=optionDrag;if(!d)return;optionDrag=null;cancelAnimationFrame(d.frame);
  try{document.documentElement.releasePointerCapture(d.pointerId);}catch(e){}
  d.ghost?.remove();d.item.classList.remove('drag-source');document.body.classList.remove('sorting-options');
  if(d.started&&commit){const to=[...d.list.children].indexOf(d.item);if(C.reorderOption(state,d.type,d.meal,d.macro,d.id,to)){save();toast('备选顺序已保存');}}
  if(d.started){const y=window.scrollY;render();window.scrollTo(0,y);const h=[...document.querySelectorAll('[data-option-id]')].find(el=>el.dataset.optionId===d.id&&el.closest('.option-list').dataset.meal===d.meal&&el.closest('.option-list').dataset.macro===d.macro)?.querySelector('[data-drag-handle]');h?.focus({preventScroll:true});}
}
function moveOptionDrag(){
  const d=optionDrag;if(!d||!d.started)return;
  d.ghost.style.top=d.y-d.offset+'px';
  const siblings=[...d.list.children].filter(el=>el!==d.item);
  const after=siblings.find(el=>{const r=el.getBoundingClientRect();return d.y<r.top+r.height/2;});
  if(after)d.list.insertBefore(d.item,after);else d.list.appendChild(d.item);
}
document.addEventListener('pointerdown',event=>{
  const handle=event.target.closest('[data-drag-handle]');if(!handle||event.button!==0||!event.isPrimary)return;
  const item=handle.closest('[data-option-id]'),list=item.closest('.option-list'),rect=item.getBoundingClientRect();
  if(optionDrag)stopOptionDrag(false);
  optionDrag={item,list,id:item.dataset.optionId,...list.dataset,pointerId:event.pointerId,startY:event.clientY,y:event.clientY,offset:event.clientY-rect.top,rect,started:false,frame:0};
  event.preventDefault();document.documentElement.setPointerCapture(event.pointerId);
});
document.addEventListener('pointermove',event=>{
  const d=optionDrag;if(!d||event.pointerId!==d.pointerId)return;d.y=event.clientY;
  if(!d.started&&Math.abs(d.y-d.startY)>6){
    d.started=true;d.ghost=d.item.cloneNode(true);d.ghost.classList.add('drag-ghost');d.ghost.setAttribute('aria-hidden','true');d.ghost.querySelectorAll('button').forEach(b=>{b.tabIndex=-1;});
    Object.assign(d.ghost.style,{left:d.rect.left+'px',width:d.rect.width+'px',top:d.rect.top+'px'});document.body.appendChild(d.ghost);d.item.classList.add('drag-source');document.body.classList.add('sorting-options');
    const scroll=()=>{if(optionDrag!==d)return;const edgeTop=90,edgeBottom=window.innerHeight-140;let step=d.y<edgeTop?-Math.min(18,(edgeTop-d.y)/5):d.y>edgeBottom?Math.min(18,(d.y-edgeBottom)/5):0;const bounds=d.list.getBoundingClientRect();if(bounds.top>=edgeTop&&step<0||bounds.bottom<=edgeBottom&&step>0)step=0;if(step)window.scrollBy(0,step);moveOptionDrag();d.frame=requestAnimationFrame(scroll);};d.frame=requestAnimationFrame(scroll);
  }
  if(d.started){event.preventDefault();moveOptionDrag();}
},{passive:false});
document.addEventListener('pointerup',event=>{if(optionDrag?.pointerId===event.pointerId)stopOptionDrag(true);});
document.addEventListener('pointercancel',event=>{if(optionDrag?.pointerId===event.pointerId)stopOptionDrag(false);});
window.addEventListener('blur',()=>stopOptionDrag(false));
document.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&optionDrag){stopOptionDrag(false);return;}
  const h=event.target.closest('[data-drag-handle]');if(!h||!['ArrowUp','ArrowDown'].includes(event.key))return;
  event.preventDefault();const item=h.closest('[data-option-id]'),list=item.closest('.option-list'),d=list.dataset,id=item.dataset.optionId,index=[...list.children].indexOf(item),y=window.scrollY;
  if(C.reorderOption(state,d.type,d.meal,d.macro,id,index+(event.key==='ArrowUp'?-1:1))){save();render();window.scrollTo(0,y);[...document.querySelectorAll('[data-option-id]')].find(el=>el.dataset.optionId===id&&el.closest('.option-list').dataset.meal===d.meal&&el.closest('.option-list').dataset.macro===d.macro)?.querySelector('[data-drag-handle]').focus({preventScroll:true});toast('顺序已保存');}
});
let exportBlob=null,exportName='';
function exportSections(kind){if(kind==='schedule')return C.DAYS.map((d,i)=>({title:C.DAY_NAMES[i],lines:state.schedule.days[d].length?C.sortedEvents(state.schedule.days[d]).map(r=>`${r.start}–${r.end<r.start?'次日 ':''}${r.end}  ${r.title}${r.notes?' · '+r.notes:''}`):['尚未安排']}));const t=state.dietType;return C.mealsFor(t).map(m=>{const target=C.mealTarget(state,t,m),lines=[target?`目标 · 碳水 ${target.carbs} g / 蛋白质 ${target.protein} g / 脂肪 ${target.fat} g`:`脂肪目标 ${C.MEAL_FAT[m]} g · 其余待设置`];for(const k of ['carbs','protein']){const o=currentChoice(m,k,t);lines.push(k==='carbs'?'碳水 · 今日选用':'蛋白质 · 今日选用');if(!o)lines.push('尚未安排');else{const result=C.optionResult(state,o,k,target?.[k]||0);for(const x of result.items)lines.push(`${x.name}  ${target&&!x.missing?n(x.quantity)+x.unit:'—'}${x.estimated?'（参考估算）':''}`);if(preworkoutFatOverTarget(m,result))lines.push('此组合含脂肪，超过练前餐脂肪目标。');}}return {title:C.MEAL_NAMES[m],lines};});}
async function exportImage(kind){const sections=exportSections(kind),width=1440,colWidth=648,pad=54,gap=36,ctx=document.createElement('canvas').getContext('2d');ctx.font='30px -apple-system, BlinkMacSystemFont, sans-serif';const wrap=(s,w,font=30)=>{ctx.font=`${font}px -apple-system, BlinkMacSystemFont, sans-serif`;const lines=[];for(const para of String(s).split('\n')){let line='';for(const ch of para){if(ctx.measureText(line+ch).width>w&&line){lines.push(line);line=ch;}else line+=ch;}lines.push(line);}return lines;};const blocks=sections.map(s=>({...s,wrapped:s.lines.flatMap(l=>wrap(l,colWidth-56)),height:0}));blocks.forEach(b=>b.height=95+b.wrapped.length*44);const rows=[];for(let i=0;i<blocks.length;i+=2)rows.push(Math.max(blocks[i].height,blocks[i+1]?.height||0));const note=kind==='diet'?fatAllocationText(state.dietType)+'\n'+C.FAT_REMINDER+' '+C.FAT_REMINDER_NOTE:state.schedule.notes||'七天独立安排 · 具体时间按实际调整';const noteLines=wrap(note,width-pad*2-44,27),height=244+rows.reduce((a,b)=>a+b+gap,0)+noteLines.length*40+110;if(height>10000)return toast('内容过多，图片会太大。请减少备注或使用应用查看。');const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;const c=canvas.getContext('2d');c.fillStyle='#f9faf7';c.fillRect(0,0,width,height);c.fillStyle='#edf5ef';c.fillRect(0,0,width,188);c.fillStyle='#52615b';c.font='24px sans-serif';const g=C.calcGoals(state)?.[state.dietType];c.fillText(kind==='diet'?'Fitness   /   '+(g?`${g.calories} kcal   ·   碳水 ${g.carbs} g   ·   蛋白质 ${g.protein} g   ·   `:'')+`脂肪 ${C.DAILY_FAT} g / 天`:'Fitness   /   我的健身计划',pad,54);c.fillStyle='#293732';c.font='bold 50px sans-serif';c.fillText(kind==='schedule'?'一周作息表':(state.dietType==='train'?'训练日':'休息日')+'食谱',pad,122);c.font='24px sans-serif';c.fillText(C.dateKey(),width-210,122);let y=224;for(let i=0;i<blocks.length;i+=2){const h=rows[i/2];for(let j=0;j<2;j++){const b=blocks[i+j];if(!b)continue;const x=pad+j*(colWidth+gap);c.fillStyle='white';c.fillRect(x,y,colWidth,h);c.fillStyle='#2e6353';c.font='bold 34px sans-serif';c.fillText(b.title,x+28,y+51);c.font='30px sans-serif';c.fillStyle='#324e40';b.wrapped.forEach((l,k)=>c.fillText(l,x+28,y+100+k*44));}y+=h+gap;}c.fillStyle='#324e40';c.font='27px sans-serif';noteLines.forEach((l,i)=>c.fillText(l,pad,y+32+i*40));const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('图片生成失败');exportBlob=blob;exportName=`Fitness_${kind==='schedule'?'作息表':'食谱'}_${C.dateKey()}.png`;if(exportUrl)URL.revokeObjectURL(exportUrl);exportUrl=URL.createObjectURL(blob);dialog('宽版'+(kind==='schedule'?'作息表':'食谱'),`<p class="muted smalltext">1440px 宽、双栏布局。可下载、分享，或长按图片保存。${kind==='diet'?'食谱只包含今日选用的方案。':''}</p><img class="export-image" src="${exportUrl}" alt="${kind==='schedule'?'作息表':'食谱'}预览"><div class="actions">${btn('download-image','下载 PNG',{},'primary')}${btn('share-image','系统分享')}</div>`);}
function offlineLabel(){
 if(offlineReady)return '已缓存核心文件';
 if(swFailure)return '离线缓存未就绪，请联网后重试';
 if(location.protocol==='file:')return '本地预览，请通过 HTTPS 网站安装';
 if(!('serviceWorker'in navigator)||!window.isSecureContext)return '请在支持离线安装的 HTTPS 浏览器中打开';
 return '正在准备离线文件，请保持联网';
}
function updateStatus(){if($('offlineStatus'))$('offlineStatus').textContent=offlineLabel();}
function showNewVersion(reg){
 if(!reg.waiting||!navigator.serviceWorker.controller)return;
 waitingWorker=reg.waiting;$('updateBanner').hidden=false;
}
function watchWorker(reg){
 const worker=reg.installing;if(!worker)return;
 worker.addEventListener('statechange',()=>{
  if(worker.state==='installed')setTimeout(()=>showNewVersion(reg),0);
  if(worker.state==='redundant'&&!reg.active){swFailure=true;updateStatus();}
 });
}
async function checkUpdate(){
 if(location.protocol==='file:'||!('serviceWorker'in navigator)||!window.isSecureContext)return toast('请联网打开正式的 HTTPS 网址检查更新');
 if(!navigator.onLine)return toast('当前离线，请联网后检查更新');
 try{
   const reg=await navigator.serviceWorker.getRegistration();
   if(!reg){await initOffline();return toast('正在重新准备应用，请稍后查看离线状态');}
   await reg.update();showNewVersion(reg);
   if(reg.waiting)toast('新版已准备好，请点「保存并更新」');
   else if(reg.installing)toast('正在下载新版，请稍候');
   else toast('已是最新版本 · '+APP_VERSION);
 }catch(_){toast('未能检查更新，请确认网络后重试');}
}
async function initOffline(){
 if(!('serviceWorker'in navigator)||!window.isSecureContext||location.protocol==='file:')return;
 try{
  const reg=await navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'});
  let reloading=false;
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
   if(waitingWorker&&!reloading){reloading=true;location.reload();}
  });
  showNewVersion(reg);watchWorker(reg);reg.addEventListener('updatefound',()=>watchWorker(reg));
  const firstWorker=reg.installing;
  if(!reg.active&&firstWorker?.state==='redundant'){swFailure=true;updateStatus();return;}
  await navigator.serviceWorker.ready;
  const key='ranke-shell-'+encodeURIComponent(reg.scope)+'-'+APP_VERSION;
  const has=await caches.has(key);
  if(has){
   const cache=await caches.open(key);
   const paths=['./index.html','./core.js','./app.js','./styles.css','./foods.js','./manifest.webmanifest','./icons/mint32/fitness.svg',LAUNCHER_ICON];
   offlineReady=(await Promise.all(paths.map(path=>cache.match(new URL(path,reg.scope).href)))).every(Boolean);
  }
  swFailure=!offlineReady;updateStatus();showNewVersion(reg);
 }catch(_){swFailure=true;updateStatus();}
}
function rollDate(){
 const now=C.dateKey();
 if(now!==realDay&&!$('editor').open){
  realDay=now;scheduleDay=C.dayKey();if(['today','schedule','diet','settings','history'].includes(route))render();
 }
}
$('editor').addEventListener('close',()=>{optionDraft=null;$('dialogMsg').hidden=true;rollDate();});
load();
const assignedIndex=currentPlan().days.findIndex(d=>d.id===currentPlan().week[C.dayKey()]);
if(assignedIndex>=0)trainTab=assignedIndex;
render();initOffline();
setInterval(()=>{if(state.timer)renderTimer();rollDate();},1000);
window.addEventListener('pageshow',rollDate);
})();
