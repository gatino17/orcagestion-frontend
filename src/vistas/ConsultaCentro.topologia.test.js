import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ConsultaCentro from './ConsultaCentro';
import { obtenerClientes, obtenerCentrosPorCliente, obtenerHistorialCentro, obtenerHistorialCentroPDF } from '../controllers/consultaCentroControllers';
import { obtenerActasEntrega, obtenerPermisosTrabajo, obtenerLevantamientosActas, resolverPlantillaDiagrama } from '../api';

jest.mock('../controllers/consultaCentroControllers', () => ({
  obtenerClientes: jest.fn(), obtenerCentrosPorCliente: jest.fn(), obtenerHistorialCentro: jest.fn(), obtenerHistorialCentroPDF: jest.fn()
}));
jest.mock('../api', () => ({
  API_BASE_URL: 'https://orca.example/api',
  obtenerActasEntrega: jest.fn(), obtenerPermisosTrabajo: jest.fn(), obtenerLevantamientosActas: jest.fn(), resolverPlantillaDiagrama: jest.fn()
}));

const plantilla = {
  imagen_general: '/api/uploads/diagramas/ponton.png',
  vista_general_json: JSON.stringify({
    marcadores: [
      { id: 'logico-router', nombre: 'Ubicacion router', tipo: 'router', x: 25, y: 50, color: '#16a34a' },
      { id: 'logico-camara', nombre: 'Ubicacion camara', tipo: 'camara', x: 75, y: 50, color: '#f97316' }
    ], zonas: [{ id: 'cubierta', nombre: 'Cubierta principal', x: 5, y: 5, ancho: 90, alto: 90 }]
  }),
  nombre: 'Red del ponton', diagrama_logico_json: JSON.stringify({
    nodos: [
      { id: 'router', nombre: 'Router principal', tipo: 'router', x: 25, y: 50, color: '#16a34a' },
      { id: 'camara', nombre: 'Camara bodega', tipo: 'camara', x: 75, y: 50, color: '#f97316' }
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
  await screen.findByRole('button', { name: 'Diagrama pont\u00f3n' });
};
const abrir = async () => {
  await seleccionar();
  fireEvent.click(screen.getByRole('button', { name: 'Diagrama pont\u00f3n' }));
  return screen.getByRole('dialog', { name: 'Diagrama pont\u00f3n - Chidhuapi' });
};

test('el boton esta junto al PDF y solo consulta al abrir con un centro seleccionado', async () => {
  render(<ConsultaCentro />);
  expect(screen.queryByRole('button', { name: 'Diagrama pont\u00f3n' })).not.toBeInTheDocument();
  expect(resolverPlantillaDiagrama).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Seleccionar cliente'), { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText('Seleccionar centro'), { target: { value: '21' } });
  const boton = await screen.findByRole('button', { name: 'Diagrama pont\u00f3n' });
  const pdf = screen.getByRole('button', { name: 'PDF historial' });
  expect(pdf.nextElementSibling).toBe(boton);
  expect(resolverPlantillaDiagrama).not.toHaveBeenCalled();
  fireEvent.click(pdf);
  expect(obtenerHistorialCentroPDF).toHaveBeenCalledWith('21');
});

test('abre la conexion en un modal de solo lectura sin abrir otra pestana', async () => {
  const ventana = jest.spyOn(window, 'open').mockImplementation(() => null);
  const dialogo = await abrir();
  expect(await within(dialogo).findByRole('img', { name: 'Vista general de Red del ponton' }))
    .toHaveAttribute('src', 'https://orca.example/api/uploads/diagramas/ponton.png');
  expect(within(dialogo).getByText('Ubicacion router')).toBeInTheDocument();
  expect(within(dialogo).getByText('Ubicacion camara')).toBeInTheDocument();
  expect(within(dialogo).getByText('Cubierta principal')).toBeInTheDocument();
  expect(dialogo.querySelectorAll('.general-viewer-connections path')).toHaveLength(1);
  expect(within(dialogo).getByTitle('Ubicacion router').style.getPropertyValue('--marker-color')).toBe('#16a34a');
  expect(within(dialogo).getByTitle('Ubicacion camara').style.getPropertyValue('--marker-color')).toBe('#f97316');
  expect(within(dialogo).getByRole('tab', { name: 'Vista general del pont\u00f3n' })).toHaveAttribute('aria-selected', 'true');
  expect(within(dialogo).getByRole('tab', { name: 'Topolog\u00eda' })).toHaveAttribute('aria-selected', 'false');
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
    expect(within(dialogo).getByRole('img', { name: 'Vista general de Red del ponton' })).toBeInTheDocument();
    expect(resolverPlantillaDiagrama).toHaveBeenCalledTimes(1);
    expect(resolverPlantillaDiagrama).toHaveBeenCalledWith({ centroId: '21' });
  }
);

test('informa cuando no hay plantilla asignada', async () => {
  resolverPlantillaDiagrama.mockResolvedValue({ plantilla: null, origen: null });
  const dialogo = await abrir();
  await within(dialogo).findByText('No hay una plantilla de diagrama activa para este centro.');
  expect(within(dialogo).getByRole('status')).toHaveTextContent('No hay una plantilla de diagrama activa para este centro.');
  expect(within(dialogo).getByText('La plantilla se puede asignar desde Configuraciones.')).toBeInTheDocument();
  expect(dialogo.querySelector('.diagram-viewer-canvas')).toBeNull();
});

test('una plantilla sin nodos indica que no tiene diagrama logico', async () => {
  resolverPlantillaDiagrama.mockResolvedValue({ plantilla: { nombre: 'Solo plano fisico', diagrama_logico_json: '{}' }, origen: 'centro' });
  const dialogo = await abrir();
  fireEvent.click(await within(dialogo).findByRole('tab', { name: 'Topolog\u00eda' }));
  expect(await within(dialogo).findByText('Esta plantilla aun no tiene un diagrama logico.')).toBeInTheDocument();
});

test('muestra errores de carga y permite reintentar', async () => {
  resolverPlantillaDiagrama.mockRejectedValueOnce({ response: { data: { error: 'Error consultando la plantilla.' } } });
  const dialogo = await abrir();
  expect(await within(dialogo).findByRole('alert')).toHaveTextContent('Error consultando la plantilla.');
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Reintentar' }));
  expect(await within(dialogo).findByRole('img', { name: 'Vista general de Red del ponton' })).toBeInTheDocument();
  expect(resolverPlantillaDiagrama).toHaveBeenCalledTimes(2);
  expect(within(dialogo).queryByRole('alert')).not.toBeInTheDocument();
});

test('Escape cierra, restaura el foco y conserva los filtros y el historial', async () => {
  await seleccionar();
  const boton = screen.getByRole('button', { name: 'Diagrama pont\u00f3n' });
  boton.focus();
  fireEvent.click(boton);
  await screen.findByRole('img', { name: 'Vista general de Red del ponton' });
  expect(document.body.style.overflow).toBe('hidden');
  expect(screen.getByRole('button', { name: 'Cerrar diagrama' })).toHaveFocus();
  const cerrar = screen.getByRole('button', { name: 'Cerrar' });
  cerrar.focus();
  fireEvent.keyDown(document, { key: 'Tab' });
  expect(screen.getByRole('button', { name: 'Cerrar diagrama' })).toHaveFocus();
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(document.body.style.overflow).not.toBe('hidden');
  expect(boton).toHaveFocus();
  expect(screen.getByLabelText('Seleccionar centro')).toHaveValue('21');
  expect(screen.getByRole('heading', { name: 'Historial del centro' })).toBeInTheDocument();
});

test.each(['Cerrar', 'Cerrar diagrama', 'fondo'])('permite cerrar mediante %s', async (accion) => {
  const dialogo = await abrir();
  await within(dialogo).findByRole('img', { name: 'Vista general de Red del ponton' });
  fireEvent.click(accion === 'fondo' ? dialogo.parentElement : within(dialogo).getByRole('button', { name: accion }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

test('al volver a abrir consulta la version actual del diagrama', async () => {
  await abrir();
  await screen.findByRole('img', { name: 'Vista general de Red del ponton' });
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
  resolverPlantillaDiagrama.mockResolvedValue({ plantilla: { ...plantilla, nombre: 'Red actualizada' }, origen: 'centro' });
  fireEvent.click(screen.getByRole('button', { name: 'Diagrama pont\u00f3n' }));
  expect(await screen.findByText('Red actualizada')).toBeInTheDocument();
  expect(resolverPlantillaDiagrama).toHaveBeenCalledTimes(2);
});

test('cambiar de centro cierra el modal y una respuesta anterior no contamina la nueva seleccion', async () => {
  let resolverAnterior;
  resolverPlantillaDiagrama.mockImplementationOnce(() => new Promise((resolve) => { resolverAnterior = resolve; }));
  await abrir();
  expect(within(screen.getByRole('dialog')).getByRole('status')).toHaveTextContent('Cargando diagrama del centro...');
  fireEvent.change(screen.getByLabelText('Seleccionar centro'), { target: { value: '24' } });
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  fireEvent.click(await screen.findByRole('button', { name: 'Diagrama pont\u00f3n' }));
  const dialogo = screen.getByRole('dialog', { name: 'Diagrama pont\u00f3n - Isla Colorada' });
  await within(dialogo).findByText('Red del ponton');
  await act(async () => resolverAnterior({ plantilla: { ...plantilla, nombre: 'Respuesta de Chidhuapi' }, origen: 'centro' }));
  expect(screen.queryByText('Respuesta de Chidhuapi')).not.toBeInTheDocument();
  expect(resolverPlantillaDiagrama).toHaveBeenLastCalledWith({ centroId: '24' });
});

test('cambiar de cliente cierra la topologia y limpia la seleccion', async () => {
  await abrir();
  await screen.findByRole('img', { name: 'Vista general de Red del ponton' });
  fireEvent.change(screen.getByLabelText('Seleccionar cliente'), { target: { value: '2' } });
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(screen.getByLabelText('Seleccionar centro')).toHaveValue('');
  expect(screen.queryByRole('button', { name: 'Diagrama pont\u00f3n' })).not.toBeInTheDocument();
});

test('permite alternar entre el ponton y la topologia usando la misma plantilla', async () => {
  const dialogo = await abrir();
  await within(dialogo).findByRole('img', { name: 'Vista general de Red del ponton' });
  const topologia = within(dialogo).getByRole('tab', { name: 'Topolog\u00eda' });
  const general = within(dialogo).getByRole('tab', { name: 'Vista general del pont\u00f3n' });
  fireEvent.click(topologia);
  expect(within(dialogo).getByRole('tabpanel', { name: 'Topolog\u00eda' })).toHaveTextContent('Router principal');
  expect(within(dialogo).getByText('Camara bodega')).toBeInTheDocument();
  expect(dialogo.querySelectorAll('.diagram-viewer-connections path')).toHaveLength(2);
  expect(within(dialogo).getByText('Router principal').closest('.diagram-viewer-node').style.getPropertyValue('--diagram-color')).toBe('#16a34a');
  expect(within(dialogo).getByText('Camara bodega').closest('.diagram-viewer-node').style.getPropertyValue('--diagram-color')).toBe('#f97316');
  expect(within(dialogo).queryByRole('img')).not.toBeInTheDocument();
  expect(topologia).toHaveAttribute('aria-selected', 'true');
  fireEvent.click(general);
  expect(within(dialogo).getByRole('tabpanel', { name: 'Vista general del pont\u00f3n' })).toContainElement(
    within(dialogo).getByRole('img', { name: 'Vista general de Red del ponton' }));
  expect(within(dialogo).queryByText('Router principal')).not.toBeInTheDocument();
  expect(resolverPlantillaDiagrama).toHaveBeenCalledTimes(1);
});

test('las pestanas permiten navegar con flechas, Inicio y Fin', async () => {
  const dialogo = await abrir();
  const general = await within(dialogo).findByRole('tab', { name: 'Vista general del pont\u00f3n' });
  const topologia = within(dialogo).getByRole('tab', { name: 'Topolog\u00eda' });
  general.focus();
  fireEvent.keyDown(general, { key: 'ArrowRight' });
  expect(topologia).toHaveFocus();
  expect(topologia).toHaveAttribute('aria-selected', 'true');
  fireEvent.keyDown(topologia, { key: 'Home' });
  expect(general).toHaveFocus();
  expect(general).toHaveAttribute('aria-selected', 'true');
  fireEvent.keyDown(general, { key: 'End' });
  expect(topologia).toHaveFocus();
  fireEvent.keyDown(topologia, { key: 'ArrowLeft' });
  expect(general).toHaveFocus();
  expect(resolverPlantillaDiagrama).toHaveBeenCalledTimes(1);
});

test('sin vista general se puede seguir consultando la topologia', async () => {
  resolverPlantillaDiagrama.mockResolvedValue({ plantilla: { ...plantilla, imagen_general: null }, origen: 'centro' });
  const dialogo = await abrir();
  expect(await within(dialogo).findByText('Esta plantilla aun no tiene una vista general del ponton.')).toBeInTheDocument();
  fireEvent.click(within(dialogo).getByRole('tab', { name: 'Topolog\u00eda' }));
  expect(within(dialogo).getByText('Router principal')).toBeInTheDocument();
});

test('el plano mantiene los accesos a zoom de 200 y 400 y permite volver a la vista completa', async () => {
  const dialogo = await abrir();
  await within(dialogo).findByRole('img', { name: 'Vista general de Red del ponton' });
  const lienzo = dialogo.querySelector('.general-viewer-canvas');
  const desplazamiento = dialogo.querySelector('.general-viewer-scroll');
  desplazamiento.scrollTo = jest.fn();
  const colorRouter = () => within(dialogo).getByTitle('Ubicacion router').style.getPropertyValue('--marker-color');
  expect(colorRouter()).toBe('#16a34a');
  fireEvent.click(within(dialogo).getByRole('button', { name: '200%' }));
  expect(lienzo).toHaveStyle({ width: '200%' });
  expect(colorRouter()).toBe('#16a34a');
  await waitFor(() => expect(desplazamiento.scrollTo).toHaveBeenCalledTimes(1));
  fireEvent.click(within(dialogo).getByRole('button', { name: '400%' }));
  expect(lienzo).toHaveStyle({ width: '400%' });
  expect(colorRouter()).toBe('#16a34a');
  await waitFor(() => expect(desplazamiento.scrollTo).toHaveBeenCalledTimes(2));
  fireEvent.click(within(dialogo).getByRole('button', { name: 'Ver plano completo' }));
  expect(lienzo).toHaveStyle({ width: '100%' });
  expect(colorRouter()).toBe('#16a34a');
  await waitFor(() => expect(desplazamiento.scrollTo).toHaveBeenCalledWith({ left: 0, top: 0, behavior: 'smooth' }));
});

test('el plano permite desplazarse manteniendo el boton derecho', async () => {
  const dialogo = await abrir();
  await within(dialogo).findByRole('img', { name: 'Vista general de Red del ponton' });
  const desplazamiento = dialogo.querySelector('.general-viewer-scroll');
  const original = window.PointerEvent;
  window.PointerEvent = MouseEvent;
  try {
    desplazamiento.scrollLeft = 100;
    desplazamiento.scrollTop = 60;
    fireEvent.pointerDown(desplazamiento, { button: 2, clientX: 200, clientY: 120 });
    expect(desplazamiento).toHaveClass('is-panning');
    fireEvent.pointerMove(desplazamiento, { clientX: 150, clientY: 100 });
    expect(desplazamiento.scrollLeft).toBe(150);
    expect(desplazamiento.scrollTop).toBe(80);
    fireEvent.pointerUp(desplazamiento, { button: 2 });
    expect(desplazamiento).not.toHaveClass('is-panning');
  } finally { window.PointerEvent = original; }
});
