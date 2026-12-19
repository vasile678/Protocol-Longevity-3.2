import type { UserProfile, SupplementDefinition } from '../types/protocol';
import { calculateExperimentalCycle, isSupplementScheduledForDate } from './calculations';

export function localDay(now = new Date()) {
  const pad = (n: number) => String(n).padStart(2, '0');
  return [now.getFullYear(), pad(now.getMonth()+1), pad(now.getDate())].join('-');
}

export function scheduled(item: SupplementDefinition, date: string, profile: UserProfile) {
  if (profile.journalIds && !profile.journalIds.includes(item.id)) return false;
  if (!isSupplementScheduledForDate(item, new Date(date+'T12:00:00'), profile.citicolineWeekdaySchedule)) return false;
  const custom=profile.cycles?.[item.id];
  if(custom){
    const elapsed=(Date.parse(date)-Date.parse(custom.start))/86400000;
    return elapsed>=0 && elapsed%(custom.on+custom.off)<custom.on;
  }
  const cycles = item.tier === 'experimental' &&
    (profile.tier3CyclingScope === 'all_tier3' || item.id === 'methylene_blue');
  return !cycles || (date >= profile.tier3CycleStartDate &&
    calculateExperimentalCycle(profile.tier3CycleStartDate, new Date(date),
      profile.tier3WeeksOn, profile.tier3WeeksOff).phase === 'ON');
}
