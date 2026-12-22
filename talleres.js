'use strict';
/* Reserva de talleres SIMO by YOU.
   Calendario, personas y total en el navegador; las plazas libres y el pago los da el servidor:
   - GET  /api/disponibilidad  -> plazas ya reservadas por fecha y taller (Stripe)
   - POST /api/checkout        -> crea el pago en Stripe y devuelve la URL de pago
   Las fechas y precios deben coincidir con netlify/functions/_shared.mjs. */

const MIN_DATE = '2026-10-23';
const MAX_DATE = '2027-02-28';
const CAMBIO = '2026-11-20';
const FIN_2026 = '2026-12-26', INICIO_2027 = '2027-01-08'; // entre medias no hay talleres
const SIN_TALLER = ['2026-12-25'];
// Cerradas a mano: salen como completas. 'fecha' cierra el día entero; 'fecha|modalidad', solo esa sesión. Igual en _shared.mjs.
const CERRADAS = ['2026-10-31', '2026-11-13', '2026-11-14', '2026-11-20', '2026-11-21', '2026-11-28', '2026-12-05', '2026-12-11', '2026-12-12', '2026-12-19', '2026-12-26'];
const cerrada = (fecha, mod) => CERRADAS.includes(fecha) || CERRADAS.includes(fecha + '|' + mod);
const MODALIDADES = {
  customiza: { nombre: 'Customiza tu SIMO', leyenda: 'Customiza tu SIMO: viernes y sábados de 17:00 a 19:30 · grupos de 20' }
};
const PRECIO_BASE = { customiza: 5499 };

/* Black Friday: 20 % en las reservas pagadas del 26 al 29 de noviembre (hora de Madrid).
   Debe coincidir con OFERTA y OFERTA_TALLERES de precios.mjs. El precio de verdad lo calcula el servidor.
   Fuera de la web real se puede ver antes de tiempo con ?probar-oferta (solo con Stripe de prueba). */
const BF = { desde: '2026-11-26', hasta: '2026-11-29', descuento: 0.20 };
const BF_PRUEBA = (() => {
  try {
    if (location.hostname === 'simoby.netlify.app') return false;
    if (new URLSearchParams(location.search).has('probar-oferta')) sessionStorage.setItem('simo-probar-oferta', '1');
    return sessionStorage.getItem('simo-probar-oferta') === '1';
  } catch (e) { return false; }
})();
const BF_ON = (() => {
  const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  return (hoy >= BF.desde && hoy <= BF.hasta) || BF_PRUEBA;
})();
const precioFinal = centimos => BF_ON ? Math.round(centimos * (1 - BF.descuento)) : centimos;
const CAPACIDAD_BASE = { customiza: 20 };

function sesionesDe(fecha) {
  if (fecha < MIN_DATE || fecha > MAX_DATE || SIN_TALLER.includes(fecha)) return [];
  const dow = new Date(fecha + 'T12:00:00').getDay();
  if (fecha < CAMBIO) {
    if (dow !== 5 && dow !== 6) return [];
    return [{ modalidad: 'crea', hora: '17:00', horario: '17:00–20:00', precio: 5499, capacidad: 8 }];
  }
  if (fecha > FIN_2026 && fecha < INICIO_2027) return [];
  if (fecha >= INICIO_2027) return dow === 5 || dow === 6 ? [{ modalidad: 'customiza', hora: '17:00', horario: '17:00–19:30', precio: 5499, capacidad: 20 }] : [];
  const out = [];
  // Hasta el 26/12/2026: viernes 17:00–19:30 y sábados 11:30–14:00.
  if (dow === 5) out.push({ modalidad: 'customiza', hora: '17:00', horario: '17:00–19:30', precio: 5499, capacidad: 20 });
  if (dow === 6) {
    out.push({ modalidad: 'customiza', hora: '11:30', horario: '11:30–14:00', precio: 5499, capacidad: 20 });

  }
  return out;
}
const sesion = (fecha, mod) => sesionesDe(fecha).find(x => x.modalidad === mod) || null;
const entradaDe = fecha => new Date(fecha + 'T12:00:00').getDay() === 6 ? 'C/ San Martín 5' : 'C/ Hileras 18';

const money = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const fmtLong = new Intl.DateTimeFormat('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
const monthNames = new Intl.DateTimeFormat('es-ES', { month: 'long', year: 'numeric' });
const iso = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const $ = id => document.getElementById(id);

const today = new Date(); today.setHours(0, 0, 0, 0);
const nowY = today.getFullYear(), nowM = today.getMonth();
let monthOffset = 0;
let selectedDate = null;
const modalidad = 'customiza'; // único taller desde enero de 2027
let vale = null; // vale regalo aplicado: { codigo, de, personas }
const necesarias = () => vale ? vale.personas : 1; // plazas que hacen falta para poder elegir un día
let availability = {}; // 'YYYY-MM-DD|modalidad' -> plazas ya reservadas

function libres(fecha, mod = modalidad) {
  const ses = sesion(fecha, mod);
  if (!ses || cerrada(fecha, mod)) return 0;
  return Math.max(0, ses.capacidad - (availability[fecha + '|' + mod] || 0));
}

async function fetchAvailability(from, to) {
  try {
    const res = await fetch(`/api/disponibilidad?desde=${from}&hasta=${to}`);
    if (!res.ok) return;
    const rows = await res.json();
    rows.forEach(r => {
      const mod = r.modalidad || (r.fecha < CAMBIO ? 'crea' : 'customiza');
      availability[r.fecha + '|' + mod] = r.reservadas;
    });
    if (selectedDate) selectDate(selectedDate); else renderCalendar();
  } catch { /* sin servidor: el calendario se ve igual, el servidor vuelve a comprobar al pagar */ }
}

function renderCalendar() {
  const base = new Date(nowY, nowM + monthOffset, 1);
  const y = base.getFullYear(), m = base.getMonth();
  $('month-label').textContent = monthNames.format(base);
  const days = $('calendar-days');
  days.replaceChildren();
  const firstDow = (new Date(y, m, 1).getDay() + 6) % 7; // lunes = 0
  for (let i = 0; i < firstDow; i++) days.append(Object.assign(document.createElement('span'), { ariaHidden: 'true' }));
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  for (let d = 1; d <= daysInMonth; d++) {
    const key = iso(y, m, d);
    const past = new Date(y, m, d) < today;
    const ses = sesion(key, modalidad);
    const workshop = !!ses && !past;
    const free = libres(key);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = String(d);
    if (workshop && free >= necesarias()) {
      btn.className = 'available' + (selectedDate === key ? ' selected' : '');
      btn.setAttribute('aria-label', `${fmtLong.format(new Date(y, m, d))}, ${ses.horario}, ${free} plazas libres`);
      btn.addEventListener('click', () => selectDate(key));
    } else {
      btn.disabled = true;
      btn.className = workshop && !free ? 'full' : '';
      if (workshop && free) btn.setAttribute('aria-label', `${fmtLong.format(new Date(y, m, d))}, solo quedan ${free} plazas`);
      else if (workshop) {
        btn.replaceChildren(Object.assign(document.createElement('span'), { textContent: String(d) }), Object.assign(document.createElement('small'), { textContent: 'Lleno' }));
        btn.setAttribute('aria-label', `${fmtLong.format(new Date(y, m, d))}, completo`);
      }
    }
    days.append(btn);
  }
  const [maxY, maxM] = MAX_DATE.split('-').map(Number);
  const lastOffset = (maxY - nowY) * 12 + (maxM - 1) - nowM;
  $('prev-month').disabled = monthOffset === 0;
  $('next-month').disabled = monthOffset >= Math.max(0, lastOffset);
}

function selectDate(key) {
  const ses = sesion(key, modalidad);
  if (!ses || libres(key) < necesarias()) { clearDate(); return; }
  selectedDate = key;
  const free = libres(key);
  $('date-selection').textContent = `${MODALIDADES[modalidad].nombre} · ${fmtLong.format(new Date(key + 'T12:00:00'))} · ${ses.horario} · Casa de las Alajas, entrada por ${entradaDe(key)} · quedan ${free} ${free === 1 ? 'plaza' : 'plazas'}`;
  fillPeople(free);
  $('spots-note').hidden = !!vale;
  $('spots-note').textContent = `Máximo ${free} ${free === 1 ? 'plaza' : 'plazas'} en esta sesión.`;
  updateTotal();
  renderCalendar();
}

function clearDate() {
  selectedDate = null;
  $('date-selection').textContent = 'Elige un día marcado en el calendario.';
  $('spots-note').hidden = true;
  fillPeople(CAPACIDAD_BASE[modalidad]);
  updateTotal();
  renderCalendar();
}

const people = $('people');
function fillPeople(max) {
  const prev = Number(people.value) || 1;
  people.replaceChildren();
  // Con un vale, las personas son las que se regalaron.
  people.disabled = $('people-minus').disabled = $('people-plus').disabled = !!vale;
  if (vale) { people.append(new Option(`${vale.personas} ${vale.personas === 1 ? 'persona' : 'personas'}`, String(vale.personas))); return; }
  for (let i = 1; i <= Math.max(1, max); i++) {
    people.append(new Option(`${i} ${i === 1 ? 'persona' : 'personas'}`, String(i)));
  }
  people.value = String(Math.min(prev, Math.max(1, max)));
}
function updateTotal() {
  const ses = selectedDate && sesion(selectedDate, modalidad);
  const base = ses ? ses.precio : PRECIO_BASE[modalidad], n = Number(people.value || 1);
  const total = money.format(vale ? 0 : n * precioFinal(base) / 100);
  $('total').textContent = total;
  $('pay-total').textContent = vale ? '' : total;
  $('pay-text').textContent = vale ? 'Confirmar mi fecha' : 'Reservar y pagar ·';
  $('pay-note').hidden = !!vale;
  const antes = $('total-antes');
  if (antes) { antes.hidden = !BF_ON || !!vale; antes.textContent = money.format(n * base / 100); }
}

/* El calendario se abre en el primer mes que tenga alguna fecha libre. */
function primerMesConPlazas() {
  const hoy = iso(nowY, nowM, today.getDate());
  for (let k = 0; ; k++) {
    const b = new Date(nowY, nowM + k, 1), y = b.getFullYear(), m = b.getMonth();
    if (iso(y, m, 1) > MAX_DATE) return 0;
    for (let d = 1; d <= new Date(y, m + 1, 0).getDate(); d++) if (iso(y, m, d) >= hoy && libres(iso(y, m, d)) >= necesarias()) return k;
  }
}

let toastTimer = null;
function showToast(msg, ms = 7000) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}

const ERRORES = {
  STRIPE_NO_CONFIGURADO: 'El pago todavía no está activado: falta configurar la cuenta de Stripe.',
  SIN_PLAZAS: 'Esa sesión ya no tiene plazas suficientes. Elige otra.',
  FECHA_INVALIDA: 'Esa fecha ya no está disponible. Elige otra.',
  PERSONAS_INVALIDAS: 'Revisa el número de personas.',
  NOMBRE_INVALIDO: 'Escribe tu nombre.',
  EMAIL_INVALIDO: 'Revisa el email.',
  VALE_NO_ENCONTRADO: 'No encontramos ese código. Revísalo: tiene la forma SIMO-XXXX-XXXX.',
  VALE_USADO: 'Este vale ya se ha usado. La fecha está en el correo de confirmación.',
  VALE_CADUCADO: 'Este vale ha caducado. Escríbenos y lo vemos.',
  LOCAL: 'Estás en la copia local (localhost): aquí no se puede pagar. En la web publicada este botón lleva al pago con Stripe.'
};

$('prev-month').addEventListener('click', () => { if (monthOffset > 0) { monthOffset--; renderCalendar(); } });
$('next-month').addEventListener('click', () => { monthOffset++; renderCalendar(); });
$('people-minus').addEventListener('click', () => { people.value = String(Math.max(1, Number(people.value) - 1)); updateTotal(); });
$('people-plus').addEventListener('click', () => { people.value = String(Math.min(people.options.length, Number(people.value) + 1)); updateTotal(); });
people.addEventListener('change', updateTotal);


/* ---- Vale regalo: con un código válido no se paga y las personas son las del vale ---- */
function avisoVale(msg) { $('vale-toast').textContent = msg; $('vale-toast').hidden = !msg; }
function ponerVale(v) {
  vale = v;
  try { if (v) sessionStorage.setItem('simo-vale', v.codigo); else sessionStorage.removeItem('simo-vale'); } catch { /* modo privado */ }
  avisoVale('');
  $('toast').hidden = true;
  $('vale-box').hidden = !!v;
  $('vale-puesto').hidden = !v;
  if (v) $('vale-texto').textContent = `Vale ${v.de ? `de ${v.de} ` : ''}para ${v.personas} ${v.personas === 1 ? 'persona' : 'personas'}. Elige el día y confirma: ya está pagado.`;
  else people.replaceChildren();
  monthOffset = primerMesConPlazas();
  clearDate();
}
async function usarVale(codigo) {
  if (!codigo.trim()) { avisoVale('Escribe el código de tu vale.'); return; }
  $('vale-usar').disabled = true;
  try {
    const r = await fetch('/api/vale?codigo=' + encodeURIComponent(codigo.trim()));
    const d = await r.json().catch(() => ({}));
    if (d.error === 'LOCAL') { // copia local: se acepta cualquier código, con los datos de la tarjeta de prueba
      let demo = {}; try { demo = JSON.parse(sessionStorage.getItem('simo-vale-demo')) || {}; } catch { /* sin datos */ }
      ponerVale({ codigo, de: demo.de || 'Marta', personas: Number(demo.personas) || 2 });
    } else if (d.estado === 'activo') ponerVale(d);
    else throw new Error({ canjeado: 'VALE_USADO', caducado: 'VALE_CADUCADO' }[d.estado] || d.error);
  } catch (e) {
    $('vale-box').open = true;
    $('vale-codigo').value = codigo;
    if (ERRORES[e.message]) { try { sessionStorage.removeItem('simo-vale'); } catch { /* modo privado */ } }
    avisoVale(ERRORES[e.message] || 'No hemos podido comprobar el vale. Inténtalo de nuevo.');
  }
  $('vale-usar').disabled = false;
}
$('vale-usar').addEventListener('click', () => usarVale($('vale-codigo').value));
$('vale-codigo').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); usarVale(e.target.value); } });
$('vale-quitar').addEventListener('click', () => ponerVale(null));

$('booking-form').addEventListener('submit', async event => {
  event.preventDefault();
  if (!selectedDate) { showToast('Elige un día en el calendario primero.'); return; }
  const nombre = $('name').value.trim();
  const email = $('email').value.trim();
  if (nombre.length < 2) { showToast(ERRORES.NOMBRE_INVALIDO); $('name').focus(); return; }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showToast(ERRORES.EMAIL_INVALIDO); $('email').focus(); return; }
  const btn = $('pay-button');
  btn.disabled = true;
  try {
    if (vale) {
      const r = await fetch('/api/canjear', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ codigo: vale.codigo, fecha: selectedDate, nombre, email }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.url) throw new Error(d.error || 'ERROR');
      try { sessionStorage.removeItem('simo-vale'); } catch { /* modo privado */ }
      if (window.simoUmami) window.simoUmami('Vale canjeado', { personas: vale.personas });
      setTimeout(() => { window.location.href = d.url; }, 300);
      return;
    }
    const res = await fetch('/api/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fecha: selectedDate, modalidad, personas: Number(people.value), nombre, email, probarOferta: BF_PRUEBA, ...(window.simoOrigen ? window.simoOrigen() : {}) })
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) throw new Error(data.error || 'No se ha podido iniciar el pago.');
    // Estadísticas: inicio del pago (Umami sin cookies; Meta solo si se aceptaron las cookies)
    const ses = sesion(selectedDate, modalidad);
    const importe = Number(people.value) * precioFinal(ses ? ses.precio : PRECIO_BASE[modalidad]) / 100;
    if (window.simoUmami) window.simoUmami('Reservar y pagar', { modalidad, personas: Number(people.value), importe });
    if (window.simoTrack) window.simoTrack('InitiateCheckout', { value: importe, currency: 'EUR', num_items: Number(people.value), content_ids: [modalidad], content_type: 'product' });
    setTimeout(() => { window.location.href = data.url; }, 300);
  } catch (err) {
    if (err.message === 'LOCAL') {
      // Copia local: no hay Stripe. Se simula el pago y se pasa a elegir telas, para ver el recorrido.
      const ses = sesion(selectedDate, modalidad);
      const q = new URLSearchParams({ demo: '1', personas: people.value, fecha: selectedDate, modalidad, horario: ses ? ses.horario : '' });
      showToast((vale ? 'Reserva simulada (localhost).' : 'Pago simulado (localhost): no se cobra nada.') + ' Pasando a elegir telas…', 2500);
      setTimeout(() => { location.href = 'telas.html?' + q; }, 1500);
      return;
    }
    showToast(ERRORES[err.message] || `No se ha podido ${vale ? 'confirmar la fecha' : 'iniciar el pago'}. Inténtalo de nuevo o escríbenos.`);
    if (err.message === 'SIN_PLAZAS') fetchAvailability(iso(nowY, nowM, 1), MAX_DATE);
    btn.disabled = false;
  }
});

if (BF_ON) { const banda = $('oferta-banda'); if (banda) banda.hidden = false; }
$('legend-text').textContent = MODALIDADES[modalidad].leyenda;
monthOffset = primerMesConPlazas();
clearDate();
fetchAvailability(iso(nowY, nowM, 1), MAX_DATE);
// Se llega desde la tarjeta («Elegir mi fecha») con el código guardado.
try { const c = sessionStorage.getItem('simo-vale'); if (c) usarVale(c); } catch { /* modo privado */ }
