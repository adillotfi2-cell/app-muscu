// Trophées de régularité et de progression, calculés à partir de l'historique.
import { finishedSessions, doneWork, weekBounds, sessionStats } from './logic.js';

export const TIERS = [
  { id: 'bronze', name: 'Bronze', color: '#cd7f32' },
  { id: 'argent', name: 'Argent', color: '#c0c7d1' },
  { id: 'or', name: 'Or', color: '#f2c14e' },
  { id: 'platine', name: 'Platine', color: '#8fe3d6' },
  { id: 'diamant', name: 'Diamant', color: '#9fc3ff' },
];

// Semaines consécutives (jusqu'à la semaine dernière, plus la semaine en cours si déjà validée) avec au moins `min` séances
export function weekStreak(S, min) {
  const sessions = finishedSessions(S);
  if (!sessions.length) return { current: 0, best: 0 };
  const count = w => { const [a, b] = weekBounds(S, w); return sessions.filter(s => new Date(s.start) >= a && new Date(s.start) < b).length; };
  const weeksBack = Math.ceil((Date.now() - new Date(sessions[sessions.length - 1].start)) / (7 * 864e5)) + 1;
  // série en cours : semaines complètes jusqu'à la semaine dernière, plus la semaine en cours si elle est déjà validée
  let current = 0;
  for (let w = -1; w >= -weeksBack; w--) { if (count(w) >= min) current++; else break; }
  if (count(0) >= min) current++;
  let best = 0, run = 0;
  for (let w = -weeksBack; w <= 0; w++) { if (count(w) >= min) { run++; best = Math.max(best, run); } else run = 0; }
  return { current, best: Math.max(best, current) };
}

export function computeTrophies(S) {
  const sessions = finishedSessions(S);
  let tonnage = 0, sets = 0, prs = 0, morning = 0, evening = 0;
  for (const s of sessions) {
    const st = sessionStats(S, s); tonnage += st.tonnage; sets += st.sets;
    for (const ex of s.exercises) for (const x of doneWork(ex)) if (x.pr) prs++;
    const h = new Date(s.start).getHours();
    if (h < 9) morning++; if (h >= 20) evening++;
  }
  const streak = weekStreak(S, 4);
  const checkins = sessions.filter(s => s.checkin && Object.keys(s.checkin).length >= 3).length;
  const measures = (S.measures || []).length;
  const defs = [
    { id: 'seances', icon: '🏋️', name: 'Assidu', unit: 'séances', value: sessions.length, steps: [10, 25, 50, 100, 200] },
    { id: 'streak', icon: '🔥', name: 'Régularité', unit: 'semaines d\'affilée à 4 séances ou plus', value: Math.max(streak.best, streak.current), steps: [2, 4, 8, 12, 26], current: streak.current },
    { id: 'tonnage', icon: '⚙️', name: 'Déménageur', unit: 'tonnes soulevées', value: Math.round(tonnage / 100) / 10, steps: [10, 50, 100, 250, 500] },
    { id: 'series', icon: '📈', name: 'Volume', unit: 'séries de travail', value: sets, steps: [100, 500, 1000, 2500, 5000] },
    { id: 'records', icon: '🏆', name: 'Briseur de records', unit: 'records battus', value: prs, steps: [5, 20, 50, 100, 200] },
    { id: 'matin', icon: '🌅', name: 'Lève-tôt', unit: 'séances avant 9 h', value: morning, steps: [5, 15, 30, 60, 120] },
    { id: 'soir', icon: '🌙', name: 'Oiseau de nuit', unit: 'séances après 20 h', value: evening, steps: [5, 15, 30, 60, 120] },
    { id: 'checkin', icon: '🧠', name: 'À l\'écoute', unit: 'check-ins remplis', value: checkins, steps: [10, 25, 50, 100, 200] },
    { id: 'mesures', icon: '📏', name: 'Suivi', unit: 'mesures notées', value: measures, steps: [4, 12, 26, 52, 104] },
  ];
  return defs.map(d => {
    const level = d.steps.filter(s => d.value >= s).length; // 0..5
    const next = d.steps[level];
    const prev = level ? d.steps[level - 1] : 0;
    return { ...d, level, tier: level ? TIERS[level - 1] : null, next, progress: next ? (d.value - prev) / (next - prev) : 1 };
  });
}

// Signature compacte des niveaux, pour repérer un nouveau trophée après une séance
export const trophyLevels = S => Object.fromEntries(computeTrophies(S).map(t => [t.id, t.level]));
