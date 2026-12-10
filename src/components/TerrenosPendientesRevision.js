import { useEffect, useMemo, useState } from 'react';
import { normalizarResponsabilidadFalla, RESPONSABILIDADES_FALLA } from '../utils/soporteResponsabilidad';
import AtajosReservaTrabajoRevision from './AtajosReservaTrabajoRevision';

const normalizar = (valor) => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const fecha = (valor) => {
  const partes = String(valor || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : 'Sin fecha';
};
const prioridadOrden = { urgente: 0, alta: 0, media: 1, baja: 2 };
const tamanosPagina = [3, 5, 10, 20];
function TextoCaso({ titulo, texto, vacio }) {
  if (!texto?.trim()) return <div className="revision-terreno-texto"><strong>{titulo}</strong><p className="text-muted">{vacio}</p></div>;
  return <div className="revision-terreno-texto"><strong>{titulo}</strong>
    {texto.length <= 200 ? <p>{texto}</p> : <details><summary>{texto.slice(0, 170).trim()}... <span>Ver completo</span></summary><p>{texto}</p></details>}
  </div>;
}

export default function TerrenosPendientesRevision({ casos, loading, error, actualizar, ...atajos }) {
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(3);
  const filtrados = useMemo(() => {
    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);
    return casos.filter((caso) => {
      const texto = normalizar([caso.id_soporte, caso.case_code, caso.centro?.nombre, caso.centro?.cliente,
        caso.problema, caso.sugerencia, RESPONSABILIDADES_FALLA.find((item) => item.key === normalizarResponsabilidadFalla(caso.responsabilidad_falla)).label,
        ...(caso.actividades || []).flatMap((actividad) => (actividad.tecnicos || []).map((tecnico) => tecnico.nombre))].join(' '));
      return palabras.every((palabra) => texto.includes(palabra));
    }).sort((a, b) => ((prioridadOrden[normalizar(a.prioridad)] ?? 3) - (prioridadOrden[normalizar(b.prioridad)] ?? 3)) ||
      String(b.fecha_soporte || '').localeCompare(String(a.fecha_soporte || '')) || b.id_soporte - a.id_soporte);
  }, [casos, busqueda]);
  const paginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  const actual = Math.min(pagina, paginas);
  useEffect(() => { setPagina((prev) => Math.min(prev, paginas)); }, [paginas]);
  const pendientes = casos.filter((caso) => caso.estado === 'pendiente').length;
  return <details className="revision-terrenos card shadow-sm border-0 mb-3">
    <summary className="revision-terrenos-cabecera">
      <span className="revision-terrenos-icono"><i className="fas fa-tools" aria-hidden="true" /></span>
      <span className="revision-terrenos-titulo"><strong>Mantenciones en terreno pendientes</strong>
        <small>Revisa la necesidad del centro antes de preparar un equipo.</small></span>
      <span className="revision-terrenos-contador" aria-label="Total de mantenciones en terreno pendientes" aria-live="polite">{loading ? '...' : error ? '!' : casos.length}</span>
      <i className="fas fa-chevron-down revision-terrenos-flecha" aria-hidden="true" />
    </summary>
    <div className="revision-terrenos-contenido">
      <div className="revision-terrenos-aviso"><i className="fas fa-info-circle" aria-hidden="true" />
        {atajos.onReservar ? 'Reserva equipos para este soporte sin registrar una entrega fisica.' : 'Solo consulta: no reserva ni asigna equipos.'} Incluye los casos abiertos de todos los centros, sin limitar al mes actual.
      </div>
      {error && <div className="alert alert-warning" role="alert">{error}
        <button className="btn btn-sm btn-outline-secondary ml-2" onClick={actualizar}>Reintentar mantenciones</button></div>}
      <div className="revision-terrenos-herramientas">
        <label>Buscar mantencion<input className="form-control form-control-sm" value={busqueda}
          placeholder="Caso, cliente, centro, problema o tecnico" onChange={(event) => { setBusqueda(event.target.value); setPagina(1); }} /></label>
        <div className="revision-terrenos-estados">
          <span className="revision-terreno-estado es-pendiente">Pendientes {pendientes}</span>
          <span className="revision-terreno-estado es-seguimiento">En seguimiento {casos.length - pendientes}</span>
        </div>
      </div>
      <ul className="revision-terrenos-lista" aria-label="Lista de mantenciones en terreno pendientes">
        {filtrados.slice((actual - 1) * porPagina, actual * porPagina).map((caso) => {
          const responsabilidad = normalizarResponsabilidadFalla(caso.responsabilidad_falla);
          const etiquetaResponsabilidad = RESPONSABILIDADES_FALLA.find((item) => item.key === responsabilidad).label;
          return <li key={caso.id_soporte}><article className={`revision-terreno ${caso.estado === 'en_proceso' ? 'is-following' : ''} ${caso.actividades?.length ? 'is-scheduled' : ''}`} aria-label={`Mantencion soporte #${caso.id_soporte}`}>
          <header className="revision-terreno-header">
            <div className="revision-terreno-identidad"><div className="revision-terreno-titulo-fila">
              <h6>{caso.centro?.nombre || 'Centro sin nombre'}</h6>
              <span className={`revision-terreno-prioridad prioridad-${normalizar(caso.prioridad)}`}>Prioridad {caso.prioridad || 'media'}</span>
              <span className={`revision-terreno-responsabilidad responsabilidad-${responsabilidad}`} aria-label={`Responsabilidad de la falla: ${etiquetaResponsabilidad}`}>
                <i className="fas fa-user-tag" aria-hidden="true" /> Responsabilidad: {etiquetaResponsabilidad}</span>
            </div><div className="revision-terreno-meta">
              <span>{caso.centro?.cliente || 'Cliente sin registro'}</span>
              <span><i className="far fa-calendar-alt" aria-hidden="true" /> Reportado: {fecha(caso.fecha_soporte)}</span>
              <span className="revision-terreno-caso">Soporte #{caso.id_soporte}{caso.case_code ? ` / ${caso.case_code}` : ''}</span>
            </div></div>
            <span className={`revision-terreno-estado ${caso.estado === 'pendiente' ? 'es-pendiente' : 'es-seguimiento'}`}>{caso.estado === 'pendiente' ? 'Pendiente' : 'En seguimiento'}</span>
          </header>
          <TextoCaso titulo="Problema" texto={caso.problema} vacio="Sin descripcion registrada." />
          <TextoCaso titulo="Sugerencia de soporte" texto={caso.sugerencia} vacio="Sin sugerencia registrada." />
          <div className="revision-terreno-programacion"><strong><i className="far fa-calendar-check" aria-hidden="true" /> Programacion en calendario</strong>
            {!caso.actividades?.length ? <span className="text-muted">Sin actividad vigente</span> : caso.actividades.map((actividad) =>
              <div className="revision-terreno-actividad" key={actividad.id_actividad}>
                <span>Actividad #{actividad.id_actividad} / {fecha(actividad.fecha_inicio)}</span>
                <span>{actividad.tecnicos?.length ? actividad.tecnicos.map((tecnico) => tecnico.nombre).join(' / ') : 'Pendiente de asignar tecnicos'}</span>
              </div>)}
          </div>
          <AtajosReservaTrabajoRevision {...atajos} trabajo={{ tipo: 'mantencion', id: caso.id_soporte, centro: caso.centro }} />
        </article></li>;
        })}
      </ul>
      {!filtrados.length && <p className="text-center text-muted py-3 mb-0" role="status">{loading ? 'Consultando mantenciones...' : error ? 'No hay datos actualizados para mostrar.' : busqueda ? 'No hay mantenciones con esta busqueda.' : 'No hay mantenciones en terreno pendientes.'}</p>}
      {!!filtrados.length && <div className="revision-terrenos-paginacion">
        <label className="revision-terrenos-tamano">Mostrar
          <select className="form-control form-control-sm" aria-label="Mantenciones por pagina" value={porPagina}
            onChange={(event) => { const cantidad = Number(event.target.value); if (tamanosPagina.includes(cantidad)) { setPorPagina(cantidad); setPagina(1); } }}>
            {tamanosPagina.map((cantidad) => <option key={cantidad} value={cantidad}>{cantidad}</option>)}
          </select>casos
        </label>
        <small aria-live="polite">Mostrando {(actual - 1) * porPagina + 1}-{Math.min(actual * porPagina, filtrados.length)} de {filtrados.length} casos{busqueda ? ` (${casos.length} en total)` : ''}</small>
        {paginas > 1 && <div role="navigation" aria-label="Paginacion de mantenciones"><button className="btn btn-sm btn-outline-secondary" disabled={actual <= 1} onClick={() => setPagina(actual - 1)}>Anterior</button>
          <span>Pagina {actual} de {paginas}</span><button className="btn btn-sm btn-outline-secondary" disabled={actual >= paginas} onClick={() => setPagina(actual + 1)}>Siguiente</button></div>}
      </div>}
    </div>
  </details>;
}
