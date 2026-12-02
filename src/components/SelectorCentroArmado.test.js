import React, { useState } from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import SelectorCentroArmado, { opcionesCentrosArmado } from './SelectorCentroArmado';

const centros = [
    { id_centro: 140, nombre: 'Chidhuapi', cliente_id: 2, estado: 'cese' },
    { id_centro: 179, nombre: 'chidhuapi', cliente_id: 2, estado: 'activo' },
];

test('distingue por ID los centros homonimos y ordena primero el activo', () => {
    expect(opcionesCentrosArmado(centros, 'Aquachile')).toEqual([
        expect.objectContaining({ value: '179', label: 'chidhuapi - Aquachile - Activo', estado: 'activo' }),
        expect.objectContaining({ value: '140', label: 'Chidhuapi - Aquachile - Cesado', estado: 'cese' }),
    ]);
    expect(centros[0].id_centro).toBe(140);
});

test('admite los dos formatos de API sin inventar el estado de registros antiguos', () => {
    const opciones = opcionesCentrosArmado([
        { id: 1, nombre: 'Centro A', cliente: 'Cliente A', estado: ' ACTIVO ' },
        { id: 2, nombre: 'Centro B', cliente: { nombre: 'Cliente B' }, estado: 'Cesado' },
        { id_centro: 3, id: 99, nombre: 'Centro C' },
    ]);
    expect(opciones.map((opcion) => [opcion.value, opcion.cliente, opcion.estado])).toEqual([
        ['1', 'Cliente A', 'activo'], ['2', 'Cliente B', 'cese'], ['3', 'Cliente sin nombre', 'desconocido'],
    ]);
});

test('muestra opciones verdes y naranjas y mantiene el ID de la seleccion', () => {
    const onChange = jest.fn();
    render(<SelectorCentroArmado id="centro-test" centros={centros} clienteNombre="Aquachile" value="" onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole('combobox', { name: 'Centro' }), { key: 'ArrowDown' });
    const opciones = screen.getAllByRole('option');
    expect(within(opciones[0]).getByText('Activo')).toHaveStyle({ color: '#166534', backgroundColor: '#ecfdf5' });
    expect(within(opciones[1]).getByText('Cesado')).toHaveStyle({ color: '#9a3412', backgroundColor: '#fff7ed' });
    expect(opciones[0]).toHaveTextContent('chidhuapi - Aquachile');
    expect(opciones[1]).toHaveTextContent('Chidhuapi - Aquachile');
    fireEvent.click(opciones[0]);
    expect(onChange).toHaveBeenCalledWith('179');
});

test('conserva el estado visible tras seleccionar y advierte solo para un centro cesado', () => {
    function Ejemplo() {
        const [value, onChange] = useState('140');
        return <SelectorCentroArmado id="centro-test" centros={centros} clienteNombre="Aquachile" value={value} onChange={onChange} />;
    }
    render(<Ejemplo />);
    expect(screen.getByText('Cesado')).toHaveStyle({ color: '#9a3412' });
    expect(screen.getByRole('status')).toHaveTextContent('Este centro esta cesado');
    expect(screen.getByRole('combobox')).toHaveAttribute('aria-describedby', 'centro-test-aviso');
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'ArrowDown' });
    fireEvent.click(screen.getByRole('option', { name: /Aquachile Activo/ }));
    expect(screen.getByText('Activo')).toHaveStyle({ color: '#166534' });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
});

test('permite buscar por nombre, cliente o estado y no mezcla los IDs', () => {
    const onChange = jest.fn();
    render(<SelectorCentroArmado id="centro-test" centros={centros} clienteNombre="Aquachile" value="" onChange={onChange} />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'cesado' } });
    const opciones = screen.getAllByRole('option');
    expect(opciones).toHaveLength(1);
    fireEvent.click(opciones[0]);
    expect(onChange).toHaveBeenCalledWith('140');
});

test('sin cliente bloquea el selector y permite limpiar una seleccion existente', () => {
    const onChange = jest.fn();
    const { rerender } = render(<SelectorCentroArmado id="centro-test" centros={[]} value="" onChange={onChange} disabled />);
    expect(screen.getByLabelText('Centro')).toBeDisabled();
    expect(screen.getByText('Primero selecciona cliente')).toBeInTheDocument();
    rerender(<SelectorCentroArmado id="centro-test" centros={centros} clienteNombre="Aquachile" value="179" onChange={onChange} />);
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Backspace' });
    expect(onChange).toHaveBeenCalledWith('');
});
