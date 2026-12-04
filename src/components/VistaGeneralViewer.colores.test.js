import React from 'react';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'fs';
import path from 'path';
import VistaGeneralViewer from './VistaGeneralViewer';

jest.mock('../api', () => ({ API_BASE_URL: '/api' }));

const plantilla = (color) => ({
  nombre: 'Ponton', imagen_general: '/api/uploads/ponton.png',
  vista_general_json: JSON.stringify({ marcadores: [{
    id: 'camara', equipo_id: 12, nombre: 'Camara bodega', tipo: 'camara', x: 25, y: 50, color
  }] })
});

test.each(['#16a34a', '#f97316', '#3b82f6'])('mantiene el color %s del marcador guardado', (color) => {
  render(<VistaGeneralViewer plantilla={plantilla(color)} />);
  const marcador = screen.getByTitle('Camara bodega');
  expect(marcador.style.getPropertyValue('--marker-color')).toBe(color);
  expect(marcador.style.getPropertyValue('--marker-halo')).toContain('0.24');
});

test('actualizar el color de la plantilla actualiza el visor sin modificar la posicion', () => {
  const { rerender } = render(<VistaGeneralViewer plantilla={plantilla('#16a34a')} />);
  const marcador = screen.getByTitle('Camara bodega');
  rerender(<VistaGeneralViewer plantilla={plantilla('#f97316')} />);
  expect(marcador.style.getPropertyValue('--marker-color')).toBe('#f97316');
  expect(marcador.style.getPropertyValue('--marker-halo')).toBe('rgba(249, 115, 22, 0.24)');
  expect(marcador).toHaveStyle({ left: '25%', top: '50%' });
});

test('sin color usa el mismo valor por defecto que Configuraciones', () => {
  render(<VistaGeneralViewer plantilla={plantilla(undefined)} />);
  expect(screen.getByTitle('Camara bodega').style.getPropertyValue('--marker-color')).toBe('#ef4444');
});

test('la falla conserva su resaltado especial aunque el equipo tenga otro color', () => {
  render(<VistaGeneralViewer plantilla={plantilla('#16a34a')} fallaActiva={{ equipo_id: 12 }} />);
  expect(screen.getByTitle('Camara bodega')).toHaveClass('is-fault');
});

test('el CSS aplica el color guardado en ambas escalas y el rojo de falla tiene prioridad', () => {
  // JSDOM no resuelve variables CSS; comprobamos las reglas que las consumen.
  const estilos = document.createElement('style');
  estilos.textContent = readFileSync(path.join(__dirname, 'VistaGeneralViewer.css'), 'utf8');
  document.head.appendChild(estilos);
  try {
    const reglas = Array.from(estilos.sheet.cssRules);
    const estilo = (selector) => reglas.find((regla) => regla.selectorText === selector).style;
    expect(estilo('.general-viewer-marker').getPropertyValue('background')).toBe('var(--marker-color, #ef4444)');
    expect(estilo('.general-viewer-canvas.is-overview .general-viewer-marker:not(.is-fault)').getPropertyValue('background'))
      .toBe('var(--marker-color, #ef4444)');
    expect(estilo('.general-viewer-marker.is-fault').getPropertyValue('background')).toBe('#dc263c');
  } finally { estilos.remove(); }
});
