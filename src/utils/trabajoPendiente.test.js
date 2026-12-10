import fs from 'fs';
import path from 'path';
import { renderTrabajoPendientePDF } from './trabajoPendiente';
import { renderBocaConexionPDF } from './bocaConexion';

test.each([{}, { trabajo_pendiente: null }, { trabajo_pendiente: '' }, { trabajo_pendiente: '   ' }])(
  'no imprime pendientes vacios o de permisos anteriores: %j', (permiso) => {
    expect(renderTrabajoPendientePDF(permiso)).toBe('');
  }
);

test('imprime el detalle en naranjo conservando saltos de linea y escapando HTML', () => {
  const html = renderTrabajoPendientePDF({ trabajo_pendiente: '  Cable pendiente\n<img src="x"> & \'switch\'  ' });
  expect(html).toContain('Trabajo pendiente');
  expect(html).toContain('Con pendientes');
  expect(html).toContain('#fff7ed');
  expect(html).toContain('white-space:pre-wrap');
  expect(html).toContain('Cable pendiente\n&lt;img src=&quot;x&quot;&gt; &amp; &#39;switch&#39;');
  expect(html).not.toContain('<img');
});

test('la vista y la impresion incluyen el pendiente despues de la descripcion', () => {
  const source = fs.readFileSync(path.join(__dirname, '../vistas/InformesCentros.js'), 'utf8');
  const descripcion = source.indexOf('<div class="sec-title">Descripcion del trabajo</div>');
  expect(source.indexOf('${renderTrabajoPendientePDF(permiso)}')).toBeGreaterThan(descripcion);
  expect(source).toContain('permiso.trabajo_pendiente?.trim()');
  expect(source).toContain('{permiso.trabajo_pendiente}');
});

test('la impresion de mantencion reutiliza boca y pendiente sin descartar campos', () => {
  const mantencion = { id_mantencion_terreno: 12, boca_conexion_numero: '01', boca_conexion_nombre: 'Router', trabajo_pendiente: 'Cambiar cable' };
  expect(renderBocaConexionPDF(mantencion)).toContain('<b>Numero de boca</b>01');
  expect(renderTrabajoPendientePDF(mantencion)).toContain('Cambiar cable');
  const source = fs.readFileSync(path.join(__dirname, '../vistas/InformesCentros.js'), 'utf8');
  const inicio = source.indexOf('const verMantencionPdf =');
  expect(inicio).toBeGreaterThan(0);
  expect(source.slice(inicio, inicio + 1500)).toContain('{ ...mantencion, cambios_equipo: cambios }');
});
