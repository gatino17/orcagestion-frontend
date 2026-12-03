import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import ModalCancelarDespacho from './ModalCancelarDespacho';

const guia = { numero_guia: 'GS-27-01', centro_nombre: 'Chidhuapi' };

test('exige motivo y evita doble solicitud mientras guarda', async () => {
    let resolver;
    const onConfirm = jest.fn(() => new Promise((resolve) => { resolver = resolve; }));
    const onClose = jest.fn();
    render(<ModalCancelarDespacho guia={guia} onClose={onClose} onConfirm={onConfirm} />);
    const campo = screen.getByRole('textbox', { name: /Motivo de cancelacion/ });
    expect(campo).toHaveFocus();
    fireEvent.change(campo, { target: { value: '   ' } });
    fireEvent.submit(campo.closest('form'));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('Indica el motivo');
    fireEvent.change(campo, { target: { value: '  Cambio de centro  ' } });
    fireEvent.submit(campo.closest('form'));
    fireEvent.submit(campo.closest('form'));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onConfirm).toHaveBeenCalledWith('Cambio de centro');
    expect(screen.getByRole('button', { name: 'Cancelando...' })).toBeDisabled();
    expect(campo).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => resolver());
    expect(onClose).toHaveBeenCalledTimes(1);
});

test('conserva el motivo si falla el servidor y permite reintentar', async () => {
    const onConfirm = jest.fn().mockRejectedValueOnce({ response: { data: { message: 'El despacho ya fue recepcionado.' } } }).mockResolvedValueOnce({});
    const onClose = jest.fn();
    render(<ModalCancelarDespacho guia={guia} onClose={onClose} onConfirm={onConfirm} />);
    const campo = screen.getByRole('textbox');
    fireEvent.change(campo, { target: { value: 'Cambio de centro' } });
    await act(async () => fireEvent.submit(campo.closest('form')));
    expect(screen.getByRole('alert')).toHaveTextContent('El despacho ya fue recepcionado');
    expect(campo).toHaveValue('Cambio de centro');
    expect(onClose).not.toHaveBeenCalled();
    await act(async () => fireEvent.submit(campo.closest('form')));
    expect(onClose).toHaveBeenCalledTimes(1);
});

test('volver o Escape no cancelan el despacho y se restaura el foco', () => {
    const boton = document.createElement('button');
    document.body.appendChild(boton);
    boton.focus();
    const onConfirm = jest.fn(), onClose = jest.fn();
    const { unmount } = render(<ModalCancelarDespacho guia={guia} onClose={onClose} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole('button', { name: 'Volver' }));
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(onConfirm).not.toHaveBeenCalled();
    unmount();
    expect(boton).toHaveFocus();
    boton.remove();
});
