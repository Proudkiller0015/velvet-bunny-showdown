'use strict';
/**
 * A draft season plays on RP data frozen when its picks started: Season 1 (24 Oct 2026) through the
 * gen9draftrp mod, Season 2 (30 Dec 2026) through gen9drafts2rp, each from its own folder. The owner's
 * rule is that the draft's rules stay until the season ends, so nothing in those copies may change.
 *
 *   node test/draft-frozen.test.js
 */

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Dex } = require('pokemon-showdown');

const FROZEN = {
	'velvet-draft-s1': '4d077d6818b5c820c236552cd2dd04604b6f2eb08bcf655814f5f9e037982b86',
	'velvet-draft-s2': '7d3b85ddfa5ee8aafa07e6126dad504c47e0310fd31d211b2fa74a6e1cba2040',
};

let pass = 0, fail = 0;
const check = (what, got, want) => {
	if (got === want) { pass++; console.log(`  ok   ${what}`); } else { fail++; console.log(`  FAIL ${what} -> got ${got}, want ${want}`); }
};

for (const [folder, want] of Object.entries(FROZEN)) {
	const dir = path.join(__dirname, '..', 'data', folder);
	const hash = crypto.createHash('sha256');
	// Line endings normalised: a checkout on Windows must not read as a change.
	for (const file of fs.readdirSync(dir).sort()) { hash.update(file); hash.update(fs.readFileSync(path.join(dir, file), 'utf8').replace(/\r\n/g, '\n')); }
	check(`data/${folder} is unchanged since its picks started`, hash.digest('hex'), want);
}

const format = Dex.formats.get('gen9rpdraft');
check("[Gen 9] RP Draft plays on Season 2's frozen data", format.mod, 'gen9drafts2rp');
check('Season 1\'s frozen copy still loads (Luxray is Electric/Dark)', Dex.mod('gen9draftrp').species.get('luxray').types.join('/'), 'Electric/Dark');
const dex = Dex.forFormat(format);
check('Season 2 has what was live on 30 Dec 2026: Gen 1 Wrap', !!dex.conditions.get('wraphold').exists, true);
check('Solar Nectar\'s and Mega Ampharos\'s changes too', dex.species.get('ampharosmega').abilities[0], 'Reinvigorated Fleece');

console.log(`=== ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
