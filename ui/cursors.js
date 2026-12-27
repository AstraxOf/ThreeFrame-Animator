// ---------- Loading show and preview cursors (purely visual) ----------
(() => {
  const css = document.createElement('style');
  css.textContent = `
#cur,#boot{position:fixed;inset:0;pointer-events:none;overflow:hidden}
#cur{z-index:60}
#boot{z-index:50;pointer-events:auto}
.ghost,.card{position:absolute;left:0;top:0;will-change:transform,opacity}
.ghost{color:var(--c);filter:drop-shadow(0 3px 5px #0009)}
.ghost span{position:absolute;left:16px;top:18px;padding:2px 8px;border-radius:4px 10px 10px 10px;background:var(--c);color:#0b0d10;font:700 12px "Segoe UI",sans-serif;white-space:nowrap}
.card{width:84px;height:44px;box-sizing:border-box;border-radius:6px;border:2px solid var(--c);background:#17181c center/cover;color:#fff;font:600 10px 'Segoe UI',sans-serif;padding:2px 5px;overflow:hidden;white-space:nowrap;text-shadow:0 1px 3px #000}
#curbtn.on{outline:2px solid var(--acc,#25d9d0)}`;
  document.head.append(css);

  const es = () => lang === 'es';
  const SLOW = 2.2;   // higher = slower pointers
  const COLORS = ['#25d9d0', '#ffc247', '#ff6b8a', '#8ea2ff', '#7ee081', '#d693ff', '#ff9a50', '#6fd0ff'];
  const ROLES = () => es() ? ['Escenas', 'Audio', 'Color', 'Cámara', 'Cortes', 'Textos', 'Luces', 'Efectos'] : ['Scenes', 'Audio', 'Color', 'Camera', 'Cuts', 'Text', 'Lights', 'Effects'];
  const div = (cls, i) => { const e = document.createElement('div'); e.className = cls; e.style.setProperty('--c', COLORS[i % 8]); return e; };
  const ghost = i => {
    const e = div('ghost', i);
    e.innerHTML = '<svg width="22" height="24" viewBox="0 0 22 24"><path d="M2 2l17 9-8 2-4 8z" fill="currentColor" stroke="#fff" stroke-width="1.5"/></svg><span></span>';
    e.lastChild.textContent = ROLES()[i % 8];
    return e;
  };
  const move = (x, y) => `translate(${x}px,${y}px)`;

  // ---- while loading: the cursor team works while scenes load. Audio and media first (tab click and drag), then every scene as soon as it appears ----
  const openFolder = useFolder, loadOne = loadScene, loadFile = loadMedia;
  let boot = null, state = null;
  const extra = document.createElement('style');
  extra.textContent = `body.booting .clip{visibility:hidden}#boot{pointer-events:none}.block{position:absolute;pointer-events:auto}
.ring{position:absolute;left:0;top:0;width:30px;height:30px;margin:-15px;border-radius:50%;border:2px solid var(--c);opacity:0}
.card canvas{position:absolute;left:0;bottom:2px;width:100%;height:26px}
.skel{border-radius:6px;background:linear-gradient(100deg,#1f2026 30%,#34363f 50%,#1f2026 70%) 0 0/300% 100%;animation:shine 1.3s linear infinite}
@keyframes shine{to{background-position:-300% 0}}
.wait{position:absolute;left:0;top:0;height:44px}
.loadbox{position:absolute;transform:translate(-50%,-50%);width:230px;padding:14px 16px;border-radius:12px;background:#17171bf2;border:1px solid var(--line);text-align:center}
.loadbox i{display:block;width:26px;height:26px;margin:0 auto 8px;border-radius:50%;border:3px solid var(--line);border-top-color:var(--acc);animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(1turn)}}
.loadbox progress{margin-top:8px}`;
  document.head.append(extra);
  const rect = s => $(s).getBoundingClientRect();
  const add = (cls, i) => { const e = div(cls, i); boot.append(e); return e; };
  const rowOf = clip => $(`#${clip.track} .track[data-lane="${clip.lane || 0}"]`);
  const slot = clip => { const r = rowOf(clip).getBoundingClientRect(); return [r.left + clip.start * px, r.top + 4]; };
  const size = (el, clip) => el.style.width = Math.max(40, clip.dur * px - 3) + 'px';
  const label = (text, color) => { const c = add('ghost', color); c.innerHTML = ghost(color).innerHTML; c.lastChild.textContent = text; return c; };
  const wait = ms => new Promise(r => setTimeout(r, ms));
// una animacion nunca puede detener al editor: si no hay cuadros en pantalla, se da por terminada
const nativeAnimate = Element.prototype.animate;
Element.prototype.animate = function (frames, options) {
  const a = nativeAnimate.call(this, frames, options);
  if (options?.iterations !== Infinity) setTimeout(() => { if (a.playState === 'running') { try { a.finish(); } catch {} } }, (typeof options === 'number' ? options : options?.duration || 0) + 500);
  return a;
};
  const ring = (x, y, color) => add('ring', color).animate([{ transform: move(x, y) + ' scale(.4)', opacity: 1 }, { transform: move(x, y) + ' scale(1.8)', opacity: 0 }], 450);
  const center = r => [r.left + r.width / 2, r.top + r.height / 2];

  function progress() {
    const { done, total, box } = state;
    box.querySelector('b').textContent = done < total ? (es() ? 'Cargando ' : 'Loading ') + done + ' / ' + total : (es() ? 'Cargando\u2026' : 'Loading\u2026');
    box.querySelector('progress').value = total ? done / total : 1;
  }

  // a cursor keeps its place between jobs and floats there, so it never freezes
  async function glide(cursor, to, ms) {
    const from = cursor.at;
    cursor.at = to;
    cursor.el.getAnimations().forEach(a => a.cancel());
    const bend = [(from[0] + to[0]) / 2 + 26, (from[1] + to[1]) / 2 - 30];
    cursor.el.style.transform = move(...to);
    await cursor.el.animate([{ transform: move(...from) }, { transform: move(...bend) }, { transform: move(...to) }], { duration: ms * SLOW, easing: 'ease-in-out' }).finished;
  }
  function hover(cursor) {
    const [x, y] = cursor.at;
    cursor.el.animate([{ transform: move(x, y) }, { transform: move(x + 26, y - 20) }, { transform: move(x - 14, y - 6) }, { transform: move(x, y) }], { duration: 1700, iterations: Infinity, easing: 'ease-in-out' });
  }

  // go to the item, click it, drag it to its place on the timeline and drop it
  async function carry(cursor, item, art, speed) {
    const { clip, skeleton } = item, color = cursor.color;
    // the strip is born on top of the scene thumbnail and shrinks on its way to the timeline
    // the list may have been rebuilt meanwhile: take the thumbnail that is on screen now, never the window corner
    if (!art.getClientRects().length) {
      if (clip.track !== 'a' && $('#scenes').hidden) $('nav button[data-tab="scenes"]').click();
      art = [...$(clip.track === 'a' ? '#audios' : scenes[clip.file] ? '#scenes' : '#media').children].find(e => e.title === clip.file)?.firstElementChild;
      if (!art?.getClientRects().length) { skeleton.remove(); return; }
    }
    art.scrollIntoView({ block: 'nearest' });
    const r = art.getBoundingClientRect(), from = [r.left, r.top];
    const hand = center(r);
    await glide(cursor, hand, 450 * speed);
    ring(...hand, color);
    const card = add('card', color);
    card.textContent = clipName(clip);
    size(card, clip);
    const last = { width: card.style.width, height: '44px' }, first = { width: r.width + 'px', height: r.height + 'px' };
    if (clip.track === 'a') {
      const picture = Object.assign(document.createElement('canvas'), { width: 600, height: 52 });
      wave(picture, audios[clip.file].peaks, clip.in, clip.in + clip.dur * (clip.speed || 1));
      card.append(picture);
    } else card.style.backgroundImage = `url(${media[clip.file]?.thumb || scenes[clip.file]?.thumb})`;
    Object.assign(card.style, first, { transform: move(...from) });
    await wait(300 * speed);
    const to = slot(clip), grip = Math.min(parseFloat(last.width), 90) / 2, end = [to[0] + grip, to[1] + 22], ms = 850 * speed;
    const bend = [(hand[0] + end[0]) / 2 + 26 - (r.width / 2 + grip) / 2, (hand[1] + end[1]) / 2 - 30 - (r.height / 2 + 22) / 2];
    Object.assign(card.style, last, { transform: move(...to) });
    await Promise.all([
      card.animate([{ ...first, transform: move(...from) }, { width: (r.width + parseFloat(last.width)) / 2 + 'px', height: (r.height + 44) / 2 + 'px', transform: move(...bend) }, { ...last, transform: move(...to) }], { duration: ms * SLOW, easing: 'ease-in-out' }).finished,
      glide(cursor, end, ms)
    ]);
    ring(...end, color);
    skeleton.remove();
    item.card = card;
  }

  // the cursor travels to a tab, clicks it and the panel really changes
  async function openTab(name, cursor) {
    const tab = $(`nav button[data-tab="${name}"]`);
    if (tab.classList.contains('on')) return;
    const to = center(tab.getBoundingClientRect());
    await glide(cursor, to, 600);
    ring(...to, cursor.color);
    tab.click();
    await wait(250);
  }

  // one worker at a time on the screen for audio and media; up to three together for scenes
  async function director(mine, run) {
    const team = [];
    const member = (k, name) => {
      if (team[k]) return team[k];
      const el = label(name, k), at = center(rect('#screen'));
      el.style.transform = move(...at);
      return team[k] = { el, at, color: k };
    };
    while (boot === mine) {
      const { extras, ready: queue } = run;
      if (extras.length && !run.pendingExtras()) {
        const audio = kind(extras[0]) === 'audio', files = extras.filter(f => audio === (kind(f) === 'audio'));
        files.forEach(f => extras.splice(extras.indexOf(f), 1));
        const box = audio ? '#audios' : '#media', name = audio ? 'Audio' : 'Media';
        list(box, Object.keys(audio ? audios : media).filter(k => audio === (kind(k) === 'audio')), audio ? 'a' : 'v');
        const todo = run.items.filter(i => files.includes(i.clip.file));
        const crew = [...Array(Math.min(4, todo.length)).keys()].map(k => { const c = member(k, name); c.el.lastChild.textContent = name; return c; });
        if (crew.length) await openTab(audio ? 'audios' : 'media', crew[0]);
        await Promise.all(crew.map(async (cursor, k) => {
          await wait(k * 180);
          while (todo.length) {
            const item = todo.shift(), art = [...$(box).children].find(e => e.title === item.clip.file)?.firstElementChild;
            if (art) await carry(cursor, item, art, .8); else item.skeleton.remove();
          }
          hover(cursor);
        }));
        if (!run.extras.length && crew.length) {
          await openTab('scenes', crew[0]);
          crew.forEach((c, k) => c.el.lastChild.textContent = ROLES()[[0, 2, 3, 1][k]]);
        }
      } else if (queue.length && !run.pendingExtras()) {
        const jobs = queue.splice(0, 3);
        const speed = run.loaded ? .65 : 1;   // loading is over: do not keep the person waiting
        await Promise.all(jobs.map(async (item, k) => {
          const cursor = member(k, ROLES()[[0, 2, 3][k]]);
          const art = run.holders.get(item.clip.file)?.firstChild;
          await wait(k * 160 * speed);
          if (!art) return item.skeleton.remove();
          if (k === 0) art.scrollIntoView({ block: 'nearest' });
          await carry(cursor, item, art, speed);
          hover(cursor);
        }));
      } else if (run.loaded && !queue.length) break;
      else await wait(80);
    }
    await Promise.all(team.filter(Boolean).map(c => c.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 250, fill: 'forwards' }).finished));
  }

  // called when a scene, audio, image or video has finished loading (or failed)
  function ready(file) {
    if (!state || !state.files.has(file)) return;
    state.files.delete(file);
    state.done++;
    const s = scenes[file];
    if (s) try { s.win.__seek(3000); s.thumb = thumb(s.canvas, s.canvas.width, s.canvas.height); } catch {}
    const holder = state.holders.get(file);
    if (holder && s?.thumb) {
      const img = Object.assign(new Image(), { src: s.thumb });
      img.style.cssText = 'width:100%;height:96px;object-fit:cover;border-radius:6px;display:block';
      holder.firstChild.replaceWith(img);
    }
    const mine = state.items.filter(i => i.clip.file === file);
    if (mine.length) {
      if (s) state.ready.push(...mine);
      else if (media[file] || audios[file]) state.extras.push(file);
      else mine.forEach(i => i.skeleton.remove());
    }
    progress();
  }

  const reposition = () => state?.items.forEach(({ clip, skeleton, card }) => {
    const el = card || skeleton;
    size(el, clip);
    el.style.transform = move(...slot(clip));
  });

  loadScene = async function (file) {
    try { await loadOne(file); }
    finally { if (boot) ready(file); }
  };
  loadMedia = async function (file) {
    try { await loadFile(file); }
    finally { if (boot) ready(file); }
  };

  useFolder = async function (p) {
    if (!p) return;
    p.key ||= newWindow ? 'new:' + Date.now() : p.folder;
    boot?.remove(); removeEventListener('resize', reposition);
    proj = p; clips = [];
    const read = key => { try { return JSON.parse(localStorage.getItem(key + p.key)) || []; } catch { return []; } };
    const files = new Set([...p.scenes, ...p.audios, ...(p.media || []), ...read('i:')]);
    const saved = read('p:').filter(c => files.has(c.file));
    const count = (key, track) => Math.max(1, +localStorage.getItem(key + p.key) || 1, ...saved.filter(c => c.track === track).map(c => (c.lane || 0) + 1));
    lanes = count('l:', 'a'); vlanes = count('vl:', 'v');
    timeline(); // empty tracks, so there is somewhere to drop things
    document.body.classList.add('booting');
    const mine = boot = document.createElement('div'); mine.id = 'boot';
    document.body.append(mine);
    $('nav button[data-tab="scenes"]').click();
    // only the timeline is blocked, so tabs and buttons still answer
    const block = add('block', 0), tl = rect('#tl');
    Object.assign(block.style, { left: tl.left + 'px', top: tl.top + 'px', width: '100%', height: '100%' });

    const items = saved.filter(c => rowOf(c)).map(clip => {
      const skeleton = add('wait skel', 0);
      size(skeleton, clip); skeleton.style.transform = move(...slot(clip));
      return { clip, skeleton };
    });
    const holders = new Map(p.scenes.map(file => {
      const row = document.createElement('div'); row.className = 'item';
      row.innerHTML = '<div class="skel" style="height:96px"></div><span></span>';
      row.lastChild.textContent = file.replace(/\.html?$/i, '');
      return [file, row];
    }));
    $('#scenes').replaceChildren(...holders.values());
    $('#media').replaceChildren(); $('#audios').replaceChildren();

    const view = rect('#stage'), box = add('loadbox', 0);
    box.innerHTML = '<i></i><b></b><progress max="1" value="0"></progress>';
    Object.assign(box.style, { left: view.left + view.width / 2 + 'px', top: view.top + view.height / 2 + 'px' });

    const run = state = { files, total: files.size, done: 0, items, holders, box, ready: [], extras: [], loaded: false };
    run.pendingExtras = () => items.some(i => run.files.has(i.clip.file) && kind(i.clip.file) !== 'scene');
    progress();
    addEventListener('resize', reposition);
    const show = director(mine, run).catch(e => console.warn(e));
    try {
      await openFolder(p);
      run.loaded = true;
      box.querySelector('i').remove();
      await show;   // the cursors drop what they still carry, then the real timeline appears
    } finally {
      run.loaded = true;
      mine.remove();
      if (boot === mine) {
        boot = null; state = null; document.body.classList.remove('booting'); removeEventListener('resize', reposition);
        $('nav button[data-tab="scenes"]').click();
      }
    }
  };

  // ---- preview cursors: they show up over the editor while things happen ----
  const layerEl = document.createElement('div'); layerEl.id = 'cur';
  document.body.append(layerEl);
  let on = localStorage.getItem('cursors') !== '0', turn = 0, last = 0;
  const MAX = 4;
  // ---- MCP work: every job has its own animation, on top of what is already on screen ----
  const fx = document.createElement('style');
  fx.textContent = `.fx{position:absolute;left:0;top:0;box-sizing:border-box;will-change:transform,opacity}
.piece{border-radius:6px;border:2px solid var(--c);background:#17181c repeat-x left bottom/auto 44px;color:#fff;font:600 11px "Segoe UI",sans-serif;padding:3px 9px;overflow:hidden;white-space:nowrap;box-shadow:0 8px 22px #000a}
.blade{width:2px;background:#fff;box-shadow:0 0 8px 2px var(--c),0 0 22px 6px var(--c)}
.shard{width:5px;height:5px;background:var(--c);border-radius:1px}
.pill{padding:7px 12px 9px;border-radius:9px;background:#17171bf2;border:1px solid var(--c);color:#fff;font:600 12px "Segoe UI",sans-serif;white-space:nowrap;box-shadow:0 10px 28px #000b}
.pill i{display:block;height:3px;margin-top:6px;border-radius:2px;background:var(--c);transform-origin:left}`;
  document.head.append(fx);
  const hidden = new Map(), hide = document.createElement('style');
  document.head.append(hide);
  const paint = () => hide.textContent = [...hidden.keys()].map(id => `.clip[data-id="${id}"]{visibility:hidden}`).join('');
  let tour = 0;   // any click, key or AI preview stops the camera tour
  for (const type of ['pointerdown', 'keydown']) addEventListener(type, () => tour++, true);
  const mark = (ids, n) => { ids.forEach(id => { const v = (hidden.get(id) || 0) + n; v > 0 ? hidden.set(id, v) : hidden.delete(id); }); paint(); };
  const jobs = [];
  let working = false, building = 0;
  const say = (en, sp) => es() ? sp : en;
  const seen = e => e && e.getClientRects().length;
  const clipEl = id => id && document.querySelector(`.clip[data-id="${id}"]`);
  const show = id => { clipEl(id)?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return clipEl(id); };
  const title = clip => base(clip.file).replace(/\.html?$/i, '');
  const put = (cls, color, style, under) => { const e = div('fx ' + cls, color); Object.assign(e.style, style); (under?.parentNode || layerEl).insertBefore(e, under || null); return e; };
  const piece = (color, x, r, text, image, under) => put('piece', color, { width: r.width + 'px', height: r.height + 'px', transform: move(x, r.top), backgroundImage: image || '' }, under);
  const play_ = (e, frames, ms, easing = 'cubic-bezier(.2,.8,.2,1)') => e.animate(frames, { duration: ms * SLOW, easing, fill: 'forwards' }).finished;
  const spot = (x, y, k) => { const r = put('ring', k); r.className = 'ring'; play_(r, [{ transform: move(x, y) + ' scale(.3)', opacity: 1 }, { transform: move(x, y) + ' scale(2)', opacity: 0 }], 450).then(() => r.remove()); };
  async function tap(cur, x, y, speed) {
    spot(x, y, cur.color);
    await play_(cur.el.firstChild, [{ transform: 'scale(1)' }, { transform: 'scale(.72)' }, { transform: 'scale(1)' }], Math.max(90, 180 * speed));
  }
  async function press(cur, el, speed) {
    if (!seen(el)) return;
    const to = center(el.getBoundingClientRect());
    await glide(cur, to, 480 * speed);
    await tap(cur, ...to, speed);
  }
  // drag a card from one rectangle to another and let it settle
  async function haul(cur, from, to, text, image, speed) {
    const size_ = r => ({ width: Math.max(40, r.width) + 'px', height: r.height + 'px' });
    const card = piece(cur.color, from.left, from, text, image, cur.el);
    card.textContent = text;
    const grip = r => [r.left + Math.min(r.width, 90) / 2, r.top + 22];
    try {
      card.style.visibility = 'hidden';
      await glide(cur, center(from), 420 * speed);
      card.style.visibility = '';
      await tap(cur, ...center(from), speed);
      const ms = 780 * speed, hand = center(from), end = grip(to);
      const half = { width: (from.width + to.width) / 2, height: (from.height + to.height) / 2 };
      const mid = move((hand[0] + end[0]) / 2 + 26 - (from.width / 2 + (end[0] - to.left)) / 2, (hand[1] + end[1]) / 2 - 30 - (from.height / 2 + 22) / 2);
      await Promise.all([play_(card, [{ ...size_(from), transform: move(from.left, from.top) }, { ...size_(half), transform: mid }, { ...size_(to), transform: move(to.left, to.top) }], ms, 'ease-in-out'), glide(cur, end, ms)]);
      spot(...end, cur.color);
    } finally { card.remove(); }
  }
  // razor: the whole clip, a glowing blade, then the two halves snap apart
  async function razor(cur, first, second, speed) {
    await press(cur, $('#cut'), speed);
    show(second);
    const a = clipEl(first)?.getBoundingClientRect(), b = clipEl(second)?.getBoundingClientRect(), clip = clips.find(c => c.id === first);
    if (!a || !b || !clip) return;
    const x = b.left, y = a.top, image = clipEl(first).style.backgroundImage;
    const whole = piece(cur.color, a.left, { top: y, width: b.right - a.left, height: a.height }, '', image, cur.el);
    whole.textContent = title(clip);
    let blade, halves = [];
    try {
      await glide(cur, [x, y - 6], 520 * speed);
      blade = put('blade', 4, { height: a.height + 24 + 'px', transformOrigin: 'top' }, cur.el);
      const at = move(x - 1, y - 12);
      await Promise.all([play_(blade, [{ transform: at + ' scaleY(0)' }, { transform: at + ' scaleY(1)' }], Math.max(90, 260 * speed), 'ease-in'), glide(cur, [x, y + a.height], Math.max(90, 260 * speed))]);
      whole.remove();
      spot(x, y + a.height / 2, 4);
      halves = [a, b].map(r => { const h = piece(cur.color, r.left, r, '', image, cur.el); h.textContent = title(clip); return h; });
      await Promise.all([...halves.map((h, i) => { const r = [a, b][i], gap = i ? 9 : -9; return play_(h, [{ transform: move(r.left, y), filter: 'brightness(2.2)' }, { transform: move(r.left + gap, y), filter: 'brightness(1.2)', offset: .45 }, { transform: move(r.left, y), filter: 'brightness(1)' }], Math.max(180, 520 * speed)); }), play_(blade, [{ opacity: 1 }, { opacity: 0 }], Math.max(150, 380 * speed))]);
    } finally { whole.remove(); blade?.remove(); halves.forEach(h => h.remove()); }
  }
  // trim: the edge is dragged from the old length to the new one
  async function trim(cur, id, old, speed) {
    const node = show(id);
    if (!node) return;
    const now_ = node.getBoundingClientRect(), left = Math.abs(now_.left - old.left) > 2;
    const card = piece(cur.color, old.left, { top: now_.top, width: old.width, height: now_.height }, '', node.style.backgroundImage, cur.el);
    card.textContent = node.firstChild.textContent;
    try {
      const from = left ? old.left : old.left + old.width, to = left ? now_.left : now_.right, y = now_.top + now_.height / 2, ms = 700 * speed;
      await glide(cur, [from, y], 440 * speed);
      await tap(cur, from, y, speed);
      await Promise.all([play_(card, [{ transform: move(old.left, now_.top), width: old.width + 'px' }, { transform: move(now_.left, now_.top), width: now_.width + 'px' }], ms, 'ease-in-out'), glide(cur, [to, y], ms)]);
      spot(to, y, cur.color);
    } finally { card.remove(); }
  }
  async function erase(cur, old, speed) {
    const r = old.rect, card = piece(2, r.left, r, '', old.image, cur.el), bits = [];
    card.textContent = old.text;
    try {
      await glide(cur, center(r), 420 * speed);
      await tap(cur, ...center(r), speed);
      await press(cur, $('#del'), speed);
      for (let i = 0; i < 18; i++) {
        const s = put('shard', 2), x = r.left + r.width * Math.random(), y = r.top + r.height * Math.random();
        bits.push(s);
        play_(s, [{ transform: move(x, y), opacity: 1 }, { transform: move(x + (Math.random() - .5) * 70, y + (Math.random() - .7) * 60) + ' rotate(220deg)', opacity: 0 }], 520);
      }
      await play_(card, [{ transform: move(r.left, r.top) + ' scale(1)', opacity: 1, filter: 'brightness(2)' }, { transform: move(r.left, r.top) + ' scale(.9,.1)', opacity: 0, filter: 'brightness(1)' }], Math.max(160, 380 * speed));
      await wait(180 * speed);
    } finally { card.remove(); bits.forEach(s => s.remove()); }
  }
  // floating label with what changed, next to the clip
  async function tell(cur, id, text, speed) {
    const node = show(id);
    if (!node) return;
    const r = node.getBoundingClientRect(), x = r.left + Math.min(r.width / 2, 120), y = r.top + r.height / 2;
    await glide(cur, [x, y], 460 * speed);
    await tap(cur, x, y, speed);
    const pill = put('pill', cur.color, {}, cur.el), bar = document.createElement('i');
    pill.textContent = text; pill.append(bar);
    const at = move(Math.max(8, Math.min(x - 20, innerWidth - pill.offsetWidth - 8)), r.top - pill.offsetHeight - 10);
    try {
      play_(bar, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], Math.max(250, 700 * speed));
      await play_(pill, [{ transform: at + ' scale(.8)', opacity: 0 }, { transform: at + ' scale(1)', opacity: 1, offset: .18 }, { transform: at + ' scale(1)', opacity: 1, offset: .85 }, { transform: at + ' scale(.96)', opacity: 0 }], Math.max(400, 1100 * speed), 'ease-out');
    } finally { pill.remove(); }
  }
  async function work() {
    working = true;
    layerEl.replaceChildren();
    const el = ghost(0), start = center(rect('#screen'));
    el.style.transform = move(...start);
    el.firstChild.style.transformOrigin = '0 0';
    layerEl.append(el);
    const cur = { el, at: start, color: 0 };
    while (jobs.length) {
      const job = jobs.shift();
      const speed = Math.max(.5, 1 / (1 + jobs.length * .3));   // the longer the queue, the faster the hand
      cur.color = job.color; el.style.setProperty('--c', COLORS[job.color]); el.lastChild.textContent = job.name;
      const others = [];
      while (job.audio && others.length < 3 && jobs[0]?.audio) others.push(jobs.shift());
      if (others.length && $('#audios').hidden) { const tab = $('nav button[data-tab="audios"]'); await press(cur, tab, speed); tab.click(); }
      const helpers = others.map((o, k) => {
        const h = ghost(k + 1);
        h.lastChild.textContent = o.name; h.style.transform = move(...cur.at); h.firstChild.style.transformOrigin = '0 0';
        layerEl.append(h);
        return { el: h, at: [...cur.at], color: k + 1 };
      });
      await Promise.all([job, ...others].map(async (o, k) => {
        await wait(k * 180);
        try { await Promise.race([o.run(k ? helpers[k - 1] : cur, speed), wait(20000)]); } catch (e) { console.warn(e); }
        o.end();
      }));
      helpers.forEach(h => h.el.remove());
      [...layerEl.children].forEach(e => { if (e !== el && !e.classList.contains('ring')) e.remove(); });
    }
    working = false;
    play_(el, [{ opacity: 1 }, { opacity: 0 }], 300).then(() => el.remove());
  }
  // ids: the real clips stay hidden until their animation has finished
  function queue(color, name, run, ids = [], audio = false) {
    if (!aiWork || !on || boot || document.hidden) return;
    for (const id of ['#mcpdlg', '#setdlg', '#subdlg']) if ($(id).open) $(id).close();   // a modal window would cover the cursors
    mark(ids, 1);
    jobs.push({ color, name, run, audio, end: () => mark(ids, -1) });
    if (!working) work();
  }
  function place(id, before) {
    queue(before ? 3 : 0, before ? say('Move', 'Mover') : say('Add', 'A\u00f1adir'), async (cur, speed) => {
      const clip = clips.find(x => x.id === id);
      if (!clip) return;
      let from = before;
      if (!from) {
        const tab = clip.track === 'a' ? 'audios' : scenes[clip.file] ? 'scenes' : 'media';
        const button = $(`nav button[data-tab="${tab}"]`);
        if ($('#' + tab).hidden) { await press(cur, button, speed); button.click(); }
        const item = [...$('#' + tab).children].find(e => e.title === clip.file);
        item?.scrollIntoView({ block: 'nearest' });
        from = (item?.firstElementChild || item)?.getBoundingClientRect();
      }
      const node = show(id);
      if (from && node) await haul(cur, from, node.getBoundingClientRect(), title(clip), node.style.backgroundImage, speed);
    }, [id], clips.find(x => x.id === id)?.track === 'a');
  }
  const click = (color, name, selector) => queue(color, name, (cur, speed) => press(cur, $(selector), speed));
  const logEl = document.createElement('div');
  logEl.id = 'tflog'; logEl.hidden = true;
  logEl.style.cssText = 'position:fixed;z-index:59;pointer-events:none;box-sizing:border-box;padding:8px 10px;border-radius:10px;background:#17171bf2;border:1px solid #25d9d0;color:#fff;font:600 12px "Segoe UI",sans-serif';
  document.body.append(logEl);
  let logTimer = 0, entries = [];
  const fmt = v => typeof v === 'number' ? v.toFixed(2) : typeof v === 'boolean' ? (v ? say('yes', 's\u00ed') : 'no') : String(v ?? '').slice(0, 24);
  function note(text) {
    entries = [...entries, text].slice(-6);
    logEl.replaceChildren(...[say('Automatic changes', 'Cambios autom\u00e1ticos'), ...entries].map((line, i) => Object.assign(document.createElement('div'), { textContent: line, style: i ? 'margin-top:3px;font-weight:400' : 'color:#25d9d0' })));
    const r = $('#insp').getBoundingClientRect();
    Object.assign(logEl.style, { left: r.left + 4 + 'px', width: Math.max(180, r.width - 8) + 'px', bottom: Math.max(8, innerHeight - r.bottom + 4) + 'px' });
    logEl.hidden = false;
    clearTimeout(logTimer);
    logTimer = setTimeout(() => { logEl.hidden = true; entries = []; }, 10000);
  }
  function watch(name, then) {
    const real = actions[name];
    actions[name] = (args = {}) => {
      const node = clipEl(args.id);
      const before = node && { rect: node.getBoundingClientRect(), image: node.style.backgroundImage, text: node.firstChild.textContent, clip: { ...clips.find(c => c.id === args.id) } };
      const done = result => { try { then(args, result, before); } catch (e) { console.warn(e); } return result; };
      const result = real(args);
      return result?.then ? result.then(done) : done(result);
    };
  }
  const PROPS = { speed: 'speed', volume: 'volume', zoom: 'scale', x: 'x', y: 'y', opacity: 'opacity', brightness: 'brightness', contrast: 'contrast', saturation: 'saturation', fadeIn: 'fadeIn', fadeOut: 'fadeOut', title: 'title', subtitle: 'subtitle', showText: 'showText' };
  const realPreview = actions.preview_frame;
  actions.preview_frame = args => { tour++; return realPreview(args); };
  watch('add_clip', (args, r) => { if (!r.parts) place(r.id); });
  watch('update_clip', (args, r, before) => {
    const old = before?.rect, now_ = clipEl(args.id)?.getBoundingClientRect();
    if (old && now_) {
      if (Math.abs(old.width - now_.width) > 2) queue(1, say('Trim', 'Recortar'), (cur, speed) => trim(cur, args.id, old, speed), [args.id]);
      else if (Math.abs(old.left - now_.left) > 2 || Math.abs(old.top - now_.top) > 2) place(args.id, old);
    }
    const clip = clips.find(c => c.id === args.id);
    const changedKeys = Object.keys(PROPS).filter(k => args[k] !== undefined && clip && (before?.clip[k] ?? DEFAULTS[k]) !== clip[k]);
    for (const k of changedKeys) note((clip.part ? clip.partName : title(clip)) + ' \u00b7 ' + tr(PROPS[k]) + ': ' + fmt(before?.clip[k] ?? DEFAULTS[k]) + ' \u2192 ' + fmt(clip[k]));
    for (const k of changedKeys)
      queue(5, say('Adjust', 'Ajustar'), async (cur, speed) => {
        if (!await adjust(cur, args.id, k, before?.clip[k] ?? DEFAULTS[k], speed)) await tell(cur, args.id, tr(PROPS[k]) + ' ' + String(args[k]).slice(0, 24), speed);
      });
  });
  watch('split_clip', (args, r) => { if (r.first !== r.second) queue(4, say('Cut', 'Cortar'), (cur, speed) => razor(cur, r.first, r.second, speed), [r.first, r.second]); });
  watch('delete_clip', (args, r, before) => { if (before) queue(2, say('Delete', 'Borrar'), (cur, speed) => erase(cur, before, speed)); });
  watch('set_transition', args => note(say('Transition', 'Transici\u00f3n') + ': ' + tr(args.type)) || (args.id ? [args.id] : clips.filter(c => c.track === 'v' && c.start > 0).map(c => c.id)).slice(0, 8).forEach(id => queue(7, say('Transition', 'Transici\u00f3n'), (cur, speed) => tell(cur, id, '\u25c6 ' + tr(args.type), speed))));
  watch('import_media', () => click(1, say('Import', 'Importar'), '#import'));
  watch('undo', () => click(4, say('Undo', 'Deshacer'), '#undo'));
  watch('save_project', () => click(4, say('Save', 'Guardar'), '#psave'));
  watch('export_video', () => click(4, say('Export', 'Exportar'), '#export'));
  async function marquee(cur) {
    const nodes = [...document.querySelectorAll('.clip')], rs = nodes.map(n => n.getBoundingClientRect()), tl = rect('#tl');
    if (!nodes.length) return;
    const x0 = Math.min(tl.right - 4, Math.max(...rs.map(r => r.right)) + 24), y0 = Math.min(tl.bottom - 4, Math.max(...rs.map(r => r.bottom)) + 10);
    const x1 = Math.max(tl.left + 2, Math.min(...rs.map(r => r.left)) - 10), y1 = Math.max(tl.top + 2, Math.min(...rs.map(r => r.top)) - 8);
    const box = document.createElement('div');
    box.style.cssText = 'position:fixed;z-index:59;pointer-events:none;box-sizing:border-box;border:2px solid var(--acc,#25d9d0);background:#25d9d030';
    try {
      await glide(cur, [x0, y0], 500);
      await tap(cur, x0, y0, 1);
      cur.el.getAnimations().forEach(a => a.cancel());
      document.body.append(box);
      const began = performance.now();
      for (let k = 0; k < 1;) {
        await new Promise(r => { requestAnimationFrame(r); setTimeout(r, 100); });
        k = Math.min(1, (performance.now() - began) / 1600);
        const e = k * k * (3 - 2 * k), x = x0 + (x1 - x0) * e, y = y0 + (y1 - y0) * e;
        const l = Math.min(x0, x), r = Math.max(x0, x), top = Math.min(y0, y), bottom = Math.max(y0, y);
        Object.assign(box.style, { left: l + 'px', top: top + 'px', width: r - l + 'px', height: bottom - top + 'px' });
        nodes.forEach((n, i) => n.classList.toggle('sel', rs[i].left < r && rs[i].right > l && rs[i].top < bottom && rs[i].bottom > top));
        cur.at = [x, y]; cur.el.style.transform = move(x, y);
      }
      await wait(250);
      box.remove();
      select([...clips]);
      await press(cur, $('#del'), 1);
      await wait(200);
    } finally { box.remove(); }
  }
  const clearNow = actions.vaciar_linea_de_tiempo;
  actions.vaciar_linea_de_tiempo = () => {
    if (!aiWork || !on || boot || document.hidden || exporting || !clips.length) return clearNow();
    tour++;
    return new Promise((res, rej) => queue(1, say('Select all', 'Seleccionar todo'), async cur => {
      try { await marquee(cur); } finally { try { res(clearNow()); } catch (e) { rej(e); } }
    }));
  };
  const buildEl = document.createElement('div');
  buildEl.className = 'tf-build';
  buildEl.style.cssText = 'position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:61';
  document.body.append(buildEl);
  // ---- a whole scene at once: several very fast hands drop the strips, each part appears when dropped ----
  showBuild = ids => {
    const list = ids.filter(id => !pending.has(id));
    if (!on || boot || document.hidden || exporting || !list.length) return;
    for (const id of ['#mcpdlg', '#setdlg', '#subdlg']) if ($(id).open) $(id).close();
    list.forEach(id => pending.add(id)); mark(list, 1); building++; draw();
    if (!working) layerEl.replaceChildren();   // decorative cursors leave before the builders arrive
    if ($('#scenes').hidden) $('nav button[data-tab="scenes"]').click();   // strips are taken from their scene, never from a corner
    const rest = [...list], drop = id => { if (!pending.delete(id)) return; mark([id], -1); if (!playing && !exporting) draw(); };
    const hand = async k => {
      const el = ghost(k), from_ = center(rect('#screen'));
      el.style.transform = move(...from_); el.firstChild.style.transformOrigin = '0 0';
      buildEl.append(el);
      const cur = { el, at: from_, color: k };
      el.lastChild.textContent = say('Build', 'Montar') + ' ' + (k + 1);
      await wait(k * 50);
      while (rest.length) {
        const id = rest.shift();
        try {
          const clip = clips.find(c => c.id === id), node = clip && show(id);
          if (node) {
            const item = [...$('#scenes').children].find(e => e.title === clip.file);
            item?.scrollIntoView({ block: 'nearest' });
            const source = item || $('#scenes').firstElementChild || $('nav button[data-tab="scenes"]');
            const from = (source.firstElementChild || source).getBoundingClientRect();
            await Promise.race([haul(cur, from, node.getBoundingClientRect(), clipName(clip), node.style.backgroundImage, .55), wait(8000)]);
          }
        } catch (e) { console.warn(e); }
        drop(id);
      }
      await play_(el, [{ opacity: 1 }, { opacity: 0 }], 200);
      el.remove();
    };
    Promise.all([...Array(Math.min(working ? MAX - 1 : MAX, list.length)).keys()].map(hand)).finally(() => { list.forEach(drop); building--; }).then(() => tourCameras(ids));
  };

  // ---- the camera hand: opens each cut in the right panel and drags the playhead through it ----
  async function tourCameras(ids) {
    const cuts = clips.filter(c => c.cam && !c.hidden && ids.includes(c.id)).sort((a, b) => a.start - b.start);
    const gen = ++tour, alive = () => gen === tour && on && !playing && !exporting;
    if (!cuts.length || !alive()) return;
    const back = t, el = ghost(3), from = center(rect('#screen'));
    el.lastChild.textContent = say('Camera', 'C\u00e1mara');
    el.style.transform = move(...from); el.firstChild.style.transformOrigin = '0 0';
    buildEl.append(el);
    const cur = { el, at: from, color: 3 };
    building++;
    try {
      for (const c of cuts) {
        if (!alive()) break;
        const node = show(c.id);
        if (!node) continue;
        await press(cur, node, .45);
        if (!alive()) break;
        select([c]);
        const control = $('#insp [data-key="zoom"]');
        if (control) { control.scrollIntoView({ block: 'nearest' }); await press(cur, control, .5); }
        // the preview plays the movement of this cut while the hand drags the playhead
        el.getAnimations().forEach(a => a.cancel());
        const ruler = rect('#ruler'), began = performance.now(), ms = Math.min(1100, c.dur * 280) * SLOW;
        for (let k = 0; k < 1 && alive();) {
          await new Promise(r => { requestAnimationFrame(r); setTimeout(r, 100); });
          k = Math.min(1, (performance.now() - began) / ms);
          seek(c.start + k * (c.dur - .01));
          const head = $('#head').getBoundingClientRect();
          cur.at = [head.left, ruler.top + 6];
          el.style.transform = move(...cur.at);
        }
      }
    } catch (e) { console.warn(e); }
    building--;
    if (gen === tour && !playing && !exporting) seek(back);
    play_(el, [{ opacity: 1 }, { opacity: 0 }], 200).then(() => el.remove());
  }

  // a changed value: the hand takes the control in the right panel and slides it from the old value to the new one
  async function adjust(cur, id, key, old, speed) {
    const clip = clips.find(c => c.id === id);
    if (!clip) return false;
    show(id); select([clip]);
    const input = $(`#insp [data-key="${key}"]`);
    if (!input) return false;
    input.scrollIntoView({ block: 'nearest' });
    const r = input.getBoundingClientRect(), to = clip[key];
    if (input.type !== 'range' || typeof old !== 'number' || typeof to !== 'number') { await press(cur, input, speed); return true; }
    const x = v => r.left + 7 + (r.width - 14) * Math.max(0, Math.min(1, (v - input.min) / (input.max - input.min)));
    const gen = tour, out = input.parentElement.querySelector('output');
    const set = v => { input.value = v; if (out) out.textContent = v.toFixed(2); };
    set(old);
    const row = input.parentElement;
    row.style.cssText += ';outline:2px solid #25d9d0;outline-offset:2px;border-radius:6px;background:#25d9d022';
    await glide(cur, [x(old), r.top + r.height / 2], 380 * speed);
    await tap(cur, x(old), r.top + r.height / 2, speed);
    el_: {
      cur.el.getAnimations().forEach(a => a.cancel());
      const began = performance.now(), ms = Math.max(600, 900 * speed) * 1.5;
      for (let k = 0; k < 1;) {
        await new Promise(r => { requestAnimationFrame(r); setTimeout(r, 100); });
        if (gen !== tour || exporting) break el_;
        k = Math.min(1, (performance.now() - began) / ms);
        const v = old + (to - old) * k;
        set(v);
        cur.at = [x(v), r.top + r.height / 2];
        cur.el.style.transform = move(...cur.at);
        // the preview follows the slider; speed also changes the length, so it is left alone
        if (key !== 'speed') { clip[key] = v; draw(); }
      }
    }
    if (key !== 'speed') { clip[key] = to; draw(); }
    set(to);
    await wait(350);
    row.style.outline = row.style.background = '';
    return true;
  }
  

  // pressing play clears any decorative cursor still on screen (MCP work is left alone)
  const startPlay = play;
  play = function () { if (!working) layerEl.replaceChildren(); startPlay(); };

  const btn = document.createElement('button'); btn.id = 'curbtn'; const name = () => btn.textContent = es() ? 'Cursor animado' : 'Preview cursor';
  name();
  $('#lang').addEventListener('change', name);
  btn.classList.toggle('on', on);
  btn.onclick = () => {
    on = !on; localStorage.setItem('cursors', on ? '1' : '0');
    btn.classList.toggle('on', on);
    if (!on) layerEl.replaceChildren();
  };
  $('#theater').before(btn);
})();
