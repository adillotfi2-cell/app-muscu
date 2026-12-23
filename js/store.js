import { LIBRARY, MUSCLES, repKind } from './exercises.js';

const KEY = 'muscu.v1';
export const MAX_PROGRAMS = 7;

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

// Cibles hebdomadaires par défaut (séries directes), reprises du programme v2
const DEFAULT_TARGETS = {
  dos: [16, 22], pecs: [16, 22], biceps: [12, 18], triceps: [12, 18],
  delt_lat: [8, 14], delt_post: [8, 14], delt_ant: [0, 10], avbras: [5, 10],
  quadri: [4, 10], ischios: [4, 10], fessiers: [4, 10], mollets: [4, 10],
  abdos: [6, 12], obliques: [0, 8], lombaires: [0, 8], trapezes: [0, 8],
  adducteurs: [0, 6], abducteurs: [0, 6],
};

function set(repsMin, repsMax, rest, rpe = 8, note = '') {
  return { repsMin, repsMax, rest, rpe, note };
}
function ex(exId, n, repsMin, repsMax, rest, opts = {}) {
  return {
    exId,
    note: opts.note || '',
    optional: !!opts.optional,
    sets: Array.from({ length: n }, () => set(repsMin, repsMax, rest)),
  };
}

// Programme v2 du 17/12/2026
function defaultPrograms() {
  const H = 150, I = 105; // repos : mouvements lourds / isolation (secondes)
  return [
    { id: uid(), name: 'S1 — Dos + biceps + arrière d\'épaule', rotation: true, note: '', exercises: [
      ex('ecarte-inverse-allonge-a-la-poulie', 4, 10, 15, I),
      ex('high-row-hammer-strength', 3, 8, 10, H),
      ex('front-lat-pulldown-hammer-strength', 2, 10, 12, H),
      ex('rowing-55-buste-cale', 3, 8, 12, H),
      ex('curl-halteres', 3, 8, 12, I, { note: 'Haltères ou poulie basse' }),
      ex('curl-marteau', 3, 10, 12, I),
      ex('curl-inverse-barre', 2, 12, 15, I, { note: 'Avant-bras' }),
    ] },
    { id: uid(), name: 'S2 — Pectoraux + latéral + triceps', rotation: true, note: '', exercises: [
      ex('pec-deck', 4, 10, 12, I),
      ex('developpe-incline-hammer-strength', 4, 8, 10, H),
      ex('elevations-laterales-poulie-unilaterales', 4, 10, 15, I),
      ex('extension-triceps-au-dessus-de-la-tete-poulie', 3, 10, 12, I),
      ex('extension-triceps-poulie-haute-corde', 3, 10, 15, I),
      ex('developpe-epaules-hammer-strength', 2, 8, 10, H, { optional: true, note: 'Seulement si tu as la forme' }),
    ] },
    { id: uid(), name: 'S3 — Jambes + abdos', rotation: true, note: '', exercises: [
      ex('leg-extension-assis', 4, 8, 12, I),
      ex('leg-curl-assis', 4, 8, 12, I),
      ex('hip-thrust-machine', 4, 8, 10, H, { note: 'Lourd' }),
      ex('mollets-assis', 4, 10, 12, I),
      ex('abducteurs-machine', 3, 10, 12, I, { optional: true, note: 'Ou adducteurs' }),
      ex('crunch-a-la-poulie-haute', 3, 10, 15, I),
    ] },
    { id: uid(), name: 'S4 — Dos + pectoraux + arrière d\'épaule', rotation: true, note: '', exercises: [
      ex('high-row-hammer-strength', 3, 8, 10, H),
      ex('front-lat-pulldown-hammer-strength', 3, 10, 12, H),
      ex('chest-press-technogym', 4, 10, 12, H),
      ex('developpe-incline-hammer-strength', 4, 8, 10, H),
      ex('pullover-poulie-haute', 2, 10, 15, I),
      ex('ecarte-inverse-poulies-croise', 4, 10, 15, I, { note: 'Poulies ou machine' }),
    ] },
    { id: uid(), name: 'S5 — Latéral + bras + avant-bras', rotation: true, note: 'Optionnelle', exercises: [
      ex('elevations-laterales-poulie-unilaterales', 4, 10, 15, I, { note: 'Poulie ou machine' }),
      ex('curl-halteres', 3, 8, 12, I),
      ex('curl-pupitre-haltere', 3, 8, 12, I, { note: 'Ou curl incliné' }),
      ex('extension-triceps-poulie-haute-unilaterale', 3, 10, 15, I),
      ex('extension-triceps-poulie-haute-barre', 3, 10, 15, I, { note: 'Barre ou corde' }),
      ex('curl-de-poignets-halteres', 3, 12, 15, I),
      ex('releve-de-jambes-suspendu', 3, 10, 15, I, { optional: true, note: 'Ou crunch poulie. Saute si mal au ventre ou peu d\'énergie' }),
    ] },
    { id: uid(), name: 'S4 bis — Semaine à 4 séances', rotation: false, note: 'Remplace S4 + S5 quand tu ne fais que 4 séances', exercises: [
      ex('high-row-hammer-strength', 3, 8, 10, H),
      ex('chest-press-technogym', 3, 10, 12, H),
      ex('elevations-laterales-poulie-unilaterales', 3, 10, 15, I),
      ex('curl-halteres', 3, 8, 12, I),
      ex('extension-triceps-poulie-haute-corde', 3, 10, 15, I),
      ex('curl-inverse-barre', 3, 12, 15, I),
    ] },
  ];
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
    mig080: true,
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
      // v0.5.1 : plus d'échauffement automatique (demande d'Adil)
      if (!s.mig051) { s.settings.autoWarmup = false; s.mig051 = true; }
      // v0.8.0 : fourchettes 8-10 (polyarticulaires) et 10-12 (isolation), demande d'Adil
      if (!s.mig080) { applyRepRanges(s); s.mig080 = true; }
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
