// Post-game share + review. Two uses:
//  1. window.TyppyShare.widget(box, {game, text, url}) renders the share/review block (the race results dialog uses it).
//  2. Unless a page sets window.typpyNoAutoShare, a quiet card appears after a completed round (listens for the
//     `typpy:round_complete` event the games already fire). It never shows on a visitor's first completed round
//     (poll.js has that slot), stays away 7 days after "Not now", 30 days after a share, and stops after 3 dismissals.
// GA4 events: share_prompt_shown, share_click {channel}, share_dismiss, review_submit {rating}.
// Reviews go to rimba_backend POST /api/typpy/feedback: anonymous 1/3/5 rating + optional note, no personal data.
(function () {
  var KEY = 'typpy_share', DAY = 864e5;
  var API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'http://localhost:4001' : 'https://api.rimbasystem.com';
  var INK = '#2a2118', MUTED = '#8a7a66', LINE = '#d9cdbd', PAPER = '#faf6ef';

  function load() { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { return {}; } }
  function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {} }
  function ga(name, p) { try { if (window.gtag) window.gtag('event', name, p || {}); } catch (e) {} }
  function el(tag, css, text) { var e = document.createElement(tag); if (css) e.style.cssText = css; if (text != null) e.textContent = text; return e; }
  function tagged(url, campaign) { return url + (url.indexOf('?') < 0 ? '?' : '&') + 'utm_source=whatsapp&utm_medium=share&utm_campaign=' + campaign; }
  var BTN = 'padding:7px 12px;border-radius:999px;border:1px solid ' + LINE + ';background:' + PAPER + ';color:' + INK + ';font:inherit;font-weight:600;cursor:pointer;text-decoration:none;display:inline-block';

  function widget(box, o) {
    var campaign = o.campaign || 'postgame';
    var rating = 0;
    box.style.cssText = 'display:flex;flex-direction:column;gap:10px;font:500 14px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:' + INK;

    var wa = el('a', BTN + ';background:#25a35a;border-color:#1f9d55;color:#fff', 'Send to a friend on WhatsApp');
    wa.href = 'https://wa.me/?text=' + encodeURIComponent(o.text + ' ' + tagged(o.url, campaign));
    wa.target = '_blank'; wa.rel = 'noopener';
    wa.onclick = function () { var s = load(); s.lastShare = Date.now(); save(s); ga('share_click', { channel: 'whatsapp', game: o.game }); if (o.onShare) o.onShare(); };
    var copy = el('button', BTN, 'Copy link');
    copy.type = 'button';
    copy.onclick = function () {
      ga('share_click', { channel: 'copy', game: o.game });
      try { navigator.clipboard.writeText(tagged(o.url, campaign).replace('whatsapp', 'copy')); copy.textContent = 'Copied!'; } catch (e) { copy.textContent = 'Copy failed'; }
    };
    var share = el('div', 'display:flex;gap:8px;flex-wrap:wrap');
    share.appendChild(wa); share.appendChild(copy);

    var rate = el('div', 'display:flex;flex-direction:column;gap:8px');
    var faces = el('div', 'display:flex;gap:8px;align-items:center');
    faces.appendChild(el('span', 'color:' + MUTED, 'How was it?'));
    var note = el('div', 'display:none;gap:8px');
    var text = el('input', 'flex:1;min-width:0;padding:8px 10px;border-radius:8px;border:1px solid ' + LINE + ';font:inherit');
    text.maxLength = 300; text.placeholder = 'Anything to improve? (optional)'; text.setAttribute('aria-label', 'Feedback');
    var send = el('button', BTN, 'Send'); send.type = 'button';
    note.appendChild(text); note.appendChild(send);
    [['😍', 5, 'Loved it'], ['🙂', 3, 'It was fine'], ['😕', 1, 'Not for me']].forEach(function (f) {
      var b = el('button', BTN + ';font-size:18px;line-height:1;padding:6px 10px', f[0]);
      b.type = 'button'; b.title = f[2]; b.setAttribute('aria-label', f[2]);
      b.onclick = function () {
        rating = f[1];
        Array.prototype.forEach.call(faces.querySelectorAll('button'), function (x) { x.style.borderColor = x === b ? '#ce6a3a' : LINE; });
        note.style.display = 'flex';
      };
      faces.appendChild(b);
    });
    send.onclick = function () {
      if (!rating) return;
      send.disabled = true;
      fetch(API + '/api/typpy/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ game: o.game, rating: rating, text: text.value.trim() }) }).catch(function () {});
      ga('review_submit', { rating: rating, game: o.game });
      rate.textContent = 'Thanks, that helps!';
      rate.style.color = MUTED;
    };
    rate.appendChild(faces); rate.appendChild(note);

    box.appendChild(share); box.appendChild(rate);
    return box;
  }

  window.TyppyShare = { widget: widget };

  // ----- the quiet automatic card -----
  if (window.typpyNoAutoShare) return;
  var shown = false;
  window.addEventListener('typpy:round_complete', function () {
    var s = load(), now = Date.now();
    s.n = (s.n || 0) + 1; save(s);
    if (shown || s.n < 2) return;
    if (now - (s.lastDismiss || 0) < 7 * DAY || now - (s.lastShare || 0) < 30 * DAY || (s.dismissals || 0) >= 3) return;
    setTimeout(function () {
      if (shown || document.getElementById('typpy-poll') || document.querySelector('dialog[open]')) return;
      shown = true;
      var name = document.title.split(/\s[—|–-]\s/)[0] || 'Typpy';
      var card = el('div', 'position:fixed;left:16px;bottom:16px;z-index:2147483000;max-width:min(340px,calc(100vw - 32px));background:#fff;border:1px solid ' + LINE + ';border-radius:14px;padding:14px 16px;box-shadow:0 8px 28px rgba(0,0,0,.18)');
      card.setAttribute('role', 'region'); card.setAttribute('aria-label', 'Share this game');
      var x = el('button', 'position:absolute;top:4px;right:8px;border:0;background:none;font-size:20px;line-height:1;cursor:pointer;color:' + MUTED, '×');
      x.type = 'button'; x.setAttribute('aria-label', 'Not now');
      x.onclick = function () { var d = load(); d.dismissals = (d.dismissals || 0) + 1; d.lastDismiss = Date.now(); save(d); ga('share_dismiss'); card.remove(); };
      var body = el('div');
      card.appendChild(x); card.appendChild(el('div', 'font:700 14px system-ui,sans-serif;margin:0 22px 10px 0;color:' + INK, 'Enjoying this? Tell a friend.')); card.appendChild(body);
      widget(body, { game: location.pathname, campaign: 'postgame', url: location.origin + location.pathname, text: 'I have been playing ' + name + ' on Typpy, a free typing game with no sign-up:', onShare: function () { setTimeout(function () { card.remove(); }, 1200); } });
      document.body.appendChild(card);
      ga('share_prompt_shown', { game: location.pathname });
    }, 3500);
  });
})();
