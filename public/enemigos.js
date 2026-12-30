// Las piezas de cada enemigo se dibujan juntas, con color por vértice.
function enemyMesh(build) {
  const vertices = [], colors = [];
  function part(shape, color, x, y, z, w = 1, h = w, d = w, tilt = 0) {
    shape.scale(w, h, d).rotateZ(tilt).translate(x, y, z);
    const points = shape.attributes.position, ink = new T.Color(color);
    const count = shape.index ? shape.index.count : points.count;
    for (let i = 0; i < count; i++) {
      const k = shape.index ? shape.index.getX(i) : i;
      vertices.push(points.getX(k), points.getY(k), points.getZ(k));
      colors.push(ink.r, ink.g, ink.b);
    }
    shape.dispose();
  }
  const oval = (...args) => part(new T.SphereGeometry(1, 7, 5), ...args);
  const mark = (...args) => part(new T.BoxGeometry(), ...args);
  build(oval, mark, part);
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({vertexColors:true, roughness:.8});
  mat.userData.humaFX = true; // clean() libera el material al salir del nivel.
  return new T.Mesh(geo, mat);
}

// El ataque se mide respecto al origen de la malla, incluso durante el salto.
function defeatEnemy(mesh, top) {
  const p = mesh.position;
  const ax = pos.x - p.x, az = pos.z - p.z;
  const dist = hypot(ax, az), height = pos.y - p.y;
  const shot = fx.find(a => a.shot && a.life > 0 &&
    hypot(a.o.position.x-p.x, a.o.position.y-p.y-top*.7, a.o.position.z-p.z) < .92);
  const stomp = dist < 1 && vy < 0 && height >= top-.17 && height < top+.36;
  const hit = height > -.65 && height < top+.4 &&
    ((spin && dist < 2.1) || (punch > .149 && punch <= .265 && dist < 1.9 &&
      (dist < .87 || ax*sin(heading) + az*cos(heading) < -.14*dist)));
  if (shot || stomp || hit) {
    if (shot) {
      shot.life = 0;
      shot.o.visible = false;
      shotSound(true);
    }
    if (stomp) vy = 8;
    mesh.visible = false;
    burst(p);
    tone(830, .15);
    return true;
  }
  return false;
}
