import React, { useEffect, useRef, useState } from 'react';
import './ZoomDiagrama.css';

const ZoomDiagrama = ({ children, dimensiones, anchoMinimo = 980, reiniciarKey, className = '' }) => {
  const contenedor = useRef(null);
  const [ancho, setAncho] = useState(0);
  const [zoom, setZoom] = useState(1);
  useEffect(() => {
    const elemento = contenedor.current;
    const medir = () => setAncho(elemento.clientWidth);
    medir();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(medir);
    observer?.observe(elemento);
    window.addEventListener('resize', medir);
    return () => { observer?.disconnect(); window.removeEventListener('resize', medir); };
  }, []);
  useEffect(() => { setZoom(1); }, [reiniciarKey]);
  const anchoLienzo = dimensiones?.ancho || Math.max(ancho, anchoMinimo) || 980;
  const altoLienzo = dimensiones?.alto || 420;
  const anchoVista = anchoLienzo * zoom;
  const altoVista = altoLienzo * zoom;
  const lienzo = React.Children.only(children);
  // Cambia el espacio de coordenadas, no la escala de los iconos y textos.
  const lienzoVisible = React.cloneElement(lienzo, {
    style: { ...lienzo.props.style, width: anchoVista, minWidth: 0, height: altoVista, minHeight: 0, transition: 'none' },
  });
  const cambiarZoom = paso => setZoom(actual => Math.max(0.25, Math.min(2, Number((actual + paso).toFixed(2)))));
  return (
    <div className="zoom-diagrama">
      <div className="zoom-diagrama-controles" role="group" aria-label="Zoom del diagrama">
        <button type="button" aria-label="Alejar diagrama" title="Alejar" disabled={zoom <= 0.25} onClick={() => cambiarZoom(-0.25)}><i className="fas fa-search-minus" aria-hidden="true" /></button>
        <button type="button" aria-label="Restablecer zoom al 100%" title="Volver al 100%" onClick={() => setZoom(1)}>{Math.round(zoom * 100)}%</button>
        <button type="button" aria-label="Acercar diagrama" title="Acercar" disabled={zoom >= 2} onClick={() => cambiarZoom(0.25)}><i className="fas fa-search-plus" aria-hidden="true" /></button>
      </div>
      <div className={`zoom-diagrama-ventana ${className}`} ref={contenedor}>
        <div className="zoom-diagrama-espacio" style={{ width: anchoVista, height: altoVista }}>
          <div className="zoom-diagrama-contenido" style={{ width: anchoVista, height: altoVista }}>{lienzoVisible}</div>
        </div>
      </div>
    </div>
  );
};

export default ZoomDiagrama;
