// Dé 3D : lancé depuis le bouton, il roule et rebondit au milieu de l'écran,
// s'arrête sur le bon chiffre, puis file se ranger dans le petit dé du panneau.
// Le jeu l'appelle avec window.dice3d.roll(v) ; sans WebGL, le jeu garde son ancien dé.
import * as THREE from "./lib/three.module.min.js";

const DOTS = {1: [[.5, .5]], 2: [[.27, .27], [.73, .73]], 3: [[.27, .27], [.5, .5], [.73, .73]],
  4: [[.27, .27], [.73, .27], [.27, .73], [.73, .73]], 5: [[.27, .27], [.73, .27], [.5, .5], [.27, .73], [.73, .73]],
  6: [[.27, .25], [.73, .25], [.27, .5], [.73, .5], [.27, .75], [.73, .75]]};
// faces de BoxGeometry : +x, -x, +y, -y, +z, -z (les faces opposées font 7)
const FACE = [3, 4, 2, 5, 1, 6];
const NORM = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

let renderer;
try { renderer = new THREE.WebGLRenderer({antialias: true, alpha: true}); } catch (e) { renderer = null; }

if (renderer) {
  const cv = renderer.domElement;
  cv.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:8;display:none";
  document.body.appendChild(cv);
  renderer.setClearColor(0, 0); renderer.outputColorSpace = THREE.SRGBColorSpace;

  function faceTex(n) {
    const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d");
    g.fillStyle = "#ff9900"; g.fillRect(0, 0, 256, 256);                    // bord orange LCARS
    g.fillStyle = "#ffffff"; g.beginPath(); g.roundRect(10, 10, 236, 236, 46); g.fill();
    g.fillStyle = n === 1 ? "#d22" : "#111";
    for (const [x, y] of DOTS[n]) { g.beginPath(); g.arc(x * 256, y * 256, n === 1 ? 30 : 24, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const mats = FACE.map(n => new THREE.MeshStandardMaterial({map: faceTex(n), roughness: 0.35, metalness: 0.05}));

  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xffffff, 0x445066, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2); sun.position.set(-3, 4, 8); scene.add(sun);
  const die = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mats); scene.add(die);
  // ombre douce sous le dé
  const sc = document.createElement("canvas"); sc.width = sc.height = 128;
  const sg = sc.getContext("2d"), gr = sg.createRadialGradient(64, 64, 4, 64, 64, 62);
  gr.addColorStop(0, "rgba(0,0,0,.75)"); gr.addColorStop(1, "rgba(0,0,0,0)"); sg.fillStyle = gr; sg.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), new THREE.MeshBasicMaterial({map: new THREE.CanvasTexture(sc), transparent: true, depthWrite: false}));
  scene.add(shadow);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);

  // coordonnées écran (px) -> monde, sur le plan z = 0
  let unit = 1, W = 1, H = 1;
  function size() {
    W = innerWidth; H = innerHeight;
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); renderer.setSize(W, H, false);
    cam.aspect = W / H; cam.position.set(0, 0, 20); cam.lookAt(0, 0, 0); cam.updateProjectionMatrix();
    unit = 2 * 20 * Math.tan(cam.fov * Math.PI / 360) / H;   // unités monde par pixel
  }
  const toW = (x, y) => [(x - W / 2) * unit, (H / 2 - y) * unit];

  const ease = t => 1 - Math.pow(1 - t, 3);
  const wait = ms => new Promise(r => setTimeout(r, ms));

  function roll(v) {
    return new Promise(async done => {
      size(); cv.style.display = "block";
      const small = document.querySelector("#die"), r = small.getBoundingClientRect();
      small.style.visibility = "hidden";
      const S = Math.min(W, H) * 0.17 * unit;                    // taille du dé
      const [x0, y0] = toW(r.left + r.width / 2, r.top + r.height / 2);
      const [x1, y1] = toW(W * (0.42 + Math.random() * 0.16), H * (0.40 + Math.random() * 0.12));
      // orientation finale : la face v vers nous, un peu inclinée pour voir le relief
      const n = NORM[FACE.indexOf(v)];
      const qEnd = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...n), new THREE.Vector3(0, 0, 1));
      qEnd.premultiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0.42, -0.38, (Math.random() - .5) * 0.5)));
      const axis = new THREE.Vector3(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize();
      const spins = Math.PI * 2 * (3 + Math.random());
      const T = 1700, t0 = performance.now();
      // rebonds : hauteur qui diminue à chaque fois
      const hop = t => { const B = [[0, .42, 3.2], [.42, .72, 1.3], [.72, .9, .45], [.9, 1, .12]];
        for (const [a, b, h] of B) if (t <= b) { const u = (t - a) / (b - a); return 4 * h * u * (1 - u); } return 0; };
      await new Promise(res => {
        const step = now => {
          const t = Math.min(1, (now - t0) / T), e = ease(t);
          const x = x0 + (x1 - x0) * e, y = y0 + (y1 - y0) * e, h = hop(t) * S;
          die.scale.setScalar(S * (0.45 + 0.55 * Math.min(1, t * 4)));
          die.position.set(x, y, h + S / 2);
          die.quaternion.copy(qEnd).multiply(new THREE.Quaternion().setFromAxisAngle(axis, spins * (1 - e)));
          shadow.position.set(x + S * 0.12 + h * 0.15, y - S * 0.12 - h * 0.15, 0);
          shadow.scale.setScalar(S * (1 + h / S * 0.25)); shadow.material.opacity = 1 / (1 + h / S);
          renderer.render(scene, cam);
          t < 1 ? requestAnimationFrame(step) : res();
        };
        requestAnimationFrame(step);
      });
      await wait(650);
      // le dé retourne dans le panneau
      const p0 = die.position.clone(), s0 = die.scale.x, t1 = performance.now(), D = 380;
      const sEnd = r.width * unit;
      await new Promise(res => {
        const step = now => {
          const t = Math.min(1, (now - t1) / D), e = t * t;
          die.position.set(p0.x + (x0 - p0.x) * e, p0.y + (y0 - p0.y) * e, p0.z * (1 - e) + sEnd / 2 * e);
          die.scale.setScalar(s0 + (sEnd - s0) * e); shadow.material.opacity = 1 - e;
          renderer.render(scene, cam);
          t < 1 ? requestAnimationFrame(step) : res();
        };
        requestAnimationFrame(step);
      });
      small.style.visibility = ""; cv.style.display = "none";
      done(v);
    });
  }
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (!reduce) window.dice3d = {roll};
}
