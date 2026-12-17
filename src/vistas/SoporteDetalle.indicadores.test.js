import React, { act } from "react";
import { fireEvent, render, screen, within, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import SoporteDetalle from "./SoporteDetalle";
import { cargarSoportes } from "../controllers/soporteControllers";
import { cargarCentrosClientes } from "../controllers/centrosControllers";
import { obtenerMantencionPreventiva } from "../api";

jest.mock("../controllers/soporteControllers", () => ({ cargarSoportes: jest.fn() }));
jest.mock("../controllers/centrosControllers", () => ({ cargarCentrosClientes: jest.fn() }));
jest.mock("../api", () => ({ obtenerMantencionPreventiva: jest.fn(), obtenerExcelResponsabilidadSoporte: jest.fn() }));
jest.mock("react-data-table-component", () => ({ data, noDataComponent }) => <div>{data.length ? data.map((row) => <p key={row.id_soporte}>{row.problema}</p>) : noDataComponent}</div>);

const hoy = new Date();
const anio = hoy.getFullYear();
const mes = hoy.getMonth();
const otroMes = (mes + 11) % 12;
const fecha = (m = mes, y = anio) => `${y}-${String(m + 1).padStart(2, "0")}-05`;
const centro = (nombre, cliente = "Cliente A") => ({ nombre, cliente, id_centro: 1 });
const soportes = [
    { id_soporte: 1, centro: centro("Norte"), responsabilidad_falla: "cliente", origen: "orca", problema: "Caso del cliente", fecha_soporte: fecha() },
    { id_soporte: 2, centro: centro("Norte"), responsabilidad_falla: "orca", origen: "cliente", problema: "Caso de Orca", fecha_soporte: fecha() },
    { id_soporte: 3, centro: centro("Sur"), responsabilidad_falla: "terceros", problema: "Caso de tercero", fecha_soporte: fecha() },
    { id_soporte: 4, centro: centro("Sur", "Cliente B"), problema: "Caso de otro cliente", fecha_soporte: fecha() },
    { id_soporte: 5, centro: centro("Norte"), responsabilidad_falla: null, problema: "Caso por determinar", fecha_soporte: fecha() },
    { id_soporte: 6, centro: centro("Norte"), responsabilidad_falla: "terceros", problema: "Caso de otro mes", fecha_soporte: fecha(otroMes) },
    { id_soporte: 7, centro: centro("Norte"), responsabilidad_falla: "cliente", problema: "Caso de otro anio", fecha_soporte: fecha(mes, anio - 1) },
];

beforeAll(() => {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    HTMLDialogElement.prototype.close = function () { this.removeAttribute("open"); };
});
beforeEach(() => {
    jest.clearAllMocks();
    cargarSoportes.mockImplementation(async (setter) => setter(soportes));
    cargarCentrosClientes.mockResolvedValue([{ id: 1, nombre: "Norte", cliente: "Cliente A", estado: "activo" }]);
    obtenerMantencionPreventiva.mockResolvedValue([]);
});

async function abrir() {
    render(<MemoryRouter><SoporteDetalle /></MemoryRouter>);
    await screen.findByRole("button", { name: "Ver casos de responsabilidad: Cliente (1)" });
}
function comprobarConteos(cliente, orca, terceros, desconocidos) {
    for (const [label, count] of [["Cliente", cliente], ["Orca", orca], ["Terceros", terceros], ["Por determinar", desconocidos]]) {
        expect(screen.getByRole("button", { name: `Ver casos de responsabilidad: ${label} (${count})` })).toBeInTheDocument();
    }
}

test("los conteos y su detalle respetan cliente, centro y mes sin usar el origen del reporte", async () => {
    await abrir();
    comprobarConteos(1, 1, 1, 2);
    fireEvent.change(screen.getByLabelText("Cliente"), { target: { value: "Cliente A" } });
    comprobarConteos(1, 1, 1, 1);
    fireEvent.change(screen.getByPlaceholderText("Nombre del centro"), { target: { value: "Norte" } });
    comprobarConteos(1, 1, 0, 1);
    fireEvent.click(screen.getByRole("button", { name: "Ver casos de responsabilidad: Cliente (1)" }));
    const modal = screen.getByRole("dialog");
    expect(within(modal).getByText("Caso del cliente")).toBeInTheDocument();
    for (const row of soportes.slice(1)) expect(within(modal).queryByText(row.problema)).not.toBeInTheDocument();
});

test("el mes y el anio compartidos actualizan responsabilidad y solicitan los reinicios del mismo periodo", async () => {
    await abrir();
    fireEvent.change(screen.getByLabelText("Mes"), { target: { value: String(otroMes) } });
    comprobarConteos(0, 0, 1, 0);
    await waitFor(() => expect(obtenerMantencionPreventiva).toHaveBeenLastCalledWith({ anio, mes: otroMes + 1 }));
    fireEvent.change(screen.getByLabelText("Mes"), { target: { value: String(mes) } });
    fireEvent.change(screen.getByLabelText("A\u00f1o"), { target: { value: String(anio - 1) } });
    comprobarConteos(1, 0, 0, 0);
    await waitFor(() => expect(obtenerMantencionPreventiva).toHaveBeenLastCalledWith({ anio: anio - 1, mes: mes + 1 }));
    const cierre = screen.getByRole("article", { name: "Cierre en 15 dias" });
    expect(within(cierre).getByText("Tickets del mes").nextElementSibling).toHaveTextContent("1");
});

test("sin coincidencias muestra ceros y conserva el acceso al detalle de reinicios", async () => {
    await abrir();
    fireEvent.change(screen.getByPlaceholderText("Nombre del centro"), { target: { value: "Sin coincidencias" } });
    comprobarConteos(0, 0, 0, 0);
    fireEvent.click(within(screen.getByRole("article", { name: "Reinicios de sistemas" })).getByRole("button", { name: "Ver detalle" }));
    expect(screen.getByText("Sin centros para los filtros actuales.")).toBeInTheDocument();
});

test("una respuesta antigua de reinicios no sobrescribe el mes mas reciente", async () => {
    let responderAnterior;
    obtenerMantencionPreventiva.mockReturnValueOnce(new Promise((resolve) => { responderAnterior = resolve; }));
    obtenerMantencionPreventiva.mockResolvedValue([{ centro_id: 1, datos_base: { fechaReinicio: fecha(otroMes) } }]);
    await abrir();
    fireEvent.change(screen.getByLabelText("Mes"), { target: { value: String(otroMes) } });
    const reinicios = screen.getByRole("article", { name: "Reinicios de sistemas" });
    await waitFor(() => expect(within(reinicios).getByText("Reiniciados").nextElementSibling).toHaveTextContent("1"));
    await act(async () => { responderAnterior([]); });
    expect(within(reinicios).getByText("Reiniciados").nextElementSibling).toHaveTextContent("1");
});

test("los centros nuevos no cambian el porcentaje ni los pendientes de meses anteriores", async () => {
    cargarCentrosClientes.mockResolvedValue([
        { id: 1, nombre: "Centro antiguo", cliente: "Cliente A", estado: "activo", created_at: `${anio}-01-15T12:00:00Z` },
        { id: 2, nombre: "Centro diciembre", cliente: "Cliente A", estado: "activo", created_at: `${anio}-12-16T12:00:00Z` },
        { id: 3, nombre: "Centro siguiente anio", cliente: "Cliente A", estado: "activo", created_at: `${anio + 1}-01-01T12:00:00Z` },
    ]);
    obtenerMantencionPreventiva.mockImplementation(async ({ anio: year, mes: month }) => [1, 2].map(id => ({
        centro_id: id, datos_base: { fechaReinicio: fecha(month - 1, year) },
    })));
    await abrir();
    fireEvent.change(screen.getByLabelText("Mes"), { target: { value: "10" } });
    const indicador = screen.getByRole("article", { name: "Reinicios de sistemas" });
    await waitFor(() => expect(within(indicador).getByText("Reiniciados").nextElementSibling).toHaveTextContent(/^1$/));
    expect(within(indicador).getByText("Centros activos").nextElementSibling).toHaveTextContent(/^1$/);
    expect(within(indicador).getByText("Pendientes").nextElementSibling).toHaveTextContent(/^0$/);
    expect(indicador.querySelector('.soporte-indicador-principal strong')).toHaveTextContent('100.0%');
    fireEvent.click(within(indicador).getByRole("button", { name: "Ver detalle" }));
    const detalle = screen.getByText("Detalle de reinicios de sistemas").closest('.modal-content');
    expect(within(detalle).getByText("Centro antiguo")).toBeInTheDocument();
    expect(within(detalle).queryByText("Centro diciembre")).toBeNull();
    expect(within(detalle).queryByText("Centro siguiente anio")).toBeNull();
    fireEvent.change(screen.getByLabelText("Mes"), { target: { value: "11" } });
    await waitFor(() => expect(within(indicador).getByText("Reiniciados").nextElementSibling).toHaveTextContent(/^2$/));
    expect(within(indicador).getByText("Centros activos").nextElementSibling).toHaveTextContent(/^2$/);
    expect(within(detalle).getByText("Centro diciembre")).toBeInTheDocument();
    expect(within(detalle).queryByText("Centro siguiente anio")).toBeNull();
});

test("un mes anterior al ingreso de todos los centros muestra cero sin generar pendientes", async () => {
    cargarCentrosClientes.mockResolvedValue([{ id: 1, nombre: "Centro nuevo", cliente: "Cliente A", estado: "activo", created_at: `${anio}-12-16T12:00:00Z` }]);
    await abrir();
    fireEvent.change(screen.getByLabelText("Mes"), { target: { value: "10" } });
    const indicador = screen.getByRole("article", { name: "Reinicios de sistemas" });
    expect(within(indicador).getByText("Centros activos").nextElementSibling).toHaveTextContent(/^0$/);
    await waitFor(() => expect(within(indicador).getByText("Pendientes").nextElementSibling).toHaveTextContent(/^0$/));
    expect(indicador.querySelector('.soporte-indicador-principal strong')).toHaveTextContent('0.0%');
    fireEvent.click(within(indicador).getByRole("button", { name: "Ver detalle" }));
    expect(screen.getByText("Sin centros para los filtros actuales.")).toBeInTheDocument();
});

test("un centro antiguo registrado hoy conserva sus meses segun su fecha operativa", async () => {
    cargarCentrosClientes.mockResolvedValue([{ id: 1, nombre: "Centro con historial", cliente: "Cliente A", estado: "activo",
        fecha_activacion: `${anio}-02-01`, created_at: `${anio}-12-16T12:00:00Z` }]);
    await abrir();
    fireEvent.change(screen.getByLabelText("Mes"), { target: { value: "10" } });
    const indicador = screen.getByRole("article", { name: "Reinicios de sistemas" });
    expect(within(indicador).getByText("Centros activos").nextElementSibling).toHaveTextContent(/^1$/);
});

test("un centro reinstalado conserva meses anteriores con soporte documentado", async () => {
    cargarCentrosClientes.mockResolvedValue([{ id: 1, nombre: "Centro reinstalado", cliente: "Cliente A", estado: "activo",
        fecha_activacion: `${anio}-09-07`, fecha_primer_soporte: `${anio - 1}-02-19` }]);
    await abrir();
    expect(cargarCentrosClientes).toHaveBeenCalledWith({ incluir_historial_operativo: 1 });
    fireEvent.change(screen.getByLabelText("Mes"), { target: { value: "3" } });
    const indicador = screen.getByRole("article", { name: "Reinicios de sistemas" });
    expect(within(indicador).getByText("Centros activos").nextElementSibling).toHaveTextContent(/^1$/);
});

test("el detalle ordena por cliente y centro y numera las filas visibles desde uno", async () => {
    cargarCentrosClientes.mockResolvedValue([
        { id: 1, nombre: "Sur", cliente: "Cliente B", estado: "activo" },
        { id: 2, nombre: "Zulu", cliente: "Cliente A", estado: "activo" },
        { id: 3, nombre: "Alfa", cliente: "Cliente A", estado: "activo" },
        { id: 4, nombre: "Cesado", cliente: "Cliente A", estado: "cese" },
    ]);
    obtenerMantencionPreventiva.mockResolvedValue([
        { centro_id: 1, datos_base: { fechaReinicio: fecha(0, anio - 1) } },
        { centro_id: 2, datos_base: { fechaReinicio: fecha() } },
    ]);
    await abrir();
    const indicador = screen.getByRole("article", { name: "Reinicios de sistemas" });
    await waitFor(() => expect(within(indicador).getByText("Reiniciados").nextElementSibling).toHaveTextContent(/^1$/));
    fireEvent.click(within(indicador).getByRole("button", { name: "Ver detalle" }));
    const detalle = screen.getByText("Detalle de reinicios de sistemas").closest('.modal-content');
    const filas = () => within(within(detalle).getByRole('table')).getAllByRole('row').slice(1)
        .map(fila => within(fila).getAllByRole('cell').slice(0, 3).map(celda => celda.textContent));
    expect(within(detalle).getAllByRole('columnheader')[0]).toHaveTextContent('Nro.');
    expect(filas()).toEqual([
        ['1', 'Cliente A', 'Alfa'],
        ['2', 'Cliente A', 'Zulu'],
        ['3', 'Cliente B', 'Sur'],
    ]);
    fireEvent.change(screen.getByLabelText('Cliente'), { target: { value: 'Cliente B' } });
    expect(filas()).toEqual([['1', 'Cliente B', 'Sur']]);
    fireEvent.change(screen.getByLabelText('Cliente'), { target: { value: '' } });
    fireEvent.change(screen.getByPlaceholderText('Nombre del centro'), { target: { value: 'Zulu' } });
    expect(filas()).toEqual([['1', 'Cliente A', 'Zulu']]);
});

test("incluye el mes del cese y lo excluye desde el siguiente del indicador y detalle", async () => {
    cargarCentrosClientes.mockResolvedValue([
        { id: 1, nombre: "Centro vigente", cliente: "Cliente A", estado: "activo", fecha_activacion: `${anio - 1}-01-01` },
        { id: 2, nombre: "Centro cesado abril", cliente: "Cliente A", estado: "cese", fecha_activacion: `${anio - 1}-01-01`, fecha_cese: `${anio}-04-15` },
        { id: 3, nombre: "Centro cesado marzo", cliente: "Cliente A", estado: "cese", fecha_activacion: `${anio - 1}-01-01`, fecha_termino: `${anio}-03-31` },
        { id: 4, nombre: "Centro sin fecha", cliente: "Cliente B", estado: "cese", fecha_activacion: `${anio - 1}-01-01` },
        { id: 5, nombre: "Central excluida", cliente: "Cliente A", estado: "activo" },
        { id: 6, nombre: "Centro nuevo", cliente: "Cliente A", estado: "activo", fecha_activacion: `${anio}-12-01` },
    ]);
    obtenerMantencionPreventiva.mockImplementation(async ({ anio: year, mes: month }) => [1, 2, 3].map(centro_id => ({
        centro_id, datos_base: { fechaReinicio: fecha(month - 1, year) },
    })));
    await abrir();
    fireEvent.change(screen.getByLabelText("Mes"), { target: { value: "3" } });
    const indicador = screen.getByRole("article", { name: "Reinicios de sistemas" });
    expect(within(indicador).getByText("Centros activos").nextElementSibling).toHaveTextContent(/^2$/);
    await waitFor(() => expect(within(indicador).getByText("Reiniciados").nextElementSibling).toHaveTextContent(/^2$/));
    expect(indicador.querySelector('.soporte-indicador-principal strong')).toHaveTextContent('100.0%');
    expect(within(indicador).getByText("Pendientes").nextElementSibling).toHaveTextContent(/^0$/);
    fireEvent.click(within(indicador).getByRole("button", { name: "Ver detalle" }));
    const detalle = screen.getByText("Detalle de reinicios de sistemas").closest('.modal-content');
    expect(within(detalle).getByText("Centro vigente")).toBeInTheDocument();
    expect(within(detalle).getByText("Centro cesado abril")).toBeInTheDocument();
    expect(within(detalle).queryByText("Centro cesado marzo")).toBeNull();
    expect(within(detalle).queryByText("Centro sin fecha")).toBeNull();
    expect(within(detalle).queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText("Cliente"), { target: { value: "Cliente A" } });
    expect(within(detalle).queryByRole("status")).toBeNull();
    fireEvent.change(screen.getByLabelText("Mes"), { target: { value: "4" } });
    await waitFor(() => expect(within(indicador).getByText("Reiniciados").nextElementSibling).toHaveTextContent(/^1$/));
    expect(within(indicador).getByText("Centros activos").nextElementSibling).toHaveTextContent(/^1$/);
    expect(within(detalle).queryByText("Centro cesado abril")).toBeNull();
    fireEvent.change(screen.getByPlaceholderText("Nombre del centro"), { target: { value: "no coincide" } });
    expect(within(indicador).getByText("Centros activos").nextElementSibling).toHaveTextContent(/^0$/);
});

test("Costa Pucheguin aparece antes de su cese y participa del porcentaje del mismo periodo", async () => {
    cargarCentrosClientes.mockResolvedValue([
        { id: 1, nombre: 'Costa Pucheguin', cliente: 'Caleta Bay', estado: 'cese',
            fecha_instalacion: '2025-06-16', fecha_cese: '2026-08-21', fecha_termino: null },
        { id: 2, nombre: 'Centro vigente', cliente: 'Caleta Bay', estado: 'activo', fecha_instalacion: '2025-01-01' },
    ]);
    obtenerMantencionPreventiva.mockImplementation(async ({ anio: year, mes: month }) => [
        { centro_id: 1, datos_base: { fechaReinicio: fecha(month - 1, year) } },
    ]);
    await abrir();
    fireEvent.change(screen.getByLabelText('A\u00f1o'), { target: { value: '2026' } });
    fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '5' } });
    const indicador = screen.getByRole('article', { name: 'Reinicios de sistemas' });
    await waitFor(() => expect(within(indicador).getByText('Reiniciados').nextElementSibling).toHaveTextContent(/^1$/));
    expect(within(indicador).getByText('Centros activos').nextElementSibling).toHaveTextContent(/^2$/);
    expect(indicador.querySelector('.soporte-indicador-principal strong')).toHaveTextContent('50.0%');
    fireEvent.click(within(indicador).getByRole('button', { name: 'Ver detalle' }));
    const detalle = screen.getByText('Detalle de reinicios de sistemas').closest('.modal-content');
    expect(within(detalle).getByText('Costa Pucheguin')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '7' } });
    await waitFor(() => expect(obtenerMantencionPreventiva).toHaveBeenLastCalledWith({ anio: 2026, mes: 8 }));
    await waitFor(() => expect(within(indicador).getByText('Reiniciados').nextElementSibling).toHaveTextContent(/^1$/));
    expect(within(indicador).getByText('Centros activos').nextElementSibling).toHaveTextContent(/^2$/);
    expect(within(detalle).getByText('Costa Pucheguin')).toBeInTheDocument();
    expect(indicador.querySelector('.soporte-indicador-principal strong')).toHaveTextContent('50.0%');
    fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '8' } });
    await waitFor(() => expect(within(indicador).getByText('Reiniciados').nextElementSibling).toHaveTextContent(/^0$/));
    expect(within(indicador).getByText('Centros activos').nextElementSibling).toHaveTextContent(/^1$/);
    expect(within(detalle).queryByText('Costa Pucheguin')).toBeNull();
    fireEvent.change(screen.getByLabelText('Mes'), { target: { value: '5' } });
    await waitFor(() => expect(within(indicador).getByText('Reiniciados').nextElementSibling).toHaveTextContent(/^1$/));
    expect(within(detalle).getByText('Costa Pucheguin')).toBeInTheDocument();
    const primeraFila = within(detalle).getAllByRole('row')[1];
    expect(within(primeraFila).getAllByRole('cell')[0]).toHaveTextContent(/^1$/);
    expect(within(primeraFila).getAllByRole('cell')[1]).toHaveTextContent('Caleta Bay');
});
