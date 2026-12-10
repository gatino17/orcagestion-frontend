export default function AtajosReservaTrabajoRevision({ trabajo, onReservar, onVerReservas, reservasPorTrabajo,
  equiposLibres = 0, ocupado = false, errorEquipos = '' }) {
  if (!onReservar && !onVerReservas) return null;
  const cantidad = reservasPorTrabajo?.get(`${trabajo.tipo}:${Number(trabajo.id)}`)?.length || 0;
  return <div className="revision-trabajo-atajos">
    <div>{onReservar && <button type="button" className="btn btn-sm btn-outline-primary" disabled={ocupado || !!errorEquipos || !equiposLibres}
      onClick={() => onReservar(trabajo)}><i className="fas fa-link mr-1" aria-hidden="true" />Reservar equipo</button>}
      {!!cantidad && onVerReservas && <button type="button" className="btn btn-sm btn-outline-secondary" disabled={ocupado}
        onClick={() => onVerReservas(trabajo)}><i className="fas fa-bookmark mr-1" aria-hidden="true" />Ver reservas &middot; {cantidad}</button>}
    </div>
    {onReservar && !ocupado && (errorEquipos ? <small className="text-danger">No se pudo confirmar la disponibilidad. Reintenta la consulta de equipos.</small> : !equiposLibres && <small>Sin equipos disponibles para reservar.</small>)}
  </div>;
}
