import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Calendario from './Calendario';
import { cargarActividades, agregarActividad, modificarActividad, borrarActividad } from '../controllers/actividadesControllers';
import { agregarArmado } from '../controllers/armadosControllers';
import { cargarEncargados } from '../controllers/encargadosControllers';
import { cargarCentrosClientes } from '../controllers/centrosControllers';
import { cargarUsuarios } from '../controllers/usuariosControllers';
import { obtenerArmados, obtenerGuiasSalidaArmado, obtenerSoportes, obtenerBloqueosTecnicos } from '../api';

jest.mock('../api', () => ({ obtenerArmados: jest.fn(), obtenerGuiasSalidaArmado: jest.fn(), obtenerSoportes: jest.fn(),
  obtenerBloqueosTecnicos: jest.fn(), marcarCorreoSoporteEnviado: jest.fn(), obtenerHistorialCorreosSoporte: jest.fn(),
  crearBloqueoTecnico: jest.fn(), eliminarBloqueoTecnico: jest.fn(), API_BASE_URL: '/api' }));
jest.mock('../controllers/actividadesControllers', () => ({ cargarActividades: jest.fn(), agregarActividad: jest.fn(), modificarActividad: jest.fn(), borrarActividad: jest.fn() }));
jest.mock('../controllers/armadosControllers', () => ({ agregarArmado: jest.fn() }));
jest.mock('../controllers/encargadosControllers', () => ({ cargarEncargados: jest.fn() }));
jest.mock('../controllers/centrosControllers', () => ({ cargarCentrosClientes: jest.fn() }));
jest.mock('../controllers/usuariosControllers', () => ({ cargarUsuarios: jest.fn() }));
jest.mock('@fullcalendar/react', () => () => null);
jest.mock('@fullcalendar/daygrid', () => ({}));
jest.mock('@fullcalendar/interaction', () => ({}));
jest.mock('@fullcalendar/timegrid', () => ({}));
jest.mock('react-data-table-component', () => function MockDataTable({ columns = [], data = [] }) {
  const React = require('react');
  const acciones = columns.find((columna) => columna.name === 'Acciones');
  return React.createElement('div', null, data.filter((item) => item.id_actividad).map((item) =>
    React.createElement('div', { key: item.id_actividad, 'data-testid': `actividad-${item.id_actividad}`, 'data-estado': item.estado }, acciones?.cell(item))));
});
jest.mock('socket.io-client', () => ({ io: () => ({ on: jest.fn(), off: jest.fn(), disconnect: jest.fn() }) }));
jest.setTimeout(15000);

beforeEach(() => {
  jest.clearAllMocks();
  cargarActividades.mockResolvedValue([]);
  cargarEncargados.mockResolvedValue([{ id_encargado: 9, user_id: 90, nombre_encargado: 'Instalador' }]);
  cargarCentrosClientes.mockResolvedValue([{ id: 1, id_centro: 1, nombre: 'Centro A', cliente_id: 1, cliente: 'Cliente A', estado: 'activo' }]);
  cargarUsuarios.mockImplementation(async (setter) => setter([{ id: 90, name: 'Instalador', rol: 'tecnico' }]));
  obtenerSoportes.mockResolvedValue([]);
  obtenerBloqueosTecnicos.mockResolvedValue([]);
  obtenerGuiasSalidaArmado.mockResolvedValue([]);
  obtenerArmados.mockResolvedValue([{ id_armado: 4, centro_id: 1, estado: 'finalizado', fecha_asignacion: '2026-10-01' }]);
  agregarActividad.mockResolvedValue({ id_actividad: 7 });
  agregarArmado.mockResolvedValue({ id_armado: 8 });
  modificarActividad.mockResolvedValue({});
});

afterEach(() => jest.restoreAllMocks());

const actividadProgramada = { id_actividad: 58, nombre_actividad: 'Instalacion Chidhuapi', area: 'Instalacion', estado: 'En progreso',
  armado_id: 4, fecha_inicio: '2026-12-04', fecha_termino: '2026-12-06',
  centro: { id_centro: 1, nombre: 'Centro A', cliente_id: 1, cliente: 'Cliente A' },
  encargado_principal: { id_encargado: 9, nombre_encargado: 'Instalador' }, tecnicos_asignados: [],
};
const abrirProgramada = async (cambios = {}) => {
  cargarActividades.mockResolvedValue([{ ...actividadProgramada, ...cambios }]);
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Calendario /></MemoryRouter>);
  return screen.findByTestId('actividad-58');
};

test('cancelar cambia solo el estado y conserva la actividad para consulta y edicion', async () => {
  const confirmar = jest.spyOn(window, 'confirm').mockReturnValue(true);
  const fila = await abrirProgramada();
  await act(async () => fireEvent.click(within(fila).getByRole('button', { name: 'Cancelar actividad' })));
  expect(confirmar).toHaveBeenCalledWith(expect.stringContaining('Se conservara en el historial'));
  expect(modificarActividad).toHaveBeenCalledWith(58, { estado: 'Cancelado' });
  expect(borrarActividad).not.toHaveBeenCalled();
  expect(screen.getByTestId('actividad-58')).toHaveAttribute('data-estado', 'Cancelado');
  expect(within(fila).queryByRole('button', { name: 'Cancelar actividad' })).not.toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Actividad cancelada');
  fireEvent.click(within(fila).getByRole('button', { name: 'Editar actividad' }));
  const modal = screen.getByText('Editar actividad').closest('.modal-content');
  expect(within(within(modal).getByText('Estado').parentElement).getByRole('combobox')).toHaveValue('Cancelado');
  expect(within(modal).getByDisplayValue('Instalacion Chidhuapi')).toBeInTheDocument();
  expect(within(modal).getByDisplayValue('2026-12-04')).toBeInTheDocument();
  expect(within(modal).getByDisplayValue('2026-12-06')).toBeInTheDocument();
});

test('rechazar la confirmacion no cambia ni elimina la actividad', async () => {
  jest.spyOn(window, 'confirm').mockReturnValue(false);
  const fila = await abrirProgramada();
  fireEvent.click(within(fila).getByRole('button', { name: 'Cancelar actividad' }));
  expect(modificarActividad).not.toHaveBeenCalled();
  expect(borrarActividad).not.toHaveBeenCalled();
  expect(fila).toHaveAttribute('data-estado', 'En progreso');
});

test('fallo del servidor conserva el estado y permite reintentar', async () => {
  jest.spyOn(window, 'confirm').mockReturnValue(true);
  modificarActividad.mockRejectedValueOnce({ response: { data: { message: 'La instalacion ya esta confirmada.' } } }).mockResolvedValueOnce({});
  const fila = await abrirProgramada();
  await act(async () => fireEvent.click(within(fila).getByRole('button', { name: 'Cancelar actividad' })));
  expect(fila).toHaveAttribute('data-estado', 'En progreso');
  expect(screen.getByRole('status')).toHaveTextContent('La instalacion ya esta confirmada');
  expect(within(fila).getByRole('button', { name: 'Cancelar actividad' })).toBeEnabled();
  await act(async () => fireEvent.click(within(fila).getByRole('button', { name: 'Cancelar actividad' })));
  expect(fila).toHaveAttribute('data-estado', 'Cancelado');
});

test('bloquea acciones y evita solicitudes duplicadas mientras cancela', async () => {
  jest.spyOn(window, 'confirm').mockReturnValue(true);
  let resolver;
  modificarActividad.mockImplementation(() => new Promise((resolve) => { resolver = resolve; }));
  const fila = await abrirProgramada();
  const boton = within(fila).getByRole('button', { name: 'Cancelar actividad' });
  fireEvent.click(boton);
  fireEvent.click(boton);
  expect(modificarActividad).toHaveBeenCalledTimes(1);
  expect(boton).toBeDisabled();
  expect(within(fila).getByRole('button', { name: 'Editar actividad' })).toBeDisabled();
  expect(within(fila).getByRole('button', { name: 'Eliminar actividad' })).toBeDisabled();
  await act(async () => resolver({}));
});

test.each(['Finalizado', 'Cancelado', 'cancelada', 'Anulado'])('no ofrece cancelar una actividad en estado %s', async (estado) => {
  const fila = await abrirProgramada({ estado });
  expect(within(fila).queryByRole('button', { name: 'Cancelar actividad' })).not.toBeInTheDocument();
  expect(within(fila).getByRole('button', { name: 'Editar actividad' })).toBeInTheDocument();
});

const nuevaActividad = async () => {
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Calendario /></MemoryRouter>);
  await waitFor(() => expect(cargarEncargados).toHaveBeenCalled());
  fireEvent.click(screen.getByRole('button', { name: /Nueva actividad/ }));
  const modal = screen.getByText('Crear actividad').closest('.modal-content');
  const control = (label, role = 'combobox') => within(within(modal).getByText(label).parentElement).getByRole(role);
  fireEvent.change(control('Tipo de actividad'), { target: { value: 'Instalacion' } });
  fireEvent.change(control('Cliente'), { target: { value: '1' } });
  fireEvent.keyDown(control('Centro'), { key: 'ArrowDown' });
  fireEvent.click(screen.getByRole('option', { name: /Centro A - Cliente A Activo/ }));
  fireEvent.change(control('Tecnico'), { target: { value: '9' } });
  fireEvent.change(control('Nombre de la actividad', 'textbox'), { target: { value: 'Instalar equipos' } });
  return modal;
};

describe('Disponibilidad con apoyos y cancelaciones', () => {
  const tecnicos = [
    { id_encargado: 1001, user_id: 43, nombre_encargado: 'Jonathan Mora' },
    { id_encargado: 1002, user_id: 44, nombre_encargado: 'Felipe Ortega' },
    { id_encargado: 1003, user_id: 45, nombre_encargado: 'Franco Dinamarca' }
  ];
  const cancelada = {
    ...actividadProgramada, estado: 'Cancelado', fecha_inicio: '2026-12-03', fecha_termino: '2026-12-04',
    centro: { nombre: 'Chidhuapi', cliente: 'Aquachile' },
    encargado_principal: tecnicos[0], encargado_ayudante: tecnicos[1]
  };
  const preparar = async (actividades = [cancelada]) => {
    cargarEncargados.mockResolvedValue(tecnicos);
    cargarActividades.mockResolvedValue(actividades);
    obtenerArmados.mockResolvedValue([{
      id_armado: 27, estado: 'finalizado', tecnico_id: 43, tecnico: { id: 43, nombre: 'Jonathan Mora' },
      tecnicos_asignados: [{ id: 43, nombre: 'Jonathan Mora' }, { id: 44, nombre: 'Felipe Ortega' }],
      fecha_asignacion: '2026-11-30', fecha_inicio: '2026-11-30', fecha_cierre: '2026-12-02',
      centro: { nombre: 'Chidhuapi', cliente: 'Aquachile' }
    }]);
    const vista = render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Calendario /></MemoryRouter>);
    await waitFor(() => expect(vista.container.querySelectorAll('.week-day-armado')).toHaveLength(6));
    return vista.container;
  };
  const filaSemanal = (container, nombre) => within(container.querySelector('.week-days-grid').closest('table')).getByText(nombre).closest('tr');
  const filaMensual = (container, nombre) => within(container.querySelector('.disponibilidad-14-table')).getByText(nombre).closest('tr');

  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 4, 12));
  });
  afterEach(() => jest.useRealTimers());

  test('ambos tecnicos ven el armado y la cancelacion en rojo sin proximo hito ficticio', async () => {
    const container = await preparar();
    for (const nombre of ['Jonathan Mora', 'Felipe Ortega']) {
      const fila = filaSemanal(container, nombre);
      expect(fila.querySelectorAll('.week-day-armado')).toHaveLength(3);
      expect(fila.querySelectorAll('.week-day-cancelado')).toHaveLength(2);
      expect(fila.querySelector('.badge')).toHaveTextContent('Instalaci\u00f3n cancelada');
      expect(fila.querySelector('.badge')).toHaveClass('bg-danger');
      expect(fila).toHaveTextContent('Sin salida programada');
      const mensual = filaMensual(container, nombre);
      expect(mensual.querySelectorAll('.disp-cancelado')).toHaveLength(1);
      expect(mensual.querySelector('.disp-cancelado').parentElement.title).toContain('Chidhuapi');
      expect(mensual.querySelector('.disp-cancelado').parentElement.title).toContain('Instalaci\u00f3n cancelada');
      expect(fila.querySelector('.week-day-cancelado')).toHaveTextContent('Instalaci\u00f3n cancelada');
      expect(mensual.querySelector('.disp-cancelado').parentElement.title).toContain('No ocupa al tecnico');
    }
    expect(filaSemanal(container, 'Franco Dinamarca')).toHaveTextContent('Disponible hoy');
    expect(filaMensual(container, 'Franco Dinamarca').querySelector('.disp-cancelado')).toBeNull();
    fireEvent.click(screen.getByTitle('Ver 30 d\u00edas anteriores'));
    for (const nombre of ['Jonathan Mora', 'Felipe Ortega']) {
      expect(filaMensual(container, nombre).querySelectorAll('.disp-armado')).toHaveLength(3);
    }
  });

  test('una cancelacion no oculta otra actividad vigente el mismo dia', async () => {
    const container = await preparar([cancelada, { ...cancelada, id_actividad: 59, estado: 'En progreso' }]);
    for (const nombre of ['Jonathan Mora', 'Felipe Ortega']) {
      const fila = filaSemanal(container, nombre);
      expect(fila.querySelector('.badge')).toHaveTextContent('En terreno hoy');
      expect(fila.querySelector('.badge')).not.toHaveClass('bg-danger');
      expect(fila.querySelectorAll('.week-day-terreno')).toHaveLength(2);
      expect(fila.querySelectorAll('.week-day-cancellation')).toHaveLength(2);
      const celda = filaMensual(container, nombre).querySelector('.disp-terreno').parentElement;
      expect(celda.title).toContain('Terreno:');
      expect(celda.title).toContain('Instalaci\u00f3n cancelada:');
      expect(celda.querySelector('.disp-cancellation-marker')).not.toBeNull();
    }
  });

  test('la cancelacion respeta el bloqueo de disponibilidad y sus fechas originales', async () => {
    obtenerBloqueosTecnicos.mockResolvedValue([{
      id_bloqueo: 1, tecnico_id: 1001, estado: 'activo', tipo: 'vacaciones', fecha_inicio: '2026-12-04', fecha_fin: '2026-12-04'
    }]);
    const container = await preparar();
    expect(filaSemanal(container, 'Jonathan Mora').querySelector('.badge')).toHaveTextContent('No disponible hoy');
    expect(filaMensual(container, 'Jonathan Mora').querySelector('.disp-bloqueado').parentElement.title).toContain('Instalaci\u00f3n cancelada:');
    const dias = filaSemanal(container, 'Felipe Ortega').querySelectorAll('.week-day-card');
    expect(dias[5]).toHaveTextContent('Libre');
    expect(dias[6]).toHaveTextContent('Libre');
  });

  test('cancelar desde la tabla actualiza inmediatamente las dos vistas', async () => {
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    const container = await preparar([{ ...cancelada, estado: 'Pendiente' }]);
    expect(filaSemanal(container, 'Felipe Ortega').querySelector('.badge')).toHaveTextContent('En terreno hoy');
    await act(async () => fireEvent.click(within(screen.getByTestId('actividad-58')).getByRole('button', { name: 'Cancelar actividad' })));
    expect(filaSemanal(container, 'Felipe Ortega').querySelector('.badge')).toHaveTextContent('Instalaci\u00f3n cancelada');
    expect(filaMensual(container, 'Felipe Ortega').querySelector('.disp-cancelado')).not.toBeNull();
  });

  test('una instalacion cancelada junto al armado no se presenta como armado cancelado', async () => {
    const container = await preparar([{ ...cancelada, fecha_inicio: '2026-12-02', nombre_actividad: 'Armado Chidhuapi' }]);
    for (const nombre of ['Jonathan Mora', 'Felipe Ortega']) {
      const fila = filaSemanal(container, nombre);
      const miercoles = fila.querySelectorAll('.week-day-card')[2];
      expect(miercoles).toHaveClass('week-day-armado');
      expect(miercoles.querySelector('.week-day-status')).toHaveTextContent(/^Armado$/);
      expect(miercoles.querySelector('.week-day-cancellation')).toHaveTextContent('Instalaci\u00f3n cancelada');
      expect(fila).not.toHaveTextContent('Armado cancelado');
      expect(miercoles.title).toContain('Instalaci\u00f3n cancelada:');
    }
  });
});

test('el correo es opcional y envia la solicitud al guardar una nueva actividad', async () => {
  agregarActividad.mockResolvedValue({ id_actividad: 7, aviso_correo: { estado: 'enviado', mensaje: 'Correo enviado.', sin_correo: [] } });
  const modal = await nuevaActividad();
  const checkbox = within(modal).getByRole('checkbox', { name: 'Notificar por correo a los asignados' });
  expect(checkbox).not.toBeChecked();
  fireEvent.click(checkbox);
  await act(async () => fireEvent.click(within(modal).getByRole('button', { name: /Guardar cambios/ })));
  expect(agregarActividad).toHaveBeenCalledWith(expect.objectContaining({ notificar_por_correo: true }));
  expect(screen.getByRole('status')).toHaveTextContent('Actividad guardada correctamente. Correo enviado.');
  expect(screen.getByRole('status')).toHaveClass('alert-success');
  expect(screen.queryByText('Crear actividad')).not.toBeInTheDocument();
});

test('sin marcar el checkbox no solicita correo', async () => {
  const modal = await nuevaActividad();
  await act(async () => fireEvent.click(within(modal).getByRole('button', { name: /Guardar cambios/ })));
  expect(agregarActividad).toHaveBeenCalledWith(expect.objectContaining({ notificar_por_correo: false }));
});

test('fallo de correo confirma guardado y advierte sin dejar el formulario para duplicar', async () => {
  agregarActividad.mockResolvedValue({ id_actividad: 7, aviso_correo: { estado: 'error', mensaje: 'No se pudo conectar al correo.' } });
  const modal = await nuevaActividad();
  fireEvent.click(within(modal).getByRole('checkbox'));
  await act(async () => fireEvent.click(within(modal).getByRole('button', { name: /Guardar cambios/ })));
  expect(screen.getByRole('status')).toHaveClass('alert-warning');
  expect(screen.getByRole('status')).toHaveTextContent('Actividad guardada correctamente. No se pudo conectar al correo.');
  expect(agregarActividad).toHaveBeenCalledTimes(1);
  expect(screen.queryByText('Crear actividad')).not.toBeInTheDocument();
});

test('avisa si falta correo a un asignado aunque se haya enviado a los demas', async () => {
  agregarActividad.mockResolvedValue({ id_actividad: 7, aviso_correo: { estado: 'enviado',
    mensaje: 'Correo enviado. Sin correo valido: Apoyo.', sin_correo: ['Apoyo'] } });
  const modal = await nuevaActividad();
  fireEvent.click(within(modal).getByRole('checkbox'));
  await act(async () => fireEvent.click(within(modal).getByRole('button', { name: /Guardar cambios/ })));
  expect(screen.getByRole('status')).toHaveClass('alert-warning');
  expect(screen.getByRole('status')).toHaveTextContent('Apoyo');
});

test('mientras guarda y envia evita otro guardado y bloquea el formulario', async () => {
  let resolver;
  agregarActividad.mockImplementation(() => new Promise((resolve) => { resolver = resolve; }));
  const modal = await nuevaActividad();
  fireEvent.click(within(modal).getByRole('checkbox'));
  fireEvent.click(within(modal).getByRole('button', { name: /Guardar cambios/ }));
  const enviando = within(modal).getByRole('button', { name: 'Guardando y enviando correo...' });
  expect(enviando).toBeDisabled();
  fireEvent.click(enviando);
  expect(agregarActividad).toHaveBeenCalledTimes(1);
  expect(within(modal).getByRole('checkbox')).toBeDisabled();
  await act(async () => resolver({ id_actividad: 7, aviso_correo: { estado: 'enviado', mensaje: 'Correo enviado.' } }));
});

test('asignar armado incluye la solicitud de correo y usa la respuesta del backend', async () => {
  agregarArmado.mockResolvedValue({ id_armado: 8, aviso_correo: { estado: 'enviado', mensaje: 'Correo enviado.', sin_correo: [] } });
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Calendario /></MemoryRouter>);
  await waitFor(() => expect(cargarEncargados).toHaveBeenCalled());
  fireEvent.click(screen.getByRole('button', { name: /Asignar armado/ }));
  const modal = screen.getByRole('heading', { name: /Asignar armado/ }).closest('.modal-content');
  const selectors = within(modal).getAllByRole('combobox');
  const cliente = selectors.find((select) => within(select).queryByRole('option', { name: 'Cliente A' }));
  fireEvent.change(cliente, { target: { value: '1' } });
  const centro = within(modal).getByRole('combobox', { name: 'Centro' });
  fireEvent.keyDown(centro, { key: 'ArrowDown' });
  fireEvent.click(screen.getByRole('option', { name: /Centro A - Cliente A Activo/ }));
  const tecnico = selectors.find((select) => within(select).queryByRole('option', { name: 'Instalador' }));
  fireEvent.change(tecnico, { target: { value: '90' } });
  const checkbox = within(modal).getByRole('checkbox');
  expect(checkbox).not.toBeChecked();
  fireEvent.click(checkbox);
  await act(async () => fireEvent.click(within(modal).getByRole('button', { name: /Guardar asignacion/ })));
  expect(agregarArmado).toHaveBeenCalledWith(expect.objectContaining({ tecnico_id: 90, centro_id: 1, notificar_por_correo: true }));
  expect(screen.getByRole('status')).toHaveTextContent('Armado asignado correctamente. Correo enviado.');
});

test('asignar armado identifica centros homonimos por estado y guarda el activo', async () => {
  cargarCentrosClientes.mockResolvedValue([
    { id: 140, nombre: 'Chidhuapi', cliente_id: 2, cliente: 'Aquachile', estado: 'cese' },
    { id: 179, nombre: 'chidhuapi', cliente_id: 2, cliente: 'Aquachile', estado: 'activo' },
  ]);
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Calendario /></MemoryRouter>);
  await waitFor(() => expect(cargarEncargados).toHaveBeenCalled());
  fireEvent.click(screen.getByRole('button', { name: /Asignar armado/ }));
  const modal = screen.getByRole('heading', { name: /Asignar armado/ }).closest('.modal-content');
  const selectors = within(modal).getAllByRole('combobox');
  const cliente = selectors.find((select) => within(select).queryByRole('option', { name: 'Aquachile' }));
  fireEvent.change(cliente, { target: { value: '2' } });
  const centro = within(modal).getByRole('combobox', { name: 'Centro' });
  fireEvent.keyDown(centro, { key: 'ArrowDown' });
  fireEvent.click(screen.getByRole('option', { name: /Chidhuapi - Aquachile Cesado/ }));
  expect(within(modal).getByRole('status')).toHaveTextContent('Este centro esta cesado');
  fireEvent.keyDown(centro, { key: 'ArrowDown' });
  fireEvent.click(screen.getByRole('option', { name: /chidhuapi - Aquachile Activo/ }));
  expect(within(modal).queryByRole('status')).not.toBeInTheDocument();
  const tecnico = selectors.find((select) => within(select).queryByRole('option', { name: 'Instalador' }));
  fireEvent.change(tecnico, { target: { value: '90' } });
  await act(async () => fireEvent.click(within(modal).getByRole('button', { name: /Guardar asignacion/ })));
  expect(agregarArmado).toHaveBeenCalledWith(expect.objectContaining({ tecnico_id: 90, centro_id: 179 }));
});

test('calendar sends chosen armado together with installer and planned date', async () => {
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Calendario /></MemoryRouter>);
  await waitFor(() => expect(obtenerArmados).toHaveBeenCalled());
  fireEvent.click(screen.getByRole('button', { name: /Nueva actividad/ }));
  const modal = screen.getByText('Crear actividad').closest('.modal-content');
  const control = (label, role = 'combobox') => within(within(modal).getByText(label).parentElement).getByRole(role);
  fireEvent.change(control('Tipo de actividad'), { target: { value: 'Instalacion' } });
  fireEvent.change(control('Cliente'), { target: { value: '1' } });
  fireEvent.keyDown(control('Centro'), { key: 'ArrowDown' });
  fireEvent.click(screen.getByRole('option', { name: /Centro A - Cliente A Activo/ }));
  const selector = within(modal).getByLabelText('Armado asociado (opcional)');
  await waitFor(() => expect(within(selector).getByRole('option', { name: /Armado #4/ })).toBeInTheDocument());
  fireEvent.change(selector, { target: { value: '4' } });
  fireEvent.change(control('Tecnico'), { target: { value: '9' } });
  fireEvent.change(control('Nombre de la actividad', 'textbox'), { target: { value: 'Instalar equipos' } });
  fireEvent.change(within(modal).getByText('Fecha inicio').parentElement.querySelector('input'), { target: { value: '2026-10-20' } });
  await act(async () => { fireEvent.click(within(modal).getByRole('button', { name: /Guardar cambios/ })); });
  expect(agregarActividad).toHaveBeenCalledWith(expect.objectContaining({
    armado_id: 4, centro_id: 1, area: 'Instalacion', tecnico_encargado: 9, fecha_inicio: '2026-10-20',
  }));
});

test('nueva actividad distingue activo y cese por color y guarda el centro elegido', async () => {
  cargarCentrosClientes.mockResolvedValue([
    { id: 140, nombre: 'Chidhuapi', cliente_id: 2, cliente: 'Aquachile', estado: 'cese' },
    { id: 179, nombre: 'chidhuapi', cliente_id: 2, cliente: 'Aquachile', estado: 'activo' },
  ]);
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Calendario /></MemoryRouter>);
  await waitFor(() => expect(cargarEncargados).toHaveBeenCalled());
  fireEvent.click(screen.getByRole('button', { name: /Nueva actividad/ }));
  const modal = screen.getByText('Crear actividad').closest('.modal-content');
  const control = (label, role = 'combobox') => within(within(modal).getByText(label).parentElement).getByRole(role);
  fireEvent.change(control('Cliente'), { target: { value: '2' } });
  const centro = within(modal).getByRole('combobox', { name: 'Centro' });
  fireEvent.keyDown(centro, { key: 'ArrowDown' });
  const activo = screen.getByRole('option', { name: /chidhuapi - Aquachile Activo/ });
  const cese = screen.getByRole('option', { name: /Chidhuapi - Aquachile Cesado/ });
  expect(within(activo).getByText('Activo')).toHaveStyle({ color: '#166534' });
  expect(within(cese).getByText('Cesado')).toHaveStyle({ color: '#9a3412' });
  fireEvent.click(cese);
  expect(within(modal).getByRole('status')).toHaveTextContent('antes de continuar');
  expect(within(modal).getByText('Cesado')).toHaveStyle({ color: '#9a3412' });
  fireEvent.keyDown(centro, { key: 'ArrowDown' });
  fireEvent.click(screen.getByRole('option', { name: /chidhuapi - Aquachile Activo/ }));
  expect(within(modal).queryByRole('status')).not.toBeInTheDocument();
  expect(within(modal).getByText('Activo')).toHaveStyle({ color: '#166534' });
  fireEvent.change(control('Tipo de actividad'), { target: { value: 'Instalacion' } });
  fireEvent.change(control('Tecnico'), { target: { value: '9' } });
  fireEvent.change(control('Nombre de la actividad', 'textbox'), { target: { value: 'Instalar Chidhuapi' } });
  await act(async () => fireEvent.click(within(modal).getByRole('button', { name: /Guardar cambios/ })));
  expect(agregarActividad).toHaveBeenCalledWith(expect.objectContaining({ centro_id: 179 }));
});

test('cambiar cliente limpia el centro seleccionado y filtra las opciones de actividad', async () => {
  cargarCentrosClientes.mockResolvedValue([
    { id: 1, nombre: 'Centro A', cliente_id: 1, cliente: 'Cliente A', estado: 'activo' },
    { id: 2, nombre: 'Centro B', cliente_id: 2, cliente: 'Cliente B', estado: 'cese' },
  ]);
  const modal = await nuevaActividad();
  const cliente = within(within(modal).getByText('Cliente').parentElement).getByRole('combobox');
  fireEvent.change(cliente, { target: { value: '2' } });
  expect(within(modal).queryByText('Centro A - Cliente A')).not.toBeInTheDocument();
  expect(within(modal).getByText('Selecciona centro')).toBeInTheDocument();
  fireEvent.keyDown(within(modal).getByRole('combobox', { name: 'Centro' }), { key: 'ArrowDown' });
  expect(screen.getAllByRole('option').filter((opcion) => opcion.id.includes('-option-'))).toHaveLength(1);
  expect(screen.getByRole('option', { name: /Centro B - Cliente B Cesado/ })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: /Centro A - Cliente A Activo/ })).not.toBeInTheDocument();
});

test('edit activity displays the installation end date supplied by its report', async () => {
  cargarActividades.mockResolvedValue([{
    id_actividad: 58, nombre_actividad: 'Instalacion Isla Colorada', area: 'Instalacion', estado: 'Finalizado',
    armado_id: 4, fecha_inicio: '2026-09-10', fecha_termino: '2026-09-13',
    centro: { id_centro: 1, nombre: 'Centro A', cliente_id: 1, cliente: 'Cliente A' },
    encargado_principal: { id_encargado: 9, nombre_encargado: 'Instalador' }, tecnicos_asignados: [],
  }]);
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Calendario /></MemoryRouter>);
  const fila = await screen.findByTestId('actividad-58');
  fireEvent.click(fila.querySelector('button.btn-warning'));
  const modal = screen.getByText('Editar actividad').closest('.modal-content');
  expect(within(modal).getByText('Centro A - Cliente A')).toBeInTheDocument();
  expect(within(modal).getByText('Activo')).toHaveStyle({ color: '#166534' });
  expect(within(modal).getByText(/Fecha t.rmino/).parentElement.querySelector('input')).toHaveValue('2026-09-13');
  expect(within(modal).getByText('Fecha inicio').parentElement.querySelector('input')).toHaveValue('2026-09-10');
});
