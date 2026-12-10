import { fireEvent, render, screen, within } from '@testing-library/react';
import ArmadosPendientesRevision from './ArmadosPendientesRevision';

const armado = (id, cambios = {}) => ({ id_armado: id, estado: 'pendiente', centro: { nombre: `Centro ${id}`, cliente: 'Aquachile' },
  fecha_asignacion: '2025-01-10', fecha_inicio: null, tecnicos: [{ id: 2, nombre: 'Jonathan Mora' }, { id: 3, nombre: 'Franco Dinamarca' }], ...cambios });
const abrir = (props = {}) => {
  const view = render(<ArmadosPendientesRevision armados={[armado(27)]} loading={false} error="" actualizar={jest.fn()} {...props} />);
  fireEvent.click(screen.getByText('Armados pendientes'));
  return view;
};

test('inicia cerrado y muestra centro cliente fecha y todos los tecnicos al abrir', () => {
  render(<ArmadosPendientesRevision armados={[armado(27)]} loading={false} error="" actualizar={jest.fn()} />);
  expect(screen.getByRole('article', { name: 'Armado #27' })).not.toBeVisible();
  fireEvent.click(screen.getByText('Armados pendientes'));
  expect(screen.getByRole('article', { name: 'Armado #27' })).toBeVisible();
  expect(screen.getByText('Centro 27')).toBeVisible();
  expect(screen.getByText('Aquachile')).toBeVisible();
  expect(screen.getByText('Asignado: 10/01/2025')).toBeVisible();
  expect(screen.getByText('Jonathan Mora / Franco Dinamarca')).toBeVisible();
  expect(screen.queryByRole('button', { name: /asignar|entregar|reservar/i })).toBeNull();
});

test.each([['pendiente', 'Pendiente'], ['en_proceso', 'En proceso'], ['prefinalizado', 'Prefinalizado']])('identifica el estado %s', (estado, label) => {
  abrir({ armados: [armado(27, { estado })] });
  expect(screen.getByText(label, { exact: true })).toBeVisible();
});

test.each(['Jonathan', 'FRANCO', 'Aquachile', 'Centro 27', '27'])('busca por tecnico cliente centro o id: %s', (busqueda) => {
  abrir(); fireEvent.change(screen.getByLabelText('Buscar armado'), { target: { value: busqueda } });
  expect(screen.getByRole('article', { name: 'Armado #27' })).toBeVisible();
});

test('no inventa fechas ni tecnicos y comunica busqueda sin resultados', () => {
  abrir({ armados: [armado(27, { fecha_asignacion: null, tecnicos: [] })] });
  expect(screen.getByText('Asignado: Sin fecha')).toBeVisible();
  expect(screen.getByText('Pendiente de asignar tecnicos')).toBeVisible();
  fireEvent.change(screen.getByLabelText('Buscar armado'), { target: { value: 'inexistente' } });
  expect(screen.getByRole('status')).toHaveTextContent('No hay armados con esta busqueda.');
});

test('paginacion de tres por defecto y navegacion independiente', () => {
  abrir({ armados: Array.from({ length: 7 }, (_, i) => armado(i + 1)) });
  expect(screen.getAllByRole('article')).toHaveLength(3);
  expect(screen.getByText('Mostrando 1-3 de 7 armados')).toBeVisible();
  const nav = within(screen.getByRole('navigation', { name: 'Paginacion de armados' }));
  expect(nav.getByText('Anterior')).toBeDisabled();
  fireEvent.click(nav.getByText('Siguiente'));
  expect(screen.getByText('Mostrando 4-6 de 7 armados')).toBeVisible();
  fireEvent.click(nav.getByText('Siguiente'));
  expect(screen.getAllByRole('article')).toHaveLength(1);
  expect(nav.getByText('Siguiente')).toBeDisabled();
});

test.each([3, 5, 10, 20])('permite mostrar %i armados y reinicia pagina al buscar', (cantidad) => {
  abrir({ armados: Array.from({ length: 21 }, (_, i) => armado(i + 1)) });
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  fireEvent.change(screen.getByLabelText('Armados por pagina'), { target: { value: String(cantidad) } });
  expect(screen.getAllByRole('article')).toHaveLength(cantidad);
  expect(screen.getByText(`Mostrando 1-${cantidad} de 21 armados`)).toBeVisible();
  fireEvent.change(screen.getByLabelText('Buscar armado'), { target: { value: 'Centro 21' } });
  expect(screen.getAllByRole('article')).toHaveLength(1);
});

test('ajusta la pagina si se finalizan armados mientras esta abierto', () => {
  const props = { armados: Array.from({ length: 7 }, (_, i) => armado(i + 1)), loading: false, error: '', actualizar: jest.fn() };
  const view = abrir(props);
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  view.rerender(<ArmadosPendientesRevision {...props} armados={[armado(1)]} />);
  expect(screen.getByText('Mostrando 1-1 de 1 armados')).toBeVisible();
});

test('error de consulta permite reintentar sin acciones de inventario', () => {
  const actualizar = jest.fn(); abrir({ error: 'No se pudo consultar', actualizar, armados: [] });
  expect(screen.getByRole('alert')).toHaveTextContent('No se pudo consultar');
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar armados' }));
  expect(actualizar).toHaveBeenCalledTimes(1);
});
