const escapar = (valor) => String(valor ?? '').replace(/[&<>"']/g, (caracter) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[caracter]));

export const renderBocaConexionPDF = (permiso = {}) => {
  const numero = String(permiso.boca_conexion_numero ?? '').trim();
  const nombre = String(permiso.boca_conexion_nombre ?? '').trim();
  if (!numero && !nombre) return '';
  return `<div class="sec-title">Boca de conexion</div>
    <div class="grid">
      <div class="field"><b>Numero de boca</b>${escapar(numero || '-')}</div>
      <div class="field"><b>Nombre del router o switch</b>${escapar(nombre || '-')}</div>
    </div>`;
};
