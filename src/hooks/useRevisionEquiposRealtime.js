import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { API_BASE_URL } from '../api';

export default function useRevisionEquiposRealtime({ recargar, suspendido, ordenes, area }) {
  const actual = useRef();
  actual.current = { recargar, suspendido, ordenes, area };
  const reanudar = useRef(() => {});

  useEffect(() => {
    const base = String(API_BASE_URL || '').replace(/\/api\/?$/, '') || window.location.origin;
    const socket = io(base, {
      transports: process.env.REACT_APP_SOCKET_POLLING_ONLY === '1' ? ['polling'] : ['websocket', 'polling'],
      reconnection: true,
    });
    let pendiente = false;
    let ocupado = false;
    let activo = true;
    let timer;
    const programar = () => {
      if (!activo || !pendiente || ocupado || actual.current.suspendido || document.visibilityState === 'hidden') return;
      clearTimeout(timer);
      timer = setTimeout(async () => {
        if (!activo || actual.current.suspendido || document.visibilityState === 'hidden') return;
        pendiente = false;
        ocupado = true;
        try {
          await actual.current.recargar();
        } finally {
          ocupado = false;
          programar();
        }
      }, 200);
    };
    const invalidar = () => { pendiente = true; programar(); };
    const idsDeEquipos = () => new Set(actual.current.ordenes.flatMap((orden) =>
      (orden.detalles || []).map((detalle) => detalle.bodega_equipo_id).filter(Boolean)));
    const cambioRevision = (evento = {}) => {
      const { area: restringida, ordenes: actuales } = actual.current;
      // A newer order in another department can supersede one of our assets.
      if (restringida && evento.areas?.length && !evento.areas.includes(restringida)) {
        const ids = idsDeEquipos();
        const compartido = (evento.ids_bodega_equipo || []).some((id) => ids.has(id));
        const retiroCompartido = actuales.some((orden) => (orden.detalles || []).some((detalle) =>
          detalle.retiro_equipo_id && (evento.ids_retiro_equipo || []).includes(detalle.retiro_equipo_id)));
        const sinIdentificador = actuales.some((orden) => (orden.detalles || []).some((detalle) =>
          !detalle.bodega_equipo_id && !detalle.retiro_equipo_id));
        if (!compartido && !retiroCompartido && !sinIdentificador) return;
      }
      invalidar();
    };
    const cambioInventario = (evento = {}) => {
      const ids = idsDeEquipos();
      const afectados = [evento.id_bodega_equipo, ...(evento.ids_bodega_equipo || [])].filter(Boolean);
      if (afectados.some((id) => ids.has(id))) invalidar();
    };
    const desconectado = () => { pendiente = true; };
    reanudar.current = programar;
    socket.on('revision_updated', cambioRevision);
    socket.on('inventario_updated', cambioInventario);
    socket.on('connect', invalidar);
    socket.on('disconnect', desconectado);
    window.addEventListener('focus', programar);
    document.addEventListener('visibilitychange', programar);
    return () => {
      activo = false;
      clearTimeout(timer);
      reanudar.current = () => {};
      socket.off('revision_updated', cambioRevision);
      socket.off('inventario_updated', cambioInventario);
      socket.off('connect', invalidar);
      socket.off('disconnect', desconectado);
      socket.disconnect();
      window.removeEventListener('focus', programar);
      document.removeEventListener('visibilitychange', programar);
    };
  }, []);

  useEffect(() => { if (!suspendido) reanudar.current(); }, [suspendido]);
}
