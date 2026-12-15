import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import ConsultaCentro from './ConsultaCentro';
import { obtenerClientes, obtenerCentrosPorCliente, obtenerHistorialCentro } from '../controllers/consultaCentroControllers';
import { obtenerActasEntrega, obtenerPermisosTrabajo, obtenerLevantamientosActas } from '../api';

jest.mock('../controllers/consultaCentroControllers', () => ({
  obtenerClientes: jest.fn(), obtenerCentrosPorCliente: jest.fn(), obtenerHistorialCentro: jest.fn(), obtenerHistorialCentroPDF: jest.fn(),
}));
jest.mock('../api', () => ({ API_BASE_URL: 'https://orca.example/api',
  obtenerActasEntrega: jest.fn(), obtenerPermisosTrabajo: jest.fn(), obtenerLevantamientosActas: jest.fn(),
}));
jest.mock('../components/VisorDocumentoCentro', () => function Visor({ documento }) {
  return <div role="dialog" aria-label={documento.titulo}>{documento.url}</div>;
});

let ceses;
beforeEach(() => {
  jest.clearAllMocks(); localStorage.clear();
  ceses = [{ id_cese: 53, fecha_cese: '2026-12-15', documento: null },
    { id_cese: 54, fecha_cese: '2026-12-15', documento: 'http://localhost:5000/api/filtro/documento/Ceses/54' }];
  obtenerClientes.mockImplementation(ok => ok([{ id_cliente: 1, nombre: 'Cliente' }]));
  obtenerCentrosPorCliente.mockImplementation((id, ok) => ok([{ id_centro: 21, nombre: 'Rupanco', estado: 'Cese' }]));
  obtenerHistorialCentro.mockImplementation((id, ok) => ok({ centro: { id_centro: 21, nombre: 'Rupanco', estado: 'Cese' },
    historial: { ceses }, inventario: [], equipos_ip: [] }));
  obtenerActasEntrega.mockResolvedValue([]); obtenerPermisosTrabajo.mockResolvedValue([]); obtenerLevantamientosActas.mockResolvedValue([]);
});

const abrir = async () => {
  const vista = render(<ConsultaCentro />);
  fireEvent.change(screen.getByLabelText('Seleccionar cliente'), { target: { value: '1' } });
  fireEvent.change(screen.getByLabelText('Seleccionar centro'), { target: { value: '21' } });
  await screen.findByRole('heading', { name: 'Ceses' });
  return vista;
};

test('muestra una tarjeta naranja con respaldo aunque el registro automatico no lo tenga', async () => {
  await abrir();
  expect(screen.getAllByRole('article', { name: /Cese:/ })).toHaveLength(1);
  const tarjeta = screen.getByRole('article', { name: /15\/12\/2026/ });
  expect(tarjeta).toHaveClass('consulta-cese');
  expect(within(tarjeta).getByText('Martes 15/12/2026')).toBeInTheDocument();
  expect(within(tarjeta).queryByText('Con documento')).toBeNull();
  expect(within(tarjeta).queryByText('Sin documento')).toBeNull();
  expect(within(tarjeta).queryByText('Sin documento asociado')).toBeNull();
  expect(within(tarjeta).queryByText('Falta documento')).toBeNull();
  expect(within(tarjeta).getByText('2 registros de la misma fecha')).toBeInTheDocument();
  expect(screen.getByLabelText('Ceses: 1 registros')).toHaveTextContent('1');
  const enlace = within(tarjeta).getByRole('link', { name: 'Ver documento de cese' });
  expect(enlace).toHaveAttribute('href', 'https://orca.example/api/filtro/documento/Ceses/54');
  fireEvent.click(enlace);
  expect(screen.getByRole('dialog', { name: 'Documento de cese' })).toHaveTextContent('https://orca.example/api/filtro/documento/Ceses/54');
});

test('una fecha sin respaldo sigue indicando falta documento aunque otra fecha si tenga', async () => {
  ceses[0].fecha_cese = '2026-11-01';
  await abrir();
  expect(screen.getAllByRole('article', { name: /Cese:/ })).toHaveLength(2);
  const pendiente = screen.getByRole('article', { name: /01\/11\/2026/ });
  expect(within(pendiente).getByText('Sin documento')).toBeInTheDocument();
  expect(pendiente.querySelector('.consulta-cese__documentos')).toBeNull();
  expect(pendiente.querySelector('p')).toBeNull();
  expect(within(pendiente).queryByRole('link')).toBeNull();
});

test('conserva accesibles los dos documentos de un mismo cese', async () => {
  ceses[0].documento = '/api/filtro/documento/Ceses/53';
  await abrir();
  const tarjeta = screen.getByRole('article', { name: /Cese:/ });
  expect(within(tarjeta).getAllByRole('link')).toHaveLength(2);
  fireEvent.click(within(tarjeta).getByRole('link', { name: 'Ver documento de cese #53' }));
  expect(screen.getByRole('dialog')).toHaveTextContent('/Ceses/53');
});

test('no inventa un cese si no existen registros', async () => {
  ceses = [];
  const { container } = await abrir();
  expect(screen.queryByRole('article', { name: /Cese:/ })).toBeNull();
  expect(container.querySelector('.timeline-section--ceses')).toHaveTextContent('Sin registros');
});
