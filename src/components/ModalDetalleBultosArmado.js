import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { etiquetaBultoArmado } from '../utils/resumenBultosArmado';
import './ModalDetalleBultosArmado.css';

const fechaMovimiento = (value) => {
    const fecha = new Date(value);
    return !value || Number.isNaN(fecha.getTime()) ? 'Sin movimientos' : fecha.toLocaleString('es-CL', {
        day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
};

export default function ModalDetalleBultosArmado({ armado, cajas = [], cargando = false, error = '', onClose, renderAcciones }) {
    const dialogo = useRef(null);
    const cerrar = useRef(onClose);
    cerrar.current = onClose;
    useEffect(() => {
        const anterior = document.activeElement;
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        dialogo.current?.querySelector('button')?.focus();
        const teclado = (event) => {
            if (event.key === 'Escape') { event.preventDefault(); cerrar.current(); }
            if (event.key !== 'Tab') return;
            const controles = dialogo.current?.querySelectorAll('button:not(:disabled), a[href], [tabindex="0"]');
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
    }, []);
    const cerradas = cajas.filter((caja) => caja.estado === 'cerrada').length;
    const tituloId = `detalle-bultos-titulo-${armado?.id_armado}`;
    const centro = armado?.centro?.nombre || armado?.centro_nombre || '';
    const cliente = armado?.centro?.cliente || armado?.cliente || armado?.cliente_nombre || '-';
    return createPortal(<div className="modal show d-block detalle-bultos-modal" tabIndex="-1" role="dialog" aria-modal="true" aria-labelledby={tituloId} ref={dialogo}>
        <div className="modal-dialog modal-lg modal-dialog-scrollable" role="document">
            <div className="modal-content">
                <div className="modal-header">
                    <h5 className="modal-title" id={tituloId}><i className="fas fa-boxes mr-2" aria-hidden="true" />Detalle de bultos{centro ? ` - ${centro}` : ''}</h5>
                    <button type="button" className="close" aria-label="Cerrar detalle de bultos" onClick={onClose}>&times;</button>
                </div>
                <div className="modal-body">
                    <div className="detalle-bultos-resumen mb-3 p-2 px-3 rounded">
                        <div className="d-flex flex-wrap align-items-center" style={{ gap: 10 }}>
                            <span className="badge badge-pill bg-primary text-white">Cliente</span><strong>{cliente}</strong>
                            <span className="badge badge-pill bg-primary text-white">Total real</span><strong>{cajas.length}</strong>
                            <span className="badge badge-pill bg-light text-primary">Abiertas</span><strong className="text-primary">{cajas.length - cerradas}</strong>
                            <span className="badge badge-pill bg-light text-warning">Cerradas</span><strong style={{ color: '#9a3412' }}>{cerradas}</strong>
                            {!renderAcciones && <span className="badge badge-light border">Solo consulta</span>}
                        </div>
                    </div>
                    {cargando ? <div className="text-muted" role="status">Cargando bultos...</div>
                        : error ? <div className="alert alert-warning mb-0" role="alert">{error}</div>
                            : !cajas.length ? <div className="text-muted">No hay bultos reales registrados para este armado.</div>
                                : <div className="row">{cajas.map((caja) => {
                                    const cerrada = caja.estado === 'cerrada';
                                    return <div key={caja.nombre} className="col-md-6 mb-3">
                                        <div className="h-100 p-3 rounded border detalle-bulto-tarjeta" style={{
                                            background: cerrada ? 'linear-gradient(180deg, #fff7ed 0%, #ffedd5 100%)' : 'linear-gradient(180deg, #eff6ff 0%, #dbeafe 100%)',
                                            borderColor: cerrada ? '#fdba74' : '#93c5fd',
                                        }}>
                                            <div className="d-flex justify-content-between align-items-start mb-2" style={{ gap: 10 }}>
                                                <div><strong>{etiquetaBultoArmado(caja.nombre)}</strong><small className="d-block text-muted">{caja.equipos} equipos / {caja.materiales} materiales</small></div>
                                                <span className="badge badge-pill" style={{ background: cerrada ? '#fed7aa' : '#bfdbfe', color: cerrada ? '#9a3412' : '#1d4ed8' }}>{cerrada ? 'Cerrada' : 'Abierta'}</span>
                                            </div>
                                            {renderAcciones?.(caja)}
                                            <div className="small text-muted mb-2">Ultimo movimiento: {fechaMovimiento(caja.ultimaFecha)}</div>
                                            <div className="border rounded bg-white px-2 py-2 detalle-bulto-contenido">
                                                {caja.items.length ? caja.items.map((item) => <div key={item.key} className="d-flex justify-content-between align-items-start py-2 detalle-bulto-item" style={{ gap: 10 }}>
                                                    <div><strong><i className={`fas ${item.tipo === 'material' ? 'fa-tools' : 'fa-desktop'} mr-2`} aria-hidden="true" />{item.nombre}</strong><small className="d-block text-muted">{item.detalle}</small></div>
                                                    <span className="badge badge-light border">{item.tipo === 'material' ? 'Material' : 'Equipo'}</span>
                                                </div>) : <div className="text-muted">Sin contenido actual en este bulto.</div>}
                                            </div>
                                        </div>
                                    </div>;
                                })}</div>}
                </div>
                <div className="modal-footer"><button type="button" className="btn btn-secondary" onClick={onClose}>Cerrar</button></div>
            </div>
        </div>
    </div>, document.body);
}
