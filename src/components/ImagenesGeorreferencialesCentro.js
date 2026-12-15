import { useEffect, useRef, useState } from 'react';
import { obtenerImagenesGeorreferenciales, guardarImagenesGeorreferenciales, obtenerImagenGeorreferencial } from '../api';
import VisorDocumentoCentro from './VisorDocumentoCentro';
import './ImagenesGeorreferencialesCentro.css';

function Miniatura({ centroId, imagen, archivo, posicion, onAbrir }) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState(false);
  const [intento, setIntento] = useState(0);
  const imagenId = imagen?.id_imagen;
  const version = imagen?.updated_at;
  useEffect(() => {
    let vigente = true, recurso;
    setUrl(''); setError(false);
    (async () => {
      try {
        const blob = archivo || await obtenerImagenGeorreferencial(centroId, imagenId);
        if (!vigente) return;
        if (!(blob instanceof Blob) || !blob.size || !/^image\/(jpeg|png|webp)$/i.test(blob.type)) throw new Error('Imagen invalida');
        recurso = URL.createObjectURL(blob);
        setUrl(recurso);
      } catch { if (vigente) setError(true); }
    })();
    return () => { vigente = false; if (recurso) URL.revokeObjectURL(recurso); };
  }, [centroId, imagenId, version, archivo, intento]);
  if (error) return <div className="geo-imagen__fallo" role="status">No se pudo cargar la imagen.
    <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setIntento((value) => value + 1)}>Reintentar imagen {posicion}</button></div>;
  if (!url) return <div className="geo-imagen__cargando" role="status">Cargando imagen...</div>;
  const contenido = <img src={url} alt={`Imagen georreferencial ${posicion}`} onError={() => setError(true)} />;
  if (!onAbrir) return <div className="geo-imagen__vista">{contenido}</div>;
  return <button type="button" className="geo-imagen__abrir" onClick={onAbrir} aria-label={`Ampliar imagen georreferencial ${posicion}`}>
    {contenido}
    <span><i className="fas fa-expand-alt" aria-hidden="true" /> Ampliar</span>
  </button>;
}

export default function ImagenesGeorreferencialesCentro({ centroId, editar = false, imagenes = [], onBusyChange, onSaved }) {
  const [registros, setRegistros] = useState([]);
  const [archivos, setArchivos] = useState({});
  const [eliminados, setEliminados] = useState([]);
  const [cargando, setCargando] = useState(editar);
  const [errorCarga, setErrorCarga] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [revision, setRevision] = useState(0);
  const [visor, setVisor] = useState(null);
  const enviando = useRef(false);
  useEffect(() => {
    if (!editar) return;
    let vigente = true;
    setCargando(true); setErrorCarga('');
    (async () => {
      try {
        const data = await obtenerImagenesGeorreferenciales(centroId);
        if (!Array.isArray(data) || data.some((i) => String(i.centro_id) !== String(centroId))) throw new Error('Respuesta invalida');
        if (vigente) setRegistros(data);
      } catch { if (vigente) setErrorCarga('No se pudieron consultar las imagenes. Reintenta antes de guardar.'); }
      finally { if (vigente) setCargando(false); }
    })();
    return () => { vigente = false; };
  }, [centroId, editar, revision]);
  const existentes = editar ? registros : imagenes;
  const visibles = existentes.filter((i) => !eliminados.includes(i.posicion));
  const cantidad = [1, 2].filter((p) => archivos[p] || visibles.some((i) => i.posicion === p)).length;
  if (!editar && !cantidad) return null;
  const elegir = (posicion, event) => {
    const archivo = event.target.files?.[0];
    event.target.value = '';
    if (!archivo) return;
    setAviso(''); setError('');
    if (!/\.(jpe?g|png|webp)$/i.test(archivo.name) || !archivo.size || archivo.size > 5 * 1024 * 1024) {
      setError('Adjunta una imagen JPG, PNG o WebP con contenido y de hasta 5 MB.'); return;
    }
    setArchivos((prev) => ({ ...prev, [posicion]: archivo }));
    setEliminados((prev) => prev.filter((p) => p !== posicion));
  };
  const guardar = async () => {
    if (enviando.current || cargando || errorCarga) return;
    enviando.current = true; setGuardando(true); setError(''); setAviso(''); onBusyChange?.(true);
    const data = new FormData();
    [1, 2].forEach((p) => {
      if (archivos[p]) data.append(`imagen_${p}`, archivos[p]);
      else if (eliminados.includes(p)) data.append(`eliminar_${p}`, '1');
    });
    try {
      const resultado = await guardarImagenesGeorreferenciales(centroId, data);
      setRegistros(resultado); setArchivos({}); setEliminados([]);
      setAviso('Imagenes guardadas. Ya estan disponibles en Consulta Centro.');
      try { await onSaved?.(); } catch { setAviso('Imagenes guardadas. Actualiza la pagina para renovar el resumen.'); }
    } catch (err) { setError(err.response?.data?.error || 'No se pudieron guardar las imagenes. Se mantienen tus cambios para reintentar.'); }
    finally { enviando.current = false; setGuardando(false); onBusyChange?.(false); }
  };
  return <section className={`geo-imagen ${editar ? 'geo-imagen--editor' : cantidad === 2 ? 'geo-imagen--doble' : ''}`} aria-label="Geo-referencia">
    <header className="geo-imagen__header"><span className="geo-imagen__icono"><i className="fas fa-map-marked-alt" aria-hidden="true" /></span>
      <div><h5>Geo-referencia</h5><small>{editar ? 'Hasta dos referencias visuales del centro. JPG, PNG o WebP. Maximo 5 MB por imagen.' : 'Referencia visual del centro'}</small></div>
      <span className="geo-imagen__contador">{cantidad}/2</span></header>
    {errorCarga && <div className="alert alert-warning" role="alert">{errorCarga} <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setRevision((v) => v + 1)}>Reintentar</button></div>}
    {error && <div className="alert alert-danger" role="alert">{error}</div>}
    {aviso && <p className="geo-imagen__aviso" role="status">{aviso}</p>}
    {cargando && <p role="status">Consultando imagenes...</p>}
    <fieldset disabled={guardando || cargando || !!errorCarga} className="geo-imagen__campos"><div className="geo-imagen__rejilla">
      {[1, 2].map((posicion) => {
        const imagen = visibles.find((i) => i.posicion === posicion), archivo = archivos[posicion];
        if (!editar && !imagen) return null;
        return <div className="geo-imagen__tarjeta" key={posicion}>
          {imagen || archivo ? <Miniatura centroId={centroId} posicion={posicion} imagen={imagen} archivo={archivo} onAbrir={editar ? () => setVisor({
            titulo: `Imagen georreferencial ${posicion}`, nombre: archivo?.name || imagen.nombre,
            cargar: archivo ? () => Promise.resolve(archivo) : () => obtenerImagenGeorreferencial(centroId, imagen.id_imagen),
          }) : undefined} /> : <div className="geo-imagen__vacia"><i className="fas fa-image" aria-hidden="true" /><span>Referencia {posicion}</span></div>}
          <div className="geo-imagen__pie"><span>Imagen {posicion}{archivo ? ' - Nueva' : ''}</span>
            {editar && <div className="geo-imagen__acciones"><label className="btn btn-sm btn-outline-primary mb-0" htmlFor={`geo-${centroId}-${posicion}`}>
              <i className="fas fa-paperclip mr-1" aria-hidden="true" />{imagen || archivo ? 'Cambiar' : 'Adjuntar'}</label>
              <input className="sr-only" id={`geo-${centroId}-${posicion}`} type="file" accept="image/jpeg,image/png,image/webp" aria-label={`Adjuntar imagen georreferencial ${posicion}`} onChange={(event) => elegir(posicion, event)} />
              {(imagen || archivo) && <button type="button" className="btn btn-sm btn-light" aria-label={`Quitar imagen ${posicion}`} onClick={() => {
                setArchivos((prev) => { const next = { ...prev }; delete next[posicion]; return next; });
                setEliminados((prev) => [...new Set([...prev, posicion])]); setAviso('');
              }}><i className="fas fa-times" aria-hidden="true" /></button>}
              {eliminados.includes(posicion) && registros.some((i) => i.posicion === posicion) && <button type="button" className="btn btn-sm btn-light" onClick={() => setEliminados((prev) => prev.filter((p) => p !== posicion))}>Deshacer</button>}
            </div>}
          </div>
        </div>;
      })}
    </div>
    {editar && <footer className="geo-imagen__footer"><span>Opcional. No reemplaza el acta de instalacion.</span><button type="button" className="btn btn-primary" disabled={!Object.keys(archivos).length && !eliminados.length} onClick={guardar}>
      {guardando ? 'Guardando imagenes...' : 'Guardar imagenes'}</button></footer>}
    </fieldset>
    {visor && <VisorDocumentoCentro documento={visor} onClose={() => setVisor(null)} />}
  </section>;
}
