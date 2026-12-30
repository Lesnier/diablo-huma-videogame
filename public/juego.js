let solar = 0,
  showTime = 0,
  showPan = 0,
  lastDance = 0,
  retrato = 0,
  punchSide = 0,
  queuedPunch = false,
  impactPause = 0;
const nivelesGraficos = [
  {
    nombre: "Ligera",
    alto: 720,
    ratio: 1,
    sombras: 512,
    alcance: 32,
    densidad: 0.4,
  },
  {
    nombre: "Media",
    alto: 1080,
    ratio: 1.25,
    sombras: 1024,
    alcance: 48,
    densidad: 0.74,
  },
  {
    nombre: "Alta",
    alto: 1440,
    ratio: 1.75,
    sombras: 2048,
    alcance: 67,
    densidad: 1,
  },
  {
    nombre: "Ultra",
    alto: 2160,
    ratio: 2,
    sombras: 3072,
    alcance: 88,
    densidad: 1.23,
  },
];
let calidad =
  nivelesGraficos[save.calidad] || nivelesGraficos[innerWidth < 760 ? 0 : 1];
function graficos() {
  modal(
    "<h2>Calidad gráfica</h2><p>Elige según el rendimiento de tu dispositivo. La resolución se ajusta al tamaño de pantalla.</p>" +
      nivelesGraficos
        .map(
          (q, i) =>
            '<button data-nivel="' +
            i +
            '" class="' +
            (q === calidad ? "pink" : "") +
            '">' +
            q.nombre +
            "</button>",
        )
        .join("") +
      '<p>Los cambios se aplican al entrar en un mundo. El perfil Medio es un buen punto de partida para PC.</p><label><input type="checkbox" id="verFPS" ' +
      (save.verFPS ? "checked" : "") +
      '> Mostrar fotogramas por segundo</label><button class="gold" onclick="dialog.close()">Listo</button>',
  );
  for (const btn of document.querySelectorAll("[data-nivel]"))
    btn.onclick = () => {
      save.calidad = Number(btn.dataset.nivel);
      persist();
      calidad = nivelesGraficos[save.calidad];
      document
        .querySelectorAll("[data-nivel]")
        .forEach((b) => b.classList.toggle("pink", b === btn));
    };
  $("#verFPS").onchange = (e) => {
    save.verFPS = e.target.checked;
    persist();
  };
}
let fpsSince = 0,
  fpsFrames = 0;
let sunLight,
  enemy,
  renderer,
  scene,
  cam,
  player,
  stage,
  boat,
  opponent,
  glider,
  shadow,
  water,
  ground = [],
  items = [],
  gates = [],
  drops = [],
  fx = [],
  keys = {},
  pos = new V(),
  checkpoint,
  vy,
  air,
  yaw,
  low,
  dance,
  flip = 0,
  land = 0,
  spinLength = 0.42,
  spin,
  punch,
  confetti,
  phase,
  clock,
  race,
  energy,
  count,
  elapsed = 0,
  notice = "",
  until = 0,
  last = 0,
  level = 0,
  analog = [0, 0],
  heading = pi,
  camY = 0,
  beatNo = 0;
const clamp = (n, a, b) => max(a, min(n, b)),
  rand = Math.random;
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const tracking = { speed: 0, x: 0, z: 0 };
function baseFov() {
  return cam.aspect < 0.8 ? 79 : 60;
}
function resetCamera() {
  camY = pos.y;
  tracking.speed = tracking.x = tracking.z = 0;
  cam.fov = baseFov();
  cam.updateProjectionMatrix();
}
// La velocidad abre el encuadre. La dirección adelanta la mirada sin girar los controles.
function trackSpeed(dt, dx, dz) {
  const vertical = cam.aspect < .8;
  const active = !dance && !reducedMotion.matches;
  const speed = active ? hypot(dx, dz) : 0;
  const amount = clamp((speed - 1) / 6, 0, 1.35);
  const response = 1 - Math.exp(-dt * (amount > tracking.speed ? 5 : 3.8));
  tracking.speed += (amount - tracking.speed) * response;
  const lead = active ? (vertical ? .085 : .14) / max(1, speed / 9) : 0;
  const follow = 1 - Math.exp(-dt * 6);
  tracking.x += (dx * lead - tracking.x) * follow;
  tracking.z += (dz * lead - tracking.z) * follow;
  const fov = baseFov() + (vertical ? 3 : 5) * (tracking.speed < .001 ? 0 : tracking.speed);
  if (abs(cam.fov - fov) > .005 || (tracking.speed < .001 && cam.fov !== baseFov())) {
    cam.fov = fov;
    cam.updateProjectionMatrix();
  }
}
function resize() {
  if (!renderer) return;
  renderer.setPixelRatio(
    min(
      devicePixelRatio,
      (calidad.alto * 16) / 9 / innerWidth,
      calidad.alto / innerHeight,
      calidad.ratio,
    ),
  );
  renderer.setSize(innerWidth, innerHeight);
  cam.aspect = innerWidth / innerHeight;
  cam.fov = baseFov();
  cam.updateProjectionMatrix();
}
addEventListener("resize", resize);
function setup() {
  renderer = new T.WebGLRenderer({ alpha: true, antialias: true });
  document.body.prepend(renderer.domElement);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  cam = new T.PerspectiveCamera(60, 1, 0.07, 260);
  resize();
  let drag,
    canvas = renderer.domElement;
  canvas.onpointerdown = (e) => {
    drag = e.clientX;
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove = (e) => {
    if (drag != null) {
      yaw -= (e.clientX - drag) * 0.009;
      drag = e.clientX;
    }
  };
  canvas.onlostpointercapture = () => (drag = null);
  requestAnimationFrame(frame);
}
function clean() {
  enemy = null;
  if (!scene) return;
  trail = null;
  Andes.dispose();
  sunLight.shadow.dispose();
  shadow.material.dispose();
  scene.traverse((o) => {
    if (o.isInstancedMesh) o.dispose();
    if (o.material?.userData.humaFX) o.material.dispose();
    if (
      !o.isSprite &&
      o.geometry &&
      !o.geometry.userData.keep &&
      ![cube, sphere, cone, cylinder, rock].includes(o.geometry)
    )
      o.geometry.dispose();
  });
  scene = null;
}
function batch(g) {
  let types = new Map();
  g.updateMatrixWorld(true);
  g.traverse((o) => {
    if (!o.isMesh) return;
    let key = o.geometry.uuid + o.material.uuid;
    if (o.geometry.userData.keep)
      key += "/" + Math.floor((o.matrixWorld.elements[14] + 14) / 30);
    if (!types.has(key)) types.set(key, []);
    types.get(key).push(o);
  });
  g.clear();
  for (let a of types.values()) {
    let m = new T.InstancedMesh(a[0].geometry, a[0].material, a.length);
    a.forEach((o, i) => m.setMatrixAt(i, o.matrixWorld));
    if (a[0].geometry.userData.keep) {
      m.computeBoundingSphere();
      m.userData.zone = true;
    }
    g.add(m);
  }
}
function start(i, party = false) {
  if (!renderer)
    try {
      setup();
    } catch {
      modal(
        "<h2>Falta WebGL</h2>Activa la aceleración gráfica o prueba otro navegador.",
      );
      return;
    }
  clean();
  resize();
  level = i;
  select(i);
  mode = party ? "party" : "play";
  mapa.hidden = true;
  hud.hidden = false;
  $("#fps").hidden = !save.verFPS;
  fpsFrames = 0;
  fpsSince = performance.now();
  $("#fps").textContent = "… FPS";
  dialog.close();
  keys = {};
  analog = [0, 0];
  scene = new T.Scene();
  stage = group(scene);
  scene.fog = new T.FogExp2(0xa4e5ff, 0.012);
  scene.add(new T.HemisphereLight(0xfffaff, 0xc6b2fb, 1.38));
  sunLight = put(scene, new T.DirectionalLight(0xfff2cf, 2.55), -18, 29, 10);
  sunLight.castShadow = true;
  scene.add(sunLight.target);
  Object.assign(sunLight.shadow.camera, {
    left: -16,
    right: 16,
    top: 16,
    bottom: -16,
    far: 70,
  });
  sunLight.shadow.camera.updateProjectionMatrix();
  sunLight.shadow.mapSize.setScalar(calidad.sombras);
  sunLight.shadow.normalBias = 0.035;
  sunLight.shadow.bias = -0.0003;
  ground = [];
  items = [];
  gates = [];
  drops = [];
  fx = [];
  water = null;
  player = character(scene);
  player.onStep = side => {
    const f = floorAt(pos.x, pos.z);
    if (f && abs(pos.y-f.y)<.04) {
      footstep(side, f.type);
      trail.groundHit(f.type, side);
    }
  };
  punchSide = 0;
  queuedPunch = false;
  impactPause = 0;
  boat = duck(scene, yellow);
  opponent = duck(scene, pink);
  compactModel(boat);
  compactModel(opponent);
  glider = wing(scene);
  boat.visible = opponent.visible = glider.visible = false;
  shadow = ball(scene, 0x283951, 0, 0, 0, 0.51, 0.018, 0.39);
  shadow.material = new T.MeshBasicMaterial({
    color: 0x161230,
    transparent: true,
    opacity: 0.31,
  });
  phase = "walk";
  resetMotion();
  flip = land = vy = air = yaw = spin = punch = clock = race = count = 0;
  energy = 100;
  solar = showTime = showPan = lastDance = retrato = 0;
  hud.classList.remove("fiesta");
  low = confetti = false;
  dance = party ? 1 : 0;
  heading = party ? 0 : pi;
  until = 0;
  pos.set(0, 0, 0);
  checkpoint = pos.clone();
  landscape();
  if (party) {
    platform(0, 0, 0, 8, 8);
    flags(0, 0, -3);
    for (let x of [-3, 3]) tree(x, 0, -1, 1);
  } else {
    track("play");
    if (!i) lake();
    if (i === 1) canyon();
    if (i === 2) volcano();
  }
  batch(stage);
  scene.traverse((o) => {
    if (
      o.isMesh &&
      o !== shadow &&
      !o.userData.unlit &&
      !o.material.userData.humaFX
    ) {
      o.receiveShadow = true;
      o.castShadow = true;
    }
  });
  trail = createTrail();
  resetCamera();
  player.root.position.copy(pos);
  setScore(party ? -1 : i);
  tone(660);
  update(0);
}
function homeMap() {
  mode = "map";
  setScore(3);
  hud.hidden = true;
  mapa.hidden = false;
  dialog.close();
  persist();
  select(level);
  renderer?.clear();
  clean();
}
$("#home").onclick = homeMap;
$("#dance").onclick = () => start(selected, true);
function tree(x, y, z, s) {
  Andes.plant(
    level === 2 ? (y >= 4 ? "nevado" : "pino") : "arbol",
    x,
    y,
    z,
    s * 0.75,
  );
}
const flags = Andes.textile,
  platform = Andes.shelf,
  landscape = Andes.init;
function pickup(kind, x, y, z) {
  items.push({o: pickupModel(kind, x, y, z), kind, y});
}
function pickupModel(kind, x, y, z) {
  let o = group(scene, x, y, z);
  if (kind === "box") {
    for (let s of [-1, 1]) {
      for (let j of [-1, 1])
        box(o, 0xffbc54, 0, s * 0.554, j * 0.651, 1.3, 0.143, 0.143);
      for (let k of [-1, 1])
        box(o, 0xffac29, s * 0.65, 0, 0, 0.12, 0.14, 1.47).rotation.x =
          k * 0.785;
    }
    Andes.wood(o, 0, 0, 0, 1.25, 1.25, 1.25, 0xbd7c52);
    for (let x of [-0.55, 0.55])
      for (let y of [-0.55, 0.55])
        for (let z of [-0.74, 0.74]) ball(o, 0x6d4121, x, y, z, 0.05);
    for (let s of [-1, 1]) {
      for (let j of [-1, 1]) {
        box(o, 0xffbb42, s * 0.548, j * 0.548, 0, 0.16, 0.16, 1.37);
        box(o, 0xee9730, s * 0.548, 0, j * 0.64, 0.16, 1.22, 0.13);
      }
      box(o, 0xffad24, 0, 0, s * 0.654, 1.39, 0.156, 0.13).rotation.z =
        0.79 * s;
      box(o, 0xffb63f, 0, 0, s * 0.66, 1.39, 0.156, 0.13).rotation.z =
        -0.79 * s;
    }
  } else if (kind === "flower") {
    for (let i = 0; i < 7; i++)
      ball(o, pink, 0.34 * sin(i * 0.898), 0.34 * cos(i * 0.898), 0, 0.206);
    ball(o, yellow, 0, 0, 0.06, 0.253);
  } else if (kind === "sun") {
    ball(o, yellow, 0, 0, 0, 0.66, 0.66, 0.24);
    for (let j = 0; j < 12; j++) {
      let a = (j * pi) / 6;
      obj(
        o,
        cone,
        0xff9412,
        0.87 * sin(a),
        0.87 * cos(a),
        0,
        0.19,
        0.55,
        0.18,
      ).rotation.z = -a;
    }
  } else {
    cyl(o, 0xff9b00, 0, 0, 0, 0.342, 0.131, 0.342).rotation.x = pi / 2;
    ring(o, yellow, 0, 0, 0, 0.29, 0.06);
    box(o, 0xffef49, 0, 0, 0, 0.23, 0.23, 0.17).rotation.z = 0.785;
  }
  compactModel(o);
  if (kind !== "box")
    Andes.halo(
      o,
      kind === "flower" ? 0xff5281 : 0xffbd23,
      kind === "sun" ? 4 : 1.98,
    );
  return o;
}
function base() {
  platform(0, 0, 0, 12, 10);
  Andes.startGarden();
  flags(0, 0, -4);
  for (let s of [-1, 1]) {
    pickup("box", s * 2, 0.67, -2);
  }
  pickup("flower", 1.22, 1, -0.91);
  pickup("coin", 0, 1, -2.88);
}
function gate(x, y, z, i) {
  let o = group(scene, x, y, z);
  ring(o, [yellow, pink, lime, 0x08cdff][i % 4], 0, 0, 0, 2.64, 0.21);
  ring(o, white, 0, 0, 0.05, 2.43, 0.062);
  gates.push(o);
  pickup("coin", x, y, z);
}
function lake() {
  base();
  platform(0, 0, -7, 4, 6, "bridge");
  boat.visible = true;
  boat.rotation.y = pi;
  boat.position.set(0, -0.28, -10);
  Andes.laguna();
  for (let i = 0; i < 8; i++)
    gate([0, 4, 5, 0, -5, -3, 2, 0][i], 1.33, -20 - i * 11, i);
  flags(0, 0, -104);
  opponent.visible = true;
  opponent.position.set(-3, -0.23, -10);
  opponent.rotation.y = pi;
}
function canyon() {
  phase = "fall";
  pos.set(0, 21, 22);
  glider.visible = true;
  base();
  Andes.selva();
  for (let i = 1; i < 5; i++)
    pickup("coin", sin(i * 2) * 2, 22 - i * 4, 22 - i * 4.4);
  for (let i = 1; i <= 9; i++) {
    let x = sin(i * 1.4) * 2.35,
      y = i * 1.53,
      z = -3 - i * 5;
    if (i === 4) enemy = createSaltarin(x, y, z);
    platform(x, y, z, 5, 4, i % 3 === 0 ? "branch" : "leaf");
    pickup(i % 3 ? "coin" : "box", x, y + 0.85, z);
  }
  platform(0, 15, -55, 5, 10, "bridge");
  flags(0, 15, -59);
  pickup("sun", 0, 16.5, -58);
}
function volcano() {
  base();
  for (let i = 1; i <= 6; i++) {
    let x = sin(i * 1.45) * 2,
      y = i * 1.51,
      z = -3 - i * 5;
    if (i === 3) {
      platform(x, y, z, 9, 4);
      enemy = createChuro(x, y, z);
      pickup("coin", x + 2.7, y + 0.78, z);
      continue;
    }
    platform(x, y, z, 6, 4);
    pickup(i % 2 ? "coin" : "box", x, y + 0.78, z);
    tree(x + (i % 2 ? 1 : -1) * 2.37, y, z, 1);
  }
  platform(0, 10.5, -39, 9, 6);
  glider.visible = true;
  glider.position.set(0, 10.6, -40);
  for (let i = 0; i < 9; i++)
    gate(sin(i * 1.27) * 4, 13 + sin(i * 0.72) * 2.5, -50 - i * 10, i);
  Andes.paramo();
}
// Un solo lote de fragmentos reutilizables para huellas, viento y agua.
let trail;
function createTrail() {
  const capacity = Math.ceil(100 * calidad.densidad);
  const material = new T.MeshBasicMaterial({transparent: true, opacity: .82, depthWrite: false});
  material.userData.humaFX = true;
  const mesh = new T.InstancedMesh(new T.OctahedronGeometry(1), material, capacity);
  mesh.frustumCulled = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  mesh.count = 0;
  scene.add(mesh);
  const pool = Array.from({length: capacity}, () => ({
    p: new V(), v: new V(), color: new T.Color(), life: 0,
  }));
  const shape = new T.Object3D();
  let next = 0, spray = 0, wind = 0;
  function emit(kind, color, size, duration, x, y, z, dx, dy, dz) {
    const a = pool[next];
    next = (next + 1) % capacity;
    a.kind = kind;
    a.color.setHex(color);
    a.size = size;
    a.life = a.duration = duration;
    a.p.set(x, y, z);
    a.v.set(dx, dy, dz);
    a.angle = rand() * 2 * pi;
  }
  function groundHit(surface, side, impact = 0) {
    if (reducedMotion.matches || mode === "party" || dance) return;
    const wood = surface === "bridge";
    const snow = level === 2 && pos.y >= 4;
    const offset = impact ? 0 : (side ? .21 : -.21);
    const count = Math.ceil((impact ? 9 * impact : 3) * calidad.densidad);
    for (let i = 0; i < count; i++) {
      const angle = 2 * pi * (i + rand()) / count;
      const speed = .45 + rand() * (impact ? 2 * impact : .8);
      const color = wood ? 0xd9a476 : snow ? 0xe5faff :
        level === 1 ? (i % 2 ? 0xaddb59 : 0x65b85e) : (i % 2 ? 0xefce97 : 0xffe7ba);
      emit("dust", color, (.04 + rand() * .055) * (wood ? .55 : 1), .25 + rand() * .24,
        pos.x + cos(heading) * offset, pos.y + .07, pos.z - sin(heading) * offset,
        cos(angle) * speed - vx * .12, .8 + rand() * (1 + impact), sin(angle) * speed - vz * .12);
    }
  }
  function tick(dt, t, forwardSpeed) {
    if (reducedMotion.matches) return clear();
    if (phase === "boat") {
      const speed = clamp(forwardSpeed / 8, .5, 1.5);
      spray += dt * 34 * speed * calidad.densidad;
      while (spray >= 1) {
        spray--;
        for (const side of [-1, 1])
          emit("spray", rand() < .5 ? 0xffffff : 0x91efff, .05 + rand() * .055, .45,
            pos.x + side * .56, .04, pos.z + .38,
            side * (1 + rand() * 2), 1 + rand() * 2 * speed, 1 + rand() * 2);
      }
    }
    if (level && mode !== "party") {
      const leaves = level === 1;
      wind += dt * (leaves ? 5 : 14) * calidad.densidad;
      while (wind >= 1) {
        wind--;
        emit(leaves ? "leaf" : "snow", leaves ? (rand() < .5 ? 0xbde963 : 0xffca56) : 0xe9faff,
          leaves ? .12 : .042, 3.2, pos.x + rand() * 14 - 8, pos.y + 3 + rand() * 4,
          pos.z - rand() * 14, leaves ? .7 : 2.2, -1.4 - rand(), .25);
      }
    }
    let n = 0;
    for (const a of pool) {
      if (a.life <= 0 || (a.life -= dt) <= 0) continue;
      const leaf = a.kind === "leaf";
      if (leaf || a.kind === "snow") a.p.x += dt * sin(t * 3 + a.angle);
      else a.v.y -= dt * (a.kind === "spray" ? 14 : 10);
      a.p.addScaledVector(a.v, dt);
      if (a.kind === "spray" && a.p.y < 0) { a.life = 0; continue; }
      const size = a.size * min(1, a.life / a.duration * 2);
      shape.position.copy(a.p);
      shape.rotation.set(t * 4 + a.angle, a.angle + t * 2, leaf ? sin(t * 4 + a.angle) : a.angle);
      shape.scale.set(size, size * (leaf ? .2 : .82), size * (leaf ? 1.7 : 1));
      shape.updateMatrix();
      mesh.setMatrixAt(n, shape.matrix);
      mesh.setColorAt(n++, a.color);
    }
    mesh.count = n;
    if (n) mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
  }
  function clear() {
    if (mesh.count) for (const a of pool) a.life = 0;
    mesh.count = spray = wind = 0;
  }
  return {groundHit, tick, clear};
}
// El premio se acredita al romper la caja. La animación nunca se recoge dos veces.
function cratePrize(p, roll = rand()) {
  const amount = roll < .55 ? 3 : roll < .85 ? 5 : 10;
  const kind = amount === 3 ? "coin" : amount === 5 ? "flower" : "sun";
  const o = pickupModel(kind, p.x, p.y, p.z);
  o.scale.setScalar(.01);
  fx.push({o, prize:kind, baseY:p.y, life:1.2});
  if (kind === "flower") confetti = player.flower.visible = true;
  const title = kind === "flower" ? "¡Flor de confeti!" : kind === "sun" ? "¡Sol de oro!" : "¡Tesoro!";
  say(title + "  +" + amount + " monedas", 1.5);
  rewardSound(true);
  return amount;
}
function showPrize(a) {
  const t = 1.2 - a.life, reduced = reducedMotion.matches;
  const rise = reduced ? 1 : 1 - (1 - clamp(t/.42,0,1))**3;
  const size = a.prize === "coin" ? 1.64 : a.prize === "flower" ? 1.24 : .59;
  a.o.position.y = a.baseY + 2.05*rise + (reduced ? 0 : .16*sin(t*8));
  a.o.quaternion.copy(cam.quaternion);
  if (!reduced) a.o.rotateY(2*pi*rise);
  a.o.scale.setScalar(size * rise * clamp(a.life/.22,0,1));
  if (a.life <= 0) a.o.traverse(m => {
    if (m.isMesh) m.geometry.dispose();
  });
}
function smashCrate(p) {
  const strong = !reducedMotion.matches;
  player.effects.impact(p.clone().add(new V(0,.32,0)), true);
  impactPause = strong ? .067 : .025;
  sample(muestrasHuma.length - 1, .84, .94 + rand() * .12);
  sweepFx(152, 42, .18, .24);
  sweepFx(820, 175, .055, .08);
  if (strong) {
    const ring = put(scene, new T.Mesh(shotRing, shotInk[1]), p.x, p.y+.16, p.z);
    ring.quaternion.copy(cam.quaternion);
    ring.scale.setScalar(.32);
    fx.push({o:ring, shock:true, life:.20});
  }
  const count = strong ? 16 : 5;
  for (let i=0; i<count; i++) {
    const angle = (i + rand()) * 2*pi/count;
    const speed = (strong ? 3 : 1) * (1 + rand());
    const length = .2 + rand()*.43;
    const o = box(scene, [0xa94d1c,0xffb43c,0xe48933,0xffda86][i%4],
      p.x+.32*cos(angle),p.y+.2,p.z+.32*sin(angle),length,.07+rand()*.09,.085);
    o.rotation.set(rand()*pi,angle,rand()*pi);
    fx.push({o, wood:o.scale.clone(), life:.48+rand()*.26,
      v:new V(speed*cos(angle), 2+rand()*4, speed*sin(angle))});
    if (strong && i%2===0) {
      const spark=put(scene,new T.Mesh(rock,shotInk[3]),p.x,p.y+.2,p.z);
      spark.scale.setScalar(.12);
      fx.push({o:spark,spark:true,life:.24,v:new V(8*cos(angle),rand()*7,8*sin(angle))});
    }
  }
}
function burst(v, n = 18) {
  for (let i = 0; i < n; i++) {
    let o = box(
      scene,
      [yellow, red, blue, lime, white][i % 5],
      v.x,
      v.y + 0.6,
      v.z,
      0.09,
      0.18,
      0.06,
    );
    fx.push({
      o,
      v: new V(rand() * 8 - 4, rand() * 7, rand() * 8 - 4),
      life: 0.75,
    });
  }
}
function say(s, d = 1.7) {
  notice = s;
  until = elapsed + d;
}
// Distancias en unidades del mundo, tiempos en segundos.
const physics = {
  gravity: 24, coyote: .11, buffer: .12, shortJumpSpeed: 8.8,
  acceleration: 56, brake: 80, turn: 92, airControl: 38, airBrake: 24,
};
let vx = 0, vz = 0, offEdge = 0, bufferedJump = 0, jumpPointer = null;
function resetMotion() {
  vx = vz = offEdge = bufferedJump = 0;
  jumpPointer = null;
}
function reset() {
  if (mode === "party") return;
  if (phase === "boat" || phase === "fly" || phase === "fall")
    return start(level);
  resetMotion();
  pos.copy(checkpoint);
  enemy?.reset();
  flip = land = spin = vy = air = yaw = dance = 0;
  trail.clear();
  resetCamera();
  say("¡Otra vez!");
}
function finish(won = true) {
  phase = "end";
  if (won && !save.suns.includes(level)) save.suns.push(level);
  persist();
  track(won ? "win" : "retry");
  modal(
    "<h2>" +
      (won
        ? save.suns.length === 3
          ? "¡Volvió la fiesta!"
          : "¡Sol recuperado!"
        : "¡Casi lo tienes!") +
      "</h2><p>" +
      (won
        ? names[level] +
          " · " +
          save.suns.length +
          " de 3 soles. " +
          (save.suns.length === 3
            ? "Desbloqueaste el baile del sol."
            : "En el mapa, toca el contador de soles para equipar una habilidad.")
        : level === 0
          ? "Pasaste " +
            count +
            " de 8 aros. Mantén ↑ y atraviesa los ocho antes que el pato rosa."
          : "Los aros recargan tu ala. Usa ↑ para subir y ↓ para bajar.") +
      '</p><button class="gold" id="again">' +
      (won ? "Ir al mapa" : "Reintentar") +
      '</button><button class="pink" id="donate">♥ Apoyar</button>',
  );
  $("#again").onclick = () => (won ? homeMap() : start(level));
  $("#donate").onclick = () => {
    homeMap();
    support();
  };
}
dialog.onclose = () => {
  if (phase === "end" && mode !== "map" && !dialog.open) homeMap();
};
function startPunch() {
  punchSide = 1 - punchSide;
  punch = 0.44;
  queuedPunch = false;
  tone(158 + punchSide * 23, 0.15, "triangle");
}
// Geometrías compartidas por todos los disparos.
const shotRing = new T.TorusGeometry(1,.065,6,28);
shotRing.userData.keep = true;
const shotInk = [0xff337a,0xffcd19,0x24eeff,0xfff9d9].map(
  color => new T.MeshBasicMaterial({color})
);
function shootFlower() {
  const muzzle = player.flower.getWorldPosition(new V());
  const dir = new V(sin(heading),0,cos(heading));
  const o = group(scene,...muzzle.toArray());
  o.rotation.y = heading;
  const core = put(o,new T.Mesh(sphere,shotInk[3]),0,0,0);
  core.scale.set(.17,.17,.33);
  for (let j=0; j<6; j++) {
    const a = j*pi/3;
    const petal = put(o,new T.Mesh(rock,shotInk[j%3]),.21*cos(a),.21*sin(a),-.07);
    petal.scale.set(.095,.095,.19);
  }
  const halo = put(scene,new T.Mesh(shotRing,shotInk[1]),...muzzle.toArray());
  halo.rotation.y = heading;
  fx.push({o:halo, pulse:true, life:.16});
  fx.push({o,shot:true,life:1,v:dir.multiplyScalar(24),trail:0,
    target:pos.clone().add(new V(0,1.18,0))});
  player.effects.impact(muzzle,false);
  shotSound();
}
function launchJump() {
  offEdge = bufferedJump = 0;
  air++;
  vy = save.skill === 0 ? 11.65 : 10.7;
  sample(air - 1, .54, (air === 1 ? 1 : 1.13) + rand()*.09);
  sweepFx(air === 1 ? 180 : 340, air === 1 ? 620 : 930,.26,.072);
  if (air === 1) sample(3,.34,1.23);
  land = 0;
  if (air === 2) {
    flip = 0.57;
    burst(pos, 6);
  }
}
function action(k) {
  if (dialog.open) return;
  if (mode === "map") {
    if (k === "ArrowLeft" || k === "KeyA") change(-1);
    if (k === "ArrowRight" || k === "KeyD") change(1);
    if (k === "Enter" || k === "Space") start(selected);
    return;
  }
  if (k === "Escape") return $("#help").click();
  if (k === "KeyR") return reset();
  if (k === "KeyC") {
    if (dance) {
      showPan += pi / 2;
    } else {
      low = !low;
      yaw = 0;
    }
    return;
  }
  if (k === "KeyB" && phase === "walk" && !air) {
    dance = (dance + 1) % (save.suns.length === 3 ? 4 : 3);
    if (mode === "party" && !dance) dance = 1;
    if (!lastDance) heading = yaw;
    spin = 0;
    say(["¡A correr!", "Zapateo", "Pato loco", "Baile del sol"][dance]);
    return;
  }
  if (phase !== "walk" || mode === "party") return;
  dance = 0;
  if (k === "Space") {
    if (air < 2) launchJump();
    else bufferedJump = physics.buffer;
  }
  if (k === "KeyJ" && !spin) {
    spin = spinLength = save.skill === 2 ? 0.74 : 0.42;
    tone(240, 0.29, "triangle");
  }
  if (k === "KeyK") {
    if (!punch) startPunch();
    else if (punch < 0.32) queuedPunch = true;
  }
  if (k === "KeyF") {
    if (!confetti) return say("Recoge la flor rosa ✦");
    shootFlower();
  }
}
addEventListener("keydown", (e) => {
  if (dialog.open) return;
  if (e.code === "Enter" && e.target.tagName === "BUTTON") return;
  if (e.code === "Space" || e.code.startsWith("Arrow") || e.code === "Enter")
    e.preventDefault();
  keys[e.code] = 1;
  if (!e.repeat) action(e.code);
});
addEventListener("keyup", (e) => (keys[e.code] = 0));
addEventListener("blur", () => {
  keys = {};
  analog = [0, 0];
});
for (let b of document.querySelectorAll("[data-k]"))
  b.onpointerdown = (e) => {
    e.preventDefault();
    if (b.dataset.k === "Space") {
      if (jumpPointer !== null) return;
      jumpPointer = e.pointerId;
      b.setPointerCapture(e.pointerId);
      b.onlostpointercapture = event => {
        if (event.pointerId === jumpPointer) jumpPointer = null;
      };
    }
    action(b.dataset.k);
  };
const pad = $("#pad");
pad.onpointerdown = (e) => {
  pad.setPointerCapture(e.pointerId);
  pad.onpointermove(e);
};
pad.onpointermove = (e) => {
  if (!pad.hasPointerCapture(e.pointerId)) return;
  let r = pad.getBoundingClientRect(),
    x = e.clientX - r.x - r.width / 2,
    y = e.clientY - r.y - r.height / 2,
    m = max(34, hypot(x, y));
  analog = [x / m, y / m];
  pad.firstChild.style.translate = analog.map((a) => a * 34 + "px").join(" ");
};
pad.onlostpointercapture = () => {
  analog = [0, 0];
  pad.firstChild.style.translate = "";
};
function floorAt(x, z) {
  return ground
    .filter(
      (p) => abs(p.x - x) < p.w / 2 + 0.17 && abs(p.z - z) < p.d / 2 + 0.17,
    )
    .at(-1);
}
function runSpeed() {
  return 7 + min(4, Math.floor(save.coins / 10)) * .19;
}
function walk(dt, x, z) {
  const speed = runSpeed() / max(1, hypot(x, z));
  const dx = (x * cos(yaw) + z * sin(yaw)) * speed;
  const dz = (z * cos(yaw) - x * sin(yaw)) * speed;
  const moving = x || z;
  if (moving) {
    heading = Math.atan2(dx, dz);
    dance = 0;
  }
  // Limitar el cambio del vector completo evita acelerar más en diagonal.
  const reversing = vx * dx + vz * dz < 0;
  const rate = air || offEdge
    ? (moving ? physics.airControl : physics.airBrake)
    : (!moving ? physics.brake : reversing ? physics.turn : physics.acceleration);
  const gap = hypot(dx - vx, dz - vz);
  const blend = gap ? min(1, rate * dt / gap) : 1;
  vx += (dx - vx) * blend;
  vz += (dz - vz) * blend;
  pos.x += vx * dt;
  pos.z += vz * dt;
  const old = pos.y;
  // Soltar recorta el ascenso una sola vez sin alterar la caída.
  if (!keys.Space && jumpPointer === null) vy = min(vy, physics.shortJumpSpeed);
  pos.y += (vy - physics.gravity * dt / 2) * dt;
  vy -= physics.gravity * dt;
  let f = floorAt(pos.x, pos.z);
  if (f && old >= f.y - 0.05 && pos.y <= f.y && vy <= 0) {
    pos.y = f.y;
    if (air) {
      const weight = clamp(-vy / 7, .75, 1.6);
      footstep(0, f.type, weight);
      trail.groundHit(f.type, 0, weight);
      sample(4,.28,.8);
      land = 0.205;
      flip = 0;
    }
    offEdge = air = vy = 0;
    if (f.type !== "bridge") checkpoint.set(f.x, f.y, f.z);
    if (bufferedJump > 0) launchJump();
  } else if (!air) {
    offEdge += dt;
    if (offEdge >= physics.coyote) air = 1;
  }
  bufferedJump = max(0, bufferedJump - dt);
  if (pos.y < checkpoint.y - 6) reset();
  shadow.visible = !!f && f.y <= pos.y + 0.1;
  if (f) shadow.position.set(pos.x, f.y + 0.024, pos.z);
  if (mode === "party") return;
  if (!level && pos.z < -8.4 && abs(pos.x) < 2.6 && pos.y > -1) {
    phase = "boat";
    dance = 0;
    pos.set(0, 0.36, -10);
    yaw = 0;
    opponent.visible = true;
    say("↑ Acelera  ·  ← → Gira");
  }
  if (level === 2 && pos.z < -38 && pos.y >= 10 && abs(pos.x) < 4.6) {
    phase = "fly";
    dance = 0;
    pos.set(0, 11.5, -40);
    yaw = 0;
    say("↑ Sube   ↓ Baja   ·   Busca los aros");
  }
}
function drive(dt, x, z) {
  let fly = phase === "fly";
  race += dt;
  pos.x = clamp(pos.x + x * dt * (fly ? 10 : 9), -8, 8);
  pos.z -= dt * (fly ? 10 : 8 - z * 4);
  heading = pi - x * 0.45;
  shadow.visible = false;
  if (fly) {
    pos.y = clamp(pos.y - z * dt * 8 - dt * 0.48, 2, 19);
    energy -= dt * 21;
    glider.position.copy(pos);
    glider.rotation.z = -x * 0.33;
    glider.rotation.x = 0.13;
    if (energy <= 0) return finish(false);
  } else {
    pos.y = 0.36 + 0.07 * sin(elapsed * 7);
    boat.position.set(pos.x, pos.y - 0.63, pos.z);
    boat.rotation.set(0.08 * sin(elapsed * 5), heading, -x * 0.2);
    opponent.position.z = -10 - race * 9.1;
    opponent.position.x = -3 + sin(race * 2) * 2;
    if (race > 10.35) return finish(false);
  }
  for (let g of gates)
    if (
      g.visible &&
      abs(pos.z - g.position.z) < 1.6 &&
      hypot(pos.x - g.position.x, pos.y + 1 - g.position.y) < 2.71
    ) {
      g.visible = false;
      energy = min(100, energy + 36);
      count++;
      tone(940, 0.25);
      burst(pos);
      if (!fly) pos.z -= 0.6;
    }
  if (pos.z < (fly ? -136 : -104)) finish(fly || count === 8);
}
function update(dt) {
  elapsed += dt;
  clock += dt;
  let held = (a, b) => keys[a] || keys[b] || 0,
    x = analog[0] + held("KeyD", "ArrowRight") - held("KeyA", "ArrowLeft"),
    z = analog[1] + held("KeyS", "ArrowDown") - held("KeyW", "ArrowUp");
  if (mode === "party") x = z = 0;
  flip = max(0, flip - dt);
  land = max(0, land - dt);
  spin = max(0, spin - dt);
  punch = max(0, punch - dt);
  if (phase !== "walk" || dance) {
    queuedPunch = false;
    punch = 0;
  }
  if (queuedPunch && punch < 0.052) startPunch();
  const oldPhase = phase, oldX = pos.x, oldZ = pos.z;
  if (phase === "walk") walk(dt, x, z);
  else if (phase === "fall") {
    pos.z = max(0, pos.z - 5 * dt);
    pos.x = clamp(pos.x + dt * x * 6, -4, 4);
    pos.y = max(0, pos.y - dt * (clock < 3.5 ? 4 : 8));
    glider.position.copy(pos);
    glider.visible = clock < 3.5;
    shadow.visible = false;
    if (!pos.y) {
      phase = "walk";
      burst(pos);
      say("¡Sube hasta el puente!");
    }
  } else if (phase !== "end") drive(dt, x, z);
  if (phase === "end") return;
  // Ignorar teletransportes al subir al pato o desplegar el ala delta.
  const driving = dt > 0 && oldPhase === phase && (phase === "boat" || phase === "fly");
  trackSpeed(dt, driving ? (pos.x - oldX) / dt : vx, driving ? (pos.z - oldZ) / dt : vz);
  trail.tick(dt, elapsed, driving ? (oldZ - pos.z) / dt : 0);
  for (let o of drops) {
    o.position.y -= dt * 19;
    if (o.position.y < -11) o.position.y = 30;
  }
  for (let a of fx) {
    a.life -= dt;
    if (a.prize) showPrize(a);
    else if (a.shock) {
      const t = clamp(1-a.life/.20,0,1);
      a.o.scale.setScalar(.32+1.64*(1-(1-t)**2));
      a.o.visible = a.life > .01;
    } else if (a.pulse) {
      a.o.scale.setScalar(.16 + (.16-a.life)*4.7);
    } else if (a.shot) {
      // El proyectil converge desde la mano al eje de puntería del jugador.
      a.target.addScaledVector(a.v,dt);
      a.o.position.addScaledVector(a.v,dt).lerp(a.target,1-Math.exp(-dt*17));
      a.o.rotation.z += dt*16;
      a.trail -= dt;
      if (a.trail <= 0) {
        a.trail += .018;
        const p = a.o.position;
        const spark = put(scene,new T.Mesh(rock,shotInk[Math.floor(rand()*4)]),p.x,p.y,p.z);
        fx.push({o:spark, spark:true, life:.19, v:new V(rand()*3-1.5,rand()*3,rand()*3-1.5)});
      }
    } else {
      if (a.wood) {
        a.o.scale.copy(a.wood).multiplyScalar(clamp(a.life/.23,0,1));
        a.o.rotation.z += 11*dt;
      }
      if (a.spark) a.o.scale.setScalar(max(0,a.life)*.72);
      a.v.y -= dt * 17;
      a.o.position.addScaledVector(a.v, dt);
      a.o.rotation.x += dt * 8;
    }
    if (a.life <= 0) scene.remove(a.o);
  }
  fx = fx.filter((a) => a.life > 0);
  for (let { o, kind, y } of items) {
    if (!o.visible) continue;
    let crate = kind === "box",
      p = o.position,
      d = hypot(pos.x - p.x, pos.z - p.z),
      high = abs(pos.y + 1 - p.y);
    if (!crate) {
      o.rotation.y += dt * 2;
      p.y = y + sin(elapsed * 3 + p.x) * 0.14;
    }
    if (crate) {
      let shot = fx.find((a) => a.shot && a.life > 0 && a.o.position.distanceTo(p) < 1.23);
      if (shot) {
        shot.life = 0;
        shot.o.visible = false;
        shotSound(true);
      }
      else if (
        high > 1.58 ||
        !(
          (spin && spin < 0.86 * spinLength && d < 2.35) ||
          (punch <= 0.265 &&
            punch > 0.149 &&
            d < 1.9 &&
            ((p.x - pos.x) * sin(heading) + (p.z - pos.z) * cos(heading) >
              d * 0.14 ||
              d < 0.87)) ||
          (vy < -4 && pos.y > p.y && pos.y < p.y + 0.67 && d < 0.96)
        )
      )
        continue;
    } else if (
      kind === "coin" && save.skill === 1
        ? d > 4.5 || high > 3
        : d > 1.36 || high > 1.64
    )
      continue;
    o.visible = false;
    if (crate) smashCrate(p);
    else {
      burst(p,9);
      if (kind === "coin") rewardSound();
      else tone(800,.19);
    }
    if (kind === "sun") return finish();
    if (kind === "flower") {
      confetti = player.flower.visible = true;
      say("¡Flor de confeti!  F / ✦");
    } else {
      save.coins += crate ? cratePrize(p) : 1;
      persist();
    }
  }
  if (phase === "walk") enemy?.update(dt);
  let flying = phase === "fly" || phase === "fall";
  sunLight.position.set(pos.x - 15, pos.y + 29, pos.z + 8);
  sunLight.target.position.copy(pos);
  player.root.position.copy(pos);
  if (phase !== "walk") {
    resetMotion();
    flip = land = air = vy = 0;
  }
  const delta = heading - player.root.rotation.y;
  player.root.rotation.y += dt
    ? Math.atan2(sin(delta), cos(delta)) * (1 - Math.exp(-dt * 22))
    : delta;
  player.pose(
    elapsed,
    phase === "walk" ? min(1, hypot(vx, vz) / runSpeed()) : 0,
    air,
    spin,
    punch,
    dance,
    flying,
    flip,
    land,
    vy,
    spinLength,
    dt,
    punchSide,
    phase === "boat",
    Math.atan2(sin(delta), cos(delta)),
    runSpeed() / 7,
    air && vy < 0 ? pos.y - (floorAt(pos.x, pos.z)?.y ?? -Infinity) : Infinity,
  );
  if (dance !== lastDance) {
    setScore(dance ? -1 : level);
    beatNo = -1;
    lastDance = dance;
    hud.classList.toggle("fiesta", !!dance);
    if (!dance) showPan = 0;
  }
  if (dance) {
    const n = Math.floor(player.danceBeat * 2);
    if (n !== beatNo) {
      beatNo = n;
      const note = Huma.dances[dance].notes[n % 16];
      if (note) tone(note, 0.185, "triangle");
      if (n % 2 === 0) tone(n % 4 ? 147 : 98, 0.19, "sine");
      if (n % 8 === 0 && n) burst(pos, 7);
    }
    const angle = showPan * (1 - Math.exp(-dt * 9));
    yaw += angle;
    showPan -= angle;
  }
  // Entrada y retirada suaves. El pulso mueve la cámara con mucha menos amplitud que la cabeza.
  showTime = clamp(showTime + dt * (dance ? 1.65 : -3.8), 0, 1);
  const close = showTime * showTime * (3 - 2 * showTime),
    beat = player.danceBeat;
  const orbit = yaw + close * 0.105 * sin(beat * pi * 0.25);
  solar += ((dance === 3 ? 1 : 0) - solar) * (1 - Math.exp(-dt * 9));
  const focus = 1.36 + 0.105 * solar;
  const danceDistance = Math.max(
    3.12 + 0.24 * solar + 0.035 * cos(pi * beat),
    (cam.aspect < .8 ? 1.91 : 2.43) / cam.aspect,
  );
  const dolly = (v, d) => v + (d - v) * close;
  // La cámara baja se acerca en reposo y recupera el campo de visión al moverse.
  const cerca = low && phase === "walk" && !dance && !air && !spin && !x && !z;
  retrato +=
    ((cerca ? 1 : 0) - retrato) * (1 - Math.exp(-dt * (cerca ? 4.8 : 11)));
  const distancia = Math.max(2.97, 1.28 / cam.aspect);
  const zoom = dolly(
    (low ? 6.3 : phase === "walk" ? 7.1 : 8.4) * (1 - retrato) +
      distancia * retrato,
    danceDistance,
  );
  // Amortiguar el despegue y seguir antes el descenso para ver dónde aterrizar.
  const lift = phase === "walk" && air && !reducedMotion.matches;
  const verticalRate = lift ? (vy > 0 ? 6 : 12) : 9;
  camY += (pos.y - camY) * (1 - Math.exp(-dt * verticalRate));
  const normalHeight = low
    ? 2.15 - 0.54 * retrato
    : phase === "fall"
      ? 7
      : phase === "fly"
        ? 5.33
        : phase === "walk"
          ? 3.6
          : 4.8;
  const normalTarget =
    phase === "fly"
      ? 1.74
      : level && phase === "walk"
        ? 1.74 - 0.4 * retrato
        : phase === "walk"
          ? 1.69 - 0.35 * retrato
          : 1.06;
  cam.position.set(
    pos.x + sin(orbit) * zoom,
    camY + dolly(normalHeight, focus + 0.14),
    pos.z + cos(orbit) * zoom,
  );
  cam.lookAt(
    pos.x + tracking.x * (1 - close),
    camY + dolly(normalTarget, focus),
    pos.z + tracking.z * (1 - close),
  );
  $("#score").textContent =
    "◉ " + save.coins + "　Nv. " + (1 + Math.floor(save.coins / 10));
  $("#mission").textContent =
    elapsed < until
      ? notice
      : dance
        ? "♫ " + Huma.dances[dance].name + " · B / ♫ para cambiar"
        : phase === "fall"
          ? "Planea entre las cascadas"
          : phase === "boat"
            ? "Aros " +
              count +
              "/8　·　" +
              max(0, 10.35 - race).toFixed(1) +
              " s"
            : phase === "fly"
              ? "Energía " + Math.ceil(energy) + "%　·　Aros " + count + "/9"
              : [
                  "Sube al pato al final del muelle",
                  "Doble salto hasta el puente",
                  "Sube hasta el ala delta",
                ][level];
}
function renderWorld() {
  for (let m of stage.children)
    if (m.userData.zone) {
      let d =
        m.boundingSphere.center.distanceTo(cam.position) -
        m.boundingSphere.radius;
      m.visible = d < calidad.alcance;
      m.castShadow = d < 21;
    }
  renderer.render(scene, cam);
}
function frame(t) {
  requestAnimationFrame(frame);
  let dt = min(0.1, (t - last) / 1000);
  last = t;
  if (mode === "map" || dialog.open || document.hidden) {
    fpsSince = t;
    fpsFrames = 0;
    return;
  }
  if (impactPause > 0) {
    let hold = min(dt, impactPause);
    dt -= hold;
    impactPause -= hold;
  }
  while (dt > 0.00001 && !dialog.open) {
    let step = min(dt, 0.016);
    update(step);
    dt -= step;
    if (impactPause > 0) break;
  }
  Andes.tick(elapsed, pos);
  renderWorld();
  if (save.verFPS) {
    fpsFrames++;
    if (t - fpsSince > 700) {
      $("#fps").textContent =
        Math.round((1000 * fpsFrames) / (t - fpsSince)) + " FPS";
      fpsSince = t;
      fpsFrames = 0;
    }
  }
}
