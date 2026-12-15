import axios from 'axios';
import { API_BASE_URL, actualizarCentro, registrarCeseActas } from './api';
import { modificarCentro } from './controllers/centrosControllers';

jest.mock('axios', () => ({ put: jest.fn(), post: jest.fn() }));
beforeEach(() => { jest.clearAllMocks(); localStorage.setItem('token', 'sesion-test'); });
afterEach(() => { localStorage.clear(); jest.restoreAllMocks(); });

test('el adjunto de Centros usa multipart sin forzar Content-Type y conserva la sesion', async () => {
  axios.put.mockResolvedValue({ data: { message: 'Guardado' } });
  const data = new FormData(); data.append('documento_cese', new File(['x'], 'cese.pdf'));
  expect(await actualizarCentro(165, data)).toEqual({ message: 'Guardado' });
  expect(axios.put).toHaveBeenCalledWith(`${API_BASE_URL}/centros/165`, data, { headers: { Authorization: 'Bearer sesion-test' } });
});

test('el registro de documentos de cese tambien envia la sesion', async () => {
  axios.post.mockResolvedValue({ data: {} });
  const data = new FormData();
  await registrarCeseActas(data);
  expect(axios.post).toHaveBeenCalledWith(`${API_BASE_URL}/actas/ceses`, data, { headers: { Authorization: 'Bearer sesion-test' } });
});

test('modificarCentro funciona sin callback y propaga errores al formulario', async () => {
  axios.put.mockResolvedValue({ data: { message: 'OK' } });
  expect(await modificarCentro(165, {})).toEqual({ message: 'OK' });
  const fallo = new Error('Sin conexion');
  axios.put.mockRejectedValueOnce(fallo);
  jest.spyOn(console, 'error').mockImplementation(() => {});
  await expect(modificarCentro(165, {})).rejects.toBe(fallo);
});
