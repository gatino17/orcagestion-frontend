export const detalleListoParaEntrega = (orden, detalle) =>
  String(orden?.estado || '').toLowerCase() === 'cerrado' &&
  String(detalle?.resultado || '').trim().toLowerCase() === 'operativo' &&
  !detalle?.tiene_revision_posterior &&
  (!detalle?.estado_asignacion || detalle.estado_asignacion === 'en_bodega') &&
  !detalle?.disponible_bodega;

export const ordenListaParaEntrega = (orden) => {
  const pendientes = (orden?.detalles || []).filter((detalle) => !detalle.disponible_bodega);
  return pendientes.length > 0 && pendientes.every((detalle) => detalleListoParaEntrega(orden, detalle));
};

const obtenerUltimosDetallesRevision = (ordenes = []) => {
  const vistos = new Set();
  const ultimos = [];
  const ordenadas = [...ordenes].sort((a, b) => Number(b.id_revision_orden) - Number(a.id_revision_orden));
  for (const orden of ordenadas) {
    for (const detalle of [...(orden.detalles || [])].sort((a, b) => Number(b.id_revision_detalle) - Number(a.id_revision_detalle))) {
      const serie = String(detalle.numero_serie || '').trim().toLowerCase();
      const claves = [
        detalle.bodega_equipo_id ? `bodega:${detalle.bodega_equipo_id}` : '',
        detalle.retiro_equipo_id ? `retiro:${detalle.retiro_equipo_id}` : '',
        serie ? `serie:${serie}` : '',
      ].filter(Boolean);
      if (!claves.length) claves.push(`detalle:${orden.id_revision_orden}:${detalle.id_revision_detalle}`);
      const anterior = claves.some((clave) => vistos.has(clave));
      claves.forEach((clave) => vistos.add(clave));
      if (!anterior) {
        ultimos.push({ id: `${orden.id_revision_orden}-${detalle.id_revision_detalle}`, orden, detalle });
      }
    }
  }
  return ultimos;
};

export const obtenerDisponiblesRevision = (ordenes = []) =>
  obtenerUltimosDetallesRevision(ordenes).filter(({ orden, detalle }) => detalleListoParaEntrega(orden, detalle));

export const obtenerReservasPorTrabajoRevision = (ordenes = []) => {
  const trabajos = new Map();
  const vistos = new Set();
  for (const orden of [...ordenes].sort((a, b) => Number(b.id_revision_orden) - Number(a.id_revision_orden))) {
    for (const detalle of [...(orden.detalles || [])].sort((a, b) => Number(b.id_revision_detalle) - Number(a.id_revision_detalle))) {
      const reserva = detalle.reserva;
      if (!reserva?.id_reserva || !['armado', 'mantencion'].includes(reserva.tipo) || !reserva.destino_id ||
          (reserva.estado && reserva.estado !== 'reservado') || vistos.has(String(reserva.id_reserva))) continue;
      vistos.add(String(reserva.id_reserva));
      const clave = `${reserva.tipo}:${Number(reserva.destino_id)}`;
      if (!trabajos.has(clave)) trabajos.set(clave, []);
      trabajos.get(clave).push({ reserva, orden, detalle });
    }
  }
  return trabajos;
};

export const obtenerEntregasRevisionEnBodega = (ordenes = []) =>
  obtenerUltimosDetallesRevision(ordenes).filter(({ orden, detalle }) => {
    // A past delivery does not mean the equipment is still in warehouse custody.
    const asignacion = String(detalle.estado_asignacion || '').trim().toLowerCase();
    return !detalle.tiene_revision_posterior && String(orden.estado || '').toLowerCase() !== 'anulado' && detalle.disponible_bodega &&
      (!asignacion || asignacion === 'en_bodega');
  });
