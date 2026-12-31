import test from 'node:test';
import assert from 'node:assert/strict';
import { parseExpenses } from './index.mjs';

const parse = text => parseExpenses(text, { today: '2028-03-01' });
test('one message, two expenses, leap day', () => {
  assert.deepEqual(parse('вчера бумага 200 рублей; чай 12,05 ₽'), {
    ok: true, entries: [
      { date: '2028-02-29', description: 'бумага', kopecks: 20000 },
      { date: '2028-03-01', description: 'чай', kopecks: 1205 }
    ], totalKopecks: 21205
  });
});
test('decimal scale and typography', () => {
  for (const [text, n] of [['2,5к',250000],['0,01 ₽',1],['1.02 тыс.',102000],['1\u202f234,56',123456],['1.2 млн',120000000]]) {
    assert.equal(parse('бумага ' + text).totalKopecks, n);
  }
});
test('year boundary and explicit date', () => {
  assert.equal(parseExpenses('вчера чай 20', {today:'2028-01-01'}).entries[0].date, '2027-12-31');
  assert.equal(parse('2028-02-29 кофе 3').entries[0].date, '2028-02-29');
});
test('reject future, invalid dates and plans', () => {
  for (const line of ['2027-02-29 чай 50','2029-02-28 чай 50','планируем чай 100','чай 100?','не покупал чай 100','доллары 100']) {
    assert.equal(parse(line).ok, false);
  }
});
test('no partial writes or input reflection', () => {
  assert.deepEqual(parse('бумага 35\nсекрет 40 и 50'), {ok:false, reason:'format', line:2});
});
test('reject missing, negative, foreign, overly precise, or unsafe values', () => {
  for (const value of ['-20','- 50','0','5.239','19 USD','1 00','9010000000000000','+6']) {
    assert.equal(parse('блокнот ' + value).ok, false);
  }
  assert.equal(parse('30').ok, false);
  assert.equal(parse('чай 90071992547409,91; чай 0,01').ok,false);
});
test('bounded input and explicit date', () => {
  assert.equal(parse('а'.repeat(4097)).reason, 'input');
  assert.equal(parse(Array(51).fill('чай 5').join(';')).reason, 'limit');
  assert.equal(parse('').ok,false);
  assert.throws(() => parseExpenses('чай 100'), RangeError);
});
