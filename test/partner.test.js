'use strict';
/**
 * The partner server's Pokemon (data/velvet/partner.js), as their source gives them, legal in
 * the Partner section's formats and in nothing else, with every ability and move of theirs working.
 *
 *   node test/partner.test.js
 *
 * What holds for every fan game is asked of all of them. The abilities and moves here are those of the
 * Aevian forms; another game's are in partner-<game>.test.js.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { Dex, Battle, BattleStream, getPlayerStreams, Teams, TeamValidator, PRNG } = require('pokemon-showdown');
const { RandomPlayerAI } = require('pokemon-showdown/dist/sim/tools/random-player-ai');

const FORMAT = 'gen9allfangames';
const GAME = 'gen9rejuvenationreborn';
const partner = require('pokemon-showdown/dist/data/velvet/partner.js');
const sources = Object.fromEntries(Object.keys(partner.GAMES).map(game => [game, JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'art', 'partner', `${game}.json`), 'utf8'))]));
const source = sources.rejuvenationreborn;
const dex = Dex.forFormat(FORMAT);
const REJUV = partner.GAMES.rejuvenationreborn.name;
/** Moves the clauses refuse. */
const BARRED = ['doubleteam', 'minimize', 'fissure', 'horndrill', 'guillotine', 'sheercold', 'acupressure'];
/** The abilities the clauses refuse. */
const EVASIVE = ['Sand Veil', 'Snow Cloak'];
const OWN = require('pokemon-showdown/dist/data/velvet/partner-rejuvenationreborn.js');
const IDS = Object.values(sources).flatMap(s => Object.keys(s.pokedex));

let n = 0;
const ok = (cond, what) => { assert.ok(cond, what); n++; };
const same = (a, b, what) => { assert.deepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), what); n++; };
const step = what => console.log(`  ${what}`);

const mon = (species, moves, extra = {}) => ({
	name: '', species, item: '', ability: dex.species.get(species).abilities[0], moves, nature: 'Serious', level: 100,
	evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, ...extra,
});
const wall = (moves = ['Splash'], extra = {}) => mon('Blissey', moves, { ability: 'Healer', evs: { hp: 252, def: 252, spd: 0, atk: 0, spa: 0, spe: 0 }, nature: 'Bold', ...extra });
const battle = (mine, theirs, { doubles = false, seed = [1, 2, 3, 4] } = {}) => {
	const format = doubles ? Object.assign(Object.create(Dex.formats.get(FORMAT)), { gameType: 'doubles' }) : Dex.formats.get(FORMAT);
	const b = new Battle({ format, formatid: format.id, seed });
	b.setPlayer('p1', { team: mine });
	b.setPlayer('p2', { team: theirs });
	b.choose('p1', 'team 123456'.slice(0, 5 + mine.length));
	b.choose('p2', 'team 123456'.slice(0, 5 + theirs.length));
	return b;
};
const turn = (b, p1, p2) => {
	const from = b.log.length;
	assert.ok(b.choose('p1', p1), `p1 ${p1}: ${b.p1.choice.error}`);
	assert.ok(b.choose('p2', p2), `p2 ${p2}: ${b.p2.choice.error}`);
	return b.log.slice(from).join('\n');
};
/** Every value an event handed on in a battle, as [move or effect id, before, after]. */
const watch = (b, event) => {
	const seen = [];
	const run = b.runEvent.bind(b);
	b.runEvent = function (name, target, src, effect, relay, ...rest) {
		const out = run(name, target, src, effect, relay, ...rest);
		if (name === event) seen.push([effect && effect.id, relay, out]);
		return out;
	};
	return seen;
};
/** The base power a move's own callback gives, p1's active Pokemon against p2's. */
const power = (b, id) => {
	const move = b.dex.getActiveMove(id);
	return move.basePowerCallback.call(b, b.p1.active[0], b.p2.active[0], move);
};

// ---- The data is the source's.
{
	same([...partner.SPECIES, ...partner.FORMES].sort(), [...IDS].sort(), 'the same ones as in the sources');
	for (const [game, source] of Object.entries(sources)) for (const id of Object.keys(source.pokedex)) {
		const { name } = partner.GAMES[game];
		const from = source.pokedex[id];
		const s = dex.species.get(id);
		ok(s.exists && s.name === from.name && s.game === game && s.tier === name && s.natDexTier === s.tier && !s.isNonstandard, `${from.name} exists, under its game`);
		same(s.types, from.types, `${id}: types`);
		same(s.baseStats, from.baseStats, `${id}: stats`);
		same(Object.values(s.abilities).map(Dex.toID), Object.values(from.abilities).map(Dex.toID), `${id}: abilities`);
		same([s.heightm, s.weightkg, s.eggGroups], [from.heightm, from.weightkg, from.eggGroups], `${id}: size and egg groups`);
		for (const a of Object.values(s.abilities)) ok(dex.abilities.get(a).exists && !dex.abilities.get(a).isNonstandard, `${id}: ${a} exists`);
		const learnset = source.learnsets[id] || (id === 'unfezantaevianf' ? source.learnsets.unfezantaevian : null);
		if (s.battleOnly || !learnset) {
			if (!s.battleOnly) { ok(dex.species.get(s.changesFrom).exists && dex.species.getMovePool(id, true).size, `${id} learns what ${s.changesFrom} does`); continue; }
			ok(!learnset && partner.FORMES.includes(id), `${id}: battle-only, no learnset of its own`);
		} else {
			// A fan game's own Pokemon learns the same moves, but as the ninth generation does (import-partner.js).
			const mine = dex.species.getLearnsetData(id).learnset;
			if (s.num > 0 && Object.values(learnset).flat().some(how => how[0] === '9')) same(mine, learnset, `${id}: learnset`);
			else ok(Object.keys(mine).length >= Object.keys(learnset).length - 1 && Object.values(mine).flat().every(how => /^9[A-RT-Z]/.test(how)), `${id}: learnset`);
			for (const m of Object.keys(mine)) ok(dex.moves.get(m).exists, `${id}: ${m} exists`);
		}
		if (s.baseSpecies !== s.name) ok(dex.species.get(s.baseSpecies).otherFormes.includes(s.name) && dex.species.get(s.baseSpecies).num === s.num, `${s.baseSpecies} lists ${s.name}`);
		else ok(s.num < 0, `${id} is a Pokemon of its own, with a number to match`);
		if (s.prevo) ok(dex.species.get(s.prevo).evos.includes(s.name), `${s.prevo} evolves into ${s.name}`);
	}
	const rows = key => Object.assign({}, ...Object.values(sources).map(s => s[key]));
	const theirMoves = rows('moves');
	const theirAbilities = rows('abilities');
	// What a game's file says it has otherwise than the source: these keys of a move, or all of it.
	const differs = Object.assign({}, ...Object.keys(partner.GAMES).map(game => require(`pokemon-showdown/dist/data/velvet/partner-${game}.js`).DIFFERS));
	for (const id of partner.MOVE_IDS) {
		if (differs[id] === true) { ok(!theirMoves[id] && dex.moves.get(id).desc, `${id}: they have no entry`); continue; }
		const but = key => (differs[id] || []).includes(key);
		const from = theirMoves[id];
		const m = dex.moves.get(id);
		// Theirs has another move's row under this name; the manual's is the one Florges-Reborn learns.
		const row = id === 'cauterize' ? { type: 'Fire', category: 'Special', basePower: 90, accuracy: 100, pp: 15, priority: 0, target: 'normal' } : from;
		for (const key of ['type', 'category', 'basePower', 'accuracy', 'pp', 'priority', 'target']) ok(but(key) || m[key] === row[key], `${id}: ${key} ${m[key]} is ${row[key]}`);
		if (id === 'cauterize') continue;
		if (!but('flags')) same(m.flags, from.flags, `${id}: flags`);
		for (const key of ['drain', 'recoil', 'multihit', 'critRatio']) if (from[key]) same(m[key], from[key], `${id}: ${key}`);
		if (from.secondary && !but('secondary')) same(m.secondary, from.secondary, `${id}: secondary`);
	}
	// (An ability the source names on a Pokemon but has no row for: null.)
	for (const id of partner.ABILITY_IDS) ok((!theirAbilities[id] || dex.abilities.get(id).name === theirAbilities[id].name.trim()) && dex.abilities.get(id).shortDesc, `${id}: name and text`);
	for (const [table, ids] of [['Moves', partner.MOVE_IDS], ['Abilities', partner.ABILITY_IDS], ['Items', partner.ITEM_IDS]]) {
		const taken = new Set();
		for (const d of [Dex.mod('gen9rp'), dex]) for (const [id, row] of Object.entries(d.data[table])) if (!ids.includes(id)) taken.add(row.num);
		for (const id of ids) {
			ok(!taken.has(dex.data[table][id].num), `${id}: its number is nobody else's, another fan game's neither`);
			taken.add(dex.data[table][id].num);
		}
	}
	// A packed team is read with the official dex: a name of theirs that is short for an official one would
	// be lost there. partner.js puts the one that is right again.
	const ids = [...IDS, ...partner.MOVE_IDS, ...partner.ABILITY_IDS, ...partner.ITEM_IDS];
	const short = ['wildfire', 'stonesurge']; // for G-Max Wildfire and G-Max Stonesurge
	same(ids.filter(id => Dex.getAlias(id)), short, 'an official name is short for none of them but these moves');
	same(ids.filter(id => dex.getAlias(id)), [], 'and here not for those either');
	for (const id of short) {
		const s = partner.SPECIES.map(one => dex.species.get(one)).find(one => (dex.species.getLearnsetData(one.id).learnset || {})[id]);
		const set = { ...mon(s.name, [dex.moves.get(id).name]), evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } };
		same(TeamValidator.get(partner.formatId(s.game)).validateTeam(Teams.unpack(Teams.pack([set]))), null, `a packed team keeps ${s.name}'s ${id}`);
	}
	// The fan games' own types: in this dex, and in no other.
	for (const [name, { takes, given }] of Object.entries(partner.TYPES)) {
		const type = dex.types.get(name);
		ok(type.exists && type.name === name && !dex.types.names().includes(name), `${name} exists, and is not one to be picked at random`);
		for (const d of [Dex, Dex.mod('gen9rp'), Dex.forFormat('gen9nationaldex')]) ok(!d.types.get(name).exists && d.types.all().every(t => t.damageTaken[name] === undefined), `no ${name} in ${d.currentMod}`);
		const how = code => [0, 1, -1, 0][code || 0];
		for (const official of Dex.types.names()) {
			ok(dex.getEffectiveness(official, name) === how(takes[official]) && dex.getImmunity(official, name) === (takes[official] !== 3), `${official} against ${name}`);
			ok(dex.getEffectiveness(name, official) === how(given[official]) && dex.getImmunity(name, official) === (given[official] !== 3), `${name} against ${official}`);
			for (const other of Dex.types.names()) ok(dex.getEffectiveness(official, other) === Dex.getEffectiveness(official, other), `${official} against ${other}, as ever`);
		}
		// The AI's calculator has it too.
		require('../src/velvet-pkmn').patchPkmnData();
		const { Generations } = require('@pkmn/data');
		const types = new Generations(require('@pkmn/dex').Dex).get(9).types;
		for (const official of Dex.types.names()) {
			if (official === 'Stellar') continue;
			ok(types.get(official).effectiveness[name] === [1, 2, 0.5, 0][takes[official] || 0] && types.get(name).effectiveness[official] === [1, 2, 0.5, 0][given[official] || 0], `the calculator: ${official} and ${name}`);
		}
	}
	step(`data: ${IDS.length} species; stats, types, abilities, learnsets and moves are the source's`);
}

// ---- What the client is given is the same (scripts/build-partner.js was run after the last change).
{
	const fs = require('fs');
	const path = require('path');
	const client = path.join(__dirname, '..', 'client');
	const head = {};
	new Function('window', fs.readFileSync(path.join(client, 'js', 'velvet-partner-data.js'), 'utf8'))(head);
	const { formats, games, was } = head.VelvetPartner;
	same(was, partner.OLD_IDS, 'the client knows the old ids');
	same(formats, Object.fromEntries([['', ''], ...Object.keys(partner.GAMES).map(g => [g, g])].map(([g, v]) => [partner.formatId(g), v]).concat(partner.FIELDS_FORMATS.map(id => [id, '']))), 'the client knows the formats');
	same(Object.keys(games), Object.keys(partner.GAMES), 'and the games');
	const pictures = !/PICTURES = window\.VELVET_PARTNER_PICTURES \|\| ''/.test(fs.readFileSync(path.join(client, 'js', 'velvet-partner.js'), 'utf8'));
	const sent = {};
	for (const game of Object.keys(games)) {
		const data = JSON.parse(fs.readFileSync(path.join(client, 'partner', `${game}.json`), 'utf8'));
		const learnsets = JSON.parse(fs.readFileSync(path.join(client, 'partner', `${game}-learnsets.json`), 'utf8'));
		for (const [id, s] of Object.entries(data.species)) {
			sent[id] = true;
			const mine = dex.species.get(id);
			same([s.name, s.types, s.baseStats, s.abilities, s.game], [mine.name, mine.types, mine.baseStats, mine.abilities, game], `the client's ${id}`);
			if (dex.species.getLearnsetData(id).learnset) same(learnsets[id].split(/[ |]/).filter(Boolean).sort(), Object.keys(dex.species.getLearnsetData(id).learnset).sort(), `the client's learnset of ${id}`);
			// While this server serves them itself.
			if (!pictures) for (const [file] of data.art[id].slice(0, 2)) ok(fs.existsSync(path.join(client, 'sprites', 'partner', file)), `${file} is here`);
		}
		for (const [id, m] of Object.entries(data.moves)) same([m.type, m.basePower, m.desc], [dex.moves.get(id).type, dex.moves.get(id).basePower, dex.moves.get(id).desc], `the client's ${id}`);
		for (const id of games[game].move) ok(data.moves[id] && data.anims[id], `${id} is there and animated`);
	}
	same(Object.keys(sent).sort(), [...IDS].sort(), 'the client is given all of them');
	step('the client: the same Pokemon, learnsets and moves');
}

// ---- Its game's format takes them and nothing else; Everything takes the official ones too.
for (const [game, id] of [...Object.keys(partner.GAMES).map(g => [g, partner.formatId(g)]), ['', FORMAT]]) {
	const validator = TeamValidator.get(id);
	const members = game ? partner.speciesOf(game) : partner.SPECIES;
	for (const id of members) {
		const s = dex.species.get(id);
		const learned = dex.species.getLearnsetData(id).learnset;
		const moves = [...dex.species.getMovePool(id, true)].filter(m => !BARRED.includes(m) && (!learned || learned[m])).slice(0, 4);
		const legal = Object.values(s.abilities).find(a => !EVASIVE.includes(a)) || s.abilities[0]; // Pufluff has no other
		const problems = validator.validateTeam([mon(s.name, moves, { item: s.requiredItem || '', evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 }, gender: s.gender, ability: s.id === 'budewaevian' ? 'Technician' : legal })]);
		ok(!problems, `${s.name} is legal: ${problems}`);
	}
	step(`${id}: all ${members.length} that can be picked are legal`);
	for (const other of game ? partner.SPECIES : []) {
		if (members.includes(other)) continue;
		const s = dex.species.get(other);
		assert.ok(validator.validateTeam([{ ...mon(s.name, ['protect']), evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } }]).some(p => p.includes(`${s.name} is not from ${partner.GAMES[game].name}`)), `${id} refuses ${s.name}`);
	}
	n++;
	// What the clauses refuse was left out above; that, and nothing else, is what is wrong with it.
	for (const move of BARRED) {
		const who = members.map(m => dex.species.get(m)).find(s => (dex.species.getLearnsetData(s.id).learnset || {})[move] && !Object.values(s.abilities).some(a => EVASIVE.includes(a)));
		if (!who) continue;
		const why = validator.validateTeam([mon(who.name, [move], { item: who.requiredItem || '', gender: who.gender, evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } })]);
		ok(why && why.length && why.every(p => /clause|banned/i.test(p) && p.includes(dex.moves.get(move).name)), `${id}: ${who.name}'s ${move} is refused by a clause alone: ${why}`);
	}
	if (id !== GAME && id !== FORMAT) continue;
	const team = [mon('Gyarados-Aevian', ['Magma Drift', 'Dragon Dance']), mon('Parasect-Aevian', ['Stacking Shot']), mon('Bronzong-Aevian', ['Mirror Beam']),
		mon('Golisopod-Aevian', ['Earthquake'], { item: 'Golisopite-A' })];
	const officials = [mon('Pikachu', ['Thunderbolt'], { ability: 'Static' }), mon('Tapu Lele', ['Moonblast'])];
	if (id === FORMAT) team.push(...officials);
	for (const set of team) set.evs.hp = 4;
	const problems = validator.validateTeam(team);
	ok(!problems, `a team of them: ${problems}`);
	const refused = (set, what) => ok(validator.validateTeam([{ ...set, evs: { ...set.evs, hp: 4 } }]), what);
	if (id === GAME) for (const set of officials) refused(set, `${set.species}, an official one`);
	refused(mon('Golisopod-Aevian-Mega', ['Earthquake']), 'a Mega without its stone');
	refused(mon('Gastrodon-Aevian-East', ['Surf'], { ability: 'Sticky Hold' }), "not the official form's ability");
	refused(mon('Gliscor', ['Earthquake'], { ability: 'Sand Veil' }), 'an ability of the Evasion Abilities Clause');
	refused(mon('Makuro', ['Protect'], { ability: 'Pressure' }), 'an RP Pokemon');
	refused(mon('Reimu Hakurei', ['Protect'], { ability: 'Pressure' }), 'a Touhou Pokemon');
	// The learnset is their own, not the official form's.
	const official = Object.keys(Dex.species.getLearnsetData('gastrodon').learnset).find(m => !dex.species.getMovePool('gastrodonaevianeast', true).has(m));
	refused(mon('Gastrodon-Aevian-East', [official]), `not the official form's moves (${official})`);
	step(`${id}: wrong sets are not`);
}

// ---- One format for each game with a Pokemon, and Everything, in a section of their own.
{
	const section = Dex.formats.all().filter(f => f.mod === partner.MOD.id);
	ok(section.every(f => f.section === 'Fangames'), 'the section');
	same(section.map(f => f.name), [...Object.values(partner.GAMES).map(g => `[Gen 9] ${g.name}`), '[Gen 9] All Fangames', '[Gen 9] Fields', '[Gen 9] Fields Doubles', '[Gen 9] Fields Free-For-All', '[Gen 9] Random Crest', '[Gen 9] Fields Mix and Mega'], 'the formats');
	const [everything, ...fields] = section.slice(-6);
	same([section[0].id, everything.id, ...fields.map(f => f.id)], [GAME, FORMAT, ...partner.FIELDS_FORMATS.filter(partner.isFormat)], 'their ids');
	// They were "[Gen 9] Partner: Vega" for a day: replays and teams of then are read by the name of now.
	same(Object.values(partner.OLD_IDS).sort(), section.slice(0, -4).map(f => f.id).sort(), 'an old id for each of that day');
	for (const [old, id] of Object.entries(partner.OLD_IDS)) {
		ok(partner.isFormat(old) && Dex.toID(partner.nameNow(old)) === id && partner.nameNow(id) === id && !Dex.formats.get(old).exists, `${old} is ${id} now`);
	}
	same([partner.nameNow('[Gen 9] Partner: Vega'), partner.nameNow('[Gen 9] OU')], ['[Gen 9] Vega', '[Gen 9] OU'], 'by name, and no other');
	ok(partner.isFormat('gen9vega@@@!Species Clause'), 'custom rules or not');
	ok(!/partner/i.test(JSON.stringify(section.map(f => [f.name, f.section, f.desc]))), 'and no player reads "Partner"');
	const under = partner.formats({ infinity: [{ name: '[Gen 6] Infinity OU' }] }).map(f => f.name);
	same(under[under.indexOf('[Gen 9] Infinity') - 1], '[Gen 6] Infinity OU', "a fan game's own OU goes directly above");
	for (const format of section) {
		const ranked = format.gameType !== 'freeforall';
		ok(!!format.rated === ranked && !!format.searchShow === ranked && (format.ladder !== false) === ranked && format.challengeShow, `${format.name}: ${ranked ? 'on the ladder' : 'by challenge only, unrated'}`);
	}
	// A game's format refuses another's Pokemon and stones: Gyarados-Aevian as if it were a Misc one.
	for (const game of Object.keys(partner.GAMES)) ok(!partner.speciesOf(game).length === !!partner.GAMES[game].megasOnly, `${game}: megasOnly if it has no Pokemon of its own, and only then`);
	for (const game of Object.keys(partner.GAMES)) ok([...partner.SPECIES, ...partner.MEGAS].some(id => dex.species.get(id).game === game), `${game} has a Pokemon`);
	const { misc } = partner.GAMES;
	partner.GAMES.misc = { name: 'Misc' };
	const rule = function (set, at = section[0]) { return at.onValidateSet.call({ ...this, format: at }, set, at, {}, {}) || []; };
	const as = game => ({ dex: { species: { get: name => ({ ...dex.species.get(name), game }) }, items: { get: name => dex.items.get(name) }, abilities: { get: name => dex.abilities.get(name) } } });
	const set = { species: 'Gyarados-Aevian', item: '' };
	same(rule.call({ dex }, set), [], 'its own are fine');
	const why = name => [`${name} is not from Rejuvenation / Reborn: only that game's Pokémon are legal here. All Fangames takes them all.`];
	same(rule.call({ dex }, { species: 'Golisopod-Aevian', item: 'Golisopite-A' }), [], 'its own stones too');
	same(rule.call({ dex }, { species: 'Gyarados', item: '' }), why('Gyarados'), 'an official one is not');
	same(rule.call({ dex }, { species: 'Gyarados', item: '' }, everything), [], 'but is in Everything');
	same(rule.call(as('misc'), set), why('Gyarados-Aevian'), "another game's is not");
	same(rule.call(as('misc'), set, everything), [], 'but is in Everything');
	if (misc) partner.GAMES.misc = misc; else delete partner.GAMES.misc;
}

// ---- The server's player brings a team of the game's own Pokemon to the game's own format.
{
	const { TeamBuilder } = require('../src/teambuilder');
	const builder = new TeamBuilder();
	for (const game of Object.keys(partner.GAMES)) {
		const id = partner.formatId(game);
		const seen = new Set();
		for (let i = 0; i < 12; i++) {
			const team = Teams.unpack(builder.build(id, (i + 1) * 2654435761 >>> 0));
			const problems = TeamValidator.get(id).validateTeam(team);
			ok(team.length === (partner.GAMES[game].size || 6) && !problems, `${id}: bot team ${i + 1} is full and legal: ${problems}`);
			for (const set of team) {
				// (Of a game of Megas alone: an official one that has a Mega there.)
				ok(partner.draw(game).includes(Dex.toID(set.species)), `${set.species} is from ${id}`);
				seen.add(set.species);
			}
		}
		ok(seen.size >= Math.min(15, partner.draw(game).length), `${id}: and not the same ones every time (${seen.size})`);
		step(`the bot's teams in ${id}: 12, all legal, ${seen.size} different Pokemon`);
	}
}

// ---- Every other format refuses them. (--quick leaves this and the generated teams out.)
const quick = process.argv.includes('--quick');
if (!quick) {
	const NAMES = Object.fromEntries(Object.values(sources).flatMap(s => Object.values(s.pokedex)).map(s => [Dex.toID(s.name), s.name]));
	let count = 0;
	let customs = 0;
	const theirOwn = {}; // another mod's own Pokemon by the name of one of these
	for (const other of Dex.formats.all()) {
		// (The fan games' own formats have their game's: test/fangame.test.js.)
		if (other.effectType !== 'Format' || other.mod === partner.MOD.id || other.fanGame) continue;
		const known = Dex.forFormat(other);
		const unknown = IDS.filter(id => {
			const row = known.species.get(NAMES[id]);
			if (!row.exists) return true;
			assert.ok(!row.game && known.currentMod !== 'gen9partner', `${other.name} has never heard of ${id}`);
			(theirOwn[known.currentMod] ||= new Set()).add(id);
			return false;
		});
		n++;
		if (other.team) continue; // no team of yours: the generated ones are below
		const v = TeamValidator.get(other);
		for (const id of unknown) {
			const set = { ...mon(NAMES[id], ['protect']), evs: { hp: 4, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 } };
			const problems = v.validateSet(set, {});
			assert.ok(problems && problems.length, `${other.name} refuses ${id}`);
		}
		n++;
		if (/customgame/.test(other.id)) customs++;
		count++;
	}
	same(Object.fromEntries(Object.entries(theirOwn).map(([mod, ids]) => [mod, [...ids]])), { chatbats: ['typhlosionmega'] }, 'and only ChatBats has one of its own by the same name');
	for (const [table, ids] of [['Moves', partner.MOVE_IDS], ['Abilities', partner.ABILITY_IDS], ['Items', partner.ITEM_IDS]]) {
		for (const d of [Dex, Dex.mod('gen9rp')]) for (const id of ids) ok(!d.data[table][id], `${id} is not in ${d.currentMod}`);
	}
	step(`refused by the other ${count} formats that take a team (${customs} Custom Games among them)`);
}
if (!quick) {
	const all = new Set(IDS);
	let teams = 0;
	for (const id of ['gen9randombattle', 'gen9rprandombattle']) {
		const format = Dex.formats.get(id);
		ok(format.exists && format.team, `${id} generates its teams`);
		const generator = Teams.getGenerator(format, [5, 6, 7, 8]);
		for (let i = 0; i < 1000; i++) {
			for (const set of generator.getTeam()) assert.ok(!all.has(Dex.toID(set.species || set.name)), `${id} generated ${set.species}`);
			teams++;
		}
		n++;
	}
	step(`none in ${teams} generated teams`);
}

// ---- Abilities.
{
	// Resuscitation: a knockout, then the Zombie form at full HP, statused no more, boosts kept, and it still moves.
	const b = battle([mon('Parasect-Aevian', ['Swords Dance', 'Protect', 'Scratch']), mon('Chansey', ['Splash'])],
		[mon('Garchomp', ['Toxic', 'Fire Blast', 'Splash', 'Dragon Claw'], { ability: 'Sand Veil', nature: 'Naive', evs: { hp: 0, atk: 252, def: 0, spa: 252, spd: 0, spe: 252 } })]);
	const me = b.p1.pokemon[0];
	me.setBoost({ atk: 2 });
	me.setStatus('psn');
	me.sethp(1);
	const log = turn(b, 'move 3', 'move 4');
	ok(/\|-damage\|p1a: Parasect\|0 fnt/.test(log) && /ability: Resuscitation/.test(log), `knocked out\n${log}`);
	ok(/\|detailschange\|p1a: Parasect\|Parasect-Aevian-Z/.test(log) && !/\|faint\|p1a/.test(log), 'it turns instead of fainting');
	ok(me.species.id === 'parasectaevianz' && !me.fainted && b.p1.pokemonLeft === 2, 'the Zombie form, still counted');
	ok(me.maxhp === 221 && me.hp === me.maxhp, `at full HP (${me.hp}/${me.maxhp})`);
	ok(!me.status && me.boosts.atk === 2, 'status cured, boosts kept');
	ok(/\|move\|p1a: Parasect\|Scratch/.test(log), 'and it still moved');
	// Switch out and back: still a zombie. The second faint is real.
	turn(b, 'switch 2', 'move 3');
	turn(b, 'switch 2', 'move 3');
	ok(b.p1.active[0].species.id === 'parasectaevianz', 'still the Zombie form after a switch');
	me.sethp(1);
	const second = turn(b, 'move 3', 'move 4');
	ok(/\|faint\|p1a: Parasect/.test(second) && me.fainted, 'the second time it faints');
}
{
	// By any means: poison at the end of the turn, and its last Pokemon.
	const b = battle([mon('Paras-Aevian', ['Splash'])], [mon('Salamence', ['Splash'], { ability: 'Moxie' })]);
	const me = b.p1.pokemon[0];
	me.setStatus('psn');
	// A Poison type cannot be: written in.
	me.status = 'psn';
	me.statusState = b.initEffectState({ id: 'psn', target: me });
	me.sethp(1);
	turn(b, 'move 1', 'move 1');
	ok(me.species.id === 'parasaevianz' && !b.ended && me.hp === me.maxhp, 'poison: revived, and the battle goes on');
	// Nobody's Moxie is paid, and a second hit does not touch the Zombie form.
	const c = battle([mon('Paras-Aevian', ['Splash'])], [mon('Salamence', ['Splash', 'Dual Wingbeat'], { ability: 'Moxie' })]);
	const it = c.p1.pokemon[0];
	it.sethp(1);
	const log = turn(c, 'move 1', 'move 2');
	ok(it.species.id === 'parasaevianz' && c.p2.active[0].boosts.atk === 0, 'Moxie gets nothing for a faint that never happened');
	ok(log.includes('|-hitcount|p1a: Paras|1') && it.hp === it.maxhp, 'the second hit does not touch the Zombie form');
	it.sethp(1);
	turn(c, 'move 1', 'move 2');
	ok(c.ended, 'the real faint ends it');
}
{
	const b = battle([mon('Bronzong-Aevian', ['Mirror Beam', 'Reflect Type', 'Splash'])],
		[mon('Gyarados', ['Splash', 'Surf'], { ability: 'Intimidate' }), mon('Dragapult', ['Splash', 'Dragon Claw'], { ability: 'Infiltrator' }), mon('Breloom', ['Splash'], { ability: 'Technician' })]);
	const me = b.p1.active[0];
	ok(b.log.some(l => l === '|-start|p1a: Bronzong|typechange|Steel/Water/Flying|[from] ability: Reflector'), 'Reflector says what it took');
	same(me.getTypes(), ['Steel', 'Water', 'Flying'], "Steel and the foe's types");
	const surf = b.dex.getActiveMove('surf');
	ok(me.runEffectiveness(surf) === -1, `Water into Steel/Water/Flying: resisted (${me.runEffectiveness(surf)})`);
	ok(!me.runImmunity('Ground'), 'and its immunities come with it');
	// Mirror Beam: Water, Flying or Steel into Breloom - Flying is four times effective.
	turn(b, 'move 3', 'switch 3');
	ok(/\|-supereffective\|p2a: Breloom/.test(turn(b, 'move 1', 'move 1')), 'Mirror Beam picks Flying into Breloom');
	const alive = b.p2.pokemon.find(p => p.species.id === 'dragapult');
	// Breloom may have fainted to it: Dragapult comes in either way.
	const slot = `switch ${b.p2.pokemon.indexOf(alive) + 1}`;
	if (b.requestState === 'switch') b.choose('p2', slot); else turn(b, 'move 3', slot);
	ok(/typechange/.test(turn(b, 'move 2', 'move 1')), 'Reflect Type');
	same(me.getTypes(), ['Steel', 'Dragon', 'Ghost'], 'Reflect Type sets Reflector off again, on the new target');
	const claw = b.dex.getActiveMove('dragonclaw');
	ok(me.runEffectiveness(claw) === -2, `Dragon into Steel/Dragon/Ghost: resisted by Steel and by the mirror (${me.runEffectiveness(claw)})`);
	ok(me.runEffectiveness(b.dex.getActiveMove('shadowball')) === -1, 'Ghost, mirrored: resisted');
	ok(/\|-supereffective\|p2a: Dragapult/.test(turn(b, 'move 1', 'move 1')), 'Mirror Beam picks a mirrored type into Dragapult');
	const plain = battle([mon('Magearna', ['Mirror Beam'])], [wall()]);
	const m = plain.dex.getActiveMove('mirrorbeam');
	plain.singleEvent('ModifyType', m, null, plain.p1.active[0], plain.p2.active[0], m, m);
	ok(m.type === 'Steel', 'Mirror Beam is Steel without Reflector');
}
{
	const b = battle([mon('Kommo-o-Aevian', ['Dragon Claw', 'Poison Jab'], { ability: 'Inexorable' })], [wall()]);
	const seen = watch(b, 'BasePower');
	const foe = b.p2.active[0];
	turn(b, 'move 1', 'move 1');
	turn(b, 'move 2', 'move 1');
	foe.setBoost({ spe: 6 });
	turn(b, 'move 1', 'move 1');
	same(seen.map(s => s[2]), [b.modify(80, 1.3), 80, 80], 'Inexorable: 1.3x to Dragon, and only when it moves first');
}
{
	// Memory Leak and Sworn Duty need an ally.
	const b = battle([mon('Glimmora-Aevian', ['Autotomize', 'Splash']), mon('Chansey', ['Decorate', 'Splash']), mon('Sneasler-Aevian', ['Splash'], { ability: 'Sworn Duty' })],
		[wall(), mon('Chansey', ['Splash'])], { doubles: true });
	turn(b, 'move 1, move 2', 'move 1, move 1');
	ok(b.p1.active[0].boosts.spe === 2 && b.p1.active[1].boosts.spe === 2, 'Memory Leak shares Autotomize');
	turn(b, 'move 2, move 1 -1', 'move 1, move 1');
	ok(b.p1.active[0].boosts.atk === 2 && b.p1.active[1].boosts.atk === 0, "but not what the ally's Decorate gave it");
	const glimmora = b.p1.active[0];
	glimmora.sethp(10);
	turn(b, 'move 2, switch 3', 'move 1, move 1');
	ok(glimmora.hp === 10 + Math.floor(glimmora.maxhp / 4), `Sworn Duty heals the ally a quarter (${glimmora.hp}/${glimmora.maxhp})`);
	const single = battle([mon('Glimmora-Aevian', ['Autotomize'])], [wall()]);
	turn(single, 'move 1', 'move 1');
	ok(single.p1.active[0].boosts.spe === 2, 'Memory Leak: nothing odd in singles');
}
{
	// Megas, by their own stones; Defragment reads the foe's better attacking stat.
	const b = battle([mon('Glimmora-Aevian', ['Injection', 'Splash'], { item: 'Glimmoranite-A' })], [mon('Garchomp', ['Splash'], { ability: 'Rough Skin' })]);
	const log = turn(b, 'move 2 mega', 'move 1');
	const me = b.p1.active[0];
	ok(/\|-mega\|p1a: Glimmora\|Glimmora\|Glimmoranite-A/.test(log) && me.species.id === 'glimmoraaevianmega' && me.ability === 'defragment', 'Glimmora-Aevian Mega Evolves with the Glimmoranite-A');
	ok(me.boosts.def === 1 && me.boosts.spd === 0, 'Defragment: Defense against a physical foe');
	const gengar = () => [mon('Gengar', ['Splash'], { ability: 'Cursed Body' })];
	const golisopod = battle([mon('Golisopod-Aevian', ['Splash'], { item: 'Golisopite-A' })], gengar());
	turn(golisopod, 'move 1 mega', 'move 1');
	ok(golisopod.p1.active[0].species.id === 'golisopodaevianmega' && golisopod.p1.active[0].ability === 'skilllink', 'Golisopod-Aevian Mega Evolves with the Golisopite-A');
	const spd = battle([mon('Glimmora-Aevian', ['Splash'], { item: 'Glimmoranite-A' })], gengar());
	turn(spd, 'move 1 mega', 'move 1');
	ok(spd.p1.active[0].boosts.spd === 1 && spd.p1.active[0].boosts.def === 0, 'Defragment: Sp. Def against a special one');
	for (const [species, item] of [['Gyarados-Aevian', 'Gyaradosite'], ['Ampharos-Aevian', 'Ampharosite'], ['Glalie-Aevian', 'Glalitite'], ['Golisopod', 'Golisopite-A']]) {
		const c = battle([mon(species, ['Splash'], { item })], [wall()]);
		ok(!c.p1.active[0].canMegaEvo, `${species} does not Mega Evolve with the ${item}`);
	}
	const usual = battle([mon('Gyarados', ['Splash'], { item: 'Gyaradosite' })], [wall()]);
	ok(usual.p1.active[0].canMegaEvo === 'Gyarados-Mega', 'the official ones still do with theirs');
}
{
	for (const [species, own, stat, weather, type, other] of [['Solrock-Fusion', 'Solar Idol', 'atk', 'Sunny Day', 'Fire', 'spa'], ['Lunatone-Fusion', 'Lunar Idol', 'spa', 'Hail', 'Ice', 'atk']]) {
		const b = battle([mon(species, ['Splash'])], [mon('Garchomp', ['Earthquake', weather, 'Splash'], { ability: 'Rough Skin' })]);
		const me = b.p1.active[0];
		const foe = b.p2.active[0];
		const log = turn(b, 'move 1', 'move 1');
		ok(/\|-immune\|p1a/.test(log) && me.hp === me.maxhp, `${own}: immune to Ground`);
		const calc = (s, t) => b.runEvent(`Modify${s === 'atk' ? 'Atk' : 'SpA'}`, me, foe, Object.assign(b.dex.getActiveMove('tackle'), { type: t }), me.storedStats[s]) / me.storedStats[s];
		const near = (x, y) => Math.abs(x - y) < 0.01;
		ok(calc(stat, 'Normal') === 1, 'nothing without its weather');
		ok(near(calc(stat, type), 1.5) && near(calc(other, type), 1.5), `${own}: ${type} 1.5x`);
		turn(b, 'move 1', 'move 2');
		ok(near(calc(stat, 'Normal'), 1.5) && calc(other, 'Normal') === 1, `${own}: 1.5x ${stat} in its weather, and only that stat`);
		ok(near(calc(stat, type), 2.25), 'both together');
		b.field.addPseudoWeather('gravity', me);
		ok(me.isGrounded() === true, 'Gravity brings it down');
	}
	const breaker = battle([mon('Solrock-Fusion', ['Splash'])], [mon('Excadrill', ['Earthquake'], { ability: 'Mold Breaker' })]);
	ok(/\|-supereffective\|p1a/.test(turn(breaker, 'move 1', 'move 1')), 'Mold Breaker goes through, as through Levitate');
}
{
	const b = battle([mon('Florges-Reborn', ['Splash', 'Cauterize']), mon('Chansey', ['Soft-Boiled', 'Splash'])], [wall(), mon('Chansey', ['Splash'])], { doubles: true });
	const [florges, ally] = b.p1.active;
	ally.sethp(1);
	turn(b, 'move 1, move 1', 'move 1, move 1');
	const want = Math.min(ally.maxhp - 1, b.modify(ally.maxhp / 2, 1.2));
	ok(Math.abs(ally.hp - 1 - want) <= 2, `Invigorate: the ally's Soft-Boiled heals 1.2x (${ally.hp - 1}, half is ${ally.maxhp / 2})`);
	ally.sethp(1);
	turn(b, 'move 2 -2, move 2', 'move 1, move 1');
	ok(Math.abs(ally.hp - 1 - want) <= 2, `Cauterize heals an ally by half, here 1.2x (${ally.hp - 1})`);
	const foe = b.p2.active[0];
	turn(b, 'move 2 1, move 2', 'move 1, move 1');
	ok(foe.hp < foe.maxhp && florges.hp === florges.maxhp, 'and hits a foe');
}
step(`abilities: all ${REJUV} has`);

// ---- Moves.
{
	const b = battle([mon('Breloom-Aevian', ['Irritation', 'Wake-Up Shock', 'Stacking Shot', 'Splash'], { ability: 'Tough Claws' })], [mon('Cresselia', ['Splash'])]);
	const foe = b.p2.active[0];
	ok(power(b, 'irritation') === 60 && power(b, 'wakeupshock') === 80, 'plain power');
	foe.setStatus('tox');
	ok(power(b, 'irritation') === 120, 'Irritation doubles on a status');
	foe.cureStatus();
	foe.setStatus('slp');
	foe.statusState.time = 5;
	ok(power(b, 'wakeupshock') === 160, 'Wake-Up Shock doubles on a sleeper');
	ok(/\|-curestatus\|p2a: Cresselia\|slp/.test(turn(b, 'move 2', 'move 1')) && !foe.status, 'and wakes it');
	const seen = watch(b, 'BasePower');
	for (let i = 0; i < 4; i++) {
		foe.sethp(foe.maxhp);
		turn(b, 'move 3', 'move 1');
	}
	foe.sethp(foe.maxhp);
	turn(b, 'move 4', 'move 1');
	turn(b, 'move 3', 'move 1');
	same(seen.map(s => s[1]), [40, 80, 160, 160, 40], 'Stacking Shot: 40, 80, 160, 160, and 40 after a turn without it');
}
{
	const b = battle([mon('Milotic-Aevian', ['Deluge'], { ability: 'Merciless' })], [wall(['Tackle', 'Splash'])]);
	const seen = watch(b, 'BasePower');
	const log = turn(b, 'move 1', 'move 1');
	turn(b, 'move 1', 'move 2');
	const deluge = seen.filter(s => s[0] === 'deluge').map(s => s[1]);
	ok(log.indexOf('|move|p2a: Blissey|Tackle') < log.indexOf('|move|p1a: Milotic|Deluge'), 'Deluge goes last');
	same(deluge, [120, 60], 'and doubles only if the target hit first');
}
{
	// Arenite Wall: only in a sandstorm, half of what is super effective, gone to Brick Break.
	const b = battle([mon('Palossand-Aevian-Rocky', ['Arenite Wall', 'Splash'])], [mon('Hippowdon', ['Crunch', 'Brick Break', 'Splash', 'Sandstorm'], { ability: 'Sand Force' })]);
	const me = b.p1.active[0];
	const foe = b.p2.active[0];
	ok(/\|-fail\|p1a/.test(turn(b, 'move 1', 'move 3')) && !b.p1.sideConditions['arenitewall'], 'Arenite Wall fails with no sandstorm');
	turn(b, 'move 2', 'move 4');
	const factor = (moveid, crit) => {
		const move = b.dex.getActiveMove(moveid);
		const data = me.getMoveHitData(move);
		data.typeMod = me.runEffectiveness(move);
		data.crit = !!crit;
		return b.runEvent('ModifyDamage', foe, me, move, 200);
	};
	const before = [factor('crunch'), factor('tackle')];
	ok(/\|-sidestart\|p1: [^|]*\|move: Arenite Wall/.test(turn(b, 'move 1', 'move 3')), 'up in a sandstorm');
	same([factor('crunch'), factor('crunch', true), factor('tackle')], [before[0] / 2, before[0] / 2, before[1]], 'halves super effective hits, critical ones too, and nothing else');
	ok(b.p1.sideConditions['arenitewall'].duration === 4, 'five turns');
	// Brick Break cannot hit a Ghost: a normal type takes its place behind the wall.
	b.actions.useMove('defog', foe, { target: me });
	ok(!b.p1.sideConditions['arenitewall'] && !b.p2.sideConditions['arenitewall'], 'Defog takes it down');
	b.p1.addSideCondition('arenitewall', me);
	ok(b.p1.sideConditions['arenitewall'].duration === 5, 'five turns');
	b.actions.useMove('courtchange', foe, { target: me });
	ok(!b.p1.sideConditions['arenitewall'] && b.p2.sideConditions['arenitewall'].target === b.p2, 'Court Change hands it over');
	b.singleEvent('Start', b.dex.abilities.get('screencleaner'), {}, foe);
	ok(!b.p2.sideConditions['arenitewall'], 'Screen Cleaner sweeps it');
	me.setItem('lightclay');
	b.p1.addSideCondition('arenitewall', me);
	ok(b.p1.sideConditions['arenitewall'].duration === 8, 'eight with Light Clay');
	for (const [name, moveid] of [['Brick Break', 'brickbreak'], ['Psychic Fangs', 'psychicfangs'], ['Raging Bull', 'ragingbull']]) {
		const c = battle([mon('Snorlax', ['Splash'], { ability: 'Gluttony' })], [mon('Mew', [name], { ability: 'Synchronize' })]);
		c.p1.addSideCondition('arenitewall', c.p1.active[0]);
		c.p1.active[0].setItem('');
		if (moveid === 'ragingbull') c.actions.useMove(moveid, c.p2.active[0], { target: c.p1.active[0] }); else turn(c, 'move 1', 'move 1');
		ok(!c.p1.sideConditions['arenitewall'], `${name} breaks it`);
	}
}
{
	// Vile Assault catches a foe on its way out, at its own power.
	const b = battle([mon('Kommo-o-Aevian', ['Vile Assault'])], [wall(), mon('Chansey', ['Splash'])]);
	const seen = watch(b, 'BasePower');
	const log = turn(b, 'move 1', 'switch 2');
	ok(log.includes('Vile Assault|p2a: Blissey') && log.indexOf('Vile Assault') < log.indexOf('|switch|p2a: Chansey'), 'Vile Assault hits before the switch');
	ok((log.match(/\|move\|p1a/g) || []).length === 1 && seen[0][1] === 90, 'once, at 90');
	ok((turn(b, 'move 1', 'move 1').match(/\|move\|p1a/g) || []).length === 1, 'and once when nobody leaves');
	// A Parasect-Aevian caught leaving turns, then leaves.
	const c = battle([mon('Kommo-o-Aevian', ['Vile Assault'])], [mon('Parasect-Aevian', ['Splash']), mon('Chansey', ['Splash'])]);
	const it = c.p2.pokemon[0];
	it.sethp(1);
	turn(c, 'move 1', 'switch 2');
	ok(it.species.id === 'parasectaevianz' && !it.fainted && it.hp > 0 && c.p2.active[0].species.id === 'chansey', 'caught leaving, Resuscitation works and the switch goes on');
}
{
	const b = battle([mon('Lapras-Aevian', ['Magma Drift'], { ability: 'Solid Rock' })], [mon('Garchomp', ['Dive'], { ability: 'Rough Skin' })]);
	const seen = watch(b, 'ModifyDamage');
	const log = turn(b, 'move 1', 'move 1');
	ok(!/\|-miss/.test(log) && seen.some(s => Math.abs(s[2] / s[1] - 2) < 0.05), `Magma Drift reaches a target under water, twice as hard\n${log}`);
}
{
	// Every one of them used in a battle: it runs, says its name, and what it always does happens.
	const always = {
		quicksilverspear: b => b.p2.active[0].boosts.spe === -1,
		hexingslash: b => b.log.some(l => l.startsWith('|-heal|p1a') && l.includes('[from] drain')),
		injection: b => b.log.some(l => l.startsWith('|-heal|p1a') && l.includes('[from] drain')),
		radiantclaw: b => b.log.some(l => l.startsWith('|-damage|p1a') && l.includes('[from] Recoil')),
		mudbarrage: b => b.log.some(l => /^\|-hitcount\|p2a: Mew\|[2-5]/.test(l)),
	};
	const chance = {
		poisonsweep: b => b.p2.active[0].boosts.spe === -1, slashandburn: b => b.p2.active[0].status === 'brn', hexingslash: b => b.p2.active[0].status === 'psn',
		etherealtempest: b => b.p2.active[0].status === 'par', solarflare: b => b.p1.active[0].boosts.atk === 1, hoarfrostmoon: b => b.p1.active[0].boosts.spa === 1,
	};
	for (const id of Object.keys(OWN.MOVES)) {
		const move = dex.moves.get(id);
		let hit = false;
		let rare = !chance[id];
		for (let i = 1; i < 150 && !(hit && rare); i++) {
			const b = battle([mon('Ampharos-Aevian', [move.name], { ability: 'Filter' })], [mon('Mew', ['Splash'], { ability: 'Own Tempo', evs: { hp: 252, atk: 0, def: 252, spa: 0, spd: 252, spe: 0 } })], { seed: [i, 2, 3, 4] });
			b.p1.active[0].sethp(100);
			const log = turn(b, 'move 1', 'move 1');
			ok(log.includes(`|move|p1a: Ampharos|${move.name}|`), `${move.name} is used`);
			if (move.category === 'Status') { hit = true; continue; }
			if (/\|-miss\|/.test(log)) continue;
			hit = true;
			ok(b.p2.active[0].hp < b.p2.active[0].maxhp, `${move.name} does damage`);
			if (always[id]) ok(always[id](b), `${move.name}: its effect\n${log}`);
			if (chance[id] && chance[id](b)) rare = true;
		}
		ok(hit && rare, `${move.name}: hits, and its secondary effect turns up`);
	}
}
step(`moves: all ${Object.keys(OWN.MOVES).length}`);

// ---- Whole battles, played at random.
(async () => {
	const prng = new PRNG([9, 28, 12, 26]);
	const team = () => {
		const left = [...partner.SPECIES, ...partner.MEGAS];
		const out = [];
		const seen = new Set();
		while (out.length < 6) {
			// A Mega as the Pokemon it comes from, with its stone.
			const drawn = dex.species.get(left.splice(prng.random(left.length), 1)[0]);
			const s = dex.species.get(drawn.battleOnly || drawn.name);
			if (seen.has(s.num)) continue;
			seen.add(s.num);
			const pool = [...dex.species.getMovePool(s.id, true)].filter(m => !BARRED.includes(m));
			// (Its own moves alone: an official Pokemon it evolved from has egg and event moves that exclude each other.)
			const learned = s.game && dex.species.getLearnsetData(s.id).learnset;
			if (learned) pool.splice(0, pool.length, ...pool.filter(m => learned[m]));
			// (An official Pokemon's TMs go together; its egg moves might not.)
			if (!s.game) pool.splice(0, pool.length, ...pool.filter(m => (dex.species.getLearnsetData(dex.toID(s.baseSpecies)).learnset[m] || []).some(from => /^\dM/.test(from))));
			// Their own moves first: they are what is on trial.
			const own = pool.filter(m => partner.MOVE_IDS.includes(m));
			const moves = new Set();
			while (moves.size < Math.min(4, pool.length)) moves.add(moves.size < 2 && own.length > moves.size ? own[prng.random(own.length)] : pool[prng.random(pool.length)]);
			const abilities = Object.values(s.abilities).filter((a, _, all) => !EVASIVE.includes(a) || all.length === 1);
			const item = drawn.requiredItem || 'Leftovers';
			out.push(mon(s.name, [...moves], { ability: abilities[prng.random(abilities.length)], item, gender: s.gender, evs: { hp: 252, atk: 0, def: 0, spa: 0, spd: 4, spe: 252 } }));
		}
		return out;
	};
	const played = new Set();
	let turns = 0;
	for (let i = 0; i < 20; i++) {
		const teams = [team(), team()];
		for (const t of teams) {
			const problems = TeamValidator.get(FORMAT).validateTeam(t.map(s => ({ ...s, evs: { ...s.evs } })));
			ok(!problems, `a random team of them is legal: ${problems}`);
			for (const s of t) if (dex.species.get(s.species).game) played.add(s.species);
		}
		const streams = getPlayerStreams(new BattleStream());
		const players = [new RandomPlayerAI(streams.p1, { seed: [i, 1, 1, 1], mega: 0.9 }), new RandomPlayerAI(streams.p2, { seed: [i, 2, 2, 2], mega: 0.9 })];
		for (const p of players) void p.start();
		void streams.omniscient.write(`>start ${JSON.stringify({ formatid: FORMAT, seed: [i, 3, 3, 3] })}\n>player p1 ${JSON.stringify({ name: 'A', team: Teams.pack(teams[0]) })}\n>player p2 ${JSON.stringify({ name: 'B', team: Teams.pack(teams[1]) })}`);
		let log = '';
		for await (const chunk of streams.omniscient) {
			log += `${chunk}\n`;
			if (/^\|(win\||tie$)/m.test(chunk)) break;
		}
		ok(/^\|(win\||tie$)/m.test(log), `battle ${i + 1} finished`);
		// (NaN as it is written: Nanorepair is an ability.)
		const wrong = log.split('\n').find(line => /\|bigerror|undefined|\[object/i.test(line) || /NaN/.test(line));
		assert.ok(!wrong, `battle ${i + 1}: a clean log\n${wrong}`);
		turns += (log.match(/^\|turn\|/gm) || []).length;
	}
	step(`20 battles to the end, ${turns} turns, ${played.size} of the ${partner.SPECIES.length} in them`);

	// The server's player against itself in the game's own format: it knows the Pokemon it brings.
	const { BattleAI } = require('../src/ai');
	const { BattleState } = require('../src/battle');
	const { TeamBuilder } = require('../src/teambuilder');
	const aiDex = require('../src/ai-dex');
	ok(!aiDex().species.get('gyaradosaevian').exists, 'the AI reads none of it before a Partner battle');
	const builder = new TeamBuilder();
	// What the AI and its calculator say to every official and RP name, and to every name short for one.
	const { Dex: pkmn } = require('@pkmn/dex');
	const rp = Dex.mod('gen9rp');
	const TABLES = [['species', 'Pokedex'], ['moves', 'Moves'], ['abilities', 'Abilities'], ['items', 'Items']];
	const asked = TABLES.map(([key, table]) => [key, [...new Set([...Object.keys(rp.data[table]), ...Object.keys(rp.data.Aliases || {}), ...(rp.loadAliases ? rp.loadAliases().keys() : [])])]]);
	const answers = () => Object.fromEntries(asked.flatMap(([key, ids]) => ids.flatMap(id => [[`ai ${key} ${id}`, aiDex()[key].get(id).id], [`calculator ${key} ${id}`, pkmn[key].get(id).id]])));
	const before = answers();
	let aiTurns = 0;
	let own = 0;
	const battles = Object.keys(partner.GAMES).flatMap(game => (game === 'rejuvenationreborn' ? [game, game] : [game]));
	for (let i = 0; i < battles.length; i++) {
		const GAME = partner.formatId(battles[i]);
		const streams = getPlayerStreams(new BattleStream());
		const ai = { p1: new BattleAI({ difficulty: 'champion' }), p2: new BattleAI({ difficulty: 'champion' }) };
		for (const player of Object.values(ai)) player.setFormat(Dex.formats.get(GAME).name);
		const teams = [0, 1].map(k => builder.build(GAME, (10 * i + k + 3) * 2654435761 >>> 0));
		void streams.omniscient.write(`>start ${JSON.stringify({ formatid: GAME, seed: [i, 4, 4, 4] })}\n>player p1 ${JSON.stringify({ name: 'A', team: teams[0] })}\n>player p2 ${JSON.stringify({ name: 'B', team: teams[1] })}`);
		await Promise.all(['p1', 'p2'].map(async who => {
			const state = new BattleState('x');
			state.myPlayer = who;
			for await (const chunk of streams[who]) {
				for (const line of chunk.split('\n')) {
					if (!line.startsWith('|')) continue;
					const parts = line.slice(1).split('|');
					if (parts[0] === 'request' && parts[1]) {
						const choice = ai[who].decide(JSON.parse(parts.slice(1).join('|')), state);
						if (choice) void streams[who].write(choice);
					}
					assert.ok(parts[0] !== 'error' || /nothing to choose/i.test(line), `the AI's choice was refused: ${line}`);
					if (who === 'p1' && parts[0] === 'turn') aiTurns++;
					if (who === 'p1' && parts[0] === 'move' && partner.MOVE_IDS.includes(Dex.toID(parts[2]))) own++;
					state.line(parts);
				}
			}
		}));
		n++;
	}
	ok(aiDex().species.get('gyaradosaevian').exists && !aiDex().species.get('nosuchmon').exists, 'and knows them after one');
	ok(own > 0, 'and uses their moves');
	{
		// Those same names mean the same to it now, but for the ones a fan game has in full.
		const after = answers();
		const changed = Object.keys(before).filter(key => before[key] !== after[key]);
		const theirs = new Set([...partner.MOVE_IDS, ...partner.ABILITY_IDS, ...partner.ITEM_IDS, ...IDS]);
		assert.ok(changed.every(key => theirs.has(key.split(' ')[2])), `an official name means something else: ${changed}`);
		ok(Object.keys(before).length > 10000 && changed.every(key => !Object.hasOwn(rp.data.Moves, key.split(' ')[2]) && !Object.hasOwn(rp.data.Pokedex, key.split(' ')[2])), 'none of them official');
		step(`an RP battle beside it asks as before: ${Object.keys(before).length} names, ${changed.length} changed (${[...new Set(changed.map(key => key.split(' ')[2]))]})`);
	}
	step(`${battles.length} battles of the server's player against itself, ${aiTurns} turns, ${own} of their own moves used`);

	// ---- When nobody plays them they are let go of, and the next one to ask finds them again.
	{
		const on = battle([mon('Gyarados-Aevian', ['magmadrift'])], [wall()]);
		const files = [];
		const { readFileSync } = fs;
		fs.readFileSync = function (file, ...rest) { if (/partner-[a-z]+\.json$/.test(file)) files.push(path.basename(file)); return readFileSync.call(this, file, ...rest); };
		ok(partner.loaded() && aiDex.knowsPartner(), 'in memory while they are played');
		aiDex.forgetPartner(builder);
		ok(!partner.loaded() && !aiDex.knowsPartner() && ![...builder.formats.keys()].some(partner.isFormat), 'gone after');
		ok(aiDex().species.get('pikachu').exists && !aiDex().species.get('gyaradosaevian').exists, 'what is left is the RP dex');
		turn(on, 'move 1', 'move 1');
		ok(on.p2.active[0].hp < on.p2.active[0].maxhp, 'a battle still on goes on');
		const again = Dex.forFormat(FORMAT);
		ok(again !== dex && again.species.get('Gyarados').otherFormes.includes('Gyarados-Aevian'), 'a new dex, with their names');
		ok(!files.includes('partner-rejuvenationreborn.json'), 'and without their data');
		same(again.species.get('gyaradosaevian').baseStats, dex.species.get('gyaradosaevian').baseStats, 'which comes when it is asked for');
		same(files.filter(f => f === 'partner-rejuvenationreborn.json').length, 1, 'read once');
		same(again.species.getLearnsetData('gyaradosaevian').learnset, dex.species.getLearnsetData('gyaradosaevian').learnset, 'the learnset too');
		ok(TeamValidator.get(GAME).validateTeam(Teams.unpack(builder.build(GAME, 99))) === null, 'and the bot builds again');
		fs.readFileSync = readFileSync;
		ok(partner.isFormat('[Gen 9] All Fangames') && !partner.isFormat('gen9partnersincrime') && !partner.isFormat('gen9ou'), 'its formats and no others');
		const draws = [0, 1, 2].map(k => partner.draw('', k).filter(id => partner.SPECIES.includes(id)).length);
		ok(draws.every(k => k > 0 && k <= 200), `the bot looks at up to 200 of them for Everything (${draws})`);
		step('let go of when nobody plays them, and back when asked for');
	}
	console.log(`partner: ${n} checks passed`);
	process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
