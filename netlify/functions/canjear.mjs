import { json, stripeGet, stripePost, isValidWorkshopDate, sesion, plazasReservadas, enviarConfirmacion } from './_shared.mjs';
import { normalizarCodigo, buscarVale, estadoVale } from './_vales.mjs';

/* Reserva una fecha con un vale regalo, sin pagar.
   Entrada: { codigo, fecha, nombre, email } → { url } de la página de telas. Las personas son las del vale. */
const ERROR = { canjeado: 'VALE_USADO', caducado: 'VALE_CADUCADO' };

export default async (req) => {
  try {
    if (req.method !== 'POST') return json({ error: 'METODO_NO_PERMITIDO' }, 405);
    if (!process.env.STRIPE_SECRET_KEY) return json({ error: 'STRIPE_NO_CONFIGURADO' }, 503);
    const body = await req.json().catch(() => null) || {};
    const fecha = String(body.fecha || ''), modalidad = 'customiza';
    const nombre = String(body.nombre || '').replace(/\s+/g, ' ').trim().slice(0, 100), email = String(body.email || '').trim();
    if (!isValidWorkshopDate(fecha, modalidad)) return json({ error: 'FECHA_INVALIDA' }, 400);
    if (nombre.length < 2) return json({ error: 'NOMBRE_INVALIDO' }, 400);
    if (email.length > 200 || !/^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(email)) return json({ error: 'EMAIL_INVALIDO' }, 400);

    const vale = await buscarVale(normalizarCodigo(body.codigo));
    if (!vale) return json({ error: 'VALE_NO_ENCONTRADO' }, 404);
    const personas = Number(vale.metadata.personas || 0), ses = sesion(fecha, modalidad);
    if (await plazasReservadas(fecha, modalidad) + personas > ses.capacidad) return json({ error: 'SIN_PLAZAS' }, 409);
    const s = (await stripeGet(`checkout/sessions?payment_intent=${vale.id}&limit=1`)).data?.[0];
    if (!s) throw new Error(`No hay sesión de pago para ${vale.id}`);

    // Se mira el estado justo antes de escribir, por si se ha usado mientras tanto.
    const actual = (await stripeGet(`payment_intents/${vale.id}`)).metadata || {};
    const estado = estadoVale(actual);
    if (ERROR[estado]) return json({ error: ERROR[estado] }, 409);
    const meta = { ...actual, fecha, modalidad, hora: ses.hora, nombre, email_reserva: email };
    await stripePost(`payment_intents/${vale.id}`, { metadata: { fecha, modalidad, hora: ses.hora, nombre, email_reserva: email, canjeado: new Date().toISOString(), telas_ok: '', emailed_reserva: '' } });

    const origin = new URL(req.url).origin;
    await enviarConfirmacion({ session: { id: s.id, metadata: meta, customer_email: email }, piId: vale.id, origin, vale: true }).catch(e => console.error('Email falló:', e.message));
    return json({ url: `/telas.html?sesion=${encodeURIComponent(s.id)}` });
  } catch (e) {
    console.error('canjear:', e.message);
    return json({ error: 'ERROR_INTERNO' }, 500);
  }
};
export const config = { path: '/api/canjear' };
