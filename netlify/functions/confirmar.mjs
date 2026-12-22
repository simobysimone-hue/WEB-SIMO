import { json, stripeGet, enviarConfirmacion, modalidadDePago, sesion, MODALIDADES } from './_shared.mjs';
import { reservaDeSesion } from './_vales.mjs';

export default async (req) => {
  try {
    const id = new URL(req.url).searchParams.get('id') || '';
    if (!process.env.STRIPE_SECRET_KEY || !id) return json({ estado: 'desconocido' });
    let s;
    try { s = await stripeGet(`checkout/sessions/${encodeURIComponent(id)}`); }
    catch { return json({ estado: 'desconocido' }); }
    const piId = typeof s.payment_intent === 'string' ? s.payment_intent : s.payment_intent?.id;
    let telas = false;
    // En un vale regalo, la reserva está en el pago y solo existe desde que se canjea.
    if (s.metadata?.tipo === 'vale' && s.payment_status !== 'paid') return json({ estado: 'desconocido' });
    const { vale, meta, email } = await reservaDeSesion(s);
    if (vale && !meta.fecha) return json({ estado: 'desconocido' });
    if (s.payment_status === 'paid') {
      await enviarConfirmacion({ session: vale ? { id: s.id, metadata: meta, customer_email: email } : s, piId, origin: new URL(req.url).origin, vale }).catch(e => console.error('Email falló:', e.message));
      if (piId) {
        try { telas = (await stripeGet(`payment_intents/${piId}`)).metadata?.telas_ok === '1'; } catch {}
      }
    }
    const fecha = meta.fecha || null;
    const modalidad = modalidadDePago(meta);
    // Solo datos de la reserva (sin email): sirven para pintar las páginas de telas y de confirmación.
    return json({
      estado: s.payment_status,
      fecha,
      personas: Number(meta.personas || 0),
      modalidad,
      taller: MODALIDADES[modalidad].nombre,
      horario: (fecha && sesion(fecha, modalidad)?.horario) || meta.hora || '',
      nombre: String(meta.nombre || '').split(' ')[0],
      importe: s.payment_status === 'paid' && !vale ? (s.amount_total || 0) / 100 : 0,
      telas,
      ...(vale ? { vale: true } : {})
    });
  } catch (e) {
    console.error('confirmar:', e.message);
    return json({ estado: 'desconocido' });
  }
};
// Sin límite de peticiones: el plan gratuito de Netlify solo admite 2 (están en admin-reservas y pedido).
export const config = { path: '/api/confirmar' };
