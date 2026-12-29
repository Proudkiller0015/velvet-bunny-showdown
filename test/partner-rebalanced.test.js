'use strict';
/**
 * Rebalanced (data/velvet/ruleset-rebalanced.js): every change that is more than a number, in a battle; its
 * numbers, tiers and movepools; and that no other format has any of it. What all rulesets have in common
 * (legal teams of the bot's in every tier) is in test/partner-rulesets.test.js.
 *
 *   npm run setup && node test/partner-rebalanced.test.js
 */

const kit = require('./partner-kit');
const { Dex, TeamValidator, ok, is, near, battle, turn, total } = kit;
const rules = require('pokemon-showdown/dist/data/velvet/ruleset.js');
const { ABILITIES, MOVES, ITEMS } = require('pokemon-showdown/dist/data/velvet/ruleset-rebalanced.js');

const format = 'gen9rebalancedcustomgame';
const dex = Dex.mod('gen9rebalanced');
const plain = Dex.mod('gen9');

const mon = (species, ability, item, moves, extra) => kit.mon(species, item || '', moves || ['splash'], { ability: ability || 'No Ability', ...extra });
const wall = (moves, extra) => mon('Blissey', '', '', moves, { evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 0, spe: 0 }, ...extra });
/** Takes any one hit, and no type has it immune. */
const rock = () => mon('Regirock', '', '', ['splash'], { evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 252, spe: 0 } });
/** p1 uses a move once: what it did, here or `there`, in Showdown's own ninth generation. */
const use = (me, move, foe = wall(), options = {}) => kit.use(me, move, foe, { format, ...options });
const there = (me, move, foe, options) => use(me, move, foe, { ...options, format: 'gen9customgame' });

const MOVE_TESTS = {
	stealthshards() {
		const b = battle(mon('Copperajah', '', '', ['stealthshards', 'splash']), [mon('Donphan', '', '', ['splash', 'rapidspin']), mon('Glaceon')], { format });
		turn(b);
		ok(b.dealt.length === 1 && b.p2.sideConditions.gmaxsteelsurge, 'it hits and leaves its shards');
		turn(b, 'move 2', 'switch 2');
		const glaceon = b.p2.active[0];
		near(glaceon.maxhp - glaceon.hp, glaceon.maxhp / 4, 'a quarter for an Ice type that comes in', 0.05);
		turn(b, 'move 2', 'switch 2');
		turn(b, 'move 2', 'move 2');
		ok(!b.p2.sideConditions.gmaxsteelsurge, 'Rapid Spin clears them');
	},
	airslash() {
		const { basePower, accuracy, secondary } = dex.moves.get('airslash');
		is([basePower, accuracy, secondary.chance], [80, 100, 20], '80 power, sure, 20%');
	},
	behemothbash() {
		const evs = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
		const strong = use(mon('Zamazenta-Crowned', '', '', [], { evs: { ...evs, atk: 252 } }), 'behemothbash');
		const solid = use(mon('Zamazenta-Crowned', '', '', [], { evs: { ...evs, def: 252 } }), 'behemothbash');
		ok(solid.damage > strong.damage, 'Defense is what it hits with');
	},
	bittermalice() {
		const { b } = use(mon('Zoroark-Hisui'), 'bittermalice', rock(), { lucky: true });
		is([b.foe.status, b.foe.boosts.atk], ['frb', 0], 'frostbite, and no lower Attack');
	},
	corrosivegas() {
		const bare = use(mon('Gengar'), 'corrosivegas', mon('Slowbro'));
		const { b, hits, damage } = use(mon('Gengar'), 'corrosivegas', mon('Slowbro', '', 'Leftovers'));
		is([b.foe.item, hits[0].type], ['', 'Poison'], 'a Poison attack that takes the item');
		near(damage, bare.damage * 1.5, 'and hits half again as hard for it');
	},
	direclaw() {
		const seen = new Set();
		for (let i = 0; i < 30; i++) seen.add(use(mon('Sneasler'), 'direclaw', mon('Slowbro'), { lucky: true, seed: [i, 2, 3, 4] }).b.foe.status);
		is([...seen].sort(), ['par', 'psn'], 'poison or paralysis, never sleep');
	},
	doubleironbash() { is(dex.moves.get('doubleironbash').secondary.chance, 20, '20%'); },
	ironhead() { is(dex.moves.get('ironhead').secondary.chance, 20, '20%'); },
	seedflare() {
		is(use(mon('Shaymin'), 'seedflare', wall(), { lucky: true }).b.foe.boosts.spd, -1, 'one stage');
		is(dex.moves.get('seedflare').secondary.chance, 30, '30%');
	},
	wickedtorque() {
		const { b, log } = use(mon('Revavroom'), 'wickedtorque', wall(['tackle']), { lucky: true });
		ok(b.foe.status !== 'slp' && /cant\|p2a: Blissey\|flinch/.test(log), 'a flinch, no sleep');
	},
	electroshot() {
		const herb = battle(mon('Archaludon', '', 'Power Herb', ['electroshot']), wall(), { format });
		turn(herb);
		is([herb.dealt.length, herb.me.boosts.spa], [1, 0], 'a Power Herb spares the turn, and its Special Attack stays');
		const rain = battle(mon('Archaludon', '', '', ['electroshot']), wall(), { format, weather: 'raindance' });
		turn(rain);
		is([rain.dealt.length, rain.me.boosts.spa], [1, 0], 'and rain');
		const slow = battle(mon('Archaludon', '', '', ['electroshot']), wall(), { format });
		turn(slow);
		is(slow.dealt.length, 0, 'else it charges first');
		turn(slow);
		is(slow.dealt.length, 1, 'and hits then');
	},
	filletaway() {
		const { b } = use(mon('Veluza'), 'filletaway');
		near(b.me.hp, b.me.maxhp * 2 / 3, 'a third of its HP');
		is([b.me.boosts.atk, b.me.boosts.spa, b.me.boosts.spe], [2, 2, 2], 'for two stages of each');
		const low = battle(mon('Veluza', '', '', ['filletaway']), wall(), { format });
		low.me.sethp(Math.floor(low.me.maxhp / 3));
		turn(low);
		is(low.me.boosts.atk, 0, 'and not with a third or less left');
	},
	ivycudgel() { is([dex.moves.get('ivycudgel').critRatio, plain.moves.get('ivycudgel').critRatio], [1, 2], 'its critical hits are ordinary'); },
	lastrespects() {
		const b = battle([mon('Sunkern', '', '', ['memento']), mon('Houndstone', '', '', ['lastrespects'])], rock(), { format });
		turn(b);
		b.choose('p1', 'switch 2');
		b.foe.clearBoosts();
		turn(b);
		const fresh = total(b.dealt);
		b.foe.sethp(b.foe.maxhp);
		turn(b);
		near(fresh, total(b.dealt) * 2, 'twice the power on the turn after a faint, and only then', 0.05);
	},
	octazooka() {
		const { b, damage } = use(mon('Octillery'), 'octazooka', wall(), { lucky: true });
		near(damage, use(mon('Octillery'), 'hydropump', wall(), { lucky: true }).damage * 120 / 110, '120 power');
		is(b.foe.boosts.accuracy, -1, 'and it still can lower accuracy');
	},
	powdersnow() {
		const { b, hits } = use(mon('Vanilluxe'), 'powdersnow', mon('Slowbro'));
		is([b.foe.status, hits.length], ['frb', 0], 'frostbite, no damage');
		is(use(mon('Vanilluxe'), 'powdersnow', mon('Glalie')).b.foe.status, '', 'not on an Ice type');
	},
	ragefist() {
		const { b, damage } = use(mon('Annihilape'), 'ragefist', mon('Slowbro'));
		is(b.me.boosts.atk, -2, 'its Attack falls by two');
		near(damage, use(mon('Annihilape'), 'shadowpunch', mon('Slowbro')).damage * 130 / 75, '130 power');
	},
	razorwind() {
		const { hits } = use(mon('Shiftry'), 'razorwind');
		is([hits.length, hits[0].type, dex.moves.get('razorwind').category], [1, 'Flying', 'Physical'], 'at once, Flying, physical');
	},
	roaroftime() {
		const b = battle(mon('Dialga', '', '', ['roaroftime', 'splash']), wall(), { format });
		turn(b);
		ok(!b.me.volatiles.mustrecharge, 'no turn to rest');
		ok(!b.choose('p1', 'move 1'), 'but not twice in a row');
	},
	snaptrap() {
		const { b, damage, hits } = use(mon('Stunfisk-Galar'), 'snaptrap', mon('Slowbro'));
		ok(b.foe.volatiles.partiallytrapped && hits[0].type === 'Steel', 'Steel, and the target is held');
		near(use(mon('Stunfisk-Galar', 'Strong Jaw'), 'snaptrap', mon('Slowbro')).damage, damage * 1.5, 'it is a bite');
	},
	spacialrend() { ok(use(mon('Palkia'), 'spacialrend').hits[0].crit, 'always a critical hit'); },
	spicyextract() {
		const { b } = use(mon('Scovillain'), 'spicyextract');
		is([b.me.boosts.spa, b.me.boosts.spe, b.foe.boosts.atk, b.foe.boosts.def], [1, 1, 0, 0], 'it is for the user now');
	},
	terastarstorm() {
		const { hits } = use(mon('Terapagos', 'Tera Shift'), 'terastarstorm', mon('Gengar'));
		is([hits[0].type, hits[0].mod], ['Stellar', 0], 'Stellar: nothing is immune to it');
	},
	triplekick() {
		const { hits } = use(mon('Hitmontop'), 'triplekick');
		is(hits.length, 3, 'three kicks');
		near(hits[2].damage, hits[0].damage * 3, '20, 40, 60', 0.06);
	},
	wildcharge() {
		const { b, damage } = use(mon('Luxray'), 'wildcharge', wall(), { lucky: true });
		near(b.me.maxhp - b.me.hp, damage * 0.33, 'a third back');
		is(b.foe.status, 'par', 'and it can paralyze');
	},
	xscissor() { is([dex.moves.get('xscissor').critRatio, plain.moves.get('xscissor').critRatio], [2, 1], 'more critical hits'); },
	icefang() { is(use(mon('Mamoswine'), 'icefang', mon('Slowbro'), { lucky: true }).b.foe.status, 'frb', 'what froze gives frostbite'); },
	triattack() {
		const seen = new Set();
		for (let i = 0; i < 40; i++) seen.add(use(mon('Porygon-Z'), 'triattack', mon('Slowbro'), { lucky: true, seed: [i, 2, 3, 4] }).b.foe.status);
		is([...seen].sort(), ['brn', 'frb', 'par'], 'one of the three');
	},
	greendonstrike() { ok(use(mon('Greendon', 'Solid Rock'), 'greendonstrike').damage > 0, 'it hits'); },
	yellogreblast() { is(use(mon('Yellogre', 'Dark Aura'), 'yellogreblast', wall(), { lucky: true }).b.foe.status, 'par', 'it paralyzes'); },
	shuttleloop() { ok(use(mon('Meta Knight-Brawl', 'Sharpness'), 'shuttleloop', wall(['protect'])).damage > 0, 'through Protect'); },
};

const ABILITY_TESTS = {
	heavykicks() {
		near(use(mon('Lopunny', 'Heavy Kicks'), 'highjumpkick').damage, use(mon('Lopunny'), 'highjumpkick').damage * 1.2, '1.2x for a kick');
		is(use(mon('Lopunny', 'Heavy Kicks'), 'drainpunch').damage, use(mon('Lopunny'), 'drainpunch').damage, 'nothing for a punch');
		for (const move of ['jumpkick', 'highjumpkick', 'rollingkick', 'megakick', 'tropkick', 'stomp', 'doublekick', 'lowkick', 'blazekick', 'lowsweep', 'thunderouskick', 'tripleaxel', 'axekick', 'triplekick']) ok(dex.moves.get(move).flags.kick, `${move} is a kick`);
	},
	galewings() {
		const b = battle(mon('Talonflame', 'Gale Wings', '', ['bravebird']), mon('Regieleki'), { format });
		b.me.sethp(150);
		const log = turn(b);
		ok(log.indexOf('|move|p1a') < log.indexOf('|move|p2a'), 'first, with next to no HP left');
	},
	gorillatactics() { near(use(mon('Darmanitan-Galar', 'Gorilla Tactics'), 'bodyslam').damage, use(mon('Darmanitan-Galar'), 'bodyslam').damage * 1.3, '1.3x'); },
	hadronengine() { near(use(mon('Miraidon', 'Hadron Engine'), 'dragonpulse').damage, use(mon('Miraidon'), 'dragonpulse').damage * 1.2, '1.2x in its terrain'); },
	orichalcumpulse() { near(use(mon('Koraidon', 'Orichalcum Pulse'), 'outrage').damage, use(mon('Koraidon'), 'outrage').damage * 1.2, '1.2x in its sun'); },
	swordofruin() {
		near(use(mon('Chien-Pao', 'Sword of Ruin'), 'crunch').damage, use(mon('Chien-Pao'), 'crunch').damage / 0.8, 'Defense at 0.8');
		is(use(mon('Chien-Pao', 'Sword of Ruin'), 'crunch', wall(['splash'], { ability: 'Sword of Ruin' })).damage, use(mon('Chien-Pao'), 'crunch').damage, 'another holder is spared');
	},
	beadsofruin() { near(use(mon('Chi-Yu', 'Beads of Ruin'), 'darkpulse').damage, use(mon('Chi-Yu'), 'darkpulse').damage / 0.8, 'Sp. Def at 0.8'); },
	tabletsofruin() { near(use(mon('Slaking'), 'bodyslam', mon('Wo-Chien', 'Tablets of Ruin')).damage, use(mon('Slaking'), 'bodyslam', mon('Wo-Chien')).damage * 0.8, 'Attack at 0.8'); },
	vesselofruin() { near(use(mon('Alakazam'), 'dazzlinggleam', mon('Ting-Lu', 'Vessel of Ruin')).damage, use(mon('Alakazam'), 'dazzlinggleam', mon('Ting-Lu')).damage * 0.8, 'Sp. Atk at 0.8'); },
	illuminate() {
		const b = battle(mon('Starmie', 'Illuminate', '', ['hydropump']), wall(), { format });
		is(b.runEvent('ModifyAccuracy', b.foe, b.me, dex.moves.get('hydropump'), 70), Math.round(70 * 1.3), '1.3x accuracy');
	},
	myceliummight() {
		ok(use(mon('Toedscruel', 'Mycelium Might'), 'earthpower', mon('Rotom-Wash', 'Levitate')).damage > 0, 'Levitate is no help');
		const log = use(mon('Toedscruel', 'Mycelium Might'), 'spore', mon('Snorlax')).log;
		ok(log.indexOf('|move|p1a') < log.indexOf('|slp'), 'and it is not slow with status moves');
	},
	steamengine() {
		for (const move of ['scald', 'flamethrower']) {
			const { b, damage } = use(mon('Slowbro'), move, mon('Coalossal', 'Steam Engine'));
			is([damage, b.foe.boosts.spe], [0, 6], `${move} only speeds it up`);
		}
	},
	watercompaction() {
		const { b, damage } = use(mon('Slowbro'), 'scald', mon('Palossand', 'Water Compaction'));
		is([damage, b.foe.boosts.def], [0, 2], 'no damage, and two stages of Defense');
	},
	magmaarmor() {
		is(use(mon('Vanilluxe'), 'powdersnow', mon('Camerupt', 'Magma Armor')).b.foe.status, '', 'no frostbite');
		is(use(mon('Gengar'), 'willowisp', mon('Slowbro', 'Magma Armor')).b.foe.status, 'brn', 'a burn is another thing');
	},
};

const ITEM_TESTS = {
	strikevest() {
		near(use(mon('Swampert'), 'earthquake', mon('Slowbro', '', 'Strike Vest')).damage, use(mon('Swampert'), 'earthquake', mon('Slowbro')).damage / 1.5, 'Defense 1.5x');
		is(use(mon('Swampert'), 'surf', mon('Slowbro', '', 'Strike Vest')).damage, use(mon('Swampert'), 'surf', mon('Slowbro')).damage, 'Special Defense as it was');
		const b = battle(mon('Swampert', '', 'Strike Vest', ['recover', 'tackle']), wall(), { format });
		ok(!b.choose('p1', 'move 1') && b.choose('p1', 'move 2'), 'attacks only');
	},
	rayquazite() {
		const b = battle(mon('Rayquaza', 'Air Lock', 'Rayquazite', ['outrage']), wall(), { format });
		turn(b, 'move 1 mega');
		is([b.me.species.name, b.me.ability], ['Rayquaza-Mega', 'deltastream'], 'it Mega Evolves with its stone');
		ok(!battle(mon('Rayquaza', 'Air Lock', '', ['dragonascent']), wall(), { format }).me.canMegaEvo, 'and not with Dragon Ascent');
	},
	tealmask() {
		near(use(mon('Ogerpon', '', 'Teal Mask'), 'ivycudgel').damage, use(mon('Ogerpon'), 'ivycudgel').damage * 1.1, '1.1x');
		is(use(mon('Gengar'), 'corrosivegas', mon('Ogerpon', '', 'Teal Mask')).b.foe.item, 'tealmask', 'nobody takes it');
	},
	wellspringmask() {
		near(use(mon('Ogerpon-Wellspring', '', 'Wellspring Mask'), 'ivycudgel').damage, use(mon('Ogerpon-Wellspring'), 'ivycudgel').damage * 1.1, '1.1x');
	},
	souldew() {
		near(use(mon('Latios', '', 'Soul Dew'), 'aurasphere').damage, use(mon('Latios'), 'aurasphere').damage * 1.5, 'Sp. Atk 1.5x, whatever the move');
		near(use(mon('Alakazam'), 'shadowball', mon('Latias', '', 'Soul Dew')).damage, use(mon('Alakazam'), 'shadowball', mon('Latias')).damage / 1.5, 'Sp. Def too');
		is(use(mon('Alakazam', '', 'Soul Dew'), 'shadowball').damage, use(mon('Alakazam'), 'shadowball').damage, 'for nobody else');
	},
	aspearberry() {
		const { b } = use(mon('Vanilluxe'), 'powdersnow', mon('Slowbro', '', 'Aspear Berry'));
		is([b.foe.status, b.foe.item], ['', ''], 'it cures frostbite');
	},
};

kit.run(MOVE_TESTS, Object.keys(MOVE_TESTS), 'moves');
kit.run(ABILITY_TESTS, Object.keys(ABILITY_TESTS), 'abilities');
kit.run(ITEM_TESTS, Object.keys(ITEM_TESTS), 'items');
kit.now = 'coverage';
for (const [own, tests] of [[MOVES, MOVE_TESTS], [ABILITIES, ABILITY_TESTS], [ITEMS(plain.data.Items), ITEM_TESTS]]) for (const id in own) ok(tests[id], `${id} has a test`);

kit.now = 'frostbite';
{
	const b = battle(mon('Vanilluxe', '', '', ['powdersnow', 'splash']), mon('Slowbro', '', '', ['psychic', 'bodyslam']), { format });
	turn(b, 'move 2', 'move 1');
	const before = total(b.dealt);
	b.me.sethp(b.me.maxhp);
	turn(b, 'move 1', 'move 2');
	is(b.foe.status, 'frb', 'a status move gives it');
	near(b.foe.maxhp - b.foe.hp, b.foe.maxhp / 16, 'a sixteenth a turn', 0.05);
	b.me.sethp(b.me.maxhp);
	turn(b, 'move 2', 'move 1');
	near(total(b.dealt), before / 2, 'special attacks do half');
	ok(!b.log.some(line => /\|cant\|p2a/.test(line)), 'and it is never kept from moving');
}

kit.now = 'numbers';
{
	const it = rules.data('rebalanced');
	for (const [id, row] of Object.entries(it.species)) {
		const s = dex.species.get(id);
		is(s.id, id, `${id} is itself`);
		for (const key in row) is({ ...s[key] }, { ...row[key] }, `${id}: ${key}`);
	}
	for (const [id, row] of Object.entries(it.moves)) for (const key in row) is(dex.moves.get(id)[key], row[key], `${id}: ${key}`);
	const sheet = id => dex.species.get(id);
	is([sheet('charizard').types, sheet('charizard').abilities.H, sheet('charizard').baseStats.spa], [['Fire', 'Dragon'], 'Levitate', 115], 'Charizard is Fire/Dragon with Levitate');
	// As its server's own /dt has it.
	is([sheet('volcarona').tier, Object.values(sheet('volcarona').baseStats).join('/'), sheet('volcarona').abilities.H], ['UUBL', '85/60/65/135/105/100', 'Swarm'], 'Volcarona');
	is([sheet('greendon').tier, sheet('yellogre').tier, sheet('metaknightbrawl').tier], ['Uber', 'Uber', 'AG'], 'the three of the Misc game');
	ok(!sheet('calyrexsnail').exists && !sheet('volcanydra').exists, 'and no other Partner Pokemon');
	near(use(mon('Beedrill'), 'tackle').damage, there(mon('Beedrill'), 'tackle').damage * (2 * 115 + 36) / (2 * 90 + 36), 'they count in a battle: Beedrill hits with 115 Attack, not 90', 0.06);
}

kit.now = 'legality';
{
	const problems = (id, species, ability, item, moves, extra) => (TeamValidator.get(id).validateSet(mon(species, ability, item, moves, { evs: { hp: 1, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, ...extra }), {}) || []).join(' ');
	const failed = [];
	const check = (fine, id, set, found) => (fine ? kit.n++ : failed.push(`${set[0]} (${set[3]}) in ${id}: ${found || 'legal'}`));
	const legal = (id, ...set) => { const found = problems(id, ...set); check(!found, id, set, found); };
	const not = (why, id, ...set) => { const found = problems(id, ...set); check(why.test(found), id, set, found); };
	const ou = 'gen9rebalancedou';
	// From the sample sets of its forum: the moves and abilities people play there.
	const SETS = `Darkrai|Frisk|darkpulse sludgebomb focusblast knockoff
		Deoxys|Trace|psychoboost icebeam superpower knockoff
		Ferrothorn|Iron Barbs|spikes powerwhip knockoff leechseed
		Fezandipiti|Levitate|moonblast uturn roost defog
		Garchomp|Sand Force|dragondance earthquake dualchop extremespeed
		Great Tusk|Sturdy|rapidspin earthquake icespinner toxic
		Keldeo|Sharpness|secretsword hydropump icebeam vacuumwave
		Naganadel|Sticky Hold|dracometeor sludgebomb fireblast spikes
		Roaring Moon|Levitate|knockoff pursuit ironhead uturn
		Slowking-Galar|Regenerator|corrosivegas futuresight thunderwave chillyreception
		Swampert|Regenerator|stealthrock earthquake flipturn recover
		Tapu Fini|Misty Surge|calmmind scald moonblast recover
		Terapagos|Tera Shift|calmmind terastarstorm earthpower rapidspin
		Toxapex|Regenerator|scald knockoff recover haze
		Zamazenta-Crowned|Dauntless Shield|bodypress behemothbash crunch rest|Rusted Shield
		Altaria|Unaware|moonblast willowisp roost healbell
		Arctozolt|Slush Rush|boltbeak blizzard lowkick substitute
		Cacturne|Adaptability|swordsdance powerwhip knockoff suckerpunch
		Dragonite|Multiscale|dualwingbeat earthquake roost healbell
		Lilligant-Hisui|Chlorophyll|victorydance closecombat leafblade tripleaxel
		Sableye|Magic Bounce|willowisp knockoff recover foulplay
		Samurott-Hisui|Sharpness|aquacutter ceaselessedge knockoff pursuit
		Scream Tail|Misty Surge|moonblast knockoff moonlight encore
		Tyranitar|Sand Stream|stealthrock knockoff icebeam slackoff`;
	for (const line of SETS.split('\n')) {
		const [species, ability, moves, item = 'Leftovers'] = line.trim().split('|');
		legal(ou, species, ability, item, moves.split(' '));
	}
	const stay = ['protect'];
	// What its own server's /learn says.
	for (const [species, moves] of [['Charizard', ['irontail', 'dualwingbeat']], ['Venusaur', ['outrage']]]) legal(ou, species, dex.species.get(species).abilities[0], '', moves);
	for (const [species, moves] of [['Whimsicott', 'knockoff'], ['Vileplume', 'drainpunch'], ['Venusaur', 'reflect'], ['Raichu', 'calmmind doubleedge'], ['Golduck', 'aerialace'], ['Blastoise', 'dive'], ['Charizard', 'curse incinerate']]) {
		for (const move of moves.split(' ')) not(/can't learn/, ou, species, dex.species.get(species).abilities[0], '', [move]);
	}
	not(/Kyogre is Uber in Rebalanced, which is above Rebalanced OU/, ou, 'Kyogre', 'Drizzle', '', stay);
	not(/Lugia is OUBL/, ou, 'Lugia', 'Multiscale', '', stay);
	legal('gen9rebalancedoubl', 'Lugia', 'Multiscale', '', stay);
	legal('gen9rebalancedubers', 'Kyogre', 'Drizzle', '', stay);
	legal('gen9rebalancedubers', 'Greendon', 'Solid Rock', '', ['greendonstrike']);
	not(/is AG/, 'gen9rebalancedubers', 'Meta Knight-Brawl', 'Sharpness', '', ['shuttleloop']);
	not(/Charizard-Mega-X is AG/, ou, 'Charizard', 'Blaze', 'Charizardite X', stay);
	legal('gen9rebalancedoumegas', 'Charizard', 'Blaze', 'Charizardite X', stay);
	not(/Kangaskhan-Mega is AG/, 'gen9rebalancedoumegas', 'Kangaskhan', 'Scrappy', 'Kangaskhanite', stay);
	legal('gen9rebalancedubersmegas', 'Kangaskhan', 'Scrappy', 'Kangaskhanite', stay);
	legal('gen9rebalancedubersmegas', 'Rayquaza', 'Air Lock', 'Rayquazite', stay);
	not(/can't learn Spikes/, ou, 'Quagsire', 'Unaware', '', ['spikes']);
	not(/can't learn Brutal Swing/, ou, 'Charizard', 'Blaze', '', ['brutalswing']);
	not(/can't have/, ou, 'Charizard', 'Solar Power', '', stay);
	not(/Soul Dew is banned/, ou, 'Latios', 'Levitate', 'Soul Dew', stay);
	not(/Sleep Moves Clause/, ou, 'Breloom', 'Technician', '', ['spore']);
	not(/Firium Z/, ou, 'Charizard', 'Blaze', 'Firium Z', stay);
	not(/Attract/, ou, 'Charizard', 'Blaze', '', ['attract']);
	not(/Tera Blast is banned/, 'gen9rebalancedouwithtera', 'Charizard', 'Blaze', '', ['terablast']);
	not(/Terapagos is banned/, 'gen9rebalancedouwithtera', 'Terapagos', 'Tera Shift', '', stay);
	not(/is banned in Rebalanced Monotype/, 'gen9rebalancedmonotype', 'Genesect-Burn', 'Download', 'Burn Drive', stay);
	const lc = { level: 5 };
	legal('gen9rebalancedlc', 'Bulbasaur', 'Overgrow', '', ['vinewhip'], lc);
	not(/Scyther is banned/, 'gen9rebalancedlc', 'Scyther', 'Technician', '', ['wingattack'], lc);
	// Each tier takes its own and refuses the one above it.
	const { tiers } = rules.data('rebalanced');
	const members = tier => tiers[tier].split(' ').map(id => dex.species.get(id)).filter(s => !s.battleOnly && !s.requiredItem);
	for (const [name, tier, above] of [['uu', 'UU', 'UUBL'], ['ru', 'RU', 'RUBL'], ['hu', 'HU', 'HUBL'], ['nu', 'NU', 'NUBL'], ['au', 'AU', 'AUBL'], ['pu', 'PU', 'PUBL'], ['zu', 'ZU', 'PU'], ['fu', 'FU', 'FUBL']]) {
		const id = `gen9rebalanced${name}`;
		for (const s of members(tier)) ok(!/which is above/.test(problems(id, s.name, s.abilities[0], '', stay)), `${s.name} plays in ${id}`);
		for (const s of members(above)) not(/which is above/, id, s.name, s.abilities[0], '', stay);
	}
	not(/Drizzle/, 'gen9rebalancedhu', 'Politoed', 'Drizzle', '', stay);
	ok(!/Drizzle/.test(problems('gen9rebalancedru', 'Politoed', 'Drizzle', '', stay)), 'Drizzle is out from HU down only');

	is(failed, [], 'who may play where');

	kit.now = 'nowhere else';
	for (const id of ['gen9ou', 'gen9rpou', 'gen9partnereverything', 'gen9nationaldex']) {
		const other = Dex.forFormat(id);
		is([other.abilities.get('heavykicks').exists, other.moves.get('stealthshards').exists, other.items.get('strikevest').exists, other.species.get('charizard').abilities.H === 'Levitate', !!other.moves.get('highjumpkick').flags.kick],
			[false, false, false, false, false], `${id} has none of it`);
	}
	is([plain.moves.get('ragefist').basePower, plain.conditions.get('frz').id], [50, 'frz'], 'and Showdown\'s ninth generation is as it was');
}
kit.done('Rebalanced');
