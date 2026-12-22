import { precioBolso, modeloFijo, UNIDADES_FIJOS, FIJOS, envioPedido, PAISES_ENVIO, OFERTA, ofertaActiva, descuentosOferta } from './precios.mjs';

/* Carrito de bolsos SIMO: se guarda en este navegador (localStorage) hasta que se paga. */
const CARRITO = 'simo-carrito';
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const eur = n => new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', minimumFractionDigits: n % 1 ? 2 : 0 }).format(n);
const leer = () => { try { return JSON.parse(localStorage.getItem(CARRITO)) || []; } catch { return []; } };
const guardar = c => { try { localStorage.setItem(CARRITO, JSON.stringify(c)); } catch {} };

/* Black Friday. El descuento de verdad lo calcula el servidor; aquí solo se enseña.
   Fuera de la web real se puede ver antes de tiempo con ?probar-oferta en la dirección (solo con Stripe de prueba). */
const PRUEBA_OFERTA = (() => {
  try {
    if (location.hostname === 'simoby.netlify.app') return false;
    if (new URLSearchParams(location.search).has('probar-oferta')) sessionStorage.setItem('simo-probar-oferta', '1');
    return sessionStorage.getItem('simo-probar-oferta') === '1';
  } catch { return false; }
})();
const OFERTA_ON = ofertaActiva() || PRUEBA_OFERTA;
function descuentoCarrito(c) {
  if (!OFERTA_ON) return 0;
  const precios = [];
  c.forEach(it => { let p; try { p = precioBolso(it.d); } catch { return; } for (let k = 0; k < it.cantidad; k++) precios.push(p); });
  return Math.round(descuentosOferta(precios).reduce((s, x) => s + x, 0) * 100) / 100;
}

// Países a los que se envía: España primero y el resto por orden alfabético (nombres en español).
const nombrePais = new Intl.DisplayNames(['es'], { type: 'region' });
const PAISES = ['ES', ...PAISES_ENVIO.filter(c => c !== 'ES').sort((a, b) => nombrePais.of(a).localeCompare(nombrePais.of(b), 'es'))];
$('pais').innerHTML = PAISES.map(c => `<option value="${c}">${nombrePais.of(c)}</option>`).join('');

function pintar() {
  const c = leer();
  $('vacio').hidden = c.length > 0; $('otro').hidden = !c.length; $('pago').hidden = !c.length;
  $('lista').innerHTML = c.map((it, i) => {
    let precio; try { precio = precioBolso(it.d); } catch { precio = null; }
    return `<article class="item">
      <div class="mini" aria-hidden="true">${modeloFijo(it.d) ? `<img src="${modeloFijo(it.d).img}" alt="">` : it.svg || ''}</div>
      <div><h3>${esc(it.titulo)}</h3>
        <ul>${(it.lineas || []).slice(1).map(l => `<li>${esc(l)}</li>`).join('')}${(it.detalles || []).map(([n, v]) => `<li>${esc(n)}: ${esc(v)}</li>`).join('')}</ul>
        ${it.notas ? `<p class="nota">«${esc(it.notas)}»</p>` : ''}
        <div class="fila"><div class="cant"><button type="button" data-menos="${i}" aria-label="Uno menos">−</button><span>${it.cantidad}</span><button type="button" data-mas="${i}" aria-label="Uno más">+</button></div>
          <span class="precio">${precio === null ? 'Diseño no válido' : eur(precio * it.cantidad)}</span>
          <button type="button" class="quitar" data-quitar="${i}">Quitar</button></div>
      </div></article>`;
  }).join('');
  // La casilla depende de lo que se compra: los modelos fijos sí se pueden devolver; los diseñados a medida, no.
  const fijos = c.some(it => modeloFijo(it.d)), medida = c.some(it => !modeloFijo(it.d));
  const plazo = 'se envían en 3 a 7 días laborables a la Península (a otros destinos, unos días más)';
  $('acepto-txt').textContent = !fijos ? `Entiendo que son bolsos a medida: se hacen y ${plazo} y, por estar hechos a medida, no se pueden devolver por desistimiento.`
    : !medida ? `Entiendo que los bolsos ${plazo} y que tengo 14 días naturales desde que los reciba para devolverlos, pagando yo el envío de vuelta.`
    : `Entiendo que los bolsos ${plazo}. Los modelos fijos se pueden devolver en 14 días naturales desde que los reciba, pagando yo el envío de vuelta; los diseñados a medida no se pueden devolver por desistimiento.`;
  pintarTotales();
}

function pintarTotales() {
  const c = leer();
  const sub = c.reduce((s, it) => { try { return s + precioBolso(it.d) * it.cantidad; } catch { return s; } }, 0);
  const unidades = c.reduce((s, i) => s + i.cantidad, 0), desc = descuentoCarrito(c);
  const env = envioPedido($('pais').value, $('cp').value, unidades), precioEnvio = env.precio;
  $('totales').innerHTML = `<li><span>Bolsos (${unidades})</span><span>${eur(sub)}</span></li>
    ${desc ? `<li class="oferta"><span>${OFERTA.nombre} · ${OFERTA.texto}</span><span>−${eur(desc)}</span></li>` : ''}
    ${OFERTA_ON && unidades === 1 ? `<li class="oferta-pista"><span>${OFERTA.nombre}: añade otro bolso y el más barato te sale al 50 %.</span><span></span></li>` : ''}
    <li><span>Envío · ${esc(env.nombre)}</span><span>${precioEnvio === null ? 'no disponible' : eur(precioEnvio)}</span></li>
    ${env.aduana ? '<li><span style="font-size:12px;color:#555">En Canarias, Ceuta, Melilla y fuera de la UE pueden cobrarse aduanas o impuestos al recibirlo.</span><span></span></li>' : ''}
    <li class="total"><span>Total</span><span>${eur(sub - desc + (precioEnvio || 0))}</span></li>`;
  $('pagar').disabled = precioEnvio === null;
  if (precioEnvio === null) {
    $('aviso').textContent = env.zona === 'mundo'
      ? 'Todavía no enviamos a esta dirección (por ejemplo, Madeira o Azores). Escríbenos a simobysimone@gmail.com y lo vemos.'
      : 'Para un pedido tan grande, escríbenos a simobysimone@gmail.com y te calculamos el envío.';
    $('aviso').hidden = false;
  }
  else $('aviso').hidden = true;
}

// Unidades que quedan de los modelos fijos (el servidor lo vuelve a comprobar al pagar).
let quedan = { ...UNIDADES_FIJOS };
const maximo = it => modeloFijo(it.d) ? quedan[it.d.fijo] : 10;
function ajustarUnidades(q) {
  if (q && !q.error) quedan = { ...quedan, ...q };
  const c = leer(), cambios = [];
  const nuevo = c.filter(it => {
    const m = maximo(it);
    if (!modeloFijo(it.d) || it.cantidad <= m) return true;
    cambios.push(m ? `De ${FIJOS[it.d.fijo].nombre} ${m === 1 ? 'solo queda 1' : `solo quedan ${m}`}.` : `${FIJOS[it.d.fijo].nombre} está agotado y lo hemos quitado del carrito.`);
    it.cantidad = m; return m > 0;
  });
  if (cambios.length) { guardar(nuevo); pintar(); $('aviso-unidades').textContent = cambios.join(' '); $('aviso-unidades').hidden = false; }
  return cambios.length > 0;
}

document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const c = leer(), d = b.dataset;
  if (d.mas || d.menos || d.quitar) $('aviso-unidades').hidden = true;
  if (d.mas) {
    const it = c[+d.mas], m = maximo(it);
    if (it.cantidad >= m && modeloFijo(it.d)) { $('aviso-unidades').textContent = `No quedan más unidades de ${FIJOS[it.d.fijo].nombre}.`; $('aviso-unidades').hidden = false; return; }
    it.cantidad = Math.min(m, it.cantidad + 1);
  }
  else if (d.menos) { c[+d.menos].cantidad = Math.max(1, c[+d.menos].cantidad - 1); }
  else if (d.quitar) { c.splice(+d.quitar, 1); }
  else return;
  guardar(c); pintar();
});
$('pais').addEventListener('change', pintarTotales);
$('cp').addEventListener('input', pintarTotales);

$('pagar').addEventListener('click', async () => {
  const f = $('form'), datos = Object.fromEntries(new FormData(f));
  const faltan = ['nombre', 'email', 'telefono', 'direccion', 'cp', 'ciudad'].filter(k => !String(datos[k] || '').trim());
  const aviso = m => { $('aviso').textContent = m; $('aviso').hidden = false; };
  if (faltan.length || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(datos.email || '')) return aviso('Revisa los datos de envío: faltan campos o el email no es válido.');
  if (!datos.acepto) return aviso('Marca la casilla para confirmar que entiendes las condiciones del encargo.');
  const btn = $('pagar'); btn.disabled = true;
  try {
    const res = await fetch('/api/pedido', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ envio: datos, bolsos: leer().map(it => ({ d: it.d, cantidad: it.cantidad, notas: it.notas || '', detalles: it.detalles || [], foto: it.foto || null })), probarOferta: PRUEBA_OFERTA, ...(window.simoOrigen ? window.simoOrigen() : {}) }) });
    const r = await res.json().catch(() => ({}));
    if (r.error === 'SIN_UNIDADES') { ajustarUnidades(r.quedan); btn.disabled = false; $('aviso-unidades').scrollIntoView({ block: 'center' }); return; }
    if (!res.ok || !r.url) throw new Error(r.error || 'ERROR');
    // Estadísticas: inicio del pago (Umami sin cookies; Meta solo si se aceptaron las cookies)
    const c = leer(), unidades = c.reduce((s, it) => s + it.cantidad, 0);
    const importe = c.reduce((s, it) => s + precioBolso(it.d) * it.cantidad, 0) - descuentoCarrito(c) + (envioPedido(datos.pais, datos.cp, unidades).precio || 0);
    if (window.simoUmami) window.simoUmami('Pagar bolsos', { modalidad: 'bolsos', personas: unidades, importe });
    if (window.simoTrack) window.simoTrack('InitiateCheckout', { value: importe, currency: 'EUR', num_items: unidades, content_ids: ['bolsos'], content_type: 'product' });
    setTimeout(() => { location.href = r.url; }, 300);
  } catch (err) {
    const m = { LOCAL: 'Estás en la copia local (localhost): aquí no se puede pagar. En la web publicada este botón lleva al pago con Stripe.',
      STRIPE_NO_CONFIGURADO: 'El pago todavía no está activado.', ENVIO_NO_CONFIGURADO: 'Falta fijar el precio del envío a esta zona.',
      DISENO_INVALIDO: 'Algún bolso del carrito no es válido. Quítalo y vuelve a diseñarlo.' }[String(err.message).split(':')[0]];
    aviso(m || 'No se ha podido iniciar el pago. Inténtalo de nuevo o escríbenos a simobysimone@gmail.com.');
    btn.disabled = false;
  }
});

pintar();

if (leer().some(it => modeloFijo(it.d))) fetch('/api/modelos').then(r => r.ok ? r.json() : null).then(ajustarUnidades).catch(() => {});
