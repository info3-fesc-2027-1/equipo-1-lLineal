

import "./style.css";
import "./hero.css";
import "./hero.js";
import "./menu.js";

import { productos } from "./datos.js";
import { supabase, iniciarSesionAnonima } from "./supabase.js";

// ========================================
// ELEMENTOS DEL HTML
// ========================================

const formularioCliente = document.getElementById("form-cliente");
const mensajeCliente = document.getElementById("mensaje-cliente");
const catalogo = document.getElementById("catalogo");
const listaPedido = document.getElementById("lista-pedido");
const totalElemento = document.getElementById("total");
const btnVaciar = document.getElementById("btn-vaciar");
const buscador = document.getElementById("buscador");

// Lista de servicios agregados
let pedido = [];


// ========================================
// VALIDAR CLIENTE
// ========================================

function validarCliente(cliente) {

    let valido = true;

    function mostrarError(campo, mensaje) {
        const error = document.getElementById(`error-${campo}`);

        if (error) {
            error.textContent = mensaje;
        }

        if (mensaje !== "") {
            valido = false;
        }
    }

    // Nombre
    mostrarError(
        "nombre",
        cliente.nombre.trim() === ""
            ? "El nombre del cliente es obligatorio."
            : ""
    );

    // Teléfono
    mostrarError(
        "telefono",
        !/^\d{10}$/.test(cliente.telefono)
            ? "El teléfono debe contener exactamente 10 dígitos."
            : ""
    );

    // Placas
    mostrarError(
        "placas",
        cliente.placas.trim() === ""
            ? "Las placas son obligatorias."
            : ""
    );

    // Vehículo
    mostrarError(
        "vehiculo",
        cliente.vehiculo.trim() === ""
            ? "La marca y modelo del vehículo son obligatorios."
            : ""
    );

    // Fecha de recepción
    mostrarError(
        "fecharecibido",
        cliente.fecharecibido === ""
            ? "La fecha de recepción es obligatoria."
            : ""
    );

    // Fecha de entrega
    mostrarError(
        "fechaentrega",
        cliente.fechaentrega === ""
            ? "La fecha de entrega es obligatoria."
            : ""
    );

    // Comparar fechas
    if (
        cliente.fecharecibido &&
        cliente.fechaentrega &&
        cliente.fechaentrega < cliente.fecharecibido
    ) {
        mostrarError(
            "fechaentrega",
            "La fecha de entrega no puede ser anterior a la recepción."
        );
    }

    return valido;
}


// ========================================
// GUARDAR PEDIDO EN SUPABASE
// ========================================

async function guardarPedido(cliente) {

    // Calcular total
    const total = pedido.reduce(
        (suma, servicio) => suma + servicio.precio,
        0
    );

    // Crear pedido
    const nuevoPedido = {
        id: Date.now(),

        fechaRegistro: new Date().toLocaleDateString("es-MX"),

        cliente: cliente,

        servicios: pedido.map(servicio => ({
            id: servicio.id,
            nombre: servicio.nombre,
            categoria: servicio.categoria,
            precio: servicio.precio
        })),

        total: total,

        estado: "Pendiente"
    };

    // Iniciar sesión anónima
    await iniciarSesionAnonima();

    // Insertar pedido en Supabase
    const { data, error } = await supabase
        .from("pedidos_taller")
        .insert({
            id: nuevoPedido.id,
            pedido: nuevoPedido
        })
        .select("pedido")
        .single();

    if (error) {
        throw error;
    }

    return data.pedido;
}


// ========================================
// REGISTRAR CLIENTE Y PEDIDO
// ========================================

formularioCliente.addEventListener("submit", async function(evento) {

    evento.preventDefault();

    const datos = new FormData(formularioCliente);

    const cliente = {
        nombre: datos.get("nombre").trim(),
        telefono: datos.get("telefono").trim(),
        placas: datos.get("placas").trim().toUpperCase(),
        vehiculo: datos.get("vehiculo").trim(),
        fecharecibido: datos.get("fecharecibido"),
        fechaentrega: datos.get("fechaentrega"),
        observaciones: (datos.get("observaciones") || "").trim()
    };

    // Validar cliente
    const resultado = validarCliente(cliente);

    if (!resultado) {
        mensajeCliente.style.color = "#dc2626";
        mensajeCliente.textContent =
            "Revisa los campos marcados en rojo.";
        return;
    }

    // Comprobar servicios
    if (pedido.length === 0) {
        mensajeCliente.style.color = "#dc2626";
        mensajeCliente.textContent =
            "Debes agregar al menos un servicio al pedido.";
        return;
    }

    try {

        mensajeCliente.style.color = "#2563eb";
        mensajeCliente.textContent =
            "Guardando pedido en CHĒNOVA...";

        // Guardar en Supabase
        const nuevoPedido = await guardarPedido(cliente);

        console.log("Pedido guardado en Supabase:", nuevoPedido);

        // Limpiar formulario y carrito solamente si se guardó
        formularioCliente.reset();

        pedido = [];
        mostrarPedido();

        // Confirmación
        mensajeCliente.style.color = "#15803d";
        mensajeCliente.textContent =
            `Pedido #${nuevoPedido.id} registrado correctamente.`;

    } catch (error) {

        console.error("Error al guardar el pedido:", error);

        mensajeCliente.style.color = "#dc2626";
        mensajeCliente.textContent =
            "No se pudo guardar el pedido. Verifica tu conexión con Supabase e inténtalo nuevamente.";

    }

});


// ========================================
// LIMPIAR MENSAJE AL REINICIAR FORMULARIO
// ========================================

formularioCliente.addEventListener("reset", function() {
    mensajeCliente.textContent = "";

    document.querySelectorAll('[id^="error-"]').forEach(error => {
        error.textContent = "";
    });
});


// ========================================
// MOSTRAR PRODUCTOS
// ========================================

function mostrarProductos(lista) {

    catalogo.innerHTML = lista.map(p => `
        <div class="tarjeta-servicio">
            <div>
                <h2>${p.nombre}</h2>

                <p class="categoria">
                    Categoría: ${p.categoria.trim()}
                </p>

                <p class="precio">
                    $${p.precio.toFixed(2)}
                </p>
            </div>

            <button type="button" data-id="${p.id}">
                + Agregar
            </button>
        </div>
    `).join("");
}


// ========================================
// AGREGAR SERVICIOS AL PEDIDO
// ========================================

catalogo.addEventListener("click", function(evento) {

    const boton = evento.target.closest("[data-id]");

    if (!boton) return;

    const producto = productos.find(
        p => p.id === Number(boton.dataset.id)
    );

    if (producto) {
        pedido.push(producto);
        mostrarPedido();
    }

});


// ========================================
// MOSTRAR PEDIDO Y CALCULAR TOTAL
// ========================================

function mostrarPedido() {

    listaPedido.innerHTML = pedido.map((p, indice) => `
        <li class="flex justify-between items-center gap-2 mb-2">

            <span>
                ${p.nombre} - $${p.precio.toFixed(2)}
            </span>

            <button
                type="button"
                data-eliminar="${indice}">
                Quitar
            </button>

        </li>
    `).join("");

    const total = pedido.reduce(
        (suma, p) => suma + p.precio,
        0
    );

    totalElemento.textContent =
        `Total: $${total.toFixed(2)}`;
}


// ========================================
// QUITAR SERVICIOS
// ========================================

listaPedido.addEventListener("click", function(evento) {

    const boton = evento.target.closest("[data-eliminar]");

    if (!boton) return;

    pedido.splice(Number(boton.dataset.eliminar), 1);

    mostrarPedido();

});


// ========================================
// VACIAR PEDIDO
// ========================================

btnVaciar.addEventListener("click", function() {

    pedido = [];

    mostrarPedido();

});


// ========================================
// BUSCADOR DE SERVICIOS
// ========================================

buscador.addEventListener("input", () => {

    const texto = buscador.value.toLowerCase();

    const resultados = productos.filter(p =>
        p.nombre.toLowerCase().includes(texto)
    );

    mostrarProductos(resultados);

});


// ========================================
// INICIAR CATÁLOGO
// ========================================

mostrarProductos(productos);
mostrarPedido();


// ========================================
// VERIFICAR CONEXIÓN CON SUPABASE
// ========================================

iniciarSesionAnonima()
    .then(() => {
        console.log("CHĒNOVA conectado correctamente a Supabase.");
    })
    .catch(error => {
        console.error("Error de conexión con Supabase:", error);
    });
