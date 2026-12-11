import React, { act } from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { io } from 'socket.io-client';
import RevisionEquipos from './RevisionEquipos';
import * as api from '../api';

const mockEventos = new Map();
const mockSocket = {
  on: jest.fn((nombre, handler) => mockEventos.set(nombre, handler)),
  off: jest.fn((nombre) => mockEventos.delete(nombre)),
  disconnect: jest.fn(),
};
jest.mock('socket.io-client', () => ({ io: jest.fn(() => mockSocket) }));
jest.mock('../api', () => ({
  API_BASE_URL: 'http://localhost:5000/api',
  obtenerArmadosPendientesRevision: jest.fn(),
  reservarEquipoRevision: jest.fn(), cancelarReservaEquipoRevision: jest.fn(),
  obtenerTerrenosPendientesRevision: jest.fn(),
  obtenerOrdenesRevisionEquipos: jest.fn(), entregarDisponiblesRevisionABodega: jest.fn(),
  obtenerOrdenRevisionEquipos: jest.fn(), actualizarOrdenRevisionEquipos: jest.fn(), devolverOperativosRevisionABodega: jest.fn(),
}));
const fecha = new Date().toISOString();
const orden = (id, area, serie, cambios = {}) => ({ id_revision_orden: id, area, estado: 'cerrado', asignado_nombre: 'Responsable',
  fecha_asignacion: fecha, fecha_cierre: '2025-01-10T12:00:00', centro: { nombre: 'Centro A' }, cliente: { nombre: 'Cliente' },
  detalles: [{ id_revision_detalle: id * 10, equipo_nombre: `Equipo ${serie}`, numero_serie: serie, codigo: '001', resultado: 'operativo', disponible_bodega: false }], ...cambios });
const datos = () => [orden(1, 'pc', 'PC-01'), orden(2, 'energia', 'UPS-02'), orden(3, 'camaras', 'CAM-03', { estado: 'en_revision' })];
beforeEach(() => {
  jest.clearAllMocks();
  mockEventos.clear();
  io.mockReturnValue(mockSocket);
  mockSocket.on.mockImplementation((nombre, handler) => mockEventos.set(nombre, handler));
  mockSocket.off.mockImplementation((nombre) => mockEventos.delete(nombre));
  localStorage.clear();
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue(datos());
  api.obtenerTerrenosPendientesRevision.mockResolvedValue([]);
  api.obtenerArmadosPendientesRevision.mockResolvedValue([]);
  api.reservarEquipoRevision.mockResolvedValue({});
  api.cancelarReservaEquipoRevision.mockResolvedValue({});
  window.confirm = jest.fn(() => true);
  window.alert = jest.fn();
});
afterEach(() => { jest.useRealTimers(); });
function Ubicacion() {
  const location = useLocation();
  return <output data-testid="ubicacion">{location.pathname}{location.search}</output>;
}
const abrir = (ruta = '/revision-equipos') => render(<MemoryRouter initialEntries={[ruta]}><RevisionEquipos /><Ubicacion /></MemoryRouter>);
const abrirDisponibles = () => abrir('/revision-equipos?vista=disponibles');
const tablaActiva = () => screen.getByRole('table', { name: 'Bandeja de revision' });
const notificarCambio = async (evento = {}) => {
  await act(async () => {
    mockEventos.get('revision_updated')(evento);
    await new Promise((resolve) => setTimeout(resolve, 220));
  });
};

const sesionRol = (rol) => localStorage.setItem('token', `e30.${btoa(JSON.stringify({ rol, paginas: ['revision_equipos'] }))}.test`);

const terreno = { id_soporte: 1239, centro: { nombre: 'Aldachildo', cliente: 'Cliente' }, estado: 'pendiente', prioridad: 'alta',
  fecha_soporte: '2025-01-10', problema: 'Sin conexion', sugerencia: 'Llevar fuente', actividades: [] };

const trabajoArmado = { id_armado: 27, estado: 'pendiente', centro: { nombre: 'Chidhuapi', cliente: 'Cliente' }, tecnicos: [] };

test.each(['armado', 'mantencion'])('reserva desde la tarjeta de %s con el trabajo fijado aunque la tabla tenga otro filtro', async (tipo) => {
  api.obtenerArmadosPendientesRevision.mockResolvedValue([trabajoArmado]);
  api.obtenerTerrenosPendientesRevision.mockResolvedValue([terreno]);
  abrirDisponibles(); await screen.findByText('PC-01');
  fireEvent.change(screen.getByLabelText('Buscar equipo'), { target: { value: 'INEXISTENTE' } });
  fireEvent.click(screen.getByText(tipo === 'armado' ? 'Armados pendientes' : 'Mantenciones en terreno pendientes'));
  const registro = within(screen.getByRole('article', { name: tipo === 'armado' ? 'Armado #27' : 'Mantencion soporte #1239' }));
  fireEvent.click(registro.getByRole('button', { name: 'Reservar equipo' }));
  expect(screen.getByRole('dialog', { name: 'Reservar equipo' })).toBeVisible();
  expect(screen.queryByLabelText('Trabajo de destino')).toBeNull();
  fireEvent.click(screen.getByRole('radio', { name: /PC-01/ }));
  const reservados = datos();
  reservados[0].detalles[0].reserva = { id_reserva: 7, tipo, destino_id: tipo === 'armado' ? 27 : 1239, centro: 'Destino de prueba' };
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue(reservados);
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar reserva' }));
  await waitFor(() => expect(api.reservarEquipoRevision).toHaveBeenCalledWith(1, 10, { tipo, destino_id: tipo === 'armado' ? 27 : 1239 }));
  expect(await registro.findByRole('button', { name: /Ver reservas.*1/ })).toBeVisible();
  expect(api.entregarDisponiblesRevisionABodega).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText('Buscar equipo'), { target: { value: '' } });
  fireEvent.click(within(screen.getByRole('region', { name: 'Equipos disponibles' })).getByRole('button', { name: 'Cancelar reserva' }));
  fireEvent.change(screen.getByLabelText('Motivo de cancelacion'), { target: { value: 'Cambio de trabajo' } });
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue(datos());
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar reserva' }));
  expect(await screen.findByText('Reserva cancelada. La ubicacion del equipo no cambia.')).toBeVisible();
  expect(screen.queryByText('Equipo reservado para el trabajo seleccionado. No se registro una entrega fisica.')).toBeNull();
});

test('el atajo del rol Energia no ofrece equipos de PC ni los que ya tienen reserva', async () => {
  sesionRol('departamento energia');
  api.obtenerArmadosPendientesRevision.mockResolvedValue([trabajoArmado]);
  abrirDisponibles(); await screen.findByText('UPS-02');
  fireEvent.click(screen.getByText('Armados pendientes'));
  fireEvent.click(within(screen.getByRole('article', { name: 'Armado #27' })).getByRole('button', { name: 'Reservar equipo' }));
  expect(screen.getByRole('radio', { name: /UPS-02/ })).toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: /PC-01/ })).toBeNull();
});

test('las reservas visibles corresponden al trabajo exacto e incluyen entregas a bodega', async () => {
  const pc = orden(1, 'pc', 'PC-01');
  pc.detalles[0].reserva = { id_reserva: 7, tipo: 'armado', destino_id: 27, centro: 'Chidhuapi' };
  pc.detalles[0].disponible_bodega = true;
  const otro = orden(2, 'energia', 'UPS-02');
  otro.detalles[0].reserva = { id_reserva: 8, tipo: 'armado', destino_id: 28, centro: 'Chidhuapi' };
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([pc, otro]);
  api.obtenerArmadosPendientesRevision.mockResolvedValue([trabajoArmado]);
  abrirDisponibles();
  fireEvent.click(screen.getByText('Armados pendientes'));
  const registro = within(await screen.findByRole('article', { name: 'Armado #27' }));
  fireEvent.click(await registro.findByRole('button', { name: /Ver reservas.*1/ }));
  const modal = within(screen.getByRole('dialog', { name: 'Reservas del trabajo' }));
  expect(modal.getByText('Serie: PC-01')).toBeVisible();
  expect(modal.getByText('Entregado a bodega')).toBeVisible();
  expect(modal.queryByText('Serie: UPS-02')).toBeNull();
  expect(modal.queryByRole('button', { name: /confirmar|entregar/i })).toBeNull();
  expect(registro.getByRole('button', { name: 'Reservar equipo' })).toBeDisabled();
});

test('cuando se selecciona un departamento los atajos solo ofrecen su stock libre', async () => {
  api.obtenerArmadosPendientesRevision.mockResolvedValue([trabajoArmado]);
  abrirDisponibles(); await screen.findByText('PC-01');
  fireEvent.click(screen.getByRole('button', { name: 'PC', exact: true }));
  fireEvent.click(screen.getByText('Armados pendientes'));
  fireEvent.click(within(screen.getByRole('article', { name: 'Armado #27' })).getByRole('button', { name: 'Reservar equipo' }));
  expect(screen.getByRole('radio', { name: /PC-01/ })).toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: /UPS-02/ })).toBeNull();
});

test('agrupa armados y mantenciones sobre el buscador sin mezclar sus filtros con los equipos', async () => {
  api.obtenerTerrenosPendientesRevision.mockResolvedValue([terreno]);
  api.obtenerArmadosPendientesRevision.mockResolvedValue([{ id_armado: 27, estado: 'pendiente',
    centro: { nombre: 'Chidhuapi', cliente: 'Cliente' }, tecnicos: [{ id: 4, nombre: 'Jonathan Mora' }] }]);
  abrirDisponibles(); await screen.findByText('PC-01');
  const region = screen.getByRole('region', { name: 'Armados y mantenciones pendientes' });
  const herramientas = within(region);
  expect(herramientas.queryByLabelText('Buscar equipo')).toBeNull();
  expect(region.compareDocumentPosition(screen.getByLabelText('Buscar equipo')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  expect(herramientas.getByText('Armados pendientes')).toBeTruthy();
  expect(herramientas.getByText('Mantenciones en terreno pendientes')).toBeTruthy();
  expect(herramientas.queryByText('PC-01')).toBeNull();
  fireEvent.click(herramientas.getByText('Mantenciones en terreno pendientes'));
  expect(await herramientas.findByRole('article', { name: 'Mantencion soporte #1239' })).toBeTruthy();
  fireEvent.click(herramientas.getByText('Armados pendientes'));
  expect(await herramientas.findByRole('article', { name: 'Armado #27' })).toBeTruthy();
  fireEvent.change(herramientas.getByLabelText('Buscar armado'), { target: { value: 'Jonathan' } });
  fireEvent.change(herramientas.getByLabelText('Buscar mantencion'), { target: { value: 'Aldachildo' } });
  fireEvent.change(screen.getByLabelText('Buscar equipo'), { target: { value: 'UPS-02' } });
  expect(herramientas.getByRole('article', { name: 'Armado #27' })).toBeTruthy();
  expect(herramientas.getByRole('article', { name: 'Mantencion soporte #1239' })).toBeTruthy();
});

test('armados solo se consultan en Disponibles y sus eventos no recargan equipos ni mantenciones', async () => {
  abrir(); await screen.findByText('#3');
  expect(api.obtenerArmadosPendientesRevision).not.toHaveBeenCalled();
  expect(screen.queryByText('Armados pendientes')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Disponibles', exact: true }));
  await waitFor(() => expect(screen.getByLabelText('Total de armados pendientes').textContent).toBe('0'));
  const equipos = api.obtenerOrdenesRevisionEquipos.mock.calls.length;
  const mantenciones = api.obtenerTerrenosPendientesRevision.mock.calls.length;
  api.obtenerArmadosPendientesRevision.mockResolvedValue([{ id_armado: 27, estado: 'prefinalizado', centro: { nombre: 'Chidhuapi' }, tecnicos: [] }]);
  await act(async () => { mockEventos.get('armado_updated')({ armado_id: 27 }); await new Promise((resolve) => setTimeout(resolve, 220)); });
  expect(screen.getByLabelText('Total de armados pendientes').textContent).toBe('1');
  expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(equipos);
  expect(api.obtenerTerrenosPendientesRevision).toHaveBeenCalledTimes(mantenciones);
});

test('reserva para armado y permite cancelar sin registrar entrega a bodega', async () => {
  api.obtenerArmadosPendientesRevision.mockResolvedValue([{ id_armado: 27, estado: 'pendiente', centro: { nombre: 'Chidhuapi' }, tecnicos: [] }]);
  abrirDisponibles(); await screen.findByText('PC-01');
  const tabla = within(screen.getByRole('region', { name: 'Equipos disponibles' }));
  fireEvent.click(within(tabla.getByRole('row', { name: /PC-01/ })).getByRole('button', { name: 'Reservar para trabajo' }));
  expect(screen.getByRole('dialog', { name: 'Reservar para un trabajo' })).toBeVisible();
  fireEvent.change(screen.getByLabelText('Trabajo de destino'), { target: { value: '27' } });
  const reservados = datos();
  reservados[0].detalles[0].reserva = { id_reserva: 7, centro: 'Chidhuapi', etiqueta: 'Armado #27' };
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue(reservados);
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar reserva' }));
  await waitFor(() => expect(api.reservarEquipoRevision).toHaveBeenCalledWith(1, 10, { tipo: 'armado', destino_id: 27 }));
  expect(await screen.findByLabelText('Reservado para Chidhuapi')).toBeVisible();
  expect(api.entregarDisponiblesRevisionABodega).not.toHaveBeenCalled();
  expect(tabla.getByRole('button', { name: 'Editar revision #1' })).toBeEnabled();
  expect(tabla.getByRole('button', { name: 'Editar revision #1' })).toHaveTextContent('Editar IP');
  fireEvent.click(tabla.getByRole('button', { name: 'Cancelar reserva' }));
  fireEvent.change(screen.getByLabelText('Motivo de cancelacion'), { target: { value: 'Cambio de destino' } });
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue(datos());
  fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancelar reserva' }));
  await waitFor(() => expect(api.cancelarReservaEquipoRevision).toHaveBeenCalledWith(7, 'Cambio de destino'));
  await waitFor(() => expect(screen.queryByLabelText('Reservado para Chidhuapi')).toBeNull());
  expect(api.entregarDisponiblesRevisionABodega).not.toHaveBeenCalled();
});

test('la consulta de terrenos aparece solo en Disponibles y no cambia los contadores de equipos', async () => {
  api.obtenerTerrenosPendientesRevision.mockResolvedValue([terreno]);
  abrir(); await screen.findByText('#3');
  expect(screen.queryByText('Mantenciones en terreno pendientes')).toBeNull();
  expect(api.obtenerTerrenosPendientesRevision).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Disponibles', exact: true }));
  await waitFor(() => expect(screen.getByLabelText('Total de mantenciones en terreno pendientes').textContent).toBe('1'));
  expect(screen.getByLabelText('Total de equipos disponibles').textContent).toBe('2');
  expect(screen.getByRole('article', { name: 'Mantencion soporte #1239' })).not.toBeVisible();
  fireEvent.click(screen.getByText('Mantenciones en terreno pendientes'));
  expect(screen.getByRole('article', { name: 'Mantencion soporte #1239' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Historial', exact: true }));
  expect(screen.queryByText('Mantenciones en terreno pendientes')).toBeNull();
});

test('al resolver un soporte actualiza la bandeja por evento sin refrescar equipos', async () => {
  api.obtenerTerrenosPendientesRevision.mockResolvedValue([terreno]);
  abrirDisponibles(); await screen.findByText('PC-01');
  await waitFor(() => expect(screen.getByLabelText('Total de mantenciones en terreno pendientes').textContent).toBe('1'));
  api.obtenerTerrenosPendientesRevision.mockResolvedValue([]);
  await act(async () => { mockEventos.get('soporte_updated')({ id_soporte: 1239 }); await new Promise((resolve) => setTimeout(resolve, 220)); });
  expect(screen.getByLabelText('Total de mantenciones en terreno pendientes').textContent).toBe('0');
  expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(1);
  expect(screen.getByText('PC-01')).toBeTruthy();
});

test('si falla la consulta de terrenos no bloquea la entrega de equipos disponibles', async () => {
  api.obtenerTerrenosPendientesRevision.mockRejectedValue(new Error('Sin conexion'));
  abrirDisponibles(); await screen.findByText('PC-01');
  fireEvent.click(screen.getByText('Mantenciones en terreno pendientes'));
  expect((await screen.findByRole('alert')).textContent).toContain('No se pudieron consultar las mantenciones');
  expect(screen.getAllByRole('button', { name: 'Entregar a bodega' }).every((boton) => !boton.disabled)).toBe(true);
});

test('Departamento Energia solo muestra Energia desde el primer render y limita todas las vistas y contadores', async () => {
  sesionRol('departamento energia');
  const historiaEnergia = orden(5, 'energia', 'HIST-ENERGIA'); historiaEnergia.detalles[0].disponible_bodega = true;
  const historiaPC = orden(6, 'pc', 'HIST-PC'); historiaPC.detalles[0].disponible_bodega = true;
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([...datos(), orden(4, 'energia', 'REV-ENERGIA', { estado: 'en_revision' }), historiaEnergia, historiaPC]);
  abrir();
  expect(screen.getByLabelText('Departamento permitido').textContent).toBe('Energia');
  for (const nombre of ['Todos', 'PC', 'Camaras']) expect(screen.queryByRole('button', { name: nombre, exact: true })).toBeNull();
  await screen.findByText('#4');
  for (const nombre of ['En revision', 'Disponibles', 'Historial']) {
    expect(screen.getByRole('button', { name: nombre, exact: true }).textContent).toMatch(/1 (ordenes|equipos)/);
  }
  expect(screen.queryByText('CAM-03')).toBeNull();
  expect(screen.queryByText('HIST-PC')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Disponibles', exact: true }));
  expect(screen.getByText('UPS-02')).toBeTruthy();
  expect(screen.queryByText('PC-01')).toBeNull();
  expect(screen.getByLabelText('Total de equipos disponibles').textContent).toBe('1');
  fireEvent.click(screen.getByRole('button', { name: 'Historial', exact: true }));
  expect(within(screen.getByRole('table', { name: 'Historial de revisiones' })).getByText('#5')).toBeTruthy();
  expect(screen.queryByText('#6')).toBeNull();
});

test('Departamento Energia no mezcla equipos con falla ni entregas recientes de otros departamentos', async () => {
  sesionRol('departamento energia');
  const devueltos = ['energia', 'pc', 'camaras'].map((area, indice) => {
    const item = orden(indice + 10, area, `DEVUELTO-${area}`); item.detalles[0].disponible_bodega = true; return item;
  });
  const fallas = ['energia', 'pc', 'camaras'].map((area, indice) => {
    const item = orden(indice + 20, area, `FALLA-${area}`); item.detalles[0].resultado = 'requiere_repuesto'; return item;
  });
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([...devueltos, ...fallas]);
  abrir();
  await within(tablaActiva()).findByText('#20');
  expect(screen.getByLabelText('Total de equipos entregados a bodega').textContent).toBe('1');
  expect(screen.getByLabelText('Total de equipos con falla o repuesto pendiente').textContent).toBe('1');
  for (const serie of ['DEVUELTO-pc', 'DEVUELTO-camaras', 'FALLA-pc', 'FALLA-camaras']) expect(screen.queryByText(serie)).toBeNull();
});

test.each([1, 3])('Departamento Energia no abre la orden ajena #%s por enlace directo aunque una API antigua la devolviese', async (id) => {
  sesionRol('departamento energia');
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(datos().find((item) => item.id_revision_orden === id));
  abrir(`/revision-equipos?orden=${id}`);
  await waitFor(() => expect(window.alert).toHaveBeenCalledWith('No se pudo abrir la orden solicitada.'));
  expect(screen.queryByRole('dialog')).toBeNull();
});

test('Departamento Energia puede ver y editar el detalle de su propia orden', async () => {
  sesionRol('departamento energia');
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(datos()[1]);
  abrirDisponibles(); await screen.findByText('UPS-02');
  fireEvent.click(screen.getByRole('button', { name: 'Editar revision #2' }));
  expect(await screen.findByText('Orden de revision #2')).toBeTruthy();
  expect(screen.getByText('Editar revision', { exact: true })).toBeTruthy();
  expect(screen.getByRole('button', { name: /Guardar diagnostico/ })).toBeTruthy();
});

test('el admin conserva los filtros y equipos de todos los departamentos', async () => {
  sesionRol('admin');
  abrirDisponibles(); await screen.findByText('PC-01');
  for (const nombre of ['Todos', 'PC', 'Camaras', 'Energia']) expect(screen.getByRole('button', { name: nombre, exact: true })).toBeTruthy();
  expect(screen.getByText('UPS-02')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'En revision', exact: true }));
  expect(within(tablaActiva()).getByText('#3')).toBeTruthy();
});

test('actualizacion automatica del departamento no introduce equipos de PC ni Camaras', async () => {
  sesionRol('departamento energia');
  abrirDisponibles(); await screen.findByText('UPS-02');
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([...datos(), orden(8, 'pc', 'PC-NUEVO')]);
  await notificarCambio();
  await waitFor(() => expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(2));
  expect(screen.getByText('UPS-02')).toBeTruthy();
  expect(screen.queryByText('PC-NUEVO')).toBeNull();
  expect(screen.queryByText('PC-01')).toBeNull();
});

test('tres tarjetas cambian de vista dentro de la misma pagina, sin enlaces ni nuevas cargas', async () => {
  abrir();
  await waitFor(() => expect(within(tablaActiva()).getByText('#3')).toBeTruthy());
  expect(screen.getByRole('button', { name: 'En revision', exact: true }).getAttribute('aria-pressed')).toBe('true');
  fireEvent.click(screen.getByRole('button', { name: 'Disponibles', exact: true }));
  expect(screen.getByText('PC-01')).toBeTruthy();
  expect(screen.getByText('UPS-02')).toBeTruthy();
  expect(screen.getByTestId('ubicacion').textContent).toBe('/revision-equipos?vista=disponibles');
  expect(screen.queryByRole('link', { name: 'Disponibles' })).toBeNull();
  expect(screen.queryByText(/Aun no forman parte/)).toBeNull();
  expect(screen.getByLabelText('Total de equipos disponibles').textContent).toBe('2');
  fireEvent.click(screen.getByRole('button', { name: 'Historial', exact: true }));
  expect(screen.getByText('Historial de revisiones')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'En revision', exact: true }));
  expect(within(tablaActiva()).getByText('#3')).toBeTruthy();
  expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(1);
});

test('muestra equipos disponibles antiguos sin limitar al mes actual', async () => {
  abrirDisponibles();
  expect(await screen.findByText('PC-01')).toBeTruthy();
  expect(screen.getByText('UPS-02')).toBeTruthy();
  expect(screen.queryByText('CAM-03')).toBeNull();
});

test('departamento y busqueda son compartidos entre las vistas', async () => {
  abrir(); await waitFor(() => expect(within(tablaActiva()).getByText('#3')).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: 'PC', exact: true }));
  fireEvent.change(screen.getByLabelText('Buscar equipo'), { target: { value: 'pc-01' } });
  fireEvent.click(screen.getByRole('button', { name: 'Disponibles', exact: true }));
  expect(screen.getByText('PC-01')).toBeTruthy();
  expect(screen.queryByText('UPS-02')).toBeNull();
  expect(screen.getByRole('button', { name: 'PC', exact: true }).getAttribute('aria-pressed')).toBe('true');
  expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText('Buscar equipo'), { target: { value: 'inexistente' } });
  expect(screen.queryByText('PC-01')).toBeNull();
});

test('filtra disponibles por rango de finalizacion y valida fechas invertidas', async () => {
  abrirDisponibles(); await screen.findByText('PC-01');
  fireEvent.change(screen.getByLabelText('Periodo'), { target: { value: 'personalizado' } });
  fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-01-01' } });
  expect(screen.queryByText('PC-01')).toBeNull();
  fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2025-12-31' } });
  expect(screen.getByRole('alert').textContent).toMatch(/posterior/);
  fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2025-01-01' } });
  expect(screen.getByText('PC-01')).toBeTruthy();
  expect(screen.queryByRole('alert')).toBeNull();
});

test('filtro de estado de revision no oculta equipos de la vista Disponibles', async () => {
  abrir(); await waitFor(() => expect(within(tablaActiva()).getByText('#3')).toBeTruthy());
  fireEvent.change(screen.getByLabelText('Estado de revision'), { target: { value: 'pendiente' } });
  expect(within(tablaActiva()).queryByText('#3')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Disponibles', exact: true }));
  expect(screen.getByText('PC-01')).toBeTruthy();
  expect(screen.queryByLabelText('Estado de revision')).toBeNull();
});

test('entrega solo el equipo elegido y actualiza tabla y contador sin devolver otros', async () => {
  api.entregarDisponiblesRevisionABodega.mockResolvedValue({});
  abrirDisponibles(); await screen.findByText('PC-01');
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([datos()[1]]);
  fireEvent.click(within(screen.getByRole('row', { name: /PC-01/ })).getByRole('button', { name: 'Entregar a bodega' }));
  await waitFor(() => expect(api.entregarDisponiblesRevisionABodega).toHaveBeenCalledWith(1, expect.objectContaining({ detalle_ids: [10] })));
  await waitFor(() => expect(screen.queryByText('PC-01')).toBeNull());
  expect(screen.getByText('UPS-02')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Disponibles', exact: true }).textContent).toMatch(/1 equipos/);
  expect(api.devolverOperativosRevisionABodega).not.toHaveBeenCalled();
});

test('cancelar entrega no modifica registros', async () => {
  window.confirm.mockReturnValue(false);
  abrirDisponibles(); await screen.findByText('PC-01');
  fireEvent.click(screen.getAllByRole('button', { name: 'Entregar a bodega' })[0]);
  expect(api.entregarDisponiblesRevisionABodega).not.toHaveBeenCalled();
});

test('error de entrega conserva el equipo y bloquea mas entregas hasta actualizar', async () => {
  api.entregarDisponiblesRevisionABodega.mockRejectedValue({ response: { data: { error: 'Equipo ya entregado' } } });
  abrirDisponibles(); await screen.findByText('PC-01');
  fireEvent.click(screen.getAllByRole('button', { name: 'Entregar a bodega' })[0]);
  expect((await screen.findByRole('alert')).textContent).toContain('Equipo ya entregado');
  expect(screen.getByText('PC-01')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Entregar a bodega' })[0].disabled).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
  await waitFor(() => expect(screen.getAllByRole('button', { name: 'Entregar a bodega' })[0].disabled).toBe(false));
});

test('evita entregar con una carga inicial fallida', async () => {
  api.obtenerOrdenesRevisionEquipos.mockRejectedValue(new Error('Sin red'));
  abrirDisponibles(); expect(await screen.findByRole('alert')).toBeTruthy();
  expect(api.entregarDisponiblesRevisionABodega).not.toHaveBeenCalled();
});

test('revision no mezcla ordenes listas con pendientes y conserva el historial', async () => {
  const devuelta = orden(4, 'pc', 'DEVUELTO'); devuelta.detalles[0].disponible_bodega = true;
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([...datos(), devuelta]);
  abrir();
  await waitFor(() => expect(within(tablaActiva()).getByText('#3')).toBeTruthy());
  expect(within(tablaActiva()).queryByText('#1')).toBeNull();
  expect(within(tablaActiva()).getAllByRole('columnheader')).toHaveLength(6);
  fireEvent.click(screen.getByRole('button', { name: 'Historial', exact: true }));
  const historial = screen.getByRole('table', { name: 'Historial de revisiones' });
  expect(within(historial).getByText('#4')).toBeTruthy();
  expect(within(historial).queryByText('#1')).toBeNull();
});

test('Ver revision abre el detalle en modal sin abandonar la vista Disponibles', async () => {
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(datos()[0]);
  abrirDisponibles(); await screen.findByText('PC-01');
  fireEvent.click(screen.getByRole('button', { name: 'Ver revision #1' }));
  expect(await screen.findByText('Orden de revision #1')).toBeTruthy();
  expect(screen.getByRole('dialog')).toBeTruthy();
  expect(screen.getByTestId('ubicacion').textContent).toBe('/revision-equipos?vista=disponibles');
});

test('enlace directo sigue abriendo una orden fuera de la bandeja activa', async () => {
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(datos()[0]);
  abrir('/revision-equipos?orden=1');
  expect(await screen.findByText('Orden de revision #1')).toBeTruthy();
  expect(api.obtenerOrdenRevisionEquipos).toHaveBeenCalledWith(1);
});

test('secciones secundarias quedan cerradas y debajo de la tabla principal', async () => {
  abrir(); await waitFor(() => expect(within(tablaActiva()).getByText('#3')).toBeTruthy());
  const entregas = screen.getByLabelText('Entregas recientes a bodega');
  const fallas = screen.getByLabelText('Equipos con falla / repuesto pendiente');
  expect(entregas.open).toBe(false);
  expect(fallas.open).toBe(false);
  expect(tablaActiva().compareDocumentPosition(entregas) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
});

test('no permite cambiar de vista ni refrescar automaticamente durante una entrega', async () => {
  let completar;
  api.entregarDisponiblesRevisionABodega.mockReturnValue(new Promise((resolve) => { completar = resolve; }));
  abrirDisponibles(); await screen.findByText('PC-01');
  fireEvent.click(screen.getAllByRole('button', { name: 'Entregar a bodega' })[0]);
  expect(screen.getByRole('button', { name: 'Historial', exact: true }).disabled).toBe(true);
  fireEvent.focus(window);
  expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(1);
  completar({});
  await waitFor(() => expect(screen.getByRole('button', { name: 'Historial', exact: true }).disabled).toBe(false));
});

test('una carga fallida posterior conserva la tabla pero bloquea la entrega', async () => {
  abrirDisponibles(); await screen.findByText('PC-01');
  api.obtenerOrdenesRevisionEquipos.mockRejectedValue(new Error('Sin red'));
  await notificarCambio();
  await screen.findByRole('alert');
  expect(screen.getByText('PC-01')).toBeTruthy();
  expect(screen.getAllByRole('button', { name: 'Entregar a bodega' }).every((boton) => boton.disabled)).toBe(true);
});

test('filtrar anulados en historial no deja filtros invisibles al regresar a revision', async () => {
  const anulada = orden(4, 'pc', 'ANULADA', { estado: 'anulado' });
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([...datos(), anulada]);
  abrir('/revision-equipos?vista=historial');
  await screen.findByText('#4');
  fireEvent.change(screen.getByLabelText('Estado de revision'), { target: { value: 'anulado' } });
  fireEvent.click(screen.getByRole('button', { name: 'En revision', exact: true }));
  expect(screen.getByLabelText('Estado de revision').value).toBe('');
  expect(within(tablaActiva()).getByText('#3')).toBeTruthy();
});

test('historial aplica el rango a la devolucion y no al ingreso', async () => {
  const devuelta = orden(4, 'pc', 'DEVUELTO', { fecha_asignacion: '2020-01-01T12:00:00' });
  devuelta.detalles[0].disponible_bodega = true;
  devuelta.detalles[0].fecha_disponible_bodega = '2025-07-15T12:00:00';
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([devuelta]);
  abrir('/revision-equipos?vista=historial');
  await within(screen.getByRole('table', { name: 'Historial de revisiones' })).findByText('#4');
  fireEvent.change(screen.getByLabelText('Periodo'), { target: { value: 'personalizado' } });
  fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2025-07-01' } });
  fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2025-07-31' } });
  expect(within(screen.getByRole('table', { name: 'Historial de revisiones' })).getByText('#4')).toBeTruthy();
});

test('pagina disponibles permite paginar y vuelve al inicio al buscar', async () => {
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue(Array.from({ length: 17 }, (_, i) => orden(i + 1, 'pc', `SERIE-${String(i + 1).padStart(2, '0')}`)));
  abrirDisponibles(); await screen.findByText('SERIE-17');
  expect(screen.queryByText('SERIE-01')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  expect(await screen.findByText('SERIE-01')).toBeTruthy();
  fireEvent.change(screen.getByLabelText('Buscar equipo'), { target: { value: 'SERIE-17' } });
  expect(screen.getByText('SERIE-17')).toBeTruthy();
});

test('guardar diagnostico actualiza la vista de disponibles sin abrir otra pagina', async () => {
  const revisada = orden(3, 'pc', 'PC-03', { estado: 'en_revision' });
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([revisada]);
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(revisada);
  api.actualizarOrdenRevisionEquipos.mockResolvedValue({ orden: { ...revisada, estado: 'cerrado' } });
  abrir(); await waitFor(() => expect(within(tablaActiva()).getByText('#3')).toBeTruthy());
  fireEvent.click(within(tablaActiva()).getByRole('button', { name: 'Editar orden #3' }));
  await screen.findByText('Orden de revision #3');
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([{ ...revisada, estado: 'cerrado' }]);
  fireEvent.click(screen.getByRole('button', { name: /Guardar diagnostico/ }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Disponibles', exact: true }));
  expect(screen.getByText('PC-03')).toBeTruthy();
});

test('departamentos aparecen en el encabezado y no hay boton Actualizar', async () => {
  abrir(); await waitFor(() => expect(within(tablaActiva()).getByText('#3')).toBeTruthy());
  const encabezado = screen.getByRole('banner');
  const departamentos = within(encabezado).getByRole('group', { name: 'Departamento' });
  expect(within(departamentos).getAllByRole('button').map((b) => b.textContent)).toEqual(['Todos', 'Camaras', 'PC', 'Energia']);
  expect(screen.queryByRole('button', { name: 'Actualizar' })).toBeNull();
});

test('no consulta periodicamente ni por recibir foco sin cambios y limpia la suscripcion al salir', async () => {
  jest.useFakeTimers();
  const { unmount } = abrir();
  await act(async () => { jest.advanceTimersByTime(0); });
  expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(1);
  fireEvent.focus(window);
  await act(async () => { jest.advanceTimersByTime(300000); });
  expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(1);
  act(() => { mockEventos.get('revision_updated')({}); });
  unmount();
  await act(async () => { jest.advanceTimersByTime(30000); });
  expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(1);
  expect(mockSocket.disconnect).toHaveBeenCalledTimes(1);
  expect(mockEventos.size).toBe(0);
});

test('al volver a la pestana recupera cambios sin perder el departamento seleccionado', async () => {
  abrirDisponibles(); await screen.findByText('PC-01');
  fireEvent.click(screen.getByRole('button', { name: 'PC', exact: true }));
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([...datos(), orden(4, 'pc', 'PC-NUEVO')]);
  await notificarCambio();
  expect(await screen.findByText('PC-NUEVO')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'PC', exact: true }).getAttribute('aria-pressed')).toBe('true');
  expect(screen.queryByText('UPS-02')).toBeNull();
});

test('no refresca mientras se edita un diagnostico', async () => {
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(datos()[2]);
  abrir(); await waitFor(() => expect(within(tablaActiva()).getByText('#3')).toBeTruthy());
  fireEvent.click(within(tablaActiva()).getByRole('button', { name: 'Editar orden #3' }));
  await screen.findByText('Orden de revision #3');
  fireEvent.focus(window);
  expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(1);
});

test('sin cambios de datos la actualizacion automatica conserva la pagina de disponibles', async () => {
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue(Array.from({ length: 17 }, (_, i) => orden(i + 1, 'pc', `SERIE-${String(i + 1).padStart(2, '0')}`)));
  abrirDisponibles(); await screen.findByText('SERIE-17');
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  expect(await screen.findByText('SERIE-01')).toBeTruthy();
  await notificarCambio();
  await waitFor(() => expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(2));
  await waitFor(() => expect(screen.getByRole('region', { name: 'Equipos disponibles' }).textContent).not.toMatch(/Actualizando/));
  expect(screen.getByText('SERIE-01')).toBeTruthy();
});

test('actualiza silenciosamente por eventos sin sustituir el contador ni ocultar la tabla', async () => {
  abrirDisponibles(); await screen.findByText('PC-01');
  let resolver;
  api.obtenerOrdenesRevisionEquipos.mockReturnValueOnce(new Promise((resolve) => { resolver = resolve; }));
  await notificarCambio();
  expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(2);
  expect(screen.getByLabelText('Total de equipos disponibles').textContent).toBe('2');
  expect(screen.getByText('PC-01')).toBeTruthy();
  expect(screen.queryByText('Actualizando...')).toBeNull();
  await act(async () => { resolver(datos()); });
});

test('un aviso durante una edicion se aplica al cerrar el modal sin alterar el formulario', async () => {
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(datos()[0]);
  abrirDisponibles(); await screen.findByText('PC-01');
  fireEvent.click(screen.getByRole('button', { name: 'Editar revision #1' }));
  await screen.findByText('Orden de revision #1');
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([datos()[1]]);
  await notificarCambio();
  expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('dialog')).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar', exact: true }));
  await waitFor(() => expect(screen.queryByText('PC-01')).toBeNull());
  expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(2);
  expect(screen.getByText('UPS-02')).toBeTruthy();
});

test('un aviso mientras carga la lista inicial provoca otra lectura para no perder el cambio', async () => {
  let resolver;
  api.obtenerOrdenesRevisionEquipos.mockReturnValueOnce(new Promise((resolve) => { resolver = resolve; }));
  abrirDisponibles();
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([...datos(), orden(9, 'pc', 'PC-RECIENTE')]);
  await notificarCambio();
  expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(1);
  await act(async () => { resolver(datos()); });
  expect(await screen.findByText('PC-RECIENTE')).toBeTruthy();
  expect(api.obtenerOrdenesRevisionEquipos).toHaveBeenCalledTimes(2);
});

test('resumenes cuentan todos los equipos, no solo las diez filas visibles', async () => {
  const entregada = orden(10, 'pc', 'ENTREGADA');
  entregada.detalles = Array.from({ length: 12 }, (_, i) => ({ ...entregada.detalles[0], id_revision_detalle: 100 + i, numero_serie: `ENTREGADA-${i}`, disponible_bodega: true }));
  const fallada = orden(20, 'energia', 'FALLADA');
  fallada.detalles = Array.from({ length: 11 }, (_, i) => ({ ...fallada.detalles[0], id_revision_detalle: 200 + i, resultado: i % 2 ? 'no_operativo' : 'requiere_repuesto' }));
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([entregada, fallada]);
  abrir();
  await waitFor(() => expect(screen.getByLabelText('Total de equipos entregados a bodega').textContent).toBe('12'));
  expect(screen.getByLabelText('Total de equipos con falla o repuesto pendiente').textContent).toBe('11');
  const entregas = screen.getByLabelText('Entregas recientes a bodega');
  const fallas = screen.getByLabelText('Equipos con falla / repuesto pendiente');
  fireEvent.click(within(entregas).getByText('Entregas recientes a bodega'));
  fireEvent.click(within(fallas).getByText('Equipos con falla / repuesto pendiente'));
  expect(within(entregas).getAllByRole('row')).toHaveLength(11);
  expect(within(fallas).getAllByRole('row')).toHaveLength(11);
  fireEvent.click(within(entregas).getByRole('button', { name: 'Ver todas' }));
  fireEvent.click(within(fallas).getByRole('button', { name: 'Ver todos' }));
  expect(within(entregas).getAllByRole('row')).toHaveLength(13);
  expect(within(fallas).getAllByRole('row')).toHaveLength(12);
  expect(screen.getByLabelText('Total de equipos entregados a bodega').textContent).toBe('12');
  expect(screen.getByLabelText('Total de equipos con falla o repuesto pendiente').textContent).toBe('11');
  fireEvent.click(screen.getByRole('button', { name: 'PC', exact: true }));
  expect(screen.getByLabelText('Total de equipos entregados a bodega').textContent).toBe('12');
  expect(screen.getByLabelText('Total de equipos con falla o repuesto pendiente').textContent).toBe('0');
});

test('resumenes sin registros muestran contador cero', async () => {
  abrir(); await waitFor(() => expect(within(tablaActiva()).getByText('#3')).toBeTruthy());
  expect(screen.getByLabelText('Total de equipos entregados a bodega').textContent).toBe('0');
  expect(screen.getByLabelText('Total de equipos con falla o repuesto pendiente').textContent).toBe('0');
});

test('bandeja permite elegir 5, 10, 25 o 50 ordenes por pagina y reinicia al cambiar el limite', async () => {
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue(Array.from({ length: 12 }, (_, i) => orden(i + 1, 'pc', `ACTIVA-${i + 1}`, { estado: 'en_revision' })));
  abrir(); await waitFor(() => expect(within(tablaActiva()).getByText('#1')).toBeTruthy());
  const limite = screen.getByLabelText('Ordenes por pagina');
  expect(Array.from(limite.options, (opcion) => opcion.value)).toEqual(['5', '10', '25', '50']);
  expect(limite.value).toBe('10');
  expect(within(tablaActiva()).getAllByRole('row')).toHaveLength(11);
  fireEvent.change(limite, { target: { value: '5' } });
  expect(within(tablaActiva()).getAllByRole('row')).toHaveLength(6);
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  expect(within(tablaActiva()).getByText('#6')).toBeTruthy();
  expect(within(tablaActiva()).queryByText('#1')).toBeNull();
  fireEvent.change(limite, { target: { value: '25' } });
  expect(within(tablaActiva()).getByText('#1')).toBeTruthy();
  expect(within(tablaActiva()).getAllByRole('row')).toHaveLength(13);
  expect(screen.getByRole('button', { name: 'Anterior' }).disabled).toBe(true);
  expect(screen.getByRole('button', { name: 'Siguiente' }).disabled).toBe(true);
  fireEvent.change(limite, { target: { value: '50' } });
  expect(within(tablaActiva()).getAllByRole('row')).toHaveLength(13);
});

test('selector de paginacion permanece disponible con pocas ordenes y sin resultados', async () => {
  abrir(); await waitFor(() => expect(within(tablaActiva()).getByText('#3')).toBeTruthy());
  fireEvent.change(screen.getByLabelText('Ordenes por pagina'), { target: { value: '5' } });
  fireEvent.change(screen.getByLabelText('Buscar equipo'), { target: { value: 'no existe' } });
  expect(screen.getByLabelText('Ordenes por pagina').value).toBe('5');
  expect(screen.getByRole('button', { name: 'Anterior' }).disabled).toBe(true);
  expect(screen.getByRole('button', { name: 'Siguiente' }).disabled).toBe(true);
  expect(screen.getByText(/Mostrando/).textContent.replace(/\s/g, '')).toBe('Mostrando0-0de0');
});

test('solo En revision muestra las secciones secundarias', async () => {
  abrir(); await waitFor(() => expect(within(tablaActiva()).getByText('#3')).toBeTruthy());
  fireEvent.click(screen.getByRole('button', { name: 'Historial', exact: true }));
  expect(screen.queryByLabelText('Entregas recientes a bodega')).toBeNull();
  expect(screen.queryByLabelText('Equipos con falla / repuesto pendiente')).toBeNull();
  expect(screen.getByRole('table', { name: 'Historial de revisiones' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Disponibles', exact: true }));
  expect(screen.queryByLabelText('Entregas recientes a bodega')).toBeNull();
  expect(screen.queryByLabelText('Equipos con falla / repuesto pendiente')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'En revision', exact: true }));
  expect(screen.getByLabelText('Entregas recientes a bodega')).toBeTruthy();
  expect(screen.getByLabelText('Equipos con falla / repuesto pendiente')).toBeTruthy();
});

test.each(['historial', 'disponibles'])('entrada directa a %s tampoco muestra las secciones secundarias', async (vista) => {
  abrir(`/revision-equipos?vista=${vista}`);
  await waitFor(() => expect(screen.queryByText(/Cargando|Actualizando/)).toBeNull());
  expect(screen.queryByLabelText('Entregas recientes a bodega')).toBeNull();
  expect(screen.queryByLabelText('Equipos con falla / repuesto pendiente')).toBeNull();
});

test('Disponibles muestra un solo encabezado compacto, contador y tabla sin explicacion repetida', async () => {
  abrirDisponibles(); await screen.findByText('PC-01');
  const vista = screen.getByRole('region', { name: 'Equipos disponibles' });
  expect(within(vista).getAllByRole('table')).toHaveLength(1);
  expect(within(vista).getByText('Equipos disponibles')).toBeTruthy();
  expect(within(vista).getByLabelText('Total de equipos disponibles').textContent).toBe('2');
  expect(within(vista).queryByText(/Operativos listos para entregar/)).toBeNull();
  fireEvent.change(screen.getByLabelText('Buscar equipo'), { target: { value: 'no existe' } });
  expect(within(vista).getByLabelText('Total de equipos disponibles').textContent).toBe('0');
});

test('switch de orden 12 asignado a armado no aparece en entregas pero conserva su historial', async () => {
  const devuelta = orden(12, 'pc', '241050016');
  devuelta.detalles[0] = { ...devuelta.detalles[0], equipo_nombre: 'Switch', id_revision_detalle: 15,
    bodega_equipo_id: 5, disponible_bodega: true, estado_asignacion: 'asignado_armado' };
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([devuelta]);
  abrir(); await waitFor(() => expect(screen.queryByText('Cargando...')).toBeNull());
  expect(screen.getByLabelText('Total de equipos entregados a bodega').textContent).toBe('0');
  expect(within(screen.getByLabelText('Entregas recientes a bodega')).queryByText('241050016')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Historial', exact: true }));
  expect(within(screen.getByRole('table', { name: 'Historial de revisiones' })).getByText('#12')).toBeTruthy();
  expect(api.actualizarOrdenRevisionEquipos).not.toHaveBeenCalled();
  expect(devuelta.detalles[0].disponible_bodega).toBe(true);
});

test('al actualizar deja de mostrar en entregas los equipos que ya fueron asignados', async () => {
  const devuelta = orden(12, 'pc', '241050016');
  devuelta.detalles[0] = { ...devuelta.detalles[0], disponible_bodega: true, estado_asignacion: 'en_bodega' };
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([devuelta]);
  abrir(); await waitFor(() => expect(screen.getByLabelText('Total de equipos entregados a bodega').textContent).toBe('1'));
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([{ ...devuelta, detalles: [{ ...devuelta.detalles[0], estado_asignacion: 'asignado_tecnico' }] }]);
  await notificarCambio();
  await waitFor(() => expect(screen.getByLabelText('Total de equipos entregados a bodega').textContent).toBe('0'));
});

test('Ver revision en Disponibles es solo lectura y no permite guardar ni cambiar el diagnostico', async () => {
  const revisada = orden(1, 'pc', 'PC-01', { observacion: 'Antecedentes originales' });
  revisada.detalles[0].diagnostico = 'Diagnostico original';
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(revisada);
  abrirDisponibles(); await screen.findByText('PC-01');
  fireEvent.click(screen.getByRole('button', { name: 'Ver revision #1' }));
  await screen.findByText('Orden de revision #1');
  const modal = screen.getByRole('dialog');
  expect(within(modal).getByText('Solo lectura')).toBeTruthy();
  expect(within(modal).queryByRole('button', { name: 'Guardar diagnostico' })).toBeNull();
  expect(within(modal).getAllByRole('textbox').every((campo) => campo.readOnly)).toBe(true);
  expect(within(modal).getAllByRole('combobox').every((campo) => campo.disabled)).toBe(true);
  const diagnostico = within(modal).getByPlaceholderText('Diagnostico breve');
  fireEvent.change(diagnostico, { target: { value: 'Cambio no permitido' } });
  expect(diagnostico.value).toBe('Diagnostico original');
  expect(api.actualizarOrdenRevisionEquipos).not.toHaveBeenCalled();
});

test('Editar en Disponibles permite cambiar y guardar el diagnostico de la orden elegida', async () => {
  const revisada = orden(1, 'pc', 'PC-01');
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(revisada);
  api.actualizarOrdenRevisionEquipos.mockResolvedValue({ orden: revisada });
  abrirDisponibles(); await screen.findByText('PC-01');
  fireEvent.click(screen.getByRole('button', { name: 'Editar revision #1' }));
  await screen.findByText('Orden de revision #1');
  const diagnostico = screen.getByPlaceholderText('Diagnostico breve');
  expect(diagnostico.readOnly).toBe(false);
  fireEvent.change(diagnostico, { target: { value: 'Operativo y probado' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar diagnostico' }));
  await waitFor(() => expect(api.actualizarOrdenRevisionEquipos).toHaveBeenCalledWith(1,
    expect.objectContaining({ detalles: [expect.objectContaining({ id_revision_detalle: 10, diagnostico: 'Operativo y probado' })] })));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.getByTestId('ubicacion').textContent).toBe('/revision-equipos?vista=disponibles');
});

test('permite cambiar la IP de un reservado sin modificar su diagnostico', async () => {
  const revisada = orden(1, 'pc', 'PC-01');
  revisada.detalles[0].reserva = { id_reserva: 7, tipo: 'armado', destino_id: 27, centro: 'Milagro' };
  revisada.detalles[0].ip_configurada = '10.10.1.20';
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([revisada]);
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(revisada);
  api.actualizarOrdenRevisionEquipos.mockResolvedValue({ orden: revisada });
  abrirDisponibles(); await screen.findByText('PC-01');
  fireEvent.click(screen.getByRole('button', { name: 'Editar revision #1' }));
  const ip = await screen.findByLabelText('IP configurada PC-01');
  expect(ip.readOnly).toBe(false);
  expect(screen.getByPlaceholderText('Diagnostico breve').readOnly).toBe(true);
  fireEvent.change(ip, { target: { value: '10.10.1.21' } });
  fireEvent.click(screen.getByRole('button', { name: 'Guardar diagnostico' }));
  await waitFor(() => expect(api.actualizarOrdenRevisionEquipos).toHaveBeenCalledWith(1, {
    detalles: [{ id_revision_detalle: 10, ip_configurada: '10.10.1.21' }],
  }));
});

test.each(['energia', 'camaras'])('Ver revision bloquea todos los campos del checklist de %s', async (area) => {
  const revisada = orden(6, area, 'SERIE-06');
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([revisada]);
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(revisada);
  abrirDisponibles(); await screen.findByText('SERIE-06');
  fireEvent.click(screen.getByRole('button', { name: 'Ver revision #6' }));
  await screen.findByText('Orden de revision #6');
  const modal = screen.getByRole('dialog');
  expect(within(modal).getAllByRole('combobox').length).toBeGreaterThan(2);
  expect(within(modal).getAllByRole('combobox').every((campo) => campo.disabled)).toBe(true);
  expect(within(modal).getAllByRole('textbox').every((campo) => campo.readOnly)).toBe(true);
  expect(within(modal).queryByRole('button', { name: 'Guardar diagnostico' })).toBeNull();
});

test('cerrar Editar y abrir Ver no conserva el modo de edicion ni los cambios sin guardar', async () => {
  const revisada = orden(1, 'pc', 'PC-01');
  revisada.detalles[0].diagnostico = 'Original';
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(revisada);
  abrirDisponibles(); await screen.findByText('PC-01');
  fireEvent.click(screen.getByRole('button', { name: 'Editar revision #1' }));
  await screen.findByText('Orden de revision #1');
  fireEvent.change(screen.getByPlaceholderText('Diagnostico breve'), { target: { value: 'Sin guardar' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cerrar detalle' }));
  fireEvent.click(screen.getByRole('button', { name: 'Ver revision #1' }));
  await screen.findByText('Orden de revision #1');
  expect(screen.getByPlaceholderText('Diagnostico breve').value).toBe('Original');
  expect(screen.getByPlaceholderText('Diagnostico breve').readOnly).toBe(true);
  expect(screen.queryByRole('button', { name: 'Guardar diagnostico' })).toBeNull();
  expect(api.actualizarOrdenRevisionEquipos).not.toHaveBeenCalled();
});

test('Historial solo permite consultar y no muestra acciones de edicion', async () => {
  const revisada = orden(4, 'energia', 'DEVUELTA');
  revisada.detalles[0].disponible_bodega = true;
  api.obtenerOrdenesRevisionEquipos.mockResolvedValue([revisada]);
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(revisada);
  abrir('/revision-equipos?vista=historial');
  await within(screen.getByRole('table', { name: 'Historial de revisiones' })).findByText('#4');
  expect(screen.queryByRole('button', { name: 'Editar orden #4' })).toBeNull();
  fireEvent.click(screen.getByTitle('Ver orden'));
  await screen.findByText('Orden de revision #4');
  const modal = screen.getByRole('dialog');
  expect(within(modal).getAllByRole('combobox').every((campo) => campo.disabled)).toBe(true);
  expect(within(modal).getAllByRole('textbox').every((campo) => campo.readOnly)).toBe(true);
  expect(within(modal).queryByRole('button', { name: 'Guardar diagnostico' })).toBeNull();
});

test('checklist muestra la fecha de ingreso directo a inventario sin desplazar el dia', async () => {
  const revisada = orden(1, 'energia', 'UPS-01');
  revisada.detalles[0].fecha_ingreso_bodega = '2026-12-09';
  revisada.detalles[0].fecha_ingreso_bodega_origen = 'ingreso_inventario';
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(revisada);
  abrir('/revision-equipos?orden=1'); await screen.findByText('Orden de revision #1');
  const ingreso = screen.getByLabelText('Fecha de ingreso a bodega');
  expect(ingreso.textContent).toContain('09/12/2026');
  expect(within(ingreso).queryByText(/Sin fecha de ingreso informada/)).toBeNull();
});

test('checklist indica cuando usa la fecha del registro de inventario como respaldo', async () => {
  const revisada = orden(1, 'energia', 'UPS-01');
  revisada.detalles[0].fecha_ingreso_bodega = '2026-12-09T16:07:43Z';
  revisada.detalles[0].fecha_ingreso_bodega_origen = 'registro_inventario';
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(revisada);
  abrir('/revision-equipos?orden=1'); await screen.findByText('Orden de revision #1');
  const ingreso = screen.getByLabelText('Fecha de ingreso a bodega');
  expect(ingreso.textContent).toContain('09/12/2026');
  expect(within(ingreso).getByText(/Sin fecha de ingreso informada/)).toBeTruthy();
});

test('checklist conserva la recepcion de retiro en respuestas anteriores del backend', async () => {
  const revisada = orden(1, 'pc', 'PC-01', { retiro: { fecha_recepcion_bodega: '2026-12-05' } });
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(revisada);
  abrir('/revision-equipos?orden=1'); await screen.findByText('Orden de revision #1');
  expect(screen.getByLabelText('Fecha de ingreso a bodega').textContent).toContain('05/12/2026');
});

test('checklist no toma como ingreso la fecha de asignacion de la revision', async () => {
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(orden(1, 'pc', 'PC-01'));
  abrir('/revision-equipos?orden=1'); await screen.findByText('Orden de revision #1');
  expect(screen.getByLabelText('Fecha de ingreso a bodega').textContent.trim()).toBe('Fecha de ingreso a bodega: -');
});

test('checklist no oculta fechas distintas cuando una orden incluye varios ingresos', async () => {
  const revisada = orden(1, 'pc', 'PC-01');
  revisada.detalles = [{ ...revisada.detalles[0], fecha_ingreso_bodega: '2026-12-01' },
    { ...revisada.detalles[0], id_revision_detalle: 11, numero_serie: 'PC-02', fecha_ingreso_bodega: '2026-12-09' }];
  api.obtenerOrdenRevisionEquipos.mockResolvedValue(revisada);
  abrir('/revision-equipos?orden=1'); await screen.findByText('Orden de revision #1');
  expect(screen.getByLabelText('Fecha de ingreso a bodega').textContent).toContain('01/12/2026, 09/12/2026');
});
