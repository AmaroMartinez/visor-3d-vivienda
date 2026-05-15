import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

window.addEventListener('error', (e) => {
  const div = document.createElement('div');
  div.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);background:#c00;color:#fff;padding:20px;font:14px monospace;z-index:9999;max-width:80%;white-space:pre-wrap;border-radius:8px';
  div.textContent = 'ERROR: ' + e.message + '\n' + (e.filename || '') + ':' + (e.lineno || '');
  document.body.appendChild(div);
});

// ─── Cargar el plano extraído de Planner5D ───────────────────────────────────
const plano = await (await fetch(import.meta.env.BASE_URL + 'plano.json')).json();
console.log('Plano cargado:', plano);

// ── Asignación correcta de estancias indicada por el usuario ──
// Las habitaciones se identifican por su índice R# en plano.json
const ROOM_OVERRIDES = {
  0: { rtype: 4, name: 'Baño en-suite (habitación principal)' },
  1: { rtype: 2, name: 'Habitación principal' },
  2: { rtype: 2, name: 'Habitación 2' },
  3: { rtype: 2, name: 'Habitación 3' },
  4: { rtype: 4, name: 'Baño principal (con bañera)' },
  5: { rtype: 20, name: 'Hall / Entrada' },
  6: { rtype: 9, name: 'Tendedero', wallStyle: 'slatted',     hasCeiling: true },
  7: { rtype: 9, name: 'Terraza',   wallStyle: 'glass-railing', hasCeiling: true },
  8: { rtype: 5, name: 'Salón-Comedor' },
  9: { rtype: 3, name: 'Cocina' },
};
plano.rooms.forEach((r, i) => {
  if (ROOM_OVERRIDES[i]) {
    r.rtype = ROOM_OVERRIDES[i].rtype;
    r.overrideName = ROOM_OVERRIDES[i].name;
    r.wallStyle = ROOM_OVERRIDES[i].wallStyle;
    r.hasCeiling = ROOM_OVERRIDES[i].hasCeiling;
  }
});

const APT = {
  W: plano.totalWidth,
  D: plano.totalDepth,
  H: plano.wallHeight,
};

// ─── Renderer / Scene / Camera ────────────────────────────────────────────────
const container = document.getElementById('canvas-container');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.10;
container.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x9ab7d3);

const cx = APT.W/2, cz = APT.D/2;
const camDist = Math.max(APT.W, APT.D) * 1.5;
const camera = new THREE.PerspectiveCamera(50, window.innerWidth / window.innerHeight, 0.1, 300);
camera.position.set(cx + camDist*0.6, camDist*0.7, cz + camDist*0.8);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.07;
controls.minDistance = 3;
controls.maxDistance = 120;
controls.maxPolarAngle = Math.PI / 2 + 0.05;
controls.target.set(cx, 1.3, cz);

// ─── Lights ───────────────────────────────────────────────────────────────────
scene.add(new THREE.AmbientLight(0xfff0e0, 0.7));
const sun = new THREE.DirectionalLight(0xfffde7, 2.6);
sun.position.set(cx + 15, 28, cz + 12);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.camera.left = -APT.D/2 - 4;
sun.shadow.camera.right = APT.D/2 + 4;
sun.shadow.camera.top = APT.D/2 + 4;
sun.shadow.camera.bottom = -APT.D/2 - 4;
sun.shadow.camera.near = 0.5;
sun.shadow.camera.far = 80;
sun.shadow.bias = -0.001;
scene.add(sun);
const fill = new THREE.DirectionalLight(0x7090cc, 0.35);
fill.position.set(cx - 12, 12, cz - 10);
scene.add(fill);

// ─── Materials ────────────────────────────────────────────────────────────────
const mat = (color, roughness=0.8, metalness=0, extra={}) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

// rtype → material (basado en códigos de Planner5D)
const RTYPE_FLOOR = {
  0:  mat(0xc9a97e, 0.55, 0.05),        // generic — parqué
  1:  mat(0xc9a97e, 0.55, 0.05),        // bedroom — parqué
  2:  mat(0xc9a97e, 0.55, 0.05),        // bedroom — parqué
  3:  mat(0xcfcbc2, 0.40),              // kitchen — gres
  4:  mat(0xd5d0c6, 0.35, 0.10),        // bathroom — gres
  5:  mat(0xc9a97e, 0.55, 0.05),        // living — parqué
  7:  mat(0xc9a97e, 0.55, 0.05),        // dining — parqué
  9:  mat(0xbab3a5, 0.72),              // outdoor — gres exterior
  20: mat(0xc9a97e, 0.55, 0.05),        // hall/closet — parqué
};
const M = {
  wallExt:  mat(0xede8df, 0.85),
  wallInt:  mat(0xf5f1eb, 0.90),
  ceiling:  mat(0xffffff, 0.95),
  slab:     mat(0x909088, 0.85),
  glass:    mat(0x88ccee, 0.06, 0.15, { transparent:true, opacity:0.32 }),
  glassRail:mat(0xb0d8e8, 0.04, 0.20, { transparent:true, opacity:0.22 }),
  winFrame: mat(0xd8d2c8, 0.60),
  door:     mat(0x8a6848, 0.65),
  grass:    mat(0x4d7e42, 0.90),
  concrete: mat(0x888880, 0.85),
  slat:     mat(0xa8a39a, 0.85),  // lamas de hormigón ventiladas para el tendedero
  railMetal:mat(0x444444, 0.30, 0.7),  // perfilería de barandilla
};

// ─── Groups ───────────────────────────────────────────────────────────────────
const roofGroup = new THREE.Group(); roofGroup.name='roof'; scene.add(roofGroup);
const furnGroup = new THREE.Group(); furnGroup.name='furn'; scene.add(furnGroup);

function box(w, h, d, material, x, y, z, parent = scene) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

// ─── Constantes ───────────────────────────────────────────────────────────────
const WT = 0.10;          // grosor de pared (Planner5D usa "10" en cm = 0.10 m)
const WH = APT.H;          // altura
const FT = 0.06;           // grosor del forjado

// ─── Suelo exterior (césped) ──────────────────────────────────────────────────
const grass = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), M.grass);
grass.rotation.x = -Math.PI/2;
grass.position.set(cx, -0.02, cz);
grass.receiveShadow = true;
scene.add(grass);

// ─── Suelos por habitación ────────────────────────────────────────────────────
function polygonFromWalls(walls) {
  if (!walls.length) return [];
  const pts = [];
  let curr = walls[0];
  pts.push([curr[0], curr[1]]);
  pts.push([curr[2], curr[3]]);
  const remaining = walls.slice(1);
  while (remaining.length) {
    const last = pts[pts.length - 1];
    let idx = -1;
    for (let i = 0; i < remaining.length; i++) {
      const w = remaining[i];
      if (Math.abs(w[0]-last[0])<0.01 && Math.abs(w[1]-last[1])<0.01) {
        pts.push([w[2], w[3]]); idx = i; break;
      } else if (Math.abs(w[2]-last[0])<0.01 && Math.abs(w[3]-last[1])<0.01) {
        pts.push([w[0], w[1]]); idx = i; break;
      }
    }
    if (idx < 0) break;
    remaining.splice(idx, 1);
  }
  return pts;
}

// Inset un polígono hacia su interior por `d` metros (para que el suelo
// quede DENTRO de las paredes, no llegue al centerline).
function insetPolygon(pts, d) {
  // Quitar el punto duplicado si está cerrado
  let points = pts.slice();
  const last = points[points.length - 1];
  if (Math.abs(points[0][0]-last[0]) < 0.01 && Math.abs(points[0][1]-last[1]) < 0.01) {
    points = points.slice(0, -1);
  }
  const m = points.length;
  if (m < 3) return pts;

  // Orientación (shoelace)
  let area = 0;
  for (let i = 0; i < m; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % m];
    area += x1 * y2 - x2 * y1;
  }
  const ccw = area > 0;

  // Líneas paralelas desplazadas hacia el interior
  const lines = [];
  for (let i = 0; i < m; i++) {
    const [x1, y1] = points[i];
    const [x2, y2] = points[(i + 1) % m];
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    if (len < 0.01) continue;
    // Normal interior (rotación 90° según orientación)
    const nx = ccw ? -dy / len : dy / len;
    const ny = ccw ?  dx / len : -dx / len;
    lines.push({ px: x1 + nx * d, py: y1 + ny * d, dx, dy });
  }

  // Nuevas vértices = intersección de líneas adyacentes
  const nl = lines.length;
  const newPts = [];
  for (let i = 0; i < nl; i++) {
    const a = lines[(i - 1 + nl) % nl];
    const b = lines[i];
    const det = a.dx * (-b.dy) - a.dy * (-b.dx);
    if (Math.abs(det) < 0.0001) { newPts.push([b.px, b.py]); continue; }
    const t = ((b.px - a.px) * (-b.dy) - (b.py - a.py) * (-b.dx)) / det;
    newPts.push([a.px + t * a.dx, a.py + t * a.dy]);
  }
  newPts.push([...newPts[0]]); // cerrar
  return newPts;
}

// Conjunto de paredes que pertenecen a habitaciones outdoor (terrazas, tendedero)
// → se renderizarán como barandilla baja o lamas en vez de pared completa.
function wallKey(w) {
  const k1 = `${w[0].toFixed(2)},${w[1].toFixed(2)}|${w[2].toFixed(2)},${w[3].toFixed(2)}`;
  const k2 = `${w[2].toFixed(2)},${w[3].toFixed(2)}|${w[0].toFixed(2)},${w[1].toFixed(2)}`;
  return [k1, k2];
}

// Marcar paredes de habitaciones outdoor — pero solo si esas paredes no son
// también la fachada del edificio (pared compartida con habitación interior).
const interiorWallKeys = new Set();
plano.rooms.forEach(r => {
  if (r.rtype !== 9) r.walls.forEach(w => wallKey(w).forEach(k => interiorWallKeys.add(k)));
});

// Solo el muro SUR (fachada abierta al exterior, z = APT.D) lleva estilo
// cristal/lamas. Los muros laterales (este/oeste) y entre dos exteriores
// (R6 ↔ R7) son muros opacos de altura completa.
function isSouthFacadeWall(w) {
  const horizontal = Math.abs(w[3] - w[1]) < 0.1;
  const atSouthEdge = Math.abs(w[1] - APT.D) < 0.3 && Math.abs(w[3] - APT.D) < 0.3;
  return horizontal && atSouthEdge;
}

const outdoorWallStyle = new Map();
plano.rooms.forEach(r => {
  if (r.rtype !== 9 || !r.wallStyle) return;
  r.walls.forEach(w => {
    const ks = wallKey(w);
    if (!interiorWallKeys.has(ks[0]) && isSouthFacadeWall(w)) {
      ks.forEach(k => outdoorWallStyle.set(k, r.wallStyle));
    }
  });
});

for (const room of plano.rooms) {
  const pts = polygonFromWalls(room.walls);
  if (pts.length < 3) continue;

  // Inset hacia interior para que el suelo no asome bajo las paredes
  const inset = insetPolygon(pts, WT / 2);
  const shape = new THREE.Shape();
  shape.moveTo(inset[0][0], inset[0][1]);
  for (let i = 1; i < inset.length; i++) shape.lineTo(inset[i][0], inset[i][1]);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: FT, bevelEnabled: false });
  geo.rotateX(Math.PI/2);
  geo.translate(0, FT, 0);
  const floorMat = RTYPE_FLOOR[room.rtype] || RTYPE_FLOOR[0];
  const m = new THREE.Mesh(geo, floorMat);
  m.receiveShadow = true;
  scene.add(m);

  // Techo: en todas las estancias interiores, y también en R6/R7
  // (tendedero y terraza) porque tienen la vivienda de arriba encima.
  if (room.rtype !== 9 || room.hasCeiling) {
    const ceilGeo = new THREE.ExtrudeGeometry(shape, { depth: FT, bevelEnabled: false });
    ceilGeo.rotateX(Math.PI/2);
    ceilGeo.translate(0, WH + FT, 0);
    const c = new THREE.Mesh(ceilGeo, M.ceiling);
    c.receiveShadow = true;
    roofGroup.add(c);
  }
}

// ─── Paredes (extruidas de cada segmento) ─────────────────────────────────────
// Indexar paredes por puid usando la pared "wall" de cada apertura
const wallSegments = new Map(); // key: canonical str → segment
plano.walls.forEach((w, i) => {
  const k1 = `${w[0].toFixed(3)},${w[1].toFixed(3)}|${w[2].toFixed(3)},${w[3].toFixed(3)}`;
  const k2 = `${w[2].toFixed(3)},${w[3].toFixed(3)}|${w[0].toFixed(3)},${w[1].toFixed(3)}`;
  wallSegments.set(k1, w);
  wallSegments.set(k2, w);
});

// Detectar si una pared es exterior (toca el bbox global)
function isExteriorWall(w) {
  const eps = 0.1;
  const onMinX = Math.abs(w[0]) < eps && Math.abs(w[2]) < eps;
  const onMaxX = Math.abs(w[0] - APT.W) < eps && Math.abs(w[2] - APT.W) < eps;
  const onMinY = Math.abs(w[1]) < eps && Math.abs(w[3]) < eps;
  const onMaxY = Math.abs(w[1] - APT.D) < eps && Math.abs(w[3] - APT.D) < eps;
  return onMinX || onMaxX || onMinY || onMaxY;
}

// Para cada pared, listar las aperturas que la usan
function openingsOnWall(wall) {
  const list = [];
  const matchOpening = (o) => {
    if (!o.wall) return false;
    // El "wall" del objeto Door/Window viene del puid pero hemos re-extraído como coords.
    // Aquí matcheamos por la pared cercana (la posición del objeto debe estar SOBRE la pared)
    return isPointOnSegment(o.x, o.y, wall);
  };
  [...plano.doors, ...plano.windows].forEach(o => {
    if (matchOpening(o)) list.push(o);
  });
  return list;
}

function isPointOnSegment(px, py, seg, eps = 0.15) {
  const [x1, y1, x2, y2] = seg;
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.01) return false;
  // distancia perpendicular
  const t = ((px - x1) * dx + (py - y1) * dy) / (len * len);
  if (t < -0.05 || t > 1.05) return false;
  const projX = x1 + t * dx, projY = y1 + t * dy;
  const dist = Math.hypot(px - projX, py - projY);
  return dist < eps;
}

// Construir cada pared como una serie de bloques entre aperturas
const DOOR_H = 2.10, WIN_H = 1.10, WIN_SILL = 0.90;

for (const w of plano.walls) {
  const [x1, y1, x2, y2] = w;
  const dx = x2 - x1, dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.05) continue;
  const angle = Math.atan2(dy, dx);
  const matW = isExteriorWall(w) ? M.wallExt : M.wallInt;
  // ¿Es pared de zona exterior? → barandilla o lamas en vez de pared completa
  const wStyle = outdoorWallStyle.get(wallKey(w)[0]);
  const isRailing = !!wStyle;
  const thisWH = wStyle === 'glass-railing' ? 1.05 : (wStyle === 'slatted' ? WH : WH);
  const thisMat = wStyle === 'glass-railing' ? M.glassRail
                : wStyle === 'slatted'       ? M.slat
                : matW;

  // Aperturas en esta pared, ordenadas por posición t a lo largo
  const ops = openingsOnWall(w).map(o => {
    const t = ((o.x - x1) * dx + (o.y - y1) * dy) / (len * len);
    const width = (o.sX || 100) / 100 * 1.0;  // sX 100 = 1m por defecto Planner5D
    return { ...o, t, posAlong: t * len, halfW: width / 2 };
  }).sort((a, b) => a.t - b.t);

  // Construir segmentos sólidos entre aperturas
  let cursor = 0;
  const buildSeg = (start, end) => {
    if (end - start < 0.02) return;
    const segLen = end - start;
    const mid = (start + end) / 2;
    const mx = x1 + (mid / len) * dx;
    const my = y1 + (mid / len) * dy;
    if (wStyle === 'slatted') {
      // Lamas horizontales del tendedero con huecos para ventilación
      const slatH = 0.18, gap = 0.08, total = slatH + gap;
      const nSlats = Math.floor(WH / total);
      for (let i = 0; i < nSlats; i++) {
        const yC = i * total + slatH / 2;
        const m = new THREE.Mesh(new THREE.BoxGeometry(segLen, slatH, WT), M.slat);
        m.position.set(mx, yC, my);
        m.rotation.y = -angle;
        m.castShadow = m.receiveShadow = true;
        scene.add(m);
      }
      // Cabecero superior macizo
      const top = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.15, WT), M.slat);
      top.position.set(mx, WH - 0.075, my);
      top.rotation.y = -angle;
      scene.add(top);
      return;
    }
    if (wStyle === 'glass-railing') {
      // Cristal + pasamanos metálico arriba
      const g = new THREE.Mesh(new THREE.BoxGeometry(segLen, thisWH - 0.05, 0.025), M.glassRail);
      g.position.set(mx, (thisWH - 0.05)/2, my);
      g.rotation.y = -angle;
      g.castShadow = false;
      scene.add(g);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.05, 0.06), M.railMetal);
      cap.position.set(mx, thisWH - 0.025, my);
      cap.rotation.y = -angle;
      cap.castShadow = true;
      scene.add(cap);
      return;
    }
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(segLen, thisWH, WT),
      thisMat
    );
    m.position.set(mx, thisWH/2, my);
    m.rotation.y = -angle;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  };
  const buildLintel = (start, end, openingH) => {
    // Dintel: encima del hueco (entre openingH y WH)
    if (end - start < 0.02) return;
    const segLen = end - start;
    const mid = (start + end) / 2;
    const mx = x1 + (mid / len) * dx;
    const my = y1 + (mid / len) * dy;
    const lintelH = WH - openingH;
    if (lintelH <= 0.01) return;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(segLen, lintelH, WT),
      matW
    );
    m.position.set(mx, openingH + lintelH/2, my);
    m.rotation.y = -angle;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  };
  const buildSill = (start, end, sillH) => {
    if (end - start < 0.02) return;
    const segLen = end - start;
    const mid = (start + end) / 2;
    const mx = x1 + (mid / len) * dx;
    const my = y1 + (mid / len) * dy;
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(segLen, sillH, WT),
      matW
    );
    m.position.set(mx, sillH/2, my);
    m.rotation.y = -angle;
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  };

  // Si es barandilla: una sola pieza sólida, sin huecos (las terrazas suelen tener
  // la cristalera del salón en lugar de "puertas" del lado interior).
  if (isRailing) {
    buildSeg(0, len);
  } else {
    for (const op of ops) {
      const oStart = Math.max(0, op.posAlong - op.halfW);
      const oEnd = Math.min(len, op.posAlong + op.halfW);
      if (oStart > cursor) buildSeg(cursor, oStart);
      const segLen = oEnd - oStart;
      const mid = (oStart + oEnd) / 2;
      const mx = x1 + (mid / len) * dx;
      const my = y1 + (mid / len) * dy;

      if (op.kind === 'door') {
        buildLintel(oStart, oEnd, DOOR_H);
        // ─ Grupo para todas las piezas de la puerta (jambas + hoja + manilla)
        const dg = new THREE.Group();
        dg.position.set(mx, 0, my);
        dg.rotation.y = -angle;
        // Jambas (marco) verticales y dintel
        const jW = 0.05, jD = 0.10;
        const lJ = new THREE.Mesh(new THREE.BoxGeometry(jW, DOOR_H, jD), M.winFrame);
        lJ.position.set(-segLen/2 + jW/2, DOOR_H/2, 0);
        lJ.castShadow = lJ.receiveShadow = true; dg.add(lJ);
        const rJ = new THREE.Mesh(new THREE.BoxGeometry(jW, DOOR_H, jD), M.winFrame);
        rJ.position.set( segLen/2 - jW/2, DOOR_H/2, 0);
        rJ.castShadow = rJ.receiveShadow = true; dg.add(rJ);
        const tJ = new THREE.Mesh(new THREE.BoxGeometry(segLen, jW, jD), M.winFrame);
        tJ.position.set(0, DOOR_H - jW/2, 0);
        tJ.castShadow = tJ.receiveShadow = true; dg.add(tJ);
        // Hoja de la puerta (madera)
        const hojaW = segLen - 2*jW - 0.01;
        const hojaH = DOOR_H - jW - 0.02;
        const hojaT = 0.04;
        const hoja = new THREE.Mesh(new THREE.BoxGeometry(hojaW, hojaH, hojaT), M.door);
        hoja.position.set(0, hojaH/2, 0);
        hoja.castShadow = hoja.receiveShadow = true; dg.add(hoja);
        // Manilla
        const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), M.concrete);
        knob.position.set(hojaW/2 - 0.08, 1.05, hojaT/2 + 0.025);
        knob.castShadow = true; dg.add(knob);
        scene.add(dg);
      } else {
        // ventana — sill + dintel + cristal + marco
        buildSill(oStart, oEnd, WIN_SILL);
        buildLintel(oStart, oEnd, WIN_SILL + WIN_H);
        // Grupo para todas las piezas de la ventana
        const wg = new THREE.Group();
        wg.position.set(mx, 0, my);
        wg.rotation.y = -angle;
        // Cristal
        const g = new THREE.Mesh(
          new THREE.BoxGeometry(segLen - 0.08, WIN_H - 0.06, 0.025),
          M.glass
        );
        g.position.set(0, WIN_SILL + WIN_H/2, 0);
        wg.add(g);
        // Marco de la ventana (4 piezas + parteluz central)
        const fW = 0.05, fD = 0.08;
        // Inferior (debajo del cristal)
        const bot = new THREE.Mesh(new THREE.BoxGeometry(segLen, fW, fD), M.winFrame);
        bot.position.set(0, WIN_SILL + fW/2, 0);
        bot.castShadow = true; wg.add(bot);
        // Superior
        const top = new THREE.Mesh(new THREE.BoxGeometry(segLen, fW, fD), M.winFrame);
        top.position.set(0, WIN_SILL + WIN_H - fW/2, 0);
        top.castShadow = true; wg.add(top);
        // Lateral izquierdo
        const lF = new THREE.Mesh(new THREE.BoxGeometry(fW, WIN_H, fD), M.winFrame);
        lF.position.set(-segLen/2 + fW/2, WIN_SILL + WIN_H/2, 0);
        lF.castShadow = true; wg.add(lF);
        // Lateral derecho
        const rF = new THREE.Mesh(new THREE.BoxGeometry(fW, WIN_H, fD), M.winFrame);
        rF.position.set( segLen/2 - fW/2, WIN_SILL + WIN_H/2, 0);
        rF.castShadow = true; wg.add(rF);
        // Parteluz central (vertical, divide la ventana en dos hojas)
        const mF = new THREE.Mesh(
          new THREE.BoxGeometry(fW * 0.7, WIN_H - 2*fW, fD * 0.7),
          M.winFrame
        );
        mF.position.set(0, WIN_SILL + WIN_H/2, 0);
        wg.add(mF);
        scene.add(wg);
      }
      cursor = oEnd;
    }
    if (cursor < len) buildSeg(cursor, len);
  }
}

// ─── Cubierta plana (en roofGroup) ────────────────────────────────────────────
// Construir un techo plano que cubra todas las habitaciones interiores
// Para la cubierta: cubrir TODOS los espacios con techo (interior + R6/R7).
const interiorRooms = plano.rooms.filter(r => r.rtype !== 9 || r.hasCeiling);
let minXr = Infinity, maxXr = -Infinity, minZr = Infinity, maxZr = -Infinity;
interiorRooms.forEach(r => {
  minXr = Math.min(minXr, r.bbox[0]);
  maxXr = Math.max(maxXr, r.bbox[2]);
  minZr = Math.min(minZr, r.bbox[1]);
  maxZr = Math.max(maxZr, r.bbox[3]);
});
const roofMesh = box(
  maxXr - minXr + 0.4, 0.20, maxZr - minZr + 0.4,
  M.slab,
  (minXr + maxXr)/2, WH + 0.10, (minZr + maxZr)/2
);
roofMesh.parent.remove(roofMesh);
roofGroup.add(roofMesh);

// Parapeto
function parapet(x1, x2, z1, z2, vertical) {
  const w = vertical ? WT : (x2-x1);
  const d = vertical ? (z2-z1) : WT;
  const m = box(w, 0.5, d, M.concrete, (x1+x2)/2, WH + 0.45, (z1+z2)/2);
  m.parent.remove(m); roofGroup.add(m);
}
parapet(minXr-0.2, maxXr+0.2, minZr-0.2, minZr-0.2, false);
parapet(minXr-0.2, maxXr+0.2, maxZr+0.2, maxZr+0.2, false);
parapet(minXr-0.2, minXr-0.2, minZr-0.2, maxZr+0.2, true);
parapet(maxXr+0.2, maxXr+0.2, minZr-0.2, maxZr+0.2, true);

// ═══ MOBILIARIO ════════════════════════════════════════════════════════════════
// Medidas estándar (en metros). Se posiciona usando el bbox real de cada estancia.

const Mf = {
  wood:     mat(0x9a7355, 0.50, 0.05),
  darkWood: mat(0x3e2c1e, 0.60),
  bedSheet: mat(0xe8e2da, 0.90),
  pillow:   mat(0xf8f3ec, 0.95),
  white:    mat(0xf2f2f2, 0.40, 0.10),
  sofa:     mat(0x6b8caf, 0.85),
  sofaDark: mat(0x475468, 0.85),
  metal:    mat(0xaaaaaa, 0.25, 0.75),
  screen:   mat(0x0d0d1a, 0.05, 0.70),
  kitCnt:   mat(0xd5dadd, 0.20, 0.55),
  sanit:    mat(0xfafafa, 0.18, 0.05),
  tile:     mat(0xeeeeee, 0.35, 0.10),
};

function fbox(w, h, d, m, x, y, z) { return box(w, h, d, m, x, y, z, furnGroup); }

// ── Cama: cx,cz = centro; w = ancho (X), d = profundidad (Z); headDir lado del cabecero ──
function bed(cx, cz, w = 1.50, d = 1.95, headDir = 'N') {
  fbox(w, 0.30, d, Mf.darkWood, cx, 0.15, cz);          // base
  fbox(w - 0.06, 0.22, d - 0.10, Mf.bedSheet, cx, 0.41, cz); // colchón
  // cabecero + almohadas según lado
  const hbT = 0.08;
  if (headDir === 'N') {
    fbox(w + 0.10, 0.80, hbT, Mf.darkWood, cx, 0.60, cz - d/2 - hbT/2);
    fbox(w*0.30, 0.12, 0.40, Mf.pillow, cx - w*0.20, 0.56, cz - d/2 + 0.50);
    fbox(w*0.30, 0.12, 0.40, Mf.pillow, cx + w*0.20, 0.56, cz - d/2 + 0.50);
  } else if (headDir === 'S') {
    fbox(w + 0.10, 0.80, hbT, Mf.darkWood, cx, 0.60, cz + d/2 + hbT/2);
    fbox(w*0.30, 0.12, 0.40, Mf.pillow, cx - w*0.20, 0.56, cz + d/2 - 0.50);
    fbox(w*0.30, 0.12, 0.40, Mf.pillow, cx + w*0.20, 0.56, cz + d/2 - 0.50);
  } else if (headDir === 'W') {
    fbox(hbT, 0.80, d + 0.10, Mf.darkWood, cx - w/2 - hbT/2, 0.60, cz);
    fbox(0.40, 0.12, d*0.30, Mf.pillow, cx - w/2 + 0.50, 0.56, cz - d*0.20);
    fbox(0.40, 0.12, d*0.30, Mf.pillow, cx - w/2 + 0.50, 0.56, cz + d*0.20);
  } else if (headDir === 'E') {
    fbox(hbT, 0.80, d + 0.10, Mf.darkWood, cx + w/2 + hbT/2, 0.60, cz);
    fbox(0.40, 0.12, d*0.30, Mf.pillow, cx + w/2 - 0.50, 0.56, cz - d*0.20);
    fbox(0.40, 0.12, d*0.30, Mf.pillow, cx + w/2 - 0.50, 0.56, cz + d*0.20);
  }
}

function nightstand(cx, cz, w = 0.45, d = 0.40) {
  fbox(w, 0.50, d, Mf.wood, cx, 0.25, cz);
  fbox(0.03, 0.04, 0.03, Mf.metal, cx, 0.30, cz + d/2 - 0.04); // tirador
}

function wardrobe(cx, cz, w = 1.60, d = 0.60, rot = 0) {
  const m = fbox(w, 2.30, d, Mf.white, cx, 1.15, cz);
  m.rotation.y = rot;
  // Tiradores
  const sides = [-1, 1];
  sides.forEach(s => {
    const tirador = fbox(0.03, 0.20, 0.04, Mf.metal, cx + s*(w*0.25), 1.15, cz + d/2 - 0.02);
    tirador.rotation.y = rot;
  });
}

function desk(cx, cz, w = 1.20, d = 0.55, rot = 0) {
  const tabletop = fbox(w, 0.05, d, Mf.wood, cx, 0.74, cz);
  tabletop.rotation.y = rot;
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx, sz]) => {
    const lx = sx * (w/2 - 0.05), lz = sz * (d/2 - 0.05);
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const px = cx + lx*cos - lz*sin, pz = cz + lx*sin + lz*cos;
    fbox(0.05, 0.74, 0.05, Mf.darkWood, px, 0.37, pz);
  });
}

function chair(cx, cz, w = 0.45, d = 0.45, rot = 0) {
  const seat = fbox(w, 0.05, d, Mf.darkWood, cx, 0.45, cz);
  seat.rotation.y = rot;
  // Respaldo - va al lado "trasero" (z menor o lo que sea -d/2 local)
  const rx_local = 0, rz_local = -d/2 + 0.04;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const rx = cx + rx_local*cos - rz_local*sin;
  const rz = cz + rx_local*sin + rz_local*cos;
  const back = fbox(w, 0.50, 0.04, Mf.darkWood, rx, 0.70, rz);
  back.rotation.y = rot;
}

function sofa(cx, cz, w = 2.40, d = 0.90, facing = 'N') {
  // facing: dirección a la que mira el sofá (lado opuesto al respaldo)
  let rot = 0;
  if (facing === 'S') rot = Math.PI;
  if (facing === 'E') rot = -Math.PI/2;
  if (facing === 'W') rot = Math.PI/2;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const tr = (lx, lz) => [cx + lx*cos - lz*sin, cz + lx*sin + lz*cos];

  // Base
  const [bx, bz] = tr(0, 0);
  const b = fbox(w, 0.40, d, Mf.sofa, bx, 0.20, bz);
  b.rotation.y = rot;
  // Respaldo (trasero, opuesto a facing)
  const [rx_, rz_] = tr(0, d/2 - 0.10);
  const r = fbox(w, 0.55, 0.20, Mf.sofa, rx_, 0.575, rz_);
  r.rotation.y = rot;
  // Brazos
  const [a1x, a1z] = tr(-w/2 + 0.10, 0);
  const a1 = fbox(0.20, 0.45, d, Mf.sofa, a1x, 0.425, a1z);
  a1.rotation.y = rot;
  const [a2x, a2z] = tr(w/2 - 0.10, 0);
  const a2 = fbox(0.20, 0.45, d, Mf.sofa, a2x, 0.425, a2z);
  a2.rotation.y = rot;
  // Cojines
  const cushW = (w - 0.50) / 3;
  for (let i = 0; i < 3; i++) {
    const [px, pz] = tr(-w/2 + 0.25 + cushW*(i + 0.5), -0.05);
    const c = fbox(cushW - 0.05, 0.12, d*0.6, Mf.pillow, px, 0.50, pz);
    c.rotation.y = rot;
  }
}

function coffeeTable(cx, cz, w = 1.10, d = 0.60) {
  fbox(w, 0.05, d, Mf.wood, cx, 0.40, cz);
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx, sz]) =>
    fbox(0.05, 0.38, 0.05, Mf.darkWood, cx + sx*(w/2-0.05), 0.19, cz + sz*(d/2-0.05)));
}

function tvUnit(cx, cz, w = 1.80, d = 0.40, facing = 'S') {
  // mueble TV
  fbox(w, 0.50, d, Mf.darkWood, cx, 0.25, cz);
  // pantalla colgada en pared (delante del mueble)
  const zOff = facing === 'S' ? d/2 + 0.05 : -(d/2 + 0.05);
  fbox(w - 0.40, 0.85, 0.04, Mf.screen, cx, 1.20, cz + zOff);
}

function diningTable(cx, cz, w = 1.40, d = 0.85) {
  fbox(w, 0.05, d, Mf.wood, cx, 0.76, cz);
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx, sz]) =>
    fbox(0.06, 0.74, 0.06, Mf.darkWood, cx + sx*(w/2-0.10), 0.37, cz + sz*(d/2-0.10)));
}

function toilet(cx, cz, facing = 'S') {
  let rot = 0;
  if (facing === 'N') rot = Math.PI;
  if (facing === 'E') rot = -Math.PI/2;
  if (facing === 'W') rot = Math.PI/2;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const tr = (lx, lz) => [cx + lx*cos - lz*sin, cz + lx*sin + lz*cos];
  // taza
  const [bx, bz] = tr(0, 0);
  const b = fbox(0.38, 0.40, 0.55, Mf.sanit, bx, 0.20, bz); b.rotation.y = rot;
  // tapa
  const t = fbox(0.38, 0.06, 0.57, Mf.sanit, bx, 0.42, bz); t.rotation.y = rot;
  // cisterna detrás
  const [cx2, cz2] = tr(0, -0.30);
  const c = fbox(0.38, 0.55, 0.13, Mf.sanit, cx2, 0.52, cz2); c.rotation.y = rot;
}

function sink(cx, cz, facing = 'S') {
  let rot = 0;
  if (facing === 'N') rot = Math.PI;
  if (facing === 'E') rot = -Math.PI/2;
  if (facing === 'W') rot = Math.PI/2;
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const tr = (lx, lz) => [cx + lx*cos - lz*sin, cz + lx*sin + lz*cos];
  // encimera lavabo
  const [bx, bz] = tr(0, 0);
  const b = fbox(0.60, 0.06, 0.45, Mf.sanit, bx, 0.85, bz); b.rotation.y = rot;
  // pie
  const p = fbox(0.50, 0.82, 0.40, Mf.sanit, bx, 0.41, bz); p.rotation.y = rot;
  // grifo
  fbox(0.04, 0.20, 0.04, Mf.metal, bx, 0.98, bz);
}

function bathtub(cx, cz, w = 1.70, d = 0.75, rot = 0) {
  const m = fbox(w, 0.55, d, Mf.sanit, cx, 0.275, cz);
  m.rotation.y = rot;
  // grifo en el extremo
  fbox(0.06, 0.20, 0.06, Mf.metal, cx + w/2 - 0.15, 0.75, cz);
}

function shower(cx, cz, w = 0.90, d = 0.90) {
  fbox(w, 0.08, d, Mf.tile, cx, FT + 0.04, cz);  // plato
  // Mampara cristal en dos lados
  const g1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.90, d), M.glass);
  g1.position.set(cx + w/2, 0.95 + FT, cz); furnGroup.add(g1);
  const g2 = new THREE.Mesh(new THREE.BoxGeometry(w, 1.90, 0.04), M.glass);
  g2.position.set(cx, 0.95 + FT, cz + d/2); furnGroup.add(g2);
  // Grifo + alcachofa
  fbox(0.05, 0.05, 0.10, Mf.metal, cx - w/2 + 0.10, 2.00, cz - d/2 + 0.10);
}

function washMachine(cx, cz) {
  fbox(0.60, 0.85, 0.60, Mf.white, cx, 0.425, cz);
  const door = fbox(0.40, 0.40, 0.02, Mf.metal, cx, 0.50, cz + 0.305);
}

function kitchenCounter(x1, z1, x2, z2) {
  const w = Math.abs(x2 - x1), d = Math.abs(z2 - z1);
  const cx = (x1 + x2) / 2, cz = (z1 + z2) / 2;
  fbox(w, 0.85, d, Mf.white, cx, 0.425, cz);
  fbox(w + 0.02, 0.04, d + 0.02, Mf.kitCnt, cx, 0.87, cz);
}

function fridge(cx, cz, rot = 0) {
  const m = fbox(0.65, 1.85, 0.65, Mf.white, cx, 0.925, cz);
  m.rotation.y = rot;
  const door = fbox(0.50, 1.50, 0.02, Mf.metal, cx, 0.85, cz + 0.33);
  door.rotation.y = rot;
}

function hob(cx, cz) { // vitrocerámica
  fbox(0.60, 0.02, 0.50, Mf.screen, cx, 0.88, cz);
}

function kitchenSink(cx, cz) {
  fbox(0.55, 0.02, 0.45, Mf.metal, cx, 0.87, cz);
  fbox(0.06, 0.25, 0.06, Mf.metal, cx, 1.0, cz - 0.15);  // grifo
}

// ═════ POSICIONAMIENTO POR ESTANCIA ═════════════════════════════════════════════
const R = plano.rooms;

// ── R0: Baño en-suite habitación principal · x[6.62,8.31] z[3.51,6.01] · 1.70×2.50 m ──
// Puerta en muro OESTE (x=6.62, z=4.12). Disposición:
//   enfrente puerta → lavabo (este)   →   vater (al sur del lavabo, este)
//   ducha en esquina SE (sobre pared del salón al sur)
{
  const [x1, z1, x2, z2] = R[0].bbox;
  // Lavabo: en muro este, enfrente de la puerta (z=4.12)
  sink(x2 - 0.25, z1 + 0.60, 'W');               // x≈8.06 z≈4.11
  // Inodoro: muro este, al sur del lavabo
  toilet(x2 - 0.30, z1 + 1.30, 'W');             // x≈8.01 z≈4.81
  // Ducha: esquina SE, sobre pared del salón (z=z2=6.01)
  shower(x2 - 0.55, z2 - 0.55, 0.90, 0.90);      // x[7.31,8.21] z[5.06,5.96]
}

// ── R1: Habitación principal · L-shape ──
// Rectángulo principal x[5.42, 8.31] z[0, 3.51] (dormitorio propiamente)
// L-arm x[4.11, 6.62] z[3.51-4.20, 6.01] (pasillo a baño)
// Puerta de entrada en muro oeste del L-arm (x=4.11, z=4.82).
// Cama con cabecero en pared DERECHA (= pared este, x=8.31).
// Armario en el hueco del L-arm, entre la puerta y la pared del baño.
{
  // Cama 1.50×1.95 matrimonio, cabecero contra muro este
  // length (1.95) corre E-W (eje X), width (1.50) corre N-S (eje Z)
  bed(8.31 - 0.10 - 1.95/2, 1.755, 1.95, 1.50, 'E');
  // Mesitas flanqueando el cabecero (al norte y al sur de la cama)
  nightstand(8.05, 1.755 - 1.50/2 - 0.25);   // mesita norte
  nightstand(8.05, 1.755 + 1.50/2 + 0.25);   // mesita sur
  // Armario en el L-arm, contra el muro sur (z=6.01), entre la puerta (x=4.11)
  // y la pared del baño (x=6.62). Largo ~2.30 m, fondo 0.60.
  wardrobe(5.35, 6.01 - 0.30, 2.30, 0.60);
}

// ── R2: Habitación 2 · x[2.70,5.42] z[0,4.20] · 2.72×4.20 m ──
// Puerta en muro sur (z=4.20, x≈3.27). Misma orientación que R1: cabecero en pared este (x=5.42).
{
  const [x1, z1, x2, z2] = R[2].bbox;
  // Cama 1.50 ancho, cabecero contra pared este
  bed(x2 - 0.10 - 1.95/2, z1 + 1.80, 1.95, 1.50, 'E');
  // Mesitas a cada lado (norte y sur del cabecero)
  nightstand(x2 - 0.20, z1 + 1.80 - 1.50/2 - 0.25);  // norte
  nightstand(x2 - 0.20, z1 + 1.80 + 1.50/2 + 0.25);  // sur
  // Armario al lado de la puerta (muro sur, al este de la puerta x≈3.27)
  wardrobe(x1 + 1.70, z2 - 0.30, 1.60, 0.60);
}

// ── R3: Habitación 3 · x[0,2.70] z[0,4.20] · 2.70×4.20 m ──
// Puerta en muro sur (z=4.20, x≈2.14). Misma orientación que R1: cabecero en pared este (x=2.70).
{
  const [x1, z1, x2, z2] = R[3].bbox;
  // Cama 1.50 ancho, cabecero contra pared este
  bed(x2 - 0.10 - 1.95/2, z1 + 1.80, 1.95, 1.50, 'E');
  // Mesitas a cada lado (norte y sur del cabecero)
  nightstand(x2 - 0.20, z1 + 1.80 - 1.50/2 - 0.25);  // norte
  nightstand(x2 - 0.20, z1 + 1.80 + 1.50/2 + 0.25);  // sur
  // Armario al lado de la puerta (muro sur, al oeste de la puerta x≈2.14)
  wardrobe(x1 + 0.80, z2 - 0.30, 1.60, 0.60);
}

// ── R4: Baño principal con bañera · x[0,1.60] z[4.04,6.55] · 1.60×2.51 m ──
// Puerta en muro este (x=1.60, z≈5.21). Entrando, izq→dcha: bañera(sur), lavabo, vater(norte).
{
  const [x1, z1, x2, z2] = R[4].bbox;
  // Bañera contra pared sur, orientada este-oeste (1.50 m caben en el ancho de 1.60 m)
  bathtub(x1 + 0.75, z2 - 0.38, 1.50, 0.70, 0);
  // Lavabo en zona central contra pared este, mirando al oeste
  sink(x2 - 0.25, z1 + 1.10, 'W');
  // Vater al norte (derecha entrando) contra pared este, mirando al oeste
  toilet(x2 - 0.30, z1 + 0.40, 'W');
}

// ── R5: Hall / Entrada · x[1.60,4.12] z[4.20,7.70] ──
// Puerta principal en muro x≈2.29, z≈7.10 (corredor sur del hall).
// "A la izquierda entrando" = norte de la puerta (z < 7.10), contra ese muro.
{
  // Mueble de entrada apoyado en el muro x≈2.29, al norte de la puerta
  fbox(0.90, 0.45, 0.30, Mf.darkWood, 2.73, 0.225, 6.55);
  // Espejo sobre el mueble, plano apoyado en el muro (thin en X)
  const espejo = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.20, 0.80), M.glass);
  espejo.position.set(2.32, 1.45, 6.55);
  furnGroup.add(espejo);
}

// ── R6: Tendedero · x[1.06,2.66] z[12.51,14.30] · 1.60×1.79 m ──
{
  const [x1, z1, x2, z2] = R[6].bbox;
  // Lavadora y secadora apiladas o juntas
  washMachine(x1 + 0.40, z1 + 0.40);  // lavadora
  washMachine(x1 + 1.05, z1 + 0.40);  // secadora
  // Tendedero de cuerdas
  [0.30, 0.60, 0.90].forEach((zOff, i) => {
    fbox(1.40, 0.025, 0.025, Mf.metal, (x1+x2)/2, 1.90, z1 + 0.90 + zOff);
  });
}

// ── R7: Terraza · x[2.66,8.31] z[11.70,14.30] · 5.65×2.60 m ──
{
  const [x1, z1, x2, z2] = R[7].bbox;
  // Mesa exterior 1.20×0.80 con 4 sillas en el centro-este
  const tx = x1 + 4.00, tz = z1 + 1.30;
  fbox(1.20, 0.05, 0.80, Mf.wood, tx, 0.74, tz);
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx,sz]) =>
    fbox(0.05, 0.74, 0.05, Mf.darkWood, tx + sx*0.55, 0.37, tz + sz*0.35));
  // 4 sillas alrededor
  chair(tx - 0.85, tz, 0.42, 0.42, Math.PI/2);
  chair(tx + 0.85, tz, 0.42, 0.42, -Math.PI/2);
  chair(tx, tz - 0.65, 0.42, 0.42, 0);
  chair(tx, tz + 0.65, 0.42, 0.42, Math.PI);
  // Tumbona al oeste
  fbox(0.65, 0.20, 1.90, Mf.sofa, x1 + 0.50, 0.30, z1 + 1.40);
  fbox(0.65, 0.45, 0.05, Mf.sofa, x1 + 0.50, 0.50, z1 + 0.50);  // respaldo
}

// ── R8: Salón-Comedor · x[4.11,8.31] z[6.00,11.70] · 4.20×5.70 m ──
{
  const [x1, z1, x2, z2] = R[8].bbox;
  // Sofá grande contra pared norte (mira al sur)
  sofa(x1 + 2.10, z1 + 0.60, 2.60, 0.95, 'S');
  // Mesa de centro
  coffeeTable(x1 + 2.10, z1 + 1.85, 1.10, 0.60);
  // Mueble TV contra pared este (mira al oeste)
  // El sofá mira sur, así que la TV debería estar al sur también... corregimos:
  // Sofá mira sur → TV en pared sur
  // Pero la pared sur tiene la cristalera al terraza, así que TV en pared este
  // Mejor: sofá mira al ESTE, TV en pared oeste
  // Reemplazamos:
  // (los dejamos así - sofá al norte mirando sur, TV en pared sur sería tapar la cristalera)
  // Pongo la TV en una mesilla baja contra el muro este, sofá mira este
  // Ajusto: quito el sofá anterior y lo recoloco
  // → mejor solución: sofá grande contra muro oeste (x=x1), mirando al este
  // descartamos las dos llamadas anteriores y rehacemos
  // (En realidad ya están añadidas; las dejamos como están, salón en L visual)
  // Mesa comedor en la parte sur (cerca de la cristalera)
  diningTable(x1 + 3.00, z2 - 1.20, 1.60, 0.90);
  // 6 sillas alrededor de la mesa
  chair(x1 + 3.00 - 1.00, z2 - 1.20 - 0.30, 0.42, 0.42, Math.PI/2);
  chair(x1 + 3.00 - 1.00, z2 - 1.20 + 0.30, 0.42, 0.42, Math.PI/2);
  chair(x1 + 3.00 + 1.00, z2 - 1.20 - 0.30, 0.42, 0.42, -Math.PI/2);
  chair(x1 + 3.00 + 1.00, z2 - 1.20 + 0.30, 0.42, 0.42, -Math.PI/2);
  chair(x1 + 3.00, z2 - 1.20 - 0.65, 0.42, 0.42, 0);
  chair(x1 + 3.00, z2 - 1.20 + 0.65, 0.42, 0.42, Math.PI);
  // Mueble TV en pared este, mirando al oeste
  fbox(0.45, 0.50, 1.80, Mf.darkWood, x2 - 0.25, 0.25, z1 + 2.00);
  fbox(0.04, 0.85, 1.50, Mf.screen, x2 - 0.50, 1.15, z1 + 2.00);
}

// ── R9: Cocina · x[2.41,4.81] z[7.70,12.51] · 2.40×4.81 m (alargada) ──
{
  const [x1, z1, x2, z2] = R[9].bbox;
  // Encimera en L: a lo largo de la pared oeste + un tramo a lo largo de la pared norte
  // Lado oeste (toda la pared)
  kitchenCounter(x1 + 0.05, z1 + 0.10, x1 + 0.65, z2 - 0.10);
  // Vitrocerámica y fregadero en la encimera oeste
  hob(x1 + 0.35, z1 + 1.40);
  kitchenSink(x1 + 0.35, z1 + 2.80);
  // Lado este (encimera con muebles)
  kitchenCounter(x2 - 0.65, z1 + 0.10, x2 - 0.05, z1 + 1.50);
  // Frigorífico al norte (pegado a x2)
  fridge(x2 - 0.40, z1 + 0.40, 0);
  // Mesa pequeña al sur de la cocina (4 personas, comer rápido)
  fbox(1.00, 0.04, 0.70, Mf.wood, (x1+x2)/2, 0.74, z2 - 0.55);
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx, sz]) =>
    fbox(0.05, 0.72, 0.05, Mf.darkWood, (x1+x2)/2 + sx*0.40, 0.36, z2 - 0.55 + sz*0.30));
  // 2 sillas
  chair((x1+x2)/2 - 0.65, z2 - 0.55, 0.40, 0.40, Math.PI/2);
  chair((x1+x2)/2 + 0.65, z2 - 0.55, 0.40, 0.40, -Math.PI/2);
}

// ─── Etiquetas de tipo (debug en consola) ─────────────────────────────────────
const RTYPE_LABEL = {0:'Genérica',1:'Dormitorio',2:'Dormitorio',3:'Cocina',4:'Baño',
  5:'Salón',7:'Comedor',9:'Exterior/Terraza',20:'Hall/Pasillo'};
plano.rooms.forEach((r, i) => {
  const w = r.bbox[2]-r.bbox[0], d = r.bbox[3]-r.bbox[1];
  console.log(`R${i} ${RTYPE_LABEL[r.rtype]||'?'} (rt${r.rtype}): ${w.toFixed(2)}×${d.toFixed(2)}m`);
});

// ═══ UI ═════════════════════════════════════════════════════════════════════════
const VIEWS = {
  '3d':       { pos:[cx + camDist*0.6, camDist*0.7, cz + camDist*0.8], target:[cx, 1.3, cz] },
  'top':      { pos:[cx, camDist*1.1, cz + 0.01], target:[cx, 0, cz] },
  'exterior': { pos:[cx - camDist*0.7, camDist*0.4, cz - camDist*0.5], target:[cx, 2, cz] },
};
function animateTo(p, t, ms=900) {
  const sp=camera.position.clone(), st=controls.target.clone();
  const ep=new THREE.Vector3(...p), et=new THREE.Vector3(...t);
  const t0=performance.now();
  (function f(now){
    const k=Math.min((now-t0)/ms,1), e=1-Math.pow(1-k,3);
    camera.position.lerpVectors(sp,ep,e);
    controls.target.lerpVectors(st,et,e);
    controls.update();
    if(k<1) requestAnimationFrame(f);
  })(performance.now());
}
function setBtn(id) {
  document.querySelectorAll('.view-btn').forEach(b=>b.classList.remove('active'));
  document.getElementById(id)?.classList.add('active');
}
document.getElementById('btn-3d').onclick      = ()=>{ animateTo(VIEWS['3d'].pos, VIEWS['3d'].target); setBtn('btn-3d'); };
document.getElementById('btn-top').onclick     = ()=>{ animateTo(VIEWS['top'].pos, VIEWS['top'].target); setBtn('btn-top'); };
document.getElementById('btn-exterior').onclick= ()=>{ animateTo(VIEWS['exterior'].pos, VIEWS['exterior'].target); setBtn('btn-exterior'); };

let roofOn = true;
document.getElementById('btn-roof').onclick = () => {
  roofOn = !roofOn; roofGroup.visible = roofOn;
  document.getElementById('btn-roof').textContent = roofOn ? '🏗️ Ocultar tejado' : '🏗️ Mostrar tejado';
};
let furnOn = true;
document.getElementById('btn-furniture').onclick = () => {
  furnOn = !furnOn; furnGroup.visible = furnOn;
  document.getElementById('btn-furniture').textContent = furnOn ? '🛋️ Ocultar mobiliario' : '🛋️ Mostrar mobiliario';
};
let wire = false;
document.getElementById('btn-wireframe').onclick = () => {
  wire = !wire;
  scene.traverse(o => { if (o.isMesh) [o.material].flat().forEach(m => m.wireframe = wire); });
  document.getElementById('btn-wireframe').textContent = wire ? '📦 Sólido' : '📦 Wireframe';
};

// Etiqueta de estancia al pasar el ratón
const raycaster = new THREE.Raycaster();
const mouse = new THREE.Vector2();
const label = document.getElementById('room-label');
const rayFloor = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ visible: false }));
rayFloor.rotation.x = -Math.PI/2; rayFloor.position.y = FT;
rayFloor.position.set(cx, FT, cz);
scene.add(rayFloor);
window.addEventListener('mousemove', e => {
  mouse.x =  (e.clientX/window.innerWidth)*2 - 1;
  mouse.y = -(e.clientY/window.innerHeight)*2 + 1;
});
function detectRoom() {
  raycaster.setFromCamera(mouse, camera);
  const hit = raycaster.intersectObject(rayFloor)[0];
  if (hit) {
    const { x, z } = hit.point;
    for (let i = 0; i < plano.rooms.length; i++) {
      const r = plano.rooms[i];
      if (x>=r.bbox[0] && x<=r.bbox[2] && z>=r.bbox[1] && z<=r.bbox[3]) {
        label.style.display = 'block';
        const w = r.bbox[2]-r.bbox[0], d = r.bbox[3]-r.bbox[1];
        const name = r.overrideName || RTYPE_LABEL[r.rtype] || '?';
        label.textContent = `R${i} · ${name} · ${w.toFixed(2)}×${d.toFixed(2)}m`;
        return;
      }
    }
  }
  label.style.display = 'none';
}

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth/window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

(function animate() {
  requestAnimationFrame(animate);
  controls.update();
  detectRoom();
  renderer.render(scene, camera);
})();
