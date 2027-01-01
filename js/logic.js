import { MEASURES, analyse } from './measures.js';
import { findExercise, MUSCLES } from './store.js';
import { EQUIPMENT, repKind } from './exercises.js';
import { HABITS, habitList } from './daily.js';

export const SLOTS = { matin: 'Matin', midi: 'Midi', aprem: 'Après-midi', soir: 'Soir' };
// [clé, nom, extrémité vide, extrémité pleine] — stockée de 1 (jauge vide) à 5 (jauge pleine)
export const CHECKIN = [
  ['energie', 'Énergie', 'à plat', 'à fond'],
  ['sommeil', 'Sommeil', 'très mauvais', 'excellent'],
  ['stress', 'Sérénité', 'très stressé', 'détendu'],
  ['courbatures', 'Fraîcheur musculaire', 'pleins de courbatures', 'aucune courbature'],
  ['motivation', 'Motivation', 'aucune', 'énorme'],
];
export const ciPct = v => v == null ? null : Math.round((v - 1) / 4 * 100);
export const fmtCi = v => v == null ? '–' : ciPct(v) + ' %';

export function slotOf(date) {
  const h = new Date(date).getHours();
  if (h < 11) return 'matin';
  if (h < 15) return 'midi';
  if (h < 18) return 'aprem';
  return 'soir';
}

export const fmtKg = v => (v == null || v === '' || isNaN(v)) ? '–' : (+v).toLocaleString('fr-FR', { maximumFractionDigits: 2 });
export const fmtDate = d => new Date(d).toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit', year: '2-digit' });
export const fmtDT = d => { const x = new Date(d); return x.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' + x.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' }); };
export const fmtTime = d => new Date(d).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
export const fmtDur = ms => { const m = Math.round(ms / 60000); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')}` : `${m} min`; };
export const fmtRest = s => s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` : `${s} s`;

export function checkinScore(c) {
  if (!c) return null;
  const v = CHECKIN.map(([k]) => c[k]).filter(x => x != null);
  return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
}

export const doneWork = ex => ex.sets.filter(s => s.done && s.type !== 'warmup');

export function finishedSessions(S) {
  return S.sessions.filter(s => s.end).sort((a, b) => new Date(b.start) - new Date(a.start));
}

export function weekBounds(S, offset = 0) {
  const now = new Date();
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const ws = S.settings.weekStart ?? 1;
  const diff = (d.getDay() - ws + 7) % 7;
  d.setDate(d.getDate() - diff + offset * 7);
  const end = new Date(d); end.setDate(end.getDate() + 7);
  return [d, end];
}

// Séries par muscle dans l'intervalle [from, to[
export function volume(S, from, to, includeActive = true) {
  const vol = {}, detail = {};
  for (const m in MUSCLES) { vol[m] = 0; detail[m] = {}; }
  const w2 = S.settings.secondaryWeight || 0;
  const list = [...S.sessions.filter(s => s.end)];
  if (includeActive && S.active) list.push(S.active);
  for (const s of list) {
    const t = new Date(s.start);
    if (t < from || t >= to) continue;
    for (const ex of s.exercises) {
      const n = ex.noVolume ? 0 : doneWork(ex).length;
      if (!n) continue;
      const e = findExercise(S, ex.exId), mu = ex.remplace ? findExercise(S, ex.remplace) : e; // remplacement : muscles de l'original
      for (const m of mu.primary) { vol[m] += n; detail[m][e.name] = (detail[m][e.name] || 0) + n; }
      if (w2) for (const m of mu.secondary) { vol[m] += n * w2; detail[m][e.name] = (detail[m][e.name] || 0) + n * w2; }
    }
  }
  return { vol, detail };
}

export function muscleState(S, vol) {
  const st = {};
  for (const m in MUSCLES) {
    const [target, max] = S.settings.targets[m] || [0, 10];
    const v = vol[m] || 0;
    const ref = target > 0 ? target : Math.max(1, max / 2);
    st[m] = { v, target, max, ratio: v / ref, over: v > max };
  }
  return st;
}

export function statusOf({ v, target, max }) {
  if (v > max) return ['over', 'Trop'];
  if (target > 0 && v >= target) return ['ok', 'Objectif atteint'];
  if (target > 0) return ['under', `Encore ${fmtKg(target - v)}`];
  return ['none', v ? 'Indirect' : '—'];
}

// Cycle = les séances de la rotation depuis la dernière S1 (les cibles de volume sont par cycle)
export function cycleStarts(S) {
  const first = S.programs.find(p => p.rotation);
  if (!first) return [];
  const list = S.sessions.filter(s => s.end && s.programId === first.id).map(s => new Date(s.start));
  if (S.active?.programId === first.id) list.push(new Date(S.active.start));
  return list.sort((a, b) => b - a);
}
export function cycleBounds(S, offset = 0) {
  const st = cycleStarts(S), i = -offset;
  if (!st[i]) return null;
  return [st[i], i === 0 ? new Date(Date.now() + 864e5) : st[i - 1]];
}

// Programme suivant dans la rotation
export function nextProgram(S) {
  const rot = S.programs.filter(p => p.rotation);
  if (!rot.length) return S.programs[0] || null;
  const last = finishedSessions(S).find(s => rot.some(p => p.id === s.programId));
  // programme mis à jour : la rotation repart de la séance indiquée tant qu'aucune séance n'a été terminée depuis
  if (S.rotNext && (!last || new Date(last.start) < new Date(S.rotNextAt))) { const p = rot.find(x => x.id === S.rotNext); if (p) return p; }
  if (!last) return rot[0];
  const i = rot.findIndex(p => p.id === last.programId);
  return rot[(i + 1) % rot.length];
}

// Avertissement 48 h : muscles principaux du programme travaillés il y a moins de 48 h
export function recoveryWarnings(S, program) {
  if (!program) return [];
  const muscles = new Set();
  for (const pe of program.exercises) if (!pe.optional) findExercise(S, pe.exId).primary.forEach(m => muscles.add(m));
  const now = Date.now(), out = new Map();
  for (const s of finishedSessions(S)) {
    const age = now - new Date(s.end).getTime();
    if (age > 48 * 3600e3) break;
    for (const ex of s.exercises) {
      if (!doneWork(ex).length) continue;
      for (const m of findExercise(S, ex.exId).primary) if (muscles.has(m) && !out.has(m)) out.set(m, age);
    }
  }
  return [...out].map(([m, age]) => `${MUSCLES[m]} travaillés il y a ${Math.round(age / 3600e3)} h`);
}

// Matériel utilisé pour cet exercice dans la séance (sinon celui de la bibliothèque)
export const equipOf = (S, ex) => ex.equip || findExercise(S, ex.exId).equip;

// Dernière perf du même exercice ; avec equip, seulement sur le même matériel (charges comparables)
// Dernière perf sur l'exercice, d'abord dans la MÊME séance (même programme) :
// ailleurs, l'ordre et la fatigue des muscles changent, la charge n'est pas comparable.
// place (remplacement) : uniquement ses propres passages, même séance, même place ; sinon les remplacements sont ignorés
// Repère = la même séance (S2 avec S2) ET l'exercice à la même place (à une place près) :
// un exercice fait en 1er n'a pas le même jus qu'en 4e, ce n'est donc pas un repère valable.
const sKey = n => (/^(S\d+)\b/.exec((n || '').trim()) || [])[1] || null;
const rankIn = (s, ex) => s.exercises.filter(e => doneWork(e).length).indexOf(ex) + 1;
export function lastPerf(S, exId, excludeId, equip, programId, since, place) {
  let other = null;
  const sub = place != null;
  const cur = S.active && S.active.id === excludeId ? S.active : null;
  const curPos = cur ? cur.exercises.findIndex(e => e.exId === exId && !e.remplace) + 1 : 0;
  const curKey = cur ? sKey(cur.programName) : null;
  for (const s of finishedSessions(S)) {
    if (s.id === excludeId) continue;
    if (programId && curKey && sKey(s.programName) && sKey(s.programName) !== curKey) continue; // jamais S5 comme repère de S2
    if (sub) {
      if (s.programId !== programId) continue;
      const ex = s.exercises.find(e => e.exId === exId && e.remplace && e.place === place && (!equip || equipOf(S, e) === equip));
      if (ex && doneWork(ex).length) return { session: s, sets: doneWork(ex), pos: s.exercises.indexOf(ex) + 1 };
      continue;
    }
    if (since && s.programId === programId && new Date(s.start) < new Date(since)) continue; // données de cette séance jugées non fiables
    const ex = s.exercises.find(e => e.exId === exId && !e.remplace && (!equip || equipOf(S, e) === equip));
    if (!ex || !doneWork(ex).length) continue;
    if (programId && s.programId === programId && curPos && Math.abs(rankIn(s, ex) - curPos) > 1) continue; // pas à la même place
    const r = { session: s, sets: doneWork(ex), pos: s.exercises.indexOf(ex) + 1 };
    if (!programId || s.programId === programId) return r;
    other ||= { ...r, other: true };
  }
  // règle : on ne compare qu'une séance avec la même séance (S1 avec S1), jamais avec une autre
  return programId ? null : other;
}

function roundStep(v, step, mode) {
  const f = mode === 'up' ? Math.ceil : mode === 'down' ? Math.floor : Math.round;
  return +(f(v / step - 1e-9) * step).toFixed(2);
}

// RPE d'une série : celui noté, sinon le RPE prévu (non touché = conforme au prévu)
export const rpeOf = x => x.rpe !== '' && x.rpe != null ? +x.rpe : x.type !== 'warmup' && x.target?.rpe != null ? +x.target.rpe : null;

// Charge de la prochaine marche (double progression : +2,5 %, au moins un cran)
export function nextLoad(S, kg) {
  const step = S.settings.step || 0.25;
  const k = roundStep(kg * 1.025, step, 'up');
  return k > kg ? k : +(kg + step).toFixed(2);
}

export const e1rm = (kg, reps) => kg > 0 && reps > 0 ? kg * (1 + reps / 30) : 0;

// Fourchette de reps par défaut d'un exercice (polyarticulaire / isolation)
export function repRange(S, exId) {
  const k = repKind(findExercise(S, exId)), rr = S.settings.repRange || { comp: [8, 10], iso: [10, 12] };
  return k === 'time' ? [30, 45] : rr[k];
}
export const defaultTarget = (S, exId) => { const [a, b] = repRange(S, exId); return { repsMin: a, repsMax: b, rest: +S.settings.rest || 90, rpe: 8, note: '' }; };

// Conseil pour la série de travail n° idx (0-based)
export function recommend(S, exId, idx, target, session, inc = 1, equip, place) {
  const unit = inc === 1 ? 'rep' : 's';
  const lo = target.repsMin, hi = target.repsMax, rpe = target.rpe || 8;
  const step = S.settings.step || 0.25;
  const prog = S.programs.find(p => p.id === session?.programId);
  const pe = prog?.exercises.find(e => e.exId === exId);
  const sub = place != null;
  const lp = lastPerf(S, exId, session?.id, equip, session?.programId, prog?.ignoreBefore, place);
  const low = (checkinScore(session?.checkin) ?? 3) <= 2;
  // remplacement jamais fait à cette place : pas de repère (on ne reprend jamais les charges de l'original)
  if (sub && !lp) return { kg: null, reps: lo, repsTxt: `${lo}-${hi}`, why: `Premier passage de ce remplacement à cette place : trouve une charge pour ${lo}-${hi} reps à RPE ${fmtKg(rpe)}. Il est suivi à part de l'exercice original, dont les charges ne sont pas comparables (machine différente).` };
  // 1re séance d'un nouveau programme : on part de la charge de départ indiquée
  if (!sub && pe?.startKg != null && prog?.since) {
    const v3 = lastPerf(S, exId, session?.id, equip, session?.programId, prog.since);
    if (!v3 || v3.other) return { kg: pe.startKg, reps: lo, repsTxt: `${lo}-${hi}`, start: true,
      why: `Charge de départ du programme ${S.programVersion || 'actuel'}. Double progression : quand tu fais ${hi} reps sur toutes les séries, la charge monte à la séance suivante.` };
  }
  if (!sub && lp?.other && prog?.ignoreBefore) return { kg: +lp.sets[Math.min(idx, lp.sets.length - 1)].kg || null, reps: lo, repsTxt: `${lo}-${hi}`, fix: true, ref: lp.sets[Math.min(idx, lp.sets.length - 1)], other: (lp.session.programName || '').split(' ')[0],
    why: `Charge de départ à fixer aujourd'hui (données du 22/12 non fiables). Repère en ${(lp.session.programName || '').split(' ')[0]}, mais l'ordre et la fatigue sont différents : choisis une charge qui te met à ${lo}-${hi} reps à RPE ${fmtKg(rpe)}.` };
  if (!sub && !lp && prog?.ignoreBefore) return { kg: null, reps: lo, repsTxt: `${lo}-${hi}`, fix: true, why: `Charge de départ à fixer aujourd'hui (données du 22/12 non fiables) : trouve une charge pour ${lo}-${hi} reps à RPE ${fmtKg(rpe)}.` };
  if (!lp) return { kg: null, reps: lo, repsTxt: `${lo}-${hi}`, why: `Pas encore de repère pour cet exercice à cette place dans cette séance : trouve une charge pour ${lo}-${hi} reps à RPE ${fmtKg(rpe)}.` };
  const sets = lp.sets;
  const ref = sets[Math.min(idx, sets.length - 1)];
  const refKg = +ref.kg || 0, refReps = +ref.reps || 0, refRpe = rpeOf(ref);
  // double progression série par série : une série qui atteint le haut de fourchette (RPE 9 max) monte seule en charge
  const allTop = refReps >= hi;
  let kg = refKg, reps, repsTxt, why;
  if (allTop && (refRpe == null || refRpe <= 9) && !low) {
    if (refKg > 0) {
      const jump = refRpe != null && refRpe <= 6.5 ? 0.05 : 0.025;
      kg = roundStep(refKg * (1 + jump), step, 'up');
      if (kg <= refKg) kg = +(refKg + step).toFixed(2);
      reps = lo; repsTxt = `${lo}-${Math.min(hi, lo + 2)}`;
      why = `${hi} reps atteintes sur cette série la dernière fois (RPE ${refRpe != null ? fmtKg(refRpe) : '≤ 9'}) → +${fmtKg(kg - refKg)} kg.`;
    } else {
      reps = refReps + inc; repsTxt = `${reps}`;
      why = 'Haut de fourchette atteint → ajoute une rep ou du lest.';
    }
  } else if (refReps < lo) {
    if (refReps < lo - 2 && refKg > 0) {
      kg = roundStep(refKg * 0.95, step, 'down');
      why = 'Bien sous la fourchette la dernière fois → −5 %.';
    } else why = 'Sous la fourchette la dernière fois → même charge, vise le bas de fourchette.';
    reps = lo; repsTxt = `${lo}`;
  } else if (refRpe != null && refRpe >= 9.5) {
    reps = refReps; repsTxt = `${reps}`;
    why = 'Proche de l\'échec la dernière fois → même charge, mêmes reps.';
  } else {
    reps = Math.min(hi, refReps + inc); repsTxt = `${reps}`;
    why = reps > refReps ? `Même charge, +${reps - refReps} ${unit}${reps - refReps > 1 ? 's' : ''} par rapport à la dernière fois.`
      : `Même charge et ${reps} ${unit}s : tiens le haut de fourchette sur toutes les séries, ensuite la charge montera.`;
  }
  if (lp.other) { // référence venant d'une autre séance : on ne pousse pas la charge
    kg = refKg; reps = Math.max(lo, Math.min(hi, refReps)); repsTxt = `${lo}-${hi}`;
    why = `Première fois dans cette séance. Repère pris en ${lp.session.programName?.split(' ')[0] || 'autre séance'} (${fmtKg(refKg)} × ${refReps}), où l'ordre et la fatigue sont différents : ajuste selon tes sensations.`;
  }
  if (low) why += ' Forme basse aujourd\'hui : reste prudent.';
  return { kg: refKg > 0 ? kg : (refKg === 0 ? 0 : null), reps, repsTxt, why, ref, other: lp.other ? (lp.session.programName || '').split(' ')[0] || 'autre séance' : null };
}

export function warmupRec(S, rec) {
  if (!rec?.kg) return { kg: null, reps: 10, why: 'Échauffement : environ 60 % de ta charge de travail.' };
  return { kg: roundStep(rec.kg * 0.6, S.settings.step || 0.25, 'round'), reps: 10, why: 'Échauffement à ~60 %.' };
}

// Unilatéral : un côté puis l'autre (choix de l'exercice, sinon deviné d'après le nom)
export const isUni = (S, ex) => ex.uni ?? /unilat/i.test(findExercise(S, ex.exId).name);

export function sessionStats(S, s) {
  let sets = 0, tonnage = 0;
  for (const ex of s.exercises) { const k = isUni(S, ex) ? 2 : 1; for (const st of doneWork(ex)) { sets++; tonnage += k === 2 && st.lr ? (+st.kg || 0) * (+st.reps || 0) + (+st.Lkg || 0) * (+st.Lreps || 0) : (+st.kg || 0) * (+st.reps || 0) * k; } }
  // durée d'entraînement = depuis la fin de l'échauffement (workStart) ; l'échauffement est compté à part
  const t0 = new Date(s.workStart || s.start), t1 = s.end ? new Date(s.end) : new Date();
  return { sets, tonnage, dur: Math.max(0, t1 - t0), warm: s.workStart ? Math.max(0, t0 - new Date(s.start)) : 0 };
}

// ---------- Récapitulatif texte pour analyse ----------
// ------------------------------------------------------------------ Réglages des machines guidées (seulement ce qui se règle vraiment)
export const CABLE_ACC = ['Poignée', 'Corde', 'Barre droite', 'Barre en V', 'Barre EZ', 'Sangle cheville'];
export const SETUP_LABEL = { hauteur: 'Hauteur de la poulie', acc: 'Accessoire', siege: 'Siège (hauteur)', dossier: 'Dossier', rouleau: 'Rouleau / appui des jambes', epaules: 'Appuis d\'épaules (hauteur)', amplitude: 'Position de départ (amplitude)' };
export function machineSetup(S, ex) {
  if (equipOf(S, ex) === 'P') return ['hauteur', 'acc']; // poulie : cran de hauteur + accessoire
  if (equipOf(S, ex) !== 'M') return null; // haltères, barre, poids du corps… : rien à régler
  const n = findExercise(S, ex.exId).name.toLowerCase();
  if (/presse|leg press/.test(n)) return ['dossier'];
  if (/hack|debout|pendul|belt squat|mollets.*debout/.test(n)) return ['epaules'];
  if (/leg extension|extension.*(jambe|quadri)|leg curl|ischio|curl.*jambe/.test(n)) return ['dossier', 'rouleau'];
  if (/pec deck|butterfly|écarté|oiseau|reverse fly|fly/.test(n)) return ['siege', 'amplitude'];
  if (/abduct|adduct/.test(n)) return ['amplitude'];
  return ['siege'];
}
export function setupText(S, ex) {
  const keys = machineSetup(S, ex); const st = ex.setup || {};
  if (!keys) return '';
  return [...keys.filter(k => st[k] !== '' && st[k] != null).map(k => k === 'acc' ? String(st[k]).toLowerCase() : k === 'hauteur' ? `poulie cran ${fmtKg(st[k])}` : `${SETUP_LABEL[k].split(' (')[0].toLowerCase()} ${fmtKg(st[k])}`), st.note].filter(Boolean).join(', ');
}

// ------------------------------------------------------------------ Cardio (machines de salle)
// [clé, libellé, unité, pas, aide]
export const CARDIO = {
  tapis: { name: 'Tapis de marche', icon: '🚶', fields: [
    ['min', 'Durée', 'min', 1, ''],
    ['speed', 'Vitesse', 'km/h', 0.1, 'Celle affichée par le tapis.'],
    ['incline', 'Inclinaison', '%', 0.5, 'La pente : 0 = plat, souvent jusqu\'à 15 %.'],
    ['km', 'Distance', 'km', 0.01, 'Facultatif.'],
    ['hr', 'Fréquence cardiaque moy.', 'bpm', 1, 'Facultatif (capteurs des poignées ou montre).'],
    ['kcal', 'Calories affichées', 'kcal', 5, 'Facultatif, approximatif.'],
  ] },
  velo: { name: 'Vélo', icon: '🚴', fields: [
    ['min', 'Durée', 'min', 1, ''],
    ['watts', 'Puissance moyenne', 'W', 5, 'En watts : la force que tu produis. Le chiffre « W » ou « Watts » de l\'écran.'],
    ['level', 'Niveau de résistance', 'niv.', 1, 'Le niveau choisi sur le vélo (souvent 1 à 20 ou 25).'],
    ['rpm', 'Cadence', 'tr/min', 1, 'Tours de pédale par minute (RPM).'],
    ['km', 'Distance', 'km', 0.1, 'Facultatif.'],
    ['hr', 'Fréquence cardiaque moy.', 'bpm', 1, 'Facultatif.'],
    ['kcal', 'Calories affichées', 'kcal', 5, 'Facultatif, approximatif.'],
  ] },
  rameur: { name: 'Rameur', icon: '🚣', fields: [
    ['min', 'Durée', 'min', 1, ''],
    ['m', 'Distance', 'm', 50, 'En mètres.'],
    ['split', 'Allure /500 m', 'm:ss', 0, 'Le temps pour 500 m, en gros sur l\'écran (ex. 2:05). Plus il est bas, plus tu vas vite.'],
    ['watts', 'Puissance moyenne', 'W', 5, 'Facultatif.'],
    ['spm', 'Cadence', 'coups/min', 1, 'Coups de rame par minute (SPM), souvent 20 à 30.'],
    ['damper', 'Résistance (damper)', '1-10', 1, 'La molette sur le côté de la roue.'],
    ['hr', 'Fréquence cardiaque moy.', 'bpm', 1, 'Facultatif.'],
    ['kcal', 'Calories affichées', 'kcal', 5, 'Facultatif, approximatif.'],
  ] },
};
export function cardioText(c) {
  const m = CARDIO[c.machine]; if (!m) return '';
  const parts = m.fields.filter(([k]) => c[k] !== '' && c[k] != null).map(([k, l, u]) =>
    k === 'min' ? `${fmtKg(c[k])} min` : k === 'split' ? `${c[k]} /500 m` : k === 'incline' ? `inclinaison ${fmtKg(c[k])} %` : k === 'level' ? `niveau ${fmtKg(c[k])}` : k === 'damper' ? `damper ${fmtKg(c[k])}` : `${fmtKg(c[k])} ${u}`);
  return `${m.name} : ${parts.join(' · ') || 'paramètres non notés'}${c.note ? ' (' + c.note + ')' : ''}`;
}

// Raisons d'un remplacement d'exercice
export const SUB_REASONS = { salle: 'autre salle', occupee: 'machine occupée', pointe: 'heure de pointe', autre: 'autre' };

export function recapText(S, from, to, label) {
  const sessions = finishedSessions(S).filter(s => new Date(s.start) >= from && new Date(s.start) < to).reverse();
  const L = [];
  const GOALS = { recomposition: 'Recomposition', masse: 'Prise de masse', seche: 'Sèche', force: 'Force' };
  L.push(`RÉCAP MUSCULATION — ${label}`);
  L.push(`Période : ${from.toLocaleDateString('fr-FR')} → ${new Date(to - 1).toLocaleDateString('fr-FR')}`);
  L.push(`Objectif : ${GOALS[S.settings.goal] || S.settings.goal} · pas de charge ${fmtKg(S.settings.step)} kg · séries indirectes comptées ×${S.settings.secondaryWeight}`);
  { const r = S.settings.repRange || { comp: [8, 10], iso: [10, 12] };
    L.push(`Fourchettes de reps préférées : polyarticulaires ${r.comp[0]}-${r.comp[1]}, isolation ${r.iso[0]}-${r.iso[1]} (12 max ; propose des objectifs appuyés sur des études et dans ces fourchettes, sauf si elles freinent la progression).`); }
  L.push(`Programme ${S.programVersion || ''} : ${S.programs.filter(p => p.rotation).map(p => p.name.split(' ')[0]).join(' → ')} en rotation, puis retour au début (un jour de pause ne change pas l'ordre). Les cibles de volume sont par cycle (les ${S.programs.filter(p => p.rotation).length} séances faites une fois).`.replace('Programme  :', 'Programme :'));
  { const pv = S.programs.find(p => p.rotation && p.since); if (pv) L.push(`Programme ${S.programVersion || 'actuel'} appliqué depuis le ${new Date(pv.since).toLocaleDateString('fr-FR')} ; repos prévu 1:30 pour tous les exercices depuis le 26/12/2026 (2:30 en polyarticulaire et 2:00 en isolation avant).`); }
  L.push(`Séances terminées : ${sessions.length}`);
  const cd = sessions.flatMap(s => s.cardio || []);
  if (sessions.length) {
    const asked = sessions.filter(s => s.cardioAnswer || (s.cardio || []).length).length;
    const by = Object.keys(CARDIO).map(k => { const v = cd.filter(c => c.machine === k); return v.length ? `${CARDIO[k].name} ${v.length}× (${fmtKg(v.reduce((a, c) => a + (+c.min || 0), 0))} min)` : ''; }).filter(Boolean);
    L.push(`Cardio après séance : ${by.length ? by.join(', ') : 'aucun'}${asked ? ` · oui ${sessions.filter(s => (s.cardio || []).length || s.cardioAnswer === 'oui').length}/${asked} fois quand la question a été posée` : ''}`);
  }


  // Tâches du quotidien
  { const keys = Object.keys(S.days || {}).filter(k => { const t = new Date(k + 'T12:00:00'); return t >= from && t < to; }).sort();
    const list = habitList(S).filter(h => h.kind !== 'auto');
    if (keys.length && list.length) {
      L.push('', '== TÂCHES DU QUOTIDIEN (jours renseignés : ' + keys.length + ') ==');
      for (const h of list) {
        const vals = keys.map(k => S.days[k]?.[h.id]).filter(v => v != null && v !== '' && v !== false);
        if (h.kind === 'check') L.push(`${h.name}${h.unit ? ' (' + (h.goal ?? h.def) + ' ' + h.unit + ')' : ''} : ${vals.length}/${keys.length} jours`);
        else { const n = vals.map(Number).filter(v => v > 0); const g = +h.goal || 1;
          L.push(`${h.name} (objectif ${fmtKg(g)} ${h.unit}) : moyenne ${n.length ? fmtKg(Math.round(n.reduce((a, b) => a + b, 0) / n.length * 10) / 10) : '–'} ${h.unit} · objectif atteint ${n.filter(v => v >= g).length}/${keys.length} jours`); }
      }
      L.push('Détail par jour : ' + keys.map(k => { const d = S.days[k]; return `${new Date(k + 'T12:00:00').toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} ${list.map(h => d[h.id] == null || d[h.id] === '' || d[h.id] === false ? '' : h.kind === 'check' ? h.name.toLowerCase() + ' ✓' : `${h.name.toLowerCase()} ${fmtKg(d[h.id])}`).filter(Boolean).join(', ') || '–'}`; }).join(' | '));
    } }

  // Nutrition d'après séance (pris systématiquement, pas à noter)
  if (S.settings.shaker) { const n = finishedSessions(S).filter(x => new Date(x.start) >= from && new Date(x.start) < to).length;
    L.push('', '== APRÈS CHAQUE SÉANCE ==', `Shaker pris après chaque séance de musculation : ${S.settings.shaker}. Soit ${n} shaker${n > 1 ? 's' : ''} sur la période (un par séance). Les jours de séance, la créatine du jour est celle du shaker.`); }
  { const g = habitList(S).find(h => h.id === 'sleep'); if (g) L.push(`Sommeil : objectif réaliste ${fmtKg(g.goal)} h par nuit (8 h impossible en ce moment ; 7 h reste dans la fourchette recommandée de 7 à 9 h).`); }

  // Repos et récupération
  { const inR = d => { const t = new Date(d + 'T12:00:00'); return t >= from && t < to; };
    const days = Object.entries(S.restLog || {}).filter(([d]) => inR(d));
    const chosen = Object.keys(S.restDays || {}).filter(inR).sort();
    const forced = sessions.filter(x => x.restForced);
    const trained = new Set(sessions.map(x => new Date(x.start).toDateString()));
    const nDays = Math.max(1, Math.round((Math.min(+to, Date.now()) - from) / 864e5));
    L.push('', '== REPOS ET RÉCUPÉRATION ==',
      `Jours avec séance : ${trained.size} sur ${nDays} · jours off : ${Math.max(0, nDays - trained.size)} · série max d'affilée autorisée : ${S.settings.maxStreak || 6} jours`,
      'Règles de l\'app : repos imposé si les muscles de la prochaine séance ne sont pas récupérés (modèle ~72 h gros muscles, ~48 h moyens, ~36 h petits, ajusté au nombre de séries et au RPE), trop de jours d\'affilée, fatigue générale ou perfs en baisse deux séances de suite (même séance).');
    if (chosen.length) L.push(`Jours de repos pris volontairement : ${chosen.map(d => new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' })).join(', ')}`);
    for (const [d, r] of days) L.push(`Repos imposé le ${new Date(d + 'T12:00:00').toLocaleDateString('fr-FR')}${trained.has(new Date(d + 'T12:00:00').toDateString()) ? ' (séance faite quand même)' : ' (respecté)'} : ${r.join(' ')}`);
    for (const x of forced) L.push(`Séance forcée malgré le repos conseillé : ${new Date(x.start).toLocaleDateString('fr-FR')} (${x.programName.split(' ')[0]})`);
  }

  // Par créneau
  L.push('', '== PAR CRÉNEAU HORAIRE ==');
  const perfIdx = performanceIndex(S, sessions);
  for (const k in SLOTS) {
    const ss = sessions.filter(s => (s.slot || slotOf(s.start)) === k);
    if (!ss.length) continue;
    const ci = avg(ss.map(s => checkinScore(s.checkin)));
    const pi = avg(ss.map(s => perfIdx[s.id]));
    const dur = avg(ss.map(s => sessionStats(S, s).dur / 60000));
    L.push(`${SLOTS[k]} : ${ss.length} séance(s) · forme moy. ${ci != null ? ciPct(ci) + ' %' : '–'} · perf relative ${pi != null ? Math.round(pi * 100) + ' %' : '–'} · durée moy. ${dur != null ? Math.round(dur) + ' min' : '–'}`);
  }
  L.push('(perf relative = 1RM estimé de chaque exercice comparé à sa moyenne sur la période)');

  // Volume par cycle
  { const starts = cycleStarts(S).filter(d => d < to).reverse();
    const cyc = starts.map((d, i) => [d, starts[i + 1] || to]).filter(([a, b]) => b > from);
    if (cyc.length) {
      L.push('', '== SÉRIES DIRECTES PAR MUSCLE ET PAR CYCLE (cible par cycle) ==');
      const cv = cyc.map(([a, b]) => ({ a, b, v: volume(S, a, b, false).vol, n: finishedSessions(S).filter(s => new Date(s.start) >= a && new Date(s.start) < b).length }));
      L.push(`Cycles (début, nb de séances, jours) : ${cv.map(c => `${c.a.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} (${c.n} séances, ${Math.max(1, Math.round((Math.min(+c.b, Date.now()) - c.a) / 864e5))} j)`).join(' | ')}`);
      for (const m in MUSCLES) {
        if (cv.every(c => !c.v[m]) && !(S.settings.targets[m]?.[0])) continue;
        L.push(`${MUSCLES[m]} (cible ${S.settings.targets[m]?.[0] ?? 0}, max ${S.settings.targets[m]?.[1] ?? '–'}) : ${cv.map(c => fmtKg(c.v[m])).join(' | ')}`);
      }
      L.push('Le dernier cycle peut être incomplet s\'il n\'a pas encore ses 5 séances.');
    } }

  // Volume par semaine
  L.push('', '== SÉRIES DIRECTES PAR MUSCLE ET PAR SEMAINE (pour info) ==');
  const weeks = [];
  let [ws] = weekBounds(S, 0);
  while (ws > from) ws = new Date(ws.getFullYear(), ws.getMonth(), ws.getDate() - 7);
  for (let w = new Date(ws); w < to; w = new Date(w.getFullYear(), w.getMonth(), w.getDate() + 7)) weeks.push(w);
  const vols = weeks.map(w => volume(S, w, new Date(w.getFullYear(), w.getMonth(), w.getDate() + 7), false).vol);
  L.push(`Semaines : ${weeks.map(w => w.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })).join(' | ')}`);
  for (const m in MUSCLES) {
    if (vols.every(v => !v[m]) && !(S.settings.targets[m]?.[0])) continue;
    L.push(`${MUSCLES[m]} (cible ${S.settings.targets[m]?.[0] ?? 0}, max ${S.settings.targets[m]?.[1] ?? '–'}) : ${vols.map(v => fmtKg(v[m])).join(' | ')}`);
  }

  // Progression par exercice
  L.push('', '== PROGRESSION PAR EXERCICE ET PAR SÉANCE (meilleure série, 1RM estimé Epley) ==',
    'Important : un même exercice fait dans deux séances différentes est suivi séparément. Sa place dans la séance et la fatigue des muscles changent, donc ne compare la progression qu\'à l\'intérieur d\'une même séance. Une stagnation d\'une séance à l\'autre est normale.');
  const byEx = {};
  for (const s of sessions) for (const ex of s.exercises) {
    const w = doneWork(ex); if (!w.length) continue;
    const best = w.reduce((b, x) => e1rm(+x.kg, +x.reps) > e1rm(+b.kg, +b.reps) ? x : b, w[0]);
    const gaps = w.map((x, i) => i && x.restTaken ? x.restTaken - (+w[i - 1].rest || 0) : null).filter(v => v != null);
    (byEx[(S.programs.find(p => p.id === s.programId)?.name || s.programName || '?') + '|' + ex.exId + '|' + equipOf(S, ex) + (ex.remplace ? `|${ex.place}|${ex.remplace}` : '')] ||= []).push({ d: s.start, pos: s.exercises.indexOf(ex) + 1, best, e: e1rm(+best.kg, +best.reps), n: w.length, over: gaps.length ? gaps.reduce((a, b) => a + b, 0) / gaps.length : null });
  }
  let lastProg = null;
  for (const id of Object.keys(byEx).sort((x, y) => x.split('|')[0].localeCompare(y.split('|')[0]) || byEx[x][byEx[x].length - 1].pos - byEx[y][byEx[y].length - 1].pos)) {
    const a = byEx[id], f = a[0], l = a[a.length - 1];
    const [pn, xid, eq, , orig] = id.split('|');
    if (pn !== lastProg) { L.push(`-- ${pn} --`); lastProg = pn; }
    const others = Object.keys(byEx).filter(k => k !== id && k.endsWith('|' + xid + '|' + eq)).map(k => k.split('|')[0].split(' ')[0]);
    const posTxt = [...new Set(a.map(x => x.pos))].join('/');
    const delta = f.e && l.e ? ` (${l.e >= f.e ? '+' : ''}${fmtKg(Math.round((l.e / f.e - 1) * 1000) / 10)} %)` : '';
    const ov = v => v == null ? '–' : `${v >= 0 ? '+' : '−'}${fmtRest(Math.round(Math.abs(v)))}`;
    L.push(`${findExercise(S, xid).name} (${(EQUIPMENT[eq] || eq || '').toLowerCase()}, n°${posTxt} dans la séance${orig ? ', remplace ' + findExercise(S, orig).name + ', suivi à part' : others.length ? ', aussi fait en ' + others.join(', ') + ' : suivi à part' : ''}) : ${a.length} séance(s) · ${fmtKg(f.best.kg)}×${f.best.reps} → ${fmtKg(l.best.kg)}×${l.best.reps}${delta} · temps entre séries au-delà du repos prévu : ${ov(f.over)} → ${ov(l.over)}`);
  }

  // Mesures
  const ms = (S.measures || []).filter(m => new Date(m.date) >= from && new Date(m.date) < to).sort((a, b) => new Date(a.date) - new Date(b.date));
  if (ms.length) {
    L.push('', '== MESURES ==');
    const daily = ms.filter(m => +m.weight > 0 && !MEASURES.some(([k]) => +m[k] > 0));
    if (daily.length) L.push(`Pesées du matin (${daily.length}) : ${daily.map(m => `${new Date(m.date).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} ${fmtKg(m.weight)}`).join(' · ')} kg`);
    const height = +S.settings.height || null;
    for (const m of ms.filter(m => MEASURES.some(([k]) => +m[k] > 0))) {
      const x = analyse(m, height, +m.weight || +(daily.slice().sort((a, b) => Math.abs(new Date(a.date) - new Date(m.date)) - Math.abs(new Date(b.date) - new Date(m.date)))[0]?.weight) || null);
      L.push(`Fiche du ${new Date(m.date).toLocaleDateString('fr-FR')} : ${MEASURES.filter(([k]) => +m[k] > 0).map(([k, n]) => `${n} ${fmtKg(m[k])} cm`).join(', ')}${x.weight ? ` · poids ${fmtKg(x.weight)} kg` : ''}${x.bf != null ? ` · masse grasse estimée ${fmtKg(x.bf)} % (gras ${fmtKg(x.fat)} kg, maigre ${fmtKg(x.lean)} kg)` : ''}${x.whtr != null ? ` · tour de ventre/taille ${fmtKg(x.whtr)}` : ''}${m.note ? ' (' + m.note + ')' : ''}`);
    }
    if (height) L.push(`Taille : ${fmtKg(height)} cm`);
  }

  // Cardio et poids semaine par semaine (pour voir si le cardio aide à perdre du poids)
  L.push('', '== CARDIO ET POIDS PAR SEMAINE ==');
  const allW = (S.measures || []).filter(m => +m.weight > 0);
  const wAvg = (a, b) => avg(allW.filter(m => new Date(m.date) >= a && new Date(m.date) < b).map(m => +m.weight));
  let cTot = 0;
  for (const w of weeks) {
    const we = new Date(w.getFullYear(), w.getMonth(), w.getDate() + 7);
    const ss = finishedSessions(S).filter(x => new Date(x.start) >= w && new Date(x.start) < we);
    const cs = ss.flatMap(x => x.cardio || []);
    const mins = cs.reduce((a, c) => a + (+c.min || 0), 0), kcal = cs.reduce((a, c) => a + (+c.kcal || 0), 0);
    cTot += mins;
    const no = ss.filter(x => x.cardioAnswer === 'non' && !(x.cardio || []).length).length;
    const wa = wAvg(w, we), wp = wAvg(new Date(w.getFullYear(), w.getMonth(), w.getDate() - 7), w);
    if (!ss.length && wa == null) continue;
    const label = `${w.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })} → ${new Date(we - 1).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' })}`;
    const by = Object.keys(CARDIO).map(k => { const v = cs.filter(c => c.machine === k); return v.length ? `${CARDIO[k].name.toLowerCase()} ${v.length}×` : ''; }).filter(Boolean).join(', ');
    L.push(`Semaine ${label} : ${ss.length} séance(s) de muscu · cardio ${cs.length ? `${cs.length} fois, ${fmtKg(mins)} min (${by})${kcal ? `, ${fmtKg(kcal)} kcal affichées` : ''}` : 'aucun'}${no ? ` · ${no} « non » au cardio` : ''} · poids moyen ${wa != null ? fmtKg(Math.round(wa * 100) / 100) + ' kg' : 'non pesé'}${wa != null && wp != null ? ` (${wa - wp >= 0 ? '+' : '−'}${fmtKg(Math.round(Math.abs(wa - wp) * 100) / 100)} kg vs semaine d'avant)` : ''}`);
  }
  const wF = allW.filter(m => new Date(m.date) >= from && new Date(m.date) < to).sort((a, b) => new Date(a.date) - new Date(b.date));
  if (wF.length >= 2) {
    const d = +wF.at(-1).weight - +wF[0].weight;
    L.push(`Sur la période : ${fmtKg(cTot)} min de cardio au total · poids ${fmtKg(wF[0].weight)} → ${fmtKg(wF.at(-1).weight)} kg (${d >= 0 ? '+' : '−'}${fmtKg(Math.round(Math.abs(d) * 100) / 100)} kg).`);
  }
  L.push('(à analyser : lien entre le cardio fait chaque semaine et l\'évolution du poids moyen ; le poids moyen sur 7 jours est plus fiable qu\'une pesée isolée)');

  // Détail des séances
  L.push('', '== DÉTAIL DES SÉANCES ==');
  for (const s of sessions) {
    const st = sessionStats(S, s);
    const c = s.checkin || {};
    L.push('', `--- ${fmtDate(s.start)} ${fmtTime(s.start)}–${fmtTime(s.end)} (${SLOTS[s.slot || slotOf(s.start)]}, ${fmtDur(st.dur)} d'entraînement${st.warm >= 60000 ? ` + ${fmtDur(st.warm)} d'échauffement` : ''}) · ${s.programName}${s.salle ? ' · salle : ' + s.salle : ''}`);
    if (CHECKIN.some(([k]) => c[k] != null) || c.note) L.push(`Forme : ${CHECKIN.map(([k, n]) => `${n} ${fmtCi(c[k])}`).join(', ')}${c.note ? ' · « ' + c.note + ' »' : ''}`); // questionnaire retiré le 27/12/2026 : rien pour les nouvelles séances
    for (const ex of s.exercises) {
      const done = ex.sets.filter(x => x.done);
      if (!done.length) { L.push(`• ${findExercise(S, ex.exId).name} : non fait`); continue; }
      const timed = findExercise(S, ex.exId).mode === 'time';
      const parts = done.map((x, i) => {
        const pv = done[i - 1];
        const rest = x.restTaken ? (pv ? ` ⏸${fmtRest(x.restTaken)}/${fmtRest(+pv.rest || 0)}` : ` ↪${fmtRest(x.restTaken)}`) : '';
        const kind = x.kind === 'drop' ? ' [dégressive]' : x.kind === 'rp' ? ' [rest-pause]' : '';
        return `${x.type === 'warmup' ? 'É ' : ''}${x.lr ? 'D ' : ''}${fmtKg(x.kg)}×${x.reps}${timed ? 's' : ''}${x.lr ? ` / G ${fmtKg(x.Lkg)}×${x.Lreps}${timed ? 's' : ''}` : ''}${rpeOf(x) != null ? '@' + fmtKg(rpeOf(x)) : ''}${kind}${x.pr ? ' 🏆' : ''}${rest}${x.note ? ' (' + x.note + ')' : ''}`;
      });
      const tgt = ex.sets.find(x => x.type !== 'warmup')?.target;
      L.push(`• ${findExercise(S, ex.exId).name} (${(EQUIPMENT[equipOf(S, ex)] || '').toLowerCase()}${setupText(S, ex) ? ' — réglage : ' + setupText(S, ex) : ''})${ex.remplace ? ` (Remplace : ${findExercise(S, ex.remplace).name}${ex.raison ? ', raison : ' + (SUB_REASONS[ex.raison] || ex.raison) : ''}${ex.salle ? ', salle : ' + ex.salle : ''})` : ''}${isUni(S, ex) ? ' (unilatéral : charge et reps par côté, D/G quand les côtés diffèrent, temps entre séries = 2 côtés + repos)' : ''}${ex.superset ? ' (superset avec le suivant)' : ''}${ex.noVolume ? ' (optionnel, non compté dans le volume)' : ''}${tgt ? ` [cible ${ex.sets.filter(x => x.type !== 'warmup').length}×${tgt.repsMin}-${tgt.repsMax}]` : ''} : ${parts.join(', ')}${ex.note ? ' — ' + ex.note : ''}`);
    }
    if ((s.cardio || []).length) for (const c of s.cardio) L.push(`Cardio après la séance — ${cardioText(c)}`);
    else if (s.cardioAnswer === 'non') L.push('Cardio : non (pas le temps ou pas l\'envie ce jour-là)');
    else if (s.cardioAnswer === 'oui') L.push('Cardio : prévu, mais paramètres non notés');
    if (s.note) L.push(`Note de séance : ${s.note}`);
    L.push(`Total : ${st.sets} séries de travail, ${Math.round(st.tonnage)} kg soulevés`);
  }
  L.push('', 'Légende : kg×reps@RPE · ⏸réel/prévu = temps mesuré entre la validation de la série précédente et celle-ci (comprend l\'exécution de la série, et les 2 côtés en unilatéral) / repos prévu · ↪ = temps depuis la dernière série de l\'exercice précédent (changement de machine) · 🏆 = record · É = échauffement.',
    'Remplace : X = exercice fait à la place de X (raison et salle si notées). Ses séries comptent dans le volume des muscles de X, mais sa progression est suivie à part (« remplace X, suivi à part ») : ne compare jamais ses charges à celles de X, les machines diffèrent.',
    'À analyser : une hausse de charge accompagnée de repos nettement plus longs que prévu n\'est pas forcément une vraie progression (repos allongés = appel, message, travail en parallèle).');
  return L.join('\n');
}

function avg(a) { const v = a.filter(x => x != null && !isNaN(x)); return v.length ? v.reduce((p, c) => p + c, 0) / v.length : null; }

function performanceIndex(S, sessions) {
  const per = {}; // exId -> [{sid, e}]
  for (const s of sessions) for (const ex of s.exercises) {
    const w = doneWork(ex); if (!w.length) continue;
    const e = Math.max(...w.map(x => e1rm(+x.kg, +x.reps)));
    if (e > 0) (per[ex.exId] ||= []).push({ sid: s.id, e });
  }
  const ratios = {};
  for (const id in per) {
    const m = avg(per[id].map(x => x.e));
    if (per[id].length < 2) continue;
    for (const x of per[id]) (ratios[x.sid] ||= []).push(x.e / m);
  }
  const out = {};
  for (const sid in ratios) out[sid] = avg(ratios[sid]);
  return out;
}

export { EQUIPMENT };

// ------------------------------------------------------------------ Récupération et jours de repos
// Temps de récupération de base (h) après une séance proche de l'échec : ~72 h pour les gros groupes,
// ~48 h pour les moyens, ~36 h pour les petits (récupération de la force et des dommages musculaires).
const REC_T = { dos: 72, pecs: 72, quadri: 72, ischios: 72, fessiers: 72, lombaires: 72, delt_ant: 48, delt_lat: 48, delt_post: 48,
  biceps: 48, triceps: 48, trapezes: 48, adducteurs: 48, abducteurs: 48, avbras: 36, mollets: 36, abdos: 36, obliques: 36 };
export const BIG_MUSCLES = ['dos', 'pecs', 'quadri', 'ischios', 'fessiers'];

// Fatigue de chaque muscle à l'instant t (0 = frais, 1 = épuisé), d'après les séances des 4 derniers jours
export function fatigueAt(S, t = Date.now()) {
  const f = {}; for (const m in MUSCLES) f[m] = 0;
  for (const s of S.sessions) {
    if (!s.end) continue;
    const h = (t - new Date(s.end)) / 3600e3;
    if (h < 0 || h > 110) continue;
    const load = {}, rpes = [];
    for (const ex of s.exercises) {
      const w = doneWork(ex); if (!w.length) continue;
      w.forEach(x => { if (rpeOf(x) != null) rpes.push(rpeOf(x)); });
      const e = findExercise(S, ex.exId);
      e.primary.forEach(m => load[m] = (load[m] || 0) + w.length);
      e.secondary.forEach(m => load[m] = (load[m] || 0) + w.length * 0.5);
    }
    const hard = rpes.length && avg(rpes) >= 9 ? 1.15 : 1;
    for (const m in load) {
      const x = Math.min(1, load[m] / 6);
      const T = (REC_T[m] || 48) * (0.7 + 0.3 * x) * hard;
      f[m] += x * Math.max(0, 1 - h / T);
    }
  }
  for (const m in f) f[m] = Math.min(1, f[m]);
  return f;
}
const recOf = f => { const r = {}; for (const m in f) r[m] = Math.round(100 * (1 - f[m])); return r; };
const progMuscles = (S, p) => [...new Set((p?.exercises || []).filter(e => !e.optional && !e.noVolume).flatMap(e => findExercise(S, e.exId).primary))];
const dayKey = d => { const x = new Date(d); return `${x.getFullYear()}-${x.getMonth()}-${x.getDate()}`; };

// Date locale AAAA-MM-JJ (jours de repos)
export const localDay = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };

// Jours d'entraînement d'affilée (jusqu'à aujourd'hui ou hier)
export function trainingStreak(S, now = new Date()) {
  const days = new Set(finishedSessions(S).map(s => dayKey(s.start)));
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0; while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// Perf d'une séance comparée à la fois précédente de la MÊME séance (1RM estimé, exercice par exercice)
function samePerf(S, s) {
  const prev = finishedSessions(S).find(x => x.programId === s.programId && new Date(x.start) < new Date(s.start));
  if (!prev) return null;
  const r = [];
  for (const ex of s.exercises) {
    const a = doneWork(ex), pe = prev.exercises.find(e => e.exId === ex.exId), b = pe ? doneWork(pe) : [];
    if (!a.length || !b.length) continue;
    const ea = Math.max(...a.map(x => e1rm(+x.kg, +x.reps))), eb = Math.max(...b.map(x => e1rm(+x.kg, +x.reps)));
    if (ea && eb) r.push(ea / eb);
  }
  return r.length >= 2 ? avg(r) : null;
}

// Décision du jour : repos imposé, prudence ou feu vert
export function readiness(S, now = new Date()) {
  const next = nextProgram(S);
  const f = fatigueAt(S, +now), rec = recOf(f);
  const nm = progMuscles(S, next);
  const maxDays = S.settings.maxStreak || 6;
  const streak = trainingStreak(S, now);
  const today = finishedSessions(S).some(s => dayKey(s.start) === dayKey(now));
  const reasons = [], cautions = [];
  // 1) muscles de la prochaine séance pas récupérés
  // gros muscle sous 60 %, ou 2 petits/moyens sous 50 %, ou un seul sous 35 %
  const bigT = nm.filter(m => BIG_MUSCLES.includes(m) && rec[m] < 60), smallT = nm.filter(m => !BIG_MUSCLES.includes(m) && rec[m] < 50);
  const tired = (bigT.length || smallT.length >= 2 || smallT.some(m => rec[m] < 35) ? [...bigT, ...smallT] : []).sort((a, b) => rec[a] - rec[b]);
  if (tired.length) reasons.push(`Muscles de ${next.name.split(' ')[0]} pas encore récupérés : ${tired.map(m => `${MUSCLES[m]} ${rec[m]} %`).join(', ')}.`);
  // 2) trop de jours d'affilée
  if (streak >= maxDays) reasons.push(`${streak} jours d'entraînement d'affilée : au moins 1 jour off par semaine limite la fatigue accumulée et le risque de blessure.`);
  // 3) fatigue générale : la plupart des muscles travaillés récemment sont fatigués
  // tout le corps (muscles avec une cible de volume) : si presque tout est fatigué, aucune séance ne tombe sur des muscles frais
  const body = Object.keys(MUSCLES).filter(m => (S.settings.targets[m]?.[0] || 0) > 0);
  const low = body.filter(m => rec[m] < 70);
  if (body.length >= 6 && low.length / body.length >= 0.75) reasons.push(`Fatigue générale : ${low.length} muscles sur ${body.length} sont sous 70 % de récupération, tout le corps a besoin de souffler.`);
  // 4) baisse de perf deux séances de suite (comparée à la même séance)
  const fin = finishedSessions(S);
  const p1 = fin[0] && samePerf(S, fin[0]), p2 = fin[1] && samePerf(S, fin[1]);
  if (p1 != null && p2 != null && p1 < 0.97 && p2 < 0.97) reasons.push(`Perfs en baisse deux séances de suite (${Math.round((p2 - 1) * 100)} % puis ${Math.round((p1 - 1) * 100)} % par rapport à la fois d'avant) : signe de fatigue accumulée.`);
  // prudence (sans imposer)
  const ci = checkinScore(fin[0]?.checkin);
  const soon = nm.filter(m => rec[m] < 80 && !tired.includes(m));
  if (soon.length) cautions.push(`Récupération partielle : ${soon.map(m => `${MUSCLES[m]} ${rec[m]} %`).join(', ')}. Échauffe-toi bien et reste à RPE 8.`);
  if (ci != null && ci <= 2 && streak >= 3) cautions.push('Forme basse au dernier check-in après plusieurs jours d\'affilée : écoute tes sensations.');
  if (streak === maxDays - 1) cautions.push(`${streak} jours d'affilée : demain sera un jour de repos.`);
  // heure à laquelle la prochaine séance redevient possible
  let eta = null;
  if (reasons.length) {
    if (streak >= maxDays) { eta = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (today ? 2 : 1), 6); }
    for (let h = 1; h <= 96; h++) {
      const t = +now + h * 3600e3, r2 = recOf(fatigueAt(S, t));
      const ok = nm.every(m => r2[m] >= (BIG_MUSCLES.includes(m) ? 70 : 60));
      if (ok) { const d = new Date(t); if (!eta || d > eta) eta = d; break; }
    }
  }
  const chosen = !today && !!S.restDays?.[localDay(now)];
  return { chosen, rest: reasons.length > 0 && !today && !chosen, today, reasons, cautions, rec, next, nextMuscles: nm, streak, maxDays, eta };
}

// État des muscles à un instant : récupération (%), heure à laquelle chacun sera prêt (≥ 90 %), dernier entraînement
export function muscleToday(S, now = Date.now()) {
  const rec = recOf(fatigueAt(S, now)), eta = {}, last = {};
  for (const m in rec) {
    if (rec[m] >= 90) { eta[m] = null; continue; }
    let t = null;
    for (let h = 1; h <= 120; h++) { const r = recOf(fatigueAt(S, now + h * 3600e3))[m]; if (r >= 90) { t = new Date(now + h * 3600e3); break; } }
    eta[m] = t;
  }
  for (const s of S.sessions) {
    if (!s.end) continue;
    for (const ex of s.exercises) { if (!doneWork(ex).length) continue;
      for (const m of findExercise(S, ex.exId).primary) { const h = (now - new Date(s.end)) / 3600e3; if (h >= 0 && (last[m] == null || h < last[m])) last[m] = h; } }
  }
  return { rec, eta, last };
}

// ---------- Tableau de bord de l'accueil : progression mesurée d'une séance à la même séance (S1 avec S1) ----------
const perfOf = ex => {
  const w = doneWork(ex).filter(s => +s.reps > 0); if (!w.length) return null;
  let best = 0, reps = 0, top = w[0];
  for (const s of w) { const v = e1rm(+s.kg || 0, +s.reps); if (v > best) { best = v; top = s; } reps += +s.reps; }
  return { best, reps, top };
};
// Courbe de progression d'une séance (S1 avec S1) : tonnage par séance et meilleure série de chaque exercice
export function seanceSeries(S, pid) {
  // seuls les exercices du programme actuel de la séance comptent : si le programme change, l'ancien contenu disparaît de la courbe
  const P = S.programs.find(p => p.id === pid), keep = new Set((P?.exercises || []).map(e => e.exId));
  const from = P?.ignoreBefore ? new Date(P.ignoreBefore) : null;
  const ss = finishedSessions(S).filter(s => s.programId === pid && (!from || new Date(s.start) >= from)).reverse()
    .map(s => ({ ...s, exercises: s.exercises.filter(e => keep.has(e.exId)) })).filter(s => s.exercises.some(e => perfOf(e)));
  const ton = ss.map(s => ({ x: s.start, y: Math.round(sessionStats(S, s).tonnage) })).filter(p => p.y > 0);
  const ex = {};
  for (const s of ss) for (const e of s.exercises) { const p = perfOf(e); if (p) (ex[e.exId] ||= []).push({ x: s.start, kg: +p.top.kg || 0, reps: +p.top.reps, e1: p.best }); }
  return { n: ss.length, ton, ex };
}
