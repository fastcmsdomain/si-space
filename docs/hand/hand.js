/* Hand control: the visitor's camera moves the pointer and a pinch clicks. Loaded only after the button is pressed.
   Recognition (MediaPipe, src/hand/vendor) runs inside this page: no picture is stored or sent anywhere. */

const BONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];
const here = file => new URL('./vendor/' + file, import.meta.url).href;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);

/* Turns 21 points of a hand into a pointer. Kept apart from the camera so it can be tested on its own. */
export function gesture() {
  let x = 0.5, y = 0.5, closed = false, seen = false, up = [], tips = [], fist = 0;
  const place = p => ({ x: clamp((0.82 - p.x) / 0.64, 0.005, 0.995), y: clamp((p.y - 0.16) / 0.6, 0.005, 0.995) });
  return {
    lost() { seen = closed = false; up = []; tips = []; fist = 0; },
    read(flat, world) {
      // Between the tips of the thumb and the index finger: that spot stays put while they close.
      // The middle of the camera picture covers the whole stage, so nobody has to reach for its edges. Mirrored, like a mirror.
      const tx = clamp((0.82 - (flat[4].x + flat[8].x) / 2) / 0.64, 0.005, 0.995), ty = clamp(((flat[4].y + flat[8].y) / 2 - 0.16) / 0.6, 0.005, 0.995);
      // A still hand trembles, so slow movement is smoothed more than fast movement.
      const k = seen ? clamp(0.22 + Math.hypot(tx - x, ty - y) * 7, 0, 1) : 1;
      x += (tx - x) * k; y += (ty - y) * k; seen = true;
      // Pinch, measured against the size of the palm, so it works at any distance. Opening needs a wider gap than closing.
      const pinch = gap(world[4], world[8]) / gap(world[0], world[9]), was = closed;
      closed = closed ? pinch < 0.52 : pinch < 0.34;
      // Which fingers are raised: the tip of a folded one comes back towards the wrist, a folded thumb lies across the palm.
      // Crossing over takes a wider margin than staying, so a finger does not flicker between the two.
      const palm = gap(world[0], world[9]);
      [4, 8, 12, 16, 20].forEach((tip, i) => {
        const stretch = i ? gap(world[tip], world[0]) / gap(world[tip - 2], world[0]) : gap(world[4], world[9]) / palm + 0.4;
        up[i] = up[i] ? stretch > 1.0 : stretch > 1.12;
        if (!up[i]) { tips[i] = null; return; }
        const to = place(flat[tip]), t = tips[i] || to, q = clamp(0.3 + Math.hypot(to.x - t.x, to.y - t.y) * 7, 0, 1);
        tips[i] = { id: i, x: t.x + (to.x - t.x) * q, y: t.y + (to.y - t.y) * q };
      });
      // A fist: all four fingers folded for a few frames in a row.
      fist = up[1] || up[2] || up[3] || up[4] ? 0 : fist + 1;
      return { x, y, closed, fist: fist > 2, tips: tips.filter(Boolean), click: closed && !was && !fist, open: clamp((pinch - 0.34) / 0.9, 0, 1) };
    }
  };
}

let model;
async function load() {
  const { HandLandmarker } = await import('./vendor/vision.js');
  const files = { wasmLoaderPath: here('vision_wasm_internal.js'), wasmBinaryPath: here('vision_wasm_internal.wasm') };
  const make = delegate => HandLandmarker.createFromOptions(files, { baseOptions: { modelAssetPath: here('hand_landmarker.task'), delegate }, runningMode: 'VIDEO', numHands: 1 });
  try { return await make('GPU'); } catch (e) { return make('CPU'); }
}

/* view = { stage, glow, point } is the picture being played. point(x, y, click, tips, fist) moves it, x and y from 0 to 1; point(null) lets go.
   Its fields may change at any time: when the visitor opens another visualisation, the same camera and recogniser carry on there.
   say(key) reports the state. */
export async function start(view, say) {
  const box = document.createElement('div'), video = document.createElement('video'), draw = document.createElement('canvas'), ring = document.createElement('div');
  let stream = null, off = false, frame = 0, last = -1, lost = 0, rest = 0, told = '';
  const tell = key => { if (key !== told) { told = key; say(key); } };
  const stop = () => {
    off = true; cancelAnimationFrame(frame);
    if (stream) stream.getTracks().forEach(t => t.stop());
    box.remove(); ring.remove(); view.point(null);
    removeEventListener('pagehide', stop);
  };
  const fail = e => { stop(); throw e; };
  // Moving a video in the page pauses it, so it is started again.
  const place = () => { view.stage.append(box, ring); if (video.paused) video.play().catch(() => {}); };
  addEventListener('pagehide', stop);

  tell('ask');
  // The recogniser starts downloading while the visitor answers the camera question.
  model = model || load(); model.catch(() => { model = null; });
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false }); } catch (e) { fail(e); }
  stream.getVideoTracks()[0].addEventListener('ended', () => { if (!off) { stop(); say('ended'); } });

  video.muted = true; video.playsInline = true; video.srcObject = stream;
  box.className = 'hand-view'; ring.className = 'hand-ring'; ring.hidden = true; ring.setAttribute('aria-hidden', 'true'); box.setAttribute('aria-hidden', 'true');
  box.append(video, draw); view.stage.append(box, ring);
  let hands;
  // An interrupted start (the visitor has just moved to another page) is put right by place().
  try { await video.play().catch(e => { if (e.name !== 'AbortError') throw e; }); tell('load'); hands = await model; } catch (e) { fail(e); }
  if (off) return stop;

  const g = draw.getContext('2d'), read = gesture();
  tell('show');
  (function look() {
    if (off) return;
    frame = requestAnimationFrame(look);
    if (box.parentNode !== view.stage) place();
    const now = performance.now();
    if (video.currentTime === last || video.readyState < 2 || now < rest) return;
    last = video.currentTime;
    if (draw.width !== video.videoWidth >> 1) { draw.width = video.videoWidth >> 1; draw.height = video.videoHeight >> 1; }
    const found = hands.detectForVideo(video, now), flat = found.landmarks[0];
    // On a slow computer recognition takes turns with the picture instead of blocking it.
    const cost = performance.now() - now; rest = cost > 24 ? now + cost * 2 : 0;
    g.clearRect(0, 0, draw.width, draw.height);
    if (!flat) {
      // One missed frame is not a missing hand.
      if (++lost === 8) { read.lost(); view.point(null); ring.hidden = true; tell('show'); }
      return;
    }
    lost = 0; tell('on');
    const p = read.read(flat, found.worldLandmarks[0]);
    view.point(p.x, p.y, p.click, p.tips, p.fist);
    ring.hidden = false;
    ring.style.transform = `translate(${p.x * view.stage.clientWidth}px,${p.y * view.stage.clientHeight}px) scale(${(0.45 + p.open * 0.9).toFixed(2)})`;
    ring.classList.toggle('closed', p.closed || p.fist);
    g.lineWidth = 3; g.lineCap = 'round'; g.strokeStyle = p.closed ? '#fff' : view.glow; g.beginPath();
    BONES.forEach(([a, b]) => { g.moveTo(flat[a].x * draw.width, flat[a].y * draw.height); g.lineTo(flat[b].x * draw.width, flat[b].y * draw.height); });
    g.stroke();
    g.fillStyle = '#fff'; p.tips.map(t => t.id * 4 + 4).forEach(i => { g.beginPath(); g.arc(flat[i].x * draw.width, flat[i].y * draw.height, 5, 0, 7); g.fill(); });
  })();
  return stop;
}
