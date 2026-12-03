import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import PanelDespachosArmado from './PanelDespachosArmado';

const armado = (id, nombre) => ({ id_armado: id, centro: { nombre, cliente: 'Aquachile' }, total_cajas: 2 });
const armados = [armado(27, 'Chidhuapi'), armado(24, 'Aldachildo'), armado(21, 'Isla Colorada'), armado(30, 'Centro listo'), armado(31, 'Centro envio')];
const guias = [
    { id_guia_salida: 1, armado_id: 27, numero_guia: 'GS-0027-01', estado: 'cancelado', cajas: ['Caja 1', 'Caja 2'], motivo_cancelacion: 'Cambio de centro' },
    ...[24, 21].map((id) => ({ id_guia_salida: id, armado_id: id, numero_guia: `GS-${id}`, estado: 'recepcionado_en_centro', cajas: ['Caja 1', 'Caja 2'] })),
    { id_guia_salida: 31, armado_id: 31, numero_guia: 'GS-31', estado: 'en_transito_centro', cajas: ['Caja 1'] },
];
const props = () => ({ armados, guias, onRecargar: jest.fn(), onBultos: jest.fn(), onAbrirGuia: jest.fn(),
    onRecepcionar: jest.fn(), onCancelar: jest.fn(), onEliminar: jest.fn(), esAdmin: true, puedeCancelar: true });
const tabla = () => within(screen.getByRole('table', { name: 'Despachos por estado' }));

test('cuatro tarjetas filtran armados unicos y permiten volver a todos', () => {
    render(<PanelDespachosArmado {...props()} />);
    expect(tabla().getAllByRole('row')).toHaveLength(6);
    for (const label of ['Por despachar: 1 armados', 'En transito: 1 armados', 'En espera: 1 armados', 'Recepcionados: 2 armados']) {
        expect(screen.getByRole('button', { name: label })).toHaveAttribute('aria-pressed', 'false');
    }
    fireEvent.click(screen.getByRole('button', { name: 'En espera: 1 armados' }));
    expect(tabla().getAllByRole('row')).toHaveLength(2);
    expect(tabla().getByText('Chidhuapi')).toBeInTheDocument();
    expect(tabla().queryByText('Aldachildo')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'En espera: 1 armados' })).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Recepcionados: 2 armados' }));
    expect(tabla().getAllByRole('row')).toHaveLength(3);
    fireEvent.click(screen.getByRole('button', { name: 'Ver todos' }));
    expect(tabla().getAllByRole('row')).toHaveLength(6);
});

test('buscar filtra tambien contadores y no mezcla centros con un estado vacio', () => {
    render(<PanelDespachosArmado {...props()} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Buscar despacho' }), { target: { value: 'chidhuapi' } });
    expect(screen.getByRole('button', { name: 'En espera: 1 armados' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Recepcionados: 0 armados' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Recepcionados: 0 armados' }));
    expect(tabla().getByText('No hay armados para este estado y busqueda.')).toBeInTheDocument();
});

test('reactivar solo abre un formulario nuevo y conserva el estado hasta guardar', () => {
    const callbacks = props();
    render(<PanelDespachosArmado {...callbacks} />);
    fireEvent.click(screen.getByRole('button', { name: 'En espera: 1 armados' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reactivar despacho' }));
    expect(callbacks.onAbrirGuia).toHaveBeenCalledWith(armados[0], null, true);
    expect(tabla().getByText('En espera')).toBeInTheDocument();
    expect(callbacks.onCancelar).not.toHaveBeenCalled();
    expect(callbacks.onEliminar).not.toHaveBeenCalled();
});

test('historial muestra cancelacion sin editar ni borrar y restaura el foco', () => {
    const callbacks = props();
    render(<PanelDespachosArmado {...callbacks} />);
    const fila = tabla().getByText('Chidhuapi').closest('tr');
    const boton = within(fila).getByRole('button', { name: /Historial/ });
    boton.focus();
    fireEvent.click(boton);
    const modal = within(screen.getByRole('dialog', { name: 'Historial de despachos - Chidhuapi' }));
    expect(modal.getByText('GS-0027-01')).toBeInTheDocument();
    expect(modal.getByText('Cambio de centro')).toBeInTheDocument();
    expect(modal.queryByRole('button', { name: 'Editar despacho' })).not.toBeInTheDocument();
    expect(modal.queryByRole('button', { name: 'Eliminar despacho' })).not.toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(boton).toHaveFocus();
});

test('varias guias conservan acciones individuales aunque el armado tenga una sola fila', () => {
    const callbacks = props();
    const primera = { ...guias[3], cajas: ['Caja 1'] };
    const segunda = { ...primera, id_guia_salida: 32, numero_guia: 'GS-32', cajas: ['Caja 2'] };
    render(<PanelDespachosArmado {...callbacks} armados={[armados[4]]} guias={[primera, segunda]} />);
    expect(tabla().getAllByRole('row')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'En transito: 1 armados' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Historial (2)' }));
    const modal = within(screen.getByRole('dialog'));
    const registro = modal.getByText('GS-31').closest('article');
    fireEvent.click(within(registro).getByRole('button', { name: 'Recepcion en centro' }));
    expect(callbacks.onRecepcionar).toHaveBeenCalledWith(primera);
});
