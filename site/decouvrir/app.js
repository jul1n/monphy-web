import { ALIMENTS, DEPART, NUTRIMENTS } from "./aliments.js";
import { apport, besoins, equilibrer, etat, lignes, totaux } from "./calcul.js";

const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
const nf = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 }), n1 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }), n3 = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 });
const reduit = matchMedia("(prefers-reduced-motion: reduce)").matches;
const NOMS = { saumon_cru: "Saumon", oeuf_entier: "Œufs", riz_basmati_cuit: "Riz basmati", lentilles_cuites: "Lentilles", patate_douce_cuite: "Patate douce", brocoli_cuit: "Brocoli", avocat: "Avocat", kiwi: "Kiwi", amandes: "Amandes", pain_complet: "Pain complet", orange: "Orange", fraise: "Fraises", banane: "Banane", comte: "Comté" };
const VIGNETTES = { saumon_cru: "saumon", oeuf_entier: "oeuf1", riz_basmati_cuit: "riz", lentilles_cuites: "lentilles", patate_douce_cuite: "patate2", brocoli_cuit: "brocoli1", amandes: "amande3", pain_complet: "pain", comte: "comte2" };
// Les six niveaux d'activité de l'application.
const ACTIVITES = [[1, "Repos complet"], [1.2, "Bureau, peu d’exercice"], [1.375, "Sport léger, 3 à 5 jours"], [1.55, "Sport modéré, 3 à 5 jours"], [1.725, "Sport intense, 6 à 7 jours"], [1.9, "Athlète, travail physique"]];
const MACROS = { proteines: "Protéines", glucides: "Glucides", lipides: "Lipides" }, KCAL = { proteines: 4, glucides: 4, lipides: 9 };
const famille = (a) => Object.keys(MACROS).reduce((m, k) => (a[k] * KCAL[k] > a[m] * KCAL[m] ? k : m));

const profil = { poids: 68, taille: 172, age: 35, sexe: "femme", activite: 1.375, objectif: "maintien" };
const plats = ALIMENTS.map((a) => ({ a, dans: a.id in DEPART, ref: DEPART[a.id] ?? a.portion, g: DEPART[a.id] ?? a.portion }));
const plat = (id) => plats.find((p) => p.a.id === id);
let b, scene = null, choisi = null, dernier = {}, retire = null, minuterie = 0, montrees = null;

/* ---- Calcul ---- */
function reequilibrer() {
  const dedans = plats.filter((p) => p.dans);
  equilibrer(dedans.map((p) => ({ aliment: p.a, g: p.ref })), b).portions.forEach((r, i) => { dedans[i].g = r.g; });
  // Un aliment ramené à 0 g par une limite haute quitte l'assiette.
  for (const p of dedans) if (!p.g) { p.dans = false; p.g = p.ref; }
}
function changerProfil(cle, v) {
  profil[cle] = v;
  const maigre = profil.poids / (profil.taille / 100) ** 2 < 18.5;
  if (maigre && profil.objectif === "perte") profil.objectif = "maintien";
  $$('option[value="perte"],[data-objectif="perte"]').forEach((e) => { e.disabled = maigre; }); $("#note-perte").hidden = !maigre;
  b = besoins(profil); reequilibrer(); afficher();
}
function parts(cle) {
  const l = plats.filter((p) => p.dans).map((p) => [p.a.id, apport(p.a, cle) * p.g]), t = l.reduce((s, x) => s + x[1], 0);
  return { total: t, liste: l.map(([id, v]) => [id, t ? v / t : 0]).sort((x, y) => y[1] - x[1]) };
}

/* ---- Affichage ---- */
const texte = (s, v) => { const e = $(s); if (e.textContent !== v) e.textContent = v; };
const nomLigne = (cle) => (cle === "kcal" ? "Énergie" : MACROS[cle] ?? NUTRIMENTS[cle][0]);
const donnees = () => plats.map((p) => ({ id: p.a.id, g: p.g, dans: p.dans, famille: famille(p.a) }));
function afficher(lent) {
  const L = lignes(b), T = totaux(plats.filter((p) => p.dans).map((p) => ({ aliment: p.a, g: p.g })), L.map((l) => l.cle)), cible = (l) => (l.cle === "kcal" ? b.kcal.milieu : b.macros[l.cle] ?? l.min);
  const E = L.map((l) => ({ ...l, v: T[l.cle], c: cible(l), etat: etat(l, T[l.cle]) }));
  dernier = { T, E };
  texte("#kcal", nf.format(T.kcal)); texte("#kcal-cible", `kcal, cible ${nf.format(b.kcal.min)} à ${nf.format(b.kcal.max)}`);
  texte("#atteintes", `${E.filter((e) => e.etat === "ok").length} repères tenus sur ${E.length}`);
  const bas = E.filter((e) => e.etat === "bas" && !["sodium", "chloride"].includes(e.cle)).sort((x, y) => x.v / x.min - y.v / y.min)[0];
  let manque = "Aucun manque, hors sel.";
  if (bas) {
    const aide = plats.filter((p) => !p.dans).map((p) => [p, (apport(p.a, bas.cle) * p.ref) / bas.min]).sort((x, y) => y[1] - x[1])[0];
    manque = `Le plus bas : ${nomLigne(bas.cle)}, ${nf.format((bas.v / bas.min) * 100)} %.` + (aide?.[1] > 0.08 ? ` À essayer : ${NOMS[aide[0].a.id].toLowerCase()}.` : "");
  }
  texte("#manque", manque);
  for (const e of $$("[data-lie]")) if (e.value !== String(profil[e.dataset.lie])) e.value = profil[e.dataset.lie];
  texte("#v-poids", `${profil.poids} kg`); texte("#v-taille", `${profil.taille} cm`); texte("#v-age", `${profil.age} ans`);
  const na = ACTIVITES.findIndex(([v]) => v === profil.activite); $("#activite-2").value = na; $("#activite-2").setAttribute("aria-valuetext", ACTIVITES[na][1]); texte("#v-activite", ACTIVITES[na][1]);
  $$("[data-objectif]").forEach((e) => e.setAttribute("aria-pressed", String(e.dataset.objectif === profil.objectif)));
  const V = { repos: nf.format(b.repos), depense: `${nf.format(b.depense)} kcal`, facteur: n3.format(profil.activite), fourchette: `${nf.format(b.kcal.min)} à ${nf.format(b.kcal.max)} kcal` };
  for (const m in MACROS) V[m] = `${nf.format(T[m])} g sur ${nf.format(b.macros[m])}`;
  $$("[data-v]").forEach((e) => { e.textContent = V[e.dataset.v] + (e.dataset.v === "repos" && e.tagName === "STRONG" ? " kcal" : ""); });
  texte("#formule", `10 × ${profil.poids} kg + 6,25 × ${profil.taille} cm − 5 × ${profil.age} ans ${profil.sexe === "homme" ? "+ 5" : "− 161"}`);
  $$("#garde button").forEach((e) => e.setAttribute("aria-pressed", String(plat(e.dataset.id).dans)));
  E.forEach((e, i) => {
    const li = $("#barres").children[i], u = e.cle === "kcal" ? "kcal" : e.cle in MACROS ? "g" : NUTRIMENTS[e.cle][1], f = e.c < 20 ? n1 : nf;
    li.className = e.etat; li.style.setProperty("--n", Math.min(100, (e.v / e.c) * 50));
    li.querySelector("b").textContent = `${f.format(e.v)} / ${f.format(e.c)} ${u}`; li.querySelector("small").textContent = { bas: "sous la cible", ok: "tenu", haut: "au-dessus" }[e.etat];
  });
  afficherCarte(); raconterQui();
  scene?.servir(donnees(), lent);
  scene?.mesurer(Object.fromEntries(Object.keys(MACROS).map((m) => [m, [T[m], b.macros[m], `${MACROS[m]}  ${nf.format(T[m])} g sur ${nf.format(b.macros[m])}`]])));
  defiler();
}
function afficherCarte() {
  const p = choisi && plat(choisi); $("#carte").hidden = !p; if (!p) return;
  texte("#carte-nom", p.a.nom); texte("#carte-g", `${nf.format(p.g)} g`); texte("#basculer", p.dans ? "Sortir" : "Poser");
  texte("#carte-valeurs", `Pour 100 g : ${nf.format(p.a.kcal)} kcal, protéines ${n1.format(p.a.proteines)} g, glucides ${n1.format(p.a.glucides)} g, lipides ${n1.format(p.a.lipides)} g. Fiche Ciqual ${p.a.ciqual}.`);
  $("#moins").disabled = p.g <= p.a.pas; $("#moins").setAttribute("aria-label", `Moins de ${NOMS[p.a.id].toLowerCase()}`); $("#plus").setAttribute("aria-label", `Plus de ${NOMS[p.a.id].toLowerCase()}`);
}
function raconterQui() {
  for (const c of $$("[data-nutriment]")) {
    const cle = c.dataset.nutriment, { total, liste } = parts(cle), [n, u] = NUTRIMENTS[cle], f = b.micros[cle] < 20 ? n1 : nf, tete = liste.slice(0, 3).filter((x) => x[1] >= 0.05);
    c.querySelector(".qui").textContent = tete.length ? `${tete.map(([id, v]) => `${NOMS[id]} ${nf.format(v * 100)} %`).join(", ")}. Total : ${f.format(total)} ${u} pour une cible de ${f.format(b.micros[cle])}.` : `${n} : rien dans l’assiette n’en apporte.`;
  }
  const h = parts("vitD").liste[0], e = $("#retirer-haut"), p = retire && plat(retire), remettre = p && !p.dans;
  e.disabled = !remettre && !(h?.[1] > 0); e.textContent = remettre ? `Remettre : ${NOMS[retire].toLowerCase()}` : h ? `Retirer : ${NOMS[h[0]].toLowerCase()}` : "Assiette vide";
}
const dire = (t) => { clearTimeout(minuterie); minuterie = setTimeout(() => { $("#annonce").textContent = t; }, 250); };
const bilan = () => `${nf.format(dernier.T.kcal)} kilocalories, ${$("#atteintes").textContent}.`;
function poser(id, dans) {
  const p = plat(id), avant = dernier.T; p.dans = dans; if (!dans && choisi === id) choisir(null);
  afficher(); dire(`${NOMS[id]} ${dans ? "dans l’assiette" : "hors de l’assiette"} : ${nf.format(dernier.T.kcal - avant.kcal)} kilocalories, ${nf.format(dernier.T.proteines - avant.proteines)} g de protéines. ${bilan()}`);
}
function choisir(id) { choisi = id; scene?.choisir(id); afficherCarte(); }

/* ---- Récit : l'avancée dépend seulement de la position dans la page ---- */
const etapes = $$(".etape"), LIBRE = etapes.length - 1, borne = (v) => Math.max(0, Math.min(1, v));
function defiler() {
  const H = innerHeight, W = innerWidth, etroit = W <= 900, ancre = etroit ? 0.8 : 0.5;
  const y = etapes.map((e) => { const r = (etroit ? e.firstElementChild : e).getBoundingClientRect(); return r.top + r.height / 2 - H * ancre; });
  let u;
  if (y[0] > 0) u = -Math.min(1, y[0] / (H * 0.85)); else { u = LIBRE; for (let i = 1; i <= LIBRE; i++) if (y[i] > 0) { u = i - y[i] / (y[i] - y[i - 1]); break; } }
  // Un palier autour de chaque étape laisse le temps de lire.
  const i = Math.floor(u), t = borne((u - i - 0.22) / 0.56); u = reduit ? Math.round(u) : i + t * t * (3 - 2 * t);
  if (!scene) return;
  const max = Math.max(b.kcal.milieu, b.depense), clef = (l) => { const k = Math.max(0, Math.min(l.length - 1, u + 1)), j = Math.min(l.length - 2, Math.floor(k)); return l[j] + (l[j + 1] - l[j]) * (k - j); };
  const plein = borne(u + 1), penche = borne(u - 3);
  let p = null;
  if (u > 3) {
    const k = Math.min(LIBRE, u), j = Math.floor(k), g = k - j, lire = (n) => (n < 4 ? {} : Object.fromEntries(parts(etapes[n].firstElementChild.dataset.nutriment).liste)), A = lire(j), B = g ? lire(j + 1) : A;
    p = { force: penche }; for (const { a } of plats) p[a.id] = (A[a.id] ?? 0) * (1 - g) + (B[a.id] ?? 0) * g;
  }
  scene.raconter({ plein, servi: clef([1, b.repos / max, b.depense / max, b.kcal.milieu / max, 1, 1]), tri: clef([0, 0, 0, 0, 1, 0]), hauteur: 74 - penche * 42, parts: p });
  if (u > -0.5) {
    const droite = u > 3.5, papier = etapes[Math.max(0, Math.min(LIBRE, Math.round(u)))].firstElementChild;
    scene.marges(etroit ? { g: 6, d: 6, t: 58, b: Math.min(H * 0.5, papier.offsetHeight + 22) } : { g: droite ? 20 : W * 0.39, d: droite ? W * 0.39 : 20, t: 66, b: 20 });
  } else { const F = $("#fiche"), K = $("#ticket"); scene.marges(etroit ? { g: 4, d: 4, t: F.offsetTop + F.offsetHeight + 4, b: H - K.offsetTop + 4 } : { g: F.offsetLeft + F.offsetWidth + 10, d: 16, t: 62, b: $("#pupitre").offsetHeight + 24 }); }
  montrees = p ? Object.entries(p).filter(([id, v]) => id !== "force" && v >= 0.08).sort((x, z) => z[1] - x[1]).slice(0, 5) : null;
}
const bulles = Array.from({ length: 5 }, () => { const e = document.createElement("b"); e.hidden = true; $("#etiquettes").append(e); return e; });
function etiqueter(projeter) {
  const l = montrees ?? [...new Set([scene?.survole(), choisi])].filter(Boolean).map((id) => [id]);
  bulles.forEach((e, i) => {
    const x = l[i], q = x && projeter(x[0]); e.hidden = !q; if (!q) return;
    const t = x.length > 1 ? `${NOMS[x[0]]} ${nf.format(x[1] * 100)} %` : `${NOMS[x[0]]}, ${nf.format(plat(x[0]).g)} g`; if (e.textContent !== t) e.textContent = t;
    const w = e.offsetWidth / 2; e.style.transform = `translate(${Math.max(w + 4, Math.min(innerWidth - w - 4, q.x)) - w}px,${Math.max(60, q.y - 34)}px)`;
  });
}

/* ---- Commandes ---- */
$('[data-lie="activite"]').append(...ACTIVITES.map(([v, t]) => new Option(t, v)));
$("#nutriment").append(...Object.entries(NUTRIMENTS).map(([k, [n]]) => new Option(n, k))); $("#nutriment").value = "calcium";
$("#garde").append(...plats.map(({ a }) => { const e = document.createElement("button"); e.type = "button"; e.dataset.id = a.id; const i = new Image(28, 28); i.alt = ""; i.src = `photos/${VIGNETTES[a.id] ?? a.id}.webp`; e.append(i, NOMS[a.id]); e.onclick = () => poser(a.id, !plat(a.id).dans); return e; }));
$("#barres").append(...["kcal", ...Object.keys(MACROS), ...Object.keys(besoins(profil).micros)].map((c) => { const li = document.createElement("li"); li.innerHTML = "<div><span></span><b></b></div><i></i><small></small>"; li.querySelector("span").textContent = nomLigne(c); return li; }));
for (const e of $$("[data-lie]")) e.addEventListener("input", () => { changerProfil(e.dataset.lie, ["sexe", "objectif"].includes(e.dataset.lie) ? e.value : +e.value); dire(bilan()); });
$("#activite-2").addEventListener("input", (e) => { changerProfil("activite", ACTIVITES[+e.target.value][0]); dire(bilan()); });
$$("[data-objectif]").forEach((e) => e.addEventListener("click", () => { changerProfil("objectif", e.dataset.objectif); dire(bilan()); }));
$("#equilibrer").addEventListener("click", () => { reequilibrer(); afficher(); dire(`Portions équilibrées. ${bilan()}`); });
const doser = (s) => { const p = plat(choisi), pas = Math.max(p.a.pas, 10); p.g = Math.max(p.a.pas, Math.min(1200, p.g + s * pas)); afficher(); dire(`${NOMS[choisi]} : ${p.g} g. ${bilan()}`); };
$("#moins").onclick = () => doser(-1); $("#plus").onclick = () => doser(1); $("#carte-fermer").onclick = () => choisir(null);
$("#basculer").onclick = () => { const id = choisi, d = !plat(id).dans; poser(id, d); if (!d) $(`#garde [data-id="${id}"]`).focus({ preventScroll: true }); };
$("#nutriment").addEventListener("input", (e) => { $("#libre").dataset.nutriment = e.target.value; raconterQui(); defiler(); dire($("#libre .qui").textContent); });
$("#retirer-haut").onclick = () => { if (retire && !plat(retire).dans) { const id = retire; retire = null; poser(id, true); } else { retire = parts("vitD").liste[0][0]; poser(retire, false); } };
addEventListener("keydown", (e) => { if (e.key === "Escape" && choisi) choisir(null); });

const bouton = $("#theme"), racine = document.documentElement; bouton.hidden = false;
const theme = () => { const s = racine.dataset.theme === "sombre"; bouton.textContent = s ? "Thème clair" : "Thème sombre"; $('meta[name="theme-color"]').content = s ? "#171411" : "#f7f5f0"; scene?.theme(s); };
bouton.onclick = () => { const s = racine.dataset.theme !== "sombre"; if (s) racine.dataset.theme = "sombre"; else delete racine.dataset.theme; try { localStorage.setItem("monphy-decouvrir-theme", s ? "sombre" : "clair"); } catch { /* stockage refusé */ } theme(); };

if (matchMedia("(pointer: coarse)").matches) $(".geste").textContent = "Touchez un aliment pour sa fiche, maintenez-le pour le déplacer. MonPhy recompte tout.";
b = besoins(profil); reequilibrer(); afficher(); theme();
addEventListener("scroll", defiler, { passive: true }); addEventListener("resize", () => { defiler(); scene?.servir(donnees()); });
try {
  const { creerScene } = await import("./scene.js");
  scene = await creerScene($("#scene"), { reduit, surCadre: etiqueter, surPoser: poser, surChoix: (id, dans) => { if (dans) choisir(choisi === id ? null : id); else poser(id, true); } });
  $("#scene").classList.add("prete"); theme(); afficher(true);
} catch (e) {
  console.info("Table en 3D indisponible, image fixe :", e?.message ?? e);
  $(".geste").textContent = "La 3D n’est pas disponible ici et l’image reste fixe. Touchez un aliment ci-dessous pour le poser ou le retirer : les chiffres suivent.";
}
