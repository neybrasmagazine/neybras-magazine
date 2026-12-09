/* Neybras Magazine — Bloc « Recevez l'analyse complète en PDF ».
   Donnée par article, sur la balise <article> :
     data-pdf-id="article-tribune-nom-sujet"   (adresse de la page, sans .html)
   Sans data-pdf-id, rien ne s'affiche. Le PDF n'est JAMAIS lié depuis la page :
   le lecteur saisit son e-mail, le service d'envoi lui adresse le PDF.
   Le bloc se place avant la boîte auteur (sinon en fin d'article).
   Style : assets/pdf-envoi.css. Événement de suivi émis seulement si gtag existe
   (après consentement, voir assets/consent.js). */
(function () {
  'use strict';
  // Adresse du service d'envoi. Tant qu'elle n'est pas renseignée, le bloc reste masqué.
  var ENDPOINT = 'A_REMPLIR_URL_DU_SERVICE/api/pdf';
  if (ENDPOINT.indexOf('A_REMPLIR') === 0) return;

  var MSG = {
    ok: 'Le PDF vient d’être envoyé à votre adresse. Pensez à vérifier vos courriers indésirables.',
    email: 'Cette adresse e-mail ne paraît pas valide. Vérifiez-la et réessayez.',
    consent: 'Cochez la case d’acceptation pour recevoir le PDF.',
    limite: 'Trop de demandes. Réessayez dans quelques heures.',
    reseau: 'La connexion a échoué. Vérifiez votre réseau et réessayez.',
    autre: 'L’envoi a échoué. Réessayez dans un instant.'
  };

  function el(tag, cls, txt) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt) e.textContent = txt;
    return e;
  }

  function init() {
    var art = document.querySelector('article[data-pdf-id]');
    if (!art || art.querySelector('.pdf-env')) return;
    var id = art.getAttribute('data-pdf-id');
    if (!id) return;

    var box = el('aside', 'pdf-env');
    box.setAttribute('aria-labelledby', 'pdf-env-t');

    var titre = el('h2', 'pdf-env__t', 'Recevez l’analyse complète en PDF');
    titre.id = 'pdf-env-t';
    var intro = el('p', 'pdf-env__i', 'Saisissez votre adresse : nous vous envoyons le PDF mis en page, directement dans votre boîte e-mail.');

    var form = el('form', 'pdf-env__form');
    form.noValidate = true;

    var champ = el('div', 'pdf-env__champ');
    var lab = el('label', 'pdf-env__lab', 'Votre adresse e-mail');
    lab.setAttribute('for', 'pdf-env-email');
    var email = el('input', 'pdf-env__input');
    email.type = 'email'; email.id = 'pdf-env-email'; email.name = 'email';
    email.autocomplete = 'email'; email.required = true; email.maxLength = 254;
    email.setAttribute('aria-describedby', 'pdf-env-msg');
    champ.appendChild(lab); champ.appendChild(email);

    // Champ piège anti-robot : invisible, hors navigation clavier
    var piege = el('div', 'pdf-env__piege');
    piege.setAttribute('aria-hidden', 'true');
    var site = el('input'); site.type = 'text'; site.name = 'site'; site.tabIndex = -1; site.autocomplete = 'off';
    piege.appendChild(site);

    function casier(idc, texte, requis) {
      var l = el('label', 'pdf-env__case');
      var c = el('input'); c.type = 'checkbox'; c.id = idc; c.required = !!requis;
      var s = el('span', null, texte);
      l.appendChild(c); l.appendChild(s);
      return { l: l, c: c };
    }
    var consent = casier('pdf-env-consent', 'J’accepte de recevoir ce PDF à cette adresse', true);
    consent.c.setAttribute('aria-describedby', 'pdf-env-msg');
    var news = casier('pdf-env-news', 'Je souhaite aussi recevoir la newsletter de Neybras Magazine', false);

    var btn = el('button', 'pdf-env__btn');
    btn.type = 'submit';
    btn.innerHTML = '<i class="fas fa-envelope" aria-hidden="true"></i><span>Recevoir le PDF</span>';

    var msg = el('p', 'pdf-env__msg');
    msg.id = 'pdf-env-msg';
    msg.setAttribute('role', 'status');
    msg.setAttribute('aria-live', 'polite');

    form.appendChild(champ); form.appendChild(piege);
    form.appendChild(consent.l); form.appendChild(news.l);
    form.appendChild(btn); form.appendChild(msg);
    box.appendChild(titre); box.appendChild(intro); box.appendChild(form);

    function etat(texte, erreur) {
      msg.textContent = texte;
      msg.className = 'pdf-env__msg' + (erreur ? ' pdf-env__msg--err' : ' pdf-env__msg--ok');
    }

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var adr = email.value.trim();
      if (!adr || adr.indexOf('@') < 1 || !email.checkValidity()) { etat(MSG.email, true); email.setAttribute('aria-invalid', 'true'); email.focus(); return; }
      email.removeAttribute('aria-invalid');
      if (!consent.c.checked) { etat(MSG.consent, true); consent.c.focus(); return; }
      btn.disabled = true; btn.setAttribute('aria-busy', 'true');
      etat('Envoi en cours…', false);
      fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ article: id, email: adr, consent: true, newsletter: news.c.checked, site: site.value })
      }).then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; });
      }).then(function (x) {
        if (x.d && x.d.ok) {
          etat(MSG.ok, false);
          form.reset();
          if (typeof gtag === 'function') gtag('event', 'pdf_demande', { article_id: id });
        } else {
          var m = x.s === 429 ? MSG.limite : (x.d && x.d.message) || MSG.autre;
          etat(m, true);
        }
      }).catch(function () {
        etat(MSG.reseau, true);
      }).then(function () {
        btn.disabled = false; btn.removeAttribute('aria-busy');
      });
    });

    var auteur = art.querySelector('.author-box');
    if (auteur) art.insertBefore(box, auteur);
    else art.appendChild(box);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
