import { esDespachoCancelado, puedeCancelarDespacho, resumirDespachosArmado } from './despachosArmado';

test('cancelar solo se ofrece para envios vigentes sin recepcion', () => {
    expect(puedeCancelarDespacho({ estado: 'en_transito_centro' })).toBe(true);
    expect(puedeCancelarDespacho({ estado: 'enviado' })).toBe(true);
    for (const estado of ['cancelado', 'recepcionado_en_centro', 'desconocido', '']) {
        expect(puedeCancelarDespacho({ estado })).toBe(false);
    }
    expect(puedeCancelarDespacho({ estado: 'en_transito_centro', fecha_recepcion_centro: '2026-12-03T13:00:00Z' })).toBe(false);
    expect(puedeCancelarDespacho(null)).toBe(false);
});

test('identifica cancelados sin confundirlos con guias vigentes', () => {
    expect(esDespachoCancelado({ estado: ' CANCELADO ' })).toBe(true);
    expect(esDespachoCancelado({ estado: 'recepcionado_en_centro' })).toBe(false);
    expect(esDespachoCancelado(null)).toBe(false);
});

const armado = (id_armado, total_cajas = 2) => ({ id_armado, total_cajas });
const guia = (armado_id, estado, cajas, extra = {}) => ({ armado_id, estado, cajas, ...extra });

test('resume la imagen en tres armados sin duplicar el cancelado', () => {
    const resultado = resumirDespachosArmado([armado(27, 21), armado(24, 21), armado(21, 20)], [
        guia(27, 'cancelado', Array.from({ length: 21 }, (_, i) => `Caja ${i + 1}`)),
        guia(24, 'recepcionado_en_centro', Array.from({ length: 21 }, (_, i) => `Caja ${i + 1}`)),
        guia(21, 'recepcionado_en_centro', Array.from({ length: 20 }, (_, i) => `Caja ${i + 1}`)),
    ]);
    expect(resultado.map((item) => item.estado)).toEqual(['en_espera', 'recepcionados', 'recepcionados']);
    expect(resultado[0]).toMatchObject({ cajasPendientes: 21, cajasEnviadas: 0, guia: null });
    expect(resultado[0].guias).toHaveLength(1);
});

test('recepcion parcial no es completa y los bultos repetidos no inflan el total', () => {
    const [resultado] = resumirDespachosArmado([armado(1)], [
        guia(1, 'recepcionado_en_centro', ['Caja 1', 'Bulto 1']),
        guia(1, 'recepcionado_en_centro', ['Caja 1']),
    ]);
    expect(resultado).toMatchObject({ estado: 'por_despachar', cajasRecibidas: 1, cajasPendientes: 1 });
});

test('multiples guias vigentes cuentan un armado en transito y mantienen todas las acciones en historial', () => {
    const [resultado] = resumirDespachosArmado([armado(1), armado(1)], [
        guia(1, 'en_transito_centro', ['Caja 1'], { id_guia_salida: 1 }),
        guia(1, 'en_transito_centro', ['Caja 2'], { id_guia_salida: 2 }),
        guia(99, 'en_transito_centro', ['Caja 3']),
    ]);
    expect(resultado).toMatchObject({ estado: 'en_transito', cajasEnviadas: 2, cajasPendientes: 0 });
    expect(resultado.vigentes).toHaveLength(2);
    expect(resultado.guia.id_guia_salida).toBe(2);
});

test('una nueva guia reactiva el armado sin borrar el cancelado ni contar sus bultos dos veces', () => {
    const [resultado] = resumirDespachosArmado([armado(1)], [
        guia(1, 'cancelado', ['Caja 1', 'Caja 2']),
        guia(1, 'en_transito_centro', ['Caja 1', 'Caja 2']),
    ]);
    expect(resultado).toMatchObject({ estado: 'en_transito', cancelacion: null, cajasEnviadas: 2 });
    expect(resultado.guias).toHaveLength(2);
});

test('cancelar una parte no oculta los otros bultos que siguen en transito', () => {
    const [resultado] = resumirDespachosArmado([armado(1)], [
        guia(1, 'cancelado', ['Caja 1']), guia(1, 'en_transito_centro', ['Caja 2']),
    ]);
    expect(resultado.estado).toBe('en_transito');
    expect(resultado.cancelacion).not.toBeNull();
    expect(resultado.cajasPendientes).toBe(1);
});

test('no inventa recepcion para armados sin bultos y respeta el mapa real de cajas', () => {
    expect(resumirDespachosArmado([armado(1, 0)], [])[0].estado).toBe('por_despachar');
    const [resultado] = resumirDespachosArmado([{ ...armado(1, 99), cajas_estado: { 'Caja 1': 'cerrada', 'Pendiente de caja': 'abierta' } }], [
        guia(1, 'recepcionado_en_centro', ['Caja 99', 'Caja 1', 'Sin caja']),
    ]);
    expect(resultado).toMatchObject({ totalCajas: 1, cajasRecibidas: 1, estado: 'recepcionados' });
    expect(resumirDespachosArmado(null, null)).toEqual([]);
});
