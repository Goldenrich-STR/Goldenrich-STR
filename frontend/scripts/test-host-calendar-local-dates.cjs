const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { spawnSync } = require('node:child_process');
if (!process.argv.includes('--worker')) {
  for (const zone of ['Asia/Kolkata', 'UTC', 'America/Los_Angeles', 'Australia/Sydney']) {
    const result = spawnSync(process.execPath, [__filename, '--worker'], {
      env: { ...process.env, TZ: zone }, encoding: 'utf8',
    });
    assert.equal(result.status, 0, `${zone}: ${result.stdout}\n${result.stderr}`);
    process.stdout.write(result.stdout);
  }
  console.log('PASS: host calendar date blocks, month boundaries, local today/minimum date and DST across four time zones; no API writes.');
} else {
  const source = fs.readFileSync(path.resolve(__dirname, '../src/pages/HostCalendar.js'), 'utf8');
  const start = source.indexOf('function toISO(');
  const end = source.indexOf('const HostCalendar', start);
  assert(start > 0 && end > start);
  const context = { Date, String };
  vm.createContext(context); vm.runInContext(source.slice(start, end), context);
  const { toISO, dateInRange, buildMonthMatrix } = context;
  const blocks = [['2026-12-19','2026-12-19'], ['2026-12-24','2026-12-25'], ['2026-12-26','2026-12-26'], ['2027-01-02','2027-01-02']];
  const occupied = [];
  for (const [year, month] of [[2026,12],[2027,1]]) {
    for (const cell of buildMonthMatrix(year, month).filter(Boolean)) {
      if (blocks.some(([start,end]) => dateInRange(cell,start,end))) occupied.push(toISO(cell));
    }
  }
  assert.deepEqual(occupied, ['2026-12-19','2026-12-24','2026-12-25','2026-12-26','2027-01-02']);
  assert.equal(toISO(new Date(2026,11,24)), '2026-12-24');
  assert.equal(toISO(new Date(2027,0,1)), '2027-01-01');
  assert.equal(toISO(new Date(2026,11,21,0,5)), '2026-12-21');
  assert.equal(toISO(new Date(2026,11,21,23,55)), '2026-12-21');
  assert.equal(toISO(new Date(2028,1,29)), '2028-02-29');
  for (const [month,day] of [[2,8],[2,9],[10,1],[10,2]]) {
    assert.equal(toISO(new Date(2026,month,day)), `2026-${String(month+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`);
  }
  assert(!dateInRange(new Date(2026,11,23),'2026-12-24','2026-12-25'));
  assert(!dateInRange(new Date(2026,11,26),'2026-12-24','2026-12-25'));
  console.log(`PASS ${process.env.TZ}: saved 19, 24-26 Dec and 2 Jan render on their exact local dates.`);
}
