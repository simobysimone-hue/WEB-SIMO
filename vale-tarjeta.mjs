/* Vale regalo de SIMO: dibujo de la tarjeta (navegador) y correo que la acompaña (servidor).
   Datos: { para, de, mensaje, personas, codigo, caduca: 'AAAA-MM-DD' } */

export const ANCHO = 1080, ALTO = 1440;
const TINTA = '#0B0B0C', PAPEL = '#F6F5F3', BURDEOS = '#5E1727';
const IMPACT = 'Impact, "Arial Black", sans-serif', MANO = 'Caveat, cursive', TEXTO = 'Poppins, system-ui, sans-serif';

export const fechaLarga = iso => new Intl.DateTimeFormat('es-ES', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date(iso + 'T12:00:00'));
/* Sin dedicatoria, la tarjeta lleva una frase de SIMO (sin comillas). */
const dedicatoria = v => v.mensaje ? `«${v.mensaje}»` : 'Una tarde para crear un bolso que no tiene nadie más.';
export const plazas = n => Number(n) === 1 ? '1 persona' : `${Number(n)} personas`;

const cargadas = {}; // cada imagen se descarga una sola vez, aunque la tarjeta se redibuje al escribir
const cargar = src => cargadas[src] ||= new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { delete cargadas[src]; mal(new Error(src)); }; i.src = src; });

/* El logo es negro con el anillo amarillo: se pasa a claro sin tocar el anillo. */
function logoClaro(img) {
  const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
  const x = c.getContext('2d'); x.drawImage(img, 0, 0);
  const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    if (Math.max(p[i], p[i + 1], p[i + 2]) - Math.min(p[i], p[i + 1], p[i + 2]) < 60) { p[i] = 246; p[i + 1] = 245; p[i + 2] = 243; }
  }
  x.putImageData(d, 0, 0); return c;
}

/* Texto centrado que se encoge hasta caber en una línea. */
function linea(x, texto, y, { fuente, tam, peso = '', max = 880, color = TINTA }) {
  x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
  let t = tam; do { x.font = `${peso} ${t}px ${fuente}`.trim(); t -= 2; } while (x.measureText(texto).width > max && t > 20);
  x.fillText(texto, ANCHO / 2, y);
}
/* Dedicatoria: se parte en líneas y se encoge hasta caber en el alto. */
function parrafo(x, texto, centroY, { fuente, tam, peso, max, alto, color }) {
  let t = tam, l;
  for (;; t -= 2) {
    x.font = `${peso} ${t}px ${fuente}`; l = []; let act = '';
    for (const p of texto.split(/\s+/)) { const s = act ? act + ' ' + p : p; if (x.measureText(s).width > max && act) { l.push(act); act = p; } else act = s; }
    if (act) l.push(act);
    if ((l.length * t * 1.08 <= alto && l.every(s => x.measureText(s).width <= max)) || t <= 30) break;
  }
  x.fillStyle = color; x.textAlign = 'center'; x.textBaseline = 'middle';
  l.forEach((s, i) => x.fillText(s, ANCHO / 2, centroY + (i - (l.length - 1) / 2) * t * 1.08));
}

export async function dibujarTarjeta(canvas, v) {
  canvas.width = ANCHO; canvas.height = ALTO;
  const x = canvas.getContext('2d');
  const [logo, grano, cinta, tacha] = await Promise.all(['brand/logo-negro.png', 'img/grano-cuero.webp', 'img/cinta-lent-dorada.webp', 'img/tachuela-dorada.webp'].map(cargar));
  await Promise.all([`700 60px Caveat`, `600 30px Poppins`, `500 30px Poppins`].map(f => document.fonts.load(f, 'áñ¡')));

  x.fillStyle = PAPEL; x.fillRect(0, 0, ANCHO, ALTO);

  // Parte de arriba: la tapa de un SIMO burdeos, con su curva
  const tapa = new Path2D(); tapa.moveTo(0, 0); tapa.lineTo(ANCHO, 0); tapa.lineTo(ANCHO, 640); tapa.quadraticCurveTo(ANCHO / 2, 540, 0, 640); tapa.closePath();
  x.save(); x.shadowColor = 'rgba(0,0,0,.38)'; x.shadowBlur = 34; x.shadowOffsetY = 14; x.fillStyle = BURDEOS; x.fill(tapa); x.restore();
  x.save(); x.clip(tapa);
  x.globalCompositeOperation = 'overlay'; x.globalAlpha = .75; x.fillStyle = x.createPattern(grano, 'repeat'); x.fillRect(0, 0, ANCHO, 660);
  x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1;
  const luz = x.createRadialGradient(ANCHO * .4, 160, 60, ANCHO * .5, 300, 820); luz.addColorStop(0, 'rgba(255,255,255,.16)'); luz.addColorStop(.6, 'rgba(255,255,255,0)'); luz.addColorStop(1, 'rgba(0,0,0,.35)');
  x.fillStyle = luz; x.fillRect(0, 0, ANCHO, 660);
  x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 10; x.shadowOffsetY = 4;
  x.drawImage(cinta, 0, 10, cinta.naturalWidth, cinta.naturalHeight - 20, 0, 56, ANCHO, 90); x.restore();
  // Tachuelas siguiendo la curva de la tapa
  for (let k = 0; k <= 10; k++) {
    const u = k / 10, px = 50 + u * (ANCHO - 100), py = 640 - 200 * u * (1 - u) - 46, r = k % 2 ? 11 : 21;
    x.save(); x.shadowColor = 'rgba(0,0,0,.55)'; x.shadowBlur = 8; x.shadowOffsetY = 4; x.drawImage(tacha, px - r, py - r, r * 2, r * 2); x.restore();
  }
  x.restore();
  const claro = logoClaro(logo), lw = 470, lh = lw * claro.height / claro.width;
  x.drawImage(claro, (ANCHO - lw) / 2, 172, lw, lh);
  linea(x, 'VALE REGALO', 482, { fuente: IMPACT, tam: 78, color: PAPEL });

  // Personalización
  linea(x, 'para', 728, { fuente: MANO, peso: '700', tam: 58, color: BURDEOS });
  linea(x, v.para || 'ti', 842, { fuente: IMPACT, tam: 116, max: 900 });
  parrafo(x, dedicatoria(v), 966, { fuente: MANO, peso: '700', tam: 60, max: 860, alto: 178, color: '#222' });
  if (v.de) linea(x, `de ${v.de}`, 1116, { fuente: MANO, peso: '700', tam: 58, color: BURDEOS });

  // Qué es y código
  linea(x, `Taller Customiza tu SIMO · ${plazas(v.personas || 1)}`, 1192, { fuente: TEXTO, peso: '600', tam: 33 });
  x.strokeStyle = TINTA; x.lineWidth = 3; x.beginPath(); const bx = 190, by = 1226, bw = ANCHO - 380, bh = 104, r = 12;
  x.moveTo(bx + r, by); x.arcTo(bx + bw, by, bx + bw, by + bh, r); x.arcTo(bx + bw, by + bh, bx, by + bh, r); x.arcTo(bx, by + bh, bx, by, r); x.arcTo(bx, by, bx + bw, by, r); x.closePath();
  x.fillStyle = '#fff'; x.fill(); x.stroke();
  linea(x, v.codigo, 1300, { fuente: IMPACT, tam: 62, color: BURDEOS, max: bw - 60 });
  linea(x, `Válido hasta el ${fechaLarga(v.caduca)} · Casa de las Alajas, Madrid`, 1386, { fuente: TEXTO, peso: '500', tam: 27, color: '#555', max: 960 });
}

/* Correo con el vale. Los programas de correo no permiten animaciones ni letras propias:
   lleva la tarjeta en versión fija y un botón a la página donde se abre. */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function correoVale(v, { base, enlace }) {
  const mano = "font-family:'Segoe Script','Bradley Hand','Snell Roundhand',cursive", impact = 'font-family:Impact,Haettenschweiler,\'Arial Black\',sans-serif;font-weight:400', texto = 'font-family:Arial,Helvetica,sans-serif';
  const asunto = v.de ? `${v.de} te regala un taller SIMO` : 'Tienes un taller SIMO de regalo';
  const html = `<div style="background:#ECE8E1;padding:28px 12px;${texto};color:#0B0B0C">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;border-collapse:separate;background:#F6F5F3;border-radius:6px;overflow:hidden">
<tr><td align="center" bgcolor="#5E1727" style="background:#5E1727;padding:34px 24px 30px"><img src="${base}/brand/logo-blanco.png" width="190" alt="SIMO" style="display:block;width:190px;height:auto;margin:0 auto 14px;color:#F6F5F3;font-size:34px"><div style="${impact};font-size:36px;letter-spacing:1px;color:#F6F5F3;line-height:1.1">VALE REGALO</div></td></tr>
<tr><td style="padding:0;line-height:0;font-size:0"><img src="${base}/img/cinta-correo.jpg" width="520" alt="" style="display:block;width:100%;height:auto"></td></tr>
<tr><td align="center" style="padding:30px 28px 8px"><div style="${mano};font-size:20px;color:#5E1727">para</div><div style="${impact};font-size:46px;line-height:1.1;margin:2px 0 14px">${esc(v.para || 'ti')}</div>
<div style="${mano};font-size:20px;line-height:1.45;color:#222">${esc(dedicatoria(v))}</div>
${v.de ? `<div style="${mano};font-size:20px;color:#5E1727;margin-top:14px">de ${esc(v.de)}</div>` : ''}</td></tr>
<tr><td align="center" style="padding:20px 28px 6px"><a href="${esc(enlace)}" style="display:inline-block;background:#0B0B0C;color:#F6F5F3;text-decoration:none;${texto};font-size:14px;font-weight:bold;letter-spacing:1px;padding:16px 30px;border-radius:6px">ABRIR MI REGALO</a></td></tr>
<tr><td align="center" style="padding:18px 28px 30px"><div style="font-size:15px;line-height:1.5"><b>Taller Customiza tu SIMO · ${plazas(v.personas || 1)}</b><br>Personaliza tu propio bolso en Madrid, con todos los materiales, vino y picoteo.</div>
<div style="${impact};font-size:28px;letter-spacing:1px;color:#5E1727;background:#ffffff;border:1px solid #0B0B0C;border-radius:6px;padding:12px 10px;margin:18px auto 10px;max-width:330px">${esc(v.codigo)}</div>
<div style="font-size:12px;color:#555;line-height:1.6">Con este código eliges tu fecha en la web, sin pagar nada.<br>Válido hasta el ${fechaLarga(v.caduca)}.</div></td></tr>
</table><p style="text-align:center;font-size:12px;color:#666;margin:16px 0 0">SIMO · Made to be yours · Madrid</p></div>`;
  const text = `${asunto}\n\nPara ${v.para || 'ti'}\n${dedicatoria(v)}\n${v.de ? `De ${v.de}\n` : ''}\nTaller Customiza tu SIMO · ${plazas(v.personas || 1)}\nCódigo: ${v.codigo}\nVálido hasta el ${fechaLarga(v.caduca)}\n\nAbre tu regalo y elige tu fecha: ${enlace}\n\nSIMO · Madrid`;
  return { asunto, html, text };
}

/* Justificante para quien paga. Sin enviadoA, es quien entregará la tarjeta en mano. */
export function correoComprador(v, { base, enlace, total, enviadoA }) {
  const importe = ((total || 0) / 100).toFixed(2).replace('.', ',') + ' €';
  const asunto = enviadoA ? `Tu regalo para ${v.para} ya está enviado` : `Tu vale regalo para ${v.para} está listo`;
  const que = enviadoA ? `Hemos enviado la tarjeta a ${enviadoA}. Si no la ve, que mire en correo no deseado, o pásale tú el enlace.`
    : 'Abre la tarjeta para descargarla e imprimirla, o envíale el enlace a quien quieras.';
  const uso = `Quien lo reciba elige su fecha en la web con el código, sin pagar nada, hasta el ${fechaLarga(v.caduca)}. Guarda este correo: quien tenga el código puede usarlo.`;
  const filas = [['Para', v.para], ['Taller', `Customiza tu SIMO · ${plazas(v.personas)}`], ['Código', v.codigo], ['Total pagado', importe]];
  const html = `<div style="background:#ECE8E1;padding:28px 12px;font-family:Arial,Helvetica,sans-serif;color:#0B0B0C"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#F6F5F3;border-radius:6px;overflow:hidden">
<tr><td align="center" bgcolor="#5E1727" style="background:#5E1727;padding:24px"><img src="${base}/brand/logo-blanco.png" width="140" alt="SIMO" style="display:block;width:140px;height:auto;margin:0 auto;color:#F6F5F3;font-size:28px"></td></tr>
<tr><td style="padding:28px"><p style="font-family:Impact,Haettenschweiler,'Arial Black',sans-serif;font-size:28px;line-height:1.15;margin:0 0 12px">${esc(asunto)}</p><p style="font-size:15px;line-height:1.6;margin:0 0 18px">${esc(que)}</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="font-size:15px;line-height:1.8">${filas.map(([a, b]) => `<tr><td style="padding-right:18px;color:#555">${a}</td><td><b>${esc(b)}</b></td></tr>`).join('')}</table>
<p style="margin:22px 0"><a href="${esc(enlace)}" style="display:inline-block;background:#0B0B0C;color:#F6F5F3;text-decoration:none;font-size:14px;font-weight:bold;letter-spacing:1px;padding:15px 26px;border-radius:6px">VER LA TARJETA</a></p>
<p style="font-size:13px;color:#555;line-height:1.6;margin:0">${esc(uso)}</p></td></tr></table></div>`;
  return { asunto, html, text: `${asunto}\n\n${que}\n\n${filas.map(f => f.join(': ')).join('\n')}\n\nVer la tarjeta: ${enlace}\n\n${uso}\n\nSIMO · Madrid` };
}
