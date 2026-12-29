const assert = require('node:assert');
const { add, subtract } = require('./calculator.js');
assert.strictEqual(add(2, 3), 5);
assert.strictEqual(subtract(9, 4), 5);
console.log('OK');
