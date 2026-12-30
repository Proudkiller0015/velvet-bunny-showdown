'use strict';
/**
 * Official TMs handed out in RP (Hidden Power from Gen 8 on, Tera Blast for the cut, Earth Power for starters) are in no
 * learnset: the server forgives them and the builder is told of them. Both have to know the same ones (30 Dec 2026: the
 * starters' were legal since Patch 1.4 and in no list), and a form that is its base in all but looks learns the same.
 *
 *   node test/handed-out-tms.test.js
 */
const fs = require('fs');
const path = require('path');
const { TeamValidator } = require('pokemon-showdown');

let pass = 0, fail = 0;
const ok = (good, what) => { if (good) pass++; else { fail++; console.log(`FAIL ${what}`); } };

const window = {};
require('vm').runInNewContext(fs.readFileSync(path.join(__dirname, '..', 'client', 'js', 'velvet-buffs.js'), 'utf8'), { window });
const buffs = window.VelvetBuffs;
for (const file of ['cut-moves.json', 'rp-moves.json']) {
	const missing = Object.entries(require(`../data/velvet/${file}`)).flatMap(([id, list]) => list.filter(m => !(buffs.cutMoves[id] || []).includes(m) || !buffs.realTms.includes(m)).map(m => `${id}:${m}`));
	ok(!missing.length, `the builder has all of ${file}: ${missing.slice(0, 5)}`);
}
const quiet = Object.values(require('../data/velvet/quiet-moves.json')).filter(Array.isArray).flat();
ok(!quiet.some(m => buffs.realTms.includes(m)), 'and says nothing about the quiet ones');

const legal = (format, name, moves) => {
	const v = TeamValidator.get(format);
	return !v.validateSet({ name: 'x', species: name, ability: v.dex.species.get(name).abilities[0], item: 'Leftovers', moves, level: 100, evs: { hp: 4 }, ivs: {}, nature: 'Hardy' }, {});
};
for (const [name, moves] of [
	['Regieleki', ['Hidden Power Ice']], ['Dragapult', ['Hidden Power Fire']], ['Charizard', ['Earth Power', 'Scorching Sands'].slice(0, 1)], ['Pidgeot', ['Tera Blast']],
	['Basculin-Blue-Striped', ['Liquidation', 'Wave Charge', 'Flip Turn']], ['Tatsugiri-Droopy', ['Draco Meteor', 'Nasty Plot']], ['Sinistea-Antique', ['Chilling Mist']],
	['Marowak-Alola', ['Fiery Sting', 'Crag Hammer']], ['Kyurem-White', ['Rime Cleaver']],
]) ok(legal('gen9rpag', name, moves), `${name} learns ${moves.join(', ')}`);
for (const [name, moves] of [['Tatsugiri-Droopy', ['Spore']], ['Marowak-Alola', ['Spore']], ['Kyurem-White', ['Glaciate']], ['Basculin-Blue-Striped', ['Last Respects']]]) ok(!legal('gen9rpag', name, moves), `${name} does not learn ${moves.join(', ')}`);
ok(legal('gen9rpdraft', 'Basculin-Blue-Striped', ['Liquidation', 'Crunch']), 'nor is it stuck in the draft');

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
