
// =========================
// CONFIG
// =========================
const API = "https://railway-up-production-c881.up.railway.app";

let lastImageUrl = "";
let lastTextResult = "";
let currentNoteIndex = null;

// =========================
// RUT CHILENO
// =========================
/* El último carácter del RUT no es un número cualquiera: sale de una
   cuenta sobre los otros dígitos (módulo 11). Así que un RUT mal
   tipeado se puede detectar acá mismo, sin mandar nada — y sin que el
   usuario espere veinte segundos para que Andes le diga que no existe. */
function limpiarRut(v) {
  return String(v || "").replace(/[^0-9kK]/g, "").toUpperCase();
}

function digitoRut(cuerpo) {
  let suma = 0, mul = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * mul;
    mul = mul === 7 ? 2 : mul + 1;
  }
  const r = 11 - (suma % 11);
  return r === 11 ? "0" : r === 10 ? "K" : String(r);
}

function rutValido(v) {
  const s = limpiarRut(v);
  if (!/^\d{7,8}[0-9K]$/.test(s)) return false;
  return digitoRut(s.slice(0, -1)) === s.slice(-1);
}

/* 183298569 → 18.329.856-9, mientras se escribe. */
function formatearRut(v) {
  const s = limpiarRut(v);
  if (s.length < 2) return s;
  const cuerpo = s.slice(0, -1), dv = s.slice(-1);
  return cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, ".") + "-" + dv;
}

// =========================
// AVISO AL TERMINAR
// =========================
/* Para poder apoyar el celular y seguir hablando con el cliente en vez
   de mirar la pantalla de carga. Tres cosas a la vez, porque ninguna
   funciona siempre: vibración (celular), sonido (escritorio) y
   notificación del navegador (solo si la pestaña está en segundo
   plano, para no molestar si ya la estás mirando). */
let audioCtx = null;

function prepararAvisos() {
  /* El navegador solo deja crear audio y pedir permisos dentro de un
     gesto del usuario: por eso esto se llama al tocar «Consultar», no
     al cargar la página. */
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === "suspended") audioCtx.resume();
  } catch (e) { }
  try {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission();
    }
  } catch (e) { }
}

function sonar(esError) {
  const cfg = (window.BRAND || {}).avisos || {};
  if (cfg.sonido === false || !audioCtx) return;
  try {
    const notas = esError ? [[392, 0], [294, 0.15]] : [[659, 0], [880, 0.13]];
    notas.forEach(par => {
      const f = par[0], t = par[1];
      const o = audioCtx.createOscillator(), g = audioCtx.createGain();
      const ahora = audioCtx.currentTime + t;
      o.type = "sine";
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, ahora);
      g.gain.exponentialRampToValueAtTime(0.10, ahora + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ahora + 0.20);
      o.connect(g); g.connect(audioCtx.destination);
      o.start(ahora); o.stop(ahora + 0.22);
    });
  } catch (e) { }
}

function avisar(titulo, texto, esError) {
  const cfg = (window.BRAND || {}).avisos || {};
  if (cfg.activo === false) return;

  if (cfg.vibrar !== false) {
    try { if (navigator.vibrate) navigator.vibrate(esError ? [130, 90, 130] : [55, 45, 110]); }
    catch (e) { }
  }
  sonar(esError);

  try {
    if ("Notification" in window && Notification.permission === "granted" && document.hidden) {
      const n = new Notification(titulo, {
        body: String(texto || "").replace(/\s+/g, " ").trim().slice(0, 120),
        icon: "icons/icon-192.png",
        tag: "legends-bot"
      });
      n.onclick = () => { try { window.focus(); n.close(); } catch (e) { } };
    }
  } catch (e) { }
}

// =========================
// HISTORIAL
// =========================
function getHistory() {
  return JSON.parse(localStorage.getItem("legends_history") || "[]");
}

function saveHistory(item) {
  const history = getHistory();
  history.unshift(item);
  if (history.length > 30) history.pop();
  localStorage.setItem("legends_history", JSON.stringify(history));
}

function updateHistory(history) {
  localStorage.setItem("legends_history", JSON.stringify(history));
}

function openHistory() {
  const list = document.getElementById("historyList");
  const history = getHistory();
  list.innerHTML = "";

  if (history.length === 0) {
    list.innerHTML = '<div class="vacio"><svg><use href="#i-vacio"/></svg>' +
                     '<div>Todavía no hiciste ninguna consulta</div></div>';
    document.getElementById("historyModal").style.display = "flex";
    return;
  }

  const nombres = { validacion:"Estado de venta", factibilidad:"Factibilidad",
                    agenda:"Agenda", boleta:"Boleta · cuenta" };

  history.forEach((h, i) => {
    const div = document.createElement("div");
    div.className = "hist";
    const dato = h.datos.rut || [h.datos.direccion, h.datos.comuna].filter(Boolean).join(" · ");
    div.innerHTML =
      '<div class="hist-top">' +
        '<span class="hist-modo">' + (nombres[h.modo] || h.modo) + '</span>' +
        '<span class="hist-fecha">' + h.fecha + '</span>' +
      '</div>' +
      '<div class="hist-dato">' + (dato || "—") + '</div>' +
      (h.nota ? '<div class="hist-nota">' + h.nota + '</div>' : '') +
      '<div class="hist-btns">' +
        '<button onclick="viewHistory(' + i + ')">Ver</button>' +
        '<button onclick="repeatHistory(' + i + ')">Repetir</button>' +
        '<button onclick="editNote(' + i + ')">Nota</button>' +
      '</div>';
    list.appendChild(div);
  });

  document.getElementById("historyModal").style.display = "flex";
}

function closeHistory() {
  document.getElementById("historyModal").style.display = "none";
}

/* Al mirar una consulta vieja se cierra el historial —si no, queda
   tapando el resultado— y se recuerda para volver ahí al cerrar. */
let volverAlHistorial = false;

function viewHistory(i) {
  const h = getHistory()[i];
  volverAlHistorial = true;
  closeHistory();
  openResultModal(h.resultado, h.imagen);
}

/* ANTES esto solo rellenaba los campos y cerraba el historial: había
   que buscar el botón y tocarlo igual. «Repetir» ahora repite. */
function repeatHistory(i) {
  volverAlHistorial = false;
  const h = getHistory()[i];
  const sel = document.getElementById("company");
  sel.value = h.datos.company;
  // los botones de empresa escuchan "change": sin esto quedan marcando la otra
  sel.dispatchEvent(new Event("change"));
  document.getElementById("mode").value = h.modo;
  document.getElementById("address").value = h.datos.direccion || "";
  document.getElementById("comuna").value = h.datos.comuna || "";
  document.getElementById("rut").value = h.datos.rut || "";
  closeHistory();
  prepararAvisos();
  document.getElementById("btnRun").click();
}

/* Los últimos valores usados en este modo, sin repetidos. Salen del
   historial que ya guardamos, así que no hay nada nuevo que mantener. */
function recientesDe(modo) {
  const vistos = {}, salida = [];
  getHistory().forEach(h => {
    if (h.modo !== modo) return;
    const d = h.datos || {};
    const clave = modo === "factibilidad"
      ? [d.direccion, d.comuna].filter(Boolean).join(" · ")
      : String(d.rut || "").trim();
    if (!clave || vistos[clave.toUpperCase()]) return;
    vistos[clave.toUpperCase()] = true;
    salida.push({ etiqueta: clave, datos: d });
  });
  return salida.slice(0, 5);
}

// =========================
// NOTAS
// =========================
function editNote(i) {
  const history = getHistory();
  currentNoteIndex = i;
  document.getElementById("noteText").value = history[i].nota || "";
  document.getElementById("noteModal").style.display = "flex";
}

function saveNote() {
  const history = getHistory();
  history[currentNoteIndex].nota = document.getElementById("noteText").value.trim();
  updateHistory(history);
  closeNote();
  openHistory();
}

function closeNote() {
  document.getElementById("noteModal").style.display = "none";
}

// =========================
// MODAL RESULTADO
// =========================
function openResultModal(text, imageUrl) {
  lastTextResult = text || "";
  lastImageUrl = imageUrl || "";

  const modalText = document.getElementById("modalText");

  // El link puede venir solo o al final de los datos. Se lo separa para
  // mostrar las dos cosas: antes, si el texto empezaba con http, el
  // botón reemplazaba todo y los datos del RUT no se veían.
  let link = "";
  const resto = [];
  lastTextResult.split("\n").forEach(ln => {
    const t = ln.trim();
    if (!link && /^https?:\/\/\S+$/i.test(t)) link = t;
    else resto.push(ln);
  });

  modalText.innerHTML = "";

  const cuerpo = resto.join("\n").replace(/\n{3,}/g, "\n\n").trim();
  if (cuerpo) {
    const pre = document.createElement("pre");
    pre.textContent = cuerpo;
    pre.style.cssText = "margin:0;white-space:pre-wrap;word-break:break-word;font:inherit";
    modalText.appendChild(pre);
  }

  if (link) {
    const caja = document.createElement("div");
    caja.style.cssText = "text-align:center;margin-top:14px";
    const a = document.createElement("a");
    a.href = link;
    a.target = "_blank";
    a.rel = "noopener";
    a.textContent = "🔎 Ver boleta";
    a.style.cssText = "display:inline-block;padding:13px 22px;border-radius:13px;" +
      "background:linear-gradient(135deg,var(--brand2),var(--brand));color:var(--ink);" +
      "text-decoration:none;font-weight:650;" +
      "box-shadow:0 10px 24px -12px color-mix(in srgb,var(--brand) 85%,transparent)";
    caja.appendChild(a);
    modalText.appendChild(caja);
  }

  const img = document.getElementById("modalImg");
  const env = document.getElementById("imgEnvoltorio");
  if (lastImageUrl) {
    img.src = lastImageUrl;
    if (env) env.hidden = false;
  } else {
    img.removeAttribute("src");
    if (env) env.hidden = true;
  }

  document.getElementById("resultModal").style.display = "flex";
}

function closeResultModal() {
  document.getElementById("resultModal").style.display = "none";
  if (typeof cerrarVisor === "function") cerrarVisor();
  if (volverAlHistorial) { volverAlHistorial = false; openHistory(); }
}

function shareWhatsApp() {
  let msg = lastTextResult;
  if (lastImageUrl) msg += "\n\n📸 " + lastImageUrl;
  window.open("https://wa.me/?text=" + encodeURIComponent(msg), "_blank");
}

async function downloadPDF() {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF();
  const lines = pdf.splitTextToSize(lastTextResult, 180);
  pdf.text(lines, 10, 10);
  let y = 10 + lines.length * 6 + 10;

  if (lastImageUrl) {
    const imgData = await fetch(lastImageUrl)
      .then(r => r.blob())
      .then(b => new Promise(res => {
        const reader = new FileReader();
        reader.onload = () => res(reader.result);
        reader.readAsDataURL(b);
      }));
    pdf.addImage(imgData, "PNG", 10, y, 180, 100);
  }

  pdf.save("resultado_legends_bot.pdf");
}

// =========================
// UTILS
// =========================
function sleep(ms) {
  return new Promise(res => setTimeout(res, ms));
}

function setStatus(text) {
  statusText.textContent = text;
}

// =========================
// LIMPIAR
// =========================
btnClear.addEventListener("click", () => {
  setStatus("🟢 Conectado a Legends Bot");
});

// =========================
// EJECUTAR
// =========================
btnRun.addEventListener("click", async () => {

  const companyValue = document.getElementById("company").value;
  const modeValue = document.getElementById("mode").value;
  const direccionValue = document.getElementById("address").value.trim();
  const comunaValue = document.getElementById("comuna").value.trim();
  const rutValue = document.getElementById("rut").value.trim();

  // consulta nueva: al cerrar el resultado no hay historial al que volver
  volverAlHistorial = false;

  setStatus("⏳ Enviando consulta a Legends…");
  showWorkMode();

  try {
    let pollUrl = null;
    let fueProgramada = false;

    if (modeValue === "boleta") {
      if (!rutValue) {
        hideWorkMode();
        return setStatus("🔴 Falta el N° de cuenta");
      }

      // "rut" se mantiene por compatibilidad con la API; "cuenta" es lo
      // que el worker usa de verdad para esta consulta.
      const start = await fetch(`${API}/boleta`, {
        method: "POST",
        headers: {"Content-Type":"application/json"},
        body: JSON.stringify({ rut: rutValue, cuenta: rutValue, company: companyValue,
                               email: user.email, correrA: horaProgramada })
      });

      if (!start.ok) {
        hideWorkMode();
        return openResultModal("Backend no tiene /boleta implementado", "");
      }

      const data = await start.json();
      fueProgramada = !!data.programada;
      pollUrl = `${API}/boleta/${data.jobId}`;
    }
    // =========================
// FACTIBILIDAD TÉCNICA
// =========================
if (modeValue === "factibilidad") {
  if (!direccionValue || !comunaValue) {
    hideWorkMode();
    return setStatus("🔴 Falta dirección o comuna");
  }

  const start = await fetch(`${API}/factibilidad`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
  direccion: direccionValue,
  comuna: comunaValue,
  company: companyValue,
  email: user.email,
  correrA: horaProgramada
})
  });

  if (!start.ok) {
    hideWorkMode();
    return openResultModal("Backend no tiene /factibilidad implementado", "");
  }

  const data = await start.json();
  fueProgramada = !!data.programada;
  pollUrl = `${API}/factibilidad/${data.jobId}`;
}

    // =========================
// AGENDA
// =========================
if (modeValue === "agenda") {
  if (!rutValue) {
    hideWorkMode();
    return setStatus("🔴 Falta el RUT");
  }

  const start = await fetch(`${API}/agenda`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
  rut: rutValue,
  company: companyValue,
  email: user.email,
  correrA: horaProgramada
})
  });

  if (!start.ok) {
    hideWorkMode();
    return openResultModal("Backend no tiene /agenda implementado", "");
  }

  const data = await start.json();
  fueProgramada = !!data.programada;
  pollUrl = `${API}/agenda/${data.jobId}`;
}
    
    // =========================
// ESTADO DE VENTA (VALIDACION)
// =========================
if (modeValue === "validacion") {
  if (!rutValue) {
    hideWorkMode();
    return setStatus("🔴 Falta el RUT");
  }

  const start = await fetch(`${API}/estado-rut`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
  rut: rutValue,
  company: companyValue,
  email: user.email,
  correrA: horaProgramada
})
  });

  if (!start.ok) {
    hideWorkMode();
    return openResultModal("Backend no tiene /estado-rut implementado", "");
  }

  const data = await start.json();
  fueProgramada = !!data.programada;
  pollUrl = `${API}/estado-rut/${data.jobId}`;
}

    if (!pollUrl) {
      hideWorkMode();
      return setStatus("🔴 Modo inválido");
    }

    /* Si quedó programada no hay nada que esperar: se confirma y se
       muestra en la lista de programadas. */
    if (fueProgramada) {
      const cuando = cuandoTexto(horaProgramada);
      horaProgramada = 0;
      hideWorkMode();
      setStatus("📅 Programada para " + cuando);
      await revisarProgramadas();
      abrirProgramadas();
      return;
    }

    setStatus("🟡 Ejecutando en Legends…");

    while (true) {
      await sleep(700);   // antes 2s: se perdían hasta 2 segundos al final
      const poll = await fetch(pollUrl);
      const result = await poll.json();

      if (result.status === "queued" || result.status === "running") continue;

      if (result.status === "error") {
        hideWorkMode();
        setStatus("🔴 Error");
        avisar("Legends Bot · la consulta falló", result.error || "", true);
        openResultModal(result.error || "Error desconocido", "");
        return;
      }

      if (result.status === "done") {
        hideWorkMode();
        setStatus("🟢 Finalizado");

        saveHistory({
          fecha: new Date().toLocaleString(),
          modo: modeValue,
          datos: { direccion: direccionValue, comuna: comunaValue, rut: rutValue, company: companyValue },
          resultado: result.resultado || "",
          imagen: result.capturaUrl || "",
          nota: ""
        });

        avisar("Legends Bot · resultado listo", result.resultado || "", false);
        openResultModal(result.resultado, result.capturaUrl);
        return;
      }
    }

  } catch (e) {
    hideWorkMode();
    setStatus("🔴 Error");
    openResultModal(e.message, "");
  }
});


let currentMode = null;
/* Cuándo tiene que correr la consulta que se está mandando. 0 = ya. */
let horaProgramada = 0;

function openMode(mode){
  currentMode = mode;
  document.getElementById("mode").value = mode;

  /* La ficha se abre siempre en modo «consultar ahora»: si quedó en
     programar de la vez anterior, se vuelve atrás. */
  if (programando) alternarProgramar();
  const cuando = document.getElementById("m_cuando");
  if (cuando) { cuando.value = ""; limpiarAviso(cuando); }

  // el icono y el color salen de brand.js, así la ficha combina con la tarjeta
  const B = window.BRAND || {};
  const meta = (B.acciones || []).find(a => a.modo === mode) || {};
  const titulo = document.getElementById("modeTitle");
  titulo.innerHTML =
    '<span class="chip"><svg><use href="#i-' + (meta.icono || "lupa") + '"/></svg></span>' +
    (meta.titulo || "Consulta");
  titulo.closest(".caja").style.setProperty("--c", meta.color || "var(--brand)");

  const campo = (id, etiqueta, extra) =>
    '<div class="campo"><label for="' + id + '">' + etiqueta + '</label>' +
    '<input id="' + id + '" ' + (extra || '') + '></div>';

  /* Los rótulos salen de brand.js: para cambiar "RUT del cliente" por
     "Número de cuenta" se edita ahí y listo. Si una acción no declara
     campos, se usa lo de siempre. */
  let html = "";
  if (meta.campos && meta.campos.length) {
    html = meta.campos.map(c =>
      campo(c.id, c.etiqueta || "",
            'placeholder="Ej: ' + String(c.ejemplo || "").replace(/"/g, "&quot;") + '" ' +
            'inputmode="' + (c.teclado || "text") + '" autocomplete="off"')
    ).join("");
  } else if (mode === "factibilidad") {
    html = campo("m_address", "Dirección", 'placeholder="Ej: Valle del Maipo 2549" autocomplete="off"') +
           campo("m_comuna",  "Comuna",    'placeholder="Ej: Curicó" autocomplete="off"');
  } else if (mode === "boleta") {
    html = campo("m_rut", "Número de cuenta",
                 'placeholder="Ej: 285112111698" inputmode="numeric" autocomplete="off"');
  } else {
    html = campo("m_rut", "RUT del cliente",
                 'placeholder="Ej: 18815271-6" inputmode="text" autocomplete="off"');
  }
  /* Los últimos que consultaste, a un toque. Cuando seguís al mismo
     cliente durante el día, esto ahorra tipear el RUT cada vez. */
  const recientes = recientesDe(mode);
  if (recientes.length) {
    html += '<div class="recientes"><span class="rot">Últimos</span>' +
      recientes.map((r, i) =>
        '<button type="button" onclick="usarReciente(\'' + mode + '\',' + i + ')">' +
        String(r.etiqueta).replace(/</g, "&lt;") + '</button>').join("") +
      '</div>';
  }

  document.getElementById("modeBody").innerHTML = html;
  document.getElementById("modeModal").style.display = "flex";

  /* El RUT se va acomodando solo mientras se escribe: 183298569 queda
     18.329.856-9. Se manda limpio igual, esto es solo para leerlo. */
  const inpRut = document.getElementById("m_rut");
  if (inpRut && mode !== "boleta") {
    inpRut.addEventListener("input", () => {
      const pos = inpRut.selectionStart === inpRut.value.length;
      inpRut.value = formatearRut(inpRut.value);
      if (pos) inpRut.setSelectionRange(inpRut.value.length, inpRut.value.length);
      limpiarAviso(inpRut);
    });
  }
  if (inpRut && mode === "boleta") {
    inpRut.addEventListener("input", () => limpiarAviso(inpRut));
  }

  // que el teclado aparezca solo, sin un toque de más
  setTimeout(() => {
    const primero = document.querySelector("#modeBody input");
    if (primero) primero.focus();
  }, 260);

  // Enter = Consultar
  document.querySelectorAll("#modeBody input").forEach(i => {
    i.addEventListener("keydown", e => {
      if (e.key === "Enter") { e.preventDefault(); runFromModal(); }
    });
  });
}

function closeMode(){
  document.getElementById("modeModal").style.display = "none";
}

// =========================
// CONSULTAS PROGRAMADAS
// =========================
/* Una consulta programada es una consulta normal a la que se le manda
   una hora. La API la guarda y la suelta a la cola cuando llega el
   momento; el worker ni se entera de que estaba esperando.

   Ojo con lo obvio: la máquina que tiene Andes abierto tiene que estar
   prendida a esa hora. Si arranca más tarde, la consulta corre más
   tarde — no se pierde, pero tampoco se adelanta. */
let programando = false;

function alternarProgramar() {
  programando = !programando;
  const campo = document.getElementById("cuandoCampo");
  const btn   = document.getElementById("btnProgramar");
  const ok    = document.getElementById("btnConsultar");

  campo.hidden = !programando;
  btn.classList.toggle("activo", programando);
  btn.querySelector("span").textContent = programando
    ? "Mejor consultar ahora" : "Programar para más tarde";
  ok.lastChild.textContent = programando ? " Programar" : " Consultar";

  if (programando) {
    const inp = document.getElementById("m_cuando");
    if (!inp.value) {
      /* Por defecto, dentro de una hora en punto: es lo que uno quiere
         nueve de cada diez veces y evita pelearse con el selector. */
      const d = new Date(Date.now() + 60 * 60 * 1000);
      d.setMinutes(0, 0, 0);
      inp.value = paraInput(d);
    }
    inp.min = paraInput(new Date(Date.now() + 60 * 1000));
    inp.focus();
  }
}

function paraInput(d) {
  const p = n => String(n).padStart(2, "0");
  return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate()) +
         "T" + p(d.getHours()) + ":" + p(d.getMinutes());
}

function cuandoTexto(ms) {
  const d = new Date(ms), ahora = new Date();
  const p = n => String(n).padStart(2, "0");
  const hora = p(d.getHours()) + ":" + p(d.getMinutes());
  const mismoDia = d.toDateString() === ahora.toDateString();
  const manana = new Date(ahora.getTime() + 86400000).toDateString() === d.toDateString();
  if (mismoDia) return "hoy " + hora;
  if (manana)   return "mañana " + hora;
  return p(d.getDate()) + "/" + p(d.getMonth() + 1) + " " + hora;
}

async function abrirProgramadas() {
  const lista = document.getElementById("progList");
  lista.innerHTML = '<div class="vacio"><div>Buscando…</div></div>';
  document.getElementById("progModal").style.display = "flex";

  const items = await traerProgramadas();
  if (!items.length) {
    lista.innerHTML = '<div class="vacio"><svg><use href="#i-vacio"/></svg>' +
                      '<div>No tenés consultas programadas</div></div>';
    return;
  }

  const nombres = { validacion:"Estado de venta", "estado-rut":"Estado de venta",
                    factibilidad:"Factibilidad", agenda:"Agenda", boleta:"Boleta · cuenta" };
  lista.innerHTML = items.map(p => {
    const dato = p.rut || [p.direccion, p.comuna].filter(Boolean).join(" · ") || "—";
    const espera = p.status === "programado";
    const cuando = espera ? cuandoTexto(p.correrA)
                 : (p.status === "done" ? "listo" : p.status === "error" ? "falló" : "en curso");
    return '<div class="prog">' +
      '<div class="prog-top">' +
        '<span class="prog-modo">' + (nombres[p.tipo] || p.tipo) + '</span>' +
        '<span class="prog-cuando' + (espera ? '' : ' listo') + '">' + cuando + '</span>' +
      '</div>' +
      '<div class="prog-dato">' + String(dato).replace(/</g, "&lt;") + '</div>' +
      '<div class="prog-btns">' +
        (espera
          ? '<button onclick="cancelarProgramada(\'' + p.id + '\')">Cancelar</button>'
          : (p.status === "done"
              ? '<button onclick="verProgramada(\'' + p.id + '\')">Ver resultado</button>'
              : '')) +
      '</div>' +
    '</div>';
  }).join("");
}

function cerrarProgramadas() {
  document.getElementById("progModal").style.display = "none";
}

let ultimasProgramadas = [];

async function traerProgramadas() {
  try {
    const email = (user && user.email) ? encodeURIComponent(user.email) : "";
    const r = await fetch(API + "/programadas?email=" + email);
    const d = await r.json();
    ultimasProgramadas = d.programadas || [];
  } catch (e) {
    ultimasProgramadas = [];
  }
  return ultimasProgramadas;
}

async function cancelarProgramada(id) {
  try {
    await fetch(API + "/programadas/" + id + "/cancelar", { method: "POST" });
  } catch (e) { }
  abrirProgramadas();
  revisarProgramadas();
}

function verProgramada(id) {
  const p = ultimasProgramadas.find(x => x.id === id);
  if (!p) return;
  cerrarProgramadas();
  openResultModal(p.resultado || p.error || "", p.capturaUrl || "");
}

/* Cada tanto, y al abrir la app: ¿cuántas esperan?, ¿llegó alguna
   mientras no mirabas? Las que terminaron se guardan en el historial
   una sola vez y avisan igual que una consulta hecha a mano. */
function yaGuardada(id) {
  try {
    return (JSON.parse(localStorage.getItem("legends_prog_vistas") || "[]")).includes(id);
  } catch (e) { return false; }
}

function marcarGuardada(id) {
  try {
    const v = JSON.parse(localStorage.getItem("legends_prog_vistas") || "[]");
    v.unshift(id);
    localStorage.setItem("legends_prog_vistas", JSON.stringify(v.slice(0, 100)));
  } catch (e) { }
}

async function revisarProgramadas() {
  const items = await traerProgramadas();
  const esperando = items.filter(p => p.status === "programado").length;

  const ico = document.getElementById("icoProg");
  if (ico) {
    ico.hidden = items.length === 0;
    const globo = document.getElementById("progCuenta");
    if (globo) {
      globo.textContent = esperando;
      globo.style.display = esperando ? "" : "none";
    }
  }

  const nombres = { "estado-rut":"validacion", factibilidad:"factibilidad",
                    agenda:"agenda", boleta:"boleta" };
  let llegaron = 0;
  items.forEach(p => {
    if (p.status !== "done" || yaGuardada(p.id)) return;
    marcarGuardada(p.id);
    llegaron++;
    saveHistory({
      fecha: new Date().toLocaleString() + " · programada",
      modo: nombres[p.tipo] || p.tipo,
      datos: { direccion: p.direccion || "", comuna: p.comuna || "",
               rut: p.rut || "", company: p.company || "" },
      resultado: p.resultado || "",
      imagen: p.capturaUrl || "",
      nota: ""
    });
  });

  if (llegaron) {
    avisar("Legends Bot · consulta programada lista",
           llegaron === 1 ? "Ya está en el historial"
                          : llegaron + " resultados te estaban esperando", false);
    setStatus("🟢 " + llegaron + " consulta(s) programada(s) llegaron · mirá el historial");
  }
}

function usarReciente(modo, i) {
  const r = recientesDe(modo)[i];
  if (!r) return;
  const d = r.datos || {};
  if (modo === "factibilidad") {
    const a = document.getElementById("m_address"), c = document.getElementById("m_comuna");
    if (a) { a.value = d.direccion || ""; limpiarAviso(a); }
    if (c) { c.value = d.comuna || ""; limpiarAviso(c); }
  } else {
    const m = document.getElementById("m_rut");
    if (m) { m.value = d.rut || ""; limpiarAviso(m); }
  }
}

// =========================
// AVISOS DENTRO DE LA FICHA
// =========================
function limpiarAviso(input) {
  if (!input) return;
  input.classList.remove("mal");
  const campo = input.closest(".campo");
  const viejo = campo && campo.querySelector(".aviso-campo");
  if (viejo) viejo.remove();
}

function marcarMal(input, mensaje) {
  if (!input) return false;
  limpiarAviso(input);
  input.classList.add("mal");
  const campo = input.closest(".campo");
  if (campo) {
    const p = document.createElement("p");
    p.className = "aviso-campo";
    p.textContent = "⚠ " + mensaje;
    campo.appendChild(p);
  }
  input.focus();
  try { if (navigator.vibrate) navigator.vibrate(60); } catch (e) { }
  return false;
}

/* Antes cualquier error se descubría veinte segundos después, cuando
   Andes contestaba que no existía. Lo que se puede saber acá, se dice
   acá. */
function fichaValida(){
  if (currentMode === "factibilidad"){
    const a = document.getElementById("m_address"), c = document.getElementById("m_comuna");
    if (!a.value.trim()) return marcarMal(a, "Falta la dirección");
    if (!c.value.trim()) return marcarMal(c, "Falta la comuna");
    return true;
  }

  const m = document.getElementById("m_rut");
  const v = m.value.trim();

  if (currentMode === "boleta"){
    if (!v) return marcarMal(m, "Falta el número de cuenta");
    if (!/^\d{6,}$/.test(v.replace(/[.\s-]/g, "")))
      return marcarMal(m, "El número de cuenta son solo dígitos. ¿No estarás pegando el RUT?");
    return true;
  }

  if (!v) return marcarMal(m, "Falta el RUT");
  if (!rutValido(v))
    return marcarMal(m, "Ese RUT no es válido — revisá el número o el dígito verificador");
  return true;
}

function runFromModal(){
  if (!fichaValida()) return;

  /* Si está en modo programar, la hora también tiene que dar. */
  if (programando) {
    const inp = document.getElementById("m_cuando");
    const ms = inp.value ? new Date(inp.value).getTime() : 0;
    if (!ms) return marcarMal(inp, "Elegí fecha y hora");
    if (ms < Date.now() + 60 * 1000)
      return marcarMal(inp, "Tiene que ser al menos un minuto en el futuro");
    horaProgramada = ms;
  } else {
    horaProgramada = 0;
  }

  /* Acá adentro todavía estamos en el gesto del usuario: es el único
     momento en que el navegador deja preparar el sonido y pedir permiso
     para las notificaciones. */
  prepararAvisos();

  if (currentMode === "factibilidad"){
    address.value = document.getElementById("m_address").value.trim();
    comuna.value = document.getElementById("m_comuna").value.trim();
  } else {
    /* El RUT viaja limpio, como lo espera Andes: 18329856-9 */
    const v = document.getElementById("m_rut").value.trim();
    rut.value = (currentMode === "boleta")
      ? v.replace(/[.\s-]/g, "")
      : limpiarRut(v).replace(/^(.+)(.)$/, "$1-$2");
  }

  closeMode();
  btnRun.click();
}