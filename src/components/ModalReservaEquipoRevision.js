import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { cancelarReservaEquipoRevision, reservarEquipoRevision } from '../api';
import './ModalReservaEquipoRevision.css';

const normalizar = (valor) => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const departamentos = { energia: 'Energia', pc: 'PC', camaras: 'Camaras' };
const departamento = (valor) => departamentos[normalizar(valor)] || valor || 'Sin departamento';

export default function ModalReservaEquipoRevision({ equipo, reserva, trabajo, equipos = [], consulta = false, reservasTrabajo = [],
  armados = [], casos = [], loading = false, errorConsulta = '', onClose, onGuardado }) {
  const [tipo, setTipo] = useState('armado');
  const [destino, setDestino] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [seleccionEquipo, setSeleccionEquipo] = useState('');
  const [busquedaEquipo, setBusquedaEquipo] = useState('');
  const [completado, setCompletado] = useState(false);
  const ocupado = useRef(false);
  const modal = useRef(null);
  const cerrar = useRef(onClose);
  cerrar.current = onClose;
  useEffect(() => {
    const anterior = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    modal.current?.focus();
    const teclado = (event) => {
      if (event.key === 'Escape' && !ocupado.current) cerrar.current();
      if (event.key !== 'Tab') return;
      const elementos = Array.from(modal.current?.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)') || []);
      const primero = elementos[0], ultimo = elementos[elementos.length - 1];
      if (event.shiftKey && (document.activeElement === primero || document.activeElement === modal.current)) { event.preventDefault(); ultimo?.focus(); }
      else if (!event.shiftKey && (document.activeElement === ultimo || document.activeElement === modal.current)) { event.preventDefault(); primero?.focus(); }
    };
    document.addEventListener('keydown', teclado);
    return () => { document.removeEventListener('keydown', teclado); document.body.style.overflow = overflow; anterior?.focus(); };
  }, []);
  const opciones = useMemo(() => (tipo === 'armado' ? armados.map((a) => ({ id: a.id_armado, centro: a.centro, etiqueta: `Armado #${a.id_armado}`,
    detalle: (a.tecnicos || []).map((t) => t.nombre).join(', ') })) : casos.map((c) => ({ id: c.id_soporte, centro: c.centro,
    etiqueta: `Soporte #${c.id_soporte}`, detalle: c.problema }))), [tipo, armados, casos]);
  const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);
  const filtradas = opciones.filter((o) => palabras.every((p) => normalizar([o.etiqueta, o.centro?.nombre, o.centro?.cliente, o.detalle].join(' ')).includes(p)));
  const etiquetaTrabajo = trabajo ? `${trabajo.tipo === 'armado' ? 'Armado' : 'Soporte'} #${trabajo.id}` : '';
  const elegido = trabajo ? { id: trabajo.id, centro: trabajo.centro, etiqueta: etiquetaTrabajo } : opciones.find((o) => String(o.id) === destino);
  const equipoElegido = trabajo ? equipos.find((item) => String(item.id) === seleccionEquipo) : equipo;
  const palabrasEquipo = normalizar(busquedaEquipo).split(/\s+/).filter(Boolean);
  const equiposFiltrados = equipos.filter((item) => palabrasEquipo.every((p) => normalizar([item.nombre, item.serie, item.codigo, item.area].join(' ')).includes(p)));
  const titulo = consulta ? 'Reservas del trabajo' : reserva ? 'Cancelar reserva' : trabajo ? 'Reservar equipo' : 'Reservar para un trabajo';
  const guardar = async (event) => {
    event.preventDefault();
    if (ocupado.current || consulta || completado || (!reserva && (!elegido || !equipoElegido || loading || errorConsulta)) || (reserva && !motivo.trim())) return;
    ocupado.current = true; setGuardando(true); setError('');
    try {
      if (reserva) await cancelarReservaEquipoRevision(reserva.id_reserva, motivo.trim());
      else await reservarEquipoRevision(equipoElegido.ordenId, equipoElegido.detalleId, { tipo: trabajo?.tipo || tipo, destino_id: elegido.id });
    } catch (e) {
      setError(e?.response?.data?.error || 'No se pudo guardar. Reintenta para comprobar el estado del equipo.');
      ocupado.current = false; setGuardando(false); return;
    }
    // A successful mutation must not be submitted twice if the subsequent reload fails.
    setCompletado(true);
    try { await onGuardado(); } catch {
      setError('El cambio se guardo. Cierra esta ventana y actualiza la lista para comprobar su estado.');
      ocupado.current = false; setGuardando(false);
    }
  };
  return createPortal(<div className="revision-reserva-overlay">
    <section className="revision-reserva-modal" ref={modal} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="reserva-titulo">
      <header><div><small>DESTINO DEL EQUIPO</small><h5 id="reserva-titulo">{titulo}</h5></div>
        <button className="btn btn-sm btn-light" aria-label="Cerrar reserva" disabled={guardando} onClick={onClose}><i className="fas fa-times" aria-hidden="true" /></button></header>
      <form onSubmit={guardar}><div className="revision-reserva-cuerpo">
        {trabajo && <div className="revision-reserva-destino"><strong>{trabajo.centro?.nombre || 'Centro sin nombre'}</strong>
          <div className="revision-reserva-metadatos"><span>{etiquetaTrabajo}</span><span>{trabajo.centro?.cliente || 'Cliente sin registro'}</span></div></div>}
        {consulta ? <>
          <p className="revision-reserva-aviso">Equipos reservados para este registro en los departamentos visibles. La reserva no implica instalacion.</p>
          <ul className="revision-reservas-trabajo" aria-label="Equipos reservados para el trabajo">
            {reservasTrabajo.map(({ reserva: item, orden, detalle }) => <li key={item.id_reserva}>
              <strong>{detalle.equipo_nombre || 'Equipo'}</strong><span>Serie: {detalle.numero_serie || 'Sin serie'}</span>
              <div className="revision-reserva-metadatos"><span>{departamento(orden.area)}</span><span>Revision #{orden.id_revision_orden}</span></div>
              <span className={`revision-reserva-ubicacion ${detalle.disponible_bodega ? 'en-bodega' : ''}`}>{detalle.disponible_bodega ? 'Entregado a bodega' : 'En el departamento'}</span>
            </li>)}
          </ul>
          {!reservasTrabajo.length && <p className="text-muted small" role="status">Este trabajo no tiene reservas en los departamentos visibles.</p>}
        </> : <>
        {equipoElegido && <div className="revision-reserva-equipo"><i className="fas fa-box" aria-hidden="true" /><div><strong>{equipoElegido.nombre}</strong><small>Serie: {equipoElegido.serie || 'Sin serie'}</small></div></div>}
        <p className="revision-reserva-aviso">{reserva ? 'El equipo queda libre para otro trabajo. Su ubicacion fisica no cambia.' : 'La reserva no entrega ni instala el equipo. Seguira en el departamento hasta registrar su entrega a bodega.'}</p>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        {reserva ? <><div className="revision-reserva-destino"><strong>{reserva.centro}</strong><small>{reserva.etiqueta}</small></div>
          <label>Motivo de cancelacion<textarea className="form-control" maxLength={1000} rows={3} required value={motivo} disabled={guardando} onChange={(e) => setMotivo(e.target.value)} /></label></> : <>
          {trabajo ? <>
            <label>Buscar equipo libre<input className="form-control" value={busquedaEquipo} disabled={guardando || completado}
              placeholder="Equipo, serie, codigo o departamento" onChange={(e) => { setBusquedaEquipo(e.target.value); setSeleccionEquipo(''); }} /></label>
            <div className="revision-reserva-resultados" aria-live="polite" role="status">{loading ? 'Consultando equipos...' : errorConsulta ? 'Disponibilidad sin actualizar' : `${equiposFiltrados.length} ${equiposFiltrados.length === 1 ? 'equipo libre encontrado' : 'equipos libres encontrados'}`}</div>
            <div className="revision-reserva-equipos" role="radiogroup" aria-label="Equipo a reservar">
              {equiposFiltrados.map((item) => <label key={item.id} className={`revision-reserva-opcion ${seleccionEquipo === String(item.id) ? 'seleccionada' : ''}`}>
                <input type="radio" name="equipo-reserva" value={item.id} checked={seleccionEquipo === String(item.id)}
                  disabled={guardando || completado || loading || !!errorConsulta} onChange={() => setSeleccionEquipo(String(item.id))} />
                <span className="revision-reserva-disponible" aria-hidden="true"><i className="fas fa-check-circle" /></span>
                <span className="revision-reserva-opcion-info"><strong>{item.nombre}</strong><small>Serie: {item.serie || 'Sin serie'}</small></span>
                <span className="revision-reserva-departamento">{departamento(item.area)}</span>
              </label>)}
            </div>
            {!loading && !errorConsulta && !equiposFiltrados.length && <p className="text-muted small">No hay equipos libres con esta busqueda en los departamentos visibles.</p>}
          </> : <>
          <label>Tipo de trabajo<select className="form-control" value={tipo} disabled={guardando || completado} onChange={(e) => { setTipo(e.target.value); setDestino(''); setBusqueda(''); }}>
            <option value="armado">Armado</option><option value="mantencion">Mantencion en terreno</option></select></label>
          <label>Buscar trabajo<input className="form-control" value={busqueda} disabled={guardando} placeholder="Centro, cliente, numero o tecnico" onChange={(e) => { setBusqueda(e.target.value); setDestino(''); }} /></label>
          <label>Trabajo de destino<select className="form-control" required value={destino} disabled={guardando || loading || !!errorConsulta} onChange={(e) => setDestino(e.target.value)}>
            <option value="">{loading ? 'Consultando trabajos...' : 'Selecciona un trabajo'}</option>
            {filtradas.map((o) => <option key={o.id} value={o.id}>{o.centro?.nombre || 'Sin centro'} &middot; {o.centro?.cliente || 'Sin cliente'} &middot; {o.etiqueta}</option>)}
          </select></label>
          {errorConsulta && <div className="alert alert-warning" role="alert">No se pudieron actualizar los trabajos. Cierra esta ventana y reintenta desde las tarjetas.</div>}
          {!loading && !errorConsulta && !filtradas.length && <p className="text-muted small" role="status">No hay trabajos abiertos con esta busqueda.</p>}
          {elegido && <div className="revision-reserva-destino"><strong>{elegido.centro?.nombre}</strong><div className="revision-reserva-metadatos"><span>{elegido.etiqueta}</span><span>{elegido.centro?.cliente}</span></div>
            <small>{elegido.detalle || 'Sin informacion adicional'}</small></div>}
          </>}
          {trabajo && errorConsulta && <div className="alert alert-warning" role="alert">No se pudo confirmar la disponibilidad. Cierra esta ventana y reintenta la consulta.</div>}
        </>}
        </>}
      </div><footer><button type="button" className="btn btn-light" disabled={guardando} onClick={onClose}>{consulta ? 'Cerrar' : 'Volver'}</button>
        {!consulta && <button type="submit" className={`btn ${reserva ? 'btn-outline-danger' : 'btn-primary'}`} disabled={guardando || completado || (reserva ? !motivo.trim() : loading || !!errorConsulta || !elegido || !equipoElegido)}>
          {guardando ? 'Guardando...' : reserva ? 'Cancelar reserva' : 'Confirmar reserva'}</button>}</footer></form>
    </section>
  </div>, document.body);
}
