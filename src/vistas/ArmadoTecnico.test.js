import React from "react";
import { act, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import "@testing-library/jest-dom";
import ArmadoTecnico from "./ArmadoTecnico";
import { agregarArmado, cargarArmados, cargarMateriales, cargarMovimientos, cargarMovimientosRecientes, cargarParticipaciones } from "../controllers/armadosControllers";
import { cargarDetallesCentro } from "../controllers/centrosControllers";
import { obtenerClientes, obtenerCentrosPorCliente } from "../controllers/consultaCentroControllers";
import { cargarUsuarios } from "../controllers/usuariosControllers";
import { agregarEquipo, modificarEquipo } from "../controllers/equiposControllers";
import { io } from "socket.io-client";
import { validarSerieEquipo, cerrarBultoArmadoAdmin, abrirBultoArmadoAdmin, eliminarBultoArmadoAdmin, obtenerMovimientosArmado,
    obtenerObservacionArmado, guardarObservacionArmado, obtenerImagenObservacionArmado } from "../api";

jest.mock("../controllers/armadosControllers");
jest.mock("../controllers/centrosControllers");
jest.mock("../controllers/consultaCentroControllers");
jest.mock("../controllers/usuariosControllers");
jest.mock("../controllers/equiposControllers");
jest.mock("../api", () => ({ validarSerieEquipo: jest.fn(), cerrarBultoArmadoAdmin: jest.fn(), abrirBultoArmadoAdmin: jest.fn(), eliminarBultoArmadoAdmin: jest.fn(), obtenerHistorialEquiposArmado: jest.fn(), obtenerMovimientosArmado: jest.fn(),
    obtenerObservacionArmado: jest.fn(), guardarObservacionArmado: jest.fn(), obtenerImagenObservacionArmado: jest.fn() }));
jest.mock("socket.io-client", () => ({ io: jest.fn() }));
jest.mock("react-data-table-component", () => ({ columns, data = [] }) => <div>{data.map((item, index) => <div key={index}>{columns.find((col) => col.name === "Total bultos")?.cell(item)}{columns.find((col) => col.name === "Planilla")?.cell(item)}</div>)}</div>);

const armado = { id_armado: 8, centro_id: 2, centro: { id_centro: 2, nombre: "Centro de prueba" }, estado: "en_proceso", tecnico_id: 4 };
jest.setTimeout(60000);
configure({ asyncUtilTimeout: 10000 });
let equipo;

beforeEach(() => {
    jest.clearAllMocks();
    localStorage.clear();
    localStorage.setItem("token", `e30.${btoa(JSON.stringify({ rol: "admin", user_id: 4, nombre: "Admin" }))}.test`);
    equipo = { id_equipo: 15, centro_id: 2, nombre: "Equipo prueba", numero_serie: "", codigo: "", estado_registro: "no_aplica", estado: "", caja: "Pendiente de caja", observacion_registro: "" };
    cargarArmados.mockImplementation(async (callback) => callback([armado]));
    cargarDetallesCentro.mockImplementation(async () => ({ equipos: [{ ...equipo }] }));
    cargarUsuarios.mockImplementation(async (callback) => callback([]));
    obtenerClientes.mockImplementation(async (callback) => callback([]));
    cargarParticipaciones.mockImplementation(async (_, callback) => callback([]));
    cargarMateriales.mockImplementation(async (_, callback) => callback([]));
    cargarMovimientos.mockImplementation(async (_, callback) => callback([]));
    cargarMovimientosRecientes.mockImplementation(async (callback) => callback([]));
    modificarEquipo.mockImplementation(async (_, cambios) => { equipo = { ...equipo, ...cambios }; });
    validarSerieEquipo.mockResolvedValue({ duplicado: false });
    io.mockImplementation(() => ({ on: jest.fn(), off: jest.fn(), disconnect: jest.fn() }));
    jest.spyOn(window, "alert").mockImplementation(() => {});
});

afterEach(() => jest.restoreAllMocks());

const abrirPlanilla = async () => {
    render(<MemoryRouter><ArmadoTecnico /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "Planilla", exact: true }));
    await screen.findByRole("button", { name: "Editar equipo Equipo prueba" });
    return within(screen.getByRole("dialog"));
};

const editarSerie = async (serie = '31142004875005') => {
    const planilla = await abrirPlanilla();
    fireEvent.click(planilla.getByRole('button', { name: 'Editar equipo Equipo prueba' }));
    fireEvent.change(planilla.getByLabelText('Estado de registro de Equipo prueba'), { target: { value: 'normal' } });
    fireEvent.change(planilla.getByLabelText('Numero de serie de Equipo prueba'), { target: { value: serie } });
    return planilla;
};
const duplicado = { duplicado: true, tipo: 'serie_duplicada', numero_serie: '31142004875005',
    equipo: { id_equipo: 99, nombre: 'PC', centro_id: 3, centro_nombre: 'Isla Colorada', cliente_nombre: 'Aquachile' } };

test('al guardar una serie repetida abre un modal con centro y equipo y conserva lo ingresado', async () => {
    validarSerieEquipo.mockResolvedValue(duplicado);
    const planilla = await editarSerie();
    fireEvent.click(planilla.getByRole('button', { name: 'Guardar equipo Equipo prueba' }));
    const aviso = within(await screen.findByRole('alertdialog', { name: 'Serie ya registrada' }));
    expect(aviso.getByText('Isla Colorada')).toBeInTheDocument();
    expect(aviso.getByText('Aquachile')).toBeInTheDocument();
    expect(aviso.getByText('PC', { exact: true })).toBeInTheDocument();
    expect(aviso.getByText('31142004875005')).toBeInTheDocument();
    expect(validarSerieEquipo).toHaveBeenCalledWith('31142004875005', { exclude_equipo_id: 15, centro_id: 2 });
    expect(modificarEquipo).not.toHaveBeenCalled();
    expect(agregarEquipo).not.toHaveBeenCalled();
    fireEvent.click(aviso.getByRole('button', { name: 'Corregir serie' }));
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(planilla.getByLabelText('Numero de serie de Equipo prueba')).toHaveValue('31142004875005');
    expect(planilla.getByLabelText('Numero de serie de Equipo prueba')).toHaveFocus();
    expect(planilla.getByRole('button', { name: 'Guardar equipo Equipo prueba' })).toBeInTheDocument();
    expect(window.alert).not.toHaveBeenCalled();
});

test('si el backend detecta la colision durante el guardado muestra el mismo modal y mantiene la edicion', async () => {
    modificarEquipo.mockRejectedValueOnce({ response: { status: 409, data: duplicado } });
    const planilla = await editarSerie();
    fireEvent.click(planilla.getByRole('button', { name: 'Guardar equipo Equipo prueba' }));
    expect(await screen.findByRole('alertdialog', { name: 'Serie ya registrada' })).toHaveTextContent('Isla Colorada');
    expect(planilla.getByLabelText('Numero de serie de Equipo prueba')).toHaveValue('31142004875005');
    expect(cargarDetallesCentro).toHaveBeenCalledTimes(1);
});

test('permite corregir la serie y volver a guardar sin duplicar solicitudes', async () => {
    validarSerieEquipo.mockResolvedValueOnce(duplicado).mockResolvedValue({ duplicado: false });
    const planilla = await editarSerie();
    fireEvent.click(planilla.getByRole('button', { name: 'Guardar equipo Equipo prueba' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Corregir serie' }));
    fireEvent.change(planilla.getByLabelText('Numero de serie de Equipo prueba'), { target: { value: 'NUEVA-SERIE' } });
    fireEvent.click(planilla.getByRole('button', { name: 'Guardar equipo Equipo prueba' }));
    await waitFor(() => expect(modificarEquipo).toHaveBeenCalledWith(15, expect.objectContaining({ numero_serie: 'NUEVA-SERIE' })));
    expect(modificarEquipo).toHaveBeenCalledTimes(1);
});

test('una validacion fallida no guarda a ciegas ni descarta la serie escrita', async () => {
    validarSerieEquipo.mockRejectedValueOnce(new Error('Sin conexion'));
    const planilla = await editarSerie();
    fireEvent.click(planilla.getByRole('button', { name: 'Guardar equipo Equipo prueba' }));
    await waitFor(() => expect(window.alert).toHaveBeenCalled());
    expect(modificarEquipo).not.toHaveBeenCalled();
    expect(planilla.getByLabelText('Numero de serie de Equipo prueba')).toHaveValue('31142004875005');
});

test('mientras verifica una serie deshabilita guardar e impide solicitudes repetidas', async () => {
    let resolver;
    validarSerieEquipo.mockImplementationOnce(() => new Promise((resolve) => { resolver = resolve; }));
    const planilla = await editarSerie();
    const guardar = planilla.getByRole('button', { name: 'Guardar equipo Equipo prueba' });
    fireEvent.click(guardar);
    expect(guardar).toBeDisabled();
    fireEvent.click(guardar);
    expect(validarSerieEquipo).toHaveBeenCalledTimes(1);
    await act(async () => { resolver(duplicado); });
    expect(await screen.findByRole('alertdialog')).toBeInTheDocument();
    expect(modificarEquipo).not.toHaveBeenCalled();
});

test.each([
    { centro_id: 179, centro: { id_centro: 179, nombre: 'chidhuapi' } },
    { centro_id: 179, centro: { id_centro: 140, nombre: 'Chidhuapi' } },
    { centro_id: undefined, centro: { id_centro: 179, nombre: 'chidhuapi' } },
])('carga y recarga equipos por ID aunque existan centros con el mismo nombre: %j', async (centro) => {
    equipo.centro_id = 179;
    cargarArmados.mockImplementation(async (callback) => callback([{ ...armado, id_armado: 27, ...centro }]));
    cargarDetallesCentro.mockImplementation(async (filtro) => filtro?.centro_id === 179
        ? { id_centro: 179, equipos: [{ ...equipo }] }
        : { id_centro: 140, equipos: [] });
    await abrirPlanilla();
    expect(cargarDetallesCentro).toHaveBeenCalledWith({ centro_id: 179 });
    fireEvent.click(screen.getByRole('button', { name: 'Editar equipo Equipo prueba' }));
    fireEvent.change(screen.getByLabelText('Estado de registro de Equipo prueba'), { target: { value: 'normal' } });
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Guardar equipo Equipo prueba' })); });
    await waitFor(() => expect(cargarDetallesCentro.mock.calls.length).toBeGreaterThan(1));
    expect(cargarDetallesCentro.mock.calls.every(([filtro]) => filtro.centro_id === 179)).toBe(true);
    expect(modificarEquipo).toHaveBeenCalledWith(15, expect.objectContaining({ armado_id: 27, centro_id: 179 }));
});

test('muestra la cantidad y bulto de Bocina Exterior y actualiza equipos y cantidades desde mobile', async () => {
    equipo.numero_serie = '31142004875005';
    equipo.estado_registro = 'normal';
    let cantidad = 2;
    cargarMateriales.mockImplementation(async (_, callback) => callback([
        { id_material: 2014, nombre: 'Bocina Exterior', cantidad, caja: 'Caja 12', estado_registro: 'normal' },
    ]));
    const planilla = await abrirPlanilla();
    const filaCantidad = () => planilla.getByText('Bocina Exterior', { exact: true }).closest('tr');
    expect(within(filaCantidad()).getByText('2', { exact: true })).toBeInTheDocument();
    expect(within(filaCantidad()).getByText('Bulto 12', { exact: true })).toBeInTheDocument();
    expect(planilla.getByText('31142004875005')).toBeInTheDocument();
    const onActualizacion = () => io.mock.results[io.mock.results.length - 1].value.on.mock.calls
        .find(([evento]) => evento === 'armado_updated')[1];
    const llamadas = cargarDetallesCentro.mock.calls.length;
    await act(async () => { await onActualizacion()({ armado_id: 999 }); });
    expect(cargarDetallesCentro).toHaveBeenCalledTimes(llamadas);
    equipo.numero_serie = '31142004875006';
    cantidad = 3;
    await act(async () => { await onActualizacion()({ armado_id: 8 }); });
    expect(cargarDetallesCentro).toHaveBeenLastCalledWith({ centro_id: 2 });
    expect(planilla.queryByText('31142004875005')).not.toBeInTheDocument();
    expect(planilla.getByText('31142004875006')).toBeInTheDocument();
    expect(within(filaCantidad()).getByText('3', { exact: true })).toBeInTheDocument();
    fireEvent.click(planilla.getByRole('button', { name: 'Editar equipo Equipo prueba' }));
    const antesDeEditar = cargarDetallesCentro.mock.calls.length;
    await act(async () => { await onActualizacion()({ armado_id: 8 }); });
    expect(cargarDetallesCentro).toHaveBeenCalledTimes(antesDeEditar);
    expect(planilla.getByRole('button', { name: 'Guardar equipo Equipo prueba' })).toBeInTheDocument();
});

test('al asignar distingue Chidhuapi activo de cese y guarda el ID activo con su cliente', async () => {
    obtenerClientes.mockImplementation(async (callback) => callback([{ id_cliente: 2, nombre: 'Aquachile' }]));
    obtenerCentrosPorCliente.mockImplementation(async (_, callback) => callback([
        { id_centro: 140, nombre: 'Chidhuapi', estado: 'cese' },
        { id_centro: 179, nombre: 'chidhuapi', estado: 'activo' },
    ]));
    cargarUsuarios.mockImplementation(async (callback) => callback([{ id: 43, nombre: 'Jonathan Mora', rol: 'tecnico' }]));
    agregarArmado.mockResolvedValue({ id_armado: 27 });
    render(<MemoryRouter><ArmadoTecnico /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Asignar armado/ }));
    const modal = screen.getByRole('heading', { name: 'Asignar armado' }).closest('.modal-content');
    const cliente = within(within(modal).getByText('Cliente').parentElement).getByRole('combobox');
    fireEvent.change(cliente, { target: { value: '2' } });
    await waitFor(() => expect(obtenerCentrosPorCliente).toHaveBeenCalledWith('2', expect.any(Function), expect.any(Function)));
    fireEvent.keyDown(within(modal).getByRole('combobox', { name: 'Centro' }), { key: 'ArrowDown' });
    expect(screen.getAllByRole('option').some((opcion) => opcion.textContent.includes('Cesado'))).toBe(true);
    fireEvent.click(await screen.findByRole('option', { name: /chidhuapi - Aquachile Activo/ }));
    expect(within(modal).getByText('Activo')).toHaveStyle({ color: '#166534' });
    const tecnico = within(within(modal).getByText('Tecnico 1').parentElement).getByRole('combobox');
    fireEvent.change(tecnico, { target: { value: '43' } });
    await act(async () => { fireEvent.click(within(modal).getByRole('button', { name: /Guardar asignaci/ })); });
    expect(agregarArmado).toHaveBeenCalledWith(expect.objectContaining({ centro_id: 179, tecnico_id: 43 }), expect.any(Function));
});

test('cambiar de cliente descarta respuestas atrasadas para no mezclar sus centros', async () => {
    const respuestas = {};
    obtenerClientes.mockImplementation(async (callback) => callback([
        { id_cliente: 2, nombre: 'Aquachile' }, { id_cliente: 3, nombre: 'Cliente B' },
    ]));
    obtenerCentrosPorCliente.mockImplementation(async (id, callback) => { respuestas[id] = callback; });
    render(<MemoryRouter><ArmadoTecnico /></MemoryRouter>);
    fireEvent.click(await screen.findByRole('button', { name: /Asignar armado/ }));
    const modal = screen.getByRole('heading', { name: 'Asignar armado' }).closest('.modal-content');
    const cliente = within(within(modal).getByText('Cliente').parentElement).getByRole('combobox');
    fireEvent.change(cliente, { target: { value: '2' } });
    fireEvent.change(cliente, { target: { value: '3' } });
    await act(async () => {
        respuestas['3']([{ id_centro: 300, nombre: 'Centro B', estado: 'activo' }]);
        respuestas['2']([{ id_centro: 179, nombre: 'chidhuapi', estado: 'activo' }]);
    });
    const centro = within(modal).getByRole('combobox', { name: 'Centro' });
    fireEvent.keyDown(centro, { key: 'ArrowDown' });
    expect(screen.getByRole('option', { name: /Centro B - Cliente B Activo/ })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /chidhuapi/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('option', { name: /Centro B - Cliente B Activo/ }));
    fireEvent.change(cliente, { target: { value: '2' } });
    expect(within(modal).queryByText('Centro B - Cliente B')).not.toBeInTheDocument();
    expect(within(modal).getByText('Selecciona centro')).toBeInTheDocument();
});

test('el boton de observacion permite guardar dos imagenes y recuperarlas al reabrir', async () => {
    URL.createObjectURL = jest.fn(() => 'blob:respaldo');
    URL.revokeObjectURL = jest.fn();
    let actual = { id_armado: 8, observacion: 'Original', imagenes: [] };
    obtenerObservacionArmado.mockImplementation(async () => actual);
    obtenerImagenObservacionArmado.mockResolvedValue(new Blob(['foto']));
    guardarObservacionArmado.mockImplementation(async (id, form) => {
        actual = { id_armado: id, observacion: form.get('observacion'), imagenes: [
            { id_imagen: 10, posicion: 1, nombre: 'uno.jpg' }, { id_imagen: 11, posicion: 2, nombre: 'dos.jpg' },
        ] };
        return actual;
    });
    render(<MemoryRouter><ArmadoTecnico /></MemoryRouter>);
    fireEvent.click(await screen.findByTitle(/Ver observ/));
    await waitFor(() => expect(screen.getByLabelText('Texto de observacion')).toHaveValue('Original'));
    fireEvent.change(screen.getByLabelText('Texto de observacion'), { target: { value: 'Respaldo del armado' } });
    fireEvent.change(screen.getByLabelText('Archivo 1 (opcional)'), { target: { files: [new File(['foto'], 'uno.jpg')] } });
    fireEvent.change(screen.getByLabelText('Archivo 2 (opcional)'), { target: { files: [new File(['foto'], 'dos.jpg')] } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar observacion' }));
    await waitFor(() => expect(screen.queryByLabelText('Texto de observacion')).not.toBeInTheDocument());
    expect(guardarObservacionArmado.mock.calls[0][0]).toBe(8);
    expect(guardarObservacionArmado.mock.calls[0][1].get('imagen_2').name).toBe('dos.jpg');
    fireEvent.click(screen.getByTitle(/Ver observ/));
    await waitFor(() => expect(screen.getByLabelText('Texto de observacion')).toHaveValue('Respaldo del armado'));
    expect(await screen.findByAltText('Imagen 2 de la observacion')).toBeInTheDocument();
    expect(obtenerObservacionArmado).toHaveBeenCalledTimes(2);
    expect(obtenerImagenObservacionArmado).toHaveBeenCalledWith(8, 10);
    expect(obtenerImagenObservacionArmado).toHaveBeenCalledWith(8, 11);
});

test("la planilla tiene ventana amplia y acciones fijas en su propio contenedor", async () => {
    const planilla = await abrirPlanilla();
    expect(screen.getByRole("dialog")).toHaveClass("armado-planilla-modal");
    const editar = planilla.getByRole("button", { name: "Editar equipo Equipo prueba" });
    const eliminar = planilla.getByRole("button", { name: "Eliminar equipo Equipo prueba" });
    expect(editar.closest("td")).toHaveClass("arm-equip-actions");
    expect(eliminar.closest("td")).toBe(editar.closest("td"));
    const tabla = editar.closest("table");
    expect(within(tabla).getByRole("columnheader", { name: "Acciones" })).toHaveClass("arm-equip-actions");
    expect(tabla.parentElement).toHaveClass("table-responsive", "arm-equip-scroll");
    fireEvent.click(editar);
    expect(planilla.getByRole("button", { name: "Guardar equipo Equipo prueba" }).closest("td")).toHaveClass("arm-equip-actions");
});

test.each(["Mozilla/5.0", "Mozilla/5.0 Android"])("habilita equipo sin serie y lo guarda en el registro existente (%s)", async (userAgent) => {
    jest.spyOn(navigator, "userAgent", "get").mockReturnValue(userAgent);
    const planilla = await abrirPlanilla();
    fireEvent.click(planilla.getByRole("button", { name: "No aplica", exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "Editar equipo Equipo prueba" }));
    const selector = screen.getByLabelText("Estado de registro de Equipo prueba");
    expect(selector).toHaveValue("no_aplica");
    fireEvent.change(selector, { target: { value: "normal" } });
    expect(screen.getByRole("button", { name: "Guardar equipo Equipo prueba" })).toBeInTheDocument();
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Guardar equipo Equipo prueba" })); });
    await waitFor(() => expect(modificarEquipo).toHaveBeenCalledWith(15, expect.objectContaining({ estado_registro: "normal", numero_serie: "", observacion_registro: "", armado_id: 8 })));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Guardar equipo Equipo prueba" })).not.toBeInTheDocument());
    expect(agregarEquipo).not.toHaveBeenCalled();
    expect(validarSerieEquipo).not.toHaveBeenCalled();
    expect(window.alert).not.toHaveBeenCalled();
    fireEvent.click(planilla.getByRole("button", { name: "Ver todo", exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "Editar equipo Equipo prueba" }));
    expect(screen.getByLabelText("Estado de registro de Equipo prueba")).toHaveValue("normal");
});

test("Cancelar restaura No aplica sin guardar y Pendiente requiere observacion", async () => {
    const planilla = await abrirPlanilla();
    fireEvent.click(screen.getByRole("button", { name: "Editar equipo Equipo prueba" }));
    fireEvent.change(screen.getByLabelText("Estado de registro de Equipo prueba"), { target: { value: "normal" } });
    await act(async () => { fireEvent.click(planilla.getByRole("button", { name: "Cancelar", exact: true })); });
    await waitFor(() => expect(screen.queryByLabelText("Estado de registro de Equipo prueba")).not.toBeInTheDocument());
    fireEvent.click(screen.getByRole("button", { name: "Editar equipo Equipo prueba" }));
    expect(screen.getByLabelText("Estado de registro de Equipo prueba")).toHaveValue("no_aplica");
    fireEvent.change(screen.getByLabelText("Estado de registro de Equipo prueba"), { target: { value: "pendiente" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Guardar equipo Equipo prueba" })); });
    expect(window.alert).toHaveBeenCalledWith(expect.stringContaining("observacion"));
    expect(modificarEquipo).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText("Observacion pendiente de Equipo prueba"), { target: { value: "Falta equipo" } });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "Guardar equipo Equipo prueba" })); });
    await waitFor(() => expect(modificarEquipo).toHaveBeenCalledWith(15, expect.objectContaining({ estado_registro: "pendiente", observacion_registro: "Falta equipo" })));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Guardar equipo Equipo prueba" })).not.toBeInTheDocument());
});

test("admin cierra un bulto abierto desde su detalle y conserva los demas", async () => {
    cargarArmados.mockImplementation(async (callback) => callback([{ ...armado, cajas_estado: { 'Caja 1': 'abierta', 'Caja 2': 'abierta' } }]));
    obtenerMovimientosArmado.mockResolvedValue([]);
    cerrarBultoArmadoAdmin.mockResolvedValue({ id_armado: 8, caja: 'Caja 1', estado: 'cerrada', cajas_estado: { 'Caja 1': 'cerrada', 'Caja 2': 'abierta' } });
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    render(<MemoryRouter><ArmadoTecnico /></MemoryRouter>);
    const opcion = await screen.findByRole('option', { name: 'Centro de prueba' });
    fireEvent.change(opcion.closest('select'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bultos', exact: true }));
    const cerrar = await screen.findByRole('button', { name: 'Cerrar Bulto 1' });
    const modal = cerrar.closest('.modal-content');
    expect(within(modal).getAllByText('Abierta', { exact: true })).toHaveLength(2);
    expect(screen.getByLabelText('0 de 2 bultos cerrados; 2 pendientes de cierre')).toHaveTextContent('0/2');
    await act(async () => { fireEvent.click(cerrar); });
    expect(cerrarBultoArmadoAdmin).toHaveBeenCalledWith(8, 'Caja 1');
    await waitFor(() => expect(within(modal).queryByRole('button', { name: 'Cerrar Bulto 1' })).not.toBeInTheDocument());
    expect(within(modal).getByRole('button', { name: 'Cerrar Bulto 2' })).toBeInTheDocument();
    expect(within(modal).getByText('Cerrada', { exact: true })).toBeInTheDocument();
    expect(within(modal).getByText('Abierta', { exact: true })).toBeInTheDocument();
    expect(screen.getByLabelText('1 de 2 bultos cerrados; 1 pendientes de cierre')).toHaveTextContent('1/2');
});

test("admin reabre y elimina un bulto vacio actualizando detalle y contador", async () => {
    cargarArmados.mockImplementation(async (callback) => callback([{ ...armado, total_cajas: 2, cajas_estado: { 'Caja 1': 'cerrada', 'Caja 2': 'abierta' } }]));
    obtenerMovimientosArmado.mockResolvedValue([]);
    abrirBultoArmadoAdmin.mockResolvedValue({ id_armado: 8, caja: 'Caja 1', estado: 'abierta', cajas_estado: { 'Caja 1': 'abierta', 'Caja 2': 'abierta' }, total_cajas: 2 });
    eliminarBultoArmadoAdmin.mockResolvedValue({ id_armado: 8, caja: 'Caja 1', eliminada: true, cajas_estado: { 'Caja 2': 'abierta' }, total_cajas: 1 });
    jest.spyOn(window, 'confirm').mockReturnValue(true);
    render(<MemoryRouter><ArmadoTecnico /></MemoryRouter>);
    const opcion = await screen.findByRole('option', { name: 'Centro de prueba' });
    fireEvent.change(opcion.closest('select'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('button', { name: 'Bultos', exact: true }));
    const reabrir = await screen.findByRole('button', { name: 'Reabrir Bulto 1' });
    const modal = reabrir.closest('.modal-content');
    expect(screen.getByLabelText('1 de 2 bultos cerrados; 1 pendientes de cierre')).toHaveTextContent('1/2');
    await act(async () => { fireEvent.click(reabrir); });
    expect(abrirBultoArmadoAdmin).toHaveBeenCalledWith(8, 'Caja 1');
    expect(within(modal).getByRole('button', { name: 'Cerrar Bulto 1' })).toBeInTheDocument();
    expect(screen.getByLabelText('0 de 2 bultos cerrados; 2 pendientes de cierre')).toHaveTextContent('0/2');
    await act(async () => { fireEvent.click(within(modal).getByRole('button', { name: 'Eliminar Bulto 1' })); });
    expect(eliminarBultoArmadoAdmin).toHaveBeenCalledWith(8, 'Caja 1');
    expect(within(modal).queryByText('Bulto 1', { exact: true })).not.toBeInTheDocument();
    expect(within(modal).getByText('Bulto 2', { exact: true })).toBeInTheDocument();
    expect(screen.getByLabelText('0 de 1 bultos cerrados; 1 pendientes de cierre')).toHaveTextContent('0/1');
});
