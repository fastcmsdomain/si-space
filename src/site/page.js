/* Page controls: sound, pause, colours, copying the code and downloading it with the visitor's colours. */
(function () {
  var all = Array.prototype.slice.call(document.querySelectorAll('[data-si-viz]'));

  var pause = document.getElementById('pause');
  if (pause) pause.addEventListener('click', function () {
    var stopped = pause.dataset.stopped !== '1';
    pause.dataset.stopped = stopped ? '1' : '';
    pause.firstChild.textContent = stopped ? pause.dataset.resume : pause.dataset.pause;
    pause.lastChild.textContent = stopped ? pause.dataset.resumeShort : pause.dataset.pauseShort;
    all.forEach(function (el) { if (el.__siViz) el.__siViz[stopped ? 'pause' : 'play'](); });
  });

  var sound = document.getElementById('sound');
  if (sound) sound.addEventListener('click', function () {
    var on = sound.getAttribute('aria-pressed') !== 'true';
    all.forEach(function (el) { if (el.__siViz) el.__siViz.sound(on); });
    sound.setAttribute('aria-pressed', String(on));
    sound.firstChild.textContent = on ? sound.dataset.on : sound.dataset.off;
  });

  // The note over the picture leaves as soon as the visitor starts, and comes back from its own button.
  var info = document.getElementById('info');
  if (info) {
    info.querySelector('button').addEventListener('click', function () { info.open = false; info.firstElementChild.focus({ preventScroll: true }); });
    // While it is open the picture ignores presses (data-scroll), so closing the warning never sets off a fright.
    var picture = document.querySelector('.stage .viz');
    picture.addEventListener('pointerdown', function () { info.open = false; });
    var guard = function () { if (info.open) picture.setAttribute('data-scroll', ''); else setTimeout(function () { if (!info.open) picture.removeAttribute('data-scroll'); }, 350); };
    // Whoever closes the note is about to play, so the picture stops wandering on its own.
    info.addEventListener('toggle', function () { if (!info.open && picture.__siViz) picture.__siViz.point(0.5, 0.5); });
    info.addEventListener('toggle', guard); guard();
  }

  // Hand control: everything heavy is fetched only after this button is pressed. It needs https and a camera.
  var hand = document.getElementById('hand'), note = document.getElementById('hand-note');
  if (hand && navigator.mediaDevices && navigator.mediaDevices.getUserMedia && /^http/.test(location.protocol)) {
    var stopHand = null, turn = 0, base = document.currentScript.src;
    var show = function (on, key) {
      hand.setAttribute('aria-pressed', String(on));
      hand.firstChild.textContent = on ? hand.dataset.on : hand.dataset.off;
      note.textContent = key ? note.dataset[key] : '';
    };
    hand.hidden = false;
    hand.addEventListener('click', function () {
      var mine = ++turn, el = document.querySelector('.stage .viz');
      if (hand.getAttribute('aria-pressed') === 'true') { if (stopHand) stopHand(); stopHand = null; show(false); return; }
      if (info) info.open = false;               // the camera picture needs that corner
      show(true, 'ask');
      import(new URL('hand/hand.js', base).href).then(function (m) {
        return m.start({
          stage: el.parentNode, glow: getComputedStyle(document.body).getPropertyValue('--glow').trim(),
          point: function (x, y, click) { if (el.__siViz) el.__siViz.point(x, y, click); },
          say: function (key) { if (mine === turn) show(key !== 'ended', key); }
        });
      }).then(function (stop) {
        if (mine === turn) stopHand = stop; else stop();       // switched off while it was still loading
      }).catch(function (e) {
        if (mine === turn) show(false, e && e.name === 'NotAllowedError' ? 'denied' : e && /NotFound|NotReadable|Overconstrained/.test(e.name) ? 'none' : 'fail');
      });
    });
  }

  document.querySelectorAll('[data-copy]').forEach(function (b) {
    var label = b.textContent;
    b.addEventListener('click', function () {
      var text = document.getElementById(b.dataset.copy).textContent;
      var say = function (s) { b.textContent = s; setTimeout(function () { b.textContent = label; }, 2200); };
      if (!navigator.clipboard) return say(b.dataset.fail);
      navigator.clipboard.writeText(text).then(function () { say(b.dataset.done); }, function () { say(b.dataset.fail); });
    });
  });

  var form = document.getElementById('colours');
  if (!form) return;
  var stage = document.querySelector('.stage .viz'), code = document.getElementById('snippet');
  var id = stage.dataset.siViz, plain = code.textContent, attrs = '';
  var inputs = Array.prototype.slice.call(form.querySelectorAll('input[data-tone]')), back = form.querySelector('input[data-back]');

  function apply() {
    var colors = inputs.map(function (i) { return i.value; }).join(',');
    var changed = inputs.some(function (i) { return i.value !== i.defaultValue.toLowerCase(); });
    attrs = (changed ? ' data-colors="' + colors + '"' : '') + (back.value !== back.defaultValue.toLowerCase() ? ' data-bg="' + back.value + '"' : '');
    code.textContent = plain.replace('data-si-viz="' + id + '"', '$&' + attrs);
    stage.__siViz.set({ colors: colors, bg: back.value });
  }
  form.addEventListener('input', apply);
  form.addEventListener('reset', function () { setTimeout(apply, 0); });

  document.querySelectorAll('[data-html]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!attrs) return;                       // default colours: the browser downloads the file as it is
      e.preventDefault();
      fetch(a.href).then(function (r) { if (!r.ok) throw r; return r.text(); }).then(function (html) {
        var blob = new Blob([html.replace('<div data-si-viz="' + id + '"', '$&' + attrs)], { type: 'text/html' });
        var link = document.createElement('a');
        link.href = URL.createObjectURL(blob); link.download = a.getAttribute('download');
        link.click();
        setTimeout(function () { URL.revokeObjectURL(link.href); }, 4000);
      }).catch(function () { location.href = a.href; });
    });
  });
})();
