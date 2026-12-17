// Graphiques SVG simples : courbe dans le temps et radar d'équilibre.

const fmt = v => (+v).toLocaleString('fr-FR', { maximumFractionDigits: 1 });

// points : [{ x: Date|string, y: number }]
export function lineChart(points, { unit = '', color = '#ff8a3d', height = 160, neutral = false } = {}) {
  const pts = points.filter(p => p.y != null && !isNaN(p.y)).map(p => ({ x: new Date(p.x).getTime(), y: +p.y }))
    .sort((a, b) => a.x - b.x);
  if (pts.length < 2) return `<div class="chart-empty muted small">${pts.length ? `Une seule valeur (${fmt(pts[0].y)} ${unit}) : la courbe apparaîtra à la prochaine.` : 'Pas encore de données.'}</div>`;
  const W = 340, H = height, L = 38, R = 10, T = 12, B = 22;
  let y0 = Math.min(...pts.map(p => p.y)), y1 = Math.max(...pts.map(p => p.y));
  if (y0 === y1) { y0 -= 1; y1 += 1; }
  const pad = (y1 - y0) * 0.12; y0 -= pad; y1 += pad;
  const x0 = pts[0].x, x1 = pts[pts.length - 1].x || x0 + 1;
  const X = x => L + (x - x0) / Math.max(1, x1 - x0) * (W - L - R);
  const Y = y => T + (1 - (y - y0) / (y1 - y0)) * (H - T - B);
  const d = pts.map((p, i) => `${i ? 'L' : 'M'}${X(p.x).toFixed(1)},${Y(p.y).toFixed(1)}`).join('');
  const area = `${d}L${X(pts[pts.length - 1].x).toFixed(1)},${H - B}L${X(pts[0].x).toFixed(1)},${H - B}Z`;
  const ticks = [y0 + pad, (y0 + y1) / 2, y1 - pad];
  const dl = t => new Date(t).toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' });
  const first = pts[0].y, last = pts[pts.length - 1].y;
  const delta = last - first;
  const gid = 'g' + Math.random().toString(36).slice(2, 7);
  return `<div class="chart"><div class="chart-head"><b>${fmt(last)} ${unit}</b>
      <span class="${neutral ? 'muted' : delta >= 0 ? 'up' : 'down'}">${delta >= 0 ? '+' : ''}${fmt(delta)} ${unit}</span></div>
    <svg viewBox="0 0 ${W} ${H}" class="chart-svg">
      <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${color}" stop-opacity=".35"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient></defs>
      ${ticks.map(t => `<line x1="${L}" x2="${W - R}" y1="${Y(t)}" y2="${Y(t)}" stroke="#2b303b" stroke-dasharray="3 4"/><text x="${L - 5}" y="${Y(t) + 4}" text-anchor="end" class="ax">${fmt(t)}</text>`).join('')}
      <path d="${area}" fill="url(#${gid})"/>
      <path d="${d}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      ${pts.map(p => `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="3" fill="${color}"/>`).join('')}
      <text x="${L}" y="${H - 5}" class="ax">${dl(x0)}</text>
      <text x="${W - R}" y="${H - 5}" text-anchor="end" class="ax">${dl(x1)}</text>
    </svg></div>`;
}

// axes : [{ label, value (0..1.5), sub }]
export function radarChart(axes) {
  const W = 320, C = W / 2, Rr = 105, n = axes.length;
  const pt = (i, r) => { const a = -Math.PI / 2 + i * 2 * Math.PI / n; return [C + Math.cos(a) * r, C + 8 + Math.sin(a) * r]; };
  const ring = f => axes.map((_, i) => pt(i, Rr * f).map(v => v.toFixed(1)).join(',')).join(' ');
  const shape = axes.map((a, i) => pt(i, Rr * Math.min(1.5, a.value) / 1.5).map(v => v.toFixed(1)).join(',')).join(' ');
  return `<svg viewBox="0 0 ${W} ${W + 10}" class="radar">
    ${[1 / 3, 2 / 3, 1].map(f => `<polygon points="${ring(f)}" fill="none" stroke="#2b303b"/>`).join('')}
    <polygon points="${ring(1 / 1.5)}" fill="rgba(60,207,145,.08)" stroke="#3ccf91" stroke-dasharray="4 4"/>
    ${axes.map((_, i) => { const [x, y] = pt(i, Rr); return `<line x1="${C}" y1="${C + 8}" x2="${x}" y2="${y}" stroke="#2b303b"/>`; }).join('')}
    <polygon points="${shape}" fill="rgba(255,90,54,.30)" stroke="#ff5a36" stroke-width="2"/>
    ${axes.map((a, i) => { const [x, y] = pt(i, Rr + 22); const weak = a.value < 0.7; return `<text x="${x}" y="${y}" text-anchor="middle" class="rl ${weak ? 'weak' : ''}">${a.label}</text><text x="${x}" y="${y + 13}" text-anchor="middle" class="rs">${a.sub}</text>`; }).join('')}
  </svg>`;
}
