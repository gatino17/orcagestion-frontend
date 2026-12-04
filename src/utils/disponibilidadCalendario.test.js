import { esActividadCancelada, etiquetaCancelaciones, tecnicoEnArmado } from './disponibilidadCalendario';

const armado = {
  tecnico_id: 43, tecnico: { id: 43, nombre: 'Jonathan Mora' },
  tecnicos_asignados: [{ id: 43, nombre: 'Jonathan Mora' }, { id: 44, nombre: 'Felipe Ortega' }]
};

test('reconoce al principal y a los apoyos aunque el ID principal sea diferente', () => {
  expect(tecnicoEnArmado(armado, 43, 'Jonathan Mora')).toBe(true);
  expect(tecnicoEnArmado(armado, '44', 'Felipe Ortega')).toBe(true);
  expect(tecnicoEnArmado(armado, 45, 'Franco Dinamarca')).toBe(false);
});

test('no confunde usuarios homonimos ni IDs de encargado con IDs de usuario', () => {
  expect(tecnicoEnArmado(armado, 1002, 'Felipe Ortega')).toBe(false);
  expect(tecnicoEnArmado(armado, 99, 'Jonathan Mora')).toBe(false);
});

test('datos antiguos sin IDs permiten coincidencia por nombre normalizado', () => {
  expect(tecnicoEnArmado({ tecnico_nombre: ' Jos\u00e9  Mora ' }, 43, 'jose mora')).toBe(true);
  expect(tecnicoEnArmado({ tecnicos_asignados: [{ nombre: ' Felipe Ortega ' }] }, 44, 'felipe ortega')).toBe(true);
  expect(tecnicoEnArmado(armado, null, 'felipe ortega')).toBe(true);
});

test('datos vacios o incompletos no asignan tecnicos por accidente', () => {
  expect(tecnicoEnArmado(null, null, '')).toBe(false);
  expect(tecnicoEnArmado({ tecnicos_asignados: [null] }, 44, 'Felipe')).toBe(false);
});

test.each(['Cancelado', ' CANCELADA ', 'anulado', 'Anulada'])('reconoce cancelaciones %s', (estado) => {
  expect(esActividadCancelada({ estado })).toBe(true);
});

test.each(['Finalizado', 'Pendiente', 'En progreso', undefined])('no trata %s como cancelacion', (estado) => {
  expect(esActividadCancelada({ estado })).toBe(false);
});

test('la cancelacion usa el tipo de actividad y no el armado vinculado ni el nombre', () => {
  expect(etiquetaCancelaciones([{ area: 'Instalacion', armado_id: 27, nombre_actividad: 'Armado Chidhuapi' }]))
    .toBe('Instalaci\u00f3n cancelada');
  expect(etiquetaCancelaciones([{ area: ' INSTALACI\u00d3N ' }])).toBe('Instalaci\u00f3n cancelada');
});

test('cada tipo conserva su etiqueta y los repetidos no se duplican', () => {
  expect(etiquetaCancelaciones([{ area: 'Instalacion' }, { area: 'Mantencion' }, { area: 'Instalacion' }]))
    .toBe('Instalaci\u00f3n cancelada / Mantenci\u00f3n cancelada');
  expect(etiquetaCancelaciones([{ area: 'Retiro' }])).toBe('Retiro cancelado');
  expect(etiquetaCancelaciones([{ area: 'Armado' }])).toBe('Armado cancelado');
});

test('sin tipo no inventa un armado cancelado', () => {
  expect(etiquetaCancelaciones([{ armado_id: 27 }])).toBe('Actividad cancelada');
  expect(etiquetaCancelaciones([])).toBe('');
  expect(etiquetaCancelaciones(null)).toBe('');
});
