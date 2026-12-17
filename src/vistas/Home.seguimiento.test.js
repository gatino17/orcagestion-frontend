import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import Home from './Home';
import { obtenerArmados, obtenerCasosIsmael, obtenerGuiasSalidaArmado, obtenerSoportes, confirmarInstalacionArmado } from '../api';
import { cargarActividades } from '../controllers/actividadesControllers';
import { cargarEncargados } from '../controllers/encargadosControllers';
import { cargarCentrosClientes } from '../controllers/centrosControllers';
import { fechaHoyChile } from '../utils/seguimientoArmado';
import { MemoryRouter } from 'react-router-dom';
import PrivateRoute from '../components/PrivateRoute';

jest.mock('../api', () => ({ obtenerArmados: jest.fn(), obtenerCasosIsmael: jest.fn(),
  obtenerGuiasSalidaArmado: jest.fn(), obtenerSoportes: jest.fn(), confirmarInstalacionArmado: jest.fn() }));
jest.mock('../controllers/actividadesControllers', () => ({ cargarActividades: jest.fn(), modificarActividad: jest.fn(), agregarActividad: jest.fn() }));
jest.mock('../controllers/encargadosControllers', () => ({ cargarEncargados: jest.fn() }));
jest.mock('../controllers/centrosControllers', () => ({ cargarCentrosClientes: jest.fn() }));
jest.mock('@fullcalendar/react', () => () => null);
jest.mock('@fullcalendar/daygrid', () => ({}));
jest.mock('@fullcalendar/interaction', () => ({}));
jest.mock('@fullcalendar/timegrid', () => ({}));
jest.mock('@fullcalendar/core/locales/es', () => ({}));
jest.mock('react-data-table-component', () => () => null);
jest.mock('socket.io-client', () => ({ io: () => ({ on: jest.fn(), off: jest.fn(), disconnect: jest.fn() }) }));
jest.setTimeout(15000);

const armado = (id, cambios = {}) => ({ id_armado: id, centro: { nombre: `Centro ${id}`, cliente: 'Cliente A' },
  estado: 'finalizado', fecha_asignacion: '2026-10-01', fecha_cierre: '2026-10-10',
  tecnico: { nombre: 'Jorge' }, total_cajas: 2,
  seguimiento: { fecha_asignacion: '2026-10-01', fecha_inicio: '2026-10-02', fecha_fin_armado: '2026-10-10',
    despacho: { total_bultos: 2, bultos_enviados: 2, completo: true, fecha_completo: '2026-10-15' },
    puede_confirmar_instalacion: true, actas: [],
    asignacion_instalacion: { asignada: true, fecha_inicio: '2000-01-01', estado: 'En progreso', actividad_id: 7, instaladores: [{ nombre: 'Instalador de terreno' }] },
  }, ...cambios });

beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
});
beforeEach(() => {
  jest.clearAllMocks();
  cargarCentrosClientes.mockResolvedValue([]);
  cargarEncargados.mockResolvedValue([]);
  cargarActividades.mockResolvedValue([]);
  obtenerCasosIsmael.mockResolvedValue([]);
  obtenerSoportes.mockResolvedValue([]);
  obtenerGuiasSalidaArmado.mockResolvedValue([]);
  obtenerArmados.mockResolvedValue([armado(1)]);
});
const tarjeta = () => screen.getByText('Trabajo en curso de hoy').closest('.home-work-card');

const armadoCancelado = (fecha = fechaHoyChile()) => armado(1, { seguimiento: { ...armado(1).seguimiento,
  despacho: { total_bultos: 2, bultos_enviados: 0, bultos_recibidos: 0, completo: false, recepcion_completa: false,
    suspendido: true, cancelacion: { numero_guia: 'GS-27-01', motivo_cancelacion: 'Cambio de centro',
      cancelado_por_nombre: 'Encargado bodega', fecha_cancelacion: `${fecha}T15:00:00Z`, fecha_cancelacion_chile: fecha } },
} });

test('Home muestra cancelacion roja en despacho con motivo sin completar recepcion ni instalacion', async () => {
  obtenerArmados.mockResolvedValue([armadoCancelado()]);
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
  const pasos = within(within(tarjeta()).getByRole('list', { name: 'Seguimiento del armado' })).getAllByRole('listitem');
  expect(pasos.slice(0, 3).every((paso) => paso.classList.contains('is-done'))).toBe(true);
  expect(pasos[3]).toHaveClass('is-cancelled');
  expect(within(pasos[3]).getByLabelText('Cancelado')).toBeInTheDocument();
  expect(pasos[3]).toHaveTextContent('Despacho cancelado');
  expect(pasos[4]).not.toHaveClass('is-done');
  expect(pasos[5]).not.toHaveClass('is-done');
  const nota = within(tarjeta()).getByRole('note', { name: 'Detalle de cancelacion del despacho' });
  expect(nota).toHaveTextContent('Cambio de centro');
  expect(nota).toHaveTextContent('Encargado bodega');
  expect(nota).toHaveTextContent('GS-27-01');
  expect(tarjeta().querySelector('.from-armado')).toHaveClass('is-dispatch-cancelled');
  expect(within(tarjeta()).queryByText('Instalacion asignada')).not.toBeInTheDocument();
  expect(within(tarjeta()).queryByRole('button', { name: 'Confirmar instalacion' })).not.toBeInTheDocument();
  expect(within(tarjeta()).getByText('0 de 2 bultos enviados', { exact: false })).toBeInTheDocument();
});

test('cancelacion de un dia anterior oculta armado y no lo duplica como actividad vinculada', async () => {
  obtenerArmados.mockResolvedValue([armadoCancelado('2000-01-01'), armado(2)]);
  cargarActividades.mockResolvedValue([{ id_actividad: 7, armado_id: 1, area: 'Instalacion',
    estado: 'En progreso', fecha_inicio: '2000-01-01', centro: { nombre: 'Centro 1', cliente: 'Cliente A' } }]);
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Centro 2')).toBeInTheDocument());
  expect(within(tarjeta()).queryByText('Centro 1')).not.toBeInTheDocument();
  expect(tarjeta().querySelectorAll('.home-work-item')).toHaveLength(1);
});

test('una cancelacion parcial no oculta otros bultos en transito ni los marca cancelados', async () => {
  const item = armadoCancelado('2000-01-01');
  Object.assign(item.seguimiento.despacho, { suspendido: false, bultos_enviados: 1 });
  obtenerArmados.mockResolvedValue([item]);
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
  expect(within(tarjeta()).getByText('Despacho parcial')).toBeInTheDocument();
  expect(within(tarjeta()).getByRole('note')).toHaveTextContent('Cancelacion parcial');
  expect(tarjeta().querySelector('.is-cancelled')).not.toBeInTheDocument();
  expect(tarjeta().querySelector('.from-armado')).not.toHaveClass('is-dispatch-cancelled');
});

test('inventory with Home permission sees all timelines without permission to edit armados', async () => {
  const payload = { rol: 'inventario', paginas: ['inicio', 'inventario_bodega'] };
  localStorage.setItem('token', `e30.${btoa(JSON.stringify(payload))}.test`);
  const lista = [armado(1, { estado: 'prefinalizado', seguimiento: { ...armado(1).seguimiento, puede_confirmar_instalacion: false } }),
    armado(2, { seguimiento: { ...armado(2).seguimiento, puede_confirmar_instalacion: false } })];
  obtenerArmados.mockResolvedValue(lista);
  try {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <PrivateRoute requiredPage="inicio" allowedRoles={['admin', 'tecnico', 'soporte', 'operaciones', 'finanzas']}>
        <Home />
      </PrivateRoute>
    </MemoryRouter>);
    await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
    expect(within(tarjeta()).getByText('Centro 2')).toBeInTheDocument();
    expect(within(tarjeta()).getAllByRole('list', { name: 'Seguimiento del armado' })).toHaveLength(2);
    expect(within(tarjeta()).queryByRole('button', { name: 'Confirmar instalacion' })).not.toBeInTheDocument();
    expect(obtenerArmados).toHaveBeenCalledWith();
  } finally { localStorage.removeItem('token'); }
});

test('finished armado remains in work card until explicitly installed', async () => {
  const instalacion = { fecha_instalacion: fechaHoyChile(), confirmado_por_nombre: 'Jorge' };
  confirmarInstalacionArmado.mockResolvedValue({ instalacion });
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
  expect(within(tarjeta()).getAllByText('Instalacion asignada')).toHaveLength(1);
  expect(tarjeta().querySelector('.from-armado')).not.toHaveClass('is-installed');
  fireEvent.click(within(tarjeta()).getByRole('button', { name: 'Confirmar instalacion' }));
  obtenerArmados.mockResolvedValue([{ ...armado(1), seguimiento: { ...armado(1).seguimiento, instalacion } }]);
  await act(async () => { fireEvent.submit(screen.getByRole('dialog').querySelector('form')); });
  await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument();
  expect(within(tarjeta()).getByText(/Instalacion confirmada por Jorge/)).toBeInTheDocument();
  expect(tarjeta().querySelector('.home-state-finalizado')).toHaveTextContent('Instalado');
  expect(tarjeta().querySelector('.from-armado')).toHaveClass('is-installed');
});

test('installation completed in mobile report is green without manual confirmation', async () => {
  obtenerArmados.mockResolvedValue([armado(1, { seguimiento: { ...armado(1).seguimiento, instalacion: {
    origen: 'informe_instalacion', fecha_instalacion: fechaHoyChile(), acta_entrega_id: 42,
    tecnicos: ['Gustavo Mella', 'Renato Vega'],
  } } })]);
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
  expect(tarjeta().querySelector('.home-state-finalizado')).toHaveTextContent('Instalado');
  expect(within(tarjeta()).getByText(/Instalacion registrada en informe/)).toHaveTextContent('Acta #42');
  expect(tarjeta().querySelector('.from-armado')).toHaveClass('is-installed');
  const creadorArmado = within(tarjeta()).getByText('Armado: Jorge');
  const instaladores = within(tarjeta()).getByText('Instalacion: Gustavo Mella / Renato Vega');
  expect(creadorArmado.parentElement).toBe(instaladores.parentElement);
  expect(creadorArmado.compareDocumentPosition(instaladores) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(within(tarjeta()).queryByRole('button', { name: /Confirmar instalacion/ })).not.toBeInTheDocument();
});

test('installed card falls back to assigned installers when legacy confirmation has no report names', async () => {
  obtenerArmados.mockResolvedValue([armado(1, { seguimiento: { ...armado(1).seguimiento, instalacion: {
    fecha_instalacion: fechaHoyChile(), confirmado_por_nombre: 'Admin',
  } } })]);
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
  expect(within(tarjeta()).getByText('Instalacion: Instalador de terreno')).toBeInTheDocument();
  expect(within(tarjeta()).queryByText('Instalacion: Admin')).not.toBeInTheDocument();
});

test('old installed and cancelled stay excluded without history button', async () => {
  obtenerArmados.mockResolvedValue([armado(1), armado(2, { seguimiento: { instalacion: { fecha_instalacion: '2000-01-01' } } }),
    armado(3, { estado: 'cancelado' })]);
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
  expect(within(tarjeta()).queryByText('Centro 2')).not.toBeInTheDocument();
  expect(within(tarjeta()).queryByRole('button', { name: /Ver instalados|Ocultar anteriores/ })).not.toBeInTheDocument();
  expect(within(tarjeta()).queryByText('Centro 3')).not.toBeInTheDocument();
});

test('more than six jobs can all be reached through pagination', async () => {
  obtenerArmados.mockResolvedValue(Array.from({ length: 8 }, (_, i) => armado(i + 1)));
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Pagina 1 de 2')).toBeInTheDocument());
  expect(tarjeta().querySelectorAll('.home-work-item')).toHaveLength(6);
  expect(tarjeta().querySelector('.home-work-count')).toHaveTextContent('8');
  fireEvent.click(within(tarjeta()).getByRole('button', { name: 'Siguiente' }));
  expect(tarjeta().querySelectorAll('.home-work-item')).toHaveLength(2);
  expect(within(tarjeta()).getByText('Centro 8')).toBeInTheDocument();
});

test('regular activities and Ismael cases remain alongside armados', async () => {
  cargarActividades.mockResolvedValue([{ id_actividad: 7, nombre_actividad: 'Visita', area: 'Instalacion',
    estado: 'En progreso', fecha_inicio: '2026-10-01', centro: { nombre: 'Actividad centro', cliente: 'Cliente A' } }]);
  obtenerCasosIsmael.mockResolvedValue([{ id: 3, centro_nombre: 'Correo centro', cliente_nombre: 'Cliente A',
    estado: 'nuevo', hora_llegada: new Date().toISOString(), falla_especifica: 'Sin enlace' }]);
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
  expect(within(tarjeta()).getByText('Actividad centro')).toBeInTheDocument();
  expect(within(tarjeta()).getByText('Entrada Ismael')).toBeInTheDocument();
  expect(within(tarjeta()).getAllByRole('list', { name: 'Seguimiento del armado' })).toHaveLength(1);
});

test.each([
  ['Retiro', 'Visita programada', 0, true, true],
  [' RETIRO ', 'Visita programada', 0, true, true],
  ['Retiro', 'Visita programada', 123, true, true],
  [undefined, 'Retiro', 0, true, true],
  ['Instalacion', 'Retiro de equipos antiguos', 0, false, false],
  ['Mantencion', 'Revision en terreno', 123, false, true],
  ['Mantencion', 'Revision en terreno', 0, false, true],
  ['Mantenci\u00f3n', 'Revision en terreno', 0, false, true],
])('la etiqueta del tipo %j conserva su color y el estado de la actividad', async (area, nombre_actividad, soporte_id, esRetiro, cabeceraCompacta) => {
  cargarActividades.mockResolvedValue([{ id_actividad: 50, area, nombre_actividad, soporte_id,
    estado: 'En progreso', fecha_inicio: '2000-01-01',
    centro: { nombre: 'Centro actividad calendario', cliente: 'Cliente A' },
  }]);
  render(<Home />);
  const nombreCentro = await within(tarjeta()).findByText('Centro actividad calendario');
  const item = nombreCentro.closest('.home-work-item');
  const etiqueta = item.querySelector('.home-work-title-row .home-pill');
  expect(etiqueta).toHaveTextContent((area || nombre_actividad).trim());
  if (esRetiro) expect(etiqueta).toHaveClass('home-type-retiro');
  else {
    expect(etiqueta).not.toHaveClass('home-type-retiro');
    expect(etiqueta).toHaveClass(soporte_id ? 'home-state-en-progreso' : 'home-state-pendiente');
  }
  if (!cabeceraCompacta) {
    expect(item.querySelector('.home-work-client-row')).not.toBeInTheDocument();
    expect(item.querySelector('.home-work-meta .home-work-technicians')).toBeInTheDocument();
    expect(within(item).getByText('En progreso').parentElement).toBe(item);
    expect(item.querySelector('.home-work-status')).not.toBeInTheDocument();
  }
  expect(within(item).getByText('En progreso')).toHaveClass('home-state-en-progreso');
  expect(item.querySelectorAll('.home-type-retiro')).toHaveLength(esRetiro ? 1 : 0);
});

test.each([
  ['Mantencion', 'En progreso', 'fa-tools', { nombre_encargado: 'Jonathan Mora' }, null, 'Jonathan Mora'],
  ['Mantenci\u00f3n', 'En progreso', 'fa-tools', { nombre_encargado: 'Jonathan Mora' },
    { nombre_encargado: 'Yordi Huentelican' }, 'Jonathan Mora / Yordi Huentelican'],
  [' MANTENCION ', 'Pendiente', 'fa-clock', null, null, 'Tecnico pendiente'],
])('la mantencion %j usa la misma cabecera compacta que retiro sin duplicar datos', async (area, estado, icono, encargado_principal, encargado_ayudante, tecnicos) => {
  cargarActividades.mockResolvedValue([{ id_actividad: 50, area, estado, soporte_id: 123, fecha_inicio: '2000-01-01',
    encargado_principal, encargado_ayudante, centro: { nombre: 'prueba inventario', cliente: 'Caleta Bay' },
  }]);
  render(<Home />);
  const centro = await within(tarjeta()).findByText('prueba inventario');
  const item = centro.closest('.home-work-item');
  expect(item).toHaveClass('is-mantencion');
  expect(item).not.toHaveClass('is-retiro');
  const cabecera = item.querySelector('.home-work-title-row');
  const etiqueta = within(cabecera).getByText(estado);
  expect(etiqueta).toHaveClass('home-work-status');
  expect(etiqueta.querySelector(`.${icono}`)).toBeInTheDocument();
  const fila = item.querySelector('.home-work-client-row');
  expect(within(fila).getByText('Caleta Bay')).toBeInTheDocument();
  expect(within(fila).getByText(tecnicos)).toBeInTheDocument();
  expect(within(item).getAllByText(tecnicos)).toHaveLength(1);
  expect(within(item).getAllByText(estado)).toHaveLength(1);
  expect(item.querySelector('.home-work-meta .home-work-technicians')).not.toBeInTheDocument();
  expect(item.querySelector(':scope > .home-pill')).not.toBeInTheDocument();
});

test.each([
  [{ nombre_encargado: 'Yordi Huentelican', id_encargado: 10 }, null, 'Yordi Huentelican'],
  [{ nombre_encargado: 'Yordi Huentelican', id_encargado: 10 },
    { nombre_encargado: 'Jonathan Mora', id_encargado: 11 }, 'Yordi Huentelican / Jonathan Mora'],
  [null, null, 'Tecnico pendiente'],
])('el retiro ubica sus tecnicos junto al cliente sin duplicarlos en la fecha', async (encargado_principal, encargado_ayudante, label) => {
  cargarActividades.mockResolvedValue([{ id_actividad: 50, area: 'Retiro', nombre_actividad: 'Retiro de equipos',
    estado: 'En progreso', fecha_inicio: '2000-01-01', encargado_principal, encargado_ayudante,
    centro: { nombre: 'Calbuco retiro', cliente: 'salmones aysen' },
  }]);
  render(<Home />);
  const nombreCentro = await within(tarjeta()).findByText('Calbuco retiro');
  const item = nombreCentro.closest('.home-work-item');
  expect(item).toHaveClass('is-retiro');
  const fila = item.querySelector('.home-work-client-row');
  expect(within(fila).getByText('salmones aysen')).toBeInTheDocument();
  expect(within(fila).getByText(label)).toBeInTheDocument();
  expect(within(item).getAllByText(label)).toHaveLength(1);
  expect(item.querySelector('.home-work-meta .home-work-technicians')).not.toBeInTheDocument();
  expect(item.querySelector('.home-work-meta .fa-calendar-check')).toBeInTheDocument();
  const estado = within(item).getByText('En progreso');
  expect(estado.parentElement).toBe(item.querySelector('.home-work-title-row'));
  expect(estado).toHaveClass('home-work-status');
  expect(estado.querySelector('.fa-tools')).toHaveAttribute('aria-hidden', 'true');
  expect(within(item).getAllByText('En progreso')).toHaveLength(1);
  expect(item.querySelector(':scope > .home-pill')).not.toBeInTheDocument();
});

test.each([['Pendiente', 'fa-clock'], ['Sin estado', 'fa-info-circle']])(
  'el retiro %s mantiene su estado con un icono propio en la cabecera', async (estado, icono) => {
    cargarActividades.mockResolvedValue([{ id_actividad: 50, area: 'Retiro', soporte_id: 123,
      estado, fecha_inicio: '2000-01-01', centro: { nombre: 'Retiro pendiente', cliente: 'Cliente A' },
    }]);
    render(<Home />);
    const nombreCentro = await within(tarjeta()).findByText('Retiro pendiente');
    const item = nombreCentro.closest('.home-work-item');
    const etiqueta = within(item).getByText(estado);
    expect(etiqueta.parentElement).toBe(item.querySelector('.home-work-title-row'));
    expect(etiqueta.querySelector(`.${icono}`)).toBeInTheDocument();
    expect(item.querySelectorAll('.home-work-status')).toHaveLength(1);
  }
);

test.each(['Finalizado', 'Cancelado'])('un retiro %s no vuelve a mostrarse por su nueva etiqueta', async estado => {
  cargarActividades.mockResolvedValue([{ id_actividad: 50, area: 'Retiro', nombre_actividad: 'Retiro programado',
    estado, fecha_inicio: fechaHoyChile(), centro: { nombre: 'Centro retiro oculto', cliente: 'Cliente A' },
  }]);
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
  expect(within(tarjeta()).queryByText('Centro retiro oculto')).not.toBeInTheDocument();
});

test('guide error does not discard valid armados', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    obtenerGuiasSalidaArmado.mockRejectedValue(new Error('Error de guias'));
    render(<Home />);
    await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
    expect(within(tarjeta()).getByRole('list', { name: 'Seguimiento del armado' })).toBeInTheDocument();
    expect(within(tarjeta()).getByRole('alert')).toHaveTextContent('Esto no oculta los armados');
    expect(error).toHaveBeenCalled();
  } finally { error.mockRestore(); }
});

test('slow guides do not delay showing armados', async () => {
  let resolve;
  obtenerGuiasSalidaArmado.mockReturnValue(new Promise((done) => { resolve = done; }));
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
  expect(within(tarjeta()).queryByText('Cargando armados...')).not.toBeInTheDocument();
  await act(async () => { resolve([]); });
});

test('armado error is visible and retry restores the timeline', async () => {
  const error = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    obtenerArmados.mockRejectedValueOnce(new Error('Error de red'));
    render(<Home />);
    await waitFor(() => expect(within(tarjeta()).getByRole('alert')).toHaveTextContent('No se pudieron actualizar los armados'));
    fireEvent.click(within(tarjeta()).getByRole('button', { name: 'Reintentar carga de armados' }));
    await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
    expect(within(tarjeta()).queryByRole('alert')).not.toBeInTheDocument();
    expect(error).toHaveBeenCalled();
  } finally { error.mockRestore(); }
});

test('unassigned installation shows pending installers without confirmation action', async () => {
  obtenerArmados.mockResolvedValue([{ ...armado(1), seguimiento: { ...armado(1).seguimiento, asignacion_instalacion: null } }]);
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
  expect(within(tarjeta()).getAllByText('Pendiente de asignacion de instaladores')).toHaveLength(1);
  expect(within(tarjeta()).queryByRole('button', { name: 'Confirmar instalacion' })).not.toBeInTheDocument();
});

test('programmed installation status is shown only once', async () => {
  const item = armado(1);
  item.seguimiento.asignacion_instalacion.fecha_inicio = '2099-10-20';
  obtenerArmados.mockResolvedValue([item]);
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
  expect(within(tarjeta()).getAllByText('Instalacion programada')).toHaveLength(1);
  expect(within(tarjeta()).getByText('Instaladores: Instalador de terreno')).toBeInTheDocument();
});

test('different work status is retained alongside installer details', async () => {
  const item = armado(1);
  item.seguimiento.despacho = { total_bultos: 2, bultos_enviados: 1, completo: false };
  obtenerArmados.mockResolvedValue([item]);
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
  expect(within(tarjeta()).getByText('Despacho parcial')).toBeInTheDocument();
  expect(within(tarjeta()).getAllByText('Instalacion asignada')).toHaveLength(1);
});

test('linked installation shows installers separately and not as a duplicate work card', async () => {
  cargarActividades.mockResolvedValue([{ id_actividad: 7, armado_id: 1, nombre_actividad: 'Instalar sistema',
    area: 'Instalacion', estado: 'En progreso', fecha_inicio: '2000-01-01', centro: { nombre: 'Centro 1', cliente: 'Cliente A' } }]);
  render(<Home />);
  await waitFor(() => expect(within(tarjeta()).getByText('Centro 1')).toBeInTheDocument());
  expect(tarjeta().querySelectorAll('.home-work-item')).toHaveLength(1);
  expect(within(tarjeta()).getByText('Armado: Jorge')).toBeInTheDocument();
  expect(within(tarjeta()).getByText('Instaladores: Instalador de terreno')).toBeInTheDocument();
});

const eventoHome = (id, cambios = {}) => ({
  id_soporte: id, centro: { id_centro: id, nombre: `Centro evento ${id}`, cliente: 'Cliente prueba', area: 'Zona prueba' },
  fecha_soporte: fechaHoyChile(), estado: 'pendiente', tipo: 'terreno', prioridad: 'media',
  problema: `Evento de prueba ${id}`, ...cambios,
});

test('el resumen dice Total eventos abiertos y conserva el conteo de soportes abiertos', async () => {
  obtenerSoportes.mockResolvedValue([
    eventoHome(1, { responsabilidad_falla: 'cliente' }),
    eventoHome(2, { estado: 'en_proceso', responsabilidad_falla: 'orca' }),
    eventoHome(3, { estado: 'resuelto', fecha_cierre: fechaHoyChile() }),
  ]);
  render(<Home />);
  const resumen = screen.getByText('Total eventos abiertos').closest('button');
  await waitFor(() => expect(within(resumen).getByRole('heading', { name: '2' })).toBeInTheDocument());
  expect(screen.queryByText('Total fallas abiertas')).not.toBeInTheDocument();
});

test.each([
  ['cliente', 'Cliente', 'media', 'orca'],
  ['terceros', 'Terceros', 'baja', 'cliente'],
  [' TERCEROS ', 'Terceros', 'alta', 'orca'],
])('la responsabilidad %s aparece junto a la prioridad sin confundirse con el origen', async (responsabilidad_falla, label, prioridad, origen) => {
  obtenerSoportes.mockResolvedValue([eventoHome(1, { responsabilidad_falla, prioridad, origen })]);
  render(<Home />);
  const etiqueta = await screen.findByTitle(`Responsabilidad de la falla: ${label}`);
  const evento = etiqueta.closest('.support-priority-item');
  expect(within(evento).getByText('Evento de prueba 1')).toBeInTheDocument();
  expect(etiqueta).toHaveTextContent(label);
  expect(etiqueta.previousElementSibling).toHaveClass('support-priority-chip', `priority-${prioridad}`);
  expect(etiqueta.previousElementSibling).toHaveTextContent(prioridad);
});

test.each(['orca', 'por_determinar', undefined, null, ''])('la responsabilidad %j conserva el evento sin agregar una etiqueta', async (responsabilidad_falla) => {
  obtenerSoportes.mockResolvedValue([eventoHome(1, { responsabilidad_falla, origen: 'cliente' })]);
  render(<Home />);
  const problema = await screen.findByText('Evento de prueba 1');
  const evento = problema.closest('.support-priority-item');
  expect(evento).toBeInTheDocument();
  expect(evento.querySelector('.support-responsibility-chip')).not.toBeInTheDocument();
  expect(evento.querySelector('.support-priority-chip')).toHaveTextContent('media');
});

test('las etiquetas de responsabilidad no filtran los eventos de Soporte operativo', async () => {
  obtenerSoportes.mockResolvedValue(['cliente', 'terceros', 'orca', 'por_determinar'].map(
    (responsabilidad_falla, index) => eventoHome(index + 1, { responsabilidad_falla }),
  ));
  const { container } = render(<Home />);
  await waitFor(() => expect(container.querySelectorAll('.support-priority-item')).toHaveLength(4));
  expect(container.querySelectorAll('.support-responsibility-chip')).toHaveLength(2);
  expect(screen.getByTitle('Responsabilidad de la falla: Cliente')).toBeInTheDocument();
  expect(screen.getByTitle('Responsabilidad de la falla: Terceros')).toBeInTheDocument();
});
