import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { resolverPlantillaDiagrama } from '../api';
import DiagramaLogicoViewer from './DiagramaLogicoViewer';
import VistaGeneralViewer from './VistaGeneralViewer';
import './ModalTopologiaCentro.css';

export default function ModalTopologiaCentro({ centroId, nombreCentro, onClose }) {
  const [consulta, setConsulta] = useState({ cargando: true, plantilla: null, origen: null, error: '' });
  const [intento, setIntento] = useState(0);
  const [vista, setVista] = useState('general');
  const dialogo = useRef(null);
  const cerrar = useRef(onClose);
  const tituloId = useId();
  cerrar.current = onClose;

  useEffect(() => {
    const anterior = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    dialogo.current?.querySelector('button')?.focus();
    const teclado = (event) => {
      if (event.key === 'Escape') { event.preventDefault(); cerrar.current(); }
      if (event.key !== 'Tab') return;
      const controles = dialogo.current?.querySelectorAll('button:not(:disabled), [tabindex="0"]');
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

  useEffect(() => {
    let vigente = true;
    setVista('general');
    setConsulta({ cargando: true, plantilla: null, origen: null, error: '' });
    const cargar = async () => {
      try {
        if (!centroId) throw new Error('Selecciona un centro para ver su diagrama.');
        const respuesta = await resolverPlantillaDiagrama({ centroId });
        if (vigente) setConsulta({
          cargando: false, plantilla: respuesta?.plantilla || null, origen: respuesta?.origen || null, error: ''
        });
      } catch (error) {
        if (vigente) setConsulta({
          cargando: false, plantilla: null, origen: null,
          error: error?.response?.data?.error || 'No se pudo cargar el diagrama del centro. Intenta nuevamente.'
        });
      }
    };
    cargar();
    return () => { vigente = false; };
  }, [centroId, intento]);

  const origen = consulta.origen === 'centro' ? 'Plantilla del centro'
    : consulta.origen === 'cliente' ? 'Plantilla del cliente' : 'Plantilla general';

  const navegarVistas = (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const siguiente = event.key === 'Home' ? 'general' : event.key === 'End' ? 'topologia'
      : vista === 'general' ? 'topologia' : 'general';
    setVista(siguiente);
    dialogo.current?.querySelector(`[data-vista="${siguiente}"]`)?.focus();
  };

  return createPortal(<div className="centro-topologia-overlay" onClick={(event) => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <section className="centro-topologia-modal" role="dialog" aria-modal="true" aria-labelledby={tituloId} ref={dialogo}>
      <header className="centro-topologia-header">
        <div>
          <small>DIAGRAMA DEL CENTRO</small>
          <h5 id={tituloId}>{`Diagrama pont\u00f3n - ${nombreCentro || 'centro seleccionado'}`}</h5>
        </div>
        <button type="button" className="btn btn-light" aria-label="Cerrar diagrama" onClick={onClose}>&times;</button>
      </header>
      <div className="centro-topologia-body">
        {consulta.cargando ? <div className="centro-topologia-status" role="status">
          <i className="fas fa-spinner fa-spin" aria-hidden="true" />Cargando diagrama del centro...
        </div> : consulta.error ? <div className="centro-topologia-status" role="alert">
          <i className="fas fa-exclamation-circle text-danger" aria-hidden="true" />
          <p>{consulta.error}</p>
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setIntento((valor) => valor + 1)}>Reintentar</button>
        </div> : !consulta.plantilla ? <div className="centro-topologia-status" role="status">
          <i className="fas fa-project-diagram" aria-hidden="true" />
          <strong>No hay una plantilla de diagrama activa para este centro.</strong>
          <p>La plantilla se puede asignar desde Configuraciones.</p>
        </div> : <>
          <div className="centro-topologia-meta">
            <div><strong>{consulta.plantilla.nombre}</strong><small>{origen}</small></div>
            <span><i className="fas fa-eye mr-1" aria-hidden="true" />Solo lectura</span>
          </div>
          <div className="centro-topologia-tabs" role="tablist" aria-label="Vistas del diagrama">
            <button type="button" role="tab" data-vista="general" id={`${tituloId}-tab-general`}
              aria-selected={vista === 'general'} aria-controls={`${tituloId}-panel-general`}
              tabIndex={vista === 'general' ? 0 : -1} onClick={() => setVista('general')} onKeyDown={navegarVistas}>
              <i className="fas fa-ship mr-2" aria-hidden="true" />Vista general del pont&oacute;n
            </button>
            <button type="button" role="tab" data-vista="topologia" id={`${tituloId}-tab-topologia`}
              aria-selected={vista === 'topologia'} aria-controls={`${tituloId}-panel-topologia`}
              tabIndex={vista === 'topologia' ? 0 : -1} onClick={() => setVista('topologia')} onKeyDown={navegarVistas}>
              <i className="fas fa-project-diagram mr-2" aria-hidden="true" />Topolog&iacute;a
            </button>
          </div>
          <div role="tabpanel" id={`${tituloId}-panel-general`} aria-labelledby={`${tituloId}-tab-general`}
            hidden={vista !== 'general'} tabIndex={0}>
            {vista === 'general' && <VistaGeneralViewer plantilla={consulta.plantilla} />}
          </div>
          <div role="tabpanel" id={`${tituloId}-panel-topologia`} aria-labelledby={`${tituloId}-tab-topologia`}
            hidden={vista !== 'topologia'} tabIndex={0}>
            {vista === 'topologia' && <DiagramaLogicoViewer plantilla={consulta.plantilla} />}
          </div>
        </>}
      </div>
      <footer className="centro-topologia-footer">
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cerrar</button>
      </footer>
    </section>
  </div>, document.body);
}
