import { resolverDocumentoCentro } from './documentosCentro';

const fechaCese = valor => {
  if (!valor) return null;
  const texto = String(valor);
  const fecha = new Date(texto);
  if (Number.isNaN(fecha.getTime())) return null;
  return /^\d{4}-\d{2}-\d{2}(?:T|$)/.test(texto) ? texto.slice(0, 10) : fecha.toISOString().slice(0, 10);
};

// Une registros automaticos y manuales del mismo dia solo para la presentacion.
export const agruparCesesCentro = (registros = []) => {
  const grupos = new Map();
  registros.forEach((registro, indice) => {
    const fecha = fechaCese(registro.fecha_cese);
    const clave = fecha || `sin-fecha-${registro.id_cese ?? indice}-${indice}`;
    if (!grupos.has(clave)) grupos.set(clave, { historial_key: clave, fecha_cese: fecha, registros: [], documentos: [] });
    const grupo = grupos.get(clave);
    grupo.registros.push(registro.id_cese);
    const url = typeof registro.documento === 'string' ? resolverDocumentoCentro(registro.documento.trim()) : null;
    if (url && !grupo.documentos.some(documento => documento.url === url)) {
      grupo.documentos.push({ id_cese: registro.id_cese, url });
    }
  });
  return [...grupos.values()].sort((a, b) => (b.fecha_cese || '').localeCompare(a.fecha_cese || ''));
};
