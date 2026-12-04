const normalizarNombre = (value) => String(value || "").normalize("NFD")
  .replace(/[\u0300-\u036f]/g, "").trim().toLowerCase().replace(/\s+/g, " ");

export const esActividadCancelada = (actividad) =>
  ["cancelado", "cancelada", "anulado", "anulada"].includes(String(actividad?.estado || "").trim().toLowerCase());

export const etiquetaCancelaciones = (actividades) => {
  const etiquetas = {
    instalacion: "Instalaci\u00f3n cancelada",
    mantencion: "Mantenci\u00f3n cancelada",
    reapuntamiento: "Reapuntamiento cancelado",
    retiro: "Retiro cancelado",
    levantamiento: "Levantamiento cancelado",
    soporte: "Soporte cancelado",
    armado: "Armado cancelado"
  };
  return [...new Set((Array.isArray(actividades) ? actividades : []).map((actividad) => {
    const tipo = String(actividad?.area || "").trim();
    return etiquetas[normalizarNombre(tipo)] || (tipo ? `${tipo}: cancelado` : "Actividad cancelada");
  }))].join(" / ");
};

export const tecnicoEnArmado = (armado, tecnicoUserId, tecnicoNombre) => {
  const integrantes = [
    { id: armado?.tecnico_id || armado?.tecnico?.id,
      nombre: armado?.tecnico?.nombre || armado?.tecnico?.name || armado?.tecnico_nombre },
    ...(Array.isArray(armado?.tecnicos_asignados) ? armado.tecnicos_asignados : [])
  ];
  const userId = Number(tecnicoUserId) || null;
  const nombre = normalizarNombre(tecnicoNombre);
  return integrantes.some((integrante) => {
    const id = Number(integrante?.id) || null;
    // Los armados usan IDs de usuario, no IDs de encargado del calendario.
    if (userId && id) return userId === id;
    return !!nombre && normalizarNombre(integrante?.nombre || integrante?.name) === nombre;
  });
};
