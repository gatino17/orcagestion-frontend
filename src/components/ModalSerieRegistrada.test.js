import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import ModalSerieRegistrada from './ModalSerieRegistrada';

test('muestra centro y serie y permite cerrar usando Escape', () => {
    const cerrar = jest.fn();
    render(<ModalSerieRegistrada conflicto={{ numero_serie: '31142004875005', equipo: { centro_nombre: 'Lin Lin', nombre: 'PC' } }} onClose={cerrar} />);
    expect(screen.getByRole('alertdialog', { name: 'Serie ya registrada' })).toHaveTextContent('Lin Lin');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(cerrar).toHaveBeenCalledTimes(1);
});

test('un equipo bloqueado en bodega no se presenta como instalado en un centro', () => {
    render(<ModalSerieRegistrada conflicto={{ numero_serie: '001', equipo: { id_bodega_equipo: 3, centro_nombre: 'Bodega central', estado_equipo: 'Requiere revision' } }} onClose={jest.fn()} />);
    expect(screen.getByRole('alertdialog', { name: 'Serie no disponible' })).toHaveTextContent('Ubicacion actual');
    expect(screen.queryByText('Centro registrado')).not.toBeInTheDocument();
    expect(screen.getByText('Requiere revision')).toBeInTheDocument();
});

test('mantiene el foco en el aviso y restaura el control de origen al cerrar', () => {
    const input = document.createElement('input'); document.body.append(input); input.focus();
    const { unmount } = render(<ModalSerieRegistrada conflicto={{ numero_serie: '001', input }} onClose={jest.fn()} />);
    const primero = screen.getByRole('button', { name: 'Cerrar aviso de serie' });
    const ultimo = screen.getByRole('button', { name: 'Corregir serie' });
    expect(primero).toHaveFocus();
    fireEvent.keyDown(primero, { key: 'Tab', shiftKey: true });
    expect(ultimo).toHaveFocus();
    fireEvent.keyDown(ultimo, { key: 'Tab' });
    expect(primero).toHaveFocus();
    unmount(); expect(input).toHaveFocus(); input.remove();
});
