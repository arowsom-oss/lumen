/* A small first-person block world drawn on this page.

   The shapes and colors are original. Nothing here is loaded from a game
   server, and the world stays in this tab. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LumenBlocks = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const SIZE = 64;
  const HEIGHT = 40;
  const AIR = 0;
  const GRASS = 1;
  const DIRT = 2;
  const STONE = 3;
  const SAND = 4;
  const LOG = 5;
  const LEAVES = 6;
  const PLANKS = 7;
  const COBBLE = 8;
  const GLASS = 9;
  const WATER = 10;
  const RADIUS = 0.3;
  const BODY = 1.75;
  const HOTBAR = [GRASS, DIRT, STONE, COBBLE, PLANKS, LOG, LEAVES, SAND, GLASS];
  const BLOCKS = [
    null,
    { name: 'Grass', solid: true, opaque: true, color: '#5d9b3c', tiles: [0, 1, 2] },
    { name: 'Dirt', solid: true, opaque: true, color: '#866044', tiles: [2, 2, 2] },
    { name: 'Stone', solid: true, opaque: true, color: '#8d8d8d', tiles: [3, 3, 3] },
    { name: 'Sand', solid: true, opaque: true, color: '#d7cb96', tiles: [4, 4, 4] },
    { name: 'Log', solid: true, opaque: true, color: '#6b4a2b', tiles: [6, 5, 6] },
    { name: 'Leaves', solid: true, opaque: true, color: '#3e7a34', tiles: [7, 7, 7] },
    { name: 'Planks', solid: true, opaque: true, color: '#c4a15a', tiles: [8, 8, 8] },
    { name: 'Cobble', solid: true, opaque: true, color: '#6f6f6f', tiles: [9, 9, 9] },
    { name: 'Glass', solid: true, opaque: false, color: '#d5f1fb', tiles: [10, 10, 10] },
    { name: 'Water', solid: false, opaque: false, color: '#3d7edb', tiles: [11, 11, 11] }
  ];
  const FACES = [
    { d: [0, 1, 0], shade: 1, v: [[0, 1, 1, 0, 0], [1, 1, 1, 1, 0], [1, 1, 0, 1, 1], [0, 1, 0, 0, 1]] },
    { d: [0, -1, 0], shade: 0.5, v: [[0, 0, 0, 0, 0], [1, 0, 0, 1, 0], [1, 0, 1, 1, 1], [0, 0, 1, 0, 1]] },
    { d: [1, 0, 0], shade: 0.78, v: [[1, 0, 1, 0, 1], [1, 1, 1, 0, 0], [1, 1, 0, 1, 0], [1, 0, 0, 1, 1]] },
    { d: [-1, 0, 0], shade: 0.64, v: [[0, 0, 0, 0, 1], [0, 1, 0, 0, 0], [0, 1, 1, 1, 0], [0, 0, 1, 1, 1]] },
    { d: [0, 0, 1], shade: 0.86, v: [[0, 0, 1, 0, 1], [0, 1, 1, 0, 0], [1, 1, 1, 1, 0], [1, 0, 1, 1, 1]] },
    { d: [0, 0, -1], shade: 0.7, v: [[1, 0, 0, 0, 1], [1, 1, 0, 0, 0], [0, 1, 0, 1, 0], [0, 0, 0, 1, 1]] }
  ];

  function at(x, y, z) {
    return (y * SIZE + z) * SIZE + x;
  }

  function hash2(x, z, salt) {
    let n = Math.imul((x | 0) + salt, 374761393) ^ Math.imul((z | 0) - salt, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  function fade(t) {
    return t * t * (3 - 2 * t);
  }

  function valueNoise(x, z, salt) {
    const x0 = Math.floor(x);
    const z0 = Math.floor(z);
    const tx = fade(x - x0);
    const tz = fade(z - z0);
    const v00 = hash2(x0, z0, salt);
    const v10 = hash2(x0 + 1, z0, salt);
    const v01 = hash2(x0, z0 + 1, salt);
    const v11 = hash2(x0 + 1, z0 + 1, salt);
    return (v00 + (v10 - v00) * tx) * (1 - tz) + (v01 + (v11 - v01) * tx) * tz;
  }

  function fbm(x, z, seed) {
    return valueNoise(x * 0.08, z * 0.08, seed) * 0.65
      + valueNoise(x * 0.18, z * 0.18, seed + 19) * 0.35;
  }

  function createWorld(seed, savedEdits) {
    const world = new Uint8Array(SIZE * HEIGHT * SIZE);
    const edits = new Map();

    function rawGet(x, y, z) {
      if (y >= HEIGHT) return AIR;
      if (x < 0 || z < 0 || x >= SIZE || z >= SIZE || y < 0) return STONE;
      return world[at(x, y, z)];
    }

    function put(x, y, z, id) {
      if (x < 0 || z < 0 || x >= SIZE || z >= SIZE || y < 0 || y >= HEIGHT) return;
      world[at(x, y, z)] = id;
    }

    function plant(x, y, z) {
      const trunk = 4 + (hash2(x, z, seed + 3) > 0.62 ? 1 : 0);
      for (let i = 0; i < trunk; i++) put(x, y + i, z, LOG);
      const top = y + trunk - 1;
      for (let dy = -2; dy <= 2; dy++) {
        const radius = Math.abs(dy) === 2 ? 1 : 2;
        for (let dz = -radius; dz <= radius; dz++) {
          for (let dx = -radius; dx <= radius; dx++) {
            if (Math.abs(dx) === radius && Math.abs(dz) === radius && Math.abs(dy) !== 1) continue;
            if (dx === 0 && dz === 0 && dy <= 0) continue;
            const ly = top + dy;
            if (rawGet(x + dx, ly, z + dz) === AIR) put(x + dx, ly, z + dz, LEAVES);
          }
        }
      }
    }

    for (let z = 0; z < SIZE; z++) {
      for (let x = 0; x < SIZE; x++) {
        let h = 10 + Math.floor(fbm(x, z, seed) * 8);
        if (h < 2) h = 2;
        if (h > HEIGHT - 10) h = HEIGHT - 10;
        for (let y = 0; y <= h; y++) {
          let id = STONE;
          if (h < 12) id = y >= h - 2 ? SAND : STONE;
          else if (y === h) id = GRASS;
          else if (y > h - 4) id = DIRT;
          put(x, y, z, id);
        }
        if (h < 12) {
          for (let y = h + 1; y <= 12; y++) put(x, y, z, WATER);
        }
        const clear = (x - (SIZE >> 1)) ** 2 + (z - (SIZE >> 1)) ** 2;
        if (h >= 13 && clear > 36 && x > 3 && z > 3 && x < SIZE - 4 && z < SIZE - 4 && hash2(x, z, seed + 99) > 0.975) {
          plant(x, h + 1, z);
        }
      }
    }

    const generated = world.slice();

    function blocked(px, py, pz) {
      const x0 = Math.floor(px - RADIUS);
      const x1 = Math.floor(px + RADIUS - 1e-4);
      const y0 = Math.floor(py);
      const y1 = Math.floor(py + BODY - 1e-4);
      const z0 = Math.floor(pz - RADIUS);
      const z1 = Math.floor(pz + RADIUS - 1e-4);
      for (let y = y0; y <= y1; y++) {
        for (let z = z0; z <= z1; z++) {
          for (let x = x0; x <= x1; x++) {
            const id = rawGet(x, y, z);
            if (id !== AIR && id !== WATER) return true;
          }
        }
      }
      return false;
    }

    function set(x, y, z, id) {
      x |= 0;
      y |= 0;
      z |= 0;
      if (x < 0 || z < 0 || x >= SIZE || z >= SIZE || y <= 0 || y >= HEIGHT) return false;
      const i = at(x, y, z);
      if (world[i] === id) return false;
      world[i] = id;
      const key = x | (z << 6) | (y << 12);
      if (generated[i] === id) edits.delete(key);
      else edits.set(key, id);
      return true;
    }

    (savedEdits || []).forEach((edit) => {
      if (edit && edit.length === 4) set(edit[0], edit[1], edit[2], edit[3]);
    });

    function spawn() {
      const x = SIZE >> 1;
      const z = SIZE >> 1;
      let y = HEIGHT - 1;
      while (y > 1 && (rawGet(x, y, z) === AIR || rawGet(x, y, z) === WATER)) y--;
      let feet = y + 1;
      while (feet < HEIGHT - 3 && blocked(x + 0.5, feet, z + 0.5)) feet++;
      return { x: x + 0.5, y: feet, z: z + 0.5 };
    }

    function raycast(ox, oy, oz, dx, dy, dz, maxDist) {
      const len = Math.hypot(dx, dy, dz) || 1;
      dx /= len;
      dy /= len;
      dz /= len;
      let x = Math.floor(ox);
      let y = Math.floor(oy);
      let z = Math.floor(oz);
      const stepX = dx < 0 ? -1 : 1;
      const stepY = dy < 0 ? -1 : 1;
      const stepZ = dz < 0 ? -1 : 1;
      const tDeltaX = dx === 0 ? Infinity : Math.abs(1 / dx);
      const tDeltaY = dy === 0 ? Infinity : Math.abs(1 / dy);
      const tDeltaZ = dz === 0 ? Infinity : Math.abs(1 / dz);
      let tMaxX = dx === 0 ? Infinity : (dx > 0 ? (x + 1 - ox) : (ox - x)) * tDeltaX;
      let tMaxY = dy === 0 ? Infinity : (dy > 0 ? (y + 1 - oy) : (oy - y)) * tDeltaY;
      let tMaxZ = dz === 0 ? Infinity : (dz > 0 ? (z + 1 - oz) : (oz - z)) * tDeltaZ;
      let nx = 0;
      let ny = 0;
      let nz = 0;
      let traveled = 0;
      for (let i = 0; i < 48; i++) {
        const id = rawGet(x, y, z);
        if (id !== AIR && traveled > 0) return { x, y, z, nx, ny, nz, dist: traveled, id };
        if (tMaxX < tMaxY && tMaxX < tMaxZ) {
          if (tMaxX > maxDist) return null;
          x += stepX;
          traveled = tMaxX;
          tMaxX += tDeltaX;
          nx = -stepX;
          ny = 0;
          nz = 0;
        } else if (tMaxY < tMaxZ) {
          if (tMaxY > maxDist) return null;
          y += stepY;
          traveled = tMaxY;
          tMaxY += tDeltaY;
          nx = 0;
          ny = -stepY;
          nz = 0;
        } else {
          if (tMaxZ > maxDist) return null;
          z += stepZ;
          traveled = tMaxZ;
          tMaxZ += tDeltaZ;
          nx = 0;
          ny = 0;
          nz = -stepZ;
        }
      }
      return null;
    }

    let solids = 0;
    for (let i = 0; i < world.length; i++) if (world[i] !== AIR) solids++;

    return {
      seed,
      get: rawGet,
      set,
      blocked,
      raycast,
      spawn,
      solidCount: () => solids,
      inWater(px, py, pz) {
        return rawGet(px | 0, (py + 0.4) | 0, pz | 0) === WATER
          || rawGet(px | 0, (py + 1.2) | 0, pz | 0) === WATER;
      },
      exportEdits() {
        const out = [];
        edits.forEach((id, key) => {
          out.push([key & 63, (key >> 12) & 63, (key >> 6) & 63, id]);
        });
        return out;
      }
    };
  }

  const SAVE_KEY = 'lumen.blocks';
  let world = null;
  let running = false;
  let raf = 0;
  let gl = null;
  let canvas = null;
  let program = null;
  let lineProgram = null;
  let atlasTex = null;
  let uView = null;
  let uProj = null;
  let uTiles = null;
  let uFog = null;
  let lineMvp = null;
  let chunkMeshes = [];
  let lineBuf = null;
  let lineCount = 0;
  let highlightKey = '';
  let bootError = '';
  let frames = 0;
  let pixel = [0, 0, 0];
  let last = 0;
  let slot = 0;
  let flying = false;
  let onGround = false;
  let buttons = 0;
  let digCool = 0;
  let bob = 0;
  let saveTimer = 0;
  const pos = [0, 0, 0];
  const vel = [0, 0, 0];
  let yaw = 0.7;
  let pitch = -0.42;
  const down = Object.create(null);

  function privateMode() {
    return typeof LumenStore !== 'undefined' && LumenStore.isPrivate && LumenStore.isPrivate();
  }

  function loadSave() {
    if (privateMode() || typeof localStorage === 'undefined') return null;
    try {
      const data = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null');
      if (!data || !data.seed || !Array.isArray(data.edits)) return null;
      return data;
    } catch (err) {
      return null;
    }
  }

  function saveNow() {
    if (!world || privateMode() || typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ seed: world.seed, edits: world.exportEdits() }));
    } catch (err) {}
  }

  function scheduleSave() {
    if (typeof clearTimeout === 'undefined') return;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(saveNow, 250);
  }

  function eye() {
    const sway = onGround ? Math.sin(bob) * 0.035 : 0;
    return [pos[0], pos[1] + 1.62 + sway, pos[2]];
  }

  function look() {
    const cp = Math.cos(pitch);
    return [Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp];
  }

  function aim() {
    if (!world) return null;
    const from = eye();
    const dir = look();
    return world.raycast(from[0], from[1], from[2], dir[0], dir[1], dir[2], 6);
  }

  function covered(id, neighbor) {
    if (!neighbor) return false;
    const next = BLOCKS[neighbor];
    if (!next) return false;
    if (next.opaque) return true;
    if (id === neighbor) return true;
    return !BLOCKS[id].opaque && !next.opaque;
  }

  function paintSlots() {
    if (typeof document === 'undefined') return;
    const host = document.getElementById('blocks-hotbar');
    if (!host) return;
    host.querySelectorAll('button').forEach((button, index) => {
      button.classList.toggle('is-selected', index === slot);
    });
  }

  function buildHotbar() {
    const host = document.getElementById('blocks-hotbar');
    if (!host || host.childElementCount) return;
    HOTBAR.forEach((id, index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'blocks-slot' + (index === slot ? ' is-selected' : '');
      button.style.background = BLOCKS[id].color;
      button.textContent = String(index + 1) + ' ' + BLOCKS[id].name;
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        slot = index;
        paintSlots();
      });
      host.appendChild(button);
    });
  }

  function showError(message) {
    bootError = message || 'This browser can\'t draw the world.';
    const node = document.getElementById('blocks-error');
    if (!node) return;
    node.hidden = false;
    node.textContent = 'This browser can\'t draw the world.';
  }

  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(shader) || 'shader');
    }
    return shader;
  }

  function link(vs, fs, bind) {
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vs));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fs));
    bind(prog);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog) || 'link');
    }
    return prog;
  }

  function makeAtlas() {
    const tiles = 12;
    const size = 16;
    const image = document.createElement('canvas');
    image.width = size * tiles;
    image.height = size;
    const ctx = image.getContext('2d');
    const data = ctx.createImageData(image.width, image.height);
    function put(tile, x, y, r, g, b, a) {
      const i = ((y * image.width) + tile * size + x) * 4;
      data.data[i] = r;
      data.data[i + 1] = g;
      data.data[i + 2] = b;
      data.data[i + 3] = a;
    }
    function speck(tile, r, g, b, a, jitter) {
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const n = ((x * 13 + y * 7 + tile * 3) % 5) - 2;
          put(tile, x, y, r + n * jitter, g + n * jitter, b + n * jitter, a);
        }
      }
    }
    speck(0, 78, 150, 52, 255, 8);
    speck(2, 134, 96, 64, 255, 7);
    speck(3, 132, 132, 132, 255, 8);
    speck(4, 214, 198, 140, 255, 6);
    speck(7, 52, 122, 48, 255, 10);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const stripe = x % 4 === 0 ? -18 : 0;
        put(5, x, y, 112 + stripe, 74, 42, 255);
        const grain = y % 4 === 0 ? -16 : 6;
        put(8, x, y, 186 + grain, 148 + grain / 2, 78, 255);
        const rock = ((x * 3 + y * 5) % 7 === 0) ? -28 : 8;
        put(9, x, y, 120 + rock, 120 + rock, 120 + rock, 255);
        const edge = x < 2 || y < 2 || x > 13 || y > 13;
        put(10, x, y, 214, 236, 244, edge ? 190 : 48);
        put(11, x, y, 48, 112, 210, 150);
        if (y < 4) put(1, x, y, 78, 150, 52, 255);
        else put(1, x, y, data.data[((y * image.width) + 2 * size + x) * 4], data.data[((y * image.width) + 2 * size + x) * 4 + 1], data.data[((y * image.width) + 2 * size + x) * 4 + 2], 255);
      }
    }
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const ring = Math.abs(8 - Math.hypot(x - 7.5, y - 7.5));
        const band = ring < 2 || (ring > 4 && ring < 5.2) ? -20 : 10;
        put(6, x, y, 150 + band, 112 + band, 62, 255);
      }
    }
    ctx.putImageData(data, 0, 0);
    return image;
  }

  function bufferMesh(verts, inds) {
    if (!inds.length) return null;
    const vbuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(verts), gl.STATIC_DRAW);
    const ibuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(inds), gl.STATIC_DRAW);
    return { vbuf, ibuf, count: inds.length };
  }

  function dropMesh(mesh) {
    if (!mesh) return;
    if (mesh.opaque) {
      gl.deleteBuffer(mesh.opaque.vbuf);
      gl.deleteBuffer(mesh.opaque.ibuf);
    }
    if (mesh.trans) {
      gl.deleteBuffer(mesh.trans.vbuf);
      gl.deleteBuffer(mesh.trans.ibuf);
    }
  }

  function remeshChunk(cx, cz) {
    const index = cz * 4 + cx;
    dropMesh(chunkMeshes[index]);
    const opaqueV = [];
    const opaqueI = [];
    const transV = [];
    const transI = [];
    const x0 = cx * 16;
    const z0 = cz * 16;
    for (let z = z0; z < z0 + 16; z++) {
      for (let x = x0; x < x0 + 16; x++) {
        for (let y = 0; y < HEIGHT; y++) {
          const id = world.get(x, y, z);
          if (!id) continue;
          const def = BLOCKS[id];
          const verts = def.opaque ? opaqueV : transV;
          const inds = def.opaque ? opaqueI : transI;
          for (let f = 0; f < 6; f++) {
            const face = FACES[f];
            if (covered(id, world.get(x + face.d[0], y + face.d[1], z + face.d[2]))) continue;
            const tile = f === 0 ? def.tiles[0] : f === 1 ? def.tiles[2] : def.tiles[1];
            const base = verts.length / 7;
            for (let i = 0; i < 4; i++) {
              const vert = face.v[i];
              verts.push(x + vert[0], y + vert[1], z + vert[2], vert[3], vert[4], face.shade, tile);
            }
            inds.push(base, base + 1, base + 2, base, base + 2, base + 3);
          }
        }
      }
    }
    chunkMeshes[index] = { opaque: bufferMesh(opaqueV, opaqueI), trans: bufferMesh(transV, transI) };
  }

  function remeshAt(x, z) {
    const cx = x >> 4;
    const cz = z >> 4;
    remeshChunk(cx, cz);
    if ((x & 15) === 0 && cx > 0) remeshChunk(cx - 1, cz);
    if ((x & 15) === 15 && cx < 3) remeshChunk(cx + 1, cz);
    if ((z & 15) === 0 && cz > 0) remeshChunk(cx, cz - 1);
    if ((z & 15) === 15 && cz < 3) remeshChunk(cx, cz + 1);
  }

  function rebuildAll() {
    chunkMeshes = new Array(16);
    for (let cz = 0; cz < 4; cz++) {
      for (let cx = 0; cx < 4; cx++) remeshChunk(cx, cz);
    }
    highlightKey = '';
  }

  function spawnPlayer() {
    const spot = world.spawn();
    pos[0] = spot.x;
    pos[1] = spot.y;
    pos[2] = spot.z;
    vel[0] = 0;
    vel[1] = 0;
    vel[2] = 0;
    onGround = false;
  }

  function bootWorld(nextSeed, edits) {
    world = createWorld(nextSeed, edits);
    spawnPlayer();
    yaw = 0.7;
    pitch = -0.42;
    flying = false;
    if (gl) rebuildAll();
  }

  function multiply(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  function perspective(aspect) {
    const f = 1 / Math.tan(Math.PI / 5);
    const near = 0.08;
    const far = 180;
    const nf = 1 / (near - far);
    return new Float32Array([
      f / aspect, 0, 0, 0,
      0, f, 0, 0,
      0, 0, (far + near) * nf, -1,
      0, 0, 2 * far * near * nf, 0
    ]);
  }

  function lookAt(eyePos, center) {
    let zx = eyePos[0] - center[0];
    let zy = eyePos[1] - center[1];
    let zz = eyePos[2] - center[2];
    let len = Math.hypot(zx, zy, zz) || 1;
    zx /= len;
    zy /= len;
    zz /= len;
    let xx = zz;
    let xy = 0;
    let xz = -zx;
    len = Math.hypot(xx, xy, xz) || 1;
    xx /= len;
    xy /= len;
    xz /= len;
    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;
    return new Float32Array([
      xx, yx, zx, 0,
      xy, yy, zy, 0,
      xz, yz, zz, 0,
      -(xx * eyePos[0] + xy * eyePos[1] + xz * eyePos[2]),
      -(yx * eyePos[0] + yy * eyePos[1] + yz * eyePos[2]),
      -(zx * eyePos[0] + zy * eyePos[1] + zz * eyePos[2]),
      1
    ]);
  }

  function resize() {
    if (!gl || !canvas) return;
    const dpr = Math.min((typeof devicePixelRatio === 'number' ? devicePixelRatio : 1), 1.75);
    const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    gl.viewport(0, 0, canvas.width, canvas.height);
  }

  function bindMeshAttribs() {
    const stride = 28;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, stride, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 1, gl.FLOAT, false, stride, 20);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, stride, 24);
  }

  function drawPart(part) {
    if (!part) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, part.vbuf);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, part.ibuf);
    bindMeshAttribs();
    gl.drawElements(gl.TRIANGLES, part.count, gl.UNSIGNED_INT, 0);
  }

  function updateHighlight(hit) {
    const key = hit ? hit.x + ',' + hit.y + ',' + hit.z : '';
    if (key === highlightKey) return;
    highlightKey = key;
    if (!hit) {
      lineCount = 0;
      return;
    }
    const pad = 0.006;
    const x0 = hit.x - pad;
    const y0 = hit.y - pad;
    const z0 = hit.z - pad;
    const x1 = hit.x + 1 + pad;
    const y1 = hit.y + 1 + pad;
    const z1 = hit.z + 1 + pad;
    const corners = [
      [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1],
      [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]
    ];
    const edges = [0, 1, 1, 2, 2, 3, 3, 0, 4, 5, 5, 6, 6, 7, 7, 4, 0, 4, 1, 5, 2, 6, 3, 7];
    const data = new Float32Array(edges.length * 3);
    for (let i = 0; i < edges.length; i++) {
      data[i * 3] = corners[edges[i]][0];
      data[i * 3 + 1] = corners[edges[i]][1];
      data[i * 3 + 2] = corners[edges[i]][2];
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    lineCount = edges.length;
  }

  function draw() {
    resize();
    const from = eye();
    const dir = look();
    const view = lookAt(from, [from[0] + dir[0], from[1] + dir[1], from[2] + dir[2]]);
    const proj = perspective(canvas.width / canvas.height);
    gl.clearColor(0.47, 0.75, 0.88, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    gl.uniformMatrix4fv(uView, false, view);
    gl.uniformMatrix4fv(uProj, false, proj);
    gl.uniform1f(uTiles, 12);
    gl.uniform3f(uFog, 0.47, 0.75, 0.88);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    chunkMeshes.forEach((mesh) => { if (mesh) drawPart(mesh.opaque); });
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    chunkMeshes.forEach((mesh) => { if (mesh) drawPart(mesh.trans); });
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    const hit = aim();
    updateHighlight(hit);
    if (lineCount) {
      gl.useProgram(lineProgram);
      gl.uniformMatrix4fv(lineMvp, false, multiply(proj, view));
      gl.bindBuffer(gl.ARRAY_BUFFER, lineBuf);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.LINES, 0, lineCount);
    }
    const sample = new Uint8Array(4);
    gl.readPixels((canvas.width / 2) | 0, (canvas.height / 2) | 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, sample);
    pixel = [sample[0], sample[1], sample[2]];
  }

  function moveAxis(axis, delta) {
    if (!delta) return false;
    pos[axis] += delta;
    if (!world.blocked(pos[0], pos[1], pos[2])) return false;
    if (axis === 1 && delta < 0) {
      const sunk = pos[1];
      pos[1] = Math.floor(pos[1]) + 1;
      if (!world.blocked(pos[0], pos[1], pos[2])) return true;
      pos[1] = sunk;
    }
    if (axis !== 1 && onGround && !flying) {
      pos[1] += 1;
      if (!world.blocked(pos[0], pos[1], pos[2])) return false;
      pos[1] -= 1;
    }
    pos[axis] -= delta;
    return true;
  }

  function step(dt) {
    const forward = (down.KeyW ? 1 : 0) - (down.KeyS ? 1 : 0);
    const strafe = (down.KeyD ? 1 : 0) - (down.KeyA ? 1 : 0);
    const mag = Math.hypot(forward, strafe) || 1;
    const sneak = !!(down.ShiftLeft || down.ShiftRight);
    let speed = sneak ? 1.8 : 4.5;
    if (flying) speed *= 1.8;
    const wet = world.inWater(pos[0], pos[1], pos[2]);
    if (wet && !flying) speed *= 0.55;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = -Math.cos(yaw);
    const rz = Math.sin(yaw);
    vel[0] = (fx * forward + rx * strafe) / mag * speed;
    vel[2] = (fz * forward + rz * strafe) / mag * speed;
    if (flying) {
      vel[1] = down.Space ? 6.5 : sneak ? -6.5 : 0;
    } else if (wet) {
      vel[1] = Math.max(vel[1] - 8 * dt, -3);
      if (down.Space) vel[1] = 3.4;
    } else {
      vel[1] -= 28 * dt;
      if (vel[1] < -40) vel[1] = -40;
      if (onGround && down.Space) vel[1] = 8.3;
    }
    if (moveAxis(0, vel[0] * dt)) vel[0] = 0;
    const hitY = moveAxis(1, vel[1] * dt);
    if (hitY) {
      onGround = vel[1] < 0;
      vel[1] = 0;
    } else onGround = false;
    if (moveAxis(2, vel[2] * dt)) vel[2] = 0;
    if (forward || strafe) bob += dt * speed * 1.5;
    if (pos[1] < -4) spawnPlayer();
  }

  function changeBlock(hit, id, place) {
    if (!hit) return null;
    const x = place ? hit.x + hit.nx : hit.x;
    const y = place ? hit.y + hit.ny : hit.y;
    const z = place ? hit.z + hit.nz : hit.z;
    if (place) {
      const overlaps = pos[0] + RADIUS > x && pos[0] - RADIUS < x + 1
        && pos[1] + BODY > y && pos[1] < y + 1
        && pos[2] + RADIUS > z && pos[2] - RADIUS < z + 1;
      if (overlaps) return null;
    }
    if (!world.set(x, y, z, id)) return null;
    remeshAt(x, z);
    scheduleSave();
    highlightKey = '';
    return { x, y, z };
  }

  function dig() {
    return changeBlock(aim(), AIR, false);
  }

  function place() {
    return changeBlock(aim(), HOTBAR[slot], true);
  }

  function useTools(dt) {
    digCool -= dt;
    if (typeof document === 'undefined' || document.pointerLockElement !== canvas) return;
    if (digCool > 0) return;
    if (buttons & 1) {
      dig();
      digCool = 0.22;
    } else if (buttons & 4) {
      place();
      digCool = 0.22;
    }
  }

  function frame(now) {
    if (!running) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
    last = now;
    step(dt);
    useTools(dt);
    draw();
    frames++;
    raf = requestAnimationFrame(frame);
  }

  function setModeLabel() {
    const node = document.getElementById('blocks-mode');
    if (node) node.textContent = flying ? 'Flying' : '';
  }

  function ensure() {
    canvas = document.getElementById('blocks-canvas');
    if (!gl) {
      gl = canvas.getContext('webgl', {
        alpha: false,
        antialias: false,
        depth: true,
        preserveDrawingBuffer: true,
        failIfMajorPerformanceCaveat: false
      });
      if (!gl) throw new Error('no webgl');
      if (!gl.getExtension('OES_element_index_uint')) throw new Error('no uint index');
      program = link(
        'attribute vec3 aPos;attribute vec2 aUv;attribute float aShade;attribute float aTile;uniform mat4 uView;uniform mat4 uProj;varying vec2 vUv;varying float vShade;varying float vTile;varying float vDist;void main(){vec4 eye=uView*vec4(aPos,1.0);vDist=length(eye.xyz);gl_Position=uProj*eye;vUv=aUv;vShade=aShade;vTile=aTile;}',
        'precision mediump float;varying vec2 vUv;varying float vShade;varying float vTile;varying float vDist;uniform sampler2D uAtlas;uniform float uTiles;uniform vec3 uFog;void main(){vec2 uv=vec2((vTile+clamp(vUv.x,0.03,0.97))/uTiles,clamp(vUv.y,0.03,0.97));vec4 tex=texture2D(uAtlas,uv);if(tex.a<0.08) discard;float fog=clamp((vDist-22.0)/48.0,0.0,1.0);gl_FragColor=vec4(mix(tex.rgb*vShade,uFog,fog),tex.a);}',
        (prog) => {
          gl.bindAttribLocation(prog, 0, 'aPos');
          gl.bindAttribLocation(prog, 1, 'aUv');
          gl.bindAttribLocation(prog, 2, 'aShade');
          gl.bindAttribLocation(prog, 3, 'aTile');
        }
      );
      lineProgram = link(
        'attribute vec3 aPos;uniform mat4 uMvp;void main(){gl_Position=uMvp*vec4(aPos,1.0);}',
        'precision mediump float;void main(){gl_FragColor=vec4(0.05,0.05,0.05,1.0);}',
        (prog) => gl.bindAttribLocation(prog, 0, 'aPos')
      );
      uView = gl.getUniformLocation(program, 'uView');
      uProj = gl.getUniformLocation(program, 'uProj');
      uTiles = gl.getUniformLocation(program, 'uTiles');
      uFog = gl.getUniformLocation(program, 'uFog');
      lineMvp = gl.getUniformLocation(lineProgram, 'uMvp');
      atlasTex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, atlasTex);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, makeAtlas());
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      lineBuf = gl.createBuffer();
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.CULL_FACE);
    }
    if (!world) {
      const saved = loadSave();
      if (saved) bootWorld(saved.seed, saved.edits);
      else bootWorld(1 + Math.floor(Math.random() * 99998), []);
    } else if (!chunkMeshes.length) rebuildAll();
    const error = document.getElementById('blocks-error');
    if (error) error.hidden = true;
    bootError = '';
  }

  function setPressed(open) {
    const button = document.getElementById('blocks-btn');
    if (button) button.setAttribute('aria-pressed', open ? 'true' : 'false');
  }

  function open() {
    const layer = document.getElementById('blocks-layer');
    if (!layer) return;
    layer.hidden = false;
    setPressed(true);
    buildHotbar();
    try {
      ensure();
    } catch (err) {
      showError(err && err.message);
      return;
    }
    if (!running) {
      running = true;
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  function close() {
    running = false;
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
    buttons = 0;
    Object.keys(down).forEach((key) => { down[key] = false; });
    if (typeof document !== 'undefined' && document.pointerLockElement) document.exitPointerLock();
    const layer = document.getElementById('blocks-layer');
    if (layer) layer.hidden = true;
    setPressed(false);
    saveNow();
  }

  function newWorld() {
    if (!gl && typeof document !== 'undefined') {
      try { ensure(); } catch (err) { showError(err && err.message); return; }
    }
    const seed = world ? (world.seed * 17 + 29) % 99991 + 1 : 1 + Math.floor(Math.random() * 99998);
    bootWorld(seed, []);
    saveNow();
  }

  function isOpen() {
    if (typeof document === 'undefined') return running;
    const layer = document.getElementById('blocks-layer');
    return !!(layer && !layer.hidden);
  }

  function stats() {
    return {
      gl: !!gl,
      frames,
      solid: world ? world.solidCount() : 0,
      seed: world ? world.seed : 0,
      pixel,
      error: bootError,
      y: pos[1]
    };
  }

  function moveCode(code) {
    return code === 'KeyW' || code === 'KeyA' || code === 'KeyS' || code === 'KeyD' || code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight';
  }

  if (typeof document !== 'undefined') {
    const play = document.getElementById('blocks-btn');
    if (play) play.addEventListener('click', open);
    const closeBtn = document.getElementById('blocks-close');
    if (closeBtn) closeBtn.addEventListener('click', close);
    const fresh = document.getElementById('blocks-new');
    if (fresh) fresh.addEventListener('click', newWorld);
    canvas = document.getElementById('blocks-canvas');
    if (canvas) {
      canvas.addEventListener('mousedown', (event) => {
        if (!running) return;
        if (document.pointerLockElement !== canvas) {
          canvas.requestPointerLock();
          return;
        }
        event.preventDefault();
        buttons |= 1 << event.button;
        digCool = 0;
        if (event.button === 0) dig();
        else if (event.button === 2) place();
      });
      canvas.addEventListener('contextmenu', (event) => event.preventDefault());
    }
    window.addEventListener('mouseup', (event) => {
      buttons &= ~(1 << event.button);
    });
    window.addEventListener('mousemove', (event) => {
      if (!running || document.pointerLockElement !== canvas) return;
      yaw += event.movementX * 0.0022;
      pitch -= event.movementY * 0.0022;
      if (pitch > 1.45) pitch = 1.45;
      if (pitch < -1.45) pitch = -1.45;
    });
    window.addEventListener('keydown', (event) => {
      if (!running) return;
      if (event.code === 'KeyF' && !event.repeat && document.pointerLockElement === canvas) {
        flying = !flying;
        setModeLabel();
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (document.pointerLockElement === canvas && /^Digit[1-9]$/.test(event.code)) {
        slot = Number(event.code.slice(5)) - 1;
        paintSlots();
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (moveCode(event.code)) {
        down[event.code] = true;
        if (document.pointerLockElement === canvas) {
          event.preventDefault();
          event.stopPropagation();
        }
      }
    }, true);
    window.addEventListener('keyup', (event) => {
      if (moveCode(event.code)) down[event.code] = false;
    }, true);
    window.addEventListener('blur', () => {
      Object.keys(down).forEach((key) => { down[key] = false; });
      buttons = 0;
    });
    window.addEventListener('wheel', (event) => {
      if (!running || document.pointerLockElement !== canvas) return;
      event.preventDefault();
      slot = (slot + (event.deltaY > 0 ? 1 : -1) + HOTBAR.length) % HOTBAR.length;
      paintSlots();
    }, { passive: false });
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', () => {
      if (!running) return;
      if (document.hidden) cancelAnimationFrame(raf);
      else {
        last = 0;
        raf = requestAnimationFrame(frame);
      }
    });
    document.addEventListener('pointerlockchange', () => {
      const help = document.getElementById('blocks-help');
      if (!help) return;
      help.textContent = document.pointerLockElement === canvas
        ? 'WASD moves. Space jumps. Shift is slow. F flies. Left click breaks, right click places. 1–9 picks a block.'
        : 'Click the world to look around. Esc releases the mouse, then Esc closes.';
    });
  }

  return {
    open,
    close,
    isOpen,
    newWorld,
    stats,
    createWorld,
    aim,
    dig,
    place,
    HOTBAR,
    AIR,
    GRASS
  };
});
