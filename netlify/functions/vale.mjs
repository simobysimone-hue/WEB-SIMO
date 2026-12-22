import { json, stripePost, stripeGet } from './_shared.mjs';
import { nuevoCodigo, normalizarCodigo, buscarVale, datosVale, enviarVale, hoyMadrid, sumarMeses, idPago } from './_vales.mjs';
import { VALE } from '../../precios.mjs';

/* Vales regalo del taller.
   POST /api/vale { para, de, mensaje, personas, email, emailRegalo } → crea el pago y devuelve { url }.
   GET  /api/vale?codigo=SIMO-XXXX-XXXX → datos de la tarjeta y si se puede usar.
   GET  /api/vale?sesion=cs_…           → lo mismo para la página de gracias (y asegura el envío de los correos). */
const corto = (v, n) => String(v == null ? '' : v).replace(/[\s\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);
const esEmail = v => v.length <= 200 && /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(v);

async function comprar(req) {
  const body = await req.json().catch(() => null) || {};
  const para = corto(body.para, 40), de = corto(body.de, 40), mensaje = corto(body.mensaje, 160);
  const email = String(body.email || '').trim(), emailRegalo = String(body.emailRegalo || '').trim(), personas = body.personas;
  if (!para) return json({ error: 'PARA_INVALIDO' }, 400);
  if (!de) return json({ error: 'DE_INVALIDO' }, 400);
  if (!Number.isInteger(personas) || personas < 1 || personas > VALE.maximo) return json({ error: 'PERSONAS_INVALIDAS' }, 400);
  if (!esEmail(email)) return json({ error: 'EMAIL_INVALIDO' }, 400);
  if (emailRegalo && !esEmail(emailRegalo)) return json({ error: 'EMAIL_REGALO_INVALIDO' }, 400);
  if (!process.env.STRIPE_SECRET_KEY) return json({ error: 'STRIPE_NO_CONFIGURADO' }, 503);

  const limpio = v => String(v || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 60);
  const ORIGEN = {};
  for (const k of ['origen', 'campana', 'anuncio']) if (limpio(body[k])) ORIGEN[k] = limpio(body[k]);

  const origin = new URL(req.url).origin;
  const session = await stripePost('checkout/sessions', {
    mode: 'payment',
    success_url: `${origin}/vale-ok.html?sesion={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/talleres.html#regalar`,
    customer_email: email,
    line_items: [{ quantity: personas, price_data: { currency: 'eur', unit_amount: VALE.precio, product_data: { name: 'Vale regalo SIMO · Taller Customiza tu SIMO' } } }],
    // La sesión no lleva fecha ni código: la automatización de reservas no la confunde con una plaza.
    metadata: { tipo: 'vale', personas: String(personas), ...ORIGEN },
    payment_intent_data: { metadata: { tipo: 'vale', codigo: nuevoCodigo(), para, de, mensaje: mensaje || null, personas: String(personas),
      email_regalo: emailRegalo || null, caduca: sumarMeses(hoyMadrid(), VALE.meses), ...ORIGEN } }
  });
  return json({ url: session.url });
}

export default async (req) => {
  try {
    if (req.method === 'POST') return await comprar(req);
    if (req.method !== 'GET') return json({ error: 'METODO_NO_PERMITIDO' }, 405);
    if (!process.env.STRIPE_SECRET_KEY) return json({ error: 'STRIPE_NO_CONFIGURADO' }, 503);
    const url = new URL(req.url), sesion = url.searchParams.get('sesion') || '';
    if (sesion) {
      if (!/^cs_[A-Za-z0-9_]+$/.test(sesion)) return json({ error: 'SESION_INVALIDA' }, 400);
      let s; try { s = await stripeGet(`checkout/sessions/${sesion}`); } catch { return json({ error: 'SESION_INVALIDA' }, 404); }
      if (s.metadata?.tipo !== 'vale') return json({ error: 'SESION_INVALIDA' }, 404);
      if (s.payment_status !== 'paid') return json({ error: 'NO_PAGADO' }, 402);
      const piId = idPago(s);
      await enviarVale({ session: s, piId, origin: url.origin }).catch(e => console.error('Email de vale falló:', e.message));
      const m = (await stripeGet(`payment_intents/${piId}`)).metadata || {};
      return json({ ...datosVale(m), enviadoA: m.email_regalo || '', enviado: m.emailed === '1', importe: (s.amount_total || 0) / 100 });
    }
    const pi = await buscarVale(normalizarCodigo(url.searchParams.get('codigo')));
    return pi ? json(datosVale(pi.metadata)) : json({ error: 'VALE_NO_ENCONTRADO' }, 404);
  } catch (e) {
    console.error('vale:', e.message);
    return json({ error: 'ERROR_INTERNO' }, 500);
  }
};
// Sin límite de peticiones: el plan gratuito de Netlify solo admite 2. Los códigos son al azar (31^8 combinaciones).
export const config = { path: '/api/vale' };
