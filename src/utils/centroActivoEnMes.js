import { centroExistiaEnMes, mesDeFecha } from './centroExistiaEnMes';

const estadoCentro = centro => String(centro?.estado || centro?.status || '').toLowerCase().trim();
const enCese = centro => {
  const estado = estadoCentro(centro);
  return estado.includes('cese') || estado.includes('inactivo') || centro?.activo === false || centro?.en_cese === true;
};

const esCentral = centro => {
  const flag = String(centro?.es_central ?? '').toLowerCase().trim();
  if (['true', '1', 'si', 's\u00ed'].includes(flag)) return true;
  return ['nombre', 'tipo', 'tipo_centro', 'categoria', 'categoria_centro', 'clasificacion']
    .some(campo => String(centro?.[campo] || '').toLowerCase().includes('central'));
};

export const centroActivoEnMes = (centro, anio, mes) => {
  const estado = estadoCentro(centro);
  if (esCentral(centro) || estado.includes('retir') || estado.includes('baja') || centro?.retirado === true) return false;
  if (!centroExistiaEnMes(centro, anio, mes)) return false;
  if (enCese(centro)) {
    const fin = mesDeFecha(centro?.fecha_cese) ?? mesDeFecha(centro?.fecha_termino);
    // Incluye el mes del cese porque el centro opero parte de ese periodo.
    return fin !== null && fin >= Number(anio) * 12 + Number(mes);
  }
  return !estado || estado.includes('activo') || estado.includes('operativo');
};
