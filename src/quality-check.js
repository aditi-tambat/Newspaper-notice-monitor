// QUALITY CHECK (v8, no AI). Each input item is ONE PAGE whose two independent readings each
// returned every notice on that page. We compare them notice by notice, flag count mismatches
// (a missed notice used to be silent), then emit one item per notice as before.
const toAscii = s => String(s ?? '').replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d));
const canon = t => toAscii(t).replace(/[./-]+/g, '.').replace(/^\.+|\.+$/g, '');
const mobiles = s => [...new Set((toAscii(s).replace(/[\s-]/g, ' ').match(/(?<!\d)[6-9]\d{9}(?!\d)/g) || []))];
const clean = v => (v === undefined || v === null || String(v).trim() === '' || String(v).trim().toLowerCase() === 'null') ? '' : String(v).trim();
const PLACEHOLDER = /^(mr\.?\s+)?(my|our|the|his|her|their)\s+(client|clients|purchaser|purchasers|buyer|buyers|owner|owners)$|^(माझे|आमचे|माझ्या|आमच्या)\s+(अशील|अशिल|पक्षकार)/i;
const person = v => PLACEHOLDER.test(clean(v)) ? '' : clean(v);
const normKey = s => String(s || '').toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '');

const lev = (x, y) => { x = [...String(x || '')]; y = [...String(y || '')]; const m = Array.from({ length: x.length + 1 }, (_, i) => [i]); for (let j = 1; j <= y.length; j++) m[0][j] = j;
  for (let i = 1; i <= x.length; i++) for (let j = 1; j <= y.length; j++) m[i][j] = Math.min(m[i - 1][j] + 1, m[i][j - 1] + 1, m[i - 1][j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1)); return m[x.length][y.length]; };
const HONOR = new Set(['मौजे', 'श्री', 'श्रीमती', 'सौ', 'कु', 'ॲड', 'अॅड', 'अ‍ॅड', 'ad', 'adv', 'advocate', 'mr', 'mrs', 'ms', 'smt', 'shri', 'वगैरे']);
const wordsOf = s => String(s || '').split(/[\s,;&.()]+/).map(normKey).filter(w => w && !HONOR.has(w));
// names must match letter for letter (spelling variants such as ि / ी, or ल / ळ, count as a difference)
const sameName = (x, y) => { const a1 = wordsOf(x).sort().join(' '), b1 = wordsOf(y).sort().join(' '); if (!a1 || !b1) return true; return a1 === b1; };
const names = s => String(s || '').split(/[,;&]|\sआणि\s|\sव\s/).map(x => x.trim()).filter(Boolean);
const dateKey = s => canon((toAscii(s).match(/\d{1,2}[./-]\d{1,2}[./-]\d{2,4}/) || [''])[0]);
const parcelKeys = ps => (Array.isArray(ps) ? ps : []).map(p => canon([clean(p.gat_no) || clean(p.survey_no), clean(p.hissa_no)].filter(Boolean).join('/')) + '#' + canon(clean(p.area))).sort().join(' | ');

// do the two independent readings of the same notice agree on the important fields?
function disagreements(a, b) {
  const diff = [];
  if (!sameName(a.village, b.village)) diff.push('village');
  if (!sameName(a.taluka, b.taluka)) diff.push('taluka');
  if (!sameName(a.advocate_name, b.advocate_name)) diff.push('advocate');
  const pa = mobiles(a.contact_phone).sort().join(','), pb = mobiles(b.contact_phone).sort().join(',');
  if (pa !== pb) diff.push('phone');
  if (toAscii(clean(a.objection_days)) !== toAscii(clean(b.objection_days))) diff.push('objection days');
  const da = dateKey(clean(a.important_date)), db = dateKey(clean(b.important_date));
  if (da && db && da !== db) diff.push('date');
  if (parcelKeys(a.parcels) !== parcelKeys(b.parcels)) diff.push('survey/area numbers');
  const na = names(a.owner_seller), nb = names(b.owner_seller);
  const covered = (xs, ys) => xs.every(x => ys.some(y => sameName(x, y)));
  if (!(covered(na, nb) && covered(nb, na))) diff.push('owner names');
  return diff;
}

// pull the top-level { ... } blocks out of a string, counting braces so that nested
// parcels survive and a cut-off answer still yields the notices that did arrive
const splitObjects = s => {
  const out = [];
  let depth = 0, start = -1, inStr = false, esc = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inStr) { if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false; continue; }
    if (c === '"') { inStr = true; continue; }
    if (c === '{') { if (depth === 0) start = i; depth++; }
    else if (c === '}') { depth--; if (depth === 0 && start >= 0) { out.push(s.slice(start, i + 1)); start = -1; } }
  }
  return out;
};

// one page answer -> array of notice objects, or null if nothing could be read
const parseNotices = j => {
  let raw = '';
  if (typeof j.content === 'string') raw = j.content;
  else if (j.content && Array.isArray(j.content.parts)) raw = j.content.parts.map(p => p.text || '').join('');
  else if (typeof j.text === 'string') raw = j.text;
  raw = String(raw || '').replace(/```json|```/gi, '').trim();
  if (!raw) return null;

  try {
    const o = JSON.parse(raw.slice(raw.indexOf('{'), raw.lastIndexOf('}') + 1));
    if (o && Array.isArray(o.notices)) return o.notices;
  } catch (e) {}
  try {
    const a = JSON.parse(raw.slice(raw.indexOf('['), raw.lastIndexOf(']') + 1));
    if (Array.isArray(a)) return a;
  } catch (e) {}

  // salvage: the answer was cut off mid-array
  const idx = raw.indexOf('"notices"');
  const body = idx >= 0 ? raw.slice(idx) : raw;
  const parts = splitObjects(body).map(s => { try { return JSON.parse(s); } catch (e) { return null; } }).filter(Boolean);
  const notices = parts.filter(o => o && (o.found !== undefined || o.parcels !== undefined || o.headline !== undefined));
  return notices.length ? notices : null;
};

const pages = $('Collect Page Facts').all();
const lists = $('Parse List').all();
const firsts = $('Attach First Read').all();
const seen = new Set();
const out = [];
let listNumber = 0;

$input.all().forEach((item, i) => {
  const L = lists[i] ? lists[i].json : {};
  const P = (pages[L.factIndex] || pages[0] || { json: {} }).json;      // the facts of THIS page
  const pdfPhones = new Set(P.pdfPhones || []);
  const pdfNums = new Set(P.pdfNumberKeys || []);
  const pdfHasDigits = !!P.hasText;
  const base = { factIndex: L.factIndex, fileId: L.fileId, fileName: L.fileName, fileType: L.fileType, sourceUrl: L.sourceUrl,
    page: L.page, pageCount: L.pageCount, newspaper: L.newspaper, edition: L.edition, editionDate: L.editionDate };

  if (L.stub) {
    listNumber += 1;
    out.push({ json: Object.assign({ status: 'EMPTY', reasons: 'no notice found in this file', listNumber, noticeOnPage: 0 }, base) });
    return;
  }

  // ---- one reading of ONE notice, checked against this page's printed facts ----
  const evaluate = (d, N) => {
    const reasons = [];
    let status = 'OK';
    const flag = (s, why) => { reasons.push(why); if (s === 'REJECT') status = 'REJECT'; else if (status !== 'REJECT') status = 'REVIEW'; };

    const parcels = d && Array.isArray(d.parcels) ? d.parcels : [];
    const phones = d ? mobiles(d.contact_phone) : [];
    const listPhones = mobiles(N.phone);
    const phoneOk = phones.filter(p => pdfPhones.has(p));
    const phoneBad = phones.filter(p => !pdfPhones.has(p));

    // numbers the AI wrote (survey, hissa, gat, plot, CTS, area, date) must exist in the PDF text
    const tokensOf = txt => (toAscii(txt).match(/\d+(?:[./-]\d+)*/g) || []).map(canon).filter(k => k.replace(/\./g, '').length >= 2);
    const idText = [], strictText = [];
    parcels.forEach(p => {
      ['survey_no', 'hissa_no', 'gat_no', 'plot_no', 'cts_no'].forEach(k => idText.push(clean(p[k])));
      strictText.push(clean(p.area));
    });
    strictText.push(clean(d && d.important_date));
    const idOk = k => pdfNums.has(k) || (k.includes('.') && k.split('.').every(x => x.length < 2 || pdfNums.has(x)));
    const idToks = [...new Set(tokensOf(idText.join(' ')))];
    const strictToks = [...new Set(tokensOf(strictText.join(' ')))];
    const uniq = [...idToks, ...strictToks];
    const parcelToks = tokensOf([...idText, ...parcels.map(p => clean(p.area))].join(' '));
    const missing = [...idToks.filter(k => !idOk(k)), ...strictToks.filter(k => !pdfNums.has(k))];

    if (!d) {
      flag('REVIEW', 'this notice was missing from one of the two readings');
    } else if (d.found === false) {
      flag('REJECT', 'AI could not find this notice on the page');
    } else {
      if (pdfHasDigits) {
        if (phones.length && !phoneOk.length) flag('REJECT', 'phone not in PDF: ' + phoneBad.join(', '));
        else if (phoneBad.length) flag('REVIEW', 'phone not in PDF: ' + phoneBad.join(', '));
        if (!phones.length && listPhones.length && !listPhones.some(p => pdfPhones.has(p))) flag('REVIEW', 'list phone not in PDF');
        if (phones.length && listPhones.length && !phones.some(p => listPhones.includes(p))) flag('REVIEW', 'phone differs between list and extraction');
        if (missing.length) {
          const bad = !phoneOk.length && missing.length / uniq.length >= 0.5;
          flag(bad ? 'REJECT' : 'REVIEW', 'numbers not in PDF: ' + missing.join(', '));
        }
        // the notice date alone proves nothing: a real land notice needs survey/gat/plot/area numbers or a verified phone
        if (!parcelToks.length) {
          if (N.kind === 'development') {
            // news stories about projects rarely carry survey numbers: nothing to check here
          } else if (!phoneOk.length) {
            flag('REJECT', 'nothing in this notice can be checked against the PDF (no survey/area numbers and no verified phone)');
          } else flag('REVIEW', 'no survey/area numbers found');
        }
      } else {
        flag('REVIEW', 'this page has no text layer - numbers could not be checked against the document');
      }
      if ((Number(d.confidence) || 0) < 0.7) flag('REVIEW', 'low extraction confidence');
      if (N.village && clean(d.village) && !sameName(N.village, d.village)) flag('REVIEW', 'village read differently: list "' + N.village + '" vs notice "' + clean(d.village) + '"');
      if (N.advocate && clean(d.advocate_name) && !sameName(N.advocate, d.advocate_name)) flag('REVIEW', 'advocate read differently: list "' + N.advocate + '" vs notice "' + clean(d.advocate_name) + '"');
    }

    // survey, hissa and area that the AI paired must sit close together in the PDF text
    if (d && d.found !== false && pdfHasDigits && Array.isArray(P.pdfTokens)) {
      const T = P.pdfTokens;
      const near = (a, b) => { const A = [], B = []; T.forEach((t, k) => { if (t === a) A.push(k); if (t === b) B.push(k); }); if (!A.length || !B.length) return null; let m = 1e9; A.forEach(x => B.forEach(y => { m = Math.min(m, Math.abs(x - y)); })); return m; };
      const firstTok = s => (toAscii(s).match(/\d+(?:[./-]\d+)*/) || [''])[0] ? canon((toAscii(s).match(/\d+(?:[./-]\d+)*/) || [''])[0]) : '';
      parcels.forEach(p => {
        const sv = firstTok(clean(p.gat_no) || clean(p.survey_no)), ar = firstTok(clean(p.area)), hi = firstTok(clean(p.hissa_no));
        if (sv && ar) { const m = near(sv, ar); if (m !== null && m > 12) flag('REVIEW', 'survey ' + sv + ' and area ' + ar + ' are not next to each other in the PDF text - check the digits'); }
        if (sv && hi && hi !== sv) { const m = near(sv, hi); if (m !== null && m > 4) flag('REVIEW', 'survey ' + sv + ' and hissa ' + hi + ' are not next to each other in the PDF text - check the digits'); }
      });
    }

    // DATE YEAR REPAIR - printed Marathi confuses ४/६ and १/२, so the year is the digit that goes
    // wrong; day and month have been right in every case seen. The AI writes dates either way round
    // (14/12/2026 or 2026/12/14), so work out the format before judging the year.
    const dtxt = toAscii(clean(d && d.important_date));
    const mY = dtxt.match(/(?<!\d)(\d{4})[./-](\d{1,2})[./-](\d{1,2})(?!\d)/);                 // 2026/12/14
    const mD = mY ? null : dtxt.match(/(?<!\d)(\d{1,2})[./-](\d{1,2})[./-](\d{2,4})(?!\d)/);   // 14/12/2026
    if ((mY || mD) && L.editionDate) {
      const day = Number(mY ? mY[3] : mD[1]);
      const mon = Number(mY ? mY[2] : mD[2]);
      let y = Number(mY ? mY[1] : mD[3]); if (y < 100) y += 2000;
      const ey = Number(String(L.editionDate).slice(0, 4));
      const dd = String(day).padStart(2, '0') + '/' + String(mon).padStart(2, '0') + '/';
      if (y === ey) {
        d.important_date = dd + y;
      } else {
        const ed = new Date(String(L.editionDate) + 'T00:00:00Z');
        let best = null;
        [ey - 1, ey, ey + 1].forEach(cy => {
          const t = new Date(Date.UTC(cy, mon - 1, day));
          if (t.getUTCMonth() !== mon - 1) return;
          const gap = Math.abs((t - ed) / 86400000);
          if (!best || gap < best.gap) best = { year: cy, gap: gap };
        });
        if (best && best.gap <= 30) {
          d.important_date = dd + best.year;
          flag('REVIEW', 'year corrected ' + y + ' -> ' + best.year + ' (day and month kept; paper dated ' + L.editionDate + ')');
        } else {
          d.important_date = dd + y;
          flag('REVIEW', 'notice date year ' + y + ' is not the newspaper year ' + ey);
        }
      }
    }
    return { d, status, reasons, parcels, phones, phoneOk };
  };

  // ---- the two independent readings of this whole page ----
  const A = parseNotices(firsts[i] ? firsts[i].json.read1 || {} : {});
  const B = parseNotices(item.json);
  const expected = Number(L.noticeCount) || (L.notices || []).length;

  // RECALL CHECK: the list found N notices in this group, so each reading must return N.
  // A crowded page is split into groups, so say which group failed — otherwise a report
  // reading "3 of 5 on page 7" is impossible to trace back to the call that went wrong.
  const where = Number(L.groupCount) > 1
    ? 'group ' + L.groupIndex + ' of ' + L.groupCount + ' on page ' + L.page
    : 'page ' + L.page;
  const pageFlags = [];
  if (!A) pageFlags.push('first reading of ' + where + ' could not be read');
  else if (A.length !== expected) pageFlags.push('first reading returned ' + A.length + ' of ' + expected + ' notices in ' + where);
  if (!B) pageFlags.push('second reading of ' + where + ' could not be read');
  else if (B.length !== expected) pageFlags.push('second reading returned ' + B.length + ' of ' + expected + ' notices in ' + where);

  (L.notices || []).forEach((N, k) => {
    listNumber += 1;
    const a = A && A[k] ? A[k] : null;
    const b = B && B[k] ? B[k] : null;

    const r1 = evaluate(a, N);
    const r2 = evaluate(b, N);
    const rank = { OK: 0, REVIEW: 1, REJECT: 2 };
    const found = r => !!(r.d && r.d.found === true);
    let chosen, extra = [];
    if (found(r1) && found(r2)) {
      chosen = rank[r2.status] < rank[r1.status] ? r2 : r1;     // keep the reading that passes more checks
      const diff = disagreements(r1.d, r2.d);
      if (diff.length) extra.push('two readings differ on: ' + diff.join(', '));
    } else if (found(r1) || found(r2)) {
      chosen = found(r1) ? r1 : r2;
      extra.push('only one of two readings found this notice');
    } else {
      chosen = r1.d ? r1 : (r2.d ? r2 : r1);
    }

    let { d, status, reasons, parcels, phones, phoneOk } = chosen;
    reasons = reasons.slice();
    const flag = (s, why) => { reasons.push(why); if (s === 'REJECT') status = 'REJECT'; else if (status !== 'REJECT') status = 'REVIEW'; };
    extra.forEach(x => flag('REVIEW', x));
    pageFlags.forEach(x => flag('REVIEW', x));

    // duplicates
    const first = parcels[0] || {};
    const dupKey = normKey([clean(first.gat_no) || clean(first.survey_no), clean(first.hissa_no), clean(first.plot_no)].join('|')) + '|' + (phoneOk[0] || normKey(d && d.village)) + '|' + L.fileId;
    if (status !== 'REJECT' && d && parcels.length) {
      if (seen.has(dupKey)) flag('REJECT', 'duplicate of an earlier notice');
      else seen.add(dupKey);
    }

    const surveyText = parcels.map(p => {
      const parts = [clean(p.gat_no), clean(p.survey_no), clean(p.hissa_no), clean(p.cts_no)].filter(Boolean);
      return parts.join('/') + (clean(p.plot_no) ? ' (plot ' + clean(p.plot_no) + ')' : '');
    }).filter(Boolean);

    out.push({
      json: Object.assign({}, base, {
        noticeOnPage: N.noticeOnPage,
        listNumber,
        extract: d || {},
        listFirstWords: N.firstWords,
        status,
        confidence: status === 'OK' ? 0.9 : status === 'REVIEW' ? 0.6 : 0,
        reasons: reasons.join('; '),
        headline: clean(d && d.headline) || N.heading,
        village: clean(d && d.village) || '',
        taluka: clean(d && d.taluka) || '',
        survey: toAscii(surveyText.join('; ')),
        surveyList: parcels.map(p => toAscii([clean(p.gat_no) || clean(p.survey_no), clean(p.hissa_no)].filter(Boolean).join('/'))).filter(Boolean),
        area: toAscii(parcels.map(p => clean(p.area)).filter(Boolean).join('; ')),
        areaList: parcels.map(p => toAscii(clean(p.area))).filter(Boolean),
        owner: person(d && d.owner_seller),
        buyer: person(d && d.buyer_client),
        advocate: person(d && d.advocate_name),
        phone: phones.join(' / '),
        objectionDays: toAscii(clean(d && d.objection_days)),
        noticeDate: toAscii(clean(d && d.important_date)).replace(/\s*[.\-]\s*/g, '/'),
        summary: clean(d && d.summary),
        listHeading: N.heading,
        listPhone: N.phone,
        listKind: N.kind
      })
    });
  });
});

return out;
