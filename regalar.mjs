/* Sección «Regalar un taller» de talleres.html: vista previa de la tarjeta en vivo y pago del vale (POST /api/vale). */
import { dibujarTarjeta, plazas } from './vale-tarjeta.mjs';
import { VALE } from './precios.mjs';

const $ = id => document.getElementById(id), f = $('gift-form'), c = $('gift-card');
const money = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const caduca = (() => { const d = new Date(); d.setMonth(d.getMonth() + VALE.meses); return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid' }).format(d); })();
const ERRORES = {
  PARA_INVALIDO: ['Escribe para quién es el regalo.', 'para'], DE_INVALIDO: ['Escribe de parte de quién es.', 'de'],
  EMAIL_INVALIDO: ['Revisa tu email.', 'email'], EMAIL_REGALO_INVALIDO: ['Revisa el email de quien recibe el regalo.', 'emailRegalo'],
  PERSONAS_INVALIDAS: ['Revisa el número de personas.', 'personas'], STRIPE_NO_CONFIGURADO: ['El pago todavía no está activado.']
};
const esEmail = v => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
const datos = () => { const d = Object.fromEntries(new FormData(f)); for (const k in d) d[k] = d[k].trim(); d.personas = Number(d.personas); if (d.entrega !== 'email') d.emailRegalo = ''; return d; };
const tarjeta = d => ({ para: d.para || 'quien tú quieras', de: d.de, mensaje: d.mensaje.replace(/\s+/g, ' '), personas: d.personas, codigo: 'SU CÓDIGO', caduca });
const aviso = (msg, campo) => { const t = $('gift-toast'); t.textContent = msg; t.hidden = false; if (campo) f.elements[campo].focus(); };

for (let i = 1; i <= VALE.maximo; i++) f.elements.personas.append(new Option(plazas(i), i));

let espera = 0, visible = false;
function pintar() {
  const d = datos();
  $('gift-email-row').hidden = d.entrega !== 'email';
  $('gift-total').textContent = $('gift-pay-total').textContent = money.format(d.personas * VALE.precio / 100);
  $('gift-count').textContent = `${d.mensaje.length} de 160`;
  if (!visible) return;
  clearTimeout(espera);
  espera = setTimeout(() => dibujarTarjeta(c, tarjeta(d)).catch(() => { c.hidden = true; }), 120);
}
f.addEventListener('input', pintar);
f.addEventListener('change', pintar);
// La tarjeta se dibuja cuando la sección está cerca, para no cargar sus fotos antes de tiempo.
new IntersectionObserver((e, o) => { if (e.some(x => x.isIntersecting)) { visible = true; o.disconnect(); pintar(); } }, { rootMargin: '500px' }).observe(c);
pintar();

f.addEventListener('submit', async ev => {
  ev.preventDefault();
  $('gift-toast').hidden = true;
  const d = datos();
  const fallo = !d.para ? 'PARA_INVALIDO' : !d.de ? 'DE_INVALIDO' : d.entrega === 'email' && !esEmail(d.emailRegalo) ? 'EMAIL_REGALO_INVALIDO' : !esEmail(d.email) ? 'EMAIL_INVALIDO' : '';
  if (fallo) return aviso(...ERRORES[fallo]);
  const btn = $('gift-pay'); btn.disabled = true;
  try {
    const { entrega, ...envio } = d;
    const r = await fetch('/api/vale', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...envio, ...(window.simoOrigen ? window.simoOrigen() : {}) }) });
    const x = await r.json().catch(() => ({}));
    if (x.error === 'LOCAL') { // copia local: no hay Stripe, se simula el recorrido
      sessionStorage.setItem('simo-vale-demo', JSON.stringify({ ...tarjeta(d), codigo: 'SIMO-7K4P-X2QD', enviadoA: d.emailRegalo }));
      aviso('Pago simulado (localhost): no se cobra nada ni se envía ningún correo.');
      setTimeout(() => { location.href = 'vale-ok.html?demo'; }, 1500);
      return;
    }
    if (!r.ok || !x.url) throw new Error(x.error);
    const importe = d.personas * VALE.precio / 100;
    window.simoUmami?.('Regalar y pagar', { personas: d.personas, importe });
    window.simoTrack?.('InitiateCheckout', { value: importe, currency: 'EUR', num_items: d.personas, content_ids: ['vale'], content_type: 'product' });
    setTimeout(() => { location.href = x.url; }, 300);
  } catch (e) {
    aviso(...(ERRORES[e.message] || ['No se ha podido iniciar el pago. Inténtalo de nuevo o escríbenos.']));
    btn.disabled = false;
  }
});
addEventListener('pageshow', () => { $('gift-pay').disabled = false; });
