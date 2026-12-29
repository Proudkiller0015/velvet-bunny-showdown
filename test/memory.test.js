'use strict';
/**
 * What keeps the processes small changes nothing else: the learnsets (data/velvet/slim.js) hold what
 * Showdown's file holds, nobody writes in the arrays they share, and collecting (src/tidy.js) gives
 * memory back.  node test/memory.test.js
 */

const assert = require('assert');
const file = require.resolve('pokemon-showdown/dist/data/learnsets.js');
const slim = require('pokemon-showdown/dist/data/velvet/slim.js');

const { Learnsets } = require(file);
const before = JSON.stringify(Learnsets);
// Frozen, an array throws when it is written in.
const { learnsets } = slim;
slim.learnsets = table => {
	learnsets(table);
	for (const { learnset } of Object.values(table)) for (const move in learnset) Object.freeze(learnset[move]);
	return table;
};

const { Dex, TeamValidator, Teams } = require('pokemon-showdown');
void Dex.mod('gen9rp').data;
assert.strictEqual(require(file).Learnsets, Learnsets, 'whoever reads the file again gets the same table');
assert.strictEqual(JSON.stringify(Learnsets), before, 'the same moves in the same order, learned the same ways');
const arrays = Object.values(Learnsets).flatMap(entry => Object.values(entry.learnset || {}));
assert(new Set(arrays).size < arrays.length / 5, 'the ways to learn a move are shared');
console.log(`learnsets: ${arrays.length} moves, ${new Set(arrays).size} arrays, nothing changed`);

const { TeamBuilder } = require('../src/teambuilder');
const builder = new TeamBuilder();
let teams = 0;
for (const format of ['gen9ou', 'gen9rpou', 'gen9partnereverything', 'gen8ou', 'gen4ou']) {
	for (const seed of [7, 99998]) {
		const problems = TeamValidator.get(format).validateTeam(Teams.unpack(builder.build(format, seed)));
		assert(!problems, `${format}: ${problems}`);
		teams++;
	}
}
console.log(`${teams} teams built and validated without a write in a shared array`);

const { tidy } = require('../src/tidy');
const was = process.memoryUsage();
const took = tidy();
const now = process.memoryUsage();
assert(took > 0 && now.heapUsed < was.heapUsed && now.heapTotal < was.heapTotal, 'collected');
assert.strictEqual(tidy(), 0, 'and not again for nothing');
console.log(`collected in ${took} ms: heap ${Math.round(was.heapTotal / 1048576)} -> ${Math.round(now.heapTotal / 1048576)} MB`);
