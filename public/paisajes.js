// Biblioteca de mallas con oclusión precalculada en Blender.
const Andes = (() => {
  const clockU = { value: 0 },
    rider = { value: new T.Vector3() },
    cache = {},
    materials = {},
    tile = new T.Texture();
  async function prepare() {
    if (tile.image) return;
    const image = new Image();
    image.src = "terreno.webp";
    await image.decode();
    tile.image = image;
    tile.needsUpdate = true;
  }
  tile.colorSpace = T.SRGBColorSpace;
  tile.anisotropy = 4;
  let flagsNear,
    butterflies = [],
    seed = 1,
    weather = [],
    movers = [],
    detail = 1;
  function rng() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const range = (a, b) => a + (b - a) * rng(),
    pick = (a) => a[Math.floor(rng() * a.length)];
  function geometry(name) {
    if (cache[name]) return cache[name];
    const [n, b64] = vivero[name],
      bytes = Uint8Array.from(atob(b64), (s) => s.charCodeAt(0)),
      dv = new DataView(bytes.buffer);
    let p = [],
      c = [],
      idx = [],
      uv = [];
    for (let i = 0; i < n; i++) {
      let j = i * 9,
        x = dv.getInt16(j, true) / 3000,
        y = dv.getInt16(j + 2, true) / 3000,
        z = dv.getInt16(j + 4, true) / 3000;
      p.push(x, y, z);
      let col = new T.Color().setRGB(
        bytes[j + 6] / 255,
        bytes[j + 7] / 255,
        bytes[j + 8] / 255,
        T.SRGBColorSpace,
      );
      c.push(col.r, col.g, col.b);
      uv.push(0.5 + 0.35 * (x + 0.56 * z), 0.5 + 0.38 * (y - 0.43 * z));
    }
    for (let j = n * 9; j < bytes.length; j += 2)
      idx.push(dv.getUint16(j, true));
    let geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(c, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    geo.userData.keep = true;
    return (cache[name] = geo);
  }
  function tex(name) {
    if (cache["map" + name]) return cache["map" + name];
    const m = tile.clone(),
      a = ["sendero", "risco", "madera", "cesped"].indexOf(name);
    m.repeat.set(0.488, 0.488);
    m.offset.set(0.006 + (a % 2) * 0.5, a < 2 ? 0.506 : 0.006);
    m.needsUpdate = true;
    return (cache["map" + name] = m);
  }
  function material(name, color = 0xffffff, vc = false) {
    let key = [name, color, vc].join("/");
    if (materials[key]) return materials[key];
    let map = name === "flora" || name === "nieve" ? null : tex(name);
    let m = new T.MeshStandardMaterial({
      vertexColors: vc,
      color,
      map,
      roughness: 0.91,
      side: T.DoubleSide,
    });
    if (map) {
      m.bumpMap = map;
      m.bumpScale = name === "risco" ? 0.34 : 0.125;
    }
    if (name === "risco" && vc) {
      m.bumpMap = null;
      m.onBeforeCompile = (shader) => {
        shader.vertexShader =
          "varying vec3 piedra;varying vec3 cara;\n" +
          shader.vertexShader.replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
 #ifdef USE_INSTANCING
 piedra=(instanceMatrix*vec4(position,1.)).xyz;
 cara=normalize(mat3(instanceMatrix)*normal);
 #else
 piedra=position;cara=normal;
 #endif`,
          );
        shader.fragmentShader =
          "varying vec3 piedra;varying vec3 cara;\n" +
          shader.fragmentShader.replace(
            "#include <map_fragment>",
            `
 vec3 wt=pow(abs(cara),vec3(4.));wt/=max(.001,wt.x+wt.y+wt.z);
 vec3 co=vec3(.506)+abs(fract(piedra*.088)*2.-1.)*.487;
 diffuseColor.rgb*=texture2D(map,co.zy).rgb*wt.x+texture2D(map,co.xz).rgb*wt.y+texture2D(map,co.xy).rgb*wt.z;`,
          );
      };
    }
    if (name === "flora") {
      m.onBeforeCompile = (s) => {
        s.uniforms.tiempo = clockU;
        s.vertexShader =
          "uniform float tiempo;\n" +
          s.vertexShader.replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
 #ifdef USE_INSTANCING
 float wave=tiempo*1.7+instanceMatrix[3].x*.87+instanceMatrix[3].z*.55;
 transformed.x+=sin(wave+position.y*.65)*min(1.0,abs(position.y))*.046;
 transformed.z+=.024*sin(wave*1.37)*position.y;
 #endif`,
          );
      };
    }
    return (materials[key] = m);
  }
  function mesh(g, m, x, y, z, w = 1, h = w, d = w, rot = 0, parent = stage) {
    let o = put(parent, new T.Mesh(g, m), x, y, z);
    o.scale.set(w, h, d);
    o.rotation.y = rot;
    return o;
  }
  function plant(n, x, y, z, s = 1, a = range(0, 6.28), h = s) {
    return mesh(
      geometry(n),
      material("flora", 0xffffff, true),
      x,
      y,
      z,
      s,
      h,
      s,
      a,
    );
  }
  function crag(
    x,
    y,
    z,
    w,
    h,
    d,
    tint = 0xded6c8,
    rot = range(-0.4, 0.4),
    kind = "risco",
    n = "risco",
  ) {
    return mesh(geometry(n), material(kind, tint, true), x, y, z, w, h, d, rot);
  }
  function wood(p, x, y, z, w, h, d, c = 0xffe6be) {
    return mesh(cube, material("madera", c), x, y, z, w, h, d, 0, p);
  }
  function rod(a, b, r, c = 0xa36437) {
    return bar(stage, c, a, b, r);
  }
  function textile(x, y, z, w = 3.5) {
    let pole = group(scene);
    if (y === 0) flagsNear = pole;
    for (const s of [-1, 1]) {
      const xx = x + s * w;
      cyl(stage, 0x613523, xx, y + 2, z, 0.105, 4, 0.105);
      for (let j = 0; j < 5; j++)
        cyl(
          stage,
          [red, yellow, 0x127da0, yellow, red][j],
          xx,
          y + 3.5 + 0.08 * j,
          z,
          0.118,
          0.08,
          0.118,
        );
      ball(stage, yellow, xx, y + 4.08, z, 0.138);
    }
    const path = (t) => y + 3.29 + 0.61 * t * t;
    for (let i = 0; i < 16; i++) {
      let a = i / 8 - 1,
        b = a + 0.125;
      bar(
        pole,
        0x57311f,
        [x + a * w, path(a), z],
        [x + b * w, path(b), z],
        0.018,
      );
      let g = new T.BufferGeometry();
      g.setAttribute(
        "position",
        new T.Float32BufferAttribute(
          [-0.185, 0, 0, 0, -range(0.29, 0.52), 0.09, 0.185, 0, 0],
          3,
        ),
      );
      g.computeVertexNormals();
      let o = mesh(
        g,
        material(
          "flora",
          [0xff3849, 0xffc71a, 0x04dfee, 0xf24986, 0x8bde1b][i % 5],
        ),
        x + (a + b) * w * 0.5,
        path((a + b) * 0.5),
        z,
      );
      pole.add(o);
      o.rotation.z = a * 0.32;
    }
  }
  function bridge(x, y, z, w, d) {
    for (let j = 0; j < d * 2; j++) {
      const b = z + d * 0.5 - j * 0.5 - 0.25;
      wood(
        stage,
        x,
        y - 0.122,
        b,
        w + range(-0.1, 0.1),
        0.24,
        0.476,
        pick([0xffcb94, 0xffe1b2, 0xceaa94]),
      ).rotation.y = range(-0.013, 0.013);
      for (let s of [-1, 1])
        cyl(
          stage,
          0x503622,
          x + s * w * 0.389,
          y + 0.008,
          b,
          0.038,
          0.02,
          0.038,
        );
    }
    for (let s of [-1, 1]) {
      let a = x + s * w * 0.454;
      wood(stage, a, y - 0.32, z, 0.2, 0.19, d);
      for (let i = 0; i <= d; i += 2) {
        let b = z + d / 2 - i;
        cyl(stage, 0x623924, a, y + 0.15, b, 0.103, 1.94, 0.103);
        for (let k = 0; k < 4; k++)
          cyl(stage, 0xe4bb7b, a, y + 0.76 + k * 0.065, b, 0.126, 0.052, 0.126);
        if (i < d)
          for (let h of [0.49, 0.91])
            for (let j = 0; j < 6; j++) {
              let point = (t) => [
                a,
                y + h - 0.15 * sin((pi * t) / 6),
                b - t / 3,
              ];
              rod(point(j), point(j + 1), 0.032, 0xd4a16b);
            }
      }
    }
  }
  function patch(x, y, z, scale, rich = false) {
    let f =
      level === 2
        ? ["paja", "paja", "penca", "lupino"]
        : level === 1
          ? ["bromelia", "selva", "helecho", "fuego"]
          : ["penca", "margarita", "pasto", "lupino"];
    plant(pick(f), x, y, z, scale);
    if (rich)
      for (let j = 0; j < 3; j++)
        plant(
          j === 2 ? pick(f) : level === 2 ? "paja" : "pasto",
          x + range(-0.49, 0.49),
          y,
          z + range(-0.5, 0.5),
          scale * range(0.4, 0.84),
        );
  }
  function shelf(x, y, z, w, d, type) {
    ground.push({ x, y, z, w, d, type });
    if (type === "bridge") return bridge(x, y, z, w, d);
    if (type === "leaf") {
      let p = [],
        cl = [],
        idx = [];
      for (let j = 0; j <= 24; j++)
        for (let i = 0; i <= 12; i++) {
          let u = i / 6 - 1,
            t = j / 12 - 1,
            extent = (1 - Math.pow(abs(t), 3.6)) ** 0.28;
          let a = u * extent * (w * 0.6 + 0.042 * sin(j * 2.7)),
            b = t * d * 0.598;
          p.push(a, -0.15 * abs(u) + 0.22 * u * u * u * u + 0.085 * t * t, b);
          let c = new T.Color(0x007747).lerp(
            new T.Color(0x9add20),
            0.11 + abs(u) * 0.63 + 0.1 * sin(j * 3.1 + i * 0.66),
          );
          cl.push(c.r, c.g, c.b);
          let k = j * 13 + i;
          if (i && j) idx.push(k - 14, k - 1, k, k - 14, k, k - 13);
        }
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
      g.setAttribute("color", new T.Float32BufferAttribute(cl, 3));
      g.setIndex(idx);
      g.computeVertexNormals();
      mesh(g, material("nieve", 0xffffff, true), x, y, z);
      rod(
        [x, y + 0.025, z + d * 0.57],
        [x, y + 0.025, z - d * 0.57],
        0.062,
        0xe4ff6c,
      );
      for (let s of [-1, 1])
        for (let j = -2; j <= 2; j++)
          rod(
            [x, y + 0.025, z + j * 0.68],
            [x + s * (2.51 - 0.15 * abs(j)), y - 0.016, z + j * 0.68 - 0.55],
            0.024,
            0xb9eb46,
          );
      plant("bromelia", x - 2.3, y, z + 0.6, 0.47);
      plant("liana", x + 2.6, y, z + 0.6, 0.62);
      return;
    }
    if (type === "branch") {
      for (let i = -1; i <= 1; i++) {
        let b = z + i * 1.24;
        mesh(
          cylinder,
          material("madera", 0xc68e55),
          x,
          y - 0.69,
          b,
          0.71,
          w,
          0.71,
        ).rotation.z = pi / 2;
        for (let s of [-1, 1]) {
          cyl(
            stage,
            0xfbc073,
            x + s * w * 0.501,
            y - 0.69,
            b,
            0.55,
            0.03,
            0.55,
          ).rotation.z = pi / 2;
          plant(i === 0 ? "helecho" : "liana", x + s * 2.35, y - 0.08, b, 0.52);
        }
      }
      return;
    }
    let main = w >= 8 && y === 0,
      snow = level === 2 && y >= 4;
    let plane = new T.PlaneGeometry(w, d, 44, 36);
    let a = plane.attributes.position;
    for (let i = 0; i < a.count; i++) {
      let u = a.getX(i) / w,
        v = a.getY(i) / d,
        e = Math.max(abs(u), abs(v));
      a.setZ(
        i,
        range(-0.022, 0.022) * min(1, e * 4) -
          max(0, e - 0.453) * 2.3 +
          max(0, abs(u) - 0.22) * (0.26 + 0.19 * sin(22 * v)),
      );
    }
    let ao = [];
    for (let j = 0; j < a.count; j++) {
      let k = abs(a.getX(j)) / w,
        v = a.getY(j) / d;
      let b =
        1 -
        (main ? 0.48 : 0.27) *
          T.MathUtils.smoothstep(k + 0.031 * sin(v * 33), 0.128, 0.34);
      ao.push(b, b, b);
    }
    plane.setAttribute("color", new T.Float32BufferAttribute(ao, 3));
    plane.computeVertexNormals();
    mesh(
      plane,
      material(
        main ? "sendero" : snow ? "nieve" : "cesped",
        snow ? 0xe6f6ff : level === 1 ? 0xeaffce : 0xfff7d6,
        true,
      ),
      x,
      y,
      z,
    ).rotation.x = -pi / 2;
    mesh(cube, material("risco"), x, y - 0.84, z, w * 0.98, 1.45, d * 0.98);
    for (let s of [-1, 1]) {
      for (let j = 0; j < 8; j++) {
        let b = z + (0.44 - j * 0.126) * d;
        crag(x + s * w * 0.433, y - 0.82, b, w * 0.124, 0.79, d * 0.15);
        if (j % 2 === 0)
          crag(
            x + s * w * 0.423,
            y - 0.172,
            b,
            w * 0.107,
            0.29,
            d * 0.15,
            snow ? 0xf6fcff : 0x99c256,
            0,
            snow ? "nieve" : "cesped",
          );
      }
      for (let j = 0; j < 7; j++) {
        let a = x + (w * (j - 3)) / 7;
        crag(a, y - 0.93, z + s * d * 0.46, w * 0.13, 0.85, 0.75);
        if (!main && s === 1 && j % 2)
          plant(snow ? "paja" : "liana", a, y - 0.07, z + d * 0.495, 0.6);
      }
      if (!main) {
        for (let j = 0; j < 10; j++)
          plant(
            snow ? "paja" : "pasto",
            x + s * w * range(0.34, 0.46),
            y,
            z + range(-d * 0.47, d * 0.47),
            range(0.34, 0.8),
          );
        patch(x + s * w * 0.4, y, z + 0.4, 0.67);
      }
    }
  }
  function startGarden() {
    for (let s of [-1, 1]) {
      for (let i = 0; i < 85 * detail; i++) {
        const b = range(-4.93, 4.88),
          a = range(2.06, 5.9);
        plant(
          level === 2 ? "paja" : "pasto",
          s * a,
          0.008,
          b,
          range(0.29, 0.9),
        );
      }
      for (let i = 0; i < Math.ceil(10 + 8 * detail); i++) {
        let b = range(-4.6, 4.36),
          a = range(2.75, 5.65);
        crag(
          s * a,
          0.04,
          b,
          range(0.22, 0.78),
          range(0.13, 0.52),
          range(0.24, 0.64),
          0xcabb97,
        );
        patch(s * a, 0.1, b, range(0.62, 1.2), true);
      }
      for (let j = 0; j < 60 * detail; j++) {
        let b = range(-4.7, 4.7),
          a = range(1.15, 2.65),
          k = range(0.035, 0.132);
        crag(
          s * a,
          0.012,
          b,
          k,
          0.4 * k,
          k * 0.8,
          pick([0xc78547, 0xe1b56c, 0x958169]),
          0,
          "nieve",
          "roca",
        );
      }
      for (let j = 0; j < 6; j++) {
        let b = 3.85 - j * 1.47;
        plant(
          pick(
            level === 2
              ? ["paja", "lupino"]
              : level === 1
                ? ["fuego", "selva", "bromelia"]
                : ["lupino", "margarita", "penca"],
          ),
          s * (2.66 + 0.35 * sin(j * 4)),
          0,
          b,
          range(0.78, 1.32),
        );
      }
      if (level === 2) {
        for (let j = 0; j < 8; j++) {
          let b = -4 + j * 1.14;
          crag(
            s * range(3.45, 4.5),
            -0.05,
            b,
            range(0.69, 1.31),
            range(0.19, 0.4),
            1.15,
            0xedfaff,
            0.1,
            "nieve",
            "roca",
          );
        }
      }
      if (level === 1) {
        plant("selva", s * 3, 0, 2.17, 1.34);
        plant("liana", s * 3.28, 4.85, -3, 0.95, 0, 1.03);
        plant("bromelia", s * 2.91, 0.16, 0.58, 0.99);
      }
      if (level !== 2) plant("helecho", s * 2.92, 0.05, 2.26, 1.08);
      plant(
        level === 2 ? "pino" : "arbol",
        s * 5.19,
        -0.1,
        -3,
        level === 1 ? 1.73 : 1.18,
      );
    }
  }

  // Relieve continuo, con estratos y nieve a distinta altura según la ladera.
  function ridge(cx, cz, radius, depth, height, kind) {
    let points = [],
      colors = [],
      indices = [],
      uv = [],
      N = 192,
      M = 28;
    for (let i = 0; i <= N; i++) {
      let a = (i * tau) / N,
        fold = sin(7 * a) * 0.12 + 0.08 * sin(19 * a) + sin(41 * a) * 0.031;
      for (let j = 0; j <= M; j++) {
        let u = j / M,
          v = kind === 2 ? u : sin(u * pi * 0.73);
        let size =
          kind === 2
            ? 1 - 0.91 * u ** 0.72 + fold * 0.23 * (1 - u)
            : 0.69 + 0.58 * u + fold * 0.16;
        let h =
          kind === 2
            ? height * u * (1 + fold * 0.28 * (1 - u))
            : height * (v * (0.74 + fold + sin(3 * a) * 0.14));
        let variation =
          sin(37 * a + u * 6) * 0.41 +
          sin(a * 57 - u * 9) * 0.36 +
          sin(a * 13 + u * 19) * 0.27;
        h += variation * height * 0.043 * v;
        let x = cx + radius * size * cos(a),
          z = cz + depth * size * sin(a);
        points.push(x, h - (kind === 2 ? 1 : 3), z);
        let col =
          kind === 2
            ? new T.Color(0x605068).lerp(
                new T.Color(0xf0fcff),
                T.MathUtils.smoothstep(u + 0.17 * variation, 0.39, 0.54),
              )
            : new T.Color(kind ? 0x194644 : 0x745249).lerp(
                new T.Color(kind ? 0x3f952d : 0x94bf30),
                T.MathUtils.smoothstep(
                  h / height + variation * 0.29,
                  0.08,
                  0.37,
                ),
              );
        col.multiplyScalar(
          0.79 + 0.15 * variation + 0.16 * sin(a * 24 - u * 4),
        );
        colors.push(col.r, col.g, col.b);
        uv.push(i / N, u);
        let k = i * (M + 1) + j;
        let tunnel = kind === 2 && abs(x) < 14.5 && h < 24 - 0.021 * x * x;
        if (i && j && !tunnel)
          indices.push(k - M - 2, k - M - 1, k, k - M - 2, k, k - 1);
      }
    }
    let g = new T.BufferGeometry();
    for (let [attr, arr, num] of [
      ["position", points, 3],
      ["color", colors, 3],
      ["uv", uv, 2],
    ])
      g.setAttribute(attr, new T.Float32BufferAttribute(arr, num));
    g.setIndex(indices);
    g.computeVertexNormals();
    const mountain = mountainMat();
    mesh(g, mountain, 0, 0, 0);
  }
  const tau = pi * 2;
  function init() {
    seed = 8791 + level * 43;
    weather = [];
    movers = [];
    flagsNear = null;
    detail = calidad.densidad;
    scene.fog = new T.FogExp2(
      [0x9ad9fa, 0x96f2e0, 0xb5d7ff][level],
      [0.0079, 0.017, 0.011][level],
    );
    sunLight.color.set(0xffedd1);
    sunLight.intensity = level === 1 ? 2.82 : 2.33;
    let hemi = scene.children.find((o) => o.isHemisphereLight);
    hemi.color.set(0xe3f6ff);
    hemi.groundColor.set(level === 2 ? 0xadbbef : 0xc5a688);
    hemi.intensity = level === 1 ? 1.91 : 1.61;
    let rim = put(scene, new T.DirectionalLight(0xffefbd, 0.83), 7, 6, -15);
    ridge(
      0,
      -47,
      level === 0 ? 63 : 92,
      level === 2 ? 179 : 115,
      level === 1 ? 57 : 34,
      level === 1 ? 1 : 0,
    );
    if (level === 2) ridge(0, -111, 68, 47, 34, 2);
    butterflies = [];
    if (level !== 2)
      for (let i = 0; i < 7; i++) {
        let b = group(scene);
        let wings = [];
        ball(b, 0x342337, 0, 0, 0, 0.019, 0.021, 0.11);
        for (let k of [-1, 1]) {
          let wing = group(b);
          let c = [0x1ed5ff, 0xff9023, 0xff3b80][i % 3];
          for (let j = 0; j < 2; j++) {
            let r = j ? 0.075 : 0.11;
            ball(
              wing,
              0x242040,
              k * r,
              0.0,
              j ? 0.065 : -0.051,
              r,
              0.014,
              r * 1.18,
            );
            ball(
              wing,
              c,
              k * r,
              0.004,
              j ? 0.065 : -0.051,
              r * 0.86,
              0.014,
              r * 0.89,
            );
            ball(wing, white, k * r * 1.51, 0.012, j ? 0.067 : -0.068, 0.017);
          }
          wings.push(wing);
        }
        compactModel(b);
        butterflies.push([
          b,
          wings,
          i % 2 ? 1 : -1,
          i < 4 ? i * 1.7 - 4 : -9 - (i - 4) * 7,
        ]);
      }
    if (mode === "party") {
      if (!level) laguna();
      else if (level === 1) selva();
      else paramo();
      for (let s of [-1, 1])
        for (let i = 0; i < 7; i++)
          patch(s * range(2.1, 3.7), 0.06, i - 3, range(0.7, 1.25));
    }
    particles();
  }
  function halo(o, hue, size) {
    if (!cache.luz) {
      let buff = new Uint8Array(64 * 64 * 4);
      for (let i = 0; i < 4096; i++) {
        let r = Math.hypot((i % 64) - 31.5, Math.floor(i / 64) - 31.5) / 32;
        buff.set(
          [255, 255, 255, Math.floor(255 * max(0, 1 - r) ** 2.6)],
          i * 4,
        );
      }
      cache.luz = new T.DataTexture(buff, 64, 64);
      cache.luz.magFilter = T.LinearFilter;
      cache.luz.needsUpdate = true;
    }
    let key = "aura" + hue;
    let m = (materials[key] ??= new T.SpriteMaterial({
      map: cache.luz,
      color: hue,
      blending: T.AdditiveBlending,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }));
    let light = put(o, new T.Sprite(m));
    light.scale.setScalar(size);
  }
  function particles() {
    let n = Math.floor(410 * detail),
      g = new T.BufferGeometry(),
      p = [],
      c = [];
    for (let i = 0; i < n; i++) {
      p.push(range(-15, 15), range(-7, 22), range(-22, 14));
      let col = new T.Color(
        level === 2 ? 0xf4ffff : pick([0xffe369, 0xfffbad, 0xb3fff7]),
      );
      c.push(col.r, col.g, col.b);
    }
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(c, 3));
    let m = new T.ShaderMaterial({
      uniforms: {
        t: clockU,
        center: rider,
        wind: { value: level === 2 ? -1.32 : 0.35 },
      },
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      vertexShader: `uniform float t,wind;uniform vec3 center;varying vec3 col;void main(){vec3 p=position;
 p.x+=sin(t+position.z)*.55;p.y+=t*wind;p=mod(p-center+vec3(15.,11.,18.),vec3(30.,22.,36.))-vec3(15.,11.,18.);
 vec4 q=viewMatrix*vec4(p+center,1.);gl_Position=projectionMatrix*q;
 gl_PointSize=clamp(80./max(.01,-q.z),1.,18.);col=mix(color,vec3(1.,.28,.025),smoothstep(74.,88.,-center.z)*step(8.,center.y))*(.66+.33*sin(t*3.+position.z*14.))*smoothstep(0.,4.,-q.z);}`,
      fragmentShader: `varying vec3 col;void main(){float r=length(gl_PointCoord-.5);gl_FragColor=vec4(col,pow(max(1.-r*2.,0.),2.));}`,
    });
    m.userData.transient = true;
    let pts = put(scene, new T.Points(g, m));
    pts.frustumCulled = false;
    weather.push(m);
  }
  const noiseGL = `
 float hash21(vec2 p){vec3 a=fract(vec3(p.xyx)*.1031);a+=dot(a,a.yzx+33.33);return fract((a.x+a.y)*a.z);}
 float n2(vec2 p){vec2 i=floor(p),s=fract(p);s=s*s*(3.-2.*s);return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),s.x),mix(hash21(i+vec2(0.,1.)),hash21(i+1.),s.x),s.y);}
 float fb(vec2 p){return .55*n2(p)+.29*n2(p*2.11)+.16*n2(p*4.65);}`;
  function flow(type, x, y, z, w, d, angle = 0) {
    const g = new T.PlaneGeometry(
      w,
      d,
      type === 1 ? 14 : w < 10 ? 5 : 58,
      type === 1 ? 32 : w < 10 ? 12 : 74,
    );
    let m = new T.ShaderMaterial({
      side: T.DoubleSide,
      transparent: type === 1,
      depthWrite: type !== 1,
      uniforms: { t: clockU, center: rider },
      defines: { KIND: type },
      vertexShader: `uniform float t;varying vec3 world;varying vec2 st;
 void main(){st=uv;vec3 p=position;
 #if KIND==1
 p.z+=.14*sin(p.x*2.+t+p.y*.28)+.057*sin(p.x*4.+p.y*.3+t);
 #else
 p.z+=sin(p.y*1.3+t*2.)*.052+.05*sin(p.x*2.+p.y+t);
 #endif
 world=(modelMatrix*vec4(p,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);}`,
      fragmentShader:
        `uniform float t;uniform vec3 center;varying vec3 world;varying vec2 st;` +
        noiseGL +
        `
 void main(){vec3 c;float a=1.;float dist=distance(cameraPosition,world);
 #if KIND==1
 vec2 q=vec2(st.x*22.,world.y*.29+3.7*t);float w=fb(q+vec2(sin(q.y)*.13,t));
 float edge=smoothstep(0.,.13,min(st.x,1.-st.x));
 c=mix(vec3(.06,.44,.52),vec3(.71,1.,1.),smoothstep(.14,.85,w));
 c+=.22*smoothstep(.57,.79,n2(q*vec2(3.,.49)));c+=.44*(1.-edge);a=.92*smoothstep(.01,.065,edge+w*.23-.11);
 #elif KIND==2
 vec2 q=vec2(world.x+.83*world.y,world.z+world.y)*.29;float s=fb(q+fb(q+t*.35)+t*.1);c=mix(vec3(.24,.014,.025),vec3(1.,.21,.007),smoothstep(.31,.47,s));c+=vec3(1.,.72,.06)*smoothstep(.46,.62,s);
 #else
 vec2 p=world.xz;float wave=fb(p*vec2(.55,1.65)+vec2(t*.55,t*.27));float r=fb(p*.12+wave*.42);
 float fres=pow(1.-abs(normalize(cameraPosition-world).y),3.);
 c=mix(vec3(.002,.18,.29),vec3(.018,.79,.62),r*.93+wave*.44-.23);
 c=mix(c,vec3(.28,.71,.95),fres*.56);c*=.72+.28*smoothstep(10.,22.,-p.y);c+=vec3(.57,.93,1.)*smoothstep(.69,.84,wave);
 float streak=n2(p*vec2(1.2,6.)+t+wave);
 c+=smoothstep(.9,.99,streak)*(.28+smoothstep(.52,.68,wave));
 vec2 v=p-center.xz;float wake=abs(abs(v.x)-(.83+.31*v.y+.29*(wave-.5)));
 if(v.y>0. && v.y<9. && center.z< -9.)c+=vec3(.71,.92,1.)*(1.-smoothstep(.01,.6,wake))*(1.-v.y/9.)*wave*2.;
 #endif
 gl_FragColor=vec4(mix(c,vec3(.48,.76,.89),smoothstep(27.,125.,dist)*.87),a);
 #include <colorspace_fragment>
 }`,
    });
    let o = mesh(g, m, x, y, z, 1, 1, 1, angle, scene);
    if (type !== 1) o.rotation.x = -pi / 2;
    o.userData.unlit = true;
    weather.push(m);
    return o;
  }
  function cottage(x, y, z, s, a) {
    let p = group(stage, x, y, z);
    p.rotation.y = a;
    p.scale.setScalar(s);
    box(p, 0xffedbf, 0, 0.85, 0, 3.5, 1.85, 2.6);
    for (let j = 0; j < 6; j++)
      wood(p, 0, 1.79 + j * 0.104, 0, 3.46, 0.106, 2.42 - j * 0.387, 0x874323);
    box(p, 0xb55632, 0, 0.18, 0, 3.55, 0.35, 2.65);
    wood(p, 0, 0.69, 1.34, 0.69, 1.42, 0.11, 0x875234);
    for (let k of [-1, 1]) {
      box(p, 0x28435d, k * 1.09, 1, 1.32, 0.56, 0.67, 0.07);
      for (let j of [-1, 1])
        wood(p, k * 1.09 + j * 0.37, 1, 1.35, 0.16, 0.76, 0.08);
      wood(p, k * 1.09, 1, 1.36, 0.045, 0.7, 0.05);
      let top = box(p, 0xcb4821, 0, 2, k * 0.77, 4.07, 0.15, 1.91);
      top.rotation.x = k * 0.52;
      for (let j = -9; j <= 9; j++)
        cyl(
          p,
          0xea5e2d,
          j * 0.218,
          2.09,
          k * 0.77,
          0.068,
          1.93,
          0.068,
        ).rotation.x = -k * 1.05;
    }
    box(p, 0xeece9b, 1.23, 2.35, -0.37, 0.39, 1.24, 0.4);
  }
  function laguna() {
    flow(0, 0, -0.36, -48, 136, 178);
    for (let s of [-1, 1]) {
      for (let j = 0; j < 24; j++) {
        const z = 4 - j * 5,
          x = s * (19 + 6 * sin(j * 0.32) + 9 * sin(j * 0.15)),
          h = range(2, 6);
        crag(x + s * 5, -1, z, 7, h, 6);
        crag(
          x + s * 5,
          h * 0.65 - 1,
          z,
          7,
          h * 0.46,
          6,
          0x9bb464,
          0,
          "cesped",
          "roca",
        );
        crag(x - s * 1.2, -0.5, z, 2.1, range(0.45, 2.22), 2.37);
        if (j % 2 === 0)
          plant(
            j % 4 ? "arbol" : "pino",
            x + s * 2,
            h * 0.69 - 1,
            z,
            range(0.64, 1.42),
          );
      }
      for (let i = 0; i < 12; i++) {
        let z = 4 - i * 0.81;
        crag(s * 6.25, -0.61, z, 1.49, 1.1, 1.12);
        patch(s * 6.2, 0.31, z, 1.1);
      }
      for (let i = 0; i < 4; i++) {
        let x = s * (12 + 2 * i),
          z = -9 - i * 4;
        crag(x, -0.84, z, 4, 1.38, 3, 0xa8b668, 0, "cesped");
        cottage(x, 0.34, z, range(0.78, 1.16), -s * 1.11);
        plant("arbol", x - s * 2, 0.4, z - 1.98, 0.78);
        patch(x - s * 2.6, 0.26, z, 1.4, true);
      }
    }
  }
  function selva() {
    flow(0, 0, -6, -21, 57, 125);
    for (let s of [-1, 1]) {
      for (let j = 0; j < 23; j++) {
        let z = 32 - j * 4.6,
          x = s * range(13.3, 15.1),
          h = range(20, 30);
        crag(x, 5, z, 5.4, h, 5.1, 0x8fa393, 0);
        for (let k = 0; k < 3; k++) {
          let y = k * 9 + range(-5, 1);
          crag(x - s * 3, y, z, 2.34, 2.66, 3.27, 0x7b9471);
          plant("selva", x - s * 5, y + 1.8, z, 1.84);
          if (detail > 0.5 || k === 1)
            plant("liana", x - s * 5.37, y + 2.1, z, 1.18, 0, 2.24);
          if (j % 4 === 1) plant("fuego", x - s * 5.3, y + 1.9, z, 1.54);
        }
        if (j % 3 === 0) {
          let xx = s * 7.41;
          flow(1, xx, 10, z, range(4.2, 7.4), 34, (-s * pi) / 2);
          for (let k = 0; k < 15; k++)
            stone(
              stage,
              0xd9ffff,
              xx - s * range(0, 1.2),
              -5.88,
              z + range(-3, 3),
              range(0.5, 1.34),
              range(0.49, 1.4),
              1.2,
            );
          for (let k of [-1, 1]) {
            plant("liana", xx - s * 0.38, 17, z + k * 3.1, 1.61, 0, 3.5);
            plant("selva", xx - s * 0.3, 10, z + k * 3.3, 1.38);
          }
        } else if (j % 2) plant("arbol", x - s * 4.8, range(4, 17), z, 1.47);
      }
    }
    flow(1, 0, 10, -67, 21, 38);
  }
  function paramo() {
    for (let s of [-1, 1])
      for (let i = 0; i < 34; i++) {
        const z = -9 - i * 4,
          x = s * (16 + range(0, 4)),
          h = range(5, 13);
        if (z > -77) {
          crag(x, -5, z, 9, h, 7, 0x998c94);
          crag(
            x,
            h * 0.73 - 5,
            z,
            8,
            h * 0.48,
            6,
            0xf1f8ff,
            0.1,
            "nieve",
            "roca",
          );
          if (i % 2 === 0) plant("nevado", x - s * 6, h * 0.79 - 5, z, 1.49);
        } else {
          crag(x, 8, z, 7.6, 20, 6, 0x85404c);
          crag(x * 0.39, 33, z, 10, 7.4, 8, 0x652b32);
          let a = s * 10.4;
          flow(2, a, 5, z, 5, 10).rotation.set(0, (-s * pi) / 2, 0);
          for (let k = 0; k < 4; k++)
            crag(
              s * range(9, 13),
              range(-0.5, 4.8),
              z + range(-3, 3),
              2.1,
              4,
              2,
              0x472333,
            );
        }
      }

    flow(2, 0, -0.96, -116, 46, 88);
    for (let j = 0; j < 12; j++) {
      let z = -6 - 7 * j;
      crag(0, -11, z, 18, 5.7, 8, 0x776871);
      crag(0, -7, z, 17, 3.3, 8, 0xcbddfc, 0.04, "nieve", "roca");
      for (let s of [-1, 1]) {
        crag(s * range(14, 17), -6, z, 7, range(5, 10), 8, 0x737378);
        if (j < 9)
          plant("nevado", s * range(5, 7), -4.65, z, range(0.84, 1.46));
      }
    }
    for (let s of [-1, 1]) {
      crag(s * 27, 6, -89, 17, 26, 16, 0x6f5361, 0);
      crag(s * 24, 24, -90, 17, 7.7, 14, 0xd4e6ff, 0, "nieve", "roca");
    }
    crag(0, -5.7, -76, 22, 4.32, 10, 0x6b4955);
    crag(0, -4.9, -72, 18, 3.47, 7, 0x583846);
    for (let j = 0; j < 17; j++)
      crag(
        range(-10, 10),
        -1.9,
        range(-75, -71),
        2.1,
        range(1.02, 1.79),
        1.9,
        0x4d333b,
      );
    crag(0, 5, -159, 26, 21, 11, 0x642e39);
    flow(2, 0, 10, -146, 11, 22).rotation.set(0, 0, 0);

    for (let i = 0; i < 4; i++) {
      let l = put(
        scene,
        new T.PointLight(0xff5215, 290, 30),
        i % 2 ? 6 : -6,
        8,
        -91 - i * 14,
      );
      movers.push(l);
    }
  }
  function tick(t, p) {
    butterflies.forEach(([b, wings, s, z], i) => {
      let u = t * 1.23 + 3.4 * i;
      b.position.set(
        s * (2.13 + 0.61 * sin(u)),
        1.17 + 0.38 * sin(u * 1.7) + 0.14 * sin(u * 2.71),
        z + 0.62 * cos(u),
      );
      b.rotation.y = u * s;
      wings.forEach(
        (w, j) =>
          (w.rotation.z = (j ? 1 : -1) * (0.25 + 0.94 * sin(14 * t + i))),
      );
    });
    clockU.value = t;
    if (flagsNear) flagsNear.visible = p.z > -4.2 || p.z < -12 || cos(yaw) < 0;
    rider.value.copy(p);
    for (let i = 0; i < movers.length; i++)
      movers[i].intensity = 290 + 54 * sin(t * 6 + i);
  }
  function mountainMat() {
    if (materials.cumbre) return materials.cumbre;
    let m = new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
    });
    m.onBeforeCompile = (shader) => {
      shader.uniforms.lienzo = { value: tile };
      shader.vertexShader =
        "varying vec3 altura;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n altura=position;",
        );
      shader.fragmentShader =
        "varying vec3 altura;uniform sampler2D lienzo;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
 vec2 v=vec2(altura.x+altura.z*.42,altura.y+altura.z*.23);
 vec3 mineral=texture2D(lienzo,vec2(.505)+abs(fract(v*.031)*2.-1.)*.49).rgb;
 vec3 prado=texture2D(lienzo,vec2(.505,.005)+abs(fract(v*.045)*2.-1.)*.49).rgb;
 diffuseColor.rgb*=mix(vec3(.56)+mineral*2.25,vec3(.57)+prado*1.15,step(diffuseColor.r*1.3,diffuseColor.g));
 `,
        );
    };
    return (materials.cumbre = m);
  }
  function dispose() {
    butterflies = [];
    flagsNear = null;
    weather.forEach((m) => m.dispose());
    weather = [];
    movers = [];
  }
  return {
    prepare,
    halo,
    init,
    tick,
    dispose,
    shelf,
    bridge,
    textile,
    plant,
    wood,
    laguna,
    selva,
    paramo,
    startGarden,
  };
})();

