import type {FoodItem} from '../types/protocol';

export function customFood(name:string, fields:string[]):Omit<FoodItem,'id'> {
  if(!name.trim()) throw Error('Completează denumirea produsului.');
  const values=fields.map((s,i)=>{
    const text=s.trim().replace(',','.');
    if(!text&&i>0)return 0;
    const max=i===0?1000:100;
    if(!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text)||Number(text)>max)
      throw Error(i===0?'Completează energia între 0 și 1000 kcal.':'Folosește valori între 0 și 100 g pentru fiecare nutrient.');
    return Number(text);
  });
  const [caloriesPer100g,proteinPer100g,carbsPer100g,fatPer100g,fibrePer100g]=values;
  return {name:name.trim(),category:'altele',caloriesPer100g,proteinPer100g,carbsPer100g,fatPer100g,fibrePer100g,
    isStaple:false,isCustom:true,sourceNote:'Aliment definit de utilizator'};
}
