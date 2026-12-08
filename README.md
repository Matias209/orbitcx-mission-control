# Mission Control: panel de supervisión del contact center

> Parte de **OrbitCX**, una suite de herramientas para Customer Experience.
> Mission Control es el planeta de la *operación*: la pantalla del supervisor para ver cómo va el día y actuar antes de que algo se complique.

**[Ver la demo en vivo](https://matias209.github.io/orbitcx-mission-control/)**

![Captura de el panel de Mission Control](docs/captura.webp)

---

## El problema

El supervisor de un contact center arma su panorama del día con datos sueltos: los reportes de la central telefónica, el control manual de redes y WhatsApp, una planilla de asistencia y los tickets en otro sistema. Juntar todo lleva tiempo, y los problemas se ven cuando ya pasaron.

## La solución

| Página | Qué hace |
|---|---|
| **Panel** | Indicadores del día con su tendencia, contactos por hora, tickets de Comet por vencer, checklist del turno con su racha, demora de los canales digitales y estado del equipo |
| **Llamadas** | Importa los CSV de la central y calcula % de atención y TMO **ponderados** por cola y por agente, desconexiones fuera del descanso y sesiones sin cerrar. La pestaña **Mes** muestra la tendencia de 30 días y el ranking |
| **Canales digitales** | Carga del monitoreo por turno (mensajes sin responder y el más viejo), con semáforo y métricas por canal |
| **Equipo** | Registro de asistencia y contador por agente, por semana o por mes |
| **Reportes** | Resumen semanal para RRHH y para gerencia: **copiar para mail** o **descargar en Excel** |

### Detalles técnicos que vale la pena mirar

- **Excel sin librerías** (`mission-excel.js`): un `.xlsx` es un `.zip` con archivos XML adentro. El código arma esos XML, calcula el CRC32 y empaqueta el zip a mano.
- **Promedios ponderados** (`mission-calculos.js`): el % de atención es el total de atendidas sobre el total de recibidas, no el promedio de los porcentajes. Así un agente con 5 llamadas no pesa lo mismo que uno con 60.
- **Desconexiones** (`analizarConexiones`): se mide el hueco entre dos sesiones y se le resta la parte que cae dentro del descanso del agente. Solo cuenta si lo que queda supera la tolerancia.
- **Validación del CSV:** si al archivo le faltan columnas, se avisa cuáles faltan en lugar de mostrar números equivocados.

> Basado en el panel que usa la supervisión de un contact center real. Esta versión usa una empresa ficticia, **Big Tower** (telecomunicaciones), y todos los datos son de ejemplo.

## Integración con la suite

El Panel muestra los **tickets reales de Comet**: carga `comet-data.js` y `comet-tickets.js` desde la carpeta de Comet y usa las mismas reglas de SLA. Si cambiás un ticket en Comet, el cambio se ve en Mission Control.

### Cómo sería en producción

En esta demo la integración funciona porque los módulos están en el mismo dominio y comparten el almacenamiento del navegador (`localStorage`). Sirve para mostrar la idea, pero **no es una integración real**:

- Cada navegador ve sus propios datos: el supervisor no vería los tickets que cargó un agente en otra computadora.
- No hay usuarios, permisos ni historial de cambios del lado del servidor.
- Los reportes de la central se suben a mano en vez de llegar solos.

Una versión real necesitaría:

- **Una API y una base de datos compartidas** por los cuatro módulos (por ejemplo, tickets, agentes y asistencia en PostgreSQL, detrás de una API REST).
- **Autenticación y roles** (agente, supervisor, RRHH).
- **Ingesta automática** de los reportes de la central y de las redes, por API o webhooks, en lugar de CSV manuales.
- **Actualización en tiempo real** del Panel (WebSockets o *polling*) en lugar de la simulación.

## Tecnologías

- **HTML, CSS y JavaScript**, sin frameworks ni dependencias
- **FileReader / fetch** para leer los CSV
- **localStorage** para los registros de la demo (con un botón para restaurar los ejemplos)
- **GitHub Pages** para publicarlo
- **[OrbitCX UI](https://github.com/matias209/orbitcx-ui)**, el sistema de diseño compartido de la suite (versión `v2`)

## Cómo está organizado el código

```
orbitcx-mission-control/
├── index.html, llamadas.html, ...   una página por sección (casi vacías)
└── assets/
    ├── js/
    │   ├── mission-data.js          configuración (objetivos, agentes, canales) y datos de ejemplo
    │   ├── mission-calculos.js      las cuentas: CSV, indicadores, desconexiones, semáforo
    │   ├── mission-excel.js         genera archivos .xlsx sin librerías
    │   └── mission.js               las pantallas: arma cada página y conecta los clics
    ├── ejemplos/                    CSV de ejemplo de la central telefónica
    ├── css/mission.css              estilos propios (prefijo mc-)
    └── img/favicon.svg
```

## Cómo correrlo en tu computadora

Mission Control usa las carpetas hermanas `orbitcx-ui` (estética) y `orbitcx-comet` (tickets):

```bash
git clone https://github.com/matias209/orbitcx-ui.git
git clone https://github.com/matias209/orbitcx-comet.git
git clone https://github.com/matias209/orbitcx-mission-control.git
python -m http.server 8000
```

Y se abre `http://localhost:8000/orbitcx-mission-control/`.

## La suite OrbitCX

| Módulo | Qué hace | Links |
|---|---|---|
| **Nebula** | Base de conocimiento | [Demo](https://matias209.github.io/orbitcx-nebula/) · [Código](https://github.com/matias209/orbitcx-nebula) |
| **Comet** | Helpdesk de tickets con prioridad y SLA | [Demo](https://matias209.github.io/orbitcx-comet/) · [Código](https://github.com/matias209/orbitcx-comet) |
| **Mission Control** | Panel de supervisión del contact center (este repo) | [Demo](https://matias209.github.io/orbitcx-mission-control/) · [Código](https://github.com/matias209/orbitcx-mission-control) |
| **Constellation** | Puntaje y evaluación de agentes | [Demo](https://matias209.github.io/orbitcx-constellation/) · [Código](https://github.com/matias209/orbitcx-constellation) |

La portada de la suite, con cómo se conectan los módulos, está en **[matias209.github.io/orbitcx-ui](https://matias209.github.io/orbitcx-ui/)**.

---

Hecho por **Matías Samuel Díaz**. [Portfolio](https://matias209.github.io/portfolio/) | [LinkedIn](https://linkedin.com/in/matias-díaz-sánchez)
