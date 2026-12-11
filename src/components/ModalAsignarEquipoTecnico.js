import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { asignarInventarioBodegaATecnico, obtenerInventarioBodegaEquipos, obtenerUsuarios } from '../api';
import './ModalAsignarEquipoTecnico.css';

const normalizar = (value) => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const AREAS = { energia: 'Energia', camaras: 'Camaras', pc: 'PC' };
const ESTADOS = [
  { id: 'todos', nombre: 'Todos', icono: 'fa-layer-group' },
  { id: 'listo', nombre: 'Listos', icono: 'fa-check-circle' },
  { id: 'en_revision', nombre: 'En revision', icono: 'fa-tools' },
  { id: 'por_entregar', nombre: 'Por entregar', icono: 'fa-box' },
  { id: 'reservado', nombre: 'Reservados', icono: 'fa-bookmark' },
];
const ICONOS = { listo: 'fa-check-circle', en_revision: 'fa-tools', por_entregar: 'fa-box', reservado: 'fa-bookmark', no_disponible: 'fa-ban' };
const ORDEN = { listo: 0, reservado: 1, en_revision: 2, por_entregar: 3, no_disponible: 4 };
const TAMANO_PAGINA = 8;

export default function ModalAsignarEquipoTecnico({ onClose, onAsignado }) {
  const [equipos, setEquipos] = useState([]);
  const [tecnicos, setTecnicos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState('');
  const [errorAsignacion, setErrorAsignacion] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [pagina, setPagina] = useState(1);
  const [equipoId, setEquipoId] = useState('');
  const [tecnicoId, setTecnicoId] = useState('');
  const [observacion, setObservacion] = useState('');
  const vigente = useRef(false);
  const ocupado = useRef(false);
  const enviando = useRef(false);
  const modalRef = useRef(null);
  const buscadorRef = useRef(null);

  const cargar = useCallback(async () => {
    if (ocupado.current || enviando.current) return;
    ocupado.current = true;
    setCargando(true);
    try {
      const [inventario, usuarios] = await Promise.all([
        obtenerInventarioBodegaEquipos({ para_asignacion: '1' }), obtenerUsuarios(),
      ]);
      if (!vigente.current) return;
      if (!Array.isArray(inventario) || inventario.some((item) => !item.disponibilidad_asignacion) || !Array.isArray(usuarios)) {
        throw new Error('Actualiza el backend para consultar la disponibilidad de los equipos.');
      }
      setEquipos(inventario);
      setTecnicos(usuarios.filter((user) => ['tecnico', 'supervisor'].includes(normalizar(user.rol || user.role)))
        .sort((a, b) => (a.name || a.nombre || '').localeCompare(b.name || b.nombre || '', 'es')));
      setErrorCarga('');
    } catch (error) {
      if (vigente.current) setErrorCarga(error.response?.data?.error || error.message || 'No se pudo consultar la disponibilidad.');
    } finally {
      ocupado.current = false;
      if (vigente.current) setCargando(false);
    }
  }, []);

  useEffect(() => {
    vigente.current = true;
    const anterior = document.activeElement;
    const overflowAnterior = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    buscadorRef.current?.focus();
    cargar();
    const actualizar = () => { if (document.visibilityState !== 'hidden') cargar(); };
    const intervalo = window.setInterval(actualizar, 30000);
    window.addEventListener('focus', actualizar);
    document.addEventListener('visibilitychange', actualizar);
    return () => {
      vigente.current = false;
      window.clearInterval(intervalo);
      window.removeEventListener('focus', actualizar);
      document.removeEventListener('visibilitychange', actualizar);
      document.body.style.overflow = overflowAnterior;
      anterior?.focus();
    };
  }, [cargar]);

  const seleccionado = equipos.find((item) => String(item.id_bodega_equipo) === equipoId);
  const tecnico = tecnicos.find((item) => String(item.id) === tecnicoId);
  const tecnicosDestino = seleccionado?.reserva ? tecnicos.filter((user) => (seleccionado.reserva.tecnicos || []).some((t) => Number(t.id) === Number(user.id))) : tecnicos;
  const puedeAsignar = seleccionado?.disponibilidad_asignacion?.asignable === true && !!tecnico && tecnicosDestino.includes(tecnico) && !cargando && !errorCarga && !guardando;
  const conteos = useMemo(() => equipos.reduce((total, item) => {
    const estado = item.disponibilidad_asignacion.estado;
    total[estado] = (total[estado] || 0) + 1;
    return total;
  }, { todos: equipos.length }), [equipos]);
  const filtrados = useMemo(() => {
    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);
    return equipos.filter((item) => {
      const disponibilidad = item.disponibilidad_asignacion;
      const texto = normalizar(`${item.equipo_nombre} ${item.numero_serie} ${item.codigo} ${item.modelo || ''} ${disponibilidad.etiqueta} ${disponibilidad.motivo || ''} ${AREAS[disponibilidad.area] || ''}`);
      return (filtro === 'todos' || disponibilidad.estado === filtro) && palabras.every((palabra) => texto.includes(palabra));
    }).sort((a, b) => (ORDEN[a.disponibilidad_asignacion.estado] ?? 4) - (ORDEN[b.disponibilidad_asignacion.estado] ?? 4) ||
      String(a.equipo_nombre).localeCompare(String(b.equipo_nombre), 'es', { numeric: true }) ||
      String(a.numero_serie).localeCompare(String(b.numero_serie), 'es', { numeric: true }));
  }, [equipos, busqueda, filtro]);
  const paginas = Math.max(1, Math.ceil(filtrados.length / TAMANO_PAGINA));
  const paginaActual = Math.min(pagina, paginas);
  const inicio = (paginaActual - 1) * TAMANO_PAGINA;

  const confirmar = async (event) => {
    event.preventDefault();
    if (!puedeAsignar || enviando.current || ocupado.current) return;
    enviando.current = true;
    setGuardando(true);
    setErrorAsignacion('');
    try {
      await asignarInventarioBodegaATecnico(seleccionado.id_bodega_equipo, {
        tecnico_id: Number(tecnicoId), observacion: observacion.trim() || null,
        ...(seleccionado.reserva ? { reserva_id: seleccionado.reserva.id_reserva } : {}),
      });
    } catch (error) {
      enviando.current = false;
      if (vigente.current) {
        setGuardando(false);
        setErrorAsignacion(error.response?.data?.error || 'No se pudo asignar el equipo. Intenta nuevamente.');
        await cargar();
      }
      return;
    }
    if (vigente.current) {
      onClose();
      onAsignado();
    }
  };

  const manejarTeclado = (event) => {
    if (event.key === 'Escape' && !enviando.current) onClose();
    const radio = event.target.closest('[role="radio"]');
    if (radio && ['ArrowDown', 'ArrowRight', 'ArrowUp', 'ArrowLeft'].includes(event.key)) {
      event.preventDefault();
      const radios = [...radio.parentElement.querySelectorAll('[role="radio"]:not(:disabled)')];
      const indice = radios.indexOf(radio);
      const avance = ['ArrowDown', 'ArrowRight'].includes(event.key) ? 1 : -1;
      const siguiente = radios[(indice + avance + radios.length) % radios.length];
      siguiente?.focus();
      siguiente?.click();
    }
    if (event.key !== 'Tab') return;
    const controles = [...modalRef.current.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)')];
    const primero = controles[0];
    const ultimo = controles[controles.length - 1];
    if (event.shiftKey && document.activeElement === primero) { event.preventDefault(); ultimo?.focus(); }
    if (!event.shiftKey && document.activeElement === ultimo) { event.preventDefault(); primero?.focus(); }
  };

  return (
    <div className="bodega-asignacion-overlay" onKeyDown={manejarTeclado}>
      <form className="bodega-asignacion-modal" role="dialog" aria-modal="true" aria-labelledby="asignacion-titulo" ref={modalRef} onSubmit={confirmar}>
        <header className="bodega-asignacion-header">
          <span className="bodega-asignacion-header-icon"><i className="fas fa-user-plus" aria-hidden="true" /></span>
          <div><h5 id="asignacion-titulo">Asignar equipos a tecnicos</h5><p>Selecciona un equipo listo para entregar.</p></div>
          <button type="button" className="bodega-asignacion-cerrar" aria-label="Cerrar asignacion" disabled={guardando} onClick={onClose}>&times;</button>
        </header>
        <div className="bodega-asignacion-contenido">
          {errorCarga && <div className="alert alert-danger bodega-asignacion-alerta" role="alert">{errorCarga} <button type="button" className="btn btn-sm btn-outline-danger" disabled={cargando} onClick={cargar}>Reintentar</button></div>}
          {errorAsignacion && <div className="alert alert-danger bodega-asignacion-alerta" role="alert">{errorAsignacion}</div>}
          <section className="bodega-asignacion-catalogo" aria-label="Seleccion de equipo">
            <label className="bodega-asignacion-label" htmlFor="asignacion-busqueda">Buscar equipo</label>
            <div className="bodega-asignacion-buscador">
              <i className="fas fa-search" aria-hidden="true" />
              <input id="asignacion-busqueda" ref={buscadorRef} placeholder="Nombre, serie, codigo o modelo" value={busqueda} disabled={guardando} onChange={(event) => { setBusqueda(event.target.value); setPagina(1); }} />
              {busqueda && <button type="button" aria-label="Limpiar busqueda" disabled={guardando} onClick={() => { setBusqueda(''); setPagina(1); buscadorRef.current?.focus(); }}>&times;</button>}
            </div>
            <div className="bodega-asignacion-filtros" role="group" aria-label="Estado de los equipos">
              {ESTADOS.map(({ id, nombre, icono }) => <button type="button" key={id} className={`bodega-asignacion-filtro estado-${id}`} aria-pressed={filtro === id} disabled={guardando} onClick={() => { setFiltro(id); setPagina(1); }}>
                <i className={`fas ${icono}`} aria-hidden="true" /> {nombre} <span>{conteos[id] || 0}</span>
              </button>)}
            </div>
            <div className="bodega-asignacion-resultados" role="status">{cargando ? 'Consultando disponibilidad...' : `${filtrados.length} equipos encontrados`}</div>
            <div className="bodega-asignacion-lista" role="radiogroup" aria-label="Equipos de bodega" aria-busy={cargando}>
              {filtrados.slice(inicio, inicio + TAMANO_PAGINA).map((item) => {
                const disponibilidad = item.disponibilidad_asignacion;
                const elegido = String(item.id_bodega_equipo) === equipoId && disponibilidad.asignable;
                return <button type="button" role="radio" aria-checked={elegido} key={item.id_bodega_equipo}
                  className={`bodega-asignacion-equipo estado-${disponibilidad.estado} ${elegido ? 'seleccionado' : ''}`}
                  disabled={!disponibilidad.asignable || cargando || !!errorCarga || guardando}
                  onClick={() => { setEquipoId(String(item.id_bodega_equipo)); setErrorAsignacion(''); }}>
                  <div className="bodega-asignacion-equipo-top"><strong>{item.equipo_nombre}</strong><span className={`bodega-asignacion-estado estado-${disponibilidad.estado}`}><i className={`fas ${ICONOS[disponibilidad.estado] || 'fa-ban'}`} aria-hidden="true" /> {disponibilidad.etiqueta}</span></div>
                  <div className="bodega-asignacion-identidad"><span>Serie <b>{item.numero_serie || '-'}</b></span><span>Codigo <b>{item.codigo || '-'}</b></span>{item.modelo && <span>{item.modelo}</span>}</div>
                  <small>{disponibilidad.area && `${AREAS[disponibilidad.area] || disponibilidad.area} - `}{disponibilidad.motivo}</small>
                </button>;
              })}
              {!cargando && !filtrados.length && <div className="bodega-asignacion-vacio"><i className="fas fa-search" aria-hidden="true" /><strong>No hay equipos con estos filtros.</strong><span>Prueba otra serie, nombre o estado.</span></div>}
            </div>
            {paginas > 1 && <nav className="bodega-asignacion-paginacion" aria-label="Paginas de equipos">
              <button type="button" className="btn btn-sm btn-light" disabled={paginaActual <= 1 || guardando} onClick={() => setPagina(paginaActual - 1)}>Anterior</button>
              <span>{paginaActual} de {paginas}</span>
              <button type="button" className="btn btn-sm btn-light" disabled={paginaActual >= paginas || guardando} onClick={() => setPagina(paginaActual + 1)}>Siguiente</button>
            </nav>}
          </section>
          <aside className="bodega-asignacion-destino">
            <div className={`bodega-asignacion-seleccion ${seleccionado?.disponibilidad_asignacion.asignable ? 'con-equipo' : ''}`}>
              <span className="bodega-asignacion-label">Equipo seleccionado</span>
              <strong>{seleccionado?.equipo_nombre || 'Selecciona un equipo de la lista'}</strong>
              {seleccionado && <><span>Serie {seleccionado.numero_serie}</span><small>{seleccionado.disponibilidad_asignacion.etiqueta}</small>
                {seleccionado.ip_configurada && <small>IP configurada: {seleccionado.ip_configurada}</small>}
                {seleccionado.reserva && <small>Destino: {seleccionado.reserva.centro} - {seleccionado.reserva.etiqueta}</small>}</>}
            </div>
            <div className="form-group"><label htmlFor="asignacion-tecnico">Tecnico</label>
              <select id="asignacion-tecnico" className="form-control" value={tecnicoId} disabled={guardando || cargando} onChange={(event) => setTecnicoId(event.target.value)}>
                <option value="">Seleccionar tecnico...</option>
                {tecnicosDestino.map((user) => <option key={user.id} value={user.id}>{user.name || user.nombre || user.email || `User ${user.id}`}</option>)}
              </select>
            </div>
            <div className="form-group"><label htmlFor="asignacion-observacion">Observacion <span className="text-muted">(opcional)</span></label>
              <textarea id="asignacion-observacion" className="form-control" rows={3} value={observacion} disabled={guardando} onChange={(event) => setObservacion(event.target.value)} placeholder="Motivo de entrega o uso" />
            </div>
            <p className="bodega-asignacion-ayuda"><i className="fas fa-info-circle" aria-hidden="true" /> Los reservados solo se entregan a tecnicos del trabajo indicado y despues de su entrega a bodega.</p>
          </aside>
        </div>
        <footer className="bodega-asignacion-footer"><button type="button" className="btn btn-light" disabled={guardando} onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn btn-primary" disabled={!puedeAsignar}><i className={`fas ${guardando ? 'fa-spinner fa-spin' : 'fa-check'} mr-2`} aria-hidden="true" />{guardando ? 'Asignando...' : 'Confirmar asignacion'}</button>
        </footer>
      </form>
    </div>
  );
}
