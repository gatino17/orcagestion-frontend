import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import Configuraciones from './Configuraciones';
import { obtenerPlantillasDiagramas, obtenerClientes, obtenerCentros, obtenerInventarioBodegaTipos, guardarContenidoPlantillaDiagrama } from '../api';

jest.mock('../api', () => ({
  obtenerPlantillasDiagramas: jest.fn(), obtenerClientes: jest.fn(), obtenerCentros: jest.fn(), obtenerInventarioBodegaTipos: jest.fn(),
  guardarContenidoPlantillaDiagrama: jest.fn(), obtenerEquipos: jest.fn(),
}));
let plantilla;
beforeEach(() => {
  jest.clearAllMocks();
  plantilla = { id: 1, nombre: 'Red del centro', alcance: 'general', estado: 'activo', diagrama_logico_json: JSON.stringify({
    lienzo: { ancho: 1280, alto: 720 }, grupos: [], conexiones: [], nodos: [{ id: 'switch', nombre: 'Switch principal', tipo: 'switch', x: 25, y: 25 }],
  }) };
  obtenerPlantillasDiagramas.mockImplementation(async () => ({ plantillas: [plantilla] }));
  obtenerClientes.mockResolvedValue([]); obtenerCentros.mockResolvedValue({ centros: [] }); obtenerInventarioBodegaTipos.mockResolvedValue([]);
  guardarContenidoPlantillaDiagrama.mockImplementation(async (id, data) => {
    plantilla = { ...plantilla, diagrama_logico_json: JSON.stringify(data.diagrama_logico) };
    return { plantilla };
  });
});
const abrir = async () => {
  let vista;
  await act(async () => { vista = render(<Configuraciones />); });
  fireEvent.click(await screen.findByRole('button', { name: 'Ver detalle de la plantilla' }));
  fireEvent.click(screen.getByRole('button', { name: 'Diagrama logico' }));
  return vista;
};

test('guarda las dimensiones ampliadas y las reutiliza al reabrir el editor', async () => {
  const { container } = await abrir();
  fireEvent.click(screen.getByRole('button', { name: 'Editar diagrama' }));
  fireEvent.click(screen.getByRole('button', { name: 'Acercar lienzo logico' }));
  expect(container.querySelector('.config-logical-canvas')).toHaveStyle({ width: '1600px', height: '900px' });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Guardar', exact: true })); });
  expect(container.querySelector('.config-logical-canvas')).not.toHaveClass('editing');
  expect(guardarContenidoPlantillaDiagrama.mock.calls[0][1].diagrama_logico).toMatchObject({ lienzo: { ancho: 1600, alto: 900 }, nodos: [{ x: 25, y: 25 }] });
  expect(container.querySelector('.config-logical-canvas')).toHaveStyle({ width: '1600px', height: '900px' });
  expect(container.querySelector('.diagram-viewer-toolbar')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Editar diagrama' }));
  expect(container.querySelector('.config-logical-canvas')).toHaveStyle({ width: '1600px', height: '900px' });
});

test('recargar la pagina conserva las dimensiones guardadas en vez de volver al lienzo inicial', async () => {
  plantilla.diagrama_logico_json = JSON.stringify({ ...JSON.parse(plantilla.diagrama_logico_json), lienzo: { ancho: 2560, alto: 1440 } });
  const { container } = await abrir();
  expect(container.querySelector('.config-logical-canvas')).toHaveStyle({ width: '2560px', height: '1440px' });
  fireEvent.click(screen.getByRole('button', { name: 'Editar diagrama' }));
  expect(container.querySelector('.config-logical-canvas')).toHaveStyle({ width: '2560px', height: '1440px' });
});

test('sin dimensiones guardadas mantiene el lienzo compacto anterior sin separar nodos automaticamente', async () => {
  const contenido = JSON.parse(plantilla.diagrama_logico_json);
  delete contenido.lienzo;
  plantilla.diagrama_logico_json = JSON.stringify(contenido);
  const { container } = await abrir();
  expect(container.querySelector('.config-logical-canvas')).toHaveStyle({ width: '980px', height: '420px' });
  expect(container.querySelector('.config-logical-node')).toHaveStyle({ left: '25%', top: '25%' });
});

test('limita la ampliacion al tamano maximo admitido por el backend', async () => {
  plantilla.diagrama_logico_json = JSON.stringify({ ...JSON.parse(plantilla.diagrama_logico_json), lienzo: { ancho: 16000, alto: 9000 } });
  await abrir();
  fireEvent.click(screen.getByRole('button', { name: 'Editar diagrama' }));
  expect(screen.getByRole('button', { name: 'Acercar lienzo logico' })).toBeDisabled();
});

test('un error al guardar conserva el lienzo ampliado para reintentar', async () => {
  const alerta = jest.spyOn(window, 'alert').mockImplementation(() => {});
  guardarContenidoPlantillaDiagrama.mockRejectedValueOnce(new Error('Sin conexion'));
  try {
    const { container } = await abrir();
    fireEvent.click(screen.getByRole('button', { name: 'Editar diagrama' }));
    fireEvent.click(screen.getByRole('button', { name: 'Acercar lienzo logico' }));
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Guardar', exact: true })); });
    expect(alerta).toHaveBeenCalled();
    expect(container.querySelector('.config-logical-canvas')).toHaveStyle({ width: '1600px', height: '900px' });
    expect(screen.getByRole('button', { name: 'Guardar', exact: true })).toBeEnabled();
  } finally { alerta.mockRestore(); }
});

test('el zoom de lectura no cambia el lienzo al entrar a editar ni se guarda como distribucion', async () => {
  const { container } = await abrir();
  fireEvent.click(screen.getByRole('button', { name: 'Alejar diagrama' }));
  expect(container.querySelector('.zoom-diagrama-contenido')).toHaveStyle({ width: '960px', height: '540px' });
  expect(container.querySelector('.zoom-diagrama-contenido').style.transform).toBe('');
  expect(container.querySelector('.config-logical-canvas')).toHaveStyle({ width: '960px', height: '540px' });
  fireEvent.click(screen.getByRole('button', { name: 'Editar diagrama' }));
  expect(container.querySelector('.zoom-diagrama-controles')).toBeNull();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Guardar', exact: true })); });
  expect(guardarContenidoPlantillaDiagrama.mock.calls[0][1].diagrama_logico.lienzo).toEqual({ ancho: 1280, alto: 720 });
  expect(container.querySelector('.config-logical-canvas')).toHaveStyle({ width: '1280px', height: '720px' });
});
