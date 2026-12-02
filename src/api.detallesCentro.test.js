import axios from 'axios';
import { API_BASE_URL, obtenerDetallesCentro } from './api';

jest.mock('axios', () => ({ get: jest.fn() }));
beforeEach(() => { jest.clearAllMocks(); axios.get.mockResolvedValue({ data: { id_centro: 179, equipos: [] } }); });

test.each([179, { centro_id: 179 }])('el ID del centro se envia sin una busqueda ambigua por nombre: %j', async (filtro) => {
  expect(await obtenerDetallesCentro(filtro)).toEqual({ id_centro: 179, equipos: [] });
  expect(axios.get).toHaveBeenCalledWith(`${API_BASE_URL}/centros/detalles`, { params: { centro_id: 179 } });
});

test('las consultas por nombre siguen disponibles para otras pantallas', async () => {
  await obtenerDetallesCentro('chidhuapi');
  expect(axios.get).toHaveBeenCalledWith(`${API_BASE_URL}/centros/detalles`, { params: { nombre: 'chidhuapi' } });
});
