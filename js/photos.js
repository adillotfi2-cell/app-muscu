// Photos de suivi : stockées sur le téléphone (IndexedDB), jamais envoyées ailleurs.

export const POSES = [
  ['face', 'Face', 'Debout face à l\'objectif, pieds écartés de la largeur des hanches, bras légèrement décollés du corps, regard droit. Muscles relâchés, ventre ni rentré ni gonflé.'],
  ['profil', 'Profil', 'Profil droit (épaule droite vers l\'objectif), bras le long du corps, pieds joints, regard droit devant. Posture naturelle.'],
  ['dos', 'Dos', 'Dos à l\'objectif, pieds écartés de la largeur des hanches, bras légèrement décollés du corps. Muscles relâchés.'],
];
export const PHOTO_RULES = [
  'Une fois par mois, le même jour que les mensurations : le matin, à jeun, avant l\'entraînement.',
  'Même endroit, même lumière (idéalement la lumière du jour face à toi, pas de lumière qui tombe du plafond juste au-dessus).',
  'Même tenue : short ou boxer, torse nu.',
  'Téléphone posé à la hauteur du nombril, vertical, à 2–3 m. Utilise le retardateur de 10 s.',
  'Le corps entier dans le cadre : le haut de la tête sur la ligne du haut, les pieds sur la ligne du bas.',
  'Active « Calque » pour superposer la photo précédente et te replacer exactement pareil.',
];

let dbp = null;
function db() {
  if (dbp) return dbp;
  dbp = new Promise((ok, ko) => {
    const r = indexedDB.open('muscu-photos', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('photos', { keyPath: 'id' });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ko(r.error);
  });
  return dbp;
}
const tx = async (mode, fn) => { const d = await db(); return new Promise((ok, ko) => { const t = d.transaction('photos', mode); const st = t.objectStore('photos'); const res = fn(st); t.oncomplete = () => ok(res?.result ?? res); t.onerror = () => ko(t.error); }); };

export const addPhoto = p => tx('readwrite', st => st.put(p));
export const delPhoto = id => tx('readwrite', st => st.delete(id));
export async function listPhotos() {
  const d = await db();
  return new Promise((ok, ko) => {
    const r = d.transaction('photos').objectStore('photos').getAll();
    r.onsuccess = () => ok(r.result.sort((a, b) => new Date(a.date) - new Date(b.date)));
    r.onerror = () => ko(r.error);
  });
}

// Réduit et recadre en 3:4 portrait, JPEG
export async function toJpeg(source, sw, sh, mirror) {
  const W = 900, H = 1200;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const r = W / H, sr = sw / sh;
  let cw = sw, ch = sh, cx = 0, cy = 0;
  if (sr > r) { cw = sh * r; cx = (sw - cw) / 2; } else { ch = sw / r; cy = (sh - ch) / 2; }
  if (mirror) { x.translate(W, 0); x.scale(-1, 1); }
  x.drawImage(source, cx, cy, cw, ch, 0, 0, W, H);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.82));
}
export async function fileToJpeg(file) {
  const bmp = await createImageBitmap(file);
  return toJpeg(bmp, bmp.width, bmp.height, false);
}

// ---------------------------------------------------------------- Appareil photo avec cadre
let stream = null;
export function stopCam() { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } }
export async function startCam(video, facing) {
  stopCam();
  stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
  video.srcObject = stream;
  await video.play();
}
