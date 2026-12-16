// A page with no text layer still needs the same item shape. Hand the model a blank
// text field plus the file, so the rest of the workflow treats it identically. page.
return $input.all().map(item => ({
  json: { text: '' },
  binary: item.binary
}));
