import React from 'react';
import { obtenerRespaldoLevantamientoArmado } from '../api';
import { resolverDocumentoCentro } from '../utils/documentosCentro';
import './LevantamientoCentro.css';

export default function LevantamientoCentro({ levantamiento, fecha, onAbrir }) {
  const esArmado = levantamiento.origen === 'armado';
  const url = esArmado ? null : resolverDocumentoCentro(levantamiento.documento);
  const disponible = esArmado ? levantamiento.id_respaldo_armado != null : Boolean(url);
  const fechaTexto = fecha || 'Fecha no registrada';
  const fechaVisible = fechaTexto.charAt(0).toLocaleUpperCase('es-CL') + fechaTexto.slice(1);
  const nombre = levantamiento.nombre || (esArmado ? 'Respaldo del levantamiento' : 'Documento del levantamiento');
  const icono = levantamiento.tipo_documento === 'imagen' ? 'fa-image' : levantamiento.tipo_documento === 'pdf' ? 'fa-file-pdf' : 'fa-file-alt';
  const abrirArmado = () => onAbrir({ titulo: nombre, cargar: () => obtenerRespaldoLevantamientoArmado(levantamiento.id_respaldo_armado) });
  return (
    <article className="consulta-levantamiento" aria-label={`Levantamiento: ${fechaVisible}`}>
      <header className="consulta-levantamiento__cabecera">
        <span className="consulta-levantamiento__icono"><i className="fas fa-calendar-day" aria-hidden="true" /></span>
        <div className="consulta-levantamiento__fecha"><small>{esArmado ? 'Fecha del armado' : 'Fecha de levantamiento'}</small><strong>{fechaVisible}</strong></div>
        <span className={`consulta-levantamiento__origen${disponible ? '' : ' consulta-levantamiento__origen--pendiente'}`}>
          <i className={`fas ${disponible ? esArmado ? 'fa-box' : 'fa-file-upload' : 'fa-paperclip'}`} aria-hidden="true" />
          {disponible ? esArmado ? 'Desde Armado' : 'Manual' : 'Sin documento'}
        </span>
      </header>
      {disponible && <div className="consulta-levantamiento__documento">
        <span className="consulta-levantamiento__archivo"><i className={`fas ${icono}`} aria-hidden="true" /></span>
        <div className="consulta-levantamiento__detalle"><strong>{nombre}</strong>
          <small>{esArmado ? levantamiento.id_armado != null ? `Respaldo de armado #${levantamiento.id_armado}` : 'Respaldo desde Armado'
            : levantamiento.id_levantamiento ? `Registro #${levantamiento.id_levantamiento}` : 'Documento adjunto'}</small>
        </div>
        {esArmado ? <button type="button" onClick={abrirArmado}><i className="fas fa-eye" aria-hidden="true" /> Ver documento</button>
          : <a href={url} onClick={event => { event.preventDefault(); onAbrir({ titulo: 'Documento de levantamiento', url }); }}>
            <i className="fas fa-eye" aria-hidden="true" /> Ver documento
          </a>}
      </div>}
      {levantamiento.observacion && <p className="consulta-levantamiento__observacion">{levantamiento.observacion}</p>}
    </article>
  );
}
