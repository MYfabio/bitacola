/** S'executa un cop en arrencar el servidor: valida l'entorn abans d'atendre cap petició. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { comprovaEntornEnArrencar } = await import("@/lib/env");
    comprovaEntornEnArrencar();
  }
}
