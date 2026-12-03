import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ESTADOS_DESPACHO, esDespachoCancelado, puedeCancelarDespacho, resumirDespachosArmado } from '../utils/despachosArmado';
import './PanelDespachosArmado.css';

const fecha = (valor) => {
    if (!valor) return '-';
    const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(valor) ? `${valor}T12:00:00` : valor);
    return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('es-CL', { timeZone: 'America/Santiago' });
};
const texto = (valor) => String(valor || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const etiqueta = (estado) => ESTADOS_DESPACHO.find((item) => item.id === estado)?.nombre;

function HistorialDespachos({ resumen, onClose, acciones }) {
    const dialogo = useRef(null);
    useEffect(() => {
        const anterior = document.activeElement, overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        dialogo.current?.querySelector('button')?.focus();
        const teclado = (event) => {
            if (event.key === 'Escape') { event.preventDefault(); onClose(); }
            if (event.key !== 'Tab') return;
            const controles = dialogo.current?.querySelectorAll('button:not(:disabled)');
            if (!controles?.length) return;
            const primero = controles[0], ultimo = controles[controles.length - 1];
            if (event.shiftKey && document.activeElement === primero) { event.preventDefault(); ultimo.focus(); }
            else if (!event.shiftKey && document.activeElement === ultimo) { event.preventDefault(); primero.focus(); }
        };
        document.addEventListener('keydown', teclado);
        return () => {
            document.removeEventListener('keydown', teclado);
            document.body.style.overflow = overflow;
            if (anterior?.isConnected) anterior.focus();
        };
    }, [onClose]);
    return createPortal(<div className="modal show d-block bodega-despachos-historial" role="dialog" aria-modal="true"
        aria-labelledby="historial-despachos-titulo" ref={dialogo}>
        <div className="modal-dialog modal-lg modal-dialog-scrollable"><div className="modal-content">
            <div className="modal-header"><div>
                <h5 id="historial-despachos-titulo" className="modal-title">Historial de despachos - {resumen.armado.centro?.nombre}</h5>
                <small className="text-muted">Armado #{resumen.armado.id_armado} / {resumen.armado.centro?.cliente || '-'}</small>
            </div><button type="button" className="close" aria-label="Cerrar historial de despachos" onClick={onClose}>&times;</button></div>
            <div className="modal-body">
                {!resumen.guias.length && <p className="text-muted">Sin guias registradas.</p>}
                {resumen.guias.map((guia) => <article className="bodega-despachos-registro" key={guia.id_guia_salida || guia.numero_guia}>
                    <div className="d-flex justify-content-between flex-wrap" style={{ gap: 8 }}>
                        <strong>{guia.numero_guia || 'Sin numero'}</strong>
                        <span className={`badge ${esDespachoCancelado(guia) ? 'badge-secondary' : guia.estado === 'recepcionado_en_centro' ? 'badge-success' : 'badge-info'}`}>
                            {esDespachoCancelado(guia) ? 'Despacho cancelado' : guia.estado === 'recepcionado_en_centro' ? 'Recepcion en centro' : 'En transito'}
                        </span>
                    </div>
                    <p className="small text-muted my-2">Salida: {fecha(guia.fecha_salida)} / Recepcion: {fecha(guia.fecha_recepcion_centro)} / Bultos: {guia.cajas?.length || 0}</p>
                    {esDespachoCancelado(guia) && <div className="bodega-despachos-motivo mb-2">
                        <div>{guia.motivo_cancelacion || 'Sin motivo registrado'}</div>
                        <small>{guia.cancelado_por_nombre || '-'} / {guia.fecha_cancelacion ? new Date(guia.fecha_cancelacion).toLocaleString('es-CL', { timeZone: 'America/Santiago' }) : '-'}</small>
                    </div>}
                    {acciones(resumen.armado, guia)}
                </article>)}
            </div>
            <div className="modal-footer"><button type="button" className="btn btn-outline-secondary" onClick={onClose}>Cerrar</button></div>
        </div></div>
    </div>, document.body);
}

export default function PanelDespachosArmado({ armados, guias, onRecargar, onBultos, onAbrirGuia, onRecepcionar, onCancelar, onEliminar, esAdmin, puedeCancelar }) {
    const [vista, setVista] = useState('todos');
    const [busqueda, setBusqueda] = useState('');
    const [historialId, setHistorialId] = useState(null);
    const resumenes = useMemo(() => resumirDespachosArmado(armados, guias), [armados, guias]);
    const encontrados = resumenes.filter(({ armado }) => texto(`${armado.id_armado} ${armado.centro?.nombre || ''} ${armado.centro?.cliente || ''}`).includes(texto(busqueda).trim()));
    const visibles = encontrados.filter((resumen) => vista === 'todos' || resumen.estado === vista);
    const historial = resumenes.find(({ armado }) => Number(armado.id_armado) === historialId);
    const cerrarHistorial = React.useCallback(() => setHistorialId(null), []);
    const abrirGuia = (armado, guia, editar) => { setHistorialId(null); onAbrirGuia(armado, guia, editar); };
    const acciones = (armado, guia) => <div className="d-flex flex-wrap justify-content-center" style={{ gap: 6 }}>
        <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => abrirGuia(armado, guia, false)}>Ver despacho</button>
        {!esDespachoCancelado(guia) && <>
            {guia.estado !== 'recepcionado_en_centro' && <button type="button" className="btn btn-sm btn-outline-success" onClick={() => onRecepcionar(guia)}>Recepcion en centro</button>}
            {puedeCancelar && puedeCancelarDespacho(guia) && <button type="button" className="btn btn-sm btn-outline-warning"
                onClick={() => { setHistorialId(null); onCancelar(armado, guia); }}>Cancelar despacho</button>}
            {esAdmin && <>
                <button type="button" className="btn btn-sm btn-outline-warning" title="Editar despacho" aria-label="Editar despacho" onClick={() => abrirGuia(armado, guia, true)}><i className="fas fa-pen" aria-hidden="true" /></button>
                <button type="button" className="btn btn-sm btn-outline-danger" title="Eliminar despacho" aria-label="Eliminar despacho" onClick={() => onEliminar(guia)}><i className="fas fa-trash-alt" aria-hidden="true" /></button>
            </>}
        </>}
    </div>;
    return <div className="card shadow-sm border-0 mt-3 bodega-tabla bodega-despachos-panel">
        <div className="card-header bg-white d-flex justify-content-between align-items-center flex-wrap" style={{ gap: 8 }}>
            <strong><i className="fas fa-shipping-fast mr-2 text-primary" aria-hidden="true" />Despachos a centro ({encontrados.length})</strong>
            <div className="bodega-despachos-busqueda">
                <input className="form-control form-control-sm" placeholder="Buscar centro / cliente / ID armado" aria-label="Buscar despacho"
                    value={busqueda} onChange={(event) => setBusqueda(event.target.value)} />
                <button type="button" className="btn btn-outline-primary btn-sm" onClick={onRecargar}><i className="fas fa-sync-alt mr-1" aria-hidden="true" />Recargar</button>
            </div>
        </div>
        <div className="card-body p-0">
            <div className="bodega-despachos-estados" aria-label="Filtrar despachos por estado">
                {ESTADOS_DESPACHO.map((estado) => {
                    const cantidad = encontrados.filter((resumen) => resumen.estado === estado.id).length;
                    return <button type="button" key={estado.id} className={`bodega-despachos-estado estado-${estado.id}`}
                        aria-label={`${estado.nombre}: ${cantidad} armados`} aria-pressed={vista === estado.id} aria-controls="bodega-despachos-tabla"
                        onClick={() => setVista(vista === estado.id ? 'todos' : estado.id)}>
                        <i className={`fas ${estado.icono}`} aria-hidden="true" />
                        <span>{estado.nombre}<small>{estado.id === 'en_espera' ? 'Pendientes de reactivacion' : estado.id === 'recepcionados' ? 'Todos los bultos recibidos' : estado.id === 'en_transito' ? 'Envios vigentes' : 'Armados listos para envio'}</small></span>
                        <strong>{cantidad}</strong>
                    </button>;
                })}
            </div>
            <div className="bodega-despachos-filtro"><span>{vista === 'todos' ? 'Todos los estados' : etiqueta(vista)} / {visibles.length} armados</span>
                {vista !== 'todos' && <button type="button" className="btn btn-sm btn-link" onClick={() => setVista('todos')}>Ver todos</button>}
            </div>
            <div className="table-responsive"><table id="bodega-despachos-tabla" aria-label="Despachos por estado" className="table table-sm mb-0 bodega-table">
                <thead className="thead-light"><tr><th>ID armado</th><th>Cliente</th><th>Centro</th><th>Fecha cierre</th><th>Fecha despacho</th><th>Fecha recepcion</th><th>Bultos</th><th>Guia salida</th><th>Tipo</th><th>Estado despacho</th><th className="text-center">Accion</th></tr></thead>
                <tbody>{!visibles.length ? <tr><td colSpan={11} className="text-center text-muted py-4">No hay armados para este estado y busqueda.</td></tr> : visibles.map((resumen) => {
                    const { armado, guia } = resumen;
                    return <tr key={armado.id_armado}>
                        <td>{armado.id_armado}</td><td>{armado.centro?.cliente || '-'}</td><td>{armado.centro?.nombre || '-'}</td>
                        <td>{fecha(armado.fecha_cierre || armado.fecha_inicio || armado.fecha_asignacion)}</td><td>{fecha(guia?.fecha_salida)}</td>
                        <td>{fecha(guia?.fecha_recepcion_centro)}</td>
                        <td><strong>{resumen.totalCajas}</strong><small className="d-block text-muted">{resumen.cajasEnviadas} enviados / {resumen.cajasRecibidas} recibidos</small></td>
                        <td>{guia?.numero_guia || '-'}{resumen.vigentes.length > 1 && <small className="d-block text-muted">{resumen.vigentes.length} guias vigentes</small>}</td>
                        <td>{guia ? guia.tipo_despacho === 'parcial' ? 'Parcial' : 'Total' : 'Pendiente'}</td>
                        <td><span className={`bodega-despachos-badge estado-${resumen.estado}`}>{etiqueta(resumen.estado)}</span>
                            {resumen.cancelacion && <div className="bodega-despachos-motivo mt-1">{resumen.cancelacion.motivo_cancelacion || 'Despacho cancelado'}<small className="d-block">Cancelado: {fecha(resumen.cancelacion.fecha_cancelacion)}</small></div>}
                        </td>
                        <td><div className="d-flex justify-content-center flex-wrap" style={{ gap: 6 }}>
                            <button type="button" className="btn btn-sm btn-outline-primary" aria-label={`Ver bultos de ${armado.centro?.nombre || `armado ${armado.id_armado}`}`} onClick={() => onBultos(armado)}><i className="fas fa-boxes mr-1" aria-hidden="true" />Bultos</button>
                            {resumen.guias.length > 0 && <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setHistorialId(Number(armado.id_armado))}><i className="fas fa-history mr-1" aria-hidden="true" />Historial ({resumen.guias.length})</button>}
                            {resumen.cajasPendientes > 0 || !resumen.guias.length ? <button type="button" className={`btn btn-sm ${resumen.estado === 'en_espera' ? 'btn-warning' : 'btn-primary'}`} onClick={() => abrirGuia(armado, null, true)}>
                                {resumen.estado === 'en_espera' ? 'Reactivar despacho' : resumen.guias.length ? 'Nuevo despacho' : 'Generar guia'}
                            </button> : null}
                            {guia && acciones(armado, guia)}
                        </div></td>
                    </tr>;
                })}</tbody>
            </table></div>
        </div>
        {historial && <HistorialDespachos resumen={historial} onClose={cerrarHistorial} acciones={acciones} />}
    </div>;
}
