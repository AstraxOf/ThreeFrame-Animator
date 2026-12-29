// ---------- Copy, cut, paste and duplicate clips (keyboard and right click) ----------
Object.assign(L.en, { cbCopy: 'Copy', cbCut: 'Cut', cbPaste: 'Paste', cbDup: 'Duplicate', cbDel: 'Delete', cbCopied: 'Copied', cbNone: 'Those files are not in this project' });
Object.assign(L.es, { cbCopy: 'Copiar', cbCut: 'Cortar', cbPaste: 'Pegar', cbDup: 'Duplicar', cbDel: 'Eliminar', cbCopied: 'Copiado', cbNone: 'Esos archivos no están en este proyecto' });

(() => {
  let clipboard = [];
  const usable = c => c.kind === 'text' || scenes[c.file] || audios[c.file] || media[c.file];

  function copy() {
    const list = picked();
    if (!list.length) return false;
    clipboard = structuredClone(list);
    msg(tr('cbCopied') + ': ' + list.length);
    return true;
  }
  function cut() { if (!exporting && copy()) remove(); }

  // Each source layer keeps its own layer if it is free there; otherwise it goes to another free one, or to a new one
  function place(made, track) {
    const mine = made.filter(c => c.track === track);
    const count = track === 'a' ? lanes : vlanes;
    let min = 0;
    for (const from of [...new Set(mine.map(c => c.lane || 0))].sort((a, b) => a - b)) {
      const group = mine.filter(c => (c.lane || 0) === from);
      const free = i => !clips.some(o => o.track === track && (o.lane || 0) === i && group.some(c => c.start < end(o) - .01 && end(c) > o.start + .01));
      // video only moves upwards, so the copy is never hidden under what was already there
      const options = track === 'a' ? [from, ...Array(count).keys()] : [...Array(count).keys()].filter(i => i >= from);
      const to = options.find(i => i >= min && i < count && free(i)) ?? Math.max(count, min);
      group.forEach(c => c.lane = to);
      min = to + 1;
    }
  }

  function paste(at = t, source = clipboard) {
    if (exporting || !source.length) return;
    const list = source.filter(usable);
    if (!list.length) return msg(tr('cbNone'));
    remember(); pause();
    const shift = at - Math.min(...list.map(c => c.start));
    const insts = new Map();   // pieces of a scene get their own copy of the scene, so they are edited apart
    const made = list.map(o => {
      const c = { ...structuredClone(o), id: crypto.randomUUID(), start: o.start + shift };
      if (c.kind === 'text') c.file = 'text:' + crypto.randomUUID();
      if (o.inst) {
        if (!insts.has(o.inst)) insts.set(o.inst, crypto.randomUUID());
        c.inst = insts.get(o.inst); c.base += shift;
      }
      return c;
    });
    place(made, 'v'); place(made, 'a');
    lanes = Math.max(lanes, ...made.filter(c => c.track === 'a').map(c => c.lane + 1));
    localStorage.setItem('l:' + proj.key, lanes);
    clips.push(...made); growLanes(); save();
    select(made); draw();
  }

  function duplicate() {
    const list = picked();
    if (list.length) paste(Math.max(...list.map(end)), structuredClone(list));
  }

  addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey || exporting || document.querySelector('dialog[open]') || e.target.matches('textarea,input:not([type=range]):not([type=checkbox])')) return;
    const action = { c: copy, x: cut, v: () => paste(), d: duplicate }[e.key.toLowerCase()];
    if (action) { e.preventDefault(); action(); }
  });

  // ----- right click menu -----
  const style = document.createElement('style');
  style.textContent = '#cmenu{position:fixed;z-index:20;min-width:170px;padding:4px;background:var(--raise);border:1px solid var(--line);border-radius:8px;box-shadow:0 8px 24px #0008}#cmenu button{display:flex;justify-content:space-between;gap:18px;width:100%;background:none;text-align:left}#cmenu button:not(:disabled):hover{background:var(--line)}#cmenu button:disabled{opacity:.4}#cmenu small{color:var(--mute)}';
  document.head.append(style);
  const menu = Object.assign(document.createElement('div'), { id: 'cmenu', hidden: true });
  document.body.append(menu);
  const close = () => menu.hidden = true;

  $('#inner').addEventListener('contextmenu', e => {
    e.preventDefault();
    if (exporting) return;
    pause();
    const node = e.target.closest('.clip'), c = node && clips.find(o => o.id === node.dataset.id);
    const at = snap(timeAt(e));
    if (c && !picked().includes(c)) select([c]);
    const item = (label, keys, on, run) => {
      const b = Object.assign(document.createElement('button'), { disabled: !on, onclick: () => { close(); run(); } });
      b.append(Object.assign(document.createElement('span'), { textContent: tr(label) }), Object.assign(document.createElement('small'), { textContent: keys }));
      return b;
    };
    const some = picked().length > 0;
    menu.replaceChildren(
      item('cbCopy', 'Ctrl+C', some, copy), item('cbCut', 'Ctrl+X', some, cut),
      item('cbPaste', 'Ctrl+V', clipboard.length, () => paste(at)),
      item('cbDup', 'Ctrl+D', some, duplicate), item('cbDel', 'Supr', some, remove));
    menu.hidden = false;
    menu.style.left = Math.min(e.clientX, innerWidth - menu.offsetWidth - 4) + 'px';
    menu.style.top = Math.min(e.clientY, innerHeight - menu.offsetHeight - 4) + 'px';
  });
  addEventListener('pointerdown', e => { if (!menu.contains(e.target)) close(); }, true);
  addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  addEventListener('blur', close);
})();
