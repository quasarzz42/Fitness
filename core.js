(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./foods.js'));else root.RankeCore=factory(root.RANKE_FOODS);})(typeof globalThis!=='undefined'?globalThis:this,function(refs){
'use strict';
const DAYS=['mon','tue','wed','thu','fri','sat','sun'], DAY_NAMES=['周一','周二','周三','周四','周五','周六','周日'];
const MAIN_MEALS=['breakfast','lunch','dinner'];
const MEALS=[...MAIN_MEALS,'preworkout'], MEAL_NAMES={breakfast:'早餐',lunch:'午餐',dinner:'晚餐',preworkout:'练前餐'};
const mealsFor=type=>type==='rest'?MAIN_MEALS:MEALS;
const MEAL_FAT = Object.freeze({breakfast: 20, lunch: 20, dinner: 20, preworkout: 0});
const DAILY_FAT = MEALS.reduce((total, meal) => total + MEAL_FAT[meal], 0);
const FAT_KCAL = DAILY_FAT * 9;
const FAT_REMINDER_CONDITION='如果早餐既没吃蛋黄也没喝牛奶，或午餐、晚餐都只吃少油或无油的菜（如少油的卤肉、炖肉、清炒菜、清炖菜、轻食或水煮菜）';
const FAT_REMINDER_OPTIONS=['30 g 坚果','3 个全蛋','1 盒全脂牛奶'];
const FAT_REMINDER=FAT_REMINDER_CONDITION+'，当天请补吃 '+FAT_REMINDER_OPTIONS.slice(0,2).join('、')+'或 '+FAT_REMINDER_OPTIONS[2]+'，三选一。';
const FAT_REMINDER_NOTE='可以随早餐、午餐或晚餐吃，按实际份量计入当天的脂肪摄入。';
const uid=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10);
const copy=x=>JSON.parse(JSON.stringify(x));
const num=(x,min=0,max=1e6,fallback=0)=>Number.isFinite(Number(x))?Math.min(max,Math.max(min,Number(x))):fallback;
const txt=(x,n=1000)=>typeof x==='string'?x.slice(0,n):'';
const floor1=x=>Math.floor(x*10)/10;
const dateKey=(d=new Date())=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const dayKey=(d=new Date())=>DAYS[(d.getDay()+6)%7];
const dateValid=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&dateKey(new Date(s+'T12:00:00'))===s;
const addDays=(s,n)=>{const d=new Date(s+'T12:00:00');d.setDate(d.getDate()+n);return dateKey(d);};
const dateDiff=(a,b)=>Math.round((Date.parse(b+'T00:00:00Z')-Date.parse(a+'T00:00:00Z'))/86400000);
const timeMinutes=s=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s)?Number(s.slice(0,2))*60+Number(s.slice(3)):null;
function eventMinutes(r){const a=timeMinutes(r.start),b=timeMinutes(r.end);return a===null||b===null?0:(b-a+1440)%1440;}
function sortedEvents(rows){return rows.slice().sort((a,b)=>(a.start||'99:99').localeCompare(b.start||'99:99'));}
function scheduleStatus(s,now=new Date()){
  const minute=now.getHours()*60+now.getMinutes(),key=dayKey(now),index=DAYS.indexOf(key),active=[];
  const add=(r,day,offset)=>{const start=timeMinutes(r.start),end=timeMinutes(r.end);if(start===null||end===null||start===end)return;const a=start+offset,b=end+(end<start?1440:0)+offset;if(minute>=a&&minute<b)active.push({event:r,day,startedYesterday:offset<0});};
  for(const r of s.schedule.days[DAYS[(index+6)%7]])add(r,DAYS[(index+6)%7],-1440);
  for(const r of s.schedule.days[key])add(r,key,0);
  let next=null;
  for(let offset=0;offset<=7&&!next;offset++){const d=DAYS[(index+offset)%7];for(const r of sortedEvents(s.schedule.days[d])){const start=timeMinutes(r.start);if(start!==null&&(offset>0||start>minute)){next={event:r,day:d,daysAway:offset};break;}}}
  return {active,next};
}
function searchFoods(s,query='',filter='all'){
  const categories={staple:'主食 碳水 谷物',protein:'肉蛋 蛋白质',dairy:'乳制品 奶',fruitveg:'蔬菜 水果 蔬果',fat:'脂肪 坚果',mixed:'混合食物'};
  const terms=String(query).trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return foods(s).filter(f=>(filter==='all'||filter==='custom'&&!f.referenceEstimate||filter==='carbs'&&eligible(f,'carbs')||filter==='protein'&&eligible(f,'protein'))&&terms.every(q=>[f.name,f.referenceNote,f.referenceGroup,f.note,categories[f.category],f.category].join(' ').toLocaleLowerCase().includes(q)));
}
function reorderOption(s,type,meal,macro,optionId,to){
  const list=s.recipes[type]?.[meal]?.[macro];if(!list)return false;
  const from=list.findIndex(o=>o.id===optionId),target=Math.max(0,Math.min(list.length-1,Math.trunc(to)));
  if(from<0||!Number.isFinite(target)||from===target)return false;
  // Persist an implicit first choice before moving it, including a non-visible day type.
  const daily=s.daily[dateKey()]||(s.daily[dateKey()]={checks:[],choices:{},nuts:false}),key=type+'_'+meal+'_'+macro;
  if(!list.some(o=>o.id===daily.choices[key])&&list.length)daily.choices[key]=list[0].id;
  list.splice(target,0,list.splice(from,1)[0]);return true;
}
const record=x=>x&&typeof x==='object'&&!Array.isArray(x);
const id=x=>(typeof x==='number'&&Number.isFinite(x)?String(x):txt(x,150))||uid();
const time=x=>/^([01]\d|2[0-3]):[0-5]\d$/.test(x)?x:'';
function splits(){
  const forDay=(carbs,protein)=>Object.fromEntries(MEALS.map((meal,i)=>[meal,{carbs:carbs[i],protein:protein[i]}]));
  return {
    train:forDay([25,35,25,15],[25,35,30,10]),
    rest:forDay([29.4,41.2,29.4,0],[27.8,38.9,33.3,0]),
  };
}
// Older backups included a fourth meal on rest days. Redistribute its allocation
// among the three active meals and keep the old recipes in the backup.
function migrateRestSplits(rest){
  for(const macro of ['carbs','protein']){
    if(!rest.preworkout[macro])continue;
    const sum=MAIN_MEALS.reduce((total,meal)=>total+rest[meal][macro],0);
    if(sum>0){
      let used=0;
      const shares=MAIN_MEALS.map(meal=>{
        const exact=rest[meal][macro]*1000/sum, whole=Math.floor(exact);
        rest[meal][macro]=whole/10;
        used+=whole;
        return {meal,fraction:exact-whole};
      }).sort((a,b)=>b.fraction-a.fraction);
      for(const {meal} of shares.slice(0,1000-used))rest[meal][macro]=Math.round(rest[meal][macro]*10+1)/10;
    }else{
      const defaults=splits().rest;
      for(const meal of MAIN_MEALS)rest[meal][macro]=defaults[meal][macro];
    }
    rest.preworkout[macro]=0;
  }
}
function recipes(){return Object.fromEntries(['train','rest'].map(t=>[t,Object.fromEntries(MEALS.map(m=>[m,{carbs:[],protein:[]}]))]));}
function plan(){return {days:Array.from({length:4},(_,i)=>({id:'split-4-'+(i+1),name:'第 '+(i+1)+' 练',parts:'',notes:'',exercises:[]})),week:Object.fromEntries(DAYS.map(d=>[d,'']))};}
function defaults(){return {version:1,profileReady:false,profile:{gender:'male',level:200,weight:100,height:180,age:30,aerobic:200,protein:1.2,targetWeight:80,goalStartDate:dateKey(),goalEndDate:addDays(dateKey(),167),goalWeeks:24},goals:{train:{carbs:0,protein:0,fat:DAILY_FAT,calories:0},rest:{carbs:0,protein:0,fat:DAILY_FAT,calories:0}},foods:[],mealSplits:splits(),recipes:recipes(),dietType:'train',recipeReady:{train:false,rest:false},schedule:{notes:'',days:Object.fromEntries(DAYS.map(d=>[d,[]]))},strength:{split:4,plans:{4:plan()},active:null,history:[]},daily:{},timer:null,updatedAt:null};}
// All targets, including imported/serialized ones, share this calculation.
function calcDetails(s){
  if(!s.profileReady)return null;
  const p=s.profile, bmi=p.weight/Math.pow(p.height/100,2);
  const bmr=p.weight*9.99+p.height*6.25-p.age*4.92+(p.gender==='male'?5:-161);
  const base=bmr/.7, balances={train:base+p.level+p.aerobic,rest:base+p.aerobic};
  const protein=Math.floor(Math.round(p.weight*10)*Math.round(floor1(p.protein)*10)/100);
  const fixedCalories=FAT_KCAL+protein*4, goals={};
  for(const t of ['train','rest']){
    const calories=Math.floor(balances[t]*.64);
    const carbs=Math.max(0,Math.floor((calories-fixedCalories)/4));
    goals[t]={carbs,protein,fat:DAILY_FAT,calories};
  }
  return {bmi,bmiText:bmi<18.5?'偏低':bmi<24?'正常':bmi<28?'偏高':'肥胖范围',bmr,base,balances,fixedCalories,goals};
}
function calcGoals(s){return calcDetails(s)?.goals||null;}
function refreshGoals(s){
  s.goals=calcGoals(s)||Object.fromEntries(['train','rest'].map(t=>[t,{carbs:0,protein:0,fat:DAILY_FAT,calories:0}]));
  return s;
}
function mealTarget(s,t,m){
  if(!mealsFor(t).includes(m))return null;
  const goals=calcGoals(s);if(!goals)return null;
  const g=goals[t],sp=s.mealSplits[t][m];
  const carbs=Math.floor(g.carbs*sp.carbs/100),protein=Math.floor(g.protein*sp.protein/100);
  const fat=MEAL_FAT[m];
  return {carbs,protein,fat,calories:carbs*4+protein*4+fat*9};
}
function foods(s){return s.foods.concat(refs);}
function food(s,fid){return foods(s).find(f=>f.id===fid);}
function eligible(f,macro){return f&&f[macro]>0&&(!f.referenceEstimate||f.referenceMacro===macro);}
function optionResult(s,option,macro,target){const entries=option.components.map(c=>({c,f:food(s,c.foodId)}));const fixed=entries.reduce((a,{c,f})=>a+(f&&f.measure==='perItem'&&c.fixedCount?f[macro]*c.fixedCount:0),0),remaining=Math.max(0,target-fixed);const auto=entries.filter(({c,f})=>f&&!(f.measure==='perItem'&&c.fixedCount)&&f[macro]>0);const shares=auto.reduce((a,{c})=>a+c.share,0);let totals={carbs:0,protein:0,fat:0,calories:0};const items=entries.map(({c,f})=>{if(!f)return {missing:true,name:'食物已缺失（'+c.foodId+'）',quantity:0,unit:''};const fixedItem=f.measure==='perItem'&&c.fixedCount;const assigned=remaining*(shares?c.share/shares:1/Math.max(auto.length,1));const quantity=fixedItem?c.fixedCount:f[macro]>0?Math.min(f.measure==='perItem'?1000:50000,Math.floor(assigned*(f.measure==='perItem'?1:100)/f[macro])):0;const ratio=quantity/(f.measure==='perItem'?1:100);for(const k of ['carbs','protein','fat'])totals[k]+=f[k]*ratio;totals.calories+=(f.kcal||f.carbs*4+f.protein*4+f.fat*9)*ratio;return {name:f.name,quantity,unit:f.measure==='perItem'?(f.referenceUnit||'份'):'g',estimated:!!f.referenceEstimate,invalid:f[macro]<=0};});return {items,totals,fixedExceeded:fixed>target,estimated:entries.some(e=>e.f&&e.f.referenceEstimate)};}
function normalizeProfile(p,d){
  p=record(p)?p:{};
  const start=dateValid(p.goalStartDate)?p.goalStartDate:dateKey();
  const days=Math.max(1,Math.min(1820,dateValid(p.goalEndDate)?dateDiff(start,p.goalEndDate)+1:Math.round(num(p.goalWeeks,1/7,260,24)*7)));
  return {gender:p.gender==='female'?'female':'male',level:[150,200,250].includes(Number(p.level))?Number(p.level):200,weight:floor1(num(p.weight,30,400,d.weight)),height:floor1(num(p.height,100,250,d.height)),age:Math.floor(num(p.age,14,100,d.age)),aerobic:num(p.aerobic,0,3000,d.aerobic),protein:floor1(num(p.protein,0,4,d.protein)),targetWeight:floor1(num(p.targetWeight,30,400,d.targetWeight)),goalStartDate:start,goalEndDate:addDays(start,days-1),goalWeeks:days/7};
}
function weightGoal(s,now=new Date()){
  if(!s.profileReady)return null;
  const p=s.profile,end=dateValid(p.goalEndDate)?p.goalEndDate:addDays(p.goalStartDate,Math.round(p.goalWeeks*7)-1);
  if(!(p.targetWeight>0&&p.targetWeight<p.weight&&dateValid(p.goalStartDate)&&dateValid(end)))return null;
  const days=dateDiff(p.goalStartDate,end)+1;if(days<1||days>1820)return null;
  const loss=p.weight-p.targetWeight,weekly=loss*7/days,weeklyRate=weekly/p.weight*100,today=dateKey(now),elapsed=Math.max(0,Math.min(days,dateDiff(p.goalStartDate,today))),remaining=today<p.goalStartDate?days:today>end?0:dateDiff(today,end)+1;
  return {loss,weekly,weeklyRate,days,weeks:Math.floor(days/7),extraDays:days%7,elapsed,remaining,progress:elapsed/days*100,status:today<p.goalStartDate?'upcoming':today>end?'ended':'active',startsIn:Math.max(0,dateDiff(today,p.goalStartDate)),pace:weeklyRate<=.5?'较温和':weeklyRate<=1?'较快':'较激进',start:p.goalStartDate,end};
}

function normalizeFood(f){if(!record(f)||!txt(f.name,60).trim())throw Error('食品数据缺少名称');const measure=f.measure==='perItem'?'perItem':'per100g',max=measure==='perItem'?5000:100;const r={id:id(f.id),name:txt(f.name,60).trim(),category:txt(f.category,30)||'mixed',measure,basis:txt(f.basis,30)||'auto',referenceUnit:txt(f.referenceUnit,12)||'份',carbs:num(f.carbs,0,max),protein:num(f.protein,0,max),fat:num(f.fat,0,max),note:txt(f.note,1500)};if(r.id.startsWith('reference::'))throw Error('自定义食物编号与参考资料冲突');r.kcal=num(f.kcal,0,50000)||floor1(r.carbs*4+r.protein*4+r.fat*9);return r;}
function normalizeExercise(e){if(!record(e))throw Error('动作格式错误');return {id:id(e.id),name:txt(e.name,80),sets:Math.floor(num(e.sets,1,30,3)),reps:txt(String(e.reps??''),30),weight:txt(String(e.weight??''),20),unit:['kg','lb','自重'].includes(e.unit)?e.unit:'kg',rest:Math.floor(num(e.rest,0,3600,90)),notes:txt(e.notes,2000)};}
function normalizeSession(a){if(!record(a)||!Array.isArray(a.exercises))throw Error('训练记录格式错误');if(a.exercises.length>100)throw Error('训练记录过大');return {id:id(a.id),dayId:txt(a.dayId,150),name:txt(a.name,100),parts:txt(a.parts,150),startedAt:Number.isFinite(Date.parse(a.startedAt))?a.startedAt:new Date().toISOString(),endedAt:Number.isFinite(Date.parse(a.endedAt))?a.endedAt:null,notes:txt(a.notes,3000),planNotes:txt(a.planNotes,3000),exercises:a.exercises.map(e=>{const r=normalizeExercise(e);r.setsLog=(Array.isArray(e.setsLog)?e.setsLog:[]).slice(0,30).map(l=>({reps:txt(String(l.reps??''),30),weight:txt(String(l.weight??''),20),done:l.done===true}));return r;})};}
function normalize(raw){if(!record(raw)||raw.version!==1)throw Error('不支持的应用数据版本');const s=defaults();s.profile=normalizeProfile(raw.profile,s.profile);s.profileReady=raw.profileReady===true;for(const t of ['train','rest']){for(const m of MEALS){for(const k of ['carbs','protein']){s.mealSplits[t][m][k]=num(raw.mealSplits?.[t]?.[m]?.[k],0,100,s.mealSplits[t][m][k]);const ops=raw.recipes?.[t]?.[m]?.[k];if(Array.isArray(ops)){if(ops.length>50)throw Error('食谱备选过多');s.recipes[t][m][k]=ops.map(o=>{if(!record(o)||!Array.isArray(o.components)||o.components.length>50)throw Error('食谱组合格式错误');return {id:id(o.id),name:txt(o.name,80),components:o.components.map(c=>({id:id(c.id),foodId:txt(String(c.foodId??''),150),share:num(c.share,0,100,100),fixedCount:Math.floor(num(c.fixedCount,0,1000))}))};});}}}s.recipeReady[t]=raw.recipeReady?.[t]===true;}
migrateRestSplits(s.mealSplits.rest);
if(!Array.isArray(raw.foods)||raw.foods.length>5000)throw Error('食品库格式错误');s.foods=raw.foods.map(normalizeFood);if(new Set(s.foods.map(f=>f.id)).size!==s.foods.length)throw Error('食品编号重复');s.dietType=raw.dietType==='rest'?'rest':'train';s.schedule.notes=txt(raw.schedule?.notes,3000);for(const d of DAYS){const rows=raw.schedule?.days?.[d];if(Array.isArray(rows)){if(rows.length>150)throw Error('作息条目过多');s.schedule.days[d]=rows.map(r=>({id:id(r.id),start:time(r.start),end:time(r.end),title:txt(r.title,150),notes:txt(r.notes,1000)}));}}
// Templates belong to the current plan only. Session snapshots are independent.
const p=raw.strength?.plans?.[4], dest=s.strength.plans[4];
if(p){
  if(!Array.isArray(p.days)||p.days.length!==4)throw Error('四分化计划需要四个训练日');
  dest.days=p.days.map(d=>({id:id(d.id),name:txt(d.name,80),parts:txt(d.parts,150),notes:txt(d.notes,3000),exercises:(Array.isArray(d.exercises)?d.exercises:[]).slice(0,100).map(normalizeExercise)}));
  if(new Set(dest.days.map(d=>d.id)).size!==4)throw Error('训练日编号重复');
  for(const day of DAYS){
    const val=p.week?.[day];
    dest.week[day]=dest.days.some(x=>x.id===val)?val:'';
  }
}
if(raw.strength?.active)s.strength.active=normalizeSession(raw.strength.active);const hist=raw.strength?.history;if(Array.isArray(hist)){if(hist.length>5000)throw Error('训练历史过多');s.strength.history=hist.map(normalizeSession);}if(record(raw.daily))for(const [k,v] of Object.entries(raw.daily)){if(dateValid(k)&&record(v)){const choices={};if(record(v.choices))for(const [key,val] of Object.entries(v.choices).slice(0,100)){if(/^(train|rest)_(breakfast|lunch|dinner|preworkout)_(carbs|protein)$/.test(key))choices[key]=txt(val,150);}s.daily[k]={checks:Array.isArray(v.checks)?v.checks.filter(x=>typeof x==='string').slice(0,200):[],choices,nuts:v.nuts===true};}}
if(record(raw.timer)&&Number.isFinite(raw.timer.endAt))s.timer={endAt:raw.timer.endAt,label:txt(raw.timer.label,100)};s.updatedAt=raw.updatedAt||null;
for(const snapshot of [s.strength.active,...s.strength.history]){
  if(snapshot&&!dest.days.some(d=>d.id===snapshot.dayId))snapshot.dayId='';
}
return refreshGoals(s);}
function migrateOld(d){if(!record(d)||!record(d.profile)||!Array.isArray(d.foods)||!record(d.mealSplits)||!record(d.schedule)||!record(d.recipeChoices))throw Error('旧版备份不完整：需要全部数据 JSON');const s=defaults();s.profile={...d.profile};s.profileReady=true;s.foods=d.foods;s.mealSplits=d.mealSplits||s.mealSplits;s.dietType=d.view?.recipeDayType||d.recipeChoices?.recipeDayType||'train';s.recipeReady=d.recipeChoices?.ready||s.recipeReady;const sch=d.schedule||{};s.schedule.notes=sch.notes||'';for(const day of DAYS){const type=sch.dayTypes?.[day]||(Array.isArray(sch.workDays)&&sch.workDays.length?(sch.workDays.includes(day)?'work1':'rest'):(DAYS.indexOf(day)<5?'work1':'rest'));s.schedule.days[day]=(sch.days?.[day]||sch[type]||(type!=='rest'?(sch.work1||sch.work):[])||[]).map(r=>({...r,start:r.start||r.time||''}));}
const rc=d.recipeChoices||{};if(rc.options)s.recipes=rc.options;else for(const t of ['train','rest'])for(const m of MEALS){const selections=rc.selections?.[t]?.[m]||[];for(const k of ['carbs','protein']){const fs=selections.filter(fid=>{const f=[...s.foods,...refs].find(x=>String(x.id)===String(fid));return f&&(f.basis===k||(f.basis==='auto'&&(k==='carbs'?f.category==='staple'||f.category==='fruitveg':f.category==='protein'||f.category==='dairy')));});const components=fs.map(fid=>({id:uid(),foodId:String(fid),share:100,fixedCount:rc.fixedItemCounts?.[t]?.[m]?.[fid]||0}));s.recipes[t][m][k]=rc.relations?.[t]?.[m]==='combine'&&components.length?[{id:uid(),components}]:components.map(c=>({id:uid(),components:[c]}));}}
return normalize(s);}
function validateFullState(d){if(!record(d)||!record(d.profile)||!record(d.goals)||!record(d.mealSplits)||!record(d.strength)||!record(d.schedule)||!record(d.recipes)||!Array.isArray(d.strength.history)||!record(d.strength.plans))throw Error('新版数据不完整');for(const day of DAYS)if(!Array.isArray(d.schedule.days?.[day]))throw Error('作息数据不完整');for(const t of ['train','rest']){if(!record(d.goals[t]))throw Error('营养目标数据不完整');for(const m of mealsFor(t)){if(!record(d.mealSplits[t]?.[m]))throw Error('餐次分配数据不完整');for(const k of ['carbs','protein'])if(!Array.isArray(d.recipes[t]?.[m]?.[k]))throw Error('食谱数据不完整');}}if(!Array.isArray(d.strength.plans[4]?.days))throw Error('训练计划不完整');return d;}
function importBackup(input){if(!record(input)||input.schemaVersion!==1||!record(input.data))throw Error('文件不是支持的完整备份（版本 1）');if(input.app==='fitness-mobile'||input.app==='ranke-mobile')return {state:normalize(validateFullState(input.data)),legacy:false};if(input.app==='ranke-fitness-planner')return {state:migrateOld(input.data),legacy:true};throw Error('无法识别备份来源');}
function backup(s){return {app:'fitness-mobile',schemaVersion:1,exportedAt:new Date().toISOString(),data:normalize(s)};}
function startSession(day){if(!day.exercises.length||day.exercises.some(e=>!e.name.trim()))throw Error('请先填写至少一个动作名称');return {id:uid(),dayId:day.id,name:day.name,parts:day.parts,startedAt:new Date().toISOString(),endedAt:null,notes:'',planNotes:day.notes,exercises:day.exercises.map(e=>({...copy(e),setsLog:Array.from({length:e.sets},()=>({reps:e.reps,weight:e.weight,done:false}))}))};}
function sessionStats(a){let done=0,total=0,volumeKg=0,volumeLb=0;for(const e of a.exercises)for(const s of e.setsLog){total++;if(s.done){done++;const reps=Number(s.reps),weight=Number(s.weight);if(Number.isFinite(reps)&&Number.isFinite(weight)&&reps>0&&weight>=0){if(e.unit==='kg')volumeKg+=reps*weight;if(e.unit==='lb')volumeLb+=reps*weight;}}}return {done,total,volumeKg,volumeLb};}
return {DAYS,DAY_NAMES,MEALS,MEAL_NAMES,mealsFor,FAT_REMINDER,FAT_REMINDER_CONDITION,FAT_REMINDER_OPTIONS,FAT_REMINDER_NOTE,DAILY_FAT,FAT_KCAL,MEAL_FAT,refreshGoals,uid,copy,num,txt,dateKey,dayKey,dateValid,addDays,dateDiff,timeMinutes,eventMinutes,sortedEvents,scheduleStatus,searchFoods,reorderOption,defaults,normalize,validateFullState,normalizeFood,normalizeExercise,calcDetails,calcGoals,weightGoal,mealTarget,foods,food,eligible,optionResult,importBackup,backup,startSession,sessionStats};
});
