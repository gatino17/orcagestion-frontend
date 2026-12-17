import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import Centros from './Centros';
import { cargarCentros, modificarCentro } from '../controllers/centrosControllers';
import { cargarClientes } from '../controllers/clienteControllers';
import { cargarTodasRazonesSociales } from '../controllers/razonSocialControllers';

jest.mock('../controllers/centrosControllers', () => ({ cargarCentros: jest.fn(), modificarCentro: jest.fn(), agregarCentro: jest.fn(), borrarCentro: jest.fn() }));
jest.mock('../controllers/clienteControllers', () => ({ cargarClientes: jest.fn() }));
jest.mock('../controllers/razonSocialControllers', () => ({ cargarTodasRazonesSociales: jest.fn() }));
jest.mock('react-data-table-component', () => function Tabla({ columns, data }) {
  const React = require('react');
  return <div>{data.map((row) => <div key={row.id}>{columns.filter((col) => typeof col.cell === 'function').map((col, index) => <div key={index}>{col.cell(row)}</div>)}</div>)}</div>;
});

let centro;
beforeEach(() => {
  jest.clearAllMocks();
  centro = { id: 165, nombre: 'Centro prueba', estado: 'cese', cliente_id: 1, cliente: 'Cliente', razon_social_id: 1,
    razon_social: 'Razon', fecha_termino: 'Tue, 15 Dec 2026 00:00:00 GMT', area: 'Puerto Montt' };
  cargarCentros.mockImplementation(async (ok) => ok([centro]));
  cargarClientes.mockImplementation((ok) => ok([{ id_cliente: 1, nombre: 'Cliente' }]));
  cargarTodasRazonesSociales.mockImplementation((ok) => ok([{ id_razon_social: 1, cliente_id: 1, razon_social: 'Razon' }]));
  modificarCentro.mockResolvedValue({});
  window.$ = jest.fn((selector) => ({ modal: jest.fn((action) => {
    const modal = document.querySelector(selector);
    modal.classList.toggle('show', action === 'show');
    modal.style.display = action === 'show' ? 'block' : 'none';
    modal.setAttribute('aria-hidden', action === 'show' ? 'false' : 'true');
  }) }));
  jest.spyOn(window, 'alert').mockImplementation(() => {});
  jest.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => { jest.restoreAllMocks(); delete window.$; });

const abrir = async () => {
  render(<Centros />);
  fireEvent.click(await screen.findByRole('button', { name: 'Editar centro Centro prueba' }));
};
const archivo = () => new File(['respaldo'], 'cese.pdf', { type: 'application/pdf' });
const elegir = (file = archivo()) => fireEvent.change(screen.getByLabelText('Seleccionar documento de cese'), { target: { files: [file] } });

test('el icono aparece junto a la fecha solo en editar centro con estado cese', async () => {
  await abrir();
  expect(screen.getByLabelText(/Fecha de Termino/)).toHaveValue('2026-12-15');
  expect(screen.getByRole('button', { name: 'Adjuntar documento de cese' })).toBeInTheDocument();
  fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'activo' } });
  expect(screen.queryByRole('button', { name: 'Adjuntar documento de cese' })).not.toBeInTheDocument();
});

test('guarda datos tipados y documento en una unica solicitud y bloquea mientras guarda', async () => {
  let terminar;
  modificarCentro.mockImplementation(() => new Promise((resolve) => { terminar = resolve; }));
  await abrir();
  const file = archivo(); elegir(file);
  expect(screen.getByText(file.name)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Guardar Centro' }));
  expect(screen.getByRole('button', { name: 'Guardando...' })).toBeDisabled();
  expect(screen.getByLabelText('Estado')).toBeDisabled();
  const [id, form] = modificarCentro.mock.calls[0];
  expect(id).toBe(165);
  expect(form.get('documento_cese')).toBe(file);
  expect(JSON.parse(form.get('datos_centro'))).toMatchObject({ fecha_cese: '2026-12-15', estado: 'cese', cantidad_radares: 0 });
  await act(async () => terminar({}));
  expect(window.alert).toHaveBeenCalledWith('Centro actualizado exitosamente');
});

test('sin nuevo documento conserva el guardado JSON y marca el respaldo que ya existe', async () => {
  centro.cese_documento = '/api/filtro/documento/Ceses/12';
  await abrir();
  expect(screen.getByRole('button', { name: 'Adjuntar documento de cese' })).toHaveClass('centro-cese-adjunto__boton--guardado');
  fireEvent.click(screen.getByRole('button', { name: 'Guardar Centro' }));
  await waitFor(() => expect(modificarCentro).toHaveBeenCalledTimes(1));
  expect(modificarCentro.mock.calls[0][1]).not.toBeInstanceOf(FormData);
});

test('si falla el guardado conserva el archivo para reintentar y no anuncia exito', async () => {
  modificarCentro.mockRejectedValueOnce(new Error('Sin conexion'));
  await abrir(); elegir();
  fireEvent.click(screen.getByRole('button', { name: 'Guardar Centro' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Conservamos tus cambios');
  expect(screen.getByText('cese.pdf')).toBeInTheDocument();
  expect(window.alert).not.toHaveBeenCalledWith('Centro actualizado exitosamente');
  expect(screen.getByRole('button', { name: 'Guardar Centro' })).toBeEnabled();
});

test('validacion rechaza otros formatos y permite quitar la seleccion sin borrar el respaldo guardado', async () => {
  await abrir();
  elegir(new File(['x'], 'documento.exe'));
  expect(await screen.findByRole('alert')).toHaveTextContent('PDF, JPG o PNG');
  elegir();
  fireEvent.click(screen.getByRole('button', { name: 'Quitar documento seleccionado' }));
  expect(screen.queryByText('cese.pdf')).not.toBeInTheDocument();
  expect(modificarCentro).not.toHaveBeenCalled();
});

test.each([
  [false, 'false'], [true, 'true'], ['No', 'false'], ['Si', 'true'],
  ['S\u00ed', 'true'], ['false', 'false'], ['true', 'true'],
])('editar interpreta %j y guarda booleanos sin invertir Base Tierra ni Respaldo', async (valor, opcion) => {
  centro.base_tierra = valor;
  centro.respaldo_adicional = valor;
  await abrir();
  expect(screen.getByLabelText('Base Tierra')).toHaveValue(opcion);
  expect(screen.getByLabelText('Respaldo Adicional')).toHaveValue(opcion);
  fireEvent.click(screen.getByRole('button', { name: 'Guardar Centro' }));
  await waitFor(() => expect(modificarCentro).toHaveBeenCalledTimes(1));
  expect(modificarCentro.mock.calls[0][1]).toMatchObject({
    base_tierra: opcion === 'true', respaldo_adicional: opcion === 'true', area: 'Puerto Montt',
  });
});

test.each([['No', 'true', true], ['Si', 'false', false]])(
  'cambiar Base Tierra de %s a %s conserva la seleccion al guardar', async (inicial, opcion, esperado) => {
    centro.base_tierra = inicial;
    centro.respaldo_adicional = 'Si';
    await abrir();
    fireEvent.change(screen.getByLabelText('Base Tierra'), { target: { value: opcion } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar Centro' }));
    await waitFor(() => expect(modificarCentro).toHaveBeenCalledTimes(1));
    expect(modificarCentro.mock.calls[0][1]).toMatchObject({ base_tierra: esperado, respaldo_adicional: true });
  }
);
