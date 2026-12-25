// Les calculs de MonPhy, repris pour cette page. src/lib/decouvrir.test.ts vérifie qu'ils
// donnent les mêmes résultats que l'application (metabolism.ts, targets.ts, optimizer.ts).

/** Besoins du jour : équation de Mifflin-St Jeor, activité, objectif, puis macros et micros. */
export function besoins({ poids, taille, age, sexe, activite, objectif }) {
  const homme = sexe === "homme";
  const repos = Math.round(10 * poids + 6.25 * taille - 5 * age + (homme ? 5 : -161));
  const depense = Math.round(repos * activite);
  let min, max;
  if (objectif === "perte") {
    min = Math.max(repos + 50, Math.round(depense * 0.8)); // jamais sous le repos + 50 kcal
    max = Math.max(min, Math.round(depense * 0.85));
  } else if (objectif === "prise") {
    min = Math.round(depense * 1.05); max = Math.round(depense * 1.15);
  } else {
    min = Math.round(depense * 0.95); max = Math.round(depense * 1.05);
  }
  const kcal = (min + max) / 2;
  const maigre = poids * (homme ? 0.8 : 0.72);
  const proteines = Math.round((Math.round(poids * 2.2) + Math.round(maigre * 2.75)) / 2);
  return {
    repos, depense, kcal: { min, max, milieu: kcal },
    macros: {
      proteines,
      glucides: Math.max(0, Math.round((kcal * 0.65 - proteines * 4) / 4)),
      lipides: Math.round((kcal * 0.35) / 9),
    },
    micros: {
      calcium: 1000, magnesium: homme ? 410 : 315, iron: homme ? 8 : 18, zinc: homme ? 11 : 8,
      vitC: homme ? 90 : 75, vitD: 15, vitA: homme ? 900 : 700, b12: 2.4, ala: 2, epa: 250, dha: 250,
      omega6: 15, omega9: 20, potassium: homme ? 3400 : 2600, selenium: 55, vitB9: 400,
      vitB6: homme ? 1.7 : 1.3, vitE: 15, vitK: homme ? 120 : 90, iodine: 150, copper: 0.9,
      vitB1: homme ? 1.2 : 1.1, vitB2: homme ? 1.3 : 1.1, vitB3: homme ? 16 : 14, vitB5: 5,
      phosphorus: 700, manganese: homme ? 2.3 : 1.8, sodium: 1500, fiber: 30, chloride: 2300,
    },
  };
}

/** Limites hautes suivies par l'application, communes à tous les profils adultes. */
export const LIMITES = {
  calcium: 2500, magnesium: 800, iron: 45, zinc: 40, vitC: 2000, vitD: 100, vitA: 3000, selenium: 400,
  vitB9: 2000, vitB6: 25, vitE: 300, iodine: 600, copper: 10, vitB3: 500, phosphorus: 4000, manganese: 11,
  sodium: 2300,
};
const MACROS = ["proteines", "glucides", "lipides"];
const ECHELLE = { omega6: 1 / 1000, omega9: 1 / 1000 }; // saisis en mg, affichés en g

/** Apport pour 1 g d'aliment, dans l'unité affichée. */
export const apport = (a, cle) => cle === "kcal" || MACROS.includes(cle) ? a[cle] / 100 : ((a.micros[cle] ?? 0) / 100) * (ECHELLE[cle] ?? 1);

/** Totaux d'une assiette [{ aliment, g }]. */
export function totaux(assiette, cles) {
  const t = {};
  for (const c of cles) t[c] = assiette.reduce((s, { aliment, g }) => s + apport(aliment, c) * g, 0);
  return t;
}

/** Bornes de chaque ligne suivie : bande calorique, macros à ±10 %, cibles et limites des micros. */
export function lignes(b) {
  const l = [{ cle: "kcal", min: b.kcal.min, max: b.kcal.max }];
  for (const m of MACROS) l.push({ cle: m, min: 0.9 * b.macros[m], max: 1.1 * b.macros[m] });
  for (const [cle, min] of Object.entries(b.micros)) l.push({ cle, min, max: LIMITES[cle] ?? Infinity });
  return l;
}

/** Une ligne est atteinte à 2 % près, comme dans l'application. */
export const etat = (l, v) => (v < l.min * 0.98 ? "bas" : v > l.max * 1.02 ? "haut" : "ok");

/**
 * Portions du jour. Même modèle que le bouton « Optimiser » : chaque portion reste entre la moitié
 * et une fois et demie du menu de départ, par pas de 5 g ou par unité entière ; on s'écarte le
 * moins possible du menu et chaque cible manquée coûte cher. L'application le résout exactement
 * avec HiGHS ; ici une recherche locale suffit, pour rester instantanée.
 */
export function equilibrer(plan, b) {
  const rows = lignes(b), L = rows.length;
  const total = plan.reduce((s, p) => s + apport(p.aliment, "kcal") * p.g, 0);
  const facteur = total > 0 ? b.kcal.milieu / total : 1; // le menu est d'abord mis à l'échelle
  const u = plan.map(({ aliment, g }) => {
    const pas = aliment.pas, ref = Math.max(pas, Math.round((g * facteur) / pas) * pas);
    let bas = Math.ceil((0.5 * ref) / pas - 1e-9), haut = Math.floor((1.5 * ref) / pas + 1e-9);
    if (bas > haut) bas = haut = Math.max(1, Math.round(ref / pas));
    let cap = Infinity;
    for (const k in LIMITES) { const v = apport(aliment, k); if (v > 0) cap = Math.min(cap, LIMITES[k] / v); }
    const kCap = Math.floor(cap / pas + 1e-9);
    if (haut > kCap) { haut = kCap; bas = Math.min(bas, kCap); }
    return { aliment, pas, ref, bas, haut, k: Math.min(haut, Math.max(bas, Math.round(ref / pas))), den: Math.max(ref, aliment.portion), a: rows.map((r) => apport(aliment, r.cle) * pas) };
  });
  const v = new Float64Array(L);
  for (const x of u) for (let r = 0; r < L; r++) v[r] += x.a[r] * x.k;
  const cout = (r, t) => { const q = rows[r]; return t < q.min ? (100 * (q.min - t)) / q.min : t > q.max ? (100 * (t - q.max)) / q.max : 0; };
  const ecart = (x, k) => Math.abs(k * x.pas - x.ref) / x.den;
  /** Gain d'un déplacement de d pas sur x, et de e pas sur y. */
  const gain = (x, d, y, e) => {
    let g = ecart(x, x.k) - ecart(x, x.k + d) + (y ? ecart(y, y.k) - ecart(y, y.k + e) : 0);
    for (let r = 0; r < L; r++) g += cout(r, v[r]) - cout(r, v[r] + x.a[r] * d + (y ? y.a[r] * e : 0));
    return g;
  };
  const permis = (x, d) => x.k + d >= x.bas && x.k + d <= x.haut;
  const SAUTS = [1, -1, 2, -2, 5, -5, 12, -12];
  for (let tour = 0; tour < 200; tour++) {
    let mieux = 1e-7, coup = null;
    for (const x of u) for (const d of SAUTS) if (permis(x, d)) { const g = gain(x, d); if (g > mieux) { mieux = g; coup = [x, d]; } }
    if (!coup) for (let i = 0; i < u.length; i++) for (let j = 0; j < i; j++) for (const d of SAUTS) if (permis(u[i], d)) for (const e of SAUTS) if (permis(u[j], e)) { const g = gain(u[i], d, u[j], e); if (g > mieux) { mieux = g; coup = [u[i], d, u[j], e]; } }
    if (!coup) break;
    const [x, d, y, e] = coup;
    for (let r = 0; r < L; r++) v[r] += x.a[r] * d + (y ? y.a[r] * e : 0);
    x.k += d; if (y) y.k += e;
  }
  let score = 0;
  for (const x of u) score += ecart(x, x.k);
  for (let r = 0; r < L; r++) score += cout(r, v[r]);
  return { portions: u.map((x) => ({ aliment: x.aliment, g: x.k * x.pas })), references: u.map((x) => x.ref), score };
}
