import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import './ModalSerieRegistrada.css';

export default function ModalSerieRegistrada({ conflicto, onClose }) {
    const dialogo = useRef(null);
    const cerrar = useRef(onClose);
    cerrar.current = onClose;
    const equipo = conflicto.equipo || {};
    const esBodega = !!equipo.id_bodega_equipo && !equipo.centro_id;
    const retorno = conflicto.input;
    useEffect(() => {
        const anterior = retorno || document.activeElement;
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        dialogo.current?.querySelector('button')?.focus();
        const teclado = (event) => {
            if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cerrar.current(); }
            if (event.key !== 'Tab') return;
            const botones = dialogo.current?.querySelectorAll('button');
            if (!botones?.length) return;
            const primero = botones[0], ultimo = botones[botones.length - 1];
            if (event.shiftKey && document.activeElement === primero) { event.preventDefault(); ultimo.focus(); }
            else if (!event.shiftKey && document.activeElement === ultimo) { event.preventDefault(); primero.focus(); }
        };
        document.addEventListener('keydown', teclado, true);
        return () => {
            document.removeEventListener('keydown', teclado, true);
            document.body.style.overflow = overflow;
            if (anterior?.isConnected) anterior.focus();
        };
    }, [retorno]);
    return createPortal(<div className="serie-registrada-overlay" role="alertdialog" aria-modal="true"
        aria-labelledby="serie-registrada-titulo" aria-describedby="serie-registrada-descripcion" ref={dialogo}>
        <section className="serie-registrada-modal">
            <header className="serie-registrada-header">
                <span className="serie-registrada-icono"><i className="fas fa-exclamation-triangle" aria-hidden="true" /></span>
                <h5 id="serie-registrada-titulo">{esBodega ? 'Serie no disponible' : 'Serie ya registrada'}</h5>
                <button type="button" className="serie-registrada-cerrar" aria-label="Cerrar aviso de serie" onClick={onClose}>&times;</button>
            </header>
            <div className="serie-registrada-body">
                <p id="serie-registrada-descripcion">{esBodega ? 'Este equipo no esta disponible para asignarlo a este armado.' :
                    'Esta serie ya pertenece a un equipo registrado. No se guardo el cambio.'}</p>
                <div className="serie-registrada-numero"><span>Numero de serie</span><strong>{conflicto.numero_serie}</strong></div>
                <dl className="serie-registrada-detalle">
                    <div><dt>{esBodega ? 'Ubicacion actual' : 'Centro registrado'}</dt><dd>{equipo.centro_nombre || 'Centro sin identificar'}</dd></div>
                    <div><dt>Equipo</dt><dd>{equipo.nombre || 'Sin nombre'}</dd></div>
                    {equipo.cliente_nombre && <div><dt>Cliente</dt><dd>{equipo.cliente_nombre}</dd></div>}
                    {esBodega && equipo.estado_equipo && <div><dt>Estado</dt><dd>{equipo.estado_equipo}</dd></div>}
                </dl>
                <small>Revisa la serie ingresada. Si corresponde trasladar el equipo, solicita regularizar su ubicacion antes de asignarlo.</small>
            </div>
            <footer className="serie-registrada-footer"><button type="button" className="btn btn-primary" onClick={onClose}>Corregir serie</button></footer>
        </section>
    </div>, document.body);
}
