export const esDespachoCancelado = (guia) => String(guia?.estado || '').trim().toLowerCase() === 'cancelado';

export const puedeCancelarDespacho = (guia) => !guia?.fecha_recepcion_centro
    && ['en_transito_centro', 'enviado'].includes(String(guia?.estado || '').trim().toLowerCase());

export const ESTADOS_DESPACHO = [
    { id: 'por_despachar', nombre: 'Por despachar', icono: 'fa-boxes' },
    { id: 'en_transito', nombre: 'En transito', icono: 'fa-truck' },
    { id: 'en_espera', nombre: 'En espera', icono: 'fa-pause-circle' },
    { id: 'recepcionados', nombre: 'Recepcionados', icono: 'fa-check-circle' },
];

const normalizar = (valor) => String(valor || '').trim().toLowerCase();
const claveBulto = (valor) => {
    const nombre = normalizar(valor);
    if (['', 'sin caja', 'sin bulto', 'pendiente', 'pendiente de caja', 'pendiente de bulto', 'n/a'].includes(nombre)) return null;
    const numero = nombre.match(/^(?:caja|bulto)\s*(\d+)/);
    return numero ? `caja_${Number(numero[1])}` : nombre;
};
const claves = (cajas) => new Set((Array.isArray(cajas) ? cajas : []).map(claveBulto).filter(Boolean));
const instante = (valor) => new Date(valor || 0).getTime() || 0;
const ordenarGuias = (a, b) => instante(b.fecha_salida || b.created_at) - instante(a.fecha_salida || a.created_at)
    || Number(b.id_guia_salida || 0) - Number(a.id_guia_salida || 0);

export function resumirDespachosArmado(armados = [], guias = []) {
    const porArmado = new Map();
    (Array.isArray(guias) ? guias : []).forEach((guia) => {
        if (!guia) return;
        const id = Number(guia.armado_id);
        if (!porArmado.has(id)) porArmado.set(id, []);
        porArmado.get(id).push(guia);
    });
    const vistos = new Set();
    return (Array.isArray(armados) ? armados : []).filter((armado) => {
        const id = Number(armado?.id_armado);
        if (!id || vistos.has(id)) return false;
        vistos.add(id);
        return true;
    }).map((armado) => {
        const historial = [...(porArmado.get(Number(armado.id_armado)) || [])].sort(ordenarGuias);
        const vigentes = historial.filter((guia) => !esDespachoCancelado(guia));
        const esperadas = claves(Object.keys(armado.cajas_estado || {}));
        const enviadas = new Set(), recibidas = new Set();
        const admitidas = (guia) => [...claves(guia.cajas)].filter((clave) => !esperadas.size || esperadas.has(clave));
        vigentes.forEach((guia) => admitidas(guia).forEach((clave) => {
            enviadas.add(clave);
            if (normalizar(guia.estado) === 'recepcionado_en_centro') recibidas.add(clave);
        }));
        const canceladas = historial.filter(esDespachoCancelado).sort((a, b) =>
            instante(b.fecha_cancelacion || b.updated_at) - instante(a.fecha_cancelacion || a.updated_at)
            || Number(b.id_guia_salida || 0) - Number(a.id_guia_salida || 0));
        const cancelacionPendiente = canceladas.find((guia) => admitidas(guia).some((clave) => !enviadas.has(clave)));
        const totalCajas = esperadas.size || Math.max(0, Number(armado.total_cajas || armado.total_bultos || 0), enviadas.size);
        const enTransito = vigentes.filter((guia) => normalizar(guia.estado) !== 'recepcionado_en_centro');
        const estado = totalCajas > 0 && recibidas.size >= totalCajas ? 'recepcionados'
            : enTransito.length ? 'en_transito' : cancelacionPendiente ? 'en_espera' : 'por_despachar';
        return { armado, guias: historial, vigentes, estado, totalCajas, cajasEnviadas: enviadas.size,
            cajasRecibidas: recibidas.size, cajasPendientes: Math.max(totalCajas - enviadas.size, 0),
            guia: enTransito[0] || vigentes[0] || null, cancelacion: cancelacionPendiente || null };
    });
}
