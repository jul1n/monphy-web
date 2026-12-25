// La table de cuisine vue de haut. Chaque aliment est une vraie photo détourée, mise en relief d'après
// son contour. L'image n'est recalculée que lorsqu'une chose bouge.
import * as THREE from "./vendor/three.module.min.js";

/** 1 unité = 4 cm. g = grammes par morceau, l = grand côté, t = épaisseur, e = arrondi du bord (0 : tranche, 1 : bombé). */
export const FORMES = {
  saumon_cru: { photos: ["saumon"], g: 115, l: 2.7, t: 0.6, e: 0.2 },
  oeuf_entier: { photos: ["oeuf1", "oeuf2"], g: 30, l: 1.5, t: 0.42, e: 0.6 },
  riz_basmati_cuit: { photos: ["riz"], g: 50, l: 2.4, t: 0.85, e: 1, grain: 0.05 },
  lentilles_cuites: { photos: ["lentilles"], g: 50, l: 2.4, t: 0.75, e: 1, grain: 0.1 },
  patate_douce_cuite: { photos: ["patate1", "patate2", "patate3"], g: 40, l: 1.55, t: 0.55, e: 0.5 },
  brocoli_cuit: { photos: ["brocoli1", "brocoli2", "brocoli3"], g: 25, l: 1.6, t: 0.7, e: 0.8, grain: 0.1 },
  avocat: { photos: ["avocat"], g: 75, l: 2.4, t: 0.6, e: 0.35 },
  kiwi: { photos: ["kiwi"], g: 25, l: 1.4, t: 0.3, e: 0.14 },
  amandes: { photos: ["amande1", "amande2", "amande3"], g: 1.2, l: 0.62, t: 0.2, e: 0.9 },
  pain_complet: { photos: ["pain"], g: 40, l: 2.7, t: 0.38, e: 0.12 },
  orange: { photos: ["orange"], g: 40, l: 1.95, t: 0.3, e: 0.1 },
  fraise: { photos: ["fraise"], g: 12, l: 1.1, t: 0.4, e: 0.6 },
  banane: { photos: ["banane"], g: 12, l: 0.95, t: 0.28, e: 0.16 },
  comte: { photos: ["comte1", "comte2"], g: 12, l: 0.85, t: 0.5, e: 0.2 },
};
const TAU = Math.PI * 2, RAD = Math.PI / 180, FOCALE = 26, N = 80, DEMI = 5.6, CASE = (2 * DEMI) / N;
export const ARCS = { proteines: 90, glucides: -30, lipides: 210 };
const COULEURS = { proteines: "#c9401a", glucides: "#dd9a12", lipides: "#5c8a52" }, LARGE = 106;
const hasard = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7 + 74.7) * 43758.5453; return v - Math.floor(v); };
const relief = (r) => (r < 4.5 ? 0 : r < 5.3 ? ((r - 4.5) / 0.8) * 0.4 : 0.4 + (r - 5.3) * 0.2);
const mix = (a, b, t) => a + (b - a) * t, borne = (v) => Math.max(0, Math.min(1, v)), doux = (t) => t * t * (3 - 2 * t);

const image = (src) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = src; });

/** Relief d'une photo détourée : la hauteur monte avec la distance au contour, plus un peu de grain clair/sombre. */
function gonfler(img, { l, t, e, grain = 0 }) {
  const M = l < 0.8 ? 18 : l > 2 ? 56 : 40, Z = 6, F = M * Z + 1, S = M + 1, k = 1 / Math.max(img.width, img.height), L = img.width * k * l, P = img.height * k * l;
  const c = document.createElement("canvas"); c.width = c.height = F;
  const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(img, 0, 0, F, F);
  const d = x.getImageData(0, 0, F, F).data, opaque = (a, b) => d[(Math.round(b * Z) * F + Math.round(a * Z)) * 4 + 3] > 120;
  const dist = new Float32Array(S * S), D = Math.SQRT2, dedans = (a, b) => a > 0 && b > 0 && a < M && b < M && opaque(a, b);
  for (let i = 0; i < S * S; i++) dist[i] = dedans(i % S, (i / S) | 0) ? 1e3 : 0;
  for (let b = 1; b < M; b++) for (let a = 1; a < M; a++) { const i = b * S + a; dist[i] = Math.min(dist[i], dist[i - 1] + 1, dist[i - S] + 1, dist[i - S - 1] + D, dist[i - S + 1] + D); }
  let max = 1;
  for (let b = M - 1; b; b--) for (let a = M - 1; a; a--) { const i = b * S + a; dist[i] = Math.min(dist[i], dist[i + 1] + 1, dist[i + S] + 1, dist[i + S + 1] + D, dist[i + S - 1] + D); max = Math.max(max, dist[i]); }
  const pos = [], uv = [], idx = [], bord = new Uint8Array(S * S);
  for (let b = 0; b < S; b++) for (let a = 0; a < S; a++) {
    const i = b * S + a; let u = a, v = b, h = 0;
    if (dist[i]) { const q = Math.min(1, dist[i] / (max * e)); h = t * Math.sqrt(1 - (1 - q) ** 2) * (1 + grain * ((d[(b * F + a) * Z * 4 + 1] / 255) - 0.55) * 2); }
    else {
      // Un sommet juste dehors est ramené sur le contour exact de la photo : la silhouette reste nette.
      let n = 0, sa = 0, sb = 0;
      for (let y = -1; y < 2; y++) for (let z = -1; z < 2; z++) if (a + z >= 0 && a + z < S && b + y >= 0 && b + y < S && dist[(b + y) * S + a + z]) { n++; sa += a + z; sb += b + y; }
      if (n) { bord[i] = 1; let bas = 0, haut = 1; for (let r = 0; r < 6; r++) { const m = (bas + haut) / 2; if (opaque(a + (sa / n - a) * m, b + (sb / n - b) * m)) haut = m; else bas = m; } u = a + (sa / n - a) * haut; v = b + (sb / n - b) * haut; }
    }
    pos.push((u / M - 0.5) * L, h, (v / M - 0.5) * P); uv.push(u / M, 1 - v / M);
  }
  const face = (p, q, r) => { if ((dist[p] || bord[p]) && (dist[q] || bord[q]) && (dist[r] || bord[r]) && (dist[p] || dist[q] || dist[r])) idx.push(p, q, r); };
  for (let b = 0; b < M; b++) for (let a = 0; a < M; a++) { const i = b * S + a; face(i, i + S, i + 1); face(i + 1, i + S, i + S + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export async function creerScene(hote, { reduit, surChoix, surPoser, surCadre }) {
  const rendu = new THREE.WebGLRenderer({ antialias: true, powerPreference: "low-power" });
  rendu.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  rendu.shadowMap.enabled = true; rendu.shadowMap.type = THREE.PCFShadowMap;
  const el = rendu.domElement; el.setAttribute("aria-hidden", "true");
  const texture = (img) => { const t = new THREE.Texture(img); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; };
  const noms = [...new Set(Object.values(FORMES).flatMap((f) => f.photos))];
  const [imgTable, ...imgs] = await Promise.all(["table", ...noms].map((n) => image(`photos/${n}.webp`)));
  await document.fonts?.load('700 60px "Bricolage"').catch(() => {});
  const photos = Object.fromEntries(noms.map((n, i) => [n, imgs[i]]));

  const monde = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOCALE, 1, 1, 200);
  const ciel = new THREE.HemisphereLight(0xffffff, 0xf0e2cc, 1.75), soleil = new THREE.DirectionalLight(0xfff0d9, 1.9);
  soleil.position.set(-9, 15, -7); soleil.castShadow = true; soleil.shadow.mapSize.set(2048, 2048); soleil.shadow.bias = -0.0005; soleil.shadow.normalBias = 0.04; soleil.shadow.radius = 4;
  Object.assign(soleil.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, near: 1, far: 45 });
  monde.add(ciel, soleil);

  /* ---- Table et assiette ---- */
  const bois = texture(imgTable); bois.wrapS = THREE.RepeatWrapping; bois.wrapT = THREE.MirroredRepeatWrapping; bois.repeat.set(7, 6.2);
  const table = new THREE.Mesh(new THREE.PlaneGeometry(126, 126), new THREE.MeshLambertMaterial({ map: bois })); table.rotation.x = -Math.PI / 2; table.position.set(4, -0.28, 0); table.receiveShadow = true; monde.add(table);
  const faience = new THREE.MeshStandardMaterial({ color: "#f8f5ee", roughness: 0.35, side: THREE.DoubleSide });
  const profil = [[0, 0], [4.4, 0], [4.7, 0.06], [5, 0.22], [5.3, 0.4], [6.4, 0.62], [6.52, 0.6], [6.48, 0.5], [5.2, 0.18], [4.6, -0.2], [3.4, -0.26], [0, -0.22]];
  const assiette = new THREE.Mesh(new THREE.LatheGeometry(profil.map(([x, y]) => new THREE.Vector2(x, y)), 128), faience);
  assiette.receiveShadow = true; monde.add(assiette);
  // L'ombre de l'assiette sur la table vient d'un disque invisible, pour que la faïence ne s'ombre pas elle-même.
  const ombre = new THREE.Mesh(new THREE.CylinderGeometry(6.45, 5, 0.12, 64), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); ombre.position.y = -0.1; ombre.castShadow = true; monde.add(ombre);
  // Le bord porte les mots : une bande droite, courbée par ses coordonnées de texture.
  const toile = document.createElement("canvas"); toile.width = 4096; toile.height = 104;
  const xm = toile.getContext("2d"), texMots = new THREE.CanvasTexture(toile); texMots.colorSpace = THREE.SRGBColorSpace; texMots.anisotropy = 8;
  {
    const S = 180, pos = [], uv = [], idx = [];
    for (let i = 0; i <= S; i++) { const a = -(i / S) * TAU - Math.PI / 2; for (const [r, v] of [[5.4, 1], [6.16, 0]]) { pos.push(Math.cos(a) * r, relief(r) + 0.025, Math.sin(a) * r); uv.push(i / S, v); } if (i < S) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    monde.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: texMots, transparent: true, side: THREE.DoubleSide })));
  }
  // Jauges en relief : un arc plein vaut la cible du jour.
  const SEG = 120, TOUR = 8;
  const jauges = Object.entries(ARCS).map(([cle, centre]) => {
    const courbe = new THREE.Curve(); courbe.getPoint = (t, v = new THREE.Vector3()) => { const a = (centre + LARGE / 2 - t * LARGE) * RAD; return v.set(Math.cos(a) * 6.42, 0.68, Math.sin(a) * 6.42); };
    const g = new THREE.TubeGeometry(courbe, SEG, 0.14, TOUR), mat = new THREE.MeshStandardMaterial({ color: COULEURS[cle], roughness: 0.4 });
    const rail = new THREE.Mesh(new THREE.TubeGeometry(courbe, SEG, 0.05, 6), new THREE.MeshLambertMaterial({ color: "#cfc6b4" })), plein = new THREE.Mesh(g, mat), bille = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), mat);
    plein.castShadow = bille.castShadow = true; monde.add(rail, plein, bille);
    return { cle, centre, courbe, g, bille, part: 0, but: 0, texte: "" };
  });

  /* ---- Aliments ---- */
  const lots = Object.fromEntries(Object.entries(FORMES).map(([id, f]) => {
    const V = f.photos.length, max = Math.ceil(2600 / f.g / V) * V, gris = { value: 0 };
    const meshes = f.photos.map((n) => {
      const mat = new THREE.MeshStandardMaterial({ map: texture(photos[n]), roughness: 0.72, side: THREE.DoubleSide });
      mat.onBeforeCompile = (s) => {
        s.uniforms.uGris = gris;
        s.fragmentShader = "uniform float uGris;\n" + s.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(.3,.59,.11)) * .45 + .3), uGris);");
      };
      const m = new THREE.InstancedMesh(gonfler(photos[n], f), mat, max / V); m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.count = 0; monde.add(m); return m;
    });
    const F = () => new Float32Array(max * 3), l = { id, f, V, max, gris, meshes, nb: 0, vus: 0, p: F(), a: F(), b: F(), c: F(), rang: new Float32Array(max), vy: new Float32Array(max), attente: new Float32Array(max), mode: new Uint8Array(max), taille: new Float32Array(max), tb: new Float32Array(max), quat: [], leve: 0, leveBut: 0, grisBut: 0, dans: false, sommet: 0, cx: 0, cz: 0, place: null };
    const E = new THREE.Euler(), penche = f.e < 0.3 ? 0.2 : 0.12;
    for (let i = 0; i < max; i++) {
      l.quat.push(new THREE.Quaternion().setFromEuler(E.set((hasard(i, 1) - 0.5) * 2 * penche, hasard(i + f.g, 2) * TAU, (hasard(i, 3) - 0.5) * 2 * penche)));
      const r = i ? Math.min(1.15, f.l * 0.42 * Math.sqrt(i)) : 0, w = i * 2.4; l.c.set([Math.cos(w) * r, Math.min(1.1, i * f.t * 0.3), Math.sin(w) * r], i * 3);
    }
    return [id, l];
  }));

  const haut = new Float32Array(N * N), aQui = new Array(N * N).fill(null), socle = new Float32Array(N * N);
  for (let i = 0; i < N * N; i++) socle[i] = relief(Math.hypot(((i % N) + 0.5) * CASE - DEMI, (((i / N) | 0) + 0.5) * CASE - DEMI));
  const versCase = (v) => Math.max(0, Math.min(N - 1, Math.floor((v + DEMI) / CASE)));
  /** Range les morceaux par quartiers ; chacun cherche l'endroit le plus bas de l'assiette. */
  function ranger(quartiers, cle, R, relever) {
    haut.set(socle); if (relever) aQui.fill(null);
    for (const { l, debut, ouvert } of quartiers) {
      const { f } = l, ro = f.l * 0.42, am = debut + ouvert / 2, rm = ouvert > 5 ? 0 : R * 0.58, cx = Math.cos(am) * rm, cz = Math.sin(am) * rm;
      const marge = Math.min(ouvert * 0.36, (ro * 0.7) / Math.max(rm, 1)), cases = Math.max(0, Math.round((ro * 0.75) / CASE)), pas = Math.max(1, cases >> 1), rMax = Math.max(0.4, R - ro * 0.75);
      let sommet = 0;
      for (let n = 0; n < l.nb; n++) {
        let mieux = Infinity, bx = 0, bz = 0, by = 0;
        for (let k = 0; k < (f.l < 0.8 ? 8 : 16); k++) {
          const a = debut + marge + hasard(n, 20 + k) * (ouvert - 2 * marge), r = Math.sqrt(0.04 + 0.96 * hasard(n, 50 + k)) * rMax, x = Math.cos(a) * r, z = Math.sin(a) * r, i0 = versCase(x), j0 = versCase(z);
          let y = 0, somme = 0, nb = 0;
          for (let j = j0 - cases; j <= j0 + cases; j += pas) for (let i = i0 - cases; i <= i0 + cases; i += pas) if (i >= 0 && j >= 0 && i < N && j < N) { const v = haut[j * N + i]; y = Math.max(y, v); somme += v; nb++; }
          y = y * 0.6 + (somme / nb) * 0.4;
          const note = y + 0.1 * Math.hypot(x - cx, z - cz);
          if (note < mieux) { mieux = note; bx = x; bz = z; by = y; }
        }
        const i0 = versCase(bx), j0 = versCase(bz), sur = by + f.t * 0.72 * l.tb[n];
        for (let j = Math.max(0, j0 - cases); j <= Math.min(N - 1, j0 + cases); j++) for (let i = Math.max(0, i0 - cases); i <= Math.min(N - 1, i0 + cases); i++) if ((i - i0) ** 2 + (j - j0) ** 2 <= cases * cases + 1) { const c = j * N + i; haut[c] = Math.max(haut[c], sur); if (relever) aQui[c] = l; }
        cle(l).set([bx, by + 0.03, bz], n * 3); sommet = Math.max(sommet, sur);
      }
      if (relever) { l.cx = cx; l.cz = cz; l.sommet = sommet; }
    }
  }
  const poids = (g) => Math.pow(g, 0.7) + 14;

  let retard = 0.14, hautPose = null, places = [], large = { g: -6.7, d: 6.7, h: -6.7, b: 6.9 };
  /** portions : [{ id, g, dans, famille }], dans l'ordre d'affichage. */
  function servir(portions, lent) {
    retard = lent ? 0.13 : 0.02;
    for (const p of portions) {
      const l = lots[p.id], q = p.g / l.f.g, nb = Math.min(l.max, Math.max(1, Math.ceil(q - 0.08))), rang = portions.indexOf(p);
      l.dans = p.dans; l.famille = p.famille; l.g = p.g;
      for (let n = 0; n < nb; n++) {
        l.tb[n] = n === nb - 1 ? Math.max(0.5, Math.min(1.1, Math.cbrt(q - nb + 1))) : 1;
        if (!l.mode[n] || l.mode[n] === 3) { l.mode[n] = 1; l.vy[n] = 0; l.taille[n] = l.tb[n]; l.attente[n] = reduit ? 0 : rang * retard + (n / nb) * 0.5; l.p[n * 3 + 1] = -99; }
      }
      for (let n = nb; n < l.nb; n++) if (l.mode[n]) { l.mode[n] = 3; l.vy[n] = 3; }
      l.nb = nb; l.vus = Math.max(l.vus, nb);
    }
    const dedans = portions.filter((p) => p.dans), total = dedans.reduce((s, p) => s + p.g, 0), R = Math.min(4.75, 3.1 + total / 1100), somme = dedans.reduce((s, p) => s + poids(p.g), 0);
    let a = Math.PI * 0.8;
    const q1 = dedans.map((p) => { const ouvert = (poids(p.g) / somme) * TAU, r = { l: lots[p.id], debut: a, ouvert }; a += ouvert; return r; });
    const q2 = Object.entries(ARCS).flatMap(([fam, centre]) => { const m = dedans.filter((p) => p.famille === fam), s = m.reduce((t, p) => t + poids(p.g), 0); let b = (centre - 50) * RAD; return m.map((p) => { const ouvert = (poids(p.g) / s) * 100 * RAD, r = { l: lots[p.id], debut: b, ouvert }; b += ouvert; return r; }); });
    ranger(q2, (l) => l.b, 4.75, false); ranger(q1, (l) => l.a, R, true); hautPose = haut.slice();
    // Ordre d'arrivée des morceaux pendant le récit du calcul.
    for (const { l } of q1) for (let n = 0; n < l.nb; n++) l.rang[n] = (hasard(n + l.f.g, 7) * 0.35 + (n + 0.5) / l.nb * 0.65);
    poserAutour(portions.filter((p) => !p.dans).map((p) => lots[p.id])); lever(); demander();
  }
  function poserAutour(dehors) {
    const portrait = cadre.l < cadre.h * 1.05, par = portrait ? 5 : Math.max(4, Math.ceil(dehors.length / 3)), pas = portrait ? 2.62 : Math.min(3.1, 13 / par);
    places = dehors.map((l, i) => { const k = i % par, r = (i / par) | 0, dansRang = Math.min(par, dehors.length - r * par), o = (k - (dansRang - 1) / 2) * pas; l.place = portrait ? { x: o, z: 8.2 + r * 2.6 } : { x: 8.5 + r * 3, z: o }; return l; });
    const rangs = Math.ceil(dehors.length / par);
    large = { g: -6.7, h: -6.7, d: portrait ? 6.7 : 6.9 + rangs * 3, b: portrait ? 6.9 + rangs * 2.6 : 6.9 };
  }

  function ecrire() {
    xm.clearRect(0, 0, 4096, 104); xm.textAlign = "center"; xm.textBaseline = "middle"; xm.fillStyle = "#2b2521"; xm.font = '700 70px "Bricolage", system-ui, sans-serif';
    for (const j of jauges) { const u = ((((-j.centre - 90) % 360) + 360) % 360) / 360; for (const d of [-1, 0, 1]) xm.fillText(j.texte, (u + d) * 4096, 54); }
    texMots.needsUpdate = true;
  }

  /* ---- Récit : tout ce que le défilement commande ---- */
  const recit = { servi: 1, tri: 0, hauteur: 74, plein: 0 };
  let cadre = { l: 1, h: 1, g: 0, d: 0, t: 0, b: 0 }, visible = true, trame = 0, avant = 0, choisi = null, survol = null, tenu = null, parts = null, defile = false;
  const cam = { cx: 0, cy: 0, u: 0, x: 0, z: 0, h: 74, vx: 0, vy: 0, px: 0, py: 0 };
  function dimensionner() {
    const { clientWidth: l, clientHeight: h } = hote; if (!l || !h) return;
    if (l !== cadre.l || h !== cadre.h) { cadre.l = l; cadre.h = h; rendu.setSize(l, h, false); camera.aspect = l / h; poserAutour(places); }
    demander();
  }
  const M = new THREE.Matrix4(), P = new THREE.Vector3(), E = new THREE.Vector3(), CACHE = new THREE.Matrix4().makeScale(0, 0, 0);
  function dessiner(t) {
    trame = 0;
    const dt = Math.min(0.04, (t - avant) / 1000 || 0.016), k = reduit ? 1 : 1 - Math.exp(-dt * 7), kv = reduit ? 1 : 1 - Math.exp(-dt * (defile ? 16 : 8)); avant = t;
    let bouge = false;
    const vers = (o, c, but, seuil = 0.002, kk = k) => { const e = but - o[c]; if (Math.abs(e) < seuil) o[c] = but; else { o[c] += e * kk; bouge = true; } };
    for (const l of Object.values(lots)) {
      vers(l, "leve", l.leveBut); vers(l.gris, "value", l.grisBut);
      const { p, mode, V } = l, enMain = tenu?.l === l && tenu.actif;
      for (let n = 0; n < l.vus; n++) {
        const i = n * 3, m = l.meshes[n % V], j = (n / V) | 0;
        if (!mode[n]) { m.setMatrixAt(j, CACHE); continue; }
        let x, y, z;
        if (enMain) { x = tenu.x + l.c[i]; y = 2 + l.c[i + 1]; z = tenu.z + l.c[i + 2]; }
        else if (l.dans) {
          const s = doux(borne((recit.servi * 1.12 - l.rang[n]) / 0.12)), e = recit.tri, arc = Math.sin(e * Math.PI) * 1.4;
          x = mix(l.a[i], l.b[i], e); y = mix(l.a[i + 1], l.b[i + 1], e) + arc * (0.4 + hasard(n, 8)) + l.leve; z = mix(l.a[i + 2], l.b[i + 2], e);
          if (s < 1) { const w = Math.atan2(z, x); x += Math.cos(w) * (1 - s) * 22; z += Math.sin(w) * (1 - s) * 22; y += Math.sin(s * Math.PI) * 3; }
        } else { const o = l.place ?? { x: 0, z: 0 }, s = recit.plein * 24; x = o.x + l.c[i] * 0.75 + (cadre.l < cadre.h * 1.05 ? 0 : s); y = l.c[i + 1] - 0.24 + l.leve; z = o.z + l.c[i + 2] * 0.75 + (cadre.l < cadre.h * 1.05 ? s : 0); }
        if (mode[n] === 1) {
          if (reduit) { p[i] = x; p[i + 1] = y; p[i + 2] = z; mode[n] = 2; } else {
            bouge = true;
            if (l.attente[n] > 0) { l.attente[n] -= dt; m.setMatrixAt(j, CACHE); continue; }
            if (p[i + 1] < -50) { p[i] = x; p[i + 1] = 11; p[i + 2] = z; }
            l.vy[n] -= 46 * dt; p[i + 1] += l.vy[n] * dt; p[i] = x; p[i + 2] = z;
            if (p[i + 1] < y) { p[i + 1] = y; if (l.vy[n] < -5) l.vy[n] *= -0.2; else mode[n] = 2; }
          }
        } else if (mode[n] === 2) {
          const dx = x - p[i], dy = y - p[i + 1], dz = z - p[i + 2], loin = Math.hypot(dx, dz);
          if (loin + Math.abs(dy) > 0.004) { const q = enMain ? Math.min(1, kv * 1.6) : kv; p[i] += dx * q; p[i + 2] += dz * q; p[i + 1] += (dy + (defile || enMain ? 0 : Math.min(1.6, loin * 0.5))) * q; bouge = true; } else { p[i] = x; p[i + 1] = y; p[i + 2] = z; }
          vers(l.taille, n, l.tb[n]);
        } else {
          l.taille[n] -= dt * 3; p[i + 1] += dt * 4; bouge = true;
          if (reduit || l.taille[n] <= 0) { mode[n] = 0; m.setMatrixAt(j, CACHE); continue; }
        }
        const s = l.taille[n]; m.setMatrixAt(j, M.compose(P.set(p[i], p[i + 1], p[i + 2]), l.quat[n], E.set(s, s, s)));
      }
      while (l.vus > l.nb && !mode[l.vus - 1]) l.vus--;
      l.meshes.forEach((m, v) => { m.count = Math.max(0, Math.ceil((l.vus - v) / V)); m.instanceMatrix.needsUpdate = true; });
    }
    for (const j of jauges) { vers(j, "part", j.but * recit.servi, 0.002, kv); j.g.setDrawRange(0, Math.round(j.part * SEG) * TOUR * 6); j.courbe.getPoint(j.part, j.bille.position); }
    cadrer(vers, kv); rendu.render(monde, camera); surCadre(projeter);
    if (bouge) demander();
  }
  /** La caméra vise la partie de l'écran laissée libre par les textes. */
  function cadrer(vers, kv) {
    const { l, h, g, d, t, b } = cadre, e = recit.plein, z = mix(large.g, -6.8, e), y = mix(large.d, 6.8, e), n = mix(large.h, -6.7, e), s = mix(large.b, 6.7, e), sin = Math.sin(recit.hauteur * RAD), monte = Math.cos(recit.hauteur * RAD) * 4.5 * e;
    const u = Math.min((l - g - d) / (y - z), (h - t - b) / ((s - n) * sin + monte + 0.4)), premier = !cam.u;
    const but = { cx: (g + l - d) / 2, cy: (t + h - b) / 2 + (monte * u) / 2, u, x: (z + y) / 2, z: (n + s) / 2, h: recit.hauteur, vx: cam.px, vy: cam.py };
    for (const c in but) if (premier) cam[c] = but[c]; else vers(cam, c, but[c], c === "u" || c[0] === "c" ? 0.05 : 0.002, kv);
    const a = (cam.h - cam.vy * 3) * RAD, dist = h / 2 / Math.tan((FOCALE * RAD) / 2) / cam.u, w = cam.vx * 0.05;
    camera.position.set(cam.x + Math.sin(w) * dist, Math.sin(a) * dist, cam.z + Math.cos(a) * dist); camera.lookAt(cam.x, 0, cam.z);
    camera.setViewOffset(l, h, l / 2 - cam.cx, h / 2 - cam.cy, l, h); camera.updateMatrixWorld();
  }
  const demander = () => { if (!trame && visible && !document.hidden) trame = requestAnimationFrame(dessiner); };
  function projeter(id) {
    const l = lots[id]; if (!l) return null;
    if (tenu?.l === l && tenu.actif) P.set(tenu.x, 3, tenu.z); else if (l.dans) P.set(l.cx, l.sommet + l.leve + 0.2, l.cz); else P.set(l.place?.x ?? 0, 0.9, l.place?.z ?? 0);
    P.project(camera); return { x: ((P.x + 1) / 2) * cadre.l, y: ((1 - P.y) / 2) * cadre.h };
  }

  /* ---- Gestes : prendre un aliment et le poser ailleurs ---- */
  const rayon = new THREE.Raycaster(), point = new THREE.Vector2();
  function vise(e, y0 = 0) {
    const r = el.getBoundingClientRect(); point.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2); rayon.setFromCamera(point, camera);
    const { origin: o, direction: d } = rayon.ray, s = (y0 - o.y) / d.y; return { x: o.x + d.x * s, z: o.z + d.z * s };
  }
  function trouver(e) {
    if (recit.plein > 0.05 || !hautPose) return null;
    for (let y = 4.5; y > 0; y -= 0.08) { const { x, z } = vise(e, y); if (Math.abs(x) < DEMI && Math.abs(z) < DEMI) { const c = versCase(z) * N + versCase(x); if (aQui[c] && y <= hautPose[c]) return aQui[c]; } }
    const s = vise(e); return places.find((l) => Math.hypot(l.place.x - s.x, l.place.z - s.z) < 1.4) ?? null;
  }
  el.addEventListener("pointerdown", (e) => { if (e.button) return; const l = trouver(e); if (!l) return;
    tenu = { l, x0: e.clientX, y0: e.clientY, actif: false, doigt: e.pointerType === "touch", ...vise(e, 1) };
    // Au doigt, il faut maintenir : un simple glissement continue de faire défiler la page.
    if (tenu.doigt) { const t = tenu; setTimeout(() => { if (tenu === t) { t.actif = true; navigator.vibrate?.(12); lever(); demander(); } }, 260); }
  });
  el.addEventListener("touchmove", (e) => { if (tenu?.actif && e.cancelable) e.preventDefault(); }, { passive: false });
  el.addEventListener("contextmenu", (e) => { if (tenu) e.preventDefault(); });
  addEventListener("pointermove", (e) => {
    if (!tenu) return;
    if (!tenu.actif && !tenu.doigt && Math.hypot(e.clientX - tenu.x0, e.clientY - tenu.y0) > 7) { tenu.actif = true; el.style.cursor = "grabbing"; try { el.setPointerCapture(e.pointerId); } catch { /* pointeur déjà relâché */ } lever(); }
    if (tenu.actif) { Object.assign(tenu, vise(e, 1.5)); demander(); }
  });
  const lacher = (e) => {
    if (!tenu) return; const { l, actif, x, z } = tenu; tenu = null; el.style.cursor = "";
    if (e.type !== "pointerup") { demander(); return; }
    if (!actif) surChoix(l.id, l.dans); else { const dans = Math.hypot(x, z) < 6.6; if (dans !== l.dans) surPoser(l.id, dans); }
    lever(); demander();
  };
  addEventListener("pointerup", lacher); addEventListener("pointercancel", lacher);
  addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" || tenu || !visible) return;
    if (!reduit) { cam.px = (e.clientX / innerWidth) * 2 - 1; cam.py = 1 - (e.clientY / innerHeight) * 2; }
    const l = e.target === el ? trouver(e) : null; if (l?.id !== survol) { survol = l?.id ?? null; el.style.cursor = l ? "grab" : ""; lever(); }
    demander();
  });
  function lever() {
    for (const l of Object.values(lots)) {
      if (parts && l.dans) { const v = parts[l.id] ?? 0; l.leveBut = v * 6; l.grisBut = borne((0.09 - v) / 0.06) * 0.9 * parts.force; }
      else { l.leveBut = l.id === choisi ? 0.6 : l.id === survol ? 0.25 : 0; l.grisBut = 0; }
    }
  }
  new ResizeObserver(dimensionner).observe(hote);
  new IntersectionObserver(([e]) => { visible = e.isIntersecting; demander(); }).observe(hote);
  document.addEventListener("visibilitychange", demander);
  hote.append(el); dimensionner();

  return {
    servir,
    mesurer(macros) { for (const j of jauges) { const [v, c, texte] = macros[j.cle]; j.but = Math.min(1, v / c); j.texte = texte; } ecrire(); demander(); },
    choisir(id) { choisi = id; lever(); demander(); },
    survole: () => (tenu?.actif ? tenu.l.id : survol),
    marges(m) { Object.assign(cadre, m); demander(); },
    /** servi, tri, plein : 0…1 ; hauteur : degrés ; parts : { id: 0…1, force } ou null. */
    raconter(r) { defile = true; clearTimeout(raconter.fin); raconter.fin = setTimeout(() => { defile = false; }, 180); parts = r.parts; Object.assign(recit, { servi: r.servi, tri: r.tri, plein: r.plein, hauteur: r.hauteur }); if (r.plein > 0.05) survol = null; lever(); demander(); },
    theme(sombre) { ciel.intensity = sombre ? 0.85 : 1.75; soleil.intensity = sombre ? 1.7 : 1.9; table.material.color.set(sombre ? "#a08a78" : "#ffffff"); demander(); },
  };
  function raconter() {}
}
