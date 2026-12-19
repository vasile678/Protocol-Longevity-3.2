import test from 'node:test';
import assert from 'node:assert/strict';
import { localDay, scheduled } from '../utils/journal';
import { DEFAULT_USER_PROFILE as profile } from '../data/protocolData';
import type { SupplementDefinition } from '../types/protocol';

test('Local calendar day does not depend on UTC midnight', () => {
  assert.equal(localDay(new Date(2026, 11, 19, 0, 5)), '2026-12-19');
  assert.equal(localDay(new Date(2026, 2, 29, 23, 55)), '2026-03-29');
});

test('New profile starts without personal records or approvals', () => {
  assert.deepEqual(profile.journalIds, []);
  assert.deepEqual(profile.approvedProtocolAdjustments, []);
  assert.equal(profile.weightKg, 0);
});

test('Preserve legacy schedules and respect opt-in and breaks', () => {
  const item = {id:'sample', tier:'experimental', scheduledDays:[1]} as SupplementDefinition;
  const settings = {...profile, tier3CycleStartDate:'2026-09-07', journalIds:undefined};
  assert.equal(scheduled(item,'2026-09-07',profile),false);
  assert.equal(scheduled(item,'2026-09-07',settings),true);
  assert.equal(scheduled(item,'2026-09-08',settings),false);
  assert.equal(scheduled(item,'2026-11-02',{...settings,journalIds:['sample']}),false);
});

import {shift,monday,average} from '../utils/period';
import {calculateLongitudinalMetrics} from '../utils/longitudinalEngine';
import type {MealEntry} from '../types/protocol';

test('calendar handles year end, Sunday and daylight saving time',()=>{
 assert.equal(shift('2026-01-01',-1),'2025-12-31');
 assert.equal(monday('2026-03-29'),'2026-03-23');
 assert.equal(shift('2026-03-29',1),'2026-03-30');
});
test('empty journal differs from recorded zero and excludes future days',()=>{
 assert.equal(average([]),null);
 const metric=calculateLongitudinalMetrics(7,[],[
 {date:'2026-12-18',protein:0,fibre:0,calories:50},
 {date:'2026-12-19',protein:50,fibre:6,calories:500},
 {date:'2026-12-20',protein:99,fibre:6,calories:500}
 ] as MealEntry[],[],[],[],[], '2026-12-19');
 assert.equal(metric.mealDays,2);assert.equal(metric.averageProteinG,25);assert.equal(metric.sleepDays,0);
});
test('personal cycles respect opt-in, start, pause and restart',()=>{
 const item={id:'a',scheduledDays:[0,1,2,3,4,5,6]} as SupplementDefinition;
 const p={...profile,journalIds:['a'],cycles:{a:{start:'2026-12-15',on:2,off:1}}};
 assert.deepEqual([14,15,16,17,18].map(n=>scheduled(item,'2026-12-'+n,p)),[false,true,true,false,true]);
});

import {customFood} from '../utils/customFood';
test('custom food accepts Romanian decimals and saves all five fields',()=>{
 const f=customFood(' Chefir ',['65','3,5','4.1','3,2','']);
 assert.equal(f.name,'Chefir');assert.equal(f.isCustom,true);
 assert.deepEqual([f.caloriesPer100g,f.proteinPer100g,f.carbsPer100g,f.fatPer100g,f.fibrePer100g],[65,3.5,4.1,3.2,0]);
});
test('custom food rejects blank names, missing energy and malformed labels',()=>{
 assert.throws(()=>customFood(' ',['0','','','','']));
 for(const x of ['','-1','1,2,3','1001','abc'])assert.throws(()=>customFood('Test',[x,'','','','']));
 assert.throws(()=>customFood('Test',['200','101','','','']));
});
