/* =========================================================
   MISSION CONTROL — Configuración y datos de ejemplo
   ---------------------------------------------------------
   Todo lo que se puede cambiar sin tocar la lógica: objetivos,
   agentes, canales, tareas del checklist y los registros con
   los que arranca la demo.

   Big Tower es una empresa ficticia de telecomunicaciones.
   Agentes, números y registros son de ejemplo.

   Igual que en Comet, las fechas de ejemplo se escriben como
   "hace cuánto" (haceDias, haceHoras) y se convierten en
   fechas reales al cargar, para que la demo parezca en vivo.
   ========================================================= */

const MISSION = {

  empresa: 'Big Tower',
  area: 'Supervisión del Contact Center',
  version: '2.0.0',

  /* Persona que usa la demo: aparece en el saludo y al pie del menú */
  supervisora: { nombre: 'Andrea Suárez', rol: 'Supervisora de turno' },

  /* ---------- Objetivos de llamadas ----------
     Se pueden cambiar desde la página Llamadas. */
  objetivos: {
    atencion: 90,      // % mínimo de llamadas atendidas
    noAtendidas: 10,   // % máximo de llamadas no atendidas
    tmoSegundos: 165   // tiempo medio de operación máximo (2:45)
  },

  /* Minutos desde los que un corte de conexión cuenta como desconexión */
  toleranciaDesconexion: 5,

  /* ---------- Agentes ----------
     El mismo equipo de Comet (mismos id), con los datos que
     necesita la central telefónica: interno y horario de descanso. */
  agentes: [
    { id: 'ag-01', nombre: 'Sofía Martínez',  interno: '3101', descanso: '13:00-13:30' },
    { id: 'ag-02', nombre: 'Lucas Benítez',   interno: '3102', descanso: '13:30-14:00' },
    { id: 'ag-03', nombre: 'Valentina Rojas', interno: '3103', descanso: '14:00-14:30' },
    { id: 'ag-04', nombre: 'Tomás Ferreira',  interno: '3104', descanso: '13:00-13:30' },
    { id: 'ag-05', nombre: 'Camila Ortiz',    interno: '3105', descanso: '14:30-15:00' },
    { id: 'ag-06', nombre: 'Bruno Castillo',  interno: '3106', descanso: '15:00-15:30' }
  ],

  /* ---------- Panel en vivo ----------
     Valores de arranque. La llamada en cola se "mueve" sola cada
     pocos segundos para simular una operación en vivo. */
  enVivo: {
    enCola: 4,
    agentesConectados: 5,
    enLlamada: 3,
    enDescanso: 1,
    esperaMasLargaSeg: 95,
    atencionHoy: 91.4,
    tmoHoySeg: 158,

    /* Últimos 10 valores de cada indicador, para los minigráficos.
       Las llamadas no están acá: se calculan con "porHora" (más abajo),
       así el total del día y el gráfico siempre coinciden. */
    tendencia: {
      atencion: [88.2, 89.0, 89.6, 90.1, 89.8, 90.4, 90.9, 91.2, 91.0, 91.4],
      tmoSeg:   [171, 169, 166, 167, 163, 161, 162, 160, 159, 158],
      enCola:   [2, 3, 2, 5, 6, 4, 3, 5, 4, 4]
    }
  },

  /* ---------- Contactos por hora (gráfico del Panel) ----------
     Un valor por hora, desde las 8:00 hasta las 20:00. El Panel muestra
     solo las horas que ya pasaron y con ellas calcula las llamadas de hoy. */
  porHora: {
    desde: 8,
    llamadas:    [18, 29, 38, 44, 41, 35, 30, 33, 39, 42, 36, 26, 15],
    whatsapp:    [6, 9, 14, 17, 19, 16, 13, 15, 18, 21, 17, 12, 8],
    abandonadas: [1, 2, 3, 4, 3, 2, 2, 2, 3, 4, 3, 2, 1]
  },

  /* ---------- Checklist del turno ---------- */
  checklist: [
    { id: 'chk-central',  texto: 'Revisar los reportes de la central del día anterior' },
    { id: 'chk-ocultos',  texto: 'Revisar los mensajes ocultos de las redes' },
    { id: 'chk-comet',    texto: 'Revisar los tickets de Comet en riesgo' },
    { id: 'chk-visitas',  texto: 'Confirmar las visitas técnicas de mañana' },
    { id: 'chk-canales',  texto: 'Cargar el monitoreo de canales del turno' },
    { id: 'chk-resumen',  texto: 'Enviar el resumen del turno a gerencia' }
  ],
  /* Días seguidos que la demo muestra como completos */
  rachaDeEjemplo: 4,

  /* ---------- Canales digitales ---------- */
  canales: ['Instagram', 'Facebook', 'X', 'WhatsApp Ventas', 'WhatsApp Soporte'],
  turnos: ['Mañana', 'Tarde', 'Noche'],

  /* Semáforo: hasta cuántos minutos de demora es verde o amarillo */
  semaforoMinutos: { verde: 30, amarillo: 60 },

  /* Monitoreos de ejemplo: una carga por turno.
     valores: { canal: [mensajes sin responder, minutos del más viejo] } */
  monitoreosEjemplo: [
    { haceHoras: 1, turno: 'Tarde', valores: { 'Instagram': [3, 18], 'Facebook': [1, 9], 'X': [6, 74], 'WhatsApp Ventas': [2, 12], 'WhatsApp Soporte': [8, 41] } },
    { haceHoras: 6, turno: 'Mañana', valores: { 'Instagram': [1, 6], 'Facebook': [0, 0], 'X': [2, 25], 'WhatsApp Ventas': [4, 22], 'WhatsApp Soporte': [5, 33] } },
    { haceHoras: 25, turno: 'Tarde', valores: { 'Instagram': [2, 15], 'Facebook': [1, 11], 'X': [1, 8], 'WhatsApp Ventas': [3, 19], 'WhatsApp Soporte': [3, 28] } },
    { haceHoras: 30, turno: 'Mañana', valores: { 'Instagram': [0, 0], 'Facebook': [2, 35], 'X': [3, 52], 'WhatsApp Ventas': [1, 7], 'WhatsApp Soporte': [6, 65] } },
    { haceHoras: 49, turno: 'Tarde', valores: { 'Instagram': [4, 21], 'Facebook': [0, 0], 'X': [2, 14], 'WhatsApp Ventas': [2, 10], 'WhatsApp Soporte': [4, 26] } }
  ],

  /* ---------- Asistencia ---------- */
  tiposAsistencia: ['Falta', 'Llegada tarde', 'Se retira antes', 'Home office', 'Licencia', 'No marcó'],

  asistenciaEjemplo: [
    { haceDias: 0, agente: 'ag-03', tipo: 'Llegada tarde', comentario: 'Llegó 09:20 por paro de transporte.' },
    { haceDias: 0, agente: 'ag-06', tipo: 'Home office', comentario: 'Excepción aprobada por coordinación.' },
    { haceDias: 1, agente: 'ag-02', tipo: 'No marcó', comentario: 'Marcó la salida pero no la entrada.' },
    { haceDias: 2, agente: 'ag-05', tipo: 'Falta', comentario: 'Certificado médico.' },
    { haceDias: 3, agente: 'ag-03', tipo: 'Llegada tarde', comentario: 'Llegó 09:12.' },
    { haceDias: 4, agente: 'ag-01', tipo: 'Se retira antes', comentario: 'Trámite personal, recupera el jueves.' },
    { haceDias: 6, agente: 'ag-04', tipo: 'Licencia', comentario: 'Licencia por estudio.' },
    { haceDias: 8, agente: 'ag-06', tipo: 'Llegada tarde', comentario: 'Llegó 09:30.' },
    { haceDias: 10, agente: 'ag-02', tipo: 'Home office', comentario: 'Premio del mes.' }
  ],

  /* ---------- Ranking del mes (pestaña Mes de Llamadas) ---------- */
  rankingMes: [
    { agente: 'ag-01', atendidas: 1840, atencion: 95.1, tmoSeg: 152 },
    { agente: 'ag-04', atendidas: 1712, atencion: 93.4, tmoSeg: 161 },
    { agente: 'ag-02', atendidas: 1655, atencion: 91.8, tmoSeg: 149 },
    { agente: 'ag-06', atendidas: 1590, atencion: 90.2, tmoSeg: 171 },
    { agente: 'ag-05', atendidas: 1433, atencion: 88.7, tmoSeg: 158 },
    { agente: 'ag-03', atendidas: 1398, atencion: 86.9, tmoSeg: 183 }
  ],

  /* ---------- Archivos de ejemplo de la central telefónica ---------- */
  archivosEjemplo: {
    llamadas: 'assets/ejemplos/llamadas-ejemplo.csv',
    conexiones: 'assets/ejemplos/conexiones-ejemplo.csv'
  }
};
