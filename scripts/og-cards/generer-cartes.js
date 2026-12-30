#!/usr/bin/env node
/*
 * Cartes de partage (miniatures LinkedIn / Facebook / WhatsApp / X) des tribunes et entretiens.
 *
 * Pour chaque entrée de scripts/og-cards/cartes.json :
 *   1. génère images/og-<slug>-<empreinte>.jpg (1200 x 627, JPEG) ;
 *   2. remplace dans <head> de la page toutes les balises og:image*, twitter:card et
 *      twitter:image* par le jeu complet pointant vers cette carte.
 * Le corps de la page n'est jamais lu en écriture (CLAUDE.md § 15).
 *
 * Usage (depuis la racine du dépôt) :
 *   node scripts/og-cards/generer-cartes.js               # toutes les entrées
 *   node scripts/og-cards/generer-cartes.js <slug> ...    # certaines pages (nom de fichier sans .html)
 *   node scripts/og-cards/generer-cartes.js --apercu <dossier>   # écrit les cartes dans <dossier>, ne touche ni images/ ni les pages
 *
 * Prérequis (poste Windows, CLAUDE.md § 12) : sharp installé dans un dossier temporaire
 * (NODE_PATH pointant dessus) et Microsoft Edge (rendu HTML -> PNG, polices Google Fonts
 * Playfair Display et Inter chargées à la volée, donc connexion nécessaire).
 *
 * Règles : portrait jamais retouché ni agrandi (recadrage seul, sans couper la tête) ;
 * nom de famille en capitales ; fonction reprise mot pour mot de la page (.auth-role) sauf
 * champ "fonction" explicite dans cartes.json ; aucune couleur hors palette du site.
 */
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto'), os = require('os');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..', '..');
const SITE = 'https://neybras-magazine.com';
const W = 1200, H = 627;
const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe'].find(fs.existsSync);
const BADGES = { tribune: 'Tribune', entretien: 'Entretien' };

const args = process.argv.slice(2);
let apercu = null;
const ai = args.indexOf('--apercu');
if (ai >= 0) { apercu = path.resolve(args[ai + 1]); args.splice(ai, 2); fs.mkdirSync(apercu, { recursive: true }); }
const entries = JSON.parse(fs.readFileSync(path.join(__dirname, 'cartes.json'), 'utf8'))
  .filter(e => !args.length || args.includes(e.page));

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const decode = s => s.replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (m, n) => String.fromCharCode(n)).replace(/&amp;/g, '&').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

// Logo : même SVG que l'en-tête du site (couleurs du site).
const LOGO = '<svg width="64" height="64" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg"><defs><clipPath id="c1"><circle cx="50" cy="50" r="43"/></clipPath><pattern id="v1" x="0" y="0" width="5" height="100" patternUnits="userSpaceOnUse"><line x1="2.5" y1="0" x2="2.5" y2="100" stroke="#B8965A" stroke-width="2"/></pattern><pattern id="d1" x="0" y="0" width="6" height="6" patternUnits="userSpaceOnUse"><line x1="0" y1="6" x2="6" y2="0" stroke="#B8965A" stroke-width="2"/></pattern><pattern id="h1" x="0" y="0" width="100" height="5" patternUnits="userSpaceOnUse"><line x1="0" y1="2.5" x2="100" y2="2.5" stroke="#B8965A" stroke-width="2"/></pattern></defs><circle cx="50" cy="50" r="43" fill="#0E3D52"/><circle cx="50" cy="50" r="43" fill="none" stroke="#B8965A" stroke-width="2.5"/><g clip-path="url(#c1)"><polygon points="7,5 27,5 27,95 7,95" fill="url(#v1)"/><polygon points="27,5 40,5 73,95 60,95" fill="url(#d1)"/><polygon points="73,5 93,5 93,95 73,95" fill="url(#h1)"/></g></svg>';

function html(e, photoUrl, frame) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Inter:wght@600;700&display=swap" rel="stylesheet">
<style>
:root{--nuit:#0A3044;--bleu:#0E3D52;--ardoise:#145068;--or:#B8965A;--orlt:#CCA96E;--blanc:#fff}
*{margin:0;padding:0;box-sizing:border-box}
html,body{width:${W}px;height:${H}px;overflow:hidden}
body{background:linear-gradient(135deg,var(--nuit) 0%,var(--bleu) 60%,var(--ardoise) 100%);position:relative;font-family:'Inter',sans-serif;color:var(--blanc)}
.top{position:absolute;left:64px;right:64px;top:34px;display:flex;justify-content:space-between;align-items:center}
.logo{display:flex;align-items:center;gap:16px}
.logo b{font-size:26px;letter-spacing:.2em;text-transform:uppercase;font-weight:700}
.badge{background:var(--or);color:var(--nuit);font-weight:700;font-size:26px;letter-spacing:.22em;padding:10px 26px 10px 30px;text-transform:uppercase}
.photo{position:absolute;left:${frame.left}px;top:${frame.top}px;width:${frame.w}px;height:${frame.h}px;border:3px solid var(--or);background:url("${photoUrl}") center ${e.focus || '18%'}/${frame.fit} no-repeat}
.txt{position:absolute;left:500px;right:60px;top:126px;height:474px;display:flex;flex-direction:column;justify-content:center}
.pre{font-family:'Playfair Display',serif;font-weight:700;font-size:58px;line-height:1.1}
.nom{font-family:'Playfair Display',serif;font-weight:900;font-size:68px;line-height:1.06;text-transform:uppercase;margin-top:4px;letter-spacing:.01em}
.rule{width:90px;height:4px;background:var(--or);margin:26px 0 22px}
.fn{font-weight:600;color:var(--orlt);text-transform:uppercase;letter-spacing:.09em;line-height:1.35;font-size:30px}
</style></head><body>
<div class="top"><div class="logo">${LOGO}<b>Neybras Magazine</b></div><div class="badge">${esc(BADGES[e.type])}</div></div>
<div class="photo"></div>
<div class="txt" id="t"><div class="pre" id="pre">${esc(e.prenom)}</div><div class="nom" id="nom">${esc(e.nom)}</div><div class="rule"></div><div class="fn" id="fn">${esc(e.fonction)}</div></div>
<script>
document.fonts.ready.then(()=>{const t=document.getElementById('t'),fn=document.getElementById('fn'),nom=document.getElementById('nom'),pre=document.getElementById('pre');
let n=68;while(nom.scrollWidth>t.clientWidth+1&&n>40){n--;nom.style.fontSize=n+'px'}
let p=58;while(pre.scrollWidth>t.clientWidth+1&&p>36){p--;pre.style.fontSize=p+'px'}
let f=30;while(t.scrollHeight>t.clientHeight&&f>18){f--;fn.style.fontSize=f+'px'}});
</script></body></html>`;
}

// Cadre photo : 384 x 474 (recadrage sans déformation) ; source étroite (< 420 px) = taille
// naturelle, jamais agrandie, sans recadrage.
function cadre(srcW, srcH) {
  const COL = 384, MAXH = 474, TOP = 126, LEFT = 64;
  if (srcW >= 420) return { left: LEFT, top: TOP, w: COL, h: MAXH, fit: 'cover' };
  let w = Math.min(COL, srcW), h = Math.round(w * srcH / srcW);
  if (h > MAXH) { h = MAXH; w = Math.round(h * srcW / srcH); }
  return { left: LEFT + Math.round((COL - w) / 2), top: TOP + Math.round((MAXH - h) / 2), w, h, fit: '100% 100%' };
}

function appliquerBalises(pageFile, imgFile, e) {
  const raw = fs.readFileSync(pageFile, 'utf8');
  const eol = raw.includes('\r\n') ? '\r\n' : '\n';
  const iHead = raw.indexOf('</head>');
  let head = raw.slice(0, iHead), rest = raw.slice(iHead);
  const url = `${SITE}/images/${imgFile}`;
  const alt = `${e.prenom} ${e.nom}, ${e.fonction} — ${BADGES[e.type]} Neybras Magazine`;
  const og = [`<meta property="og:image" content="${url}"/>`, `<meta property="og:image:secure_url" content="${url}"/>`,
    `<meta property="og:image:type" content="image/jpeg"/>`, `<meta property="og:image:width" content="${W}"/>`,
    `<meta property="og:image:height" content="${H}"/>`, `<meta property="og:image:alt" content="${esc(alt)}"/>`];
  const tw = [`<meta name="twitter:card" content="summary_large_image"/>`, `<meta name="twitter:image" content="${url}"/>`,
    `<meta name="twitter:image:alt" content="${esc(alt)}"/>`];
  const reOg = /[ \t]*<meta\s+property="og:image[^"]*"[^>]*>[ \t]*\r?\n?/g;
  const reTw = /[ \t]*<meta\s+name="twitter:(?:card|image[^"]*)"[^>]*>[ \t]*\r?\n?/g;
  const reLink = /[ \t]*<link\s+rel="image_src"[^>]*>[ \t]*\r?\n?/g;
  const posOg = head.search(/<meta\s+property="og:image/), posTw = head.search(/<meta\s+name="twitter:(?:card|image)/);
  // Point d'insertion : à la place de la première balise supprimée, sinon après og:url / twitter:title.
  const anchor = (pos, fallbackRe) => pos >= 0 ? pos : (() => { const m = head.match(fallbackRe); return m ? m.index + m[0].length : head.length; })();
  const aOg = anchor(posOg, /<meta\s+property="og:url"[^>]*>\r?\n?/), aTw = anchor(posTw, /<meta\s+name="twitter:title"[^>]*>\r?\n?/);
  const marks = [[aOg, '@@OG@@'], [aTw, '@@TW@@']].sort((a, b) => b[0] - a[0]);
  for (const [p, m] of marks) head = head.slice(0, p) + m + head.slice(p);
  head = head.replace(reOg, '').replace(reTw, '').replace(reLink, '');
  head = head.replace('@@OG@@', og.join(eol)  + eol).replace('@@TW@@', tw.join(eol) + eol);
  fs.writeFileSync(pageFile, head + rest);
}

(async () => {
  if (!EDGE) throw new Error('Microsoft Edge introuvable');
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'og-cards-'));
  for (const e of entries) {
    const pageFile = path.join(ROOT, e.page + '.html');
    if (!e.fonction) { const h = fs.readFileSync(pageFile, 'utf8'); e.fonction = decode((h.match(/auth-role">([\s\S]*?)<\/div>/) || [])[1] || ''); }
    if (!e.photo || !e.fonction) { console.log('IGNORÉE (photo ou fonction manquante) :', e.page); continue; }
    const photoFile = path.resolve(ROOT, e.photo);
    const meta = await sharp(photoFile).metadata();
    const fr = cadre(meta.width, meta.height);
    const base = path.join(tmp, e.page);
    fs.writeFileSync(base + '.html', html(e, 'file:///' + photoFile.replace(/\\/g, '/'), fr));
    cp.spawnSync(EDGE, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--allow-file-access-from-files', `--window-size=${W},${H}`, '--virtual-time-budget=15000', '--screenshot=' + base + '.png', 'file:///' + (base + '.html').replace(/\\/g, '/')], { stdio: 'ignore' });
    const buf = await sharp(base + '.png').extract({ left: 0, top: 0, width: W, height: H }).jpeg({ quality: 90 }).toBuffer();
    const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 8);
    const name = `og-${e.page.replace(/^article-/, '')}-${hash}.jpg`;
    if (apercu) { fs.writeFileSync(path.join(apercu, name), buf); console.log('aperçu', name, Math.round(buf.length / 1024) + ' Ko'); continue; }
    fs.writeFileSync(path.join(ROOT, 'images', name), buf);
    appliquerBalises(pageFile, name, e);
    console.log(e.page, '->', name, Math.round(buf.length / 1024) + ' Ko');
  }
})();
