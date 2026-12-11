import { useRef, useState } from 'react';
import { entregarDisponiblesRevisionABodega } from '../api';
import ModalReservaEquipoRevision from './ModalReservaEquipoRevision';
import ReservaEquipoEtiqueta from './ReservaEquipoEtiqueta';

const fechaVisible = (fecha) => fecha ? new Date(fecha).toLocaleDateString('es-CL') : '-';

export default function RevisionEquiposDisponibles({ filas, loading, error, onActualizar, onError, onAbrirOrden, onEntregaEnCurso,
  armados = [], casos = [], loadingTrabajos = false, errorTrabajos = '', onReservaGuardada }) {
  const [paginacion, setPaginacion] = useState({ filas, pagina: 1 });
  const [entregando, setEntregando] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [filaReserva, setFilaReserva] = useState(null);
  const abrirReserva = (fila) => { setFilaReserva(fila); onEntregaEnCurso(true); };
  const cerrarReserva = () => { setFilaReserva(null); onEntregaEnCurso(false); };
  const ocupado = useRef(false);
  const paginas = Math.max(1, Math.ceil(filas.length / 15));
  const pagina = paginacion.filas === filas ? Math.min(paginacion.pagina, paginas) : 1;
  const cambiarPagina = (numero) => setPaginacion({ filas, pagina: numero });
  const entregar = async ({ id, orden, detalle }) => {
    if (ocupado.current || loading || error) return;
    if (!window.confirm(`Entregar a bodega ${detalle.equipo_nombre}, serie ${detalle.numero_serie || '-'}? Confirma que se realiza la entrega fisica.`)) return;
    ocupado.current = true;
    setEntregando(id);
    onEntregaEnCurso(true);
    setMensaje('');
    try {
      await entregarDisponiblesRevisionABodega(orden.id_revision_orden, {
        detalle_ids: [detalle.id_revision_detalle], observacion: 'Entrega individual desde Disponibles del departamento',
      });
      setMensaje(`Equipo ${detalle.numero_serie || detalle.equipo_nombre} entregado a bodega.`);
      await onActualizar();
    } catch (e) {
      onError(e?.response?.data?.error || 'No se pudo entregar el equipo. Reintenta para comprobar su estado.');
    } finally {
      ocupado.current = false;
      setEntregando('');
      onEntregaEnCurso(false);
    }
  };
  return <section className="card shadow-sm border-0 revision-disponibles-tabla" aria-label="Equipos disponibles">
    <div className="card-header revision-disponibles-header d-flex align-items-center flex-wrap" style={{ gap: 8 }}>
      <strong>Equipos disponibles</strong><span aria-hidden="true">&middot;</span>
      <span className="revision-disponibles-total" aria-label="Total de equipos disponibles" aria-live="polite">{loading ? 'Actualizando...' : filas.length}</span>
      <small className="text-muted">Libres: {filas.filter((fila) => !fila.detalle.reserva).length}</small>
      {!!filas.filter((fila) => fila.detalle.reserva).length && <span className="badge badge-primary ml-auto">Reservados: {filas.filter((fila) => fila.detalle.reserva).length}</span>}
    </div>
    {mensaje && <div className="alert alert-success mx-3" role="status">{mensaje}</div>}
    <div className="table-responsive">
      <table className="table mb-0 revision-table"><thead><tr>
        <th>Equipo / serie</th><th>Centro / cliente</th><th>Estado</th><th>Responsable</th><th>Finalizado</th><th>Acciones</th>
      </tr></thead><tbody>
        {filas.slice((pagina - 1) * 15, pagina * 15).map((fila) => <tr key={fila.id}>
          <td><strong>{fila.detalle.equipo_nombre}</strong><div>{fila.detalle.numero_serie || '-'}</div>
            <div className="text-muted small">{fila.orden.area} / Codigo: {fila.detalle.codigo || '-'}</div></td>
          <td>{fila.orden.centro?.nombre || 'Equipo de bodega'}<div className="text-muted small">{fila.orden.cliente?.nombre || ''}</div></td>
          <td>{fila.detalle.reserva ? <ReservaEquipoEtiqueta reserva={fila.detalle.reserva} /> : <span className="badge badge-success">Listo para entregar</span>}</td>
          <td>{fila.orden.asignado_nombre || '-'}</td>
          <td>{fechaVisible(fila.orden.fecha_cierre || fila.detalle.updated_at)}</td>
          <td><div className="revision-disponibles-acciones">
            <button className="btn btn-sm btn-outline-primary" disabled={!!entregando} onClick={() => onAbrirOrden(fila.orden.id_revision_orden, 'ver')}>Ver revision #{fila.orden.id_revision_orden}</button>
            <button className="btn btn-sm btn-warning" aria-label={`Editar revision #${fila.orden.id_revision_orden}`}
              disabled={loading || !!entregando || !!error} onClick={() => onAbrirOrden(fila.orden.id_revision_orden, 'editar')}>
              <i className="fas fa-edit mr-1" aria-hidden="true" />{fila.detalle.reserva ? 'Editar IP' : 'Editar'}
            </button>
            <button className={`btn btn-sm ${fila.detalle.reserva ? 'btn-outline-secondary' : 'btn-outline-primary'}`}
              disabled={loading || !!entregando || !!error} onClick={() => abrirReserva(fila)}>
              <i className={`fas ${fila.detalle.reserva ? 'fa-bookmark' : 'fa-link'} mr-1`} aria-hidden="true" />{fila.detalle.reserva ? 'Cancelar reserva' : 'Reservar para trabajo'}
            </button>
            <button className="btn btn-sm btn-success" disabled={loading || !!entregando || !!error} onClick={() => entregar(fila)}>
              <i className={`fas ${entregando === fila.id ? 'fa-spinner fa-spin' : 'fa-warehouse'} mr-1`} aria-hidden="true" />Entregar a bodega
            </button>
          </div></td>
        </tr>)}
        {!filas.length && <tr><td colSpan={6} className="text-center text-muted py-4">{loading ? 'Cargando equipos...' : 'No hay equipos listos para entregar con estos filtros.'}</td></tr>}
      </tbody></table>
    </div>
    {paginas > 1 && <div className="d-flex justify-content-between align-items-center p-3">
      <button className="btn btn-sm btn-outline-secondary" disabled={pagina <= 1} onClick={() => cambiarPagina(pagina - 1)}>Anterior</button>
      <span>Pagina {pagina} de {paginas}</span>
      <button className="btn btn-sm btn-outline-secondary" disabled={pagina >= paginas} onClick={() => cambiarPagina(pagina + 1)}>Siguiente</button>
    </div>}
    {filaReserva && <ModalReservaEquipoRevision equipo={{ nombre: filaReserva.detalle.equipo_nombre, serie: filaReserva.detalle.numero_serie,
      ordenId: filaReserva.orden.id_revision_orden, detalleId: filaReserva.detalle.id_revision_detalle }}
      reserva={filaReserva.detalle.reserva} armados={armados} casos={casos} loading={loadingTrabajos} errorConsulta={errorTrabajos}
      onClose={cerrarReserva} onGuardado={async () => {
        cerrarReserva();
        (onReservaGuardada || setMensaje)(filaReserva.detalle.reserva ? 'Reserva cancelada. La ubicacion del equipo no cambia.' : 'Equipo reservado para el trabajo seleccionado. Aun no se entrega a bodega.');
        try { await onActualizar(); } catch { onError('La reserva se guardo. Actualiza la lista para ver el estado.'); }
      }} />}
  </section>;
}
