'use strict';
/**
 * The rulesets of our own the damage calculators have, by id. Read by scripts/build-calc-engine.js, which
 * packs each, and by scripts/check-calc.js.
 *
 * Nothing has to be written here for a new one. Every mod that a format in the Fangames or Partner section plays on is a
 * ruleset (the fan games together, a game's own OU, a set of changed official Pokemon), and what it is called,
 * its generation, its level and its formats are read off those formats. RP is the one that is named.
 *
 *   id         the mod's, but for the two that were there first
 *   name       what the player reads
 *   group      what it is found under on the page, if it isn't a button of its own
 *   mod, gen   the mod its formats play on, and the generation whose place it takes
 *   formats    its formats, by id: a battle in one of them is calculated with this ruleset
 *   level      if it isn't 100
 *   past       what the generation itself has not is there too
 *   rules      of the formats' rules, those that change a number
 *   overflows  false: no 16-bit limits (RP Battle, for Samantha's stats)
 */
const { Dex } = require('pokemon-showdown');

const SECTIONS = ['Fangames', 'Partner', 'V2'];
/** Rules that change a stat or the damage. */
const COUNT = ['overflowstatmod', 'inversemod'];
/** By mod: the id it goes by, and what cannot be read off a format. */
const KNOWN = {
	gen9rp: { id: 'rp', name: 'RP', overflows: false, past: true },
	gen9partner: { id: 'fangames', name: 'All Fangames' },
};

/** The draft's season is RP frozen on a day (data/velvet-draft-s2): it is RP's calculator, not one more. */
const DRAFT = 'gen9drafts2rp';

const played = Dex.formats.all().filter(format => format.effectType === 'Format');
const mods = ['gen9rp', ...new Set(played.filter(format => SECTIONS.includes(format.section)).map(format => format.mod))];
/** What the names of a ruleset's formats have in common: "Rebalanced" of "Rebalanced OU" and "Rebalanced Ubers". */
const common = names => {
	const words = names.map(name => name.replace(/^\[Gen \d+\] /, '').split(' '));
	const same = words[0].slice(0, words[0].findIndex((word, i) => words.some(other => other[i] !== word)) >>> 0);
	return (same.length ? same : words[0]).join(' ');
};

exports.RULESETS = Object.fromEntries(mods.map(mod => {
	const { id = mod, ...known } = KNOWN[mod] || {};
	const formats = played.filter(format => format.mod === mod || (mod === 'gen9rp' && format.mod === DRAFT));
	const table = Dex.formats.getRuleTable(formats[0]);
	return [id, {
		name: common(formats.map(format => format.name)), ...(mod === 'gen9rp' ? {} : { group: formats[0].section }), mod, gen: Dex.mod(mod).gen, formats: formats.map(format => format.id),
		...(table.defaultLevel !== 100 ? { level: table.defaultLevel } : {}), ...(table.has('+tag:past') ? { past: true } : {}),
		...(COUNT.some(rule => table.has(rule)) ? { rules: COUNT.filter(rule => table.has(rule)) } : {}), ...known,
	}];
}));
