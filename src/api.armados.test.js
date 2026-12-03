import axios from 'axios';
import { API_BASE_URL, obtenerArmados, cerrarBultoArmadoAdmin, abrirBultoArmadoAdmin, eliminarBultoArmadoAdmin, cancelarGuiaSalidaArmado } from './api';

jest.mock('axios', () => ({ get: jest.fn(), post: jest.fn(), delete: jest.fn() }));
afterEach(() => localStorage.removeItem('token'));

test('cancelar despacho envia solo el motivo y la identidad se verifica en backend', async () => {
  localStorage.setItem('token', 'sesion-bodega');
  axios.post.mockResolvedValue({ data: { id_guia_salida: 10, estado: 'cancelado' } });
  expect(await cancelarGuiaSalidaArmado(10, 'Cambio de centro')).toEqual({ id_guia_salida: 10, estado: 'cancelado' });
  expect(axios.post).toHaveBeenLastCalledWith(`${API_BASE_URL}/armados/guias-salida/10/cancelar`, { motivo: 'Cambio de centro' },
    { headers: { Authorization: 'Bearer sesion-bodega' } });
});

test('authenticated armado GET uses canonical URL without CORS preflight redirect', async () => {
  localStorage.setItem('token', 'test-session-token');
  const armados = [{ id_armado: 1, estado: 'prefinalizado' }];
  axios.get.mockResolvedValue({ data: armados });
  expect(await obtenerArmados({ centro_id: 5 })).toEqual(armados);
  expect(axios.get).toHaveBeenCalledWith(`${API_BASE_URL}/armados/`, {
    headers: { Authorization: 'Bearer test-session-token' }, params: { centro_id: 5 },
  });
});

test('GET without token retains parameters and does not send false authorization', async () => {
  axios.get.mockResolvedValue({ data: [] });
  await obtenerArmados();
  expect(axios.get).toHaveBeenCalledWith(`${API_BASE_URL}/armados/`, { params: {} });
});

test('admin box closure sends authenticated request without replacing all boxes', async () => {
  localStorage.setItem('token', 'test-session-token');
  axios.post.mockResolvedValue({ data: { estado: 'cerrada' } });
  expect(await cerrarBultoArmadoAdmin(8, 'Caja 1')).toEqual({ estado: 'cerrada' });
  expect(axios.post).toHaveBeenCalledWith(`${API_BASE_URL}/armados/8/cajas/cerrar`, { caja: 'Caja 1' },
    { headers: { Authorization: 'Bearer test-session-token' } });
});

test('opening and deletion send authorization and just the selected box', async () => {
  localStorage.setItem('token', 'test-session-token');
  axios.post.mockResolvedValue({ data: { estado: 'abierta' } });
  axios.delete.mockResolvedValue({ data: { eliminada: true } });
  await abrirBultoArmadoAdmin(8, 'Caja 1');
  await eliminarBultoArmadoAdmin(8, 'Caja 1');
  expect(axios.post).toHaveBeenCalledWith(`${API_BASE_URL}/armados/8/cajas/abrir`, { caja: 'Caja 1' }, { headers: { Authorization: 'Bearer test-session-token' } });
  expect(axios.delete).toHaveBeenCalledWith(`${API_BASE_URL}/armados/8/cajas`, { data: { caja: 'Caja 1' }, headers: { Authorization: 'Bearer test-session-token' } });
});
