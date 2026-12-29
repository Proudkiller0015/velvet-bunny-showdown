'use strict';
/**
 * The rulesets of our own the damage calculators have, by id. Read by scripts/build-calc-engine.js, which
 * packs each, and by scripts/check-calc.js.
 *
 *   name        what the player reads
 *   mod         the mod its formats play on
 *   formats     its formats, by id: a battle in one of them is calculated with this ruleset. Taken from
 *               where the formats are made, so that a new or renamed one needs nothing here
 *   files       files its code asks for by a name it puts together, which the packer cannot see
 *   overflows   false: no 16-bit limits (RP Battle, for Samantha's stats)
 */
const fs = require('fs');
const path = require('path');

const VELVET = path.join(__dirname, '..', '..', 'data', 'velvet');
const velvet = pattern => fs.readdirSync(VELVET).filter(file => pattern.test(file)).map(file => `data/velvet/${file}`);
const toID = text => String(text).toLowerCase().replace(/[^a-z0-9]/g, '');
const fangames = require(path.join(VELVET, 'partner.js'));

/** The formats of the server's that play on one of these mods. */
const playing = (...mods) => {
	const { Dex } = require('pokemon-showdown');
	return Dex.formats.all().filter(format => format.effectType === 'Format' && mods.includes(format.mod)).map(format => format.id);
};

exports.RULESETS = {
	rp: { name: 'RP', mod: 'gen9rp', overflows: false, files: ['data/frozen-base/formats-data.js'], get formats() { return playing('gen9rp'); } },
	fangames: {
		name: 'Fangames', mod: fangames.MOD.id, files: velvet(/^partner-(?!games)[a-z]+(-[a-z]+)?\.js(on)?$|^partner-games\.json$/),
		get formats() { return [...new Set([...fangames.formats().map(format => toID(format.name)), ...playing(fangames.MOD.id)])]; },
	},
};
