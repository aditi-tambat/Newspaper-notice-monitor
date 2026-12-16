// BUILD LOG ROW: one row per newspaper file, with the new quality counts
const now = $now.setZone('Asia/Kolkata').toFormat('yyyy-MM-dd HH:mm');
const pages = $('Collect Page Facts').all();
const lists = $('List Notices').all();
const byFile = {};

pages.forEach((p, i) => {
  const P = p.json;
  const f = byFile[P.fileId] = byFile[P.fileId] || { P, pages: 0, unverifiedPages: new Set(), listProblems: [], notices: 0, ok: 0, review: 0, reject: 0 };
  f.pages += 1;
  const j = lists[i] ? lists[i].json : {};
  let raw = '';
  if (typeof j.content === 'string') raw = j.content;
  else if (j.content && Array.isArray(j.content.parts)) raw = j.content.parts.map(x => x.text || '').join('');
  else if (typeof j.text === 'string') raw = j.text;
  raw = raw.replace(/```json|```/gi, '').trim();
  if (!raw) f.listProblems.push('page ' + P.page + ': no AI answer');
  else if (!/\]\s*$/.test(raw)) f.listProblems.push('page ' + P.page + ': list was cut off');
});

$input.all().forEach(it => {
  const n = it.json;
  const f = byFile[n.fileId];
  if (!f || n.status === 'EMPTY') return;
  f.notices += 1;
  if (pages[n.factIndex] && !pages[n.factIndex].json.hasText) f.unverifiedPages.add(n.factIndex);
  if (n.status === 'OK') f.ok += 1;
  else if (n.status === 'REVIEW') f.review += 1;
  else f.reject += 1;
});

return Object.values(byFile).map(f => {
  const errs = [];
  if (f.reject) errs.push(f.reject + ' notice(s) rejected by the quality check and not saved');
  if (f.listProblems.length) errs.push(f.listProblems.join(', '));
  if (f.unverifiedPages.size) errs.push('notices on ' + f.unverifiedPages.size + ' page(s) with no readable text: numbers could not be checked');
  return { json: {
    Run_Time: now,
    Source_Type: f.P.fileType === 'pdf' ? 'PDF' : 'Image',
    Newspaper: f.P.newspaper, Edition: f.P.edition, Edition_Date: f.P.editionDate, File_Name: f.P.fileName,
    Pages: f.pages,
    OCR_Status: f.unverifiedPages.size === 0 ? 'VERIFIED_AGAINST_PDF' : f.unverifiedPages.size >= f.pages ? 'NOT_VERIFIED' : 'PARTLY_VERIFIED',
    Numbers_To_Check: f.review,
    Unclear_Count: 0,
    Notices_Found: f.notices,
    Relevant_Found: f.ok + f.review,
    Errors: errs.join('; '),
    _fileId: f.P.fileId
  } };
});
