import { centroActivoEnMes } from './centroActivoEnMes';

const centro = { nombre: 'Centro historico', estado: 'activo', fecha_activacion: '2025-01-01' };

test.each([
  [{}, 2026, 3, true],
  [{ estado: 'cese', fecha_termino: '2026-09-01' }, 2026, 3, true],
  [{ estado: 'cese', fecha_cese: '2026-04-15' }, 2026, 3, true],
  [{ estado: 'cese', fecha_cese: '2026-04-01' }, 2026, 3, true],
  [{ estado: 'cese', fecha_cese: '2026-04-15' }, 2026, 4, false],
  [{ estado: 'cese', fecha_termino: '2025-12-31' }, 2026, 0, false],
  [{ estado: 'cese', fecha_termino: '2025-12-31' }, 2025, 11, true],
  [{ estado: 'cese' }, 2026, 3, false],
  [{ estado: 'cese', fecha_termino: 'invalida' }, 2026, 3, false],
  [{ estado: 'cese', fecha_cese: 'invalida', fecha_termino: '2026-09-01' }, 2026, 3, true],
  [{ estado: 'inactivo', fecha_termino: '2026-09-01' }, 2026, 3, true],
  [{ activo: false, fecha_termino: '2026-09-01' }, 2026, 3, true],
  [{ en_cese: true, fecha_termino: '2026-09-01' }, 2026, 3, true],
  [{ fecha_termino: '2025-12-31' }, 2026, 3, true],
  [{ fecha_cese: '2025-12-31' }, 2026, 3, true],
  [{ fecha_activacion: '2026-12-01' }, 2026, 10, false],
  [{ fecha_activacion: '2026-12-01', fecha_primer_soporte: '2025-02-19' }, 2026, 3, true],
  [{ estado: 'cese', fecha_activacion: '2026-12-01', fecha_termino: '2027-02-01' }, 2026, 10, false],
  [{ es_central: true }, 2026, 3, false],
  [{ nombre: 'Central cliente' }, 2026, 3, false],
  [{ estado: 'cese', es_central: true, fecha_cese: '2026-09-01' }, 2026, 3, false],
  [{ estado: 'retirado', fecha_termino: '2026-09-01' }, 2026, 3, false],
  [{ estado: 'baja' }, 2026, 3, false],
  [{ retirado: true }, 2026, 3, false],
  [{ estado: 'traslado' }, 2026, 3, false],
])('considera el periodo activo: %j en %s/%s => %s', (extra, anio, mes, esperado) => {
  expect(centroActivoEnMes({ ...centro, ...extra }, anio, mes)).toBe(esperado);
});

test.each([[2026, 5, true], [2026, 6, true], [2026, 7, true], [2026, 8, false]])(
  'Costa Pucheguin se evalua segun su cese en %s/%s => %s', (anio, mes, esperado) => {
    expect(centroActivoEnMes({ nombre: 'Costa Pucheguin', estado: 'cese',
      fecha_instalacion: '2025-06-16', fecha_cese: '2026-08-21', fecha_termino: null }, anio, mes)).toBe(esperado);
  }
);
