// BUILD SHEET ROWS: one row per checked notice. REJECTED notices and empty-file stubs are not saved.
const toAscii = s => String(s ?? '').replace(/[०-९]/g, d => '०१२३४५६७८९'.indexOf(d));
const clean = v => (v === undefined || v === null || String(v).trim() === '' || String(v).trim().toLowerCase() === 'null') ? '' : String(v).trim();
const now = $now.setZone('Asia/Kolkata').toFormat('yyyy-MM-dd HH:mm');
const PLACEHOLDER = /^(mr\.?\s+)?(my|our|the|his|her|their)\s+(client|clients|purchaser|purchasers|buyer|buyers|owner|owners)$|^(माझे|आमचे|माझ्या|आमच्या)\s+(अशील|अशिल|पक्षकार)/i;
const personName = v => PLACEHOLDER.test(clean(v)) ? '' : clean(v);

const keep = $input.all().filter(it => it.json.status === 'OK' || it.json.status === 'REVIEW');

return keep.map(item => {
  const n = item.json;
  const d = n.extract || {};
  const parcels = Array.isArray(d.parcels) ? d.parcels : [];
  const newsCode = String(n.newspaper || '').replace(/\s+/g, '');
  const edCode = String(n.edition || '').replace(/\s+/g, '');
  const id = `${n.editionDate}_${newsCode}_${edCode}_P${n.page}_N${n.noticeOnPage}`;
  const headline = clean(d.headline) || clean(n.headline) || clean(n.listHeading);
  const verify = n.status === 'REVIEW';
  return {
    json: {
      Notice_ID: id,
      Duplicate_Key: id,
      Processed_On: now,
      Edition_Date: n.editionDate,
      Newspaper: n.newspaper,
      Edition: n.edition,
      Page: n.page,
      Category: n.listKind === 'development' ? 'Development' : 'Legal/Public Notice',
      Sub_Category: clean(d.notice_type),
      Notice_Type: clean(d.notice_type),
      Headline: headline,
      Notice_Text: clean(n.listFirstWords),
      Summary: clean(d.summary),
      District: clean(d.district),
      Taluka: n.taluka,
      Village: n.village,
      Location: clean(d.location),
      Owner_Seller: n.owner,
      Buyer_Client: n.buyer,
      Company_Developer: personName(d.company_developer),
      Govt_Authority: clean(d.govt_authority),
      Project: [clean(d.project_name), clean(d.project_type)].filter(Boolean).join(' – '),
      Advocate: n.advocate,
      Contact_Phone: n.phone,
      Contact_Email: clean(d.contact_email),
      Address: clean(d.address),
      Amount: toAscii(clean(d.amount)),
      Important_Date: n.noticeDate,
      Objection_Days: n.objectionDays,
      Parcel_Count: parcels.length,
      Needs_Verification: verify ? 'Yes – ' + n.reasons : 'No',
      AI_Confidence: n.confidence,
      Source_URL: n.sourceUrl,
      _parcels: parcels
    }
  };
});
