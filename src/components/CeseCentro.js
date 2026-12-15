import React from 'react';
import './CeseCentro.css';

export default function CeseCentro({ cese, fecha, onAbrir }) {
  const tieneDocumento = cese.documentos.length > 0;
  const fechaTexto = fecha || 'Fecha no registrada';
  const fechaVisible = fechaTexto.charAt(0).toLocaleUpperCase('es-CL') + fechaTexto.slice(1);
  return (
    <article className="consulta-cese" aria-label={`Cese: ${fechaVisible}`}>
      <header className="consulta-cese__cabecera">
        <span className="consulta-cese__icono"><i className="fas fa-calendar-day" aria-hidden="true" /></span>
        <div className="consulta-cese__fecha"><small>Fecha de cese</small><strong>{fechaVisible}</strong></div>
        {!tieneDocumento && <span className="consulta-cese__estado consulta-cese__estado--pendiente">
          <i className="fas fa-paperclip" aria-hidden="true" /> Sin documento
        </span>}
      </header>
      {tieneDocumento ? (
        <div className="consulta-cese__documentos">
          {cese.documentos.map(documento => (
            <div className="consulta-cese__documento" key={documento.url}>
              <span className="consulta-cese__archivo"><i className="fas fa-file-alt" aria-hidden="true" /></span>
              <div><strong>Respaldo del cese</strong><small>{documento.id_cese ? `Registro #${documento.id_cese}` : 'Documento adjunto'}</small></div>
              <a href={documento.url} aria-label={cese.documentos.length > 1 ? `Ver documento de cese #${documento.id_cese}` : 'Ver documento de cese'}
                onClick={event => { event.preventDefault(); onAbrir({ titulo: 'Documento de cese', url: documento.url }); }}>
                <i className="fas fa-eye" aria-hidden="true" /> Ver documento
              </a>
            </div>
          ))}
        </div>
      ) : null}
      {cese.registros.length > 1 && <small className="consulta-cese__agrupados"><i className="fas fa-layer-group" aria-hidden="true" /> {cese.registros.length} registros de la misma fecha</small>}
    </article>
  );
}
