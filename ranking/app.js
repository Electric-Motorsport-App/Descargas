{
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (x, d) => x.toLocaleString('es-ES', { minimumFractionDigits: d, maximumFractionDigits: d });
const tiempo = t => { const ms = Math.round(t * 1000), m = Math.floor(ms / 60000); return `${m}:${String(Math.floor(ms % 60000 / 1000)).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
const dia = (f, mas = 0) => new Date(Date.parse(f) + mas * 864e5).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', timeZone: 'UTC' });
const sitio = f => `${f.coche} en ${f.circuito}${f.mojado ? ', en mojado' : ''}`;
const quien = f => `<td class="quien"><b>${esc(f.nombre)}</b><small>${esc(f.equipo)}</small></td>`;
const tabla = (cabeza, filas) => `<table><thead><tr>${cabeza.map(c => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${filas.map((f, i) => `<tr><td class="pos">${i + 1}</td>${f}</tr>`).join('')}</tbody></table>`;
const vacio = t => `<p class="vacio">${t}</p>`;

/** Las diez vueltas seguidas: cuanto más pegadas a la raya, más estable. Todos con la misma escala, de -1 a +1 %. */
const tramo = e => { const y = t => 19 - Math.max(-1, Math.min(1, (t - e.media) / e.media * 100)) * 16;
  return `<svg class="tramo" viewBox="0 0 200 38" role="img" aria-label="${e.tiempos.length} vueltas seguidas, a ${num(e.desvio, 3)} segundos de su media"><line x1="0" x2="200" y1="19" y2="19"/>${e.tiempos.map((t, i) => `<circle cx="${(8 + i * 184 / (e.tiempos.length - 1)).toFixed(1)}" cy="${y(t).toFixed(1)}" r="3.4"/>`).join('')}</svg>`; };

let datos, vista = 'general';
const pocos = () => vacio('Esta semana todavía no puntúa nadie. Los tiempos que haya están en Coches y circuitos.');
const vistas = {
  general: ['General', () => { const r = datos.reglas, a = r.pesoVelocidad, tope = Math.max(100, ...datos.general.map(f => f.total));
    return !datos.general.length ? pocos() : `<p><i class="clave"></i><span>Velocidad</span><i class="clave"></i>Estabilidad</p>` + tabla(['', 'Piloto', 'Puntos', 'De dónde salen', 'Con qué'], datos.general.map(f =>
      `${quien(f)}<td class="n">${num(f.total, 1)}</td><td class="ancho"><div class="barra"><i style="width:${f.velocidad * a / tope * 100}%"></i><i style="width:${f.estabilidad * (1 - a) / tope * 100}%"></i></div></td><td class="extra"><small>${esc(sitio(f))}</small></td>`)); }],
  rapidos: ['Más rápido', () => !datos.rapidos.length ? pocos() : tabla(['', 'Piloto', 'Velocidad', 'Mejor vuelta', 'Con qué'], datos.rapidos.map(f =>
    `${quien(f)}<td class="n">${num(f.velocidad, 1)}</td><td class="n extra">${tiempo(f.mejor)}</td><td class="extra"><small>${esc(sitio(f))}</small></td>`))],
  estables: ['Más estable', () => !datos.estables.length ? vacio(`Nadie ha dado todavía ${datos.reglas.vueltasSeguidas} vueltas limpias seguidas a buen ritmo.`) : tabla(['', 'Piloto', 'Estabilidad', 'Se desvía', `Sus ${datos.reglas.vueltasSeguidas} vueltas`, 'Con qué'], datos.estables.map(f =>
    `${quien(f)}<td class="n">${num(f.estabilidad, 1)}</td><td class="n extra">±${num(f.estable.desvio, 3)} s</td><td class="ancho">${tramo(f.estable)}</td><td class="extra"><small>${esc(sitio(f))}</small></td>`))],
  equipos: ['Equipos', () => !datos.equipos.length ? vacio(`Un equipo entra cuando puntúan ${datos.reglas.pilotosPorEquipo} de sus pilotos.`) : tabla(['', 'Equipo', 'Media', 'Puntúan'], datos.equipos.map(e =>
    `<td class="quien"><b>${esc(e.equipo)}</b></td><td class="n">${num(e.puntos, 1)}</td><td class="extra"><small>${e.pilotos.map(esc).join(', ')}</small></td>`))],
};
function pintaVista() {
  $('tabs').innerHTML = Object.entries(vistas).map(([k, [n]]) => `<button role="tab" id="tab-${k}" aria-controls="clasificacion" aria-selected="${k === vista}" tabindex="${k === vista ? 0 : -1}">${n}</button>`).join('');
  $('clasificacion').innerHTML = vistas[vista][1]();
  $('clasificacion').setAttribute('aria-labelledby', 'tab-' + vista);
}
function pintaTabla() {
  const t = datos.tablas[$('tabla').value];
  $('notaTabla').textContent = !t ? '' : t.puntua ? `${t.filas.length === 1 ? '1 piloto' : t.filas.length + ' pilotos'}. Puntúa para la general.` : `${t.filas.length === 1 ? '1 piloto' : t.filas.length + ' pilotos'}. Para puntuar en la general hacen falta ${datos.reglas.pilotosMinimos}.`;
  $('combinacion').innerHTML = !t ? vacio('Esta semana todavía no hay tiempos.') : tabla(['', 'Piloto', 'Mejor vuelta', 'Diferencia', 'Ritmo estable', 'Vueltas limpias'], t.filas.map((f, i) =>
    `${quien(f)}<td class="n">${tiempo(f.mejor)}</td><td class="n extra">${i ? '+' + num(f.mejor - t.filas[0].mejor, 3) : 'Líder'}</td><td class="n extra">${f.estable ? `${tiempo(f.estable.media)} <small>±${num(f.estable.desvio, 3)} s</small>` : '<small>Sin tramo estable</small>'}</td><td class="extra"><small>${f.vueltas}${f.pista == null ? '' : `, pista a ${f.pista} °C`}</small></td>`));
}
function pinta() {
  const r = datos.reglas, [g, v, e] = [datos.general[0], datos.rapidos[0], datos.estables[0]];
  $('aviso').hidden = !datos.prueba;
  $('fechas').textContent = `Del martes ${dia(datos.semana)} al lunes ${dia(datos.fin, -1)}. ${datos.cerrada ? 'Resultado final.' : 'Provisional: la semana sigue abierta.'}${datos.vueltas.revision ? ` ${datos.vueltas.revision === 1 ? 'Hay 1 vuelta' : `Hay ${datos.vueltas.revision} vueltas`} en revisión.` : ''}`;
  $('lideres').hidden = !g;
  if (g) $('lideres').innerHTML = [['Primero en la general', g, num(g.total, 1) + ' puntos'], ['Más rápido', v, tiempo(v.mejor)], e && ['Más estable', e, `±${num(e.estable.desvio, 3)} s`]].filter(Boolean)
    .map(([t, f, d]) => `<div><span>${t}</span><strong>${esc(f.nombre)}</strong><span>${esc(f.equipo)}</span><b>${d}</b></div>`).join('');
  $('tabla').innerHTML = datos.tablas.map((t, i) => `<option value="${i}">${esc(sitio(t))} (${t.filas.length})</option>`).join('');
  const pct = x => num(x * 100, 0) + ' %';
  $('explica').innerHTML = [
    ['Velocidad', `Tu mejor vuelta frente a la media de los tres más rápidos de esa misma tabla. Igualarla son 100 puntos, y cada 1 % son ${r.puntosPorCientoVelocidad} puntos.`],
    ['Estabilidad', `Tus ${r.vueltasSeguidas} vueltas limpias seguidas con menos diferencia entre ellas. La media tiene que estar a menos de un ${pct(r.margenPropio)} de tu mejor vuelta y de un ${pct(r.margenLider)} de la del líder.`],
    ['General', `${pct(r.pesoVelocidad)} velocidad y ${pct(1 - r.pesoVelocidad)} estabilidad. Cuenta la tabla donde mejor lo hayas hecho.`],
    ['Coches y circuitos', `Vale cualquiera. Cada combinación tiene su tabla, con seco y mojado aparte.${r.pilotosMinimos > 1 ? ` Puntúa si corren ${r.pilotosMinimos} pilotos o más.` : ' Basta un piloto para puntuar.'}`],
    ['Qué vueltas valen', 'Las que iRacing da por buenas, sin incidentes ni paso por boxes. Las que salen demasiado rápidas se revisan antes de contar.'],
    ['Equipos', `La media de los ${r.pilotosPorEquipo} mejores pilotos de cada equipo en la general.`],
  ].map(([t, d]) => `<dt-g><dt>${t}</dt><dd>${d}</dd></dt-g>`).join('').replaceAll('dt-g', 'div');
  pintaVista(); pintaTabla();
}
const falla = () => { $('fechas').textContent = 'No se han podido cargar los tiempos. Vuelve a abrir la página en un momento.'; };
async function trae(f) { const r = await fetch('semanas/' + f + '.json', { cache: 'no-cache' }); if (!r.ok) throw new Error(f); return r.json(); }
let pedida;
async function abre(semana) { pedida = semana; const d = await trae(semana); if (pedida === semana) { datos = d; pinta(); } }
$('tabs').addEventListener('click', ev => { const b = ev.target.closest('button'); if (b) { vista = b.id.slice(4); pintaVista(); $(b.id).focus(); } });
$('tabs').addEventListener('keydown', ev => { const paso = { ArrowRight: 1, ArrowLeft: -1 }[ev.key], k = Object.keys(vistas); if (paso) { vista = k[(k.indexOf(vista) + paso + k.length) % k.length]; pintaVista(); $('tab-' + vista).focus(); } });
$('tabla').addEventListener('change', pintaTabla);
$('semana').addEventListener('change', () => abre($('semana').value).catch(falla));
trae('lista').then(l => { $('semana').innerHTML = l.map(s => `<option value="${esc(s)}">${dia(s)}</option>`).join(''); return l.length ? abre(l[0]) : ($('fechas').textContent = 'La primera semana todavía no ha empezado.'); }).catch(falla);
}
