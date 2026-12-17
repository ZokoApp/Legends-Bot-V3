/* ============================================================
   brand.js — TODO lo que se cambia sin tocar el resto.

   Colores, nombre, logo, empresas y tarjetas. Editás acá, guardás
   y desplegás: ni index.html ni app.js necesitan cambios.
   ============================================================ */

window.BRAND = {

  /* ---------- identidad ---------- */
  nombre:   "Legends Bot",
  tagline:  "Consultas Andes en segundos",
  logo:     "icons/icon-192.png",
  pie:      "Legends Bot · Sistema interno",

  /* ---------- colores ----------
     Con cambiar "acento" y "acento2" ya cambia el aire de toda la app:
     botones, bordes, brillos y el fondo animado salen de ahí. */
  colores: {
    fondo:    "#0A121C",
    superficie: "#131F2E",
    linea:    "#25374B",
    texto:    "#EDF2F7",
    apagado:  "#8298AE",
    acento:   "#31C08A",
    acento2:  "#4FD3A0",
    tinta:    "#04231A",   // texto sobre el acento
    peligro:  "#F2635A"
  },

  /* true = fondo con luces que se mueven despacio.
     false = fondo plano, para equipos lentos. */
  fondoAnimado: true,

  /* ---------- empresas ----------
     El id es lo que viaja al worker y tiene que coincidir con la
     marca que figura en Andes. */
  empresas: [
    {
      id: "VTR", nombre: "VTR", color: "#31C08A",
      /* tema: viste la app entera cuando se elige esta empresa.
         acento  → botones, bordes, brillos
         tinta   → el texto que va ENCIMA del acento (tiene que contrastar)
         aurora  → las tres luces del fondo
         paleta  → un color por tarjeta, en el orden de "acciones" */
      tema: {
        acento: "#31C08A", acento2: "#4FD3A0", tinta: "#04231A",
        aurora: ["#31C08A", "#4CA8F5", "#C08AF5"],
        paleta: ["#31C08A", "#4CA8F5", "#C08AF5", "#F5B04A"]
      }
    },
    {
      id: "CLARO", nombre: "Claro", color: "#F2635A",
      tema: {
        acento: "#F2635A", acento2: "#FF8C81", tinta: "#2B0906",
        aurora: ["#F2635A", "#F59B4A", "#D45AA8"],
        paleta: ["#F2635A", "#F59B4A", "#D45AA8", "#F5C84A"]
      }
    }
  ],

  /* ---------- qué se puede consultar ----------
     "modo" es el que entiende app.js. "icono" es una de las figuras
     del sprite de index.html: plata, tubo, calendario, recibo.

     "campos" es lo que pide la ficha al tocar la tarjeta: el rótulo y
     el ejemplo se cambian acá, sin tocar app.js.
       id      → m_rut, m_address o m_comuna (son los que viajan)
       teclado → "numeric" abre el teclado de números en el celular */
  acciones: [
    { modo: "validacion",   titulo: "Estado de venta", sub: "Por RUT del cliente",
      icono: "plata",      color: "#31C08A",
      campos: [ { id: "m_rut", etiqueta: "RUT del cliente", ejemplo: "18815271-6" } ] },

    { modo: "factibilidad", titulo: "Factibilidad",    sub: "Por dirección",
      icono: "tubo",       color: "#4CA8F5",
      campos: [ { id: "m_address", etiqueta: "Dirección", ejemplo: "Valle del Maipo 2549" },
                { id: "m_comuna",  etiqueta: "Comuna",    ejemplo: "Curicó" } ] },

    { modo: "agenda",       titulo: "Agenda",          sub: "Visita técnica",
      icono: "calendario", color: "#C08AF5",
      campos: [ { id: "m_rut", etiqueta: "RUT del cliente", ejemplo: "18815271-6" } ] },

    /* Boleta NO se busca por RUT: se busca por el número de cuenta. */
    { modo: "boleta",       titulo: "Boleta",          sub: "Por N° de cuenta",
      icono: "recibo",     color: "#F5B04A",
      campos: [ { id: "m_rut", etiqueta: "Número de cuenta",
                  ejemplo: "285112111698", teclado: "numeric" } ] }
  ],

  /* ---------- el aviso al terminar ----------
     Para apoyar el celular y seguir hablando con el cliente en vez de
     mirar la pantalla de carga. La notificación del navegador aparece
     solo si la app quedó en segundo plano; si la estás mirando, no
     molesta. Poné activo:false para apagar todo. */
  avisos: {
    activo: true,
    vibrar: true,
    sonido: true
  },

  /* ---------- el arranque ----------
     La secuencia que corre una sola vez, al entrar desde el login.
     activo:false la saltea; duracion en milisegundos. Se puede saltear
     tocando la pantalla. */
  arranque: {
    activo: true,
    duracion: 2600,
    lineas: [
      "Sesión verificada",
      "Enlazando con Andes",
      "Cargando consultas",
      "Sistema listo"
    ]
  },

  /* ---------- la espera ----------
     La consulta tarda entre 10 y 20 segundos. Mostrar en qué anda,
     en vez de una rueda muda, hace la espera mucho más llevadera.
     "seg" es a los cuántos segundos aparece cada paso. */
  pasos: [
    { seg: 0,  txt: "Enviando la consulta" },
    { seg: 3,  txt: "Entrando a Andes" },
    { seg: 7,  txt: "Buscando los datos" },
    { seg: 14, txt: "Sacando la captura" },
    { seg: 20, txt: "Casi listo…" }
  ]
};
