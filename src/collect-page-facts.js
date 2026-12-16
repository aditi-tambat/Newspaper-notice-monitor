// PAGE FACTS: one item per PDF page. Keeps each page's own phone numbers and numbers (the hard facts)
// BEFORE the AI sees anything. A page with no text layer is marked unverified, since there is nothing to check against.
const toAscii = s => String(s ?? '').replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d));
const canon = t => toAscii(t).replace(/[./-]+/g, '.').replace(/^\.+|\.+$/g, '');

const out = [];
$input.all().forEach((item, fi) => {
  let pages = item.json.text;
  if (!Array.isArray(pages)) pages = [pages || ''];
  const meta = $('Read File Name').itemMatching(fi).json;
  const bin = $('Download file').itemMatching(fi).binary;
  pages.forEach((t, pi) => {
    const raw = toAscii(t || '');
    const phones = [...new Set(raw.match(/(?<!\d)[6-9]\d{9}(?!\d)/g) || [])];
    const toks = raw.match(/\d+(?:[./-]\d+)*/g) || [];
    const keys = [...new Set(toks.map(canon).filter(k => k.replace(/\./g, '').length >= 2))];
    out.push({
      json: {
        fileId: meta.fileId, fileName: meta.fileName, fileType: meta.fileType,
        newspaper: meta.newspaper, edition: meta.edition, editionDate: meta.editionDate, sourceUrl: meta.sourceUrl,
        page: pi + 1, pageCount: pages.length,
        pdfPhones: phones, pdfNumberKeys: keys,
        pdfTokens: toks.map(canon),
        hasText: keys.length > 20,
        pageChars: raw.length
      },
      binary: bin
    });
  });
});
return out;
