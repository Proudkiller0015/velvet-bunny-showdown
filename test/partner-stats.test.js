'use strict';
/**
 * Fangames: the stats the tooltip shows after everything that changes them (`statsNow` in data/velvet/partner.js),
 * and that asking for them changes nothing. In All Fangames and Fields, in each fan game's own format and in
 * each ruleset.  node test/partner-stats.test.js
 */

const kit = require('./partner-kit.js');
const fangame = require('pokemon-showdown/dist/data/velvet/fangame.js');
const rulesets = require('pokemon-showdown/dist/data/velvet/ruleset.js');
const { ok, is, mon, battle, wall, PLAIN, dex, Battle } = kit;

const shown = (b, side = b.p1) => side.activeRequest.side.pokemon.find(entry => entry.active);
const on = field => ({ format: 'gen9fields', preview: b => b.choose('p1', `field ${field}`) });
/** What each stat is times the one without: { spe: 0.75 }. */
function times(mine, want, options, what) {
	const { stats, statsNow } = shown(battle(mine, wall(), options));
	for (const stat in stats) ok(Math.abs(statsNow[stat] - stats[stat] * (want[stat] || 1)) <= 1, `${what}: ${stat} ${stats[stat]} is ${statsNow[stat]}, not ${want[stat] || 1}x`);
}

kit.now = 'fields';
times(mon('Snorlax', '', ['splash'], PLAIN), { spe: 0.75 }, on('underwater'), 'Underwater');
times(mon('Vaporeon', '', ['splash'], PLAIN), {}, on('underwater'), 'Underwater, a Water type');
times(mon('Snorlax', 'Float Stone', ['splash'], PLAIN), { spe: 1.25 }, on('cave'), 'Cave, Float Stone');
times(mon('Snorlax', '', ['splash'], { ability: 'Mummy' }), { atk: 0.5, spe: 0.5 }, on('forgottenbattlefield'), 'Forgotten Battlefield, Mummy');
times(mon('Snorlax', '', ['splash'], { ability: 'Berserk' }), { atk: 1.5, spa: 1.5 }, on('fable'), 'Fable, Berserk');
times(mon('Snorlax', 'Choice Scarf', ['splash'], PLAIN), { spe: 0.75 * 1.5 }, on('underwater'), 'Underwater, Choice Scarf');
for (const [field, ability, status, x] of [['ashenbeach', 'No Ability', 'psn', 1.5], ['flowergarden', 'Chlorophyll', 'par', 1.5]]) {
	const b = battle(mon('Snorlax', '', ['splash'], { ability }), wall(), on(field));
	b.me.setStatus(status);
	kit.turn(b);
	is(shown(b).statsNow.spe, Math.floor(shown(b).stats.spe * x), field);
	is(shown(b).statsNow.spe, b.me.getStat('spe'), `${field}: what the engine goes by`);
}
{
	const b = battle(mon('Scizor', '', ['splash'], PLAIN), wall(), on('junglefield'));
	b.field.setWeather('sunnyday', b.me);
	kit.turn(b);
	is(shown(b).statsNow.atk, Math.round(shown(b).stats.atk * 1.3), 'Jungle Field, the highest stat of a Bug type in the sun');
}
kit.now = 'Crests, abilities, weather';
times(mon('Ariados', 'Ariados Crest', ['splash'], PLAIN), { spe: 2 }, {}, 'Ariados Crest');
{
	const { stats, statsNow } = shown(battle(mon('Dedenne', 'Dedenne Crest', ['splash'], PLAIN), wall()));
	is([statsNow.atk, statsNow.spa, statsNow.spe], [stats.spe, stats.spe, stats.spe], 'Dedenne Crest: its attacks are its Speed');
}
for (const [weather, x] of [['', 1], ['newmoon', 2]]) {
	const b = battle(mon('Snorlax', '', ['splash'], { ability: 'Shadow Dance' }), wall());
	if (weather) b.field.setWeather(weather, b.me);
	kit.turn(b);
	is(shown(b).statsNow.spe, shown(b).stats.spe * x, `Shadow Dance, weather "${weather}"`);
}
{
	const b = battle([mon('Snorlax'), mon('Scizor')], wall());
	is(b.p1.activeRequest.side.pokemon.map(entry => 'statsNow' in entry), [true, false], 'only for a Pokemon in battle');
	b.me.boostBy({ atk: 2, spe: -1 });
	kit.turn(b);
	const { stats, statsNow } = shown(b);
	is([statsNow.atk, statsNow.spe], [stats.atk * 2, Math.floor(stats.spe / 1.5)], 'stages');
}

kit.now = 'whatever ability or item';
{
	const lost = [];
	const ask = (what, b) => {
		if (Object.keys(shown(b).statsNow).length < 5 || !Object.values(shown(b).statsNow).every(Number.isFinite)) lost.push(what);
	};
	for (const { id, name } of dex.abilities.all()) {
		ask(id, battle(mon('Snorlax', '', ['splash'], { ability: name }), wall()));
		ask(`a foe's ${id}`, battle(mon('Snorlax', '', ['splash'], PLAIN), wall(['splash'], { ability: name })));
	}
	for (const item of dex.items.all()) ask(item.id, battle(mon((item.itemUser || ['Snorlax'])[0], item.name), wall()));
	is(lost, ['stakeout'], 'all five stats, but for the one that asks who the target is');
}

/** The fan games' own formats and the rulesets: every one there is, a new one too. */
const FORMATS = [
	...Object.keys(fangame.GAMES).map(id => kit.Dex.toID(fangame.nameOf(id))),
	...Object.keys(rulesets.RULESETS).map(id => rulesets.formatIds(id)[0]),
];
for (const format of FORMATS) {
	kit.now = format;
	const own = kit.Dex.forFormat(format);
	times(mon('Snorlax', '', ['splash'], PLAIN), {}, { format }, 'nothing at work');
	const lost = [];
	for (const { name } of own.abilities.all()) {
		const { statsNow } = shown(battle(mon('Snorlax', '', ['splash'], { ability: name }), wall(), { format }));
		if (!['Stakeout', 'Sword of Hisou', 'Every Ability' /* (Stakeout too) */].includes(name) && !(Object.keys(statsNow).length === 5 && Object.values(statsNow).every(Number.isFinite))) lost.push(name);
	}
	is(lost, [], 'all five stats, whatever the ability');
}
/** Something of its own in each: [the format, the Pokemon, what each stat is times the one without, what is done first]. */
const vest = { item: 'Strike Vest', ability: 'No Ability' };
for (const [format, set, want, first] of [
	['gen6infinityou', { ability: 'Pure Focus' }, { spa: 2 }],
	['gen6insurgenceou', { ability: 'Ice Cleats' }, { spe: 2 }, b => b.field.setWeather('hail', b.me)],
	['gen6uraniumou', { ability: 'Sharp Coral' }, { atk: 2, spa: 2, def: 0.5, spd: 0.5 }],
	['gen6blazingemeraldou', { ability: 'Tenacious' }, { def: 2 }],
	['gen9rebalancedou', vest, { def: 1.5 }],
	['gen9rebalancedclassicou', { ability: 'Gorilla Tactics' }, { atk: 1.3 }],
	['gen9gptou', { ability: 'Lunar Power' }, { spa: 1.5, spd: 1.5 }, b => b.field.setWeather('newmoon', b.me)],
]) {
	kit.now = format;
	const b = battle(mon('Snorlax', '', ['splash'], set), wall(), { format });
	const what = set.item || set.ability;
	ok(kit.Dex.forFormat(format)[set.item ? 'items' : 'abilities'].get(what).exists, `${what} is in it`);
	if (first) {
		first(b);
		kit.turn(b);
	}
	const { stats, statsNow } = shown(b);
	for (const stat in stats) ok(Math.abs(statsNow[stat] - stats[stat] * (want[stat] || 1)) <= 1, `${what}: ${stat} ${stats[stat]} is ${statsNow[stat]}, not ${want[stat] || 1}x`);
}

kit.now = 'nothing changes by asking';
for (const [field, seed, format = 'gen9fields'] of [['jungle', 1], ['ringarena', 2], ['glitchfield', 3], ['tempestfield', 4], ['ashenbeach', 5], ...FORMATS.map((id, i) => ['', 6 + i, id])]) {
	const play = asked => {
		const team = [mon('Scizor', 'Leftovers', ['bulletpunch', 'metronome', 'swordsdance']), mon('Snorlax', 'Snorlium Z', ['bodyslam', 'metronome'])];
		const b = new Battle({ formatid: format, seed: [seed, 2, 3, 4], p1: { team }, p2: { team } });
		if (!asked) {
			for (const pokemon of b.getAllPokemon()) pokemon.getSwitchRequestData = Object.getPrototypeOf(pokemon).getSwitchRequestData;
		}
		if (field) b.choose('p1', `field ${field}`);
		for (let i = 0; i < 40 && !b.ended; i++) for (const side of ['p1', 'p2']) if (!b[side].isChoiceDone()) b.choose(side, i % 3 ? 'default' : 'move 2') || b.choose(side, 'default');
		const said = 'statsNow' in b.p1.active[0].getSwitchRequestData();
		if (!b.ended) is(said, asked, 'asked or not');
		return [b.log.filter(line => !line.startsWith('|t:|')).join('\n'), b.prng.getSeed()];
	};
	const [plain, asked] = [play(false), play(true)];
	ok(plain[0].includes('|turn|3'), 'a battle of some turns');
	is(asked, plain, `${field || format}: the same battle and the same random numbers`);
}
kit.done('partner-stats');
