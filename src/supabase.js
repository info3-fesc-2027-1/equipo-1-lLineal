
import { createClient } from "@supabase/supabase-js";

const URL = import.meta.env.VITE_SUPABASE_URL;

const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;

if (!URL || !KEY) {
    throw new Error("Faltan las credenciales de Supabase.");
}

export const supabase = createClient(URL, KEY);

// Crear una sesión anónima automáticamente
export async function iniciarSesionAnonima() {

    const { data: sesion, error: errorSesion } =
        await supabase.auth.getSession();

    if (errorSesion) {
        throw errorSesion;
    }

    if (sesion.session) {
        return sesion.session;
    }

    const { data, error } =
        await supabase.auth.signInAnonymously();

    if (error) {
        throw error;
    }

    console.log("CHĒNOVA conectado a Supabase.");

    return data.session;
}
