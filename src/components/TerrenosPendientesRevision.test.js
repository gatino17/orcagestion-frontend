import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import TerrenosPendientesRevision from './TerrenosPendientesRevision';

const caso = (id, cambios = {}) => ({ id_soporte: id, case_code: `ORC-${id}`, estado: 'pendiente', prioridad: 'alta',
  fecha_soporte: '2025-01-10', centro: { nombre: `Centro ${id}`, cliente: 'Cliente de prueba' },
  problema: 'Camara sin energia', sugerencia: 'Revisar alimentacion y llevar fuente', actividades: [], ...cambios });
const abrir = (props = {}) => {
  const view = render(<TerrenosPendientesRevision casos={[caso(1), caso(2, { estado: 'en_proceso' })]} loading={false} error="" actualizar={jest.fn()} {...props} />);
  fireEvent.click(screen.getByText('Mantenciones en terreno pendientes'));
  return view;
};

test('empieza plegada con contador y explica que no asigna equipos', () => {
  render(<TerrenosPendientesRevision casos={[caso(1)]} loading={false} error="" actualizar={jest.fn()} />);
  expect(screen.getByRole('article')).not.toBeVisible();
  expect(screen.getByLabelText('Total de mantenciones en terreno pendientes')).toHaveTextContent('1');
  fireEvent.click(screen.getByText('Mantenciones en terreno pendientes'));
  expect(screen.getByText(/Solo consulta: no reserva ni asigna equipos/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /asignar|reservar|entregar/i })).not.toBeInTheDocument();
});

test('muestra caso, cliente, problema, sugerencia, prioridad y fecha sin cambiar la zona horaria', () => {
  abrir(); const tarjeta = within(screen.getByRole('article', { name: 'Mantencion soporte #1' }));
  for (const texto of ['Centro 1', 'Cliente de prueba', 'Camara sin energia', 'Revisar alimentacion y llevar fuente', 'Prioridad alta', 'Reportado: 10/01/2025', 'Sin actividad vigente']) {
    expect(tarjeta.getByText(texto)).toBeInTheDocument();
  }
  expect(tarjeta.getByText('Pendiente')).toHaveClass('es-pendiente');
  expect(within(screen.getByRole('article', { name: 'Mantencion soporte #2' })).getByText('En seguimiento')).toHaveClass('es-seguimiento');
});

test('presenta los casos como una lista y conserva un registro por soporte', () => {
  abrir();
  const lista = screen.getByRole('list', { name: 'Lista de mantenciones en terreno pendientes' });
  expect(within(lista).getAllByRole('listitem')).toHaveLength(2);
  expect(within(lista).getAllByRole('article')).toHaveLength(2);
});

test.each([
  ['cliente', 'Cliente'], ['orca', 'Orca'], ['terceros', 'Terceros'], ['por_determinar', 'Por determinar'],
  [null, 'Por determinar'], ['valor_desconocido', 'Por determinar'], [' ORCA ', 'Orca'],
])('muestra la responsabilidad %s sin confundirla con el cliente del centro', (valor, etiqueta) => {
  abrir({ casos: [caso(1, { responsabilidad_falla: valor })] });
  expect(screen.getByLabelText(`Responsabilidad de la falla: ${etiqueta}`)).toHaveTextContent(`Responsabilidad: ${etiqueta}`);
});

test('tambien permite encontrar los soportes por responsabilidad de la falla', () => {
  abrir({ casos: [caso(1, { responsabilidad_falla: 'orca' }), caso(2, { responsabilidad_falla: 'terceros' })] });
  fireEvent.change(screen.getByLabelText('Buscar mantencion'), { target: { value: 'terceros' } });
  expect(screen.queryByRole('article', { name: 'Mantencion soporte #1' })).not.toBeInTheDocument();
  expect(screen.getByRole('article', { name: 'Mantencion soporte #2' })).toBeInTheDocument();
});

test.each(['ORC-1', 'Centro 1', 'alimentacion', 'cliente prueba'])('busca por varias palabras y por caso o centro: %s', (texto) => {
  abrir(); fireEvent.change(screen.getByLabelText('Buscar mantencion'), { target: { value: texto } });
  expect(screen.getByRole('article', { name: 'Mantencion soporte #1' })).toBeInTheDocument();
});

test('muestra todos los tecnicos de las actividades vinculadas y permite buscarlos', () => {
  abrir({ casos: [caso(1, { actividades: [{ id_actividad: 7, fecha_inicio: '2026-12-15', tecnicos: [{ id: 1, nombre: 'Jonathan Mora' }, { id: 2, nombre: 'Franco Dinamarca' }] }] }), caso(2)] });
  fireEvent.change(screen.getByLabelText('Buscar mantencion'), { target: { value: 'franco dinamarca' } });
  expect(screen.getByText('Jonathan Mora / Franco Dinamarca')).toBeInTheDocument();
  expect(screen.getByText('Actividad #7 / 15/12/2026')).toBeInTheDocument();
  expect(screen.queryByRole('article', { name: 'Mantencion soporte #2' })).not.toBeInTheDocument();
});

test('comienza con tres casos, prioriza urgentes y vuelve a la primera pagina al buscar', () => {
  abrir({ casos: Array.from({ length: 7 }, (_, i) => caso(i + 1, { prioridad: i === 0 ? 'alta' : 'media' })) });
  expect(screen.getByLabelText('Mantenciones por pagina')).toHaveValue('3');
  expect(screen.getAllByRole('article')).toHaveLength(3);
  expect(screen.getByText('Mostrando 1-3 de 7 casos')).toBeInTheDocument();
  expect(screen.getAllByRole('article')[0]).toHaveAccessibleName('Mantencion soporte #1');
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  expect(screen.getAllByRole('article')).toHaveLength(3);
  expect(screen.getByText('Mostrando 4-6 de 7 casos')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  expect(screen.getAllByRole('article')).toHaveLength(1);
  expect(screen.getByText('Mostrando 7-7 de 7 casos')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Siguiente' })).toBeDisabled();
  fireEvent.change(screen.getByLabelText('Buscar mantencion'), { target: { value: 'ORC-1' } });
  expect(screen.getByRole('article', { name: 'Mantencion soporte #1' })).toBeInTheDocument();
});

test.each([3, 5, 10, 20])('permite mostrar %s casos por pagina sin cambiar el total de pendientes', (cantidad) => {
  abrir({ casos: Array.from({ length: 13 }, (_, i) => caso(i + 1)) });
  fireEvent.change(screen.getByLabelText('Mantenciones por pagina'), { target: { value: String(cantidad) } });
  expect(screen.getAllByRole('article')).toHaveLength(Math.min(cantidad, 13));
  expect(screen.getByLabelText('Total de mantenciones en terreno pendientes')).toHaveTextContent('13');
  expect(screen.getByText(`Mostrando 1-${Math.min(cantidad, 13)} de 13 casos`)).toBeInTheDocument();
});

test('cambiar la cantidad vuelve al inicio y la busqueda conserva esa preferencia', () => {
  abrir({ casos: Array.from({ length: 13 }, (_, i) => caso(i + 1, { responsabilidad_falla: 'orca' })) });
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  fireEvent.change(screen.getByLabelText('Mantenciones por pagina'), { target: { value: '5' } });
  expect(screen.getByText('Pagina 1 de 3')).toBeInTheDocument();
  expect(screen.getAllByRole('article')).toHaveLength(5);
  fireEvent.change(screen.getByLabelText('Buscar mantencion'), { target: { value: 'orca' } });
  expect(screen.getByLabelText('Mantenciones por pagina')).toHaveValue('5');
  expect(screen.getAllByRole('article')).toHaveLength(5);
});

test('si disminuyen los pendientes ajusta la pagina para no quedar en una vacia', () => {
  const casos = Array.from({ length: 7 }, (_, i) => caso(i + 1));
  const view = abrir({ casos });
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }));
  view.rerender(<TerrenosPendientesRevision casos={casos.slice(0, 2)} loading={false} error="" actualizar={jest.fn()} />);
  expect(screen.getAllByRole('article')).toHaveLength(2);
  expect(screen.getByText('Mostrando 1-2 de 2 casos')).toBeInTheDocument();
  view.rerender(<TerrenosPendientesRevision casos={casos} loading={false} error="" actualizar={jest.fn()} />);
  expect(screen.getByText('Pagina 1 de 3')).toBeInTheDocument();
});

test('descripcion larga queda disponible completa y sin sugerencia no inventa una', () => {
  const texto = 'Problema extenso '.repeat(30);
  abrir({ casos: [caso(1, { problema: texto, sugerencia: null })] });
  const tarjeta = screen.getByRole('article');
  expect(within(tarjeta).getByText('Sin sugerencia registrada.')).toBeInTheDocument();
  fireEvent.click(within(tarjeta).getByText('Ver completo'));
  expect(within(tarjeta).getByText(texto.trim())).toBeVisible();
});

test('muestra carga, vacio, busqueda sin resultados y error recuperable sin confundirlos', () => {
  const actualizar = jest.fn(); const vista = abrir({ casos: [], loading: true, actualizar });
  expect(screen.getByRole('status')).toHaveTextContent('Consultando mantenciones');
  vista.rerender(<TerrenosPendientesRevision casos={[]} loading={false} error="" actualizar={actualizar} />);
  expect(screen.getByRole('status')).toHaveTextContent('No hay mantenciones en terreno pendientes.');
  fireEvent.change(screen.getByLabelText('Buscar mantencion'), { target: { value: 'No existe' } });
  expect(screen.getByRole('status')).toHaveTextContent('No hay mantenciones con esta busqueda.');
  vista.rerender(<TerrenosPendientesRevision casos={[]} loading={false} error="Sin conexion" actualizar={actualizar} />);
  expect(screen.getByRole('alert')).toHaveTextContent('Sin conexion');
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar mantenciones' }));
  expect(actualizar).toHaveBeenCalledTimes(1);
});
