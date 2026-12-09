/* Neybras Magazine — Bloc de téléchargement du PDF d'un article.
   Donnée par article, sur la balise <article> :
     data-pdf="/pdf/vol-002/nom-du-signataire-sujet.pdf"
     data-pdf-pages="3"
     data-pdf-taille="1,2 Mo"
   Sans data-pdf, rien ne s'affiche. Le bloc se place avant la boîte
   auteur (sinon en fin d'article). Style : assets/pdf-telechargement.css.
   L'événement de suivi n'est émis que si gtag existe (après consentement,
   voir assets/consent.js). */
(function () {
  'use strict';
  function init() {
    var art = document.querySelector('article[data-pdf]');
    if (!art || art.querySelector('.pdf-dl')) return;
    var url = art.getAttribute('data-pdf');
    var pages = art.getAttribute('data-pdf-pages');
    var taille = art.getAttribute('data-pdf-taille');
    if (!url || !pages || !taille) return;

    var h1 = document.querySelector('h1');
    var titre = h1 ? h1.textContent.replace(/\s+/g, ' ').trim() : '';
    var n = parseInt(pages, 10);
    var fmt = 'PDF · ' + pages + (n > 1 ? ' pages' : ' page') + ' · ' + taille;

    var box = document.createElement('aside');
    box.className = 'pdf-dl';
    box.setAttribute('aria-label', 'Télécharger l’analyse complète en PDF');

    var txt = document.createElement('div');
    txt.className = 'pdf-dl__txt';
    var t = document.createElement('p');
    t.className = 'pdf-dl__t';
    t.textContent = 'Télécharger l’analyse complète (PDF)';
    var f = document.createElement('p');
    f.className = 'pdf-dl__fmt';
    f.textContent = fmt;
    txt.appendChild(t);
    txt.appendChild(f);

    var a = document.createElement('a');
    a.className = 'pdf-dl__btn';
    a.href = url;
    a.setAttribute('download', url.split('/').pop());
    a.setAttribute('aria-label', 'Télécharger l’analyse complète au format PDF' +
      (titre ? ' : ' + titre : '') + ' (' + pages + (n > 1 ? ' pages' : ' page') + ', ' + taille + ')');
    a.innerHTML = '<i class="fas fa-file-arrow-down" aria-hidden="true"></i><span>Télécharger</span>';
    a.addEventListener('click', function () {
      if (typeof gtag === 'function') {
        gtag('event', 'pdf_download', {
          file_name: url.split('/').pop(),
          article_path: location.pathname.replace(/\.html$/, '')
        });
      }
    });

    box.appendChild(txt);
    box.appendChild(a);

    var auteur = art.querySelector('.author-box');
    if (auteur) art.insertBefore(box, auteur);
    else art.appendChild(box);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
