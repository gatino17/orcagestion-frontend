import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import ModalDetalleBultosArmado from './ModalDetalleBultosArmado';

const armado = { id_armado: 27, centro: { nombre: 'Chidhuapi', cliente: 'Aquachile' } };
const cajas = [{ nombre: 'Caja 1', estado: 'cerrada', equipos: 1, materiales: 0, ultimaFecha: null,
    items: [{ key: 'equipo:1', tipo: 'equipo', nombre: 'PC', detalle: 'N Serie: SERIE-PC' }] },
{ nombre: 'Caja 2', estado: 'abierta', equipos: 0, materiales: 0, ultimaFecha: null, items: [] }];

test('por defecto es solo consulta, muestra contenido y nunca crea acciones administrativas', () => {
    render(<ModalDetalleBultosArmado armado={armado} cajas={cajas} onClose={jest.fn()} />);
    const modal = within(screen.getByRole('dialog', { name: 'Detalle de bultos - Chidhuapi' }));
    expect(modal.getByText('Aquachile')).toBeInTheDocument();
    expect(modal.getByText('Solo consulta')).toBeInTheDocument();
    expect(modal.getByText('N Serie: SERIE-PC')).toBeInTheDocument();
    expect(modal.getByText('Cerrada', { exact: true })).toBeInTheDocument();
    expect(modal.getByText('Abierta', { exact: true })).toBeInTheDocument();
    expect(modal.getAllByRole('button')).toHaveLength(2);
    expect(modal.queryByRole('button', { name: /Eliminar|Reabrir|Cerrar Bulto/i })).not.toBeInTheDocument();
});

test('las acciones de Armados solo se muestran cuando el padre las proporciona expresamente', () => {
    const accion = jest.fn();
    render(<ModalDetalleBultosArmado armado={armado} cajas={cajas} onClose={jest.fn()}
        renderAcciones={(caja) => <button onClick={() => accion(caja.nombre)}>Gestionar {caja.nombre}</button>} />);
    fireEvent.click(screen.getByRole('button', { name: 'Gestionar Caja 1' }));
    expect(accion).toHaveBeenCalledWith('Caja 1');
    expect(screen.queryByText('Solo consulta')).not.toBeInTheDocument();
});

test('permite cerrar con Escape, mantiene el foco y restaura la pagina al desmontar', () => {
    const onClose = jest.fn();
    const { unmount } = render(<ModalDetalleBultosArmado armado={armado} cajas={cajas} onClose={onClose} />);
    const arriba = screen.getByRole('button', { name: 'Cerrar detalle de bultos' });
    const abajo = screen.getByRole('button', { name: 'Cerrar', exact: true });
    expect(arriba).toHaveFocus();
    expect(document.body.style.overflow).toBe('hidden');
    abajo.focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(arriba).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    unmount();
    expect(document.body.style.overflow).not.toBe('hidden');
});

test('distingue carga, error y ausencia de bultos sin mostrar contenido viejo', () => {
    const props = { armado, onClose: jest.fn() };
    const { rerender } = render(<ModalDetalleBultosArmado {...props} cargando />);
    expect(screen.getByRole('status')).toHaveTextContent('Cargando bultos');
    rerender(<ModalDetalleBultosArmado {...props} error="No se pudo cargar" />);
    expect(screen.getByRole('alert')).toHaveTextContent('No se pudo cargar');
    rerender(<ModalDetalleBultosArmado {...props} />);
    expect(screen.getByText('No hay bultos reales registrados para este armado.')).toBeInTheDocument();
});
