import React from 'react';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import ModalActividad from './ModalActividad';
import { guardarCeseActas } from '../controllers/actasControllers';

jest.mock('../api', () => ({}));
jest.mock('../controllers/actasControllers', () => ({ guardarCeseActas: jest.fn(), eliminarCesesPorCentro: jest.fn() }));

const abrir = (datos = {}) => {
  const onClose = jest.fn(), recargarDatos = jest.fn();
  render(<ModalActividad actividad={{ id_centro: 165, nombre_centro: 'Centro de prueba', estado: 'Cese', centro_fecha_termino: '2026-12-15', ...datos }}
    tipoInicial="cese" onClose={onClose} recargarDatos={recargarDatos} />);
  return { onClose, recargarDatos };
};

beforeEach(() => jest.clearAllMocks());

test('presenta una tarjeta de cese con la fecha que ya viene de Centros y los dos campos existentes', () => {
  abrir();
  const tarjeta = screen.getByRole('region', { name: 'Respaldo de cese' });
  expect(within(tarjeta).getByRole('heading', { name: 'Cese del centro' })).toBeInTheDocument();
  expect(within(tarjeta).getByText('Centro de prueba')).toBeInTheDocument();
  expect(screen.getByLabelText('Fecha de cese')).toHaveValue('2026-12-15');
  expect(screen.getByLabelText('Documento de cese')).toHaveAttribute('type', 'file');
  expect(tarjeta.querySelectorAll('input')).toHaveLength(2);
  expect(screen.queryByText('Documento General')).not.toBeInTheDocument();
});

test('conserva la fecha del registro de cese cuando ya existe y muestra el respaldo adjunto', () => {
  abrir({ cese_fecha: '2026-12-10', cese_documento: 'ceses_docs/respaldo.pdf' });
  expect(screen.getByLabelText('Fecha de cese')).toHaveValue('2026-12-10');
  expect(screen.getByText('Con documento')).toBeInTheDocument();
  expect(screen.getByText('Cambiar archivo')).toBeInTheDocument();
});

test('no toma una fecha de termino de otro estado como fecha de cese', () => {
  abrir({ estado: 'Activo' });
  expect(screen.getByLabelText('Fecha de cese')).toHaveValue('');
});

test('seleccionar un archivo conserva el flujo y los datos de guardado del cese', async () => {
  const alerta = jest.spyOn(window, 'alert').mockImplementation(() => {});
  try {
    guardarCeseActas.mockResolvedValue({});
    const { onClose, recargarDatos } = abrir();
    const archivo = new File(['respaldo'], 'cese.pdf', { type: 'application/pdf' });
    fireEvent.change(screen.getByLabelText('Documento de cese'), { target: { files: [archivo] } });
    expect(screen.getByText('cese.pdf')).toBeInTheDocument();
    expect(screen.getByText('Por guardar')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar', exact: true }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    const data = guardarCeseActas.mock.calls[0][0];
    expect([...data.keys()]).toEqual(['centro_id', 'fecha_cese', 'documento_cese']);
    expect(data.get('centro_id')).toBe('165');
    expect(data.get('fecha_cese')).toBe('2026-12-15');
    expect(data.get('documento_cese')).toBe(archivo);
    expect(recargarDatos).toHaveBeenCalledTimes(1);
  } finally { alerta.mockRestore(); }
});
