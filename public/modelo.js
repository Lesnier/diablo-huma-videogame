const T = THREE,
  pi = Math.PI,
  { sin, cos, abs, hypot, min, max } = Math,
  V = T.Vector3;
const sphere = new T.SphereGeometry(1, 18, 12),
  cube = new T.BoxGeometry(),
  rock = new T.DodecahedronGeometry(),
  cylinder = new T.CylinderGeometry(1, 1, 1, 16),
  cone = new T.ConeGeometry(1, 1, 10),
  mats = new Map();
const white = 0xfff8ee,
  red = 0xee1047,
  blue = 0x00c4fa,
  lime = 0x97e51a,
  yellow = 0xffdd0a,
  dark = 0x1c102a,
  brown = 0x8c472d,
  pink = 0xff4780;
function put(p, o, x = 0, y = 0, z = 0) {
  p.add(o);
  o.position.set(x, y, z);
  return o;
}
function group(p, ...v) {
  return put(p, new T.Group(), ...v);
}
function obj(p, g, c, x, y, z, w = 1, h = w, d = w) {
  if (!mats.has(c))
    mats.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.76 }));
  let o = put(p, new T.Mesh(g, mats.get(c)), x, y, z);
  o.scale.set(w, h, d);
  return o;
}
const ball = (p, ...a) => obj(p, sphere, ...a),
  box = (p, ...a) => obj(p, cube, ...a),
  cyl = (p, ...a) => obj(p, cylinder, ...a),
  stone = (p, ...a) => obj(p, rock, ...a);
function ring(p, c, x, y, z, r, t) {
  return obj(p, new T.TorusGeometry(r, t, 8, 36), c, x, y, z);
}
function bar(p, c, a, b, w) {
  let v = new V(...a),
    u = new V(...b),
    m = v.clone().lerp(u, 0.5),
    o = cyl(p, c, ...m.toArray(), w, v.distanceTo(u), w);
  o.quaternion.setFromUnitVectors(new V(0, 1, 0), u.sub(v).normalize());
  return o;
}
function duck(p, color) {
  let b = group(p);
  ball(b, color, 0, 0.25, 0, 1, 0.53, 1.55);
  ball(b, 0xff9a13, 0, 0.08, 0, 0.95, 0.436, 1.53);
  ball(b, color, 0, 0.93, 1.17, 0.577);
  ball(b, 0xff7511, 0, 0.865, 1.68, 0.375, 0.155, 0.32);
  for (let s of [-1, 1]) {
    ball(b, dark, s * 0.31, 1.073, 1.615, 0.075);
    ball(b, white, s * 0.325, 1.09, 1.676, 0.023);
    ball(b, color, s * 0.872, 0.46, 0, 0.24, 0.28, 0.713);
  }
  return b;
}
function wing(p) {
  let g = group(p);
  for (let s of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      let x = s * i * 0.62;
      let geo = new T.BufferGeometry();
      geo.setAttribute(
        "position",
        new T.Float32BufferAttribute(
          [
            0,
            3,
            1.4,
            x,
            2.77,
            -1.3 + i * 0.13,
            x + s * 0.62,
            2.77,
            -1.17 + i * 0.13,
          ],
          3,
        ),
      );
      geo.computeVertexNormals();
      let o = obj(g, geo, [red, yellow, blue, lime, pink][i], 0, 0, 0);
      o.material.side = T.DoubleSide;
    }
    bar(g, dark, [0, 3, 1.4], [s * 3.1, 2.77, -0.65], 0.032);
    bar(g, dark, [s * 1.4, 2.9, 0], [s * 0.88, 1.28, 0], 0.028);
  }
  return g;
}

// Combina piezas rígidas por articulación sin alterar los ejes de animación.
const ropa = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.81,
});
ropa.onBeforeCompile = (shader) => {
  shader.vertexShader =
    "varying vec2 hilo;\n" +
    shader.vertexShader.replace(
      "#include <begin_vertex>",
      "#include <begin_vertex>\n hilo=uv;",
    );
  shader.fragmentShader =
    "varying vec2 hilo;\n" +
    shader.fragmentShader.replace(
      "#include <color_fragment>",
      `#include <color_fragment>
 vec2 hiloUV=hilo*vec2(144.,81.);
 float tejido=sin(hiloUV.x*3.14+sin(hiloUV.y*3.14))*cos(hiloUV.y*3.14);
 diffuseColor.rgb*=1.+.09*tejido*(1.-smoothstep(.6,1.5,length(fwidth(hiloUV))));`,
    );
};
function compactModel(root) {
  const temp = new V();
  root.traverse((o) => {
    if (o.isMesh) return;
    const parts = o.children.filter((x) => x.isMesh && !x.material.map);
    if (parts.length < 2) return;
    let p = [],
      c = [],
      n = [],
      uv = [],
      indices = [];
    for (let part of parts) {
      part.updateMatrix();
      let geo = part.geometry,
        a = geo.attributes,
        base = p.length / 3,
        normalMatrix = new T.Matrix3().getNormalMatrix(part.matrix),
        col = part.material.color;
      for (let i = 0; i < a.position.count; i++) {
        temp.fromBufferAttribute(a.position, i).applyMatrix4(part.matrix);
        p.push(temp.x, temp.y, temp.z);
        temp.fromBufferAttribute(a.normal, i).applyNormalMatrix(normalMatrix);
        n.push(temp.x, temp.y, temp.z);
        c.push(col.r, col.g, col.b);
        uv.push(a.uv.getX(i), a.uv.getY(i));
      }
      if (geo.index) for (let ix of geo.index.array) indices.push(base + ix);
      else for (let i = 0; i < a.position.count; i++) indices.push(base + i);
      o.remove(part);
    }
    let g = new T.BufferGeometry();
    for (let [name, array] of [
      ["position", p],
      ["normal", n],
      ["uv", uv],
      ["color", c],
    ])
      g.setAttribute(
        name,
        new T.Float32BufferAttribute(array, name === "uv" ? 2 : 3),
      );
    g.setIndex(indices);
    o.add(new T.Mesh(g, ropa));
  });
}

