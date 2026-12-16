// PARSE LIST (v8.1): ONE ITEM PER GROUP OF NOTICES.
//
// v8.0 sent a whole page to the extraction step in one call. That worked on light pages and
// failed on crowded ones: a 15-notice page overran the answer limit and came back empty.
// Here a page is split into GROUPS of at most MAX_PER_CALL notices, so the size of one
// answer no longer depends on how crowded the page is. A light page still costs one group.
const MAX_PER_CALL = 5;

const toAscii = s => String(s ?? '').replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d));
const mobiles = s => [...new Set(toAscii(s).replace(/[\s-]/g, ' ').match(/(?<!\d)[6-9]\d{9}(?!\d)/g) || [])];
const pages = $('Attach Page PDF').all();

// split n notices into near-equal groups, none bigger than MAX_PER_CALL.
// 12 -> 4,4,4   15 -> 5,5,5   6 -> 3,3   1 -> 1   (never a lone leftover of 1)
const groupSizes = n => {
  const count = Math.max(1, Math.ceil(n / MAX_PER_CALL));
  const base = Math.floor(n / count);
  const extra = n % count;
  return Array.from({ length: count }, (_, g) => base + (g < extra ? 1 : 0));
};

const out = [];
const foundInFile = {};

$input.all().forEach((item, i) => {
  const P = pages[i].json;
  const j = item.json;
  let raw = '';
  if (typeof j.content === 'string') raw = j.content;
  else if (j.content && Array.isArray(j.content.parts)) raw = j.content.parts.map(p => p.text || '').join('');
  else if (typeof j.text === 'string') raw = j.text;
  raw = raw.replace(/```json|```/gi, '').trim();

  const entries = [];
  (raw.match(/\{[^{}]*\}/g) || []).forEach(s => { try { const o = JSON.parse(s); if (o && typeof o === 'object') entries.push(o); } catch (e) {} });

  const phoneSet = new Set(P.pdfPhones || []);
  const seen = new Map();
  const notices = entries.map((x, k) => {
    const all10 = mobiles(x.phone);
    const good = P.hasText ? all10.filter(p => phoneSet.has(p)) : all10;   // no text layer: nothing to check against
    const phone = good.join(' / ');
    const key = [String(x.village).replace(/\s+/g, ''), phone, String(x.first_words).replace(/\s+/g, '')].join('|');
    const occurrence = (seen.get(key) || 0) + 1;
    seen.set(key, occurrence);
    return {
      noticeOnPage: k + 1,            // true position on the page — kept for the sheet
      kind: x.kind || 'notice',
      heading: x.heading || '',
      village: x.village || '',
      taluka: x.taluka || '',
      advocate: x.advocate || '',
      phone,
      firstWords: x.first_words || '',
      occurrence
    };
  });

  foundInFile[P.fileId] = (foundInFile[P.fileId] || 0) + notices.length;
  if (!notices.length) return;          // a page with no notices costs no extraction call at all

  const sizes = groupSizes(notices.length);
  let cursor = 0;

  sizes.forEach((size, g) => {
    const group = notices.slice(cursor, cursor + size);
    cursor += size;

    // The numbered list the extraction prompt reads. Numbered 1..size WITHIN THIS GROUP —
    // the AI is asked for exactly this many objects in exactly this order, so local
    // numbering is what keeps the count rule unambiguous.
    const brief = group.map((n, k) =>
      (k + 1) + '. heading: "' + n.heading + '" | village: "' + n.village +
      '" | taluka: "' + n.taluka + '" | advocate: "' + n.advocate +
      '" | phone: "' + n.phone + '" | starts with: "' + n.firstWords + '"'
    ).join('\n');

    out.push({
      json: {
        factIndex: i, fileId: P.fileId, fileName: P.fileName, fileType: P.fileType,
        newspaper: P.newspaper, edition: P.edition, editionDate: P.editionDate, sourceUrl: P.sourceUrl,
        page: P.page, pageCount: P.pageCount,
        noticeCount: group.length,          // what the prompt asks for
        noticesOnPage: notices.length,      // for the log, so a crowded page is visible
        groupIndex: g + 1,
        groupCount: sizes.length,
        notices: group,
        noticeBrief: brief,
        stub: false
      },
      binary: pages[i].binary               // every group of a page carries that same page
    });
  });
});

// a file where no page held a notice still gets one stub item, so that it is logged and moved
const done = new Set();
pages.forEach((p, i) => {
  const f = p.json.fileId;
  if (foundInFile[f] || done.has(f)) return;
  done.add(f);
  out.push({
    json: {
      factIndex: i, fileId: f, fileName: p.json.fileName, fileType: p.json.fileType,
      newspaper: p.json.newspaper, edition: p.json.edition, editionDate: p.json.editionDate,
      sourceUrl: p.json.sourceUrl, page: 1, pageCount: p.json.pageCount,
      noticeCount: 0, noticesOnPage: 0, groupIndex: 1, groupCount: 1,
      notices: [], noticeBrief: '', stub: true
    },
    binary: p.binary
  });
});

return out;
