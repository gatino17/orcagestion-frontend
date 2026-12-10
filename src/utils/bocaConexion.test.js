import { renderBocaConexionPDF } from './bocaConexion';

test('muestra numero y nombre de la boca en la impresion del permiso', () => {
  const html = renderBocaConexionPDF({ boca_conexion_numero: '01', boca_conexion_nombre: 'Switch rack principal' });
  expect(html).toContain('Boca de conexion');
  expect(html).toContain('<b>Numero de boca</b>01');
  expect(html).toContain('<b>Nombre del router o switch</b>Switch rack principal');
});

test.each([{}, { boca_conexion_numero: null, boca_conexion_nombre: null }, { boca_conexion_numero: ' ', boca_conexion_nombre: '' }])(
  'no agrega una seccion vacia en permisos antiguos: %j', (permiso) => expect(renderBocaConexionPDF(permiso)).toBe('')
);

test('escapa el texto para no insertar HTML en la impresion', () => {
  const html = renderBocaConexionPDF({ boca_conexion_numero: '24', boca_conexion_nombre: '<img src=x onerror="alert(1)"> & \'router\'' });
  expect(html).not.toContain('<img');
  expect(html).toContain('&lt;img');
  expect(html).toContain('&quot;');
  expect(html).toContain('&amp;');
  expect(html).toContain('&#39;router&#39;');
});

test('conserva el numero cero y admite registros historicos incompletos', () => {
  expect(renderBocaConexionPDF({ boca_conexion_numero: 0, boca_conexion_nombre: 'Router' })).toContain('<b>Numero de boca</b>0');
  expect(renderBocaConexionPDF({ boca_conexion_numero: '12' })).toContain('<b>Nombre del router o switch</b>-');
});
