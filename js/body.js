// Carte du corps (face + dos) dessinée en SVG, avec un motif de fibres par muscle.
// Coordonnées : chaque forme est décrite pour le côté gauche de l'image (dx < 0
// par rapport à l'axe du corps), puis reproduite en miroir.

const FRONT_C = 110;
const BACK_C = 330;

function smooth(pts) {
  // Courbe fermée de Catmull-Rom convertie en Béziers cubiques
  const n = pts.length;
  let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6, c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6, c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += `C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
  }
  return d + 'Z';
}

function ellipsePts(cx, cy, rx, ry, rotDeg = 0, n = 10) {
  const r = rotDeg * Math.PI / 180, pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * Math.PI * 2;
    const x = rx * Math.cos(t), y = ry * Math.sin(t);
    pts.push([cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)]);
  }
  return pts;
}

function rectPts(x, y, w, h) {
  const k = 3;
  return [[x + k, y], [x + w - k, y], [x + w, y + k], [x + w, y + h - k], [x + w - k, y + h], [x + k, y + h], [x, y + h - k], [x, y + k]];
}

// Formes : [muscle | null (peau), points côté gauche (dx,y), angle des fibres, symétrique ?]
const FRONT = [
  [null, ellipsePts(0, 34, 20, 26), 0, false],
  [null, [[-11, 56], [11, 56], [13, 76], [-13, 76]], 0, false],
  [null, [[-14, 72], [-48, 84], [-54, 132], [-48, 200], [-50, 240], [-30, 262], [0, 262], [0, 72]], 0, true],
  [null, ellipsePts(-84, 262, 8, 13, 10), 0, true],
  [null, ellipsePts(-28, 346, 12, 11), 0, true],
  [null, ellipsePts(-30, 440, 11, 7), 0, true],
  ['trapezes', [[-12, 64], [-42, 82], [-22, 80], [-11, 74]], 25, true],
  ['delt_ant', [[-42, 84], [-54, 84], [-58, 98], [-56, 116], [-48, 120], [-42, 104]], 80, true],
  ['delt_lat', [[-54, 84], [-66, 90], [-72, 106], [-66, 122], [-57, 118], [-58, 98]], 85, true],
  ['pecs', [[-2, 86], [-20, 82], [-40, 88], [-48, 104], [-42, 122], [-26, 130], [-8, 128], [-2, 118]], 12, true],
  ['biceps', ellipsePts(-66, 154, 9, 27, 8), 88, true],
  ['avbras', ellipsePts(-76, 214, 9, 32, 12), 80, true],
  ['abdos', rectPts(-15, 134, 13, 20), 90, true],
  ['abdos', rectPts(-15, 157, 13, 20), 90, true],
  ['abdos', rectPts(-14, 180, 12, 20), 90, true],
  ['abdos', [[-13, 203], [-2, 203], [-2, 240], [-8, 236]], 90, true],
  ['obliques', [[-18, 134], [-40, 128], [-48, 152], [-46, 192], [-34, 224], [-18, 226], [-17, 180]], 60, true],
  ['abducteurs', [[-38, 226], [-48, 238], [-52, 262], [-46, 276], [-40, 252]], 75, true],
  ['adducteurs', [[-4, 248], [-12, 250], [-14, 292], [-10, 304], [-5, 298], [-3, 262]], 70, true],
  ['quadri', [[-14, 248], [-28, 238], [-44, 252], [-50, 290], [-44, 326], [-30, 336], [-18, 328], [-14, 298]], 88, true],
  ['mollets', [[-20, 360], [-38, 358], [-44, 384], [-40, 412], [-32, 426], [-24, 412], [-20, 384]], 90, true],
];

const BACK = [
  [null, ellipsePts(0, 34, 20, 26), 0, false],
  [null, [[-11, 56], [11, 56], [13, 76], [-13, 76]], 0, false],
  [null, [[-14, 72], [-48, 84], [-54, 132], [-48, 200], [-50, 240], [-30, 262], [0, 262], [0, 72]], 0, true],
  [null, ellipsePts(-84, 262, 8, 13, 10), 0, true],
  [null, ellipsePts(-28, 346, 11, 10), 0, true],
  [null, ellipsePts(-30, 440, 11, 7), 0, true],
  ['trapezes', [[0, 58], [-14, 66], [-46, 84], [-24, 98], [-8, 132], [0, 138]], 30, true],
  ['delt_lat', [[-56, 86], [-68, 90], [-74, 106], [-68, 122], [-62, 116], [-64, 98]], 85, true],
  ['delt_post', [[-44, 86], [-56, 86], [-64, 98], [-62, 116], [-50, 110], [-42, 98]], 20, true],
  ['dos', [[-24, 100], [-46, 98], [-52, 122], [-48, 160], [-36, 196], [-16, 206], [-11, 170], [-9, 134]], 45, true],
  ['triceps', ellipsePts(-66, 152, 9, 27, 8), 88, true],
  ['avbras', ellipsePts(-76, 214, 9, 32, 12), 80, true],
  ['lombaires', [[0, 146], [-8, 140], [-13, 204], [-12, 226], [0, 230]], 90, true],
  ['obliques', [[-38, 196], [-48, 168], [-50, 210], [-42, 226], [-16, 222], [-16, 208]], 60, true],
  ['abducteurs', [[-18, 222], [-42, 224], [-52, 242], [-46, 252], [-30, 238]], 30, true],
  ['fessiers', [[0, 234], [-14, 228], [-38, 232], [-50, 258], [-44, 284], [-22, 292], [-4, 284]], 40, true],
  ['adducteurs', [[-3, 292], [-9, 294], [-9, 322], [-4, 318]], 80, true],
  ['ischios', [[-9, 294], [-22, 294], [-44, 288], [-48, 314], [-42, 336], [-28, 342], [-14, 334], [-9, 312]], 90, true],
  ['mollets', [[-16, 354], [-36, 352], [-46, 376], [-42, 402], [-30, 414], [-20, 400], [-16, 376]], 90, true],
];

function build(shapes, c) {
  const out = [];
  for (const [muscle, pts, angle, sym] of shapes) {
    const left = pts.map(([x, y]) => [c + x, y]);
    out.push({ muscle, d: smooth(left), angle });
    if (sym) out.push({ muscle, d: smooth(pts.map(([x, y]) => [c - x, y]).reverse()), angle: -angle });
  }
  return out;
}

const SHAPES = [...build(FRONT, FRONT_C), ...build(BACK, BACK_C)];

// Couleur selon le ratio séries / cible
const STOPS = [
  [0, [58, 63, 75]],
  [0.35, [242, 193, 78]],
  [0.7, [242, 140, 56]],
  [1, [230, 57, 70]],
];
export function heatColor(ratio, over) {
  if (over) return 'rgb(150,10,40)';
  const r = Math.max(0, Math.min(1, ratio));
  for (let i = 1; i < STOPS.length; i++) {
    if (r <= STOPS[i][0]) {
      const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i];
      const t = (r - a) / (b - a);
      const c = ca.map((v, k) => Math.round(v + (cb[k] - v) * t));
      return `rgb(${c.join(',')})`;
    }
  }
  return 'rgb(230,57,70)';
}

// state: { muscleId: { ratio, over } }
export function bodySVG(state, selected) {
  const angles = [...new Set(SHAPES.map(s => s.angle))];
  const pats = angles.map(a => `<pattern id="fib${a < 0 ? 'm' + -a : a}" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(${a + 90})"><line x1="0" y1="0" x2="0" y2="4" stroke="rgba(0,0,0,.35)" stroke-width="1.1"/></pattern>`).join('');
  const pid = a => `fib${a < 0 ? 'm' + -a : a}`;
  const paths = SHAPES.map(s => {
    if (!s.muscle) return `<path d="${s.d}" fill="#2a2e38" stroke="#14161c" stroke-width="1"/>`;
    const st = state[s.muscle] || { ratio: 0, over: false };
    const fill = heatColor(st.ratio, st.over);
    const cls = 'm' + (st.over ? ' over' : '') + (selected === s.muscle ? ' sel' : '');
    return `<g class="${cls}" data-a="muscle" data-m="${s.muscle}"><path d="${s.d}" fill="${fill}" stroke="#101217" stroke-width="1.2"/><path d="${s.d}" fill="url(#${pid(s.angle)})" pointer-events="none"/></g>`;
  }).join('');
  return `<svg class="body" viewBox="0 0 440 455" xmlns="http://www.w3.org/2000/svg">
    <defs>${pats}<radialGradient id="shade" cx="50%" cy="35%" r="70%"><stop offset="0" stop-color="#fff" stop-opacity=".10"/><stop offset="1" stop-color="#000" stop-opacity=".25"/></radialGradient></defs>
    ${paths}
    <text x="${FRONT_C}" y="453" text-anchor="middle" class="lbl">FACE</text>
    <text x="${BACK_C}" y="453" text-anchor="middle" class="lbl">DOS</text>
  </svg>`;
}
