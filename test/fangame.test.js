'use strict';
/**
 * Partner: Fangame (data/velvet/fangame.js): each fan game's own format in its own generation.
 *
 * The same questions to every game: who may play and who may not, whether the generation's rules hold, whether
 * every official Pokemon the game changes is the game's there and nobody else's anywhere else, in a battle
 * too, the bot's teams and a game of the bot against itself, the client's file, and that it all goes from memory again.
 * What only one game has is under CASES.
 *
 *   node test/fangame.test.js [game]
 */

const fs = require('fs');
const path = require('path');
const { Dex, Battle, TeamValidator, Teams, BattleStream, getPlayerStreams } = require('pokemon-showdown');
const fangame = require('pokemon-showdown/dist/data/velvet/fangame.js');
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const kit = require('./partner-kit');
const { ok, is, near } = kit;
const { TeamBuilder } = require('../src/teambuilder');
const { BattleAI } = require('../src/ai');
const { BattleState } = require('../src/battle');
const aiDex = require('../src/ai-dex');
const calcDex = require('../src/calc-dex');

const toID = Dex.toID;
const words = text => (text || '').split(' ').filter(Boolean);
const only = process.argv[2];
const SAMPLE = 25;

/** A team member in a format's own dex, its first ability and no EVs. */
let dex, id, format;
const mon = (species, moves = ['splash'], extra = {}) => ({
	name: '', species, item: '', ability: dex.species.get(species).abilities[0], moves, nature: 'Serious', level: 100, gender: dex.species.get(species).gender || '',
	evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, ...extra,
});
const battle = (mine, theirs, options = {}) => kit.battle(mine, theirs, { format: toID(format.name), ...options });
const turn = kit.turn;
/** One use of a move: the battle after it, its log, and the damage it did. */
const use = (mine, theirs, options = {}) => {
	const b = battle(mine, theirs, options);
	if (options.before) options.before(b);
	const log = turn(b, 'move 1', 'move 1');
	return { b, log, damage: b.dealt.filter(hit => hit.by === 'p1').reduce((sum, hit) => sum + hit.damage, 0), hits: b.dealt.filter(hit => hit.by === 'p1') };
};
const NONE = { ability: 'No Ability' };
const LIVE = { evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } };
/** What the format has against a set, or null. */
const refused = set => new TeamValidator(format).validateSet({ ...set, ...LIVE }, {});

/** What only this game has: name -> check. */
const CASES = {
	infinity: {
		'Pelipper brings rain': () => { const b = battle(mon('Pelipper', ['splash'], { ability: 'Drizzle' }), mon('Mew')); is(b.field.weather, 'raindance', 'Drizzle'); },
		'Hail and Snow Warning are snow': () => {
			const { b } = use(mon('Mew', ['hail'], NONE), mon('Snorlax', ['splash'], NONE));
			is([b.field.weather, b.foe.hp], ['snowscape', b.foe.maxhp], 'snow, and nobody is hurt');
			is(battle(mon('Abomasnow', ['splash'], { ability: 'Snow Warning' }), mon('Mew')).field.weather, 'snowscape', 'Snow Warning');
		},
		'Sky Drop is one turn and brings down': () => {
			const { b, damage } = use(mon('Aerodactyl', ['skydrop'], NONE), mon('Skarmory', ['splash'], NONE));
			ok(damage > 0 && b.foe.volatiles.smackdown && b.foe.isGrounded(), 'hit, and on the ground');
		},
		'Strength may raise Attack': () => is(use(mon('Machamp', ['strength'], NONE), mon('Snorlax', ['splash'], NONE), { lucky: true }).b.me.boosts.atk, 1, 'one stage'),
		'Wild Charge may paralyze': () => is(use(mon('Raichu', ['wildcharge'], NONE), mon('Snorlax', ['splash'], NONE), { lucky: true }).b.foe.status, 'par', 'paralysis'),
		'Living Prism': () => {
			const { b } = use(mon('Kecleodon', ['shadowball'], { ability: 'Living Prism' }), mon('Snorlax', ['splash'], NONE));
			is([b.me.getTypes(), b.foe.getTypes()], [['Ghost'], ['Normal']], 'Normal is immune to it: only its own type');
			const { b: c } = use(mon('Kecleodon', ['flamethrower'], { ability: 'Living Prism' }), mon('Snorlax', ['splash'], NONE));
			is([c.me.getTypes(), c.foe.getTypes()], [['Fire'], ['Fire']], 'both');
		},
		'Sizzle Slam': () => {
			const { b } = use(mon('Mew', ['sizzleslam'], NONE), mon('Snorlax', ['splash'], { ...NONE, item: 'Sitrus Berry' }));
			is([b.foe.status, b.foe.item], ['brn', ''], 'burned, and the Berry gone');
		},
		'Omni Howl': () => ok(use(mon('Mew', ['omnihowl'], NONE), mon('Snorlax', ['splash'], NONE)).damage > 0, 'it hits'),
		'Lucky Punch is Chansey-Egho\'s as well': () => {
			const item = dex.items.get('luckypunch');
			is([item.onModifyCritRatio(1, { baseSpecies: { name: 'Chansey-Egho' } }), item.onModifyCritRatio(1, { baseSpecies: { name: 'Mew' } }) || 1], [3, 1], 'two stages');
		},
		'no Mega Stones, every Gem': () => {
			ok(refused(mon('Charizard', ['flamethrower'], { item: 'Charizardite X' })), 'no Charizardite X');
			is(refused(mon('Garchomp', ['stoneedge'], { item: 'Rock Gem' })), null, 'Rock Gem');
		},
	},
};

/** What the generation itself asks for, and a later one would not. */
function mechanics() {
	const { gen } = dex;
	const effective = (type, on) => (dex.getImmunity(type, on) ? dex.getEffectiveness(type, on) : null);
	is([effective('Dark', ['Steel']), effective('Ghost', ['Steel'])], gen >= 6 ? [0, 0] : [-1, -1], 'Steel against Dark and Ghost');
	if (gen >= 6) is([effective('Dragon', ['Fairy']), effective('Fairy', ['Dragon'])], [null, 1], 'Fairy');
	// A critical hit is 1.5 times the damage since the sixth, and paralysis halves Speed since the seventh.
	const crit = lucky => use(mon('Mew', ['swift'], NONE), mon('Mew', ['splash'], NONE), { lucky }).damage;
	near(crit(true) / crit(false), gen >= 6 ? 1.5 : 2, 'a critical hit');
	const b = battle(mon('Mew', ['splash'], NONE), mon('Mew', ['splash'], NONE));
	const before = b.me.getStat('spe');
	b.me.setStatus('par');
	near(b.me.getActionSpeed() / before, gen >= 7 ? 0.5 : 0.25, 'paralysis');
	// Burn takes a sixteenth since the seventh, an eighth before.
	const c = battle(mon('Mew', ['splash'], NONE), mon('Mew', ['splash'], NONE));
	c.foe.setStatus('brn', c.me);
	turn(c);
	near((c.foe.maxhp - c.foe.hp) / c.foe.maxhp, gen >= 7 ? 1 / 16 : 1 / 8, 'a burn', 0.05);
	const { p1 } = b;
	is([!!p1.active[0].canTerastallize, !!p1.canDynamaxNow()], [false, false], 'no Terastallizing or Dynamaxing');
}

/** Who is in and who is not. */
function legality(data, rest) {
	const v = new TeamValidator(format);
	const { ruleTable } = v;
	const customs = new Set(words(data.customs));
	const members = [...customs, ...words(data.dex)].map(m => dex.species.get(m));
	const wrong = [];
	let legal = 0, banned = 0;
	for (const s of members) {
		if (!s.exists || s.isNonstandard) { wrong.push(`${s.name} is not there`); continue; }
		if (s.battleOnly || s.isMega || s.isPrimal || s.requiredItem || s.requiredMove) continue;
		const move = [...dex.species.getMovePool(s.id)].find(m => !dex.moves.get(m).isNonstandard && !ruleTable.isBanned(`move:${m}`));
		if (!move) { wrong.push(`${s.name} has no moves`); continue; }
		const ability = Object.values(s.abilities).find(a => !dex.abilities.get(a).isNonstandard && !ruleTable.isBanned(`ability:${toID(a)}`));
		const problems = v.validateSet(mon(s.name, [move], { ability, ...LIVE }), {});
		const out = ruleTable.isBannedSpecies(s);
		if (out ? !problems : problems) wrong.push(`${s.name} (${s.tier}): ${problems || 'allowed'}`);
		if (out) banned++; else legal++;
	}
	is(wrong.slice(0, 8), [], `${wrong.length} are wrong`);
	const there = new Set(members.map(s => s.id));
	const outside = Dex.mod('gen9partner').species.all().filter(s => (s.exists && (s.game || s.num > 0)) && !s.isCosmeticForme && !there.has(s.id) && !there.has(toID(s.baseSpecies)) && !s.battleOnly);
	const step = Math.max(1, Math.floor(outside.length / 150));
	const let_in = outside.filter((_, i) => i % step === 0).filter(s => !v.validateSet(mon(s.name, ['protect']), {})).map(s => s.name);
	is(let_in, [], 'who is not in the game is refused');
	rest.push(`${legal} legal, ${banned} banned, ${outside.length} others not in it`);
	return customs;
}

/** The official Pokemon, moves, abilities and items it changes: here, and only here. */
function changes(data, customs, rest) {
	const plain = Dex.forGen(dex.gen);
	const officials = Object.entries(data.species || {}).filter(([m]) => !customs.has(m));
	const FIELDS = ['types', 'baseStats', 'abilities', 'weightkg'];
	const changed = officials.filter(([m, row]) => FIELDS.some(f => row[f] && JSON.stringify(row[f]) !== JSON.stringify(plain.species.get(m)[f])));
	for (const [m, row] of officials) for (const f of FIELDS) if (row[f]) is({ ...dex.species.get(m)[f] }, { ...row[f] }, `${m}'s ${f}`);
	// A sample in a battle: its stats, types and ability there are the game's.
	const every = Math.max(1, Math.floor(changed.length / SAMPLE));
	const fought = changed.filter(([m], i) => i % every === 0 && !dex.species.get(m).battleOnly && !dex.species.get(m).requiredItem);
	for (const [m, row] of fought) {
		const s = dex.species.get(m);
		const ability = Object.values(row.abilities || s.abilities).pop();
		const b = battle(mon(s.name, ['splash'], { ability }), mon('Magikarp', ['splash'], NONE));
		is(b.me.species.name, s.name, 'itself');
		if (row.types && !/Forecast|Multitype|RKS|Protean|Mimicry/.test(ability)) is(b.me.getTypes(), [...row.types], `${m}'s types in battle`);
		if (row.baseStats) is(['atk', 'def', 'spa', 'spd', 'spe'].map(k => b.me.baseStoredStats[k]), ['atk', 'def', 'spa', 'spd', 'spe'].map(k => Math.floor((2 * row.baseStats[k] + 31) * b.me.level / 100) + 5), `${m}'s stats in battle`);
		is(toID(b.me.baseAbility), toID(ability), `${m}'s ability in battle`);
	}
	// Its new moves are learned, and those the game took are not.
	let learned = 0;
	for (const [m, [came, went]] of Object.entries(data.learnsets || {})) {
		if (customs.has(m) || learned > 400) continue;
		const { learnset } = dex.species.getLearnsetData(m);
		ok(words(came).every(move => learnset[move]) && words(went).every(move => !learnset[move]), `${m}'s moves`);
		learned++;
	}
	for (const [move, row] of Object.entries(data.moves || {})) for (const f of ['basePower', 'accuracy', 'pp', 'type', 'category']) if (f in row) is(dex.moves.get(move)[f], row[f], `${move}'s ${f}`);
	rest.push(`${changed.length} official Pokemon changed (${fought.length} of them fought), ${Object.keys(data.learnsets || {}).filter(m => !customs.has(m)).length} movepools`);
}

/** The client's file says the same (scripts/build-fangame.js). */
function client(data, customs) {
	const file = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'client', 'partner', `fangame-${id}.json`), 'utf8'));
	const head = {};
	new Function('window', fs.readFileSync(path.join(__dirname, '..', 'client', 'js', 'velvet-partner-data.js'), 'utf8'))(head);
	is([head.VelvetPartner.fan[toID(format.name)].mod, file.tiers], [fangame.modOf(id), Object.entries(data.tiers)], 'the client has its format and tiers');
	for (const [m, row] of Object.entries(data.species || {})) for (const f of ['types', 'baseStats', 'abilities']) if (row[f] && file.species[m] && file.species[m][f]) is(file.species[m][f], row[f], `the client's ${m}`);
	const known = new Set(Object.keys(file.species));
	is([...customs].filter(m => !known.has(m)), [], 'every custom Pokemon has its row');
	const ids = file.moveIds.split(' ');
	const pool = text => (text.match(/../g) || []).map(two => ids[parseInt(two, 36)]);
	for (const m of Object.keys(file.learnsets).filter((_, i) => i % 40 === 0)) {
		const { ruleTable } = new TeamValidator(format);
		is(pool(file.learnsets[m]), [...dex.species.getMovePool(m)].filter(move => !dex.moves.get(move).isNonstandard && !ruleTable.isBanned(`move:${move}`)).sort(), `the client's movepool of ${m}`);
	}
}

/** The bot: teams, a dex to think with, and a game against itself. */
async function bot(customs, rest) {
	const builder = new TeamBuilder();
	const v = new TeamValidator(format);
	const seen = new Set();
	const teams = [];
	for (let seed = 1; seed <= 8; seed++) {
		const packed = builder.build(format.id, seed * 7919);
		is(v.validateTeam(Teams.unpack(packed)), null, `team ${seed} is legal`);
		for (const set of Teams.unpack(packed)) seen.add(toID(set.species));
		teams.push(packed);
	}
	const own = [...seen].filter(s => customs.has(s) || customs.has(toID(dex.species.get(s).baseSpecies))).length;
	ok(own >= 4 && seen.size - own >= 4, `both kinds are in its teams (${own} of ${seen.size} custom)`);

	aiDex.use(format.id);
	const gen = calcDex.GENS.get(dex.gen);
	is([aiDex().currentMod, calcDex.Dex.forGen(9).currentMod, gen.num], [dex.currentMod, dex.currentMod, dex.gen], 'the AI thinks with its dex');
	for (const s of seen) is([...gen.species.get(s).types, ...Object.values(gen.species.get(s).baseStats)], [...dex.species.get(s).types, ...Object.values(dex.species.get(s).baseStats)], `${s} to the calculator`);
	aiDex.use('');
	ok(aiDex().currentMod !== dex.currentMod, 'and with the usual one again');

	const streams = getPlayerStreams(new BattleStream());
	const errors = [];
	let turns = 0, over = '';
	const play = async who => {
		const state = new BattleState(`battle-${format.id}-1`);
		state.myPlayer = who;
		const ai = new BattleAI({ difficulty: 'hard' });
		ai.setFormat(format.id);
		for await (const chunk of streams[who]) for (const line of chunk.split('\n')) {
			const parts = line.slice(1).split('|');
			if (parts[0] === 'error') errors.push(line);
			if (parts[0] === 'turn') turns = +parts[1];
			if (parts[0] === 'win' || parts[0] === 'tie') over = line;
			if (parts[0] !== 'request') { if (line.startsWith('|')) state.line(parts); continue; }
			const request = JSON.parse(parts.slice(1).join('|') || 'null');
			const choice = request && ai.decide(request, state);
			if (choice) void streams[who].write(choice);
		}
	};
	void streams.omniscient.write(`>start ${JSON.stringify({ formatid: format.id, seed: [1, 2, 3, 4] })}\n>player p1 ${JSON.stringify({ name: 'One', team: teams[0] })}\n>player p2 ${JSON.stringify({ name: 'Two', team: teams[1] })}`);
	await Promise.all([play('p1'), play('p2')]);
	is(errors, [], 'no choice of its is refused');
	ok(over, 'the game ends');
	rest.push(`8 teams of the bot, ${own} of ${seen.size} Pokemon custom; its game took ${turns} turns`);
	return builder;
}

(async () => {
	const games = Object.keys(fangame.GAMES).filter(game => !only || game === only);
	ok(games.length > 0, `no game ${only}`);
	const names = Dex.formats.all().map(f => f.name);
	for (id of games) {
		kit.now = id;
		format = Dex.formats.get(fangame.nameOf(id));
		is([format.exists, format.section, format.mod, format.rated, !!format.ladder, !!format.challengeShow, !!format.searchShow], [true, 'Fangames', fangame.modOf(id), false, false, true, false], 'its format, unranked, by challenge');
		is(names[names.indexOf(format.name) + 1], `[Gen 9] ${partner.GAMES[id].name}`, "directly above its game's own format");
		ok(!/partner/i.test(format.name + format.desc) && fangame.isFormat(`${format.id}@@@!Species Clause`) && aiDex.isPartner(format.id) && !partner.isFormat(format.id), 'a name of its own, custom rules or not');
		const plainBefore = JSON.stringify(['garchomp', 'pelipper', 'luxray', 'butterfree'].map(s => Dex.forGen(fangame.GAMES[id].gen).species.get(s)));
		dex = Dex.forFormat(format);
		is([dex.currentMod, dex.gen], [fangame.modOf(id), fangame.GAMES[id].gen], 'its mod and generation');
		const data = fangame.data(id);
		const rest = [];
		const customs = legality(data, rest);
		mechanics();
		changes(data, customs, rest);
		for (const [what, check] of Object.entries(CASES[id] || {})) { kit.now = `${id}: ${what}`; check(); }
		kit.now = id;
		client(data, customs);
		const builder = await bot(customs, rest);
		is(JSON.stringify(['garchomp', 'pelipper', 'luxray', 'butterfree'].map(s => Dex.forGen(fangame.GAMES[id].gen).species.get(s))), plainBefore, 'the generation itself is as it was');
		ok(fangame.loaded().includes(id) && aiDex.knowsPartner(), 'in memory');
		aiDex.forgetPartner(builder);
		ok(!fangame.loaded().includes(id), 'and let go of');
		console.log(`  ${format.name}: ${rest.join('; ')}`);
	}
	console.log(`fangame: ${kit.n} checks passed`);
	process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
