import {Profile,Report,Reminder} from './components/Journal';
import {monday} from './utils/period';
import { localDay } from './utils/journal';
/**
 * LONGEVITY 3.2 — PERSONAL HEALTHSPAN OS
 * Master Application Shell
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  TopBar,
  BottomTabBar,
  TabType
} from './components/Navigation';
import { TodayTab } from './components/TodayTab';
import { NutritionTab } from './components/NutritionTab';
import { SupplementsTab } from './components/SupplementsTab';
import { FitnessTab } from './components/FitnessTab';
import { LabTestsTab } from './components/LabTestsTab';
import { AICoachTab } from './components/AICoachTab';
import { SettingsModal } from './components/SettingsModal';
import { PWAInstallModal } from './components/PWAInstallModal';
import { OfflineIndicator, StorageWarningBanner } from './components/OfflineIndicator';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  db,
  initializeDatabase,
  verifyPersistence,
  replaceSupplementBrand,
  ReplaceBrandParams
} from './db';
import {
  UserProfile,
  DailyLog,
  MealEntry,
  FoodItem,
  SupplementDefinition,
  SupplementIntake,
  SupplementProductVersion,
  WorkoutSession,
  BodyMeasurement,
  BiomarkerDefinition,
  LabResult,
  LabDocument,
  AIInsight
} from './types/protocol';
import { DEFAULT_USER_PROFILE, PROTOCOL_BIOMARKERS } from './data/protocolData';
import { generateDeterministicInsights } from './utils/deterministicEngine';
import {
  calculateLongitudinalMetrics,
  buildAIMemorySummary,
  identifyLongitudinalShifts
} from './utils/longitudinalEngine';
import { evaluateLabResultAlert } from './utils/labAlertsEngine';

export default function App() {
  const [currentTab, setCurrentTab] = useState<TabType>('today');
  const [selectedDate, setSelectedDate] = useState<string>(() => {
    return localDay();
  });

  const [quick, setQuick] = useState('');
  const [menu, setMenu] = useState(false);
  const [readyDate, setReadyDate] = useState('');
  const [today, setToday] = useState(localDay);
  useEffect(() => {
    const tick = () => setToday(localDay());
    const timer = setInterval(tick, 30000);
    window.addEventListener('focus', tick);
    return () => { clearInterval(timer); window.removeEventListener('focus', tick); };
  }, []);
  const switchTab = (tab: TabType, action = '') => {
    if (tab === 'today' && !action) setSelectedDate(localDay());
    setMenu(false);
    setQuick(action);
    setCurrentTab(tab);
    window.scrollTo(0,0);
  };
  const [isDbReady, setIsDbReady] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isPWAInstallModalOpen, setIsPWAInstallModalOpen] = useState(false);
  const [showStorageWarning, setShowStorageWarning] = useState(true);

  // Core Data States
  const [userProfile, setUserProfile] = useState<UserProfile>(DEFAULT_USER_PROFILE);
  const [history,setHistory]=useState<{logs:DailyLog[];intakes:SupplementIntake[]}>({logs:[],intakes:[]});
  const [dailyLog, setDailyLog] = useState<DailyLog | undefined>(undefined);
  const [todayMeals, setTodayMeals] = useState<MealEntry[]>([]);
  const [allRecentMeals, setAllRecentMeals] = useState<MealEntry[]>([]);
  const [availableFoods, setAvailableFoods] = useState<FoodItem[]>([]);
  const [supplements, setSupplements] = useState<SupplementDefinition[]>([]);
  const [intakes, setIntakes] = useState<SupplementIntake[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutSession[]>([]);
  const [measurements, setMeasurements] = useState<BodyMeasurement[]>([]);
  const [biomarkers, setBiomarkers] = useState<BiomarkerDefinition[]>(PROTOCOL_BIOMARKERS);
  const [labResults, setLabResults] = useState<LabResult[]>([]);
  const [labDocuments, setLabDocuments] = useState<LabDocument[]>([]);
  const [aiInsights, setAiInsights] = useState<AIInsight[]>([]);
  const [supplementProducts, setSupplementProducts] = useState<SupplementProductVersion[]>([]);

  const [isMemoryActive, setIsMemoryActive] = useState(false);
  const [longitudinalMetrics7d, setLongitudinalMetrics7d] = useState<any>(null);
  const [longitudinalMetrics30d, setLongitudinalMetrics30d] = useState<any>(null);
  const [longitudinalShifts, setLongitudinalShifts] = useState<string[]>([]);

  const { isInstallable, isIOS, install } = usePWAInstall();

  // Load all records for selectedDate from IndexedDB
  const revision = React.useRef(0);
  const [failed, setFailed] = useState(false);
  const reloadData = useCallback(async () => {
    const request = ++revision.current;
    setFailed(false);
    try {
      // 1. Verificare persistență locală IndexedDB
      const persistCheck = await verifyPersistence();
      if (request !== revision.current) return;
      setIsMemoryActive(persistCheck.verified);

      const profile = (await db.userProfile.get('primary_user')) || DEFAULT_USER_PROFILE;
      if (request !== revision.current) return;
      setUserProfile(profile);

      const log = await db.dailyLogs.get(selectedDate);
      if (request !== revision.current) return;
      setDailyLog(log);

      const allLogs = await db.dailyLogs.toArray();

      const meals = await db.mealEntries.where('date').equals(selectedDate).toArray();
      if (request !== revision.current) return;
      setTodayMeals(meals);

      const allMeals = await db.mealEntries.toArray();
      if (request !== revision.current) return;
      setAllRecentMeals(allMeals);

      const foods = await db.foodItems.toArray();
      if (request !== revision.current) return;
      setAvailableFoods(foods);

      const supps = await db.supplementDefinitions.toArray();
      if (request !== revision.current) return;
      setSupplements(supps);

      const prods = await db.supplementProductVersions.toArray();
      if (request !== revision.current) return;
      setSupplementProducts(prods);

      const intakesList = await db.supplementIntakes.where('date').equals(selectedDate).toArray();
      if (request !== revision.current) return;
      setIntakes(intakesList);
      const allIntakes = await db.supplementIntakes.toArray();

      const workoutList = await db.workoutSessions.toArray();
      if (request !== revision.current) return;
      setWorkouts(workoutList);setHistory({logs:allLogs,intakes:allIntakes});

      const measurementList = await db.bodyMeasurements.toArray();
      if (request !== revision.current) return;
      setMeasurements(measurementList);

      const bioList = await db.biomarkerDefinitions.toArray();
      if (request !== revision.current) return;
      setBiomarkers(bioList);

      const resultsList = await db.labResults.toArray();
      if (request !== revision.current) return;
      setLabResults(resultsList);

      const docsList = await db.labDocuments.toArray();
      if (request !== revision.current) return;
      setLabDocuments(docsList);

      const allStoredInsights = await db.aiInsights.toArray();
      let insightsList = await db.aiInsights.where('date').equals(selectedDate).toArray();

      // Calculează metricile longitudinale (7z și 30z) și deviațiile
      const m7 = calculateLongitudinalMetrics(7, allLogs, allMeals, workoutList, allIntakes, measurementList, allStoredInsights, selectedDate);
      const m30 = calculateLongitudinalMetrics(30, allLogs, allMeals, workoutList, allIntakes, measurementList, allStoredInsights, selectedDate);
      if (request !== revision.current) return;
      setLongitudinalMetrics7d(m7);
      if (request !== revision.current) return;
      setLongitudinalMetrics30d(m30);
      const shifts = identifyLongitudinalShifts(m7, m30);
      if (request !== revision.current) return;
      setLongitudinalShifts(shifts);

      // If no insights exist for today yet, generate deterministic ones initially
      if (!insightsList.some(i=>!i.isDeterministic)) {
        const initialDeterministic = generateDeterministicInsights({
          today: selectedDate,
          userProfile: profile,
          dailyLog: log,
          todayMeals: meals,
          todaySupplements: supps,
          todayIntakes: intakesList,
          weekWorkouts: workoutList.filter(w=>w.completed&&w.date>=monday(selectedDate)&&w.date<=selectedDate),
          recentDaysLogs: log ? [log] : []
        });

        if (initialDeterministic.length > 0) {
          for(const row of initialDeterministic)row.feedback=insightsList.find(i=>i.id===row.id&&i.observation===row.observation)?.feedback;
          await db.aiInsights.bulkPut(initialDeterministic);
          insightsList = initialDeterministic;
        }
      }

      if (request !== revision.current) return;
      setAiInsights(insightsList);
      setReadyDate(selectedDate);
    } catch (err) {
      if (request === revision.current) setFailed(true);
      console.error('Eroare la încărcarea datelor din IndexedDB:', err);
    }
  }, [selectedDate]);

  // Initial DB Bootstrapping
  useEffect(() => {
    async function boot() {
      await initializeDatabase();
      setIsDbReady(true);
    }
    boot();
  }, []);

  useEffect(() => {
    if (isDbReady) {
      reloadData();
    }
  }, [isDbReady, reloadData]);

  // Handlers
  const handleUpdateDailyLog = async (partialLog: Partial<DailyLog>) => {
    const existing = await db.dailyLogs.get(selectedDate);
    const updated: DailyLog = {
      ...(existing || { date: selectedDate, updatedAt: new Date().toISOString() }),
      ...partialLog,
      updatedAt: new Date().toISOString()
    };
    await db.dailyLogs.put(updated);
    setDailyLog(updated);await reloadData();
  };

  const handleToggleSupplementIntake = async (
    supplementId: string,
    status: 'taken' | 'skipped'
  ) => {
    const intakeId = `${selectedDate}_${supplementId}`;
    const existing = intakes.find(i => i.supplementId === supplementId);

    // If already has that status, toggle off back to pending/removed
    if (existing?.status === status) {
      await db.supplementIntakes.delete(existing.id);
    } else {
      const activeProd = supplementProducts.find(p => p.supplementId === supplementId && !p.isArchived);
      const suppDef = supplements.find(s => s.id === supplementId);
      const newIntake: SupplementIntake = {
        id: intakeId,
        date: selectedDate,
        supplementId,
        productId: activeProd?.id || suppDef?.currentProductId,
        productBrand: activeProd?.brandName || suppDef?.currentBrandName,
        status,
        timestamp: new Date().toISOString()
      };
      await db.supplementIntakes.put(newIntake);
    }
    const updatedIntakes = await db.supplementIntakes.where('date').equals(selectedDate).toArray();
    setIntakes(updatedIntakes);
  };

  const handleAddMealEntry = async (entryData: Omit<MealEntry, 'id' | 'createdAt'>) => {
    const newEntry: MealEntry = {
      ...entryData,
      id: `meal_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      createdAt: new Date().toISOString()
    };
    await db.mealEntries.put(newEntry);
    await reloadData();
  };

  const handleDeleteMealEntry = async (id: string) => {
    await db.mealEntries.delete(id);
    await reloadData();
  };

  const handleAddCustomFood = async (foodData: Omit<FoodItem, 'id'>) => {
    const newFood: FoodItem = {
      ...foodData,
      id: `custom_${crypto.randomUUID()}`
    };
    await db.foodItems.add(newFood);
    setAvailableFoods(list=>[newFood,...list.filter(f=>f.id!==newFood.id)]);
    return newFood;
  };

  const handleAddWorkout = async (workoutData: Omit<WorkoutSession, 'id' | 'createdAt'>) => {
    const newWorkout: WorkoutSession = {
      ...workoutData,
      id: `workout_${Date.now()}`,
      createdAt: new Date().toISOString()
    };
    await db.workoutSessions.put(newWorkout);
    await reloadData();
  };

  const handleDeleteWorkout = async (id: string) => {
    await db.workoutSessions.delete(id);
    await reloadData();
  };

  const handleAddMeasurement = async (measData: Omit<BodyMeasurement, 'id' | 'createdAt'>) => {
    const newMeas: BodyMeasurement = {
      ...measData,
      id: `meas_${Date.now()}`,
      createdAt: new Date().toISOString()
    };
    await db.bodyMeasurements.put(newMeas);
    await reloadData();
  };

  const handleAddLabResult = async (resData: Omit<LabResult, 'id' | 'createdAt'>) => {
    const id = `lab_${Date.now()}`;
    const bioDef = biomarkers.find(b => b.id === resData.biomarkerId);
    let alertData = resData.alert;
    if (!alertData && bioDef) {
      alertData = evaluateLabResultAlert({
        result: {
          id,
          ...resData
        },
        biomarker: bioDef,
        userProfile
      });
    }

    const newResult: LabResult = {
      ...resData,
      id,
      alert: alertData,
      createdAt: new Date().toISOString()
    };
    await db.labResults.put(newResult);
    await reloadData();
  };

  const handleToggleBiomarkerAlerts = async (biomarkerId: string, enabled: boolean) => {
    await db.biomarkerDefinitions.update(biomarkerId, { alertsEnabled: enabled });
    const updatedPreferences = {
      ...(userProfile.biomarkerAlertPreferences || {}),
      [biomarkerId]: {
        biomarkerId,
        enabled
      }
    };
    await db.userProfile.update('primary_user', {
      biomarkerAlertPreferences: updatedPreferences,
      updatedAt: new Date().toISOString()
    });
    await reloadData();
  };

  const handleAcknowledgeAlert = async (resultId: string) => {
    const res = await db.labResults.get(resultId);
    if (res && res.alert) {
      res.alert.acknowledged = true;
      res.alert.notificationVisible = false;
      await db.labResults.put(res);
      await reloadData();
    }
  };

  const handleDeleteLabResult = async (id: string) => {
    await db.labResults.delete(id);
    await reloadData();
  };

  const handleUploadDocument = async (docData: Omit<LabDocument, 'id'>): Promise<string> => {
    const docId = `doc_${Date.now()}`;
    const newDoc: LabDocument = {
      ...docData,
      id: docId
    };
    await db.labDocuments.put(newDoc);
    await reloadData();
    return docId;
  };

  const handleUpdateSupplement = async (supp: SupplementDefinition) => {
    await db.supplementDefinitions.put(supp);
    await reloadData();
  };

  const handleReplaceBrand = async (params: ReplaceBrandParams) => {
    await replaceSupplementBrand(params);
    await reloadData();
  };

  const handleUpdateUserProfile = async (partialProfile: Partial<UserProfile>) => {
    const updated: UserProfile = {
      ...userProfile,
      ...partialProfile,
      updatedAt: new Date().toISOString()
    };
    await db.userProfile.put(updated);
    setUserProfile(updated);await reloadData();
  };

  const handleGenerateDeterministic = async () => {
    const deterministic = generateDeterministicInsights({
      today: selectedDate,
      userProfile,
      dailyLog,
      todayMeals,
      todaySupplements: supplements,
      todayIntakes: intakes,
      weekWorkouts: workouts.filter(w=>w.completed&&w.date>=monday(selectedDate)&&w.date<=selectedDate),
      recentDaysLogs: dailyLog ? [dailyLog] : []
    });

    // Replace current date insights
    const existingForDate = await db.aiInsights.where('date').equals(selectedDate).toArray();
    await Promise.all(existingForDate.map(i => db.aiInsights.delete(i.id)));
    await db.aiInsights.bulkPut(deterministic);
    setAiInsights(deterministic);
  };

  const handleGenerateGeminiAI = async (payload:object) => {
    if(!userProfile.aiConsentGranted)throw Error('Este necesar acordul tău.');
    try {
      const res = await fetch('/api/gemini/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        throw new Error(`Server returned HTTP ${res.status}`);
      }

      const data = await res.json();
      if (data.insights && Array.isArray(data.insights) && data.insights.length > 0) {
        const existingForDate = await db.aiInsights.where('date').equals(selectedDate).toArray();
        await Promise.all(existingForDate.map(i => db.aiInsights.delete(i.id)));
        await db.aiInsights.bulkPut(data.insights);
        setAiInsights(data.insights);
        return;
      }
      throw new Error('Răspuns AI invalid. Trecem pe evaluare deterministă.');
    } catch {
      // Graceful offline fallback to deterministic engine
      await handleGenerateDeterministic();
      throw new Error('Serviciul Gemini nu a putut fi contactat. S-a generat evaluarea offline deterministă.');
    }
  };

  const handleUpdateInsightFeedback = async (
    id: string,
    feedback: 'useful' | 'not_useful' | 'completed'
  ) => {
    const insight = await db.aiInsights.get(id);
    if (insight) {
      insight.feedback = feedback;
      await db.aiInsights.put(insight);
      setAiInsights(prev => prev.map(i => (i.id === id ? { ...i, feedback } : i)));
    }
  };

  const handleInstallApp = async () => {
    if (isInstallable) {
      await install();
    } else {
      setIsPWAInstallModalOpen(true);
    }
  };

  if (!isDbReady) {
    return (
      <div className="min-h-screen bg-[#080c14] flex flex-col items-center justify-center text-slate-400 space-y-3 font-sans">
        <div className="w-10 h-10 rounded-xl bg-cyan-950 border border-cyan-800/80 flex items-center justify-center animate-pulse">
          <span className="text-cyan-400 font-bold text-sm">3.2</span>
        </div>
        <p className="text-xs font-semibold tracking-wider uppercase text-slate-300">
          Inițializare Longevity 3.2 OS...
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen min-h-[100dvh] bg-[#080c14] text-slate-100 flex flex-col font-sans selection:bg-cyan-500/20 selection:text-cyan-200 overflow-x-clip">
      <OfflineIndicator />

      {/* Top Bar Navigation */}
      <TopBar
        selectedDate={selectedDate}
        onDateChange={date => { setQuick(""); setMenu(false); setSelectedDate(date); }}
        onOpenSettings={() => setIsSettingsOpen(true)}
        isInstallable={isInstallable || isIOS}
        onInstallApp={handleInstallApp}
        isMemoryActive={isMemoryActive}
      />

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-4xl mx-auto pt-4 sm:pt-5 px-3 sm:px-4 pb-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] overflow-x-clip">
        {!isMemoryActive && showStorageWarning && (
          <div className="mb-3">
            <StorageWarningBanner onDismiss={() => setShowStorageWarning(false)} />
          </div>
        )}

        <div className="mb-3 flex items-center justify-between gap-2">
          <label className={selectedDate === today ? "text-slate-300 text-sm" : "text-amber-300 text-sm"}>
            {selectedDate !== today && <strong className="block">Editezi altă zi</strong>}
            <input type="date" aria-label="Data jurnalului" value={selectedDate} className="bg-transparent [color-scheme:dark]"
              onChange={e => { if (e.target.value) { setQuick(''); setSelectedDate(e.target.value); } }} />
          </label>
          <button className="chip" aria-expanded={menu} onClick={() => setMenu(!menu)}>＋ Adaugă</button>
        </div>
        {menu && <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-4">
          <button className="chip" onClick={()=>switchTab('today','sleep')}>Somn</button>
          <button className="chip" onClick={()=>switchTab('nutrition','food')}>Aliment</button>
          <button className="chip" onClick={()=>switchTab('fitness','measure')}>Măsurătoare</button>
          <button className="chip" onClick={()=>switchTab('fitness','workout')}>Antrenament</button>
          <button className="chip" onClick={()=>switchTab('supplements')}>Suplimente</button>
          <button className="chip" onClick={()=>switchTab('labs')}>Analize</button>
        </div>}
        {failed && <button className="chip" onClick={()=>reloadData()}>Date indisponibile · Reîncearcă</button>}
        {readyDate === selectedDate && <div key={selectedDate + quick}>
        {currentTab==='today'&&!quick&&<>
<section className="rounded-3xl border border-emerald-900 bg-gradient-to-br from-[#19352e] to-[#101b20] p-5 sm:p-8 mb-5 space-y-4">
            <p className="text-xs tracking-widest text-emerald-200">LONGEVITY 3.2 · WELLNESS</p>
            <h1 className="text-3xl font-semibold text-white">Viitorul tău începe astăzi.</h1>
            <p className="text-slate-300">Descoperă unde ești. Acționează. Urmărește progresul.</p>
            <div className="grid grid-cols-2 gap-3">
              <button className="chip text-left" onClick={()=>switchTab('labs')}>Sănătate<br/><small>Analize și biomarkeri</small></button>
              <button className="chip text-left" onClick={()=>switchTab('fitness','measure')}>Progres<br/><small>Măsurători și mișcare</small></button>
              <button className="chip text-left" onClick={()=>switchTab('nutrition')}>Protocol<br/><small>Nutriție personală</small></button>
              <button className="chip text-left" onClick={()=>switchTab('ai')}>Coach<br/><small>Evaluare și recomandări</small></button>
            </div>
            <h2 className="text-lg font-semibold">Trei pași pentru astăzi</h2>
            <div className="grid gap-2">
              <button className="chip text-left" onClick={()=>switchTab('today','sleep')}>1 · Monitorizează somnul</button>
              <button className="chip text-left" onClick={()=>switchTab('fitness','workout')}>2 · Fă mișcare potrivită nivelului tău</button>
              <button className="chip text-left" onClick={()=>switchTab('nutrition','food')}>3 · Înregistrează alimentația</button>
            </div>
            <details className="text-sm text-slate-300"><summary>Evaluare biologică și analize opționale</summary><p>Hemoleucogramă completă, glicemie, HbA1c, insulină, profil lipidic, ApoB, hs-CRP, creatinină, eGFR, albumină, ALT, AST, GGT și fosfatază alcalină. Costurile și confirmarea datelor aparțin utilizatorului. Estimarea vârstei fenotipice nu este încă disponibilă.</p><button className="chip mt-2" onClick={()=>switchTab('labs')}>Adaugă analize</button></details>
            <details className="text-sm text-slate-300"><summary>Dispozitive și confidențialitate</summary><p>Apple Health, Samsung Health, Garmin, Huawei Health, Oura și WHOOP: conectarea automată nu este încă disponibilă. Poți introduce date manual.</p></details>
            <p className="text-xs text-slate-400">Evaluările sunt informative și orientative, nu diagnostice medicale. Confirmă corectitudinea datelor introduse.</p>
          </section>
          <Profile p={userProfile} save={handleUpdateUserProfile} items={supplements}/>
          {selectedDate===today&&<Reminder p={userProfile} empty={!dailyLog&&!todayMeals.length&&!intakes.length&&!workouts.some(w=>w.date===today)}/>}
          <Report p={userProfile} save={handleUpdateUserProfile} items={supplements} day={selectedDate} logs={history.logs} meals={allRecentMeals} work={workouts} intakes={history.intakes} reload={reloadData} go={setSelectedDate}/>
        </>}
        {currentTab === 'today'  && (
          <TodayTab onPanels={hiddenPanels=>handleUpdateUserProfile({hiddenPanels})} quick={quick} clearQuick={() => setQuick("")}
            selectedDate={selectedDate}
            dailyLog={dailyLog}
            userProfile={userProfile}
            todayMeals={todayMeals}
            supplements={supplements}
            intakes={intakes}
            todayWorkouts={workouts.filter(w => w.date === selectedDate)}
            aiInsights={aiInsights}
            biomarkers={biomarkers}
            labResults={labResults}
            longitudinalShifts={longitudinalShifts}
            onUpdateDailyLog={handleUpdateDailyLog}
            onToggleSupplementIntake={handleToggleSupplementIntake}
            onNavigateToTab={tab => switchTab(tab)}
            onUpdateInsightFeedback={handleUpdateInsightFeedback}
            onOpenSettings={() => setIsSettingsOpen(true)}
          />
        )}

        {currentTab === 'nutrition' && (
          <NutritionTab saveProfile={handleUpdateUserProfile} onRepeat={async entries=>{
              await db.mealEntries.bulkAdd(entries.map(entry=>({...entry,id:'meal_'+crypto.randomUUID(),
                date:selectedDate,createdAt:new Date().toISOString()})));
              await reloadData();
            }} onFavorites={ids => handleUpdateUserProfile({favoriteFoodIds:ids})} quick={quick} clearQuick={() => setQuick("")}
            selectedDate={selectedDate}
            userProfile={userProfile}
            meals={todayMeals}
            availableFoods={availableFoods}
            allRecentMeals={allRecentMeals}
            onAddMealEntry={handleAddMealEntry}
            onDeleteMealEntry={handleDeleteMealEntry}
            onAddCustomFood={handleAddCustomFood}
            onRemoveCustomFood={async id=>{
              const item=await db.foodItems.get(id);
              if(!item?.isCustom)throw Error('Produs indisponibil');
              await db.foodItems.delete(id);
              setAvailableFoods(list=>list.filter(f=>f.id!==id));
            }}
          />
        )}

        {currentTab === 'supplements' && (
          <SupplementsTab history={history.intakes}
            selectedDate={selectedDate}
            userProfile={userProfile}
            supplements={supplements}
            supplementProducts={supplementProducts}
            intakes={intakes}
            onToggleIntake={handleToggleSupplementIntake}
            onUpdateSupplement={handleUpdateSupplement}
            onReplaceBrand={handleReplaceBrand}
            onUpdateUserProfile={handleUpdateUserProfile}
          />
        )}

        {currentTab === 'fitness' && (
          <FitnessTab targets={userProfile.fitnessTargets} quick={quick} clearQuick={() => setQuick("")}
            selectedDate={selectedDate}
            workouts={workouts}
            measurements={measurements}
            onAddWorkout={handleAddWorkout}
            onDeleteWorkout={handleDeleteWorkout}
            onAddMeasurement={handleAddMeasurement}
          />
        )}

        {currentTab === 'labs' && (
          <LabTestsTab
            selectedDate={selectedDate}
            biomarkers={biomarkers}
            results={labResults}
            documents={labDocuments}
            userProfile={userProfile}
            onAddLabResult={handleAddLabResult}
            onDeleteLabResult={handleDeleteLabResult}
            onUploadDocument={handleUploadDocument}
            onToggleBiomarkerAlerts={handleToggleBiomarkerAlerts}
            onAcknowledgeAlert={handleAcknowledgeAlert}
          />
        )}

        {currentTab === 'ai' && (
          <AICoachTab
            selectedDate={selectedDate}
            userProfile={userProfile}
            dailyLog={dailyLog}
            todayMeals={todayMeals}
            todayIntakes={intakes}
            weekWorkouts={workouts.filter(w=>w.completed&&w.date>=monday(selectedDate)&&w.date<=selectedDate)}
            insights={aiInsights}
            metrics7d={longitudinalMetrics7d}
            metrics30d={longitudinalMetrics30d}
            longitudinalShifts={longitudinalShifts}
            onGenerateDeterministic={handleGenerateDeterministic}
            onGenerateGeminiAI={handleGenerateGeminiAI}
            onUpdateFeedback={handleUpdateInsightFeedback}
            onUpdateConsent={granted => handleUpdateUserProfile({ aiConsentGranted: granted })}
          />
        )}
        </div>}
      </main>

      {/* Bottom Tab Bar (Fixed thumb zone) */}
      <BottomTabBar
        currentTab={currentTab}
        onTabChange={tab => switchTab(tab)}
      />

      {/* Settings Modal */}
      {isSettingsOpen && <SettingsModal
        userProfile={userProfile}
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        onUpdateProfile={handleUpdateUserProfile}
        onReloadAllData={reloadData}
      />}

      {/* PWA Install Modal */}
      <PWAInstallModal
        isOpen={isPWAInstallModalOpen}
        onClose={() => setIsPWAInstallModalOpen(false)}
      />
    </div>
  );
}

