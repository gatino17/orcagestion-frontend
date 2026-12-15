import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ConsultaCentro from './ConsultaCentro';
import { obtenerClientes, obtenerCentrosPorCliente, obtenerHistorialCentro } from '../controllers/consultaCentroControllers';
import { obtenerActasEntrega, obtenerPermisosTrabajo, obtenerDocumentoCentro, obtenerRespaldoLevantamientoArmado, obtenerLevantamientosActas } from '../api';

jest.mock('../controllers/consultaCentroControllers', () => ({
  obtenerClientes: jest.fn(), obtenerCentrosPorCliente: jest.fn(), obtenerHistorialCentro: jest.fn(), obtenerHistorialCentroPDF: jest.fn(),
}));
jest.mock('../api', () => ({ API_BASE_URL: 'https://orca.example:24306/api', obtenerActasEntrega: jest.fn(), obtenerPermisosTrabajo: jest.fn(),
  obtenerDocumentoCentro: jest.fn(), obtenerRespaldoLevantamientoArmado: jest.fn(), obtenerLevantamientosActas: jest.fn() }));

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  obtenerClientes.mockImplementation((ok) => ok([{ id_cliente: 1, nombre: 'Cliente' }]));
  obtenerCentrosPorCliente.mockImplementation((id, ok) => ok([{ id_centro: 21, nombre: 'Centro prueba' }]));
  obtenerActasEntrega.mockResolvedValue([]);
  obtenerPermisosTrabajo.mockResolvedValue([]);
  obtenerLevantamientosActas.mockResolvedValue([]);
  obtenerDocumentoCentro.mockResolvedValue(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
  obtenerRespaldoLevantamientoArmado.mockResolvedValue(new Blob(['%PDF-1.4'], { type: 'application/pdf' }));
  URL.createObjectURL = jest.fn(() => 'blob:documento');
  URL.revokeObjectURL = jest.fn();
});
const abrir = async (historial = {}, inventario = []) => {
  obtenerHistorialCentro.mockImplementation((id, ok) => ok({ centro: { id_centro: 21, nombre: 'Centro prueba' }, historial, inventario, equipos_ip: [] }));
  render(<ConsultaCentro />);
  fireEvent.change(screen.getByLabelText('Seleccionar cliente'), { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText('Seleccionar centro'), { target: { value: '21' } });
  await screen.findByText('Sin actas del sistema registradas.');
};

test.each(['http://localhost:5000', ''])(
  'abre levantamientos con la API del servidor aunque el historial use %s', async (base) => {
    await abrir({ levantamientos: [{ id_levantamiento: 26, fecha_levantamiento: '2026-11-26', documento: `${base}/api/filtro/documento/Levantamientos/26` }] });
    const enlace = screen.getByRole('link', { name: 'Ver documento' });
    expect(enlace).toHaveAttribute('href', 'https://orca.example:24306/api/filtro/documento/Levantamientos/26');
    expect(enlace).not.toHaveAttribute('target');
    fireEvent.click(enlace);
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(await screen.findByTitle('Vista previa de Documento de levantamiento')).toHaveAttribute('src', 'blob:documento');
    expect(obtenerDocumentoCentro).toHaveBeenCalledWith('https://orca.example:24306/api/filtro/documento/Levantamientos/26');
  }
);

test.each([['traslados', 'Traslados', 'id_traslado'], ['ceses', 'Ceses', 'id_cese'], ['retiros', 'Retiros', 'id_retiro']])(
  'corrige tambien los enlaces antiguos de %s', async (seccion, tipo, campoId) => {
    await abrir({ [seccion]: [{ [campoId]: 26, documento: `http://localhost:5000/api/filtro/documento/${tipo}/26` }] });
    expect(screen.getByRole('link', { name: seccion === 'ceses' ? 'Ver documento de cese' : 'Ver documento' })).toHaveAttribute('href', `https://orca.example:24306/api/filtro/documento/${tipo}/26`);
  }
);

test('el boton de inventario tampoco abre localhost', async () => {
  const ventana = jest.spyOn(window, 'open').mockImplementation(() => null);
  try {
    await abrir({}, [{ id_inventario: 8, documento: 'http://localhost:5000/api/inventarios/8/documento' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Ver inventario' }));
    expect(await screen.findByTitle('Vista previa de Inventario del centro')).toBeInTheDocument();
    expect(obtenerDocumentoCentro).toHaveBeenCalledWith('https://orca.example:24306/api/inventarios/8/documento');
    expect(ventana).not.toHaveBeenCalled();
  } finally { ventana.mockRestore(); }
});

test('el historial muestra los respaldos de armado como documentos de levantamiento', async () => {
  const respaldo = { origen: 'armado', centro_id: 21, historial_key: 'armado-respaldo-21', id_armado: 8,
    id_respaldo_armado: 21, nombre: 'Plano del sistema', fecha_levantamiento: '2026-11-27', tipo_documento: 'pdf' };
  obtenerLevantamientosActas.mockResolvedValue([respaldo]);
  await abrir({ levantamientos: [respaldo] });
  expect(screen.getByText('Plano del sistema')).toBeInTheDocument();
  expect(screen.getByText('Respaldo de armado #8')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Ver documento' }));
  expect(await screen.findByTitle('Vista previa de Plano del sistema')).toBeInTheDocument();
  expect(obtenerRespaldoLevantamientoArmado).toHaveBeenCalledWith(21);
  expect(obtenerDocumentoCentro).not.toHaveBeenCalled();
});

test('los documentos vinculados a soportes en terreno usan el mismo visor', async () => {
  await abrir({ mantenciones: [{ es_soporte_terreno: true, id_soporte: 1239,
    documentos: [{ tipo: 'manual', id: 117, disponible: true }] }] });
  fireEvent.click(screen.getByRole('button', { name: 'Ver documento manual #117' }));
  expect(await screen.findByTitle('Vista previa de Mantencion #117')).toBeInTheDocument();
  expect(obtenerDocumentoCentro).toHaveBeenCalledWith('https://orca.example:24306/api/filtro/documento/Mantenciones/117');
});

test('cierra el visor al cambiar de centro', async () => {
  await abrir({ levantamientos: [{ id_levantamiento: 26, documento: '/api/filtro/documento/Levantamientos/26' }] });
  fireEvent.click(screen.getByRole('link', { name: 'Ver documento' }));
  await screen.findByTitle('Vista previa de Documento de levantamiento');
  fireEvent.change(screen.getByLabelText('Seleccionar centro'), { target: { value: '' } });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:documento');
});

const respaldo = (id, nombre, extras = {}) => ({
  origen: 'armado', centro_id: 21, id_respaldo_armado: id, id_armado: 8,
  historial_key: `armado-respaldo-${id}`, nombre, fecha_levantamiento: '2026-11-27',
  tipo_documento: 'pdf', ...extras,
});

test('el levantamiento manual tiene fecha con mayuscula, tarjeta propia y origen separado del archivo', async () => {
  await abrir({ levantamientos: [{ id_levantamiento: 26, fecha_levantamiento: '2026-11-26', documento: '/api/filtro/documento/Levantamientos/26' }] });
  const tarjeta = screen.getByRole('article', { name: 'Levantamiento: Jueves 26/11/2026' });
  expect(tarjeta).toHaveClass('consulta-levantamiento');
  expect(within(tarjeta).getByText('Manual')).toBeInTheDocument();
  expect(within(tarjeta).getByText('Documento del levantamiento')).toBeInTheDocument();
  expect(within(tarjeta).getByText('Registro #26')).toBeInTheDocument();
  expect(screen.getByLabelText('Levantamientos: 1 registros')).toHaveTextContent('1');
  expect(within(tarjeta).queryByText('Con documento')).toBeNull();
});

test('el levantamiento sin archivo muestra la fecha y sin documento sin inventar enlaces', async () => {
  await abrir({ levantamientos: [{ id_levantamiento: 26, fecha_levantamiento: '2026-11-26' }] });
  const tarjeta = screen.getByRole('article', { name: /Levantamiento:/ });
  expect(within(tarjeta).getByText('Sin documento')).toBeInTheDocument();
  expect(within(tarjeta).queryByRole('link')).toBeNull();
  expect(tarjeta.querySelector('.consulta-levantamiento__documento')).toBeNull();
});

test('el respaldo de armado muestra una sola fecha y conserva la descripcion', async () => {
  obtenerLevantamientosActas.mockResolvedValue([respaldo(31, 'Plano', {
    fecha_levantamiento: null, fecha_armado: '2026-11-27', observacion: 'Plano de conexiones del sistema',
  })]);
  await abrir();
  const tarjeta = await screen.findByRole('article', { name: 'Levantamiento: Viernes 27/11/2026' });
  expect(within(tarjeta).getAllByText('Viernes 27/11/2026')).toHaveLength(1);
  expect(within(tarjeta).getByText('Desde Armado')).toBeInTheDocument();
  expect(within(tarjeta).getByText('Respaldo de armado #8')).toBeInTheDocument();
  expect(within(tarjeta).getByText('Plano de conexiones del sistema')).toBeInTheDocument();
});

test('consulta la misma fuente que Registros Documentos y muestra los dos respaldos aunque no vengan en el historial', async () => {
  const plano = respaldo(31, 'Plano de Chidhuapi', { tipo_documento: 'imagen' });
  const sistema = respaldo(32, 'Sistema de Chidhuapi');
  obtenerLevantamientosActas.mockResolvedValue([plano, sistema, plano,
    respaldo(33, 'Archivo de otro centro', { centro_id: 24 }),
    { id_levantamiento: 26, centro_id: 21, documento_asociado: 'manual.pdf' }]);
  obtenerRespaldoLevantamientoArmado.mockImplementation((id) => Promise.resolve(new Blob(['contenido'], {
    type: id === 31 ? 'image/png' : 'application/pdf',
  })));
  await abrir({ levantamientos: [{ id_levantamiento: 26, documento: '/api/filtro/documento/Levantamientos/26' }] });
  expect(obtenerLevantamientosActas).toHaveBeenCalledWith('21');
  expect(await screen.findByText('Plano de Chidhuapi')).toBeInTheDocument();
  expect(screen.getAllByText('Sistema de Chidhuapi')).toHaveLength(1);
  expect(screen.getAllByText('Plano de Chidhuapi')).toHaveLength(1);
  expect(screen.getByText(/Respaldos desde Armado:/)).toHaveTextContent('Respaldos desde Armado: 2');
  expect(screen.queryByText('Archivo de otro centro')).not.toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Ver documento' })).toBeInTheDocument();

  fireEvent.click(within(screen.getByText('Plano de Chidhuapi').closest('article')).getByRole('button', { name: 'Ver documento' }));
  expect(await screen.findByRole('img', { name: 'Plano de Chidhuapi' })).toHaveAttribute('src', 'blob:documento');
  expect(obtenerRespaldoLevantamientoArmado).toHaveBeenLastCalledWith(31);
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar vista previa' }));
  fireEvent.click(within(screen.getByText('Sistema de Chidhuapi').closest('article')).getByRole('button', { name: 'Ver documento' }));
  expect(await screen.findByTitle('Vista previa de Sistema de Chidhuapi')).toHaveAttribute('src', 'blob:documento');
  expect(obtenerRespaldoLevantamientoArmado).toHaveBeenLastCalledWith(32);
  expect(obtenerDocumentoCentro).not.toHaveBeenCalled();
});

test('una respuesta actual elimina respaldos obsoletos del historial y actualizar refleja los cambios', async () => {
  obtenerLevantamientosActas.mockResolvedValue([respaldo(31, 'Plano vigente')]);
  await abrir({ levantamientos: [respaldo(30, 'Plano anterior'), respaldo(31, 'Plano sin actualizar')] });
  await screen.findByText('Plano vigente');
  expect(screen.queryByText('Plano anterior')).not.toBeInTheDocument();
  expect(screen.queryByText('Plano sin actualizar')).not.toBeInTheDocument();
  obtenerLevantamientosActas.mockResolvedValue([]);
  fireEvent.click(screen.getByRole('button', { name: 'Actualizar respaldos' }));
  await waitFor(() => expect(screen.queryByText('Plano vigente')).not.toBeInTheDocument());
  expect(screen.queryByText('Plano anterior')).not.toBeInTheDocument();
  expect(screen.queryByText(/Respaldos desde Armado:/)).not.toBeInTheDocument();
});

test('un error de carga es visible, conserva el historial disponible y permite reintentar', async () => {
  obtenerLevantamientosActas.mockRejectedValueOnce(new Error('Sin conexion'));
  await abrir({ levantamientos: [respaldo(31, 'Respaldo del historial')] });
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar los respaldos de Armado.');
  expect(screen.getByText('Respaldo del historial')).toBeInTheDocument();
  obtenerLevantamientosActas.mockResolvedValue([respaldo(31, 'Respaldo actualizado')]);
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar respaldos' }));
  await screen.findByText('Respaldo actualizado');
  expect(screen.queryByText('Respaldo del historial')).not.toBeInTheDocument();
  expect(screen.queryByRole('alert')).not.toBeInTheDocument();
});

test('una respuesta invalida no se interpreta como una lista vacia de respaldos', async () => {
  obtenerLevantamientosActas.mockResolvedValue({ error: 'No autorizado' });
  await abrir();
  expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar los respaldos de Armado.');
});

test('no pide respaldos antes de seleccionar centro ni muestra respuestas tardias de otro centro', async () => {
  let resolverAnterior;
  obtenerLevantamientosActas.mockImplementation((centroId) => centroId === '21'
    ? new Promise((resolve) => { resolverAnterior = resolve; })
    : Promise.resolve([respaldo(34, 'Plano de segundo centro', { centro_id: 24 })]));
  obtenerCentrosPorCliente.mockImplementation((id, ok) => ok([
    { id_centro: 21, nombre: 'Chidhuapi' }, { id_centro: 24, nombre: 'Segundo centro' },
  ]));
  obtenerHistorialCentro.mockImplementation((id, ok) => ok({ centro: { id_centro: Number(id), nombre: 'Centro' }, historial: {}, inventario: [] }));
  render(<ConsultaCentro />);
  expect(obtenerLevantamientosActas).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Seleccionar cliente'), { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText('Seleccionar centro'), { target: { value: '21' } });
  await screen.findByText('Cargando respaldos de Armado...');
  fireEvent.change(screen.getByLabelText('Seleccionar centro'), { target: { value: '24' } });
  await screen.findByText('Plano de segundo centro');
  await act(async () => resolverAnterior([respaldo(31, 'Plano de Chidhuapi')]));
  expect(screen.queryByText('Plano de Chidhuapi')).not.toBeInTheDocument();
  expect(screen.getByText('Plano de segundo centro')).toBeInTheDocument();
});
