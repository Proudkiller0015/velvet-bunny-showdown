'use strict';
/**
 * Partner: Misc (data/velvet/partner-misc.js): the four Pokemon of no fan game, their moves and the Ability of
 * Calyrex-Snail in a battle, and who may play where.
 *
 *   node test/partner-misc.test.js
 */

const kit = require('./partner-kit');
const { Dex, TeamValidator, dex, ok, is, near, mon, PLAIN, wall, battle, turn, use } = kit;
const { Teams } = require('pokemon-showdown');
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const { MOVES, ABILITIES } = require('pokemon-showdown/dist/data/velvet/partner-misc.js');
const GAME = 'gen9partnermisc';
const IDS = partner.speciesOf('misc');

const me = (moves, extra = {}) => mon('Mew', '', moves, { ...PLAIN, ...extra });
const numbers = (type, category, basePower, accuracy, pp) => {
	const m = dex.moves.get(kit.now);
	is([m.type, m.category, m.basePower, m.accuracy, m.pp], [type, category, basePower, accuracy, pp], 'its numbers');
};
const protect = move => { const b = battle(me([move]), wall(['protect'])); turn(b); return b.dealt.length; };

kit.run({
	curseoftheovergrownshrine() {
		numbers('Grass', 'Special', 100, 100, 10);
		const out = use(me([]), kit.now);
		ok(out.damage > 0 && out.b.me.hp === out.b.me.maxhp && out.b.field.isTerrain('grassyterrain'), 'hits the foe, not the user, and Grassy Terrain is up');
		is(out.hits[0].type, 'Grass', 'Grass');
		const again = turn(out.b);
		ok(out.b.dealt.length === 1 && out.b.field.isTerrain('grassyterrain') && !again.includes('|-fail|'), 'and again on the terrain');
		const b = battle([me([kit.now]), me(['splash'])], [wall(), wall()], { doubles: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is([...b.p1.active, ...b.p2.active].map(p => b.dealt.some(h => h.to === p)), [false, false, true, true], 'both foes, no ally');
		is(protect(kit.now), 0, 'Protect stops it');
		const back = battle(me([kit.now]), wall(['splash'], { ability: 'Magic Bounce' }));
		turn(back);
		ok(back.me.hp < back.me.maxhp && back.foe.hp === back.foe.maxhp, 'Magic Bounce sends it back');
	},
	greendonstrike() {
		numbers('Grass', 'Physical', 70, 100, 20);
		const b = battle([mon('Greendon', '', [kit.now]), me(['splash'])], wall());
		turn(b);
		ok(b.dealt.length === 1 && b.requestState === 'switch', 'hits, and the user leaves');
		b.choose('p1', 'switch 2');
		is(b.p1.active[0].species.name, 'Mew', 'for another');
		const alone = battle(mon('Greendon', '', [kit.now]), wall());
		turn(alone);
		is(alone.requestState, 'move', 'the last one stays');
	},
	shuttleloop() {
		numbers('Steel', 'Physical', 150, true, 5);
		is(protect(kit.now), 1, 'through Protect');
		const b = battle(me([kit.now]), wall());
		b.me.boosts.accuracy = -6;
		b.foe.boosts.evasion = 6;
		b.randomChance = (a, of) => a >= of;
		turn(b);
		is(b.dealt.length, 1, 'never misses');
		near(use(me([], { ability: 'Sharpness' }), kit.now).damage / use(me([]), kit.now).damage, 1.5, 'Sharpness', 0.02);
	},
	yellogreblast() {
		numbers('Electric', 'Special', 90, 100, 5);
		is([use(me([]), kit.now, wall(), { lucky: true }).b.foe.status, use(me([]), kit.now).b.foe.status, dex.moves.get(kit.now).secondary.chance], ['par', '', 20], 'paralyzes, sometimes');
	},
}, Object.keys(MOVES), 'moves');

kit.run({
	asonewochien() {
		const hurt = (move, by, ability) => use(me([], { ability: by }), move, wall(['splash'], { ability })).damage;
		near(hurt('tackle', 'No Ability', kit.now) / hurt('tackle', 'No Ability', 'No Ability'), 0.75, "the foe's Attack", 0.04);
		near(hurt('bodyslam', 'No Ability', kit.now) / hurt('bodyslam', 'No Ability', 'Tablets of Ruin'), 1, "as much as Wo-Chien's", 0.001);
		is(hurt('surf', 'No Ability', kit.now), hurt('surf', 'No Ability', 'No Ability'), 'not its Special Attack');
		for (const by of [kit.now, 'Tablets of Ruin']) for (const of of [kit.now, 'Tablets of Ruin']) is(hurt('bodyslam', by, of), hurt('bodyslam', by, 'No Ability'), `${by} is safe from ${of}`);
		// Two of them take no more than one.
		const both = second => {
			const b = battle([me(['bodyslam']), me(['splash'])], [wall(['splash'], { ability: kit.now }), wall(['splash'], { ability: second })], { doubles: true });
			turn(b, 'move 1 1, move 1', 'move 1, move 1');
			return b.dealt[0].damage;
		};
		is(both('Tablets of Ruin'), both('No Ability'), 'once');
		const eats = ability => {
			const b = battle(mon('Mew', 'Sitrus Berry', ['splash'], PLAIN), [wall(['seismictoss', 'splash'], { ability }), wall()]);
			b.me.sethp(Math.floor(b.me.maxhp / 2) + 50);
			turn(b);
			const kept = b.me.item;
			turn(b, 'move 1', 'switch 2');
			return [kept, b.me.item];
		};
		is([eats(kit.now), eats('No Ability')], [['sitrusberry', ''], ['', '']], 'no Berry until it is gone');
		const { log } = battle(mon('Calyrex-Snail', '', ['splash']), wall());
		is(log.filter(l => l.startsWith('|-ability|p1a')).map(l => l.split('|')[3]), ['As One', 'Unnerve', 'Tablets of Ruin'], 'says so');
	},
}, Object.keys(ABILITIES), 'abilities');

kit.now = 'who';
{
	is(IDS.slice().sort(), ['calyrexsnail', 'greendon', 'metaknightbrawl', 'yellogre'], 'the four');
	ok(!partner.FORMES.some(id => dex.species.get(id).game === 'misc'), 'and no formes');
	const legal = (sets, format) => TeamValidator.get(format).validateTeam(sets.map(set => ({ ...set, evs: { ...set.evs, hp: 4 } })));
	const set = id => {
		const s = dex.species.get(id);
		const pool = [...dex.species.getMovePool(id, true)];
		return mon(s.name, '', [...new Set([...pool.filter(m => MOVES[m]), ...pool])].slice(0, 4), { gender: s.gender });
	};
	const team = IDS.map(set);
	for (const format of [GAME, kit.FORMAT]) is(legal(team, format), null, `a team of them in ${format}`);
	for (const format of ['gen9nationaldex', 'gen9rpou', 'gen9partnerxenoverse']) for (const one of team) ok(legal([one], format), `${one.species} is not for ${format}`);
	for (const name of ['Pikachu', 'Calyrex', 'Groudon']) ok(legal([mon(name, '', ['protect'])], GAME), `${name} is not picked`);
	is(TeamValidator.get(GAME).ruleTable.maxTeamSize, 4, 'four in a team');
	is(TeamValidator.get(kit.FORMAT).ruleTable.maxTeamSize, 6, 'six in Everything');
	is(dex.species.get('calyrexsnail').num, 898, 'Calyrex-Snail is a Calyrex');
	for (const { species } of team) is(dex.species.get(Teams.unpack(Teams.pack([{ name: 'A nickname', species, ability: '', item: '', moves: [], nature: '' }]))[0].species).name, species, 'out of a packed team as it went in');
	for (const id of [...Object.keys(MOVES), ...Object.keys(ABILITIES), ...IDS]) {
		ok(!Dex.getAlias(id), `${id} is short for nothing official`);
		for (const d of [Dex, Dex.mod('gen9rp')]) ok(!d.data.Moves[id] && !d.data.Abilities[id] && !d.data.Pokedex[id], `${id} is not in ${d.currentMod}`);
	}
	ok(Dex.data.Abilities.tabletsofruin !== dex.data.Abilities.tabletsofruin, 'Tablets of Ruin elsewhere is as it was');
	// Each fights as itself, with every official Ability of its own.
	for (const id of IDS) for (const ability of Object.values(dex.species.get(id).abilities)) {
		const b = battle(mon(dex.species.get(id).name, '', ['protect'], { ability }), wall(['tackle']));
		turn(b);
		is([b.me.species.id, b.me.ability], [id, Dex.toID(ability)], `${id} with ${ability}`);
	}
}

kit.now = 'the AI';
{
	const { BattleAI } = require('../src/ai');
	const ai = new BattleAI({ difficulty: 'champion' });
	ai.setFormat('[Gen 9] Partner: Misc');
	const calc = require('@smogon/calc');
	const gen = new (require('@pkmn/data').Generations)(require('@pkmn/dex').Dex).get(9);
	const one = (name, ability) => new calc.Pokemon(gen, name, { level: 100, nature: 'Serious', ability, evs: {} });
	const known = (from, a, move, to, b) => near(ai.damagePct(gen, Object.assign(one(from), { ability: a }), Object.assign(one(to), { ability: b }), move, new calc.Field()) * one(to).maxHP() / 100,
		use(mon(from, '', [], { ability: a }), move, mon(to, '', ['splash'], { ability: b })).damage * 0.925, `${from} (${a})'s ${move} on ${to} (${b})`, 0.05);
	known('Greendon', 'No Ability', 'Greendon Strike', 'Yellogre', 'No Ability');
	known('Greendon', 'No Ability', 'Stone Edge', 'Calyrex-Snail', 'As One (Wo-Chien)');
	known('Meta Knight-Brawl', 'Sharpness', 'Shuttle Loop', 'Calyrex-Snail', 'As One (Wo-Chien)');
	known('Yellogre', 'Dark Aura', 'Yellogre Blast', 'Meta Knight-Brawl', 'No Ability');
	known('Calyrex-Snail', 'As One (Wo-Chien)', 'Curse Of The Overgrown Shrine', 'Greendon', 'No Ability');
}
kit.done('partner-misc');
process.exit();
