// The dashcam player. Without it the page is a plain list, top to bottom; with it, the steps play one at a time.
// It doesn't start by itself and makes no sound.
(function () {
  const rp = document.querySelector(".rp"); if (!rp) return;
  const steps = [...rp.querySelectorAll(".rp-step")], end = rp.querySelector(".rp-end"), list = rp.querySelector(".rp-steps");
  if (!steps.length) return;
  const total = Math.max(1, Number(rp.dataset.seconds) * 1000), purse = rp.querySelector(".rp-purse"), changes = rp.querySelector(".rp-changes"), clock = rp.querySelector(".rp-clock"), fill = rp.querySelector(".rp-fill"), track = rp.querySelector(".rp-track");
  const places = [...rp.querySelectorAll(".rp-strip li")], calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const money = (p) => "£" + (Number(p) / 100).toFixed(2), mmss = (ms) => Math.floor(ms / 60000) + ":" + String(Math.floor(ms / 1000) % 60).padStart(2, "0");
  rp.classList.add("js");
  for (const m of rp.querySelectorAll(".rp-mark")) m.style.left = m.dataset.pct + "%";
  let at = -1, timer = null, speed = 1;

  const controls = rp.querySelector(".rp-controls");
  const button = (label, text, fn) => { const b = document.createElement("button"); b.type = "button"; b.className = "rp-btn"; b.setAttribute("aria-label", label); b.textContent = text; b.addEventListener("click", fn); controls.append(b); return b; };
  button("Back to the start", "Start", () => { stop(); show(0); });
  button("One step back", "Back", () => { stop(); show(Math.max(0, at - 1)); });
  const play = button("Play", "Play", () => (timer ? stop() : go()));
  play.classList.add("rp-play");
  button("One step on", "Next", () => { stop(); show(Math.min(steps.length - 1, at + 1)); });
  const pick = document.createElement("select"); pick.setAttribute("aria-label", "Speed");
  for (const s of [1, 2, 4, 8]) { const o = document.createElement("option"); o.value = String(s); o.textContent = s + "×"; pick.append(o); }
  pick.addEventListener("change", () => { speed = Number(pick.value); }); controls.append(pick);
  const all = button("Show every step at once", "All", () => { stop(); show(steps.length - 1); });
  void all;

  function show(i, moved = true) {
    at = i; const s = steps[i];
    steps.forEach((x, k) => { x.hidden = k > i; x.classList.toggle("now", k === i); });
    purse.textContent = money(s.dataset.purse); changes.textContent = s.dataset.changes; clock.textContent = mmss(Number(s.dataset.t));
    fill.style.width = Math.min(100, (100 * Number(s.dataset.t)) / total) + "%";
    places.forEach((p) => p.classList.toggle("here", p.dataset.at === s.dataset.at));
    end.hidden = i < steps.length - 1;
    // On a laptop the steps scroll in their own box; on a phone the page itself scrolls, with the controls along the bottom.
    if (list.scrollHeight > list.clientHeight + 4) list.scrollTo({ top: s.offsetTop - list.offsetTop - list.clientHeight / 2, behavior: calm ? "auto" : "smooth" });
    else if (moved) s.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
  }
  const wait = (s) => (s.classList.contains("news") || s.classList.contains("quiet") || s.classList.contains("bad") ? 2600 : s.classList.contains("say") || s.classList.contains("own") ? 2200 : s.classList.contains("go") ? 600 : 1100) / speed;
  function go() { if (at >= steps.length - 1) show(0); play.textContent = "Pause"; play.setAttribute("aria-label", "Pause"); tick(); }
  function tick() { timer = setTimeout(() => { if (at >= steps.length - 1) return stop(); show(at + 1); tick(); }, wait(steps[Math.max(0, at)])); }
  function stop() { clearTimeout(timer); timer = null; play.textContent = "Play"; play.setAttribute("aria-label", "Play"); }
  track.addEventListener("click", (e) => { const r = track.getBoundingClientRect(), t = ((e.clientX - r.left) / r.width) * total; let k = 0; steps.forEach((s, i) => { if (Number(s.dataset.t) <= t) k = i; }); stop(); show(k); });
  show(0, false);
})();
