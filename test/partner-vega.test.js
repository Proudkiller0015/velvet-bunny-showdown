'use strict';
/**
 * Pokémon Vega (data/velvet/partner-vega.js): every move of its own doing in a battle what its text says,
 * Terubim in the weather, who its Pokemon are, their pictures, and the server's player with them. That stats,
 * types, abilities and learnsets are the source's is in partner.test.js.
 *
 *   node test/partner-vega.test.js
 */

const fs = require('fs');
const path = require('path');
const kit = require('./partner-kit');
const { Dex, TeamValidator, dex, ok, is, near, mon, PLAIN, battle, turn, use, total } = kit;
const GAME = 'gen9partnervega';
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const { MOVES, DIFFERS } = require('pokemon-showdown/dist/data/velvet/partner-vega.js');

/** Faster than the target, and nothing about it matters. */
const me = (moves, extra = {}) => mon('Mew', '', moves, { ...PLAIN, ...extra });
const target = (moves = ['splash'], extra = {}) => mon('Slowbro', '', moves, { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 252, spe: 0 }, ...extra });
/** `move` once, by Mew at Slowbro. */
const hit = (move, options = {}, foe = target()) => {
	const out = use(me([move]), move, foe, options);
	ok(out.hits.length > 0 && out.damage > 0, 'it hits');
	return out;
};
const stages = (b, side) => Object.fromEntries(Object.entries(b[side].boosts).filter(([, n]) => n));

/**
 * What a battle was left with, in one word each: "foe brn", "me spa+1", "foe confusion", "foe flinch". By the
 * log, for one frozen by luck thaws by luck.
 */
const marks = ({ b, log }) => {
	const out = [];
	for (const [who, side] of [['me', 'p1a: Mew'], ['foe', 'p2a: Slowbro']]) {
		for (const m of log.matchAll(/\|-status\|(p\da: \w+)\|(\w+)/g)) if (m[1] === side) out.push(`${who} ${m[2]}`);
		if (log.includes(`|-start|${side}|confusion`)) out.push(`${who} confusion`);
		if (log.includes(`|cant|${side}|flinch`)) out.push(`${who} flinch`);
		for (const [stat, n] of Object.entries(stages(b, who))) out.push(`${who} ${stat}${n > 0 ? '+' : ''}${n}`);
	}
	return out.sort();
};
/** The chance (in 100) a move's effect has: the highest roll with which it still happens. */
const chance = (move, seen) => {
	const at = roll => {
		const b = battle(me([move]), target());
		const random = b.random;
		b.random = (from, to) => (from === 100 && !to ? roll : random(from, to));
		const log = turn(b);
		return marks({ b, log }).some(mark => seen.includes(mark));
	};
	let n = 0;
	while (n < 100 && at(n)) n++;
	return n;
};
/** All of `want` happen, with that chance (100: always), and nothing else does. */
const does = (move, want, odds = 100) => {
	is(marks(hit(move, { lucky: true })), [...want].sort(), 'what it does');
	if (odds < 100) is(marks(hit(move)), [], 'not always');
	is(chance(move, want), odds, 'its chance');
};
/** One of `want` happens, each of them in its turn, with that chance. */
const oneOf = (move, want, odds) => {
	const seen = new Set();
	for (let i = 1; i < 40; i++) {
		const now = marks(hit(move, { lucky: true, seed: [i, 2, 3, 4] }));
		is(now.length, 1, `one at a time (${now})`);
		seen.add(now[0]);
	}
	is([...seen].sort(), [...want].sort(), 'one of them');
	is(marks(hit(move)), [], 'not always');
	is(chance(move, want), odds, 'its chance');
};
const plain = move => {
	const out = hit(move, { lucky: true });
	is([marks(out), out.b.me.hp], [[], out.b.me.maxhp], 'no effect, and nothing lost');
};
const self = (move, want) => { const b = battle(me([move]), target()); turn(b); is(stages(b, 'me'), want, 'its user'); is(stages(b, 'foe'), {}, 'and nobody else'); };
const twice = (move, n) => is(hit(move).hits.length, n, 'hits');
const contact = move => hit(move, {}, target(['splash'], { ability: 'Rough Skin' })).b.me.hp < 341;
/** Goes before a faster Pokemon's Tackle, or after a slower one's. */
const first = (move, yes = true) => {
	const b = battle(me([move]), mon(yes ? 'Ninjask' : 'Shuckle', '', ['tackle'], PLAIN));
	turn(b);
	is(b.dealt[0].by, yes ? 'p1' : 'p2', 'who is first');
};
/** Whom it hits in doubles, in the order of p1a p1b p2a p2b. */
const spread = move => {
	const b = battle([me([move]), me(['splash'])], [target(), target()], { doubles: true });
	turn(b, 'move 1, move 1', 'move 1, move 1');
	is([...b.p1.active, ...b.p2.active].map(p => b.dealt.some(h => h.to === p)), [false, false, true, true], 'both foes');
};
const neverMisses = move => { const b = battle(me([move]), target()); b.randomChance = () => false; turn(b); ok(b.dealt.length, 'it does not check accuracy'); };
/** The target stays, until the user goes. A Ghost does not. */
const traps = move => {
	const start = foe => { const b = battle([me([move, 'splash']), me(['splash'])], [foe, target()]); turn(b); return b; };
	const b = start(target());
	ok(b.foe.trapped, 'no way out');
	ok(!b.choose('p2', 'switch 2'), 'not even by asking');
	b.p2.clearChoice();
	turn(b, 'switch 2', 'move 1');
	turn(b, 'move 1', 'switch 2');
	is(b.p2.active[0], b.p2.pokemon[0], 'free when the user has left');
	if (move !== 'corner') return; // Dark on a Ghost, that is
	ok(!start(mon('Dusknoir', '', ['splash'], PLAIN)).foe.trapped, 'a Ghost leaves when it likes');
};
/** What it is where Dawn's data has no entry (partner.test.js has the others). */
const numbers = (move, type, category, basePower, accuracy, pp) => {
	const m = dex.moves.get(move);
	is([m.type, m.category, m.basePower, m.accuracy, m.pp, DIFFERS[move]], [type, category, basePower, accuracy, pp, true], 'its numbers');
};
/** Power against power, by the damage of the same Pokemon. */
const ratio = (a, b) => a.damage / b.damage;

const TESTS = {
	angryswarm() { numbers('angryswarm', 'Bug', 'Special', 80, 95, 15); oneOf('angryswarm', ['foe confusion', 'foe accuracy-1'], 30); },
	aquabolt() { does('aquabolt', ['foe par'], 30); },
	bugnoise() {
		does('bugnoise', ['me par'], 20);
		is(use(me(['bugnoise']), 'bugnoise', target(['splash'], { ability: 'Soundproof' })).damage, 0, 'a sound');
	},
	burrow() { does('burrow', ['foe spe-2'], 30); },
	corner() { traps('corner'); neverMisses('corner'); },
	crashimpact() { does('crashimpact', ['me confusion']); ok(contact('crashimpact'), 'contact'); },
	cursedwrath() {
		const at = share => use(me([]), 'cursedwrath', target(), { before: b => b.me.sethp(Math.ceil(b.me.maxhp * share)) });
		const powers = [[1, 20], [0.7, 20], [0.68, 40], [0.36, 40], [0.35, 80], [0.21, 80], [0.2, 100], [0.11, 100], [0.1, 150], [0.05, 150], [0.02, 200]];
		for (const [share, power] of powers) near(ratio(at(share), at(1)), power / 20, `${share * 100}% HP: power ${power}`, 0.1);
		const b = battle(me(['cursedwrath']), target(['protect']));
		turn(b);
		ok(b.dealt.length, 'through Protect');
	},
	darkcutter() {
		plain('darkcutter');
		const crit = move => {
			const b = battle(me([move]), target());
			b.randomChance = (a, of) => of === 100 || of <= 8;
			turn(b);
			return b.dealt[0].crit;
		};
		is([crit('darkcutter'), crit('swift')], [true, false], 'a high critical hit ratio');
	},
	darkhand() { self('darkhand', { accuracy: 2 }); },
	darkresolve() {
		does('darkresolve', ['me psn']);
		const b = battle(mon('Cheauking', '', ['darkresolve']), target());
		ok(turn(b).includes('|-damage|p2a') && !b.me.status, 'a Poison type does not mind');
	},
	darkroar() { plain('darkroar'); first('darkroar'); },
	dazzlepowder() {
		const b = battle(me(['dazzlepowder']), target());
		b.randomChance = (a, of) => of === 100;
		turn(b);
		ok(b.foe.volatiles.confusion, 'confuses');
		for (const [foe, why] of [[mon('Venusaur', '', ['splash'], PLAIN), 'a powder'], [target(['splash'], { ability: 'Magic Bounce' }), 'a status move']]) {
			const c = battle(me(['dazzlepowder']), foe);
			c.randomChance = (a, of) => of === 100;
			turn(c);
			ok(!c.foe.volatiles.confusion, why);
		}
	},
	deepyawn() {
		const against = ability => { const b = battle(me(['deepyawn']), target(['splash'], { ability })); turn(b); return b.foe.status; };
		is([against('No Ability'), against('Insomnia'), against('Soundproof')], ['slp', '', ''], 'sleep');
	},
	delugevega() { does('delugevega', ['me spa-2']); },
	devastate() { does('devastate', ['foe def-1'], 10); ok(contact('devastate'), 'contact'); },
	diamondblast() { does('diamondblast', ['me spd-1'], 20); },
	dizzywhirl() { numbers('dizzywhirl', 'Normal', 'Status', 0, true, 20); self('dizzywhirl', { spe: 1, evasion: 2, accuracy: -1 }); },
	doubleshot() { twice('doubleshot', 2); is(marks(hit('doubleshot', { lucky: true })), ['me accuracy+2'], 'each hit'); is(chance('doubleshot', ['me accuracy+1', 'me accuracy+2']), 20, 'its chance'); },
	doublespin() { twice('doublespin', 2); is(marks(hit('doublespin', { lucky: true })), ['me atk+2'], 'each hit'); is(chance('doublespin', ['me atk+1', 'me atk+2']), 10, 'its chance'); },
	dragonbeat() { does('dragonbeat', ['foe atk+2'], 40); },
	energize() { self('energize', { atk: 1, spa: 1 }); },
	frostbitevega() { numbers('frostbitevega', 'Ice', 'Special', 80, 95, 15); does('frostbitevega', ['me spa+1'], 40); },
	geoimpact() { does('geoimpact', ['foe spa+2'], 60); },
	gigaspark() {
		is(marks(hit('gigaspark', { lucky: true })), ['foe par', 'me spd-1'], 'both');
		is([chance('gigaspark', ['foe par']), chance('gigaspark', ['me spd-1'])], [10, 20], 'each by its own chance');
	},
	glidevega() {
		does('glidevega', ['me accuracy+1'], 50);
		is([dex.moves.get('Glide-Vega').type, dex.moves.get('glide').name, dex.moves.get('sandblast').id], ['Flying', 'Grassy Glide', 'gmaxsandblast'], 'and "glide" is still what it was');
	},
	grandboulder() { does('grandboulder', ['foe flinch'], 30); spread('grandboulder'); },
	gravitywave() {
		const on = species => use(me([]), 'gravitywave', mon(species, '', ['splash'], PLAIN)).damage;
		const knot = species => use(me([]), 'grassknot', mon(species, '', ['splash'], PLAIN)).damage;
		// (Neutral to both, and Psychic is Mew's own.) Power 20, 40, 60, 80, 100 and 120, as Grass Knot.
		for (const species of ['Togepi', 'Plusle', 'Pikachu', 'Stoutland', 'Blissey', 'Slaking', 'Regigigas']) near(on(species) / knot(species), 1.5, species, 0.05);
		ok(on('Regigigas') > 0, 'it hits');
	},
	guardianleaf() { does('guardianleaf', ['me def+1'], 20); },
	hypnopulse() { does('hypnopulse', ['foe slp'], 10); },
	iceboltwave() { oneOf('iceboltwave', ['foe brn', 'foe frz', 'foe par'], 10); },
	iciclepunch() {
		does('iciclepunch', ['foe frz'], 10);
		near(ratio(use(me([], { ability: 'Iron Fist' }), 'iciclepunch', target()), hit('iciclepunch')), 1.2, 'a punch');
	},
	icykiss() { numbers('icykiss', 'Ice', 'Physical', 60, 95, 25); oneOf('icykiss', ['foe frz', 'foe def-1'], 10); },
	latentpower() { numbers('latentpower', 'Psychic', 'Special', 130, 100, 10); does('latentpower', ['foe evasion+2']); },
	lifedrain() {
		const b = battle(me(['lifedrain']), target());
		b.me.sethp(50);
		turn(b);
		near(b.me.hp - 50, total(b.dealt) / 2, 'half of it back');
		b.foe.sethp(5);
		b.me.sethp(50);
		turn(b);
		is([b.foe.hp, b.me.hp], [1, 52], 'one HP is left, and what was taken is what counts');
		turn(b);
		is([b.foe.hp, b.me.hp], [1, 52], 'and stays');
	},
	machbolt() { plain('machbolt'); first('machbolt'); },
	magmaring() { traps('magmaring'); neverMisses('magmaring'); first('magmaring', false); },
	magnetforce() { oneOf('magnetforce', ['foe atk-1', 'foe spa-1'], 30); },
	magnumpunch() {
		numbers('magnumpunch', 'Fighting', 'Special', 95, 100, 15);
		oneOf('magnumpunch', ['foe flinch', 'foe def-1'], 10);
		near(ratio(use(me([], { ability: 'Iron Fist' }), 'magnumpunch', target()), hit('magnumpunch')), 1.2, 'a punch');
	},
	megashock() { does('megashock', ['foe def-2'], 30); },
	metalblast() { numbers('metalblast', 'Steel', 'Physical', 120, 80, 10); plain('metalblast'); },
	metalpincer() { twice('metalpincer', 3); plain('metalpincer'); },
	novainferno() { does('novainferno', ['me def-1', 'me spd-1', 'me spe-1']); },
	paleobreath() { does('paleobreath', ['me spa+1'], 50); },
	poisonleaf() { does('poisonleaf', ['foe psn'], 10); },
	possess() { does('possess', ['foe confusion'], 30); },
	psyburn() { does('psyburn', ['me spd+1'], 30); },
	psychopunch() { does('psychopunch', ['foe confusion'], 10); },
	psygatling() {
		does('psygatling', ['me brn'], 30);
		const b = battle(mon('Astignite', '', ['psygatling']), target(), { lucky: true });
		ok(turn(b).includes('|-damage|p2a') && !b.me.status, 'a Fire type does not mind');
		is(use(me([]), 'psygatling', target(['splash'], { ability: 'Bulletproof' })).damage, 0, 'a bullet');
	},
	ragingflame() { does('ragingflame', ['me confusion'], 10); },
	raid() {
		plain('raid');
		for (const [weather, what] of [['sunnyday', 'foe brn'], ['raindance', 'foe par'], ['hail', 'foe frz'], ['snowscape', 'foe frz'], ['sandstorm', 'foe flinch']]) {
			is(marks(hit('raid', { lucky: true, weather })), [what], weather);
			is(marks(hit('raid', { weather })), [], `${weather}, not always`);
		}
		is(marks(hit('raid', { lucky: true, weather: 'raindance' }, mon('Slowbro', 'Utility Umbrella', ['splash'], PLAIN))), [], 'not under an umbrella');
	},
	rapidgrowth() { does('rapidgrowth', ['me spa+1'], 20); },
	razeearth() { const out = hit('razeearth'); near(out.b.me.maxhp - out.b.me.hp, out.damage / 4, 'a quarter back'); },
	rocktumble() {
		const start = (moves, before) => { const b = battle(me(moves), mon('Registeel', '', ['recover'], { ...PLAIN, evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 } })); if (before) before(b); return b; };
		const b = start(['rocktumble', 'splash']);
		const dealt = [];
		for (let i = 0; i < 5; i++) {
			turn(b);
			dealt.push(total(b.dealt));
			is(b.me.getMoveRequestData().moves.length, i < 4 ? 1 : 2, `turn ${i + 1}: ${i < 4 ? 'it goes on' : 'over'}`);
			b.foe.sethp(b.foe.maxhp);
		}
		[2, 4, 8, 16].forEach((times, i) => near(dealt[i + 1] / dealt[0], times, `hit ${i + 2}`, 0.12));
		turn(b);
		near(total(b.dealt) / dealt[0], 1, 'and from the start again');
		const miss = start(['rocktumble', 'splash']);
		turn(miss);
		miss.randomChance = () => false;
		turn(miss);
		is(miss.me.getMoveRequestData().moves.length, 2, 'a miss ends it');
		const curled = start(['defensecurl', 'rocktumble']);
		turn(curled);
		turn(curled, 'move 2');
		near(total(curled.dealt) / dealt[0], 2, 'Defense Curl', 0.12);
	},
	sandblastvega() { does('sandblastvega', ['foe accuracy-1'], 30); },
	shadowclamp() { oneOf('shadowclamp', ['foe confusion', 'foe slp'], 30); ok(contact('shadowclamp'), 'contact'); },
	sharpshoot() {
		numbers('sharpshoot', 'Dark', 'Physical', 40, 100, 20);
		plain('sharpshoot');
		const crit = move => use(me([]), move, target(), { before: b => { b.randomChance = () => true; } });
		is([crit('sharpshoot').hits[0].crit, crit('scratch').hits[0].crit], [true, true], 'critical hits');
		near(ratio(crit('sharpshoot'), hit('sharpshoot')), 2.25, 'its own', 0.05);
		near(ratio(crit('scratch'), hit('scratch')), 1.5, "another's", 0.05);
	},
	shinebomb() { does('shinebomb', ['foe accuracy-1'], 10); is(use(me([]), 'shinebomb', target(['splash'], { ability: 'Bulletproof' })).damage, 0, 'a bomb'); },
	smogscreen() { numbers('smogscreen', 'Poison', 'Special', 55, 95, 25); oneOf('smogscreen', ['foe psn', 'foe accuracy-1'], 30); },
	sonicsand() { does('sonicsand', ['foe spd-2'], 10); },
	soulbreak() { does('soulbreak', ['foe confusion'], 50); },
	spintail() { does('spintail', ['me spe+1'], 10); },
	stardust() { plain('stardust'); spread('stardust'); },
	starfreeze() { does('starfreeze', ['foe par'], 30); },
	tonedeaf() {
		is(marks(hit('tonedeaf', { lucky: true })), ['foe confusion', 'foe spd-1'], 'both');
		is([chance('tonedeaf', ['foe confusion']), chance('tonedeaf', ['foe spd-1'])], [10, 10], 'each by its own chance');
		is(use(me([]), 'tonedeaf', target(['splash'], { ability: 'Soundproof' })).damage, 0, 'a sound');
		const seen = new Set();
		for (let i = 1; i < 20; i++) {
			const b = battle([me(['tonedeaf']), me(['splash'])], [target(), target()], { doubles: true, seed: [i, 2, 3, 4] });
			turn(b, 'move 1, move 1', 'move 1, move 1');
			is(b.dealt.length, 1, 'one of them');
			seen.add(b.dealt[0].to.getSlot());
		}
		is([...seen].sort(), ['p2a', 'p2b'], 'either foe, never the ally');
	},
	toxinspray() { does('toxinspray', ['foe psn'], 30); },
	vengeance() {
		const against = move => { const b = battle(me(['vengeance']), target([move])); turn(b); return total(b.dealt.filter(h => h.by === 'p1')); };
		near(against('tackle') / against('splash'), 2, 'twice for a hit');
		near(against('growl') / against('splash'), 2 / 3, 'nothing for a Growl', 0.05);
		first('vengeance', false);
	},
	wavesplash() { does('wavesplash', ['me evasion+1'], 10); },
	wildgrowth() { does('wildgrowth', ['me spe-1'], 30); },
};
kit.run(TESTS, Object.keys(MOVES), 'the moves');

// ---- Forecast.
kit.now = 'Terubim';
{
	const b = battle([mon('Terubim', '', ['raindance', 'sunnyday', 'snowscape', 'sandstorm', 'splash']), me(['splash'])], target());
	const now = () => [b.me.species.name, b.me.getTypes().join()];
	is(now(), ['Terubim', 'Normal'], 'before');
	const log = turn(b, 'move 1');
	is(now(), ['Terubim-Rainy', 'Water'], 'rain');
	ok(log.includes('|-formechange|p1a: Terubim|Terubim-Rainy|'), 'and the battle says so');
	turn(b, 'move 2');
	is(now(), ['Terubim-Sunny', 'Fire'], 'sun');
	turn(b, 'move 3');
	is(now(), ['Terubim-Snowy', 'Ice'], 'snow');
	turn(b, 'move 4');
	is(now(), ['Terubim', 'Normal'], 'sand is nothing');
	turn(b, 'move 1');
	turn(b, 'switch 2');
	is(b.p1.pokemon.find(p => p.baseSpecies.name === 'Terubim').species.name, 'Terubim', 'itself on the bench');
	turn(b, 'switch 2');
	is(b.p1.active[0].species.name, 'Terubim-Rainy', 'and rainy again when it comes back');
	b.field.clearWeather();
	is(b.p1.active[0].species.name, 'Terubim', 'and when it stops');
	const c = battle(mon('Castform', '', ['raindance'], { ability: 'Forecast' }), target());
	turn(c);
	is(c.me.species.name, 'Castform-Rainy', 'Castform as ever');
	const plainOne = battle(mon('Terubim', '', ['raindance'], PLAIN), target());
	turn(plainOne);
	is(plainOne.me.species.name, 'Terubim', 'not without Forecast');
	is([Dex, Dex.mod('gen9rp')].map(d => d.data.Abilities.forecast.onWeatherChange === dex.data.Abilities.forecast.onWeatherChange), [false, false], "Forecast elsewhere is Showdown's own");
}

// ---- Who they are.
kit.now = 'the Pokemon';
const theirs = partner.speciesOf('vega');
const validateSet = (set, format) => TeamValidator.get(format).validateSet({ ...set, evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }, {});
{
	is(theirs.length, 114, '114 of them');
	is(partner.FORMES.filter(id => dex.species.get(id).game === 'vega').sort(), ['terubimrainy', 'terubimsnowy', 'terubimsunny'], 'and three to turn into');
	const all = theirs.map(id => dex.species.get(id));
	is(new Set(all.map(s => s.num)).size, 114, 'a number each');
	for (const s of all) for (const a of Object.values(s.abilities)) ok(Dex.abilities.get(a).exists, `${s.name}: ${a} is an official ability`);
	is([dex.species.get('Kinegasus').num, dex.species.get('Yunesis').num], [-7005, -7195], 'the two that shared one');
	is([dex.species.get('Planite').prevo, dex.species.get('Lunatone').evos], ['Lunatone', ['Planite']], 'Planite from Lunatone');
	is([dex.species.get('Adnokana').prevo, dex.species.get('Arbok').evos, Dex.species.get('Arbok').evos], ['Arbok', ['Adnokana'], []], 'the official ones evolve on, here only');
	ok(dex.species.get('Lukewran').nfe && dex.species.get('Almaria').prevo === 'Aldina', 'and theirs');
	is(['Rduckulus', 'R’duckulus'].map(name => dex.species.get(name).name), ['R’duckulus', 'R’duckulus'], 'the apostrophe');
	is(dex.species.get('Tanuking').abilities[0], 'Pickup', 'spelled right');
	for (const [id, move] of [['rduckulus', 'poisonleaf'], ['rduckulus', 'sharpshoot'], ['carnivice', 'metalpincer'], ['pinchor', 'visegrip'], ['aurostice', 'frostbite']]) {
		is(dex.species.getMovePool(id, true).has(move), move !== 'frostbite', `${id}: ${move}`);
	}
	ok(dex.species.getMovePool('aurostice', true).has('frostbitevega') && dex.species.getMovePool('mingola', true).has('glidevega') && dex.species.getMovePool('syleafid', true).has('typhoon'), 'and those under another name');
	for (const s of all) {
		const own = Object.keys(dex.species.getLearnsetData(s.id).learnset);
		const moves = own.filter(m => MOVES[m]).slice(0, 4);
		const set = mon(s.name, '', moves.length ? moves : own.slice(0, 1), { gender: s.gender, ability: Object.values(s.abilities).find(a => a !== 'Sand Veil') });
		for (const format of [GAME, kit.FORMAT]) is(validateSet(set, format), null, `${s.name} with ${set.moves}`);
		for (const format of ['gen9nationaldex', 'gen9rpou', 'gen9partnerinfinity']) ok(validateSet(set, format), `${s.name} is not for ${format}`);
	}
	is(validateSet(mon('Doodloo', '', ['spore', 'shiftgear', 'psygatling', 'novainferno']), GAME), null, 'Doodloo sketches anything');
	ok(validateSet(mon('Arbok', '', ['gunkshot']), GAME), 'nor are the official ones for it');
	for (const id of Object.keys(MOVES)) for (const d of [Dex, Dex.mod('gen9rp')]) ok(!d.data.Moves[id], `${id} is not in ${d.currentMod}`);
	// An alias wins over a name: none of theirs is one.
	for (const id of [...Object.keys(MOVES), ...theirs]) ok(!Dex.getAlias(id), `${id} is not short for something else`);
}

kit.now = 'pictures';
for (const id of [...theirs, 'terubimsunny', 'terubimrainy', 'terubimsnowy']) for (const end of ['.png', '-back.png', '-icon.png']) ok(fs.existsSync(path.join(__dirname, '..', 'client', 'sprites', 'partner', id + end)), `${id + end} is there`);

// ---- The server's player: legal teams, and it reckons with their moves (src/ai.js).
kit.now = 'the AI';
{
	const { Teams } = require('pokemon-showdown');
	const { TeamBuilder } = require('../src/teambuilder');
	const builder = new TeamBuilder();
	const seen = new Set();
	for (let i = 0; i < 20; i++) {
		const team = Teams.unpack(builder.build(GAME, (i + 1) * 2654435761 >>> 0));
		is([team.length, TeamValidator.get(GAME).validateTeam(team)], [6, null], `team ${i + 1}`);
		for (const set of team) { ok(theirs.includes(dex.toID(set.species)), `${set.species} is one of them`); seen.add(set.species); }
	}
	ok(seen.size >= 30, `not the same ones every time (${seen.size})`);
	const { BattleAI } = require('../src/ai');
	const ai = new BattleAI({ difficulty: 'champion' });
	ai.setFormat('[Gen 9] Partner: Vega');
	const calc = require('@smogon/calc');
	const gen = new (require('@pkmn/data').Generations)(require('@pkmn/dex').Dex).get(9);
	const one = (name, extra = {}) => new calc.Pokemon(gen, name, { level: 100, nature: 'Serious', ability: 'No Ability', evs: {}, ...extra });
	const thinks = (from, move, to, extra) => ai.damagePct(gen, one(from, extra), one(to), move, new calc.Field()) * one(to).maxHP() / 100;
	const rolled = (from, move, to, options) => use(mon(from, '', [move], PLAIN), move, mon(to, '', ['splash'], PLAIN), options).damage * 0.925;
	for (const [from, move, to] of [['Machu', 'Giga Spark', 'Correncid'], ['Strawna', 'Rapid Growth', 'Coraga'], ['Jawile', 'Metal Blast', 'Aurostice'], ['Folifarig', 'Gravity Wave', 'Correncid'], ['Folifarig', 'Gravity Wave', 'Komoragon']]) {
		near(thinks(from, move, to), rolled(from, dex.toID(move), to), `${from}'s ${move} on ${to}`, 0.05);
	}
	const hp = one('Ranconette').maxHP();
	near(thinks('Ranconette', 'Cursed Wrath', 'Aurostice', { curHP: Math.ceil(hp * 0.15) }), rolled('Ranconette', 'cursedwrath', 'Aurostice', { before: b => b.me.sethp(Math.ceil(hp * 0.15)) }), 'Cursed Wrath at 15%', 0.05);
	is(thinks('Machu', 'Giga Spark', 'Coraga'), 0, 'no Electric on a Ground type');
	console.log(`  the server's player: 20 legal teams, ${seen.size} different Pokemon`);
}
kit.done('partner-vega');
process.exit();
