// Attach only this page's PDF to each page item, instead of the whole newspaper.
// If the split is missing for any reason, the item passes through unchanged,
// so the worst case is the old behaviour, never a crash.

let splitItems = [];
try { splitItems = $('PDF-LIB').all(); } catch (e) { splitItems = []; }

const splitByFile = {};
splitItems.forEach(s => {
  const n = s.json && s.json.originalFileName;
  if (n) splitByFile[n] = s;
});

const pageKeys = bin => Object.keys(bin || {}).sort((a, b) => {
  const na = Number(String(a).replace(/\D/g, ''));
  const nb = Number(String(b).replace(/\D/g, ''));
  if (Number.isFinite(na) && Number.isFinite(nb) && na !== nb) return na - nb;
  return String(a).localeCompare(String(b));
});

return $input.all().map(item => {
  const j = item.json;
  const split = splitByFile[j.fileName];
  if (!split || !split.binary) return item;
  const keys = pageKeys(split.binary);
  const key = keys[j.page - 1];
  if (!key) return item;
  return { json: j, binary: { data: split.binary[key] } };
});