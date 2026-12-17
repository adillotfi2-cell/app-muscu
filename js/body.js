// Corps « statue grecque » : image en marbre + carte des muscles (un niveau de gris par muscle).
// Chaque muscle se teinte selon le volume de la semaine ; on touche un muscle pour le détail.

const IDS = [null, null, 'pecs', 'delt_ant', 'delt_lat', 'delt_post', 'biceps', 'triceps', 'avbras', 'abdos', 'obliques',
  'trapezes', 'dos', 'lombaires', 'fessiers', 'abducteurs', 'quadri', 'ischios', 'adducteurs', 'mollets'];
const W = 1000, H = 774;

const STOPS = [
  [0, [255, 214, 120]],
  [0.4, [255, 170, 60]],
  [0.75, [255, 95, 40]],
  [1, [235, 30, 45]],
];
export function heatColor(ratio, over) {
  if (over) return [150, 0, 60];
  const r = Math.max(0, Math.min(1, ratio));
  for (let i = 1; i < STOPS.length; i++) {
    if (r <= STOPS[i][0]) {
      const [a, ca] = STOPS[i - 1], [b, cb] = STOPS[i];
      const t = (r - a) / (b - a);
      return ca.map((v, k) => Math.round(v + (cb[k] - v) * t));
    }
  }
  return STOPS[STOPS.length - 1][1];
}

let assets = null;
function loadAssets() {
  if (assets) return assets;
  const img = src => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });
  assets = Promise.all([img('assets/statue.jpg'), img('assets/muscles.png')]).then(([base, lab]) => {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(lab, 0, 0, W, H);
    const ld = x.getImageData(0, 0, W, H).data;
    const ids = new Uint8Array(W * H);
    for (let i = 0; i < ids.length; i++) ids[i] = Math.round(ld[i * 4] / 12);
    x.clearRect(0, 0, W, H); x.drawImage(base, 0, 0, W, H);
    const bd = x.getImageData(0, 0, W, H);
    return { ids, base: bd };
  });
  assets.catch(() => { assets = null; });
  return assets;
}

const states = new Map();
let seq = 0;

// state: { muscleId: { ratio, over } }
export function bodyHTML(state, selected, cls = '') {
  const k = ++seq;
  states.set(k, { state, selected });
  if (states.size > 20) states.delete(states.keys().next().value);
  return `<div class="statue ${cls}">
    <canvas class="st-base" width="${W}" height="${H}" data-k="${k}" data-a="bodyTap"></canvas>
    <canvas class="st-pulse" width="${W}" height="${H}"></canvas>
    <span class="st-l l1">FACE</span><span class="st-l l2">DOS</span>
  </div>`;
}

export function paintBodies(root = document) {
  const cvs = root.querySelectorAll('canvas.st-base:not([data-done])');
  if (!cvs.length) return;
  loadAssets().then(({ ids, base }) => {
    cvs.forEach(cv => {
      const conf = states.get(+cv.dataset.k);
      if (!conf || !cv.isConnected) return;
      cv.dataset.done = '1';
      const { state, selected } = conf;
      const col = IDS.map(m => {
        if (!m) return null;
        const s = state[m] || { ratio: 0, over: false };
        if (!s.over && !(s.ratio > 0)) return null;
        const a = s.over ? 0.9 : 0.35 + 0.6 * Math.min(1, s.ratio);
        return [...heatColor(s.ratio, s.over), a];
      });
      const out = new ImageData(new Uint8ClampedArray(base.data), W, H);
      const o = out.data, b = base.data;
      const pulse = new ImageData(W, H), p = pulse.data;
      const selId = selected ? IDS.indexOf(selected) : -1;
      let hasPulse = false;
      for (let i = 0, j = 0; i < ids.length; i++, j += 4) {
        const id = ids[i];
        if (id < 2) continue;
        const lum = (b[j] * 0.3 + b[j + 1] * 0.59 + b[j + 2] * 0.11) / 255;
        const c = col[id];
        if (c) {
          // teinte façon « multiply » qui garde le relief du marbre, plus un léger éclat
          const k = Math.min(1, lum * 1.35);
          const a = c[3];
          o[j] = b[j] * (1 - a) + c[0] * k * a;
          o[j + 1] = b[j + 1] * (1 - a) + c[1] * k * a;
          o[j + 2] = b[j + 2] * (1 - a) + c[2] * k * a;
        }
        const over = c && c[0] === 150 && c[1] === 0;
        if (id === selId || over) {
          hasPulse = true;
          const g = id === selId ? [255, 236, 200] : [255, 40, 90];
          p[j] = g[0]; p[j + 1] = g[1]; p[j + 2] = g[2]; p[j + 3] = Math.round(120 + 110 * lum);
        }
      }
      cv.getContext('2d').putImageData(out, 0, 0);
      const pc = cv.nextElementSibling;
      if (hasPulse) pc.getContext('2d').putImageData(pulse, 0, 0);
      pc.classList.toggle('on', hasPulse);
      cv.parentElement.classList.add('ready');
    });
  }).catch(() => cvs.forEach(cv => cv.parentElement.classList.add('err')));
}

// Muscle sous le doigt (cherche autour si on touche juste à côté)
export async function muscleAt(cv, clientX, clientY) {
  const { ids } = await loadAssets();
  const r = cv.getBoundingClientRect();
  const x = Math.round((clientX - r.left) / r.width * W), y = Math.round((clientY - r.top) / r.height * H);
  for (let rad = 0; rad <= 18; rad += 3) {
    for (let dy = -rad; dy <= rad; dy += 3) for (let dx = -rad; dx <= rad; dx += 3) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= W || yy >= H) continue;
      const id = ids[yy * W + xx];
      if (id >= 2) return IDS[id];
    }
  }
  return null;
}
