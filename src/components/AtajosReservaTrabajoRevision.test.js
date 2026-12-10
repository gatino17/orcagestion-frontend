import { fireEvent, render, screen } from '@testing-library/react';
import AtajosReservaTrabajoRevision from './AtajosReservaTrabajoRevision';

const trabajo = { tipo: 'armado', id: 27, centro: { nombre: 'Chidhuapi' } };

test('abre la reserva del trabajo seleccionado sin confundirlo con su centro', () => {
  const onReservar = jest.fn();
  render(<AtajosReservaTrabajoRevision trabajo={trabajo} equiposLibres={2} onReservar={onReservar} />);
  fireEvent.click(screen.getByRole('button', { name: 'Reservar equipo' }));
  expect(onReservar).toHaveBeenCalledWith(trabajo);
});

test('muestra contador por tipo e id y permite ver reservas aunque no haya equipos libres', () => {
  const onVerReservas = jest.fn();
  render(<AtajosReservaTrabajoRevision trabajo={trabajo} equiposLibres={0} onReservar={jest.fn()} onVerReservas={onVerReservas}
    reservasPorTrabajo={new Map([['armado:27', [{}, {}]], ['mantencion:27', [{}]]])} />);
  expect(screen.getByRole('button', { name: 'Reservar equipo' })).toBeDisabled();
  expect(screen.getByText('Sin equipos disponibles para reservar.')).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: /Ver reservas.*2/ }));
  expect(onVerReservas).toHaveBeenCalledWith(trabajo);
});

test.each([{ ocupado: true }, { errorEquipos: 'Sin conexion' }])('no ofrece una reserva con disponibilidad no confirmada: %o', (estado) => {
  render(<AtajosReservaTrabajoRevision trabajo={trabajo} equiposLibres={2} onReservar={jest.fn()} {...estado} />);
  expect(screen.getByRole('button', { name: 'Reservar equipo' })).toBeDisabled();
  expect(screen.queryByText('Sin equipos disponibles para reservar.')).toBeNull();
});
