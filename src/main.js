import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';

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
  6: { rtype: 9, name: 'Tendedero', wallStyle: 'slatted',     wallStyleAll: true, hasCeiling: true },
  7: { rtype: 9, name: 'Terraza',   wallStyle: 'glass-railing', hasCeiling: true },
  8: { rtype: 5, name: 'Salón-Comedor' },
  9: { rtype: 3, name: 'Cocina' },
};
plano.rooms.forEach((r, i) => {
  if (ROOM_OVERRIDES[i]) {
    r.rtype = ROOM_OVERRIDES[i].rtype;
    r.overrideName = ROOM_OVERRIDES[i].name;
    r.wallStyle = ROOM_OVERRIDES[i].wallStyle;
    r.wallStyleAll = ROOM_OVERRIDES[i].wallStyleAll;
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
    // Por defecto sólo la fachada sur (para que la pared del vecino siga maciza).
    // Con wallStyleAll, se aplica a todas las paredes no compartidas con interior.
    if (!interiorWallKeys.has(ks[0]) && (r.wallStyleAll || isSouthFacadeWall(w))) {
      ks.forEach(k => outdoorWallStyle.set(k, r.wallStyle));
    }
  });
});

// Para cada puerta: marca isGlass si conecta una habitación exterior con una interior
plano.doors.forEach(d => {
  let touchesOutdoor = false, touchesIndoor = false;
  for (const r of plano.rooms) {
    for (const w of r.walls) {
      if (isPointOnSegment(d.x, d.y, w, 0.2)) {
        if (r.rtype === 9) touchesOutdoor = true;
        else touchesIndoor = true;
        break;
      }
    }
  }
  d.isGlass = touchesOutdoor && touchesIndoor;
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
  // Sólo la barandilla de cristal se renderiza como pieza única sin huecos para puertas;
  // las paredes de lamas SÍ permiten puertas (la del tendedero).
  const isRailing = wStyle === 'glass-railing';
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
    if (wStyle === 'slatted') {
      // Sobre la puerta del tendedero: lamas alineadas con el resto del muro
      const slatH = 0.18, gap = 0.08, total = slatH + gap;
      const nAllSlats = Math.floor(WH / total);
      for (let i = 0; i < nAllSlats; i++) {
        const yC = i * total + slatH / 2;
        if (yC - slatH/2 < openingH) continue;       // lo cubre la hoja
        if (yC + slatH/2 > WH - 0.15) break;         // lo cubrirá el cabecero
        const m = new THREE.Mesh(new THREE.BoxGeometry(segLen, slatH, WT), M.slat);
        m.position.set(mx, yC, my); m.rotation.y = -angle;
        m.castShadow = m.receiveShadow = true; scene.add(m);
      }
      const top = new THREE.Mesh(new THREE.BoxGeometry(segLen, 0.15, WT), M.slat);
      top.position.set(mx, WH - 0.075, my); top.rotation.y = -angle;
      top.castShadow = top.receiveShadow = true; scene.add(top);
      return;
    }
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
        const useGlass = op.isGlass;
        const useSlat  = wStyle === 'slatted';
        const frameMat = useGlass ? M.railMetal : (useSlat ? M.slat : M.winFrame);
        // ─ Grupo para todas las piezas de la puerta
        const dg = new THREE.Group();
        dg.position.set(mx, 0, my);
        dg.rotation.y = -angle;
        // Marco (jambas + dintel)
        const jW = 0.05, jD = 0.10;
        const lJ = new THREE.Mesh(new THREE.BoxGeometry(jW, DOOR_H, jD), frameMat);
        lJ.position.set(-segLen/2 + jW/2, DOOR_H/2, 0);
        lJ.castShadow = lJ.receiveShadow = true; dg.add(lJ);
        const rJ = new THREE.Mesh(new THREE.BoxGeometry(jW, DOOR_H, jD), frameMat);
        rJ.position.set( segLen/2 - jW/2, DOOR_H/2, 0);
        rJ.castShadow = rJ.receiveShadow = true; dg.add(rJ);
        const tJ = new THREE.Mesh(new THREE.BoxGeometry(segLen, jW, jD), frameMat);
        tJ.position.set(0, DOOR_H - jW/2, 0);
        tJ.castShadow = tJ.receiveShadow = true; dg.add(tJ);

        const hojaW = segLen - 2*jW - 0.01;
        const hojaH = DOOR_H - jW - 0.02;

        if (useSlat) {
          // Puerta de lamas horizontales (tendedero): mismo aspecto que el muro
          const slatH = 0.18, gap = 0.08, total = slatH + gap;
          const nSlats = Math.floor(hojaH / total);
          for (let i = 0; i < nSlats; i++) {
            const yC = 0.02 + i * total + slatH/2;
            const s = new THREE.Mesh(new THREE.BoxGeometry(hojaW, slatH, 0.05), M.slat);
            s.position.set(0, yC, 0);
            s.castShadow = s.receiveShadow = true; dg.add(s);
          }
          const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.30, 12), M.railMetal);
          handle.position.set(hojaW/2 - 0.06, 1.05, 0.05);
          handle.castShadow = true; dg.add(handle);
        } else if (useGlass) {
          const hojaT = 0.025;
          const hoja = new THREE.Mesh(new THREE.BoxGeometry(hojaW, hojaH, hojaT), M.glass);
          hoja.position.set(0, hojaH/2, 0); dg.add(hoja);
          const cross = new THREE.Mesh(new THREE.BoxGeometry(hojaW, 0.04, hojaT * 1.8), frameMat);
          cross.position.set(0, hojaH * 0.55, 0); cross.castShadow = true; dg.add(cross);
          const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.40, 12), M.railMetal);
          handle.position.set(hojaW/2 - 0.06, 1.05, hojaT/2 + 0.025);
          handle.castShadow = true; dg.add(handle);
        } else {
          const hojaT = 0.04;
          const hoja = new THREE.Mesh(new THREE.BoxGeometry(hojaW, hojaH, hojaT), M.door);
          hoja.position.set(0, hojaH/2, 0);
          hoja.castShadow = hoja.receiveShadow = true; dg.add(hoja);
          const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12), M.concrete);
          knob.position.set(hojaW/2 - 0.08, 1.05, hojaT/2 + 0.025);
          knob.castShadow = true; dg.add(knob);
        }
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

// Chaise longue: extensión perpendicular del sofá. headSide indica dónde queda
// el reposacabezas (lado donde se apoya la cabeza al tumbarse).
function chaiseLongue(cx, cz, w = 1.60, d = 0.85, headSide = 'E') {
  // Base/asiento
  fbox(w, 0.30, d, Mf.sofa, cx, 0.15, cz);
  // Cojín superior
  fbox(w - 0.10, 0.10, d - 0.10, Mf.pillow, cx, 0.35, cz);
  // Respaldo bajo en el lado sur (continuación del respaldo del sofá rotado)
  fbox(w, 0.45, 0.18, Mf.sofa, cx, 0.525, cz + d/2 - 0.09);
  // Reposacabezas inclinado en el extremo
  if (headSide === 'E') {
    fbox(0.20, 0.40, d - 0.18, Mf.sofa, cx + w/2 - 0.10, 0.50, cz - 0.09);
  } else if (headSide === 'W') {
    fbox(0.20, 0.40, d - 0.18, Mf.sofa, cx - w/2 + 0.10, 0.50, cz - 0.09);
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
  // Lavabo en zona central contra pared exterior oeste, mirando al este
  sink(x1 + 0.25, z1 + 1.10, 'E');
  // Vater al norte (derecha entrando) contra pared exterior oeste, mirando al este
  toilet(x1 + 0.30, z1 + 0.40, 'E');
}

// ── R5: Hall / Entrada · x[1.60,4.12] z[4.20,7.70] ──
// Puerta principal en muro x=2.294, z=7.101 (ancho≈0.85 m → de z=6.676 a z=7.526).
// Tramo de pared a la izquierda entrando: z=5.796 a z=6.676 (0.88 m).
{
  const wallX  = 2.294;
  const wallZ1 = 5.796, wallZ2 = 6.676;   // segmento de pared a la izquierda de la puerta
  const mW = wallZ2 - wallZ1 - 0.06;       // ancho del mueble = todo el tramo (menos 3 cm a cada lado)
  const mD = 0.35;                          // fondo del mueble
  const mCx = wallX + mD / 2;              // pegado a la pared
  const mCz = (wallZ1 + wallZ2) / 2;       // centrado en el tramo
  // Mueble de entrada
  fbox(mD, 0.90, mW, Mf.darkWood, mCx, 0.45, mCz);
  // Espejo sobre el mueble, plano contra el muro (thin en X)
  const espejo = new THREE.Mesh(new THREE.BoxGeometry(0.03, 1.10, mW), M.glass);
  espejo.position.set(wallX + 0.02, 1.55, mCz);
  furnGroup.add(espejo);
}

// ── R6: Tendedero · x[1.06,2.66] z[12.51,14.30] · 1.60×1.79 m (vacío) ──
// (Sin mobiliario; la lavadora real está en la cocina)

// ── R7: Terraza · x[2.66,8.31] z[11.70,14.30] · 5.65×2.60 m ──
// Puertas de acceso (todas de cristal): salón en x=6.06 z=11.70, cocina en x=4.12 z=12.51
// Mesa desplazada al este+sur para no estorbar el barrido de las puertas
{
  // Mesa exterior 1.20×0.80 con 4 sillas
  const tx = 7.00, tz = 13.20;
  fbox(1.20, 0.05, 0.80, Mf.wood, tx, 0.74, tz);
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx,sz]) =>
    fbox(0.05, 0.74, 0.05, Mf.darkWood, tx + sx*0.55, 0.37, tz + sz*0.35));
  chair(tx - 0.85, tz, 0.42, 0.42, Math.PI/2);
  chair(tx + 0.85, tz, 0.42, 0.42, -Math.PI/2);
  chair(tx, tz - 0.65, 0.42, 0.42, 0);
  chair(tx, tz + 0.65, 0.42, 0.42, Math.PI);
}

// ── R8: Salón-Comedor (forma de L) · 4.20×5.70 m ──
// Paredes principales (rectángulo grande x[4.81,8.31] z[6.00,11.70]):
//   norte z=6.00 (da a R0/R1) | este x=8.31 (exterior) | sur z=11.70 (terraza)
//   oeste x=4.81 (da a cocina R9) — pared interior salón/cocina
// Pequeña entrada al hall: x[4.11,4.81] z[6.00,7.70]
{
  // ── Zona comedor: mesa pegada a la pared norte (z=6.00) ──
  const dnX = 6.56;                  // centrada en el tramo x[4.81,8.31]
  const dnZ = 6.001 + 0.45 + 0.05;   // pegada al muro norte (+5 cm de respiro)
  diningTable(dnX, dnZ, 1.60, 0.90);
  // 4 sillas: 2 al sur del lado largo + 1 a cada extremo
  chair(dnX - 0.45, dnZ + 0.70, 0.42, 0.42, Math.PI);
  chair(dnX + 0.45, dnZ + 0.70, 0.42, 0.42, Math.PI);
  chair(dnX - 1.00, dnZ,        0.42, 0.42, Math.PI/2);
  chair(dnX + 1.00, dnZ,        0.42, 0.42, -Math.PI/2);

  // ── Zona estar: SOFÁ EN L (sofá principal + chaise unidos como una sola pieza) ──
  const eastWall = 8.313;
  const sofaW = 2.20, sofaD = 0.95;          // sofá principal (N-S × E-O)
  const chasW = 2.60, chasD = 0.85;          // chaise (E-O × N-S, incluye esquina compartida)
  const sofaZN = 8.30, sofaZS = sofaZN + sofaW;   // 8.30 → 10.50
  const chasZS = sofaZS + chasD;                  // 11.35
  const chasXW = eastWall - chasW;                // 5.713
  const sofaCX = eastWall - sofaD/2;              // 7.838
  const sofaCZ = (sofaZN + sofaZS) / 2;           // 9.40
  const chasCX = (chasXW + eastWall) / 2;         // 7.013
  const chasCZ = (sofaZS + chasZS) / 2;           // 10.925
  // Asientos (sofá + chaise como un único cuerpo continuo)
  fbox(sofaD, 0.40, sofaW, Mf.sofa, sofaCX, 0.20, sofaCZ);
  fbox(chasW, 0.40, chasD, Mf.sofa, chasCX, 0.20, chasCZ);
  // Respaldo este (toda la altura de la L, contra pared exterior)
  fbox(0.20, 0.55, chasZS - sofaZN, Mf.sofa,
       eastWall - 0.10, 0.575, (sofaZN + chasZS) / 2);
  // Respaldo sur del chaise (desde el reposabrazos oeste hasta el respaldo este)
  const southBackLen = chasW - 0.40;
  fbox(southBackLen, 0.55, 0.20, Mf.sofa,
       chasXW + 0.20 + southBackLen/2, 0.575, chasZS - 0.10);
  // Reposabrazos sólo en los extremos abiertos: norte del sofá + oeste del chaise
  fbox(sofaD, 0.45, 0.20, Mf.sofa, sofaCX, 0.425, sofaZN + 0.10);
  fbox(0.20, 0.45, chasD, Mf.sofa, chasXW + 0.10, 0.425, chasCZ);
  // Cojines: 3 sobre el sofá principal + 1 alargado sobre la extensión del chaise
  const sCW = (sofaW - 0.30) / 3;
  for (let i = 0; i < 3; i++) {
    fbox(sofaD - 0.20, 0.12, sCW - 0.04, Mf.pillow,
         sofaCX - 0.05, 0.50, sofaZN + 0.20 + sCW * (i + 0.5));
  }
  // Cojín del chaise (sólo en la extensión visible, no en la esquina compartida)
  const chasCushW = (eastWall - sofaD) - chasXW - 0.30;
  fbox(chasCushW, 0.12, chasD - 0.20, Mf.pillow,
       chasXW + 0.20 + chasCushW/2, 0.50, chasCZ);

  // Mesa de centro: 0.60×1.10 (alargada en Z, alineada con el sofá), delante del sofá
  coffeeTable(6.30, sofaCZ, 0.60, 1.10);
  // Mueble TV contra pared x=4.813 (la que separa salón de cocina), pantalla al este
  const tvWallX = 4.813;
  fbox(0.35, 0.55, 2.00, Mf.darkWood, tvWallX + 0.175, 0.275, sofaCZ);
  fbox(0.04, 0.90, 1.70, Mf.screen,   tvWallX + 0.37,  1.20,  sofaCZ);
}

// ── R9: Cocina · x[2.41,4.81] z[7.70,12.51] · 2.40×4.81 m (alargada N-S) ──
// Puerta principal en muro norte (z=7.70, x=3.52). Entrando se camina hacia el sur:
//   DERECHA (oeste, x=2.41): lavadora · fregadero · encimera · lavavajillas (2.5 m)
//   IZQUIERDA (este, x=4.81): nevera · encimera · vitrocerámica+horno · encimera (2.5 m)
//   Muebles altos sobre todos los inferiores, excepto sobre la nevera y la campana
{
  const [x1, z1, x2, z2] = R[9].bbox;
  const CD = 0.60;                            // profundidad encimera
  const CH = 0.85;                            // altura encimera
  const UCH_LO = 1.50, UCH_HI = 2.20;         // altos: y de 1.50 a 2.20 (0.70 m altura)
  const UCD = 0.35;                           // profundidad muebles altos
  const zN = z1 + 0.10;                       // arranca 10 cm tras la pared norte (z=7.80)
  // Helper local: panel frontal de un mueble (puerta de armario)
  const cabDoor = (x, y, z, w, h, faceX) => {
    fbox(0.018, h, w, Mf.kitCnt, faceX, y, z);
    fbox(0.025, 0.04, 0.10, Mf.metal, faceX + (faceX > x ? 0.01 : -0.01), y + h*0.40, z);
  };

  // ─────────── LADO OESTE (DERECHA entrando) — 2.50 m ───────────
  // Distribución: lavadora(0.60) · fregadero(0.60) · encimera(0.70) · lavavajillas(0.60)
  const wXb = x1, wXf = x1 + CD;                 // pared/frente
  const wCx = (wXb + wXf) / 2;                   // centro x = 2.71

  // 1) Lavadora bajo encimera (oculta tras puerta), z[7.80, 8.40]
  const lwCz = zN + 0.30;
  fbox(CD - 0.04, 0.82, CD - 0.04, Mf.white, wCx, 0.43, lwCz);
  cabDoor(wCx, 0.45, lwCz, CD - 0.06, 0.78, wXf + 0.01);

  // 2) Fregadero integrado en encimera, z[8.40, 9.00]
  const skCz = zN + 0.90;
  fbox(CD, 0.82, CD, Mf.white, wCx, 0.42, skCz);
  cabDoor(wCx, 0.40, skCz, CD - 0.04, 0.70, wXf + 0.01);
  fbox(0.50, 0.05, 0.40, Mf.metal, wCx + 0.05, 0.87, skCz);  // cubeta
  fbox(0.05, 0.30, 0.05, Mf.metal, wCx - 0.10, 1.02, skCz);  // grifo

  // 3) Encimera libre con armario base, z[9.00, 9.70] (0.70 m)
  fbox(CD, 0.82, 0.70, Mf.white, wCx, 0.42, zN + 1.35);
  cabDoor(wCx, 0.40, zN + 1.35, 0.65, 0.70, wXf + 0.01);

  // 4) Lavavajillas bajo encimera (oculto tras puerta), z[9.70, 10.30]
  const dwCz = zN + 2.00;
  fbox(CD - 0.04, 0.82, CD - 0.04, Mf.white, wCx, 0.43, dwCz);
  cabDoor(wCx, 0.45, dwCz, CD - 0.06, 0.78, wXf + 0.01);

  // Encimera (top granito/cuarzo) — toda la longitud oeste 2.50 m, z[7.80, 10.30]
  fbox(CD + 0.02, 0.04, 2.50 + 0.02, Mf.kitCnt, wCx, 0.87, zN + 1.25);

  // Muebles altos del lado oeste: 2.50 m
  fbox(UCD, UCH_HI - UCH_LO, 2.50, Mf.white,
       x1 + UCD/2, (UCH_LO + UCH_HI) / 2, zN + 1.25);
  for (let i = 0; i < 5; i++) {
    const z = zN + 0.25 + i * 0.50;
    cabDoor(x1 + UCD/2, (UCH_LO + UCH_HI)/2, z, 0.46, 0.66, x1 + UCD + 0.01);
  }

  // ─────────── LADO ESTE (IZQUIERDA entrando) — 2.50 m ───────────
  // Distribución: nevera(0.60) · encimera(0.50) · vitro+horno(0.60) · encimera(0.80)
  const eXb = x2, eXf = x2 - CD;
  const eCx = (eXb + eXf) / 2;                   // centro x = 4.51

  // 1) Nevera 1 puerta (1.85 m altura, 0.60×0.65), z[7.80, 8.40]
  const frCz = zN + 0.30;
  fbox(0.65, 1.85, 0.60, Mf.white, x2 - 0.325, 0.925, frCz);
  fbox(0.02, 1.70, 0.55, Mf.metal, x2 - 0.65 - 0.01, 0.95, frCz);
  fbox(0.03, 0.30, 0.03, Mf.metal, x2 - 0.65 - 0.03, 1.10, frCz + 0.20);

  // 2) Encimera libre con armario base, z[8.40, 8.90] (0.50 m)
  fbox(CD, 0.82, 0.50, Mf.white, eCx, 0.42, zN + 0.65);
  cabDoor(eCx, 0.40, zN + 0.65, 0.46, 0.70, eXf - 0.01);

  // 3) Vitrocerámica + horno + campana, z[8.90, 9.50] (0.60 m)
  const ckCz = zN + 1.20;
  // Horno empotrado bajo encimera
  fbox(CD - 0.04, 0.60, CD - 0.04, Mf.screen, eCx, 0.40, ckCz);
  fbox(0.02, 0.50, 0.50, Mf.metal, eXf - 0.01, 0.40, ckCz);
  fbox(0.03, 0.04, 0.30, Mf.metal, eXf - 0.02, 0.62, ckCz);
  // Armario bajo el horno
  fbox(CD - 0.04, 0.10, CD - 0.04, Mf.white, eCx, 0.05, ckCz);
  // Vitrocerámica sobre la encimera
  fbox(0.55, 0.02, 0.50, Mf.screen, eCx, 0.89, ckCz);
  for (let i = 0; i < 4; i++) {
    fbox(0.04, 0.025, 0.04, Mf.metal, eCx + 0.15 - i*0.10, 0.91, ckCz - 0.18);
  }
  // Campana extractora (a 1.80 m)
  fbox(0.60, 0.30, 0.45, Mf.metal, eCx, 1.95, ckCz);
  fbox(0.20, 0.30, 0.15, Mf.metal, eCx, 2.25, ckCz);

  // 4) Encimera libre con armario base, z[9.50, 10.30] (0.80 m)
  fbox(CD, 0.82, 0.80, Mf.white, eCx, 0.42, zN + 1.90);
  cabDoor(eCx, 0.40, zN + 1.70, 0.36, 0.70, eXf - 0.01);
  cabDoor(eCx, 0.40, zN + 2.10, 0.36, 0.70, eXf - 0.01);

  // Encimera (top) lado este — z[8.40, 10.30] = 1.90 m (sin contar nevera)
  fbox(CD + 0.02, 0.04, 1.90 + 0.02, Mf.kitCnt, eCx, 0.87, zN + 1.35);

  // Muebles altos lado este: dos tramos (sin sobre nevera, sin sobre campana)
  // Tramo 1: sobre encimera libre norte z[8.40, 8.90]
  fbox(UCD, UCH_HI - UCH_LO, 0.50, Mf.white,
       x2 - UCD/2, (UCH_LO + UCH_HI) / 2, zN + 0.65);
  cabDoor(x2 - UCD/2, (UCH_LO + UCH_HI)/2, zN + 0.65, 0.46, 0.66, x2 - UCD - 0.01);
  // Tramo 2: sobre encimera libre sur z[9.50, 10.30]
  fbox(UCD, UCH_HI - UCH_LO, 0.80, Mf.white,
       x2 - UCD/2, (UCH_LO + UCH_HI) / 2, zN + 1.90);
  cabDoor(x2 - UCD/2, (UCH_LO + UCH_HI)/2, zN + 1.70, 0.36, 0.66, x2 - UCD - 0.01);
  cabDoor(x2 - UCD/2, (UCH_LO + UCH_HI)/2, zN + 2.10, 0.36, 0.66, x2 - UCD - 0.01);

  // ─────────── MESA pegada a la pared oeste, AL SUR de los muebles (fuera de la encimera) ───────────
  // La encimera oeste ocupa z[7.80, 10.30]. Espacio libre detrás: z[10.30, 12.51] (2.21 m).
  // Puerta de la terraza en x=4.12, z=12.50 (al SE, no estorba a la mesa pegada a x=2.41).
  const ktW  = 0.70;                    // profundidad (X) — se mete 0.70 m en la cocina
  const ktL  = 1.80;                    // largo (Z) — a lo largo de la pared oeste
  const ktCx = x1 + ktW/2;              // centro x = 2.76 (apoyada en el muro x=2.41)
  const encZS = zN + 2.50;              // z donde acaba la encimera oeste = 10.30
  const ktClear = 0.10;                 // separación tras los muebles
  const ktCz = encZS + ktClear + ktL/2; // centro z = 11.30 (extent z[10.40, 12.20], 21 cm al sur)
  // Tablero
  fbox(ktW, 0.04, ktL, Mf.wood, ktCx, 0.74, ktCz);
  // 4 patas
  [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx, sz]) =>
    fbox(0.05, 0.72, 0.05, Mf.darkWood,
         ktCx + sx*(ktW/2 - 0.08), 0.36, ktCz + sz*(ktL/2 - 0.08)));
  // 2 sillas en el lado este (lado abierto), equilibradas
  const chR = 0.42;
  chair(ktCx + ktW/2 + chR/2 + 0.02, ktCz - 0.45, chR, chR, -Math.PI/2);
  chair(ktCx + ktW/2 + chR/2 + 0.02, ktCz + 0.45, chR, chR, -Math.PI/2);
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

// ═══ MODO PASEO (primera persona, WASD + ratón) ════════════════════════════════
// Colliders de las paredes (sólo los tramos macizos, los huecos de puerta quedan libres)
const wallBoxes = [];
for (const w of plano.walls) {
  const [wx1, wz1, wx2, wz2] = w;
  const dxw = wx2 - wx1, dzw = wz2 - wz1;
  const wlen = Math.hypot(dxw, dzw);
  if (wlen < 0.05) continue;
  const ops = plano.doors
    .filter(o => isPointOnSegment(o.x, o.y, w, 0.15))
    .map(o => {
      const t = ((o.x - wx1) * dxw + (o.y - wz1) * dzw) / (wlen * wlen);
      const width = (o.sX || 100) / 100 * 1.0;
      return { posAlong: t * wlen, halfW: width / 2 };
    })
    .sort((a, b) => a.posAlong - b.posAlong);
  const isHoriz = Math.abs(dxw) > Math.abs(dzw);
  const addSeg = (start, end) => {
    if (end - start < 0.02) return;
    const tMid = (start + end) / 2 / wlen;
    const cxw = wx1 + tMid * dxw, czw = wz1 + tMid * dzw;
    const segLen = end - start;
    const wd = isHoriz ? segLen : WT;
    const hd = isHoriz ? WT : segLen;
    wallBoxes.push({
      minX: cxw - wd/2, maxX: cxw + wd/2,
      minZ: czw - hd/2, maxZ: czw + hd/2,
    });
  };
  let cursor = 0;
  for (const op of ops) {
    const oStart = Math.max(0, op.posAlong - op.halfW);
    const oEnd   = Math.min(wlen, op.posAlong + op.halfW);
    if (oStart > cursor) addSeg(cursor, oStart);
    cursor = oEnd;
  }
  if (cursor < wlen) addSeg(cursor, wlen);
}

// Estado del modo paseo
let walkMode = false;
const walk = {
  controls: new PointerLockControls(camera, renderer.domElement),
  velocity: new THREE.Vector3(),
  direction: new THREE.Vector3(),
  keys: { forward: false, backward: false, left: false, right: false },
  eyeHeight: 1.65,
  radius: 0.28,
  savedCam: null,
  prevRoof: true,
};
const walkClock = new THREE.Clock();
walkClock.start();

function isPosBlocked(x, z) {
  const r2 = walk.radius * walk.radius;
  for (const b of wallBoxes) {
    const dx = Math.max(b.minX - x, 0, x - b.maxX);
    const dz = Math.max(b.minZ - z, 0, z - b.maxZ);
    if (dx*dx + dz*dz < r2) return true;
  }
  // Mantener dentro del recinto + 0.5 m de margen exterior
  if (x < -0.5 || x > APT.W + 0.5 || z < -0.5 || z > APT.D + 0.5) return true;
  return false;
}

function enterWalk() {
  if (walkMode) return;
  walk.savedCam = {
    pos: camera.position.clone(),
    tgt: controls.target.clone(),
  };
  walk.prevRoof = roofGroup.visible;
  roofGroup.visible = false;
  controls.enabled = false;
  // Posición inicial: hall, mirando hacia el norte
  camera.position.set(2.80, walk.eyeHeight, 7.00);
  camera.rotation.set(0, Math.PI, 0);  // mirar hacia el norte (-Z)
  walkMode = true;
  walk.controls.lock();
  document.getElementById('walk-hint').style.display = 'block';
  document.getElementById('info').style.display = 'none';
  document.getElementById('room-label').style.display = 'none';
  setBtn('btn-walk');
}

function exitWalk() {
  if (!walkMode) return;
  walkMode = false;
  walk.keys.forward = walk.keys.backward = walk.keys.left = walk.keys.right = false;
  walk.velocity.set(0, 0, 0);
  roofGroup.visible = walk.prevRoof;
  controls.enabled = true;
  if (walk.savedCam) {
    camera.position.copy(walk.savedCam.pos);
    controls.target.copy(walk.savedCam.tgt);
  }
  document.getElementById('walk-hint').style.display = 'none';
  document.getElementById('info').style.display = 'block';
  setBtn('btn-3d');
}

walk.controls.addEventListener('unlock', () => { if (walkMode) exitWalk(); });

window.addEventListener('keydown', e => {
  if (!walkMode) return;
  switch (e.code) {
    case 'KeyW': case 'ArrowUp':    walk.keys.forward = true; break;
    case 'KeyS': case 'ArrowDown':  walk.keys.backward = true; break;
    case 'KeyA': case 'ArrowLeft':  walk.keys.left = true; break;
    case 'KeyD': case 'ArrowRight': walk.keys.right = true; break;
  }
});
window.addEventListener('keyup', e => {
  switch (e.code) {
    case 'KeyW': case 'ArrowUp':    walk.keys.forward = false; break;
    case 'KeyS': case 'ArrowDown':  walk.keys.backward = false; break;
    case 'KeyA': case 'ArrowLeft':  walk.keys.left = false; break;
    case 'KeyD': case 'ArrowRight': walk.keys.right = false; break;
  }
});

function updateWalk(dt) {
  if (!walkMode) return;
  // Amortiguación
  walk.velocity.x -= walk.velocity.x * 10.0 * dt;
  walk.velocity.z -= walk.velocity.z * 10.0 * dt;
  walk.direction.z = Number(walk.keys.forward) - Number(walk.keys.backward);
  walk.direction.x = Number(walk.keys.right)   - Number(walk.keys.left);
  if (walk.direction.lengthSq() > 0) walk.direction.normalize();
  if (walk.keys.forward || walk.keys.backward) walk.velocity.z -= walk.direction.z * 30.0 * dt;
  if (walk.keys.left    || walk.keys.right)    walk.velocity.x -= walk.direction.x * 30.0 * dt;
  const oldX = camera.position.x, oldZ = camera.position.z;
  walk.controls.moveRight(-walk.velocity.x * dt);
  walk.controls.moveForward(-walk.velocity.z * dt);
  // Colisión: probar X solo, luego Z solo, luego revertir
  if (isPosBlocked(camera.position.x, camera.position.z)) {
    camera.position.set(oldX, walk.eyeHeight, camera.position.z);
    if (isPosBlocked(camera.position.x, camera.position.z)) {
      camera.position.set(camera.position.x, walk.eyeHeight, oldZ);
      if (isPosBlocked(camera.position.x, camera.position.z)) {
        camera.position.set(oldX, walk.eyeHeight, oldZ);
      }
    }
  }
  camera.position.y = walk.eyeHeight;
}

document.getElementById('btn-walk').onclick = () => {
  if (walkMode) exitWalk();
  else enterWalk();
};

(function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(walkClock.getDelta(), 0.1);
  if (walkMode) updateWalk(dt);
  else { controls.update(); detectRoom(); }
  renderer.render(scene, camera);
})();
