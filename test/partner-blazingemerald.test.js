'use strict';
/**
 * Pokémon Blazing Emerald's own abilities, moves and its weather Eclipse (data/velvet/partner-blazingemerald.js),
 * each doing in a battle what its text says.
 *
 *   node test/partner-blazingemerald.test.js
 */

const kit = require('./partner-kit');
const { TeamValidator, dex, ok, is, near, mon, PLAIN, wall, battle, turn, use } = kit;
const GAME = 'gen9partnerblazingemerald';
const { ABILITIES, MOVES } = require('pokemon-showdown/dist/data/velvet/partner-blazingemerald.js');

/** One with this ability, whatever it is. */
const has = (ability, moves = ['splash'], extra = {}) => mon('Snorlax', '', moves, { ability, ...extra });
const without = moves => has('No Ability', moves);
/** One of these Pokemon with no ability in the way. */
const plain = (species, moves = ['splash'], extra = {}) => mon(species, '', moves, { ...PLAIN, ...extra });
const me = moves => plain('Mew', [moves].flat());
const lost = pokemon => pokemon.maxhp - pokemon.hp;
const night = b => b.field.setWeather('eclipse', b.me);

// ---- The abilities.
const ABILITY_TESTS = {
	ambush() {
		const chance = (ability, move, weather) => {
			const b = battle(has(ability, [move]), wall());
			if (weather) night(b);
			const seen = [];
			const { randomChance } = b;
			b.randomChance = (a, of) => { if (of === 100) seen.push(a); return randomChance(a, of); };
			turn(b);
			return seen[0];
		};
		is([chance('Ambush', 'dynamicpunch', true), chance('Ambush', 'dynamicpunch'), chance('No Ability', 'dynamicpunch', true)], [75, 50, 50], 'half again, in an Eclipse only');
	},
	amalgam() {
		const b = battle(has('Amalgam', ['surf', 'flamethrower', 'splash']), [wall(['splash']), wall()]);
		const log = turn(b, 'move 1', 'move 1');
		ok(log.includes('|-start|p1a: Snorlax|typechange|Water|[from] ability: Amalgam'), 'Surf makes it Water');
		turn(b, 'move 2', 'move 1');
		is(b.me.getTypes(), ['Water'], 'once');
		is(use(mon('Vitellion', '', ['snapguard']), 'shimmershot').b.me.getTypes(), ['Neutral'], 'Vitellion and its own type');
	},
	barbednest() {
		const taken = (ability, move) => use(without(), move, has(ability)).damage;
		near(taken('Barbed Nest', 'bodyslam') / taken('No Ability', 'bodyslam'), 0.5, 'half of a contact move');
		near(taken('Barbed Nest', 'flamethrower') / taken('No Ability', 'flamethrower'), 2, 'twice a Fire move');
		near(taken('Barbed Nest', 'firepunch') / taken('No Ability', 'firepunch'), 1, 'both');
		near(taken('Barbed Nest', 'surf') / taken('No Ability', 'surf'), 1, 'no other', 0.001);
		const { b } = use(without(), 'bodyslam', has('Barbed Nest'));
		is(lost(b.me), Math.floor(b.me.maxhp / 8), 'an eighth for touching it');
		is(lost(use(without(), 'surf', has('Barbed Nest')).b.me), 0, 'not from afar');
	},
	crystalcase() {
		const water = use(without(), 'surf', has('Crystal Case'));
		ok(water.damage === 0 && water.log.includes('[from] ability: Crystal Case'), 'immune to Water');
		const { b, damage } = use(without(), 'flamethrower', has('Crystal Case'));
		near(damage / use(without(), 'flamethrower', has('No Ability')).damage, 1.5, 'Fire half again');
		is(b.foe.boosts.spa, 2, 'and +2');
		is(use(without(), 'bodyslam', has('Crystal Case')).b.foe.boosts.spa, 0, 'nothing for others');
	},
	elusive() {
		const asked = move => {
			const seen = [];
			use(without(), move, has('Elusive'), { before(b) { const { randomChance } = b; b.randomChance = (a, of) => { if (of === 100) seen.push(a); return randomChance(a, of); }; } });
			return seen[0];
		};
		is([asked('toxic'), asked('thunderwave'), asked('hypnosis'), asked('hydropump')], [50, 50, 50, 80], 'status moves at 50%');
	},
	empathy() {
		const { b } = use(without(), 'bodyslam', has('Empathy'));
		is([b.me.boosts.atk, b.me.boosts.spa], [-1, -1], 'contact costs both');
		is(use(without(), 'surf', has('Empathy')).b.me.boosts.spa, 0, 'a move from afar nothing');
	},
	fruitrition() {
		const heal = (ability, move, options = {}) => {
			let before;
			const { b } = use(has(ability), move, wall(), { ...options, before(b) { b.me.sethp(100); before = b.me.hp; } });
			return b.me.hp - before;
		};
		for (const move of ['recover', 'synthesis']) near(heal('Fruitrition', move) / heal('No Ability', move), 1.25, move, 0.01);
		is(heal('Fruitrition', 'gigadrain'), heal('No Ability', 'gigadrain'), 'not a draining move');
		const b = battle(has('Fruitrition', ['splash']), wall(['healpulse']));
		b.me.sethp(100);
		turn(b);
		is(b.me.hp, 100 + Math.ceil(b.me.maxhp / 2), "nor another's");
	},
	levinskin() {
		const { b, damage } = use(without(), 'thunderbolt', has('Levin Skin'));
		ok(damage > 0 && b.foe.boosts.atk === 2, 'Electric: +2, and it hurts');
		is(use(without(), 'surf', has('Levin Skin')).b.foe.boosts.atk, 0, 'nothing else');
	},
	resolute() {
		const strong = b => { b.me.setBoost({ atk: 6 }); };
		const { b, log } = use(without(), 'closecombat', has('Resolute'), { before: strong });
		ok(b.foe.hp === 1 && log.includes('|-ability|p2a: Snorlax|Resolute'), 'one HP left');
		const hurt = use(without(), 'closecombat', has('Resolute'), { before(b) { strong(b); b.foe.sethp(b.foe.maxhp - 1); } });
		ok(hurt.b.foe.fainted, 'not when hurt');
		is(lost(use(without(), 'horndrill', has('Resolute'), { lucky: true }).b.foe), 0, 'no one-hit KO');
	},
	siegedrive() {
		near(use(has('Siege Drive'), 'shadowball', plain('Mew')).damage / use(without(), 'shadowball', plain('Mew')).damage, 1.5, 'Shadow Ball');
		near(use(has('Siege Drive'), 'surf').damage / use(without(), 'surf').damage, 1, 'not Surf', 0.001);
	},
	skyscourge() {
		const b = battle(has('Sky Scourge'), wall());
		ok(b.field.isWeather('eclipse') && b.log.some(l => l.startsWith('|-weather|Eclipse|[from] ability: Sky Scourge')), 'an Eclipse');
		for (let i = 0; i < 5; i++) turn(b);
		is(b.field.weather, '', 'for five turns');
	},
	tactician() {
		near(use(has('Tactician'), 'surf', plain('Venusaur')).damage / use(without(), 'surf', plain('Venusaur')).damage, 2, 'twice when resisted');
		near(use(has('Tactician'), 'surf').damage / use(without(), 'surf').damage, 1, 'not when neutral', 0.001);
	},
};
kit.run(ABILITY_TESTS, Object.keys(ABILITIES), 'the abilities');

// ---- The moves. It happens when chance has it, and only then.
const status = (move, what, foe = plain('Slowbro')) => {
	const given = lucky => (/\|-status\|p2a: \w+\|(\w+)/.exec(use(me(), move, foe, { lucky }).log) || ['', ''])[1];
	is([given(true), given(false)], [what, ''], `${what} by chance`);
};
const flinch = move => { is([true, false].map(lucky => use(me(), move, plain('Slowbro'), { lucky }).log.includes('|cant|p2a: Slowbro|flinch')), [true, false], 'flinches by chance'); };
const confuses = move => { is([true, false].map(lucky => use(me(), move, plain('Slowbro'), { lucky }).log.includes('|-start|p2a: Slowbro|confusion')), [true, false], 'confuses by chance'); };
const lowers = (move, stat, always) => { is([true, false].map(lucky => use(me(), move, plain('Slowbro'), { lucky }).b.foe.boosts[stat]), [-1, always ? -1 : 0], `${stat} down`); };
const boosts = (move, wanted) => {
	const { b } = use(me(), move);
	is(Object.fromEntries(Object.entries(b.me.boosts).filter(([, n]) => n)), wanted, 'its boosts');
	return b;
};
const crits = move => {
	const b = battle(me(move), wall());
	const seen = [];
	const { randomChance } = b;
	b.randomChance = (a, of) => { seen.push([a, of]); return randomChance(a, of); };
	turn(b);
	ok(seen.some(([a, of]) => a === 1 && of === 8), 'a critical hit one time in eight');
};
const recoil = (move, of) => { const { b, damage } = use(me(), move); is(lost(b.me), Math.round(damage / of), `1/${of} recoil`); };

const MOVE_TESTS = {
	abyssallure() {
		is(use(me(), 'abyssallure', plain('Slowbro')).b.me.boosts.spa, 0, 'nothing for a hit');
		is(use(me(), 'abyssallure', [plain('Slowbro'), wall()], { before(b) { b.foe.sethp(1); } }).b.me.boosts.spa, 2, '+2 for a knockout');
	},
	blackout() { status('blackout', 'slp'); },
	boltblitz() { recoil('boltblitz', 4); },
	bramblebash() {
		const b = battle(me(['bramblebash', 'splash']), wall(['splash', 'tackle', 'thunderwave']));
		turn(b, 'move 1', 'move 2');
		is(b.me.boosts.atk, 1, 'hit in its rage: +1');
		turn(b, 'move 2', 'move 2');
		is(b.me.boosts.atk, 1, 'over with its next move');
	},
	carbonize() { status('carbonize', 'brn'); crits('carbonize'); },
	cataclysm() {
		status('cataclysm', 'brn', wall());
		is(battle(me('cataclysm'), wall()).me.moveSlots[0].maxpp, 1, 'one PP');
	},
	cheapshot() { flinch('cheapshot'); },
	cloudburst() { boosts('cloudburst', { spa: -2 }); },
	cookiecut() {
		boosts('cookiecut', { atk: 1, def: 1, spa: 1, spd: 1, spe: 1 });
		ok(use(plain('Shuckle'), 'cookiecut').log.indexOf('p1a: Shuckle|Cookie Cut') > 0, 'used');
		const { log } = use(plain('Shuckle'), 'cookiecut');
		ok(log.indexOf('|move|p1a') < log.indexOf('|move|p2a'), 'first');
	},
	crystalize() { status('crystalize', 'frz'); },
	darkbargain() {
		const b = boosts('darkbargain', { spa: 2, spe: 2, accuracy: 2 });
		is(lost(b.me), Math.floor(b.me.maxhp / 4), 'cursed');
		ok(!b.foe.volatiles.curse, 'the user alone');
		const dark = battle(plain('Umbreon', ['darkbargain']), wall());
		night(dark);
		turn(dark);
		ok(dark.me.volatiles.curse && lost(dark.me) === 0, 'which costs a Dark type nothing in an Eclipse');
	},
	dazzledust() {
		const { b } = use(me(), 'dazzledust');
		is(lost(b.foe), Math.floor(b.foe.maxhp / 2), 'half');
		is(use(me(), 'dazzledust', wall(), { before(b) { b.foe.sethp(101); } }).b.foe.hp, 51, 'of what is left');
	},
	devildarts() {
		is(use(me(), 'devildarts').hits.length, 2, 'twice');
		const d = battle([me('devildarts'), me('splash')], [wall(), plain('Slowbro')], { doubles: true });
		d.dealt.length = 0;
		ok(d.choose('p1', 'move 1 1, move 1') && d.choose('p2', 'move 1, move 1'), 'in Doubles');
		is(new Set(d.dealt.map(hit => hit.to.species.id)).size, 2, 'one for each');
	},
	electroburst() { lowers('electroburst', 'accuracy'); },
	fangbarrage() {
		ok(use(me(), 'fangbarrage', wall(), { lucky: true }).b.foe.fainted, 'a knockout');
		const seen = [];
		use(me(), 'fangbarrage', wall(), { before(b) { const { randomChance } = b; b.randomChance = (a, of) => { if (of === 100) seen.push(a); return randomChance(a, of); }; } });
		is(seen[0], 30, 'three times in ten, as any of its kind');
		ok(TeamValidator.get(GAME).validateTeam([{ ...mon('Silviper', '', ['fangbarrage']), evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }]).some(p => /OHKO/.test(p)), 'the OHKO Clause refuses it');
	},
	frostbitebe() {
		status('frostbitebe', 'frz');
		near(use(has('Strong Jaw'), 'frostbitebe').damage / use(without(), 'frostbitebe').damage, 1.5, 'a bite');
	},
	geosplinter() {
		const b = battle(plain('Rampardos', ['geosplinter', 'splash']), wall(['tackle']));
		const { atk, def } = b.me.storedStats;
		const log = turn(b);
		ok(lost(b.me) === 0 && log.includes('|-activate|p1a: Rampardos|move: Protect'), 'protected');
		is([b.me.storedStats.atk, b.me.storedStats.def], [def, atk], 'Attack and Defense swapped');
		turn(b, 'move 2');
		ok(lost(b.me) > 0, 'for that turn');
		turn(b);
		is([b.me.storedStats.atk, b.me.storedStats.def], [atk, def], 'and swapped back');
		const again = turn(b);
		ok(again.includes('|-fail|p1a: Rampardos') && b.me.storedStats.atk === atk, 'rarely twice in a row');
	},
	grimstinger() {
		near(use(me(), 'grimstinger', plain('Snorlax'), { before(b) { b.foe.setStatus('slp'); } }).damage / use(me(), 'grimstinger', plain('Snorlax')).damage, 3, 'three times on a sleeper');
	},
	heavypunch() { flinch('heavypunch'); },
	hivemind() {
		const against = (move, stat) => use(me(), move, plain('Snorlax'), { before(b) { b.foe.setBoost({ [stat]: 6 }); } }).damage / use(me(), move, plain('Snorlax')).damage;
		near(against('hivemind', 'def'), 0.25, 'Defense', 0.05);
		near(against('hivemind', 'spd'), 1, 'not Special Defense', 0.001);
	},
	kindleseed() {
		const { b, damage } = use(me(), 'kindleseed', plain('Slowbro'));
		ok(damage > 0 && b.foe.volatiles.leechseed && lost(b.foe) === damage + Math.floor(b.foe.maxhp / 8), 'a hit and Leech Seed');
		const grass = use(me(), 'kindleseed', plain('Tangela'));
		ok(grass.damage > 0 && !grass.b.foe.volatiles.leechseed, 'not on a Grass type');
	},
	knightsvow() {
		const b = battle(me('knightsvow'), wall());
		b.me.setStatus('par');
		turn(b);
		is([b.me.status, b.me.boosts.def, b.me.boosts.spd], ['', 1, 1], 'cured and tougher');
		boosts('knightsvow', { def: 1, spd: 1 });
	},
	knucklefins() {
		const { b, damage } = use(me(), 'knucklefins', wall(['splash', 'tackle']));
		ok(damage > 0 && b.foe.volatiles.torment, 'tormented');
		ok(b.foe.getMoves().find(m => m.id === 'splash').disabled, 'and not to repeat itself');
	},
	miresurge() { lowers('miresurge', 'spe'); },
	moonrazer() { status('moonrazer', 'slp'); },
	overcharge() {
		is(use(me(), 'overcharge').b.me.status, 'par', 'the user is paralyzed');
		is(use(plain('Pikachu'), 'overcharge').b.me.status, '', 'but an Electric type');
	},
	psylight() {
		confuses('psylight');
		const d = battle([me('psylight'), me('splash')], [wall(), plain('Slowbro')], { doubles: true });
		d.dealt.length = 0;
		d.choose('p1', 'move 1, move 1');
		d.choose('p2', 'move 1, move 1');
		is(d.dealt.length, 2, 'both foes');
	},
	ragingwaves() {
		const b = battle(me(['ragingwaves', 'splash']), wall());
		turn(b);
		ok(b.me.volatiles.lockedmove && b.me.trapped !== undefined && b.me.getLockedMove() === 'ragingwaves', 'locked in');
		for (let i = 0; i < 3 && !b.me.volatiles.confusion; i++) turn(b);
		ok(b.me.volatiles.confusion, 'then confused');
	},
	ripen() { boosts('ripen', { spa: 2, def: 1 }); },
	rubblerush() { recoil('rubblerush', 3); },
	shadetrance() {
		is(use(me(), 'shadetrance').b.foe.status, 'slp', 'asleep');
		is(use(me(), 'shadetrance', has('Magic Bounce')).b.me.status, 'slp', 'Magic Bounce');
	},
	shimmershot() {
		confuses('shimmershot');
		for (const species of ['Steelix', 'Gengar', 'Snorlax']) is(use(me(), 'shimmershot', plain(species)).hits[0].mod, 0, `neutral on ${species}`);
	},
	siphon() {
		const { b, damage } = use(me(), 'siphon', plain('Slowbro'), { before(b) { b.me.sethp(1); } });
		is(b.me.hp, 1 + Math.round(damage / 2), 'half back');
	},
	sizzlebeak() { is(use(me(), 'sizzlebeak').b.foe.status, 'brn', 'burned'); },
	snapguard() {
		boosts('snapguard', { def: 1, spd: 1 });
		const { log } = use(plain('Shuckle'), 'snapguard');
		ok(log.indexOf('|move|p1a') < log.indexOf('|move|p2a'), 'first');
	},
	spectralsap() {
		const { b, damage } = use(me(), 'spectralsap', plain('Slowbro'), { before(b) { b.foe.setBoost({ atk: 2, def: -1 }); } });
		ok(damage > 0, 'it hits');
		is([b.me.boosts.atk, b.foe.boosts.atk, b.foe.boosts.def], [2, 0, -1], 'with what it stole');
	},
	stonesurge() {
		crits('stonesurge');
		is(dex.moves.get('Stone Surge').id, 'stonesurge', 'not short for G-Max Stonesurge here');
		is(kit.Dex.moves.get('Stone Surge').id, 'gmaxstonesurge', 'which it is elsewhere');
	},
	swindle() { ok(use(me(), 'swindle').damage > 0, 'it hits'); },
	thunderclapbe() {
		const { log, damage } = use(plain('Shuckle'), 'thunderclapbe');
		ok(damage > 0 && log.indexOf('|move|p1a') < log.indexOf('|move|p2a'), 'first, whatever the foe does');
	},
	toxifume() {
		const b = battle(me('toxifume'), plain('Slowbro'));
		const log = turn(b);
		ok(log.includes('|-prepare|p1a: Mew|Toxifume') && b.me.boosts.spa === 1 && lost(b.foe) === 0, 'charges, +1');
		turn(b);
		ok(lost(b.foe) > 0 && b.foe.status === 'tox', 'then hits and badly poisons');
		const herb = use(mon('Mew', 'Power Herb', ['toxifume'], PLAIN), 'toxifume', plain('Slowbro'));
		ok(herb.damage > 0 && herb.b.me.boosts.spa === 1, 'at once with a Power Herb');
	},
	veiledsky() {
		const { b, log } = use(me(), 'veiledsky');
		ok(b.field.isWeather('eclipse') && log.includes('|-weather|Eclipse'), 'an Eclipse');
		ok(turn(b).includes('|-fail|p1a: Mew'), 'not a second one');
	},
	virugait() { boosts('virugait', { spe: 1 }); },
	vol() {
		const { log } = use(mon('Metunn'), 'vol');
		ok(/\|move\|p1a: Metunn\|Vol[^\n]*\n\|move\|p1a: Metunn\|(?!Vol)/.test(log), 'another move');
	},
	weepywail() { lowers('weepywail', 'spa', true); },
	wickedlash() {
		const b = battle(me('wickedlash'), plain('Snorlax'));
		ok(turn(b).includes('|-prepare|p1a: Mew|Wicked Lash') && lost(b.foe) === 0, 'charges');
		turn(b);
		ok(lost(b.foe) > 0, 'then hits');
		const { damage, b: c } = use(me(), 'wickedlash', plain('Snorlax'), { before: night });
		ok(damage > 0 && !c.me.volatiles.twoturnmove, 'at once in an Eclipse');
		ok(use(me(), 'wickedlash', plain('Snorlax'), { before: night, lucky: true }).log.includes('|cant|p2a: Snorlax|flinch'), 'flinches by chance');
		ok(!use(me(), 'wickedlash', plain('Snorlax'), { before(b) { night(b); b.foe.ability = 'cloudnine'; } }).damage, 'not under Cloud Nine');
	},
	wildroar() {
		lowers('wildroar', 'atk', true);
		const b = battle(me('wildroar'), wall(['substitute']));
		turn(b);
		turn(b);
		ok(b.foe.volatiles.substitute && lost(b.foe) > Math.floor(b.foe.maxhp / 4), 'through a substitute');
	},
};
kit.run(MOVE_TESTS, Object.keys(MOVES), 'the moves');

// ---- Eclipse.
kit.now = 'Eclipse';
{
	const chance = (move, weather) => {
		const b = battle(me(move), plain('Slowbro'));
		if (weather) night(b);
		let seen = 0;
		const run = b.runEvent.bind(b);
		b.runEvent = (name, ...rest) => { const out = run(name, ...rest); if (name === 'ModifySecondaries' && out.length) seen = out[0].chance; return out; };
		turn(b);
		return seen;
	};
	for (const move of ['shadowball', 'crunch', 'psychic']) is(chance(move, true), chance(move) + 30, `${move}: 30 more`);
	is(chance('scald', true), 30, 'not Scald');
	is(dex.moves.get('shadowball').secondaries[0].chance, 20, 'and Shadow Ball is as it was');

	const asleep = species => {
		const b = battle(me('splash'), plain(species));
		night(b);
		b.foe.setStatus('slp');
		const log = turn(b);
		return [lost(b.foe) / b.foe.maxhp > 0.24, log.includes('[from] Eclipse')];
	};
	is([asleep('Snorlax'), asleep('Umbreon'), asleep('Slowbro'), asleep('Dusknoir')], [[true, true], [false, false], [false, false], [false, false]], 'nightmares for sleepers of other types');
	const cursed = species => {
		const b = battle(plain('Gengar', ['curse']), plain(species));
		night(b);
		turn(b);
		return lost(b.foe) > 0;
	};
	is([cursed('Snorlax'), cursed('Umbreon')], [true, false], 'no Curse for its own');
	const ball = use(me(), 'weatherball', plain('Snorlax'), { before: night });
	is(ball.hits[0].type, 'Dark', 'Weather Ball');
	near(ball.damage / use(me(), 'weatherball', plain('Snorlax')).damage, 2, 'at 100 power');
	const healed = (move, weather) => use(me(), move, wall(), { before(b) { b.me.sethp(10); if (weather) night(b); } }).b.me.hp > 10;
	is(['moonlight', 'synthesis', 'morningsun', 'recover'].map(move => healed(move, true)), [false, false, true, true], 'Moonlight and Synthesis fail');
	ok(healed('moonlight') && healed('synthesis'), 'as they do not without it');
	const rock = battle(mon('Mew', 'Dark Rock', ['veiledsky', 'splash'], PLAIN), wall());
	turn(rock);
	for (let i = 0; i < 4; i++) turn(rock, 'move 2');
	is(rock.field.weather, '', 'five turns');
}

// ---- Its Pokemon.
kit.now = 'the Pokemon';
{
	for (const [from, into] of [['Farfetch’d', 'Mallar’ki'], ['Eevee', 'Oreon'], ['Kakuna', 'Drilladin'], ['Remoraid', 'Slingray'], ['Venonat-Hoenn', 'Lucemoth'], ['Dunsparce-Hoenn', 'Drasparath']]) ok(dex.species.get(from).evos.includes(into), `${from} evolves into ${into}`);
	is([dex.species.get('Regigigas-Hoenn').baseSpecies, dex.species.get('Mewtwo-Armor').num, dex.species.get('Metunn').num], ['Regigigas', 150, -8964], 'formes and their own');
}

kit.done('Blazing Emerald');
