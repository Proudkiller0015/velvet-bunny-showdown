'use strict';
/**
 * The Season 1 draft played on RP data frozen when its auction opened (24 Oct 2026):
 * data/velvet-draft-s1, through the gen9draftrp mod. The owner's rule is that the
 * draft's rules stay until the season ends, so nothing in that copy may change.
 *
 *   node test/draft-frozen.test.js
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Dex } = require('pokemon-showdown');

const FROZEN = '4d077d6818b5c820c236552cd2dd04604b6f2eb08bcf655814f5f9e037982b86';

let pass = 0, fail = 0;
const check = (what, got, want) => {
	if (got === want) { pass++; console.log(`  ok   ${what}`); } else { fail++; console.log(`  FAIL ${what} -> got ${got}, want ${want}`); }
};

const dir = path.join(__dirname, '..', 'data', 'velvet-draft-s1');
const hash = crypto.createHash('sha256');
// Line endings normalised: a checkout on Windows must not read as a change.
for (const file of fs.readdirSync(dir).sort()) { hash.update(file); hash.update(fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n')); }
check('data/velvet-draft-s1 is unchanged since the auction opened', hash.digest('hex'), FROZEN);

const format = Dex.formats.get('gen9rpdraft');
// Unfrozen since 27 Dec 2026: Season 1 is over, and Season 2 plays on live RP data until its own freeze.
check('[Gen 9] RP Draft plays on live RP data between seasons', format.mod, 'gen9rp');
const dex = Dex.mod('gen9draftrp');
check('Season 1\'s frozen copy still loads (Luxray is Electric/Dark)', dex.species.get('luxray').types.join('/'), 'Electric/Dark');

console.log(`=== ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
