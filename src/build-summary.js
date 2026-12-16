// >>> WHO RECEIVES THE DAILY EMAIL: change ONLY the address between the quotes <<<
const EMAIL_TO = 'recipient-one@example.com, recipient-two@example.com';

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const now = $now.setZone('Asia/Kolkata');
const since = now.minus({ hours: 24 });

// ---------- data ----------
// Notices not yet emailed
const notices = $('Read Notices').all().map(i => i.json)
  .filter(r => r.Notice_ID && !String(r.Emailed || '').trim())
  .sort((a, b) => String(a.Newspaper).localeCompare(String(b.Newspaper)) || (a.Page - b.Page));

// Parcels grouped by notice
const parcelsByNotice = {};
$('Read Parcels').all().map(i => i.json).filter(r => r.Notice_ID).forEach(p => {
  (parcelsByNotice[p.Notice_ID] = parcelsByNotice[p.Notice_ID] || []).push(p);
});

// Newspapers processed in the last 24 hours
const logs = $('Read Log').all().map(i => i.json).filter(r => {
  if (!r.Run_Time) return false;
  const t = DateTime.fromFormat(String(r.Run_Time), 'yyyy-MM-dd HH:mm', { zone: 'Asia/Kolkata' });
  return t.isValid && t >= since;
});

// ---------- parcel text ----------
const parcelText = list => (list || []).map(p => {
  const parts = [];
  if (p.Survey_No) parts.push('Survey ' + p.Survey_No + (p.Hissa_No ? ' / Hissa ' + p.Hissa_No : ''));
  if (p.Gat_No) parts.push('Gat ' + p.Gat_No);
  if (p.Plot_No) parts.push('Plot ' + p.Plot_No);
  if (p.CTS_No) parts.push('CTS ' + p.CTS_No);
  const area = p.Area ? ` (${p.Area}${p.Area_Unit ? ' ' + p.Area_Unit : ''})` : '';
  return parts.join(', ') + area;
}).filter(Boolean).join('; ');

// ---------- one notice ----------
const row = (label, value) => value
  ? `<tr><td style="padding:3px 16px 3px 0;color:#6b7280;font-size:13px;white-space:nowrap;vertical-align:top">${label}</td>`
    + `<td style="padding:3px 0;color:#111827;font-size:13px;line-height:1.45">${esc(value)}</td></tr>`
  : '';

const itemsHtml = notices.map((n, k) => {
  const location = [n.Village, n.Taluka, n.District].filter(Boolean).join(', ') || n.Location || 'Location not stated';
  const verify = String(n.Needs_Verification || '').startsWith('Yes');
  const reason = verify ? String(n.Needs_Verification).replace(/^Yes\s*[-–]\s*/, '') : '';
  const edge = verify ? '#d97706' : '#15803d';
  const kind = [n.Category, n.Sub_Category].filter(Boolean).map(esc).join(' &middot; ');
  return `
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin:0 0 14px">
 <tr>
  <td width="4" style="width:4px;background:${edge};font-size:0;line-height:0">&nbsp;</td>
  <td style="border:1px solid #e5e7eb;border-left:0;padding:14px 18px;background:#ffffff">
   <div style="font-size:11px;letter-spacing:.7px;text-transform:uppercase;color:#6b7280">${k + 1} &middot; ${kind}</div>
   <div style="font-size:16px;font-weight:bold;color:#111827;margin:5px 0 ${verify ? '9' : '11'}px">${esc(location)}</div>
   ${verify ? `<div style="background:#fef3c7;border:1px solid #fde68a;color:#92400e;font-size:12px;padding:7px 10px;margin:0 0 11px">&#9888;&nbsp; ${esc(reason)}</div>` : ''}
   <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse">
    ${row('Parcel', parcelText(parcelsByNotice[n.Notice_ID]))}
    ${row('Owner / seller', n.Owner_Seller)}
    ${row('Buyer / client', n.Buyer_Client)}
    ${row('Developer', n.Company_Developer)}
    ${row('Authority', n.Govt_Authority)}
    ${row('Project', n.Project)}
    ${row('Objection period', n.Objection_Days ? n.Objection_Days + ' days' : '')}
    ${row('Date on notice', n.Important_Date)}
    ${row('Advocate', n.Advocate)}
    ${row('Contact', [n.Contact_Phone, n.Contact_Email].filter(Boolean).join(', '))}
    ${row('Summary', n.Summary)}
   </table>
   <div style="margin-top:11px;padding-top:9px;border-top:1px solid #f3f4f6;font-size:12px;color:#6b7280">
    ${esc(n.Newspaper)} &middot; ${esc(n.Edition)} &middot; ${esc(n.Edition_Date)} &middot; page ${esc(n.Page)}${n.Source_URL ? `&nbsp;&nbsp;<a href="${esc(n.Source_URL)}" style="color:#1d4ed8;text-decoration:none">open the page &rarr;</a>` : ''}
   </div>
  </td>
 </tr>
</table>`;
}).join('');

// ---------- what was read ----------
let statusHtml = '';
if (logs.length === 0) {
  statusHtml = `<div style="background:#fef2f2;border:1px solid #fecaca;color:#991b1b;font-size:13px;padding:11px 14px">`
    + `<b>No newspaper files were processed in the last 24 hours.</b><br>Check that today's papers reached the inbox folder.</div>`;
} else {
  statusHtml = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:13px">'
    + logs.map(l => {
        const warn = [];
        if (Number(l.Numbers_To_Check) > 0) warn.push(`${l.Numbers_To_Check} number(s) to check`);
        if (Number(l.Unclear_Count) > 0) warn.push(`${l.Unclear_Count} unclear spot(s)`);
        if (l.Errors) warn.push(l.Errors);
        return `<tr>
          <td style="padding:7px 12px 7px 0;color:#111827;white-space:nowrap"><span style="color:#15803d">&#10003;</span> <b>${esc(l.Newspaper)}</b> <span style="color:#6b7280">${esc(l.Edition)}</span></td>
          <td style="padding:7px 0;color:#6b7280">${esc(l.Pages)} pages &middot; ${esc(l.Notices_Found)} read &middot; ${esc(l.Relevant_Found)} relevant`
          + `${warn.length ? ` <span style="color:#92400e">&#9888; ${esc(warn.join('; '))}</span>` : ''}</td></tr>`;
      }).join('')
    + '</table>';
}

const totalPages = logs.reduce((s, l) => s + (Number(l.Pages) || 0), 0);
const flagged = notices.filter(n => String(n.Needs_Verification || '').startsWith('Yes')).length;
const anyWarning = logs.length === 0 || flagged > 0;

const stat = (big, small) => `<td align="center" width="33%" style="padding:14px 6px;background:#f9fafb;border:1px solid #e5e7eb">`
  + `<div style="font-size:23px;font-weight:bold;color:#111827;line-height:1.1">${big}</div>`
  + `<div style="font-size:11px;letter-spacing:.5px;text-transform:uppercase;color:#6b7280;margin-top:3px">${small}</div></td>`;

// ---------- the email ----------
const html = `
<div style="background:#f3f4f6;padding:24px 12px;font-family:-apple-system,'Segoe UI',Arial,sans-serif">
 <table role="presentation" align="center" width="680" cellpadding="0" cellspacing="0" style="max-width:680px;border-collapse:collapse">
  <tr><td style="background:#111827;padding:22px 24px">
   <div style="color:#ffffff;font-size:19px;font-weight:bold;letter-spacing:.2px">Daily land-notice digest</div>
   <div style="color:#9ca3af;font-size:13px;margin-top:4px">Coverage area &middot; ${now.toFormat('d LLLL yyyy')}</div>
  </td></tr>
  <tr><td style="background:#ffffff;padding:20px 24px 24px">
   <table role="presentation" width="100%" cellpadding="0" cellspacing="6" style="border-collapse:separate;margin:0 0 20px">
    <tr>${stat(notices.length, 'new items')}${stat(flagged, 'to check')}${stat(totalPages, 'pages read')}</tr>
   </table>
   ${notices.length ? itemsHtml : '<div style="font-size:14px;color:#6b7280;padding:8px 0 16px">No new land, legal or development notices today.</div>'}
   <div style="font-size:13px;font-weight:bold;color:#111827;margin:24px 0 10px">What was read</div>
   ${statusHtml}
   <div style="margin-top:20px;padding-top:14px;border-top:1px solid #e5e7eb;font-size:12px;color:#9ca3af;line-height:1.6">
    Items marked &#9888; were flagged by the automatic checks and should be confirmed against the printed page before you act on them.<br>
    Every notice above was read twice and compared, and its numbers checked against the newspaper's own text.
   </div>
  </td></tr>
 </table>
</div>`;

const subject = `${anyWarning ? '⚠ ' : ''}Land notices – ${now.toFormat('d LLL yyyy')} – ${notices.length} new`
  + (flagged ? `, ${flagged} to check` : '');

return [{
  json: {
    subject: subject,
    html: html,
    newCount: notices.length,
    toMark: notices.map(n => n.Notice_ID),
    emailTo: EMAIL_TO
  }
}];