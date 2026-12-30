// Consultation de la bibliothèque. Les données arrivent chiffrées et ne sont lisibles qu'avec le mot de passe choisi sur le PC.
const $ = s => document.querySelector(s), vue = $('#vue'), tete = $('#tete'), nav = $('#nav'), fiche = $('#fiche');
const h = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), N = s => (s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/œ/g, 'oe').replace(/[’]/g, "'");
const ST = { lu: 'Lu', encours: 'En cours', alire: 'À lire' }, tome = t => t ? 'T' + String(t).replace(/^\d(?!\d)/, '0$&') : '', fr = n => n.toLocaleString('fr'), an = () => String(new Date().getFullYear()), pl = (n, m) => `${fr(n)} ${m}${n > 1 ? 's' : ''}`;
let D, brut, F = { q: '', statut: '', genre: '', tri: 'auteur' }, S = { vue: 'livres' }, nb = 80, minuterie;
function dire(t) { const m = $('#msg'); m.textContent = t; m.classList.add('v'); clearTimeout(minuterie); minuterie = setTimeout(() => m.classList.remove('v'), 4000); }

// --- Clé et données gardées sur le téléphone ---
const base = () => new Promise((ok, ko) => { const r = indexedDB.open('bibliotheque-mobile', 1); r.onupgradeneeded = () => r.result.createObjectStore('c'); r.onsuccess = () => ok(r.result); r.onerror = () => ko(r.error); });
const ranger = async (k, v) => { const b = await base(); return new Promise((ok, ko) => { const t = b.transaction('c', 'readwrite'), s = t.objectStore('c'); v === undefined ? s.delete(k) : s.put(v, k); t.oncomplete = () => { b.close(); ok(); }; t.onerror = () => ko(t.error); }); };
const prendre = async k => { const b = await base(); return new Promise((ok, ko) => { const r = b.transaction('c').objectStore('c').get(k); r.onsuccess = () => { b.close(); ok(r.result); }; r.onerror = () => ko(r.error); }); };
const oct = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const deriver = async (mdp, p) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: oct(p.sel), iterations: p.tours }, await crypto.subtle.importKey('raw', new TextEncoder().encode(mdp.normalize('NFC').trim()), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
const lire = async (p, cle) => JSON.parse(await new Response(new Blob([await crypto.subtle.decrypt({ name: 'AES-GCM', iv: oct(p.iv) }, cle, oct(p.d))]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
async function telecharger() { const r = await fetch('donnees.json', { cache: 'no-cache' }); if (r.status === 404) return null; if (!r.ok) throw Error('réseau'); return r.json(); }

async function demarrer() {
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => { });
  const garde = await prendre('donnees').catch(() => null); if (garde && await ouvrir(garde)) return verifier();
  let p; try { p = await telecharger(); } catch { return garde ? porte(garde) : accueil('Pas de connexion', 'La première ouverture a besoin d\'internet. Connectez-vous, puis réessayez.', true); }
  if (!p) return accueil('Rien à afficher pour l\'instant', 'Sur le PC, ouvrez la bibliothèque, rubrique « Téléphone », et choisissez un mot de passe.', true);
  if (!await ouvrir(p)) porte(p);
}
async function ouvrir(p) { // vrai si la clé gardée convient
  const c = await prendre('cle').catch(() => null); if (!c || c.sel !== p.sel) return false;
  try { installer(await lire(p, c.cle), p); await ranger('donnees', p); return true; } catch { return false; }
}
let enVerif = 0;
async function verifier(dit) { // nouvelle version publiée ?
  if (enVerif && Date.now() - enVerif < 15000 && !dit) return; enVerif = Date.now();
  try { const p = await telecharger(); if (!p) return dit && dire('Aucune donnée publiée'); if (p.iv === brut.iv) return dit && dire('Déjà à jour'); if (await ouvrir(p)) dire('Bibliothèque mise à jour'); else porte(p, 'Le mot de passe a été changé sur le PC.'); } catch { if (dit) dire('Pas de connexion : vous consultez la dernière copie'); }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && D) verifier(); });
function cacher() { tete.hidden = nav.hidden = fiche.hidden = true; document.documentElement.style.overflow = ''; }
function accueil(t, x, b) { cacher(); vue.innerHTML = `<div class="porte"><h1>${h(t)}</h1><p>${h(x)}</p>${b ? '<button class="p" data-a="relancer">Réessayer</button>' : ''}</div>`; }
const voirMdp = (b, oui) => { b.parentNode.querySelector('input').type = oui ? 'text' : 'password'; b.setAttribute('aria-pressed', oui); b.setAttribute('aria-label', oui ? 'Masquer le mot de passe' : 'Afficher le mot de passe'); };
function porte(p, note = '') {
  cacher(); D = null; vue.innerHTML = `<form class="porte"><h1>Ma bibliothèque</h1><p>${h(note)} Saisissez le mot de passe choisi sur le PC. Ce téléphone le retiendra.</p><label for="mdp">Mot de passe</label><div class="mdp"><input id="mdp" type="password" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" required><button type="button" class="oeil" aria-label="Afficher le mot de passe" aria-pressed="false"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path class="barre-oeil" d="M4 4l16 16"/></svg></button></div><button class="p">Ouvrir</button><p class="al" id="faux" role="alert"></p></form>`;
  vue.querySelector('.oeil').onclick = e => { const b = e.currentTarget; voirMdp(b, b.getAttribute('aria-pressed') !== 'true'); };
  vue.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const b = vue.querySelector('.p'); b.disabled = true; b.textContent = 'Ouverture…'; $('#faux').textContent = '';
    try { const cle = await deriver($('#mdp').value, p), d = await lire(p, cle); await ranger('cle', { sel: p.sel, cle }); await ranger('donnees', p); navigator.storage?.persist?.(); S = { vue: 'livres' }; history.replaceState(S, ''); installer(d, p); }
    catch { $('#faux').textContent = 'Mot de passe incorrect. Vérifiez les tirets et les majuscules.'; b.disabled = false; b.textContent = 'Ouvrir'; }
  };
}

// --- Données ---
const cleSerie = l => N(l.serie) + '|' + N(l.univers || l.auteur);
function installer(d, p) {
  brut = p; D = d; D.parAuteur = new Map(); D.series = new Map(); D.hors = [];
  D.livres.forEach((l, i) => { l.i = i; l.mes = []; l.k = N([l.auteur, l.serie, l.titre, l.univers, l.genre].join(' ')); const a = l.auteur || 'Auteur inconnu'; (D.parAuteur.get(a) || D.parAuteur.set(a, []).get(a)).push(l); if (l.serie) { const k = cleSerie(l); (D.series.get(k) || D.series.set(k, []).get(k)).push(l); } });
  const H = new Map(); // lectures et envies qui ne sont pas dans la bibliothèque
  for (const s of D.sections) for (const e of s.entrees) {
    e.s = s; if (e.livre !== undefined) { e.l = D.livres[e.livre]; e.l.mes.push(e); continue; }
    const k = N([e.auteur, e.serie, e.tome, e.titre].join(' ')); let l = H.get(k); if (!l) { H.set(k, l = { auteur: e.auteur, serie: e.serie, tome: e.tome, titre: e.titre || e.serie, hors: true, mes: [], k, statut: '' }); l.i = D.livres.length + D.hors.length; D.hors.push(l); }
    e.l = l; l.mes.push(e); const st = s.type === 'alire' ? 'alire' : e.encours ? 'encours' : 'lu', r = ['', 'alire', 'encours', 'lu']; if (r.indexOf(st) > r.indexOf(l.statut)) l.statut = st;
  }
  D.tous = [...D.livres, ...D.hors]; if (S.fiche !== undefined) { S = { ...S, fiche: undefined }; history.replaceState(S, ''); } rendre();
}
const numeros = t => { const m = String(t || '').match(/^(\d+)(?:-(\d+))?$/); return m ? Array.from({ length: Math.min(200, (m[2] || m[1]) - m[1] + 1) }, (_, i) => +m[1] + i) : []; };
function absents(L) { // trous dans la numérotation, du premier au plus grand tome possédé ; rien si la série est surtout absente
  const a = new Set(L.flatMap(l => numeros(l.tome))), max = Math.max(0, ...a), R = []; if (a.size < 2 || max > 2 * a.size) return ''; for (let i = 1; i <= max; i++) if (!a.has(i)) { const d = R.at(-1); if (d && d[1] === i - 1) d[1] = i; else R.push([i, i]); }
  return R.map(([x, y]) => x === y ? x : y === x + 1 ? `${x}, ${y}` : `${x} à ${y}`).join(', ');
}

// --- Affichage ---
const statut = l => l.statut ? `<span class="st ${l.statut}">${ST[l.statut]}</span>` : '';
const ligne = (l, sansAuteur) => `<button class="l" data-l="${l.i}"><span><b>${h(sansAuteur && l.tome ? tome(l.tome) + ' · ' : '')}${h(l.titre)}</b>${l.vo ? ' <span class="n">VO</span>' : ''}<small>${h((sansAuteur ? [l.annee, l.pages && l.pages + ' p.'] : [l.auteur || 'Auteur inconnu', [l.serie, tome(l.tome)].filter(Boolean).join(' ')]).filter(Boolean).join(' · '))}${l.hors ? `${l.auteur ? ' · ' : ''}Hors bibliothèque` : ''}</small></span><span class="d">${statut(l)}</span></button>`;
const VUES = { livres: 'Livres', lectures: 'Lectures', alire: 'À lire' };
function rendre() {
  if (!D) return; tete.hidden = nav.hidden = false; nav.innerHTML = Object.entries(VUES).map(([k, t]) => `<button data-v="${k}" ${S.vue === k ? 'aria-current="page"' : ''}>${t}</button>`).join('');
  nb = S.nb || 80; ({ livres, lectures, alire })[S.vue](); scrollTo(0, S.y || 0); montrerFiche();
}
const opt = (O, v) => O.map(([k, t]) => `<option value="${h(k)}" ${k === v ? 'selected' : ''}>${h(t)}</option>`).join('');
function livres() {
  if (S.auteur) { tete.innerHTML = `<div class="ligne"><button class="retour" data-a="retour" aria-label="Retour">‹ Retour</button><h1>${h(S.auteur)}</h1></div>`; return pageAuteur(); }
  const G = {}; for (const l of D.livres) if (l.genre) G[l.genre] = (G[l.genre] || 0) + 1;
  tete.innerHTML = `<input id="q" type="search" enterkeyhint="search" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Rechercher" placeholder="Titre, auteur ou série" value="${h(F.q)}"><div class="ligne"><select data-f="statut" aria-label="Statut">${opt([['', 'Tous'], ['non', 'Pas lus'], ['lu', 'Lus'], ['encours', 'En cours'], ['alire', 'À lire']], F.statut)}</select><select data-f="genre" aria-label="Genre">${opt([['', 'Genre'], ...Object.keys(G).sort((a, b) => a.localeCompare(b, 'fr')).map(g => [g, `${g} (${G[g]})`])], F.genre)}</select><select data-f="tri" aria-label="Tri">${opt([['auteur', 'Auteur'], ['titre', 'Titre'], ['ajout', 'Récents'], ['annee', 'Parution']], F.tri)}</select></div>`;
  resultats();
}
function resultats() {
  const q = N(F.q).split(/\s+/).filter(Boolean), filtre = q.length || F.statut || F.genre;
  if (!filtre && F.tri === 'auteur') { const A = [...D.parAuteur].sort((a, b) => a[0].localeCompare(b[0], 'fr')); vue.innerHTML = `<p class="n">${pl(D.livres.length, 'livre')}, ${pl(A.length, 'auteur')}. À jour au ${new Date(D.date).toLocaleString('fr', { dateStyle: 'medium', timeStyle: 'short' })}. <button class="lien" data-a="verifier">Vérifier</button></p><div class="liste">${A.map(([a, L]) => { const n = L.filter(l => l.statut === 'lu').length; return `<button class="l" data-au="${h(a)}"><span><b>${h(a)}</b></span><span class="d n">${L.length}${n ? ` <span class="lu">(${pl(n, 'lu')})</span>` : ''}</span></button>`; }).join('')}</div>`; return; }
  const R = (q.length || F.statut ? D.tous : D.livres).filter(l => q.every(m => l.k.includes(m)) && (!F.genre || l.genre === F.genre) && (!F.statut || (F.statut === 'non' ? !l.hors && l.statut !== 'lu' : l.statut === F.statut)));
  if (F.tri === 'titre') R.sort((a, b) => a.titre.localeCompare(b.titre, 'fr')); if (F.tri === 'ajout') R.sort((a, b) => (b.ajout || '').localeCompare(a.ajout || '')); if (F.tri === 'annee') R.sort((a, b) => (+b.annee || 0) - (+a.annee || 0));
  vue.innerHTML = R.length ? `<p class="n">${pl(R.length, 'résultat')}</p><div class="liste">${R.slice(0, nb).map(l => ligne(l)).join('')}</div>${R.length > nb ? '<p><button data-a="plus">Afficher la suite</button></p>' : ''}` : '<p>Aucun livre ne correspond. Vérifiez l\'orthographe ou retirez un filtre.</p><button data-a="vider">Tout effacer</button>';
}
function pageAuteur() {
  const L = [...(D.parAuteur.get(S.auteur) || []), ...D.hors.filter(l => N(l.auteur) === N(S.auteur))], G = new Map(); for (const l of L) { const k = N(l.serie); (G.get(k) || G.set(k, []).get(k)).push(l); }
  const lus = L.filter(l => l.statut === 'lu').length; vue.innerHTML = `<p class="n">${pl(L.length, 'livre')}${lus ? ', ' + pl(lus, 'lu') : ''}</p>` + [...G].sort((a, b) => !a[0] - !b[0] || a[0].localeCompare(b[0], 'fr')).map(([k, X]) => { X.sort((a, b) => (parseFloat(a.tome) || 0) - (parseFloat(b.tome) || 0)); const m = k && absents(X.find(l => !l.hors) ? [...(D.series.get(cleSerie(X.find(l => !l.hors))) || []), ...X] : X); return `<h2>${k ? h(X[0].serie) : G.size > 1 ? 'Sans série' : 'Livres'}</h2>${m ? `<p class="n">Tomes absents : ${m}</p>` : ''}<div class="liste">${X.map(l => ligne(l, true)).join('')}</div>`; }).join('');
}
const infosE = e => [e.pages && e.pages + ' pages', e.note && e.note + '/5', e.commentaire].filter(Boolean).join(' · ');
const nomE = l => [l.auteur, l.serie !== l.titre && l.serie, tome(l.tome)].filter(Boolean).join(' · ');
const entree = e => `<button class="l${e.actif ? ' actif' : ''}" data-l="${e.l.i}"><span><b>${h(e.l.titre)}</b>${e.vo ? ' <span class="n">VO</span>' : ''}<small>${h([nomE(e.l), infosE(e)].filter(Boolean).join(' · '))}</small></span><span class="d n">${e.actif ? '<span class="st encours">En cours</span>' : e.numero || ''}</span></button>`;
function lectures() {
  tete.innerHTML = '<h1>Lectures</h1>'; const Y = D.sections.filter(s => s.type === 'lu').reverse(), finis = Y.flatMap(s => s.entrees.filter(e => !e.encours)), a = finis.filter(e => e.s.titre === an()), C = Y.flatMap(s => s.entrees.filter(e => e.actif));
  vue.innerHTML = `<div class="stats"><div><strong>${a.length}</strong>lus en ${an()}</div><div><strong>${fr(a.reduce((t, e) => t + (e.pages || 0), 0))}</strong>pages en ${an()}</div><div><strong>${finis.length}</strong>lus au total</div></div>${C.map(e => `<button class="ec" data-l="${e.l.i}"><span class="st encours">En cours de lecture</span><b>${h(e.l.titre)}</b><small>${h([nomE(e.l), (e.pages || e.l.pages) && (e.pages || e.l.pages) + ' pages'].filter(Boolean).join(' · '))}</small></button>`).join('')}`
    + Y.map((s, i) => `<details ${i ? '' : 'open'}><summary>${h(s.titre)}<span class="n">${pl(s.entrees.filter(e => !e.encours).length, 'livre')}</span></summary><div class="liste">${[...s.entrees].reverse().sort((x, y) => !!y.actif - !!x.actif).map(entree).join('')}</div></details>`).join('');
}
function alire() { tete.innerHTML = '<h1>À lire</h1>'; const L = D.sections.filter(s => s.type === 'alire').flatMap(s => s.entrees); vue.innerHTML = L.length ? `<p class="n">${pl(L.length, 'livre')}</p><div class="liste">${L.map(entree).join('')}</div>` : '<p>La liste est vide. Ajoutez vos envies depuis le PC.</p>'; }
function montrerFiche() {
  const l = S.fiche === undefined ? null : D.tous[S.fiche]; fiche.hidden = !l; document.documentElement.style.overflow = l ? 'hidden' : ''; if (!l) return; const T = l.serie && !l.hors ? D.series.get(cleSerie(l)) || [] : [], m = absents(T);
  const I = [['Série', [l.serie, tome(l.tome)].filter(Boolean).join(' ')], ['Univers', l.univers], ['Genre', l.genre], ['Parution', l.annee], ['Pages', l.pages && (l.est ? 'environ ' : '') + l.pages], ['Langue', l.vo && 'Version originale'], ['Format', l.formats], ['Ajouté le', l.ajout && new Date(l.ajout).toLocaleDateString('fr', { dateStyle: 'long' })]].filter(x => x[1]);
  fiche.innerHTML = `<div><button class="retour" data-a="retour">‹ Retour</button><h1>${h(l.titre)}</h1><p>${h(l.auteur || (l.hors ? '' : 'Auteur inconnu'))}</p>${l.hors ? '<p class="n">Ce livre n\'est pas dans votre bibliothèque.</p>' : ''}${l.mes.map(e => `<div class="mes"><span class="st ${e.s.type === 'alire' ? 'alire' : e.encours ? 'encours' : 'lu'}">${e.s.type === 'alire' ? 'Dans la liste À lire' : (e.encours ? 'Commencé : ' : 'Lu : ') + h(e.s.titre === 'Avant' ? 'avant ' + D.sections.find(s => +s.titre)?.titre : e.s.titre)}</span>${infosE(e) ? `<div>${h(infosE(e))}</div>` : ''}</div>`).join('') || '<p class="n">Pas encore lu.</p>'}<dl>${I.map(([a, b]) => `<dt>${a}</dt><dd>${h(b)}</dd>`).join('')}</dl>${l.auteur && S.auteur !== l.auteur && D.parAuteur.has(l.auteur) ? `<button data-au="${h(l.auteur)}">Tous les livres de cet auteur</button>` : ''}${T.length > 1 ? `<h2>${h(l.serie)}</h2><p class="n">${pl(T.length, 'livre')} dans la bibliothèque${m ? '. Tomes absents : ' + m : ''}</p><div class="liste">${[...T].sort((a, b) => (parseFloat(a.tome) || 0) - (parseFloat(b.tome) || 0)).map(x => x === l ? `<div class="l actif"><span><b>${h(tome(x.tome) + (x.tome ? ' · ' : '') + x.titre)}</b></span><span class="d">${statut(x)}</span></div>` : ligne(x, true)).join('')}</div>` : ''}</div>`; fiche.scrollTop = 0; fiche.querySelector('.retour').focus({ preventScroll: true });
}

// --- Navigation : le bouton Retour d'Android ferme la fiche ou revient à la liste ---
history.scrollRestoration = 'manual';
function aller(n) { history.replaceState({ ...S, ...(S.fiche === undefined && { y: scrollY, nb }) }, ''); S = n; history.pushState(S, ''); }
addEventListener('popstate', e => { const av = S; S = e.state || { vue: 'livres' }; if (!D) return; if (av.vue === S.vue && av.auteur === S.auteur && (av.fiche !== undefined || S.fiche !== undefined)) montrerFiche(); else rendre(); });
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.v) { if (S.vue !== d.v || S.auteur) aller({ vue: d.v }), rendre(); else scrollTo({ top: 0 }); }
  else if (d.l) { aller({ ...S, y: S.fiche === undefined ? scrollY : S.y, nb, fiche: +d.l }); montrerFiche(); } else if (d.au) { aller({ vue: 'livres', auteur: d.au }); rendre(); }
  else if (d.a === 'retour') history.back(); else if (d.a === 'plus') { nb += 200; resultats(); } else if (d.a === 'vider') { F = { ...F, q: '', statut: '', genre: '' }; livres(); } else if (d.a === 'verifier') verifier(true); else if (d.a === 'relancer') demarrer();
});
tete.addEventListener('input', e => { if (e.target.id === 'q') { F.q = e.target.value; nb = 80; resultats(); scrollTo(0, 0); } });
tete.addEventListener('change', e => { if (e.target.dataset.f) { F[e.target.dataset.f] = e.target.value; nb = 80; resultats(); scrollTo(0, 0); } });
tete.addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
if (!history.state) history.replaceState(S, ''); else S = { ...history.state, fiche: undefined };
demarrer();
