const fs = require('node:fs');
const assert = require('node:assert');
const html = fs.readFileSync('index.html', 'utf8');
assert.ok(html.includes('Checklist RAVO'));
console.log('OK');
