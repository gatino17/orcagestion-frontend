import { centroExistiaEnMes } from './centroExistiaEnMes';

test.each([
  [{ created_at: '2026-12-16T12:00:00Z' }, 2026, 10, false],
  [{ created_at: '2026-12-16T12:00:00Z' }, 2026, 11, true],
  [{ created_at: '2027-01-01T12:00:00Z' }, 2026, 11, false],
  [{ created_at: '2026-12-16T12:00:00Z' }, 2027, 0, true],
  [{ fecha_activacion: '2026-12-01', fecha_instalacion: '2026-10-01', created_at: '2026-09-01' }, 2026, 10, false],
  [{ fecha_instalacion: '2026-12-31', created_at: '2026-10-01' }, 2026, 10, false],
  [{ fecha_instalacion: '2026-12-31' }, 2026, 11, true],
  [{ fecha_activacion: '2026-02-01', created_at: '2026-12-16' }, 2026, 10, true],
  [{ fecha_instalacion: '2026-02-01', created_at: '2026-12-16' }, 2026, 10, true],
  [{ fecha_activacion: '2026-09-07', fecha_primer_soporte: '2025-02-19' }, 2026, 3, true],
  [{ fecha_instalacion: '2026-08-21', fecha_primer_soporte: '2025-02-19' }, 2026, 3, true],
  [{ fecha_instalacion: '2026-08-21', fecha_primer_soporte: 'invalida' }, 2026, 3, false],
  [{ fecha_instalacion: '2026-08-21', fecha_primer_soporte: '2026-10-01' }, 2026, 7, true],
  [{ fecha_activacion: 'invalida', fecha_instalacion: '2026-12-01' }, 2026, 10, false],
  [{ fecha_activacion: '2026-02-30', created_at: '2026-12-16' }, 2026, 10, false],
  [{ fecha_instalacion: 'Tue, 01 Dec 2026 00:00:00 GMT' }, 2026, 10, false],
  [{ fecha_instalacion: 'Tue, 01 Dec 2026 00:00:00 GMT' }, 2026, 11, true],
  [{ created_at: '2026-12-01T02:59:59Z' }, 2026, 10, true],
  [{ created_at: '2026-12-01T03:00:00Z' }, 2026, 10, false],
  [{ created_at: 'Tue, 01 Dec 2026 02:59:59 GMT' }, 2026, 10, true],
  [{ created_at: '2026-12-01T02:59:59' }, 2026, 10, true],
  [{}, 2026, 10, true],
  [{ fecha_activacion: 'invalida', created_at: 'invalida' }, 2026, 10, true],
])('aplica el periodo de incorporacion: %j, %s/%s => %s', (centro, anio, mes, esperado) => {
  expect(centroExistiaEnMes(centro, anio, mes)).toBe(esperado);
});

test.each([[2026, 12], [2026, -1], ['invalido', 1], [2026, 'invalido']])('rechaza el periodo invalido %s/%s', (anio, mes) => {
  expect(centroExistiaEnMes({}, anio, mes)).toBe(false);
});
