import { normalizarLienzoLogico } from './diagramaLogico';

test('respeta las dimensiones guardadas sin calcular una distribucion diferente', () => {
  expect(normalizarLienzoLogico({ ancho: 2200, alto: 1200 })).toEqual({ ancho: 2200, alto: 1200 });
});

test.each([null, {}, { ancho: 0, alto: 500 }, { ancho: 2000, alto: NaN }, { ancho: 20000, alto: 500 }])('rechaza dimensiones invalidas: %j', valor => {
  expect(normalizarLienzoLogico(valor)).toBeNull();
});
