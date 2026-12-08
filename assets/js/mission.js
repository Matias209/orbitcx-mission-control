/* =========================================================
   MISSION CONTROL — Páginas
   ---------------------------------------------------------
   Cómo funciona (igual que Nebula y Comet):

   1. Cada página HTML tiene <body data-page="...">.
   2. Este archivo lee ese atributo y llama a la función que
      dibuja esa página.
   3. Las cuentas (CSV, % de atención, desconexiones...) están
      en mission-calculos.js y el Excel en mission-excel.js.

   Integración con Comet: las páginas HTML también cargan
   comet-data.js y comet-tickets.js desde la carpeta de Comet.
   Así el Panel usa las mismas reglas de SLA y lee los mismos
   tickets que se guardaron en Comet. Si Comet no está, el
   Panel lo avisa y sigue funcionando.

   Orden del archivo:
     1. Utilidades y gráficos (SVG hecho a mano, sin librerías)
     2. Datos guardados en el navegador
     3. Lista de páginas (arma el menú)
     4. Panel
     5. Llamadas
     6. Canales digitales
     7. Equipo
     8. Reportes
     9. Arranque
   ========================================================= */


/* =========================================================
   1. UTILIDADES
   ========================================================= */

const esc = OrbitCX.esc;
const contenido = () => document.getElementById('contenido');
const cometDisponible = typeof leerTickets === 'function';

/* Fecha de hoy menos "dias" días, como texto "2026-11-03". */
function fechaHaceDias(dias) {
  const fecha = new Date();
  fecha.setDate(fecha.getDate() - dias);
  return aTextoFecha(fecha);
}

function aTextoFecha(fecha) {
  const dosDigitos = n => String(n).padStart(2, '0');
  return `${fecha.getFullYear()}-${dosDigitos(fecha.getMonth() + 1)}-${dosDigitos(fecha.getDate())}`;
}

function fechaHaceHoras(horas) {
  return new Date(Date.now() - horas * 3600000).toISOString();
}

/* "2026-11-03" -> "03/11" */
function diaYMes(textoFecha) {
  const [, mes, dia] = textoFecha.slice(0, 10).split('-');
  return `${dia}/${mes}`;
}

/* Lunes de la semana de hoy (semanasAtras = 1 es la semana pasada). */
function lunesDeLaSemana(semanasAtras = 0) {
  const fecha = new Date();
  const diaDeLaSemana = (fecha.getDay() + 6) % 7; // lunes = 0 ... domingo = 6
  fecha.setDate(fecha.getDate() - diaDeLaSemana - semanasAtras * 7);
  return aTextoFecha(fecha);
}

function sumarDias(textoFecha, dias) {
  const fecha = new Date(`${textoFecha}T12:00:00`);
  fecha.setDate(fecha.getDate() + dias);
  return aTextoFecha(fecha);
}

function nombreDelAgente(id) {
  const agente = MISSION.agentes.find(a => a.id === id);
  return agente ? agente.nombre : 'Sin asignar';
}

/* Color según si un valor cumple el objetivo.
   mayorEsMejor: true para % de atención, false para TMO. */
function colorObjetivo(valor, objetivo, mayorEsMejor) {
  const cumple = mayorEsMejor ? valor >= objetivo : valor <= objetivo;
  return cumple ? 'var(--ox-ok)' : 'var(--ox-danger)';
}

function opcionesSelect(lista, elegido, texto = item => item, valor = item => item) {
  return lista.map(item => `<option value="${esc(valor(item))}" ${valor(item) === elegido ? 'selected' : ''}>${esc(texto(item))}</option>`).join('');
}

/* Copia un texto y avisa en el botón. */
async function copiarTexto(texto, boton) {
  const original = boton.textContent;
  try {
    await navigator.clipboard.writeText(texto);
    boton.textContent = 'Copiado';
  } catch (error) {
    boton.textContent = 'No se pudo copiar';
  }
  setTimeout(() => { boton.textContent = original; }, 1600);
}


/* Saludo según la hora: "Buen día", "Buenas tardes" o "Buenas noches". */
function saludoDelDia() {
  const hora = new Date().getHours();
  if (hora < 12) return 'Buen día';
  if (hora < 20) return 'Buenas tardes';
  return 'Buenas noches';
}

/* Fecha de hoy como "lunes 8 de diciembre". */
function fechaLarga() {
  const hoy = new Date();
  const dia = hoy.toLocaleDateString('es-UY', { weekday: 'long' });
  const mes = hoy.toLocaleDateString('es-UY', { month: 'long' });
  return `${dia} ${hoy.getDate()} de ${mes}`;
}

/* ---------- Gráficos ----------
   Se dibujan con SVG. Primero se pasan los valores a puntos (x, y)
   y después se unen con una curva suave. */

/* Lleva una lista de valores a puntos dentro de un rectángulo. */
function aPuntos(valores, caja) {
  const { x, y, ancho, alto, minimo, maximo } = caja;
  const paso = ancho / (valores.length - 1);
  const rango = (maximo - minimo) || 1;
  return valores.map((valor, i) => [
    +(x + i * paso).toFixed(1),
    +(y + alto - ((valor - minimo) / rango) * alto).toFixed(1)
  ]);
}

/* Une los puntos con una curva suave (método Catmull-Rom): cada tramo
   se curva mirando al punto anterior y al siguiente, así no hay picos. */
function curvaSuave(puntos) {
  let camino = `M ${puntos[0][0]} ${puntos[0][1]}`;
  for (let i = 0; i < puntos.length - 1; i++) {
    const anterior = puntos[i - 1] || puntos[i];
    const actual = puntos[i];
    const siguiente = puntos[i + 1];
    const despues = puntos[i + 2] || siguiente;
    const control1 = [actual[0] + (siguiente[0] - anterior[0]) / 6, actual[1] + (siguiente[1] - anterior[1]) / 6];
    const control2 = [siguiente[0] - (despues[0] - actual[0]) / 6, siguiente[1] - (despues[1] - actual[1]) / 6];
    camino += ` C ${control1.map(n => n.toFixed(1)).join(' ')} ${control2.map(n => n.toFixed(1)).join(' ')} ${siguiente.join(' ')}`;
  }
  return camino;
}

/* Minigráfico de área para un indicador. "id" tiene que ser único
   en la página, porque lo usa el degradé de relleno. */
function minigrafico(valores, color, id) {
  const puntos = aPuntos(valores, { x: 0, y: 3, ancho: 150, alto: 40, minimo: Math.min(...valores), maximo: Math.max(...valores) });
  const linea = curvaSuave(puntos);
  const ultimo = puntos[puntos.length - 1];
  return `
    <svg class="mc-minigrafico" viewBox="0 0 150 46" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="${color}" stop-opacity=".22"/><stop offset="1" stop-color="${color}" stop-opacity="0"/>
      </linearGradient></defs>
      <path d="${linea} L 150 46 L 0 46 Z" fill="url(#${id})"/>
      <path d="${linea}" fill="none" stroke="${color}" stroke-width="1.3" vector-effect="non-scaling-stroke"/>
      <circle cx="${ultimo[0]}" cy="${ultimo[1]}" r="2.5" fill="${color}"/>
    </svg>`;
}

/* Tarjeta de indicador con ícono, valor, detalle y minigráfico.
   estado: 'bien' | 'mal' | '' (el color del detalle). */
function tarjetaIndicador({ titulo, icono, color, valor, detalle, estado = '', serie, id, idValor = '', idDetalle = '' }) {
  const claseDetalle = estado === 'bien' ? '' : estado === 'mal' ? 'is-down' : 'is-flat';
  return `
    <div class="ox-kpi mc-indicador" style="--c: ${color}">
      <small>${OrbitCX.icono(icono)}${esc(titulo)}</small>
      <div class="mc-indicador-cuerpo">
        <div>
          <b${idValor ? ` id="${idValor}"` : ''}>${valor}</b>
          <span class="ox-delta ${claseDetalle}"${idDetalle ? ` id="${idDetalle}"` : ''}>${esc(detalle)}</span>
        </div>
        ${minigrafico(serie, color, id)}
      </div>
    </div>`;
}

/* Gráfico de líneas: una curva por serie, con guías horizontales. */
function graficoPorHora(series, desde, horasDelDia) {
  const ancho = 640, alto = 210, izquierda = 30, arriba = 8, abajo = 26;
  const altoUtil = alto - arriba - abajo;
  const anchoUtil = ancho - izquierda - 8;
  // El eje muestra el día completo, aunque las líneas lleguen solo hasta ahora
  const cantidad = horasDelDia;
  const maximo = Math.ceil(Math.max(...series.flatMap(serie => serie.valores)) / 10) * 10;

  // Cuatro líneas guía con su valor
  const guias = [0, 1, 2, 3, 4].map(n => {
    const valor = (maximo / 4) * n;
    const y = arriba + altoUtil - (valor / maximo) * altoUtil;
    return `<line class="mc-guia" x1="${izquierda}" x2="${ancho}" y1="${y}" y2="${y}"/>
      <text class="mc-eje" x="${izquierda - 8}" y="${y + 4}" text-anchor="end">${valor}</text>`;
  }).join('');

  // Una hora cada dos en el eje de abajo
  const paso = anchoUtil / (cantidad - 1);
  const horas = Array.from({ length: cantidad }, (_, i) => i % 2 === 0
    ? `<text class="mc-eje" x="${izquierda + i * paso}" y="${alto - 6}" text-anchor="middle">${desde + i}:00</text>` : '').join('');

  const lineas = series.map(serie => {
    const anchoHastaAhora = paso * (serie.valores.length - 1);
    const puntos = aPuntos(serie.valores, { x: izquierda, y: arriba, ancho: anchoHastaAhora, alto: altoUtil, minimo: 0, maximo });
    const ultimo = puntos[puntos.length - 1];
    return `<path d="${curvaSuave(puntos)}" fill="none" stroke="${serie.color}" stroke-width="1.6"/>
      <circle cx="${ultimo[0]}" cy="${ultimo[1]}" r="3.5" fill="${serie.color}" stroke="var(--ox-bg)" stroke-width="1.5"/>`;
  }).join('');

  return `<svg class="mc-grafico-lineas" viewBox="0 0 ${ancho} ${alto}" role="img" aria-label="Contactos por hora">${guias}${horas}${lineas}</svg>`;
}

/* Anillo con los estados del equipo: un arco por estado. */
function anilloEquipo(estados) {
  const total = estados.reduce((suma, estado) => suma + estado.cantidad, 0) || 1;
  const radio = 54;
  const circunferencia = 2 * Math.PI * radio;
  const separacion = 3; // espacio entre arcos

  let recorrido = 0;
  return estados.filter(estado => estado.cantidad > 0).map(estado => {
    const largo = (estado.cantidad / total) * circunferencia;
    const arco = `<circle cx="66" cy="66" r="${radio}" fill="none" stroke="${estado.color}" stroke-width="6"
      stroke-dasharray="${Math.max(largo - separacion, 0).toFixed(1)} ${circunferencia.toFixed(1)}" stroke-dashoffset="${(-recorrido).toFixed(1)}"/>`;
    recorrido += largo;
    return arco;
  }).join('');
}


/* =========================================================
   2. DATOS GUARDADOS EN EL NAVEGADOR
   Cada lista se guarda en localStorage. Si no hay nada
   guardado, se arma desde los ejemplos de mission-data.js.
   ========================================================= */

function leerGuardado(clave, armarEjemplo) {
  try {
    const guardado = localStorage.getItem(clave);
    if (guardado) return JSON.parse(guardado);
  } catch (error) { /* sin localStorage: usamos el ejemplo */ }
  const ejemplo = armarEjemplo();
  guardar(clave, ejemplo);
  return ejemplo;
}

function guardar(clave, valor) {
  try { localStorage.setItem(clave, JSON.stringify(valor)); } catch (error) { /* no se pudo guardar */ }
}

function borrarGuardados() {
  ['mission-objetivos', 'mission-checklist', 'mission-monitoreos', 'mission-asistencia'].forEach(clave => {
    try { localStorage.removeItem(clave); } catch (error) { /* nada que borrar */ }
  });
}

const leerObjetivos = () => leerGuardado('mission-objetivos', () => ({ ...MISSION.objetivos }));

const leerMonitoreos = () => leerGuardado('mission-monitoreos', () =>
  MISSION.monitoreosEjemplo.map((m, i) => ({ id: `mon-ej-${i}`, fecha: fechaHaceHoras(m.haceHoras), turno: m.turno, valores: m.valores })));

const leerAsistencia = () => leerGuardado('mission-asistencia', () =>
  MISSION.asistenciaEjemplo.map((r, i) => ({ id: `as-ej-${i}`, fecha: fechaHaceDias(r.haceDias), agente: r.agente, tipo: r.tipo, comentario: r.comentario })));

/* El checklist guarda, para cada día, qué tareas se hicieron:
   { "2026-11-03": ["chk-central", "chk-comet"] } */
const leerChecklist = () => leerGuardado('mission-checklist', () => {
  const dias = {};
  const todas = MISSION.checklist.map(t => t.id);
  for (let d = 1; d <= MISSION.rachaDeEjemplo; d++) dias[fechaHaceDias(d)] = todas;
  return dias;
});


/* =========================================================
   3. LISTA DE PÁGINAS
   ========================================================= */

/* icon: nombre de un ícono de orbitcx-ui (ver OrbitCX.iconos) */
const PAGINAS = [
  { id: 'panel',    archivo: 'index.html',    icon: 'panel',     titulo: 'Panel',             bajada: 'Cómo va la operación ahora mismo.' },
  { id: 'llamadas', archivo: 'llamadas.html', icon: 'llamadas',  titulo: 'Llamadas',          bajada: 'Importe el reporte de la central y compárelo contra los objetivos.' },
  { id: 'canales',  archivo: 'canales.html',  icon: 'canales',   titulo: 'Canales digitales', bajada: 'Monitoreo de redes y WhatsApp por turno.' },
  { id: 'equipo',   archivo: 'equipo.html',   icon: 'equipo',    titulo: 'Equipo',            bajada: 'Asistencia del equipo: faltas, llegadas tarde y home office.' },
  { id: 'reportes', archivo: 'reportes.html', icon: 'documento', titulo: 'Reportes',          bajada: 'Resúmenes semanales listos para mandar por mail o bajar en Excel.' }
];

function armarMenu() {
  OrbitCX.shell({
    module: 'mission',
    title: 'Mission Control',
    user: MISSION.supervisora,
    nav: PAGINAS.map(p => ({ icon: p.icon, label: p.titulo, href: p.archivo }))
  });
}

/* En el Panel el título es un saludo; en las demás, el nombre de la página. */
function armarEncabezado(pagina) {
  const esPanel = pagina.id === 'panel';
  const titulo = esPanel ? `${saludoDelDia()}, ${MISSION.supervisora.nombre.split(' ')[0]}` : pagina.titulo;
  const bajada = esPanel ? `Así está la operación de ${MISSION.empresa} hoy, ${fechaLarga()}.` : pagina.bajada;
  const acciones = esPanel ? '<span class="mc-vivo"><i class="mc-punto"></i>En vivo (simulación)</span>' : '';

  document.getElementById('encabezado').innerHTML = `
    <button class="ox-btn ox-btn-secondary ox-menu-btn" type="button" data-ox-menu>${OrbitCX.icono('menu')}Menú</button>
    <div class="ox-page-head">
      <div>
        <h1>${esc(titulo)}</h1>
        <p>${esc(bajada)}</p>
      </div>
      ${acciones}
    </div>`;
}


/* =========================================================
   4. PANEL
   ========================================================= */

let simulacion = null; // el temporizador de la simulación en vivo

/* Cuántas horas del día ya pasaron, según la hora de la computadora.
   Los datos por hora llegan solo hasta ahora, así la demo parece en
   vivo. Se dibujan al menos 2 horas, porque una línea necesita 2 puntos. */
function horasTranscurridas() {
  const horasDelDia = MISSION.porHora.llamadas.length;
  const horasDesdeLaApertura = new Date().getHours() - MISSION.porHora.desde + 1;
  return Math.max(2, Math.min(horasDelDia, horasDesdeLaApertura));
}

/* Los datos por hora recortados hasta la hora actual. */
function porHoraHastaAhora() {
  const hasta = horasTranscurridas();
  const datos = MISSION.porHora;
  return {
    llamadas: datos.llamadas.slice(0, hasta),
    whatsapp: datos.whatsapp.slice(0, hasta),
    abandonadas: datos.abandonadas.slice(0, hasta)
  };
}

/* Llamadas acumuladas hora a hora: [18, 47, 85...]. El último valor
   es el total del día, así la tarjeta y el gráfico siempre coinciden. */
function llamadasAcumuladas(llamadas) {
  let total = 0;
  return llamadas.map(cantidad => (total += cantidad));
}

function paginaPanel() {
  const vivo = MISSION.enVivo;
  const objetivos = leerObjetivos();
  const cumpleAtencion = vivo.atencionHoy >= objetivos.atencion;
  const cumpleTmo = vivo.tmoHoySeg <= objetivos.tmoSegundos;
  const llamadasPorHora = porHoraHastaAhora().llamadas;
  const acumuladas = llamadasAcumuladas(llamadasPorHora);

  return `
    <section class="ox-kpis mc-indicadores" aria-label="Indicadores de hoy">
      ${tarjetaIndicador({ id: 'mini-llamadas', titulo: 'Llamadas hoy', icono: 'llamadas', color: 'var(--ox-mission)',
        valor: acumuladas.at(-1), detalle: `${llamadasPorHora.at(-1)} en la última hora`, serie: acumuladas })}
      ${tarjetaIndicador({ id: 'mini-atencion', titulo: 'Atención', icono: 'escudo', color: 'var(--ox-constellation)',
        valor: `${porcentaje(vivo.atencionHoy)}`, estado: cumpleAtencion ? 'bien' : 'mal',
        detalle: `${cumpleAtencion ? 'Cumple' : 'No cumple'} el objetivo de ${objetivos.atencion}%`, serie: vivo.tendencia.atencion })}
      ${tarjetaIndicador({ id: 'mini-tmo', titulo: 'Tiempo medio (TMO)', icono: 'reloj', color: 'var(--ox-nebula)',
        valor: segundosAMinutos(vivo.tmoHoySeg), estado: cumpleTmo ? 'bien' : 'mal',
        detalle: `Objetivo: menos de ${segundosAMinutos(objetivos.tmoSegundos)}`, serie: vivo.tendencia.tmoSeg })}
      ${tarjetaIndicador({ id: 'mini-cola', titulo: 'En cola', icono: 'equipo', color: 'var(--ox-comet)',
        valor: vivo.enCola, idValor: 'vivoCola', idDetalle: 'vivoEspera',
        detalle: `Espera máxima ${segundosAMinutos(vivo.esperaMasLargaSeg)}`, serie: vivo.tendencia.enCola })}
    </section>

    <div class="mc-fila mc-fila-media">
      ${tarjetaGrafico()}
      ${tarjetaTicketsComet()}
      ${tarjetaChecklist()}
    </div>

    <div class="mc-fila mc-fila-baja">
      ${tarjetaCanales()}
      ${tarjetaEquipoHoy()}
    </div>

    <div class="ox-row" style="justify-content: flex-end">
      <button class="ox-btn ox-btn-ghost is-small" type="button" id="restaurar">${OrbitCX.icono('recargar')}Restaurar datos de ejemplo</button>
    </div>`;
}

function tarjetaGrafico() {
  const datos = porHoraHastaAhora();
  const series = [
    { nombre: 'Llamadas', color: 'var(--ox-mission)', valores: datos.llamadas },
    { nombre: 'WhatsApp', color: 'var(--ox-nebula)', valores: datos.whatsapp },
    { nombre: 'Abandonadas', color: 'var(--ox-danger)', valores: datos.abandonadas }
  ];
  const leyenda = series.map(serie => `<span><i style="--c: ${serie.color}"></i>${esc(serie.nombre)}</span>`).join('');

  return `
    <section class="ox-card">
      <div class="ox-card-head mc-grafico-cabeza"><h3>${OrbitCX.icono('reportes')}Contactos por hora</h3><div class="mc-leyenda">${leyenda}</div></div>
      ${graficoPorHora(series, MISSION.porHora.desde, MISSION.porHora.llamadas.length)}
    </section>`;
}

function tarjetaTicketsComet() {
  if (!cometDisponible) {
    return `<section class="ox-card"><div class="ox-card-head"><h3>${OrbitCX.icono('ticket')}Tickets de Comet</h3></div>
      <div class="ox-empty">No se encontró Comet. Para verlo, la carpeta orbitcx-comet tiene que estar al lado de esta.</div></section>`;
  }

  // Usa las mismas reglas de SLA que Comet (comet-tickets.js)
  const activos = leerTickets().filter(esActivo);
  const urgentes = activos
    .map(ticket => ({ ticket, sla: calcularSla(ticket) }))
    .filter(({ sla }) => sla.estado === 'riesgo' || sla.estado === 'vencido')
    .sort((a, b) => a.sla.restantes - b.sla.restantes);
  const vencidos = urgentes.filter(u => u.sla.estado === 'vencido').length;

  const lista = urgentes.slice(0, 4).map(({ ticket, sla }) => `
    <li><a class="ox-item mc-ticket" href="../orbitcx-comet/ticket.html?id=${encodeURIComponent(ticket.id)}" style="--c: ${COLOR_SLA[sla.estado]}">
      <b>${esc(ticket.asunto)}</b>
      <span class="mc-vence">${esc(textoSla(sla))}</span>
      <small>${esc(ticket.id)}, ${esc(nombreDelAgente(ticket.agente))}</small>
    </a></li>`).join('');

  return `
    <section class="ox-card">
      <div class="ox-card-head"><h3>${OrbitCX.icono('ticket')}Tickets por vencer</h3><a href="../orbitcx-comet/index.html">Abrir Comet</a></div>
      <p class="mc-resumen">${activos.length} activos, <span style="color: var(--ox-danger)">${vencidos} vencidos</span> y <span style="color: var(--ox-warn)">${urgentes.length - vencidos} en riesgo</span>.</p>
      ${lista ? `<ul class="ox-list">${lista}</ul>` : '<div class="ox-empty">Ningún ticket en riesgo.</div>'}
    </section>`;
}

function tarjetaCanales() {
  const ultimo = [...leerMonitoreos()].sort((a, b) => b.fecha.localeCompare(a.fecha))[0];
  if (!ultimo) return '';

  const filas = MISSION.canales.map(canal => {
    const [sinResponder, minutos] = ultimo.valores[canal] || [0, 0];
    const color = COLORES_SEMAFORO[colorSemaforo(minutos)];
    // La barra muestra la demora contra el límite del amarillo
    const ancho = Math.min(100, (minutos / MISSION.semaforoMinutos.amarillo) * 100);
    return `
      <tr>
        <td>${esc(canal)}</td>
        <td>${sinResponder}</td>
        <td><div class="mc-nivel"><div class="ox-bar" style="--w: ${ancho}%; --c: ${color}"><i></i></div><span style="color: ${color}">${minutos} min</span></div></td>
      </tr>`;
  }).join('');

  return `
    <section class="ox-card is-solid">
      <div class="ox-card-head"><h3>${OrbitCX.icono('canales')}Canales digitales</h3><a href="canales.html">Cargar monitoreo</a></div>
      <table class="mc-tabla-simple">
        <thead><tr><th>Canal</th><th>Sin responder</th><th>Mensaje más viejo</th></tr></thead>
        <tbody>${filas}</tbody>
      </table>
      <p class="mc-nota">Último monitoreo: turno ${esc(ultimo.turno.toLowerCase())} del ${esc(diaYMes(ultimo.fecha))}.</p>
    </section>`;
}

/* Días seguidos con el checklist completo (contando hoy si ya está completo). */
function calcularRacha(dias) {
  const total = MISSION.checklist.length;
  const completo = fecha => (dias[fecha] || []).length === total;
  let racha = completo(fechaHaceDias(0)) ? 1 : 0;
  for (let d = 1; completo(fechaHaceDias(d)); d++) racha++;
  return racha;
}

function tarjetaChecklist() {
  const dias = leerChecklist();
  const hechasHoy = dias[fechaHaceDias(0)] || [];
  const racha = calcularRacha(dias);
  const avance = (hechasHoy.length / MISSION.checklist.length) * 100;

  return `
    <section class="ox-card" id="tarjetaChecklist">
      <div class="ox-card-head"><h3>${OrbitCX.icono('check')}Checklist del turno</h3><span class="mc-nota">${hechasHoy.length} de ${MISSION.checklist.length}</span></div>
      <div class="ox-bar" style="--w: ${avance}%"><i></i></div>
      <p class="mc-nota">${racha ? `Completo ${racha} ${racha === 1 ? 'día seguido' : 'días seguidos'}.` : 'Todavía no se completó hoy.'}</p>
      <ul class="mc-checklist">
        ${MISSION.checklist.map(tarea => `
          <li><label><input type="checkbox" data-tarea="${esc(tarea.id)}" ${hechasHoy.includes(tarea.id) ? 'checked' : ''}> ${esc(tarea.texto)}</label></li>`).join('')}
      </ul>
    </section>`;
}

function tarjetaEquipoHoy() {
  const vivo = MISSION.enVivo;
  const total = MISSION.agentes.length;
  const estados = [
    { nombre: 'En llamada', cantidad: vivo.enLlamada, color: 'var(--ox-mission)' },
    { nombre: 'Disponibles', cantidad: vivo.agentesConectados - vivo.enLlamada - vivo.enDescanso, color: 'var(--ox-constellation)' },
    { nombre: 'En descanso', cantidad: vivo.enDescanso, color: 'var(--ox-comet)' },
    { nombre: 'Desconectados', cantidad: total - vivo.agentesConectados, color: 'rgba(255, 255, 255, .14)' }
  ];
  const novedades = leerAsistencia().filter(r => r.fecha === fechaHaceDias(0));

  return `
    <section class="ox-card is-solid">
      <div class="ox-card-head"><h3>${OrbitCX.icono('equipo')}Equipo hoy</h3><a href="equipo.html">Ver equipo</a></div>
      <div class="mc-equipo">
        <div class="mc-anillo">
          <svg viewBox="0 0 132 132" aria-hidden="true">${anilloEquipo(estados)}</svg>
          <div><b>${vivo.agentesConectados}/${total}</b><small>conectados</small></div>
        </div>
        <ul class="mc-estados">
          ${estados.map(e => `<li><i style="--c: ${e.color}"></i>${esc(e.nombre)}<b>${e.cantidad}</b></li>`).join('')}
        </ul>
      </div>
      <ul class="ox-list mc-novedades">
        ${novedades.map(r => `<li class="ox-item"><b>${esc(nombreDelAgente(r.agente))}: ${esc(r.tipo.toLowerCase())}</b><small>${esc(r.comentario)}</small></li>`).join('')
          || '<li class="ox-empty">Sin novedades de asistencia hoy.</li>'}
      </ul>
    </section>`;
}

function activarPanel() {
  // Marcar o desmarcar una tarea del checklist
  document.getElementById('contenido').addEventListener('change', evento => {
    const tarea = evento.target.dataset.tarea;
    if (!tarea) return;

    const dias = leerChecklist();
    const hoy = fechaHaceDias(0);
    const hechas = new Set(dias[hoy] || []);
    if (evento.target.checked) hechas.add(tarea);
    else hechas.delete(tarea);
    dias[hoy] = [...hechas];
    guardar('mission-checklist', dias);

    document.getElementById('tarjetaChecklist').outerHTML = tarjetaChecklist();
  });

  document.getElementById('restaurar').addEventListener('click', () => {
    borrarGuardados();
    location.reload();
  });

  // Simulación: cada 4 segundos la cola sube o baja un poco
  clearInterval(simulacion);
  let enCola = MISSION.enVivo.enCola;
  let espera = MISSION.enVivo.esperaMasLargaSeg;
  simulacion = setInterval(() => {
    enCola = Math.max(0, Math.min(9, enCola + Math.round(Math.random() * 2 - 1)));
    espera = enCola === 0 ? 0 : Math.max(10, espera + Math.round(Math.random() * 40 - 20));
    document.getElementById('vivoCola').textContent = enCola;
    document.getElementById('vivoEspera').textContent = `Espera máxima ${segundosAMinutos(espera)}`;
  }, 4000);
}


/* =========================================================
   5. LLAMADAS
   Dos pestañas: "Día" (se importan los CSV de la central) y
   "Mes" (tendencia de los últimos 30 días).
   ========================================================= */

let pestaniaLlamadas = 'dia';
// Lo último que se importó: { origen, llamadas: [...filas], conexiones: [...filas] }
let cargaLlamadas = null;

function paginaLlamadas() {
  return `
    <div class="ox-tabs" id="pestaniasLlamadas">
      <button class="ox-tab ${pestaniaLlamadas === 'dia' ? 'is-active' : ''}" type="button" data-pestania="dia">Día</button>
      <button class="ox-tab ${pestaniaLlamadas === 'mes' ? 'is-active' : ''}" type="button" data-pestania="mes">Mes</button>
    </div>
    <div id="vistaLlamadas">${pestaniaLlamadas === 'dia' ? vistaDia() : vistaMes()}</div>`;
}

function vistaDia() {
  const objetivos = leerObjetivos();

  return `
    <div class="mc-dos-columnas">
      <section class="ox-card">
        <div class="ox-card-head"><h3>Importar reportes de la central</h3></div>
        <p class="ox-muted mc-ayuda">Dos archivos CSV: uno con las llamadas por cola y agente, y otro con las conexiones de cada agente.</p>
        <div class="mc-importar">
          <div class="ox-field"><label for="archivoLlamadas">Llamadas (CSV)</label><input id="archivoLlamadas" type="file" accept=".csv"></div>
          <div class="ox-field"><label for="archivoConexiones">Conexiones (CSV)</label><input id="archivoConexiones" type="file" accept=".csv"></div>
        </div>
        <div class="ox-row">
          <button class="ox-btn ox-btn-secondary" type="button" id="cargarEjemplo">Usar archivos de ejemplo</button>
          <a class="ox-btn ox-btn-ghost" href="${esc(MISSION.archivosEjemplo.llamadas)}" download>${OrbitCX.icono('descargar')}CSV de llamadas</a>
          <a class="ox-btn ox-btn-ghost" href="${esc(MISSION.archivosEjemplo.conexiones)}" download>${OrbitCX.icono('descargar')}CSV de conexiones</a>
        </div>
        <div id="avisoImportar"></div>
      </section>

      <form class="ox-card" id="formObjetivos">
        <div class="ox-card-head"><h3>Objetivos</h3></div>
        <div class="mc-objetivos">
          <div class="ox-field"><label for="objAtencion">Atención mínima (%)</label><input id="objAtencion" type="number" min="0" max="100" value="${objetivos.atencion}"></div>
          <div class="ox-field"><label for="objNoAtendidas">No atendidas máx. (%)</label><input id="objNoAtendidas" type="number" min="0" max="100" value="${objetivos.noAtendidas}"></div>
          <div class="ox-field"><label for="objTmo">TMO máximo (segundos)</label><input id="objTmo" type="number" min="1" value="${objetivos.tmoSegundos}"></div>
        </div>
        <button class="ox-btn ox-btn-secondary" type="submit">Guardar objetivos</button>
      </form>
    </div>

    <div id="resultadosLlamadas"></div>`;
}

function mostrarResultadosLlamadas() {
  const contenedor = document.getElementById('resultadosLlamadas');
  if (!contenedor || !cargaLlamadas) return;

  const objetivos = leerObjetivos();
  const total = resumirLlamadas(cargaLlamadas.llamadas);
  const porCola = agruparYResumir(cargaLlamadas.llamadas, 'cola');
  const porAgente = agruparYResumir(cargaLlamadas.llamadas, 'interno');
  const conexiones = analizarConexiones(cargaLlamadas.conexiones, MISSION.agentes, MISSION.toleranciaDesconexion);
  const fecha = cargaLlamadas.llamadas[0] ? cargaLlamadas.llamadas[0].fecha : '';

  const filaResumen = (nombre, r) => `
    <tr><td><b>${esc(nombre)}</b></td><td>${r.recibidas}</td><td>${r.atendidas}</td>
      <td style="color:${colorObjetivo(r.atencion, objetivos.atencion, true)}">${porcentaje(r.atencion)}</td>
      <td class="ox-mono" style="color:${colorObjetivo(r.tmoSeg, objetivos.tmoSegundos, false)}">${segundosAMinutos(r.tmoSeg)}</td></tr>`;

  contenedor.innerHTML = `
    <p class="ox-muted" style="margin: 0">Mostrando ${esc(cargaLlamadas.origen)}, del día ${esc(fecha ? diaYMes(fecha) : '—')}.</p>
    <div class="ox-kpis">
      <div class="ox-kpi"><small>Recibidas</small><b>${total.recibidas}</b></div>
      <div class="ox-kpi"><small>Atención (ponderada)</small><b style="color:${colorObjetivo(total.atencion, objetivos.atencion, true)}">${porcentaje(total.atencion)}</b></div>
      <div class="ox-kpi"><small>No atendidas</small><b style="color:${colorObjetivo(total.porcentajeNoAtendidas, objetivos.noAtendidas, false)}">${porcentaje(total.porcentajeNoAtendidas)}</b><span class="ox-muted">${total.noAtendidas} llamadas</span></div>
      <div class="ox-kpi"><small>TMO (ponderado)</small><b class="ox-mono" style="color:${colorObjetivo(total.tmoSeg, objetivos.tmoSegundos, false)}">${segundosAMinutos(total.tmoSeg)}</b></div>
    </div>

    <div class="mc-dos-columnas">
      <section>
        <div class="ox-card-head"><h3>Por cola</h3></div>
        <div class="ox-table-wrap"><table class="ox-table">
          <thead><tr><th>Cola</th><th>Recibidas</th><th>Atendidas</th><th>Atención</th><th>TMO</th></tr></thead>
          <tbody>${porCola.map(c => filaResumen(c.grupo, c)).join('')}</tbody>
        </table></div>
      </section>
      <section>
        <div class="ox-card-head"><h3>Por agente</h3></div>
        <div class="ox-table-wrap"><table class="ox-table">
          <thead><tr><th>Agente</th><th>Recibidas</th><th>Atendidas</th><th>Atención</th><th>TMO</th></tr></thead>
          <tbody>${porAgente.map(a => {
            const agente = MISSION.agentes.find(x => x.interno === a.grupo);
            return filaResumen(agente ? agente.nombre : `Interno ${a.grupo}`, a);
          }).join('')}</tbody>
        </table></div>
      </section>
    </div>

    <section>
      <div class="ox-card-head"><h3>Conexión</h3><small class="ox-muted">Cortes de más de ${MISSION.toleranciaDesconexion} min fuera del descanso</small></div>
      <div class="ox-table-wrap"><table class="ox-table">
        <thead><tr><th>Agente</th><th>Descanso</th><th>Primera conexión</th><th>Desconexiones</th><th>Sesión sin cerrar</th></tr></thead>
        <tbody>${conexiones.map(c => `
          <tr>
            <td><b>${esc(c.agente.nombre)}</b></td>
            <td class="ox-mono">${esc(c.agente.descanso)}</td>
            <td class="ox-mono">${esc(c.primeraConexion || '—')}</td>
            <td>${c.desconexiones.length
              ? c.desconexiones.map(d => `<span class="ox-badge is-warn">${esc(d.desde)}–${esc(d.hasta)} (${d.minutos} min)</span>`).join(' ')
              : '<span class="ox-badge is-ok">Sin cortes</span>'}</td>
            <td>${c.sinCerrar ? '<span class="ox-badge is-danger">Sí</span>' : '—'}</td>
          </tr>`).join('')}</tbody>
      </table></div>
    </section>`;
}

/* Lee un archivo elegido por el usuario y devuelve su texto. */
function leerArchivo(input) {
  const archivo = input.files[0];
  return archivo ? archivo.text() : Promise.resolve(null);
}

function avisoImportacion(mensaje) {
  document.getElementById('avisoImportar').innerHTML = mensaje ? `<div class="mc-error">${OrbitCX.icono('alerta')}${esc(mensaje)}</div>` : '';
}

/* Valida y guarda en memoria lo que se importó. */
function procesarCsv(textoLlamadas, textoConexiones, origen) {
  const llamadas = textoLlamadas ? leerCsv(textoLlamadas) : (cargaLlamadas ? cargaLlamadas.llamadas : []);
  const conexiones = textoConexiones ? leerCsv(textoConexiones) : (cargaLlamadas ? cargaLlamadas.conexiones : []);

  const faltanLlamadas = columnasFaltantes(llamadas, COLUMNAS_LLAMADAS);
  const faltanConexiones = columnasFaltantes(conexiones, COLUMNAS_CONEXIONES);
  if (textoLlamadas && faltanLlamadas.length) return avisoImportacion(`Al CSV de llamadas le faltan columnas: ${faltanLlamadas.join(', ')}`);
  if (textoConexiones && faltanConexiones.length) return avisoImportacion(`Al CSV de conexiones le faltan columnas: ${faltanConexiones.join(', ')}`);

  avisoImportacion('');
  cargaLlamadas = { origen, llamadas, conexiones };
  mostrarResultadosLlamadas();
}

async function cargarArchivosDeEjemplo() {
  try {
    const [llamadas, conexiones] = await Promise.all([
      fetch(MISSION.archivosEjemplo.llamadas).then(r => r.text()),
      fetch(MISSION.archivosEjemplo.conexiones).then(r => r.text())
    ]);
    procesarCsv(llamadas, conexiones, 'archivos de ejemplo');
  } catch (error) {
    avisoImportacion('No se pudieron leer los archivos de ejemplo. Abra la página con un servidor local (vea el README).');
  }
}

function vistaMes() {
  const dias = generarUltimos30Dias();
  const objetivos = leerObjetivos();
  const total = {
    recibidas: dias.reduce((t, d) => t + d.recibidas, 0),
    atendidas: dias.reduce((t, d) => t + d.atendidas, 0)
  };
  const atencionMes = (total.atendidas / total.recibidas) * 100;
  const diasCumplidos = dias.filter(d => d.atencion >= objetivos.atencion).length;

  // El gráfico va de 80% a 100% para que se noten las diferencias
  const MINIMO = 80;
  const altura = valor => Math.max(2, ((valor - MINIMO) / (100 - MINIMO)) * 100);

  return `
    <div class="ox-kpis">
      <div class="ox-kpi"><small>Recibidas (30 días)</small><b>${total.recibidas.toLocaleString('es-UY')}</b></div>
      <div class="ox-kpi"><small>Atención del mes</small><b style="color:${colorObjetivo(atencionMes, objetivos.atencion, true)}">${porcentaje(atencionMes)}</b></div>
      <div class="ox-kpi"><small>Días en objetivo</small><b>${diasCumplidos}/${dias.length}</b></div>
    </div>

    <section class="ox-card">
      <div class="ox-card-head"><h3>% de atención por día</h3><small class="ox-muted">La línea marca el objetivo (${objetivos.atencion}%)</small></div>
      <div class="mc-grafico" style="--objetivo:${altura(objetivos.atencion)}">
        ${dias.map(d => `
          <div class="mc-columna-grafico" title="${aTextoFecha(d.fecha)}: ${porcentaje(d.atencion)}">
            <i style="height:${altura(d.atencion)}%;background:${colorObjetivo(d.atencion, objetivos.atencion, true)}"></i>
            <small>${d.fecha.getDate()}</small>
          </div>`).join('')}
      </div>
    </section>

    <section>
      <div class="ox-card-head"><h3>Ranking del mes</h3></div>
      <div class="ox-table-wrap"><table class="ox-table">
        <thead><tr><th>#</th><th>Agente</th><th>Atendidas</th><th>Atención</th><th>TMO</th></tr></thead>
        <tbody>${MISSION.rankingMes.map((fila, i) => `
          <tr><td class="ox-mono">${i + 1}</td><td><b>${esc(nombreDelAgente(fila.agente))}</b></td><td>${fila.atendidas.toLocaleString('es-UY')}</td>
            <td style="color:${colorObjetivo(fila.atencion, objetivos.atencion, true)}">${porcentaje(fila.atencion)}</td>
            <td class="ox-mono" style="color:${colorObjetivo(fila.tmoSeg, objetivos.tmoSegundos, false)}">${segundosAMinutos(fila.tmoSeg)}</td></tr>`).join('')}
        </tbody>
      </table></div>
    </section>`;
}

function activarLlamadas() {
  document.getElementById('pestaniasLlamadas').addEventListener('click', evento => {
    const boton = evento.target.closest('[data-pestania]');
    if (!boton) return;
    pestaniaLlamadas = boton.dataset.pestania;
    iniciar();
  });

  if (pestaniaLlamadas !== 'dia') return;

  // Al entrar se muestran los archivos de ejemplo, así la página no arranca vacía
  if (cargaLlamadas) mostrarResultadosLlamadas();
  else cargarArchivosDeEjemplo();

  document.getElementById('cargarEjemplo').addEventListener('click', cargarArchivosDeEjemplo);

  // Si el usuario cierra la ventana sin elegir archivo, no hacemos nada
  document.getElementById('archivoLlamadas').addEventListener('change', async evento => {
    if (!evento.target.files[0]) return;
    procesarCsv(await leerArchivo(evento.target), null, evento.target.files[0].name);
  });
  document.getElementById('archivoConexiones').addEventListener('change', async evento => {
    if (!evento.target.files[0]) return;
    procesarCsv(null, await leerArchivo(evento.target), evento.target.files[0].name);
  });

  document.getElementById('formObjetivos').addEventListener('submit', evento => {
    evento.preventDefault();
    guardar('mission-objetivos', {
      atencion: Number(document.getElementById('objAtencion').value),
      noAtendidas: Number(document.getElementById('objNoAtendidas').value),
      tmoSegundos: Number(document.getElementById('objTmo').value)
    });
    mostrarResultadosLlamadas();
  });
}


/* =========================================================
   6. CANALES DIGITALES
   ========================================================= */

function paginaCanales() {
  const monitoreos = [...leerMonitoreos()].sort((a, b) => b.fecha.localeCompare(a.fecha));

  // Promedio de mensajes sin responder y peor demora de cada canal
  const metricas = MISSION.canales.map(canal => {
    const valores = monitoreos.map(m => m.valores[canal] || [0, 0]);
    const promedio = valores.reduce((t, v) => t + v[0], 0) / (valores.length || 1);
    const peorDemora = Math.max(0, ...valores.map(v => v[1]));
    return { canal, promedio, peorDemora };
  });

  return `
    <form class="ox-card" id="formMonitoreo">
      <div class="ox-card-head"><h3>Nueva carga de monitoreo</h3>
        <div class="ox-field mc-turno"><select id="monTurno">${opcionesSelect(MISSION.turnos, MISSION.turnos[0])}</select></div></div>
      <div class="ox-table-wrap"><table class="ox-table">
        <thead><tr><th>Canal</th><th>Mensajes sin responder</th><th>Minutos del más viejo</th></tr></thead>
        <tbody>${MISSION.canales.map((canal, i) => `
          <tr><td><b>${esc(canal)}</b></td>
            <td><input class="ox-input mc-numero" type="number" min="0" value="0" data-canal="${i}" data-dato="sinResponder"></td>
            <td><input class="ox-input mc-numero" type="number" min="0" value="0" data-canal="${i}" data-dato="minutos"></td></tr>`).join('')}
        </tbody>
      </table></div>
      <div class="ox-row" style="justify-content:flex-end;margin-top:12px"><button class="ox-btn ox-btn-primary" type="submit">Guardar monitoreo</button></div>
    </form>

    <section>
      <div class="ox-card-head"><h3>Métricas</h3><small class="ox-muted">Sobre los ${monitoreos.length} monitoreos guardados</small></div>
      <div class="ox-grid" style="--min:200px">
        ${metricas.map(m => `
          <div class="ox-kpi"><small>${esc(m.canal)}</small><b>${m.promedio.toFixed(1).replace('.', ',')}</b>
            <span class="ox-delta is-flat">sin responder en promedio. Peor demora: <span style="color: ${COLORES_SEMAFORO[colorSemaforo(m.peorDemora)]}">${m.peorDemora} min</span></span></div>`).join('')}
      </div>
    </section>

    <section>
      <div class="ox-card-head"><h3>Historial</h3><small class="ox-muted">Verde hasta ${MISSION.semaforoMinutos.verde} min, amarillo hasta ${MISSION.semaforoMinutos.amarillo} min</small></div>
      <div class="ox-table-wrap"><table class="ox-table mc-historial">
        <thead><tr><th>Fecha</th><th>Turno</th>${MISSION.canales.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
        <tbody>${monitoreos.map(m => `
          <tr><td class="ox-mono">${esc(diaYMes(m.fecha))}</td><td>${esc(m.turno)}</td>
            ${MISSION.canales.map(canal => {
              const [sinResponder, minutos] = m.valores[canal] || [0, 0];
              return `<td><span class="mc-celda" style="--c: ${COLORES_SEMAFORO[colorSemaforo(minutos)]}">${sinResponder} en ${minutos} min</span></td>`;
            }).join('')}</tr>`).join('')}
        </tbody>
      </table></div>
    </section>`;
}

function activarCanales() {
  document.getElementById('formMonitoreo').addEventListener('submit', evento => {
    evento.preventDefault();

    // Arma { canal: [sin responder, minutos] } a partir de los campos
    const valores = {};
    MISSION.canales.forEach((canal, i) => {
      const dato = nombre => Number(document.querySelector(`[data-canal="${i}"][data-dato="${nombre}"]`).value) || 0;
      valores[canal] = [dato('sinResponder'), dato('minutos')];
    });

    const monitoreos = leerMonitoreos();
    monitoreos.push({ id: `mon-${Date.now()}`, fecha: new Date().toISOString(), turno: document.getElementById('monTurno').value, valores });
    guardar('mission-monitoreos', monitoreos);
    iniciar();
  });
}


/* =========================================================
   7. EQUIPO
   ========================================================= */

let periodoEquipo = 'semana';

function paginaEquipo() {
  const registros = [...leerAsistencia()].sort((a, b) => b.fecha.localeCompare(a.fecha));
  const desde = periodoEquipo === 'semana' ? lunesDeLaSemana() : fechaHaceDias(30);
  const delPeriodo = registros.filter(r => r.fecha >= desde);

  // Cuenta cuántas veces aparece cada tipo para cada agente
  const contar = (agente, tipo) => delPeriodo.filter(r => r.agente === agente && r.tipo === tipo).length;

  return `
    <div class="mc-dos-columnas">
      <form class="ox-card" id="formAsistencia">
        <div class="ox-card-head"><h3>Nuevo registro</h3></div>
        <div class="mc-campos">
          <div class="ox-field"><label for="asAgente">Agente</label><select id="asAgente">${opcionesSelect(MISSION.agentes, '', a => a.nombre, a => a.id)}</select></div>
          <div class="ox-field"><label for="asTipo">Tipo</label><select id="asTipo">${opcionesSelect(MISSION.tiposAsistencia, 'Llegada tarde')}</select></div>
          <div class="ox-field"><label for="asFecha">Fecha</label><input id="asFecha" type="date" value="${fechaHaceDias(0)}" required></div>
          <div class="ox-field mc-ancho"><label for="asComentario">Comentario</label><input id="asComentario" maxlength="140" placeholder="Ej: llegó 09:20 por paro de transporte"></div>
        </div>
        <button class="ox-btn ox-btn-primary" type="submit">Guardar registro</button>
      </form>

      <section class="ox-card">
        <div class="ox-card-head"><h3>Contador</h3>
          <div class="ox-tabs" id="periodoEquipo">
            <button class="ox-tab ${periodoEquipo === 'semana' ? 'is-active' : ''}" type="button" data-periodo="semana">Esta semana</button>
            <button class="ox-tab ${periodoEquipo === 'mes' ? 'is-active' : ''}" type="button" data-periodo="mes">30 días</button>
          </div></div>
        <div class="ox-table-wrap"><table class="ox-table mc-contador">
          <thead><tr><th>Agente</th>${MISSION.tiposAsistencia.map(t => `<th>${esc(t)}</th>`).join('')}</tr></thead>
          <tbody>${MISSION.agentes.map(a => `
            <tr><td><b>${esc(a.nombre)}</b></td>${MISSION.tiposAsistencia.map(t => {
              const cantidad = contar(a.id, t);
              return `<td class="mc-cantidad ${cantidad ? 'mc-con-valor' : ''}">${cantidad || '–'}</td>`;
            }).join('')}</tr>`).join('')}
          </tbody>
        </table></div>
      </section>
    </div>

    <section>
      <div class="ox-card-head"><h3>Registros</h3></div>
      <div class="ox-table-wrap"><table class="ox-table">
        <thead><tr><th>Fecha</th><th>Agente</th><th>Tipo</th><th>Comentario</th><th></th></tr></thead>
        <tbody>${registros.map(r => `
          <tr><td class="ox-mono">${esc(diaYMes(r.fecha))}</td><td><b>${esc(nombreDelAgente(r.agente))}</b></td>
            <td><span class="ox-chip">${esc(r.tipo)}</span></td><td>${esc(r.comentario)}</td>
            <td><button class="ox-btn ox-btn-ghost is-small" type="button" data-borrar="${esc(r.id)}" aria-label="Borrar registro">${OrbitCX.icono('borrar')}</button></td></tr>`).join('')
          || '<tr><td colspan="5" class="ox-empty">No hay registros.</td></tr>'}
        </tbody>
      </table></div>
    </section>`;
}

function activarEquipo() {
  document.getElementById('formAsistencia').addEventListener('submit', evento => {
    evento.preventDefault();
    const registros = leerAsistencia();
    registros.push({
      id: `as-${Date.now()}`,
      agente: document.getElementById('asAgente').value,
      tipo: document.getElementById('asTipo').value,
      fecha: document.getElementById('asFecha').value,
      comentario: document.getElementById('asComentario').value.trim()
    });
    guardar('mission-asistencia', registros);
    iniciar();
  });

  document.getElementById('periodoEquipo').addEventListener('click', evento => {
    const boton = evento.target.closest('[data-periodo]');
    if (!boton) return;
    periodoEquipo = boton.dataset.periodo;
    iniciar();
  });

  contenido().addEventListener('click', evento => {
    const boton = evento.target.closest('[data-borrar]');
    if (!boton) return;
    guardar('mission-asistencia', leerAsistencia().filter(r => r.id !== boton.dataset.borrar));
    iniciar();
  });
}


/* =========================================================
   8. REPORTES
   Cada reporte se arma como una lista de filas. Con esas
   mismas filas se genera el texto para el mail y el Excel.
   ========================================================= */

let semanasAtras = 0;

function rangoDeLaSemana() {
  const desde = lunesDeLaSemana(semanasAtras);
  return { desde, hasta: sumarDias(desde, 6) };
}

function filasRrhh({ desde, hasta }) {
  const registros = leerAsistencia()
    .filter(r => r.fecha >= desde && r.fecha <= hasta)
    .sort((a, b) => a.fecha.localeCompare(b.fecha));
  return [
    ['Fecha', 'Agente', 'Tipo', 'Comentario'],
    ...registros.map(r => [diaYMes(r.fecha), nombreDelAgente(r.agente), r.tipo, r.comentario])
  ];
}

function filasOperacion({ desde, hasta }) {
  const dias = generarUltimos30Dias().filter(d => {
    const fecha = aTextoFecha(d.fecha);
    return fecha >= desde && fecha <= hasta;
  });
  const recibidas = dias.reduce((t, d) => t + d.recibidas, 0);
  const atendidas = dias.reduce((t, d) => t + d.atendidas, 0);
  const tmo = dias.length ? dias.reduce((t, d) => t + d.tmoSeg, 0) / dias.length : 0;

  const filas = [
    ['Indicador', 'Valor'],
    ['Llamadas recibidas', recibidas],
    ['Llamadas atendidas', atendidas],
    ['% de atención', recibidas ? Number(((atendidas / recibidas) * 100).toFixed(1)) : 0],
    ['TMO promedio', segundosAMinutos(tmo)]
  ];

  if (cometDisponible) {
    const tickets = leerTickets().filter(t => t.creado.slice(0, 10) >= desde && t.creado.slice(0, 10) <= hasta);
    const resueltos = tickets.filter(t => !esActivo(t));
    const cumplidos = resueltos.filter(t => calcularSla(t).estado === 'cumplido');
    filas.push(['Tickets creados', tickets.length]);
    filas.push(['Tickets resueltos', resueltos.length]);
    filas.push(['% SLA cumplido', resueltos.length ? Math.round((cumplidos.length / resueltos.length) * 100) : 0]);
  }
  return filas;
}

/* Convierte filas en texto para pegar en un mail. */
function filasATexto(titulo, filas) {
  const [encabezado, ...resto] = filas;
  if (!resto.length) return `${titulo}\n\nSin registros en la semana.`;
  return `${titulo}\n\n${resto.map(fila => fila.map((valor, i) => `${encabezado[i]}: ${valor}`).join(', ')).join('\n')}`;
}

function tablaDeFilas(filas) {
  const [encabezado, ...resto] = filas;
  return `
    <div class="ox-table-wrap"><table class="ox-table">
      <thead><tr>${encabezado.map(e => `<th>${esc(e)}</th>`).join('')}</tr></thead>
      <tbody>${resto.map(fila => `<tr>${fila.map(v => `<td>${esc(v)}</td>`).join('')}</tr>`).join('')
        || `<tr><td colspan="${encabezado.length}" class="ox-empty">Sin registros en la semana.</td></tr>`}</tbody>
    </table></div>`;
}

function paginaReportes() {
  const rango = rangoDeLaSemana();

  return `
    <div class="ox-row" style="justify-content:space-between">
      <div class="ox-tabs" id="elegirSemana">
        <button class="ox-tab ${semanasAtras === 0 ? 'is-active' : ''}" type="button" data-semanas="0">Esta semana</button>
        <button class="ox-tab ${semanasAtras === 1 ? 'is-active' : ''}" type="button" data-semanas="1">Semana pasada</button>
      </div>
      <button class="ox-btn ox-btn-primary" type="button" id="bajarExcel">${OrbitCX.icono('descargar')}Descargar Excel</button>
    </div>
    <p class="ox-muted" style="margin:0">Del ${esc(diaYMes(rango.desde))} al ${esc(diaYMes(rango.hasta))}</p>

    <div class="mc-dos-columnas">
      <section class="ox-card">
        <div class="ox-card-head"><h3>RRHH semanal</h3><button class="ox-btn ox-btn-secondary" type="button" id="copiarRrhh">Copiar para mail</button></div>
        ${tablaDeFilas(filasRrhh(rango))}
      </section>
      <section class="ox-card">
        <div class="ox-card-head"><h3>Resumen de operación</h3><button class="ox-btn ox-btn-secondary" type="button" id="copiarOperacion">Copiar para mail</button></div>
        ${tablaDeFilas(filasOperacion(rango))}
      </section>
    </div>`;
}

function activarReportes() {
  const rango = rangoDeLaSemana();
  const titulo = nombre => `${nombre}, semana del ${diaYMes(rango.desde)} al ${diaYMes(rango.hasta)}`;

  document.getElementById('elegirSemana').addEventListener('click', evento => {
    const boton = evento.target.closest('[data-semanas]');
    if (!boton) return;
    semanasAtras = Number(boton.dataset.semanas);
    iniciar();
  });

  document.getElementById('copiarRrhh').addEventListener('click', evento =>
    copiarTexto(filasATexto(titulo('RRHH semanal'), filasRrhh(rango)), evento.target));
  document.getElementById('copiarOperacion').addEventListener('click', evento =>
    copiarTexto(filasATexto(titulo('Resumen de operación'), filasOperacion(rango)), evento.target));

  document.getElementById('bajarExcel').addEventListener('click', () => {
    Excel.descargarExcel(`reporte-semanal-${rango.desde}.xlsx`, [
      { nombre: 'RRHH', filas: filasRrhh(rango) },
      { nombre: 'Operación', filas: filasOperacion(rango) }
    ]);
  });
}


/* =========================================================
   9. ARRANQUE
   ========================================================= */

const RENDER = {
  panel:    { dibujar: paginaPanel,    activar: activarPanel },
  llamadas: { dibujar: paginaLlamadas, activar: activarLlamadas },
  canales:  { dibujar: paginaCanales,  activar: activarCanales },
  equipo:   { dibujar: paginaEquipo,   activar: activarEquipo },
  reportes: { dibujar: paginaReportes, activar: activarReportes }
};

function iniciar() {
  const idPagina = document.body.dataset.page;
  const pagina = PAGINAS.find(p => p.id === idPagina);
  const render = RENDER[idPagina];

  // El contenido se reemplaza entero: así se borran también los clics viejos
  const viejo = contenido();
  viejo.replaceWith(viejo.cloneNode(false));

  armarEncabezado(pagina);
  armarMenu();
  contenido().innerHTML = render.dibujar();
  render.activar();

  document.getElementById('pie').textContent =
    `Mission Control v${MISSION.version}. ${MISSION.empresa} es una empresa ficticia: todos los datos son de ejemplo y se guardan solo en este navegador. Imagen de fondo generada con IA.`;
}

iniciar();
