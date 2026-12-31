/**
 * Offline parser for small, confirmed RUB expenses.
 * Dates are calendar dates. All monetary results are integer kopecks.
 */
const dayMs = 86400000;
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s;

function parseLine(line, today) {
  let value = line.trim().replace(/[\u00a0\u202f]/gu, ' ');
  const error = reason => ({ ok: false, reason });
  if (/[?€$£¥₸₴]/u.test(value) ||
      /(?:^|[^\p{L}])(?:план\p{L}*|хочу|буду|завтра|надо|нужно|вернул\p{L}*|возврат\p{L}*|не|доллар\p{L}*|евро|юан\p{L}*|usd|eur|cny)(?!\p{L})/iu.test(value)) {
    return error('review');
  }
  let date = today;
  const when = value.match(/^(сегодня|вчера|позавчера|\d{4}-\d\d-\d\d)(?:,\s*|\s+)/iu);
  if (when) {
    const key = when[1].toLowerCase();
    const days = { сегодня: 0, вчера: 1, позавчера: 2 }[key];
    date = days === undefined ? key : new Date(Date.parse(today) - days * dayMs).toISOString().slice(0, 10);
    if (!isDate(date) || date > today) return error('date');
    value = value.slice(when[0].length);
  }
  if (/(?:^|\s)(сегодня|вчера|позавчера)(?:$|\s)/iu.test(value)) return error('date');

  const match = value.match(/^([^\d]+?)\s+(\d{1,3}(?: \d{3})+|\d+)(?:[,.](\d{1,2}))?\s*(к|тыс\.?|млн)?\s*(?:₽|руб\.?|рублей|рубля|рубль)?$/iu);
  if (!match) return error('format');
  const [, raw, whole, fraction = '', suffix] = match;
  const description = raw.trim();
  if (!/\p{L}/u.test(description) || /[+\-−–—=/*]$/u.test(description) ||
      /^[=+@-]/u.test(description)) return error('description');
  const multiplier = !suffix ? 1n : suffix.toLowerCase() === 'млн' ? 1000000n : 1000n;
  const minor = (BigInt(whole.replaceAll(' ', '')) * 100n + BigInt(fraction.padEnd(2, '0'))) * multiplier;
  if (minor <= 0n || minor > BigInt(Number.MAX_SAFE_INTEGER)) return error('range');
  return { ok: true, entry: { date, description, kopecks: Number(minor) } };
}

// A rejected line rejects the whole batch. Errors never include the input text.
export function parseExpenses(text, { today } = {}) {
  if (typeof today !== 'string' || !isDate(today) || today < '1900-01-01') {
    throw new RangeError('Supply today in YYYY-MM-DD format, from 1900 onwards');
  }
  if (typeof text !== 'string' || !text.trim() || text.length > 4096) return { ok: false, reason: 'input' };
  const lines = text.trim().split(/\r?\n|;/u);
  if (lines.length > 50) return { ok: false, reason: 'limit' };
  const entries = [];
  let totalKopecks = 0;
  for (const [i, line] of lines.entries()) {
    const result = parseLine(line, today);
    if (!result.ok) return { ...result, line: i + 1 };
    totalKopecks += result.entry.kopecks;
    if (!Number.isSafeInteger(totalKopecks)) return { ok: false, reason: 'range', line: i + 1 };
    entries.push(result.entry);
  }
  return { ok: true, entries, totalKopecks };
}
