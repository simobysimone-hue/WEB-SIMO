// Vales regalo del taller. No hay base de datos: cada vale es un pago de Stripe con metadata.tipo = 'vale'.
// - Al comprarlo, el pago guarda codigo, para, de, mensaje, personas, email_regalo y caduca (sin fecha).
// - Al canjearlo, se escriben en ese mismo pago fecha, modalidad, hora, nombre y email_reserva:
//   desde ese momento cuenta como una reserva normal (plazas, telas y panel de admin).
//   Como solo hay un pago, un vale nunca puede ocupar dos fechas.
// - Para volver a dejarlo sin usar, se borra «fecha» en los metadatos del pago, en Stripe.
import { mailer, MAIL_USER, cobrosValidos, stripeGet, stripePost } from './_shared.mjs';
import { correoVale, correoComprador } from '../../vale-tarjeta.mjs';

const LETRAS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // sin 0/O ni 1/I/L, para que no se confundan

export function nuevoCodigo() {
  let s = '';
  while (s.length < 8) for (const b of globalThis.crypto.getRandomValues(new Uint8Array(16))) if (b < 248 && s.length < 8) s += LETRAS[b % 31];
  return `SIMO-${s.slice(0, 4)}-${s.slice(4)}`;
}
/* Acepta el código con o sin guiones, espacios o «SIMO» delante. Devuelve '' si no tiene la forma de un vale. */
export function normalizarCodigo(v) {
  const s = String(v || '').slice(0, 40).toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^SIMO/, '');
  return s.length === 8 && [...s].every(c => LETRAS.includes(c)) ? `SIMO-${s.slice(0, 4)}-${s.slice(4)}` : '';
}

export const hoyMadrid = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
export function sumarMeses(iso, meses) {
  const [y, m, d] = iso.split('-').map(Number), t = y * 12 + (m - 1) + meses, yy = Math.floor(t / 12), mm = t % 12;
  const ultimo = new Date(Date.UTC(yy, mm + 1, 0)).getUTCDate();
  return `${yy}-${String(mm + 1).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`;
}

export const estadoVale = m => m.fecha ? 'canjeado' : (m.caduca || '') < hoyMadrid() ? 'caducado' : 'activo';
/* Lo que se puede enseñar de un vale: nunca los correos ni lo que costó. */
export const datosVale = m => ({ estado: estadoVale(m), para: m.para || '', de: m.de || '', mensaje: m.mensaje || '', personas: Number(m.personas || 0),
  codigo: m.codigo, caduca: m.caduca, ...(m.fecha ? { fecha: m.fecha } : {}) });

/* Solo encuentra vales cobrados y sin devolver. */
export async function buscarVale(codigo) {
  if (!codigo) return null;
  for (const { pi } of await cobrosValidos()) if (pi.metadata?.tipo === 'vale' && pi.metadata.codigo === codigo) return pi;
  return null;
}

export const idPago = s => typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id;

/* Datos de la reserva de una sesión de pago. En un vale están en el pago (se escriben al canjearlo), no en la sesión. */
export async function reservaDeSesion(s) {
  if (s.metadata?.tipo !== 'vale') return { vale: false, meta: s.metadata || {}, email: s.customer_email || s.customer_details?.email || '' };
  const meta = (await stripeGet(`payment_intents/${idPago(s)}`)).metadata || {};
  return { vale: true, meta, email: meta.email_reserva || '' };
}

/* Correos de un vale recién pagado: la tarjeta a quien lo recibe y el justificante a quien paga. Se envían una sola vez. */
export async function enviarVale({ session, piId, origin }) {
  if (!mailer) { console.log('Email de vale omitido: falta GMAIL_APP_PASSWORD'); return false; }
  const pi = await stripeGet(`payment_intents/${piId}`), m = pi.metadata || {};
  if (m.emailed === '1' || !m.codigo) return false;
  // Se marca antes de enviar: Stripe y la página de gracias pueden pedirlo casi a la vez.
  await stripePost(`payment_intents/${piId}`, { metadata: { emailed: '1' } });
  const v = datosVale(m), o = { base: origin, enlace: `${origin}/vale.html#${m.codigo}` };
  const enviar = (to, c) => mailer.sendMail({ from: `"SIMO" <${MAIL_USER}>`, to, replyTo: MAIL_USER, subject: c.asunto, text: c.text, html: c.html });
  const comprador = session.customer_email || session.customer_details?.email || '';
  try {
    if (m.email_regalo) await enviar(m.email_regalo, correoVale(v, o));
    else await enviar(comprador, correoComprador(v, { ...o, total: session.amount_total }));
  } catch (e) {
    try { await stripePost(`payment_intents/${piId}`, { metadata: { emailed: '' } }); } catch {}
    throw e;
  }
  if (m.email_regalo && comprador) await enviar(comprador, correoComprador(v, { ...o, total: session.amount_total, enviadoA: m.email_regalo })).catch(e => console.error('Justificante del vale falló:', e.message));
  return true;
}
