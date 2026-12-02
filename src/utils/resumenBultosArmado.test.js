import { resumirBultosArmado } from './resumenBultosArmado';

const equipo = { id_movimiento: 1, tipo: 'equipo', item_id: 5, nombre_item: 'PC', numero_serie: 'SERIE-PC', caja: 'Caja 1', fecha: '2026-12-01T10:00:00' };
const material = { id_movimiento: 2, tipo: 'material', item_id: 5, nombre_item: 'Cable UTP', cantidad: 30, caja: 'Caja 2', fecha: '2026-12-01T11:00:00' };

test('comparte estados, contenido, cantidades y orden numerico sin contar bultos virtuales', () => {
    const cajas = resumirBultosArmado([equipo, material], { 'Caja 10': 'abierta', 'Caja 2': 'abierta', 'Caja 1': 'cerrada', 'Pendiente de caja': 'abierta' });
    expect(cajas.map((caja) => caja.nombre)).toEqual(['Caja 1', 'Caja 2', 'Caja 10']);
    expect(cajas[0]).toMatchObject({ estado: 'cerrada', equipos: 1, materiales: 0, items: [expect.objectContaining({ nombre: 'PC', detalle: 'N Serie: SERIE-PC' })] });
    expect(cajas[1].items[0]).toMatchObject({ nombre: 'Cable UTP', detalle: 'Cantidad: 30' });
    expect(cajas[2].items).toEqual([]);
});

test('un equipo trasladado aparece solo en su bulto actual y conserva los datos originales', () => {
    const movimientos = [equipo, { ...equipo, id_movimiento: 3, caja: 'Caja 2', fecha: '2026-12-02T10:00:00' }];
    const antes = JSON.stringify(movimientos);
    const cajas = resumirBultosArmado(movimientos, { 'Caja 1': 'abierta', 'Caja 2': 'cerrada' });
    expect(cajas[0].equipos).toBe(0);
    expect(cajas[1].equipos).toBe(1);
    expect(JSON.stringify(movimientos)).toBe(antes);
});

test('volver a pendiente o dejar cantidad cero no recupera el contenido de un movimiento anterior', () => {
    const cajas = resumirBultosArmado([equipo, material,
        { ...equipo, id_movimiento: 3, caja: 'Pendiente de caja', fecha: '2026-12-02T10:00:00' },
        { ...material, id_movimiento: 4, cantidad: 0, fecha: '2026-12-02T10:00:00' },
    ], { 'Caja 1': 'abierta', 'Caja 2': 'abierta' });
    expect(cajas.every((caja) => caja.items.length === 0)).toBe(true);
});

test('no mezcla IDs de equipos y materiales ni pierde materiales distintos con el mismo nombre', () => {
    const cajas = resumirBultosArmado([equipo, { ...material, caja: 'Caja 1' }, { ...material, item_id: 6, id_movimiento: 3, caja: 'Caja 1' }]);
    expect(cajas[0]).toMatchObject({ equipos: 1, materiales: 2 });
    expect(new Set(cajas[0].items.map((item) => item.key)).size).toBe(3);
});

test('no resucita bultos eliminados y normaliza espacios de sus estados', () => {
    const cajas = resumirBultosArmado([equipo, material], { ' Caja 2 ': ' CERRADA ' });
    expect(cajas).toHaveLength(1);
    expect(cajas[0]).toMatchObject({ nombre: 'Caja 2', estado: 'cerrada', materiales: 1 });
});

test('sin mapa de estados descubre los bultos reales y desempata por ID de movimiento', () => {
    const cajas = resumirBultosArmado([equipo, { ...equipo, id_movimiento: 2, caja: 'Caja 3' }, { ...material, caja: 'Sin bulto' }], []);
    expect(cajas).toHaveLength(1);
    expect(cajas[0]).toMatchObject({ nombre: 'Caja 3', equipos: 1 });
});
