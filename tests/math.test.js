const test = require('node:test');
const assert = require('node:assert/strict');
const { solveText } = require('../js/math.js');

test('arithmetic and fractions from a picture', () => {
  assert.equal(solveText('What is 48 x 36?').answer, '1728');
  assert.equal(solveText('What is 3/4 + 2/5?').answer, '23/20');
});

test('algebra from the usual OCR slips', () => {
  const linear = solveText('Solve for x: 3Ix+7=22');
  assert.equal(linear.answer, 'x = 5');
  assert.ok(linear.steps.some((step) => step.includes('3x = 15')));
  const quad = solveText('Solve: X2-5x+6=0');
  assert.equal(quad.answer, 'x = 2 or x = 3');
  const both = solveText('2x + 3 = 3x - 4');
  assert.equal(both.answer, 'x = 7');
});

test('two equations, area, and a hypotenuse', () => {
  const system = solveText('Solve the system: Xx+y=10 X-y=4');
  assert.equal(system.answer, 'x = 7, y = 3');
  assert.equal(solveText('A rectangle is 12 cm long and 5 cm wide. What is its area?').answer, '60');
  assert.equal(solveText('What is the hypotenuse?\n6 cm\n8cm').answer, '10');
});

test('a picture that is not a math problem stays unanswered', () => {
  assert.equal(solveText('What is the capital of France?'), null);
  assert.equal(solveText('Eiffel Tower at dusk'), null);
  assert.equal(solveText(''), null);
});
