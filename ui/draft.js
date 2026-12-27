// ---------- Preview quality ----------
// Low (default) renders each scene at half size: 4 times fewer pixels. Export is always full size.
const sizes = document.createElement('style');
sizes.textContent = '#frames iframe{width:270px;height:480px}#frames.full iframe{width:540px;height:960px}';
document.head.append(sizes);

const quality = document.createElement('select');
quality.id = 'quality';
quality.title = 'Vista previa / Preview';
const names = () => {
  const es = lang === 'es', value = quality.value || localStorage.getItem('quality') || 'low';
  quality.replaceChildren(new Option(es ? 'Vista previa: baja' : 'Preview: low', 'low'), new Option(es ? 'Vista previa: alta' : 'Preview: high', 'high'));
  quality.value = value;
};
names();
$('#theater').before(quality);
$('#lang').addEventListener('change', names);

function applyQuality() {
  const high = quality.value === 'high';
  $('#frames').classList.toggle('full', high);
  const { w, h } = FORMATS[format], k = high ? 1 : .5; screen.width = w * k; screen.height = h * k;
}
// Scenes read their size when they start, so a size change reloads them
async function reloadScenes(files) {
  for (const file of files) {
    const old = scenes[file];
    if (!old) continue;
    await loadScene(file);
    scenes[file].thumb = old.thumb;
    old.frame.remove();
  }
}
applyQuality();
quality.onchange = async () => {
  if (exporting) return;
  pause(); localStorage.setItem('quality', quality.value);
  quality.disabled = $('#export').disabled = true;
  try { applyQuality(); await reloadScenes(Object.keys(scenes)); }
  finally { quality.disabled = $('#export').disabled = false; msg(''); draw(); }
};

const fullRender = render;
render = async function (out, seconds) {
  const used = [...new Set(clips.map(c => c.file))], low = quality.value === 'low';
  quality.disabled = true; exporting = true;   // busy from the start: scenes reload before the first frame
  try {
    if (low) { $('#frames').classList.add('full'); await reloadScenes(used); }
    await fullRender(out, seconds);
  } finally {
    exporting = false; applyQuality();
    if (low) await reloadScenes(used);
    quality.disabled = false; draw();
  }
};
