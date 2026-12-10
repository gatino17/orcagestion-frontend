import axios from 'axios';
import { reservarEquipoRevision, cancelarReservaEquipoRevision } from './api';
import { API_BASE_URL, obtenerArmadosPendientesRevision, obtenerTerrenosPendientesRevision, obtenerOrdenesRevisionEquipos, obtenerOrdenRevisionEquipos, crearOrdenRevisionEquipos,
  actualizarOrdenRevisionEquipos, devolverOperativosRevisionABodega, entregarDisponiblesRevisionABodega, eliminarOrdenRevisionEquipos } from './api';

jest.mock('axios', () => ({ get: jest.fn(), post: jest.fn(), put: jest.fn(), delete: jest.fn() }));
beforeEach(() => { localStorage.setItem('token', 'sesion-departamento'); });
afterEach(() => { localStorage.clear(); jest.clearAllMocks(); });
const url = `${API_BASE_URL}/revision_equipos/ordenes`;
const headers = { Authorization: 'Bearer sesion-departamento' };

test('las solicitudes de armado envian la sesion y solo consultan datos', async () => {
  axios.get.mockResolvedValue({ data: [] });
  expect(await obtenerArmadosPendientesRevision()).toEqual([]);
  expect(axios.get).toHaveBeenCalledWith(`${API_BASE_URL}/revision_equipos/armados-pendientes`, { headers });
  expect(axios.post).not.toHaveBeenCalled();
});

test('reserva un equipo para un trabajo usando los identificadores y la sesion', async () => {
  axios.post.mockResolvedValue({ data: { reserva: { id_reserva: 7 } } });
  const payload = { tipo: 'mantencion', destino_id: 1239 };
  expect(await reservarEquipoRevision(12, 3, payload)).toEqual({ reserva: { id_reserva: 7 } });
  expect(axios.post).toHaveBeenCalledWith(`${url}/12/detalles/3/reserva`, payload, { headers });
});

test('cancela la reserva con motivo y sesion', async () => {
  axios.post.mockResolvedValue({ data: {} });
  await cancelarReservaEquipoRevision(7, 'Cambio de plan');
  expect(axios.post).toHaveBeenCalledWith(`${API_BASE_URL}/revision_equipos/reservas/7/cancelar`, { motivo: 'Cambio de plan' }, { headers });
});

test('las solicitudes de terreno envian la sesion y solo consultan datos', async () => {
  axios.get.mockResolvedValue({ data: [] });
  expect(await obtenerTerrenosPendientesRevision()).toEqual([]);
  expect(axios.get).toHaveBeenCalledWith(`${API_BASE_URL}/revision_equipos/terrenos-pendientes`, { headers });
  expect(axios.post).not.toHaveBeenCalled();
});

test('el listado envia la sesion sin perder los filtros', async () => {
  axios.get.mockResolvedValue({ data: [] });
  await obtenerOrdenesRevisionEquipos({ estado: 'pendiente' });
  expect(axios.get).toHaveBeenCalledWith(url, { headers, params: { estado: 'pendiente' } });
});

test.each([
  ['get', obtenerOrdenRevisionEquipos, `${url}/12`], ['delete', eliminarOrdenRevisionEquipos, `${url}/12`],
])('%s de una orden envia la sesion', async (method, action, path) => {
  axios[method].mockResolvedValue({ data: {} });
  await action(12);
  expect(axios[method]).toHaveBeenCalledWith(path, { headers });
});

test.each([
  ['post', (payload) => crearOrdenRevisionEquipos(payload), url],
  ['put', (payload) => actualizarOrdenRevisionEquipos(12, payload), `${url}/12`],
  ['post', (payload) => devolverOperativosRevisionABodega(12, payload), `${url}/12/devolver_operativos_bodega`],
  ['post', (payload) => entregarDisponiblesRevisionABodega(12, payload), `${url}/12/entregar_disponibles`],
])('%s %s envia la sesion en operaciones de revision', async (method, action, path) => {
  axios[method].mockResolvedValue({ data: {} });
  const payload = { observacion: 'Prueba', detalle_ids: [3] };
  await action(payload);
  expect(axios[method]).toHaveBeenCalledWith(path, payload, { headers });
});
