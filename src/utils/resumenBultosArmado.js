const normalizar = (value) => String(value || '').trim().toLowerCase();
const esVirtual = (value) => ['', 'pendiente de caja', 'pendiente de bulto', 'sin caja', 'sin bulto', 'pendiente', 'n/a'].includes(normalizar(value));
const fechaNumero = (value) => new Date(value || 0).getTime() || 0;

export const etiquetaBultoArmado = (value) => String(value || '').trim().replace(/^Caja(?=\s*\d)/i, 'Bulto');

export function resumirBultosArmado(movimientos = [], estados = {}) {
    const raw = estados && typeof estados === 'object' && !Array.isArray(estados) ? estados : {};
    const nombresActivos = new Map(Object.keys(raw).map((nombre) => [normalizar(nombre), nombre.trim()]));
    const estadosPorClave = new Map(Object.entries(raw).map(([nombre, estado]) => [normalizar(nombre), estado]));
    const porCaja = new Map();
    const asegurarCaja = (nombre) => {
        const clave = normalizar(nombre);
        if (esVirtual(clave) || (nombresActivos.size > 0 && !nombresActivos.has(clave))) return null;
        if (!porCaja.has(clave)) {
            const etiqueta = nombresActivos.get(clave) || String(nombre).trim();
            porCaja.set(clave, { nombre: etiqueta,
                estado: normalizar(estadosPorClave.get(clave)) === 'cerrada' ? 'cerrada' : 'abierta',
                equipos: 0, materiales: 0, ultimaFecha: null, items: [] });
        }
        return porCaja.get(clave);
    };
    nombresActivos.forEach((nombre) => asegurarCaja(nombre));

    // Elegir el ultimo movimiento antes de descartar pendientes evita duplicar un item en su caja anterior.
    const ultimos = new Map();
    [...(Array.isArray(movimientos) ? movimientos : [])]
        .sort((a, b) => fechaNumero(b?.fecha) - fechaNumero(a?.fecha)
            || Number(b?.id_movimiento || 0) - Number(a?.id_movimiento || 0))
        .forEach((mov) => {
            const tipo = normalizar(mov?.tipo);
            const id = normalizar(mov?.item_id || mov?.numero_serie || mov?.nombre_item);
            if (!['equipo', 'material'].includes(tipo) || !id) return;
            const key = `${tipo}:${id}`;
            if (!ultimos.has(key)) ultimos.set(key, { ...mov, tipo, key });
        });
    ultimos.forEach((mov) => {
        if (mov.tipo === 'material' && Number(mov.cantidad || 0) <= 0) return;
        const caja = asegurarCaja(mov.caja);
        if (!caja) return;
        if (mov.fecha && fechaNumero(mov.fecha) > fechaNumero(caja.ultimaFecha)) caja.ultimaFecha = mov.fecha;
        const material = mov.tipo === 'material';
        const serie = String(mov.numero_serie || '').trim();
        caja[material ? 'materiales' : 'equipos'] += 1;
        caja.items.push({ key: mov.key, tipo: mov.tipo,
            nombre: mov.nombre_item || (material ? 'Material' : 'Equipo'),
            detalle: material ? `Cantidad: ${Number(mov.cantidad)}` : serie ? `N Serie: ${serie}` : 'Sin N Serie' });
    });
    return [...porCaja.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { numeric: true, sensitivity: 'base' }));
}
