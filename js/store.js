import { LIBRARY, MUSCLES, repKind } from './exercises.js';

const KEY = 'muscu.v1';
export const MAX_PROGRAMS = 7;

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Cibles de volume par cycle de 5 séances (séries directes), programme v3 du 23/12/2026
const DEFAULT_TARGETS = {
  dos: [16, 22], pecs: [16, 22], biceps: [12, 18], triceps: [12, 18],
  delt_lat: [8, 14], delt_post: [8, 14], delt_ant: [4, 10], avbras: [5, 10],
  quadri: [4, 10], ischios: [4, 10], fessiers: [4, 10], mollets: [4, 10],
  abdos: [0, 0], obliques: [0, 8], lombaires: [0, 8], trapezes: [0, 8],
  adducteurs: [0, 6], abducteurs: [0, 6],
};
const TARGETS_V3 = { pecs: 16, dos: 16, delt_post: 8, delt_lat: 8, delt_ant: 4, biceps: 12, triceps: 12, avbras: 5, abdos: 0, quadri: 4, ischios: 4, fessiers: 4, mollets: 4 };

function set(repsMin, repsMax, rest, rpe = 8, note = '') {
  return { repsMin, repsMax, rest, rpe, note };
}
function ex(exId, n, repsMin, repsMax, rest, opts = {}) {
  return {
    exId,
    note: opts.note || '',
    optional: !!opts.optional,
    ...(opts.noVolume ? { noVolume: true } : {}),
    ...(opts.equip ? { equip: opts.equip } : {}),
    ...(opts.kg != null ? { startKg: opts.kg } : {}),
    sets: Array.from({ length: n }, () => set(repsMin, repsMax, rest)),
  };
}

// Programme v3 du 23/12/2026 : 5 séances en rotation S1 → S5, pas de S4 bis
export const V3_DATE = '2026-12-23T00:00:00';
function programsV3() {
  const H = 90, I = 90; // repos : 1:30 pour tous les exercices (26/12/2026)
  const fix = 'Charge de départ à fixer à cette séance (données du 22/12 non fiables)';
  return [
    { key: 'S1', name: 'S1 — Dos + arrière d\'épaule', exercises: [
      ex('ecarte-inverse-allonge-a-la-poulie', 4, 10, 12, I, { kg: 8.5 }),
      ex('high-row-hammer-strength', 3, 8, 10, H, { kg: 63.75 }),
      ex('front-lat-pulldown-hammer-strength', 2, 8, 10, H, { kg: 47.5 }),
      ex('rowing-55-buste-cale', 3, 8, 10, H, { kg: 50 }),
    ] },
    { key: 'S2', name: 'S2 — Pectoraux + latéral + triceps', exercises: [
      ex('pec-deck', 4, 10, 12, I, { kg: 32.5 }),
      ex('developpe-incline-hammer-strength', 4, 8, 10, H, { kg: 70 }),
      ex('elevations-laterales-poulie-unilaterales', 4, 10, 12, I, { kg: 8 }),
      ex('extension-triceps-au-dessus-de-la-tete-poulie', 3, 10, 12, I, { kg: 12.5 }),
      ex('extension-triceps-poulie-haute-corde', 3, 10, 12, I, { kg: 17.5 }),
    ] },
    { key: 'S3', name: 'S3 — Jambes', exercises: [
      ex('leg-extension-assis', 4, 10, 12, I, { kg: 70, note: 'Environ 70 kg au départ' }),
      ex('leg-curl-assis', 4, 10, 12, I, { kg: 45, note: 'Genou droit douloureux le 21/12 : si ça revient, remplace par le leg curl allongé' }),
      ex('hip-thrust-machine', 4, 8, 10, H, { kg: 150 }),
      ex('mollets-assis', 4, 10, 12, I, { kg: 50 }),
      ex('abducteurs-machine', 3, 10, 12, I, { optional: true, noVolume: true, note: 'Optionnel, non compté dans le volume' }),
    ] },
    { key: 'S4', name: 'S4 — Dos + pectoraux + arrière d\'épaule', ignoreBefore: V3_DATE, exercises: [
      ex('high-row-hammer-strength', 3, 8, 10, H, { note: fix }),
      ex('front-lat-pulldown-hammer-strength', 3, 8, 10, H, { note: fix }),
      ex('chest-press-technogym', 4, 8, 10, H, { note: fix }),
      ex('developpe-incline-hammer-strength', 4, 8, 10, H, { note: fix }),
      ex('pullover-poulie-haute', 2, 10, 12, I, { note: fix }),
      ex('ecarte-inverse-poulies-croise', 4, 10, 12, I, { note: fix }),
    ] },
    { key: 'S5', name: 'S5 — Latéral + bras + avant-bras', exercises: [
      ex('elevations-laterales-machine', 4, 10, 12, I, { kg: 45 }),
      ex('developpe-epaules-hammer-strength', 4, 8, 10, H, { kg: 55 }),
      ex('extension-triceps-poulie-haute-unilaterale', 3, 10, 12, I, { kg: 15 }),
      ex('extension-triceps-au-dessus-de-la-tete-poulie', 3, 10, 12, I, { kg: 17.5 }),
      ex('curl-marteau', 3, 10, 12, I, { kg: 15, equip: 'P', note: 'À la poulie' }),
      ex('curl-incline-halteres', 3, 10, 12, I, { note: 'Nouveau : curl haltères incliné (ou pupitre), charge légère au début' }),
      ex('curl-de-poignets-barre', 3, 10, 12, I, { kg: 14 }),
    ] },
  ];
}
function defaultPrograms() {
  return programsV3().map(({ key, ...p }) => ({ id: uid(), rotation: true, note: '', since: V3_DATE, ...p }));
}

// Passage du programme v2 au v3 en gardant les identifiants des séances (historique et suivi par séance)
export function migrateV3(S) {
  const old = S.programs || [];
  const out = [];
  for (const d of programsV3()) {
    const { key, ...p } = d;
    const cur = old.find(x => !/bis/i.test(x.name) && x.name.trim().startsWith(key + ' ')) || null;
    out.push({ ...(cur || {}), id: cur?.id || uid(), rotation: true, note: '', since: new Date().toISOString(), ...p });
  }
  const others = old.filter(x => !out.some(o => o.id === x.id) && !/S4 bis/i.test(x.name)).map(x => ({ ...x, rotation: false }));
  S.programs = [...out, ...others].slice(0, MAX_PROGRAMS);
  for (const [m, v] of Object.entries(TARGETS_V3)) S.settings.targets[m] = [v, v === 0 ? 0 : (DEFAULT_TARGETS[m]?.[1] ?? v)];
  S.settings.repRange = { comp: [8, 10], iso: [10, 12] };
  S.rotNext = out[0].id; S.rotNextAt = new Date().toISOString();
  S.programVersion = 'v3';
}

// Applique les fourchettes de reps choisies à tous les programmes (et aux séries pas encore faites de la séance en cours)
export function applyRepRanges(S) {
  const rr = S.settings.repRange || { comp: [8, 10], iso: [10, 12] };
  const fix = (exId, t, done) => {
    const k = repKind(findExercise(S, exId)); if (k === 'time' || done) return;
    if (t.repsMax <= 8 && t.repsMin < rr[k][0]) return; // série lourde volontairement basse : on la garde
    [t.repsMin, t.repsMax] = rr[k];
  };
  for (const p of S.programs || []) for (const pe of p.exercises) for (const t of pe.sets) fix(pe.exId, t);
  if (S.active) for (const ex of S.active.exercises) for (const st of ex.sets) if (st.type !== 'warmup' && st.target) fix(ex.exId, st.target, st.done);
}

function defaults() {
  const d = {
    version: 1,
    settings: {
      goal: 'recomposition',
      step: 0.25,
      kgButtonStep: 1,
      rest: 90,
      bigTimer: false,
      shaker: '30 g de whey, 5 g de créatine et 10 g de collagène (Nutrimuscle)',
      secondaryWeight: 0,
      autoWarmup: false,
      wakeLock: true,
      notifications: false,
      weekStart: 1,
      targets: structuredClone(DEFAULT_TARGETS),
      // fourchettes de reps (préférence : 8-12 max, 12 seulement en isolation)
      repRange: { comp: [8, 10], iso: [10, 12] },
    },
    programs: defaultPrograms(),
    customExercises: [],
    sessions: [],
    measures: [],
    active: null,
    mig080: true, migV3: true, programVersion: 'v3',
  };
  applyRepRanges(d);
  return d;
}

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      const d = defaults();
      s.settings = { ...d.settings, ...s.settings, targets: { ...d.settings.targets, ...(s.settings?.targets || {}) } };
      s.programs ||= []; s.customExercises ||= []; s.sessions ||= []; s.measures ||= [];
      // v0.5.1 : plus d'échauffement automatique
      if (!s.mig051) { s.settings.autoWarmup = false; s.mig051 = true; }
      // v0.8.0 : fourchettes 8-10 (polyarticulaires) et 10-12 (isolation)
      if (!s.mig080) { applyRepRanges(s); s.mig080 = true; }
      // v0.9.0 : programme v3 (23/12/2026), prochaine séance S1
      if (!s.migV3) { migrateV3(s); s.migV3 = true; }
      // v1.8.0 : repos de 1:30 pour tous les exercices (demandé) ; l'historique n'est pas touché
      if (!s.mig180) {
        for (const p of s.programs) for (const e of p.exercises || []) for (const t of e.sets || []) if (t.rest > 90) t.rest = 90;
        for (const e of s.active?.exercises || []) for (const x of e.sets || []) if (!x.done) { if (+x.rest > 90) x.rest = 90; if (x.target?.rest > 90) x.target.rest = 90; }
        s.mig180 = true;
      }
      // v1.12.3 : curls retirés du programme S1 (demandé le 26/12/2026) ; l'historique n'est pas touché
      // v1.13.0 : sommeil visé 7 h (8 h irréaliste en ce moment) ; shaker d'après séance
      if (!s.mig1130) {
        if (s.settings.habits?.sleep?.goal === 8) s.settings.habits.sleep.goal = 7;
        s.settings.shaker ??= '30 g de whey, 5 g de créatine et 10 g de collagène (Nutrimuscle)';
        s.mig1130 = true;
      }
      if (!s.mig1123) {
        const curl = id => /^curl/.test(id);
        for (const p of s.programs.filter(p => p.key === 'S1' || /^S1\b/.test(p.name || ''))) {
          p.exercises = (p.exercises || []).filter(e => !curl(e.exId));
          if (p.name === 'S1 — Dos + biceps + arrière d\'épaule') p.name = 'S1 — Dos + arrière d\'épaule';
          if (s.active?.programId === p.id) s.active.exercises = s.active.exercises.filter(e => !curl(e.exId) || e.sets.some(x => x.done));
        }
        s.mig1123 = true;
      }
      return s;
    }
  } catch (e) { console.error(e); }
  return defaults();
}

export function persist(S) {
  localStorage.setItem(KEY, JSON.stringify(S));
}

export function resetAll() {
  localStorage.removeItem(KEY);
}

export function allExercises(S) {
  return [...S.customExercises, ...LIBRARY];
}

export function findExercise(S, id) {
  return S.customExercises.find(e => e.id === id) || LIBRARY.find(e => e.id === id)
    || { id, name: id, equip: 'X', primary: [], secondary: [] };
}

export { MUSCLES };
