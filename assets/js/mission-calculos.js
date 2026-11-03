/* =========================================================
   MISSION CONTROL — Cálculos
   ---------------------------------------------------------
   Este archivo no dibuja nada. Solo hace cuentas:
     1. Leer un CSV (texto separado por comas) y pasarlo a filas.
     2. Calcular los indicadores de llamadas (% de atención y
        TMO ponderados) por cola y por agente.
     3. Detectar desconexiones y sesiones sin cerrar.
     4. Armar los datos del mes para la tendencia.
     5. Pasar un monitoreo de canales a colores de semáforo.

   Las páginas (mission.js) usan estas funciones.
   ========================================================= */


/* =========================================================
   1. LEER UN CSV
   Soporta valores entre comillas con comas adentro:
   "Pérez, Ana" se lee como un solo valor.
   ========================================================= */

function leerCsv(texto) {
  // ﻿ es una marca invisible que Excel agrega al principio de algunos CSV
  const lineas = texto.replace(/^﻿/, '').replace(/\r/g, '').split('\n').filter(linea => linea.trim() !== '');
  const encabezados = separarLineaCsv(lineas[0]).map(e => e.trim().toLowerCase());

  // Cada línea pasa a ser un objeto: { fecha: '...', cola: '...', ... }
  return lineas.slice(1).map(linea => {
    const valores = separarLineaCsv(linea);
    const fila = {};
    encabezados.forEach((encabezado, i) => { fila[encabezado] = (valores[i] || '').trim(); });
    return fila;
  });
}

function separarLineaCsv(linea) {
  const valores = [];
  let actual = '';
  let dentroDeComillas = false;

  for (const letra of linea) {
    if (letra === '"') dentroDeComillas = !dentroDeComillas;
    else if (letra === ',' && !dentroDeComillas) { valores.push(actual); actual = ''; }
    else actual += letra;
  }
  valores.push(actual);
  return valores;
}

/* Verifica que el CSV tenga las columnas que esperamos.
   Devuelve la lista de columnas que faltan (vacía si está bien). */
function columnasFaltantes(filas, columnasEsperadas) {
  if (!filas.length) return columnasEsperadas;
  return columnasEsperadas.filter(columna => !(columna in filas[0]));
}

const COLUMNAS_LLAMADAS = ['fecha', 'cola', 'interno', 'agente', 'recibidas', 'atendidas', 'tmo_seg'];
const COLUMNAS_CONEXIONES = ['fecha', 'interno', 'agente', 'conexion', 'desconexion'];


/* =========================================================
   2. INDICADORES DE LLAMADAS
   El % de atención y el TMO se calculan PONDERADOS: no es el
   promedio de los porcentajes, sino el total de atendidas sobre
   el total de recibidas. Así un agente con 5 llamadas no pesa
   lo mismo que uno con 60.
   ========================================================= */

function resumirLlamadas(filas) {
  const recibidas = sumar(filas, 'recibidas');
  const atendidas = sumar(filas, 'atendidas');

  // TMO ponderado: cada fila pesa según cuántas llamadas atendió
  const segundosTotales = filas.reduce((total, f) => total + Number(f.tmo_seg) * Number(f.atendidas), 0);

  return {
    recibidas,
    atendidas,
    noAtendidas: recibidas - atendidas,
    atencion: recibidas ? (atendidas / recibidas) * 100 : 0,
    porcentajeNoAtendidas: recibidas ? ((recibidas - atendidas) / recibidas) * 100 : 0,
    tmoSeg: atendidas ? segundosTotales / atendidas : 0
  };
}

function sumar(filas, columna) {
  return filas.reduce((total, fila) => total + Number(fila[columna] || 0), 0);
}

/* Agrupa las filas por una columna y resume cada grupo.
   Ej: agruparYResumir(filas, 'cola') -> [{ grupo: 'Soporte', ...resumen }] */
function agruparYResumir(filas, columna) {
  const grupos = {};
  filas.forEach(fila => {
    const clave = fila[columna];
    if (!grupos[clave]) grupos[clave] = [];
    grupos[clave].push(fila);
  });
  return Object.entries(grupos).map(([grupo, filasDelGrupo]) => ({ grupo, ...resumirLlamadas(filasDelGrupo) }));
}


/* =========================================================
   3. CONEXIONES
   Cada fila del CSV es una sesión: cuándo se conectó el agente
   y cuándo se desconectó. Buscamos dos problemas:
   - Desconexión: un corte entre dos sesiones que dura más que
     la tolerancia, sin contar el tiempo de descanso del agente.
   - Sesión sin cerrar: una sesión sin hora de desconexión.
   ========================================================= */

/* "13:30" -> 810 (minutos desde la medianoche) */
function aMinutos(hora) {
  const [horas, minutos] = hora.split(':').map(Number);
  return horas * 60 + minutos;
}

/* Cuántos minutos se superponen dos rangos [inicio, fin]. */
function superposicion(inicioA, finA, inicioB, finB) {
  return Math.max(0, Math.min(finA, finB) - Math.max(inicioA, inicioB));
}

function analizarConexiones(filas, agentes, tolerancia) {
  return agentes.map(agente => {
    const sesiones = filas
      .filter(fila => fila.interno === agente.interno)
      .sort((a, b) => aMinutos(a.conexion) - aMinutos(b.conexion));

    const [inicioDescanso, finDescanso] = agente.descanso.split('-').map(aMinutos);
    const desconexiones = [];

    // Miramos el hueco entre cada sesión y la siguiente
    for (let i = 0; i < sesiones.length - 1; i++) {
      if (!sesiones[i].desconexion) continue;
      const corteDesde = aMinutos(sesiones[i].desconexion);
      const corteHasta = aMinutos(sesiones[i + 1].conexion);

      const minutosDeCorte = corteHasta - corteDesde;
      const minutosDeDescanso = superposicion(corteDesde, corteHasta, inicioDescanso, finDescanso);
      const minutosFueraDelDescanso = minutosDeCorte - minutosDeDescanso;

      if (minutosFueraDelDescanso > tolerancia) {
        desconexiones.push({ desde: sesiones[i].desconexion, hasta: sesiones[i + 1].conexion, minutos: minutosFueraDelDescanso });
      }
    }

    return {
      agente,
      sesiones: sesiones.length,
      desconexiones,
      sinCerrar: sesiones.some(sesion => !sesion.desconexion),
      primeraConexion: sesiones.length ? sesiones[0].conexion : null
    };
  });
}


/* =========================================================
   4. DATOS DEL MES
   La tendencia de los últimos 30 días se genera con números
   "pseudoaleatorios": parecen al azar, pero salen siempre
   iguales para el mismo día, así la demo no cambia en cada
   recarga.
   ========================================================= */

/* Devuelve un número entre 0 y 1 que siempre es el mismo para la misma semilla. */
function numeroFijo(semilla) {
  const x = Math.sin(semilla * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

function generarUltimos30Dias() {
  const dias = [];
  for (let haceDias = 29; haceDias >= 0; haceDias--) {
    const fecha = new Date();
    fecha.setDate(fecha.getDate() - haceDias);
    const semilla = Math.floor(fecha.getTime() / 86400000); // número del día

    const recibidas = Math.round(380 + numeroFijo(semilla) * 140);
    const atencion = 85 + numeroFijo(semilla + 1) * 11;
    dias.push({
      fecha,
      recibidas,
      atendidas: Math.round(recibidas * atencion / 100),
      atencion,
      tmoSeg: Math.round(140 + numeroFijo(semilla + 2) * 45)
    });
  }
  return dias;
}


/* =========================================================
   5. SEMÁFORO DE CANALES
   Verde, amarillo o rojo según los minutos del mensaje más
   viejo sin responder.
   ========================================================= */

function colorSemaforo(minutosMasViejo) {
  if (minutosMasViejo <= MISSION.semaforoMinutos.verde) return 'verde';
  if (minutosMasViejo <= MISSION.semaforoMinutos.amarillo) return 'amarillo';
  return 'rojo';
}

const COLORES_SEMAFORO = { verde: 'var(--ox-ok)', amarillo: 'var(--ox-warn)', rojo: 'var(--ox-danger)' };


/* =========================================================
   FORMATOS
   ========================================================= */

/* 165 -> "2:45" */
function segundosAMinutos(segundos) {
  const total = Math.round(segundos);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/* 91.4321 -> "91,4%" */
function porcentaje(numero) {
  return `${numero.toFixed(1).replace('.', ',')}%`;
}
