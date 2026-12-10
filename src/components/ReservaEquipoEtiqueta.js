export default function ReservaEquipoEtiqueta({ reserva }) {
  if (!reserva) return null;
  return <div className="revision-reserva-etiqueta" aria-label={`Reservado para ${reserva.centro}`}>
    <span><i className="fas fa-bookmark mr-1" aria-hidden="true" />Reservado</span>
    <strong>{reserva.centro}</strong><small>{reserva.etiqueta}</small>
  </div>;
}
