// Diablo Huma · mallas, tejidos y articulaciones. Unidades en metros de juego.
const Huma = (() => {
  const TAU = 2 * pi,
    skin = 0xef9968,
    cream = 0xfff3df,
    ink = 0x221323,
    scarlet = 0xe00935,
    ochre = 0xffb51e,
    sky = 0x03c6ee;
  const mix = (a, b, t) => a + (b - a) * t,
    sat = (x) => max(0, min(1, x)),
    smooth = (x) => sat(x) ** 2 * (3 - 2 * sat(x));
  const windowed = (t, a, b, c, d) =>
    smooth((t - a) / (b - a)) * (1 - smooth((t - c) / (d - c)));
  let seed = 19;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function fabricMap(type) {
    let size = 256,
      data = new Uint8Array(size * size * 4);
    for (let i = 0; i < size * size; i++) {
      let u = ((i % size) / size) * TAU * 16,
        v = (Math.floor(i / size) / size) * TAU * 16;
      let weft = cos(u + 0.72 * sin(v)),
        warp = cos(v + 0.72 * sin(u));
      let l =
        177 +
        34 * weft +
        27 * warp +
        20 * sin(u * 0.5) * sin(v * 0.5) +
        37 * (random() - 0.5);

      // Mapas periódicos, sin saltos en la costura ni ruido temporal.
      if (type === "algodón")
        l =
          171 +
          22 * cos(2 * u + 0.55 * cos(v)) +
          17 * cos(2 * v + 0.6 * sin(u)) +
          46 * (random() - 0.5);
      if (type === "lana") {
        let wave =
          u +
          0.28 * sin(0.25 * v + sin(u * 0.25)) +
          0.1 * sin(0.5 * v + 0.5 * u) +
          0.08 * cos(v);
        l =
          162 +
          25 * cos(wave * 4) +
          14 * cos(wave * 7 + v * 0.25) +
          23 * cos(wave * 1.25) +
          14 * sin(0.25 * u + 0.1875 * v) +
          43 * (random() - 0.5);
      }
      data.set([l, l, l, 255], i * 4);
    }
    let m = new T.DataTexture(data, size, size);
    m.wrapS = m.wrapT = T.RepeatWrapping;
    m.magFilter = T.LinearFilter;
    m.minFilter = T.LinearMipmapLinearFilter;
    m.generateMipmaps = true;
    m.anisotropy = 4;
    m.needsUpdate = true;
    return m;
  }

  function cloth(strength, roughness, type) {
    const weave = fabricMap(type);
    if (type === "lana") weave.repeat.set(0.64, 0.56);
    let m = new T.MeshStandardMaterial({
      vertexColors: true,
      roughness,
      bumpMap: weave,
      bumpScale: strength,
    });
    m.onBeforeCompile = (s) => {
      s.uniforms.trama = { value: weave };
      s.fragmentShader =
        "uniform sampler2D trama;\n" +
        s.fragmentShader
          .replace(
            "#include <color_fragment>",
            `#include <color_fragment>
 float thread=texture2D(trama,vBumpMapUv).r;
 diffuseColor.rgb*=.53+.70*thread;
 `,
          )
          .replace(
            "#include <opaque_fragment>",
            `
 float fuzz=pow(clamp(1.-abs(dot(normal,normalize(vViewPosition))),0.,1.),3.);
 outgoingLight+=fuzz*(diffuseColor.rgb+.12)*.34;
 #include <opaque_fragment>`,
          );
    };
    return m;
  }
  const textile = cloth(0.098, 0.89, "punto"),
    linen = cloth(0.052, 0.91, "algodón"),
    fleece = cloth(0.14, 0.97, "lana");
  const plain = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.62,
  });
  const glass = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.14,
  });
  const spark = new T.MeshBasicMaterial({ vertexColors: true });
  const hair = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 1,
    side: T.DoubleSide,
  });
  // Iluminación de estudio en espacio de cámara, exclusiva del personaje.
  // Las dos caras de cada fibra comparten la normal de la superficie.
  for (const m of [hair, plain, glass, linen, textile, fleece]) {
    const base = m.onBeforeCompile;
    m.customProgramCacheKey = () => "huma3_" + m.name;
    m.onBeforeCompile = function (shader, renderer) {
      base.call(this, shader, renderer);
      if (m === hair)
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <normal_fragment_maps>",
          "#include <normal_fragment_maps>\n normal*=faceDirection;",
        );
      const extra =
        m === glass
          ? "vec3 reflection=reflect(-lookH,normal); outgoingLight+=vec3(.36,.52,.88)*pow(max(0.,dot(reflection,normalize(vec3(.5,.6,.7)))),17.)*.62;"
          : m === hair || m === fleece
            ? "outgoingLight+=diffuseColor.rgb*(.14+rimH*.8)+vec3(.05,.025,.012)*rimH;"
            : "";
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        "vec3 lookH=normalize(vViewPosition); float rimH=pow(clamp(1.-dot(lookH,normal),0.,1.),2.3);" +
          "vec3 fillH=vec3(.74,.86,1.)*max(0.,dot(normal,normalize(vec3(.72,.25,.7))));" +
          "vec3 edgeH=mix(vec3(1.,.52,.22),vec3(.32,.67,1.),smoothstep(-.25,.25,normal.x));" +
          "outgoingLight+=diffuseColor.rgb*(fillH*.2+.036)+rimH*edgeH*(diffuseColor.rgb*.58+.13)*smoothstep(-.8,.24,normal.y);" +
          extra +
          "\n#include <opaque_fragment>",
      );
    };
  }
  const gold = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.23,
    metalness: 0.54,
  });
  gold.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <opaque_fragment>",
      `vec3 r=reflect(-normalize(vViewPosition),normal);
 float studio=.07+.5*max(r.y,0.)+.75*exp(-abs(r.y+.3)*18.)+1.2*pow(max(0.,dot(r,normalize(vec3(-.4,.7,.5)))),12.);
 outgoingLight+=studio*vec3(1.,.51,.042);
 #include <opaque_fragment>`,
    );
  };
  for (let [name, m] of Object.entries({
    textile,
    linen,
    plain,
    glass,
    spark,
    hair,
    fleece,
    gold,
  }))
    m.name = name;
  const unit = new T.SphereGeometry(1, 32, 22),
    small = new T.SphereGeometry(1, 18, 12),
    tiny = new T.SphereGeometry(1, 12, 8),
    micro = new T.SphereGeometry(1, 9, 6);
  const rgb = (c) => (c.isColor ? c : new T.Color(c));
  function piece(parent, g, m, c, x = 0, y = 0, z = 0, w = 1, h = w, d = w) {
    const o = put(parent, new T.Mesh(g, m), x, y, z);
    o.scale.set(w, h, d);
    o.userData.dye = rgb(c);
    return o;
  }
  function bead(p, m, c, x, y, z, w, h = w, d = w) {
    return piece(
      p,
      w < 0.039
        ? micro
        : w < 0.068
          ? tiny
          : w < 0.19 && m !== glass
            ? small
            : unit,
      m,
      c,
      x,
      y,
      z,
      w,
      h,
      d,
    );
  }
  function surface(p, m, rows, cols, sample, u = 1, v = 1) {
    let pts = [],
      uv = [],
      cl = [],
      ix = [];
    for (let j = 0; j <= rows; j++)
      for (let i = 0; i <= cols; i++) {
        let a = i / cols,
          b = j / rows,
          [x, y, z, tone] = sample(a, b, j, i);
        pts.push(x, y, z);
        uv.push(a * u, b * v);
        const col = rgb(tone);
        cl.push(col.r, col.g, col.b);
        let k = j * (cols + 1) + i;
        if (i && j)
          ix.push(k - cols - 2, k - cols - 1, k, k - cols - 2, k, k - 1);
      }
    let g = new T.BufferGeometry();
    for (const [attr, data, n] of [
      ["position", pts, 3],
      ["uv", uv, 2],
      ["color", cl, 3],
    ])
      g.setAttribute(attr, new T.Float32BufferAttribute(data, n));
    g.setIndex(ix);
    g.computeVertexNormals();
    let a = g.attributes.normal;
    for (let j = 0; j <= rows; j++) {
      let k = j * (cols + 1),
        l = k + cols;
      let n = new V()
        .fromBufferAttribute(a, k)
        .add(new V().fromBufferAttribute(a, l))
        .normalize();
      a.setXYZ(k, n.x, n.y, n.z);
      a.setXYZ(l, n.x, n.y, n.z);
    }
    return piece(p, g, m, 0xffffff);
  }
  // Perfil de revolución con pliegues y costuras independientes.
  function loft(
    p,
    m,
    c,
    profile,
    fold = 0,
    u = 5,
    v = 3,
    cols = 48,
    rows = 26,
    distort = null,
  ) {
    let curve = new T.CatmullRomCurve3(
      profile.map(([y, x, z = x]) => new V(x, y, z)),
      false,
      "catmullrom",
      0.42,
    );
    const rings = Array.from({ length: rows + 1 }, (_, i) =>
      curve.getPoint(i / rows),
    );
    return surface(
      p,
      m,
      rows,
      cols,
      (s, t, j) => {
        let a = TAU * s,
          r = rings[j],
          h = r.y;
        let f =
          fold *
          (0.5 * sin(12 * a + 2.5 * t) +
            0.27 * sin(19 * a - 5 * t) +
            0.19 * cos(7 * a + 9 * t) +
            0.23 * sin(26 * t + 2 * sin(a * 4)));
        let factor = 1 + f;
        let tone = rgb(typeof c === "function" ? c(a, t) : c)
          .clone()
          .multiplyScalar(max(0.4, 1 + f * 2.8) * (0.82 + 0.18 * sin(pi * t)));
        let xyz = [r.x * sin(a) * factor, h, r.z * cos(a) * factor, tone];
        return distort ? distort(xyz, a, t) : xyz;
      },
      u,
      v,
    );
  }
  function cord(p, c, pts, r, m = textile, loops = false, n = 0) {
    const curve = new T.CatmullRomCurve3(
      pts.map((v) => new V(...v)),
      loops,
    );
    let g = new T.TubeGeometry(
      curve,
      n || max(10, pts.length * 2),
      r,
      6,
      loops,
    );
    return piece(p, g, m, c);
  }
  function ellipse(p, c, x, y, z, w, d, r, m = textile) {
    return cord(
      p,
      c,
      Array.from({ length: 40 }, (_, i) => [
        x + w * sin((TAU * i) / 40),
        y,
        z + d * cos((TAU * i) / 40),
      ]),
      r,
      m,
      true,
      40,
    );
  }
  // Compactación por material y hueso. Las piezas móviles conservan sus pivotes.
  function pack(root) {
    const joints = [];
    root.traverse((o) => {
      if (o.isGroup) joints.push(o);
    });
    for (const joint of joints) {
      let bins = new Map();
      for (let o of joint.children)
        if (o.isMesh && o.userData.dye) {
          let a = bins.get(o.material) || [];
          a.push(o);
          bins.set(o.material, a);
        }
      for (let [mat, parts] of bins) {
        let pos = [],
          uv = [],
          norm = [],
          col = [],
          ix = [],
          vec = new V();
        for (let o of parts) {
          o.updateMatrix();
          let g = o.geometry,
            a = g.attributes,
            hue = o.userData.dye,
            k = pos.length / 3,
            normalMat = new T.Matrix3().getNormalMatrix(o.matrix);
          for (let i = 0; i < a.position.count; i++) {
            vec.fromBufferAttribute(a.position, i).applyMatrix4(o.matrix);
            pos.push(vec.x, vec.y, vec.z);
            vec.fromBufferAttribute(a.normal, i).applyNormalMatrix(normalMat);
            norm.push(vec.x, vec.y, vec.z);
            if (a.color)
              col.push(a.color.getX(i), a.color.getY(i), a.color.getZ(i));
            else col.push(hue.r, hue.g, hue.b);
            uv.push(a.uv?.getX(i) || 0, a.uv?.getY(i) || 0);
          }
          if (g.index) for (const i of g.index.array) ix.push(k + i);
          else for (let i = 0; i < a.position.count; i++) ix.push(k + i);
          joint.remove(o);
        }
        let geo = new T.BufferGeometry();
        for (let [n, arr, len] of [
          ["position", pos, 3],
          ["normal", norm, 3],
          ["color", col, 3],
          ["uv", uv, 2],
        ])
          geo.setAttribute(n, new T.Float32BufferAttribute(arr, len));
        geo.setIndex(ix);
        joint.add(new T.Mesh(geo, mat));
      }
    }
  }
  function fluff(
    p,
    center,
    radii,
    color,
    count,
    length,
    down = false,
    rotation = null,
  ) {
    const initialSeed = seed;
    let points = [],
      cl = [],
      ix = [],
      norm = [];
    const vec = new V(),
      axis = new V(),
      side = new V(),
      base = new V(),
      col = new T.Color();
    for (let j = 0; j < count; j++) {
      let y = 1 - (2 * (j + 0.5)) / count,
        a = j * 2.39996 + random() * 0.2,
        r = Math.sqrt(1 - y * y);
      axis.set(r * cos(a), y, r * sin(a));
      base.copy(axis).multiply(radii);
      if (rotation) {
        base.applyEuler(rotation);
        axis.applyEuler(rotation);
      }
      base.add(center);
      let theta = random() * TAU;
      side
        .set(sin(theta), cos(theta), 0.35)
        .cross(axis)
        .normalize()
        .multiplyScalar(length * (0.064 + 0.066 * random()));
      let len = length * (0.46 + 0.7 * random()),
        k = points.length / 3;
      let shade = (0.55 + 0.58 * random()) * (0.88 + 0.19 * y);
      for (let i = 0; i < 3; i++) {
        let t = i * 0.5;
        vec
          .copy(base)
          .addScaledVector(
            axis,
            len *
              (down ? 0.48 * t + 0.18 * sin(pi * t) - 0.07 : 0.78 * t - 0.12),
          );
        if (down) {
          vec.y -= len * t * (0.5 + 0.74 * t);
          vec.z += len * t * 0.32 * cos(theta + 3.9 * t);
        }
        vec.x += sin(4.6 * t + theta) * t * 0.29 * len;
        col.set(color).multiplyScalar(shade * (0.46 + 0.78 * t));
        for (let s of [-1, 1]) {
          points.push(
            vec.x + s * side.x * (1 - t * 0.94),
            vec.y + s * side.y * (1 - t * 0.94),
            vec.z + s * side.z * (1 - t * 0.94),
          );
          norm.push(axis.x, axis.y, axis.z);
          cl.push(col.r, col.g, col.b);
        }
      }
      ix.push(
        k,
        k + 1,
        k + 2,
        k + 1,
        k + 3,
        k + 2,
        k + 2,
        k + 3,
        k + 4,
        k + 3,
        k + 5,
        k + 4,
      );
    }
    let g = new T.BufferGeometry();
    for (let [n, d] of [
      ["position", points],
      ["color", cl],
      ["normal", norm],
    ])
      g.setAttribute(n, new T.Float32BufferAttribute(d, 3));
    g.setIndex(ix);
    piece(p, g, hair, 0xffffff);
    seed = initialSeed;
  }
  function pom(p, x, y, z, r, c, n) {
    bead(p, textile, c, x, y, z, r);
    fluff(p, new V(x, y, z), new V(r, r, r), c, n, r * 0.26);
  }
  const zig = (a, n) => (2 / pi) * Math.asin(sin(n * a));
  function mask(head, rig) {
    // Bandas que siguen el contorno de la capucha. Interpolar las costuras en la misma malla.
    const bands = [
      [-0.513, 0.07, 0.064, scarlet, 0],
      [-0.488, 0.249, 0.221, scarlet, 0.009],
      [-0.392, 0.399, 0.325, scarlet, 0.047],
      [-0.379, 0.409, 0.339, yellow, 0.047],
      [-0.279, 0.468, 0.381, yellow, 0.055],
      [-0.267, 0.472, 0.385, cream, 0.055],
      [-0.255, 0.475, 0.387, lime, 0.055],
      [-0.143, 0.469, 0.382, lime, 0.056],
      [-0.132, 0.467, 0.383, cream, 0.056],
      [-0.12, 0.464, 0.382, sky, 0.056],
      [0.026, 0.444, 0.361, sky, 0],
      [0.176, 0.441, 0.36, sky, 0],
      [0.306, 0.419, 0.342, 0x9f31cb, 0.012],
      [0.365, 0.389, 0.309, 0x9f31cb, 0.014],
      [0.376, 0.382, 0.301, cream, 0.014],
      [0.382, 0.38, 0.295, sky, 0.014],
      [0.453, 0.288, 0.211, sky, 0.003],
      [0.49, 0.152, 0.121, sky, 0],
      [0.5, 0.006, 0.006, sky, 0],
    ];
    const paths = [];
    surface(
      head,
      textile,
      bands.length - 1,
      144,
      (u, v, j, i) => {
        let [y, w, d, c, f] = bands[j],
          a = u * TAU;
        let wav = (j < 10 ? zig(a, 12) : sin(a * 12)) * f;
        let s = sin(a),
          q = cos(a),
          p = [w * s, y + wav, d * q * (1 + 0.09 * s * s)];
        if ([5, 8, 14].includes(j) && i < 144) (paths[j] ??= []).push(p);
        return [...p, rgb(c).multiplyScalar(0.9 + 0.1 * q * q)];
      },
      13,
      5,
    );
    paths.forEach((path) => cord(head, cream, path, 0.009, textile, true, 180));
    // Antifaz con dos arcos y borde redondeado.
    const brow = group(head, 0, 0, 0);
    rig.brow = brow;
    surface(
      brow,
      textile,
      32,
      88,
      (u, v) => {
        let a = u * 2 - 1,
          x = 0.45 * a,
          k = abs(a);
        let f =
          0.137 + 0.083 * Math.exp(-((k - 0.44) ** 2) / 0.08) - 0.103 * k ** 5;
        let top = 0.336 - 0.06 * k ** 4 + 0.013 * sin(k * 9);
        let cy = (top + f) * 0.5,
          h = (top - f) * 0.55 * Math.sqrt(max(0.002, 1 - k ** 11));
        let b = TAU * v,
          d = 0.333 - 0.257 * k * k;
        return [
          x,
          cy + h * cos(b),
          d - (0.098 + 0.024 * k) * sin(b) * Math.sqrt(max(0.002, 1 - k ** 12)),
          rgb(0xffd00a).multiplyScalar(0.85 + 0.15 * cos(b)),
        ];
      },
      6,
      1.7,
    );
    // Sonrisa redondeada con arco superior curvo y comisuras altas.
    let smile = group(head, 0, -0.237, 0);
    rig.smile = smile;
    let path = new T.CatmullRomCurve3(
      [
        [0, 0.095, 0.448],
        [-0.164, 0.145, 0.412],
        [-0.268, 0.138, 0.349],
        [-0.306, 0.036, 0.321],
        [-0.265, -0.095, 0.345],
        [-0.153, -0.184, 0.384],
        [0, -0.205, 0.407],
        [0.153, -0.184, 0.384],
        [0.265, -0.095, 0.345],
        [0.306, 0.036, 0.321],
        [0.268, 0.138, 0.349],
        [0.164, 0.145, 0.412],
      ].map((a) => new V(...a)),
      true,
    );
    let lip = new T.TubeGeometry(path, 104, 0.039, 12, true);
    piece(smile, lip, textile, scarlet);
    surface(
      smile,
      plain,
      12,
      96,
      (u, v) => {
        let q = path.getPointAt(1 - u),
          d = 0.001 + v * 0.999;
        return [
          q.x * d,
          q.y * d,
          mix(0.402, q.z, d * d),
          rgb(0x340b10).multiplyScalar(1.1 - 0.69 * v),
        ];
      },
      1,
      1,
    ).geometry.computeVertexNormals();
    function tooth(a, b, upper) {
      surface(
        smile,
        plain,
        20,
        12,
        (u, v) => {
          let x = mix(a, b, u),
            q = x / 0.25,
            h = upper ? 0.044 : 0.018;
          let center = upper ? 0.043 + 0.057 * q * q : -0.171 + 0.123 * q * q;
          let rad = Math.pow(max(0.001, 1 - (2 * u - 1) ** 6), 0.32);
          let t = TAU * v;
          return [
            x,
            center + h * cos(t) * rad,
            (upper ? 0.423 : 0.412) - 0.082 * q * q - 0.028 * sin(t) * rad,
            upper ? 0xfff9f2 : 0xfff1ed,
          ];
        },
        1,
        1,
      );
    }
    for (let [a, b] of [
      [-0.246, -0.15],
      [-0.168, 0.007],
      [-0.007, 0.168],
      [0.15, 0.246],
    ])
      tooth(a, b, true);
    for (let s of [-1, 1]) {
      bead(
        smile,
        plain,
        0xff375a,
        s * 0.061,
        -0.109,
        0.39,
        0.111,
        0.076,
        0.041,
      ).rotation.z = s * 0.19;
      tooth(s < 0 ? -0.158 : -0.009, s < 0 ? 0.009 : 0.158, false);
    }
    for (let s of [-1, 1]) {
      let eye = group(head, s * 0.167, 0.072, 0.31),
        iris = group(eye, -s * 0.006, 0, 0.103);
      rig.eyes.push({ eye, iris, s });
      bead(eye, plain, 0x321020, 0, 0, -0.011, 0.157, 0.161, 0.078);
      bead(eye, glass, 0xfff6ef, 0, 0, 0.005, 0.15, 0.156, 0.107);
      bead(iris, glass, 0x130c21, 0, 0, -0.005, 0.085, 0.097, 0.033);
      bead(iris, glass, 0xb66426, 0, -0.005, 0, 0.079, 0.089, 0.034);
      bead(iris, glass, 0x130b19, 0, 0.004, 0.02, 0.066, 0.073, 0.027);
      bead(iris, spark, 0xfffcfa, 0.029, 0.048, 0.043, 0.019);
      bead(iris, spark, 0xbceaff, -0.043, -0.037, 0.039, 0.008);
      let ear = group(head, s * 0.47, -0.015, -0.028);
      ear.rotation.y = 0.28 * s;
      piece(
        ear,
        new T.TorusGeometry(0.124, 0.069, 12, 44),
        textile,
        scarlet,
        0,
        0,
        0,
        1,
        1.11,
        1,
      );
      bead(ear, linen, cream, 0, 0, -0.009, 0.071, 0.082, 0.062);
      for (let i = 0; i < 7; i++) {
        let a = (i * TAU) / 7;
        const points = [
          [-0.22, 0.158],
          [0, 0.122],
          [0.22, 0.16],
        ].map(([t, l]) => [l * sin(t + a), l * cos(t + a) * 1.11, 0.064]);
        cord(ear, 0xffbe0e, points, 0.008, textile, false, 8);
        cord(
          ear,
          0xffbe0e,
          [
            [0.124 * sin(a), 0.139 * cos(a), 0.069],
            [0.091 * sin(a), 0.101 * cos(a), 0.059],
          ],
          0.008,
          textile,
          false,
          4,
        );
      }
      for (let j = 0; j < 2; j++) {
        let h = group(head, s * (j ? 0.368 : 0.161), j ? 0.238 : 0.397, -0.065);
        rig.horns.push({ h, s, j });
        let tone = j ? (s > 0 ? yellow : 0x9930fc) : s > 0 ? lime : sky;
        const profile = [
          [-0.06, 0.073, scarlet, 0],
          [0.02, 0.134, scarlet, 0.014],
          [0.131, 0.152, scarlet, 0.05],
          [0.143, 0.152, cream, 0.05],
          [0.159, 0.151, cream, 0.05],
          [0.164, 0.15, tone, 0.05],
          [0.24, 0.131, tone, 0.02],
          [0.292, 0.098, tone, 0.003],
          [0.325, 0.027, tone, 0],
        ];
        surface(
          h,
          textile,
          8,
          60,
          (u, v, i) => {
            let [y, w, c, amp] = profile[i],
              a = u * TAU;
            return [sin(a) * w, y + amp * zig(a, 5), cos(a) * w, c];
          },
          5,
          2.4,
        );
        pom(h, 0, 0.35, 0, 0.112, 0xfff6e9, rig.fine ? 670 : 270);
        for (let i = 0; i < 7; i++)
          bead(
            h,
            textile,
            yellow,
            0.154 * sin((i * TAU) / 7),
            0.081,
            0.154 * cos((i * TAU) / 7),
            0.026,
          );
      }
    }
    let nose = group(head, 0, -0.001, 0.503);
    nose.rotation.x = -0.4;
    loft(
      nose,
      textile,
      0x95de0d,
      [
        [-0.151, 0.001],
        [-0.132, 0.072],
        [-0.079, 0.102],
        [0.094, 0.093],
        [0.135, 0.067],
        [0.148, 0.009],
      ],
      0.009,
      4,
      2.4,
      36,
      20,
    );
  }

  function costume(r) {
    const { body, chest, fine } = r;
    bead(chest, textile, scarlet, 0, 0.526, 0, 0.327, 0.158, 0.294);
    bead(body, linen, cream, 0, 0.822, 0, 0.26, 0.14, 0.235);
    for (let s of [-1, 1])
      cord(
        body,
        0x4f1d1f,
        [
          [s * 0.213, 0.899, 0.141],
          [s * 0.146, 0.83, 0.2],
          [s * 0.084, 0.761, 0.197],
          [s * 0.022, 0.704, 0.122],
        ],
        0.021,
      );
    loft(
      chest,
      linen,
      0xfff7f4,
      [
        [-0.135, 0.18, 0.17],
        [-0.033, 0.262, 0.192],
        [0.09, 0.309, 0.241],
        [0.215, 0.284, 0.23],
        [0.348, 0.298, 0.207],
        [0.42, 0.34, 0.201],
        [0.473, 0.252, 0.164],
        [0.52, 0.161, 0.152],
      ],
      0.046,
      7,
      3.7,
      64,
      36,
    );
    cord(
      chest,
      0xe3cfbd,
      [
        [0, 0.066, 0.23],
        [0, 0.221, 0.238],
        [0, 0.35, 0.213],
        [0, 0.44, 0.18],
      ],
      0.012,
      linen,
    );
    for (let j = 0; j < 3; j++) {
      let y = 0.14 + j * 0.105,
        z = 0.25 - 0.014 * j;
      bead(chest, glass, 0x3a2630, 0, y, z, 0.024, 0.024, 0.012);
      for (let s of [-1, 1])
        bead(chest, plain, 0xf1ae4c, 0.007 * s, y, z + 0.012, 0.003);
    }
    let belt = group(body, 0, 0.947, 0);
    loft(
      belt,
      textile,
      scarlet,
      [
        [-0.087, 0.274, 0.222],
        [-0.064, 0.312, 0.237],
        [0.047, 0.316, 0.245],
        [0.08, 0.301, 0.222],
      ],
      0.005,
      9,
      1.2,
      64,
      12,
    );
    for (let s of [-1, 1]) {
      ellipse(belt, yellow, 0, s * 0.062, 0, 0.316, 0.243, 0.007);
      ellipse(belt, 0x4d1469, 0, s * 0.048, 0, 0.317, 0.244, 0.005);
    }
    for (let j = 0; j < 2; j++) {
      let pts = [];
      for (let i = 0; i < 160; i++) {
        let a = (i * TAU) / 160;
        pts.push([
          0.319 * sin(a),
          0.024 * zig(a, 16) + 0.013 - j * 0.024,
          0.246 * cos(a),
        ]);
      }
      cord(
        belt,
        j === 0 ? 0x0e58d4 : yellow,
        pts,
        j === 0 ? 0.011 : 0.006,
        textile,
        true,
        192,
      );
    }
    let tail = group(belt, -0.292, 0.018, -0.075);
    r.tail = tail;
    cord(
      tail,
      scarlet,
      [
        [0, 0, 0],
        [-0.132, -0.044, 0.044],
        [-0.196, -0.168, 0.027],
      ],
      0.022,
    );
    pom(tail, -0.195, -0.17, 0.027, 0.061, 0x1749ff, 180);
    pom(tail, -0.194, -0.278, 0.027, 0.058, scarlet, 160);
    for (let i = 0; i < 12; i++) {
      let a = (i * TAU) / 12,
        b = group(chest, 0.341 * sin(a), 0.505 - 0.04 * cos(a), 0.31 * cos(a));
      b.rotation.y = a;
      r.bells.push(b);
      bead(b, textile, 0xe51a20, 0, -0.031, 0, 0.095, 0.099, 0.092);
      for (let h of [-0.037, -0.067])
        ellipse(b, yellow, 0, h, 0, 0.096, 0.092, 0.008);
      bead(b, gold, 0xffbb1a, 0, -0.139, 0.019, 0.051, 0.053, 0.051);
      ellipse(b, 0xffbc39, 0, -0.143, 0.019, 0.052, 0.052, 0.005, gold);
      bead(b, plain, 0x652519, 0, -0.158, 0.068, 0.006, 0.013, 0.003);
    }
    for (let s of [-1, 1]) {
      const arm = group(chest, s * 0.262, 0.394, 0),
        elbow = group(arm, 0, -0.307, 0),
        hand = group(elbow, 0, -0.272, 0);
      loft(
        arm,
        linen,
        cream,
        [
          [-0.378, 0.04],
          [-0.322, 0.124],
          [-0.28, 0.137],
          [-0.262, 0.124],
          [-0.154, 0.144],
          [-0.048, 0.174],
          [0.054, 0.112],
          [0.082, 0.024],
        ],
        0.062,
        4,
        2.6,
        40,
        21,
      );
      loft(
        elbow,
        linen,
        cream,
        [
          [-0.253, 0.078],
          [-0.211, 0.115],
          [-0.172, 0.142],
          [-0.092, 0.151],
          [-0.033, 0.126],
          [0.079, 0.104],
          [0.1, 0.032],
        ],
        0.071,
        4,
        2.5,
        40,
        22,
      );
      loft(
        elbow,
        linen,
        0xfff8f1,
        [
          [-0.28, 0.088],
          [-0.28, 0.106],
          [-0.266, 0.115],
          [-0.197, 0.117],
          [-0.189, 0.108],
        ],
        0.006,
        3,
        1,
        28,
        6,
      );
      for (let y of [-0.267, -0.212])
        ellipse(elbow, 0xb77545, 0, y, 0, 0.116, 0.116, 0.004);
      bead(elbow, gold, 0xf6be47, s * 0.115, -0.239, 0, 0.015);
      // Dedos separados, cierre a partir de la primera falange
      bead(hand, plain, skin, 0, -0.066, 0, 0.105, 0.124, 0.074);
      const fingers = [];
      for (let j = 0; j < 4; j++) {
        const x = (j - 1.5) * 0.05,
          L = [0.124, 0.151, 0.169, 0.151][s === 1 ? 3 - j : j];
        let base = group(hand, x, -0.12 + 0.012 * abs(j - 1.5), 0),
          tip = group(base, 0, -L * 0.47, 0);
        fingers.push({ base, tip, j });
        bead(base, plain, skin, 0, -L * 0.207, 0, 0.032, L * 0.414, 0.036);
        bead(tip, plain, skin, 0, -L * 0.23, 0, 0.031, L * 0.403, 0.032);
        if (s > 0)
          bead(
            tip,
            plain,
            0xffbc91,
            0,
            -L * 0.385,
            -0.026,
            0.019,
            0.021,
            0.006,
          );
      }
      const thumb = group(hand, -s * 0.068, -0.043, 0.016);
      bead(thumb, plain, skin, 0, -0.056, 0, 0.049, 0.098, 0.041);
      bead(
        thumb,
        plain,
        skin,
        0,
        -0.131,
        0.012,
        0.038,
        0.061,
        0.038,
      ).rotation.x = -0.45;

      const hip = group(body, s * 0.17, 0.896, 0),
        knee = group(hip, 0, -0.408, 0),
        foot = group(knee, 0, -0.37, 0);
      r.limbs.push({ arm, elbow, hand, hip, knee, foot, s, fingers, thumb });
      loft(
        hip,
        textile,
        0x70341e,
        [
          [-0.468, 0.079],
          [-0.39, 0.133],
          [-0.18, 0.152],
          [-0.034, 0.14],
          [0.04, 0.078],
        ],
        0.08,
        3,
        3,
        26,
        16,
      );
      for (let j = 0; j < 3; j++) {
        const anchor = j === 2 ? knee : hip,
          y = [-0.108, -0.27, -0.048][j],
          w = [0.18, 0.181, 0.162][j],
          tone = [0x9d4924, 0x8e4120, 0x803917][j];
        const parent = group(anchor, 0, y + 0.084, 0);
        parent.name = "Zamarro." + s + "." + j;
        r.locks.push({ parent, anchor, j, prev: 0, lag: 0, v: 0 });
        bead(parent, fleece, tone, 0, -0.084, 0, w, 0.161, w * 0.99);
        fluff(
          parent,
          new V(0, -0.084, 0),
          new V(w, 0.163, w * 0.99),
          j === 2 ? 0x9c4b26 : 0xb45d32,
          fine ? 360 : 120,
          0.039,
          true,
        );
        for (let k = 0; k < 13; k++) {
          const a = (k * TAU) / 13 + j * 0.46;
          let wx = w * 0.86 * sin(a),
            wy = -0.084 + random() * 0.079 - 0.023,
            wz = w * 0.86 * cos(a),
            h = 0.091 + random() * 0.044;
          let lock = bead(
            parent,
            fleece,
            k % 3 ? 0x98401c : 0x873514,
            wx,
            wy,
            wz,
            0.062,
            h,
            0.062,
          );
          lock.rotation.set(-0.4 * cos(a), 0.1, 0.52 * sin(a));
          // Mechón estrecho en la raíz, ondulado y peinado hacia la punta.
          const geo = (lock.geometry = lock.geometry.clone()),
            p = geo.attributes.position;
          for (let n = 0; n < p.count; n++) {
            const x = p.getX(n),
              y = p.getY(n),
              z = p.getZ(n),
              a = Math.atan2(x, z);
            const width =
              (1 - 0.21 * y) *
              (1 + 0.09 * sin(5 * a + 3 * y) + 0.05 * cos(8 * a - 4 * y));
            p.setXYZ(
              n,
              x * width + 0.13 * sin(y * 3),
              y,
              z * width + 0.07 * sin(y * 4),
            );
          }
          geo.computeVertexNormals();
          fluff(
            parent,
            new V(wx, wy, wz),
            new V(0.064, h, 0.065),
            0xad5026,
            fine
              ? typeof calidad !== "undefined" && calidad.sombras >= 2048
                ? 236
                : 158
              : 48,
            0.031,
            true,
            lock.rotation,
          );
        }
      }
      loft(
        knee,
        plain,
        skin,
        [
          [-0.374, 0.071],
          [-0.341, 0.08],
          [-0.254, 0.071],
          [-0.16, 0.094],
        ],
        0,
        1,
        1,
        20,
        8,
      );
      loft(
        knee,
        textile,
        0x52212d,
        [
          [-0.263, 0.084],
          [-0.233, 0.091],
          [-0.201, 0.094],
          [-0.148, 0.117],
        ],
        0.025,
        3,
        1,
        22,
        10,
      );
      ellipse(knee, cream, 0, -0.26, 0, 0.086, 0.086, 0.009);
      bead(foot, plain, skin, 0, 0.003, 0.071, 0.127, 0.088, 0.215);
      bead(foot, plain, 0xc79355, 0, -0.061, 0.071, 0.142, 0.043, 0.227);
      bead(foot, linen, 0xf8e9d9, 0, -0.044, 0.071, 0.144, 0.032, 0.229);
      for (let j = -4; j <= 4; j++) {
        let b = j * 0.04;
        const rad = Math.sqrt(1 - (b / 0.222) ** 2);
        cord(
          foot,
          0xe6b875,
          [
            [-0.109 * rad, -0.087 * rad - 0.003, 0.071 + b],
            [0, -0.06 - 0.046 * rad, 0.071 + b],
            [0.109 * rad, -0.087 * rad - 0.003, 0.071 + b],
          ],
          0.007,
          plain,
          false,
          8,
        );
      }
      for (let j = 0; j < 4; j++)
        bead(
          foot,
          plain,
          0xffae7e,
          s * (j - 1.5) * 0.05,
          -0.006,
          0.24 - 0.012 * j,
          0.037,
          0.036,
          0.059,
        );
      for (let z of [0.097, 0.14, 0.179]) {
        let pts = [];
        for (let i = 0; i <= 16; i++) {
          let a = pi * (i / 16 - 0.5);
          pts.push([0.122 * sin(a), -0.019 + 0.115 * cos(a), z]);
        }
        cord(foot, cream, pts, 0.025, linen, false, 16);
      }
      cord(
        foot,
        0xf8ead6,
        [
          [-0.11, -0.013, -0.04],
          [-0.098, 0.041, -0.073],
          [0, 0.046, -0.11],
          [0.098, 0.041, -0.073],
          [0.11, -0.013, -0.04],
        ],
        0.02,
        linen,
      );
    }
  }
  function character(p) {
    seed = 19;
    let root = group(p),
      twist = group(root, 0, 1.19, 0),
      roll = group(twist),
      body = group(roll, 0, -1.19, 0),
      chest = group(body, 0, 0.962, 0),
      head = group(chest, 0, 0.975, 0.023);
    let rig = {
      root,
      twist,
      roll,
      body,
      chest,
      head,
      limbs: [],
      locks: [],
      horns: [],
      eyes: [],
      bells: [],
      fine: typeof calidad === "undefined" || calidad.sombras >= 1024,
    };
    head.scale.set(0.96, 0.946, 0.964);
    mask(head, rig);
    costume(rig);
    let flower = group(rig.limbs[1].hand, 0, -0.207, 0);
    for (let i = 0; i < 6; i++)
      bead(
        flower,
        plain,
        pink,
        0.117 * sin((i * TAU) / 6),
        0,
        0.117 * cos((i * TAU) / 6),
        0.078,
      );
    bead(flower, gold, yellow, 0, -0.04, 0, 0.096);
    flower.visible = false;
    for (let [id, o] of Object.entries(rig)) if (o?.isGroup) o.name = id;
    rig.limbs.forEach((limb, i) => {
      const suffix = i ? ".L" : ".R";
      for (let [id, o] of Object.entries(limb))
        if (o?.isGroup) o.name = id + suffix;
      limb.fingers.forEach((f, j) => {
        f.base.name = "Dedo" + j + suffix;
        f.tip.name = "Falange" + j + suffix;
      });
    });
    rig.horns.forEach((o, i) => (o.h.name = "Cuerno." + i));
    rig.eyes.forEach((e, i) => {
      e.eye.name = "Ojo." + i;
      e.iris.name = "Pupila." + i;
    });
    rig.bells.forEach((b, i) => (b.name = "Cascabel." + i));
    flower.name = "Flor";
    pack(root);
    if (typeof sombrearHuma === "function") sombrearHuma(root);
    const effects = effectsFor(p, rig);
    return Object.assign(rig, {
      flower,
      portada: (t) => portada(rig, t),
      pose: motion(rig, effects),
      effects,
    });
  }

  // Estela muestreada desde los nudillos, destello y chispas al contactar.
  function effectsFor(scene, r) {
    const fx = group(scene),
      swooshes = [],
      shards = [];
    fx.userData.characterFX = true;
    function light(c, blend = true) {
      let m = new T.MeshBasicMaterial({
        color: c,
        depthWrite: false,
        side: T.DoubleSide,
        transparent: true,
        blending: blend ? T.AdditiveBlending : T.NormalBlending,
      });
      m.userData.humaFX = true;
      return m;
    }
    const mat = light(0xffda47),
      core = light(0xfff6ad),
      violet = light(0xff447c, false);
    for (let j = 0; j < 2; j++) {
      let g = new T.BufferGeometry(),
        n = 16,
        idx = [];
      let attr = new T.BufferAttribute(new Float32Array(6 * n), 3);
      attr.setUsage(T.DynamicDrawUsage);
      g.setAttribute("position", attr);
      for (let i = 2; i < n * 2; i += 2)
        idx.push(i - 2, i - 1, i, i, i - 1, i + 1);
      g.setIndex(idx);
      let o = put(fx, new T.Mesh(g, light(j ? 0xff3179 : 0xffdb2d, !j)));
      o.frustumCulled = false;
      o.visible = false;
      swooshes.push({ o, attr, points: [] });
    }
    let boom = group(fx);
    boom.visible = false;
    const hoop = put(
      boom,
      new T.Mesh(new T.TorusGeometry(1, 0.031, 5, 42), core),
    );
    for (let j = 0; j < 16; j++) {
      let o = put(
        boom,
        new T.Mesh(new T.OctahedronGeometry(1), [core, mat, violet][j % 3]),
      );
      shards.push(o);
    }
    let age = 1,
      contact = false,
      tick = 0;
    function impact(point, strong = true) {
      age = 0;
      contact = strong;
      boom.position.copy(point);
      boom.visible = true;
    }
    const hand = new V(),
      local = new V(),
      up = new V(0, 1, 0);
    function step(dt, pulse, side, spin) {
      tick += dt;
      for (let j = 0; j < 2; j++) {
        let { o, attr, points } = swooshes[j];
        const active = (pulse > 0 && j === side) || spin > 0;
        if (active) {
          local.set(0, -0.141, 0.064);
          r.limbs[j].hand.localToWorld(local);
          hand.copy(local).sub(r.root.position);
          hand.y -= 1.29;
          local.addScaledVector(hand, 0.28);
          points.unshift({ p: local.clone(), time: tick });
        }
        while (
          points.length > 16 ||
          (points.length && points.at(-1).time < tick - 0.152)
        )
          points.pop();
        o.visible = points.length > 1;
        if (!o.visible) continue;
        for (let i = 0; i < points.length; i++) {
          const { p, time } = points[i];
          let w =
            (spin ? 0.105 : 0.135) *
            sat(1 - (tick - time) / 0.155) *
            sin((pi * (i + 0.7)) / (points.length + 0.5)) ** 0.5;
          attr.setXYZ(i * 2, p.x, p.y + w, p.z);
          attr.setXYZ(i * 2 + 1, p.x, p.y - w, p.z);
        }
        o.material.opacity = (spin ? 0.69 : 0.91) * sat(points.length / 6);
        o.geometry.setDrawRange(0, (points.length - 1) * 6);
        attr.needsUpdate = true;
      }
      age += dt;
      if (age > 0.3) {
        boom.visible = false;
        return;
      }
      const u = age / 0.3,
        k = 1 - (1 - u) ** 3;
      const radius = contact ? 1 : 0.48;
      hoop.scale.setScalar((0.08 + k * 0.6) * radius);
      hoop.quaternion.copy(r.root.quaternion);
      hoop.rotation.y += 0.48;
      for (let [i, o] of shards.entries()) {
        let a = i * 2.4,
          d = radius * (0.08 + (0.51 + 0.42 * sin(i * 14) ** 2) * k);
        let dir = hand.set(cos(a), sin(a), sin(i * 3.84) * 0.7).normalize();
        o.position.copy(dir).multiplyScalar(d);
        o.quaternion.setFromUnitVectors(up, dir);
        o.scale.set(
          0.038 * (1 - u),
          (0.11 + 0.16 * sin(i * 31) ** 2) * (1 - u) * radius,
          0.035 * (1 - u),
        );
      }
      mat.opacity = core.opacity = violet.opacity = 1 - u * u;
    }
    return { impact, step };
  }
  // Cinemática inversa en el plano de la zancada para que el pie apoyado se quede plano.
  function grip(l, g) {
    const { s, fingers, thumb } = l;
    for (let { base, tip, j } of fingers) {
      base.rotation.x = -1.11 * g;
      base.rotation.z = (j - 1.5) * 0.26 * (1 - g);
      tip.rotation.x = -1.65 * g - 0.08;
    }
    thumb.rotation.z = s * (-1.08 + 1.84 * g);
    thumb.rotation.x = -0.23 - 0.63 * g;
  }
  function footIK(limb, down, z, roll) {
    const a = 0.408,
      b = 0.37,
      len = Math.min(a + b - 0.004, Math.hypot(down, z));
    const bend = Math.acos(
      max(-1, min(1, (len * len - a * a - b * b) / (2 * a * b))),
    );
    let upper =
      -Math.atan2(z, down) - Math.atan2(b * sin(bend), a + b * cos(bend));
    limb.hip.rotation.x = upper;
    limb.knee.rotation.x = bend;
    limb.foot.rotation.x = -upper - bend + roll;
  }
  // Ocho pulsos por frase. La música del juego lee el mismo reloj.
  const dances = [
    null,
    {
      name: "Zapateo",
      bpm: 144,
      notes: [
        392, 494, 587, 0, 784, 659, 587, 494, 392, 0, 494, 587, 784, 587, 494,
        0,
      ],
    },
    {
      name: "Pato loco",
      bpm: 122,
      notes: [
        330, 392, 0, 330, 440, 0, 392, 330, 294, 330, 0, 294, 392, 440, 0, 494,
      ],
    },
    {
      name: "Baile del sol",
      bpm: 132,
      notes: [
        440, 554, 659, 880, 0, 740, 659, 554, 494, 0, 659, 740, 880, 0, 554,
        659,
      ],
    },
  ];
  function danceController(r) {
    const { body, chest, head, limbs, horns, bells, eyes, smile, brow, tail } =
      r;
    const tracks = [];
    body.traverse((node) => {
      if (node.isGroup)
        tracks.push({ node, q: new T.Quaternion(), p: new V(), size: new V() });
    });
    const rotation = new T.Quaternion(),
      tilt = new T.Euler();
    let mode = 0,
      age = 0,
      transition = 0;
    function before(next, dt) {
      if (next !== mode) {
        if (mode || age > 0) {
          for (const { node, q, p, size } of tracks) {
            q.copy(node.quaternion);
            p.copy(node.position);
            size.copy(node.scale);
          }
          transition = next ? 0.185 : 0.12;
        }
        mode = next;
        age = 0;
      }
      age += dt;
      r.danceBeat = mode ? (age * dances[mode].bpm) / 60 : 0;
    }
    // El pie de apoyo queda plantado aunque la pelvis se desplace o se retuerza.
    function place(l, height, shift, yaw, x, up, z, pitch, turn) {
      const { s, hip, knee, foot } = l;
      const dx = x - shift - s * 0.17 * cos(yaw),
        dz = z + s * 0.17 * sin(yaw);
      const sole =
        0.062 * cos(pitch) +
        0.071 * sin(pitch) +
        Math.hypot(0.051 * cos(pitch), 0.228 * sin(pitch));
      const down = height - sole - up;
      footIK(l, Math.hypot(dx, down), dz, 0);
      hip.rotation.set(hip.rotation.x, -yaw, Math.atan2(dx, down), "YZX");
      rotation
        .setFromEuler(tilt.set(0, yaw, 0))
        .multiply(hip.quaternion)
        .multiply(knee.quaternion)
        .invert();
      foot.quaternion
        .copy(rotation)
        .multiply(rotation.setFromEuler(tilt.set(pitch, turn, 0, "YXZ")));
    }
    function pose() {
      const b = r.danceBeat % 8,
        a = pi * b,
        p = TAU * b,
        side = sin(a),
        swing = sin(a - 0.43),
        bounce = 0.5 - 0.5 * cos(p),
        pulse = cos(p - 0.44);
      const mark = (i, j, k, l) => windowed(b, i, j, k, l);
      const zap = mode === 1,
        duck = mode === 2;
      const stamp = zap ? mark(3, 3.26, 3.66, 4) + mark(7, 7.2, 7.66, 8) : 0;
      const flap = duck
        ? mark(1.8, 2.25, 3.65, 4.15) + mark(5.8, 6.2, 7.6, 8)
        : 0;
      const disco = !zap && !duck;
      const whirl = disco ? mark(3.8, 4.28, 5.12, 5.7) : 0;
      const leap = disco ? mark(5.64, 6.07, 6.14, 6.58) : 0;
      const star = disco ? mark(5.61, 5.9, 6.26, 6.67) : 0;
      const end = disco ? mark(6.48, 6.91, 7.64, 8) : 0;
      const dip = disco
        ? mark(5.18, 5.45, 5.5, 5.84) + mark(6.24, 6.57, 6.63, 6.92)
        : 0;
      const point = disco
        ? sin(a * 0.5) * (1 - whirl) * (1 - star) * (1 - end)
        : 0;
      const height = zap
        ? 0.744 + 0.105 * bounce - 0.068 * stamp
        : duck
          ? 0.669 + 0.058 * bounce + 0.052 * flap
          : 0.758 + 0.075 * bounce - 0.148 * dip + 0.055 * star;
      const wiggle = flap * sin(2 * p);
      const shift = zap
        ? 0.139 * side
        : duck
          ? 0.161 * side + 0.054 * wiggle
          : 0.147 * point + 0.097 * end;
      const yaw = zap
        ? 0.248 * swing
        : duck
          ? 0.36 * side + 0.075 * sin(2 * p) + 0.14 * wiggle
          : -0.32 * point + 0.31 * end;
      const lift = zap
        ? 0.092 * smooth((bounce - 0.34) / 0.66) * (1 - stamp)
        : duck
          ? 0
          : 0.298 * leap;
      body.position.set(shift, -1.19 + height - 0.896 + lift, 0);
      body.rotation.set(
        0,
        yaw + (disco ? TAU * smooth((b - 4.02) / 1.38) : 0),
        0,
      );
      chest.rotation.set(
        zap
          ? 0.117 + 0.15 * pulse + 0.21 * stamp
          : duck
            ? 0.31 + 0.116 * cos(p) + 0.084 * sin(2 * p) * flap
            : 0.08 + 0.23 * dip - 0.14 * star,
        zap
          ? -0.48 * swing
          : duck
            ? -0.56 * sin(a + 0.37)
            : 0.62 * point - 0.65 * end,
        zap ? -0.21 * side : duck ? -0.29 * side : 0.29 * point - 0.24 * end,
      );
      head.rotation.set(
        -0.11 +
          0.127 * sin(p - 0.81) +
          (duck ? -0.14 + 0.11 * sin(2 * p - 0.48) * flap : 0) +
          0.19 * dip -
          0.148 * star,
        zap
          ? 0.37 * sin(a + 0.6)
          : duck
            ? 0.46 * sin(a + 0.49) + 0.29 * flap * sin(p)
            : -0.65 * point + 0.58 * end,
        zap
          ? 0.24 * sin(a - 0.52)
          : duck
            ? 0.42 * sin(a - 0.69)
            : -0.39 * point + 0.38 * end - 0.15 * star,
      );
      smile.scale.y =
        1 +
        0.16 * bounce +
        0.15 * star -
        0.21 * stamp +
        0.09 * flap * sin(p * 2);
      brow.position.y = 0.019 * sin(p - 0.13) + 0.023 * star;
      brow.rotation.z = 0.104 * side + 0.154 * end;
      for (const e of eyes) {
        const wink =
          e.s > 0 ? max(stamp, end, flap * mark(2.96, 3.06, 3.29, 3.4)) : 0;
        e.eye.scale.y = min(
          e.eye.scale.y,
          max(0.045, 1 - 0.95 * wink - 0.26 * dip),
        );
        e.iris.position.x = 0.029 * sin(a + 0.5) - 0.008 * e.s;
        e.iris.position.y = 0.014 * bounce - 0.012 * stamp;
      }
      for (const l of limbs) {
        const { arm, elbow, hand, s } = l;
        const free = max(0, -side * s),
          kick = free ** 1.55;
        let ax,
          az,
          ay = 0,
          ex,
          ez = 0,
          wrist,
          grasp,
          wide,
          raise,
          z,
          pitch,
          turn;
        if (zap) {
          // Talonazos alternos, doble golpe de hombros y remate con guiño.
          const salute = stamp * (s < 0 ? 1 : 0);
          ax = -0.34 - 0.82 * s * swing - 0.29 * stamp;
          az =
            0.91 +
            0.86 * max(0, side * s) +
            0.28 * sin(p - 0.62) +
            0.85 * salute;
          ex = -0.54 - 0.63 * max(0, -s * swing) - 0.26 * stamp;
          ez = s * (0.42 + 0.49 * sin(a * s - 0.62) + 0.36 * salute);
          wrist = 0.4 * sin(p - 1);
          grasp = 0.22 + 0.6 * max(0, -side * s);
          wide = 0.226 + 0.093 * kick;
          raise = 0.316 * kick;
          z = 0.04 + 0.327 * kick - 0.078 * free * sin(p);
          pitch = -0.44 * kick + 0.37 * free * sin(p);
          turn = s * (0.14 + 0.32 * kick);
        } else if (duck) {
          // Aleteo con muñecas caídas, pasos de pato y patadas hacia fuera.
          const wing =
            sin(p + 0.26 * s) * (1 - flap) + sin(2 * p + 0.26 * s) * flap;
          ax = -0.33 + 0.13 * s * side;
          az = 1.31 + 0.45 * wing + 0.28 * flap;
          ex = -0.37 - 0.23 * flap;
          ez = -s * (1.48 + 0.29 * cos(p - 0.49));
          wrist = -0.87 + 0.29 * wing;
          grasp = 0.035;
          ay = s * 0.25;
          wide = 0.283 + 0.19 * kick;
          raise = 0.23 * kick;
          z = 0.1 + (0.35 - 0.61 * flap) * kick;
          pitch = (-0.43 + 1.04 * flap) * kick;
          turn = s * (0.44 + 0.39 * kick);
        } else {
          // Diagonales de discoteca, vuelta, salto en estrella y pose final.
          const high = max(0, point * s),
            down = max(0, -point * s);
          ax = -0.52 + 0.51 * high - 0.39 * down + 0.35 * star;
          az =
            0.74 +
            1.61 * high +
            0.34 * down +
            0.7 * whirl +
            1.37 * star +
            (s > 0 ? 1.64 : -0.12) * end;
          ex =
            -0.91 +
            0.78 * high +
            0.68 * star +
            0.46 * whirl +
            (s > 0 ? 0.61 : -0.52) * end;
          ez = s * (0.16 - 0.62 * down + 0.32 * end);
          wrist = 0.21 * sin(p) + 0.25 * end;
          grasp = 0.46 * (1 - high) * (1 - star) * (1 - end);
          const tap = max(0, -s * point);
          wide = 0.235 + 0.177 * tap + 0.172 * star;
          raise = 0.09 * tap + 0.075 * star;
          z = 0.06 + 0.151 * tap + 0.12 * s * star;
          pitch = 0.32 * star - 0.18 * tap;
          turn = s * (0.19 + 0.27 * star);
        }
        arm.rotation.set(ax, ay, s * az, "YXZ");
        elbow.rotation.set(ex, 0, ez);
        hand.rotation.set(-0.19, s * (duck ? 0.24 : 0.51), s * wrist);
        grip(l, grasp);
        place(l, height, shift, yaw, s * wide, raise, z, pitch, turn);
      }
      horns.forEach(({ h }, i) => {
        h.rotation.z += 0.143 * sin(a - 0.82) + 0.086 * sin(p - 1.1 + i * 0.32);
        h.rotation.x += 0.16 * sin(p - 0.91);
      });
      bells.forEach(
        (bell, i) =>
          (bell.rotation.x -= 0.25 + 0.28 * sin(p - 0.98 + i * 0.31)),
      );
      tail.rotation.z -= 0.59 * sin(a - 0.7);
      tail.rotation.x += 0.53 * sin(p - 0.92);
    }
    function after() {
      if (mode) pose();
      if (transition) {
        const remain = 1 - smooth(age / transition);
        for (const { node, q, p, size } of tracks) {
          node.quaternion.slerp(q, remain);
          node.position.lerp(p, remain);
          node.scale.lerp(size, remain);
        }
        if (!remain) transition = 0;
      }
    }
    return { before, after };
  }

  function motion(r, fx) {
    const routine = danceController(r);
    const {
      root,
      twist,
      roll,
      body,
      chest,
      head,
      eyes,
      horns,
      limbs,
      bells,
      tail,
      smile,
    } = r;
    let bank = 0,
      coast = 0,
      wind = 0,
      restMix = 0;
    const hands = [0.32, 0.32];
    // Memoria del pie de impulso y del peso que llega al suelo.
    let wasAir = false,
      airTime = 0,
      lead = 1,
      descent = 0,
      load = 0,
      settle = 1,
      brace = 0;
    let follow = 0,
      followVelocity = 0,
      previousDrive = 0;
    // Respuesta amortiguada de la cabeza y los accesorios a los cambios bruscos.
    function spring(target, dt) {
      const count = Math.ceil(dt * 150);
      for (let k = 0; k < count; k++) {
        const d = dt / count;
        followVelocity += ((target - follow) * 410 - 25 * followVelocity) * d;
        follow += followVelocity * d;
      }
    }
    let speed = 0,
      stride = 0,
      airMix = 0,
      hover = 0,
      idleClock = 0,
      previous = 0,
      view = 0,
      glance = 0,
      rebound = 0,
      lastHit = false;
    return function pose(
      t,
      run,
      jump,
      spin,
      punch,
      dance,
      fly,
      flip,
      land,
      velocity,
      spinLength,
      dt = 0.016,
      side = 1,
      boat = false,
      steering = 0,
      pace = 1,
      clearance = Infinity,
    ) {
      let blend = (rate) => 1 - Math.exp(-dt * rate);
      // El torso precede a las piernas al cambiar de dirección.
      bank = mix(bank, Math.tanh(steering * 1.75) * run, blend(14));
      coast = mix(coast, run - speed, blend(11));
      wind = mix(wind, sat(-velocity / 10) * Number(!!jump), blend(12));
      speed = mix(speed, run, blend(run > speed ? 13 : 15));
      airMix = mix(airMix, jump ? 1 : 0, blend(jump ? 22 : 24));
      hover = mix(hover, fly ? 1 : 0, blend(14));
      routine.before(dance, dt);
      const still = !run && !dance && !jump && !fly && !punch && !spin && !boat;
      idleClock = still ? idleClock + dt : 0;
      restMix = mix(restMix, still ? 1 : 0, blend(still ? 5 : 11));
      const rest = restMix,
        breath = sin(t * 2.47) + 0.22 * sin(t * 4.94),
        pause = idleClock % 12.9;
      const look =
        windowed(pause, 1.4, 1.96, 2.94, 3.47) -
        windowed(pause, 4.65, 4.97, 6.24, 6.86) +
        0.56 * windowed(pause, 9.7, 10.4, 11.3, 11.83);
      const stretch = windowed(pause, 7.14, 7.76, 8.4, 9.02) * rest;
      view = mix(view, look * rest, blend(5.1));
      glance = mix(glance, look * rest, blend(17));
      const weight = 0.025 * sin(t * 1.79) * rest + 0.038 * view;
      if (jump && !wasAir) {
        lead = sin(stride) > 0.0 ? 1 : -1;
        airTime = 0;
        descent = 0;
      }
      if (jump) {
        airTime += dt;
        descent = max(0, -velocity);
        settle = 1;
      } else if (
        (wasAir && land) ||
        (!wasAir && land >= 0.204 && settle > 0.3)
      ) {
        load = 0.45 + 0.7 * smooth((descent - 2) / 11);
        settle = 0;
      }
      if (!jump) settle += dt;
      wasAir = !!jump;
      const plant =
        jump && velocity < 0
          ? smooth(1 - clearance / max(0.2, -velocity * 0.142))
          : 0;
      brace = mix(brace, plant, blend(jump ? 32 : 22));
      const launch =
        jump && velocity > 0 ? windowed(airTime, 0, 0.04, 0.045, 0.135) : 0;
      const push = jump ? windowed(airTime, 0.04, 0.12, 0.14, 0.26) : 0;
      const float = airMix * (1 - smooth(abs(velocity) / 6.7));
      const attack = punch ? sat(1 - punch / 0.44) : 0;
      const prep = windowed(attack, 0, 0.173, 0.187, 0.346),
        drive = windowed(attack, 0.176, 0.386, 0.455, 0.838),
        hit = windowed(attack, 0.282, 0.395, 0.468, 0.685),
        recoil = windowed(attack, 0.475, 0.647, 0.67, 0.895),
        shoulder = windowed(attack, 0.21, 0.4, 0.53, 0.855),
        pivot = windowed(attack, 0.125, 0.325, 0.46, 0.81);
      const sign = side === 1 ? 1 : -1;
      const turn = flip ? sat(1 - flip / 0.57) : 0,
        tuck = windowed(turn, 0.022, 0.29, 0.64, 0.95);
      const spinTime = spin ? sat(1 - spin / spinLength) : 0,
        coil = windowed(spinTime, 0, 0.095, 0.104, 0.238),
        reach = windowed(spinTime, 0.082, 0.25, 0.764, 0.975),
        brake = windowed(spinTime, 0.744, 0.88, 0.9, 1),
        rotor = sin(TAU * spinTime) * reach;
      // La compresión máxima llega antes que la recuperación.
      const crouch = load * windowed(settle, 0, 0.07, 0.083, 0.22),
        springBack = load * windowed(settle, 0.132, 0.23, 0.25, 0.36);
      const jumpLift = airMix * sat(velocity / 11);
      spring(
        0.95 * crouch - 0.54 * push + 0.6 * hit - 0.38 * prep + 0.36 * brake,
        dt,
      );
      const force = sign * (drive - prep * 0.46);
      previousDrive = mix(previousDrive, force, blend(15));
      // El ciclo conserva la fase durante una parada. El apoyo depende de la velocidad real.
      const supportBefore = cos(stride);
      stride +=
        dt *
        (7.4 + 9.25 * speed) *
        pace *
        (1 - 0.78 * airMix) *
        smooth(speed / 0.28);
      stride %= TAU;
      // El pie delantero termina de bajar cuando cos(legPhase) pasa a positivo.
      if (supportBefore * cos(stride) <= 0 && run > .08 && !jump && !spin &&
          !dance && !fly && !boat && !land && dt > 0)
        r.onStep?.(cos(stride) > 0 ? 1 : 0);
      const locomotion =
        speed *
        (1 - airMix) *
        (1 - 0.82 * reach) *
        (1 - 0.65 * max(prep, drive));
      const step = -sin(stride) * locomotion;
      const support = cos(stride) * locomotion;
      const bounce = (0.5 - 0.5 * cos(2 * stride - 0.42)) * locomotion;
      const sway = 0.023 * breath * rest;
      const sy =
        1 +
        0.057 * push +
        0.022 * jumpLift -
        0.055 * crouch +
        0.016 * springBack -
        0.048 * coil -
        0.023 * prep +
        0.02 * hit;
      root.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy));
      // Contramovimiento, giro acelerado y frenada pasada de la marca.
      const windUp = 0.245 * coil - 0.187 * brake;
      twist.rotation.y =
        windUp -
        TAU * smooth((spinTime - 0.09) / 0.82) * (spinLength > 0.6 ? 2 : 1);
      roll.rotation.x = TAU * smooth((turn - 0.035) / 0.93);
      const ground = (1 - airMix) * (1 - hover);
      const shift =
        weight +
        0.047 * support -
        0.044 * bank +
        sign * (0.073 * prep - 0.082 * pivot + 0.025 * recoil) * ground;
      const lunge =
        (0.151 * pivot - 0.068 * prep + 0.024 * recoil + 0.06 * coast) * ground;
      const pelvis =
        0.135 * step +
        sign * (0.19 * prep - 0.282 * pivot + 0.064 * recoil) * ground;
      const dip =
        -0.117 * crouch +
        0.025 * springBack -
        0.089 * prep -
        0.032 * recoil -
        0.04 * stretch -
        0.14 * boat -
        0.085 * coil -
        0.056 * brake -
        0.035 * reach -
        0.105 * launch +
        0.036 * push;
      const hips =
        0.855 +
        dip -
        0.083 * locomotion +
        0.109 * bounce +
        0.011 * breath * rest;
      body.position.set(shift, -1.19 + hips - 0.896, lunge);
      body.rotation.set(-0.14 * tuck, pelvis, -0.045 * bank + 0.066 * rotor);
      chest.rotation.set(
        0.252 * speed +
          0.065 * support * support +
          0.149 * coil +
          0.1 * brake +
          0.15 * launch -
          0.1 * push +
          0.19 * coast +
          0.044 * wind -
          0.055 * jumpLift +
          0.26 * crouch -
          0.068 * springBack +
          0.238 * shoulder -
          0.08 * prep +
          0.16 * boat +
          0.015 * breath,
        -pelvis +
          0.265 * step +
          0.28 * coil -
          0.21 * brake +
          0.125 * bank +
          0.19 * view +
          sign * (0.54 * prep - 0.87 * shoulder + 0.095 * recoil),
        -0.032 * breath * rest -
          0.05 * step -
          0.071 * support +
          0.12 * bank +
          sign * (0.15 * drive - 0.105 * prep),
      );
      chest.scale.set(1 + sway * 0.5, 1 + sway * 0.68, 1 + sway);
      head.rotation.set(
        0.028 * sin(t * 2.47 - 0.6) +
          tuck * 0.57 -
          speed * 0.195 -
          0.058 * support * support +
          0.155 * follow -
          0.094 * crouch -
          0.086 * launch +
          0.042 * push +
          0.16 * stretch +
          0.023 * crouch +
          0.12 * wind -
          0.07 * coast -
          0.086 * drive -
          0.1 * boat,
        0.53 * view +
          0.31 * bank -
          0.19 * step +
          sign * (0.61 * shoulder - 0.36 * prep) -
          0.36 * coil +
          0.32 * brake -
          0.23 * rotor,
        -0.045 +
          0.09 * view +
          0.055 * sin(t * 1.86) * rest +
          -0.1 * sign * hit +
          0.063 * support -
          0.105 * rotor,
      );
      smile.scale.y =
        0.96 +
        0.056 * breath +
        0.09 * speed +
        0.24 * float +
        0.11 * reach -
        0.235 * crouch -
        0.14 * hit +
        -0.2 * prep -
        0.14 * stretch;
      const blink = max(
        ...[0.83, 3.75, 4.04, 6.87, 10.64].map((u) =>
          windowed(t % 11.7, u, u + 0.064, u + 0.085, u + 0.174),
        ),
      );
      for (let e of eyes) {
        e.eye.scale.y = max(
          0.045,
          1 -
            0.955 * blink -
            0.24 * hit -
            0.26 * crouch -
            0.16 * coil -
            0.11 * stretch,
        );
        e.iris.position.x = 0.028 * glance + 0.022 * bank - 0.008 * e.s;
        e.iris.position.y =
          0.009 * sin(t * 1.47) +
          0.015 * stretch +
          0.013 * jumpLift -
          0.021 * wind;
      }
      r.brow.position.y =
        0.012 * jumpLift - 0.02 * drive + 0.008 * sin(t * 2.47);
      r.brow.rotation.z = 0.043 * view - 0.088 * sign * prep + 0.048 * rotor;
      let accel = previous === 0 ? 0 : (hips - previous) / max(0.008, dt);
      previous = hips;
      rebound = mix(rebound, max(-1, min(1, accel)), blend(11));
      horns.forEach(({ h, j, s }, i) => {
        h.rotation.z =
          -s *
            ((j ? 0.911 : 0.34) +
              0.035 * sin(t * 3 + i) +
              0.095 * rebound +
              0.15 * tuck) +
          0.085 * step +
          0.16 * previousDrive +
          0.21 * rotor;
        h.rotation.x =
          -0.115 * speed -
          0.19 * jumpLift +
          0.06 * sin(t * 3.1 + i * 0.53) +
          0.26 * follow -
          0.12 * hit;
      });
      bells.forEach(
        (b, i) =>
          (b.rotation.x =
            -0.12 -
            0.27 * abs(step) -
            0.15 * rebound +
            0.07 * sin(i + 5 * t) -
            0.34 * tuck -
            0.27 * follow -
            0.35 * reach),
      );
      tail.rotation.x = 0.62 * step + 0.16 * sin(t * 3) + 0.55 * drive;
      tail.rotation.z =
        -0.21 * rebound +
        0.16 * sin(3 * t) +
        0.56 * reach -
        0.42 * previousDrive;
      limbs.forEach(
        ({ arm, elbow, hip, knee, foot, hand, s, fingers, thumb }, i) => {
          let active = side === i;
          let ax =
            1.005 * (-sin(stride - 0.16) * speed * (1 - airMix)) * s +
            0.33 * speed -
            0.18 * crouch +
            0.28 * springBack -
            0.115 +
            0.067 * sin(t * 2.47 - 0.4) * rest +
            (i ? -0.36 : 0.08) * stretch;
          let az =
            s *
            (0.365 +
              0.052 * sin(t * 2.47 + 0.8) * rest +
              0.054 * speed +
              0.21 * crouch +
              0.12 * abs(bank) +
              0.43 * stretch);
          let ex =
            -0.32 - 0.86 * speed - 0.11 * sin(t * 2.47) * rest - 0.55 * stretch;
          const armLead = s * lead;
          ax = mix(
            ax,
            armLead *
              (0.84 * jumpLift + 0.38 * float - 0.18 * wind) *
              (1 - tuck) -
              0.69 * tuck +
              0.58 * launch -
              0.14 * brace,
            airMix,
          );
          az = mix(
            az,
            s *
              (0.83 +
                0.32 * armLead * (1 - tuck) +
                0.54 * float +
                0.54 * wind -
                0.52 * tuck -
                0.53 * brace),
            airMix,
          );
          ex = mix(
            ex - 0.17 * cos(stride - 0.35) * s * speed,
            -0.26 - 1.02 * tuck - 0.66 * jumpLift,
            airMix,
          );
          ax = mix(ax, 0.5 * s, coil);
          ex = mix(ex, -1.55, coil);
          ax = mix(ax, -0.29 * s - 0.17 * rotor, reach);
          az = mix(az, s * (1.54 + 0.19 * s + 0.13 * rotor), reach);
          ex = mix(ex, -0.105, reach);
          ax = mix(ax, -0.72 * s, brake);
          ex = mix(ex, -1.31, brake);
          ax = mix(ax, 0, hover);
          az = mix(az, s * 1.59, hover);
          ex = mix(ex, 0, hover);
          if (boat) {
            ax = -0.86;
            az = s * 0.33;
            ex = -0.56;
          }
          let strike = max(drive, prep);
          if (active) {
            ax = mix(ax, 0.63, prep);
            ex = mix(ex, -2.05, prep);
            az = mix(az, 0.83 * s, prep);
            ax = mix(ax, -1.69, drive);
            ax = mix(ax, -0.29, recoil);
            ex = mix(ex, -0.09, hit);
            ex = mix(ex, -1.7, recoil);
            az = mix(az, 0.043 * s, drive);
            arm.rotation.y = s * (0.8 * shoulder - 0.24 * prep - 0.14 * recoil);
            hand.scale.setScalar(1 + 0.41 * hit);
            elbow.scale.y = 1 + 0.33 * hit;
          } else {
            ax = mix(ax, 0.52, strike);
            ax = mix(ax, 0.97, hit);
            ex = mix(ex, -1.93, strike);
            az = mix(az, s * 0.43, strike);
            arm.rotation.y = 0;
            elbow.scale.y = 1;
            hand.scale.setScalar(1);
          }
          arm.rotation.order = "YXZ";
          arm.rotation.x = ax;
          arm.rotation.z = az;
          hands[i] = mix(
            hands[i],
            punch && (active || strike > 0.18)
              ? 1
              : jump && i === 0
                ? 0
                : fly
                  ? 0.91
                  : 0.32 + 0.41 * speed + 0.06 * breath,
            blend(punch ? 38 : 16),
          );
          grip(limbs[i], hands[i]);
          elbow.rotation.z =
            hand.rotation.z =
            hip.rotation.y =
            foot.rotation.y =
              0;
          hand.rotation.y = s * (0.96 - 0.67 * strike) * (1 - hover);
          hip.rotation.order = "XYZ";
          elbow.rotation.x = ex;
          hand.rotation.x =
            -0.06 -
            0.08 * drive +
            0.12 * s * speed * sin(stride - 0.62) * (1 - strike);
          hip.rotation.z =
            s * (0.079 + 0.112 * reach + 0.21 * tuck + 0.065 * crouch) -
            shift / 0.78;
          // La pelvis gira sobre los pies. La pierna compensa la traslación de la cadera.
          hip.rotation.y = -pelvis;
          foot.rotation.y = s * 0.06 * ground;

          const legPhase = stride + (i ? 0 : pi),
            lift = max(0, -cos(legPhase)),
            front = -sin(legPhase);
          // Contacto, impulso, recogida y extensión del pie.
          const sweep = front * (1.065 - 0.065 * front * front);
          const back = max(0, -front),
            forward = max(0, front);
          const z =
            s * 0.075 * (1 - speed) +
            locomotion * (0.398 * sweep - 0.09 * lift * lift) -
            lunge +
            0.17 * s * sin(pelvis);
          const toe =
            locomotion *
              (1.21 * lift * (0.53 - 0.47 * front) -
                0.2 * forward ** 3 +
                0.46 * back ** 3) +
            (active ? 0.42 * pivot : 0.16 * prep) * ground +
            0.28 * reach;
          // Elevar el tobillo cuando el peso pasa a los dedos evita atravesar el suelo.
          const sole =
            0.062 * cos(toe) +
            0.071 * sin(toe) +
            Math.hypot(0.051 * cos(toe), 0.228 * sin(toe));
          const y =
            hips -
            sole -
            locomotion * (0.265 * lift ** 1.55 + 0.024 * front ** 6);
          footIK(r.limbs[i], y, z, toe);
          const acrobat = max(
            airMix *
              (1 - 0.91 * brace) *
              (jump ? 1 : smooth(1 - settle / 0.086)),
            hover,
          );
          const leading = s === lead;
          const kneeUp =
            (leading ? -1.32 : 0.21) * (1 - wind) +
            (leading ? -0.65 : 0.16) * wind;
          hip.rotation.x = mix(
            hip.rotation.x,
            mix(kneeUp - 0.25 * float + 0.32 * launch, -1.95, tuck) +
              0.84 * hover,
            acrobat,
          );
          knee.rotation.x = mix(
            knee.rotation.x,
            mix(
              (leading ? 0.91 : 1.23) - 0.71 * wind - 0.35 * launch,
              1.78,
              tuck,
            ) -
              0.26 * hover,
            acrobat,
          );
          foot.rotation.x = mix(
            foot.rotation.x,
            leading ? 0.54 - 0.27 * wind : -0.24 + 0.32 * wind,
            acrobat,
          );
          if (boat) {
            hip.rotation.x = -0.82;
            knee.rotation.x = 1.32;
            foot.rotation.x = -0.5;
          }
        },
      );
      routine.after();
      // Corrección de la suela en el contacto con el piso. Solo ajusta la pose.
      if (
        !boat &&
        !fly &&
        !dance &&
        !flip &&
        (!jump || plant > 0 || airTime < 0.115)
      ) {
        let lowest = Infinity;
        for (const { foot } of limbs) {
          foot.updateWorldMatrix(true, false);
          const e = foot.matrixWorld.elements;
          const y =
            e[13] -
            root.position.y -
            0.062 * e[5] +
            0.071 * e[9] -
            Math.hypot(0.142 * e[1], 0.051 * e[5], 0.228 * e[9]);
          lowest = min(lowest, y);
        }
        const groundGap = jump
          ? velocity > 0
            ? max(0, airTime * velocity)
            : max(0, clearance)
          : 0;
        body.position.y += Math.min(0.14, max(0, -lowest - groundGap) / sy);
      }
      // Inercia amortiguada independiente por hilera de lana.
      for (const lock of r.locks) {
        const a =
          lock.anchor.rotation.x +
          (lock.j === 2 ? lock.anchor.parent.rotation.x : 0);
        const delta = a - lock.prev;
        lock.prev = a;
        const target =
          -0.07 * wind -
          0.036 * rebound +
          0.036 * speed * sin(stride + lock.j * 0.53);
        if (dt > 0) {
          lock.lag -= delta * (0.19 + 0.055 * lock.j);
          const n = Math.ceil(dt * 120),
            d = dt / n;
          for (let k = 0; k < n; k++) {
            lock.v += ((target - lock.lag) * 315 - lock.v * 23) * d;
            lock.lag += lock.v * d;
          }
          lock.lag = Math.max(-0.28, Math.min(0.28, lock.lag));
        }
        lock.parent.rotation.x = lock.lag;
        lock.parent.rotation.z = -0.11 * bank + 0.045 * reach;
      }
      if (punch && attack >= 0.395 && !lastHit) {
        const point = limbs[side].hand.localToWorld(new V(0, -0.24, 0));
        fx.impact(point, false);
        lastHit = true;
      }
      if (!punch || attack < 0.13) lastHit = false;
      fx.step(
        dt,
        attack > 0.255 && attack < 0.54 ? 1 : 0,
        side,
        reach > 0.26 ? reach : 0,
      );
    };
  }
  function portada(r, t) {
    const { body, chest, head, eyes, limbs, smile } = r;
    r.tail.rotation.z = -0.08;
    const pulse = sin(t * 2.44);
    body.position.set(0, -1.148 + 0.022 * pulse, 0);
    body.rotation.set(-0.07, 0.06, 0.12);
    chest.rotation.set(0.028, 0.08, -0.056);
    head.rotation.set(-0.048, 0.109, 0.078 + 0.022 * pulse);
    smile.scale.y = 1 + 0.025 * pulse;
    eyes.forEach((e) => {
      e.iris.position.x = 0.014;
      e.iris.position.y = 0.009;
    });
    for (const [i, l] of limbs.entries()) {
      let { arm, elbow, hand, hip, knee, foot } = l;
      arm.rotation.order = "ZXY";
      arm.rotation.set(
        i ? -0.06 : -0.25,
        0,
        i ? 1.616 : -1.267 + 0.025 * pulse,
      );
      elbow.rotation.set(i ? -0.42 : -0.18, 0, i ? 1.03 : -0.525);
      hand.rotation.set(i ? 0.13 : -0.12, i ? 0.1 : pi, i ? 0.34 : -0.06);
      hand.scale.setScalar(1.12);
      grip(l, i ? 1 : 0);
      if (!i) {
        l.thumb.rotation.x = 0.22;
        l.fingers.forEach((f) => (f.tip.rotation.x = 0.19));
      }
      hip.rotation.order = "YXZ";
      hip.rotation.set(i ? -1.9 : -0.18, i ? 0.66 : -0.22, i ? 0.42 : -0.51);
      knee.rotation.x = i ? 1.57 : 0.26;
      foot.rotation.x = i ? -0.28 : 0.27;
      foot.rotation.y = i ? 0.24 : -0.15;
    }
  }

  return { character, dances };
})();
function character(p) {
  return Huma.character(p);
}
