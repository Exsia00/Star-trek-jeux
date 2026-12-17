// Pions 3D : nos vrais vaisseaux imprimés (pions3d/mini38), en couleur, posés sur le plateau.
// Une toile WebGL transparente couvre la zone visible du plateau ; le jeu lui donne la place
// de chaque pion avec window.ships3d.set([...]). Si la 3D ne marche pas, le jeu garde ses images.
import * as THREE from "./lib/three.module.min.js";

const FILES = ["a", "b", "c", "d", "dis", "voy"];   // même ordre que SHIPS dans index.html
const MM = 1.7;          // unités du plateau par mm (le vaisseau de 38 mm fait ~72 unités, une case ~70)
const TILT = 0.62;       // inclinaison vers nous (vue 3/4), en radians
const wrap = document.querySelector("#wrap"), stage = document.querySelector("#stage");

let renderer;
try {
  renderer = new THREE.WebGLRenderer({antialias: true, alpha: true});
} catch (e) { renderer = null; }

if (renderer) {
  const cv = renderer.domElement;
  cv.id = "ships3d";
  cv.style.cssText = "position:fixed;pointer-events:none;z-index:5";
  document.body.appendChild(cv);
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xe6efff, 0x30303c, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 2.6); sun.position.set(-40, 30, 80); scene.add(sun);
  const rim = new THREE.DirectionalLight(0x99bbff, 0.9); rim.position.set(50, -60, 30); scene.add(rim);
  const cam = new THREE.OrthographicCamera(0, 1, 0, -1, -500, 500);
  cam.position.z = 100;

  const geo = {}, line = {}, wanted = new Set(), ships = new Map();
  let targets = [], colors = [];

  async function load(i) {
    if (geo[i] || wanted.has(i)) return; wanted.add(i);
    const b64 = (await import(`./pions/${FILES[i]}.js`)).default;
    const bin = atob(b64), buf = new Uint8Array(bin.length).buffer, u8 = new Uint8Array(buf);
    for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
    const [nv, nt] = new Uint32Array(buf, 0, 2);
    const pos = new Float32Array(buf, 8, nv * 3);
    const idx = nv > 65535 ? new Uint32Array(buf, 8 + nv * 12, nt * 3) : new Uint16Array(buf, 8 + nv * 12, nt * 3);
    let g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals(); line[i] = g;            // normales lisses pour le contour
    g = g.toNonIndexed(); g.computeVertexNormals();   // facettes nettes pour le vaisseau
    geo[i] = g; sync();
  }

  // couleur : socle plein, coque teintée
  function paint(g, hex) {
    const C = new THREE.Color(hex), H = C.clone().lerp(new THREE.Color(0xa8acb4), 0.18), B = C.clone().multiplyScalar(0.55);   // couleurs franches, un peu adoucies
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let t = 0; t < p.count; t += 3) {
      const k = Math.min(p.getZ(t), p.getZ(t + 1), p.getZ(t + 2)) < 3.2 ? B : H;
      for (let j = 0; j < 3; j++) col.set([k.r, k.g, k.b], (t + j) * 3);
    }
    const out = g.clone(); out.setAttribute("color", new THREE.BufferAttribute(col, 3)); return out;
  }

  const OUTLINE = new THREE.MeshBasicMaterial({color: 0x05060c, side: THREE.BackSide});
  OUTLINE.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace("#include <begin_vertex>", "vec3 transformed = position + normal * 0.45;"); };
  function make(t) {
    const root = new THREE.Group(), tilt = new THREE.Group(), yaw = new THREE.Group();
    const mesh = new THREE.Mesh(paint(geo[t.ship], t.c), new THREE.MeshStandardMaterial({vertexColors: true, metalness: 0.15, roughness: 0.4}));
    mesh.scale.setScalar(MM);
    // contour foncé autour du vaisseau pour qu'il se détache du plateau
    const edge = new THREE.Mesh(line[t.ship], OUTLINE); edge.scale.setScalar(MM);
    tilt.rotation.x = -TILT; yaw.add(edge); yaw.add(mesh); tilt.add(yaw); root.add(tilt); scene.add(root);
    return {root, tilt, yaw, x: t.x, y: t.y, h: Math.PI / 3, ph: Math.random() * 6, s: 1};
  }

  function sync() {
    const seen = new Set();
    for (const t of targets) {
      if (!geo[t.ship]) { load(t.ship); continue; }
      let s = ships.get(t.key);
      if (!s) { s = make(t); ships.set(t.key, s); }
      s.tx = t.x; s.ty = t.y; s.big = t.big; seen.add(t.key);
    }
    for (const [k, s] of ships) if (!seen.has(k)) { scene.remove(s.root); ships.delete(k); }
    ready();
  }
  function ready() {
    // dit au jeu quels pions sont prêts en 3D (pour cacher leur image)
    const ok = targets.filter(t => geo[t.ship]).map(t => t.ship);
    const before = window.ships3d.ok.join();
    window.ships3d.ok = ok;
    if (ok.join() !== before && window.ships3d.redraw) window.ships3d.redraw();
  }

  let prevCam = "";
  const camMoved = () => { const c = cam.left + "," + cam.top + "," + cam.right; const m = c !== prevCam; prevCam = c; return m; };
  function place() {
    const W = wrap.getBoundingClientRect(), S = stage.getBoundingClientRect();
    cv.style.left = W.left + "px"; cv.style.top = W.top + "px";
    cv.style.width = W.width + "px"; cv.style.height = W.height + "px";
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);   // assez net pour des pions, bien plus léger pour la tablette
    if (cv.width !== Math.round(W.width * dpr) || cv.height !== Math.round(W.height * dpr)) { renderer.setPixelRatio(dpr); renderer.setSize(W.width, W.height, false); }
    const k = 2400 / S.width;     // unités du plateau par pixel
    cam.left = (W.left - S.left) * k; cam.right = (W.right - S.left) * k;
    cam.top = -(W.top - S.top) * k; cam.bottom = -(W.bottom - S.top) * k;
    cam.updateProjectionMatrix();
  }

  // économie d'énergie : 60 images/s quand un vaisseau se déplace, 20 quand ils flottent sur place
  let last = performance.now(), calm = 0;
  function frame(now) {
    if (calm && now - last < 48) { requestAnimationFrame(frame); return; }
    const dt = Math.min(0.06, (now - last) / 1000); last = now;
    const hide = document.querySelector("#modal.on");
    cv.style.visibility = hide ? "hidden" : "visible";
    if (!hide) {
      place();
      let moving = false;
      for (const s of ships.values()) {
        const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy);
        if (d > 3) s.h = Math.atan2(-dy, dx);                // le nez suit le chemin
        const a = 1 - Math.exp(-dt * 9);
        s.x += dx * a; s.y += dy * a;
        let dh = s.h - s.yaw.rotation.z; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        s.yaw.rotation.z += dh * (1 - Math.exp(-dt * 6));
        s.ph += dt * 2.2;
        s.s += ((s.big ? 1.15 : 1) - s.s) * a;
        s.root.position.set(s.x, -s.y + 6 + Math.sin(s.ph) * 3, 0);   // flotte doucement
        s.root.scale.setScalar(s.s);
        if (d > 0.5 || Math.abs(dh) > 0.01 || Math.abs((s.big ? 1.15 : 1) - s.s) > 0.005) moving = true;
      }
      calm = !moving && !camMoved();
      renderer.render(scene, cam);
    }
    requestAnimationFrame(frame);
  }

  wrap.addEventListener("scroll", () => { calm = 0; }, {passive: true});   // le plateau défile : pions collés au plateau
  window.addEventListener("resize", () => { calm = 0; });
  window.ships3d.set = list => { targets = list; calm = 0; sync(); };
  if (window.ships3d.pending) window.ships3d.set(window.ships3d.pending);
  requestAnimationFrame(frame);
}
