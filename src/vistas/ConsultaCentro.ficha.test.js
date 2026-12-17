import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import ConsultaCentro from './ConsultaCentro';
import { obtenerClientes, obtenerCentrosPorCliente, obtenerHistorialCentro } from '../controllers/consultaCentroControllers';
import { obtenerActasEntrega, obtenerPermisosTrabajo, obtenerLevantamientosActas } from '../api';

jest.mock('../controllers/consultaCentroControllers', () => ({
  obtenerClientes: jest.fn(), obtenerCentrosPorCliente: jest.fn(), obtenerHistorialCentro: jest.fn(), obtenerHistorialCentroPDF: jest.fn(),
}));
jest.mock('../api', () => ({
  API_BASE_URL: 'https://orca.example/api', obtenerActasEntrega: jest.fn(), obtenerPermisosTrabajo: jest.fn(), obtenerLevantamientosActas: jest.fn(),
}));

beforeEach(() => {
  jest.clearAllMocks();
  localStorage.clear();
  obtenerClientes.mockImplementation(ok => ok([{ id_cliente: 1, nombre: 'Caleta Bay' }]));
  obtenerCentrosPorCliente.mockImplementation((id, ok) => ok([{ id_centro: 165, nombre: 'Rupanco', estado: 'cese' },
    { id_centro: 166, nombre: 'Otro centro', estado: 'activo' }]));
  obtenerActasEntrega.mockResolvedValue([]);
  obtenerPermisosTrabajo.mockResolvedValue([]);
  obtenerLevantamientosActas.mockResolvedValue([]);
});

const respuesta = centro => ({ centro: { id_centro: 165, nombre: 'Rupanco', estado: 'cese', ...centro },
  historial: {}, inventario: [], equipos_ip: [] });

async function abrir(centro) {
  obtenerHistorialCentro.mockImplementation((id, ok) => ok(respuesta(centro)));
  render(<ConsultaCentro />);
  fireEvent.change(screen.getByLabelText('Seleccionar cliente'), { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText('Seleccionar centro'), { target: { value: '165' } });
  await screen.findByText('Sin actas del sistema registradas.');
}

const valorFicha = label => within(screen.getByText(label).closest('.meta-row'));

test.each([[false, false], ['No', false], ['false', false], [true, true], ['Si', true], ['S\u00ed', true]])(
  'la ficha interpreta Base Tierra %j y no muestra una insignia falsa', async (base_tierra, afirmativo) => {
    await abrir({ base_tierra, area: 'Puerto Montt' });
    expect(valorFicha('Base en tierra').getByText(afirmativo ? 'S\u00ed' : 'No')).toBeInTheDocument();
    expect(valorFicha('\u00c1rea').getByText('Puerto Montt')).toBeInTheDocument();
    if (afirmativo) expect(screen.getByText('Base tierra')).toBeInTheDocument();
    else expect(screen.queryByText('Base tierra')).not.toBeInTheDocument();
  }
);

test.each([null, '', '   '])('el area vacia %j se identifica sin inventar datos', async area => {
  await abrir({ base_tierra: false, area });
  expect(valorFicha('\u00c1rea').getByText('No registrada')).toBeInTheDocument();
});

test('al cambiar de centro la ficha usa la informacion del centro seleccionado', async () => {
  await abrir({ base_tierra: false, area: 'Puerto Montt' });
  obtenerHistorialCentro.mockImplementation((id, ok) => ok(respuesta({ id_centro: Number(id), nombre: 'Otro centro',
    estado: 'activo', base_tierra: true, area: 'Melinka' })));
  fireEvent.change(screen.getByLabelText('Seleccionar centro'), { target: { value: '166' } });
  expect(valorFicha('Base en tierra').getByText('S\u00ed')).toBeInTheDocument();
  expect(valorFicha('\u00c1rea').getByText('Melinka')).toBeInTheDocument();
  expect(screen.getByText('Base tierra')).toBeInTheDocument();
});
