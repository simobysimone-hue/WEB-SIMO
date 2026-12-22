/* Telas de SIMO: lista, muestras y relleno del dibujo.
   Lo usan el diseñador de bolsos (disena.js) y la elección de telas del taller (telas.html), para que se vean igual. */
export const TELAS = [
  { grupo: 'Algodón', extra: 0, items: [
    { id: 'algodon-blanca', nombre: 'Blanca', color: '#F1EEE7', tejido: true },
    { id: 'algodon-gris', nombre: 'Gris', color: '#7E8184', tejido: true },
    { id: 'algodon-negra', nombre: 'Negra', color: '#1E1E20', tejido: true } ] },
  { grupo: 'Polipiel · efecto cuero', extra: 5, items: [
    // Negra: foto real de la polipiel. Resto: su color con el mismo grano de cuero (img/grano-cuero.webp).
    { id: 'negra', nombre: 'Negra', img: 'img/tela-polipiel-negra.webp', color: '#1B1B1D' },
    { id: 'roja', nombre: 'Roja', color: '#B81D35', cuero: true },
    { id: 'turquesa', nombre: 'Turquesa', color: '#1FA8A1', cuero: true },
    { id: 'marron', nombre: 'Marrón', color: '#6A3820', cuero: true },
    { id: 'polipiel-blanca', nombre: 'Blanca', color: '#EAE7E2', cuero: true },
    { id: 'roja-oscura', nombre: 'Roja oscura', color: '#8C1D32', cuero: true },
    { id: 'beige', nombre: 'Beige', color: '#C9BC9C', cuero: true },
    { id: 'plateada', nombre: 'Plateada', color: '#B4B6BA', cuero: true, brillo: true } ] },
  { grupo: 'Estampadas', items: [
    { id: 'serpiente-dorada', nombre: 'Serpiente dorada', img: 'img/tela-serpiente-dorada.webp', color: '#8E7650', extra: 5 },
    { id: 'serpiente', nombre: 'Serpiente', img: 'img/tela-serpiente.webp', color: '#6E6A62', extra: 5 } ] }
];

export function rellenoTela(t, id, x, y, w, h) {
  if (t.img) return `<pattern id="${id}" patternUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${t.color}"/><image href="${t.img}" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice"/></pattern>`;
  // Polipiel de color: color liso + grano de cuero real fundido encima (overlay) y, si es plateada, un brillo.
  if (t.cuero) return `<pattern id="${id}" patternUnits="userSpaceOnUse" x="${x}" y="${y}" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="${t.color}"/><image href="img/grano-cuero.webp" width="${w}" height="${h}" preserveAspectRatio="xMidYMid slice" style="mix-blend-mode:overlay" opacity="${t.color > '#C' ? .7 : 1}"/>${t.brillo ? `<rect width="${w}" height="${h}" fill="url(#brilloMetal)"/>` : ''}</pattern>`;
  if (t.tejido) return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="4" height="4"><rect width="4" height="4" fill="${t.color}"/><path d="M0 1h4M0 3h4" stroke="rgba(0,0,0,.07)" stroke-width=".8"/><path d="M1 0v4M3 0v4" stroke="rgba(255,255,255,.06)" stroke-width=".8"/></pattern>`;
  return `<pattern id="${id}" patternUnits="userSpaceOnUse" width="10" height="10"><rect width="10" height="10" fill="${t.color}"/></pattern>`;
}

export const muestraTela = t => t.img ? `background-image:url(${t.img})`
  : t.cuero ? `background:${t.brillo ? 'linear-gradient(135deg,rgba(255,255,255,.35),rgba(255,255,255,0) 40%,rgba(255,255,255,.25) 65%,rgba(0,0,0,.1)),' : ''}url(img/grano-cuero.webp) center/300px,${t.color};background-blend-mode:${t.brillo ? 'normal,' : ''}overlay`
  : `background:${t.color}`;

const TELA = Object.fromEntries(TELAS.flatMap(g => g.items.map(t => [t.id, t])));
/* Bolso del taller (30 × 20 cm) con la tela de la tapa y la de la base. id: distinto en cada dibujo de la página. */
export function bolsoTelas(tapa, base, id) {
  const vacia = { color: '#D8D3CB' }, W = 270, H = 180, x = 75, y = 44, fb = y + 112;
  const patron = (t, n) => rellenoTela(TELA[t] || vacia, `${n}-${id}`, x - 9, y - 6, W + 18, H + 12);
  const texto = !tapa && !base ? 'Elige las telas y mira cómo queda' : '';
  return `<svg viewBox="0 0 420 280" xmlns="http://www.w3.org/2000/svg"><defs>${patron(base, 'base')}${patron(tapa, 'tapa')}
    <linearGradient id="brilloMetal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".35"/><stop offset=".35" stop-color="#fff" stop-opacity=".05"/><stop offset=".6" stop-color="#fff" stop-opacity=".3"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>
    <linearGradient id="luz-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".22"/><stop offset=".55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".12"/></linearGradient>
    <linearGradient id="sombra-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity=".38"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>
    <radialGradient id="suelo-${id}"><stop offset="0" stop-color="#000" stop-opacity=".28"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient></defs>
    <ellipse cx="${x + W / 2}" cy="${y + H + 8}" rx="${W * .56}" ry="10" fill="url(#suelo-${id})"/>
    <rect x="${x}" y="${y}" width="${W}" height="${H}" rx="7" fill="url(#base-${id})"/>
    <rect x="${x}" y="${y}" width="${W}" height="${H}" rx="7" fill="url(#luz-${id})" stroke="rgba(0,0,0,.28)"/>
    <rect x="${x}" y="${fb}" width="${W}" height="16" fill="url(#sombra-${id})"/>
    <path d="M${x} ${fb}V${y + 7}q0-7 7-7h${W - 14}q7 0 7 7V${fb}z" fill="url(#tapa-${id})"/>
    <path d="M${x} ${fb}V${y + 7}q0-7 7-7h${W - 14}q7 0 7 7V${fb}z" fill="url(#luz-${id})"/>
    <path d="M${x + 1} ${fb - 1}h${W - 2}" stroke="rgba(0,0,0,.45)" stroke-width="1.4"/><path d="M${x + 1} ${fb - 3}h${W - 2}" stroke="rgba(255,255,255,.18)"/>
    ${texto ? `<text x="210" y="${y + 62}" text-anchor="middle" font-family="Poppins, sans-serif" font-size="13" fill="#555">${texto}</text>` : ''}</svg>`;
}
