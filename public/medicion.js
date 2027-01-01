// Medición opcional. La demo, Stripe y el certificado funcionan sin este archivo.
(() => {
  if (location.origin !== "https://huma.lesinnovations.tech") return;
  const id = "1186592737088114";
  const preference = "huma.meta.v1";
  const panel = document.getElementById("adChoice");
  const seen = new Set();
  let active = false, loaded = false, pageView = false;
  const queued = new Set();

  function read(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function write(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  }
  function send(...args) {
    try { window.fbq(...args); return true; } catch { return false; }
  }
  function enable() {
    if (active || new URLSearchParams(location.search).has("ref")) return;
    active = true;
    if (!window.fbq) {
      const fbq = window.fbq = window._fbq = function () {
        if (fbq.callMethod) fbq.callMethod.apply(fbq, arguments);
        else fbq.queue.push(arguments);
      };
      fbq.push = fbq;
      fbq.loaded = true;
      fbq.version = "2.0";
      fbq.queue = [];
      const script = document.createElement("script");
      script.async = true;
      script.src = "https://connect.facebook.net/en_US/fbevents.js";
      script.onload = () => {
        loaded = true;
        if (active) for (const key of queued) write(key, "sent");
        queued.clear();
      };
      document.head.appendChild(script);
      send("set", "autoConfig", false, id);
      send("init", id);
    }
    send("consent", "grant");
    if (!pageView) pageView = send("track", "PageView");
  }
  function choose(yes) {
    panel.hidden = true;
    write(preference, yes ? "yes" : "no");
    if (yes) enable();
    else if (active) {
      active = false;
      send("consent", "revoke");
      for (const key of ["_fbp", "_fbc"]) {
        for (const domain of ["", "; Domain=huma.lesinnovations.tech", "; Domain=lesinnovations.tech"]) {
          try { document.cookie = key + "=; Max-Age=0; Path=/" + domain; } catch {}
        }
      }
    }
  }
  const valid = cents => Number.isSafeInteger(cents) && cents > 0;
  window.humaPixel = {
    start() {
      document.getElementById("adYes").onclick = () => choose(true);
      document.getElementById("adNo").onclick = () => choose(false);
      for (const type of ["pointerdown","pointerup"]) panel.addEventListener(type, e => e.stopPropagation());
      const saved = read(preference);
      if (saved === "yes") enable();
      else if (!saved) panel.hidden = false;
    },
    settings(article) {
      const button = document.createElement("button");
      button.textContent = active ? "Desactivar medición de Meta" : "Permitir medición de Meta";
      button.onclick = () => {
        choose(!active);
        button.textContent = active ? "Desactivar medición de Meta" : "Permitir medición de Meta";
      };
      article.append(button);
    },
    custom(name, world) {
      if (active) send("trackCustom", name, world ? {world} : {});
    },
    checkout(cents) {
      if (active && valid(cents)) send("track", "InitiateCheckout", {currency:"USD",value:cents/100});
    },
    purchase(data) {
      if (!active || !valid(data?.cents) || !/^[a-f0-9]{64}$/.test(data.id)) return;
      // Mismo identificador para todos los regresos de una sesión confirmada.
      const key = "huma.purchase." + data.id;
      if (seen.has(key) || read(key)) return;
      if (!send("track", "Purchase", {currency:"USD",value:data.cents/100}, {eventID:data.id})) return;
      seen.add(key);
      if (loaded) write(key, "sent");
      else queued.add(key);
    }
  };
})();
