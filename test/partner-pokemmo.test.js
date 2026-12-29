'use strict';
/**
 * Fangames, PokeMMO (data/velvet/ruleset-pokemmo.js): who is in it, what is today's in it and what the fifth
 * generation's, its own numbers, and games of random teams of it.
 *
 *   node test/partner-pokemmo.test.js [games]
 */

const kit = require('./partner-kit.js');
const { ok, is, near, battle, turn, total, Dex, Battle, TeamValidator } = kit;
const rules = require('pokemon-showdown/dist/data/velvet/ruleset.js');

const FORMAT = 'gen5pokemmoou';
const WAS = ['weezing', 'pelipper', 'blastoise'];
const plain = gen => JSON.stringify([...WAS.map(id => Dex.mod(gen).species.get(id)), Dex.mod(gen).moves.get('outrage'), Dex.mod(gen).moves.get('knockoff'), [...Dex.mod(gen).species.getMovePool('pelipper')]]);
const before = ['gen5', 'gen9', 'gen9rp'].map(plain);
const dex = Dex.forFormat(FORMAT);
const mon = (species, ability = 'No Ability', moves = ['splash'], item = '', extra = {}) => ({ ...kit.mon('Snorlax', item, moves, { ability }), species, ...extra });
const foe = (moves = ['splash'], extra = {}) => kit.wall(moves, { ability: 'No Ability', ...extra });
const fight = (mine, theirs = foe(), options = {}) => battle(mine, theirs, { format: FORMAT, ...options });
const hit = (mine, move, theirs = foe(), options = {}) => kit.use(mine, move, theirs, { format: FORMAT, ...options }).damage;
const WEATHER = weather => ({ before: b => b.field.setWeather(weather, b.foe) });

kit.now = 'who is in it';
const data = rules.data('pokemmo');
{
	const v = new TeamValidator(FORMAT);
	const problems = (species, ability, moves, item = '', format = v) => (format.validateSet(mon(species, ability, moves, item, { evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }), {}) || []).join(' ');
	is([dex.gen, dex.types.get('Fairy').exists && !dex.types.get('Fairy').isNonstandard, dex.getEffectiveness('Ghost', 'Steel')], [5, false, -1], 'the fifth generation\'s types');
	is(dex.species.get('Weezing').abilities, { 0: 'Levitate', 1: 'Neutralizing Gas' }, 'Weezing');
	is(Object.values(dex.species.get('Pelipper').abilities), ['Keen Eye', 'Drizzle', 'Rain Dish'], 'Pelipper');
	is([dex.moves.get('outrage').basePower, dex.moves.get('knockoff').basePower, dex.moves.get('hiddenpowerfire').basePower, dex.moves.get('leechlife').basePower, dex.moves.get('charm').type], [90, 20, 60, 80, 'Normal'], 'moves');
	is(problems('Pelipper', 'Drizzle', ['hurricane'], 'Damp Rock'), '', 'legal');
	ok(/can't have Regenerator/.test(problems('Reuniclus', 'Regenerator', ['psychic'])), 'an ability the game does not have yet');
	ok(/above PokeMMO OU/.test(problems('Mew', 'Synchronize', ['psychic'])), 'an Uber');
	ok(/above PokeMMO UU/.test(problems('Garchomp', 'Rough Skin', ['outrage'], '', new TeamValidator('gen5pokemmouu'))), 'an OU in UU');
	ok(/not in PokeMMO/.test(problems('Landorus-Therian', 'Intimidate', ['uturn'])) && /not in PokeMMO/.test(problems('Sylveon', 'Pixilate', ['moonblast'])), 'who is not there');
	ok(/banned/.test(problems('Skarmory', 'Sturdy', ['roost'], 'Heavy-Duty Boots')) && !problems('Tyranitar', 'Sand Stream', ['crunch'], 'Assault Vest'), 'later items, one of them banned');
	ok(/DUber/.test(problems('Arceus-Water', 'Multitype', ['judgment'], 'Splash Plate', new TeamValidator('gen5pokemmodoublesou'))), 'Arceus with any plate too');
	ok(/DUber/.test(problems('Jirachi', 'Serene Grace', ['ironhead'], '', new TeamValidator('gen5pokemmodoublesou'))) && !problems('Jirachi', 'Serene Grace', ['ironhead']), 'the Ubers of doubles are others');
	is(rules.formatIds('pokemmo').map(id => Dex.formats.get(id).section), Array(4).fill('Fangames'), 'four formats, in Fangames');
	for (const ids of Object.values(data.tiers)) for (const id of ids.split(' ')) {
		for (const ability of Object.values(dex.species.get(id).abilities)) if (dex.abilities.get(ability).isNonstandard) ok(false, `${id}: ${ability}`);
		for (const move of dex.species.getMovePool(id)) if (!dex.moves.get(move).exists || dex.moves.get(move).isNonstandard) ok(false, `${id}: ${move}`);
	}
}

const TESTS = {
	crit() {
		near(hit(mon('Machamp'), 'stormthrow', foe(['splash'], { ability: 'No Ability' })), hit(mon('Machamp'), 'stormthrow', foe(['splash'], { ability: 'Shell Armor' })) * 1.5, 'a critical hit is 1.5x');
	},
	paralysis() {
		const b = fight(mon('Jolteon'));
		const speed = b.me.getActionSpeed();
		b.me.setStatus('par', b.foe, null, true);
		is(b.me.getActionSpeed(), Math.floor(speed / 2), 'half the Speed');
	},
	burn() {
		const b = fight(mon('Machamp', 'No Ability', ['facade', 'return']));
		const [facade, back] = [1, 2].map(n => { b.dealt.length = 0; turn(b, `move ${n}`); return total(b.dealt.filter(one => one.by === 'p1')); });
		b.me.setStatus('brn', b.foe, null, true);
		const { hp } = b.me;
		b.dealt.length = 0;
		turn(b, 'move 1');
		is(hp - b.me.hp, Math.floor(b.me.maxhp / 8), 'takes 1/8');
		near(total(b.dealt.filter(one => one.by === 'p1')), facade * 2, 'Facade is not weakened');
		is(b.me.status, 'brn', 'and it is burned still');
		b.dealt.length = 0;
		turn(b, 'move 2');
		near(total(b.dealt.filter(one => one.by === 'p1')), back / 2, 'other moves are');
	},
	weather() {
		for (const [species, ability, weather, rock] of [['Pelipper', 'Drizzle', 'raindance', 'Damp Rock'], ['Torkoal', 'Drought', 'sunnyday', 'Heat Rock'], ['Gigalith', 'Sand Stream', 'sandstorm', 'Smooth Rock'], ['Vanilluxe', 'Snow Warning', 'snowscape', 'Icy Rock']]) {
			for (const [item, turns] of [['', 5], [rock, 8]]) {
				const b = fight(mon(species, ability, ['splash'], item));
				is(b.field.weather, weather, `${ability} on coming in`);
				let n = 0;
				while (b.field.weather && n < 12) { turn(b); n++; }
				is(n, turns, `${ability} with ${item || 'nothing'}: turns`);
			}
		}
		const b = fight([mon('Pelipper', 'Drizzle'), mon('Politoed', 'Drizzle')]);
		turn(b);
		turn(b, 'switch 2');
		is(b.field.weatherState.duration, 3, 'who comes into its own weather does not begin it anew');
	},
	snow() {
		const cold = mon('Beartic', 'No Ability', ['splash']);
		near(hit(mon('Machamp'), 'return', cold, WEATHER('snowscape')), hit(mon('Machamp'), 'return', cold) / 1.5, 'Ice has 1.5x Defense');
		const b = fight(foe(), foe(), { before: one => one.field.setWeather('snowscape', one.foe) });
		b.field.setWeather('snowscape', b.foe);
		turn(b);
		is(b.me.hp, b.me.maxhp, 'and nobody is hurt');
		near(hit(mon('Venusaur'), 'weatherball', foe(), WEATHER('snowscape')), hit(mon('Venusaur'), 'weatherball') * 2, 'Weather Ball');
		is(dex.moves.get('blizzard').accuracy, 70, 'Blizzard');
		const quick = fight(mon('Beartic', 'Slush Rush'));
		const speed = quick.me.getActionSpeed();
		quick.field.setWeather('snowscape', quick.foe);
		is(quick.me.getActionSpeed(), speed * 2, 'Slush Rush');
	},
	sandforce() {
		near(hit(mon('Landorus', 'Sand Force'), 'earthquake', foe(), WEATHER('sandstorm')), hit(mon('Landorus', 'Sand Force'), 'earthquake') * 1.5, '1.5x in a sandstorm');
	},
	knockoff() {
		const { b, damage } = kit.use(mon('Weavile'), 'knockoff', foe(['splash'], { item: 'Leftovers' }), { format: FORMAT });
		near(damage, hit(mon('Weavile'), 'knockoff'), 'no more against an item');
		is(b.foe.item, '', 'which is gone');
	},
	gems() {
		near(hit(mon('Snorlax', 'No Ability', ['splash'], 'Normal Gem'), 'return'), hit(mon('Snorlax'), 'return') * 1.5, '1.5x');
	},
	sharpness() {
		near(hit(mon('Gallade', 'Sharpness'), 'leafblade'), hit(mon('Gallade'), 'leafblade') * 1.5, '1.5x');
	},
	neutralizinggas() {
		const b = fight(mon('Weezing', 'Neutralizing Gas'), mon('Gyarados', 'Intimidate'));
		is([b.me.boosts.atk, b.foe.ignoringAbility()], [0, true], 'no ability works');
	},
	intimidate() {
		for (const ability of ['Inner Focus', 'Own Tempo', 'Oblivious', 'Scrappy']) is(fight(mon('Lucario', ability), mon('Gyarados', 'Intimidate')).me.boosts.atk, 0, `${ability} does not mind it`);
		is(fight(mon('Lucario', 'Steadfast'), mon('Gyarados', 'Intimidate')).me.boosts.atk, -1, 'others do');
		is(fight(mon('Milotic', 'Competitive'), mon('Gyarados', 'Intimidate')).me.boosts.spa, 2, 'Competitive');
	},
	hiddenpower() {
		const ivs = { hp: 31, atk: 30, def: 31, spa: 30, spd: 31, spe: 30 }; // Fire
		const b = fight(mon('Magnezone', 'No Ability', ['hiddenpowerfire'], '', { ivs }));
		ok(/^Hidden Power Fire 60$/.test(b.p1.activeRequest.active[0].moves[0].move), `says its power: ${b.p1.activeRequest.active[0].moves[0].move}`);
	},
	rapidspin() {
		const b = fight(mon('Starmie', 'No Ability', ['rapidspin']));
		turn(b);
		is(b.me.boosts.spe, 1, 'as today');
	},
	toxic() {
		for (let i = 0; i < 12; i++) {
			const b = fight(mon('Weezing', 'No Ability', ['toxic']), mon('Snorlax', 'No Ability'), { seed: [i, 2, 3, 4] });
			turn(b);
			is(b.foe.status, 'tox', 'never misses from a Poison type');
		}
	},
	screens() {
		const b = fight([mon('Alakazam', 'No Ability', ['psychic']), foe()], [foe(['lightscreen']), foe()], { doubles: true, format: 'gen5pokemmodoublesou' });
		const deal = () => { b.dealt.length = 0; turn(b, 'move 1 1, move 1', 'move 1, move 1'); return total(b.dealt.filter(one => one.by === 'p1')); };
		const first = deal();
		near(deal(), first * 2 / 3, 'two thirds in doubles');
	},
};
kit.run(TESTS, Object.keys(TESTS), 'the round of battle');

kit.now = 'games';
const games = +process.argv[2] || 120;
const used = { moves: new Set(), abilities: new Set() };
const all = Object.values(data.tiers).flatMap(ids => ids.split(' ')).filter(id => !dex.species.get(id).battleOnly);
const items = dex.items.all().filter(item => item.exists && !item.isNonstandard);
for (let i = 0; i < games; i++) {
	const doubles = i % 3 === 2;
	const b = new Battle({ formatid: doubles ? 'gen5pokemmodoublesou' : FORMAT, seed: [i, 7, 7, 7] });
	const pick = list => list[b.random(list.length)];
	const team = () => Array.from({ length: 6 }, (_, n) => {
		const s = dex.species.get(pick(all));
		const pool = [...dex.species.getMovePool(s.id)];
		const set = mon(s.name, pick(Object.values(s.abilities)), Array.from({ length: 4 }, () => pick(pool)), pick(items).name, { name: `${n}`, gender: s.gender });
		used.abilities.add(Dex.toID(set.ability));
		return set;
	});
	b.setPlayer('p1', { team: team() });
	b.setPlayer('p2', { team: team() });
	for (let n = 0; n < 1200 && !b.ended; n++) {
		for (const side of b.sides) {
			if (side.isChoiceDone() || !side.activeRequest || side.activeRequest.wait) continue;
			const choice = side.activeRequest.active && !doubles ? [`move ${1 + n % 4}`, `switch ${2 + n % 5}`][+(n % 7 === 6)] : 'default';
			if (!side.choose(choice)) side.choose('default');
		}
		if (b.allChoicesDone()) b.commitChoices();
		if (n > 1000) for (const side of b.sides) for (const p of side.active) if (p && p.hp > 1) p.sethp(1); // two walls
	}
	ok(b.ended, `game ${i} ends`);
	for (const line of b.log) if (line.startsWith('|move|')) used.moves.add(Dex.toID(line.split('|')[3]));
}
console.log(`  ${games} games, with ${used.moves.size} moves and ${used.abilities.size} abilities`);

kit.now = 'the rest';
is(['gen5', 'gen9', 'gen9rp'].map(plain), before, 'nobody else has any of it');
rules.forget([]);
is([rules.loaded(), !!Dex.dexes.gen5pokemmo.dataCache, Dex.mod('gen5pokemmo').species.get('Weezing').tier], [[], false, 'OU'], 'let go of, and the same when asked for again');
kit.done('PokeMMO');
