export const mesDeFecha = (valor, esCreacion = false) => {
  if (!valor) return null;
  const texto = String(valor).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})(?:T|$)/.exec(texto);
  if (iso && (!esCreacion || texto.length === 10)) {
    const [, anio, mes, dia] = iso.map(Number);
    const fecha = new Date(Date.UTC(anio, mes - 1, dia));
    if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) return null;
    return anio * 12 + mes - 1;
  }
  // created_at es un instante UTC; las fechas operativas son dias de calendario.
  const instante = esCreacion && /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/.test(texto)
    ? texto.replace(' ', 'T') + 'Z' : valor;
  const fecha = new Date(instante);
  if (Number.isNaN(fecha.getTime())) return null;
  if (!esCreacion) return fecha.getUTCFullYear() * 12 + fecha.getUTCMonth();
  const partes = new Intl.DateTimeFormat('en', { timeZone: 'America/Santiago', year: 'numeric', month: 'numeric' }).formatToParts(fecha);
  return Number(partes.find(parte => parte.type === 'year').value) * 12 + Number(partes.find(parte => parte.type === 'month').value) - 1;
};

export const centroExistiaEnMes = (centro, anio, mes) => {
  const year = Number(anio), month = Number(mes);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 0 || month > 11) return false;
  const inicioOperativo = mesDeFecha(centro?.fecha_activacion)
    ?? mesDeFecha(centro?.fecha_instalacion)
    ?? mesDeFecha(centro?.created_at, true);
  // Un soporte anterior demuestra que ya operaba antes de su ultima instalacion.
  const primerSoporte = mesDeFecha(centro?.fecha_primer_soporte);
  const fechas = [inicioOperativo, primerSoporte].filter(valor => valor !== null);
  const inicio = fechas.length ? Math.min(...fechas) : null;
  // Sin fechas historicas fiables no excluimos los centros antiguos por defecto.
  return inicio === null || inicio <= year * 12 + month;
};
