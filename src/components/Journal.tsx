import React,{useEffect,useState} from 'react';
import {db} from '../db';
import type {UserProfile,SupplementDefinition,DailyLog,MealEntry,WorkoutSession,SupplementIntake} from '../types/protocol';
import {average,shift} from '../utils/period';
import {localDay,scheduled} from '../utils/journal';

type Shared={p:UserProfile; save:(u:Partial<UserProfile>)=>Promise<void>; items:SupplementDefinition[]};
const habits=['Lumină','Hidratare','Rutina de seară'];
export function Profile({p,save,items}:Shared){
 const x=p.personal;
 const [open,setOpen]=useState(!x);
 if(!open)return <button className="chip" onClick={()=>setOpen(true)}>Profil și mementouri</button>;
 return <form className="journalBox" onSubmit={async e=>{
  e.preventDefault();
  const data=new FormData(e.currentTarget);
  const get=(k:string)=>String(data.get(k)||'').trim();
  const list=(k:string)=>get(k).split(',').map(s=>s.trim()).filter(Boolean);
  await save({setupPending:false,weightKg:Number(get('kg')),name:get('alias')||'Utilizator Longevity',
   healthGoals:list('goal'),dietaryPreferences:list('diet'),fastingTargetHours:Number(get('fast'))||p.fastingTargetHours,
   journalIds:data.getAll('supp').map(String),
   personal:{age:get('age'),sex:get('sex'),height:get('height'),activity:get('activity'),reminder:get('time'),routines:data.getAll('habit').map(String)}});
  setOpen(false);
 }}>
 <h3>Personalizează jurnalul</h3>
 <small>Câmpuri opționale · Date păstrate pe dispozitiv. Verifică valorile preluate înainte de salvare.</small>
 <div className="journalGrid">
 <label>Pseudonim<input name="alias" maxLength={50} defaultValue={p.name==='Utilizator Longevity'?'':p.name}/></label>
 <label>Greutate (kg)<input name="kg" type="number" step=".1" min="1" max="600" defaultValue={p.weightKg||''}/></label>
 <label>Vârstă<input name="age" type="number" min="1" max="120" defaultValue={x?.age}/></label>
 <label>Sex<select name="sex" defaultValue={x?.sex}><option value="">—</option><option>Feminin</option><option>Masculin</option></select></label>
 <label>Înălțime (cm)<input name="height" type="number" min="30" max="260" defaultValue={x?.height}/></label>
 <label>Activitate<select name="activity" defaultValue={x?.activity}><option value="">—</option><option>Redusă</option><option>Moderată</option><option>Intensă</option></select></label>
 </div>
 <label>Obiective<input name="goal" defaultValue={p.healthGoals?.join(', ')}/></label>
 <details><summary>Alimentație, rutine și suplimente</summary>
 <label>Preferințe alimentare<input name="diet" defaultValue={p.dietaryPreferences?.join(', ')}/></label>
 <label>Țintă cronometru fasting (ore)<input name="fast" type="number" min="1" max="72" defaultValue={p.fastingTargetHours}/></label>
 {habits.map(h=><label key={h}><input type="checkbox" name="habit" value={h} defaultChecked={!x||x.routines.includes(h)}/> {h}</label>)}
 <small>Bifează doar suplimentele pe care le urmărești deja.</small>
 {items.map(i=><label key={i.id}><input type="checkbox" name="supp" value={i.id} defaultChecked={!p.journalIds||p.journalIds.includes(i.id)}/> {i.name}</label>)}
 </details>
 <label>Memento zilnic în aplicație<input type="time" name="time" defaultValue={x?.reminder}/></label>
 <small>Doar când aplicația este deschisă. Șterge ora pentru dezactivare.</small>
 <button className="primary">Salvează profilul</button>
 <button type="button" onClick={async()=>{if(p.setupPending)await save({setupPending:false,personal:{age:'',height:'',sex:'',activity:'',reminder:'',routines:habits}});setOpen(false)}}>Mai târziu</button>
 </form>
}

export function Report({p,items,day,logs,meals,work,intakes,reload,go}:Shared & {day:string;logs:DailyLog[];meals:MealEntry[];work:WorkoutSession[];intakes:SupplementIntake[];reload:()=>Promise<void>;go:(s:string)=>void}){
 const days=Array.from({length:28},(_,i)=>shift(day,i-27));
 const week=days.slice(-7);
 const done=(d:string)=>logs.some(l=>l.date===d&&(l.sleepHours||l.morningHydrationDone||l.eveningWindDownDone||l.morningLightMinutes))||[meals,work,intakes].some(a=>a.some(e=>e.date===d));
 const sleep=logs.filter(l=>week.includes(l.date)&&l.sleepHours).map(l=>l.sleepHours!);
 const protein=week.filter(d=>meals.some(m=>m.date===d)).map(d=>meals.filter(m=>m.date===d).reduce((s,m)=>s+m.protein,0));
 const prev=shift(day,-1);
 const food=meals.filter(m=>m.date===prev);
 const sessions=work.filter(w=>w.date===prev&&w.completed);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const n=week.filter(done).length;
 const stats=(arr:number[],u:string)=>arr.length?average(arr)+' '+u+' · '+arr.length+'/7 zile':'Date insuficiente';
 return <details className="journalBox">
 <summary>Raport săptămânal · {n}/7 zile cu jurnal</summary>
 <small>{week[0]} – {day} · Medii doar din zile completate</small>
 <p>Somn · {stats(sleep,'h')}</p><p>Proteine · {stats(protein,'g')}</p>
 <p>Antrenamente · {work.filter(w=>week.includes(w.date)&&w.completed).length}</p>
 <h3>Ultimele 28 de zile</h3>
 <div className="grid grid-cols-7">{days.map(d=><button type="button" key={d} title={d} aria-label={d+(done(d)?' completat':' fără date')} style={{padding:0,background:done(d)?'#176968':'#182637'}} onClick={()=>go(d)}>{d.slice(-2)}</button>)}</div>
 <small>Verde = activitate în jurnal. Atinge o zi pentru detalii.</small>
 {(food.length+sessions.length>0)&&<button disabled={busy||day>localDay()} onClick={async()=>{
 if(!confirm('Confirmi pentru '+day+' aceste alimente și antrenamente? '+[...food.map(m=>m.foodName+' '+m.grams+'g'),...sessions.map(w=>w.title+' '+w.durationMinutes+' min')].join(', ')+'. Somnul, suplimentele și măsurătorile nu se copiază.'))return;
 setBusy(true);
 try{await db.transaction('rw',db.mealEntries,db.workoutSessions,async()=>{
 const copy=(id:string)=>({id:'repeat_'+day+'_'+id,date:day,createdAt:new Date().toISOString()});
 await db.mealEntries.bulkAdd(food.map(m=>({...m,...copy(m.id),time:undefined})));
 await db.workoutSessions.bulkAdd(sessions.map(w=>({...w,...copy(w.id),avgHeartRate:undefined,maxHeartRate:undefined,rpe:undefined})));
 });await reload();setError('Jurnal actualizat.')}catch{setError('Copiere anulată. Verifică dacă ai copiat deja ziua.')}finally{setBusy(false)}
 }}>Copiază alimentația și mișcarea de ieri</button>}
 <p role="status">{error}</p></details>
}

export function Reminder({p,empty}:{p:UserProfile;empty:boolean}){
 const [clock,setClock]=useState(new Date());
 const [dismiss,setDismiss]=useState('');
 useEffect(()=>{const id=setInterval(()=>setClock(new Date()),30000);return()=>clearInterval(id)},[]);
 const time=p.personal?.reminder;
 if(!time||!empty||clock.toTimeString().slice(0,5)<time||dismiss===localDay(clock))return null;
 return <div className="journalBox" role="status">Jurnalul de azi este gol. <button onClick={()=>setDismiss(localDay(clock))}>Închide</button></div>
}
