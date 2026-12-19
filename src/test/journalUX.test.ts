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
