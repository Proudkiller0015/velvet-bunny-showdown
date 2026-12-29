'use strict';
/**
 * The calculator's page itself, in a real browser: its own buttons and menus are set to a fight, and the
 * number on it is held against a real battle of the server's.
 *
 *   node scripts/check-calc-page.js [rp|fangames|gen6infinity ...] [--of=200] [--name=Technician] [--seed=1] [--port=8263]
 *
 * scripts/check-calc.js asks the calculation about everything; this asks whether the page asks it right.
 */
const battle = require('./check-calc/battle');
const { make } = require('./check-calc/cases');
const { RULESETS } = require('./calc-engine/rulesets');
const browser = require('./check-calc/browser');
const { infoOf } = require('./check-calc');

const flags = Object.fromEntries(process.argv.slice(2).filter(arg => arg.startsWith('--')).map(arg => arg.slice(2).split('=')));
const asked = process.argv.slice(2).filter(arg => !arg.startsWith('--'));

/** In the page: puts a fight into its controls as a player would, and reads the damage off it. */
function fill(c, own) {
	const $ = window.jQuery;
	const STATUS = { brn: 'Burned', psn: 'Poisoned', tox: 'Badly Poisoned', par: 'Paralyzed', slp: 'Asleep', frz: 'Frozen' };
	const SHORT = { hp: 'hp', atk: 'at', def: 'df', spa: 'sa', spd: 'sd', spe: 'sp' };
	const SIDES = { reflect: 'reflect', lightscreen: 'lightScreen', auroraveil: 'auroraVeil', tailwind: 'tailwind' };
	const ON = { charge: 'charge', foresight: 'foresight', helpinghand: 'helpingHand' };
	const WEATHER = { sunnyday: 'sun', raindance: 'rain', sandstorm: 'sand', snowscape: 'snow', desolateland: 'harsh-sunshine', primordialsea: 'heavy-rain', deltastream: 'strong-winds', ...(window.gen < 9 ? { hail: 'hail' } : {}) };
	const TERRAIN = { electricterrain: 'electric', grassyterrain: 'grassy', mistyterrain: 'misty', psychicterrain: 'psychic' };
	const set = (box, value) => {
		box.val(value);
		if (box.val() !== value) throw new Error(`the page has no ${value}`);
		box.change();
	};
	const press = (id, on = true) => {
		const button = $(`#${id}`);
		if (!button.length) throw new Error(`the page has no button ${id}`);
		if (button.prop('checked') !== on) button.prop('checked', on).change();
	};
	window.clearField();
	$('.velvet-only input').prop('checked', false);
	$(`#${own}-place`).val('').change();
	press(c.doubles ? 'doubles-format' : 'singles-format');
	for (const [at, mon, L, moves] of [['#p1', c.attacker, 'L', [c.move]], ['#p2', c.defender, 'R', []]]) {
		const box = $(at);
		box.find('input.set-selector').val(`${mon.species} (Blank Set)`).change();
		if ($(at).find('.ability').val() === undefined || !(mon.species in window.calc.SPECIES[window.gen])) throw new Error(`the page has no ${mon.species}`);
		box.find('.level').val(mon.level || 100);
		for (const stat of Object.keys(SHORT)) {
			const row = box.find(`.${SHORT[stat]}`);
			row.find('.evs').val((mon.evs || {})[stat] || 0).change();
			row.find('.boost').val(String((mon.boosts || {})[stat] || 0)).change();
		}
		set(box.find('.nature'), mon.nature || 'Serious');
		set(box.find('.item'), mon.item || ''); // (some come with one)
		set(box.find('.ability'), mon.ability);
		if (mon.gender === 'M' || mon.gender === 'F') box.find('.gender').val(mon.gender).change();
		for (const move of moves) set(box.find('.move1 select.move-selector'), move);
		if (mon.status) set(box.find('.status'), STATUS[mon.status]);
		if (mon.hp) box.find('.current-hp').val(Math.max(1, Math.floor(box.find('.max-hp').text() * mon.hp))).change();
		if (mon.tera && c.tera) { set(box.find('.teraType'), mon.tera); box.find('.teraToggle').prop('checked', true).change(); }
		for (const id of [...(mon.side || []), ...(mon.volatiles || []).map(id => `on:${id}`)]) {
			const theirs = SIDES[id] || ON[id.slice(3)];
			press(theirs ? `${theirs}${L}` : `${own}-${id.replace(/[^a-z0-9]/g, '')}${L}`);
		}
	}
	if (c.crit) $('#p1 .move1 .move-crit').prop('checked', true).change();
	if (c.weather) press(WEATHER[c.weather] || `${own}-${c.weather}`);
	if (c.terrain) press(TERRAIN[c.terrain] || `${own}-${c.terrain}`);
	for (const room of c.rooms || []) press({ gravity: 'gravity', wonderroom: 'wonderRoom', magicroom: 'magicRoom' }[room]);
	if (c.place) set($(`#${own}-place`), c.place);
	window.performCalculations();
	const result = window.damageResults[0][0];
	if (result.velvetError) throw result.velvetError;
	const { damage } = result;
	const hits = Array.isArray(damage) ? (Array.isArray(damage[0]) ? damage : [damage]) : [Array(16).fill(damage)];
	return { hits: hits.length === 1 && !hits[0][15] ? [] : hits, words: window.jQuery('#resultDamageL1').text() };
}

async function main() {
	const page = await browser.open({ port: Number(flags.port) || 8263 });
	try {
		for (const ruleset of asked.length ? asked : Object.keys(RULESETS)) {
			const all = make(ruleset, battle.dexOf(ruleset), infoOf(ruleset), { seed: Number(flags.seed) || 1, size: 0.3 });
			const every = Math.max(1, Math.floor(all.length / (Number(flags.of) || 200)));
			const some = all.filter((c, i) => (flags.name ? c.name === flags.name : i % every === 0));
			await page.go(`calc.html?ruleset=${ruleset}`);
			await page.until(`window.VelvetCalc && VelvetCalc.ruleset === ${JSON.stringify(ruleset)}`);
			await page.wait(500);
			let same = 0;
			let of = 0;
			for (const c of some) {
				const want = battle.ask(ruleset, c);
				if (want.skip) continue;
				if (++of % 25 === 0) console.log(`  ${ruleset}: ${same} of ${of - 1} so far`);
				let got;
				try { got = await page.run(`(${fill})(${JSON.stringify(c)}, ${JSON.stringify(ruleset)})`); } catch (error) { got = { hits: [], error: error.message.split('\n')[0] }; }
				const fine = !got.error && (want.hits.length === got.hits.length || (want.out && got.hits.length > want.hits.length)) && want.hits.every((rolls, i) => rolls.every((damage, j) => damage === null || damage === got.hits[i][j]));
				if (fine) same++;
				else console.log(`  ${c.about}:${c.name}: battle ${want.hits.map(h => `${h[0]}-${h[15]}`)} page ${got.error || got.hits.map(h => `${h[0]}-${h[15]}`)} | ${JSON.stringify(c)}`);
			}
			console.log(`${ruleset}: ${same} of ${of} as in a battle`);
		}
		if (page.said.length) console.log(`the browser said:\n  ${[...new Set(page.said)].join('\n  ')}`);
	} finally { await page.close(); }
}
main().catch(error => { console.error(error); process.exit(1); });
