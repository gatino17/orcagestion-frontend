import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ConsultaCentro from './ConsultaCentro';
import { obtenerClientes, obtenerCentrosPorCliente, obtenerHistorialCentro, obtenerHistorialCentroPDF } from '../controllers/consultaCentroControllers';
import { obtenerActasEntrega, obtenerPermisosTrabajo, obtenerLevantamientosActas, resolverPlantillaDiagrama } from '../api';

jest.mock('../controllers/consultaCentroControllers', () => ({
  obtenerClientes: jest.fn(), obtenerCentrosPorCliente: jest.fn(), obtenerHistorialCentro: jest.fn(), obtenerHistorialCentroPDF: jest.fn()
}));
jest.mock('../api', () => ({
  obtenerActasEntrega: jest.fn(), obtenerPermisosTrabajo: jest.fn(), obtenerLevantamientosActas: jest.fn(), resolverPlantillaDiagrama: jest.fn()
}));

const plantilla = {
  nombre: 'Red del ponton', diagrama_logico_json: JSON.stringify({
    nodos: [
      { id: 'router', nombre: 'Router principal', tipo: 'router', x: 25, y: 50 },
      { id: 'camara', nombre: 'Camara bodega', tipo: 'camara', x: 75, y: 50 }
    ], conexiones: [{ id: 'enlace', origen: 'router', destino: 'camara' }], grupos: []
  })
};

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  obtenerClientes.mockImplementation((ok) => ok([{ id_cliente: 1, nombre: 'Aquachile' }, { id_cliente: 2, nombre: 'Otro cliente' }]));
  obtenerCentrosPorCliente.mockImplementation((id, ok) => ok([
    { id_centro: 21, nombre: 'Chidhuapi', estado: 'activo' }, { id_centro: 24, nombre: 'Isla Colorada', estado: 'activo' }
  ]));
  obtenerHistorialCentro.mockImplementation((id, ok) => ok({
    centro: { id_centro: Number(id), nombre: id === '21' ? 'Chidhuapi' : 'Isla Colorada' }, historial: {}, inventario: [], equipos_ip: []
  }));
  obtenerActasEntrega.mockResolvedValue([]);
  obtenerPermisosTrabajo.mockResolvedValue([]);
  obtenerLevantamientosActas.mockResolvedValue([]);
  resolverPlantillaDiagrama.mockResolvedValue({ plantilla, origen: 'centro' });
});

afterEach(() => jest.restoreAllMocks());

const seleccionar = async () => {
  render(<ConsultaCentro />);
  fireEvent.change(screen.getByLabelText('Seleccionar cliente'), { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText('Seleccionar centro'), { target: { value: '21' } });
  await screen.findByRole('button', { name: 'Ver conexi\u00f3n' });
};
const abrir = async () => {
  await seleccionar();
  fireEvent.click(screen.getByRole('button', { name: 'Ver conexi\u00f3n' }));
  return screen.getByRole('dialog', { name: 'Conexi\u00f3n de Chidhuapi' });
};

test('el boton esta junto al PDF y solo consulta al abrir con un centro seleccionado', async () => {
  render(<ConsultaCentro />);
  expect(screen.queryByRole('button', { name: 'Ver conexi\u00f3n' })).not.toBeInTheDocument();
  expect(resolverPlantillaDiagrama).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Seleccionar cliente'), { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText('Seleccionar centro'), { target: { value: '21' } });
  const boton = await screen.findByRole('button', { name: 'Ver conexi\u00f3n' });
  const pdf = screen.getByRole('button', { name: 'PDF historial' });
  expect(pdf.nextElementSibling).toBe(boton);
  expect(resolverPlantillaDiagrama).not.toHaveBeenCalled();
  fireEvent.click(pdf);
  expect(obtenerHistorialCentroPDF).toHaveBeenCalledWith('21');
});

test('abre la conexion en un modal de solo lectura sin abrir otra pestana', async () => {
  const ventana = jest.spyOn(window, 'open').mockImplementation(() => null);
  const dialogo = await abrir();
  expect(await within(dialogo).findByText('Router principal')).toBeInTheDocument();
  expect(within(dialogo).getByText('Camara bodega')).toBeInTheDocument();
  expect(dialogo.querySelectorAll('.diagram-viewer-connections path')).toHaveLength(2);
  expect(within(dialogo).getByText('Solo lectura')).toBeInTheDocument();
  expect(within(dialogo).getByText('Plantilla del centro')).toBeInTheDocument();
  expect(within(dialogo).queryByRole('button', { name: /editar|guardar|eliminar/i })).not.toBeInTheDocument();
  expect(resolverPlantillaDiagrama).toHaveBeenCalledWith({ centroId: '21' });
  expect(ventana).not.toHaveBeenCalled();
});

test.each([['cliente', 'Plantilla del cliente'], ['general', 'Plantilla general']])(
  'acepta la plantilla de respaldo del %s sin buscar otro centro por nombre', async (origen, etiqueta) => {
    resolverPlantillaDiagrama.mockResolvedValue({ plantilla, origen });
    const dialogo = await abrir();
    expect(await within(dialogo).findByText(etiqueta)).toBeInTheDocument();
    expect(within(dialogo).getByText('Router principal')).toBeInTheDocument();
    expect(resolverPlantillaDiagrama).toHaveBeenCalledTimes(1);
    expect(resolverPlantillaDiagrama).toHaveBeenCalledWith({ centroId: '21' });
  }
);

test('informa cuando no hay plantilla asignada', async () => {
  resolverPlantillaDiagrama.mockResolvedValue({ plantilla: null, origen: null });
  const dialogo = await abrir();
  await within(dialogo).findByText('No hay una plantilla de conexion activa para este centro.');
  expect(within(dialogo).getByRole('status')).toHaveTextContent('No hay una plantilla de conexion activa para este centro.');
  expect(within(dialogo).getByText('La plantilla se puede asignar desde Configuraciones.')).toBeInTheDocument();
  expect(dialogo.querySelector('.diagram-viewer-canvas')).toBeNull();
});

test('una plantilla sin nodos indica que no tiene diagrama logico', async () => {
  resolverPlantillaDiagrama.mockResolvedValue({ plantilla: { nombre: 'Solo plano fisico', diagrama_logico_json: '{}' }, origen: 'centro' });
  const dialogo = await abrir();
  expect(await within(dialogo).findByText('Esta plantilla aun no tiene un diagrama logico.')).toBeInTheDocument();
});

test('muestra errores de carga y permite reintentar', async () => {
  resolverPlantillaDiagrama.mockRejectedValueOnce({ response: { data: { error: 'Error consultando la plantilla.' } } });
  const dialogo = await abrir();
  expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Error consultando la plantilla.');
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Reintentar' }));
  expect(await within(dialogo).findByText('Router principal')).toBeInTheDocument();
  expect(resolverPlantillaDiagrama).toHaveBeenCalledTimes(2);
  expect(within(dialogo).queryByRole('alert')).not.toBeInTheDocument();
});

test('Escape cierra, restaura el foco y conserva los filtros y el historial', async () => {
  await seleccionar();
  const boton = screen.getByRole('button', { name: 'Ver conexi\u00f3n' });
  boton.focus();
  fireEvent.click(boton);
  await screen.findByText('Router principal');
  expect(document.body.style.overflow).toBe('hidden');
  expect(screen.getByRole('button', { name: 'Cerrar topologia' })).toHaveFocus();
  const cerrar = screen.getByRole('button', { name: 'Cerrar' });
  cerrar.focus();
  fireEvent.keyDown(document, { key: 'Tab' });
  expect(screen.getByRole('button', { name: 'Cerrar topologia' })).toHaveFocus();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(document.body.style.overflow).not.toBe('hidden');
  expect(boton).toHaveFocus();
  expect(screen.getByLabelText('Seleccionar centro')).toHaveValue('21');
  expect(screen.getByRole('heading', { name: 'Historial del centro' })).toBeInTheDocument();
});

test.each(['Cerrar', 'Cerrar topologia', 'fondo'])('permite cerrar mediante %s', async (accion) => {
  const dialogo = await abrir();
  await within(dialogo).findByText('Router principal');
  fireEvent.click(accion === 'fondo' ? dialogo.parentElement : within(dialogo).getByRole('button', { name: accion }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('al volver a abrir consulta la version actual del diagrama', async () => {
  await abrir();
  await screen.findByText('Router principal');
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
  resolverPlantillaDiagrama.mockResolvedValue({ plantilla: { ...plantilla, nombre: 'Red actualizada' }, origen: 'centro' });
  fireEvent.click(screen.getByRole('button', { name: 'Ver conexi\u00f3n' }));
  expect(await screen.findByText('Red actualizada')).toBeInTheDocument();
  expect(resolverPlantillaDiagrama).toHaveBeenCalledTimes(2);
});

test('cambiar de centro cierra el modal y una respuesta anterior no contamina la nueva seleccion', async () => {
  let resolverAnterior;
  resolverPlantillaDiagrama.mockImplementationOnce(() => new Promise((resolve) => { resolverAnterior = resolve; }));
  await abrir();
  expect(within(screen.getByRole('dialog')).getByRole('status')).toHaveTextContent('Cargando conexion del centro...');
  fireEvent.change(screen.getByLabelText('Seleccionar centro'), { target: { value: '24' } });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'Ver conexi\u00f3n' }));
  const dialogo = screen.getByRole('dialog', { name: 'Conexi\u00f3n de Isla Colorada' });
  await within(dialogo).findByText('Red del ponton');
  await act(async () => resolverAnterior({ plantilla: { ...plantilla, nombre: 'Respuesta de Chidhuapi' }, origen: 'centro' }));
  expect(screen.queryByText('Respuesta de Chidhuapi')).not.toBeInTheDocument();
  expect(resolverPlantillaDiagrama).toHaveBeenLastCalledWith({ centroId: '24' });
});

test('cambiar de cliente cierra la topologia y limpia la seleccion', async () => {
  await abrir();
  await screen.findByText('Router principal');
  fireEvent.change(screen.getByLabelText('Seleccionar cliente'), { target: { value: '2' } });
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.getByLabelText('Seleccionar centro')).toHaveValue('');
  expect(screen.queryByRole('button', { name: 'Ver conexi\u00f3n' })).not.toBeInTheDocument();
});
