import {localDay} from './journal';
export function shift(day:string,n:number){
  const d=new Date(day+'T12:00:00');
  d.setDate(d.getDate()+n);
  return localDay(d);
}
export function monday(day:string){
  return shift(day,-((new Date(day+'T12:00:00').getDay()+6)%7));
}
export function average(data:number[]){
  return data.length ? +(data.reduce((a,b)=>a+b,0)/data.length).toFixed(1) : null;
}
