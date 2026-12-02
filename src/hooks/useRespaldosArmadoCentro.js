import { useCallback, useEffect, useState } from 'react';
import { obtenerLevantamientosActas } from '../api';

const inicial = (centroId) => ({ centroId, estado: centroId ? 'cargando' : 'inactivo', documentos: [], confirmado: false });

export default function useRespaldosArmadoCentro(centroId) {
  const [datos, setDatos] = useState(() => inicial(null));
  const [revision, setRevision] = useState(0);
  const recargar = useCallback(() => setRevision((valor) => valor + 1), []);

  useEffect(() => {
    if (!centroId) return undefined;
    let vigente = true;
    setDatos((anterior) => anterior.centroId === centroId
      ? { ...anterior, estado: 'cargando' } : inicial(centroId));
    const cargar = async () => {
      try {
        // Misma fuente autenticada que usa Levantamientos en Registros Documentos.
        const lista = await obtenerLevantamientosActas(centroId);
        if (!Array.isArray(lista)) throw new Error('Listado de respaldos invalido.');
        const documentos = [...new Map(lista
          .filter((doc) => doc && doc.origen === 'armado' && doc.id_respaldo_armado != null
            && String(doc.centro_id) === String(centroId))
          .map((doc) => [String(doc.id_respaldo_armado), doc])).values()];
        if (vigente) setDatos({ centroId, estado: 'listo', documentos, confirmado: true });
      } catch {
        if (vigente) setDatos((anterior) => ({ ...anterior, estado: 'error' }));
      }
    };
    cargar();
    return () => { vigente = false; };
  }, [centroId, revision]);

  return { ...(datos.centroId === centroId ? datos : inicial(centroId)), recargar };
}
