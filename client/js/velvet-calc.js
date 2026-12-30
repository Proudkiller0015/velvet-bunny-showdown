/**
 * This server's own rulesets, inside Showdown's own damage calculator.
 *
 * The calculator is theirs and stays theirs: for the official generations nothing here does anything. RP
 * and the fan games are rulesets of their own beside them (VELVET_RULESETS, js/velvet-calc-rulesets.js),
 * and what those have that no official game has - Pokemon, moves, abilities, items, types, weathers, Fields -
 * is not written down here a second time. When one of them is picked, the page fetches the simulator the
 * server itself runs, cut down to one attack (calc/engine.js, scripts/build-calc-engine.js), and:
 *
 *   - the tables every menu is built from (`calc.SPECIES[9]` and so on) are filled from its dex
 *   - `calc.calculate` has the attack made by it, and hands back the calculator's own Result with that
 *     damage in it, so that descriptions and knock-out chances work as they always do
 *
 * Loaded after the calculator's own files and before the page's controls (js/shared_controls.js), whose
 * handlers must find our buttons there. Without a page around it, it is only the calculation: that is how
 * scripts/check-calc.js runs it, and Showdex (client/js/velvet-showdex.js).
 */
(function () {
	'use strict';

	const RULESETS = window.VELVET_RULESETS || [];
	const calc = window.calc;
	if (!calc || !calc.SPECIES || !RULESETS.length) return;
	const toID = text => String(text).toLowerCase().replace(/[^a-z0-9]+/g, '');

	/** The ruleset in use, in the place of its generation: null for the official ones. */
	let now = null;
	const TABLES = ['SPECIES', 'MOVES', 'ABILITIES', 'ITEMS', 'TYPE_CHART'];
	const theirTables = calc.SPECIES.map((_, gen) => Object.fromEntries(TABLES.map(name => [name, calc[name][gen]])));

	/* ------------------------------------------------------------------ data */

	// How each of the calculator's flags is called on the server.
	const FLAGS = { makesContact: 'contact', isPunch: 'punch', isBite: 'bite', isBullet: 'bullet', isSound: 'sound', isPulse: 'pulse', isSlicing: 'slicing', isWind: 'wind' };
	const SHORT = { hp: 'hp', atk: 'at', def: 'df', spa: 'sa', spd: 'sd', spe: 'sp' };
	/** A power drawn by lot: the calculator has a middling one to start from. */
	const BY_LOT = ['magnitude', 'present'];
	const HOW = [1, 2, 0.5, 0];

	/** A ruleset's tables, in the calculator's own shape, from its dex. Both what the menus read and what a calculation looks up by id. */
	function tablesOf(ruleset) {
		const dex = window.VelvetEngine.dex(ruleset.mod);
		const official = theirTables[ruleset.gen];
		const out = { SPECIES: {}, MOVES: {}, ABILITIES: [], ITEMS: [], TYPE_CHART: {}, byId: { Species: {}, Moves: {}, Abilities: {}, Items: {}, Types: {} } };
		// Of Smogon's own inventions the ones the calculator has, and no costumes. What came later or is gone only where that is played with.
		const OUT = ['Past', 'Future', 'LGPE', 'Gigantamax'];
		const ALL = ['rp', 'fangames'];
		const here = (thing, table) => thing.exists && (thing.isNonstandard !== 'CAP' || (Array.isArray(table) ? table.includes(thing.name) : thing.name in table)) &&
			(ruleset.past || (!OUT.includes(thing.isNonstandard) && thing.gen <= ruleset.gen));
		// (What a Pokemon that is here has is here: Infinity's Zygarde brought its Power Construct along.)
		const theirOwn = new Set();
		for (const s of dex.species.all()) {
			if (ruleset.past && !ALL.includes(ruleset.id) && s.natDexTier === 'Illegal') continue; // who isn't in that ruleset (GPT, Touhoumons)
			if (!here(s, official.SPECIES) || s.isCosmeticForme || /Gmax$/.test(s.forme) || !s.baseStats.hp) continue;
			// (A blank set has this ability: in RP the one RP gave it, if it did.)
			const given = ruleset.id === 'rp' && Object.values(s.abilities).find(name => name && dex.abilities.get(name).num < 0);
			const row = { types: s.types.slice(), bs: {}, weightkg: s.weightkg, abilities: { 0: given || s.abilities[0] } };
			for (const stat of Object.keys(SHORT)) row.bs[SHORT[stat]] = s.baseStats[stat];
			if (s.nfe || s.evos.length) row.nfe = true;
			if (s.gender) row.gender = s.gender;
			if (s.canGigantamax) row.canGigantamax = s.canGigantamax;
			if (s.baseSpecies !== s.name) row.baseSpecies = s.baseSpecies;
			out.SPECIES[s.name] = row;
			for (const name of [...Object.values(s.abilities), ...(s.requiredItems || [s.requiredItem])]) theirOwn.add(name);
		}
		for (const [name, row] of Object.entries(official.SPECIES)) if (/^Aegislash-/.test(name) && out.SPECIES.Aegislash && !out.SPECIES[name]) out.SPECIES[name] = row;
		for (const name of Object.keys(out.SPECIES)) {
			const base = out.SPECIES[name].baseSpecies;
			if (base && out.SPECIES[base]) (out.SPECIES[base].otherFormes = out.SPECIES[base].otherFormes || []).push(name);
		}
		for (const [name, row] of Object.entries(out.SPECIES)) {
			const entry = { kind: 'Species', id: toID(name), name, baseStats: {}, ...row };
			for (const stat of Object.keys(SHORT)) entry.baseStats[stat] = row.bs[SHORT[stat]];
			delete entry.bs;
			out.byId.Species[entry.id] = entry;
		}
		for (const m of dex.moves.all()) {
			if (!here(m, official.MOVES)) continue;
			const theirs = official.MOVES[m.name] || {};
			const row = { bp: m.basePower || (BY_LOT.includes(m.id) && theirs.bp) || 0, type: m.type, category: m.category, target: m.target, priority: m.priority };
			for (const [flag, id] of Object.entries(FLAGS)) if (m.flags[id]) row[flag] = true;
			for (const key of ['drain', 'recoil', 'multihit', 'multiaccuracy', 'willCrit', 'breaksProtect', 'isZ', 'isMax', 'ignoreDefensive', 'overrideOffensiveStat', 'overrideDefensiveStat', 'overrideOffensivePokemon',
				'overrideDefensivePokemon', 'hasCrashDamage', 'mindBlownRecoil', 'struggleRecoil', 'self']) if (m[key]) row[key] = m[key];
			if (m.secondaries) row.secondaries = true;
			if (m.zMove && m.zMove.basePower) row.zp = m.zMove.basePower;
			if (m.maxMove && m.maxMove.basePower) row.maxPower = m.maxMove.basePower;
			const entry = { kind: 'Move', id: m.id, name: m.name, flags: {}, ...row, basePower: row.bp };
			for (const [flag, id] of Object.entries(FLAGS)) if (row[flag]) entry.flags[id] = 1;
			if (row.zp) entry.zMove = { basePower: row.zp };
			if (row.maxPower) entry.maxMove = { basePower: row.maxPower };
			// (Its Z-Moves and Max Moves stay the calculator's: only their names and power are asked for there.)
			if (m.isZ || m.isMax) { if (!theirs.bp) continue; } else out.MOVES[m.name] = row;
			out.byId.Moves[m.id] = m.isZ || m.isMax ? undefined : entry;
		}
		for (const [name, row] of Object.entries(official.MOVES)) if (row.isZ || row.isMax || name === '(No Move)') out.MOVES[name] = row;
		for (const [table, from, kind] of [['ABILITIES', 'abilities', 'Abilities'], ['ITEMS', 'items', 'Items']]) {
			for (const thing of dex[from].all()) {
				if (!(here(thing, official[table]) || theirOwn.has(thing.name)) || thing.id === 'noability') continue;
				out[table].push(thing.name);
				out.byId[kind][thing.id] = { kind: kind === 'Items' ? 'Item' : 'Ability', id: thing.id, name: thing.name };
			}
			out[table].sort();
		}
		// "???" first, as the calculator has it.
		const types = dex.types.all().map(type => type.name).filter(name => name !== '???');
		const theirs = official.TYPE_CHART;
		for (const attack of [...Object.keys(theirs), ...types.filter(type => !(type in theirs))]) {
			const row = out.TYPE_CHART[attack] = { ...theirs[attack] };
			for (const type of types) {
				const taken = dex.types.get(type).damageTaken[attack];
				if (types.includes(attack) && attack !== 'Stellar' && type !== 'Stellar') row[type] = HOW[taken || 0];
				else if (row[type] === undefined) row[type] = 1;
			}
			row['???'] = 1;
			out.byId.Types[toID(attack)] = { kind: 'Type', id: toID(attack), name: attack, effectiveness: row };
		}
		return out;
	}

	/** The lookups by id are private to the calculator, but the classes that make them are not: ours while a ruleset of ours is on, theirs otherwise. */
	for (const kind of ['Species', 'Moves', 'Abilities', 'Items', 'Types']) {
		const proto = calc[kind] && calc[kind].prototype;
		if (!proto) continue;
		const { get } = proto;
		proto.get = function (id) {
			if (!now || this.gen !== now.gen) return get.call(this, id);
			const { byId } = now.tables;
			if (kind === 'Species' && id && !byId.Species[id]) {
				// A costume is no choice of its own in the menu: it is its Pokemon in another colour.
				const { name, isCosmeticForme, baseSpecies } = window.VelvetEngine.dex(now.mod).species.get(id);
				if (isCosmeticForme) return { ...byId.Species[toID(baseSpecies)], id, name };
			}
			return byId[kind][id] || get.call(this, id);
		};
	}

	/** Our switches of the field go where theirs go: a copy of a field has them, and swapped sides swap them. */
	function carry(proto, more) {
		const { clone } = proto;
		proto.clone = function () {
			const copy = clone.call(this);
			if (this.velvet) copy.velvet = this.velvet;
			if (more) for (const side of ['attackerSide', 'defenderSide']) if (this[side].velvet) copy[side].velvet = this[side].velvet;
			return copy;
		};
	}
	if (calc.Side) carry(calc.Side.prototype);
	if (calc.Field) carry(calc.Field.prototype, true);

	/* ----------------------------------------------------------- calculation */

	/** Abilities with a tick box beside them, by whether it starts ticked: the page's own, and those of ours that do something on coming in. */
	const TOGGLES = {
		on: ['Intimidate', 'Slow Start', 'Teraform Zero', 'Intrepid Sword', 'Dauntless Shield'],
		off: ['Flash Fire', 'Minus', 'Plus', 'Unburden', 'Analytic', 'Stakeout', 'Electromorphosis'],
	};
	const toggled = ability => TOGGLES.on.includes(ability) || TOGGLES.off.includes(ability) || !!(now && now.enters.includes(ability));

	const calculate = calc.calculate;
	function ours(gen, attacker, defender, move, field) {
		const number = typeof gen === 'number' ? gen : gen.num;
		const result = calculate.apply(this, arguments);
		if (!now || number !== now.gen) return result;
		return answer(now.mod, result, attacker, defender, move, field, { toggled });
	}
	/** Their Result with the damage our engine finds, and its description of it. */
	function answer(mod, result, attacker, defender, move, field, options) {
		let made;
		try {
			made = window.VelvetEngine.calculate(mod, attacker, defender, move, field, options);
		} catch (error) {
			// A bug of ours: their number is better than none, and the console says what happened.
			if (window.console) console.error('velvet-calc:', error);
			result.velvetError = error;
			return result;
		}
		if (!made) return result;
		result.damage = made.damage;
		result.rawDesc = made.desc;
		result.velvet = made.made;
		if (result.attacker.stats) {
			[result.attacker.stats.spe, result.defender.stats.spe] = made.made.speed;
		}
		return result;
	}
	const publish = (name, value) => Object.defineProperty(calc, name, { value, writable: true, configurable: true, enumerable: true });
	// Defined, not assigned: their index.js publishes these as getters, and an assignment to one does nothing.
	publish('calculate', ours);

	const loaded = {};
	/** Fetches a file once. */
	const stamp = (/\?(.*)$/.exec((document.currentScript || {}).src || '') || [])[1];
	const load = file => (loaded[file] = loaded[file] || new Promise((done, failed) => {
		const script = document.createElement('script');
		script.src = `calc/${file}${stamp ? `?${stamp}` : ''}`;
		script.onload = done;
		script.onerror = () => { delete loaded[file]; failed(new Error(`${script.src} did not load`)); };
		document.head.appendChild(script);
	}));

	/** Puts a ruleset's tables in the place of its generation's, or theirs back. Its files must be there. */
	function use(id) {
		const ruleset = RULESETS.find(r => r.id === id);
		if (ruleset && !ruleset.tables) ruleset.tables = tablesOf(ruleset);
		if (now) for (const name of TABLES) calc[name][now.gen] = theirTables[now.gen][name];
		now = ruleset || null;
		if (now) for (const name of TABLES) calc[name][now.gen] = now.tables[name];
		rpSets(id === 'rp');
	}

	/** The sets of the Pokemon RP changed (calc/rp-sets.js) before Smogon's, while RP is on: theirs know the official one. */
	const OURS = /^RP /;
	function rpSets(on) {
		const lists = window.SETDEX && window.SETDEX[9];
		if (!lists || !window.VELVET_RP_SETS) return;
		for (const [name, sets] of Object.entries(window.VELVET_RP_SETS)) {
			if (!(name in calc.SPECIES[9]) && !lists[name]) continue;
			const theirs = Object.entries(lists[name] || {}).filter(([set]) => !OURS.test(set));
			const ours = on ? sets.map(set => [set.name, {
				level: 100, ability: set.ability, item: set.item, nature: set.nature, teraType: set.tera, moves: set.moves.slice(),
				evs: Object.fromEntries(Object.entries(set.evs).map(([stat, value]) => [SHORT[stat], value])),
				...(set.ivs ? { ivs: Object.fromEntries(Object.entries(set.ivs).map(([stat, value]) => [SHORT[stat], value])) } : {}),
			}]) : [];
			if (ours.length || theirs.length) lists[name] = Object.fromEntries([...ours, ...theirs]);
			else delete lists[name];
		}
	}
	const fetchRuleset = id => load('engine.js').then(() => Promise.all([id, ...RULESETS.find(r => r.id === id).parts].concat(id === 'rp' ? 'rp-sets' : []).map(file => load(`${file}.js`))));

	window.VelvetCalc = { use, fetch: fetchRuleset, answer, get ruleset() { return now && now.id; } };

	/* -------------------------------------------------------------- the page */

	const $ = window.jQuery;
	if (!$ || !document.querySelector('.genSelection')) return;

	// (Their analytics are not on our page, but their controls report to them.)
	window.gtag = window.gtag || function () {};

	const button = (type, group, id, text, look, value, more = '') =>
		`<input class="visually-hidden calc-trigger ${more}" type="${type}" ${group ? `name="${group}"` : ''} value="${value}" id="${id}" /> <label class="btn ${look}" for="${id}">${text}</label> `;
	const edge = (i, n) => (n === 1 ? '' : i === 0 ? 'btn-left' : i === n - 1 ? 'btn-right' : 'btn-mid');

	/*
	 * A button for each ruleset beside the generations, and one for each group of them, with a list to pick from.
	 * For the page a ruleset is its generation: that is what the button's value says.
	 */
	const groups = [...new Set(RULESETS.map(r => r.group || r.name))].map(name => ({ name, sets: RULESETS.filter(r => (r.group || r.name) === name) }));
	$('label[for=gen9]').removeClass('btn-right').addClass('btn-mid').after(groups.map(({ name, sets: [r] }, i) =>
		`<input class="gen visually-hidden" type="radio" name="gen" value="${r.gen}" id="ruleset-${r.id}" data-ruleset="${r.id}" /><label class="btn btn-small ${i === groups.length - 1 ? 'btn-right' : 'btn-mid'} velvet-ruleset" for="ruleset-${r.id}">${name}</label>`).join(''));
	$('.genSelection').after(groups.filter(({ sets }) => sets.length > 1).map(({ name, sets }) =>
		` <span class="velvet-only ${sets.map(r => `velvet-${r.id}`).join(' ')}"><select class="velvet-which" title="${name}" aria-label="${name}">${sets.map(r => `<option value="${r.id}">${r.name}${r.gen === 9 ? '' : ` (Gen ${r.gen})`}</option>`).join('')}</select></span>`).join(''));
	const buttonOf = id => {
		const { sets } = groups.find(group => group.sets.some(r => r.id === id));
		return $(`#ruleset-${sets[0].id}`);
	};
	/** Has the page change to a ruleset, by its button. */
	const press = id => {
		const { gen } = RULESETS.find(r => r.id === id);
		buttonOf(id).attr('data-ruleset', id).val(gen).prop('checked', true).change();
	};
	$('.velvet-which').change(function () { switchTo(this.value); });

	// What a ruleset's battlefield has beside the official: in the groups the page reads anyway where there is one.
	for (const r of RULESETS) {
		const only = `velvet-only velvet-${r.id}`;
		const row = (things, group, trigger) => (things.length ? `<div class="${only} velvet-row">${things.map(([id, name], i) => button('radio', group, `${r.id}-${id}`, name, edge(i, things.length), id, trigger)).join('')}</div>` : '');
		$('.field-info [aria-labelledby=selectWeatherInstruction]').append(row(r.weathers, 'weather', 'weather'));
		$('.field-info [aria-labelledby=selectTerrainInstruction]').append(row(r.terrains, 'terrain', 'terrain-trigger'));
		if (r.places.length) {
			$('.field-info [aria-labelledby=selectWeatherInstruction]').after(`<div class="${only} global-field-effects velvet-row"><label for="${r.id}-place">Field</label>
				<select class="calc-trigger velvet-place" id="${r.id}-place"><option value="">(none)</option>${r.places.map(([id, name]) => `<option value="${id}">${name}</option>`).join('')}</select></div>`);
		}
		const cell = (id, name, side) => `<td><div class="${side === 'L' ? 'left' : 'right'}" title="${name}">${button('checkbox', '', `${r.id}-${toID(id)}${side}`, name, 'btn-xxwide', id, `velvet-side velvet-side${side}`)}</div></td>`;
		$('table.field tbody tr').last().before(r.sides.map(([id, name]) => `<tr class="${only}">${cell(id, name, 'L')}${cell(id, name, 'R')}</tr>`).join(''));
	}
	const showOurs = () => {
		$('.velvet-only').hide();
		if (!now) return;
		$(`.velvet-${now.id}`).show();
		$('.velvet-which').val(now.id);
	};

	/** Asked before the page's own handler, which builds its menus from the tables: a ruleset is there first, or the page waits for it. */
	let wanted = null;
	let started = false;
	$('.gen').change(function (event) {
		const id = $(this).attr('data-ruleset') || '';
		wanted = id;
		if (started) remembered(id);
		$('.velvet-only input, .velvet-ruleset').removeClass('velvet-waiting');
		$('.velvet-only input').prop('checked', false);
		$('.velvet-place').val('');
		$('.locked-weather, .locked-terrain').removeClass('locked-weather locked-terrain');
		const ruleset = RULESETS.find(r => r.id === id);
		if (!ruleset || ruleset.ready) {
			use(id);
			if (now) for (const [ability, [weather, terrain]] of Object.entries(now.brings)) bring(ability, weather, terrain);
			levels();
			return showOurs();
		}
		event.stopImmediatePropagation();
		const label = $(`label[for=${this.id}]`).addClass('velvet-waiting').attr('title', 'Loading...');
		fetchRuleset(id).then(() => {
			ruleset.ready = true;
			label.removeClass('velvet-waiting').removeAttr('title');
			if (wanted === id) switchTo(id);
		}, error => {
			label.removeClass('velvet-waiting').attr('title', `${error.message}. Click to try again.`);
			if (wanted === id) $('#gen9').prop('checked', true).change();
		});
	});

	/** The page's button for a weather or a terrain. (Hail has a button of theirs only before the ninth generation, which has Snow.) */
	const buttonFor = (table, id) => table[id] || (id === 'hail' && now.gen < 9 ? 'hail' : `${now.id}-${id}`);
	const WEATHER = { sunnyday: 'sun', raindance: 'rain', sandstorm: 'sand', snowscape: 'snow', desolateland: 'harsh-sunshine', primordialsea: 'heavy-rain', deltastream: 'strong-winds' };
	const TERRAIN = { electricterrain: 'electric', grassyterrain: 'grassy', mistyterrain: 'misty', psychicterrain: 'psychic' };
	/** A Pokemon that brings a weather or a terrain sets it, as the page has it for the official ones. */
	function bring(ability, weather, terrain) {
		if (weather) (now.gen < 9 ? window.weatherAbilities : window.weatherAbilitiesSVChampions)[ability] = buttonFor(WEATHER, weather);
		if (terrain) window.terrainAbilities[ability] = buttonFor(TERRAIN, terrain);
	}

	/** A ruleset may be played at a level of its own: a blank set has it, and there is a button for it. */
	function levels() {
		const own = now && now.level;
		$('.velvet-level').remove();
		if (own) {
			$('label[for=default-level-5]').removeClass('btn-right').addClass('btn-mid')
				.after(` <input class="visually-hidden velvet-level" type="radio" name="defaultLevel" value="${own}" id="velvet-level" /><label class="btn btn-wide btn-right velvet-level" for="velvet-level">Level ${own}</label>`);
			$('#velvet-level').change(() => setLevel(own)).prop('checked', true);
		} else if (levels.own) {
			$('label[for=default-level-5]').removeClass('btn-mid').addClass('btn-right');
			$('#default-level-100').prop('checked', true).change();
		}
		levels.own = own;
	}
	const setLevel = level => {
		window.defaultLevel = level;
		$('.poke-info .level').val(level).change();
	};

	/** To another ruleset with the same two Pokemon, where it has them. */
	function switchTo(id) {
		const sets = $('.poke-info').map(function () { return $(this).find('input.set-selector').val(); }).get();
		press(id);
		$('.poke-info').each(function (i) {
			const name = String(sets[i] || '').split(' (')[0];
			if (!name || !now || now.id !== id || !(name in calc.SPECIES[now.gen])) return;
			// The same set, if this generation has it.
			const known = Object.keys((window.setdex || {})[name] || {});
			const set = known.some(one => sets[i] === `${name} (${one})`) ? sets[i] : `${name} (${known[0] || 'Blank Set'})`;
			const selector = $(this).find('input.set-selector');
			selector.val(set).change();
			selector.siblings('.select2-container').find('.select2-chosen').first().text(set);
		});
	}

	// The ruleset of the last visit, or of the link (?ruleset=rp): RP for somebody new.
	const KEY = 'velvetCalcRuleset';
	function remembered(id) {
		try {
			if (id !== undefined) localStorage.setItem(KEY, id);
			else return localStorage.getItem(KEY);
		} catch (e) { /* a browser that keeps nothing */ }
		return null;
	}
	const asked = new URLSearchParams(window.location.search);
	const last = remembered();
	const first = asked.get('ruleset') !== null ? asked.get('ruleset') : asked.get('gen') ? '' : last === null ? RULESETS[0].id : last;

	/** The page's own controls, once they are there: what they don't know of ours. */
	$(document).ready(() => {
		// A ruleset nobody has written a set for (Touhoumons) begins with a blank one.
		const { getFirstValidSetOption } = window;
		window.getFirstValidSetOption = () => getFirstValidSetOption() || window.getSetOptions().find(option => option.id);
		// Our switches go with the field they make.
		const { createField } = window;
		window.createField = function () {
			const field = createField();
			if (!now) return field;
			field.velvet = { place: $(`#${now.id}-place`).val() || '' };
			for (const [side, at] of [['attackerSide', 'L'], ['defenderSide', 'R']]) {
				field[side].velvet = $(`.velvet-${now.id} .velvet-side${at}:checked`).map(function () { return this.value; }).get();
			}
			return field;
		};
		// The tick box of an ability that does something on coming in.
		$('.ability').bind('keyup change', function () {
			if (!now || !now.enters.includes($(this).val()) || TOGGLES.on.includes($(this).val())) return;
			$(this).closest('.poke-info').find('.abilityToggle').show().prop('checked', true);
		});
		showOurs();
		// After the page's own: it has built its menus and put a set in.
		$('.gen').change(() => {
			if (now && now.level) setLevel(now.level);
			if (!started) return;
			// The address says which one it is (theirs only knows generations), to send to somebody.
			const link = new URLSearchParams(window.location.search);
			link.delete('ruleset');
			if (now) { link.delete('gen'); link.set('ruleset', now.id); }
			window.history.replaceState({}, document.title, window.location.pathname + (`${link}` ? `?${link}` : ''));
		});
		// Its sets are for level 100.
		$('.set-selector').change(function () {
			const level = $(this).closest('.poke-info').find('.level');
			if (now && now.level && level.val() === '100') level.val(now.level).change();
		});
		// Once theirs have run too, and the page is there to look at.
		setTimeout(() => {
			started = true;
			if (RULESETS.some(r => r.id === first)) press(first);
		}, 0);
	});

	// The other modes are pages of theirs, and know nothing of ours.
	const PAGES = { randoms: 'randoms', champions: 'champions', oms: 'oms', 'one-vs-all': 'honkalculate', 'all-vs-one': 'honkalculate' };
	$('.mode').change(function (event) {
		event.stopImmediatePropagation();
		const page = PAGES[this.id];
		$('#one-vs-one').prop('checked', true);
		if (page) window.open(`${document.body.getAttribute('data-official')}${page}.html?mode=${this.id}`, '_blank', 'noopener');
	});
	for (const id of Object.keys(PAGES)) $(`label[for=${id}]`).attr('title', "Opens Showdown's own calculator, for the official games");
})();
