// ---------- Manual transitions: drag a card onto a cut, drag its marker to set the duration ----------
(() => {
  Object.assign(L.en, { transTab: 'Transitions', transHint: 'Drag one onto a cut, or double-click to use it on the selected clip. Drag the marker on the clip to set the duration; × removes it.', transPick: 'Use transitions on a video clip (in 3D scenes, on a camera strip)' });
  Object.assign(L.es, { transTab: 'Transiciones', transHint: 'Arrastra una sobre un corte, o haz doble clic para usarla en el clip seleccionado. Arrastra la marca del clip para cambiar la duración; × la quita.', transPick: 'Las transiciones van en un clip de video (en escenas 3D, en una tira de cámara)' });
  const MIME = 'application/x-tf-transition';

  const style = document.createElement('style');
  style.textContent = `
nav{grid-template-columns:repeat(4,minmax(0,1fr))}nav span{font-size:10.5px}
.tcard div{position:relative;height:52px;border-radius:6px;border:1px solid var(--line);background:var(--video);overflow:hidden}.tcard:hover div{border-color:var(--acc)}
.tcard i{position:absolute;inset:0;background:var(--audio);transform:translateX(50%)}
.tcard.none i{display:none}
.tcard:hover i{animation:1.2s ease-in-out infinite alternate}
.tcard.fade:hover i{animation-name:t-fade}.tcard.black:hover i{animation-name:t-black}.tcard.white:hover i{animation-name:t-white}
.tcard.slideLeft:hover i{animation-name:t-left}.tcard.slideUp:hover i{animation-name:t-up}.tcard.wipe:hover i{animation-name:t-wipe}.tcard.zoomIn:hover i{animation-name:t-zoom}
@keyframes t-fade{from{transform:none;opacity:0}to{transform:none;opacity:1}}
@keyframes t-black{0%{transform:none;background:var(--video)}50%{transform:none;background:#000}100%{transform:none;background:var(--audio)}}
@keyframes t-white{0%{transform:none;background:var(--video)}50%{transform:none;background:#fff}100%{transform:none;background:var(--audio)}}
@keyframes t-left{from{transform:translateX(100%)}to{transform:none}}
@keyframes t-up{from{transform:translateY(100%)}to{transform:none}}
@keyframes t-wipe{from{transform:none;clip-path:inset(0 100% 0 0)}to{transform:none;clip-path:inset(0)}}
@keyframes t-zoom{from{transform:scale(1.6);opacity:0}to{transform:none;opacity:1}}
.clip.tover{border-color:var(--acc);filter:brightness(1.4)}
.tmark{position:absolute;left:7px;bottom:2px;height:17px;display:flex;justify-content:flex-end;border-radius:4px;background:linear-gradient(90deg,#25d9d055,#25d9d0cc);cursor:ew-resize;z-index:1}
.tmark button{width:16px;height:17px;padding:0;background:none;color:#042423;font-weight:700}`;
  document.head.append(style);

  function apply(c, type) {
    if (exporting) return;
    if (!c || c.track !== 'v' || !composes(c)) return msg(tr('transPick'));
    remember(); pause(); msg('');
    c.transition = type; c.transDur ??= .6;
    multi.clear(); sel = c; changed();
  }

  $('#transitions').replaceChildren(...TRANSITIONS.map(type => {
    const e = document.createElement('div');
    e.className = 'item tcard ' + type; e.draggable = true;
    e.innerHTML = '<div><i></i></div><span data-i18n="' + type + '"></span>';
    e.ondragstart = ev => ev.dataTransfer.setData(MIME, type);
    e.ondblclick = () => apply(sel, type);
    return e;
  }));
  // a transition card must not open the "new track" strips: the clips would move under the pointer
  addEventListener('dragenter', e => { if (e.dataTransfer.types.includes(MIME)) document.body.classList.remove('dragging'); });

  function marker(node, c) {
    const m = document.createElement('div'), off = document.createElement('button');
    m.className = 'tmark'; m.title = tr(c.transition) + '  ' + tdur(c).toFixed(1) + ' s';
    m.style.width = Math.max(18, tdur(c) * px) + 'px';
    off.textContent = '×'; off.title = tr('none');
    off.onpointerdown = e => e.stopPropagation();
    off.onclick = () => apply(c, 'none');
    m.append(off);
    m.onpointerdown = ev => {
      ev.stopPropagation();
      if (exporting) return;
      pause();
      const from = c.transDur ?? .6, x = ev.clientX;
      let moved = false;
      drag(e => {
        if (!moved && Math.abs(e.clientX - x) < 3) return;
        if (!moved) { remember(); moved = true; }
        c.transDur = Math.round(Math.max(.1, Math.min(2, c.dur, from + (e.clientX - x) / px)) * 10) / 10;
        timeline(); draw();
      }, () => { if (moved) changed(); });
    };
    node.append(m);
  }

  function decorate(node) {
    const c = clips.find(c => c.id === node.dataset.id);
    if (!c || c.track !== 'v') return;
    node.ondragover = e => { if (!e.dataTransfer.types.includes(MIME)) return; e.preventDefault(); e.stopPropagation(); node.classList.add('tover'); };
    node.ondragleave = () => node.classList.remove('tover');
    node.ondrop = e => {
      const type = e.dataTransfer.getData(MIME);
      if (!type) return;
      e.preventDefault(); e.stopPropagation(); node.classList.remove('tover');
      // the right half of a clip means the cut with the next one
      const box = node.getBoundingClientRect();
      const next = e.clientX > box.left + box.width / 2 && clips.find(o => o !== c && sameTrack(o, c) && Math.abs(o.start - end(c)) < .05 && composes(o));
      apply(next || c, type);
    };
    if (composes(c) && tdur(c)) marker(node, c);
  }

  const paintTimeline = timeline;
  timeline = function () { paintTimeline(); document.querySelectorAll('.clip').forEach(decorate); };
})();
