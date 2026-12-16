// Turns "2026-01-31_PaperName_Edition.pdf" into date, newspaper and edition
// Edition is optional: "2026-01-31_PaperName.pdf" also works (edition = "Main")

// Friendly names for codes that need them
const FULL_NAMES = { Dharmveer: 'Dainik Dharmveer' };

// "CityEastEdition" -> "City East Edition"
const addSpaces = s => s.replace(/([a-z])([A-Z])/g, '$1 $2');

return $input.all().map(item => {
  const f = item.json;
  const name = f.name || '';
  const m = name.match(/^(\d{4}-\d{2}-\d{2})_([A-Za-z0-9]+)(?:_([A-Za-z0-9]+))?\.(pdf|jpg|jpeg|png)$/i);

  // Stop with a clear message if date or newspaper is missing
  if (!m) {
    throw new Error('File name must be DATE_NEWSPAPER.pdf or DATE_NEWSPAPER_EDITION.pdf : ' + name);
  }

  return {
    json: {
      fileId: f.id,
      fileName: name,
      fileType: m[4].toLowerCase(),
      editionDate: m[1],
      newspaper: FULL_NAMES[m[2]] || addSpaces(m[2]),
      edition: m[3] ? addSpaces(m[3]) : 'Main',
      sourceUrl: f.webViewLink || `https://drive.google.com/file/d/${f.id}/view`
    }
  };
});