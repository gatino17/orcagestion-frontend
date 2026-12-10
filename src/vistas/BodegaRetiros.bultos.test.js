import React from 'react';
import { act, configure, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import BodegaRetiros from './BodegaRetiros';
import { io } from 'socket.io-client';
import * as api from '../api';

const mockEventos = new Map();
jest.mock('socket.io-client', () => ({ io: jest.fn(() => ({
    on: (nombre, handler) => mockEventos.set(nombre, handler), off: (nombre) => mockEventos.delete(nombre), disconnect: jest.fn(),
})) }));

jest.mock('../api', () => Object.fromEntries([
    'fetchClientes', 'fetchCentrosPorCliente', 'obtenerRetirosTerreno', 'recepcionarRetiroEnBodega',
    'actualizarLogisticaBodegaRetiro', 'obtenerDetallesCentro', 'crearOrdenRevisionEquipos', 'obtenerOrdenesRevisionEquipos',
    'obtenerInventarioBodegaEquipos', 'crearInventarioBodegaEquipos', 'actualizarInventarioBodegaEquipo',
    'eliminarInventarioBodegaEquipo', 'obtenerUsuarios', 'asignarInventarioBodegaATecnico',
    'devolverInventarioBodegaDesdeTecnico', 'obtenerArmados', 'obtenerActasEntrega', 'obtenerPermisosTrabajo',
    'obtenerMantencionesTerreno', 'actualizarActaEntrega', 'actualizarEstadoCambioEquipoMantencion',
    'obtenerMaterialesArmado', 'obtenerEquipos', 'obtenerMovimientosArmado', 'obtenerHistorialEquiposArmado',
    'obtenerGuiasSalidaArmado', 'crearGuiaSalidaArmado', 'actualizarGuiaSalidaArmadoPorId',
    'marcarRecepcionCentroGuiaArmado', 'marcarRecepcionCentroGuiaArmadoPorId', 'eliminarGuiaSalidaArmado',
    'eliminarGuiaSalidaArmadoPorId', 'eliminarRetiroTerreno',
    'cancelarGuiaSalidaArmado',
].map((name) => [name, jest.fn(async () => [])])));
jest.setTimeout(60000);
configure({ asyncUtilTimeout: 10000 });

const armado = { id_armado: 27, centro_id: 179, centro: { id_centro: 179, nombre: 'Chidhuapi', cliente: 'Aquachile' },
    estado: 'finalizado', total_cajas: 2, cajas_estado: { 'Caja 1': 'cerrada', 'Caja 2': 'abierta' } };
const movimientos = [
    { id_movimiento: 1, tipo: 'equipo', item_id: 10, caja: 'Caja 1', nombre_item: 'PC', numero_serie: 'SERIE-PC' },
    { id_movimiento: 2, tipo: 'material', item_id: 20, caja: 'Caja 2', nombre_item: 'Cable UTP', cantidad: 30 },
];

beforeEach(() => {
    jest.clearAllMocks();
    mockEventos.clear();
    io.mockImplementation(() => ({ on: (nombre, handler) => mockEventos.set(nombre, handler),
        off: (nombre) => mockEventos.delete(nombre), disconnect: jest.fn() }));
    localStorage.clear();
    localStorage.setItem('token', `e30.${btoa(JSON.stringify({ user_id: 1, nombre: 'Bodega', rol: 'bodega' }))}.test`);
    api.obtenerArmados.mockResolvedValue([armado]);
    api.obtenerGuiasSalidaArmado.mockResolvedValue([]);
    api.obtenerMovimientosArmado.mockResolvedValue(movimientos);
    api.obtenerMaterialesArmado.mockResolvedValue([]);
    api.obtenerEquipos.mockResolvedValue([]);
    api.obtenerHistorialEquiposArmado.mockResolvedValue({ resumen: [] });
});

const irADespachos = async () => {
    render(<BodegaRetiros />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Ir a despachos', exact: true }))[0]);
    return screen.getAllByRole('button', { name: 'Ver bultos de Chidhuapi' })[0];
};

test('la reserva se actualiza por evento en bodega y se puede cancelar con motivo', async () => {
    const item = { id_bodega_equipo: 63, equipo_nombre: 'UPS', numero_serie: 'S1', codigo: '42101', ubicacion: 'Bodega central', estado_equipo: 'Operativo', estado_asignacion: 'en_bodega' };
    api.obtenerInventarioBodegaEquipos.mockResolvedValue([item]);
    render(<BodegaRetiros />);
    fireEvent.click(screen.getByRole('button', { name: 'Inventario', exact: true }));
    await screen.findByText('S1');
    const reserva = { id_reserva: 7, centro: 'Chidhuapi', etiqueta: 'Armado #27' };
    api.obtenerInventarioBodegaEquipos.mockResolvedValue([{ ...item, reserva }]);
    await act(async () => { mockEventos.get('revision_updated')({ tipo: 'equipo_reservado' }); await new Promise((resolve) => setTimeout(resolve, 230)); });
    expect(await screen.findByLabelText('Reservado para Chidhuapi')).toBeVisible();
    expect(io).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: 'Asignar', exact: true })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar reserva' }));
    expect(screen.getByRole('dialog', { name: 'Cancelar reserva' })).toBeVisible();
    expect(screen.getByLabelText('Motivo de cancelacion')).toBeVisible();
});

test.each(['admin', 'bodega', 'inventario', ' Inventario '])('el rol %s abre la asignacion con buscador y bloquea equipos en revision', async (rol) => {
    localStorage.setItem('token', `e30.${btoa(JSON.stringify({ user_id: 1, nombre: 'Usuario', rol }))}.test`);
    api.obtenerUsuarios.mockResolvedValue([]);
    api.obtenerInventarioBodegaEquipos.mockResolvedValue([{
        id_bodega_equipo: 63, equipo_nombre: 'UPS online', numero_serie: '421010013', codigo: '42101',
        disponibilidad_asignacion: { estado: 'por_entregar', etiqueta: 'Por entregar a bodega', asignable: false,
            area: 'energia', motivo: 'Falta entrega desde el departamento.' },
    }]);
    render(<BodegaRetiros />);
    fireEvent.click(screen.getByRole('button', { name: /^Asignaciones Tecnicos/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Asignar equipos a tecnicos', exact: true }));
    const dialogo = within(screen.getByRole('dialog', { name: 'Asignar equipos a tecnicos' }));
    expect(dialogo.getByLabelText('Buscar equipo')).toBeInTheDocument();
    expect(await dialogo.findByRole('radio', { name: /421010013/ })).toBeDisabled();
    expect(api.obtenerInventarioBodegaEquipos).toHaveBeenCalledWith({ para_asignacion: '1' });
    expect(dialogo.getByRole('button', { name: 'Confirmar asignacion' })).toBeDisabled();
    fireEvent.click(dialogo.getByRole('button', { name: 'Cancelar' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(api.asignarInventarioBodegaATecnico).not.toHaveBeenCalled();
});

test.each(['tecnico', 'departamento energia', 'consulta'])('el rol %s no recibe permiso de asignacion por tener acceso a la pagina', async (rol) => {
    localStorage.setItem('token', `e30.${btoa(JSON.stringify({ user_id: 1, nombre: 'Usuario', rol }))}.test`);
    render(<BodegaRetiros />);
    fireEvent.click(screen.getByRole('button', { name: /^Asignaciones Tecnicos/ }));
    await screen.findByText('Asignaciones a tecnicos (0)');
    expect(screen.queryByRole('button', { name: 'Asignar equipos a tecnicos', exact: true })).not.toBeInTheDocument();
    expect(api.asignarInventarioBodegaATecnico).not.toHaveBeenCalled();
});

test('Inventario puede confirmar la asignacion de un equipo listo a un tecnico', async () => {
    localStorage.setItem('token', `e30.${btoa(JSON.stringify({ user_id: 1, nombre: 'Inventario', rol: 'inventario' }))}.test`);
    api.obtenerUsuarios.mockResolvedValue([{ id: 8, name: 'Tecnico de prueba', rol: 'tecnico' }]);
    api.obtenerInventarioBodegaEquipos.mockResolvedValue([{
        id_bodega_equipo: 63, equipo_nombre: 'UPS online', numero_serie: 'SERIE-LISTA', codigo: '42101',
        estado_asignacion: 'en_bodega', estado_equipo: 'Operativo',
        disponibilidad_asignacion: { estado: 'listo', etiqueta: 'Listo para asignar', asignable: true },
    }]);
    api.asignarInventarioBodegaATecnico.mockResolvedValue({ message: 'Equipo asignado a tecnico' });
    render(<BodegaRetiros />);
    fireEvent.click(screen.getByRole('button', { name: /^Asignaciones Tecnicos/ }));
    fireEvent.click(await screen.findByRole('button', { name: 'Asignar equipos a tecnicos', exact: true }));
    const dialogo = within(screen.getByRole('dialog', { name: 'Asignar equipos a tecnicos' }));
    fireEvent.click(await dialogo.findByRole('radio', { name: /SERIE-LISTA/ }));
    fireEvent.change(dialogo.getByLabelText('Tecnico'), { target: { value: '8' } });
    expect(dialogo.getByRole('button', { name: 'Confirmar asignacion' })).toBeEnabled();
    fireEvent.click(dialogo.getByRole('button', { name: 'Confirmar asignacion' }));
    await waitFor(() => expect(api.asignarInventarioBodegaATecnico).toHaveBeenCalledWith(63, { tecnico_id: 8, observacion: null }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
});

test.each(['admin', 'bodega'])('el rol %s consulta los bultos junto a Generar guia sin modificar nada', async (rol) => {
    localStorage.setItem('token', `e30.${btoa(JSON.stringify({ user_id: 1, nombre: 'Usuario', rol }))}.test`);
    const boton = await irADespachos();
    expect(within(boton.closest('td')).getByRole('button', { name: /Generar gu.a/ })).toBeInTheDocument();
    fireEvent.click(boton);
    const modal = within(await screen.findByRole('dialog', { name: 'Detalle de bultos - Chidhuapi' }));
    await modal.findByText('SERIE-PC', { exact: false });
    expect(api.obtenerMovimientosArmado).toHaveBeenCalledWith(27);
    expect(modal.getByText('Cantidad: 30')).toBeInTheDocument();
    expect(modal.getByText('Cerrada', { exact: true })).toBeInTheDocument();
    expect(modal.getByText('Abierta', { exact: true })).toBeInTheDocument();
    expect(modal.getByText('Solo consulta')).toBeInTheDocument();
    expect(modal.getAllByRole('button')).toHaveLength(2);
    expect(api.crearGuiaSalidaArmado).not.toHaveBeenCalled();
    expect(api.eliminarGuiaSalidaArmadoPorId).not.toHaveBeenCalled();
});

test('vuelve a consultar el servidor al reabrir para no conservar cantidades anteriores', async () => {
    const boton = await irADespachos();
    fireEvent.click(boton);
    await screen.findByText('Cantidad: 30');
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cerrar', exact: true }));
    api.obtenerMovimientosArmado.mockResolvedValue([{ ...movimientos[1], cantidad: 40 }]);
    fireEvent.click(boton);
    await screen.findByText('Cantidad: 40');
    expect(screen.queryByText('Cantidad: 30')).not.toBeInTheDocument();
    expect(api.obtenerMovimientosArmado).toHaveBeenCalledTimes(2);
});

test('una respuesta atrasada no reabre la ventana ni mezcla bultos de otro centro', async () => {
    let resolver;
    api.obtenerArmados.mockResolvedValue([armado, { ...armado, id_armado: 28, centro: { nombre: 'Centro B', cliente: 'Cliente B' } }]);
    api.obtenerMovimientosArmado.mockImplementationOnce(() => new Promise((resolve) => { resolver = resolve; }))
        .mockResolvedValueOnce([{ ...movimientos[0], nombre_item: 'Router B', numero_serie: 'SERIE-B' }]);
    fireEvent.click(await irADespachos());
    expect(screen.getByRole('status')).toHaveTextContent('Cargando bultos');
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar detalle de bultos' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ver bultos de Centro B' }));
    await screen.findByText('Router B');
    await act(async () => { resolver(movimientos); });
    const modal = within(screen.getByRole('dialog', { name: 'Detalle de bultos - Centro B' }));
    expect(modal.getByText('Router B')).toBeInTheDocument();
    expect(modal.queryByText('PC', { exact: true })).not.toBeInTheDocument();
});

test('muestra un error recuperable y permite volver a consultar', async () => {
    api.obtenerMovimientosArmado.mockRejectedValueOnce(new Error('Fallo de red'));
    const boton = await irADespachos();
    fireEvent.click(boton);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar el detalle de bultos');
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar detalle de bultos' }));
    fireEvent.click(boton);
    await screen.findByText('Cantidad: 30');
});

test('una guia ya generada tambien permite consultar todos los bultos sin editar el despacho', async () => {
    api.obtenerGuiasSalidaArmado.mockResolvedValue([{ id_guia_salida: 10, armado_id: 27, numero_guia: 'GS-123',
        cajas: ['Caja 1'], estado: 'enviado', tipo_despacho: 'parcial' }]);
    render(<BodegaRetiros />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Ir a despachos', exact: true }))[0]);
    const fila = (await screen.findByText('GS-123')).closest('tr');
    expect(within(fila).getByRole('button', { name: 'Ver despacho' })).toBeInTheDocument();
    fireEvent.click(within(fila).getByRole('button', { name: 'Ver bultos de Chidhuapi' }));
    await screen.findByText('Cantidad: 30');
    expect(within(screen.getByRole('dialog')).getByText('Bulto 2')).toBeInTheDocument();
    expect(api.actualizarGuiaSalidaArmadoPorId).not.toHaveBeenCalled();
});

const guiaEnTransito = { id_guia_salida: 10, armado_id: 27, numero_guia: 'GS-27-01',
    cajas: ['Caja 1'], estado: 'en_transito_centro', fecha_salida: '2026-12-02', tipo_despacho: 'parcial' };

test.each(['admin', 'bodega'])('el rol %s cancela con motivo y mantiene el armado en espera con sus bultos', async (rol) => {
    localStorage.setItem('token', `e30.${btoa(JSON.stringify({ user_id: 1, nombre: 'Usuario', rol }))}.test`);
    api.obtenerGuiasSalidaArmado.mockResolvedValue([guiaEnTransito]);
    api.cancelarGuiaSalidaArmado.mockResolvedValue({ ...guiaEnTransito, estado: 'cancelado', motivo_cancelacion: 'Cambio de centro',
        fecha_cancelacion: '2026-12-03T13:00:00Z', cancelado_por_nombre: 'Usuario bodega' });
    await irADespachos();
    const fila = screen.getByText('GS-27-01').closest('tr');
    fireEvent.click(within(fila).getByRole('button', { name: 'Cancelar despacho' }));
    const modal = within(screen.getByRole('dialog', { name: 'Cancelar despacho' }));
    fireEvent.change(modal.getByRole('textbox'), { target: { value: 'Cambio de centro' } });
    await act(async () => fireEvent.click(modal.getByRole('button', { name: 'Confirmar cancelacion' })));
    expect(api.cancelarGuiaSalidaArmado).toHaveBeenCalledWith(10, 'Cambio de centro');
    expect(screen.queryByRole('dialog', { name: 'Cancelar despacho' })).not.toBeInTheDocument();
    const espera = screen.getByRole('button', { name: 'Ver bultos de Chidhuapi' }).closest('tr');
    expect(within(espera).getByText('En espera')).toBeInTheDocument();
    expect(within(espera).getByRole('button', { name: 'Reactivar despacho' })).toBeInTheDocument();
    fireEvent.click(within(espera).getByRole('button', { name: /Historial/ }));
    const cancelada = screen.getByText('GS-27-01').closest('article');
    expect(within(cancelada).getByText('Despacho cancelado')).toBeInTheDocument();
    expect(within(cancelada).getByText('Cambio de centro')).toBeInTheDocument();
    expect(within(cancelada).getByText('Usuario bodega', { exact: false })).toBeInTheDocument();
    expect(within(cancelada).queryByRole('button', { name: /Recepci.n en centro/ })).not.toBeInTheDocument();
    expect(within(cancelada).queryByTitle('Eliminar despacho')).not.toBeInTheDocument();
    expect(within(cancelada).queryByTitle('Editar despacho')).not.toBeInTheDocument();
    expect(screen.getAllByText('En espera').length).toBeGreaterThan(0);
    expect(api.eliminarGuiaSalidaArmadoPorId).not.toHaveBeenCalled();
    expect(api.crearGuiaSalidaArmado).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar historial de despachos' }));
    fireEvent.click(within(espera).getByRole('button', { name: 'Ver bultos de Chidhuapi' }));
    await screen.findByText('Cantidad: 30');
    expect(within(screen.getByRole('dialog')).getByText('SERIE-PC', { exact: false })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar detalle de bultos' }));
    fireEvent.click(screen.getByText('Despachos', { exact: true }).closest('button'));
    expect(screen.getByText('Finalizado completo')).toBeInTheDocument();
    expect(screen.getByText('En espera')).toBeInTheDocument();
});

test('una guia cancelada persiste al recargar y deja los bultos disponibles para un nuevo despacho manual', async () => {
    api.obtenerGuiasSalidaArmado.mockResolvedValue([{ ...guiaEnTransito, estado: 'cancelado', motivo_cancelacion: 'Cambio de centro' }]);
    api.obtenerMaterialesArmado.mockResolvedValue([{ nombre: 'Cable UTP', cantidad: 30, caja: 'Caja 2' }]);
    api.obtenerEquipos.mockResolvedValue([{ nombre: 'PC', numero_serie: 'SERIE-PC', caja: 'Caja 1' }]);
    await irADespachos();
    expect(screen.getByRole('button', { name: 'En espera: 1 armados' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Reactivar despacho' }));
    const modal = within(await screen.findByText('Guia de salida a centro').then((titulo) => titulo.closest('.modal-content')));
    expect(modal.getByRole('checkbox', { name: 'Caja 1', exact: true })).toBeChecked();
    expect(modal.getByRole('checkbox', { name: 'Caja 2', exact: true })).toBeChecked();
    expect(api.crearGuiaSalidaArmado).not.toHaveBeenCalled();
});

test('no ofrece cancelar a consulta ni para despachos recepcionados', async () => {
    localStorage.setItem('token', `e30.${btoa(JSON.stringify({ user_id: 1, rol: 'consulta' }))}.test`);
    api.obtenerGuiasSalidaArmado.mockResolvedValue([guiaEnTransito]);
    const { unmount } = render(<BodegaRetiros />);
    fireEvent.click((await screen.findAllByRole('button', { name: 'Ir a despachos', exact: true }))[0]);
    expect(screen.queryByRole('button', { name: 'Cancelar despacho' })).not.toBeInTheDocument();
    unmount();
    localStorage.setItem('token', `e30.${btoa(JSON.stringify({ user_id: 1, rol: 'admin' }))}.test`);
    api.obtenerGuiasSalidaArmado.mockResolvedValue([{ ...guiaEnTransito, estado: 'recepcionado_en_centro' }]);
    await irADespachos();
    expect(screen.queryByRole('button', { name: 'Cancelar despacho' })).not.toBeInTheDocument();
});
