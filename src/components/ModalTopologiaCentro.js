import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { resolverPlantillaDiagrama } from '../api';
import DiagramaLogicoViewer from './DiagramaLogicoViewer';
import './ModalTopologiaCentro.css';

export default function ModalTopologiaCentro({ centroId, nombreCentro, onClose }) {
  const [consulta, setConsulta] = useState({ cargando: true, plantilla: null, origen: null, error: '' });
  const [intento, setIntento] = useState(0);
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
    setConsulta({ cargando: true, plantilla: null, origen: null, error: '' });
    const cargar = async () => {
      try {
        if (!centroId) throw new Error('Selecciona un centro para ver su conexion.');
        const respuesta = await resolverPlantillaDiagrama({ centroId });
        if (vigente) setConsulta({
          cargando: false, plantilla: respuesta?.plantilla || null, origen: respuesta?.origen || null, error: ''
        });
      } catch (error) {
        if (vigente) setConsulta({
          cargando: false, plantilla: null, origen: null,
          error: error?.response?.data?.error || 'No se pudo cargar la conexion del centro. Intenta nuevamente.'
        });
      }
    };
    cargar();
    return () => { vigente = false; };
  }, [centroId, intento]);

  const origen = consulta.origen === 'centro' ? 'Plantilla del centro'
    : consulta.origen === 'cliente' ? 'Plantilla del cliente' : 'Plantilla general';

  return createPortal(<div className="centro-topologia-overlay" onClick={(event) => {
    if (event.target === event.currentTarget) onClose();
  }}>
    <section className="centro-topologia-modal" role="dialog" aria-modal="true" aria-labelledby={tituloId} ref={dialogo}>
      <header className="centro-topologia-header">
        <div>
          <small>TOPOLOGIA DEL CENTRO</small>
          <h5 id={tituloId}>{`Conexi\u00f3n de ${nombreCentro || 'centro seleccionado'}`}</h5>
        </div>
        <button type="button" className="btn btn-light" aria-label="Cerrar topologia" onClick={onClose}>&times;</button>
      </header>
      <div className="centro-topologia-body">
        {consulta.cargando ? <div className="centro-topologia-status" role="status">
          <i className="fas fa-spinner fa-spin" aria-hidden="true" />Cargando conexion del centro...
        </div> : consulta.error ? <div className="centro-topologia-status" role="alert">
          <i className="fas fa-exclamation-circle text-danger" aria-hidden="true" />
          <p>{consulta.error}</p>
          <button type="button" className="btn btn-outline-primary btn-sm" onClick={() => setIntento((valor) => valor + 1)}>Reintentar</button>
        </div> : !consulta.plantilla ? <div className="centro-topologia-status" role="status">
          <i className="fas fa-project-diagram" aria-hidden="true" />
          <strong>No hay una plantilla de conexion activa para este centro.</strong>
          <p>La plantilla se puede asignar desde Configuraciones.</p>
        </div> : <>
          <div className="centro-topologia-meta">
            <div><strong>{consulta.plantilla.nombre}</strong><small>{origen}</small></div>
            <span><i className="fas fa-eye mr-1" aria-hidden="true" />Solo lectura</span>
          </div>
          <DiagramaLogicoViewer plantilla={consulta.plantilla} />
        </>}
      </div>
      <footer className="centro-topologia-footer">
        <button type="button" className="btn btn-secondary" onClick={onClose}>Cerrar</button>
      </footer>
    </section>
  </div>, document.body);
}
