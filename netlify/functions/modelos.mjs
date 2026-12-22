import { json, quedanFijos } from './_shared.mjs';

/* Unidades que quedan de cada modelo fijo, para la página de Bolsos y el carrito: { negro: 4, marron: 3, ... } */
export default async () => {
  try {
    if (!process.env.STRIPE_SECRET_KEY) return json({ error: 'STRIPE_NO_CONFIGURADO' }, 503);
    return json(await quedanFijos());
  } catch (e) {
    console.error('modelos:', e.message);
    return json({ error: 'ERROR_INTERNO' }, 500);
  }
};
export const config = { path: '/api/modelos' };
