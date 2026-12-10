const VISTAS = [
  { id: 'activas', label: 'En revision', icon: 'fa-tools', ayuda: 'Pendientes y en diagnostico', unidad: 'ordenes' },
  { id: 'disponibles', label: 'Disponibles', icon: 'fa-box-open', ayuda: 'Operativos listos para entregar', unidad: 'equipos' },
  { id: 'historial', label: 'Historial', icon: 'fa-history', ayuda: 'Revisiones y entregas anteriores', unidad: 'ordenes' },
];

export default function RevisionEquiposNav({ vista, onChange, cantidades, disabled }) {
  return <div className="revision-vistas" role="group" aria-label="Vistas de revision de equipos">
    {VISTAS.map((item) => <button key={item.id} type="button" aria-label={item.label}
      className={`revision-vista revision-vista-${item.id} ${vista === item.id ? 'is-selected' : ''}`}
      aria-pressed={vista === item.id} disabled={disabled} onClick={() => onChange(item.id)}>
      <span className="revision-vista-titulo"><i className={`fas ${item.icon}`} aria-hidden="true" />{item.label}</span>
      <strong>{cantidades[item.id]} <small>{item.unidad}</small></strong>
      <span className="revision-vista-ayuda">{item.ayuda}</span>
    </button>)}
  </div>;
}
