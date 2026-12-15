import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import ImagenesGeorreferencialesCentro from './ImagenesGeorreferencialesCentro';
import { obtenerImagenesGeorreferenciales, guardarImagenesGeorreferenciales, obtenerImagenGeorreferencial } from '../api';

jest.mock('../api', () => ({
  obtenerImagenesGeorreferenciales: jest.fn(), guardarImagenesGeorreferenciales: jest.fn(), obtenerImagenGeorreferencial: jest.fn(),
}));

const registro = (posicion = 1) => ({ id_imagen: posicion, centro_id: 21, posicion, nombre: 'referencia.jpg', updated_at: '2026-12-14T10:00:00Z' });
const adjuntar = (posicion = 1, archivo = new File(['imagen'], 'referencia.png', { type: 'image/png' })) => {
  fireEvent.change(screen.getByLabelText(`Adjuntar imagen georreferencial ${posicion}`), { target: { files: [archivo] } });
};

beforeEach(() => {
  jest.clearAllMocks();
  URL.createObjectURL = jest.fn(() => 'blob:imagen');
  URL.revokeObjectURL = jest.fn();
  obtenerImagenesGeorreferenciales.mockResolvedValue([]);
  obtenerImagenGeorreferencial.mockResolvedValue(new Blob(['imagen'], { type: 'image/jpeg' }));
  guardarImagenesGeorreferenciales.mockResolvedValue([registro()]);
});

test('sin imagenes no agrega un cuadro vacio en Consulta Centro', () => {
  const { container } = render(<ImagenesGeorreferencialesCentro centroId={21} />);
  expect(container).toBeEmptyDOMElement();
  expect(obtenerImagenesGeorreferenciales).not.toHaveBeenCalled();
});

test.each([1, 2])('una sola imagen en posicion %i no deja una tarjeta vacia y se adapta al agregar otra', async (posicion) => {
  const { container, rerender } = render(<ImagenesGeorreferencialesCentro centroId={21} imagenes={[registro(posicion)]} />);
  await screen.findByRole('img', { name: `Imagen georreferencial ${posicion}` });
  expect(container.querySelector('.geo-imagen__tarjeta:only-child')).not.toBeNull();
  expect(container.querySelector('.geo-imagen--doble')).toBeNull();
  expect(container.querySelector('.geo-imagen__vacia')).toBeNull();
  rerender(<ImagenesGeorreferencialesCentro centroId={21} imagenes={[registro(), registro(2)]} />);
  await screen.findByRole('img', { name: 'Imagen georreferencial 1' });
  await screen.findByRole('img', { name: 'Imagen georreferencial 2' });
  expect(container.querySelectorAll('.geo-imagen__tarjeta')).toHaveLength(2);
  expect(container.querySelector('.geo-imagen__tarjeta:only-child')).toBeNull();
  expect(container.querySelector('.geo-imagen--doble')).not.toBeNull();
  rerender(<ImagenesGeorreferencialesCentro centroId={21} imagenes={[registro(posicion)]} />);
  expect(container.querySelector('.geo-imagen--doble')).toBeNull();
});

test('Consulta Centro muestra Geo-referencia sin botones ni apertura ampliada', async () => {
  const { unmount } = render(<ImagenesGeorreferencialesCentro centroId={21} imagenes={[registro(), registro(2)]} />);
  fireEvent.click(await screen.findByRole('img', { name: 'Imagen georreferencial 1' }));
  await screen.findByRole('img', { name: 'Imagen georreferencial 2' });
  expect(screen.getByRole('heading', { name: 'Geo-referencia' })).toBeInTheDocument();
  expect(screen.queryByRole('button')).not.toBeInTheDocument();
  expect(screen.queryByText('Ampliar')).not.toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(obtenerImagenGeorreferencial).toHaveBeenCalledTimes(2);
  unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
});

test('el formulario de carga conserva la ampliacion en ventana y libera sus recursos', async () => {
  obtenerImagenesGeorreferenciales.mockResolvedValue([registro()]);
  const { unmount } = render(<ImagenesGeorreferencialesCentro centroId={21} editar />);
  fireEvent.click(await screen.findByRole('button', { name: 'Ampliar imagen georreferencial 1' }));
  expect(screen.getByLabelText('Geo-referencia')).not.toHaveClass('geo-imagen--doble');
  expect(await screen.findByRole('dialog')).toBeInTheDocument();
  expect(obtenerImagenGeorreferencial).toHaveBeenCalledWith(21, 1);
  expect(screen.queryByRole('link', { name: /otra pesta/i })).not.toBeInTheDocument();
  unmount();
  expect(URL.revokeObjectURL).toHaveBeenCalled();
});

test('permite guardar dos imagenes sin acta y bloquea mientras guarda', async () => {
  let terminar;
  guardarImagenesGeorreferenciales.mockImplementation(() => new Promise((resolve) => { terminar = resolve; }));
  const onBusyChange = jest.fn(), onSaved = jest.fn();
  render(<ImagenesGeorreferencialesCentro centroId={21} editar onBusyChange={onBusyChange} onSaved={onSaved} />);
  await waitFor(() => expect(screen.getByLabelText('Adjuntar imagen georreferencial 1')).toBeEnabled());
  adjuntar(); adjuntar(2);
  fireEvent.click(screen.getByRole('button', { name: 'Guardar imagenes' }));
  expect(onBusyChange).toHaveBeenCalledWith(true);
  expect(screen.getByLabelText('Adjuntar imagen georreferencial 1')).toBeDisabled();
  const [id, data] = guardarImagenesGeorreferenciales.mock.calls[0];
  expect(id).toBe(21);
  expect(data.get('imagen_1').name).toBe('referencia.png');
  expect(data.get('imagen_2').name).toBe('referencia.png');
  await act(async () => terminar([registro(), registro(2)]));
  expect(await screen.findByText(/Imagenes guardadas/)).toBeInTheDocument();
  expect(onSaved).toHaveBeenCalledTimes(1);
  expect(onBusyChange).toHaveBeenLastCalledWith(false);
});

test('rechaza PDF y conserva la seleccion si falla el guardado', async () => {
  guardarImagenesGeorreferenciales.mockRejectedValue(new Error('Sin conexion'));
  render(<ImagenesGeorreferencialesCentro centroId={21} editar />);
  await waitFor(() => expect(screen.getByLabelText('Adjuntar imagen georreferencial 1')).toBeEnabled());
  adjuntar(1, new File(['pdf'], 'plano.pdf', { type: 'application/pdf' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('JPG, PNG o WebP');
  adjuntar();
  fireEvent.click(screen.getByRole('button', { name: 'Guardar imagenes' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Se mantienen tus cambios');
  expect(screen.getByText('Imagen 1 - Nueva')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Guardar imagenes' })).toBeEnabled();
});

test('quita una imagen, puede deshacer y envia solo la eliminacion seleccionada', async () => {
  obtenerImagenesGeorreferenciales.mockResolvedValue([registro(), registro(2)]);
  render(<ImagenesGeorreferencialesCentro centroId={21} editar />);
  await screen.findByRole('button', { name: 'Quitar imagen 1' });
  fireEvent.click(screen.getByRole('button', { name: 'Quitar imagen 1' }));
  fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
  expect(screen.getByRole('button', { name: 'Guardar imagenes' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Quitar imagen 2' }));
  fireEvent.click(screen.getByRole('button', { name: 'Guardar imagenes' }));
  await screen.findByText(/Imagenes guardadas/);
  const data = guardarImagenesGeorreferenciales.mock.calls[0][1];
  expect([...data.keys()]).toEqual(['eliminar_2']);
});

test('si falla consultar las imagenes bloquea cambios hasta reintentar', async () => {
  obtenerImagenesGeorreferenciales.mockRejectedValueOnce(new Error('Sin conexion'));
  render(<ImagenesGeorreferencialesCentro centroId={21} editar />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Reintenta antes de guardar');
  expect(screen.getByLabelText('Adjuntar imagen georreferencial 1')).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar', exact: true }));
  await waitFor(() => expect(screen.getByLabelText('Adjuntar imagen georreferencial 1')).toBeEnabled());
});
