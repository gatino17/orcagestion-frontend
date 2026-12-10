import { act, renderHook } from '@testing-library/react';
import { io } from 'socket.io-client';
import useRevisionEquiposRealtime from './useRevisionEquiposRealtime';

const mockEventos = new Map();
const mockSocket = {
  on: jest.fn((nombre, handler) => mockEventos.set(nombre, handler)),
  off: jest.fn((nombre) => mockEventos.delete(nombre)), disconnect: jest.fn(),
};
jest.mock('socket.io-client', () => ({ io: jest.fn(() => mockSocket) }));
jest.mock('../api', () => ({ API_BASE_URL: 'http://localhost:5000/api' }));
const avanzar = async () => { await act(async () => { jest.advanceTimersByTime(200); }); };
const emitir = (nombre, payload) => act(() => { mockEventos.get(nombre)(payload); });
const props = (extras = {}) => ({ recargar: jest.fn().mockResolvedValue(), suspendido: false,
  ordenes: [{ detalles: [{ bodega_equipo_id: 7, retiro_equipo_id: 4 }] }], area: '', ...extras });

beforeEach(() => {
  jest.clearAllMocks(); mockEventos.clear(); jest.useFakeTimers();
  io.mockReturnValue(mockSocket);
  mockSocket.on.mockImplementation((nombre, handler) => mockEventos.set(nombre, handler));
  mockSocket.off.mockImplementation((nombre) => mockEventos.delete(nombre));
});
afterEach(() => { jest.useRealTimers(); });

test('usa el mismo servidor de la API y no consulta por tiempo ni foco', async () => {
  const datos = props();
  renderHook(() => useRevisionEquiposRealtime(datos));
  expect(io).toHaveBeenCalledWith('http://localhost:5000', expect.any(Object));
  act(() => { window.dispatchEvent(new Event('focus')); jest.advanceTimersByTime(300000); });
  expect(datos.recargar).not.toHaveBeenCalled();
});

test('agrupa avisos consecutivos en una sola consulta', async () => {
  const datos = props(); renderHook(() => useRevisionEquiposRealtime(datos));
  for (let i = 0; i < 5; i++) emitir('revision_updated', { areas: ['pc'] });
  await avanzar(); expect(datos.recargar).toHaveBeenCalledTimes(1);
});

test('solo cambios de inventario de equipos vinculados actualizan revision', async () => {
  const datos = props(); renderHook(() => useRevisionEquiposRealtime(datos));
  emitir('inventario_updated', { tipo: 'toma_creada', id_toma: 7 });
  emitir('inventario_updated', { id_bodega_equipo: 99 });
  await avanzar(); expect(datos.recargar).not.toHaveBeenCalled();
  emitir('inventario_updated', { ids_bodega_equipo: [5, 7] });
  await avanzar(); expect(datos.recargar).toHaveBeenCalledTimes(1);
});

test('Energia ignora cambios ajenos salvo que afecten uno de sus equipos', async () => {
  const datos = props({ area: 'energia' }); renderHook(() => useRevisionEquiposRealtime(datos));
  emitir('revision_updated', { areas: ['pc'], ids_bodega_equipo: [99] });
  await avanzar(); expect(datos.recargar).not.toHaveBeenCalled();
  emitir('revision_updated', { areas: ['pc'], ids_bodega_equipo: [7] });
  await avanzar(); expect(datos.recargar).toHaveBeenCalledTimes(1);
  emitir('revision_updated', { areas: ['pc'], ids_retiro_equipo: [4] });
  await avanzar(); expect(datos.recargar).toHaveBeenCalledTimes(2);
  emitir('revision_updated', { areas: ['pc', 'energia'] });
  await avanzar(); expect(datos.recargar).toHaveBeenCalledTimes(3);
});

test('conserva cambios recibidos durante una edicion y los aplica una vez al cerrarla', async () => {
  const datos = props({ suspendido: true });
  const { rerender } = renderHook((valor) => useRevisionEquiposRealtime(valor), { initialProps: datos });
  emitir('revision_updated', {}); emitir('revision_updated', {});
  await avanzar(); expect(datos.recargar).not.toHaveBeenCalled();
  rerender({ ...datos, suspendido: false });
  await avanzar(); expect(datos.recargar).toHaveBeenCalledTimes(1);
});

test('espera al regresar a una pestana oculta solo si hubo cambios', async () => {
  const datos = props(); renderHook(() => useRevisionEquiposRealtime(datos));
  const original = Object.getOwnPropertyDescriptor(document, 'visibilityState');
  try {
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    emitir('revision_updated', {}); await avanzar();
    expect(datos.recargar).not.toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await avanzar(); expect(datos.recargar).toHaveBeenCalledTimes(1);
    act(() => { document.dispatchEvent(new Event('visibilitychange')); });
    await avanzar(); expect(datos.recargar).toHaveBeenCalledTimes(1);
  } finally {
    if (original) Object.defineProperty(document, 'visibilityState', original);
    else delete document.visibilityState;
  }
});

test('una reconexion recupera cambios perdidos sin consultas periodicas', async () => {
  const datos = props(); renderHook(() => useRevisionEquiposRealtime(datos));
  emitir('disconnect'); emitir('connect');
  await avanzar(); expect(datos.recargar).toHaveBeenCalledTimes(1);
  act(() => { jest.advanceTimersByTime(300000); });
  expect(datos.recargar).toHaveBeenCalledTimes(1);
});

test('un cambio recibido durante otra consulta no se pierde ni ejecuta cargas paralelas', async () => {
  let resolver;
  const datos = props({ recargar: jest.fn().mockImplementationOnce(() => new Promise((resolve) => { resolver = resolve; })).mockResolvedValue() });
  renderHook(() => useRevisionEquiposRealtime(datos));
  emitir('revision_updated', {}); await avanzar();
  emitir('revision_updated', {}); await avanzar();
  expect(datos.recargar).toHaveBeenCalledTimes(1);
  await act(async () => { resolver(); });
  await avanzar(); expect(datos.recargar).toHaveBeenCalledTimes(2);
});

test('al salir cancela avisos pendientes y desconecta todos los listeners', async () => {
  const datos = props(); const { unmount } = renderHook(() => useRevisionEquiposRealtime(datos));
  emitir('revision_updated', {}); unmount(); await avanzar();
  expect(datos.recargar).not.toHaveBeenCalled();
  expect(mockSocket.disconnect).toHaveBeenCalledTimes(1);
  expect(mockEventos.size).toBe(0);
});

test('avisos de armado se agrupan sin recargar equipos ni mantenciones', async () => {
  const datos = props({ armadosActivos: true, recargarArmados: jest.fn().mockResolvedValue(),
    terrenosActivos: true, recargarTerrenos: jest.fn().mockResolvedValue() });
  renderHook(() => useRevisionEquiposRealtime(datos));
  emitir('armado_updated', { armado_id: 27 }); emitir('armado_updated', { armado_id: 28 });
  await avanzar();
  expect(datos.recargarArmados).toHaveBeenCalledTimes(1);
  expect(datos.recargar).not.toHaveBeenCalled();
  expect(datos.recargarTerrenos).not.toHaveBeenCalled();
});

test('armados espera a disponibles, a cerrar la edicion y recupera cambios en reconexion', async () => {
  const datos = props({ armadosActivos: false, recargarArmados: jest.fn().mockResolvedValue() });
  const view = renderHook((valor) => useRevisionEquiposRealtime(valor), { initialProps: datos });
  emitir('armado_updated', {}); await avanzar();
  expect(datos.recargarArmados).not.toHaveBeenCalled();
  view.rerender({ ...datos, armadosActivos: true, suspendido: true }); await avanzar();
  expect(datos.recargarArmados).not.toHaveBeenCalled();
  view.rerender({ ...datos, armadosActivos: true }); await avanzar();
  expect(datos.recargarArmados).toHaveBeenCalledTimes(1);
  emitir('disconnect'); emitir('connect'); await avanzar();
  expect(datos.recargarArmados).toHaveBeenCalledTimes(2);
});

test('avisos de soporte y calendario actualizan solo las mantenciones sin recargar equipos', async () => {
  const datos = props({ terrenosActivos: true, recargarTerrenos: jest.fn().mockResolvedValue() });
  renderHook(() => useRevisionEquiposRealtime(datos));
  emitir('soporte_updated', { id_soporte: 1 }); emitir('actividad_updated', { soporte_id: 1 });
  await avanzar();
  expect(datos.recargarTerrenos).toHaveBeenCalledTimes(1);
  expect(datos.recargar).not.toHaveBeenCalled();
  emitir('revision_updated', {}); await avanzar();
  expect(datos.recargar).toHaveBeenCalledTimes(1);
  expect(datos.recargarTerrenos).toHaveBeenCalledTimes(1);
});

test('no consulta mantenciones en otras vistas pero aplica cambios al entrar a disponibles', async () => {
  const datos = props({ terrenosActivos: false, recargarTerrenos: jest.fn().mockResolvedValue() });
  const view = renderHook((valor) => useRevisionEquiposRealtime(valor), { initialProps: datos });
  emitir('soporte_updated', {}); await avanzar();
  expect(datos.recargarTerrenos).not.toHaveBeenCalled();
  view.rerender({ ...datos, terrenosActivos: true }); await avanzar();
  expect(datos.recargarTerrenos).toHaveBeenCalledTimes(1);
});

test('los avisos de mantencion esperan mientras se edita y se recuperan al reconectar', async () => {
  const datos = props({ suspendido: true, terrenosActivos: true, recargarTerrenos: jest.fn().mockResolvedValue() });
  const view = renderHook((valor) => useRevisionEquiposRealtime(valor), { initialProps: datos });
  emitir('soporte_updated', {}); await avanzar();
  expect(datos.recargarTerrenos).not.toHaveBeenCalled();
  view.rerender({ ...datos, suspendido: false }); await avanzar();
  expect(datos.recargarTerrenos).toHaveBeenCalledTimes(1);
  emitir('disconnect'); emitir('connect'); await avanzar();
  expect(datos.recargarTerrenos).toHaveBeenCalledTimes(2);
  expect(datos.recargar).toHaveBeenCalledTimes(1);
});
