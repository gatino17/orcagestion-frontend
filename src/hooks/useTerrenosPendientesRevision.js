import { useCallback, useEffect, useRef, useState } from 'react';
import { obtenerTerrenosPendientesRevision } from '../api';

export default function useTerrenosPendientesRevision(activo) {
  return useBandejaRevision(activo, obtenerTerrenosPendientesRevision,
    'No se pudieron consultar las mantenciones pendientes. Los equipos siguen disponibles para consulta.');
}

export function useBandejaRevision(activo, obtener, mensajeError) {
  const [casos, setCasos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const vigente = useRef(false);
  const cargado = useRef(false);
  const consulta = useRef(null);
  const pendiente = useRef(false);
  useEffect(() => { vigente.current = true; return () => { vigente.current = false; }; }, []);

  const actualizar = useCallback(async () => {
    if (consulta.current) { pendiente.current = true; return consulta.current; }
    const cargar = async () => {
      do {
        pendiente.current = false;
        try {
          const datos = await obtener();
          if (!Array.isArray(datos)) throw new Error('Respuesta invalida');
          if (!vigente.current) return;
          setCasos((prev) => JSON.stringify(prev) === JSON.stringify(datos) ? prev : datos);
          setError('');
        } catch {
          if (vigente.current) setError(mensajeError);
        } finally {
          if (vigente.current) { cargado.current = true; setLoading(false); }
        }
      } while (pendiente.current && vigente.current);
    };
    if (!cargado.current) setLoading(true);
    consulta.current = cargar();
    try { await consulta.current; } finally { consulta.current = null; }
  }, [obtener, mensajeError]);

  useEffect(() => { if (activo) actualizar(); }, [activo, actualizar]);
  return { casos, loading, error, actualizar };
}
