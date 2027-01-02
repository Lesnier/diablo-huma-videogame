const $ = (s) => document.querySelector(s),
  dialog = $("dialog"),
  mapa = $("#mapa"),
  hud = $("#hud"),
  names = ["Quilotoa", "Pailón del Diablo", "Cotopaxi"],
  desc = ["Carrera de lanchas", "Ascenso entre cascadas", "Vuelo en ala delta"];
let selected = 0,
  audio,
  muted = false,
  save = { coins: 0, suns: [], best: 0 },
  uid,
  mode = "map";
// El silencio solo se aplica durante la sesión actual.

// Una pista por mundo. Solo se descarga la que se va a escuchar.
const scores = ["quilotoa", "pailon", "cotopaxi", "salto-del-sol"].map((name,i) => {
  const track = new Audio();
  track.preload = i === 3 && !muted ? "auto" : "none";
  track.loop = true;
  track.volume = 0;
  track.src = name + ".mp3?v=" + (i === 0 || i === 2 ? "cumbres3" : "andes1");
  return {track, gain: [0.30, 0.23, 0.21, 0.32][i]};
});
let needsGesture = false, scoreIndex = 3, fadeFrame;
function syncMusic() {
  clearTimeout(fadeFrame);
  const current = scores[scoreIndex]?.track;
  const enabled = !muted && !document.hidden;
  if (!enabled) {
    scores.forEach(({track}) => { track.pause(); track.volume = 0; });
    return;
  }
  if (current?.paused) {
    current.play().then(() => {
      if (current === scores[scoreIndex]?.track && needsGesture) {
        needsGesture = false;
        sound();
      }
    }).catch(error => {
      if (error.name === "AbortError" || muted || current !== scores[scoreIndex]?.track) return;
      if (error.name !== "NotAllowedError") console.warn("No se pudo reproducir la música", error);
      needsGesture = true;
      sound();
    });
  }
  const start = performance.now(), from = scores.map(({track}) => track.volume);
  function fade(now) {
    const t = Math.max(0, Math.min(1, (now - start) / 420));
    scores.forEach(({track,gain},i) => {
      track.volume = from[i] * (1-t) + (current === track ? gain*t : 0);
      if (t === 1 && current !== track) track.pause();
    });
    if (t < 1) fadeFrame = setTimeout(() => fade(performance.now()), 25);
  }
  fade(start);
}
function setScore(i) {
  if (scoreIndex === i) return;
  scoreIndex = i;
  syncMusic();
}
const clips = [], activeFx = new Set();
function prepareFx() {
  if (muted || !window.AudioContext) return;
  audio ??= new AudioContext();
  if (audio.state === "suspended") audio.resume().catch(() => {});
  if (!clips.length) {
    clips.length = muestrasHuma.length;
    muestrasHuma.forEach((data,i) => {
      const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
      audio.decodeAudioData(bytes.buffer).then(b => clips[i] = b).catch(() => {});
    });
  }
}
function sample(i, volume, rate = 1) {
  if (muted || document.hidden || !clips[i]) return;
  const src = audio.createBufferSource(), g = audio.createGain();
  src.buffer = clips[i];
  src.playbackRate.value = rate;
  g.gain.value = volume;
  src.connect(g).connect(audio.destination);
  activeFx.add(src);
  src.onended = () => activeFx.delete(src);
  src.start();
}
function footstep(side, surface, weight = 1) {
  const wood = surface === "bridge";
  sample(3 + side + (Math.random()<.5 ? 0 : 2), .4 * weight,
    (wood ? 1.18 : .94) + Math.random()*.1);
  sweepFx(wood ? 320 : 145, wood ? 155 : 68, .074, .065 * weight);
}
function sweepFx(from,to,duration,volume,delay=0) {
  if (!audio || muted || document.hidden) return;
  const src = audio.createOscillator(), g = audio.createGain();
  const t = audio.currentTime + delay;
  src.type = "triangle";
  src.frequency.setValueAtTime(from,t);
  src.frequency.exponentialRampToValueAtTime(to,t+duration);
  g.gain.setValueAtTime(.0001,t);
  g.gain.linearRampToValueAtTime(volume,t+.006);
  g.gain.exponentialRampToValueAtTime(.0001,t+duration);
  src.connect(g).connect(audio.destination);
  src.start(t);
  src.stop(t+duration);
}
// Campanas cortas con un parcial metálico. El segundo ataque deja sonar la cola.
function rewardSound(crate = false) {
  if (muted || document.hidden || !window.AudioContext) return;
  audio ??= new AudioContext();
  const now = audio.currentTime;
  function bell(hz, delay, duration, volume) {
    const t = now + delay;
    for (const [ratio, gain, decay] of [[1,1,1],[2.01,.32,.53],[3.07,.13,.28]]) {
      const src = audio.createOscillator(), g = audio.createGain();
      const end = t + duration * decay;
      src.frequency.value = hz * ratio;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(volume * gain, t + .005);
      g.gain.exponentialRampToValueAtTime(.0001, end);
      src.connect(g).connect(audio.destination);
      activeFx.add(src);
      src.onended = () => activeFx.delete(src);
      src.start(t);
      src.stop(end);
    }
  }
  if (crate) {
    // Dejar pasar el golpe de madera antes del «ta-tán».
    bell(587.33, .105, .20, .105);
    bell(783.99, .235, .84, .098);
    bell(987.77, .235, .71, .062);
    bell(1174.66, .25, .87, .052);
    bell(1567.98, .39, .54, .028);
  } else {
    bell(1174.66, 0, .13, .081);
    bell(1760, .052, .36, .075);
  }
}
function shotSound(hit=false) {
  sample(2,.72,hit ? .67 : 1.04+Math.random()*.12);
  sweepFx(hit ? 180 : 330,52,.19,.21);
  sweepFx(hit ? 1600 : 1140,hit ? 2250 : 250,.21,.086,.015);
  sweepFx(1340,1930,.15,.04,.08);
}
function beginMusic(event) {
  if (event.repeat || event.target.closest?.("#sound")) return;
  prepareFx();
  if (!scores[scoreIndex]?.track.paused) return;
  syncMusic();
}
document.addEventListener("pointerdown", beginMusic, true);
document.addEventListener("click", beginMusic, true);
document.addEventListener("keydown", beginMusic, true);
document.addEventListener("visibilitychange", syncMusic);
window.addEventListener("pagehide", () => scores.forEach(({track}) => track.pause()));
window.addEventListener("pageshow", syncMusic);
try {
  save = JSON.parse(localStorage.huma || "null") || save;
  uid = localStorage.humaId ||= Array.from(
    crypto.getRandomValues(new Uint32Array(4)),
  ).join("");
} catch {}
function persist() {
  try {
    localStorage.huma = JSON.stringify(save);
  } catch {}
}
function tone(f = 520, d = 0.12, type = "sine") {
  if (muted || !window.AudioContext) return;
  audio ??= new AudioContext();
  let o = audio.createOscillator(),
    g = audio.createGain(),
    t = audio.currentTime;
  o.type = type;
  o.frequency.value = f;
  g.gain.value = 0.075;
  g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(audio.destination);
  o.start();
  o.stop(t + d);
}
function sound() {
  const label = muted || needsGesture ? "Activar música y efectos" : "Silenciar música y efectos";
  $("#sound").title = label;
  $("#sound").setAttribute("aria-label", label);
  if (needsGesture && !muted) {
    $("#sound").textContent = "♫ Toca para escuchar";
    return;
  }
  $("#sound").innerHTML =
    '<svg viewBox="0 0 24 24" stroke="white" fill="none" stroke-width="2" stroke-linecap="round"><path fill="white" d="M3 9H7L12 5V19L7 15H3Z"/><path d="' +
    (muted ? "M16 10l6 6m0-6-6 6" : "M16 9Q19 12 16 15M19 5Q25 12 19 19") +
    '"/></svg>';
}
sound();
syncMusic();
$("#sound").onclick = () => {
  muted = !muted && !needsGesture;
  needsGesture = false;
  if (muted) activeFx.forEach(src => src.stop());
  else prepareFx();
  syncMusic();
  sound();
  tone();
};
const loading = $("#loading");
const engineReady = new Promise(resolve =>
  document.addEventListener("DOMContentLoaded", resolve, { once: true })
);
// Dos cuadros dan tiempo al navegador para pintar antes del trabajo de WebGL.
function afterPaint() {
  return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}
async function enterWorld(i, party = false) {
  if (!loading.hidden) return;
  loading.hidden = false;
  const controls = [mapa, hud, $("nav")];
  for (const el of controls) el.inert = true;
  $("#loading strong").textContent = party ? "Bailes" : names[i];
  const status = $("#loading p");
  status.textContent = "Cargando el mundo…";
  dialog.close();
  let timer;
  try {
    const timeout = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error("Tiempo de descarga agotado")), 30000);
    });
    await Promise.race([engineReady.then(() => Andes.prepare()), timeout]);
    clearTimeout(timer);
    status.textContent = "Preparando el escenario…";
    await afterPaint();
    start(i, party);
    if (dialog.open) return;
    status.textContent = "Dando vida al paisaje…";
    await afterPaint();
    Andes.tick(elapsed, pos);
    renderWorld();
    await afterPaint();
    last = performance.now();
    if (!party) window.humaPixel?.custom("GameStart", names[i]);
  } catch (err) {
    console.error("Error al cargar el mundo", err);
    mode = "map";
    mapa.hidden = false;
    hud.hidden = true;
    setScore(3);
    modal("<h2>No se pudo cargar el mundo</h2>Revisa tu conexión e inténtalo otra vez. Si continúa, recarga la página.");
  } finally {
    clearTimeout(timer);
    loading.hidden = true;
    for (const el of controls) el.inert = false;
  }
}
function select(i) {
  selected = (i + 3) % 3;
  $("#pin span").textContent =
    "MUNDO 0" + (selected + 1) + (save.suns.includes(selected) ? " ☀" : "");
  $("h1").textContent = names[selected];
  $("#sub").textContent = desc[selected];
  $("#progress").textContent = "☀　" + save.suns.length + " / 3";
  $("#dots").innerHTML = "";
  document.querySelectorAll("#islas button").forEach((b, j) => {
    let k = ((j + 3 - selected + 1) % 3) - 1;
    b.style.cssText =
      "--x:" +
      k * (innerWidth < innerHeight ? 53 : 34) +
      "vw;--s:" +
      (k ? 0.62 : 1) +
      ";--o:" +
      (k ? 0.9 : 1) +
      ";--pos:" +
      [50, 100, 0][j] +
      "%;z-index:auto";
    b.className = k ? "side" : "";
    b.setAttribute("aria-label", names[j]);
    b.innerHTML =
      "<i></i>" +
      (k
        ? "<span>" + names[j] + (save.suns.includes(j) ? " ☀" : "") + "</span>"
        : "");
    b.onclick = () => (k ? change(k) : enterWorld(selected));
    $("#dots").innerHTML += '<i class="' + (k ? "" : "on") + '"></i>';
  });
}
function change(k) {
  tone(440 + k * 95);
  select(selected + k);
}
select(0);
window.addEventListener("resize", () => select(selected));
$("#prev").onclick = () => change(-1);
$("#next").onclick = () => change(1);
$("#play").onclick = () => enterWorld(selected);
$("#dance").onclick = () => enterWorld(selected, true);
addEventListener("keydown", e => {
  if (mode !== "map" || dialog.open || !loading.hidden || e.repeat) return;
  if (e.code === "Enter" && e.target.tagName === "BUTTON") return;
  if (e.code === "ArrowLeft" || e.code === "KeyA") change(-1);
  if (e.code === "ArrowRight" || e.code === "KeyD") change(1);
  if (e.code === "Enter" || e.code === "Space") {
    e.preventDefault();
    enterWorld(selected);
  }
});
for (let i = 0; i < 32; i++)
  $("#stars").innerHTML +=
    '<i style="top:' +
    Math.random() * 90 +
    "%;left:" +
    Math.random() * 100 +
    "%;animation-delay:-" +
    Math.random() * 3 +
    's">✦</i>';
let swipe;
mapa.onpointerdown = (e) => (swipe = e.clientX);
mapa.onpointerup = (e) => {
  if (Math.abs(swipe - e.clientX) > 60) change(Math.sign(swipe - e.clientX));
};
function modal(html) {
  dialog.classList.remove("founder");
  $("article").innerHTML = html;
  dialog.showModal();
  dialog.scrollTop = 0;
  tone();
}
$("#close").onclick = () => dialog.close();
$("#help").onclick = () => {
  modal(
    '<h2>¡Que vuelva la fiesta!</h2><button onclick="graficos()">Calidad gráfica y FPS</button> <a href="personaje.html" target="_blank" rel="noopener" style="color:inherit">Ver personaje en 3D</a><p>Con un zapateo mandaste tres soles a volar. Recupera uno en cada isla para desbloquear el baile final.</p><p>Corre con <b>WASD o las flechas</b>. Toca Espacio para un salto corto o mantenlo para saltar más alto. Pulsa otra vez en el aire para hacer una voltereta. Combínala con J para girar en el aire. Gira con J o golpea con K para romper cajas. Recoge la flor rosa y lanza confeti con F.</p><p>Arrastra para girar la cámara. C cambia la altura, B alterna bailes y R vuelve al último punto seguro. Escape abre esta guía.</p><p>En el celular usa la palanca y los botones ↑ salto (mantén para subir más, toca otra vez para la voltereta), ↻ giro en suelo o aire, ✊ golpe, ✦ confeti, ♫ baile y ◉ cámara.</p><p>Toca el contador de soles en el mapa para elegir una habilidad. Cada 10 monedas subes de nivel y mejoras tu velocidad hasta el nivel 5. El avance se guarda en este navegador.</p><button class="gold" onclick="dialog.close()">¡Entendido!</button>',
  );
  window.humaPixel?.settings($("article"));
};
const query = new URLSearchParams(location.search);
// La referencia de descarga se conserva al recargar, fuera de la URL que ve Meta.
if (query.get("pago") === "ok") {
  const ref = query.get("ref") || history.state?.humaReceipt;
  if (/^[a-f0-9]{24}$/.test(ref || "")) {
    query.set("ref", ref);
    try { history.replaceState({humaReceipt:ref}, "", location.pathname + "?pago=ok"); } catch {}
  }
}
window.humaPixel?.start();
async function api(action, data = {}) {
  if (location.protocol === "file:") return {};
  let res = await fetch(campaña.api + "?a=" + action, {
    method: "POST",
    keepalive: action === "share" || action === "copy",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (!res.ok) throw Error();
  return res.json();
}
function campaignData() {
  return {
    uid,
    world: selected,
    source: query.get("utm_source"),
    campaign: query.get("utm_campaign"),
  };
}
function track(action) {
  if (action === "win") window.humaPixel?.custom("LevelComplete", names[selected]);
  api(action, campaignData()).catch(() => {});
}
track("visit");
async function support(origin) {
  // Cada apertura conserva su origen aunque cambie el mundo o haya otra pestaña.
  const supportRef = origin + ":" + Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-");
  api("support", {...campaignData(), supportRef}).catch(() => {});
  window.humaPixel?.custom("SupportClick");
  modal(
    `<h2>¡Gracias por jugar!</h2>
     <p>Si disfrutó la demo, compartirla sería de gran ayuda. ¡Se lo agradeceríamos mucho!</p>
     <button type="button" id="shareGame" class="gold">Compartir el juego</button>
     <div id="shareResult" role="status"></div>
     <input id="shareUrl" aria-label="Enlace al juego" hidden readonly>
     <div id="community">
       <strong>El aporte es opcional</strong>
       <p>Si desea contribuir en la colecta, recibirá su certificado de fundador, un código con beneficios y una invitación al acceso anticipado.</p>
     </div>
     <p id="amountTitle">Aporte en USD</p>
     <form><div class="amounts" role="group" aria-labelledby="amountTitle">` +
      campaña.montos
        .map(
          (n) =>
            '<button type="button" data-amount="' + n + '">$' + n + "</button>",
        )
        .join("") +
      '</div><input required type="number" name="amount" min="1" max="10000" step=".01" placeholder="Otro monto en USD"><aside role="status">Consultando disponibilidad…</aside></form>',
  );
  const f = $("article form");
  const share = $("#shareGame"), result = $("#shareResult"), link = $("#shareUrl");
  // Usar una campaña común sin propagar el identificador, el recibo ni la campaña de origen.
  link.value = "https://huma.lesinnovations.tech/?utm_source=compartido&utm_campaign=diablo_huma";
  link.addEventListener("copy", () => {
    if (link.selectionStart === 0 && link.selectionEnd === link.value.length) track("copy");
  });
  if (!navigator.share) share.textContent = "Copiar enlace del juego";
  share.onclick = async () => {
    result.textContent = "";
    link.hidden = true;
    if (navigator.share) {
      try {
        await navigator.share({title: "Diablo Huma · Los tres soles",
          text: "¿Jugamos? Explora Ecuador en esta demo gratuita de Diablo Huma.", url: link.value});
        track("share");
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(link.value);
      track("copy");
      result.textContent = "Enlace copiado. ¡Muchas gracias!";
    } catch {
      link.hidden = false;
      link.select();
      result.textContent = "Puede copiar este enlace para compartirlo.";
    }
  };
  if (query.get("pago") === "ok" && /^[a-f0-9]{24}$/.test(query.get("ref") || "")) {
    const receipt = document.createElement("button");
    receipt.type = "button";
    receipt.className = "gold";
    receipt.textContent = "Ver mi certificado";
    receipt.onclick = () => founderReceipt(query.get("ref"));
    $("article h2").after(receipt);
  }
  const note = f.querySelector("aside");
  let ready = false;
  function updateAmount() {
    const valid = f.amount.validity.valid;
    for (const option of f.querySelectorAll("[data-amount]")) {
      const selected = valid && Number(option.dataset.amount) === f.amount.valueAsNumber;
      option.classList.toggle("pink", selected);
      option.setAttribute("aria-pressed", String(selected));
    }
    const details = f.querySelector(".supportDetails");
    if (details && valid) details.hidden = false;
  }
  f.querySelectorAll("[data-amount]").forEach(
    (b) =>
      (b.onclick = () => {
        f.amount.value = b.dataset.amount;
        updateAmount();
        if (ready) f.scrollIntoView({block: "nearest"});
        tone();
      }),
  );
  f.amount.oninput = updateAmount;
  f.onsubmit = async (e) => {
    e.preventDefault();
    const btn = f.querySelector('[type="submit"]');
    if (!ready || !btn || btn.disabled) return;
    btn.disabled = true;
    note.textContent = "Abriendo el pago…";
    try {
      let r = await api("pay", {...campaignData(), supportRef, ...Object.fromEntries(new FormData(f))});
      if (!r.url?.startsWith("https://checkout.stripe.com/")) throw Error();
      if (r.live) window.humaPixel?.checkout(r.cents);
      location.assign(r.url);
    } catch {
      note.textContent = "No se pudo abrir el pago. Por favor, inténtelo de nuevo.";
      note.scrollIntoView({block: "nearest"});
      btn.disabled = false;
    }
  };
  const status = await api("status").catch(() => null);
  if (!f.isConnected) return;
  ready = Boolean(status?.ready && campaña.contacto);
  if (!ready) {
    note.textContent = "Los pagos aún no están disponibles. Puede escribirnos a " + campaña.contacto + ".";
    return;
  }
  note.textContent = status.live ? "" : "Modo de prueba. No se cobrará dinero real ni se enviarán certificados a jugadores.";
  f.insertAdjacentHTML("beforeend",
    '<div class="supportDetails" hidden><input required maxlength="90" name="nombre" autocomplete="name" placeholder="Nombre para su certificado">' +
    '<input required type="email" name="correo" autocomplete="email" placeholder="Correo para recibir el certificado">' +
    '<label><input type="checkbox" required> Acepto que guarden mi nombre y correo para gestionar mi aporte y enviarme el certificado y la invitación. Para modificar o eliminar mis datos, puedo escribir a <a></a>. Stripe procesa el pago.</label>' +
    '<button type="submit" class="pink">' + (status.live ? "Continuar al pago" : "Realizar aporte de prueba") + "</button></div>");
  updateAmount();
  const contact = f.querySelector("a");
  contact.textContent = campaña.contacto;
  contact.href = "mailto:" + campaña.contacto;
}
$("#support").onclick = () => support(mode === "map" ? "map" : "play");
async function founderReceipt(ref) {
  modal('<h2>Tu certificado</h2><p role="status" id="receiptState"></p>' +
    '<button class="gold" id="receiptAction" hidden></button><p id="receiptInfo"></p>');
  const state = $("#receiptState"), button = $("#receiptAction"), info = $("#receiptInfo");
  const active = () => dialog.open && state.isConnected;
  function celebrate({live, receipt}) {
    const article = $("article");
    const card = document.createElement("div");
    card.innerHTML = `
      <header><div>DIABLO <span>HUMA</span><div class="subtitle">✦ LOS TRES SOLES ✦</div></div>
        <img src="huma.webp" alt=""></header>
      <div class="welcome">
        <strong class="hello"></strong>
        <h2 tabindex="-1"></h2>
        <strong class="thanks"></strong>
        <p class="story"></p>
        <div class="ticket">TU CÓDIGO DE FUNDADOR<b></b></div>
        <div class="delivery"></div>
        <p class="guide"></p>
        <p class="invite"></p>
        <strong>Equipo de Diablo Huma</strong>
      </div>
      <footer><strong>Les Innovations</strong>
        <a href="https://lesinnovations.tech" target="_blank" rel="noopener noreferrer">lesinnovations.tech</a>
        · <a href="tel:+593998826307">+593998826307</a></footer>`;
    card.querySelector(".hello").textContent = "¡Hola, " + receipt.name + "!";
    card.querySelector("h2").textContent = receipt.title;
    card.querySelector(".ticket b").textContent = receipt.code;
    for (const field of ["thanks", "story", "guide", "invite"]) {
      card.querySelector("." + field).textContent = receipt[field];
    }
    if (!live) card.querySelector(".invite").remove();
    state.textContent = live ? "También te enviaremos el certificado por correo. Si no lo ves, revisa Spam." : "";
    info.textContent = "Descarga disponible en este navegador durante 48 horas desde el inicio del pago.";
    card.querySelector(".delivery").append(button, state, info);
    article.replaceChildren(card);
    dialog.classList.add("founder");
    action("Descargar certificado PDF", download);
    card.querySelector("h2").focus({preventScroll:true});
    dialog.scrollTop = 0;
  }
  function action(label, handler) {
    button.textContent = label;
    button.onclick = handler;
    button.disabled = false;
    button.hidden = false;
  }
  function help() {
    state.textContent = "No pudimos verificar la descarga en este navegador.";
    info.textContent = "Vuelve desde el navegador donde iniciaste el aporte. Si ya pagaste, revisa tu correo y la carpeta de spam. No repitas el pago.";
  }
  if (!/^[a-f0-9]{24}$/.test(ref || "")) return help();
  async function request(download) {
    const ctrl = new AbortController();
    const timeout = setTimeout(() => ctrl.abort(), 20000);
    try {
      return await fetch(campaña.api + "?a=certificate", {
        method: "POST", headers: {"Content-Type":"application/json"},
        body: JSON.stringify({ref,download}), signal: ctrl.signal, cache: "no-store"
      });
    } finally { clearTimeout(timeout); }
  }
  async function download() {
    button.disabled = true;
    state.textContent = "Preparando tu PDF…";
    try {
      const res = await request(true);
      if (res.status === 403) {
        if (active()) modal("<h2>Descarga vencida</h2><p>Busca tu certificado en el correo con el que hiciste el aporte. Revisa también Spam.</p>");
        return;
      }
      if (!res.ok || !res.headers.get("content-type")?.startsWith("application/pdf")) throw Error();
      const file = await res.blob();
      if (!active()) return;
      const link = document.createElement("a");
      link.href = URL.createObjectURL(file);
      link.download = "Diablo-Huma.pdf";
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
      state.textContent = "¡Tu certificado está listo! Guarda el PDF con tu código de fundador.";
    } catch {
      state.textContent = "No se pudo descargar el PDF. Intenta de nuevo sin repetir el pago.";
    } finally { button.disabled = false; }
  }
  async function check() {
    button.hidden = true;
    state.textContent = "Estamos confirmando tu aporte con Stripe…";
    info.textContent = "Esto puede tardar unos segundos. No repitas el pago.";
    try {
      for (let n = 0; n < 16 && active(); n++) {
        const res = await request(false);
        if (!active()) return;
        if (res.status === 403) return help();
        if (!res.ok) throw Error();
        const result = await res.json();
        if (!active()) return;
        if (result.available) {
          celebrate(result);
          if (result.live) window.humaPixel?.purchase(result.purchase);
          return;
        }
        await new Promise(resolve => setTimeout(resolve, 2500));
      }
      state.textContent = "Seguimos esperando la confirmación de Stripe.";
    } catch {
      state.textContent = "No pudimos consultar el estado del aporte.";
    }
    info.textContent = "Si ya pagaste, no repitas el pago. Vuelve a consultar aquí o revisa tu correo.";
    action("Volver a consultar", check);
  }
  await check();
}
if (query.get("pago") === "ok") founderReceipt(query.get("ref"));
else if (query.get("pago") === "volver") modal("<h2>Gracias por su tiempo</h2><p>El aporte se canceló. Puede seguir jugando gratis.</p>");
requestAnimationFrame(() =>
  requestAnimationFrame(() => $("#islas").classList.add("ready")),
);

$("#progress").onclick = () => {
  let n = save.suns.length;
  modal(
    "<h2>Mis tres soles</h2><p>Nivel " +
      (1 + Math.floor(save.coins / 10)) +
      " · " +
      save.coins +
      " monedas</p>" +
      names
        .map(
          (name, i) =>
            "<p>" +
            (save.suns.includes(i) ? "☀ Recuperado" : "○ Pendiente") +
            " · " +
            name +
            "</p>",
        )
        .join("") +
      "<h2>Mi habilidad</h2><p>" +
      (n
        ? "Equipa una habilidad para tu próxima aventura."
        : "Recupera tu primer sol para equipar una habilidad.") +
      "</p>" +
      ["Salto alto", "Imán de monedas", "Giro largo"]
        .map(
          (label, i) =>
            '<button data-skill="' +
            i +
            '" ' +
            (n ? "" : "disabled") +
            ' class="' +
            (save.skill === i ? "pink" : "") +
            '">' +
            label +
            "</button>",
        )
        .join("") +
      "<p>" +
      (n === 3
        ? "♫ Baile del sol desbloqueado"
        : "Recupera los tres para desbloquear el baile del sol.") +
      "</p>",
  );
  document.querySelectorAll("[data-skill]").forEach(
    (b) =>
      (b.onclick = () => {
        save.skill = Number(b.dataset.skill);
        persist();
        dialog.close();
        tone(780);
      }),
  );
};

