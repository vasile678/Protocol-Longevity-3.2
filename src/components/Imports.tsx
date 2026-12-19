import React,{useState} from 'react';
import type {BodyMeasurement} from '../types/protocol';

export function HealthImport({measurements,add}:{measurements:BodyMeasurement[];add:(v:Omit<BodyMeasurement,'id'|'createdAt'>)=>Promise<void>}){
 const [msg,setMsg]=useState('');
 const [row,setRow]=useState<{date:string;weightKg:number}>();
 const [busy,setBusy]=useState(false);
 async function read(file:File){
  setRow(undefined);setBusy(true);setMsg('Se caută cea mai recentă greutate…');
  try{
   const reader=file.stream().pipeThrough(new TextDecoderStream()).getReader();
   let tail='',best='',weightKg=0;
   for(;;){
    const {value,done}=await reader.read();if(done)break;
    const source=tail+value;
    for(const m of source.matchAll(/<Record\s[^>]*HKQuantityTypeIdentifierBodyMass"[^>]*>/g)){
     const attr=(name:string)=>new RegExp(' '+name+'="([^"]*)"').exec(m[0])?.[1]||'';
     const time=attr('startDate'),unit=attr('unit');
     const kg=Number(attr('value'))*(unit==='kg'?1:unit==='lb'?0.45359237:0);
     if(/^\d{4}-\d\d-\d\d /.test(time)&&time>best&&kg>0&&kg<600){best=time;weightKg=+kg.toFixed(2)}
    }
    tail=source.slice(source.lastIndexOf('>')+1).slice(-8192);
   }
   if(!best)throw Error();
   setRow({date:best.slice(0,10),weightKg});setMsg('');
  }catch{setMsg('Nu am găsit greutăți în kg sau lb. Selectează fișierul XML dezarhivat.')}finally{setBusy(false)}
 }
 return <details className="journalBox"><summary>Apple Health · import manual</summary>
 <small>Selectează export.xml dezarhivat. Se citește local doar ultima greutate. Nu există sincronizare automată.</small>
 <input aria-label="Export Apple Health" type="file" accept=".xml" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)read(f)}}/>
 <p role="status">{msg}</p>
 {row&&<><p>{row.date} · {row.weightKg} kg</p>{measurements.some(m=>m.date===row.date&&m.weightKg===row.weightKg)?'Deja în jurnal':
 <button disabled={busy} onClick={async()=>{setBusy(true);try{await add({...row,notes:'Apple Health'});setRow(undefined);setMsg('Greutate salvată.')}finally{setBusy(false)}}}>Confirmă greutatea</button>}</>}
 </details>
}

export function PdfReader({name,review}:{name:string;review:(value:string)=>void}){
 const [lines,setLines]=useState<string[]>([]),[msg,setMsg]=useState(''),[busy,setBusy]=useState(false);
 async function read(file:File){
  setLines([]);setMsg('Se citește local…');setBusy(true);
  try{
   if(file.size>15*1024*1024)throw Error();
   const pdf=await import('pdfjs-dist');
   pdf.GlobalWorkerOptions.workerSrc=(await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
   const task=pdf.getDocument({data:await file.arrayBuffer(),isEvalSupported:false,useSystemFonts:true});
   try{
    const doc=await task.promise;
    const out:string[]=[];
    for(let i=1;i<=Math.min(doc.numPages,30);i++){
     const page=await doc.getPage(i);
     const rows=new Map<number,string[]>();
     for(const part of (await page.getTextContent()).items){
      if(!('str' in part))continue;
      const y=Math.round(part.transform[5]/4);
      rows.set(y,[...rows.get(y)||[],part.str]);
     }
     for(const cells of rows.values()){const line=cells.join(' ').trim();if(/\d/.test(line))out.push(line)}
     page.cleanup();
    }
    setLines(out);setMsg(out.length?'Alege valoarea pentru '+name+'. Verifică data, unitatea și intervalul în formular înainte de salvare.':'Fără text. Pentru scanări folosește introducerea manuală.');
   }finally{await task.destroy()}
  }catch{setMsg('Nu am putut citi PDF-ul. Încearcă un fișier cu text, neprotejat, de maximum 15 MB.')}finally{setBusy(false)}
 }
 return <details className="journalBox"><summary>Import PDF · {name}</summary>
 <small>Procesare locală · maximum 30 pagini · fără OCR. Nu se salvează automat.</small>
 <input aria-label="Import PDF" type="file" accept="application/pdf" disabled={busy} onChange={e=>{const f=e.target.files?.[0];if(f)read(f)}}/>
 <p role="status">{msg}</p>
 <div className="max-h-64 overflow-auto">{lines.map((l,i)=><div className="border-b border-slate-700 py-2" key={i}>{l}<br/>{[...l.matchAll(/\d+(?:[.,]\d+)?/g)].map((m,k)=><button key={k} onClick={()=>review(m[0].replace(',','.'))}>{m[0]}</button>)}</div>)}</div>
 </details>
}
