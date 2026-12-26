// Tâches du quotidien : objectifs appuyés sur les recommandations scientifiques
// - Créatine : 3 à 5 g par jour, à n'importe quel moment (position de l'ISSN, 2017).
// - Eau : environ 35 ml par kg + 0,5 à 1 L les jours d'entraînement ; objectif retenu : 5 L.
// - Pas : les bénéfices sur la santé plafonnent vers 8 000 à 10 000 pas par jour chez les moins de 60 ans (Paluch, Lancet Public Health 2022).
// - Protéines : 1,6 g/kg/jour suffit pour l'essentiel du gain musculaire, jusqu'à 2,2 g/kg en sèche (Morton, BJSM 2018).
// - Sommeil : 7 à 9 h par nuit pour un adulte (AASM / National Sleep Foundation). Objectif réaliste retenu : 7 h.
// - Shaker d'après séance : pris après chaque séance de musculation, compté automatiquement.

export const HABITS = [
  { id: 'workout', icon: '🏋️', name: 'Séance ou repos', kind: 'auto', why: 'La séance prévue dans ta rotation, ou un jour de repos choisi.' },
  { id: 'weigh', icon: '⚖️', name: 'Pesée du matin', kind: 'auto', why: 'À jeun, après les toilettes : la moyenne sur 7 jours compte plus que le chiffre du jour.' },
  { id: 'shaker', icon: '🥤', name: 'Shaker après la séance', kind: 'auto', why: 'Pris après chaque séance de musculation : compté tout seul dès que la séance est terminée. Son contenu se règle dans les réglages.' },
  { id: 'creatine', icon: '💊', name: 'Créatine', kind: 'check', unit: 'g', def: 5, why: '3 à 5 g par jour, tous les jours, le moment n\'a pas d\'importance (ISSN). Les jours de séance, celle du shaker compte toute seule.' },
  { id: 'water', icon: '💧', name: 'Eau', kind: 'count', unit: 'L', def: 5, step: [0.25, 0.5], dec: true, why: 'Environ 35 ml par kg, plus 0,5 à 1 L les jours d\'entraînement. Ton objectif : 5 L.' },
  { id: 'protein', icon: '🍗', name: 'Protéines', kind: 'count', unit: 'g', def: 160, step: [20, 40], why: '1,6 à 2,2 g par kg et par jour, répartis sur 3 à 5 repas (Morton 2018).' },
  { id: 'steps', icon: '👟', name: 'Pas', kind: 'count', unit: 'pas', def: 10000, step: [1000, 2500], why: 'Les bénéfices santé plafonnent vers 8 000 à 10 000 pas par jour.' },
  { id: 'cardio', icon: '🫀', name: 'Cardio', kind: 'auto', why: 'Noté à la fin de ta séance. 20 à 40 min de cardio léger aident la recomposition.' },
  { id: 'sleep', icon: '😴', name: 'Sommeil', kind: 'count', unit: 'h', def: 7, step: [0.5, 1], dec: true, why: 'Objectif réaliste : 7 h. Les recommandations vont de 7 à 9 h par nuit, donc 7 h reste dans la bonne fourchette.' },
];

export const dayKeyLocal = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

export function habitList(S) {
  const cfg = S.settings.habits || {};
  const base = HABITS.map(h => ({ ...h, on: cfg[h.id]?.on ?? true, goal: cfg[h.id]?.goal ?? h.def }));
  const custom = (S.settings.customHabits || []).map(h => ({ ...h, kind: 'check', on: true, custom: true }));
  return [...base, ...custom].filter(h => h.on);
}

// Avancement d'une tâche (0 à 1) et texte d'état
export function habitState(S, h, day, ctx) {
  const d = S.days?.[day] || {};
  if (h.id === 'workout') return ctx.trained ? { p: 1, txt: ctx.trainedName } : ctx.rest ? { p: 1, txt: 'Jour de repos' } : { p: 0, txt: ctx.nextName || 'À faire' };
  if (h.id === 'weigh') return ctx.weight != null ? { p: 1, txt: `${String(ctx.weight).replace('.', ',')} kg` } : { p: 0, txt: 'Pas encore' };
  if (h.id === 'shaker') return ctx.trained ? { p: 1, txt: 'Pris après la séance' } : ctx.rest ? { p: 1, txt: 'Pas de séance' } : { p: 0, txt: 'Après la séance' };
  if (h.id === 'creatine' && ctx.trained && !d.creatine) return { p: 1, txt: 'Dans le shaker' };
  if (h.id === 'cardio') return ctx.cardioMin ? { p: 1, txt: `${ctx.cardioMin} min` } : { p: 0, txt: ctx.trained ? 'Pas fait' : 'Après la séance' };
  if (h.kind === 'check') return d[h.id] ? { p: 1, txt: h.unit ? `${h.goal ?? h.def} ${h.unit}` : 'Fait' } : { p: 0, txt: h.unit ? `${h.goal ?? h.def} ${h.unit}` : 'À faire' };
  const v = +d[h.id] || 0, g = +h.goal || 1;
  return { p: Math.min(1, v / g), v, g };
}

export function dayScore(S, day, ctx) {
  const list = habitList(S);
  if (!list.length) return { done: 0, total: 0, p: 0 };
  const st = list.map(h => habitState(S, h, day, ctx).p);
  return { done: st.filter(p => p >= 1).length, total: list.length, p: st.reduce((a, b) => a + b, 0) / list.length };
}
