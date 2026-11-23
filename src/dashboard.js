
import "./dashboard.css";
import { supabase, iniciarSesionAnonima } from "./supabase.js";

// ======================================
// CHĒNOVA - DASHBOARD ADMINISTRATIVO
// ======================================

let pedidosActuales = [];
let cargandoDashboard = false;

// ======================================
// LEER PEDIDOS DE SUPABASE
// ======================================

async function obtenerPedidos() {

    await iniciarSesionAnonima();

    const { data, error } = await supabase
        .from("pedidos_taller")
        .select("id, pedido, created_at")
        .order("created_at", { ascending: false });

    if (error) {
        throw error;
    }

    return data.map(fila => fila.pedido);
}

// ======================================
// UTILIDADES
// ======================================

function elemento(id) {
    return document.getElementById(id);
}

function mostrar(id, valor) {
    const el = elemento(id);

    if (el) {
        el.textContent = valor;
    }
}

function moneda(cantidad) {
    return Number(cantidad || 0).toLocaleString("es-MX", {
        style: "currency",
        currency: "MXN"
    });
}

function normalizarEstado(estado) {
    return String(estado || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[\s-]+/g, "_")
        .trim();
}

// ======================================
// CLASIFICAR ESTADOS
// ======================================

function esPendiente(estado) {
    return [
        "pendiente",
        "registrado",
        "registrada"
    ].includes(normalizarEstado(estado));
}

function esProceso(estado) {
    return [
        "en_proceso",
        "en_preparacion",
        "preparacion"
    ].includes(normalizarEstado(estado));
}

function esFinalizado(estado) {
    return [
        "finalizado",
        "finalizada",
        "listo",
        "lista",
        "entregado",
        "entregada"
    ].includes(normalizarEstado(estado));
}

// ======================================
// OBTENER TOTAL DEL PEDIDO
// ======================================

function obtenerTotal(pedido) {

    if (
        pedido.total !== undefined &&
        pedido.total !== null &&
        pedido.total !== ""
    ) {
        return Number(pedido.total) || 0;
    }

    return (pedido.servicios || []).reduce((suma, servicio) => {

        if (typeof servicio === "string") return suma;

        return suma + Number(servicio.precio || 0);

    }, 0);
}

// ======================================
// FECHA ACTUAL
// ======================================

function actualizarFecha() {

    mostrar(
        "fecha-actual",
        new Date().toLocaleDateString("es-MX", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric"
        })
    );

}

// ======================================
// OBTENER FECHA DE ENTREGA
// ======================================

function obtenerFechaEntrega(pedido) {

    return (
        pedido.cliente?.fechaentrega ||
        pedido.cliente?.fechaEntrega ||
        pedido.fecha_entrega ||
        pedido.fechaEntrega ||
        ""
    );
}

// ======================================
// CONVERTIR FECHA
// ======================================

function convertirFecha(fechaTexto) {

    if (!fechaTexto) return null;

    const texto = String(fechaTexto).trim();

    // Formato DD-MM-AAAA o DD/MM/AAAA
    const partes = texto.match(
        /^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/
    );

    if (partes) {

        const dia = Number(partes[1]);
        const mes = Number(partes[2]);
        const anio = Number(partes[3]);

        const fecha = new Date(anio, mes - 1, dia);

        // Validar que la fecha sea correcta
        if (
            fecha.getFullYear() !== anio ||
            fecha.getMonth() !== mes - 1 ||
            fecha.getDate() !== dia
        ) {
            return null;
        }

        return fecha;
    }

    // Formato AAAA-MM-DD
    const iso = texto.match(
        /^(\d{4})-(\d{1,2})-(\d{1,2})$/
    );

    if (iso) {

        const anio = Number(iso[1]);
        const mes = Number(iso[2]);
        const dia = Number(iso[3]);

        const fecha = new Date(anio, mes - 1, dia);

        if (
            fecha.getFullYear() !== anio ||
            fecha.getMonth() !== mes - 1 ||
            fecha.getDate() !== dia
        ) {
            return null;
        }

        return fecha;
    }

    return null;
}

// ======================================
// SEGUIMIENTO DE ENTREGAS
// ======================================

function actualizarEntregas(pedidos) {

    const tabla = elemento("tabla-entregas");

    if (!tabla) return;

    const ahora = new Date();

    const hoy = new Date(
        ahora.getFullYear(),
        ahora.getMonth(),
        ahora.getDate()
    );

    const entregas = pedidos

        .filter(pedido =>
            !esFinalizado(pedido.estado) &&
            obtenerFechaEntrega(pedido)
        )

        .map(pedido => {

            const fecha = convertirFecha(
                obtenerFechaEntrega(pedido)
            );

            if (!fecha) return null;

            const diferencia = Math.round(
                (fecha - hoy) / 86400000
            );

            return {
                pedido,
                fecha,
                diferencia
            };

        })

        .filter(Boolean)

        .sort((a, b) => a.fecha - b.fecha);

    const vencidas = entregas.filter(
        e => e.diferencia < 0
    );

    mostrar("total-entregas-pendientes", entregas.length);
    mostrar("total-entregas-vencidas", vencidas.length);

    tabla.innerHTML = "";

    if (entregas.length === 0) {

        tabla.innerHTML = `
            <tr>
                <td colspan="6">
                    No hay pedidos pendientes con fecha de entrega registrada.
                </td>
            </tr>
        `;

        return;
    }

    entregas.forEach(({ pedido, fecha, diferencia }) => {

        const fila = document.createElement("tr");

        const fechaFormateada = fecha.toLocaleDateString(
            "es-MX",
            {
                day: "2-digit",
                month: "short",
                year: "numeric"
            }
        );

        let tiempo = "";
        let clase = "";

        if (diferencia < 0) {

            tiempo = `Vencido hace ${Math.abs(diferencia)} días`;
            clase = "entrega-vencida";

        } else if (diferencia === 0) {

            tiempo = "Entregar hoy";
            clase = "entrega-hoy";

        } else if (diferencia === 1) {

            tiempo = "Falta 1 día";
            clase = "entrega-proxima";

        } else {

            tiempo = `Faltan ${diferencia} días`;
            clase = "entrega-normal";

        }

        const datos = [
            pedido.id ?? "Sin ID",
            pedido.cliente?.nombre || "Sin nombre",
            pedido.cliente?.vehiculo || "Sin vehículo",
            fechaFormateada,
            pedido.estado || "Sin estado",
            tiempo
        ];

        datos.forEach((dato, indice) => {

            const celda = document.createElement("td");

            celda.textContent = dato;

            if (indice === 5) {
                celda.classList.add(clase);
            }

            fila.appendChild(celda);

        });

        tabla.appendChild(fila);

    });

}

// ======================================
// SERVICIO MÁS SOLICITADO
// ======================================

function actualizarServicioPopular(pedidos) {

    const servicios = {};

    pedidos.forEach(pedido => {

        (pedido.servicios || []).forEach(servicio => {

            const nombre = typeof servicio === "string"
                ? servicio
                : servicio.nombre;

            if (!nombre) return;

            servicios[nombre] = (servicios[nombre] || 0) + 1;

        });

    });

    const popular = Object.entries(servicios)
        .sort((a, b) => b[1] - a[1])[0];

    mostrar(
        "servicio-popular",
        popular ? popular[0] : "Sin información"
    );

    mostrar(
        "cantidad-servicio",
        popular
            ? `${popular[1]} veces solicitado`
            : "0 servicios registrados"
    );

}

// ======================================
// PEDIDOS RECIENTES
// ======================================

function actualizarRecientes(pedidos) {

    const tabla = elemento("tabla-recientes");

    if (!tabla) return;

    tabla.innerHTML = "";

    const recientes = [...pedidos]
        .sort((a, b) => Number(b.id) - Number(a.id))
        .slice(0, 5);

    if (recientes.length === 0) {

        tabla.innerHTML = `
            <tr>
                <td colspan="5">
                    Todavía no hay pedidos registrados.
                </td>
            </tr>
        `;

        return;
    }

    recientes.forEach(pedido => {

        const fila = document.createElement("tr");

        const datos = [
            pedido.id ?? "Sin ID",
            pedido.cliente?.nombre || "Sin nombre",
            pedido.cliente?.vehiculo || "Sin vehículo",
            moneda(obtenerTotal(pedido)),
            pedido.estado || "Sin estado"
        ];

        datos.forEach(dato => {

            const celda = document.createElement("td");

            celda.textContent = dato;

            fila.appendChild(celda);

        });

        tabla.appendChild(fila);

    });

}

// ======================================
// ACTUALIZAR TODO EL DASHBOARD
// ======================================

async function actualizarDashboard() {

    if (cargandoDashboard) return;

    cargandoDashboard = true;

    try {

        const pedidos = await obtenerPedidos();

        pedidosActuales = pedidos;

        console.log("Pedidos recuperados de Supabase:", pedidos);

        // ESTADÍSTICAS

        const pendientes = pedidos.filter(
            p => esPendiente(p.estado)
        );

        const proceso = pedidos.filter(
            p => esProceso(p.estado)
        );

        const finalizados = pedidos.filter(
            p => esFinalizado(p.estado)
        );

        // FINANZAS

        const valorTotal = pedidos.reduce(
            (suma, p) => suma + obtenerTotal(p),
            0
        );

        const valorFinalizado = finalizados.reduce(
            (suma, p) => suma + obtenerTotal(p),
            0
        );

        // MOSTRAR RESULTADOS

        mostrar("total-pedidos", pedidos.length);

        mostrar("pedidos-pendientes", pendientes.length);

        mostrar("pedidos-proceso", proceso.length);

        mostrar("pedidos-finalizados", finalizados.length);

        mostrar("valor-pedidos", moneda(valorTotal));

        mostrar("ingresos-finalizados", moneda(valorFinalizado));

        // ACTUALIZAR RESTO DEL DASHBOARD

        actualizarEntregas(pedidos);

        actualizarServicioPopular(pedidos);

        actualizarRecientes(pedidos);

        console.log("Dashboard actualizado correctamente.");

    } catch (error) {

        console.error("Error al cargar el dashboard:", error);

        mostrar("total-pedidos", "Error");
        mostrar("pedidos-pendientes", "Error");
        mostrar("pedidos-proceso", "Error");
        mostrar("pedidos-finalizados", "Error");

    } finally {

        cargandoDashboard = false;

    }

}

// ======================================
// INICIAR DASHBOARD
// ======================================

actualizarFecha();

actualizarDashboard();

// Actualizar al volver a esta ventana

window.addEventListener("focus", () => {
    actualizarDashboard();
});

window.addEventListener("pageshow", () => {
    actualizarDashboard();
});

// Actualización periódica para reflejar cambios
// realizados en otras páginas de CHĒNOVA.

setInterval(() => {
    actualizarDashboard();
}, 15000);
