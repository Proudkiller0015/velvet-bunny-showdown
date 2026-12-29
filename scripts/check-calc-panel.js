'use strict';
/**
 * The calculator panel of a battle (Showdex) against real battles: its own way from what it knows of a battle
 * to a number, asked about the fights of scripts/check-calc.js.
 *
 *   PORT=8263 npm start       (a server of your own, beside it)
 *   node scripts/check-calc-panel.js [official|rp|fangames|gen6infinity ...] [--at=127.0.0.1:8263] [--of=300] [--seed=1] [--show=8]
 *       [--page=/other.html]  another client page, whose panel may calculate as it likes
 *
 * Two guests begin a battle in the ruleset's format, and a browser looks on until its panel has calculated
 * something. From then on that battle is what we say it is: for each fight the panel's own Pokemon, sides
 * and field are filled with what somebody who watches would see, and its own function is asked.
 */
const path = require('path');
const { TeamValidator, Teams, Dex } = require(path.join(__dirname, '..', 'node_modules', 'pokemon-showdown'));
const battle = require('./check-calc/battle');
const { make } = require('./check-calc/cases');
const { RULESETS } = require('./calc-engine/rulesets');
const browser = require('./check-calc/browser');
const { infoOf } = require('./check-calc');

const flags = Object.fromEntries(process.argv.slice(2).filter(arg => arg.startsWith('--')).map(arg => arg.slice(2).split('=')));
const asked = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
const AT = flags.at || '127.0.0.1:8263';
const wait = ms => new Promise(done => setTimeout(done, ms));

/** Somebody at our own server. */
class Guest {
	constructor(name) {
		this.name = name;
		this.said = [];
		this.socket = new WebSocket(`ws://${AT}/showdown/websocket`);
		this.socket.onmessage = async event => {
			let room = '';
			for (const line of String(event.data).split('\n')) {
				if (line[0] === '>') { room = line.slice(1).trim(); continue; }
				const [, what, ...rest] = line.split('|');
				if (what === 'challstr') {
					const body = new URLSearchParams({ act: 'getassertion', userid: name.toLowerCase(), challstr: rest.join('|') });
					const answer = await (await fetch(`http://${AT}/~~velvetbunny/action.php`, { method: 'POST', body })).text();
					this.say(`|/trn ${name},0,${answer.trim()}`);
				}
				if (what === 'updateuser' && rest[1] === '1') this.ready = true;
				if (what === 'popup') this.said.push(rest.join('|'));
				if (room.startsWith('battle-')) this.room = room;
			}
		};
	}
	say(text) { this.socket.send(text); }
}
async function until(what, seconds = 30) {
	for (let i = 0; i < seconds * 4; i++) { if (what()) return true; await wait(250); }
	return false;
}

/** The first Pokemon that may play there, with an attack. */
function teamFor(format) {
	const dex = Dex.forFormat(format);
	const validator = TeamValidator.get(format);
	const { gen } = dex;
	for (const species of dex.species.all()) {
		if (!species.exists || species.isMega || species.battleOnly || species.nfe || ['CAP', 'Future'].includes(species.isNonstandard) || species.num < 1) continue;
		const { learnset } = dex.species.getLearnsetData(species.id);
		for (const move of Object.keys(learnset || {}).filter(id => dex.moves.get(id).basePower > 60 && dex.moves.get(id).basePower < 100 && !dex.moves.get(id).flags.charge).slice(0, 4)) {
			const set = { name: '', species: species.name, item: '', ability: species.abilities[0], moves: [move], nature: 'Hardy', gender: species.gender || '', evs: { hp: 84, atk: 84, def: 84, spa: 84, spd: 84, spe: 84 }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, level: Dex.formats.getRuleTable(Dex.formats.get(format)).defaultLevel || 100 };
			if (gen < 9 || !validator.validateTeam([set])) if (!validator.validateTeam([{ ...set }])) return Teams.pack([set]);
		}
	}
	throw new Error(`nobody may play in ${format}`);
}

/** In the browser: the panel's answer to a fight. */
function ask(c, now, official) {
	const { state, pokemon: like } = window.velvetAbout;
	const battleOf = window.app.rooms[state.battleId].battle;
	const WEATHER = { sunnyday: 'Sun', raindance: 'Rain', sandstorm: 'Sand', hail: 'Hail', snowscape: 'Snow', desolateland: 'Harsh Sunshine', primordialsea: 'Heavy Rain', deltastream: 'Strong Winds' };
	const TERRAIN = { electricterrain: 'Electric', grassyterrain: 'Grassy', mistyterrain: 'Misty', psychicterrain: 'Psychic' };
	const SIDES = { reflect: 'isReflect', lightscreen: 'isLightScreen', auroraveil: 'isAuroraVeil', tailwind: 'isTailwind' };
	const OFF = ['Flash Fire', 'Minus', 'Plus', 'Unburden', 'Analytic', 'Stakeout', 'Electromorphosis'];
	const dex = window.VelvetShowdex.dexOf(state.format) || window.Dex.forGen(state.gen);
	const mon = (key, asked, seen) => {
		const species = dex.species.get(seen.species);
		const nothing = { hp: null, atk: null, def: null, spa: null, spd: null, spe: null };
		return {
			...like, calcdexId: `${like.calcdexId}${key}`, playerKey: key, source: 'server', speciesForme: seen.species, types: species.types.slice(), dirtyTypes: [], baseStats: { ...species.baseStats }, dirtyBaseStats: nothing, transformedForme: null, transformedBaseStats: null,
			level: seen.level, gender: seen.gender, ability: seen.ability, dirtyAbility: null, abilityToggled: ['Multiscale', 'Shadow Shield'].includes(seen.ability) ? seen.hp === seen.maxhp : ['Protosynthesis', 'Quark Drive'].includes(seen.ability) ? seen.volatiles.includes(seen.ability.toLowerCase().replace(' ', '')) : !OFF.includes(seen.ability),
			item: seen.item || null, dirtyItem: null, nature: asked.nature || 'Serious', evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ...asked.evs }, ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31, ...asked.ivs },
			hp: seen.hp, dirtyHp: null, maxhp: seen.maxhp, spreadStats: seen.stats, status: seen.status, dirtyStatus: null, boosts: { atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ...seen.boosts }, dirtyBoosts: {}, autoBoostMap: {},
			volatiles: Object.fromEntries(seen.volatiles.map(id => [id, [id]])), teraType: asked.tera && c.tera ? asked.tera : species.types[0], dirtyTeraType: null, terastallized: !!(asked.tera && c.tera && key === 'p1'),
			criticalHit: !!c.crit, moveOverrides: {}, moves: key === 'p1' ? [c.move] : [], useZ: false, useMax: false, boostedStat: null, dirtyBoostedStat: null, faintCounter: 0, toxicCounter: 0, stellarMoveMap: {},
		};
	};
	const player = (key, asked, seen) => {
		const side = { ...state[key].side, conditions: {}, isForesight: seen.volatiles.includes('foresight'), isHelpingHand: seen.volatiles.includes('helpinghand'), isCharge: seen.volatiles.includes('charge') };
		for (const [id, flag] of Object.entries(SIDES)) side[flag] = (asked.side || []).includes(id);
		return { ...state[key], sideid: key, active: true, selectionIndex: 0, activeIndices: [0], pokemon: [mon(key, asked, seen)], side };
	};
	const [me, foe] = now.seen;
	// Who has transformed goes by the other's stats but for its HP, and the panel knows that. (Beside each in a double battle is somebody plain.)
	const asWho = (own, other, seen) => {
		if (!seen.transformed) return own;
		const theirs = c.doubles ? {} : other;
		return { ...own, nature: theirs.nature, evs: { ...theirs.evs, hp: (own.evs || {}).hp || 0 }, ivs: { ...theirs.ivs, hp: (own.ivs || {}).hp === undefined ? 31 : own.ivs.hp } };
	};
	const as = {
		...state, gameType: c.doubles ? 'Doubles' : 'Singles', playerKey: 'p1', opponentKey: 'p2', p1: player('p1', asWho(c.attacker, c.defender, me), me), p2: player('p2', asWho(c.defender, c.attacker, foe), foe),
		field: { ...state.field, weather: WEATHER[now.weather] || null, terrain: TERRAIN[now.terrain] || null, dirtyWeather: null, dirtyTerrain: null, autoWeather: null, autoTerrain: null,
			isGravity: (c.rooms || []).includes('gravity'), isWonderRoom: (c.rooms || []).includes('wonderroom'), isMagicRoom: (c.rooms || []).includes('magicroom') },
	};
	const was = { weather: battleOf.weather, pseudoWeather: battleOf.pseudoWeather, one: battleOf.p1.sideConditions, two: battleOf.p2.sideConditions };
	battleOf.weather = now.weather;
	battleOf.pseudoWeather = [now.terrain && window.Dex.moves.get(now.terrain).exists ? window.Dex.moves.get(now.terrain).name : now.terrain, now.place].filter(Boolean).map(name => [name, 0, 0]);
	const conditions = asked => Object.fromEntries((asked.side || []).map(id => [id, [id, 1, 0, 0]]));
	battleOf.p1.sideConditions = conditions(c.attacker);
	battleOf.p2.sideConditions = conditions(c.defender);
	window.velvetResult = null;
	window.velvetError = null;
	let shown;
	try { shown = window.VelvetShowdex.matchup(as, c.move, { settings: null }); } finally { Object.assign(battleOf, { weather: was.weather, pseudoWeather: was.pseudoWeather }); battleOf.p1.sideConditions = was.one; battleOf.p2.sideConditions = was.two; }
	if (window.velvetError) throw window.velvetError;
	const result = window.velvetResult;
	if (!result) throw new Error('nothing was calculated');
	if (!official && !result.velvet) throw new Error('not by our rules');
	const { damage } = result;
	const list = Array.isArray(damage) ? damage : [damage];
	const hits = Array.isArray(list[0]) ? list : list.length === 16 ? [list] : list.map(hit => Array(16).fill(hit));
	return { hits: hits.length === 1 && !hits[0][15] ? [] : hits, words: shown.description && shown.description.raw };
}

async function look(ruleset, page) {
	const official = ruleset === 'official';
	const format = official ? 'gen9customgame' : battle.FORMATS[ruleset];
	const tag = Date.now() % 1e6;
	const two = [new Guest(`Calcone${tag}`), new Guest(`Calctwo${tag}`)];
	if (!await until(() => two.every(guest => guest.ready))) throw new Error(`nobody could log in at ${AT}`);
	const team = teamFor(format);
	for (const guest of two) guest.say(`|/utm ${team}`);
	await wait(500);
	two[0].say(`|/challenge ${two[1].name}, ${format}`);
	await wait(1500);
	two[1].say(`|/accept ${two[0].name}`);
	if (!await until(() => two[0].room)) throw new Error(`no battle: ${two.flatMap(guest => guest.said).join(' ')}`);
	const { room } = two[0];
	try {
		await page.send('Page.navigate', { url: `http://${AT}${flags.page || '/'}` });
		await page.until("!!(window.app && app.rooms['view-hellodex'] && app.rooms.lobby && window.VelvetShowdex)", 90);
		await page.wait(1500);
		await page.run(`void (() => { const { calculate } = VelvetShowdex; VelvetShowdex.calculate = function (calc, args, about) {
			window.velvetAbout = window.velvetAbout || about; try { return window.velvetResult = calculate.apply(this, arguments); } catch (error) { window.velvetError = error; throw error; } }; })()`);
		await page.run(`void app.joinRoom('${room}')`);
		await page.wait(3000);
		for (const choice of ['default', 'move 1', 'move 1']) {
			for (const guest of two) guest.say(`${room}|/choose ${choice}`);
			await page.wait(4000);
		}
		await page.until('!!window.velvetAbout', 60);
		if (!official && !flags.page) await page.until(`!!(window.VelvetEngine && VELVET_RULESETS.find(r => r.id === ${JSON.stringify(ruleset)}).ready)`, 60);

		const all = make(ruleset, battle.dexOf(ruleset), infoOf(ruleset), { seed: Number(flags.seed) || 1, size: 0.3 });
		const every = Math.max(1, Math.floor(all.length / (Number(flags.of) || 300)));
		const tally = { same: 0, of: 0 };
		let show = Number(flags.show || 8);
		for (const c of all.filter((_, i) => i % every === 0)) {
			const want = battle.ask(ruleset, c);
			if (want.skip) continue;
			tally.of++;
			let got;
			try { got = await page.run(`(${ask})(${JSON.stringify(c)}, ${JSON.stringify(battle.now(ruleset, c))}, ${official || !!flags.page})`); } catch (error) { got = { hits: [], error: error.message.split('\n')[0] }; }
			// Of two to five hits the panel takes a middling number, a player says how many: each hit has to be right.
			const some = Array.isArray(battle.dexOf(ruleset).moves.get(c.move).multihit) && got.hits.length > want.hits.length;
			const fine = !got.error && (want.hits.length === got.hits.length || ((want.out || some) && got.hits.length > want.hits.length)) && want.hits.every((rolls, i) => rolls.every((damage, j) => damage === null || damage === got.hits[i][j]));
			if (fine) tally.same++;
			else if (show-- > 0) console.log(`  ${c.about}:${c.name}: battle ${want.hits.map(h => `${h[0]}-${h[15]}`) || 'nothing'} panel ${got.error || got.hits.map(h => `${h[0]}-${h[15]}`) || 'nothing'} | ${got.words} | ${JSON.stringify(c)}`);
		}
		console.log(`${ruleset}: ${tally.same} of ${tally.of} as in a battle (${(100 * tally.same / tally.of).toFixed(2)}%)`);
	} finally {
		two[0].say(`${room}|/forfeit`);
		await wait(300);
		for (const guest of two) guest.socket.close();
	}
}

async function main() {
	const page = await browser.open({ port: Number(flags.port) || 18263, width: 1500, height: 950 });
	try {
		for (const ruleset of asked.length ? asked : ['official', ...Object.keys(RULESETS)]) await look(ruleset, page);
	} finally { await page.close(); }
}
main().then(() => process.exit(0), error => { console.error(error); process.exit(1); });
