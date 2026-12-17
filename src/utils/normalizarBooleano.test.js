import { normalizarBooleano } from './normalizarBooleano';

test.each([true, 1, 'true', 'TRUE', '1', 'Si', 'S\u00ed', ' S\u00cd '])('reconoce el valor afirmativo %j', valor => {
  expect(normalizarBooleano(valor)).toBe(true);
});

test.each([false, 0, 'false', 'FALSE', '0', 'No', ' NO ', '', null, undefined, 'desconocido', 2, {}, [1]])(
  'no interpreta el valor %j como afirmativo', valor => {
    expect(normalizarBooleano(valor)).toBe(false);
  }
);
