/**
 * LONGEVITY 3.2 — DETERMINISTIC OFFLINE RULES ENGINE
 * Transparent, rule-based evidence evaluator based on the authoritative protocol.
 * Generates max 3 prioritized actionable insights without external AI calls.
 */

import {
  DailyLog,
  MealEntry,
  SupplementIntake,
  SupplementDefinition,
  WorkoutSession,
  UserProfile,
  AIInsight
} from '../types/protocol';
import { calculateProteinTargets } from './calculations';

export interface InsightContext {
  today: string;
  userProfile: UserProfile;
  dailyLog?: DailyLog;
  todayMeals: MealEntry[];
  todaySupplements: SupplementDefinition[];
  todayIntakes: SupplementIntake[];
  weekWorkouts: WorkoutSession[];
  recentDaysLogs: DailyLog[];
}

export function generateDeterministicInsights(ctx: InsightContext): AIInsight[] {
  const insights: AIInsight[] = [];
  const { today, userProfile, dailyLog, todayMeals, weekWorkouts } = ctx;

  const totalProtein = todayMeals.reduce((sum, m) => sum + m.protein, 0);
  const totalFibre = todayMeals.reduce((sum, m) => sum + m.fibre, 0);
  const proteinTarget = calculateProteinTargets(userProfile.weightKg, userProfile.targetProteinGPerKg);

  // 1. FUNDAMENTAL TIER 1: SOMN
  if (dailyLog?.sleepHours !== undefined) {
    if (dailyLog.sleepHours < 7.0) {
      insights.push({
        id: `det_sleep_${today}`,
        date: today,
        title: 'Somn sub pragul minim al protocolului (7–9 ore)',
        observation: `Ai înregistrat ${dailyLog.sleepHours.toFixed(1)} ore de somn azi-noapte (scor calitate: ${dailyLog.sleepQuality ?? 'neînregistrat'}/10). `,
        suggestion: 'Compară ora de culcare cu nopțile în care te-ai simțit odihnit.',
        missingDataNotes: dailyLog.bedtime ? undefined : 'Ora de culcare nu a fost specificată.',
        priority: 'high',
        category: 'sleep',
        isDeterministic: true,
        createdAt: new Date().toISOString()
      });
    } else if (dailyLog.sleepHours >= 7.5 && dailyLog.sleepQuality && dailyLog.sleepQuality >= 8) {
      insights.push({
        id: `det_sleep_good_${today}`,
        date: today,
        title: 'Arhitectură de somn optimă confirmată',
        observation: `Durata de somn (${dailyLog.sleepHours.toFixed(1)} ore) și calitatea raportată (${dailyLog.sleepQuality}/10) sunt cele înregistrate în jurnal.`,
        suggestion: 'Menține stabilitatea orei de trezire și expunerea de 10–20 minute la lumină naturală imediat după trezire pentru ancorarea ritmului circadian.',
        priority: 'low',
        category: 'sleep',
        isDeterministic: true,
        createdAt: new Date().toISOString()
      });
    }
  } else {
    insights.push({
      id: `det_sleep_missing_${today}`,
      date: today,
      title: 'Lipsă înregistrare somn nocturn',
      observation: 'Nu există date introduse pentru durata și calitatea somnului din noaptea precedentă.',
      suggestion: 'Înregistrează orele de somn în fila „Astăzi” pentru a calibra intensitatea antrenamentelor și refacerea.',
      missingDataNotes: 'Durată somn și calitate somn absente.',
      priority: 'medium',
      category: 'sleep',
      isDeterministic: true,
      createdAt: new Date().toISOString()
    });
  }

  // 2. FUNDAMENTAL TIER 1: NUTRIȚIE (PROTEINĂ ȘI FIBRE)
  if (todayMeals.length > 0) {
    if (userProfile.weightKg > 0 && totalProtein < proteinTarget.minGrams) {
      const deficit = Math.round(proteinTarget.targetGrams - totalProtein);
      insights.push({
        id: `det_protein_${today}`,
        date: today,
        title: `Aport proteic sub ținta protocolului (${proteinTarget.minGrams}–${proteinTarget.maxGrams} g)`,
        observation: `Total înregistrat până acum: ${Math.round(totalProtein)} g proteină față de ținta calculată de ${proteinTarget.targetGrams} g (${userProfile.targetProteinGPerKg} g/kg pentru greutatea de ${userProfile.weightKg} kg). Deficit rămas: ~${deficit} g.`,
        suggestion: 'Verifică porțiile înregistrate înainte să compari totalul cu ținta.',
        priority: 'high',
        category: 'nutrition',
        isDeterministic: true,
        createdAt: new Date().toISOString()
      });
    }

    if (totalFibre < userProfile.targetFibreG) {
      const fibreDeficit = Math.round(userProfile.targetFibreG - totalFibre);
      if (insights.length < 3) {
        insights.push({
          id: `det_fibre_${today}`,
          date: today,
          title: 'Aport de fibre sub pragul de 30 g/zi',
          observation: `Aport curent: ${Math.round(totalFibre)} g fibre (țintă protocol: ≥30 g/zi). Rămân ${fibreDeficit} g fibre de atins.`,
        suggestion: 'Verifică dacă ai inclus toate sursele de fibre din mesele de azi.',
          priority: 'medium',
          category: 'nutrition',
          isDeterministic: true,
          createdAt: new Date().toISOString()
        });
      }
    }
  } else {
    if (insights.length < 3) {
      insights.push({
        id: `det_meals_missing_${today}`,
        date: today,
        title: 'Nicio masă înregistrată azi',
        observation: 'Jurnalul alimentar pentru ziua de azi este gol.',
        suggestion: 'Adaugă prima masă când ai mâncat. Zilele fără date nu intră în medii.',
        missingDataNotes: 'Toate valorile macro-nutrienților sunt nule.',
        priority: 'medium',
        category: 'nutrition',
        isDeterministic: true,
        createdAt: new Date().toISOString()
      });
    }
  }

  // 3. FUNDAMENTAL TIER 1: FITNESS & PILONUL CARDIOVASCULAR
  const strengthSessions = weekWorkouts.filter(w => w.type === 'strength').length;
  const zone2Sessions = weekWorkouts.filter(w => w.type === 'zone2').length;
  const currentDayOfWeek = new Date(today+'T12:00:00').getDay()||7; // 0=Dum, 4=Joi etc.

  if (insights.length < 3) {
    if (zone2Sessions === 0 && currentDayOfWeek >= 3) {
      insights.push({
        id: `det_zone2_${today}`,
        date: today,
        title: 'Nicio sesiune Zone 2 înregistrată',
        observation: 'În jurnal nu apare o sesiune Zone 2 de luni până la data selectată.',
        suggestion: 'Dacă ai făcut deja mișcare, adaugă sesiunea în Fitness.',
        priority: 'high',
        category: 'fitness',
        isDeterministic: true,
        createdAt: new Date().toISOString()
      });
    } else if (strengthSessions < 2 && currentDayOfWeek >= 4) {
      insights.push({
        id: `det_strength_${today}`,
        title: 'Forță · progres săptămânal',
        observation: 'Sesiuni înregistrate de luni: '+strengthSessions+'.',
        suggestion: 'Verifică sesiunile înregistrate și planul pentru restul săptămânii.',
        priority: 'medium',
        date: today,
        category: 'fitness',
        isDeterministic: true,
        createdAt: new Date().toISOString()
      });
    }
  }

  // Sort by priority (high > medium > low) and cap strictly at 3
  const priorityOrder: Record<string, number> = { high: 1, medium: 2, low: 3 };
  insights.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

  return insights.slice(0, 3);
}

