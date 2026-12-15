const MAXIMO = 16000;

export const normalizarLienzoLogico = (valor) => {
  if (!valor || typeof valor !== 'object') return null;
  const ancho = Number(valor.ancho), alto = Number(valor.alto);
  return Number.isFinite(ancho) && Number.isFinite(alto) && ancho >= 320 && alto >= 240 && ancho <= MAXIMO && alto <= MAXIMO
    ? { ancho: Math.round(ancho), alto: Math.round(alto) } : null;
};
