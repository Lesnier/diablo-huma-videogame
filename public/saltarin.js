function saltarinMesh() {
  return enemyMesh((oval, mark) => {
    const green = 0x76de19, teal = 0x00ab82, navy = 0x102352, orange = 0xff7122;
    oval(green, 0, .43, 0, .66, .42, .55);
    oval(0xffdc38, 0, .34, .23, .53, .29, .38);
    oval(green, 0, .58, .19, .63, .28, .44);
    for (const s of [-1, 1]) {
      oval(teal, s*.53, .25, -.15, .29, .25, .4);
      oval(orange, s*.52, .09, .29, .21, .085, .27);
      oval(navy, s*.34, .77, .2, .25, .26, .24);
      oval(0xffbe14, s*.34, .8, .31, .21, .22, .19);
      oval(navy, s*.34, .8, .47, .12, .15, .065);
      mark(white, s*.34-.04, .86, .534, .058, .06, .02);
      mark(navy, s*.18, .47, .604, .23, .035, .03, s*.23);
      mark(navy, s*.085, .61, .626, .04, .048, .02);
      mark(navy, s*.31, .57, -.41, .15, .15, .08, pi/4);
    }
    mark(navy, 0, .445, .626, .16, .035, .04);
    mark(0xff5541, 0, .51, -.53, .22, .22, .038, pi/4);
  });
}

function createSaltarin(x, y, z) {
  const frog = put(scene, saltarinMesh()), p = frog.position;
  const bubble = put(scene, new T.Mesh(new T.SphereGeometry(1, 10, 7),
    new T.MeshPhongMaterial({color:0xb134ff, emissive:0x4c0872,
      shininess:90, transparent:true, opacity:.78, depthWrite:false})));
  bubble.material.userData.humaFX = true;
  bubble.userData.unlit = true;
  const velocity = new V();
  let state, time, side, life;
  function reset() {
    side = 1;
    p.set(x + 1.55, y, z);
    frog.rotation.y = -.45;
    frog.scale.setScalar(1);
    state = "wait";
    time = .7;
    bubble.visible = false;
    life = 0;
  }
  reset();

  function moveBubble(dt) {
    const b = bubble.position;
    life -= dt;
    b.addScaledVector(velocity, dt);
    const d = hypot(pos.x-b.x, pos.z-b.z);
    const near = abs(pos.y+.85-b.y) < 1;
    const block = spin && near && d < 1.7;
    const floor = floorAt(b.x, b.z);
    if (block || (near && d < .72)) {
      if (!block) {
        vx = velocity.x;
        vz = velocity.z;
        vy = 4;
        air = 1;
        dance = 0;
      }
      burst(b, 5);
      sweepFx(620, 155, .13, .05);
      bubble.visible = false;
    } else if (life <= 0 || (floor && b.y < floor.y+.22)) {
      bubble.visible = false;
    }
  }

  function update(dt) {
    if (!frog.visible) return;
    if (defeatEnemy(frog, .82)) {
      bubble.visible = false;
      return;
    }
    if (bubble.visible && life > 0) moveBubble(dt);
    time -= dt;
    if (state === "wait") {
      const dx = pos.x-p.x, dz = pos.z-p.z;
      const distance = hypot(dx, dz);
      if (time > 0 || distance > 7 || pos.z < z-2.2 ||
          pos.y < y-1.9 || pos.y > y+2.6) return;
      frog.rotation.y = Math.atan2(dx, dz);
      // Fija la dirección al inflarse. La burbuja no persigue al jugador.
      velocity.set(dx, pos.y+.82-(y+.5), dz).normalize().multiplyScalar(4.3);
      state = "inflate";
      time = .85;
      bubble.position.copy(p);
      bubble.scale.setScalar(.01);
      bubble.visible = true;
      life = 0;
      sweepFx(280, 570, .35, .035);
    } else if (state === "inflate") {
      const t = clamp(1-time/.85, 0, 1);
      frog.scale.set(1+t*.23, 1-t*.1, 1);
      bubble.position.set(p.x+.67*sin(frog.rotation.y), y+.49, z+.67*cos(frog.rotation.y));
      bubble.scale.setScalar(.06+.25*t);
      if (time <= 0) {
        life = 1.9;
        state = "crouch";
        time = .38;
        sweepFx(700, 340, .14, .055);
      }
    } else if (state === "crouch") {
      frog.scale.set(1.15, .69, 1);
      if (time <= 0) {
        state = "jump";
        time = .64;
      }
    } else {
      const t = clamp(1-time/.64, 0, 1);
      p.x = x + side*1.55*(1-2*t);
      p.y = y + 4*1.35*t*(1-t);
      frog.scale.set(1, 1+.17*sin(pi*t), 1);
      if (time <= 0) {
        side *= -1;
        frog.rotation.y = -side*.45;
        state = "wait";
        time = 1.15;
      }
    }
  }
  return {reset, update};
}
