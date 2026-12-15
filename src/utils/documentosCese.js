export const validarDocumentoCese = (archivo) => {
  if (!archivo || !/\.(pdf|jpe?g|png)$/i.test(archivo.name)) return 'Adjunta un PDF, JPG o PNG.';
  if (!archivo.size || archivo.size > 10 * 1024 * 1024) return 'El documento debe tener contenido y pesar hasta 10 MB.';
  return '';
};
