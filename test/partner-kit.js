'use strict';
/**
 * What the tests of the Partner section share: battles in which nothing is a matter of luck, and the
 * questions asked of them. Every hit lands and rolls the highest damage; `lucky` makes every chance happen.
 */

const assert = require('assert');
const { Dex, Battle, TeamValidator } = require('pokemon-showdown');

const FORMAT = 'gen9allfangames';
const dex = Dex.forFormat(FORMAT);

const kit = module.exports = { Dex, Battle, TeamValidator, FORMAT, dex, n: 0, now: '' };
const ok = kit.ok = (cond, what) => { assert.ok(cond, `${kit.now}: ${what}`); kit.n++; };
const is = kit.is = (a, b, what) => { assert.deepStrictEqual(a, b, `${kit.now}: ${what}`); kit.n++; };
const near = kit.near = (a, b, what, off = 0.03) => ok(Math.abs(a / b - 1) <= off, `${what} (${a}, expected about ${b})`);

const mon = kit.mon = (species, item = '', moves = ['splash'], extra = {}) => ({
	name: '', species, item, ability: dex.species.get(species).abilities[0], moves, nature: 'Serious', level: 100,
	evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, ...extra,
});
const PLAIN = kit.PLAIN = { ability: 'No Ability' };
const wall = kit.wall = (moves = ['splash'], extra = {}) => mon('Blissey', '', moves, { ability: 'No Ability', evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 }, ...extra });

const battle = kit.battle = (mine, theirs, { doubles = false, lucky = false, seed = [1, 2, 3, 4], weather, format: id = FORMAT, preview, more = [] } = {}) => {
	const list = team => [team].flat();
	const format = doubles ? Object.assign(Object.create(Dex.formats.get(id)), { gameType: 'doubles' }) : Dex.formats.get(id);
	const b = new Battle({ format, formatid: format.id, seed });
	b.randomizer = damage => damage;
	b.randomChance = (a, of) => of === 100 || lucky || a >= of;
	const random = b.random.bind(b);
	b.random = (from, to) => (from === 100 && !to ? (lucky ? 0 : 99) : random(from, to));
	b.dealt = [];
	const getDamage = b.actions.getDamage;
	b.actions.getDamage = function (source, target, move, ...rest) {
		const damage = getDamage.call(this, source, target, move, ...rest);
		if (typeof damage === 'number') b.dealt.push({ by: source.side.id, to: target, id: move.id, type: move.type, damage, crit: target.getMoveHitData(move).crit, mod: target.getMoveHitData(move).typeMod });
		return damage;
	};
	b.setPlayer('p1', { team: list(mine) });
	b.setPlayer('p2', { team: list(theirs) });
	// Players 3 and 4, where everybody fights for themselves.
	more.forEach((team, i) => b.setPlayer(`p${i + 3}`, { team: list(team) }));
	if (preview) preview(b);
	if (b.requestState === 'teampreview') for (const side of b.sides) b.choose(side.id, 'default'); // (the oldest generations have none)
	if (weather) b.field.setWeather(weather, b.p2.active[0]);
	b.me = b.p1.active[0];
	b.foe = b.p2.active[0];
	return b;
};
const turn = kit.turn = (b, p1 = 'move 1', p2 = 'move 1', ...more) => {
	const from = b.log.length;
	b.dealt.length = 0;
	assert.ok(b.choose('p1', p1), `${kit.now}: p1 ${p1}: ${b.p1.choice.error}`);
	assert.ok(b.choose('p2', p2), `${kit.now}: p2 ${p2}: ${b.p2.choice.error}`);
	b.sides.slice(2).forEach((side, i) => assert.ok(b.choose(side.id, more[i] || 'default'), `${kit.now}: ${side.id} ${more[i]}: ${side.choice.error}`));
	return b.log.slice(from).join('\n');
};

kit.total = list => list.reduce((sum, hit) => sum + hit.damage, 0);
/** p1's hits when it uses `move` once; the battle too. */
kit.use = (mine, move, foe = wall(), options = {}) => {
	const b = battle({ ...mine, moves: [move] }, foe, options);
	if (options.before) options.before(b);
	const log = turn(b);
	return { b, log, hits: b.dealt.filter(hit => hit.by === 'p1'), damage: kit.total(b.dealt.filter(hit => hit.by === 'p1')) };
};
/** Runs one test for each name in `all`, and says which failed. */
kit.run = (tests, all, what) => {
	kit.now = what;
	is(Object.keys(tests).sort(), [...all].sort(), 'each has a test, and there is no other');
	const failed = [];
	for (const key of all) {
		kit.now = key;
		try {
			tests[key]();
		} catch (e) {
			failed.push(`${key}: ${e.message.split('\n').slice(0, 12).join(' ')}${e.name === 'AssertionError' ? '' : ` ${e.stack.split('\n')[1]}`}`);
		}
	}
	for (const line of failed) console.log(`  FAILED ${line}`);
	console.log(`  ${what}: ${all.length - failed.length} of ${all.length} do what they say`);
	if (failed.length) process.exitCode = 1;
	return !failed.length;
};
kit.done = name => console.log(`${process.exitCode ? 'FAIL' : name}: ${kit.n} checks passed`);
