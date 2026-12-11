import React from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import ModalAsignarEquipoTecnico from './ModalAsignarEquipoTecnico';
import * as api from '../api';

jest.mock('../api', () => ({ obtenerInventarioBodegaEquipos: jest.fn(), obtenerUsuarios: jest.fn(), asignarInventarioBodegaATecnico: jest.fn() }));
const equipo = (id, estado = 'listo', extras = {}) => ({
  id_bodega_equipo: id, equipo_nombre: 'UPS online', numero_serie: `SERIE-${id}`, codigo: '42101', modelo: 'Modelo X',
  disponibilidad_asignacion: { estado, asignable: estado === 'listo', area: 'energia',
    etiqueta: { listo: 'Listo para asignar', en_revision: 'En revision', por_entregar: 'Por entregar a bodega', no_disponible: 'No disponible' }[estado],
    motivo: estado === 'listo' ? 'Operativo en Bodega central.' : 'No se puede asignar todavia.' }, ...extras,
});
let onClose, onAsignado;
beforeEach(() => {
  jest.resetAllMocks();
  onClose = jest.fn(); onAsignado = jest.fn();
  api.obtenerInventarioBodegaEquipos.mockResolvedValue([equipo(1), equipo(2, 'en_revision'), equipo(3, 'por_entregar'), equipo(4, 'no_disponible')]);
  api.obtenerUsuarios.mockResolvedValue([{ id: 8, name: 'Jonathan Mora', rol: 'tecnico' }, { id: 9, name: 'Admin', rol: 'admin' }]);
  api.asignarInventarioBodegaATecnico.mockResolvedValue({});
});
const abrir = async () => {
  const view = render(<ModalAsignarEquipoTecnico onClose={onClose} onAsignado={onAsignado} />);
  await screen.findByRole('radio', { name: /SERIE-1/ });
  return view;
};
const completar = () => {
  fireEvent.click(screen.getByRole('radio', { name: /SERIE-1/ }));
  fireEvent.change(screen.getByLabelText('Tecnico'), { target: { value: '8' } });
};

test('un reservado entregado a bodega solo ofrece tecnicos del trabajo y envia la reserva', async () => {
  const reservado = equipo(1, 'reservado', { reserva: { id_reserva: 7, centro: 'Milagro', etiqueta: 'Soporte #12', tecnicos: [{ id: 8 }], entregado_bodega: true }, ip_configurada: '10.10.1.20' });
  reservado.disponibilidad_asignacion.asignable = true;
  api.obtenerInventarioBodegaEquipos.mockResolvedValue([reservado]);
  api.obtenerUsuarios.mockResolvedValue([{ id: 8, name: 'Jonathan Mora', rol: 'tecnico' }, { id: 12, name: 'Otro tecnico', rol: 'tecnico' }]);
  await abrir();
  fireEvent.click(screen.getByRole('radio', { name: /SERIE-1/ }));
  expect(screen.queryByRole('option', { name: 'Otro tecnico' })).toBeNull();
  expect(screen.getByText('IP configurada: 10.10.1.20')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Tecnico'), { target: { value: '8' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar asignacion' }));
  await waitFor(() => expect(api.asignarInventarioBodegaATecnico).toHaveBeenCalledWith(1, expect.objectContaining({ tecnico_id: 8, reserva_id: 7 })));
});

test('consulta disponibilidad actual y muestra colores, etiquetas y contadores por estado', async () => {
  await abrir();
  expect(api.obtenerInventarioBodegaEquipos).toHaveBeenCalledWith({ para_asignacion: '1' });
  expect(screen.getByRole('radio', { name: /SERIE-1/ })).toHaveClass('estado-listo');
  expect(screen.getByRole('radio', { name: /SERIE-2/ })).toHaveClass('estado-en_revision');
  expect(screen.getByRole('radio', { name: /SERIE-3/ })).toHaveClass('estado-por_entregar');
  expect(screen.getByRole('button', { name: /Listos 1/ })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /En revision 1/ })).toBeInTheDocument();
  expect(screen.queryByRole('option', { name: 'Admin' })).not.toBeInTheDocument();
});

test('muestra reservados con destino pero no permite asignarlos a otro tecnico', async () => {
  const reservado = equipo(5, 'reservado');
  reservado.disponibilidad_asignacion.motivo = 'Reservado para Chidhuapi / Armado #27';
  api.obtenerInventarioBodegaEquipos.mockResolvedValue([equipo(1), reservado]);
  await abrir();
  expect(screen.getByRole('radio', { name: /SERIE-5/ })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: /Reservados 1/ }));
  expect(screen.queryByRole('radio', { name: /SERIE-1/ })).toBeNull();
  expect(screen.getByRole('radio', { name: /SERIE-5/ })).toHaveClass('estado-reservado');
  fireEvent.change(screen.getByLabelText('Buscar equipo'), { target: { value: 'Chidhuapi' } });
  expect(screen.getByRole('radio', { name: /SERIE-5/ })).toBeInTheDocument();
});

test('solo permite elegir equipos listos y requiere tecnico para confirmar', async () => {
  await abrir();
  [2, 3, 4].forEach((id) => expect(screen.getByRole('radio', { name: new RegExp(`SERIE-${id}`) })).toBeDisabled());
  expect(screen.getByRole('button', { name: 'Confirmar asignacion' })).toBeDisabled();
  fireEvent.click(screen.getByRole('radio', { name: /SERIE-1/ }));
  expect(screen.getByRole('radio', { name: /SERIE-1/ })).toBeChecked();
  expect(screen.getByRole('button', { name: 'Confirmar asignacion' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Tecnico'), { target: { value: '8' } });
  expect(screen.getByRole('button', { name: 'Confirmar asignacion' })).toBeEnabled();
});

test.each(['SERIE-1', '42101', 'modelo x', 'ups ENERGIA', 'UPS online'])('busca por nombre, serie, codigo, modelo y departamento: %s', async (texto) => {
  await abrir();
  fireEvent.change(screen.getByLabelText('Buscar equipo'), { target: { value: texto } });
  expect(screen.getByRole('radio', { name: /SERIE-1/ })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Buscar equipo'), { target: { value: 'no existe' } });
  expect(screen.queryAllByRole('radio')).toHaveLength(0);
  expect(screen.getByText('No hay equipos con estos filtros.')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Limpiar busqueda' }));
  expect(screen.getAllByRole('radio')).toHaveLength(4);
});

test('filtra estados y conserva la seleccion al cambiar filtro', async () => {
  await abrir(); completar();
  fireEvent.click(screen.getByRole('button', { name: /En revision 1/ }));
  expect(screen.getAllByRole('radio')).toHaveLength(1);
  expect(screen.getByRole('radio', { name: /SERIE-2/ })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Confirmar asignacion' })).toBeEnabled();
  fireEvent.click(screen.getByRole('button', { name: /Listos 1/ }));
  expect(screen.getByRole('radio', { name: /SERIE-1/ })).toBeChecked();
});

test('pagina resultados y reinicia al buscar', async () => {
  api.obtenerInventarioBodegaEquipos.mockResolvedValue(Array.from({ length: 18 }, (_, id) => equipo(id + 1)));
  await abrir();
  expect(screen.getAllByRole('radio')).toHaveLength(8);
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  expect(screen.getByText('2 de 3')).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Buscar equipo'), { target: { value: 'SERIE-18' } });
  expect(screen.getAllByRole('radio')).toHaveLength(1);
  expect(screen.getByRole('radio', { name: /SERIE-18/ })).toBeInTheDocument();
});

test('envia solo el equipo elegido y evita doble envio o cierre mientras guarda', async () => {
  let resolver;
  api.asignarInventarioBodegaATecnico.mockImplementation(() => new Promise((resolve) => { resolver = resolve; }));
  await abrir(); completar();
  fireEvent.change(screen.getByLabelText(/Observacion/), { target: { value: '  Mantencion  ' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar asignacion' }));
  const dialogo = screen.getByRole('dialog');
  fireEvent.submit(dialogo);
  fireEvent.keyDown(dialogo, { key: 'Escape' });
  expect(screen.getByRole('button', { name: 'Cancelar' })).toBeDisabled();
  expect(api.asignarInventarioBodegaATecnico).toHaveBeenCalledTimes(1);
  expect(api.asignarInventarioBodegaATecnico).toHaveBeenCalledWith(1, { tecnico_id: 8, observacion: 'Mantencion' });
  expect(onClose).not.toHaveBeenCalled();
  await act(async () => resolver({}));
  expect(onClose).toHaveBeenCalledTimes(1);
  expect(onAsignado).toHaveBeenCalledTimes(1);
});

test('si falla conserva los datos y no cierra la ventana', async () => {
  api.asignarInventarioBodegaATecnico.mockRejectedValue({ response: { data: { error: 'Equipo no disponible' } } });
  await abrir(); completar();
  fireEvent.change(screen.getByLabelText(/Observacion/), { target: { value: 'Trabajo terreno' } });
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar asignacion' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Equipo no disponible');
  expect(screen.getByLabelText(/Observacion/)).toHaveValue('Trabajo terreno');
  expect(onClose).not.toHaveBeenCalled(); expect(onAsignado).not.toHaveBeenCalled();
});

test('actualiza al recuperar foco y bloquea una seleccion que dejo de estar lista', async () => {
  await abrir(); completar();
  api.obtenerInventarioBodegaEquipos.mockResolvedValue([equipo(1, 'en_revision')]);
  await act(async () => window.dispatchEvent(new Event('focus')));
  expect(screen.getByRole('radio', { name: /SERIE-1/ })).toBeDisabled();
  expect(screen.getByRole('radio', { name: /SERIE-1/ })).not.toHaveClass('seleccionado');
  expect(screen.getByRole('button', { name: 'Confirmar asignacion' })).toBeDisabled();
});

test('no permite asignar usando una lista desactualizada si falla la consulta', async () => {
  await abrir(); completar();
  api.obtenerInventarioBodegaEquipos.mockRejectedValue(new Error('Sin conexion'));
  await act(async () => window.dispatchEvent(new Event('focus')));
  expect(await screen.findByRole('alert')).toHaveTextContent('Sin conexion');
  expect(screen.getByRole('button', { name: 'Confirmar asignacion' })).toBeDisabled();
  api.obtenerInventarioBodegaEquipos.mockResolvedValue([equipo(1)]);
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
  await screen.findByRole('radio', { name: /SERIE-1/ });
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
});

test('detecta backend antiguo en lugar de permitir asignar equipos sin validar', async () => {
  api.obtenerInventarioBodegaEquipos.mockResolvedValue([{ id_bodega_equipo: 1 }]);
  render(<ModalAsignarEquipoTecnico onClose={onClose} onAsignado={onAsignado} />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Actualiza el backend');
  expect(screen.getByRole('button', { name: 'Confirmar asignacion' })).toBeDisabled();
});

test('escapa, devuelve el foco y no procesa respuestas tras cerrar', async () => {
  let resolver;
  api.obtenerInventarioBodegaEquipos.mockImplementation(() => new Promise((resolve) => { resolver = resolve; }));
  const { unmount } = render(<ModalAsignarEquipoTecnico onClose={onClose} onAsignado={onAsignado} />);
  expect(screen.getByLabelText('Buscar equipo')).toHaveFocus();
  fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
  expect(onClose).toHaveBeenCalledTimes(1);
  unmount();
  await act(async () => resolver([equipo(1)]));
  expect(api.asignarInventarioBodegaATecnico).not.toHaveBeenCalled();
});

test('cicla el foco dentro del dialogo', async () => {
  await abrir();
  const dialogo = screen.getByRole('dialog');
  const cerrar = within(dialogo).getByRole('button', { name: 'Cerrar asignacion' });
  const cancelar = within(dialogo).getByRole('button', { name: 'Cancelar' });
  cerrar.focus();
  fireEvent.keyDown(cerrar, { key: 'Tab', shiftKey: true });
  expect(cancelar).toHaveFocus();
  fireEvent.keyDown(cancelar, { key: 'Tab' });
  expect(cerrar).toHaveFocus();
});

test('se actualiza automaticamente cada 30 segundos y limpia el intervalo al cerrar', async () => {
  jest.useFakeTimers();
  try {
    const { unmount } = await abrir();
    expect(api.obtenerInventarioBodegaEquipos).toHaveBeenCalledTimes(1);
    await act(async () => jest.advanceTimersByTime(30000));
    expect(api.obtenerInventarioBodegaEquipos).toHaveBeenCalledTimes(2);
    unmount();
    await act(async () => jest.advanceTimersByTime(60000));
    expect(api.obtenerInventarioBodegaEquipos).toHaveBeenCalledTimes(2);
  } finally { jest.useRealTimers(); }
});

test('permite seleccionar con las flechas sin pasar por equipos bloqueados', async () => {
  api.obtenerInventarioBodegaEquipos.mockResolvedValue([equipo(1), equipo(2, 'en_revision'), equipo(3)]);
  await abrir();
  const primero = screen.getByRole('radio', { name: /SERIE-1/ });
  const segundo = screen.getByRole('radio', { name: /SERIE-3/ });
  primero.focus();
  fireEvent.keyDown(primero, { key: 'ArrowDown' });
  expect(segundo).toHaveFocus();
  expect(segundo).toBeChecked();
});
