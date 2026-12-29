'use strict';
/**
 * GPT (data/velvet/ruleset-gpt.js): every ability, move and item of its own in a battle; its numbers, tiers and
 * bans; and that no other format has any of it. What all rulesets have in common is in
 * test/partner-rulesets.test.js.
 *
 *   npm run setup && node test/partner-gpt.test.js
 */

const kit = require('./partner-kit');
const { Dex, TeamValidator, ok, is, near, battle, turn } = kit;
const rules = require('pokemon-showdown/dist/data/velvet/ruleset.js');
const { ABILITIES, MOVES, ITEMS, UNKNOWN } = require('pokemon-showdown/dist/data/velvet/ruleset-gpt.js');

const format = 'gen9gptubershecticedition';
const dex = Dex.mod('gen9gpt');
const plain = Dex.mod('gen9');

const mon = (species, ability, item, moves, extra) => kit.mon(species, item || '', moves || ['splash'], { ability: ability || 'No Ability', ...extra });
const FAT = { evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 252, spe: 0 } };
const wall = (moves, extra) => mon('Blissey', '', '', moves, { ...FAT, ...extra });
/** Takes any one hit, and no type has it immune. */
const rock = (moves, ability, item) => mon('Regirock', ability, item, moves, FAT);
const use = (me, move, foe = wall(), options = {}) => kit.use(me, move, foe, { format, ...options });
const damage = (...args) => use(...args).damage;
/** An ability that makes a move stronger by this. */
const times = (ability, move, by, foe, options) => {
	near(damage(mon('Mew', ability), move, foe || rock(), options), damage(mon('Mew'), move, foe || rock(), options) * by, `${move} ${by}x`);
};
const surge = (ability, terrain, move) => {
	const b = battle(mon('Mew', ability, '', [move]), rock(), { format });
	is([b.field.terrain, b.field.terrainState.duration], [terrain, 5], 'its terrain, for five turns');
	near(damage(mon('Mew', ability), move, rock()), damage(mon('Mew'), move, rock()) * 1.3, 'and that makes the type stronger');
	is(damage(mon('Mew', ability, 'Air Balloon'), move, rock()), damage(mon('Mew'), move, rock()), 'not for one in the air');
};
const NIGHT = { weather: 'newmoon' };

const ABILITY_TESTS = {
	hurricanezone() { times('Hurricane Zone', 'airslash', 1); },
	hurricanezone2() {
		const { b } = use(mon('Tornadus-Therian', 'Hurricane Zone 2'), 'airslash');
		is([b.me.boosts.spa, b.me.boosts.spe], [1, 1], 'after a Flying move');
		is(use(mon('Tornadus-Therian', 'Hurricane Zone 2'), 'psychic').b.me.boosts.spa, 0, 'after no other');
		is(use(mon('Tornadus-Therian', 'Hurricane Zone 2'), 'airslash', wall(['protect'])).b.me.boosts.spa, 0, 'nor after one that failed');
	},
	zenaura() { times('Zen Aura', 'psychic', 1.5); times('Zen Aura', 'zenheadbutt', 1.5); times('Zen Aura', 'surf', 1); },
	windsfury() { times('Wind\'s Fury', 'airslash', 1.5); times('Wind\'s Fury', 'drillpeck', 1.5); },
	pixiepower() { times('Pixie Power', 'moonblast', 1.5); times('Pixie Power', 'playrough', 1.5); },
	zenithblade() { times('Zenith Blade', 'psychocut', 1.3); times('Zenith Blade', 'aurasphere', 1.3); times('Zenith Blade', 'leafblade', 1); },
	shadowembrace() { times('Shadow Embrace', 'shadowball', 1.3); },
	nightmarefuel() { times('Nightmare Fuel', 'darkpulse', 1.5); },
	toxicdrive() { times('Toxic Drive', 'poisonjab', 1.5); },
	elderwrath() { times('Elder Wrath', 'dragonpulse', 1.5); },
	technicianplus() { times('Technician Plus', 'bulletpunch', 2); times('Technician Plus', 'ironhead', 1); },
	magneticarmor() {
		near(damage(mon('Mew'), 'surf', rock(['splash'], 'Magnetic Armor')), damage(mon('Mew'), 'surf', rock()), 'nothing against special ones');
		near(damage(mon('Mew'), 'waterfall', rock(['splash'], 'Magnetic Armor')), damage(mon('Mew'), 'waterfall', rock()) / 2, 'half of physical ones');
	},
	dracoshield() {
		near(damage(mon('Mew'), 'dragonpulse', rock(['splash'], 'Dracoshield')), damage(mon('Mew'), 'dragonpulse', rock()) / 2, 'half of Dragon', 0.06);
		is(damage(mon('Mew'), 'surf', rock(['splash'], 'Dracoshield')), damage(mon('Mew'), 'surf', rock()), 'all of the rest');
	},
	grimreaperscloak() {
		const b = battle(mon('Dusknoir', 'Grim Reaper\'s Cloak'), rock(), { format });
		is([b.foe.boosts.atk, b.foe.boosts.spa], [-1, -1], 'both, as it comes in');
	},
	regalforce() {
		times('Regal Force', 'bodyslam', 1.5);
		const b = battle(mon('Slaking', 'Regal Force', '', ['bodyslam']), rock(), { format });
		is(b.runEvent('ModifyAccuracy', b.foe, b.me, dex.moves.get('focusblast'), 70), 105, 'accuracy too');
		b.me.sethp(b.me.maxhp - 1);
		is(b.runEvent('ModifyAccuracy', b.foe, b.me, dex.moves.get('focusblast'), 70), 70, 'at full HP only');
		is(b.runEvent('ModifyAtk', b.me, b.foe, dex.moves.get('bodyslam'), 200), 200, 'both of them');
	},
	reflectivebody() {
		const { b } = use(mon('Mew'), 'surf', rock(['splash'], 'Reflective Body'));
		is([b.foe.hp === b.foe.maxhp, b.me.hp < b.me.maxhp], [true, true], 'an attack without contact comes back');
		ok(damage(mon('Mew'), 'waterfall', rock(['splash'], 'Reflective Body')) > 0, 'one with contact hits');
		is(use(mon('Mew'), 'thunderwave', rock(['splash'], 'Reflective Body')).b.foe.status, 'par', 'a status move does as well');
		const both = use(mon('Bronzong', 'Reflective Body'), 'surf', rock(['splash'], 'Reflective Body'));
		ok(both.b.me.hp < both.b.me.maxhp, 'between two of them it stops with the first');
	},
	shadowveil() { times('Shadow Veil', 'shadowball', 1.5, rock(), { weather: 'sandstorm' }); times('Shadow Veil', 'shadowball', 1); },
	fierysurge() { surge('Fiery Surge', 'fieryterrain', 'flamethrower'); },
	roughsurge() { surge('Rough Surge', 'roughterrain', 'earthpower'); },
	rockysurge() { surge('Rocky Surge', 'rockyterrain', 'powergem'); },
	aquaticsurge() { surge('Aquatic Surge', 'aquaticterrain', 'surf'); },
	rapidvoltage() {
		const b = battle(mon('Regieleki', 'Rapid Voltage', '', ['thunderbolt']), [mon('Gyarados'), mon('Mew')], { format });
		turn(b);
		is([b.foe.fainted, b.me.boosts.spe], [true, 1], 'Speed for a knockout');
	},
	berserkdragon() {
		const b = battle(mon('Regidrago', 'Berserk Dragon', '', ['dracometeor']), [mon('Dragonite'), mon('Mew')], { format });
		turn(b);
		is([b.foe.fainted, b.me.boosts.spa], [true, -1], 'Special Attack for a knockout (after Draco Meteor\'s two down)');
	},
	quickblade() {
		const b = battle(mon('Samurott-Hisui', 'Quick Blade', '', ['razorshell', 'liquidation']), mon('Regieleki', '', '', ['splash'], FAT), { format });
		const first = log => log.indexOf('|move|p1a') < log.indexOf('|move|p2a');
		is([first(turn(b)), first(turn(b, 'move 2'))], [true, false], 'a slicing move first, another not');
	},
	infernoshield() { is(use(mon('Mew'), 'waterfall', rock(['splash'], 'Inferno Shield'), { lucky: true }).b.me.status, 'brn', 'a burn for contact'); },
	flameboost() { is(use(mon('Mew'), 'flamethrower', rock(['splash'], 'Flame Boost')).b.foe.boosts.spa, 1, 'Special Attack for a Fire move'); },
	lunarpower() {
		times('Lunar Power', 'moonblast', 1.5, rock(), NIGHT);
		near(damage(mon('Mew'), 'surf', rock(['splash'], 'Lunar Power'), NIGHT), damage(mon('Mew'), 'surf', rock(), NIGHT) / 1.5, 'its Special Defense');
		times('Lunar Power', 'moonblast', 1);
	},
	dracorevive() {
		const b = battle(mon('Mew', '', '', ['icebeam']), mon('Tatsugiri', 'Dracorevive'), { format });
		b.foe.sethp(5);
		turn(b);
		is([b.foe.fainted, b.foe.hp], [false, Math.floor(b.foe.maxhp / 2)], 'back at half its HP');
		b.foe.sethp(5);
		turn(b);
		ok(b.foe.fainted, 'once');
		const many = battle(mon('Mew', '', '', ['doublekick']), mon('Tatsugiri', 'Dracorevive'), { format });
		many.foe.sethp(1);
		turn(many);
		ok(!many.foe.fainted && many.foe.hp > 1, 'with 1 HP left and several hits too');
	},
	unseenfistplus() {
		ok(damage(mon('Golurk', 'Unseen Fist Plus'), 'shadowpunch', mon('Mew', '', '', ['protect'])) > 0, 'through Protect');
		is(damage(mon('Golurk', 'Unseen Fist Plus'), 'earthquake', mon('Mew', '', '', ['protect'])), 0, 'with contact only');
	},
	noctem() { is(battle(mon('Yveltal', 'Noctem'), rock(), { format }).field.weather, 'newmoon', 'New Moon'); },
	shadowdance() {
		const b = battle(mon('Cursola', 'Shadow Dance'), rock(), { format, ...NIGHT });
		is(b.me.getStat('spe'), b.me.storedStats.spe * 2, 'twice the Speed');
	},
	absolution() { times('Absolution', 'psychic', 1.5, rock(), NIGHT); },
};

/** Status, boosts or a volatile that a move gives when its chance comes. */
const gives = (move, what, foe = rock()) => {
	const { b, damage: done } = use(mon('Mew'), move, foe, { lucky: true });
	ok(done > 0, 'it hits');
	for (const key in what) is(key === 'status' ? b.foe.status : key in b.foe.boosts ? b.foe.boosts[key] : !!b.foe.volatiles[key], what[key], `${move}: ${key}`);
};
const numbers = move => { ok(damage(mon('Mew'), move, wall(['splash'], {})) + damage(mon('Mew'), move, rock()) > 0, 'it hits'); };
const terrain = (move, attack) => {
	const b = battle(mon('Mew', '', 'Terrain Extender', [move, attack]), rock(), { format });
	turn(b);
	is([b.field.terrain, b.field.terrainState.duration], [move, 7], 'eight turns with a Terrain Extender');
	turn(b, 'move 2');
	near(b.dealt[0].damage, damage(mon('Mew'), attack, rock()) * 1.3, 'and its type stronger');
};
const lowers = (move, stats) => {
	const { b } = use(mon('Mew'), move, rock());
	is(Object.fromEntries(Object.keys(stats).map(stat => [stat, b.me.boosts[stat]])), stats, 'the user pays for it');
};

const MOVE_TESTS = {
	aquaticterrain() { terrain('aquaticterrain', 'surf'); },
	fieryterrain() { terrain('fieryterrain', 'flamethrower'); },
	roughterrain() { terrain('roughterrain', 'earthpower'); },
	rockyterrain() { terrain('rockyterrain', 'powergem'); },
	zephyrstrike() {
		const evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
		ok(damage(mon('Mew', '', '', [], { evs: { ...evs, spe: 252 } }), 'zephyrstrike', rock()) > damage(mon('Mew', '', '', [], { evs: { ...evs, atk: 252 } }), 'zephyrstrike', rock()), 'Speed is what it hits with');
	},
	necroticgrasp() { gives('necroticgrasp', { status: 'psn', curse: true }); },
	aquabarrage() { is(use(mon('Mew'), 'aquabarrage', wall(), { lucky: true }).hits.length >= 2, true, 'several hits'); },
	astralnexus() { is(dex.moves.get('astralnexus').accuracy, true, 'it does not miss'); numbers('astralnexus'); },
	aurorablast() { gives('aurorablast', { spe: -1 }); },
	quakeslam() {
		const b = battle(mon('Mew', '', '', ['splash', 'quakeslam']), rock(['substitute', 'splash']), { format });
		turn(b);
		const { hp } = b.foe;
		turn(b, 'move 2', 'move 2');
		ok(b.foe.hp < hp && b.foe.volatiles.substitute, 'past a substitute');
	},
	rootbind() { gives('rootbind', { partiallytrapped: true }); },
	sandstep() {
		const b = battle([mon('Garchomp', '', '', ['sandstep']), mon('Mew')], rock(), { format });
		turn(b);
		is([b.field.weather, b.p1.requestState], ['sandstorm', 'switch'], 'sand, and out');
	},
	spacialcataclysm() { gives('spacialcataclysm', { def: -1, spd: -1 }); },
	temporalannihilation() { ok(/cant\|p2a: Regirock\|flinch/.test(use(mon('Mew', '', 'Quick Claw', [], { evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 252 } }), 'temporalannihilation', rock(), { lucky: true }).log), 'a flinch'); },
	venomrush() { numbers('venomrush'); },
	invertedforce() { lowers('invertedforce', { atk: -1, def: -1 }); },
	voltfang() { gives('voltfang', { status: 'par' }); times('Strong Jaw', 'voltfang', 1.5); },
	zekromkick() { gives('zekromkick', { status: 'par' }); },
	corrosiveburst() { numbers('corrosiveburst'); },
	corruptionwave() { gives('corruptionwave', { status: 'psn' }); },
	enchantedembrace() {
		const b = battle(mon('Gardevoir', '', '', ['enchantedembrace'], { gender: 'F' }), mon('Garchomp', '', '', ['splash'], { gender: 'M', ...FAT, level: 100 }), { format, lucky: true });
		b.foe.sethp(b.foe.maxhp);
		b.foe.hp = b.foe.maxhp = 999;
		turn(b);
		ok(b.foe.volatiles.attract, 'infatuated');
	},
	etherealobliteration() { ok(damage(mon('Giratina'), 'etherealobliteration', rock(['protect'])) > 0, 'through Protect'); },
	harmonybeam() { numbers('harmonybeam'); },
	ironblade() { is(dex.moves.get('ironblade').critRatio, 2, 'more critical hits'); times('Sharpness', 'ironblade', 1.5); },
	masteredclosecombat() { lowers('masteredclosecombat', { def: -1, spd: -1 }); },
	masteredcrosspoison() { gives('masteredcrosspoison', { status: 'psn' }); is(dex.moves.get('masteredcrosspoison').critRatio, 2, 'more critical hits'); },
	masteredeggbomb() { gives('masteredeggbomb', { spe: -1 }); },
	masteredicehammer() { lowers('masteredicehammer', { spe: -1 }); },
	masteredoctazooka() { gives('masteredoctazooka', { accuracy: -1 }); },
	masteredpoisonjab() { gives('masteredpoisonjab', { status: 'tox' }); },
	masteredtriplekick() {
		const { hits } = use(mon('Hitmontop'), 'masteredtriplekick', rock());
		is(hits.length, 3, 'three kicks');
		near(hits[2].damage, hits[0].damage * 3, 'each stronger', 0.2);
	},
	masteredtwineedle() { gives('masteredtwineedle', { status: 'psn' }); is(use(mon('Beedrill'), 'masteredtwineedle').hits.length, 2, 'two hits'); },
	masteredwaterpulse() { gives('masteredwaterpulse', { confusion: true }); },
	masteredzapcannon() { gives('masteredzapcannon', { status: 'par' }); },
	gearforce() { is(use(mon('Klinklang'), 'gearforce').hits.length, 2, 'two hits'); },
	forcefulhurricane() {
		gives('forcefulhurricane', { confusion: true });
		const at = weather => {
			const b = battle(mon('Mew'), rock(), { format, weather });
			const move = b.dex.getActiveMove('forcefulhurricane');
			move.onModifyMove.call(b, move, b.me, b.foe);
			return move.accuracy;
		};
		is([at(), at('raindance'), at('sunnyday')], [100, true, 50], 'its accuracy goes by the weather');
	},
	thunderstorm() { is(use(mon('Zapdos'), 'thunderstorm', rock()).b.field.weather, '', 'an attack, and no weather'); numbers('thunderstorm'); },
	geodeburst() { numbers('geodeburst'); },
	newmoon() {
		const b = battle(mon('Lunala', '', 'Dark Rock', ['newmoon', 'darkpulse']), rock(), { format });
		turn(b);
		is([b.field.weather, b.field.weatherState.duration], ['newmoon', 7], 'eight turns with a Dark Rock');
		turn(b, 'move 2');
		near(b.dealt[0].damage, damage(mon('Lunala'), 'darkpulse', rock()) * 1.35, 'Dark is stronger in it');
	},
};

const inTerrain = (item, ability, stat) => is(battle(mon('Mew', ability), rock(['splash'], '', item), { format }).foe.boosts[stat], 1, `${item}: ${stat}`);
const ITEM_TESTS = {
	aquaticseed() { inTerrain('Aquatic Seed', 'Aquatic Surge', 'spd'); },
	fieryseed() { inTerrain('Fiery Seed', 'Fiery Surge', 'spd'); },
	rockyseed() { inTerrain('Rocky Seed', 'Rocky Surge', 'def'); },
	roughseed() { inTerrain('Rough Seed', 'Rough Surge', 'def'); },
	darkrock() { MOVE_TESTS.newmoon(); },
};

kit.run(ABILITY_TESTS, Object.keys(ABILITIES), 'abilities');
kit.run(MOVE_TESTS, Object.keys(MOVES), 'moves');
kit.run(ITEM_TESTS, Object.keys(ITEMS(plain.data.Items)), 'items');

kit.now = 'changed official moves';
{
	near(damage(mon('Houndstone'), 'lastrespects', rock()), damage(mon('Houndstone'), 'shadowclaw', rock()), 'Last Respects has 70 power');
	is(dex.moves.get('lastrespects').basePowerCallback({ side: { totalFainted: 2 } }), 170, '70, and 50 for each fainted');
	is(use(mon('Terapagos'), 'terastarstorm', mon('Gengar')).hits[0].type, 'Stellar', 'Tera Starstorm is Stellar');
}

kit.now = 'numbers';
{
	const it = rules.data('gpt');
	for (const [id, row] of Object.entries(it.species)) {
		const s = dex.species.get(id);
		is(s.id, id, `${id} is itself`);
		for (const key in row) is({ ...s[key] }, { ...row[key] }, `${id}: ${key}`);
	}
	const text = JSON.stringify(it);
	for (const id of UNKNOWN.moves) ok(!new RegExp(`[" ]${id}[" ]`).test(text) && !(dex.moves.get(id).exists && dex.moves.get(id).id === id), `${id} is in no movepool`);
	for (const s of dex.species.all()) if (s.tier !== 'Illegal') for (const ability of Object.values(s.abilities)) ok(dex.abilities.get(ability).exists && !UNKNOWN.abilities.includes(dex.abilities.get(ability).id), `${s.name}: ${ability}`);
	is([dex.species.get('scizormega').tier, dex.species.get('calyrexsnail').tier, dex.species.get('magikarpprimordial').exists], ['AG', 'Uber', false], 'tiers');
}

kit.now = 'legality';
{
	const problems = (id, species, ability, item, moves, extra) => (TeamValidator.get(id).validateSet(mon(species, ability, item, moves, { evs: { hp: 1, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, ...extra }), {}) || []).join(' ');
	const failed = [];
	const check = (fine, id, set, found) => (fine ? kit.n++ : failed.push(`${set[0]} (${set[3]}) in ${id}: ${found || 'legal'}`));
	const legal = (id, ...set) => { const found = problems(id, ...set); check(!found, id, set, found); };
	const not = (why, id, ...set) => { const found = problems(id, ...set); check(why.test(found), id, set, found); };
	const stay = ['protect'];
	const own = species => dex.species.get(species).abilities[0];
	const { tiers } = rules.data('gpt');
	const members = tier => tiers[tier].split(' ').map(id => dex.species.get(id)).filter(s => !s.battleOnly && !s.requiredItem && !s.requiredItems);
	for (const [name, tier, above] of [['ou', 'OU', 'OUBL'], ['ubers', 'Uber', ''], ['oubl', 'OUBL', 'Uber'], ['uu', 'UU', 'UUBL'], ['ru', 'RU', 'RUBL']]) {
		const id = `gen9gpt${name}`;
		for (const s of members(tier)) ok(!/which is above/.test(problems(id, s.name, s.abilities[0], '', stay)), `${s.name} plays in ${id}`);
		if (above) for (const s of members(above)) not(/which is above/, id, s.name, s.abilities[0], '', stay);
	}
	const scizor = ['Scizor', own('Scizor'), 'Scizorite', ['bulletpunch']];
	not(/Scizor-Mega is AG in GPT/, 'gen9gptou', ...scizor);
	legal('gen9gptouhecticedition', ...scizor);
	not(/Latios-Mega is AG/, 'gen9gptouhecticedition', 'Latios', own('Latios'), 'Latiosite', stay);
	legal('gen9gptubershecticedition', 'Kangaskhan', own('Kangaskhan'), 'Kangaskhanite', stay);
	legal('gen9gptubershecticedition', 'Groudon', own('Groudon'), 'Red Orb', stay);
	not(/Groudon-Primal is AG/, 'gen9gptubers', 'Groudon', own('Groudon'), 'Red Orb', stay);
	not(/Greninjite does not exist/, 'gen9gptubershecticedition', 'Greninja', own('Greninja'), 'Greninjite', stay);
	legal('gen9gptouhecticedition', 'Haxorus', own('Haxorus'), '', stay);
	not(/Haxorus is OUBL/, 'gen9gptou', 'Haxorus', own('Haxorus'), '', stay);
	not(/Z-Move Clause/, 'gen9gptou', 'Garchomp', own('Garchomp'), 'Dragonium Z', ['outrage']);
	legal('gen9gptouhecticedition', 'Torterra', own('Torterra'), 'Groundium Z', ['earthquake', 'roughterrain']);
	legal('gen9gptou', 'Golem', 'Magnetic Armor', 'Leftovers', ['stealthrock', 'earthquake']);
	not(/Arceus is banned/, 'gen9gptmonotype', 'Arceus', own('Arceus'), '', stay);
	legal('gen9gptmonotype', 'Deoxys-Speed', own('Deoxys-Speed'), '', stay);
	not(/invalid ability/, 'gen9gptou', 'Serperior', 'Regal Presence', '', stay);
	not(/can't learn/, 'gen9gptou', 'Golem', 'Magnetic Armor', '', ['surf']);
	is(failed, [], 'who may play where');

	kit.now = 'nowhere else';
	for (const id of ['gen9ou', 'gen9rpou', 'gen9partnereverything', 'gen9nationaldex', 'gen9rebalancedou']) {
		const other = Dex.forFormat(id);
		is([other.abilities.get('zenaura').exists, other.moves.get('zephyrstrike').exists, other.items.get('roughseed').exists, other.species.get('golem').abilities[0] === 'Magnetic Armor'], [false, false, false, false], `${id} has none of it`);
	}
	is([plain.moves.get('surf').onBasePower, plain.moves.get('lastrespects').basePower], [undefined, 50], 'and Showdown\'s ninth generation is as it was');
}
kit.done('GPT');
