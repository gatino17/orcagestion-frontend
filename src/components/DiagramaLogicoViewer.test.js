import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import DiagramaLogicoViewer from './DiagramaLogicoViewer';

const nodos = [{ id: 'a', nombre: 'Switch principal', tipo: 'switch', x: 10, y: 20, color: '#16a34a' },
  { id: 'b', nombre: 'Camara bodega', tipo: 'camara', x: 30, y: 20, color: '#f97316', equipo_id: 7 }];
const contenido = { nodos, grupos: [], conexiones: [{ id: 'enlace', origen: 'a', destino: 'b' }], lienzo: { ancho: 1600, alto: 900 } };
const plantilla = { id: 1, diagrama_logico_json: JSON.stringify(contenido) };

test('abre al 100% conservando el lienzo guardado y el estilo anterior', () => {
  const { container } = render(<DiagramaLogicoViewer plantilla={plantilla} />);
  expect(container.querySelector('.diagram-viewer-canvas')).toHaveStyle({ width: '1600px', height: '900px' });
  expect(container.querySelector('.diagram-viewer-canvas').style.transform).toBe('');
  expect(container.querySelector('.diagram-viewer-toolbar')).toBeNull();
  expect(container.querySelector('.zoom-diagrama-contenido').style.transform).toBe('');
  expect(screen.getByText('Switch principal').closest('.diagram-viewer-node')).toHaveStyle({ left: '10%', top: '20%' });
  expect(screen.getByText('Switch principal').closest('.diagram-viewer-node').style.getPropertyValue('--diagram-color')).toBe('#16a34a');
  expect(container.querySelectorAll('.diagram-viewer-line')).toHaveLength(1);
});

test('alejar y acercar cambia el lienzo sin aplicar escala a los iconos y textos', () => {
  const { container } = render(<DiagramaLogicoViewer plantilla={plantilla} />);
  const contenidoZoom = container.querySelector('.zoom-diagrama-contenido');
  fireEvent.click(screen.getByRole('button', { name: 'Alejar diagrama' }));
  expect(contenidoZoom).toHaveStyle({ width: '1200px', height: '675px' });
  expect(contenidoZoom.style.transform).toBe('');
  expect(container.querySelector('.diagram-viewer-canvas')).toHaveStyle({ width: '1200px', height: '675px' });
  expect(screen.getByText('Switch principal').closest('.diagram-viewer-node').style.transform).toBe('');
  expect(container.querySelector('.zoom-diagrama-espacio')).toHaveStyle({ width: '1200px', height: '675px' });
  fireEvent.click(screen.getByRole('button', { name: 'Acercar diagrama' }));
  expect(contenidoZoom).toHaveStyle({ width: '1600px', height: '900px' });
  fireEvent.click(screen.getByRole('button', { name: 'Acercar diagrama' }));
  expect(contenidoZoom).toHaveStyle({ width: '2000px', height: '1125px' });
  fireEvent.click(screen.getByRole('button', { name: 'Restablecer zoom al 100%' }));
  expect(contenidoZoom).toHaveStyle({ width: '1600px', height: '900px' });
  expect(JSON.parse(plantilla.diagrama_logico_json)).toEqual(contenido);
  expect(screen.getByText('Switch principal').closest('.diagram-viewer-node')).toHaveStyle({ left: '10%', top: '20%' });
});

test('limita el zoom manual entre 25% y 200% y lo reinicia al cambiar de diagrama', () => {
  const { container, rerender } = render(<DiagramaLogicoViewer plantilla={plantilla} />);
  for (let i = 0; i < 8; i++) fireEvent.click(screen.getByRole('button', { name: 'Alejar diagrama' }));
  expect(screen.getByRole('button', { name: 'Alejar diagrama' })).toBeDisabled();
  expect(container.querySelector('.diagram-viewer-canvas')).toHaveStyle({ width: '400px', height: '225px' });
  expect(parseFloat(container.querySelector('.diagram-viewer-canvas').style.minWidth)).toBe(0);
  expect(parseFloat(container.querySelector('.diagram-viewer-canvas').style.minHeight)).toBe(0);
  for (let i = 0; i < 12; i++) fireEvent.click(screen.getByRole('button', { name: 'Acercar diagrama' }));
  expect(screen.getByRole('button', { name: 'Acercar diagrama' })).toBeDisabled();
  expect(container.querySelector('.diagram-viewer-canvas')).toHaveStyle({ width: '3200px', height: '1800px' });
  rerender(<DiagramaLogicoViewer plantilla={{ diagrama_logico_json: JSON.stringify({ ...contenido, nodos: nodos.slice(0, 1) }) }} />);
  expect(container.querySelector('.diagram-viewer-canvas')).toHaveStyle({ width: '1600px', height: '900px' });
});

test('las plantillas anteriores parten del lienzo original y tambien permiten alejar', () => {
  const { container } = render(<DiagramaLogicoViewer plantilla={{ diagrama_logico_json: JSON.stringify({ nodos }) }} />);
  expect(container.querySelector('.diagram-viewer-canvas')).toHaveStyle({ width: '980px', height: '420px' });
  fireEvent.click(screen.getByRole('button', { name: 'Alejar diagrama' }));
  expect(container.querySelector('.diagram-viewer-canvas')).toHaveStyle({ width: '735px', height: '315px' });
});

test('cambiar el tamano de pantalla no comprime el lienzo guardado', () => {
  const { container } = render(<DiagramaLogicoViewer plantilla={plantilla} />);
  fireEvent(window, new Event('resize'));
  expect(container.querySelector('.diagram-viewer-canvas')).toHaveStyle({ width: '1600px', height: '900px' });
  expect(container.querySelector('.diagram-viewer-canvas').style.transform).toBe('');
});

test('conserva el resaltado de falla y las conexiones asociadas', () => {
  const { container } = render(<DiagramaLogicoViewer plantilla={plantilla} fallaActiva={{ equipo_id: 7 }} />);
  expect(screen.getByText('Camara bodega').closest('.diagram-viewer-node')).toHaveClass('is-fault');
  expect(container.querySelector('.is-fault-connection')).not.toBeNull();
});
