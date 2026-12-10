import { detalleListoParaEntrega, obtenerDisponiblesRevision, obtenerEntregasRevisionEnBodega, ordenListaParaEntrega } from './revisionDisponibles';
import { obtenerReservasPorTrabajoRevision } from './revisionDisponibles';

const detalle = (id, cambios = {}) => ({ id_revision_detalle: id, equipo_nombre: 'PC', numero_serie: `SERIE${id}`, resultado: 'operativo', disponible_bodega: false, ...cambios });
const orden = (id, detalles, cambios = {}) => ({ id_revision_orden: id, estado: 'cerrado', area: 'pc', detalles, ...cambios });

test('agrupa reservas por tipo e id sin juntar trabajos del mismo centro', () => {
  const reserva = (id, tipo, destino) => ({ id_reserva: id, tipo, destino_id: destino, centro: 'Centro A' });
  const mapa = obtenerReservasPorTrabajoRevision([orden(1, [detalle(1, { reserva: reserva(1, 'armado', 27) }),
    detalle(2, { reserva: reserva(2, 'mantencion', 27) }), detalle(3, { reserva: reserva(3, 'armado', 28) })])]);
  expect(mapa.get('armado:27').map((r) => r.reserva.id_reserva)).toEqual([1]);
  expect(mapa.get('mantencion:27').map((r) => r.reserva.id_reserva)).toEqual([2]);
  expect(mapa.get('armado:28').map((r) => r.reserva.id_reserva)).toEqual([3]);
});

test('cuenta cada reserva una vez y conserva la ubicacion de la revision mas reciente', () => {
  const reserva = { id_reserva: 7, tipo: 'armado', destino_id: 27 };
  const mapa = obtenerReservasPorTrabajoRevision([orden(1, [detalle(1, { reserva })]),
    orden(2, [detalle(2, { reserva, disponible_bodega: true })])]);
  expect(mapa.get('armado:27')).toHaveLength(1);
  expect(mapa.get('armado:27')[0].detalle.disponible_bodega).toBe(true);
});

test('omite reservas canceladas o sin identificacion del destino', () => {
  const mapa = obtenerReservasPorTrabajoRevision([orden(1, [detalle(1), detalle(2, { reserva: { id_reserva: 7, tipo: 'armado' } }),
    detalle(3, { reserva: { id_reserva: 8, tipo: 'mantencion', destino_id: 1239, estado: 'cancelado' } })])]);
  expect(mapa.size).toBe(0);
});

test('la marca del backend impide ofrecer un equipo con revision posterior no visible para su departamento', () => {
  const equipo = detalle(1, { tiene_revision_posterior: true });
  expect(detalleListoParaEntrega(orden(1, [equipo]), equipo)).toBe(false);
  expect(obtenerDisponiblesRevision([orden(1, [equipo])])).toEqual([]);
  expect(obtenerEntregasRevisionEnBodega([orden(1, [{ ...equipo, disponible_bodega: true }])])).toEqual([]);
});

test.each(['asignado_armado', 'asignado_tecnico'])('una entrega historica no aparece en bodega si esta %s', (estado_asignacion) => {
  const equipo = detalle(15, { numero_serie: '241050016', bodega_equipo_id: 5, disponible_bodega: true, estado_asignacion });
  expect(obtenerEntregasRevisionEnBodega([orden(12, [equipo])])).toEqual([]);
  expect(equipo.disponible_bodega).toBe(true);
});

test('resumen de entregas conserva los equipos entregados que siguen en bodega', () => {
  const equipos = [detalle(1, { disponible_bodega: true, estado_asignacion: 'en_bodega' }), detalle(2, { estado_asignacion: 'en_bodega' })];
  expect(obtenerEntregasRevisionEnBodega([orden(1, equipos)]).map((r) => r.detalle.id_revision_detalle)).toEqual([1]);
});

test('otra revision posterior excluye la entrega anterior aunque pertenezca a otro departamento', () => {
  const primera = orden(1, [detalle(1, { numero_serie: 'MISMA', disponible_bodega: true, estado_asignacion: 'en_bodega' })]);
  const posterior = orden(2, [detalle(2, { numero_serie: 'MISMA' })], { area: 'energia', estado: 'en_revision' });
  expect(obtenerEntregasRevisionEnBodega([primera, posterior])).toEqual([]);
});

test('entregas repetidas de la misma unidad se cuentan una sola vez', () => {
  const primera = orden(1, [detalle(1, { numero_serie: 'MISMA', disponible_bodega: true })]);
  const posterior = orden(2, [detalle(2, { numero_serie: 'MISMA', disponible_bodega: true })]);
  expect(obtenerEntregasRevisionEnBodega([primera, posterior]).map((r) => r.orden.id_revision_orden)).toEqual([2]);
});

test('solo cuenta equipos operativos de ordenes finalizadas y no devueltos', () => {
  const datos = [orden(1, [detalle(1), detalle(2, { resultado: 'no_operativo' }), detalle(3, { disponible_bodega: true }), detalle(4, { resultado: 'requiere_repuesto' })]),
    orden(2, [detalle(5)], { estado: 'en_revision' }), orden(3, [detalle(6)], { estado: 'anulado' })];
  expect(obtenerDisponiblesRevision(datos).map((r) => r.detalle.id_revision_detalle)).toEqual([1]);
});
test.each(['asignado_tecnico', 'asignado_armado'])('no ofrece equipos ya asignados: %s', (estado_asignacion) => {
  expect(detalleListoParaEntrega(orden(1, []), detalle(1, { estado_asignacion }))).toBe(false);
});
test('acepta equipos de retiros sin registro manual de bodega y conserva la serie', () => {
  expect(obtenerDisponiblesRevision([orden(1, [detalle(1, { numero_serie: '00123', retiro_equipo_id: 5 })])])[0].detalle.numero_serie).toBe('00123');
});
test('no duplica una serie que tiene mas de una revision', () => {
  const datos = [orden(1, [detalle(1, { numero_serie: ' A ' })]), orden(2, [detalle(2, { numero_serie: 'a' })])];
  expect(obtenerDisponiblesRevision(datos).map((r) => r.orden.id_revision_orden)).toEqual([2]);
});
test.each(['en_revision', 'anulado'])('una revision posterior %s impide ofrecer un resultado antiguo', (estado) => {
  expect(obtenerDisponiblesRevision([orden(1, [detalle(1, { bodega_equipo_id: 10 })]), orden(2, [detalle(2, { bodega_equipo_id: 10 })], { estado })])).toEqual([]);
});
test('una entrega posterior oculta una disponibilidad antigua sin modificar datos originales', () => {
  const datos = [orden(1, [detalle(1, { retiro_equipo_id: 9 })]), orden(2, [detalle(2, { retiro_equipo_id: 9, disponible_bodega: true })])];
  const antes = JSON.stringify(datos);
  expect(obtenerDisponiblesRevision(datos)).toEqual([]);
  expect(JSON.stringify(datos)).toBe(antes);
});
test('una orden mixta permanece en revision, una completamente lista pasa a disponibles', () => {
  expect(ordenListaParaEntrega(orden(1, [detalle(1), detalle(2, { resultado: 'no_operativo' })]))).toBe(false);
  expect(ordenListaParaEntrega(orden(1, [detalle(1), detalle(2, { disponible_bodega: true })]))).toBe(true);
  expect(ordenListaParaEntrega(orden(1, []))).toBe(false);
  expect(ordenListaParaEntrega(orden(1, [detalle(1, { disponible_bodega: true })]))).toBe(false);
});
