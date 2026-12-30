// Clase 4. Un carnero de una sola malla, con el origen entre las pezuñas.
function churoMesh() {
  return enemyMesh((oval, mark, part) => {
    const wool = 0xffedc6, cocoa = 0x663124;
    oval(wool, 0, .64, 0, .65, .57, .61);
    part(new T.CylinderGeometry(.65, .61, .15, 12), red, 0, .55, 0, 1, 1, .96);
    oval(cocoa, 0, .78, .44, .45, .41, .36);
    oval(0xe69860, 0, .62, .76, .25, .15, .12);
    oval(wool, 0, 1.13, .41, .32, .18, .24);
    oval(wool, 0, .76, -.56, .16);
    for (const s of [-1, 1]) {
      for (const z of [-.25, .25])
        mark(dark, s*.29, .16, z, .21, .32, .22);
      oval(white, s*.17, .89, .74, .115, .14, .065);
      mark(dark, s*.15, .88, .805, .075, .13, .025);
      mark(dark, s*.18, 1.01, .79, .31, .065, .05, s*.38);
      mark(cocoa, s*.08, .65, .875, .044, .048, .02, -s*.4);
      mark(yellow, s*.46, .55, .427, .094, .094, .07, pi/4);
      // Una curva de cinco lados por cuerno, sin anillos individuales.
      const path = [];
      for (let i = 0; i <= 16; i++) {
        const a = i*.46, r = .34 - .015*i;
        path.push(new V(s*(.32 + .025*i), .94 + r*sin(a), .35 + r*cos(a)));
      }
      part(new T.TubeGeometry(new T.CatmullRomCurve3(path), 14, .102, 5), 0xffb829, 0, 0, 0);
      part(new T.OctahedronGeometry(.105), 0xffda69, ...path.at(-1).toArray());
    }
  });
}

function createChuro(x, y, z) {
  const ram = put(scene, churoMesh()), p = ram.position;
  let state, time, direction, dx, dz;
  function enter(next, seconds = 0) {
    state = next;
    time = seconds;
  }
  function reset() {
    if (!ram.visible) return;
    p.set(x - 3, y, z);
    direction = 1;
    ram.rotation.set(0, pi/2, 0, "YXZ");
    ram.scale.setScalar(1);
    enter("patrol", 1);
  }
  reset();
  function update(dt) {
    if (!ram.visible) return;
    time -= dt;
    const ax = pos.x - p.x, az = pos.z - p.z;
    const dist = hypot(ax, az), height = pos.y - y;
    if (defeatEnemy(ram, 1)) return;
    if (state === "patrol") {
      if (abs(p.x-x) >= 3.45) direction = Math.sign(x-p.x);
      p.x += direction * dt * 1.15;
      p.z += clamp(z-p.z, -dt, dt);
      ram.rotation.y = direction*pi/2;
      if (time <= 0 && abs(pos.z-z) < 2.2 && abs(pos.x-x) < 4.6 &&
          height > -.2 && height < 1.5 && dist > .01) {
        // Fijar el rumbo antes del aviso deja tiempo para esquivar.
        dx = ax/dist;
        dz = az/dist;
        ram.rotation.y = Math.atan2(dx, dz);
        enter("warn", .78);
        tone(215, .16);
      }
    } else if (state === "warn") {
      if (time <= 0) enter("charge", 1.1);
    } else if (state === "charge") {
      p.x = clamp(p.x + dx*dt*6.8, x-3.65, x+3.65);
      p.z = clamp(p.z + dz*dt*6.8, z-1.25, z+1.25);
      if (dist < .98 && height > -.45 && height < .84) {
        vx = dx*6;
        vz = dz*6;
        vy = 5;
        air = 1;
        dance = 0;
        burst(pos, 7);
        tone(110, .18);
        enter("rest", 1.6);
      } else if (time <= 0 || abs(p.x-x) >= 3.64 || abs(p.z-z) >= 1.24) {
        enter("rest", 1.35);
      }
    } else if (time <= 0) {
      direction = p.x > x ? -1 : 1;
      enter("patrol", .55);
    }
    const warn = state === "warn", charging = state === "charge";
    ram.rotation.x = warn ? .34 : charging ? .21 : 0;
    ram.rotation.z = warn ? .07*sin(time*49) : state === "rest" ? .12*sin(time*10) : 0;
    ram.scale.y = warn ? .81 : 1 + .04*sin(elapsed*(charging ? 25 : 9));
    p.y = y + (charging ? .09*abs(sin(elapsed*23)) : 0);
  }
  return {reset, update};
}
