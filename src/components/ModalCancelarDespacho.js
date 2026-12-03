import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export default function ModalCancelarDespacho({ guia, onClose, onConfirm }) {
    const [motivo, setMotivo] = useState('');
    const [guardando, setGuardando] = useState(false);
    const [error, setError] = useState('');
    const ocupado = useRef(false);
    const dialogo = useRef(null);
    const cerrar = useRef(onClose);
    cerrar.current = onClose;
    useEffect(() => {
        const anterior = document.activeElement;
        const overflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        dialogo.current?.querySelector('textarea')?.focus();
        const teclado = (event) => {
            if (event.key === 'Escape' && !ocupado.current) { event.preventDefault(); cerrar.current(); }
            if (event.key !== 'Tab') return;
            const controles = dialogo.current?.querySelectorAll('button:not(:disabled), textarea:not(:disabled)');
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
    const confirmar = async (event) => {
        event.preventDefault();
        if (ocupado.current) return;
        if (!motivo.trim()) { setError('Indica el motivo de cancelacion.'); return; }
        ocupado.current = true;
        setGuardando(true);
        setError('');
        try {
            await onConfirm(motivo.trim());
            onClose();
        } catch (fallo) {
            setError(fallo?.response?.data?.message || 'No se pudo cancelar el despacho. Conservamos el motivo para reintentar.');
        } finally {
            ocupado.current = false;
            setGuardando(false);
        }
    };
    return createPortal(<div className="modal show d-block" style={{ background: 'rgba(15,23,42,.5)', zIndex: 1200 }} role="dialog"
        aria-modal="true" aria-labelledby="cancelar-despacho-titulo" ref={dialogo}>
        <div className="modal-dialog modal-dialog-centered modal-dialog-scrollable"><form className="modal-content" onSubmit={confirmar}>
            <div className="modal-header" style={{ background: '#fff7ed' }}>
                <h5 className="modal-title" id="cancelar-despacho-titulo">Cancelar despacho</h5>
                <button type="button" className="close" aria-label="Cerrar cancelacion" disabled={guardando} onClick={onClose}>&times;</button>
            </div>
            <div className="modal-body">
                <strong className="d-block mb-2">{guia.numero_guia} | {guia.centro_nombre}</strong>
                <p className="small text-muted">La guia se conserva en el historial. El armado y sus equipos, materiales y bultos no se modifican.</p>
                <p className="small text-muted">Esta accion no registra una devolucion ni una recepcion en bodega.</p>
                {error && <div className="alert alert-danger" role="alert">{error}</div>}
                <label htmlFor="motivo-cancelacion-despacho">Motivo de cancelacion <span aria-hidden="true">*</span></label>
                <textarea id="motivo-cancelacion-despacho" className="form-control" rows={4} maxLength={2000} required
                    value={motivo} onChange={(event) => setMotivo(event.target.value)} disabled={guardando} />
            </div>
            <div className="modal-footer">
                <button type="button" className="btn btn-outline-secondary" disabled={guardando} onClick={onClose}>Volver</button>
                <button type="submit" className="btn btn-warning" disabled={guardando}>{guardando ? 'Cancelando...' : 'Confirmar cancelacion'}</button>
            </div>
        </form></div>
    </div>, document.body);
}
