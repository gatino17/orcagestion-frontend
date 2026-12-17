export const normalizarBooleano = valor => {
  if (typeof valor === 'boolean') return valor;
  if (typeof valor === 'number') return valor === 1;
  if (typeof valor !== 'string') return false;
  const texto = valor.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  return ['true', '1', 'si'].includes(texto);
};
