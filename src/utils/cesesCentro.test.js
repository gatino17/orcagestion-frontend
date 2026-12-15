import { agruparCesesCentro } from './cesesCentro';

jest.mock('../api', () => ({ API_BASE_URL: 'https://orca.example/api' }));

test('une el cese automatico y el respaldo manual del mismo dia sin modificar los registros', () => {
  const registros = [{ id_cese: 53, fecha_cese: '2026-12-15', documento: null },
    { id_cese: 54, fecha_cese: 'Tue, 15 Dec 2026 00:00:00 GMT', documento: '/api/filtro/documento/Ceses/54' }];
  const original = JSON.stringify(registros);
  expect(agruparCesesCentro(registros)).toEqual([{
    historial_key: '2026-12-15', fecha_cese: '2026-12-15', registros: [53, 54],
    documentos: [{ id_cese: 54, url: 'https://orca.example/api/filtro/documento/Ceses/54' }],
  }]);
  expect(JSON.stringify(registros)).toBe(original);
});

test('conserva todos los documentos distintos de un mismo dia sin repetir enlaces equivalentes', () => {
  const resultado = agruparCesesCentro([
    { id_cese: 54, fecha_cese: '2026-12-15', documento: 'http://localhost:5000/api/filtro/documento/Ceses/54' },
    { id_cese: 54, fecha_cese: '2026-12-15', documento: '/api/filtro/documento/Ceses/54' },
    { id_cese: 55, fecha_cese: '2026-12-15', documento: '/api/filtro/documento/Ceses/55' },
  ]);
  expect(resultado[0].documentos.map(item => item.id_cese)).toEqual([54, 55]);
});

test('no presta un documento de otra fecha y ordena los ceses mas recientes primero', () => {
  const resultado = agruparCesesCentro([
    { id_cese: 1, fecha_cese: '2026-11-01', documento: '/api/filtro/documento/Ceses/1' },
    { id_cese: 2, fecha_cese: '2026-12-15', documento: null },
  ]);
  expect(resultado[0].fecha_cese).toBe('2026-12-15');
  expect(resultado[0].documentos).toEqual([]);
  expect(resultado[1].documentos).toHaveLength(1);
});

test('los registros sin fecha valida permanecen separados', () => {
  const resultado = agruparCesesCentro([{ id_cese: 1 }, { id_cese: 2, fecha_cese: 'invalida' }]);
  expect(resultado).toHaveLength(2);
  expect(new Set(resultado.map(item => item.historial_key)).size).toBe(2);
});

test('un documento vacio no se marca disponible', () => {
  expect(agruparCesesCentro([{ fecha_cese: '2026-12-15', documento: '  ' }])[0].documentos).toEqual([]);
  expect(agruparCesesCentro()).toEqual([]);
});
