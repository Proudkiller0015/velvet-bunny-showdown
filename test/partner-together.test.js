'use strict';
/**
 * The fan games in one battle ([Gen 9] All Fangames): the engine's functions that more than one of
 * them changes (`engine` in data/velvet/partner.js), and their hazards, weathers and terrain in doubles.
 *
 *   node test/partner-together.test.js
 */

const assert = require('assert');
const kit = require('./partner-kit');
const { Dex, dex, ok, is, near, mon, PLAIN, wall, battle, turn } = kit;
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const rejuvenation = require('pokemon-showdown/dist/data/velvet/partner-rejuvenationreborn.js');
const insurgence = require('pokemon-showdown/dist/data/velvet/partner-insurgence.js');
const hazards = require('pokemon-showdown/dist/data/velvet/partner-hazards.js');
const digimon = require('pokemon-showdown/dist/data/velvet/partner-digimon.js');

const plain = (species, moves, extra = {}) => mon(species, '', moves, { ...PLAIN, ...extra });
const lost = pokemon => pokemon.maxhp - pokemon.hp;
const part = (pokemon, share) => Math.floor(pokemon.maxhp * share);

// ---- Whose functions are where.
kit.now = 'the engine';
{
	for (const key of ['POKEMON', 'ACTIONS', 'BATTLE']) {
		const all = new Set(Object.keys(partner.GAMES).flatMap(game => {
			const code = require(`pokemon-showdown/dist/data/velvet/partner-${game}.js`);
			return [...Object.keys(code[key] || {}), ...Object.keys((code.wrap || {})[key] || {})];
		}));
		// partner.js's own
		if (key === 'ACTIONS') all.add('canMegaEvo');
		if (key === 'POKEMON') all.add('getSwitchRequestData');
		is(Object.keys(partner[key]).sort(), [...all].sort(), `${key}: every game's`);
	}
	ok(rejuvenation.POKEMON.isGrounded && rejuvenation.BATTLE.fieldEvent && insurgence.wrap.POKEMON.setStatus && insurgence.wrap.ACTIONS.modifyDamage, 'of two games at least');

	// Two games around the same function: each has its say, and the engine's own is at the bottom.
	const engine = { getTypes: () => ['Normal'], isGrounded: () => 'engine' };
	const pokemon = () => Object.assign(Object.create(engine), partner.POKEMON, { ability: '', m: {} });
	digimon.wrap = { POKEMON: { getTypes: own => function (...args) { return [...own.apply(this, args), 'Digital']; } } };
	is(pokemon().getTypes(), ['Normal', 'Digital'], 'both are asked');
	// One around another's plain one.
	digimon.wrap = { POKEMON: { isGrounded: own => function (...args) { return [own === rejuvenation.POKEMON.isGrounded, args.length]; } } };
	is(pokemon().isGrounded(true), [true, 1], "it is given the other game's");
	delete digimon.wrap;
	// Two plain ones: the last would win in silence, so it is refused.
	digimon.POKEMON = { isGrounded() { return true; } };
	assert.throws(() => partner.POKEMON, /isGrounded of POKEMON is another game's already/);
	delete digimon.POKEMON;
	ok(partner.POKEMON.isGrounded === rejuvenation.POKEMON.isGrounded, 'as it was');
}
{
	// What two games share is one's, and named by the other: its item is legal in both formats.
	const stone = dex.items.get(Object.keys(insurgence.STONES)[0]);
	const format = Dex.formats.get(partner.formatId('digimon'));
	const refused = () => (format.onValidateSet.call({ dex, format }, { species: 'Agumon', item: stone.name, ability: 'Adaptability' }, format) || []).length;
	is([partner.has('insurgence', stone), partner.has('digimon', stone), refused()], [true, false, 1], 'not shared');
	digimon.SHARED = { [stone.id]: 'insurgence' };
	is([partner.has('digimon', stone), partner.has('uranium', stone), refused()], [true, false, 0], 'shared');
	delete digimon.SHARED;
}
console.log('  the engine: one game around another, and never one in place of another');

// ---- One battle in which both Rejuvenation's functions and Insurgence's have work to do.
kit.now = 'one battle';
{
	const b = battle([
		mon('Celebi', 'Celebi Crest', ['poisonpowder', 'splash'], { ability: 'Venomous' }),
		mon('Solrock-Fusion', '', ['splash'], { ability: 'Solar Idol' }),
		plain('Tornadus', ['splash']),
		mon('Snorlax', '', ['surf', 'splash'], { ability: 'Omnitype' }),
		plain('Eevee', ['splash']),
	], [
		mon('Miltank', '', ['splash', 'earthquake', 'shadowball', 'spiritaway'], { ability: 'Irrelephant' }),
		plain('Blissey', ['splash']),
	]);
	const log = turn(b);
	is(b.foe.status, 'tox', 'Venomous (setStatus): bad poison');
	const ends = (log.match(/\|split\|p2\n\|-damage\|p2a[^\n]*\[from\] psn/g) || []).length;
	is(ends, 2, 'a Celebi Crest (fieldEvent): the turn ends twice, and so does the poison');
	is(lost(b.foe), part(b.foe, 1 / 16) + 2 * part(b.foe, 1 / 16), 'a sixteenth, then two');

	turn(b, 'switch 2', 'move 2');
	is(lost(b.p1.active[0]), 0, 'Solar Idol (isGrounded) floats over an Earthquake that no type is immune to (runImmunity)');
	turn(b, 'switch 3', 'move 2');
	ok(lost(b.p1.active[0]) > 0, 'a Flying type does not');

	turn(b, 'switch 4', 'move 1');
	const omni = b.p1.active[0];
	is([omni.getTypes().length, omni.hasType('Ghost'), omni.hasType('Nuclear')], [18, true, false], 'Omnitype (getTypes): all eighteen, and no fan game\'s');
	b.foe.sethp(b.foe.maxhp);
	turn(b, 'move 1', 'move 1');
	const water = b.dealt.find(hit => hit.by === 'p1').damage;
	b.foe.sethp(b.foe.maxhp);
	omni.setAbility('noability');
	turn(b, 'move 1', 'move 1');
	is(b.dealt.find(hit => hit.by === 'p1').damage, water, 'and none for its own Surf (modifyDamage)');
	omni.setAbility('omnitype');

	b.foe.cureStatus();
	b.foe.sethp(b.foe.maxhp);
	const taken = turn(b, 'switch 5', 'move 4');
	const gone = b.p1.active[0];
	ok(/\|-prepare\|p2a: Miltank\|Spirit Away/.test(taken) && gone.isSkyDropped(), 'Spirit Away (isSkyDropped) holds it');
	turn(b, 'move 1', 'move 1');
	ok(!gone.isSkyDropped(), 'and lets go');
}
console.log('  one battle: five of Insurgence\'s and two of Rejuvenation\'s work side by side');

// ---- Project Untamed, Vega and Xenoverse with two older games, where they change the same things.
kit.now = 'five games';
{
	const b = battle([
		mon('Mew', 'Trick Rock', ['trickroom', 'newmoon', 'acidrain', 'splash'], { ability: 'Trickster' }),
		mon('Solrock-Fusion', '', ['aquabolt', 'splash'], { ability: 'Solar Idol' }),
		mon('Snorlax', '', ['bodyslam', 'rapidspin', 'splash'], { ability: 'Equalize' }),
		plain('Eevee', ['defog', 'transcendentsword']),
	], [
		mon('Slowbro', '', ['velvetscales', 'splash', 'bitingcold', 'corner'], { ability: 'Synthesizer' }),
		mon('Blissey', '', ['splash'], { ability: 'Irrelephant' }),
	]);
	turn(b, 'move 1', 'move 1');
	is(b.field.pseudoWeather.trickroom.duration, 9, "Trick Room lasts 5 turns, 3 more for Insurgence's Trick Rock and 2 for Untamed's Trickster (one is over)");
	turn(b, 'move 2', 'move 2');
	is([b.field.weather, lost(b.me)], ['newmoon', 0], "Insurgence's New Moon");
	const rain = turn(b, 'move 3', 'move 2');
	is([b.field.weather, lost(b.me), lost(b.foe)], ['acidrain', part(b.me, 1 / 10), 0], "Xenoverse's Acid Rain in its place: a tenth, and none for a Water type");
	ok(rain.includes('|-weather|AcidRain'), 'and it is said');

	const up = turn(b, 'switch 2', 'move 2');
	ok(!up.includes('Velvet Scales'), "Velvet Scales are nothing to one that Rejuvenation's Solar Idol keeps off the ground");
	const { random } = b;
	b.random = (from, to) => (from === 100 && !to ? 0 : random(from, to));
	turn(b, 'move 1', 'move 2');
	is(b.foe.status, 'par', "Vega's Aqua Bolt");
	b.random = random;
	b.foe.cureStatus();

	const down = turn(b, 'switch 3', 'move 2');
	ok(down.includes('|-activate|p1a: Snorlax|move: Velvet Scales'), 'which one on the ground feels');
	b.foe.sethp(b.foe.maxhp);
	is([/\|-immune\|p2a: Slowbro\|\[from\] ability: Synthesizer/.test(turn(b, 'move 1', 'move 2')), b.dealt.length], [true, 0], "Equalize's Body Slam is a Sound move, lost on Synthesizer");
	turn(b, 'move 3', 'move 3');
	is(b.p1.active[0].status, 'frb', "Untamed's Biting Cold, through the setStatus that Insurgence changes");
	turn(b, 'move 3', 'move 4');
	ok(b.p1.active[0].trapped, "Vega's Corner leaves no way out");

	// Every game's hazards, and each move that sweeps the official ones.
	const all = ['spikes', 'stealthrock', 'permafrost', 'livewire', 'stealthcoal', 'velvetscales', 'scorchedashes'];
	const lay = side => { for (const id of all) side.addSideCondition(id, side.foe.active[0]); };
	const left = side => all.filter(id => side.sideConditions[id]);
	b.p1.active[0].cureStatus();
	b.p1.active[0].setAbility('noability');
	b.p1.removeSideCondition('velvetscales');
	lay(b.p1);
	is(left(b.p1), all, 'all of them lie there');
	const swept = turn(b, 'move 2', 'switch 2');
	is(left(b.p1), [], 'Rapid Spin');
	is((swept.match(/\|-sideend\|/g) || []).length, all.length, 'each said once');
	turn(b, 'switch 4', 'move 1'); // free again: who cornered it is gone
	for (const [move, name] of [['move 1', 'Defog'], ['move 2', "Infinity's Transcendent Sword"]]) {
		lay(b.p1);
		lay(b.p2);
		b.p2.active[0].sethp(b.p2.active[0].maxhp);
		turn(b, move, 'move 1');
		is([left(b.p1), left(b.p2)], [[], []], `${name}, on both sides`);
	}
	is(all.slice(2), Object.keys(hazards.HAZARDS), 'and none is missing here');
	const swap = battle(plain('Cinderace', ['courtchange', 'splash']), plain('Blissey', ['splash']));
	lay(swap.p1);
	turn(swap);
	is([left(swap.p1), left(swap.p2)], [[], all], 'Court Change sends them all over');
	turn(swap);
	is([left(swap.p1), left(swap.p2)], [all, []], 'and back');
	const eater = battle([plain('Cinderace', ['splash']), plain('Blissey', ['splash'], { ability: 'Detritivore' })], plain('Blissey', ['splash']));
	lay(eater.p1);
	lay(eater.p2);
	turn(eater, 'switch 2');
	is([left(eater.p1), left(eater.p2)], [[], []], "Sanctified's Detritivore eats them on both sides");
}
{
	// Forecast, which Insurgence and Vega both add forms to.
	const b = battle([mon('Castform', '', ['newmoon', 'sandstorm', 'acidrain', 'splash'], { ability: 'Forecast' }), mon('Terubim', '', ['raindance', 'sunnyday', 'snowscape', 'splash'], { ability: 'Forecast' })],
		[plain('Snorlax', ['splash']), plain('Miltank', ['splash'])], { doubles: true });
	const forms = (one, two) => { turn(b, `move ${one}, move ${two}`, 'move 1, move 1'); return b.p1.active.map(p => p.species.name); };
	is(forms(1, 4), ['Castform-Cloudy', 'Terubim'], 'New Moon');
	is(forms(4, 1), ['Castform-Rainy', 'Terubim-Rainy'], 'rain');
	is(forms(2, 4), ['Castform-Sandy', 'Terubim'], 'a sandstorm');
	is(forms(4, 2), ['Castform-Sunny', 'Terubim-Sunny'], 'sun');
	is(forms(3, 4), ['Castform', 'Terubim'], 'Acid Rain is neither one\'s');
	is(forms(4, 3), ['Castform-Snowy', 'Terubim-Snowy'], 'snow');
}
{
	// Weather Ball, which Insurgence and Blazing Emerald both change; and Schooling, which Radical Red does.
	const b = battle([plain('Mew', ['weatherball', 'newmoon', 'veiledsky', 'acidrain'])], [wall()]);
	const ball = () => { b.foe.sethp(b.foe.maxhp); turn(b); return [b.dealt[0].type, b.dealt[0].damage]; };
	const [plainType, plainDamage] = ball();
	is(plainType, 'Normal', 'no weather');
	turn(b, 'move 2');
	const [inNight, nightDamage] = ball();
	turn(b, 'move 3');
	const [inEclipse, eclipseDamage] = ball();
	is([b.field.weather, inNight, inEclipse], ['eclipse', 'Dark', 'Dark'], 'New Moon, then the Eclipse in its place');
	near(nightDamage / plainDamage, 2 * 1.35, "New Moon's 1.35x as well", 0.05);
	near(eclipseDamage / plainDamage, 2, 'none in the Eclipse');
	const cyclone = battle([plain('Mew', ['veiledsky', 'anticyclone'])], [wall()]);
	turn(cyclone, 'move 1');
	turn(cyclone, 'move 2');
	is(cyclone.dealt[0].type, 'Dark', "Sanctified's Anticyclone in the Eclipse");
	turn(b, 'move 4');
	is(b.field.weather, 'acidrain', "and Xenoverse's after it");
	const school = battle([mon('Wishiwashi', '', ['splash']), mon('Wishiwashi-Sevii', '', ['splash'])], [wall(), wall()], { doubles: true });
	is(school.p1.active.map(p => p.species.name), ['Wishiwashi-School', 'Wishiwashi-Sevii-School'], 'each schools up into its own');
}
console.log('  one battle: Untamed, Vega and Xenoverse with Insurgence, Infinity and Rejuvenation; Castform beside Terubim');

// ---- In doubles: what lies on a side meets both that come in, and a weather everybody once.
const four = moves => [plain('Snorlax', moves), plain('Miltank', moves), plain('Chansey', ['splash']), plain('Blissey', ['splash'])];
const doubles = (mine, theirs, options) => battle(mine, theirs, { doubles: true, ...options });
const both = (b, side) => b[side].active;
const DOUBLES = {
	permafrost() {
		const b = doubles(four(['permafrost', 'splash']), four(['splash']), { lucky: true });
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is([b.p2.sideConditions.permafrost.layers, Object.keys(b.p1.sideConditions)], [2, []], 'two layers from two users, on the other side');
		turn(b, 'switch 3, switch 4', 'switch 3, switch 4');
		is(both(b, 'p2').map(p => p.status), ['frz', 'frz'], 'both that come in');
		is(both(b, 'p1').map(p => p.status), ['', ''], 'and not those on this side');
	},
	livewire() {
		const b = doubles(four(['livewire', 'splash']), [plain('Snorlax', ['splash']), plain('Miltank', ['splash']), plain('Chansey', ['splash']), plain('Garchomp', ['splash'])], { lucky: true });
		turn(b, 'move 1, move 2', 'move 1, move 1');
		turn(b, 'move 2, move 2', 'switch 3, move 1');
		is([both(b, 'p2')[0].status, both(b, 'p2')[1].status], ['par', ''], 'the one that comes in, not the one beside it');
		turn(b, 'move 2, move 2', 'move 1, switch 4');
		is([both(b, 'p2')[1].status, !!b.p2.sideConditions.livewire], ['', false], 'a Ground type takes it away');
	},
	stealthcoal() {
		const b = doubles([plain('Snorlax', ['stealthrock', 'splash'], { ability: 'Foundry' }), plain('Miltank', ['splash', 'stealthrock'])],
			[plain('Snorlax', ['splash']), plain('Miltank', ['splash']), plain('Ferrothorn', ['splash']), plain('Vaporeon', ['splash'])]);
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is(Object.keys(b.p2.sideConditions), ['stealthcoal'], 'Stealth Coal');
		turn(b, 'move 2, move 1', 'switch 3, switch 4');
		is(both(b, 'p2').map(lost), both(b, 'p2').map((p, i) => part(p, [1 / 2, 1 / 16][i])), 'each by its own weakness to Fire');
		is(both(b, 'p1').map(lost), [0, 0], 'nothing on this side');
	},
	jetstream() {
		const b = doubles([plain('Shuckle', ['jetstream', 'tackle']), plain('Slowbro', ['splash', 'tackle'])], [plain('Regieleki', ['splash', 'tackle']), plain('Ninjask', ['splash', 'tackle'])]);
		turn(b, 'move 1, move 1', 'move 1, move 1');
		const order = turn(b, 'move 2 1, move 2 1', 'move 2 1, move 2 1').split('\n').filter(l => l.startsWith('|move|')).map(l => l.slice(6, 9));
		is([order.slice(0, 2).sort(), order.slice(2).sort()], [['p1a', 'p1b'], ['p2a', 'p2b']], 'both of its side move first');
	},
	newmoon() {
		const hit = weather => {
			const b = doubles([plain('Snorlax', ['darkpulse']), plain('Miltank', ['nightshade', 'darkpulse'])], four(['splash']), weather && { weather });
			turn(b, 'move 1 1, move 2 2', 'move 1, move 1');
			return b.dealt.filter(h => h.by === 'p1').map(h => h.damage);
		};
		const [night, day] = [hit('newmoon'), hit('')];
		is(night.length, 2, 'both hit');
		night.forEach((damage, i) => near(damage / day[i], 1.35, `Dark attack ${i + 1}`));
		const b = doubles(four(['newmoon', 'splash']), four(['splash']));
		is(turn(b, 'move 1, move 2', 'move 1, move 1').split('\n').filter(l => l.startsWith('|-weather|NewMoon')).length, 2, 'said once as it comes, and once a turn');
		for (let i = 0; i < 4; i++) turn(b, 'move 2, move 2', 'move 1, move 1');
		is(b.field.weather, '', 'five turns');
	},
	fallout() {
		const b = doubles([plain('Snorlax', ['fallout', 'splash']), plain('Hazma', ['splash'])], [plain('Miltank', ['splash']), plain('Ferrothorn', ['splash'])]);
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is([lost(b.p1.active[0]), lost(b.p1.active[1]), lost(b.p2.active[0]), lost(b.p2.active[1])], [part(b.p1.active[0], 1 / 4), 0, part(b.p2.active[0], 1 / 4), 0], 'everybody once, but Nuclear and Steel types');
	},
	thunderstorm() {
		const b = doubles([plain('Snorlax', ['thunderstorm', 'splash']), plain('Garchomp', ['splash'])], [plain('Gyarados', ['splash']), plain('Jolteon', ['splash'])]);
		turn(b, 'move 1, move 1', 'move 1, move 1');
		is([lost(b.p1.active[0]), lost(b.p1.active[1]), lost(b.p2.active[0]), lost(b.p2.active[1])], [part(b.p1.active[0], 1 / 8), 0, part(b.p2.active[0], 1 / 2), 0], 'everybody once by its weakness, but Ground and Electric types');
	},
	stickyterrain() {
		const b = doubles([plain('Snorlax', ['stickyterrain', 'quickattack']), plain('Miltank', ['splash', 'quickattack', 'helpinghand'])], [plain('Chansey', ['splash']), plain('Tornadus', ['splash'])]);
		turn(b, 'move 1, move 1', 'move 1, move 1');
		const log = turn(b, 'move 2 1, move 2 2', 'move 1, move 1');
		is([lost(b.p2.active[0]), lost(b.p2.active[1]) > 0], [0, true], 'the one on the ground is spared, the one in the air is not');
		ok(log.includes('|-activate|p2a: Chansey|move: Sticky Terrain'), 'and it is said');
		ok(turn(b, 'move 2 2, move 3 -1', 'move 1, move 1').includes('|-singleturn|p1a: Snorlax|Helping Hand'), 'an ally may still help');
	},
};
const run = kit.run(DOUBLES, ['permafrost', 'livewire', 'stealthcoal', 'jetstream', 'newmoon', 'fallout', 'thunderstorm', 'stickyterrain'], 'in doubles');
if (run) kit.done('partner-together');
