
import { estadosPermitidos, cambiarEstado } from "../logica.js";
import { supabase, iniciarSesionAnonima } from "./supabase.js";

import "./pedidos.css";
import "./menu.js";

// ========================================
// ELEMENTOS DEL HTML
// ========================================

const contenedor = document.getElementById("contenedor-pedidos");
const buscador = document.getElementById("buscador-pedidos");

// Pedidos almacenados temporalmente en memoria
let pedidosActuales = [];


// ========================================
// OBTENER PEDIDOS DE SUPABASE
// ========================================

async function obtenerPedidos() {

    try {

        await iniciarSesionAnonima();

        const { data, error } = await supabase
            .from("pedidos_taller")
            .select("id, pedido, created_at")
            .order("created_at", { ascending: false });

        if (error) {
            throw error;
        }

        // Extraer los pedidos de la columna JSONB
        pedidosActuales = data.map(fila => fila.pedido);

        return pedidosActuales;

    } catch (error) {

        console.error("Error al consultar pedidos:", error);

        contenedor.innerHTML = `
            <div class="pedido-vacio">
                <h2>Error al cargar expedientes</h2>
                <p>No se pudieron consultar los pedidos en Supabase.</p>
            </div>
        `;

        return [];
    }
}


// ========================================
// NORMALIZAR TEXTO PARA BÚSQUEDAS
// ========================================

function normalizar(texto) {

    return String(texto || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();

}


// ========================================
// ESCAPAR TEXTO NO CONFIABLE
// ========================================

function escapar(texto) {

    return String(texto ?? "").replace(/[&<>"']/g, caracter => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[caracter]);

}


// ========================================
// MOSTRAR EXPEDIENTES
// ========================================

function mostrarPedidos(lista = pedidosActuales) {

    if (lista.length === 0) {

        contenedor.innerHTML = `
            <div class="pedido-vacio">
                <h2>No se encontraron expedientes</h2>
                <p>Intenta buscar con otro nombre, vehículo o placas.</p>
            </div>
        `;

        return;
    }

    contenedor.innerHTML = lista.map(p => `

        <article class="ficha-pedido">

            <div class="encabezado-pedido">

                <div>
                    <h2>Expediente #${escapar(p.id)}</h2>
                    <p>Registrado: ${escapar(p.fechaRegistro)}</p>
                </div>

                ${selectorEstado(p)}

            </div>

            <hr>

            <h3>Datos del cliente</h3>

            <div class="datos-pedido">

                <p><strong>Nombre:</strong> ${escapar(p.cliente.nombre)}</p>

                <p><strong>Teléfono:</strong> ${escapar(p.cliente.telefono)}</p>

                <p><strong>Vehículo:</strong> ${escapar(p.cliente.vehiculo)}</p>

                <p><strong>Placas:</strong> ${escapar(p.cliente.placas)}</p>

                <p><strong>Fecha recibido:</strong> ${escapar(p.cliente.fecharecibido)}</p>

                <p><strong>Fecha entrega:</strong> ${escapar(p.cliente.fechaentrega)}</p>

                <p>
                    <strong>Observaciones:</strong>
                    ${escapar(p.cliente.observaciones || "Sin observaciones")}
                </p>

            </div>

            <hr>

            <h3>Servicios solicitados</h3>

            <ul class="servicios-pedido">

                ${(p.servicios || []).map(s => `
                    <li>
                        <span>${escapar(s.nombre)}</span>
                        <strong>$${Number(s.precio).toFixed(2)}</strong>
                    </li>
                `).join("")}

            </ul>

            <div class="total-pedido">
                Total: $${Number(p.total).toFixed(2)}
            </div>

            <button
                type="button"
                class="btn-eliminar-pedido"
                data-eliminar="${escapar(p.id)}"
            >
                Eliminar expediente
            </button>

        </article>

    `).join("");

}


// ========================================
// BUSCADOR
// ========================================

function filtrarPedidos() {

    const texto = normalizar(buscador.value);

    const resultados = pedidosActuales.filter(p => {

        const nombre = normalizar(p.cliente.nombre);
        const vehiculo = normalizar(p.cliente.vehiculo);
        const placas = normalizar(p.cliente.placas);
        const telefono = normalizar(p.cliente.telefono);

        return (
            nombre.includes(texto) ||
            vehiculo.includes(texto) ||
            placas.includes(texto) ||
            telefono.includes(texto)
        );

    });

    mostrarPedidos(resultados);

}

buscador.addEventListener("input", filtrarPedidos);


// ========================================
// CAMBIAR ESTADO EN SUPABASE
// ========================================

contenedor.addEventListener("change", async function(evento) {

    const selector = evento.target.closest("[data-estado]");

    if (!selector) return;

    const id = Number(selector.dataset.estado);

    const pedidoOriginal = pedidosActuales.find(p => p.id === id);

    if (!pedidoOriginal) return;

    // Validar transición del estado
    const resultado = cambiarEstado(
        pedidoOriginal,
        selector.value
    );

    if (!resultado.ok) {

        alert(resultado.error);

        mostrarPedidos();

        return;
    }

    try {

        selector.disabled = true;

        await iniciarSesionAnonima();

        const { error } = await supabase
            .from("pedidos_taller")
            .update({
                pedido: resultado.pedido
            })
            .eq("id", id);

        if (error) {
            throw error;
        }

        // Actualizar memoria después de guardar correctamente
        const posicion = pedidosActuales.findIndex(p => p.id === id);

        if (posicion !== -1) {
            pedidosActuales[posicion] = resultado.pedido;
        }

        console.log("Estado actualizado en Supabase:", resultado.pedido);

        filtrarPedidos();

    } catch (error) {

        console.error("Error al cambiar estado:", error);

        alert("No se pudo actualizar el estado en Supabase.");

        mostrarPedidos();

    }

});


// ========================================
// ELIMINAR EXPEDIENTE EN SUPABASE
// ========================================

contenedor.addEventListener("click", async function(evento) {

    const boton = evento.target.closest("[data-eliminar]");

    if (!boton) return;

    const id = Number(boton.dataset.eliminar);

    const confirmar = confirm(
        `¿Estás seguro de eliminar el expediente #${id}?`
    );

    if (!confirmar) return;

    try {

        boton.disabled = true;

        await iniciarSesionAnonima();

        const { error } = await supabase
            .from("pedidos_taller")
            .delete()
            .eq("id", id);

        if (error) {
            throw error;
        }

        // Quitar de la memoria después de eliminarlo
        pedidosActuales = pedidosActuales.filter(p => p.id !== id);

        console.log("Expediente eliminado:", id);

        filtrarPedidos();

    } catch (error) {

        console.error("Error al eliminar expediente:", error);

        alert("No se pudo eliminar el expediente.");

        boton.disabled = false;

    }

});


// ========================================
// SELECTOR DE ESTADOS
// ========================================

function selectorEstado(p) {

    const actual = p.estado || "Pendiente";

    const siguientes = estadosPermitidos(actual);

    const opciones = [actual, ...siguientes]
        .map(e => `
            <option
                value="${escapar(e)}"
                ${e === actual ? "selected" : ""}
            >
                ${escapar(e)}
            </option>
        `)
        .join("");

    return `
        <select
            class="estado-pedido"
            data-estado="${escapar(p.id)}"
            ${siguientes.length === 0 ? "disabled" : ""}
        >
            ${opciones}
        </select>
    `;

}


// ========================================
// INICIAR LISTADO
// ========================================

async function iniciarPedidos() {

    contenedor.innerHTML = `
        <div class="pedido-vacio">
            <h2>Cargando expedientes...</h2>
        </div>
    `;

    await obtenerPedidos();

    mostrarPedidos();

}

iniciarPedidos();
