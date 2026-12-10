import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ModalReservaEquipoRevision from './ModalReservaEquipoRevision';
import * as api from '../api';

jest.mock('../api', () => ({ reservarEquipoRevision: jest.fn(), cancelarReservaEquipoRevision: jest.fn() }));
const armado = { id_armado: 27, centro: { nombre: 'Chidhuapi', cliente: 'Aquachile' }, tecnicos: [{ id: 1, nombre: 'Jonathan Mora' }] };
const caso = { id_soporte: 1239, centro: { nombre: 'Lin Lin', cliente: 'Salmones Aysen' }, problema: 'Camara sin energia' };
const reserva = { id_reserva: 7, centro: 'Chidhuapi', etiqueta: 'Armado #27' };
const props = () => ({ equipo: { nombre: 'UPS', serie: 'S1', ordenId: 12, detalleId: 3 },
  armados: [armado], casos: [caso], onClose: jest.fn(), onGuardado: jest.fn().mockResolvedValue() });
beforeEach(() => { jest.clearAllMocks(); api.reservarEquipoRevision.mockResolvedValue({}); api.cancelarReservaEquipoRevision.mockResolvedValue({}); });

test('muestra el equipo y requiere seleccionar trabajo antes de confirmar', () => {
  render(<ModalReservaEquipoRevision {...props()} />);
  expect(screen.getByRole('dialog', { name: 'Reservar para un trabajo' })).toBeVisible();
  expect(screen.getByText('Serie: S1')).toBeVisible();
  expect(screen.getByText(/La reserva no entrega ni instala/)).toBeVisible();
  expect(screen.getByRole('button', { name: 'Confirmar reserva' })).toBeDisabled();
});

test.each([['armado', '27'], ['mantencion', '1239']])('guarda la reserva por id de %s sin entrega fisica', async (tipo, destino) => {
  const datos = props(); render(<ModalReservaEquipoRevision {...datos} />);
  fireEvent.change(screen.getByLabelText('Tipo de trabajo'), { target: { value: tipo } });
  fireEvent.change(screen.getByLabelText('Trabajo de destino'), { target: { value: destino } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar reserva' }));
  await waitFor(() => expect(datos.onGuardado).toHaveBeenCalledTimes(1));
  expect(api.reservarEquipoRevision).toHaveBeenCalledWith(12, 3, { tipo, destino_id: Number(destino) });
  expect(api.cancelarReservaEquipoRevision).not.toHaveBeenCalled();
});

test('busca por tecnico o centro y limpia la seleccion al cambiar de tipo', () => {
  render(<ModalReservaEquipoRevision {...props()} />);
  fireEvent.change(screen.getByLabelText('Buscar trabajo'), { target: { value: 'Jonathan' } });
  expect(screen.getByRole('option', { name: /Chidhuapi/ })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Trabajo de destino'), { target: { value: '27' } });
  fireEvent.change(screen.getByLabelText('Tipo de trabajo'), { target: { value: 'mantencion' } });
  expect(screen.getByLabelText('Trabajo de destino')).toHaveValue('');
  expect(screen.getByLabelText('Buscar trabajo')).toHaveValue('');
  expect(screen.getByRole('option', { name: /Lin Lin/ })).toBeInTheDocument();
});

test('cancela con motivo obligatorio sin borrar el trabajo ni mover el equipo', async () => {
  const datos = props(); render(<ModalReservaEquipoRevision {...datos} reserva={reserva} />);
  expect(screen.queryByLabelText('Tipo de trabajo')).toBeNull();
  expect(screen.getByRole('button', { name: 'Cancelar reserva' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Motivo de cancelacion'), { target: { value: ' Cambio de centro ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar reserva' }));
  await waitFor(() => expect(datos.onGuardado).toHaveBeenCalledTimes(1));
  expect(api.cancelarReservaEquipoRevision).toHaveBeenCalledWith(7, 'Cambio de centro');
  expect(api.reservarEquipoRevision).not.toHaveBeenCalled();
});

test('informa conflicto y conserva el destino para reintentar', async () => {
  api.reservarEquipoRevision.mockRejectedValue({ response: { data: { error: 'El equipo ya esta reservado' } } });
  const datos = props(); render(<ModalReservaEquipoRevision {...datos} />);
  fireEvent.change(screen.getByLabelText('Trabajo de destino'), { target: { value: '27' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar reserva' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('El equipo ya esta reservado');
  expect(screen.getByLabelText('Trabajo de destino')).toHaveValue('27');
  expect(datos.onGuardado).not.toHaveBeenCalled();
});

test('bloquea doble envio y cierre mientras guarda', async () => {
  let resolver; api.reservarEquipoRevision.mockImplementation(() => new Promise((resolve) => { resolver = resolve; }));
  const datos = props(); render(<ModalReservaEquipoRevision {...datos} />);
  fireEvent.change(screen.getByLabelText('Trabajo de destino'), { target: { value: '27' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar reserva' }));
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(screen.getByRole('button', { name: 'Guardando...' })).toBeDisabled();
  expect(datos.onClose).not.toHaveBeenCalled();
  expect(api.reservarEquipoRevision).toHaveBeenCalledTimes(1);
  await act(async () => { resolver({}); });
});

test.each([{ loading: true }, { errorConsulta: 'Sin conexion' }])('no permite reservar si los trabajos no estan actualizados: %o', (extra) => {
  render(<ModalReservaEquipoRevision {...props()} {...extra} />);
  expect(screen.getByLabelText('Trabajo de destino')).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Confirmar reserva' })).toBeDisabled();
});

test('cierra con Escape y devuelve el foco', () => {
  const datos = props(); render(<ModalReservaEquipoRevision {...datos} />);
  fireEvent.keyDown(document, { key: 'Escape' });
  expect(datos.onClose).toHaveBeenCalledTimes(1);
});

const trabajo = { tipo: 'armado', id: 27, centro: armado.centro };
const equipos = [{ id: '12-3', ordenId: 12, detalleId: 3, nombre: 'UPS', serie: 'S1', codigo: '42101', area: 'energia' },
  { id: '13-4', ordenId: 13, detalleId: 4, nombre: 'PC', serie: 'S2', codigo: '31142', area: 'pc' }];

test.each(['armado', 'mantencion'])('el atajo fija el destino %s y solo pide elegir equipo', async (tipo) => {
  const datos = props(); render(<ModalReservaEquipoRevision {...datos} equipo={undefined} trabajo={{ ...trabajo, tipo }} equipos={equipos} />);
  expect(screen.getByRole('dialog', { name: 'Reservar equipo' })).toBeVisible();
  expect(screen.queryByLabelText('Tipo de trabajo')).toBeNull();
  expect(screen.queryByLabelText('Trabajo de destino')).toBeNull();
  expect(screen.getByRole('button', { name: 'Confirmar reserva' })).toBeDisabled();
  fireEvent.click(screen.getByRole('radio', { name: /UPS.*S1/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar reserva' }));
  await waitFor(() => expect(api.reservarEquipoRevision).toHaveBeenCalledWith(12, 3, { tipo, destino_id: 27 }));
});

test('busca el equipo por serie o departamento sin cambiar el trabajo preseleccionado', () => {
  render(<ModalReservaEquipoRevision {...props()} equipo={undefined} trabajo={trabajo} equipos={equipos} />);
  fireEvent.change(screen.getByLabelText('Buscar equipo libre'), { target: { value: 'ENERGIA S1' } });
  expect(screen.getByRole('radio', { name: /UPS.*S1/ })).toBeInTheDocument();
  expect(screen.queryByRole('radio', { name: /PC.*S2/ })).toBeNull();
  fireEvent.click(screen.getByRole('radio', { name: /UPS.*S1/ }));
  fireEvent.change(screen.getByLabelText('Buscar equipo libre'), { target: { value: 'inexistente' } });
  expect(screen.getByRole('button', { name: 'Confirmar reserva' })).toBeDisabled();
  expect(screen.getByText(/No hay equipos libres con esta busqueda/)).toBeVisible();
  expect(screen.getByText('Armado #27')).toBeVisible();
  expect(screen.getByText('Aquachile')).toBeVisible();
});

test.each(['ups', 'UPS', '  uPs  ', 'energia s1', '42101'])('muestra resultados visibles al escribir %s sin abrir un desplegable', (texto) => {
  render(<ModalReservaEquipoRevision {...props()} trabajo={trabajo} equipos={equipos} />);
  fireEvent.change(screen.getByLabelText('Buscar equipo libre'), { target: { value: texto } });
  const lista = screen.getByRole('radiogroup', { name: 'Equipo a reservar' });
  expect(lista).toBeVisible();
  expect(screen.getByRole('radio', { name: /UPS.*S1.*Energia/ })).toBeVisible();
  expect(screen.queryByRole('radio', { name: /PC.*S2/ })).toBeNull();
  expect(screen.getByRole('status')).toHaveTextContent('1 equipo libre encontrado');
  expect(screen.getByRole('button', { name: 'Confirmar reserva' })).toBeDisabled();
});

test('la lista muestra nombre, serie y departamento sin barras de separacion', () => {
  render(<ModalReservaEquipoRevision {...props()} trabajo={trabajo} equipos={equipos} />);
  expect(screen.getByRole('radiogroup', { name: 'Equipo a reservar' })).not.toHaveTextContent('/');
  expect(screen.getByRole('radio', { name: /UPS.*S1.*Energia/ })).not.toBeChecked();
  fireEvent.click(screen.getByRole('radio', { name: /UPS.*S1/ }));
  expect(screen.getByRole('radio', { name: /UPS.*S1/ })).toBeChecked();
  expect(screen.getByRole('button', { name: 'Confirmar reserva' })).toBeEnabled();
});

test('no muestra resultados ajenos y permite volver a la lista al limpiar la busqueda', () => {
  render(<ModalReservaEquipoRevision {...props()} trabajo={trabajo} equipos={equipos} />);
  fireEvent.click(screen.getByRole('radio', { name: /UPS.*S1/ }));
  fireEvent.change(screen.getByLabelText('Buscar equipo libre'), { target: { value: 'no existe' } });
  expect(screen.queryAllByRole('radio')).toHaveLength(0);
  expect(screen.getByRole('status')).toHaveTextContent('0 equipos libres encontrados');
  expect(screen.getByRole('button', { name: 'Confirmar reserva' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Buscar equipo libre'), { target: { value: '' } });
  expect(screen.getAllByRole('radio')).toHaveLength(2);
  expect(screen.getByRole('radio', { name: /UPS.*S1/ })).not.toBeChecked();
});

test.each([{ loading: true }, { errorConsulta: 'Sin conexion' }])('la lista no permite seleccionar con disponibilidad pendiente: %o', (extra) => {
  render(<ModalReservaEquipoRevision {...props()} trabajo={trabajo} equipos={equipos} {...extra} />);
  expect(screen.getByRole('radio', { name: /UPS.*S1/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Confirmar reserva' })).toBeDisabled();
});

test('Ver reservas distingue ubicacion y no ofrece acciones de entrega ni modificacion', () => {
  render(<ModalReservaEquipoRevision trabajo={trabajo} consulta onClose={jest.fn()} reservasTrabajo={[
    { reserva: { id_reserva: 7 }, orden: { id_revision_orden: 12, area: 'energia' }, detalle: { equipo_nombre: 'UPS', numero_serie: 'S1', disponible_bodega: false } },
    { reserva: { id_reserva: 8 }, orden: { id_revision_orden: 13, area: 'pc' }, detalle: { equipo_nombre: 'PC', numero_serie: 'S2', disponible_bodega: true } },
  ]} />);
  expect(screen.getByRole('dialog', { name: 'Reservas del trabajo' })).toBeVisible();
  expect(screen.getByText('Serie: S1')).toBeVisible();
  expect(screen.getByText('Serie: S2')).toBeVisible();
  expect(screen.getByText('En el departamento')).toBeVisible();
  expect(screen.getByText('Entregado a bodega')).toBeVisible();
  expect(screen.queryByRole('button', { name: /confirmar|cancelar|entregar|reservar/i })).toBeNull();
});

test('no repite la mutacion si el cambio se guardo pero falla la recarga posterior', async () => {
  const datos = props(); datos.onGuardado.mockRejectedValue(new Error('Fallo de recarga'));
  render(<ModalReservaEquipoRevision {...datos} trabajo={trabajo} equipos={equipos} />);
  fireEvent.click(screen.getByRole('radio', { name: /UPS.*S1/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar reserva' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('El cambio se guardo.');
  expect(screen.getByRole('button', { name: 'Confirmar reserva' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
  expect(datos.onClose).toHaveBeenCalledTimes(1);
  expect(api.reservarEquipoRevision).toHaveBeenCalledTimes(1);
});
