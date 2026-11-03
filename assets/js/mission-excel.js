/* =========================================================
   MISSION CONTROL — Generador de Excel (.xlsx) sin librerías
   ---------------------------------------------------------
   Un archivo .xlsx es, por dentro, un .zip con varios archivos
   XML. Este archivo arma esos XML a mano y los empaqueta en un
   zip "sin compresión" (el formato más simple que existe).

   Uso:
     descargarExcel('reporte.xlsx', [
       { nombre: 'Hoja 1', filas: [['Agente', 'Faltas'], ['Ana', 2]] }
     ]);

   Los textos se guardan como texto y los números como número,
   así Excel puede sumarlos.
   ========================================================= */

const Excel = (() => {

  /* ---------- 1. Los XML que forman el .xlsx ---------- */

  function escaparXml(texto) {
    return String(texto)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  /* 0 -> "A", 1 -> "B", 26 -> "AA" */
  function letraDeColumna(indice) {
    let letra = '';
    let n = indice + 1;
    while (n > 0) {
      const resto = (n - 1) % 26;
      letra = String.fromCharCode(65 + resto) + letra;
      n = Math.floor((n - 1) / 26);
    }
    return letra;
  }

  function xmlDeHoja(filas) {
    const filasXml = filas.map((fila, numeroFila) => {
      const celdas = fila.map((valor, numeroColumna) => {
        const referencia = `${letraDeColumna(numeroColumna)}${numeroFila + 1}`;
        if (typeof valor === 'number' && isFinite(valor)) {
          return `<c r="${referencia}"><v>${valor}</v></c>`;
        }
        return `<c r="${referencia}" t="inlineStr"><is><t xml:space="preserve">${escaparXml(valor ?? '')}</t></is></c>`;
      }).join('');
      return `<row r="${numeroFila + 1}">${celdas}</row>`;
    }).join('');

    return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${filasXml}</sheetData></worksheet>`;
  }

  function archivosDelLibro(hojas) {
    const archivos = [];
    const tipos = hojas.map((_, i) =>
      `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('');

    archivos.push({ nombre: '[Content_Types].xml', contenido: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${tipos}</Types>` });

    archivos.push({ nombre: '_rels/.rels', contenido: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>` });

    // Excel no acepta nombres de hoja de más de 31 letras ni con : \ / ? * [ ]
    const hojasXml = hojas.map((hoja, i) =>
      `<sheet name="${escaparXml(hoja.nombre.replace(/[:\\/?*[\]]/g, '').slice(0, 31))}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('');
    archivos.push({ nombre: 'xl/workbook.xml', contenido: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>${hojasXml}</sheets></workbook>` });

    const relaciones = hojas.map((_, i) =>
      `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('');
    archivos.push({ nombre: 'xl/_rels/workbook.xml.rels', contenido: `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${relaciones}</Relationships>` });

    hojas.forEach((hoja, i) => archivos.push({ nombre: `xl/worksheets/sheet${i + 1}.xml`, contenido: xmlDeHoja(hoja.filas) }));
    return archivos;
  }


  /* ---------- 2. El zip ----------
     Cada archivo dentro del zip lleva un "encabezado" con su
     nombre, tamaño y un código de control (CRC32). Al final va
     un índice con la posición de cada archivo. */

  // Tabla para calcular el CRC32 (el código de control que pide el formato zip)
  const TABLA_CRC = Array.from({ length: 256 }, (_, n) => {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
    return c >>> 0;
  });

  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (const byte of bytes) crc = TABLA_CRC[(crc ^ byte) & 0xFF] ^ (crc >>> 8);
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  /* Escribe números en el orden de bytes que usa el zip (little-endian). */
  function numero16(n) { return [n & 0xFF, (n >>> 8) & 0xFF]; }
  function numero32(n) { return [n & 0xFF, (n >>> 8) & 0xFF, (n >>> 16) & 0xFF, (n >>> 24) & 0xFF]; }

  function armarZip(archivos) {
    const codificador = new TextEncoder();
    const partes = [];   // los archivos, uno detrás del otro
    const indice = [];   // el índice que va al final
    let posicion = 0;

    archivos.forEach(archivo => {
      const nombre = codificador.encode(archivo.nombre);
      const datos = codificador.encode(archivo.contenido);
      const crc = crc32(datos);

      const encabezado = [
        ...numero32(0x04034b50), ...numero16(20), ...numero16(0), ...numero16(0), // firma, versión, opciones, sin compresión
        ...numero16(0), ...numero16(0x21),                                        // hora y fecha (no importan)
        ...numero32(crc), ...numero32(datos.length), ...numero32(datos.length),
        ...numero16(nombre.length), ...numero16(0)
      ];
      partes.push(new Uint8Array(encabezado), nombre, datos);

      indice.push(new Uint8Array([
        ...numero32(0x02014b50), ...numero16(20), ...numero16(20), ...numero16(0), ...numero16(0),
        ...numero16(0), ...numero16(0x21),
        ...numero32(crc), ...numero32(datos.length), ...numero32(datos.length),
        ...numero16(nombre.length), ...numero16(0), ...numero16(0), ...numero16(0), ...numero16(0),
        ...numero32(0), ...numero32(posicion)
      ]), nombre);

      posicion += encabezado.length + nombre.length + datos.length;
    });

    const tamanioIndice = indice.reduce((total, parte) => total + parte.length, 0);
    const final = new Uint8Array([
      ...numero32(0x06054b50), ...numero16(0), ...numero16(0),
      ...numero16(archivos.length), ...numero16(archivos.length),
      ...numero32(tamanioIndice), ...numero32(posicion), ...numero16(0)
    ]);

    return new Blob([...partes, ...indice, final], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  }


  /* ---------- 3. Descargar ---------- */

  function descargarExcel(nombreArchivo, hojas) {
    const archivo = armarZip(archivosDelLibro(hojas));
    const link = document.createElement('a');
    link.href = URL.createObjectURL(archivo);
    link.download = nombreArchivo;
    link.click();
    // Se libera la memoria un rato después, cuando la descarga ya empezó
    setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  }

  return { descargarExcel };
})();
