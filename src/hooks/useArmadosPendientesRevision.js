import { obtenerArmadosPendientesRevision } from '../api';
import { useBandejaRevision } from './useTerrenosPendientesRevision';

export default function useArmadosPendientesRevision(activo) {
  const { casos, ...consulta } = useBandejaRevision(activo, obtenerArmadosPendientesRevision,
    'No se pudieron consultar los armados pendientes. Los equipos siguen disponibles para consulta.');
  return { armados: casos, ...consulta };
}
