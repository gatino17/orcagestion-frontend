export const renderTrabajoPendientePDF = (permiso = {}) => {
  const detalle = String(permiso.trabajo_pendiente ?? '').trim();
  if (!detalle) return '';
  const seguro = detalle.replace(/[&<>"']/g, (caracter) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[caracter]));
  return `<div class="sec-title" style="color:#9a3412">Trabajo pendiente</div>
    <div class="grid"><div class="field wide" style="border:1px solid #fdba74;background:#fff7ed;white-space:pre-wrap;overflow-wrap:anywhere"><b>Con pendientes</b>${seguro}</div></div>`;
};
