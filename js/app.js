import { load, persist, resetAll, uid, allExercises, findExercise, MUSCLES, MAX_PROGRAMS, applyRepRanges } from './store.js';
import { EQUIPMENT, slug } from './exercises.js';
import { bodyHTML, paintBodies, muscleAt } from './body.js';
import { HABITS, habitList, habitState, dayScore } from './daily.js';
import { muscleToday, trainingStreak, seanceSeries } from './logic.js';
import { MEASURES, GENERAL_RULES, analyse, bfCategory, whtrCategory, isFull, monthlyDue } from './measures.js';
import { POSES, PHOTO_RULES, addPhoto, delPhoto, listPhotos, toJpeg, fileToJpeg, startCam, stopCam } from './photos.js';
import { computeTrophies, trophyLevels, weekStreak, TIERS } from './trophies.js';
import { lineChart, radarChart } from './charts.js';
import {
  SLOTS, CHECKIN, ciPct, fmtCi, slotOf, fmtKg, fmtDate, fmtTime, fmtDT, fmtDur, fmtRest, checkinScore, doneWork,
  finishedSessions, weekBounds, cycleBounds, readiness, localDay, BIG_MUSCLES, volume, muscleState, statusOf, nextProgram, recoveryWarnings,
  lastPerf, recommend, nextLoad, rpeOf, SUB_REASONS, isUni, equipOf, warmupRec, sessionStats, recapText, e1rm, CARDIO, cardioText, defaultTarget, machineSetup, setupText, SETUP_LABEL, CABLE_ACC,
} from './logic.js';

let S = load();
const save = () => persist(S);
const main = document.getElementById('main');
const modal = document.getElementById('modal');
const ui = {
  checkin: {}, backfill: null, calMonth: 0, calDay: null, bodyRange: 'cycle', selMuscle: null, libQ: '', libMuscle: '', libEquip: '',
  pickQ: '', pickMuscle: '', onPick: null, recapRange: '30',
};

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// décimales à la française dans les champs (22,5) ; num() relit la virgule comme le point
const dec = v => v === '' || v == null ? '' : String(v).replace('.', ',');
const num = v => { if (v === '' || v == null) return ''; const n = parseFloat(String(v).replace(',', '.')); return isNaN(n) ? '' : n; };
const muscleNames = ids => ids.map(m => MUSCLES[m] || m).join(', ');
const go = h => { location.hash = h; };
const isStandalone = () => window.navigator.standalone || matchMedia('(display-mode: standalone)').matches;

// ------------------------------------------------------------------ Routage
const routes = {
  '': viewHome, checkin: viewCheckin, session: viewSession, programs: viewPrograms, program: viewProgram,
  body: viewBody, history: viewHistory, library: viewLibrary, exercise: viewExercise, 'exercise-edit': viewExerciseEdit,
  recap: viewRecap, settings: viewSettings, more: viewMore, summary: viewSummary, weight: viewWeight, habits: viewHabits, measures: viewMeasures, trophies: viewTrophies, photos: viewPhotos, 'photo-cam': viewPhotoCam,
};

function render() {
  const [, r = '', arg] = location.hash.split('/');
  const view = routes[r] || viewHome;
  main.innerHTML = view(arg ? decodeURIComponent(arg) : undefined);
  const key = r + '/' + (arg || '');
  main.classList.toggle('anim', key !== render.last); render.last = key;
  document.querySelectorAll('nav.tabs a').forEach(a => a.classList.toggle('on', a.dataset.tab === tabOf(r)));
  const pill = document.getElementById('active-pill');
  pill.hidden = !S.active || r === 'session';
  if (S.active) pill.textContent = `● Séance en cours — ${S.active.programName.split(' — ')[0]}`;
  const top = main.querySelector('header.top');
  if (top) top.dataset.pl = 'PL. ' + String(Object.keys(routes).indexOf(r in routes ? r : '') + 1).padStart(2, '0');
  if (r === 'library') renderLibList();
  paintBodies(main);
  if (r !== 'photo-cam') stopCam();
  if (r === 'photos') fillPhotos();
  if (r === 'photo-cam') initCam(arg || 'face');
  updateTimer();
}
function tabOf(r) {
  if (['', 'checkin', 'session', 'habits'].includes(r)) return 'home';
  if (['programs', 'program'].includes(r)) return 'programs';
  if (r === 'body') return 'body';
  if (['trophies', 'photos', 'photo-cam', 'measures', 'weight'].includes(r)) return 'more';
  if (r === 'history' || r === 'summary') return 'history';
  return 'more';
}
window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

// ------------------------------------------------------------------ Tâches du quotidien
function viewHabits() {
  const cfg = S.settings.habits || {};
  return `<header class="top"><a href="#/" class="back">‹</a><h1>Ta journée</h1></header>
  <p class="muted small">Choisis les objectifs qui comptent pour toi. Ils sont réglés d'après les recommandations scientifiques ; touche une icône pour voir pourquoi.</p>
  <div class="card">
    ${HABITS.map(h => { const on = cfg[h.id]?.on ?? true, goal = cfg[h.id]?.goal ?? h.def;
      return `<div class="hbs"><button class="hb-ic" data-a="hbInfo" data-id="${h.id}">${h.icon}</button><div class="hbs-t"><b>${h.name}</b>${h.def != null ? `<label class="hbs-g">Objectif <input inputmode="decimal" data-f="hb.${h.id}" value="${fmtKg(goal)}"> ${h.unit}</label>` : `<small>${h.kind === 'auto' ? 'Coché automatiquement' : ''}</small>`}</div>
      <label class="sw"><input type="checkbox" data-f="hbon.${h.id}" ${on ? 'checked' : ''}><i></i></label></div>`; }).join('')}
  </div>
  <div class="card"><b>Tes objectifs perso</b>
    ${(S.settings.customHabits || []).map(h => `<div class="hbs"><span class="hb-ic">${esc(h.icon)}</span><div class="hbs-t"><b>${esc(h.name)}</b></div><button class="btn sm ghost danger" data-a="hbDel" data-id="${h.id}">Retirer</button></div>`).join('') || '<p class="muted small">Par exemple : étirements 10 min, lecture, pas d\'écran avant de dormir.</p>'}
    <div class="row"><input id="hbnew" placeholder="Nouvel objectif" style="flex:1"><button class="btn sm" data-a="hbNew">Ajouter</button></div>
  </div>
  <div class="card"><label>Ton prénom (pour l'accueil)<input data-f="st.name" value="${esc(S.settings.name || '')}" placeholder="Prénom"></label></div>`;
}

// ------------------------------------------------------------------ Récupération
function recovBars(rd) {
  const ms = rd.nextMuscles.slice().sort((a, b) => rd.rec[a] - rd.rec[b]);
  if (!ms.length) return '';
  return `<div class="recov">${ms.map(m => { const v = rd.rec[m], c = v >= 80 ? 'ok' : v >= (BIG_MUSCLES.includes(m) ? 60 : 50) ? 'mid' : 'low';
    return `<div class="rv ${c}"><span>${MUSCLES[m]}</span><i><b style="width:${v}%"></b></i><em>${v} %</em></div>`; }).join('')}</div>`;
}
// État des muscles aujourd'hui (accueil)
function musclesTodayCard() {
  const T = muscleToday(S), tg = S.settings.targets || {};
  const ms = Object.keys(MUSCLES).filter(m => (tg[m]?.[0] ?? 0) > 0 || T.rec[m] < 100 || T.last[m] != null && T.last[m] < 120);
  if (!ms.length) return '';
  const tired = ms.filter(m => T.rec[m] < 70).sort((a, b) => T.rec[a] - T.rec[b]);
  const mid = ms.filter(m => T.rec[m] >= 70 && T.rec[m] < 90).sort((a, b) => T.rec[a] - T.rec[b]);
  const ready = ms.filter(m => T.rec[m] >= 90);
  const overall = Math.round(ms.reduce((a, m) => a + T.rec[m], 0) / ms.length);
  const ago = h => h == null ? '' : h < 20 ? 'travaillé aujourd\'hui' : h < 44 ? 'travaillé hier' : `travaillé il y a ${Math.round(h / 24)} j`;
  const row = (m, cls) => `<div class="mt-r ${cls}"><span class="mt-n">${MUSCLES[m]}</span><span class="mt-v"><b>${T.rec[m]} %</b><small>${T.eta[m] ? 'prêt ' + etaText(T.eta[m]) : ago(T.last[m])}</small></span></div>`;
  const msg = !tired.length && !mid.length ? 'Tout ton corps est reposé : tu peux t\'entraîner à fond.' : tired.length ? `${tired.length} muscle${tired.length > 1 ? 's' : ''} encore fatigué${tired.length > 1 ? 's' : ''} : évite de ${tired.length > 1 ? 'les' : 'le'} charger lourd aujourd'hui.` : 'Quelques muscles finissent de récupérer, le reste est prêt.';
  const st = {}; ms.forEach(m => { const f = 1 - T.rec[m] / 100; if (f > 0.1) st[m] = { ratio: f, over: false }; });
  return `<section class="mtc">
    <div class="sec-h"><h3>Tes muscles aujourd'hui</h3><span class="mt-all">${overall} %</span></div>
    <p class="mt-msg">${msg}</p>
    ${bodyHTML(st, null, 'mini fatigue')}
    <p class="mt-leg"><i class="l0"></i>reposé <i class="l1"></i>en récupération <i class="l2"></i>fatigué</p>
    ${tired.length ? `<p class="mt-g bad">Fatigués</p>${tired.map(m => row(m, 'bad')).join('')}` : ''}
    ${mid.length ? `<p class="mt-g mid">Presque prêts</p>${mid.map(m => row(m, 'mid')).join('')}` : ''}
    ${ready.length ? `<p class="mt-g ok">Prêts</p><p class="mt-ready">${ready.map(m => MUSCLES[m]).join(' · ')}</p>` : ''}
    <p class="mt-note">Estimation d'après tes séances des 5 derniers jours (séries, RPE) : environ 72 h pour les gros muscles, 48 h pour les moyens, 36 h pour les petits.</p>
  </section>`;
}
function etaText(d) {
  if (!d) return 'dès que tu te sens frais';
  const now = new Date(), t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - t0) / 864e5);
  const part = d.getHours() < 12 ? 'matin' : d.getHours() < 18 ? 'après-midi' : 'soir';
  return days <= 0 ? `ce ${part} (vers ${fmtTime(d)})` : days === 1 ? `demain ${part}` : `${d.toLocaleDateString('fr-FR', { weekday: 'long' })} ${part}`;
}
function chosenRestCard(rd) {
  const before = rd.streak;
  return `<div class="card restcard chosen">
    <div class="rc-ico">🛌</div>
    <div class="kicker">Aujourd'hui, choisi par toi</div>
    <h2 class="display sm">Jour de repos</h2>
    <p class="rc-sub">${before >= 4 ? `Bien vu : ${before} jours d'affilée avant aujourd'hui, ton corps en avait besoin.` : 'Récupérer fait partie du programme.'} Le muscle se construit pendant la récupération.</p>
    <div class="rc-next"><span>Prochaine séance</span><b>${esc(rd.next.name)}</b><small>Demain. La rotation ne bouge pas.</small></div>
    ${recovBars(rd)}
    <div class="rc-tips"><b>Pour récupérer au mieux</b>
      <div>🚶 20 à 40 min de cardio léger si tu veux (marche, vélo tranquille).</div>
      <div>😴 Vise tes 7 h de sommeil.</div>
      <div>🍗 Protéines comme un jour d'entraînement (environ 1,6 à 2,2 g par kg).</div>
    </div>
    <button class="btn ghost sm rc-force" data-a="restToday" data-off="1">Annuler le repos, je m'entraîne</button>
  </div>`;
}
function restCard(rd) {
  return `<div class="card restcard">
    <div class="rc-ico">🛌</div>
    <div class="kicker">Aujourd'hui</div>
    <h2 class="display sm">Jour de repos</h2>
    <p class="rc-sub">Le muscle se construit pendant la récupération, pas pendant la séance.</p>
    <div class="rc-why">${rd.reasons.map(r => `<div>• ${esc(r)}</div>`).join('')}</div>
    <div class="rc-next"><span>Prochaine séance</span><b>${esc(rd.next.name)}</b><small>Possible ${etaText(rd.eta)}. La rotation ne bouge pas.</small></div>
    ${recovBars(rd)}
    <div class="rc-tips"><b>Pour récupérer au mieux</b>
      <div>🚶 20 à 40 min de cardio léger (marche inclinée, vélo tranquille) : ça aide la recomposition sans gêner la récupération.</div>
      <div>😴 Vise tes 7 h de sommeil : c'est là que la récupération se fait.</div>
      <div>🍗 Protéines comme un jour d'entraînement (environ 1,6 à 2,2 g par kg).</div>
    </div>
    <button class="btn sm rc-ok" data-a="restToday">✓ OK, je me repose aujourd'hui</button>
    <button class="btn ghost sm rc-force" data-a="restForce" data-id="${rd.next.id}">M'entraîner quand même</button>
  </div>`;
}

// ------------------------------------------------------------------ Accueil
function homeCtx(day) {
  const ss = finishedSessions(S).filter(x => localDay(x.start) === day);
  const w = (S.measures || []).find(m => m.weight && localDay(m.date) === day);
  const cmin = ss.flatMap(x => x.cardio || []).reduce((a, c) => a + (+c.min || 0), 0);
  return { trained: ss.length > 0, trainedName: ss[0]?.programName.split(' ')[0] + ' faite', rest: !!S.restDays?.[day], weight: w ? +w.weight : null, cardioMin: cmin, nextName: nextProgram(S)?.name.split(' ')[0] };
}
function ringSVG(p, size = 132, stroke = 11, cls = '') {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return `<svg class="ring ${cls}" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="rg-bg" stroke-width="${stroke}"/><circle cx="${size / 2}" cy="${size / 2}" r="${r}" class="rg-fg" stroke-width="${stroke}" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.min(1, p))}" transform="rotate(-90 ${size / 2} ${size / 2})"/></svg>`;
}
const fmtN = (v, dec) => dec ? fmtKg(Math.round(v * 100) / 100) : Math.round(v).toLocaleString('fr-FR');
function habitRow(h, day, ctx) {
  const st = habitState(S, h, day, ctx), done = st.p >= 1;
  const stepTxt = x => x >= 1000 ? fmtKg(x / 1000) + 'k' : fmtN(x, h.dec);
  if (h.kind === 'count') { // − à gauche, + à droite, l'information au centre
    const x = h.step[0];
    return `<div class="hb cnt ${done ? 'done' : ''}">
      <button class="hb-pm" data-a="hbAdd" data-id="${h.id}" data-v="${-x}" ${st.v > 0 ? '' : 'disabled'} aria-label="Retirer ${stepTxt(x)}">−<small>${stepTxt(x)}</small></button>
      <div class="hb-c" data-a="hbEdit" data-id="${h.id}"><b>${h.icon} ${esc(h.name)}</b><span>${fmtN(st.v, h.dec)} <small>/ ${st.g >= 1000 ? fmtKg(st.g / 1000) + 'k' : fmtN(st.g, h.dec)}${h.unit === 'pas' ? ' pas' : ' ' + h.unit}</small></span><div class="hb-bar"><i style="width:${st.p * 100}%"></i></div></div>
      <button class="hb-pm plus" data-a="hbAdd" data-id="${h.id}" data-v="${x}" aria-label="Ajouter ${stepTxt(x)}">+<small>${stepTxt(x)}</small></button></div>`;
  }
  let act = '';
  if (h.kind === 'check') act = `<button class="hb-chk ${done ? 'on' : ''}" data-a="hbCheck" data-id="${h.id}" aria-label="${esc(h.name)}">${done ? '✓' : ''}</button>`;
  else if (h.id === 'weigh' && !done) act = `<button class="hb-go" data-a="hbWeigh">Peser</button>`;
  else if (h.id === 'workout' && !done && !S.active) { const n = nextProgram(S); act = n ? `<a class="hb-go" href="#/checkin/${n.id}">Go</a>` : ''; }
  else if (done) act = '<span class="hb-ok">✓</span>';
  return `<div class="hb cnt ${done ? 'done' : ''}"><button class="hb-ic" data-a="hbInfo" data-id="${h.id}" aria-label="Pourquoi">${h.icon}</button>
    <div class="hb-c" ${h.kind === 'check' ? `data-a="hbCheck" data-id="${h.id}"` : ''}><b>${esc(h.name)}</b><span>${esc(st.txt)}</span></div><div class="hb-r">${act}</div></div>`;
}
const WK_PAST = 26, WK_FUT = 4;
// Bande de jours de l'accueil : un seul ruban qui défile librement (pas de pages)
function weekRings() {
  const today = localDay(new Date()), [ws0] = weekBounds(S, -WK_PAST), n = (WK_PAST + WK_FUT + 1) * 7;
  const days = [...Array(n)].map((_, i) => { const d = new Date(ws0); d.setDate(d.getDate() + i); const k = localDay(d), fut = k > today;
    const c = fut ? {} : homeCtx(k), sc = fut ? { p: 0 } : dayScore(S, k, c), lv = fut || !sc.p ? 0 : sc.p >= 1 ? 3 : sc.p >= .5 ? 2 : 1;
    return `<div class="wk-d p${lv} ${k === today ? 'today' : ''} ${fut ? 'fut' : ''} ${d.getDate() === 1 ? 'm1' : ''}" data-m="${d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}"><span>${d.toLocaleDateString('fr-FR', { weekday: 'narrow' })}</span><b>${d.getDate()}</b><i class="${c.trained ? 't' : c.rest ? 'r' : ''}"></i></div>`; }).join('');
  queueMicrotask(initWeek);
  return `<div class="wkbox"><div class="wk-h"><span><em id="wklbl"></em><button class="wk-now" data-a="wkNav" hidden>Revenir à aujourd'hui</button></span></div>
  <div class="wkscroll" id="wkscroll"><div class="wkrow">${days}</div></div></div>`;
}
function initWeek() {
  const sc = document.getElementById('wkscroll'); if (!sc || sc.dataset.init) return; sc.dataset.init = 1;
  const dw = sc.clientWidth / 7, home = WK_PAST * 7 * dw;
  sc.scrollLeft = ui.wkScroll ?? home;
  const upd = () => {
    ui.wkScroll = sc.scrollLeft;
    const mid = sc.querySelector('.wkrow').children[Math.min(Math.floor((sc.scrollLeft + sc.clientWidth / 2) / dw), (WK_PAST + WK_FUT + 1) * 7 - 1)];
    const m = mid?.dataset.m || ''; document.getElementById('wklbl').textContent = m.charAt(0).toUpperCase() + m.slice(1);
    document.querySelector('.wk-now').hidden = Math.abs(sc.scrollLeft - home) < dw * 3;
  };
  upd(); sc.addEventListener('scroll', upd, { passive: true });
}
function shiftWeek() {
  const sc = document.getElementById('wkscroll'); if (!sc) return;
  sc.scrollTo({ left: WK_PAST * 7 * sc.clientWidth / 7, behavior: 'smooth' });
}
// Haut de l'accueil : courbe de progression, toujours d'une séance à la même séance (S1 avec S1)
function spark(v) {
  if (v.length < 2) return '<svg class="spk" viewBox="0 0 64 22"></svg>';
  const a = Math.min(...v), b = Math.max(...v), r = b - a || 1;
  const pts = v.map((y, i) => `${(i / (v.length - 1) * 60 + 2).toFixed(1)},${(19 - (y - a) / r * 16).toFixed(1)}`).join(' ');
  const up = v[v.length - 1] >= v[0];
  return `<svg class="spk" viewBox="0 0 64 22"><polyline points="${pts}" fill="none" stroke="${up ? '#c9a961' : '#c21217'}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
}
function boardHTML() {
  const sn = p => esc(p.name.split(' — ')[0]);
  const withData = S.programs;
  const nx = nextProgram(S);
  const chips = `<div class="pg-chips">${withData.map(p => `<button class="${p.id === ui.hp && ui.hpOpen ? 'on' : ''}" data-a="hpSel" data-pid="${p.id}">${sn(p)}${p.id === nx?.id ? '<i>du jour</i>' : ''}</button>`).join('')}</div>`;
  if (!ui.hpOpen || !withData.some(p => p.id === ui.hp)) return `<section class="board pg">${chips}</section>`;
  const P = prog(ui.hp), D = seanceSeries(S, ui.hp);
  const ids = [...new Set(P.exercises.map(e => e.exId))]; // le programme réel, dans son ordre, même les exercices pas encore faits
  if (ui.hx && !D.ex[ui.hx]) ui.hx = null;
  const X = ui.hx && D.ex[ui.hx];
  const chart = !D.n ? `<p class="bd-sub">Pas encore de ${sn(P)} enregistrée avec ce programme : la courbe démarrera après ta prochaine ${sn(P)}.</p>` : X ? lineChart(X.map(p => ({ x: p.x, y: p.kg })), { unit: 'kg', height: 150 }) : lineChart(D.ton, { unit: 'kg', height: 150 });
  return `<section class="board pg">
    ${chips}
    <div class="pg-card">
      <p class="pg-k">${X ? `${esc(findExercise(S, ui.hx).name)}<span>charge de ta meilleure série, en ${sn(P)}</span>` : `${esc(P.name)}<span>${D.n ? `tonnage des exercices du programme actuel, ${D.n} fois` : "programme actuel"}</span>`}</p>
      ${chart}
      ${X ? `<button class="pg-back" data-a="hxSel" data-ex="">Revenir au tonnage de la séance</button>` : ''}
    </div>
    <div class="pg-list">${ids.map(id => { const h = D.ex[id];
      if (!h) return `<div class="pg-row none"><span class="pg-n">${esc(findExercise(S, id).name)}</span><svg class="spk" viewBox="0 0 64 22"></svg><span class="pg-v"><em>pas encore fait</em></span></div>`;
      const f = h[0], l = h[h.length - 1], dk = l.kg - f.kg;
      return `<button class="pg-row ${id === ui.hx ? 'on' : ''}" data-a="hxSel" data-ex="${id}"><span class="pg-n">${esc(findExercise(S, id).name)}</span>${spark(h.map(p => p.e1))}<span class="pg-v"><b>${fmtKg(l.kg)} × ${l.reps}</b><em class="${h.length < 2 ? '' : dk > 0 || (dk === 0 && l.reps > f.reps) ? 'up' : dk < 0 || l.reps < f.reps ? 'dn' : ''}">${h.length < 2 ? '1re fois' : dk ? (dk > 0 ? '+' : '−') + fmtKg(Math.abs(dk)) + ' kg' : (l.reps - f.reps > 0 ? '+' : l.reps < f.reps ? '−' : '±') + Math.abs(l.reps - f.reps) + ' rep'}</em></span></button>`; }).join('')}
      <a class="btn big pg-go" href="#/checkin/${P.id}">Commencer ${sn(P)}</a>
      <p class="pg-note">Exercices de ton programme actuel de ${sn(P)}, dans l'ordre. Écarts depuis la première fois. Touche un exercice pour voir sa courbe.</p></div>
  </section>`;
}
function viewHome() {
  const next = nextProgram(S);
  const rd = !S.active && next && S.settings.restRule !== false ? readiness(S) : null;
  const tmw = rd?.today ? readiness(S, (() => { const d = new Date(); d.setDate(d.getDate() + 1); d.setHours(8, 0, 0, 0); return d; })()) : null;
  if (rd?.rest) { S.restLog ||= {}; const k = localDay(new Date()); if (!S.restLog[k]) { S.restLog[k] = rd.reasons; save(); } }
  const [ws, we] = weekBounds(S, 0);
  const cb = cycleBounds(S, 0);
  const st = muscleState(S, volume(S, ...(cb || [ws, we])).vol);
  const behind = Object.entries(st).filter(([, x]) => x.target > 0 && x.ratio < 1).sort((a, b) => a[1].ratio - b[1].ratio).slice(0, 4);
  const overs = Object.entries(st).filter(([, x]) => x.over);
  const last = finishedSessions(S)[0];
  const ios = /iPhone|iPad/.test(navigator.userAgent);
  const now = new Date(), day = localDay(now), ctx = homeCtx(day);
  const sc = dayScore(S, day, ctx), list = habitList(S);
  const h = now.getHours(), hello = h < 5 ? 'Bonne nuit' : h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir';
  const name = (S.settings.name || '').trim();
  const nSets = p => p.exercises.filter(e => !e.optional).reduce((a, e) => a + e.sets.length, 0);
  const left = list.filter(x => habitState(S, x, day, ctx).p < 1).length;
  return `
  <header class="tdy-head">
    <div><p class="tdy-date">${now.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
    </div>
    <button class="tdy-day ${ui.dayOpen ? 'on' : ''}" data-a="dayTog">📝 Ma journée <b>${sc.done}/${sc.total}</b></button>
    <a class="tdy-gear" href="#/settings" aria-label="Réglages"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg></a>
  </header>

  ${ui.dayOpen ? `<section class="habits daypanel"><div class="sec-h"><h3>Ta journée</h3><a href="#/habits">Modifier</a></div>${list.map(x => habitRow(x, day, ctx)).join('')}<button class="btn ghost sm" data-a="dayTog">Fermer</button></section>` : ''}
  ${weekRings()}
  ${boardHTML()}
  ${musclesTodayCard()}

  ${ios && !isStandalone() ? `<div class="card info">📲 Pour installer l'app : bouton <b>Partager</b> de Safari, puis <b>Sur l'écran d'accueil</b>.</div>` : ''}
  ${S.active ? `<a class="sess live" href="#/session"><div><p class="sess-k">Séance en cours</p><h2>${esc(S.active.programName)}</h2><p class="muted small">Commencée à ${fmtTime(S.active.start)}</p></div><span class="sess-go">Reprendre</span></a>` : ''}
  ${rd?.rest ? restCard(rd) : rd?.chosen ? chosenRestCard(rd) : ''}
  ${!S.active && next && !rd?.rest && !rd?.chosen ? `<section class="sess">
      <div class="sess-top"><p class="sess-k">${rd?.today ? 'Prochaine séance' : 'Séance du jour'}</p><span class="sess-meta">${next.exercises.length} exercices · ${nSets(next)} séries</span></div>
      <h2 class="sess-name"><span>${esc(next.name.split(' — ')[0])}</span>${esc(next.name.split(' — ')[1] || '')}</h2>
      ${rd?.today ? `<p class="okline">✓ Séance du jour faite. ${tmw?.rest ? `Demain : repos imposé (${esc(tmw.reasons[0])})` : `Demain : ${esc(next.name.split(' ')[0])}${tmw?.cautions.length ? ', avec prudence' : ''}.`}</p>` : ''}
      ${rd && !rd.today ? recovBars(rd) : ''}
      ${rd?.cautions.length && !rd.today ? `<p class="sess-warn">${rd.cautions.map(esc).join('<br>')}</p>` : ''}
      ${!rd?.today ? `<a class="btn big glow" href="#/checkin/${next.id}">Commencer la séance</a>
      <div class="sess-alt"><button data-a="restToday">Prendre un jour de repos</button><details><summary>Autre séance</summary>${S.programs.map(p => `<a class="li" href="#/checkin/${p.id}">${esc(p.name)}</a>`).join('')}</details></div>` : ''}
    </section>` : ''}


  <section class="card cyc">
    <div class="sec-h"><h3>${cb ? 'Volume du cycle' : 'Volume de la semaine'}</h3><a href="#/body">Détail</a></div>
    ${bodyHTML(st, null, 'mini')}
    ${overs.length ? `<p class="sess-warn">Volume trop élevé : ${overs.map(([m, x]) => `${MUSCLES[m]} (${fmtKg(x.v)}/${x.max})`).join(', ')}</p>` : ''}
    ${behind.length ? `<p class="cyc-sub">À compléter dans ce cycle</p>${behind.map(([m, x]) => gauge(m, x)).join('')}` : '<p class="cyc-sub">Toutes les cibles du cycle sont atteintes.</p>'}
  </section>
  ${monthlyDue(S) ? `<a class="card li-card hl" href="#/measures">📏 <b>Mensurations du mois</b><div class="muted small">10 tours à mesurer, ton taux de masse grasse estimé, puis tes 3 photos (face, profil, dos).</div></a>` : ''}
  ${last ? `<a class="card li-card lastc" href="#/history/${last.id}"><p class="sess-k">Dernière séance</p>
    <b>${esc(last.programName)}</b><div class="muted small">${fmtDT(last.start)} · ${fmtDur(sessionStats(S, last).dur)} · ${sessionStats(S, last).sets} séries</div></a>` : ''}
  `;
}
const QUOTES = [
  'Le marbre ne se sculpte pas en un jour. Une série après l\'autre.',
  'La régularité bat l\'intensité. Viens, fais ta séance, repars.',
  'Personne ne verra la série de trop. Tout le monde verra le résultat.',
  'Aujourd\'hui compte. Demain se construit maintenant.',
  'Une répétition de plus que la dernière fois. C\'est tout.',
  'Le corps suit ce que l\'esprit répète.',
  'Pas de motivation ? Pas grave. La discipline, elle, est là.',
];
function greet(d) {
  const h = d.getHours();
  return h < 11 ? 'Debout,<br>champion.' : h < 15 ? 'Pause midi,<br>place au fer.' : h < 18 ? 'L\'après-midi<br>t\'appartient.' : 'Termine la journée<br>en force.';
}

function gauge(m, x) {
  const scale = Math.max(x.max, x.v, 1) * 1.08;
  const [cls, label] = statusOf(x);
  return `<div class="gauge ${cls}" data-a="muscle" data-m="${m}">
    <div class="row sb"><span>${MUSCLES[m]}</span><span class="small">${fmtKg(x.v)} / ${x.target || '–'} <span class="tag ${cls}">${label}</span></span></div>
    <div class="bar">${x.target ? `<div class="zone" style="left:${x.target / scale * 100}%;width:${(x.max - x.target) / scale * 100}%"></div>` : ''}
      <div class="fill" style="width:${Math.min(100, x.v / scale * 100)}%"></div>
      ${x.target ? `<div class="mark" style="left:${x.target / scale * 100}%"></div>` : ''}</div>
  </div>`;
}

// ------------------------------------------------------------------ Check-in
// réponses rapides du check-in : 0 / 25 / 50 / 75 / 100 %
const CI_EMO = ['😫', '😕', '😐', '🙂', '🔥'];
const CI_QUICK = {
  energie: ['À plat', 'Fatigué', 'Moyen', 'En forme', 'À fond'],
  sommeil: ['Très mal', 'Mal', 'Moyen', 'Bien', 'Excellent'],
  stress: ['Très stressé', 'Stressé', 'Moyen', 'Calme', 'Détendu'],
  courbatures: ['Très courbaturé', 'Courbaturé', 'Un peu', 'Presque rien', 'Aucune'],
  motivation: ['Aucune', 'Faut y aller', 'Moyenne', 'Motivé', 'Énorme'],
};
function viewCheckin(pid) {
  const p = S.programs.find(x => x.id === pid);
  if (!p) return '<p>Programme introuvable.</p>';
  if (S.active) return `<div class="card">Une séance est déjà en cours. <a href="#/session">La reprendre</a></div>`;
  const c = ui.checkin;
  const bf = ui.backfill;
  return `
  <header class="top"><a href="#/" class="back">‹</a><h1>${bf ? 'Séance oubliée' : 'Avant la séance'}</h1></header>
  ${bf ? `<div class="card hl"><b>${esc(p.name)}</b><div class="muted small">Séance du ${new Date(bf.date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
    <div class="row"><label class="grow">Début<input type="time" data-f="bf.start" value="${bf.start}"></label><label class="grow">Fin<input type="time" data-f="bf.end" value="${bf.end}"></label></div>
    <button class="btn sm ghost" data-a="bfCancel">Annuler la saisie passée</button></div>`
    : `<div class="card"><b>${esc(p.name)}</b><div class="muted">Nous sommes le ${fmtDT(new Date())} · créneau ${SLOTS[slotOf(new Date())]}</div></div>`}
  <div class="card">
    <p class="muted">Comment te sens-tu ? Choisis une réponse rapide, ou règle la jauge au pourcentage près en la touchant ou en glissant le doigt.</p>
    ${CHECKIN.map(([k, n, lo, hi]) => `<div class="cig">
      <div class="row sb"><span>${n}</span><b class="cv" id="cv-${k}">${c[k] != null ? ciPct(c[k]) + ' %' : 'à remplir'}</b></div>
      <div class="cbar ${c[k] != null ? 'set' : ''}" data-ck="${k}"><div class="cfill" style="width:${c[k] != null ? ciPct(c[k]) : 0}%"></div><i style="left:25%"></i><i style="left:33.33%"></i><i style="left:50%"></i><i style="left:66.67%"></i><i style="left:75%"></i></div>
      <div class="row sb ends"><span>${lo}</span><span>${hi}</span></div>
      <div class="cichips">${CI_QUICK[k].map((t, i) => `<button class="cichip ${c[k] != null && Math.abs(ciPct(c[k]) - i * 25) < 1 ? 'on' : ''}" data-a="ciQuick" data-k="${k}" data-p="${i * 25}"><span>${CI_EMO[i]}</span>${t}</button>`).join('')}</div>
    </div>`).join('')}
    <textarea data-f="ci.note" placeholder="Note (repas, douleur, contexte…)">${esc(c.note || '')}</textarea>
  </div>
  <button class="btn big" data-a="startSession" data-id="${p.id}">${bf ? 'Saisir la séance' : 'Démarrer la séance'}</button>`;
}

// ------------------------------------------------------------------ Séance
function makeSet(type, target) {
  return { type, kind: target.kind || undefined, target: { ...target }, kg: '', reps: '', rpe: '', rest: target.rest, note: '', done: false, doneAt: null, restTaken: null };
}
// Les changements faits pendant la séance (séries ajoutées/retirées, repos, exercices, supersets, séries spéciales)
// sont reportés dans le programme : la prochaine fois, la séance reprend telle quelle.
function syncProgram(A) {
  const p = S.programs.find(x => x.id === A.programId);
  if (!p) return false;
  const before = JSON.stringify(p.exercises);
  const old = p.exercises;
  const subbed = new Set(A.exercises.filter(e => e.remplace).map(e => e.remplace)), kept = new Set();
  p.exercises = A.exercises.map(ex => {
    // exercice remplacé (en tout ou en partie) : le programme garde l'original tel qu'il était
    const orig = ex.remplace || (subbed.has(ex.exId) ? ex.exId : null);
    if (orig) {
      if (kept.has(orig)) return null; kept.add(orig);
      const o = old.find(x => x.exId === orig); if (o) return o;
      ex = { ...ex, exId: orig };
    }
    const works = ex.sets.filter(x => x.type !== 'warmup');
    if (!works.length) return null;
    const pe = old.find(o => o.exId === ex.exId) || { note: ex.pnote || '' };
    return {
      ...pe, exId: ex.exId, optional: !!ex.optional, superset: !!ex.superset, ...(ex.uni != null ? { uni: ex.uni } : {}), ...(ex.equip ? { equip: ex.equip } : {}), ...(ex.setup ? { setup: ex.setup } : {}),
      sets: works.map(x => {
        const t = { ...x.target, rest: x.rest === '' || x.rest == null ? x.target.rest : +x.rest };
        if (x.kind && x.kind !== 'normal') t.kind = x.kind; else delete t.kind;
        return t;
      }),
    };
  }).filter(Boolean);
  return JSON.stringify(p.exercises) !== before;
}
// Réglages de l'exercice (matériel, unilatéral) : ceux du programme s'ils y sont, sinon ceux de la dernière fois
// où tu as fait cet exercice, quel que soit le programme
function lastSetup(pe) {
  const prev = finishedSessions(S).flatMap(s => s.exercises).find(e => e.exId === pe.exId && (e.equip || e.uni != null)) || {};
  const equip = pe.equip || prev.equip, uni = pe.uni ?? prev.uni;
  // réglage de la machine : celui du programme, sinon celui de la dernière séance sur cet exercice
  const setup = pe.setup || finishedSessions(S).flatMap(s => s.exercises).find(e => e.exId === pe.exId && e.setup)?.setup;
  return { ...(equip ? { equip } : {}), ...(uni != null ? { uni } : {}), ...(setup ? { setup: { ...setup } } : {}) };
}
function sessionExercise(pe) {
  const sets = [];
  if (S.settings.autoWarmup) sets.push(makeSet('warmup', { repsMin: 8, repsMax: 10, rest: 60, rpe: 5, note: '' }));
  pe.sets.forEach(t => sets.push(makeSet('work', t)));
  return { exId: pe.exId, pnote: pe.note || '', optional: !!pe.optional, superset: !!pe.superset, ...(pe.noVolume ? { noVolume: true } : {}), ...lastSetup(pe), note: '', sets };
}

const subPlace = ex => ex.remplace ? ex.place : undefined;
function recFor(ex, si) {
  const set = ex.sets[si];
  const works = ex.sets.filter(x => x.type !== 'warmup');
  if (set.type === 'warmup') {
    const firstWork = works[0];
    return warmupRec(S, firstWork ? recommend(S, ex.exId, 0, firstWork.target, S.active, 1, equipOf(S, ex), subPlace(ex)) : null);
  }
  const timed = findExercise(S, ex.exId).mode === 'time';
  const rec = recommend(S, ex.exId, works.indexOf(set), set.target, S.active, timed ? 5 : 1, equipOf(S, ex), subPlace(ex));
  if (set.kind === 'drop') {
    const prev = [...ex.sets.slice(0, si)].reverse().find(x => x.done && +x.kg > 0);
    if (prev) return { kg: Math.max(0, Math.round(prev.kg * 0.8 / (S.settings.step || 0.25)) * (S.settings.step || 0.25)), reps: rec.reps, repsTxt: 'max', why: 'Dégressive : −20 % et enchaîne sans repos jusqu\'à l\'échec technique.' };
  }
  if (set.kind === 'rp') return { ...rec, repsTxt: 'max', why: 'Rest-pause : même charge, 15 s de pause, autant de reps que possible.' };
  return rec;
}
const KINDS = { normal: '', drop: 'D', rp: 'RP' };

// Chrono de séance h:mm:ss, mis à jour chaque seconde
const EQ_ICON = { H: '🏋️', P: '🪢', M: '⚙️', B: '➖', S: '🏗️', C: '🤸', K: '🔔', E: '〰️', X: '•' };
const fmtChrono = ms => { const t = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0'); };
const chronoText = A => A.workStart ? fmtChrono(Date.now() - new Date(A.workStart)) : 'Échauff. ' + fmtChrono(Date.now() - new Date(A.start));
setInterval(() => { const el = document.getElementById('elapsed'); if (el && S.active) el.textContent = chronoText(S.active); }, 1000);

function viewSession() {
  const A = S.active;
  if (!A) return `<div class="card">Aucune séance en cours. <a href="#/">Accueil</a></div>`;
  const st = sessionStats(S, A);
  // quand l'exercice en cours change (le précédent est fini), on oublie les dépliages manuels et on va au suivant
  const cur = curExIndex(A);
  if (ui.curSid !== A.id || !ui.exTog) { ui.curSid = A.id; ui.curEx = cur; ui.exTog = new WeakMap(); }
  else if (ui.curEx !== cur) { ui.curEx = cur; ui.exTog = new WeakMap(); if (cur >= 0) setTimeout(() => document.getElementById('ex' + cur)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 350); }
  return `
  <header class="top"><h1>${esc(A.programName.split(' — ')[0])}</h1><span class="muted small">${fmtDT(A.start)} · ${SLOTS[A.slot]}</span></header>
  ${A.backfill ? `<div class="warn">📅 Saisie d'une séance passée : ${fmtDate(A.start)}, ${fmtTime(A.start)}–${fmtTime(A.backfill.end)}. Pas de minuteur.</div>` : ''}
  ${exerciseStrip()}
  ${!A.workStart ? `<div class="warmbar"><div><b>🔥 Échauffement</b><span>Pas encore compté dans ta séance</span></div><button class="btn sm" data-a="workGo">J'ai fini</button></div>` : ''}
  ${A.exercises.map((ex, ei) => exerciseCard(ex, ei) + (ex.superset && ei < A.exercises.length - 1 ? '<div class="sslink">⛓ SUPERSET · enchaîne sans repos</div>' : '')).join('')}
  <button class="btn ghost" data-a="addSessionEx">+ Ajouter un exercice</button>
  <div class="card"><textarea data-f="sess.note" placeholder="Note de séance">${esc(A.note || '')}</textarea></div>
  <button class="btn big" data-a="finishSession">Terminer la séance</button>
  <button class="btn danger ghost" data-a="cancelSession">Abandonner (ne pas enregistrer)</button>
  <div style="height:90px"></div>`;
}

function exerciseCard(ex, ei) {
  const e = findExercise(S, ex.exId);
  const eq = equipOf(S, ex);
  const lp = lastPerf(S, ex.exId, S.active.id, eq, S.active.programId, S.programs.find(p => p.id === S.active.programId)?.ignoreBefore, subPlace(ex));
  const allDone = ex.sets.length && ex.sets.every(s => s.done);
  const total = S.active.exercises.length;
  let wn = 0;
  const uni = isUni(S, ex);
  const open = exIsOpen(ex, ei);
  // une seule série ouverte : celle en cours (les faites et les suivantes sont résumées)
  const curSet = ex.sets.findIndex(x => !x.done);
  ui.setCur ||= new WeakMap(); ui.setTog ||= new WeakMap();
  if (ui.setCur.get(ex) !== curSet) { ui.setCur.set(ex, curSet); ui.setTog.delete(ex); }
  const openSet = ui.setTog.get(ex) ?? curSet;
  const firstHidden = ex.sets.findIndex((x, i) => !x.done && i !== openSet);
  const works = ex.sets.filter(x => x.type !== 'warmup'), wd = works.filter(x => x.done);
  const t0 = works[0]?.target;
  const fold = wd.length ? `✔ ${wd.length}/${works.length} · ${wd.map(x => `${fmtKg(x.kg)}×${x.reps}`).join(', ')}` : `${works.length} série${works.length > 1 ? 's' : ''}${t0 && t0.repsMin != null ? ` · ${t0.repsMin}-${t0.repsMax} ${e.mode === 'time' ? 's' : 'reps'}` : ''}`;
  const isCur = ei === curExIndex(S.active);
  return `<div class="card ex ${allDone ? 'complete' : ''} ${open ? 'open' : 'closed'} ${isCur ? 'cur' : ''}" id="ex${ei}" data-ei="${ei}">
    <div class="exhead" data-a="exToggle" data-ei="${ei}">
    <div class="muted small exn">${isCur ? '● En cours · ' : ''}Exercice ${ei + 1} sur ${total}${allDone ? ', terminé' : ''}</div>
    <div class="row sb"><div class="exttl"><b>${esc(e.name)}</b> ${ex.optional ? '<span class="tag">facultatif</span>' : ''}
      ${ex.remplace ? `<div class="subtag">⇄ Remplace ${esc(findExercise(S, ex.remplace).name)}${ex.raison ? ' · ' + SUB_REASONS[ex.raison] : ''}</div>` : ''}
      <div class="muted small">${open ? muscleNames((ex.remplace ? findExercise(S, ex.remplace) : e).primary) : esc(fold)}</div></div>
      ${open ? `<button class="optbtn" data-a="exMenu" data-ei="${ei}" aria-label="Options">${ex.superset ? '⛓ ' : ''}⋯</button>` : `<span class="exchev">${ex.superset ? '⛓ ' : ''}▾</span>`}</div>
    </div>
    <div class="exbody">
    ${(() => { const cfgOpen = ui.exCfg?.has(ex), st = setupText(S, ex);
      return `<button class="cfgline ${cfgOpen ? 'on' : ''}" data-a="exCfg" data-ei="${ei}"><span>${EQ_ICON[eq] || ''} ${EQUIPMENT[eq]} · ${uni ? 'unilatéral' : 'bilatéral'}${st ? ` · <b>${esc(st)}</b>` : ''}</span><i>${cfgOpen ? 'Fermer' : 'Régler'}</i></button>
      ${cfgOpen ? `<div class="cfgbox">    <button class="unitog ${uni ? 'on' : ''}" data-a="exUni" data-ei="${ei}"><span class="sw"><i></i></span><span><b>${uni ? 'Unilatéral' : 'Bilatéral'}</b><small>${uni ? 'un côté puis l\'autre · charge et reps par côté' : 'les deux côtés en même temps'}</small></span></button>
    <div class="eqrow"><span>Matériel</span>${[...new Set(['H', 'P', 'M', 'B', eq])].map(k => `<button class="eqc ${k === eq ? 'on' : ''}" data-a="exEquip" data-ei="${ei}" data-v="${k}">${EQ_ICON[k] || ''} ${EQUIPMENT[k]}</button>`).join('')}<button class="eqc more" data-a="exEquipMore" data-ei="${ei}">…</button></div>
    ${machineSetup(S, ex) ? `<button class="setupbtn ${setupText(S, ex) ? 'on' : ''}" data-a="exSetup" data-ei="${ei}"><span>${equipOf(S, ex) === 'P' ? '🔧' : '🪑'}</span><span>${setupText(S, ex) ? `<b>Réglage</b> ${esc(setupText(S, ex))}` : (equipOf(S, ex) === 'P' ? 'Noter le réglage de la poulie (hauteur, accessoire)' : 'Noter le réglage de la machine')}</span><i>✎</i></button>` : ''}
</div>` : ''}`; })()}
    ${ex.pnote ? `<div class="pnote">📌 ${esc(ex.pnote)}</div>` : ''}
    ${planBox(ex, e, lp, curSet)}
    <div class="sets">
      ${ex.sets.map((s, si) => {
        const rec = s.done ? null : recFor(ex, si);
        const isW = s.type === 'warmup';
        const label = isW ? 'É' : ++wn;
        const prev = !isW && lp ? lp.sets[wn - 1] : null;
        const tgt = isW ? 'Échauffement' : s.kind === 'drop' ? 'Dégressive' : s.kind === 'rp' ? 'Rest-pause' : `${s.target.repsMin}-${s.target.repsMax} ${e.mode === 'time' ? 's' : 'reps'} · RPE ${fmtKg(s.target.rpe)}`;
        const timed = e.mode === 'time';
        if (si !== openSet) {
          if (!s.done) { // séries à venir : cachées, résumées en une ligne après la série ouverte
            if (si !== firstHidden) return '';
            const left = ex.sets.filter((x, i) => !x.done && i !== openSet).length;
            return `<button class="setnext" data-a="setOpen" data-ei="${ei}" data-si="${si}">＋ ${left} série${left > 1 ? 's' : ''} à suivre <span class="muted">· ${tgt}</span></button>`;
          }
          return `<div class="swp"><i class="swl">🗑 Supprimer</i><i class="swr">Supprimer 🗑</i><button class="setmini" data-a="setOpen" data-ei="${ei}" data-si="${si}" data-swipe="setSwipeDel" data-label="${label}"><span class="sm-n">${label}</span><span>✔ ${s.lr ? 'D ' : ''}${fmtKg(s.kg)} kg × ${s.reps}${timed ? ' s' : ''}${s.lr ? ` · G ${fmtKg(s.Lkg)} × ${s.Lreps}` : ''}${s.rpe !== '' && s.rpe != null ? ` <span class="muted">@${fmtKg(s.rpe)}</span>` : ''}${s.pr ? ' 🏆' : ''}</span><span class="muted">✎</span></button></div>`;
        }
        if (!s.done && s.rpe === '' && prev && rpeOf(prev) != null) s.rpe = rpeOf(prev); // RPE de la même série à la séance précédente, sinon case vide
        return `<div class="swp"><i class="swl">🗑 Supprimer</i><i class="swr">Supprimer 🗑</i><div class="set2 ${s.done ? 'done' : ''} ${isCur && si === curSet ? 'now' : ''} ${s.type} ${s.kind && s.kind !== 'normal' ? 'k-' + s.kind : ''}" data-swipe="setSwipeDel" data-ei="${ei}" data-si="${si}" data-label="${label}">
          <div class="srow">
            <button class="n" ${isW ? '' : `data-a="setKind" data-ei="${ei}" data-si="${si}"`}>${label}${s.kind && s.kind !== 'normal' ? `<i>${KINDS[s.kind]}</i>` : uni && s.lr ? '<i>D</i>' : ''}</button>
            <div class="stepper"><button data-a="step" data-k="kg" data-d="-1" data-ei="${ei}" data-si="${si}">−</button><input inputmode="decimal" data-f="set.kg" data-ei="${ei}" data-si="${si}" value="${dec(s.kg)}" placeholder="${rec?.kg != null ? fmtKg(rec.kg) : 'kg'}"><button data-a="step" data-k="kg" data-d="1" data-ei="${ei}" data-si="${si}">+</button><span class="u">kg</span></div>
            <div class="stepper"><button data-a="step" data-k="reps" data-d="-1" data-ei="${ei}" data-si="${si}">−</button><input inputmode="numeric" data-f="set.reps" data-ei="${ei}" data-si="${si}" value="${esc(s.reps)}" placeholder="${rec ? rec.reps : ''}"><button data-a="step" data-k="reps" data-d="1" data-ei="${ei}" data-si="${si}">+</button><span class="u">${timed ? 'sec' : 'reps'}</span></div>
            <div class="stepper rpe"><button data-a="step" data-k="rpe" data-d="-1" data-ei="${ei}" data-si="${si}">−</button><input inputmode="decimal" data-f="set.rpe" data-ei="${ei}" data-si="${si}" value="${dec(s.rpe)}" placeholder="–"><button data-a="step" data-k="rpe" data-d="1" data-ei="${ei}" data-si="${si}">+</button><span class="u">RPE</span></div>
            <button class="ok" data-a="validate" data-ei="${ei}" data-si="${si}">✓</button>
          </div>
          ${uni && s.lr ? `<div class="srow lrow">
            <span class="n side">G</span>
            <div class="stepper"><button data-a="step" data-k="Lkg" data-d="-1" data-ei="${ei}" data-si="${si}">−</button><input inputmode="decimal" data-f="set.Lkg" data-ei="${ei}" data-si="${si}" value="${dec(s.Lkg)}" placeholder="${s.kg !== '' ? fmtKg(s.kg) : 'kg'}"><button data-a="step" data-k="Lkg" data-d="1" data-ei="${ei}" data-si="${si}">+</button><span class="u">kg gauche</span></div>
            <div class="stepper"><button data-a="step" data-k="Lreps" data-d="-1" data-ei="${ei}" data-si="${si}">−</button><input inputmode="numeric" data-f="set.Lreps" data-ei="${ei}" data-si="${si}" value="${esc(s.Lreps ?? '')}" placeholder="${s.reps !== '' ? s.reps : ''}"><button data-a="step" data-k="Lreps" data-d="1" data-ei="${ei}" data-si="${si}">+</button><span class="u">${timed ? 'sec' : 'reps'} gauche</span></div>
            <span></span><span></span>
          </div>` : ''}
          <div class="sinfo">
            ${uni ? `<button class="lrchip ${s.lr ? 'on' : ''}" data-a="lrTog" data-ei="${ei}" data-si="${si}">${s.lr ? 'Droite ≠ gauche' : 'Droite = gauche'}</button>` : ''}
            ${s.done ? `<span class="small donel">✔ ${s.lr ? 'D ' : ''}${fmtKg(s.kg)} kg × ${s.reps}${timed ? ' s' : ''}${s.lr ? ` · G ${fmtKg(s.Lkg)} kg × ${s.Lreps}${timed ? ' s' : ''}` : ''}${s.rpe !== '' && s.rpe != null ? ` · RPE ${fmtKg(s.rpe)}` : ''}</span><span class="muted small">objectif ${tgt}</span>` : `${rec && !isW ? (s.target.note ? `<span class="muted small">${esc(s.target.note)}</span>` : '') : `<span class="muted small">${tgt}${s.target.note ? ' · ' + esc(s.target.note) : ''}</span>`}`}
            ${prev && !rec ? `<span class="prev small">Dernière fois : <b>${fmtKg(prev.kg)} × ${prev.reps}</b>${prev.rpe !== '' && prev.rpe != null ? ' @' + fmtKg(prev.rpe) : ''}</span>` : ''}
            ${s.pr ? `<span class="pr small">🏆 Record</span>` : ''}
          </div>
          ${ui.sxOpen?.has(s) || s.note ? '' : `<button class="sxline" data-a="sxTog" data-ei="${ei}" data-si="${si}">repos ${fmtRest(+s.rest || 0)} · note <i>✎</i></button>`}
          <div class="sx" ${ui.sxOpen?.has(s) || s.note ? '' : 'hidden'}>
            <label>Repos<span class="rstep"><button data-a="restStep" data-d="-15" data-ei="${ei}" data-si="${si}">−</button><b>${fmtRest(+s.rest || 0)}</b><button data-a="restStep" data-d="15" data-ei="${ei}" data-si="${si}">+</button></span></label>
            <input class="note" data-f="set.note" data-ei="${ei}" data-si="${si}" value="${esc(s.note)}" placeholder="Note série ${label}">
          </div>
        </div></div>`;
      }).join('')}
    </div>
    <div class="exfoot"><button data-a="addSet" data-ei="${ei}">+ Série</button><button data-a="delSet" data-ei="${ei}">− Série</button><button data-a="exNoteTog" data-ei="${ei}">${ex.note ? '✎ Note' : '+ Note'}</button></div>
    ${ex.note || ui.exNote?.has(ex) ? `<textarea class="small" data-f="ex.note" data-ei="${ei}" placeholder="Note exercice">${esc(ex.note)}</textarea>` : ''}
    </div>
  </div>`;
}

// Repos des réglages appliqué à tous les programmes et aux séries pas encore faites (l'historique ne change pas)
function applyRest(S, v) {
  for (const p of S.programs) for (const e of p.exercises || []) for (const t of e.sets || []) t.rest = v;
  for (const e of S.active?.exercises || []) for (const x of e.sets || []) if (!x.done && x.type !== 'warmup' && !(x.kind && x.kind !== 'normal')) { x.rest = v; if (x.target) x.target.rest = v; }
}

// Tableau « dernière fois / aujourd'hui » série par série, et la règle pour monter la charge
function planBox(ex, e, lp, curSet) {
  const timed = e.mode === 'time', u = timed ? 's' : '';
  const ws = ex.sets.map((s, si) => ({ s, si })).filter(x => x.s.type !== 'warmup');
  if (!ws.length) return '';
  const t = ws[0].s.target || {}, lo = t.repsMin, hi = t.repsMax;
  const prev = lp ? lp.sets : [];
  const f = (kg, r) => kg === '' || kg == null || +kg === 0 && !(+r) ? '–' : `${+kg ? fmtKg(+kg) + ' × ' : ''}${r}${u}`;
  let upToday = false, todayKg = null;
  const rows = ws.map(({ s, si }, i) => {
    const p = prev[i];
    let today, cls = '';
    if (s.done) { today = `✔ ${f(s.kg, s.reps)}${rpeOf(s) != null ? ` <em>@${fmtKg(rpeOf(s))}</em>` : ''}`; cls = 'done'; if (todayKg == null) todayKg = +s.kg; }
    else {
      const r = recFor(ex, si);
      today = (r.kg != null ? `${fmtKg(r.kg)} × ${r.repsTxt === 'max' ? 'max' : r.reps}${u}` : `? × ${r.reps}${u}`) + (s.rpe !== '' && s.rpe != null ? ` <em>@${fmtKg(+s.rpe)}</em>` : p && rpeOf(p) != null ? ` <em>@${fmtKg(rpeOf(p))}</em>` : '');
      if (todayKg == null && r.kg != null) todayKg = r.kg;
      if (p && r.kg != null && r.kg > +p.kg + 0.001) upToday = true;
      if (si === curSet) cls = 'cur';
    }
    let arrow = '';
    if (p && !s.done) { const r = recFor(ex, si); arrow = r.kg != null && r.kg > +p.kg + 0.001 ? '<i class="up">▲ kg</i>' : r.kg != null && r.kg < +p.kg - 0.001 ? '<i class="dn">▼ kg</i>' : +r.reps > +p.reps ? `<i class="up">+${+r.reps - +p.reps}</i>` : '<i>=</i>'; }
    return `<div class="pl-r ${cls}"><span class="pl-n">${i + 1}</span><span class="pl-p">${p ? f(p.kg, p.reps) + (rpeOf(p) != null ? ` <em>@${fmtKg(rpeOf(p))}</em>` : '') : '–'}</span><span class="pl-t">${today}${arrow}</span></div>`;
  }).join('');
  const when = lp ? new Date(lp.session.start).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) : '';
  let rule;
  if (timed) rule = `Monte la difficulté quand tu tiens ${hi} s sur toutes les séries.`;
  else if (todayKg == null || !(todayKg > 0)) rule = `Trouve une charge qui te permet ${lo} à ${hi} reps en gardant 2 reps en réserve (RPE 8).`;
  else if (upToday) rule = `La charge monte aujourd'hui : tu as fait ${hi} reps sur toutes les séries la dernière fois. Repars à ${lo} reps et remonte vers ${hi}.`;
  else rule = `Passe à <b>${fmtKg(nextLoad(S, todayKg))} kg</b> dès que tu fais <b>${hi} reps sur les ${ws.length} séries</b> (RPE 9 max). D'ici là, garde ${fmtKg(todayKg)} kg et ajoute 1 rep par série à chaque séance.`;
  return `<div class="plan">
    <div class="pl-r pl-h"><span class="pl-n">N°</span><span class="pl-p">${lp ? `Dernière fois${lp.other ? ` (${esc((lp.session.programName || '').split(' ')[0])})` : ''} · ${when}` : 'Dernière fois'}</span><span class="pl-t">Aujourd'hui</span></div>
    ${rows}
    ${!lp ? `<p class="pl-none">Première fois dans cette séance : pas encore de repère.</p>` : ''}
    <p class="pl-rule">${rule}</p>
  </div>`;
}

// Exercice en cours déplié, les autres repliés (un toucher sur l'en-tête déplie / replie)
const curExIndex = A => A.exercises.findIndex(ex => ex.sets.some(x => !x.done));
function exIsOpen(ex, ei) {
  const A = S.active, cur = curExIndex(A);
  const t = ui.exTog?.get(ex);
  if (t != null) return t;
  // l'exercice en cours, plus son partenaire de superset
  return ei === cur || (cur >= 0 && ((A.exercises[cur].superset && ei === cur + 1) || (A.exercises[cur - 1]?.superset && ei === cur - 1)));
}

// Bande des exercices en haut de la séance
function exerciseStrip() {
  const A = S.active;
  const cur = A.exercises.findIndex(ex => ex.sets.some(x => !x.done));
  return `<div class="strip"><button class="chrono ${A.workStart ? '' : 'warm'}" data-a="chronoMenu"><span>${A.workStart ? '⏱' : '🔥'}</span><b id="elapsed">${chronoText(A)}</b></button>${A.exercises.map((ex, ei) => {
    const w = ex.sets.filter(x => x.type !== 'warmup');
    const d = w.filter(x => x.done).length;
    const cls = w.length && d === w.length ? 'full' : d ? 'part' : '';
    return `<button class="chip ${cls} ${ei === cur ? 'cur' : ''}" data-a="jump" data-ei="${ei}"><span class="i">${ei + 1}</span><span class="nm">${esc(findExercise(S, ex.exId).name)}</span><span class="c">${d}/${w.length}</span></button>`;
  }).join('')}</div>`;
}

// Records : meilleur 1RM estimé et charge max avant la série
function bestBefore(exId, uptoSet, equip) {
  let e = 0, kg = 0, any = false;
  const same = ex => ex.exId === exId && (!equip || equipOf(S, ex) === equip);
  const scan = sets => { for (const x of sets) { if (x === uptoSet) return true; if (x.done && x.type !== 'warmup') { any = true; e = Math.max(e, e1rm(+x.kg, +x.reps)); kg = Math.max(kg, +x.kg || 0); } } return false; };
  for (const s of S.sessions) if (s.end) for (const ex of s.exercises) if (same(ex)) scan(ex.sets);
  if (S.active) for (const ex of S.active.exercises) if (same(ex) && scan(ex.sets)) break;
  return { e, kg, any };
}

// ------------------------------------------------------------------ Minuteur de repos
let timerInt = null;
const fmtClock = s => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
// msg = { kind: 'next' | 'last' | 'done' | 'end', title, text }
function startTimer(seconds, label, msg) {
  if (!S.active || !(seconds > 0)) return;
  S.active.timer = { end: Date.now() + seconds * 1000, total: seconds, label, msg, fired: false, big: !!S.settings.bigTimer };
  save();
  updateTimer();
}
// Message affiché pendant le repos, selon ce qu'il reste à faire
function restMessage(ei) {
  const A = S.active, ex = A.exercises[ei];
  const name = findExercise(S, ex.exId).name;
  const left = ex.sets.filter(x => !x.done && x.type !== 'warmup').length;
  const nextEx = [...A.exercises.slice(ei + 1), ...A.exercises.slice(0, ei)].find(e => e.sets.some(x => !x.done));
  const nextName = nextEx ? findExercise(S, nextEx.exId).name : null;
  const nextSi = ex.sets.findIndex(x => !x.done && x.type !== 'warmup');
  if (left === 1) return {
    kind: 'last', title: 'Il te reste une seule série',
    text: nextName ? `Va préparer ta prochaine machine : ${nextName}` : 'C\'est la dernière série de la séance, donne tout !',
  };
  if (nextSi < 0 && ex.sets.some(x => !x.done)) return { kind: 'next', title: 'Séries de travail faites', text: `Échauffement de ${name} non validé` };
  if (nextSi < 0) return nextName
    ? { kind: 'done', title: 'Exercice terminé ✔', text: `Passe à : ${nextName}` }
    : { kind: 'end', title: 'Toutes les séries sont faites ✔', text: 'Tu peux terminer la séance.' };
  const n = ex.sets.slice(0, nextSi + 1).filter(x => x.type !== 'warmup').length;
  return { kind: 'next', title: `Encore ${left} séries`, text: `Prochaine : ${name}, série ${n}` };
}
function updateTimer() {
  const bar = document.getElementById('timer');
  const big = document.getElementById('bigtimer');
  const t = S.active?.timer;
  if (!t || t.fired) { bar.hidden = true; big.hidden = true; clearInterval(timerInt); timerInt = null; return; }
  bar.hidden = !!t.big; big.hidden = !t.big;
  if (!timerInt) timerInt = setInterval(updateTimer, 250);
  const left = Math.max(0, Math.ceil((t.end - Date.now()) / 1000));
  const pct = (1 - left / t.total) * 100;
  bar.querySelector('.t').textContent = fmtClock(left);
  bar.querySelector('.l').textContent = t.msg ? `${t.msg.title} · ${t.msg.text}` : t.label;
  bar.querySelector('.p').style.width = `${pct}%`;
  big.querySelector('.clock').textContent = fmtClock(left);
  big.querySelector('.ring').style.setProperty('--p', pct);
  const m = big.querySelector('.msg');
  m.className = 'msg ' + (t.msg?.kind || 'next');
  m.innerHTML = t.msg ? `<div class="mt">${esc(t.msg.title)}</div><div class="mx">${esc(t.msg.text)}</div>` : esc(t.label);
  const prEl = big.querySelector('.prb');
  prEl.hidden = !t.msg?.pr; prEl.textContent = t.msg?.pr ? '🏆 ' + t.msg.pr : '';
  const el = document.getElementById('elapsed');
  if (el) el.textContent = chronoText(S.active);
  if (left <= 0) fireAlarm();
}
function fireAlarm() {
  const t = S.active.timer;
  t.fired = true; save();
  updateTimer();
  const al = document.getElementById('alarm');
  al.querySelector('.am').innerHTML = t.msg ? `<div class="mt">${esc(t.msg.title)}</div><div>${esc(t.msg.text)}</div>` : '';
  al.hidden = false;
  notify('Repos terminé 💪', t.msg ? `${t.msg.title}. ${t.msg.text}` : t.label);
}
async function notify(title, body, tag = 'rest') {
  if (!S.settings.notifications || !('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.ready;
    if (reg) reg.showNotification(title, { body, tag, renotify: true, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png' });
    else new Notification(title, { body });
  } catch (e) { console.warn(e); }
}
document.getElementById('alarm').addEventListener('click', () => { document.getElementById('alarm').hidden = true; });

// ------------------------------------------------------------------ Écran actif
let wakeLock = null;
async function keepAwake() {
  if (!S.active || !S.settings.wakeLock || !('wakeLock' in navigator) || document.visibilityState !== 'visible') return;
  try { if (!wakeLock || wakeLock.released) wakeLock = await navigator.wakeLock.request('screen'); } catch { /* non supporté */ }
}
function releaseAwake() { try { wakeLock?.release(); } catch { } wakeLock = null; }
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { keepAwake(); updateTimer(); } });

// ------------------------------------------------------------------ Programmes
function viewPrograms() {
  return `<header class="top"><h1>Programmes</h1><span class="muted small">${S.programs.length}/${MAX_PROGRAMS}</span></header>
  <p class="muted small">Les programmes cochés « rotation » s'enchaînent dans l'ordre, sans jour fixe.</p>
  ${S.programs.map((p, i) => `<div class="card">
    <div class="row sb"><a href="#/program/${p.id}" class="grow"><b>${esc(p.name)}</b>
      <div class="muted small">${p.exercises.length} exercices · ${p.exercises.filter(e => !e.optional).reduce((a, e) => a + e.sets.length, 0)} séries${p.rotation ? ' · rotation' : ''}</div></a>
      <div class="tools"><button data-a="progUp" data-i="${i}">↑</button><button data-a="progDown" data-i="${i}">↓</button></div></div>
    <div class="pacts"><a class="btn sm" href="#/checkin/${p.id}">Lancer</a><a class="btn sm ghost" href="#/program/${p.id}">Modifier</a>
      ${S.programs.length < MAX_PROGRAMS ? `<button class="btn sm ghost" data-a="progDup" data-i="${i}">Dupliquer</button>` : ''}
      <button class="btn sm ghost danger" data-a="progDel" data-i="${i}">Supprimer</button></div>
  </div>`).join('')}
  ${S.programs.length < MAX_PROGRAMS ? '<button class="btn big" data-a="progNew">+ Nouveau programme</button>' : `<p class="muted">Maximum de ${MAX_PROGRAMS} programmes atteint.</p>`}`;
}

function viewProgram(pid) {
  const p = S.programs.find(x => x.id === pid);
  if (!p) return '<p>Programme introuvable.</p>';
  return `<header class="top"><a href="#/programs" class="back">‹</a><h1>Modifier</h1></header>
  <div class="card">
    <label>Nom<input data-f="p.name" data-pid="${p.id}" value="${esc(p.name)}"></label>
    <label>Note<input data-f="p.note" data-pid="${p.id}" value="${esc(p.note)}"></label>
    <label class="chk"><input type="checkbox" data-f="p.rotation" data-pid="${p.id}" ${p.rotation ? 'checked' : ''}> Dans la rotation</label>
  </div>
  ${p.exercises.map((pe, ei) => {
    const e = findExercise(S, pe.exId);
    return `<div class="card">
      <div class="row sb"><div><b>${esc(e.name)}</b><div class="muted small">${muscleNames(e.primary)} · ${EQUIPMENT[e.equip] || ''}</div></div>
        <div class="tools"><button data-a="peUp" data-pid="${p.id}" data-ei="${ei}">↑</button><button data-a="peDown" data-pid="${p.id}" data-ei="${ei}">↓</button><button data-a="peDel" data-pid="${p.id}" data-ei="${ei}">✕</button></div></div>
      <div class="row"><button class="btn sm ghost" data-a="peSwap" data-pid="${p.id}" data-ei="${ei}">Changer d'exercice</button>
        <button class="btn sm ghost" data-a="peSubs" data-pid="${p.id}" data-ei="${ei}">⇄ Remplacements${(S.subs?.[pe.exId] || []).length ? ` (${S.subs[pe.exId].length})` : ''}</button>
        <label class="chk"><input type="checkbox" data-f="pe.optional" data-pid="${p.id}" data-ei="${ei}" ${pe.optional ? 'checked' : ''}> Facultatif</label>
        <label class="chk"><input type="checkbox" data-f="pe.superset" data-pid="${p.id}" data-ei="${ei}" ${pe.superset ? 'checked' : ''}> Superset avec le suivant</label>
        <label>Matériel<select data-f="pe.equip" data-pid="${p.id}" data-ei="${ei}">${Object.entries(EQUIPMENT).map(([k, n]) => `<option value="${k}" ${(pe.equip || findExercise(S, pe.exId).equip) === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
        <label class="chk"><input type="checkbox" data-f="pe.uni" data-pid="${p.id}" data-ei="${ei}" ${(pe.uni ?? /unilat/i.test(findExercise(S, pe.exId).name)) ? 'checked' : ''}> Unilatéral (un côté puis l'autre)</label></div>
      <input data-f="pe.note" data-pid="${p.id}" data-ei="${ei}" value="${esc(pe.note)}" placeholder="Consigne (variante, technique…)">
      <div class="psets">
        <div class="pset head"><span>#</span><span>reps min</span><span>reps max</span><span>repos s</span><span>RPE</span><span></span></div>
        ${pe.sets.map((s, si) => `<div class="swp"><i class="swl">🗑 Supprimer</i><i class="swr">Supprimer 🗑</i><div class="pset" data-swipe="psSwipeDel" data-pid="${p.id}" data-ei="${ei}" data-si="${si}">
          <span class="n">${si + 1}</span>
          <input inputmode="numeric" data-f="ps.repsMin" data-pid="${p.id}" data-ei="${ei}" data-si="${si}" value="${s.repsMin}">
          <input inputmode="numeric" data-f="ps.repsMax" data-pid="${p.id}" data-ei="${ei}" data-si="${si}" value="${s.repsMax}">
          <input inputmode="numeric" data-f="ps.rest" data-pid="${p.id}" data-ei="${ei}" data-si="${si}" value="${s.rest}">
          <input inputmode="decimal" data-f="ps.rpe" data-pid="${p.id}" data-ei="${ei}" data-si="${si}" value="${dec(s.rpe)}">
          <button data-a="psDel" data-pid="${p.id}" data-ei="${ei}" data-si="${si}">✕</button>
          <input class="note" data-f="ps.note" data-pid="${p.id}" data-ei="${ei}" data-si="${si}" value="${esc(s.note)}" placeholder="Note série ${si + 1}">
        </div></div>`).join('')}
      </div>
      <div class="row"><button class="btn sm ghost" data-a="psAdd" data-pid="${p.id}" data-ei="${ei}">+ Série</button>
        <button class="btn sm ghost" data-a="psCopy" data-pid="${p.id}" data-ei="${ei}">Copier la série 1 sur toutes</button></div>
    </div>`;
  }).join('')}
  <button class="btn big" data-a="peAdd" data-pid="${p.id}">+ Ajouter un exercice</button>`;
}

// ------------------------------------------------------------------ Corps
function bodyRange() {
  if (ui.bodyRange === 'cycle' && cycleBounds(S, 0)) return [...cycleBounds(S, 0), 'Ce cycle'];
  if (ui.bodyRange === 'lastcycle' && cycleBounds(S, -1)) return [...cycleBounds(S, -1), 'Cycle précédent'];
  if (ui.bodyRange === 'last') return [...weekBounds(S, -1), 'Semaine dernière'];
  if (ui.bodyRange === '7d') { const to = new Date(); return [new Date(to - 7 * 864e5), new Date(+to + 1), '7 derniers jours']; }
  return [...weekBounds(S, 0), 'Cette semaine'];
}
function viewBody() {
  const [from, to] = bodyRange();
  const { vol, detail } = volume(S, from, to);
  const st = muscleState(S, vol);
  const sel = ui.selMuscle;
  return `<header class="top"><h1>Corps</h1></header>
  <div class="seg wide">${[['cycle', 'Ce cycle'], ['lastcycle', 'Précédent'], ['week', 'Semaine'], ['7d', '7 jours']].map(([k, n]) => `<button class="${ui.bodyRange === k ? 'on' : ''}" data-a="bodyRange" data-v="${k}">${n}</button>`).join('')}</div>
  <div class="card bodycard">${bodyHTML(st, sel)}
    <div class="legend"><span>0</span><div class="grad"></div><span>cible</span><span class="over-dot"></span><span>trop</span></div>
  </div>
  ${sel ? `<div class="card hl"><div class="row sb"><b>${MUSCLES[sel]}</b><button class="btn sm ghost" data-a="muscle" data-m="">✕</button></div>
    ${gauge(sel, st[sel])}
    ${Object.keys(detail[sel]).length ? Object.entries(detail[sel]).map(([n, v]) => `<div class="row sb small"><span>${esc(n)}</span><span>${fmtKg(v)} séries</span></div>`).join('') : '<p class="muted small">Aucune série sur la période.</p>'}
  </div>` : '<p class="muted small center">Touche un muscle pour voir le détail.</p>'}
  <div class="card"><div class="row sb"><b>Équilibre</b><span class="muted small">% de la cible atteint</span></div>${radarChart(balance(st))}
    <p class="muted small">Le cercle pointillé vert = 100 % de la cible. Les groupes en rouge sont sous 70 %.</p></div>
  <div class="card">${Object.keys(MUSCLES).map(m => gauge(m, st[m])).join('')}</div>
  <div class="card muted small">
    <b>Repères</b> : 12 à 20 séries difficiles par muscle et par semaine chez des hommes entraînés (revue systématique, J Hum Kinet, 2022) ; Schoenfeld, Ogborn et Krieger (J Sports Sci, 2017) observent plus de gains au-delà de 10 séries/semaine (tendance). Entretien des jambes à environ un tiers du volume (Bickel et al., Med Sci Sports Exerc, 2011).
    Les cibles par défaut sont celles de ton programme v2 ; modifie-les dans <a href="#/settings">Réglages</a>.
    Seules les séries de travail validées comptent (pas l'échauffement)${S.settings.secondaryWeight ? `, les muscles secondaires comptent pour ${S.settings.secondaryWeight}` : ', muscles secondaires non comptés'}.
  </div>`;
}

const GROUPS = [
  ['Pectoraux', ['pecs']], ['Dos', ['dos', 'trapezes', 'lombaires']], ['Épaules', ['delt_ant', 'delt_lat', 'delt_post']],
  ['Bras', ['biceps', 'triceps', 'avbras']], ['Jambes', ['quadri', 'ischios', 'fessiers', 'mollets', 'adducteurs', 'abducteurs']], ['Abdos', ['abdos', 'obliques']],
];
function balance(st) {
  return GROUPS.map(([label, ms]) => {
    const t = ms.reduce((a, m) => a + (st[m].target || 0), 0), v = ms.reduce((a, m) => a + Math.min(st[m].v, st[m].target || st[m].v), 0);
    const r = t ? ms.reduce((a, m) => a + st[m].v, 0) / t : 0;
    return { label, value: r, sub: t ? `${Math.round(r * 100)} %` : '–' };
  });
}

// ------------------------------------------------------------------ Historique
function viewHistory(id) {
  if (id) return viewSessionDetail(id);
  const list = finishedSessions(S);
  const now = new Date();
  const m0 = new Date(now.getFullYear(), now.getMonth() + ui.calMonth, 1);
  const m1 = new Date(m0.getFullYear(), m0.getMonth() + 1, 1);
  const inMonth = list.filter(s => new Date(s.start) >= m0 && new Date(s.start) < m1);
  let sets = 0, ton = 0, dur = 0;
  for (const s of inMonth) { const st = sessionStats(S, s); sets += st.sets; ton += st.tonnage; dur += st.dur; }
  const weeks = Math.max(1, (Math.min(+m1, +now) - m0) / (7 * 864e5));
  const pIndex = id => Math.max(0, S.programs.findIndex(p => p.id === id));
  const COLORS = ['#c21217', '#c9a961', '#ece4d2', '#8a7444', '#d9733a', '#7d8a6a', '#a0968a'];
  const offset = (m0.getDay() - (S.settings.weekStart ?? 1) + 7) % 7;
  const days = new Date(m0.getFullYear(), m0.getMonth() + 1, 0).getDate();
  const key = d => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
  const byDay = {}; for (const s of inMonth) (byDay[key(new Date(s.start))] ||= []).push(s);
  const heads = (S.settings.weekStart ?? 1) === 1 ? 'LMMJVSD' : 'DLMMJVS';
  const cells = [];
  for (let i = 0; i < offset; i++) cells.push('<div></div>');
  for (let d = 1; d <= days; d++) {
    const date = new Date(m0.getFullYear(), m0.getMonth(), d);
    const ss = byDay[key(date)] || [];
    const isToday = key(date) === key(now), sel = ui.calDay === key(date);
    cells.push(`<button class="day ${isToday ? 'today' : ''} ${sel ? 'sel' : ''} ${date > now ? 'future' : ''}" data-a="calDay" data-d="${date.toISOString()}"><span>${d}</span><i>${ss.map(s => `<b style="background:${COLORS[pIndex(s.programId) % COLORS.length]}"></b>`).join('')}${!ss.length && S.restDays?.[localDay(date)] ? '<em>🛌</em>' : ''}</i></button>`);
  }
  let dayPanel = '';
  if (ui.calDay) {
    const [y, mo, d] = ui.calDay.split('-').map(Number), date = new Date(y, mo, d);
    const ss = list.filter(s => key(new Date(s.start)) === ui.calDay);
    dayPanel = `<div class="card hl"><b>${date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}</b>
      ${ss.map(s => `<a class="li" href="#/history/${s.id}">${esc(s.programName)}<div class="muted small">${fmtTime(s.start)}–${fmtTime(s.end)} · ${sessionStats(S, s).sets} séries</div></a>`).join('') || `<p class="muted small">${S.restDays?.[localDay(date)] ? '🛌 Jour de repos.' : 'Aucune séance ce jour-là.'}</p>`}
      ${!ss.length && date <= now ? `<button class="btn sm ghost" data-a="restMark" data-d="${date.toISOString()}">${S.restDays?.[localDay(date)] ? 'Retirer le jour de repos' : '🛌 Marquer comme jour de repos'}</button>` : ''}
      ${date <= now && !S.active ? `<details class="other"><summary>+ Ajouter une séance oubliée ce jour</summary>${S.programs.map(p => `<a class="li" data-a="backfill" data-pid="${p.id}" data-d="${date.toISOString()}">${esc(p.name)}</a>`).join('')}</details>` : ''}
    </div>`;
  }
  return `<header class="top"><h1>Historique</h1><span class="muted small">${list.length} séances</span></header>
  <div class="card">
    <div class="row sb"><button class="btn sm ghost" data-a="calMove" data-v="-1">‹</button><b>${m0.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}</b><button class="btn sm ghost" data-a="calMove" data-v="1" ${ui.calMonth >= 0 ? 'disabled' : ''}>›</button></div>
    <div class="cal">${[...heads].map(h => `<span class="h">${h}</span>`).join('')}${cells.join('')}</div>
    <div class="stats4"><div><b>${inMonth.length}</b><span>séances</span></div><div><b>${fmtKg(Math.round(inMonth.length / weeks * 10) / 10)}</b><span>par semaine</span></div><div><b>${sets}</b><span>séries</span></div><div><b>${fmtKg(Math.round(ton / 100) / 10)} t</b><span>soulevées</span></div></div>
  </div>
  ${dayPanel}
  ${inMonth.length ? inMonth.map(s => { const st = sessionStats(S, s); const sc = checkinScore(s.checkin); return `<a class="card li-card" href="#/history/${s.id}">
    <div class="row sb"><b>${esc(s.programName)}</b><span class="tag">${SLOTS[s.slot]}</span></div>
    <div class="muted small">${fmtDate(s.start)} · ${fmtTime(s.start)}–${fmtTime(s.end)} · ${fmtDur(st.dur)} · ${st.sets} séries · ${Math.round(st.tonnage)} kg${sc ? ` · forme ${ciPct(sc)} %` : ''}</div></a>`; }).join('') : '<p class="muted">Aucune séance ce mois-ci.</p>'}`;
}
function viewSessionDetail(id) {
  const s = S.sessions.find(x => x.id === id);
  if (!s) return '<p>Séance introuvable.</p>';
  const st = sessionStats(S, s);
  const c = s.checkin || {};
  return `<header class="top"><a href="#/history" class="back">‹</a><h1>${esc(s.programName.split(' — ')[0])}</h1></header>
  <div class="card"><b>${esc(s.programName)}</b>
    <div class="muted">${fmtDT(s.start)} → ${fmtTime(s.end)} · ${SLOTS[s.slot]} · ${fmtDur(st.dur)} d'entraînement${st.warm >= 60000 ? ` + ${fmtDur(st.warm)} d'échauffement` : ''}</div>
    <div class="muted small">${st.sets} séries de travail · ${Math.round(st.tonnage)} kg soulevés</div>
    <div class="small">${CHECKIN.map(([k, n]) => `${n} <b>${fmtCi(c[k])}</b>`).join(' · ')}</div>
    ${c.note ? `<div class="pnote">${esc(c.note)}</div>` : ''}
  </div>
  ${s.exercises.map(ex => { const e = findExercise(S, ex.exId); const d = ex.sets.filter(x => x.done); return `<div class="card">
    <a href="#/exercise/${ex.exId}"><b>${esc(e.name)}</b></a>${d.length ? '' : ' <span class="tag">non fait</span>'}
    ${ex.remplace ? `<div class="subtag">⇄ Remplace ${esc(findExercise(S, ex.remplace).name)}${ex.raison ? ' · ' + SUB_REASONS[ex.raison] : ''}${ex.salle ? ' · ' + esc(ex.salle) : ''}</div>` : ''}
    ${d.map(x => `<div class="row sb small"><span>${x.type === 'warmup' ? 'É' : 'Série'} : ${x.lr ? 'D ' : ''}${fmtKg(x.kg)} kg × ${x.reps}${x.lr ? ` · G ${fmtKg(x.Lkg)} kg × ${x.Lreps}` : ''}${x.rpe !== '' && x.rpe != null ? ' @' + fmtKg(x.rpe) : ''}</span><span class="muted">${x.doneAt ? fmtTime(x.doneAt) : ''}</span></div>${x.note ? `<div class="muted small">↳ ${esc(x.note)}</div>` : ''}`).join('')}
    ${ex.note ? `<div class="pnote">${esc(ex.note)}</div>` : ''}</div>`; }).join('')}
  ${s.note ? `<div class="card">${esc(s.note)}</div>` : ''}
  ${cardioCard(s)}
  <a class="btn ghost" href="#/summary/${s.id}">Voir le bilan</a>
  <button class="btn danger ghost" data-a="delSession" data-id="${s.id}">Supprimer cette séance</button>`;
}

// ------------------------------------------------------------------ Cardio après la séance
function cardioCard(s) {
  const list = s.cardio || [];
  return `<div class="card cdcard"><div class="row sb"><div class="kicker">Cardio</div>${list.length ? `<button class="btn sm ghost" data-a="cdOpen" data-id="${s.id}">+ Ajouter</button>` : ''}</div>
    ${list.map((c, i) => { const m = CARDIO[c.machine]; return `<button class="cdrow" data-a="cdEdit" data-id="${s.id}" data-i="${i}"><span class="cdi">${m.icon}</span><span><b>${m.name}</b><span class="muted small">${esc(cardioText(c).split(' : ')[1] || '')}</span></span><span class="muted">›</span></button>`; }).join('')}
    ${list.length ? '' : s.cardioAnswer === 'oui'
      ? `<p class="small">Cardio prévu : note tes réglages quand tu as fini.</p><button class="btn" data-a="cdOpen" data-id="${s.id}">Noter mon cardio</button>`
      : s.cardioAnswer === 'non' ? `<p class="muted small">Pas de cardio cette fois.</p><button class="btn sm ghost" data-a="cdOpen" data-id="${s.id}">+ Ajouter quand même</button>`
      : `<button class="btn ghost" data-a="cdOpen" data-id="${s.id}">+ Ajouter du cardio</button>`}
  </div>`;
}
async function cardioAsk(sid) {
  const s = S.sessions.find(x => x.id === sid); if (!s) return;
  const r = await ask({ icon: '🫀', title: 'Du cardio maintenant ?', text: 'Tu as le temps et l\'envie ? Si c\'est non, aucun souci : ça compte aussi.', ok: 'Oui, j\'en fais', cancel: 'Non, pas aujourd\'hui', danger: false });
  if (r === null) return;
  s.cardioAnswer = r ? 'oui' : 'non'; save(); render();
  if (r) cardioSheet(sid, -1);
}
function cardioSheet(sid, idx, machine) {
  const s = S.sessions.find(x => x.id === sid); if (!s) return;
  const cur = idx >= 0 ? s.cardio[idx] : null;
  machine = machine || cur?.machine;
  ui.cd = { sid, idx };
  modal.hidden = false;
  if (!machine) {
    modal.innerHTML = `<div class="sheet cdsheet"><div class="row sb"><b>Quelle machine ?</b><button class="btn sm ghost" data-a="pickClose">Plus tard</button></div>
      <div class="cdtiles">${Object.entries(CARDIO).map(([k, m]) => `<button class="cdtile" data-a="cdMachine" data-m="${k}"><span>${m.icon}</span><b>${m.name}</b></button>`).join('')}</div></div>`;
    return;
  }
  const m = CARDIO[machine];
  // reprend les réglages de la dernière fois sur cette machine
  const last = cur || finishedSessions(S).flatMap(x => x.cardio || []).find(c => c.machine === machine) || {};
  modal.innerHTML = `<div class="sheet cdsheet"><div class="row sb"><b>${m.icon} ${m.name}</b><button class="btn sm ghost" data-a="pickClose">Fermer</button></div>
    ${!cur ? `<button class="small link" data-a="cdMachine" data-m="">↺ Changer de machine</button>` : ''}
    ${!cur && last.machine ? '<p class="muted small">Pré-rempli avec ta dernière fois. Ajuste ce qui a changé.</p>' : ''}
    <div id="cdform" data-m="${machine}">${m.fields.map(([k, l, u, step, hint]) => `<div class="cdf"><div class="cdl"><b>${l}</b>${hint ? `<span class="muted small">${hint}</span>` : ''}</div>
      ${step ? `<div class="stepper"><button data-a="cdStep" data-k="${k}" data-d="-${step}">−</button><input inputmode="decimal" data-k="${k}" value="${dec(last[k] ?? '')}" placeholder="–"><button data-a="cdStep" data-k="${k}" data-d="${step}">+</button><span class="u">${u}</span></div>`
        : `<div class="stepper"><input data-k="${k}" inputmode="text" value="${esc(last[k] ?? '')}" placeholder="2:05"><span class="u">${u}</span></div>`}</div>`).join('')}
      <input class="note" data-k="note" value="${esc(cur?.note || '')}" placeholder="Note (fractionné, sensations…)"></div>
    <button class="btn big" data-a="cdSave" data-m="${machine}">Enregistrer le cardio</button>
    ${cur ? `<button class="btn danger ghost" data-a="cdDel">Supprimer ce cardio</button>` : ''}
  </div>`;
}

function viewSummary(id) {
  const s = S.sessions.find(x => x.id === id);
  if (!s) return '<p>Séance introuvable.</p>';
  const st = sessionStats(S, s);
  const prevSame = finishedSessions(S).find(x => x.id !== s.id && x.programId === s.programId && new Date(x.start) < new Date(s.start));
  const pst = prevSame ? sessionStats(S, prevSame) : null;
  const pct = (a, b) => b ? `${a >= b ? '+' : ''}${Math.round((a / b - 1) * 100)} %` : '';
  const vol = {};
  for (const ex of s.exercises) { const n = doneWork(ex).length; if (n) findExercise(S, ex.exId).primary.forEach(m => { vol[m] = (vol[m] || 0) + n; }); }
  const state = {}; for (const m in MUSCLES) state[m] = { ratio: (vol[m] || 0) / 8, over: false };
  const prs = []; for (const ex of s.exercises) for (const x of ex.sets) if (x.pr) prs.push(`${findExercise(S, ex.exId).name} : ${x.pr.replace('Nouveau record', 'record')}`);
  const rows = s.exercises.filter(ex => doneWork(ex).length).map(ex => {
    const w = doneWork(ex);
    const best = Math.max(...w.map(x => e1rm(+x.kg, +x.reps)));
    const pex = prevSame?.exercises.find(e => e.exId === ex.exId);
    const pw = pex ? doneWork(pex) : [];
    const pbest = pw.length ? Math.max(...pw.map(x => e1rm(+x.kg, +x.reps))) : 0;
    const arrow = !pbest || !best ? '' : best > pbest + 0.01 ? '<span class="up">▲</span>' : best < pbest - 0.01 ? '<span class="down">▼</span>' : '<span class="muted">=</span>';
    return `<div class="row sb small"><a href="#/exercise/${ex.exId}">${arrow} ${esc(findExercise(S, ex.exId).name)}</a><span class="muted">${w.map(x => `${fmtKg(x.kg)}×${x.reps}`).join(' · ')}</span></div>`;
  }).join('');
  return `<header class="top"><h1>Bilan</h1><span class="muted small">${esc(s.programName.split(' — ')[0])}</span></header>
  <div class="stats">
    <div class="stat"><b>${fmtDur(st.dur)}</b><span>d'entraînement${st.warm >= 60000 ? ` · + ${fmtDur(st.warm)} d'échauffement` : ''}</span></div>
    <div class="stat"><b>${st.sets}</b><span>séries</span></div>
    <div class="stat"><b>${Math.round(st.tonnage).toLocaleString('fr-FR')}</b><span>kg soulevés${pst ? ` <i class="${st.tonnage >= pst.tonnage ? 'up' : 'down'}">${pct(st.tonnage, pst.tonnage)}</i>` : ''}</span></div>
    <div class="stat"><b>${prs.length}</b><span>record(s)</span></div>
  </div>
  ${(s.newTrophies || []).length ? `<a class="card trophy-new" href="#/trophies">${s.newTrophies.map(n => { const t = computeTrophies(S).find(x => x.id === n.id); return t ? `<div class="tn"><span class="medal" style="--c:${TIERS[n.level - 1].color}">${t.icon}</span><div><b>Trophée ${esc(t.name)} — ${TIERS[n.level - 1].name}</b><div class="muted small">${t.steps[n.level - 1]} ${esc(t.unit)}</div></div></div>` : ''; }).join('')}</a>` : ''}
  ${s.programUpdated ? `<div class="card info small">🔁 Tes changements (séries, repos, exercices) sont enregistrés dans <b>${esc(s.programName.split(' — ')[0])}</b> : la prochaine fois, la séance reprendra comme ça.</div>` : ''}
  ${prs.length ? `<div class="card prcard"><b>🏆 Records battus</b>${prs.map(p => `<div class="small">${esc(p)}</div>`).join('')}</div>` : ''}
  <div class="card bodycard"><div class="muted small">MUSCLES TRAVAILLÉS</div>${bodyHTML(state, null)}
    ${Object.entries(vol).sort((a, b) => b[1] - a[1]).map(([m, n]) => `<span class="tag">${MUSCLES[m]} · ${n}</span>`).join(' ')}</div>
  <div class="card"><b>Exercices</b>${prevSame ? `<div class="muted small">▲▼ comparé au ${fmtDate(prevSame.start)} (même programme)</div>` : ''}${rows}</div>
  ${cardioCard(s)}
  <a class="btn big" href="#/">Retour à l'accueil</a>
  <a class="btn ghost" href="#/history/${s.id}">Voir le détail</a>`;
}

// ------------------------------------------------------------------ Mesures
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
// Pesée du jour (le matin) : une valeur par jour, modifiable
function weightCard() {
  const ws = (S.measures || []).filter(m => m.weight).sort((a, b) => new Date(b.date) - new Date(a.date));
  const today = ws.find(m => sameDay(m.date, Date.now()));
  const avg = (from, to) => { const v = ws.filter(m => { const d = Date.now() - new Date(m.date); return d >= from * 864e5 && d < to * 864e5; }).map(m => +m.weight); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const a7 = avg(0, 7), p7 = avg(7, 14);
  const trend = a7 != null && p7 != null ? a7 - p7 : null;
  const pts = ws.filter(m => Date.now() - new Date(m.date) < 30 * 864e5).map(m => ({ x: m.date, y: +m.weight }));
  return `<div class="card wcard">
    <div class="row sb"><div class="kicker">Poids du jour</div><a href="#/weight" class="small">Courbe →</a></div>
    <div class="wrow">
      <div class="stepper w"><button data-a="wStep" data-d="-0.1">−</button><input id="wday" inputmode="decimal" value="${today ? fmtKg(today.weight) : ''}" placeholder="${ws[0] ? fmtKg(ws[0].weight) : 'kg'}"><button data-a="wStep" data-d="0.1">+</button><span class="u">kg</span></div>
      <button class="btn ${today ? 'ghost' : ''}" data-a="wSave">${today ? 'Modifier' : 'Enregistrer'}</button>
    </div>
    ${today ? `<div class="muted small">✔ Pesée enregistrée aujourd'hui : <b>${fmtKg(today.weight)} kg</b></div>` : '<div class="muted small">Pèse-toi le matin, à jeun, après être allé aux toilettes.</div>'}
    ${a7 != null ? `<div class="small" style="margin-top:6px">Moyenne 7 jours : <b>${fmtKg(Math.round(a7 * 10) / 10)} kg</b>${trend != null ? ` · <span class="muted">${trend >= 0 ? '+' : ''}${fmtKg(Math.round(trend * 10) / 10)} kg vs semaine d'avant</span>` : ''}</div>` : ''}
    ${(() => { const c7 = finishedSessions(S).filter(x => Date.now() - new Date(x.start) < 7 * 864e5).flatMap(x => x.cardio || []);
      return `<div class="small" style="margin-top:4px">🫀 Cardio 7 derniers jours : <b>${c7.length ? `${c7.length} fois · ${fmtKg(c7.reduce((a, c) => a + (+c.min || 0), 0))} min` : 'aucun'}</b></div>`; })()}
    ${pts.length >= 3 ? lineChart(pts, { unit: 'kg', color: '#c9a961', neutral: true, height: 90 }) : ''}
  </div>`;
}
// ------------------------------------------------------------------ Poids : la courbe des pesées
function viewWeight() {
  const ws = (S.measures || []).filter(m => +m.weight > 0).sort((a, b) => new Date(a.date) - new Date(b.date));
  const per = ui.wPeriod || 30;
  const inP = ws.filter(m => per === 'all' || Date.now() - new Date(m.date) < per * 864e5);
  const last = ws.at(-1), prev = ws.at(-2);
  const avgOf = (a, b) => { const v = ws.filter(m => { const d = Date.now() - new Date(m.date); return d >= a * 864e5 && d < b * 864e5; }).map(m => +m.weight); return v.length ? v.reduce((x, y) => x + y, 0) / v.length : null; };
  const a7 = avgOf(0, 7), p7 = avgOf(7, 14);
  const sg = (v, u = ' kg') => v == null ? '' : `<i class="${v <= 0 ? 'up' : 'down'}">${v > 0 ? '+' : v < 0 ? '−' : ''}${fmtKg(Math.round(Math.abs(v) * 100) / 100)}${u}</i>`;
  const vals = inP.map(m => +m.weight);
  const c = finishedSessions(S).filter(x => per === 'all' || Date.now() - new Date(x.start) < per * 864e5).flatMap(x => x.cardio || []);
  const dDay = d => new Date(d).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  return `<header class="top"><a class="back" data-a="back">‹</a><h1>Poids</h1></header>
  <div class="card wbig">
    <div class="kicker">Dernière pesée, ${last ? dDay(last.date) : '–'}</div>
    <div class="bfbig">${last ? fmtKg(last.weight) : '–'}<span>kg</span> ${last && prev ? sg(+last.weight - +prev.weight) : ''}</div>
    ${last && prev ? `<div class="muted small">par rapport au ${dDay(prev.date)} (${fmtKg(prev.weight)} kg)</div>` : ''}
    <div class="stats4">
      <div><b>${a7 != null ? fmtKg(Math.round(a7 * 10) / 10) : '–'}</b><span>moy. 7 jours</span></div>
      <div><b>${a7 != null && p7 != null ? sg(a7 - p7, '') : '–'}</b><span>vs sem. d'avant</span></div>
      <div><b>${vals.length ? fmtKg(Math.min(...vals)) : '–'}</b><span>min</span></div>
      <div><b>${vals.length ? fmtKg(Math.max(...vals)) : '–'}</b><span>max</span></div>
    </div>
  </div>
  <div class="card">
    <div class="seg wide">${[[7, '7 j'], [30, '30 j'], [90, '3 mois'], ['all', 'Tout']].map(([k, n]) => `<button class="${per === k ? 'on' : ''}" data-a="wPer" data-v="${k}">${n}</button>`).join('')}</div>
    ${lineChart(inP.map(m => ({ x: m.date, y: +m.weight })), { unit: 'kg', color: '#c9a961', neutral: true, height: 200 })}
    ${inP.length >= 2 ? `<p class="small">Sur la période : <b>${fmtKg(inP[0].weight)} → ${fmtKg(inP.at(-1).weight)} kg</b> ${sg(+inP.at(-1).weight - +inP[0].weight)} · 🫀 cardio ${c.length ? `${c.length} fois, ${fmtKg(c.reduce((a, x) => a + (+x.min || 0), 0))} min` : 'aucun'}</p>` : ''}
    <p class="muted small">Le poids du matin bouge facilement de 0,5 à 1 kg d'un jour à l'autre (eau, sel, repas). Fie-toi surtout à la moyenne sur 7 jours.</p>
  </div>
  <div class="card"><b>Toutes les pesées</b><div class="muted small">Glisse une ligne sur le côté pour la supprimer.</div>
    ${ws.slice().reverse().map((m, i, r) => { const pv = r[i + 1]; return `<div class="swp"><i class="swl">🗑 Supprimer</i><i class="swr">Supprimer 🗑</i><div class="wl row sb" data-swipe="wDel" data-id="${m.id}"><span>${dDay(m.date)}</span><span><b>${fmtKg(m.weight)} kg</b> ${pv ? sg(+m.weight - +pv.weight) : ''}</span></div></div>`; }).join('') || '<p class="muted small">Aucune pesée pour l\'instant : note ton poids sur l\'accueil.</p>'}
  </div>
  <a class="card li-card" href="#/measures">📏 <b>Mensurations</b><div class="muted small">À part, une fois par mois, quand tu veux : tours de taille, bras… et masse grasse estimée.</div></a>`;
}

function viewMeasures() {
  const all = [...(S.measures || [])].sort((a, b) => new Date(b.date) - new Date(a.date));
  const full = all.filter(isFull);
  const height = +S.settings.height || null;
  const weightNear = d => { const w = all.filter(m => +m.weight > 0).sort((a, b) => Math.abs(new Date(a.date) - new Date(d)) - Math.abs(new Date(b.date) - new Date(d)))[0]; return w ? +w.weight : null; };
  const cur = full[0], prev = full[1];
  const A = cur ? analyse(cur, height, weightNear(cur.date)) : null, P = prev ? analyse(prev, height, weightNear(prev.date)) : null;
  const delta = (a, b, u, inv) => a == null || b == null ? '' : `<i class="${(a - b) * (inv ? -1 : 1) <= 0 ? 'up' : 'down'}">${a - b >= 0 ? '+' : ''}${fmtKg(Math.round((a - b) * 10) / 10)}${u}</i>`;
  const today = new Date(); const iso = new Date(today - today.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  const todayW = all.find(m => +m.weight > 0 && sameDay(m.date, Date.now()));
  const cat = A ? bfCategory(A.bf) : null, wc = A ? whtrCategory(A.whtr) : null;
  const metric = ui.mMetric || 'bf';
  const series = metric === 'bf' ? full.map(m => ({ x: m.date, y: analyse(m, height, weightNear(m.date)).bf })).filter(p => p.y != null)
    : metric === 'weight' ? all.filter(m => +m.weight > 0).map(m => ({ x: m.date, y: +m.weight }))
    : all.filter(m => +m[metric] > 0).map(m => ({ x: m.date, y: +m[metric] }));
  return `<header class="top"><a class="back" data-a="back">‹</a><h1>Mensurations</h1></header>
  ${A ? `<div class="card bfcard">
    <div class="kicker">Masse grasse estimée, ${new Date(cur.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</div>
    ${A.bf != null ? `<div class="bfbig">${fmtKg(A.bf)}<span>%</span> ${P ? delta(A.bf, P.bf, ' pt') : ''}</div>
    <div><span class="tag ${cat[2]}">${cat[0]}</span> <span class="muted small">${cat[1]}</span></div>
    <div class="bfscale"><div class="bfz" style="--l:0;--w:${6 / 35 * 100}%"></div><div class="bfz a" style="--l:${6 / 35 * 100}%;--w:${8 / 35 * 100}%"></div><div class="bfz f" style="--l:${14 / 35 * 100}%;--w:${4 / 35 * 100}%"></div><div class="bfz m" style="--l:${18 / 35 * 100}%;--w:${7 / 35 * 100}%"></div><div class="bfz h" style="--l:${25 / 35 * 100}%;--w:${10 / 35 * 100}%"></div><b style="left:${Math.min(100, A.bf / 35 * 100)}%"></b></div>
    <div class="bfleg"><span>6</span><span>14</span><span>18</span><span>25 %</span></div>` : `<p class="muted">Indique ta taille dans la fiche ci-dessous pour calculer la masse grasse.</p>`}
    <div class="stats4">
      <div><b>${A.weight ? fmtKg(A.weight) : '–'}</b><span>poids kg</span></div>
      <div><b>${A.fat != null ? fmtKg(A.fat) : '–'}</b><span>gras kg ${P ? delta(A.fat, P.fat, '') : ''}</span></div>
      <div><b>${A.lean != null ? fmtKg(A.lean) : '–'}</b><span>maigre kg ${P ? delta(A.lean, P.lean, '', true) : ''}</span></div>
      <div><b>${A.whtr != null ? fmtKg(A.whtr) : '–'}</b><span>taille/hauteur</span></div>
    </div>
    ${wc ? `<p class="small">Rapport tour de ventre / taille : <span class="tag ${wc[1]}">${wc[0]}</span> <span class="muted">(repère santé : rester sous 0,5)</span></p>` : ''}
    <p class="muted small">Méthode US Navy (Hodgdon et Beckett, 1984) : cou, tour de ventre au nombril et taille. Marge d'erreur d'environ 3 à 4 points par rapport à un scanner DEXA, mais très fiable pour <b>suivre l'évolution</b> si tu mesures toujours de la même façon.${A.dod != null && A.navy != null ? ` Deuxième estimation (méthode de l'armée américaine 2023, ventre + poids) : ${fmtKg(A.dod)} %.` : ''}</p>
  </div>` : `<div class="card info"><b>Première fiche de mensurations</b><p class="small">Remplis la fiche une fois par mois. Avec le cou, le tour de ventre et ta taille, l'app estime ton taux de masse grasse, ta masse grasse et ta masse maigre en kg.</p></div>`}
  <div class="card ${monthlyDue(S) ? 'hl' : ''}">
    <div class="row sb"><b>${monthlyDue(S) ? '📏 Fiche du mois à remplir' : '✔ Fiche du mois remplie'}</b></div>
    <details class="howto"><summary>Les règles pour bien mesurer</summary><ul>${GENERAL_RULES.map(r => `<li>${r}</li>`).join('')}</ul></details>
    <form id="mform">
      <div class="grid2"><label>Date<input type="date" name="date" value="${iso}"></label>
      <label>Ta taille (cm)<input name="height" inputmode="decimal" value="${height || ''}" placeholder="ex. 178"></label></div>
      <label>Poids (kg)<input name="weight" inputmode="decimal" value="${todayW ? fmtKg(todayW.weight) : ''}" placeholder="${all.find(m => +m.weight > 0) ? fmtKg(all.find(m => +m.weight > 0).weight) : 'kg'}"></label>
      ${MEASURES.map(([k, n, bf, how]) => `<div class="mrow">
        <label>${n}${bf ? ' <span class="tag ok">masse grasse</span>' : ''}<input name="${k}" inputmode="decimal" placeholder="${cur && cur[k] ? fmtKg(cur[k]) + ' la dernière fois' : 'cm'}"></label>
        <details class="howto"><summary>Comment mesurer</summary><p>${how}</p></details></div>`).join('')}
      <input name="note" placeholder="Note (conditions, heure…)">
      <button class="btn big glow" type="button" data-a="mSave">Enregistrer la fiche</button>
    </form>
    <a class="btn ghost" href="#/photos" style="display:block;margin-top:4px">📸 Puis les photos du mois (face, profil, dos)</a>
  </div>
  <div class="card"><b>Rappel chaque mois</b>
    <p class="muted small">L'app te le rappelle sur l'accueil (et par notification à l'ouverture) tant que la fiche du mois n'est pas remplie. Pour une alarme même app fermée, ajoute le rappel à ton Calendrier iPhone : le 1er de chaque mois à 8 h.</p>
    <a class="btn sm" href="assets/rappel-mensurations.ics" target="_blank" rel="noopener">📅 Ajouter au Calendrier</a></div>
  <div class="card"><div class="row sb"><b>Évolution</b>
    <select data-f="mm.metric" style="width:auto">${[['bf', 'Masse grasse %'], ['weight', 'Poids'], ...MEASURES.map(([k, n]) => [k, n])].map(([k, n]) => `<option value="${k}" ${metric === k ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
    ${lineChart(series, { unit: metric === 'bf' ? '%' : metric === 'weight' ? 'kg' : 'cm', color: '#c9a961', neutral: true })}</div>
  <div class="card"><b>Fiches précédentes</b>${full.length ? full.map(m => { const x = analyse(m, height, weightNear(m.date)); return `<details class="mhist"><summary class="row sb small"><span>${new Date(m.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</span><span>${x.bf != null ? fmtKg(x.bf) + ' %' : ''} · ventre ${fmtKg(m.waist)} cm</span></summary>
      ${MEASURES.filter(([k]) => +m[k] > 0).map(([k, n]) => `<div class="row sb small"><span class="muted">${n}</span><span>${fmtKg(m[k])} cm</span></div>`).join('')}${m.note ? `<div class="muted small">${esc(m.note)}</div>` : ''}
      <button class="btn sm ghost" data-a="mDel" data-id="${m.id}">Supprimer cette fiche</button></details>`; }).join('') : '<p class="muted small">Aucune fiche pour l\'instant.</p>'}</div>`;
}

// ------------------------------------------------------------------ Photos de suivi
ui.photoPose = 'face'; ui.cam = { facing: 'environment', ghost: true, timer: 10 };
function viewPhotos() {
  return `<header class="top"><a href="#/more" class="back">‹</a><h1>Photos</h1></header>
  <div class="card">
    <div class="kicker">Photos du mois</div>
    <p class="small muted">Prends les 3 poses le même jour que tes mensurations. Les photos restent uniquement sur ce téléphone.</p>
    <details class="howto"><summary>Les règles pour des photos comparables</summary><ul>${PHOTO_RULES.map(r => `<li>${r}</li>`).join('')}</ul></details>
    <div class="poses">${POSES.map(([k, n]) => `<div class="pose"><a class="btn" href="#/photo-cam/${k}">📸 ${n}</a>
      <label class="small">ou importer<input type="file" accept="image/*" data-pose="${k}" class="phfile" hidden></label></div>`).join('')}</div>
  </div>
  <div id="ph"><p class="muted small center">Chargement des photos…</p></div>`;
}
async function fillPhotos() {
  const el = document.getElementById('ph'); if (!el) return;
  let list = [];
  try { list = await listPhotos(); } catch (e) { el.innerHTML = '<p class="muted">Stockage des photos indisponible.</p>'; return; }
  if (!document.getElementById('ph')) return;
  (fillPhotos.urls || []).forEach(u => URL.revokeObjectURL(u)); fillPhotos.urls = [];
  const url = p => { const u = URL.createObjectURL(p.blob); fillPhotos.urls.push(u); return u; };
  const pose = ui.photoPose;
  const mine = list.filter(p => p.pose === pose);
  const dl = d => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  const a = mine.find(p => p.id === ui.cmpA) || mine[0], b = mine.find(p => p.id === ui.cmpB) || mine[mine.length - 1];
  const opts = sel => mine.map(p => `<option value="${p.id}" ${sel && p.id === sel.id ? 'selected' : ''}>${dl(p.date)}</option>`).join('');
  const days = Math.round((new Date(b?.date) - new Date(a?.date)) / 864e5);
  el.innerHTML = `<div class="card">
    <div class="row sb"><b>Comparer</b></div>
    <div class="seg wide">${POSES.map(([k, n]) => `<button class="${pose === k ? 'on' : ''}" data-a="phPose" data-v="${k}">${n}</button>`).join('')}</div>
    ${mine.length >= 2 ? `<div class="grid2"><label>Avant<select data-f="ph.a">${opts(a)}</select></label><label>Après<select data-f="ph.b">${opts(b)}</select></label></div>
      <div class="cmp" style="--x:50%"><img src="${url(b)}" alt=""><div class="cmp-a"><img src="${url(a)}" alt=""></div><div class="cmp-h"></div>
        <span class="cmp-l">${dl(a.date)}</span><span class="cmp-r">${dl(b.date)}</span></div>
      <p class="muted small center">Glisse le doigt sur la photo · ${days} jours d'écart</p>`
    : `<p class="muted small">${mine.length ? 'Encore une photo de cette pose (le mois prochain) pour comparer.' : 'Aucune photo de cette pose pour l\'instant.'}</p>`}
  </div>
  <div class="card"><b>Toutes les photos</b>${list.length ? Object.entries(list.reduce((g, p) => { const k = new Date(p.date).toDateString(); (g[k] ||= []).push(p); return g; }, {})).reverse().map(([, ps]) => `<div class="kicker" style="margin-top:10px">${dl(ps[0].date)}</div>
    <div class="thumbs">${ps.map(p => `<div class="thumb"><img src="${url(p)}" alt=""><span>${POSES.find(x => x[0] === p.pose)?.[1] || ''}</span><button data-a="phDel" data-id="${p.id}">✕</button></div>`).join('')}</div>`).join('') : '<p class="muted small">Aucune photo.</p>'}
  <p class="muted small">Pense à les garder aussi dans ta photothèque : maintiens le doigt sur une photo puis « Enregistrer ». La sauvegarde (Réglages) ne contient pas les photos.</p></div>`;
}
function cmpMove(e) {
  const c = e.target.closest('.cmp'); if (!c) return;
  const r = c.getBoundingClientRect();
  c.style.setProperty('--x', Math.max(0, Math.min(100, (e.clientX - r.left) / r.width * 100)) + '%');
}
let cmpDrag = false;
document.addEventListener('pointerdown', e => { if (e.target.closest('.cmp')) { cmpDrag = true; cmpMove(e); } });
document.addEventListener('pointermove', e => { if (cmpDrag) cmpMove(e); });
document.addEventListener('pointerup', () => { cmpDrag = false; });
document.addEventListener('change', async e => {
  const f = e.target.closest('.phfile'); if (!f || !f.files[0]) return;
  try { const blob = await fileToJpeg(f.files[0]); await addPhoto({ id: uid(), date: new Date().toISOString(), pose: f.dataset.pose, blob }); toast('Photo ajoutée ✔'); fillPhotos(); }
  catch (err) { info('Impossible de lire cette photo.'); }
});

function viewPhotoCam(pose) {
  const P = POSES.find(p => p[0] === pose) || POSES[0];
  const c = ui.cam;
  return `<div class="cam ${c.facing === 'user' ? 'mirror' : ''}">
    <div class="cam-top"><a href="#/photos" class="back">‹</a><div><b>${P[1]}</b><div class="small">${P[2]}</div></div></div>
    <div class="viewport">
      <video playsinline muted autoplay></video>
      <img class="ghost" alt="" hidden>
      <div class="guides"><i class="gt"></i><i class="gb"></i><i class="gc"></i><span class="lt">haut de la tête</span><span class="lb">pieds</span></div>
      <div class="count" hidden></div>
      <div class="camerr" hidden></div>
    </div>
    <div class="cam-bar">
      <button data-a="camFlip">⟲<span>caméra</span></button>
      <button data-a="camGhost" class="${c.ghost ? 'on' : ''}">◐<span>calque</span></button>
      <button data-a="camTimer">${c.timer ? c.timer + ' s' : 'off'}<span>retardateur</span></button>
      <button class="shoot" data-a="camShoot" data-pose="${P[0]}" aria-label="Prendre la photo"></button>
    </div>
    <div class="cam-steps">${POSES.map(([k, n]) => `<a href="#/photo-cam/${k}" class="${k === P[0] ? 'on' : ''}">${n}</a>`).join('')}</div>
  </div>`;
}
async function initCam(pose) {
  const root = main.querySelector('.cam'); if (!root) return;
  const video = root.querySelector('video'), ghost = root.querySelector('.ghost');
  try {
    const last = (await listPhotos()).filter(p => p.pose === pose).pop();
    if (last) { if (initCam.u) URL.revokeObjectURL(initCam.u); initCam.u = URL.createObjectURL(last.blob); ghost.src = initCam.u; ghost.hidden = !ui.cam.ghost; }
  } catch (e) { /* pas de calque */ }
  try { await startCam(video, ui.cam.facing); }
  catch (e) {
    const er = root.querySelector('.camerr'); er.hidden = false;
    er.innerHTML = `<p>Caméra indisponible (autorise l'appareil photo pour l'app dans Réglages iOS).</p><label class="btn">Prendre avec l'appareil photo iPhone<input type="file" accept="image/*" capture="environment" data-pose="${pose}" class="phfile" hidden></label>`;
  }
}

// ------------------------------------------------------------------ Bibliothèque
function filterExercises(q, muscle, equip) {
  const nq = slug(q || '');
  return allExercises(S).filter(e => (!nq || slug(e.name).includes(nq)) && (!muscle || e.primary.includes(muscle) || e.secondary.includes(muscle)) && (!equip || e.equip === equip))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}
function filtersHTML(prefix, q, muscle, equip) {
  return `<input type="search" data-f="${prefix}.q" value="${esc(q)}" placeholder="Rechercher un exercice…">
  <div class="row"><select data-f="${prefix}.muscle"><option value="">Tous les muscles</option>${Object.entries(MUSCLES).map(([k, n]) => `<option value="${k}" ${muscle === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
  ${prefix === 'lib' ? `<select data-f="lib.equip"><option value="">Tout matériel</option>${Object.entries(EQUIPMENT).map(([k, n]) => `<option value="${k}" ${equip === k ? 'selected' : ''}>${n}</option>`).join('')}</select>` : ''}</div>`;
}
function viewLibrary() {
  return `<header class="top"><a href="#/more" class="back">‹</a><h1>Exercices</h1><span class="muted small">${allExercises(S).length}</span></header>
  <a class="btn" href="#/exercise-edit/new">+ Créer un exercice</a>
  ${filtersHTML('lib', ui.libQ, ui.libMuscle, ui.libEquip)}
  <div id="liblist"></div>`;
}
function renderLibList() {
  const el = document.getElementById('liblist'); if (!el) return;
  const list = filterExercises(ui.libQ, ui.libMuscle, ui.libEquip);
  el.innerHTML = `<p class="muted small">${list.length} résultat(s)</p>` + list.map(e => `<div class="li pkrow"><a class="pkt" href="#/exercise/${e.id}"><b>${esc(e.name)}</b>${e.custom ? ' <span class="tag">perso</span>' : ''}<div class="muted small">${muscleNames(e.primary)} · ${EQUIPMENT[e.equip] || ''}</div></a>${S.active ? `<button class="pkadd" data-a="libAdd" data-id="${e.id}">＋ Ajouter</button>` : ''}</div>`).join('');
}
function viewExercise(id) {
  const e = findExercise(S, id);
  const hist = [];
  for (const s of finishedSessions(S)) for (const ex of s.exercises) if (ex.exId === id && doneWork(ex).length) hist.push({ s, sets: doneWork(ex) });
  hist.reverse(); // du plus ancien au plus récent
  const pts = hist.map(h => ({
    x: h.s.start,
    e: Math.max(...h.sets.map(x => e1rm(+x.kg, +x.reps))),
    kg: Math.max(...h.sets.map(x => +x.kg || 0)),
    vol: h.sets.reduce((a, x) => a + (+x.kg || 0) * (+x.reps || 0), 0),
  }));
  const metric = ui.exMetric || 'e';
  const best = pts.length ? pts.reduce((b, p) => p.e > b.e ? p : b) : null;
  const heaviest = pts.length ? pts.reduce((b, p) => p.kg > b.kg ? p : b) : null;
  const q = encodeURIComponent(`${e.name} technique exécution`);
  return `<header class="top"><a class="back" data-a="back">‹</a><h1 class="sm">${esc(e.name)}</h1></header>
  ${S.active && !S.active.exercises.some(x => x.exId === id) ? `<button class="btn" data-a="libAdd" data-id="${id}">＋ Ajouter à la séance en cours</button>` : ''}
  <div class="card"><div>Matériel : <b>${EQUIPMENT[e.equip] || '–'}</b></div><div>Principaux : <b>${muscleNames(e.primary) || '–'}</b></div><div>Secondaires : ${muscleNames(e.secondary) || '–'}</div>
  ${e.custom ? `<div class="row"><a class="btn sm ghost" href="#/exercise-edit/${e.id}">Modifier</a><button class="btn sm ghost danger" data-a="exCustomDel" data-id="${e.id}">Supprimer</button></div>` : ''}</div>
  <div class="card"><b>Progression</b>
    <div class="seg wide">${[['e', '1RM estimé'], ['kg', 'Charge max'], ['vol', 'Volume']].map(([k, n]) => `<button class="${metric === k ? 'on' : ''}" data-a="exMetric" data-v="${k}">${n}</button>`).join('')}</div>
    ${lineChart(pts.map(p => ({ x: p.x, y: metric === 'e' ? Math.round(p.e * 10) / 10 : p[metric] })), { unit: 'kg', color: metric === 'vol' ? '#c21217' : '#c9a961' })}
    ${best ? `<div class="stats4"><div><b>${fmtKg(Math.round(best.e * 10) / 10)}</b><span>meilleur 1RM est.</span></div><div><b>${fmtKg(heaviest.kg)}</b><span>charge max</span></div><div><b>${pts.length}</b><span>séances</span></div><div><b>${fmtDate(pts[pts.length - 1].x).split(' ')[1]}</b><span>dernière fois</span></div></div>` : ''}
    <p class="muted small">1RM estimé = charge × (1 + reps / 30), formule d'Epley : une estimation, pas un vrai maximum.</p>
  </div>
  <a class="card li-card" href="https://www.youtube.com/results?search_query=${q}" target="_blank" rel="noopener">▶️ <b>Voir la technique</b><div class="muted small">Recherche vidéo sur YouTube</div></a>
  <div class="card"><b>Historique</b>${hist.length ? [...hist].reverse().map(h => `<div class="row sb small"><span>${fmtDT(h.s.start)}</span><span>${h.sets.map(x => `${fmtKg(x.kg)}×${x.reps}`).join(' · ')}</span></div>`).join('') : '<p class="muted small">Jamais fait.</p>'}</div>`;
}
function viewExerciseEdit(id) {
  const e = id && id !== 'new' ? S.customExercises.find(x => x.id === id) : { name: '', equip: 'M', primary: [], secondary: [] };
  if (!e) return '<p>Exercice introuvable.</p>';
  const box = (name, list) => Object.entries(MUSCLES).map(([k, n]) => `<label class="chk"><input type="checkbox" name="${name}" value="${k}" ${list.includes(k) ? 'checked' : ''}> ${n}</label>`).join('');
  return `<header class="top"><a href="#/library" class="back">‹</a><h1>${id === 'new' ? 'Nouvel exercice' : 'Modifier'}</h1></header>
  <form id="exform" class="card">
    <label>Nom<input name="name" value="${esc(e.name)}" required></label>
    <label>Mesure<select name="mode"><option value="reps" ${e.mode !== 'time' ? 'selected' : ''}>Charge × répétitions</option><option value="time" ${e.mode === 'time' ? 'selected' : ''}>Charge × durée (secondes)</option></select></label>
    <label>Matériel<select name="equip">${Object.entries(EQUIPMENT).map(([k, n]) => `<option value="${k}" ${e.equip === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <fieldset><legend>Muscles principaux</legend><div class="grid2">${box('primary', e.primary)}</div></fieldset>
    <fieldset><legend>Muscles secondaires</legend><div class="grid2">${box('secondary', e.secondary)}</div></fieldset>
    <button class="btn big" type="button" data-a="exSave" data-id="${id}">Enregistrer</button>
  </form>`;
}

// ------------------------------------------------------------------ Récap
function recapPeriod() {
  const now = new Date(), r = ui.recapRange;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  if (r === 'month') return [new Date(now.getFullYear(), now.getMonth(), 1), tomorrow, 'mois en cours'];
  if (r === 'prev') return [new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 1), 'mois précédent'];
  if (r === 'all') return [new Date(2000, 0, 1), tomorrow, 'tout l\'historique'];
  const d = +r;
  return [new Date(tomorrow - d * 864e5), tomorrow, `${d} derniers jours`];
}
function viewRecap() {
  const [from, to, label] = recapPeriod();
  const txt = recapText(S, from, to, label);
  return `<header class="top"><a href="#/more" class="back">‹</a><h1>Récap</h1></header>
  <p class="muted small">Copie ce texte et colle-le à Claude pour l'analyse.</p>
  <select data-f="recap.range">${[['30', '30 derniers jours'], ['month', 'Mois en cours'], ['prev', 'Mois précédent'], ['7', '7 derniers jours'], ['90', '90 derniers jours'], ['all', 'Tout']].map(([k, n]) => `<option value="${k}" ${ui.recapRange === k ? 'selected' : ''}>${n}</option>`).join('')}</select>
  <div class="row"><button class="btn" data-a="recapCopy">Copier</button><button class="btn ghost" data-a="recapShare">Partager</button><button class="btn ghost" data-a="recapDownload">Fichier .txt</button></div>
  <textarea id="recap" class="recap" readonly>${esc(txt)}</textarea>`;
}

// ------------------------------------------------------------------ Plus / réglages
function viewTrophies() {
  const tr = computeTrophies(S);
  const streak = weekStreak(S, 4);
  return `<header class="top"><a href="#/more" class="back">‹</a><h1>Trophées</h1></header>
  <div class="card streak-card"><div class="flame">🔥</div><div><div class="big-n">${streak.current}</div><div class="muted small">semaine(s) d'affilée à 4 séances ou plus · record ${streak.best}</div></div></div>
  <div class="trophies">${tr.map(t => `<div class="trophy ${t.level ? 'got' : ''}" style="--c:${t.tier ? t.tier.color : '#2e281f'}">
    <div class="medal">${t.icon}</div>
    <b>${esc(t.name)}</b>
    <div class="tier">${t.tier ? t.tier.name : 'À débloquer'}</div>
    <div class="pips">${[0, 1, 2, 3, 4].map(i => `<i class="${i < t.level ? 'on' : ''}" style="--c:${TIERS[i].color}"></i>`).join('')}</div>
    <div class="tbar"><div style="width:${Math.round(Math.min(1, t.progress) * 100)}%"></div></div>
    <div class="muted small">${fmtKg(t.value)} ${esc(t.unit)}${t.next ? ` · prochain : ${t.next}` : ' · max atteint'}</div>
  </div>`).join('')}</div>
  <p class="muted small center">Bronze → Argent → Or → Platine → Diamant. Tout est calculé à partir de ton historique.</p>`;
}
function viewMore() {
  const tr = computeTrophies(S), got = tr.reduce((a, t) => a + t.level, 0);
  return `<header class="top"><h1>Plus</h1></header>
  <a class="card li-card" href="#/trophies"><b>🏅 Trophées</b><div class="muted small">${got} / ${tr.length * 5} paliers débloqués</div></a>
  <a class="card li-card" href="#/recap"><b>📋 Récap pour Claude</b><div class="muted small">Texte à copier pour analyser un mois de séances</div></a>
  <a class="card li-card" href="#/weight"><b>⚖️ Poids</b><div class="muted small">Courbe de tes pesées du matin, moyenne 7 jours, historique</div></a>
  <a class="card li-card" href="#/measures"><b>📏 Mensurations</b><div class="muted small">Fiche mensuelle guidée, masse grasse estimée, courbes</div></a>
  <a class="card li-card" href="#/photos"><b>📸 Photos de suivi</b><div class="muted small">Face, profil, dos avec cadrage, et comparaison avant / après</div></a>
  <a class="card li-card" href="#/library"><b>📚 Bibliothèque d'exercices</b><div class="muted small">${allExercises(S).length} exercices · créer les tiens</div></a>
  <a class="card li-card" href="#/settings"><b>⚙️ Réglages</b><div class="muted small">Objectif, cibles de volume, notifications, sauvegarde</div></a>`;
}
function viewSettings() {
  const st = S.settings;
  const notifState = !('Notification' in window) ? 'non disponible ici (installe l\'app sur l\'écran d\'accueil)' : Notification.permission === 'granted' ? (st.notifications ? 'activées' : 'autorisées mais coupées') : Notification.permission === 'denied' ? 'refusées dans les réglages iOS' : 'pas encore autorisées';
  return `<header class="top"><a href="#/more" class="back">‹</a><h1>Réglages</h1></header>
  <div class="card">
    <label>Objectif<select data-f="st.goal">${[['recomposition', 'Recomposition'], ['masse', 'Prise de masse'], ['seche', 'Sèche'], ['force', 'Force']].map(([k, n]) => `<option value="${k}" ${st.goal === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>Plus petit écart de charge (kg) — pour les conseils<input inputmode="decimal" data-f="st.step" value="${st.step}"></label>
    <label>Pas des boutons − / + de la charge (kg)<input inputmode="decimal" data-f="st.kgButtonStep" value="${st.kgButtonStep ?? 1}"></label>
    <label>Repos entre les séries (lancé tout seul après chaque série)<select data-f="st.rest">${[45, 60, 75, 90, 105, 120, 150, 180].map(v => `<option value="${v}" ${(+st.rest || 90) === v ? 'selected' : ''}>${fmtRest(v)}</option>`).join('')}</select></label>
    <label>Shaker pris après chaque séance (compté tout seul, envoyé dans le récap)<textarea rows="2" data-f="st.shaker">${esc(st.shaker || '')}</textarea></label>
    <label class="chk"><input type="checkbox" data-f="st.bigTimer" ${st.bigTimer ? 'checked' : ''}> Afficher le grand minuteur en plein écran après chaque série (sinon, il tourne en petit en bas)</label>
    <label>Séries indirectes (muscles secondaires)<select data-f="st.secondaryWeight">${[[0, 'Non comptées'], [0.5, 'Comptent pour ½'], [1, 'Comptent pour 1']].map(([k, n]) => `<option value="${k}" ${st.secondaryWeight == k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
    <label>Ta taille (cm) — pour la masse grasse<input inputmode="decimal" data-f="st.height" value="${st.height || ''}" placeholder="ex. 178"></label>
    <label>Début de semaine<select data-f="st.weekStart"><option value="1" ${st.weekStart == 1 ? 'selected' : ''}>Lundi</option><option value="0" ${st.weekStart == 0 ? 'selected' : ''}>Dimanche</option></select></label>
    <label class="chk"><input type="checkbox" data-f="st.autoWarmup" ${st.autoWarmup ? 'checked' : ''}> Ajouter une série d'échauffement à chaque exercice</label>
    <label class="chk"><input type="checkbox" data-f="st.restRule" ${st.restRule !== false ? 'checked' : ''}> Imposer les jours de repos (muscles pas récupérés, trop de jours d'affilée, perfs en baisse)</label>
    <label>Jours d'entraînement d'affilée maximum<input inputmode="numeric" data-f="st.maxStreak" value="${st.maxStreak || 6}"></label>
    <label class="chk"><input type="checkbox" data-f="st.wakeLock" ${st.wakeLock ? 'checked' : ''}> Garder l'écran allumé pendant la séance</label>
  </div>
  <div class="card"><b>Fourchettes de répétitions</b>
    <p class="muted small">Utilisées pour les nouveaux exercices et par le bouton ci-dessous. Selon les études, de 6 à 30 reps on gagne autant de muscle si la série finit près de l'échec (1 à 3 reps en réserve) : choisis la fourchette que tu préfères.</p>
    ${[['comp', 'Polyarticulaires (développés, rowings, squats…)'], ['iso', 'Isolation (curls, élévations, extensions…)']].map(([k, n]) => `<div class="tg"><span>${n}</span><input inputmode="numeric" data-f="rr.${k}_0" value="${(st.repRange || {})[k]?.[0] ?? ''}"><input inputmode="numeric" data-f="rr.${k}_1" value="${(st.repRange || {})[k]?.[1] ?? ''}"></div>`).join('')}
    <button class="btn sm ghost" data-a="applyRR">Appliquer à tous mes programmes</button></div>
  <div class="card"><b>Notification de fin de repos</b><p class="muted small">État : ${notifState}. Elle s'affiche quand l'app est ouverte. Écran verrouillé, iOS met l'app en pause : la notification n'arrive qu'en rouvrant l'app (un petit serveur sera nécessaire pour ça).</p>
    <div class="row"><button class="btn sm" data-a="notifOn">Activer</button><button class="btn sm ghost" data-a="notifTest">Tester</button>${st.notifications ? '<button class="btn sm ghost" data-a="notifOff">Couper</button>' : ''}</div></div>
  <div class="card"><b>Cibles de volume (séries / semaine)</b>
    <div class="tg head"><span>Muscle</span><span>cible</span><span>max</span></div>
    ${Object.entries(MUSCLES).map(([m, n]) => `<div class="tg"><span>${n}</span><input inputmode="decimal" data-f="tg.0" data-m="${m}" value="${st.targets[m][0]}"><input inputmode="decimal" data-f="tg.1" data-m="${m}" value="${st.targets[m][1]}"></div>`).join('')}
  </div>
  <div class="card"><b>Sauvegarde</b><p class="muted small">Tes données sont uniquement sur ce téléphone. Exporte une sauvegarde régulièrement (Fichiers, iCloud Drive…).</p>
    <div class="row"><button class="btn sm" data-a="backup">Exporter</button><label class="btn sm ghost">Importer<input type="file" accept=".json,application/json" id="importfile" hidden></label></div>
    <button class="btn sm danger ghost" data-a="resetAll">Tout effacer</button></div>
  <p class="muted small center">Muscu v${window.APP_VERSION}</p>`;
}

// ------------------------------------------------------------------ Sélecteur d'exercice
function openPicker(cb, verb = 'Ajouter') {
  ui.onPick = cb; ui.pickVerb = verb; ui.pickQ = ''; ui.pickMuscle = '';
  modal.hidden = false;
  modal.innerHTML = `<div class="sheet"><div class="row sb"><b>Choisir un exercice</b><button class="btn sm ghost" data-a="pickClose">Fermer</button></div>
    ${filtersHTML('pick', '', '', '')}<button class="btn sm ghost" data-a="pickCreate">+ Créer un exercice</button><div id="picklist"></div></div>`;
  renderPickList();
}
function renderPickList() {
  const list = filterExercises(ui.pickQ, ui.pickMuscle, '');
  modal.querySelector('#picklist').innerHTML = list.slice(0, 200).map(e => `<div class="li pkrow" data-a="pick" data-id="${e.id}"><div class="pkt"><b>${esc(e.name)}</b><div class="muted small">${muscleNames(e.primary)} · ${EQUIPMENT[e.equip] || ''}</div></div><button class="pkadd" data-a="pick" data-id="${e.id}">＋ ${ui.pickVerb || 'Ajouter'}</button></div>`).join('') || '<p class="muted small">Aucun exercice trouvé. Crée-le avec le bouton ci-dessus.</p>';
}
function addToSession(id, stay) {
  if (!S.active) return;
  const ex = sessionExercise({ exId: id, note: '', sets: [1, 2, 3].map(() => defaultTarget(S, id)) });
  S.active.exercises.push(ex); save();
  if (!stay) { toast(`✓ ${findExercise(S, id).name} ajouté à la séance`); go('#/session'); }
  render();
  const ei = S.active.exercises.length - 1; ui.exTog?.set(S.active.exercises[ei], true); render();
  setTimeout(() => document.getElementById('ex' + ei)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
}
// ------------------------------------------------------------------ Exercices de remplacement
// S.subs[idOriginal] = [ids des remplacements] : ceux créés ou choisis par l'utilisateur, rien de pré-rempli
const SUB_TYPES = ['M', 'P', 'H', 'B', 'C'];
function subOrig(st = ui.sub) { if (st.mode === 'prog') return prog(st.pid).exercises[st.pei].exId; const ex = S.active.exercises[st.ei]; return ex.remplace || ex.exId; }
function subKeep() { const n = modal.querySelector('#subname'); if (n && ui.sub) ui.sub.name = n.value; }
function subSheet(st) {
  ui.sub = st; const o = subOrig(st), on = findExercise(S, o), list = (S.subs?.[o] || []).filter(id => findExercise(S, id));
  const sess = st.mode === 'sess', ex = sess ? S.active.exercises[st.ei] : null;
  modal.hidden = false;
  modal.innerHTML = `<div class="sheet subsh"><div class="row sb"><b>${sess ? 'Remplacer' : 'Remplacements de'} « ${esc(on.name)} »</b><button class="btn sm ghost" data-a="pickClose">Fermer</button></div>
    <p class="muted small">${sess ? 'Le remplacement garde la place, les séries, les reps, le repos et le muscle visé. Sa progression est suivie à part, sans comparer ses charges à celles de l\'original.' : 'Prépare tes remplacements à l\'avance : pendant la séance, tu les choisiras dans la liste sans les retaper.'}</p>
    ${sess ? `<p class="sublbl">Raison <span>(facultatif)</span></p><div class="subchips">${Object.entries(SUB_REASONS).map(([k, n]) => `<button class="subchip ${st.raison === k ? 'on' : ''}" data-a="subRaison" data-v="${k}">${n.charAt(0).toUpperCase() + n.slice(1)}</button>`).join('')}</div>
    <label class="sublbl">Salle <span>(facultatif, pour toute la séance)</span><input data-f="salle.v" value="${esc(S.active.salle || '')}" placeholder="Nom de la salle"></label>` : ''}
    <p class="sublbl">Tes remplacements</p>
    ${list.length ? list.map(id => { const x = findExercise(S, id), cur = ex && ex.exId === id;
      return `<div class="subrow ${cur ? 'cur' : ''}"><div><b>${esc(x.name)}</b><small>${EQUIPMENT[x.equip] || ''}</small></div>${sess ? (cur ? '<span class="subok">✓ En cours</span>' : `<button class="btn sm" data-a="subPick" data-id="${id}">Choisir</button>`) : `<button class="subx" data-a="subDel" data-id="${id}" aria-label="Retirer">✕</button>`}</div>`; }).join('')
      : '<p class="muted small">Aucun pour l\'instant. Crée-le ci-dessous : il sera gardé pour la prochaine fois.</p>'}
    <p class="sublbl">Nouveau remplacement</p>
    <input id="subname" value="${esc(st.name || '')}" placeholder="Nom de l'exercice">
    <div class="subchips">${SUB_TYPES.map(k => `<button class="subchip ${st.type === k ? 'on' : ''}" data-a="subType" data-v="${k}">${EQUIPMENT[k]}</button>`).join('')}</div>
    <button class="btn" data-a="subCreate">${sess ? 'Créer et remplacer' : 'Créer'}</button>
    <button class="btn sm ghost" data-a="subLib">Choisir dans la bibliothèque</button>
    ${ex?.remplace && !ex.sets.some(x => x.done) ? `<button class="btn sm ghost" data-a="subRevert">Revenir à « ${esc(on.name)} »</button>` : ''}</div>`;
}
// Mémorise le remplacement pour cet exercice, et l'applique si on est en séance
function subUse(id, st = ui.sub) {
  ui.sub = st; const o = subOrig(st);
  if (id === o) return info('C\'est déjà l\'exercice original.');
  const list = ((S.subs ||= {})[o] ||= []); if (!list.includes(id)) list.push(id);
  if (st.mode === 'prog') { save(); render(); subSheet(st); return; }
  const A = S.active, ei = st.ei, ex = A.exercises[ei];
  let place = ex.remplace ? ex.place : (prog(A.programId)?.exercises.findIndex(x => x.exId === o) ?? -1);
  if (place == null || place < 0) place = ei;
  const meta = { remplace: o, place, ...(st.raison ? { raison: st.raison } : {}), ...(A.salle ? { salle: A.salle } : {}) };
  if (!ex.sets.some(x => x.done)) { // rien de validé : l'exercice prend la place de l'original, mêmes séries et cibles
    ex.exId = id; ['equip', 'uni', 'setup', 'raison', 'salle'].forEach(k => delete ex[k]);
    Object.assign(ex, lastSetup({ exId: id }), meta);
    ex.sets.forEach(x => { x.kg = ''; x.reps = ''; x.rpe = ''; delete x.Lkg; delete x.Lreps; x.lr = false; });
  } else { // séries déjà validées : elles restent sur l'original, le remplacement fait les séries restantes juste après
    const rest = ex.sets.filter(x => !x.done), lastW = [...ex.sets].reverse().find(x => x.type !== 'warmup');
    ex.sets = ex.sets.filter(x => x.done);
    A.exercises.splice(ei + 1, 0, { exId: id, ...lastSetup({ exId: id }), pnote: ex.pnote || '', optional: !!ex.optional, superset: !!ex.superset, note: '', ...meta,
      sets: rest.length ? rest : [makeSet('work', lastW ? lastW.target : defaultTarget(S, o))] });
    ex.superset = false;
  }
  closePicker(); save(); render(); toast(`⇄ ${findExercise(S, id).name} remplace ${findExercise(S, o).name}`);
}
function closePicker() { modal.hidden = true; modal.innerHTML = ''; ui.onPick = null; }

// ------------------------------------------------------------------ Actions
const prog = id => S.programs.find(p => p.id === id);
const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return; [arr[i], arr[j]] = [arr[j], arr[i]]; };

let shootBusy = false;
const actions = {
  dayTog() { ui.dayOpen = !ui.dayOpen; render(); if (ui.dayOpen) scrollTo({ top: 0, behavior: 'smooth' }); },
  hpSel(el) { const id = el.dataset.pid; ui.hpOpen = !(ui.hpOpen && ui.hp === id); ui.hp = id; ui.hx = null; render(); },
  hxSel(el) { ui.hx = el.dataset.ex || null; render(); if (ui.hx) document.querySelector('.pg-card')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); },
  ci(el) { ui.checkin[el.dataset.k] = +el.dataset.v; render(); },
  hbInfo(el) { const h = HABITS.find(x => x.id === el.dataset.id); if (h) info(`${h.icon} ${h.name} : ${h.why}`); },
  hbAdd(el) {
    const k = localDay(new Date()), d = ((S.days ||= {})[k] ||= {});
    d[el.dataset.id] = Math.max(0, Math.round(((+d[el.dataset.id] || 0) + +el.dataset.v) * 100) / 100); save(); render();
  },
  hbCheck(el) { const k = localDay(new Date()), d = ((S.days ||= {})[k] ||= {}); d[el.dataset.id] = !d[el.dataset.id]; save(); render(); },
  hbEdit(el) {
    const h = habitList(S).find(x => x.id === el.dataset.id); if (!h) return;
    const k = localDay(new Date()), v = S.days?.[k]?.[h.id] || 0;
    modal.hidden = false;
    modal.innerHTML = `<div class="sheet"><div class="row sb"><b>${h.icon} ${h.name} aujourd'hui</b><button class="btn sm ghost" data-a="pickClose">Fermer</button></div>
      <div class="hbe"><input id="hbval" inputmode="decimal" value="${v ? fmtKg(v) : ''}" placeholder="0"><span>${h.unit}</span></div>
      <p class="muted small">Objectif : ${fmtN(h.goal, h.dec)} ${h.unit}. ${h.why}</p>
      <button class="btn big" data-a="hbSet" data-id="${h.id}">Enregistrer</button></div>`;
    setTimeout(() => modal.querySelector('#hbval')?.focus(), 50);
  },
  hbSet(el) { const v = num(document.getElementById('hbval').value); const k = localDay(new Date()); ((S.days ||= {})[k] ||= {})[el.dataset.id] = v === '' ? 0 : v; closePicker(); save(); render(); },
  hbWeigh() {
    const ws = (S.measures || []).filter(m => m.weight).sort((a, b) => new Date(b.date) - new Date(a.date));
    modal.hidden = false;
    modal.innerHTML = `<div class="sheet"><div class="row sb"><b>⚖️ Pesée du matin</b><button class="btn sm ghost" data-a="pickClose">Fermer</button></div>
      <div class="stepper w"><button data-a="wStep" data-d="-0.1">−</button><input id="wday" inputmode="decimal" placeholder="${ws[0] ? fmtKg(ws[0].weight) : 'kg'}"><button data-a="wStep" data-d="0.1">+</button><span class="u">kg</span></div>
      <p class="muted small">À jeun, après les toilettes. Les − et + partent de ta dernière pesée.</p>
      <button class="btn big" data-a="wSave">Enregistrer</button></div>`;
  },
  hbNew() { const n = document.getElementById('hbnew').value.trim(); if (!n) return; (S.settings.customHabits ||= []).push({ id: 'c' + uid(), name: n, icon: '✦' }); save(); render(); },
  hbDel(el) { S.settings.customHabits = (S.settings.customHabits || []).filter(h => h.id !== el.dataset.id); save(); render(); },
  wkNav(el) { shiftWeek(+el.dataset.d); },
  restToday(el) {
    S.restDays ||= {}; const k = localDay(new Date());
    if (el.dataset.off) { delete S.restDays[k]; toast('Repos annulé'); }
    else { S.restDays[k] = 'choisi'; toast('🛌 Jour de repos noté'); }
    save(); render();
  },
  restMark(el) {
    S.restDays ||= {}; const k = localDay(el.dataset.d);
    if (S.restDays[k]) delete S.restDays[k]; else S.restDays[k] = 'choisi';
    save(); render();
  },
  async restForce(el) {
    const rd = readiness(S);
    if (!await ask({ title: 'Forcer la séance ?', html: `<p>L'app conseille le repos aujourd'hui :</p>${rd.reasons.map(r => `<p class="muted small">• ${esc(r)}</p>`).join('')}<p>Ce sera noté dans le récap pour Claude.</p>`, ok: 'M\'entraîner quand même', cancel: 'Rester au repos', danger: true, icon: '🛌' })) return;
    ui.restForced = rd.reasons; go('#/checkin/' + el.dataset.id);
  },
  startSession(el) {
    const p = prog(el.dataset.id);
    let now = new Date(), backfill = null;
    if (ui.backfill) {
      const at = hm => { const [h, m] = (hm || '18:00').split(':'); const d = new Date(ui.backfill.date); d.setHours(+h, +m, 0, 0); return d; };
      now = at(ui.backfill.start);
      let end = at(ui.backfill.end); if (end <= now) end = new Date(+now + 3600e3);
      backfill = { end: end.toISOString() };
    }
    S.active = {
      id: uid(), programId: p.id, programName: p.name, start: now.toISOString(), slot: slotOf(now),
      checkin: { ...ui.checkin }, note: '', ...(ui.restForced ? { restForced: ui.restForced } : {}), exercises: p.exercises.map(sessionExercise), timer: null, backfill, workStart: backfill ? now.toISOString() : null,
    };
    ui.checkin = {}; ui.backfill = null;
    ui.restForced = null;
    save(); if (!backfill) keepAwake(); go('#/session');
  },
  validate(el) {
    const ex = S.active.exercises[+el.dataset.ei], s = ex.sets[+el.dataset.si];
    if (s.done) { s.done = false; s.doneAt = null; s.restTaken = null; s.pr = null; save(); render(); return; }
    const rec = recFor(ex, +el.dataset.si);
    if (s.kg === '' && rec?.kg != null) s.kg = rec.kg;
    if (s.reps === '' && rec?.reps != null) s.reps = rec.reps;
    if (s.reps === '') { info('Indique le nombre de répétitions.'); return; }
    if (s.rpe === '' || s.rpe == null) { info('Indique le RPE de la série.'); return; }
    if (+s.rpe < 1 || +s.rpe > 10) { info('Le RPE va de 1 à 10.'); return; }
    if (s.lr) { if (s.Lkg === '' || s.Lkg == null) s.Lkg = s.kg; if (s.Lreps === '' || s.Lreps == null) s.Lreps = s.reps; }
    const now = Date.now();
    const prev = S.active.exercises.flatMap(e => e.sets).filter(x => x.done && x.doneAt).map(x => new Date(x.doneAt).getTime()).sort((a, b) => b - a)[0];
    let pr = null;
    if (s.type !== 'warmup') {
      const b = bestBefore(ex.exId, s, equipOf(S, ex));
      const e = e1rm(+s.kg, +s.reps);
      if (b.any && +s.kg > b.kg) pr = `Nouveau record de charge : ${fmtKg(s.kg)} kg`;
      else if (b.any && e > b.e + 0.01) pr = `Nouveau record : 1RM estimé ${fmtKg(Math.round(e * 10) / 10)} kg`;
    }
    if (!S.active.workStart && s.type !== 'warmup') { S.active.workStart = new Date(now - Math.min(90, (+s.reps || 10) * 4 * (isUni(S, ex) ? 2 : 1)) * 1000).toISOString(); toast('🔥 Échauffement terminé, le chrono d\'entraînement démarre'); }
    s.done = true; s.doneAt = new Date(now).toISOString();
    s.pr = pr;
    s.restTaken = prev ? Math.round((now - prev) / 1000) : null;
    if (S.active.backfill) { s.doneAt = null; s.restTaken = null; save(); render(); if (pr) toast('🏆 ' + pr); return; }
    const ei = +el.dataset.ei, nextSet = ex.sets[+el.dataset.si + 1];
    if (nextSet && !nextSet.done && (nextSet.kind === 'drop' || nextSet.kind === 'rp')) {
      save(); render(); toast(pr ? '🏆 ' + pr : nextSet.kind === 'drop' ? '⬇️ Dégressive : enchaîne tout de suite' : '⏸ Rest-pause : 15 s');
      if (nextSet.kind === 'rp') startTimer(15, 'Rest-pause', { kind: 'next', title: 'Rest-pause', text: 'Reprends la même charge', pr });
      return;
    }
    const partner = ex.superset ? S.active.exercises[ei + 1] : (ei > 0 && S.active.exercises[ei - 1].superset ? null : null);
    if (partner && partner.sets.some(x => !x.done)) {
      save(); render(); toast((pr ? '🏆 ' + pr + ' · ' : '') + `⛓ Superset : enchaîne avec ${findExercise(S, partner.exId).name}`);
      setTimeout(() => document.getElementById('ex' + (ei + 1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
      return;
    }
    const msg = restMessage(ei);
    msg.pr = pr;
    if (pr && !(+s.rest > 0)) toast('🏆 ' + pr);
    startTimer(+s.rest || 0, msg.text, msg);
    save(); render();
  },
  step(el) {
    const ei = +el.dataset.ei, si = +el.dataset.si, k = el.dataset.k, d = +el.dataset.d;
    const ex = S.active.exercises[ei], s = ex.sets[si];
    const input = el.parentElement.querySelector('input');
    let v = s[k] === '' ? num(input.placeholder) : +s[k];
    if (v === '' || isNaN(v)) v = 0;
    const inc = k === 'kg' || k === 'Lkg' ? (+S.settings.kgButtonStep || 1) : k === 'rpe' ? 0.5 : (findExercise(S, ex.exId).mode === 'time' ? 5 : 1);
    v = Math.max(0, +(v + d * inc).toFixed(2));
    if (k === 'rpe') v = Math.min(10, Math.max(1, v || (+s.target?.rpe || 8)));
    s[k] = v; input.value = dec(v);
    save();
  },
  restStep(el) {
    // s'applique à cette série et aux suivantes pas encore faites du même exercice
    const ex = S.active.exercises[+el.dataset.ei], si = +el.dataset.si;
    const v = Math.max(0, (+ex.sets[si].rest || 0) + +el.dataset.d);
    ex.sets.forEach((x, i) => { if (i === si || (i > si && !x.done && x.type !== 'warmup')) x.rest = v; });
    document.querySelectorAll(`[data-a=restStep][data-ei="${el.dataset.ei}"][data-d="15"]`).forEach(b => { const s = ex.sets[+b.dataset.si]; b.parentElement.querySelector('b').textContent = fmtRest(+s.rest || 0); });
    save();
  },
  back() { if (history.length > 1) history.back(); else go('#/'); },
  exMetric(el) { ui.exMetric = el.dataset.v; render(); },
  calMove(el) { ui.calMonth = Math.min(0, ui.calMonth + +el.dataset.v); ui.calDay = null; render(); },
  calDay(el) { const d = new Date(el.dataset.d); const k = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; ui.calDay = ui.calDay === k ? null : k; render(); },
  backfill(el) { ui.backfill = { date: el.dataset.d, start: '18:00', end: '19:15' }; ui.checkin = {}; go('#/checkin/' + el.dataset.pid); },
  bfCancel() { ui.backfill = null; go('#/history'); },
  wPer(el) { ui.wPeriod = el.dataset.v === 'all' ? 'all' : +el.dataset.v; render(); },
  async wDel(el) {
    const m = S.measures.find(x => x.id === el.dataset.id); if (!m) return false;
    if (!await ask(`Supprimer la pesée du ${new Date(m.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })} (${fmtKg(m.weight)} kg) ?`)) return false;
    if (MEASURES.some(([k]) => +m[k] > 0)) m.weight = ''; else S.measures = S.measures.filter(x => x !== m);
    save(); render(); toast('Pesée supprimée');
  },
  wStep(el) {
    const i = document.getElementById('wday');
    const v = num(i.value) === '' ? num(i.placeholder) : num(i.value);
    if (v === '') return;
    i.value = fmtKg(Math.round((v + +el.dataset.d) * 10) / 10);
  },
  wSave() {
    const v = num(document.getElementById('wday').value);
    if (v === '' || v < 30 || v > 300) return toast('Indique ton poids en kg');
    const ms = (S.measures ||= []);
    const t = ms.find(m => m.weight && sameDay(m.date, Date.now()));
    if (t) t.weight = v; else ms.push({ id: uid(), date: new Date().toISOString(), weight: v, waist: '', note: '' });
    closePicker(); save(); toast('Poids du jour enregistré ✔'); render();
  },
  phPose(el) { ui.photoPose = el.dataset.v; ui.cmpA = ui.cmpB = null; fillPhotos(); },
  async phDel(el) { if (await ask('Supprimer cette photo ?')) { await delPhoto(el.dataset.id); fillPhotos(); } },
  camFlip() { ui.cam.facing = ui.cam.facing === 'user' ? 'environment' : 'user'; render(); },
  camGhost() { ui.cam.ghost = !ui.cam.ghost; const g = main.querySelector('.cam .ghost'); if (g && g.src) g.hidden = !ui.cam.ghost; main.querySelector('[data-a=camGhost]')?.classList.toggle('on', ui.cam.ghost); },
  camTimer(el) { ui.cam.timer = { 0: 5, 5: 10, 10: 0 }[ui.cam.timer]; el.firstChild.textContent = ui.cam.timer ? ui.cam.timer + ' s' : 'off'; },
  async camShoot(el) {
    const root = main.querySelector('.cam'), video = root?.querySelector('video');
    if (!video || !video.videoWidth || shootBusy) return;
    shootBusy = true;
    const cnt = root.querySelector('.count');
    for (let t = ui.cam.timer; t > 0; t--) { cnt.hidden = false; cnt.textContent = t; await new Promise(r => setTimeout(r, 1000)); if (!video.isConnected) { shootBusy = false; return; } }
    cnt.hidden = true;
    root.classList.add('flash'); setTimeout(() => root.classList.remove('flash'), 300);
    const blob = await toJpeg(video, video.videoWidth, video.videoHeight, false);
    const pose = el.dataset.pose;
    await addPhoto({ id: uid(), date: new Date().toISOString(), pose, blob });
    shootBusy = false;
    const i = POSES.findIndex(p => p[0] === pose);
    toast(`Photo ${POSES[i][1]} enregistrée ✔`);
    go(i < POSES.length - 1 ? '#/photo-cam/' + POSES[i + 1][0] : '#/photos');
  },
  mSave() {
    const fd = new FormData(document.getElementById('mform'));
    const h = num(fd.get('height')); if (h !== '' && h > 100 && h < 250) S.settings.height = h;
    const m = { id: uid(), date: fd.get('date') ? new Date(fd.get('date') + 'T08:00:00').toISOString() : new Date().toISOString(), weight: num(fd.get('weight')), note: String(fd.get('note') || '') };
    let n = 0;
    for (const [k] of MEASURES) { const v = num(fd.get(k)); m[k] = v; if (v !== '') n++; }
    if (!n && m.weight === '') return info('Indique au moins une mensuration.');
    if (m.weight !== '' && sameDay(m.date, Date.now())) { // la pesée du jour reste unique
      const t = S.measures.find(x => +x.weight > 0 && !isFull(x) && sameDay(x.date, Date.now()) && MEASURES.every(([k]) => !(+x[k] > 0)));
      if (t) S.measures = S.measures.filter(x => x !== t);
    }
    (S.measures ||= []).push(m);
    save(); toast(isFull(m) ? 'Fiche enregistrée ✔' : 'Mensurations enregistrées ✔'); render(); window.scrollTo(0, 0);
  },
  async mDel(el) { if (await ask('Supprimer cette mesure ?')) { S.measures = S.measures.filter(m => m.id !== el.dataset.id); save(); render(); } },
  setKind(el) {
    const s = S.active.exercises[+el.dataset.ei].sets[+el.dataset.si];
    const order = ['normal', 'drop', 'rp'];
    s.kind = order[(order.indexOf(s.kind || 'normal') + 1) % order.length];
    if (s.kind !== 'normal') s.rest = 0; else s.rest = s.target.rest;
    toast(s.kind === 'drop' ? 'Série dégressive' : s.kind === 'rp' ? 'Série rest-pause' : 'Série normale');
    save(); render();
  },
  exEquip(el) { closePicker(); const ex = S.active.exercises[+el.dataset.ei]; ex.equip = el.dataset.v; save(); render(); toast(`${EQUIPMENT[ex.equip]} : retenu pour la prochaine fois`); },
  exSetup(el) {
    const ei = +el.dataset.ei, ex = S.active.exercises[ei], keys = machineSetup(S, ex), st = ex.setup || {};
    modal.hidden = false;
    modal.innerHTML = `<div class="sheet"><div class="row sb"><b>${equipOf(S, ex) === 'P' ? '🔧 Réglage de la poulie' : '🪑 Réglage de la machine'}</b><button class="btn sm ghost" data-a="pickClose">Fermer</button></div>
      <p class="muted small">${esc(findExercise(S, ex.exId).name)} · ${equipOf(S, ex) === 'P' ? 'note le cran de hauteur (le numéro sur la colonne, en partant du bas) et la poignée utilisée.' : 'note le numéro du cran ou du trou.'} Il sera repris tout seul la prochaine fois.</p>
      <div id="setupform">${keys.map(k => k === 'acc' ? `<div class="cdf col"><div class="cdl"><b>${SETUP_LABEL[k]}</b></div><div class="accchips">${CABLE_ACC.map(a => `<button class="eqc ${st.acc === a ? 'on' : ''}" data-a="setupAcc" data-v="${a}">${a}</button>`).join('')}</div><input type="hidden" data-k="acc" value="${esc(st.acc || '')}"></div>` : `<div class="cdf"><div class="cdl"><b>${SETUP_LABEL[k]}</b></div><div class="stepper"><button data-a="setupStep" data-k="${k}" data-d="-1">−</button><input inputmode="decimal" data-k="${k}" value="${dec(st[k] ?? '')}" placeholder="–"><button data-a="setupStep" data-k="${k}" data-d="1">+</button><span class="u">${k === 'hauteur' ? 'cran' : 'cran'}</span></div></div>`).join('')}
      <input class="note" data-k="note" value="${esc(st.note || '')}" placeholder="Autre réglage (poignées, butée, appui…)"></div>
      <button class="btn big" data-a="setupSave" data-ei="${ei}">Enregistrer le réglage</button></div>`;
  },
  setupAcc(el) { const h = modal.querySelector('#setupform input[data-k=acc]'); const on = h.value !== el.dataset.v; h.value = on ? el.dataset.v : '';
    modal.querySelectorAll('[data-a=setupAcc]').forEach(b => b.classList.toggle('on', on && b === el)); },
  setupStep(el) { const inp = modal.querySelector(`#setupform input[data-k="${el.dataset.k}"]`); inp.value = dec(Math.max(0, (num(inp.value) || 0) + +el.dataset.d)); },
  setupSave(el) {
    const ex = S.active.exercises[+el.dataset.ei], st = {};
    modal.querySelectorAll('#setupform [data-k]').forEach(i => { const v = i.value.trim(); if (v !== '') st[i.dataset.k] = i.dataset.k === 'note' || i.dataset.k === 'acc' ? v : num(v); });
    ex.setup = st; save(); closePicker(); render(); toast('Réglage retenu pour la prochaine fois');
  },
  exEquipMore(el) {
    const ei = +el.dataset.ei, eq = equipOf(S, S.active.exercises[ei]);
    modal.hidden = false;
    modal.innerHTML = `<div class="sheet"><div class="row sb"><b>Matériel utilisé</b><button class="btn sm ghost" data-a="pickClose">Fermer</button></div>
      <p class="muted small">Les charges, conseils et records sont comparés uniquement avec les séances faites avec le même matériel.</p>
      ${Object.entries(EQUIPMENT).map(([k, n]) => `<button class="opt ${k === eq ? 'on' : ''}" data-a="exEquip" data-ei="${ei}" data-v="${k}"><span class="oi">${EQ_ICON[k] || '•'}</span><span><b>${n}</b></span></button>`).join('')}</div>`;
  },
  exUni(el) { const ex = S.active.exercises[+el.dataset.ei]; ex.uni = !isUni(S, ex); save(); render(); },
  exSuper(el) { closePicker(); const ex = S.active.exercises[+el.dataset.ei]; ex.superset = !ex.superset; save(); render(); },
  jump(el) { const ex = S.active.exercises[+el.dataset.ei]; if (!exIsOpen(ex, +el.dataset.ei)) { ui.exTog.set(ex, true); render(); } setTimeout(() => document.getElementById('ex' + el.dataset.ei)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30); },
  async applyRR() {
    const r = S.settings.repRange;
    if (!await ask({ title: 'Appliquer les fourchettes ?', text: `Polyarticulaires ${r.comp[0]}-${r.comp[1]} reps, isolation ${r.iso[0]}-${r.iso[1]} reps, dans tous tes programmes (les séries lourdes à 8 reps ou moins sont gardées).`, ok: 'Appliquer', icon: '🎯' })) return;
    applyRepRanges(S); save(); toast('Fourchettes appliquées'); render();
  },
  setOpen(el) {
    const ex = S.active.exercises[+el.dataset.ei], si = +el.dataset.si;
    ui.setTog.set(ex, ui.setTog.get(ex) === si ? -1 : si); render();
  },
  exToggle(el) {
    if (exDrag.justDropped) return;
    const ei = +el.dataset.ei, ex = S.active.exercises[ei];
    ui.exTog.set(ex, !exIsOpen(ex, ei)); render();
  },
  exSwap(el) { subSheet({ mode: 'sess', ei: +el.dataset.ei, raison: S.active.exercises[+el.dataset.ei].raison || '', type: 'M' }); },
  subRaison(el) { subKeep(); ui.sub.raison = ui.sub.raison === el.dataset.v ? '' : el.dataset.v; subSheet(ui.sub); },
  subType(el) { subKeep(); ui.sub.type = el.dataset.v; subSheet(ui.sub); },
  subPick(el) { subKeep(); subUse(el.dataset.id); },
  subCreate() {
    subKeep(); const name = (ui.sub.name || '').trim();
    if (!name) return info('Donne un nom à l\'exercice de remplacement.');
    const o = findExercise(S, subOrig());
    let nid = 'perso-' + slug(name); while (allExercises(S).some(e => e.id === nid)) nid += '-2';
    S.customExercises.push({ id: nid, name, equip: ui.sub.type || 'M', mode: o.mode, primary: [...o.primary], secondary: [...o.secondary], custom: true });
    ui.sub.name = ''; subUse(nid);
  },
  subLib() { subKeep(); const st = { ...ui.sub }; openPicker(id => subUse(id, st), 'Choisir'); },
  subRevert() {
    const A = S.active, ex = A.exercises[ui.sub.ei]; if (!ex?.remplace || ex.sets.some(x => x.done)) return;
    const pe = prog(A.programId)?.exercises.find(x => x.exId === ex.remplace) || { exId: ex.remplace };
    ex.exId = ex.remplace; ['remplace', 'place', 'raison', 'salle', 'equip', 'uni', 'setup'].forEach(k => delete ex[k]); Object.assign(ex, lastSetup(pe));
    closePicker(); save(); render(); toast('Exercice original rétabli');
  },
  async subDel(el) {
    const o = subOrig(), list = S.subs?.[o] || [];
    if (!await ask({ title: 'Retirer ce remplacement ?', text: `« ${findExercise(S, el.dataset.id).name} » ne sera plus proposé pour « ${findExercise(S, o).name} ». Son historique est gardé.`, ok: 'Retirer' })) return subSheet(ui.sub);
    S.subs[o] = list.filter(x => x !== el.dataset.id); save(); subSheet(ui.sub);
  },
  peSubs(el) { subSheet({ mode: 'prog', pid: el.dataset.pid, pei: +el.dataset.ei, type: 'M' }); },
  applyRec(el) {
    const ex = S.active.exercises[+el.dataset.ei], s = ex.sets[+el.dataset.si];
    const rec = recFor(ex, +el.dataset.si);
    if (rec.kg != null) s.kg = rec.kg;
    if (rec.reps != null) s.reps = rec.reps;
    save(); render();
  },
  addSet(el) {
    const ex = S.active.exercises[+el.dataset.ei];
    const lastW = [...ex.sets].reverse().find(x => x.type !== 'warmup');
    ex.sets.push(makeSet('work', lastW ? { ...lastW.target, rest: lastW.rest === '' ? lastW.target.rest : +lastW.rest } : defaultTarget(S, ex.exId)));
    save(); render();
  },
  addWarm(el) {
    const ex = S.active.exercises[+el.dataset.ei];
    const i = ex.sets.findIndex(x => x.type !== 'warmup');
    ex.sets.splice(i < 0 ? ex.sets.length : i, 0, makeSet('warmup', { repsMin: 8, repsMax: 10, rest: 60, rpe: 5, note: '' }));
    save(); render();
  },
  delSet(el) {
    const ex = S.active.exercises[+el.dataset.ei];
    for (let i = ex.sets.length - 1; i >= 0; i--) if (!ex.sets[i].done) { ex.sets.splice(i, 1); break; }
    save(); render();
  },
  async setSwipeDel(el) {
    const ex = S.active.exercises[+el.dataset.ei], st = ex?.sets[+el.dataset.si];
    if (!st || !await ask(`Supprimer la série ${el.dataset.label} ?${st.done ? '\nElle est déjà validée : ses chiffres seront perdus.' : ''}`)) return false;
    ex.sets.splice(+el.dataset.si, 1); save(); render(); toast('Série supprimée');
  },
  async psSwipeDel(el) {
    const pe = prog(el.dataset.pid).exercises[+el.dataset.ei];
    if (!await ask(`Supprimer la série ${+el.dataset.si + 1} du programme ?`)) return false;
    pe.sets.splice(+el.dataset.si, 1); save(); render(); toast('Série supprimée');
  },
  cdOpen(el) { cardioSheet(el.dataset.id, -1); },
  cdEdit(el) { cardioSheet(el.dataset.id, +el.dataset.i); },
  cdMachine(el) { cardioSheet(ui.cd.sid, ui.cd.idx, el.dataset.m || null); },
  cdStep(el) {
    const inp = modal.querySelector(`#cdform input[data-k="${el.dataset.k}"]`); const d = +el.dataset.d;
    const dp = String(Math.abs(d)).split('.')[1]?.length || 0;
    inp.value = dec(Math.max(0, Math.round(((num(inp.value) || 0) + d) * 100) / 100).toFixed(dp));
  },
  cdSave(el) {
    const s = S.sessions.find(x => x.id === ui.cd.sid); if (!s) return;
    const c = { machine: el.dataset.m, at: new Date().toISOString() };
    modal.querySelectorAll('#cdform [data-k]').forEach(i => { const k = i.dataset.k, v = i.value.trim(); if (v === '') return; c[k] = k === 'note' || k === 'split' ? v : num(v); });
    s.cardio ||= []; s.cardioAnswer = 'oui';
    if (ui.cd.idx >= 0) s.cardio[ui.cd.idx] = { ...c, at: s.cardio[ui.cd.idx].at }; else s.cardio.push(c);
    save(); closePicker(); render(); toast('Cardio enregistré');
  },
  async cdDel() {
    const s = S.sessions.find(x => x.id === ui.cd.sid);
    if (!await ask('Supprimer ce cardio ?')) return;
    s.cardio.splice(ui.cd.idx, 1); save(); closePicker(); render();
  },
  lrTog(el) {
    const s = S.active.exercises[+el.dataset.ei].sets[+el.dataset.si];
    s.lr = !s.lr; if (s.lr) { s.Lkg ??= ''; s.Lreps ??= ''; }
    save(); render();
  },
  ciQuick(el) {
    const k = el.dataset.k, pc = +el.dataset.p;
    ui.checkin[k] = 1 + 4 * pc / 100;
    const g = el.closest('.cig');
    g.querySelector('.cbar').classList.add('set'); g.querySelector('.cfill').style.width = pc + '%';
    document.getElementById('cv-' + k).textContent = pc + ' %';
    g.querySelectorAll('.cichip').forEach(b => b.classList.toggle('on', b === el));
  },
  exUp(el) { closePicker(); move(S.active.exercises, +el.dataset.ei, -1); save(); render(); },
  exDown(el) { closePicker(); move(S.active.exercises, +el.dataset.ei, 1); save(); render(); },
  async exDel(el) {
    closePicker();
    const A = S.active, ex = A.exercises[+el.dataset.ei], P = prog(A.programId), inP = P?.exercises.some(e => e.exId === ex.exId);
    const r = await ask(inP ? { title: 'Retirer cet exercice ?', text: `Aujourd'hui seulement, ou aussi de ton programme ${P.name.split(' ')[0]} pour les prochaines fois ?\n(Touche à côté pour annuler.)`, cancel: "Aujourd'hui seulement", ok: 'Aussi du programme' } : 'Retirer cet exercice de la séance ?');
    if (r == null || (!inP && !r)) return;
    A.exercises.splice(+el.dataset.ei, 1);
    if (inP && r) { P.exercises = P.exercises.filter(e => e.exId !== ex.exId); toast(`Retiré aussi de ${P.name.split(' ')[0]}`); }
    save(); render();
  },
  addSessionEx() { openPicker(id => addToSession(id, true)); },
  async finishSession() {
    const A = S.active;
    const n = A.exercises.reduce((a, e) => a + doneWork(e).length, 0);
    const st = sessionStats(S, { ...A, end: new Date().toISOString() });
    const left = A.exercises.reduce((a, e) => a + e.sets.filter(x => !x.done && x.type !== 'warmup').length, 0);
    if (!await ask({ icon: '🏁', title: 'Terminer la séance ?', danger: false, ok: 'Terminer', cancel: 'Continuer',
      html: `<div class="dstats"><div><b>${fmtChrono(st.dur)}</b><span>entraînement</span></div><div><b>${n}</b><span>séries</span></div><div><b>${Math.round(st.tonnage).toLocaleString('fr-FR')}</b><span>kg soulevés</span></div></div>
        ${left ? `<p class="dwarn">${left} série${left > 1 ? 's' : ''} prévue${left > 1 ? 's' : ''} non validée${left > 1 ? 's' : ''} : ${left > 1 ? 'elles ne compteront' : 'elle ne comptera'} pas.</p>` : '<p>Tout est validé. Beau travail 💪</p>'}` })) return;
    A.end = A.backfill ? A.backfill.end : new Date().toISOString();
    delete A.timer; delete A.backfill;
    A.programUpdated = syncProgram(A);
    const before = trophyLevels(S);
    S.sessions.push(A); S.active = null;
    const after = computeTrophies(S);
    A.newTrophies = after.filter(t => t.level > (before[t.id] || 0)).map(t => ({ id: t.id, level: t.level }));
    save(); releaseAwake();
    document.getElementById('alarm').hidden = true;
    go('#/summary/' + A.id);
    setTimeout(() => cardioAsk(A.id), 450);
  },
  async cancelSession() {
    if (!await ask('Abandonner la séance ? Rien ne sera enregistré.')) return;
    S.active = null; save(); releaseAwake(); go('#/');
  },
  timerAdd(el) { const t = S.active?.timer; if (!t) return; t.end += +el.dataset.v * 1000; t.total += +el.dataset.v; save(); updateTimer(); },
  timerBig() { if (S.active?.timer) { S.active.timer.big = true; save(); updateTimer(); } },
  timerSmall() { if (S.active?.timer) { S.active.timer.big = false; save(); updateTimer(); } },
  timerStop() { if (S.active?.timer) { S.active.timer = null; save(); updateTimer(); } },

  // Programmes
  progUp(el) { move(S.programs, +el.dataset.i, -1); save(); render(); },
  progDown(el) { move(S.programs, +el.dataset.i, 1); save(); render(); },
  progNew() {
    if (S.programs.length >= MAX_PROGRAMS) return;
    const p = { id: uid(), name: `Séance ${S.programs.length + 1}`, rotation: true, note: '', exercises: [] };
    S.programs.push(p); save(); go('#/program/' + p.id);
  },
  progDup(el) {
    if (S.programs.length >= MAX_PROGRAMS) return;
    const p = structuredClone(S.programs[+el.dataset.i]); p.id = uid(); p.name += ' (copie)';
    S.programs.splice(+el.dataset.i + 1, 0, p); save(); render();
  },
  async progDel(el) { const p = S.programs[+el.dataset.i]; if (await ask(`Supprimer « ${p.name} » ?`)) { S.programs.splice(+el.dataset.i, 1); save(); render(); } },
  peUp(el) { move(prog(el.dataset.pid).exercises, +el.dataset.ei, -1); save(); render(); },
  peDown(el) { move(prog(el.dataset.pid).exercises, +el.dataset.ei, 1); save(); render(); },
  async peDel(el) { if (await ask('Retirer cet exercice ?')) { prog(el.dataset.pid).exercises.splice(+el.dataset.ei, 1); save(); render(); } },
  peAdd(el) {
    const p = prog(el.dataset.pid);
    openPicker(id => { p.exercises.push({ exId: id, note: '', optional: false, sets: [1, 2, 3].map(() => defaultTarget(S, id)) }); save(); render(); });
  },
  peSwap(el) { const pe = prog(el.dataset.pid).exercises[+el.dataset.ei]; openPicker(id => { pe.exId = id; save(); render(); }, 'Choisir'); },
  psAdd(el) { const pe = prog(el.dataset.pid).exercises[+el.dataset.ei]; pe.sets.push({ ...(pe.sets[pe.sets.length - 1] || defaultTarget(S, pe.exId)), note: '' }); save(); render(); },
  psDel(el) { const pe = prog(el.dataset.pid).exercises[+el.dataset.ei]; pe.sets.splice(+el.dataset.si, 1); save(); render(); },
  psCopy(el) { const pe = prog(el.dataset.pid).exercises[+el.dataset.ei]; const f = pe.sets[0]; if (f) pe.sets = pe.sets.map(() => ({ ...f })); save(); render(); },

  // Sélecteur
  pick(el) { const cb = ui.onPick; closePicker(); if (cb) { cb(el.dataset.id); toast(`✓ ${findExercise(S, el.dataset.id).name}`); } },
  // créer un exercice depuis le sélecteur : une fois enregistré, il est ajouté là où on l'avait demandé
  pickCreate() { ui.pendingPick = { cb: ui.onPick, back: location.hash }; closePicker(); go('#/exercise-edit/new'); },
  libAdd(el) { addToSession(el.dataset.id); },
  pickClose() { closePicker(); },
  workGo() { closePicker(); S.active.workStart = new Date().toISOString(); save(); render(); toast('⏱ Chrono d\'entraînement lancé'); },
  chronoMenu() {
    const A = S.active, now = Date.now();
    const warm = A.workStart ? new Date(A.workStart) - new Date(A.start) : now - new Date(A.start);
    const work = A.workStart ? now - new Date(A.workStart) : 0;
    modal.hidden = false;
    modal.innerHTML = `<div class="sheet"><div class="row sb"><b>Temps de la séance</b><button class="btn sm ghost" data-a="pickClose">Fermer</button></div>
      <div class="tsplit"><div><span>🔥 Échauffement</span><b>${fmtChrono(warm)}</b></div><div><span>⏱ Entraînement</span><b>${A.workStart ? fmtChrono(work) : 'pas commencé'}</b></div></div>
      ${A.workStart ? `<p class="muted small">Ton entraînement a commencé à ${fmtTime(A.workStart)}. Ajuste si besoin (l'échauffement ne compte pas dans la durée de la séance) :</p>
      <div class="row"><button class="btn ghost grow" data-a="warmAdj" data-d="-5">−5 min</button><button class="btn ghost grow" data-a="warmAdj" data-d="-1">−1 min</button><button class="btn ghost grow" data-a="warmAdj" data-d="1">+1 min</button><button class="btn ghost grow" data-a="warmAdj" data-d="5">+5 min</button></div>
      <p class="muted small">« + » allonge l'échauffement (l'entraînement commence plus tard), « − » le raccourcit.</p>
      <button class="btn ghost" data-a="warmReset">Pas d'échauffement : tout compter depuis ${fmtTime(A.start)}</button>`
      : `<button class="btn big" data-a="workGo">Échauffement fini : lancer le chrono</button>`}
    </div>`;
  },
  warmAdj(el) {
    const A = S.active, t = new Date(A.workStart).getTime() + +el.dataset.d * 60000;
    A.workStart = new Date(Math.max(new Date(A.start).getTime(), Math.min(Date.now(), t))).toISOString();
    save(); actions.chronoMenu(); const c = document.getElementById('elapsed'); if (c) c.textContent = chronoText(A);
  },
  warmReset() { S.active.workStart = S.active.start; save(); closePicker(); render(); },
  exCfg(el) { const ex = S.active.exercises[+el.dataset.ei]; ui.exCfg ||= new WeakSet(); ui.exCfg.has(ex) ? ui.exCfg.delete(ex) : ui.exCfg.add(ex); render(); },
  sxTog(el) { const s = S.active.exercises[+el.dataset.ei].sets[+el.dataset.si]; (ui.sxOpen ||= new WeakSet()).add(s); render(); },
  exNoteTog(el) { const ex = S.active.exercises[+el.dataset.ei]; (ui.exNote ||= new WeakSet()).add(ex); render(); setTimeout(() => document.querySelector(`[data-f="ex.note"][data-ei="${el.dataset.ei}"]`)?.focus(), 50); },
  goalWhy(el) {
    const ei = +el.dataset.ei, si = +el.dataset.si, ex = S.active.exercises[ei], s = ex.sets[si], rec = recFor(ex, si);
    if (!rec) return; const e = findExercise(S, ex.exId), u = e.mode === 'time' ? 's' : 'reps', ref = rec.ref;
    info(`${rec.why}${s.type === 'warmup' ? '' : `\n\nCible du programme : ${s.target.repsMin}-${s.target.repsMax} ${u}, RPE ${fmtKg(s.target.rpe)}.`}${ref ? `\n${rec.other ? 'Repère en ' + rec.other : 'Dernière fois dans cette séance'} : ${fmtKg(ref.kg)} kg × ${ref.reps}${ref.rpe !== '' && ref.rpe != null ? ' @' + fmtKg(ref.rpe) : ''}.` : ''}`);
  },
  exMenu(el) {
    const ei = +el.dataset.ei, ex = S.active.exercises[ei], n = S.active.exercises.length;
    const next = S.active.exercises[ei + 1];
    const item = (a, ic, t, d, extra = '') => `<button class="opt" data-a="${a}" data-ei="${ei}" ${extra}><span class="oi">${ic}</span><span><b>${t}</b><small>${d}</small></span></button>`;
    modal.hidden = false;
    modal.innerHTML = `<div class="sheet"><div class="row sb"><b>${esc(findExercise(S, ex.exId).name)}</b><button class="btn sm ghost" data-a="pickClose">Fermer</button></div>
      <a class="opt" href="#/exercise/${ex.exId}" data-a="pickClose"><span class="oi">📈</span><span><b>Voir ma progression</b><small>Courbes de charge et historique de cet exercice. Ne change rien à la séance.</small></span></a>
      ${item('exSwap', '⇄', 'Remplacer', 'Choisis ou crée un exercice de remplacement. Il garde la place, les séries, les reps, le repos et le muscle visé ; sa progression est suivie à part.')}
      ${next ? item('exSuper', '⛓', ex.superset ? 'Annuler le superset' : 'Superset avec le suivant', `Enchaîne avec « ${esc(findExercise(S, next.exId).name)} » sans repos entre les deux.`) : ''}
      ${ei > 0 ? item('exUp', '↑', 'Monter', 'Faire cet exercice plus tôt dans la séance.') : ''}
      ${ei < n - 1 ? item('exDown', '↓', 'Descendre', 'Faire cet exercice plus tard dans la séance.') : ''}
      ${item('exDel', '✕', 'Retirer de la séance', 'Supprime l\'exercice (une confirmation est demandée).', 'style="color:#ff6b75"')}
      <p class="muted small">Ces changements sont gardés pour la prochaine fois que tu fais ce programme.</p></div>`;
  },

  // Corps
  async bodyTap(el, e) { const m = await muscleAt(el, e.clientX, e.clientY); if (m === null && !ui.selMuscle) return; ui.selMuscle = m && ui.selMuscle !== m ? m : null; if (!location.hash.startsWith('#/body')) go('#/body'); else { render(); document.querySelector('.card.hl')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } },
  muscle(el) { const m = el.dataset.m || null; ui.selMuscle = ui.selMuscle === m ? null : m; if (!location.hash.startsWith('#/body')) go('#/body'); else render(); },
  bodyRange(el) { ui.bodyRange = el.dataset.v; render(); },

  // Historique
  async delSession(el) { if (await ask('Supprimer définitivement cette séance ?')) { S.sessions = S.sessions.filter(s => s.id !== el.dataset.id); save(); go('#/history'); } },

  // Exercices perso
  exSave(el) {
    const f = document.getElementById('exform');
    const fd = new FormData(f);
    const name = String(fd.get('name') || '').trim();
    const primary = fd.getAll('primary'), secondary = fd.getAll('secondary').filter(m => !primary.includes(m));
    if (!name) return info('Donne un nom à l\'exercice.');
    if (!primary.length) return info('Choisis au moins un muscle principal.');
    const id = el.dataset.id;
    if (id === 'new') {
      let nid = 'perso-' + slug(name); while (allExercises(S).some(e => e.id === nid)) nid += '-2';
      S.customExercises.push({ id: nid, name, equip: fd.get('equip'), mode: fd.get('mode'), primary, secondary, custom: true });
      save();
      const pp = ui.pendingPick; ui.pendingPick = null;
      if (pp?.cb) { go(pp.back || '#/'); setTimeout(() => { pp.cb(nid); toast(`✓ ${name} créé et ajouté`); }, 60); }
      else go('#/exercise/' + nid);
    } else {
      Object.assign(S.customExercises.find(x => x.id === id), { name, equip: fd.get('equip'), mode: fd.get('mode'), primary, secondary });
      save(); go('#/exercise/' + id);
    }
  },
  async exCustomDel(el) {
    const id = el.dataset.id;
    const used = S.programs.some(p => p.exercises.some(e => e.exId === id)) || S.sessions.some(s => s.exercises.some(e => e.exId === id));
    if (used) return info('Cet exercice est utilisé dans un programme ou une séance : retire-le d\'abord.');
    if (await ask('Supprimer cet exercice ?')) { S.customExercises = S.customExercises.filter(e => e.id !== id); save(); go('#/library'); }
  },

  // Récap
  async recapCopy() {
    const t = document.getElementById('recap');
    try { await navigator.clipboard.writeText(t.value); toast('Récap copié ✔'); }
    catch { t.select(); document.execCommand('copy'); toast('Récap copié ✔'); }
  },
  async recapShare() {
    const t = document.getElementById('recap').value;
    if (navigator.share) { try { await navigator.share({ title: 'Récap musculation', text: t }); } catch { } } else actions.recapCopy();
  },
  recapDownload() { download(`recap-muscu-${new Date().toISOString().slice(0, 10)}.txt`, document.getElementById('recap').value, 'text/plain'); },

  // Réglages
  async notifOn() {
    if (!('Notification' in window)) return info('Les notifications ne sont disponibles que dans l\'app installée sur l\'écran d\'accueil (iOS 16.4 ou plus).');
    const p = await Notification.requestPermission();
    S.settings.notifications = p === 'granted'; save(); render();
    if (p === 'granted') notify('Notifications activées', 'Tu seras prévenu à la fin de chaque repos.');
  },
  notifOff() { S.settings.notifications = false; save(); render(); },
  notifTest() { if (S.settings.notifications) setTimeout(() => notify('Repos terminé 💪', 'Ceci est un test.'), 3000); else info('Active d\'abord les notifications.'); toast('Notification dans 3 s…'); },
  async backup() {
    const name = `sauvegarde-muscu-${new Date().toISOString().slice(0, 10)}.json`;
    const data = JSON.stringify(S);
    const file = new File([data], name, { type: 'application/json' });
    if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: name }); return; } catch { return; } }
    download(name, data, 'application/json');
  },
  async resetAll() {
    if (!await ask('Effacer TOUTES les données (séances, programmes, réglages) ?')) return;
    if (!await ask('Vraiment ? Pense à exporter une sauvegarde avant.')) return;
    resetAll(); S = load(); go('#/');
  },
};

function download(name, content, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name; document.body.appendChild(a); a.click(); a.remove();
}
// ------------------------------------------------------------------ Fenêtres de confirmation (remplacent celles d'iOS)
function ask(o) {
  if (typeof o === 'string') o = { text: o };
  const danger = o.danger ?? /^(Supprimer|Retirer|Abandonner|Effacer|Remplacer)/.test(o.title || o.text || '');
  const okTxt = o.ok || (danger ? (o.title || o.text).split(/[ ?]/)[0] : 'OK');
  return new Promise(res => {
    const d = document.createElement('div'); d.className = 'dlg';
    d.innerHTML = `<div class="dbox ${danger ? 'danger' : ''}" role="dialog">
      ${o.icon ? `<div class="dico">${o.icon}</div>` : danger ? '<div class="dico">🗑</div>' : ''}
      ${o.title ? `<h3>${esc(o.title)}</h3>` : ''}${o.text ? `<p>${esc(o.text).replace(/\n/g, '<br>')}</p>` : ''}${o.html || ''}
      <div class="dbtn">${o.cancel === null ? '' : `<button class="btn ghost" data-r="0">${esc(o.cancel || 'Annuler')}</button>`}<button class="btn ${danger ? 'danger' : ''}" data-r="1">${esc(okTxt)}</button></div></div>`;
    const close = v => { d.classList.add('out'); setTimeout(() => d.remove(), 180); res(v); };
    d.addEventListener('click', e => { const b = e.target.closest('[data-r]'); if (b) close(b.dataset.r === '1'); else if (e.target === d) close(null); });
    document.body.appendChild(d);
    requestAnimationFrame(() => d.classList.add('in'));
  });
}
const info = text => ask({ text, cancel: null, ok: 'Compris', danger: false, icon: 'ℹ️' });

function toast(msg) {
  const t = document.getElementById('toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast._t); toast._t = setTimeout(() => { t.hidden = true; }, 1800);
}

document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const fn = actions[el.dataset.a];
  if (fn) { if (el.tagName !== 'A') e.preventDefault(); fn(el, e); }
});

// ------------------------------------------------------------------ Glisser une série à gauche ou à droite = supprimer (avec confirmation)
let sw = null;
document.addEventListener('touchstart', e => {
  const row = e.target.closest('[data-swipe]'); if (!row || e.touches.length > 1) { sw = null; return; }
  sw = { row, x: e.touches[0].clientX, y: e.touches[0].clientY, dx: 0, on: false };
}, { passive: true });
document.addEventListener('touchmove', e => {
  if (!sw) return;
  const dx = e.touches[0].clientX - sw.x, dy = e.touches[0].clientY - sw.y;
  if (!sw.on) {
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { sw = null; return; } // c'est un défilement vertical
    if (Math.abs(dx) < 12) return;
    sw.on = true; sw.row.classList.add('swiping'); document.activeElement?.blur?.();
  }
  sw.dx = dx;
  const w = sw.row.offsetWidth, far = Math.abs(dx) > w * 0.33;
  sw.row.style.transform = `translateX(${dx}px)`;
  const wrap = sw.row.parentElement;
  wrap.classList.toggle('left', dx < 0); wrap.classList.toggle('arm', far);
}, { passive: true });
async function swEnd() {
  if (!sw) return;
  const { row, dx, on } = sw; sw = null;
  if (!on) return;
  const wrap = row.parentElement, w = row.offsetWidth;
  const back = () => { row.style.transition = 'transform .25s ease'; row.style.transform = ''; wrap.classList.remove('arm', 'left');
    setTimeout(() => { row.style.transition = ''; row.classList.remove('swiping'); }, 260); };
  if (Math.abs(dx) < w * 0.33) return back();
  row.style.transition = 'transform .18s ease'; row.style.transform = `translateX(${dx < 0 ? -w : w}px)`;
  await new Promise(r => setTimeout(r, 190));
  const r = await actions[row.dataset.swipe]?.(row);
  if (r === false) back();
}
document.addEventListener('touchend', swEnd); document.addEventListener('touchcancel', swEnd);

// ------------------------------------------------------------------ Appui long sur un exercice = le monter ou le descendre
// Positions en coordonnées de page (elles restent justes quand la page défile pendant le geste)
const exDrag = { t: null, on: false };
const pageY = () => window.scrollY;
document.addEventListener('touchstart', e => {
  const head = e.target.closest('.card.ex .exhead'); if (!head || !S.active || e.touches.length > 1 || e.target.closest('.optbtn')) return;
  const card = head.closest('.card.ex');
  exDrag.y = e.touches[0].clientY; exDrag.card = card; exDrag.from = +card.dataset.ei;
  clearTimeout(exDrag.t);
  exDrag.t = setTimeout(() => {
    exDrag.t = null;
    const list = [...document.querySelectorAll('.card.ex')];
    // on replie tout pour déplacer facilement, puis on ramène la carte sous le doigt
    main.classList.add('reorder'); card.classList.add('lift');
    let r = card.getBoundingClientRect();
    window.scrollBy(0, r.top + r.height / 2 - exDrag.y);
    r = card.getBoundingClientRect();
    exDrag.list = list; exDrag.from = list.indexOf(card); exDrag.to = exDrag.from;
    exDrag.mids = list.map(c => { const b = c.getBoundingClientRect(); return b.top + pageY() + b.height / 2; });
    const gap = list.length > 1 ? (list[1].getBoundingClientRect().top - list[0].getBoundingClientRect().bottom) : 12;
    exDrag.h = r.height + Math.max(0, gap);
    // la carte suit le doigt par son centre
    exDrag.y0 = r.top + pageY() + r.height / 2; exDrag.cy = exDrag.y; exDrag.on = true;
    exDrag.place();
    exDrag.raf = requestAnimationFrame(exDrag.tick);
    toast('Glisse pour déplacer l\'exercice');
  }, 420);
}, { passive: true });
exDrag.place = () => {
  const yp = exDrag.cy + pageY();
  exDrag.card.style.transform = `translateY(${yp - exDrag.y0}px)`;
  let to = exDrag.from;
  exDrag.mids.forEach((m, i) => { if (i > exDrag.from && yp > m) to = Math.max(to, i); if (i < exDrag.from && yp < m) to = Math.min(to, i); });
  exDrag.to = to;
  exDrag.list.forEach((c, i) => { if (i === exDrag.from) return; const sh = i > exDrag.from && i <= to ? -exDrag.h : i < exDrag.from && i >= to ? exDrag.h : 0; c.style.transform = sh ? `translateY(${sh}px)` : ''; });
};
// défilement automatique près des bords, même si le doigt ne bouge plus
exDrag.tick = () => {
  if (!exDrag.on) return;
  const y = exDrag.cy, top = 110, bot = innerHeight - 150;
  const v = y < top ? -Math.ceil((top - y) / 6) : y > bot ? Math.ceil((y - bot) / 6) : 0;
  if (v) { const before = pageY(); window.scrollBy(0, v); if (pageY() !== before) exDrag.place(); }
  exDrag.raf = requestAnimationFrame(exDrag.tick);
};
document.addEventListener('touchmove', e => {
  if (!exDrag.on) { if (exDrag.t && Math.abs(e.touches[0].clientY - exDrag.y) > 8) { clearTimeout(exDrag.t); exDrag.t = null; } return; }
  e.preventDefault();
  exDrag.cy = e.touches[0].clientY; exDrag.place();
}, { passive: false });
function exDragEnd() {
  clearTimeout(exDrag.t); exDrag.t = null;
  if (!exDrag.on) return;
  exDrag.on = false; cancelAnimationFrame(exDrag.raf); main.classList.remove('reorder');
  exDrag.list.forEach(c => { c.style.transform = ''; c.classList.remove('lift'); });
  exDrag.justDropped = true; setTimeout(() => { exDrag.justDropped = false; }, 400);
  const { from, to } = exDrag;
  if (to !== from) { const a = S.active.exercises; const [m] = a.splice(from, 1); a.splice(to, 0, m); ui.exTog = new WeakMap(); save(); toast(`Exercice déplacé en position ${to + 1}`); }
  render();
}
document.addEventListener('touchend', exDragEnd); document.addEventListener('touchcancel', exDragEnd);
document.addEventListener('contextmenu', e => { if (e.target.closest('.card.ex .exhead')) e.preventDefault(); });

// ------------------------------------------------------------------ Jauges du check-in (toucher ou glisser)
let ciDrag = null;
function ciSet(bar, x) {
  const r = bar.getBoundingClientRect();
  let p = Math.max(0, Math.min(1, (x - r.left) / r.width));
  // aimante sur les quarts et les tiers, sinon par pas de 5 %
  const snaps = [0, .25, 1 / 3, .5, 2 / 3, .75, 1].find(sv => Math.abs(sv - p) < .025);
  p = snaps ?? Math.round(p * 20) / 20;
  const k = bar.dataset.ck;
  ui.checkin[k] = Math.round((1 + 4 * p) * 1000) / 1000;
  bar.classList.add('set');
  bar.querySelector('.cfill').style.width = p * 100 + '%';
  const cv = document.getElementById('cv-' + k); if (cv) cv.textContent = Math.round(p * 100) + ' %';
  bar.closest('.cig')?.querySelectorAll('.cichip').forEach(b => b.classList.toggle('on', Math.abs(+b.dataset.p - p * 100) < 1));
}
document.addEventListener('pointerdown', e => {
  const bar = e.target.closest('.cbar'); if (!bar) return;
  ciDrag = bar; bar.setPointerCapture?.(e.pointerId); bar.classList.add('drag'); ciSet(bar, e.clientX); e.preventDefault();
});
document.addEventListener('pointermove', e => { if (ciDrag) ciSet(ciDrag, e.clientX); });
const ciEnd = () => { if (ciDrag) ciDrag.classList.remove('drag'); ciDrag = null; };
document.addEventListener('pointerup', ciEnd); document.addEventListener('pointercancel', ciEnd);

// ------------------------------------------------------------------ Saisie
function onField(e) {
  const el = e.target, f = el.dataset.f;
  if (!f) return;
  const [scope, key] = f.split('.');
  const val = el.type === 'checkbox' ? el.checked : el.value;
  const live = e.type === 'input';
  // la recherche se met à jour en direct ; l'événement « change » à la sortie du champ redessinerait la liste sous le doigt
  if (!live && (scope === 'pick' || scope === 'lib' || scope === 'recap') && el.tagName === 'INPUT') return;
  switch (scope) {
    case 'set': { const s = S.active.exercises[+el.dataset.ei].sets[+el.dataset.si]; s[key] = key === 'note' ? val : num(val); break; }
    case 'ex': S.active.exercises[+el.dataset.ei].note = val; break;
    case 'sess': S.active.note = val; break;
    case 'salle': S.active.salle = val.trim(); S.active.exercises.forEach(x => { if (x.remplace) x.salle = S.active.salle; }); break;
    case 'ci': ui.checkin.note = val; return;
    case 'mm': ui.mMetric = val; render(); return;
    case 'ph': if (key === 'a') ui.cmpA = val; else ui.cmpB = val; fillPhotos(); return;
    case 'bf': if (ui.backfill) ui.backfill[key] = val; return;
    case 'p': prog(el.dataset.pid)[key] = val; break;
    case 'pe': prog(el.dataset.pid).exercises[+el.dataset.ei][key] = val; break;
    case 'ps': { const s = prog(el.dataset.pid).exercises[+el.dataset.ei].sets[+el.dataset.si]; s[key] = key === 'note' ? val : (num(val) === '' ? s[key] : num(val)); break; }
    case 'st': S.settings[key] = ['step', 'secondaryWeight', 'weekStart', 'kgButtonStep', 'height', 'maxStreak', 'rest'].includes(key) ? (num(val) || (key === 'step' ? 0.25 : 0)) : val;
      if (key === 'rest') applyRest(S, +val || 90); if (!live) { save(); render(); } break;
    case 'rr': if (live) return; { const v = num(val); const [k, i] = key.split('_'); S.settings.repRange ||= { comp: [8, 10], iso: [10, 12] };
      if (v !== '' && v >= 1 && v <= 12) S.settings.repRange[k][+i] = v; else if (v > 12) toast('12 reps maximum'); const r = S.settings.repRange[k]; if (r[0] > r[1]) r.reverse(); } break;
    case 'hb': if (live) return; { const v = num(val); ((S.settings.habits ||= {})[key] ||= {}).goal = v === '' ? undefined : v; } break;
    case 'hbon': ((S.settings.habits ||= {})[key] ||= {}).on = val; save(); return;
    case 'tg': S.settings.targets[el.dataset.m][+key] = num(val) === '' ? 0 : num(val); break;
    case 'lib': if (key === 'q') ui.libQ = val; else if (key === 'muscle') ui.libMuscle = val; else ui.libEquip = val; renderLibList(); return;
    case 'pick': if (key === 'q') ui.pickQ = val; else ui.pickMuscle = val; renderPickList(); return;
    case 'recap': ui.recapRange = val; render(); return;
  }
  save();
}
document.addEventListener('input', onField);
document.addEventListener('change', onField);

document.addEventListener('change', e => {
  if (e.target.id !== 'importfile') return;
  const file = e.target.files[0]; if (!file) return;
  file.text().then(async t => {
    const d = JSON.parse(t);
    if (!d.sessions || !d.programs) throw new Error('format');
    if (!await ask(`Remplacer tes données par cette sauvegarde (${d.sessions.length} séances, ${d.programs.length} programmes) ?`)) return;
    localStorage.setItem('muscu.v1', JSON.stringify(d)); S = load(); toast('Sauvegarde importée ✔'); go('#/');
  }).catch(() => info('Fichier invalide.'));
});

// ------------------------------------------------------------------ Démarrage
if ('serviceWorker' in navigator) {
  // nouvelle version installée : on recharge tout de suite (les données sont déjà enregistrées)
  const hadCtrl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtrl && !window.__reloaded) { window.__reloaded = true; location.reload(); } });
  navigator.serviceWorker.register('sw.js').then(r => r.update()).catch(console.warn);
}
navigator.storage?.persist?.();
keepAwake();
render();
// Rappel mensuel des mensurations, une fois par jour à l'ouverture tant que la fiche du mois manque
setTimeout(() => {
  const d = new Date().toDateString();
  if (monthlyDue(S) && S.settings.notifications && S.lastMeasNotif !== d) {
    S.lastMeasNotif = d; save();
    notify('Mensurations du mois 📏', 'C\'est le moment de remplir ta fiche : 10 tours de mesure et ton taux de masse grasse.', 'mesures');
  }
}, 1500);
