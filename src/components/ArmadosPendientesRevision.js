import { useEffect, useMemo, useState } from 'react';
import AtajosReservaTrabajoRevision from './AtajosReservaTrabajoRevision';

const normalizar = (valor) => String(valor || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
const estados = { pendiente: 'Pendiente', en_proceso: 'En proceso', prefinalizado: 'Prefinalizado' };
const tamanosPagina = [3, 5, 10, 20];
const fecha = (valor) => {
  const partes = String(valor || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : 'Sin fecha';
};

export default function ArmadosPendientesRevision({ armados, loading, error, actualizar, ...atajos }) {
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const [porPagina, setPorPagina] = useState(3);
  const filtrados = useMemo(() => {
    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean);
    return armados.filter((armado) => {
      const texto = normalizar([armado.id_armado, armado.centro?.nombre, armado.centro?.cliente,
        estados[armado.estado], ...(armado.tecnicos || []).map((tecnico) => tecnico.nombre)].join(' '));
      return palabras.every((palabra) => texto.includes(palabra));
    }).sort((a, b) => String(b.fecha_asignacion || '').localeCompare(String(a.fecha_asignacion || '')) || b.id_armado - a.id_armado);
  }, [armados, busqueda]);
  const paginas = Math.max(1, Math.ceil(filtrados.length / porPagina));
  const actual = Math.min(pagina, paginas);
  useEffect(() => { setPagina((prev) => Math.min(prev, paginas)); }, [paginas]);
  return <details className="revision-terrenos revision-armados card shadow-sm border-0 mb-3">
    <summary className="revision-terrenos-cabecera">
      <span className="revision-terrenos-icono"><i className="fas fa-cubes" aria-hidden="true" /></span>
      <span className="revision-terrenos-titulo"><strong>Armados pendientes</strong>
        <small>Centros en preparacion y sus tecnicos asignados.</small></span>
      <span className="revision-terrenos-contador" aria-label="Total de armados pendientes" aria-live="polite">{loading ? '...' : error ? '!' : armados.length}</span>
      <i className="fas fa-chevron-down revision-terrenos-flecha" aria-hidden="true" />
    </summary>
    <div className="revision-terrenos-contenido">
      <div className="revision-terrenos-aviso"><i className="fas fa-info-circle" aria-hidden="true" />
        {atajos.onReservar ? 'Reserva equipos para el armado sin registrar una entrega fisica.' : 'Solo consulta: no reserva ni asigna equipos.'} Incluye pendientes, en proceso y prefinalizados de todos los periodos.
      </div>
      {error && <div className="alert alert-warning" role="alert">{error}
        <button className="btn btn-sm btn-outline-secondary ml-2" onClick={actualizar}>Reintentar armados</button></div>}
      <div className="revision-terrenos-herramientas"><label>Buscar armado
        <input className="form-control form-control-sm" value={busqueda} placeholder="Armado, centro, cliente o tecnico"
          onChange={(event) => { setBusqueda(event.target.value); setPagina(1); }} />
      </label></div>
      <ul className="revision-terrenos-lista" aria-label="Lista de armados pendientes">
        {filtrados.slice((actual - 1) * porPagina, actual * porPagina).map((armado) =>
          <li key={armado.id_armado}><article className="revision-terreno revision-armado" aria-label={`Armado #${armado.id_armado}`}>
            <header className="revision-terreno-header">
              <div className="revision-terreno-identidad"><h6>{armado.centro?.nombre || 'Centro sin nombre'}</h6>
                <div className="revision-terreno-meta"><span>{armado.centro?.cliente || 'Cliente sin registro'}</span>
                  <span className="revision-terreno-caso">Armado #{armado.id_armado}</span></div>
              </div>
              <span className={`revision-terreno-estado ${armado.estado === 'pendiente' ? 'es-pendiente' : 'es-seguimiento'}`}>{estados[armado.estado] || 'Sin estado'}</span>
            </header>
            <div className="revision-terreno-meta"><span><i className="far fa-calendar-alt" aria-hidden="true" /> Asignado: {fecha(armado.fecha_asignacion)}</span>
              {armado.fecha_inicio && <span>Inicio: {fecha(armado.fecha_inicio)}</span>}</div>
            <div className="revision-terreno-programacion"><strong><i className="fas fa-user-friends" aria-hidden="true" /> Tecnicos de armado</strong>
              <span>{armado.tecnicos?.length ? armado.tecnicos.map((tecnico) => tecnico.nombre).join(' / ') : 'Pendiente de asignar tecnicos'}</span></div>
            <AtajosReservaTrabajoRevision {...atajos} trabajo={{ tipo: 'armado', id: armado.id_armado, centro: armado.centro }} />
          </article></li>)}
      </ul>
      {!filtrados.length && <p className="text-center text-muted py-3 mb-0" role="status">{loading ? 'Consultando armados...' : error ? 'No hay datos actualizados para mostrar.' : busqueda ? 'No hay armados con esta busqueda.' : 'No hay armados pendientes.'}</p>}
      {!!filtrados.length && <div className="revision-terrenos-paginacion">
        <label className="revision-terrenos-tamano">Mostrar<select className="form-control form-control-sm" aria-label="Armados por pagina" value={porPagina}
          onChange={(event) => { const cantidad = Number(event.target.value); if (tamanosPagina.includes(cantidad)) { setPorPagina(cantidad); setPagina(1); } }}>
          {tamanosPagina.map((cantidad) => <option key={cantidad} value={cantidad}>{cantidad}</option>)}
        </select>armados</label>
        <small aria-live="polite">Mostrando {(actual - 1) * porPagina + 1}-{Math.min(actual * porPagina, filtrados.length)} de {filtrados.length} armados{busqueda ? ` (${armados.length} en total)` : ''}</small>
        {paginas > 1 && <div role="navigation" aria-label="Paginacion de armados">
          <button className="btn btn-sm btn-outline-secondary" disabled={actual <= 1} onClick={() => setPagina(actual - 1)}>Anterior</button>
          <span>Pagina {actual} de {paginas}</span><button className="btn btn-sm btn-outline-secondary" disabled={actual >= paginas} onClick={() => setPagina(actual + 1)}>Siguiente</button>
        </div>}
      </div>}
    </div>
  </details>;
}
