import React, { useMemo } from 'react';
import Select, { components } from 'react-select';
import './SelectorCentroArmado.css';

const ESTADOS = {
    activo: { etiqueta: 'Activo', color: '#166534', fondo: '#ecfdf5', borde: '#86efac', orden: 0 },
    cese: { etiqueta: 'Cesado', color: '#9a3412', fondo: '#fff7ed', borde: '#fdba74', orden: 1 },
    desconocido: { etiqueta: 'Sin estado', color: '#475569', fondo: '#f1f5f9', borde: '#cbd5e1', orden: 2 },
};

const estadoCentro = (estado) => {
    const normalizado = String(estado || '').trim().toLowerCase();
    if (normalizado === 'activo') return 'activo';
    if (['cese', 'cesado', 'cesada'].includes(normalizado)) return 'cese';
    return 'desconocido';
};

export function opcionesCentrosArmado(centros = [], clienteNombre = '') {
    return (centros || []).filter((centro) => centro && (centro.id_centro ?? centro.id) != null).map((centro) => {
        const nombre = centro.nombre || 'Centro sin nombre';
        const cliente = (typeof centro.cliente === 'string' ? centro.cliente : centro.cliente?.nombre)
            || clienteNombre || 'Cliente sin nombre';
        const estado = estadoCentro(centro.estado);
        return {
            value: String(centro.id_centro ?? centro.id),
            nombre, cliente, estado,
            label: `${nombre} - ${cliente} - ${ESTADOS[estado].etiqueta}`,
        };
    }).sort((a, b) => ESTADOS[a.estado].orden - ESTADOS[b.estado].orden
        || a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' })
        || a.value.localeCompare(b.value, 'es', { numeric: true }));
}

const formatoOpcion = (opcion) => {
    const tono = ESTADOS[opcion.estado];
    return <span className="selector-centro-armado__etiqueta">
        <span className="selector-centro-armado__nombre">{opcion.nombre} - {opcion.cliente}</span>
        <span className="selector-centro-armado__estado" style={{ color: tono.color, backgroundColor: tono.fondo, borderColor: tono.borde }}>
            {tono.etiqueta}
        </span>
    </span>;
};

const InputCentro = (props) => {
    const descripcion = [props['aria-describedby'], props.selectProps['aria-describedby']].filter(Boolean).join(' ');
    return <components.Input {...props} aria-describedby={descripcion || undefined} />;
};

export default function SelectorCentroArmado({ id, centros, clienteNombre, value, onChange, disabled = false }) {
    const opciones = useMemo(() => opcionesCentrosArmado(centros, clienteNombre), [centros, clienteNombre]);
    const seleccionado = opciones.find((opcion) => opcion.value === String(value)) || null;
    const tono = seleccionado ? ESTADOS[seleccionado.estado] : null;
    const avisoId = `${id}-aviso`;
    return <div className="selector-centro-armado">
        <Select
            inputId={id}
            instanceId={id}
            aria-label="Centro"
            aria-describedby={seleccionado?.estado === 'cese' ? avisoId : undefined}
            options={opciones}
            value={seleccionado}
            onChange={(opcion) => onChange(opcion?.value || '')}
            isDisabled={disabled}
            isClearable
            placeholder={disabled ? 'Primero selecciona cliente' : 'Selecciona centro'}
            noOptionsMessage={() => 'No se encontraron centros'}
            formatOptionLabel={formatoOpcion}
            components={{ Input: InputCentro }}
            menuPortalTarget={typeof document !== 'undefined' ? document.body : undefined}
            menuPosition="fixed"
            menuPlacement="auto"
            menuShouldScrollIntoView={false}
            styles={{
                control: (base, state) => ({ ...base, minHeight: 38, borderColor: state.isFocused ? '#2684ff' : tono?.borde || base.borderColor }),
                option: (base, state) => ({ ...base,
                    color: ESTADOS[state.data.estado].color,
                    backgroundColor: state.isFocused || state.isSelected ? ESTADOS[state.data.estado].fondo : '#fff',
                    ':active': { backgroundColor: ESTADOS[state.data.estado].fondo },
                }),
                singleValue: (base) => ({ ...base, color: tono?.color || base.color }),
                menuPortal: (base) => ({ ...base, zIndex: 3000 }),
            }}
        />
        {seleccionado?.estado === 'cese' && <p id={avisoId} className="selector-centro-armado__aviso" role="status">
            Este centro esta cesado. Verifica que no corresponda a su registro activo antes de asignar el armado.
        </p>}
    </div>;
}
