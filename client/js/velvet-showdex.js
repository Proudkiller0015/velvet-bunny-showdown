/**
 * The calculator panel in a battle (Showdex, client/showdex), with this server's own rules.
 *
 * Showdex works out every number in one place. scripts/patch-showdex.js has it ask here instead. In an
 * official format nothing changes: its own calculation is called and its answer handed back. In one of our
 * formats (VELVET_RULESETS, js/velvet-calc-rulesets.js) the attack is made by the simulator the server
 * itself runs, as on the calculator's page: see docs/calculators.md. That is fetched when a battle in such a
 * format is first calculated, and the panel works its numbers out again once it is there.
 *
 * What the panel has no switch for (our weathers and terrains, the Field, a Tar Shot) is read from the battle.
 */
(function () {
	'use strict';

	var RULESETS = window.VELVET_RULESETS || [];
	var toID = function (text) { return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ''); };
	var own = function (list, id) { return list.some(function (thing) { return thing[0] === id; }); };
	var stamp = (/\?(.*)$/.exec((document.currentScript || {}).src || '') || [])[1];

	/* The files, once each, and who wants to know when they are there. */
	var files = {};
	var panels = new Set();
	function load(file) {
		return files[file] = files[file] || new Promise(function (done, failed) {
			var script = document.createElement('script');
			script.src = '/calc/' + file + (stamp ? '?' + stamp : '');
			script.onload = done;
			script.onerror = function () { delete files[file]; failed(new Error(script.src + ' did not load')); };
			document.head.appendChild(script);
		});
	}
	function fetchRuleset(ruleset) {
		if (ruleset.fetching) return;
		ruleset.fetching = true;
		load('engine.js').then(function () {
			return Promise.all(ruleset.parts.concat(ruleset.id).map(function (part) { return load(part + '.js'); }));
		}).then(function () {
			ruleset.ready = true;
			var again = Array.from(panels);
			panels.clear();
			again.forEach(function (render) { render(function (n) { return n + 1; }); });
		}, function (error) {
			// The next number asked for tries again, but not at once.
			setTimeout(function () { ruleset.fetching = false; }, 15000);
			console.error('velvet-showdex:', error);
		});
	}

	/** The battle itself, and the format its room is named after. (Showdex takes parts of a format's name off.) */
	function roomOf(state) {
		var room = window.app && window.app.rooms && window.app.rooms[state.battleId];
		var id = (/^battle-([a-z0-9]+)-/.exec(state.battleId || '') || [])[1];
		return { battle: room && room.battle, format: id || toID(state.format) };
	}

	/** What the panel says of a Pokemon, as the engine wants it. */
	function side(mod, theirs, pokemon) {
		// Its stats and types are the format's own, whatever the panel knows of them, but for what was typed or happened.
		var dex = window.VelvetEngine.dex(mod);
		var ours = dex.species.get(pokemon.speciesForme);
		if (ours.exists) {
			var known = window.Dex.species.get(pokemon.speciesForme);
			var plain = !(pokemon.dirtyTypes || []).length && (pokemon.types || []).join() === (window.Dex.forGen(dex.gen).species.get(pokemon.speciesForme).types || known.types).join();
			var typed = pokemon.dirtyBaseStats || {};
			var base = {};
			Object.keys(ours.baseStats).forEach(function (stat) {
				base[stat] = typed[stat] || (pokemon.transformedForme ? theirs.species.baseStats[stat] : ours.baseStats[stat]);
			});
			theirs.species = Object.assign(Object.create(Object.getPrototypeOf(theirs.species)), theirs.species, { name: ours.name, baseStats: base });
			if (plain) theirs.types = ours.types.slice();
			// Mix and Mega: the battle names the stone or orb whose forme it has taken something of.
			theirs.mixed = Object.keys(pokemon.volatiles || {}).find(function (id) {
				var item = dex.items.get(id);
				return item.exists && (item.megaStone || item.forcedForme || item.isPrimalOrb || /^rusted/.test(id));
			});
		}
		// An ability with a tick box that is off is given to the calculation as another one.
		var ability = pokemon.dirtyAbility || pokemon.ability;
		var off = ability && theirs.ability !== ability;
		// (Protean with its box empty has changed its type already.)
		if (off && ability !== 'Protean' && ability !== 'Libero') theirs.ability = ability;
		if (off) theirs.boostedStat = '';
		return off;
	}

	function calculate(calc, args, about) {
		var room = roomOf(about.state);
		var ruleset = RULESETS.find(function (r) { return r.formats.indexOf(room.format) >= 0; });
		if (!ruleset) return calc.calculate.apply(null, args);
		var gen = args[0], attacker = args[1], defender = args[2], move = args[3], field = args[4];
		if (!ruleset.ready) {
			fetchRuleset(ruleset);
			return calc.calculate.apply(null, args);
		}

		var from = attacker.clone(), to = defender.clone();
		var offs = [];
		if (side(ruleset.mod, from, about.pokemon)) offs.push(from.ability);
		if (side(ruleset.mod, to, about.foe)) offs.push(to.ability);

		// Only what the player typed: what Showdex works out itself (a type, a power) the engine does too.
		var typed = (about.pokemon.moveOverrides || {})[about.move] || {};
		var overrides = {};
		if (typeof typed.basePower === 'number') overrides.basePower = typed.basePower;
		['type', 'category'].forEach(function (key) { if (typed[key]) overrides[key] = typed[key]; });
		// How often it hits and whether it always lands a critical hit are the format's own as well: Showdex
		// goes by the official move of that name. Two to five hits it guesses by ability and item, as it shows.
		var ours = window.VelvetEngine.dex(ruleset.mod).moves.get(move.originalName || move.name);
		var always = typed.alwaysCriticalHits === undefined ? !!ours.willCrit : typed.alwaysCriticalHits;
		var asked = {
			name: move.originalName || move.name, isCrit: !!about.pokemon.criticalHit || always, hits: typed.hits || (Array.isArray(ours.multihit) && move.hits > 1 ? move.hits : undefined), timesUsed: move.timesUsed, timesUsedWithMetronome: move.timesUsedWithMetronome,
			useZ: move.useZ, useMax: move.useMax, isStellarFirstUse: move.isStellarFirstUse, overrides: overrides,
		};

		var there = field.clone();
		var battle = room.battle;
		var place = '';
		if (battle) {
			if (!there.weather && own(ruleset.weathers, battle.weather)) there.weather = battle.weather;
			(battle.pseudoWeather || []).forEach(function (row) {
				var id = toID(row[0]);
				if (!there.terrain && own(ruleset.terrains, id)) there.terrain = id;
				if (own(ruleset.places, id)) place = id;
			});
		}
		// Everybody for themselves: a move that hits all of them is weaker while there are two or more to hit.
		var standing = battle && battle.gameType === 'freeforall' ? battle.nearSide.active.concat(battle.farSide.active).filter(function (mon) { return mon && !mon.fainted; }) : [];
		there.velvet = { place: place, crowd: standing.length > 2 };
		// Showdex has whoever is out on the way out, which only Pursuit would notice.
		there.attackerSide.isSwitching = there.defenderSide.isSwitching = undefined;
		[['attackerSide', about.player, about.pokemon, from], ['defenderSide', about.opponent, about.foe, to]].forEach(function (one) {
			// Its ability is off (Gastro Acid, Abyssal Maw): the panel goes on showing it.
			var out = (battle && one[1] && battle[one[1].sideid] || {}).active || [];
			if (out.some(function (mon) { return mon && mon.ident === one[2].ident && mon.ability === '(suppressed)'; })) one[3].ability = '';
			var conditions = (battle && one[1] && battle[one[1].sideid] || {}).sideConditions || {};
			var volatiles = one[2].volatiles || {};
			there[one[0]].velvet = ruleset.sides.map(function (thing) { return thing[0]; }).filter(function (id) {
				return id.indexOf('on:') ? conditions[id] : volatiles[id.slice(3)];
			});
			// What an ability of ours left on it, whatever ability it has by now: Samantha behind another's face.
			var abilities = window.VelvetEngine.dex(ruleset.mod).abilities;
			Object.keys(volatiles).forEach(function (id) {
				if (abilities.get(id).condition && !(window.Dex.abilities.get(id).num > 0) && there[one[0]].velvet.indexOf('on:' + id) < 0) there[one[0]].velvet.push('on:' + id);
			});
		});

		var made = window.VelvetEngine.calculate(ruleset.mod, from, to, asked, there, {
			entry: false, toggled: function (ability) { return offs.indexOf(ability) >= 0; },
		});
		if (!made) return calc.calculate.apply(null, args);
		var result = new calc.Result(gen, from, to, move, there, made.damage, made.desc);
		result.velvet = made.made;
		return result;
	}

	/**
	 * The client has one set of tables, with RP's changes in them or without (js/velvet-data.js). The panel gets
	 * those of the battle it is about, and who else reads them finds them as they were.
	 */
	var before = null;
	function rowsOf(format) {
		var rp = window.VelvetRp;
		if (!rp || !/^gen\d+\w/.test(format) || rp.isRpFormat(format) === rp.isOn()) return;
		if (before === null) {
			before = rp.isOn();
			setTimeout(function () { rp.set(before); before = null; }, 0);
		}
		rp.set(!rp.isOn(), format);
	}

	/**
	 * The sets of the Pokemon RP changed (calc/rp-sets.js), as Showdex has its own: Smogon's know only the official one,
	 * and guess Overgrow for a Torterra with World Turtle. Null while they are on their way; `render` is told.
	 */
	var NONE = [];
	var setsOf = {}, waiting = new Set(), fetching = false, failed = false;
	function setsFor(format, render) {
		var id = toID(format);
		var ruleset = RULESETS.find(function (r) { return r.id === 'rp'; });
		if (!ruleset || failed || ruleset.formats.indexOf(id) < 0 || /random/.test(id)) return NONE;
		if (window.VELVET_RP_SETS) return setsOf[id] = setsOf[id] || made(id);
		waiting.add(render);
		if (!fetching) {
			fetching = true;
			var tell = function () {
				var all = Array.from(waiting);
				waiting.clear();
				all.forEach(function (again) { again(function (n) { return n + 1; }); });
			};
			load('rp-sets.js').then(tell, function (error) {
				failed = true; // Smogon's alone, then
				console.error('velvet-showdex:', error);
				tell();
			});
		}
		return null;
	}
	function made(id) {
		var all = function (value, set) { return Object.assign({ hp: value, atk: value, def: value, spa: value, spd: value, spe: value }, set); };
		var list = [];
		Object.keys(window.VELVET_RP_SETS).forEach(function (species) {
			window.VELVET_RP_SETS[species].forEach(function (set) {
				var key = 'velvet-' + id + '-' + toID(species + set.name);
				list.push({
					calcdexId: key, id: key, source: 'smogon', name: set.name, gen: 9, format: id.replace(/^gen9/, ''), speciesForme: species,
					level: /lc$/.test(id) ? 5 : 100, ability: set.ability, altAbilities: set.abilities.slice(), item: set.item, altItems: [], nature: set.nature,
					ivs: all(31, set.ivs), evs: all(0, set.evs), moves: set.moves.slice(), altMoves: set.pool.slice(), teraTypes: [set.tera],
				});
			});
		});
		return list;
	}

	window.VelvetShowdex = {
		calculate: calculate,
		setsFor: setsFor,
		/** The generation of a fan game's format whose id does not say it. */
		genOf: function (format) {
			var fan = window.VelvetPartner && window.VelvetPartner.fan || {}, id = toID(format);
			return Object.prototype.hasOwnProperty.call(fan, id) ? fan[id].gen : 0;
		},
		/** Whether a format's teams are drawn by the server: 85 EVs each and no nature, as in a Random Battle. */
		drawn: function (format) { return /^(gen9)?digimondigimonshowdownsingles$/.test(toID(format)); }, // (the panel puts "gen9" before it)
		/** The client's dex of a format that has its own (js/velvet-fangame.js). */
		dexOf: function (format) {
			rowsOf(format);
			return window.VelvetPartner && window.VelvetPartner.fanDex ? window.VelvetPartner.fanDex(format) : null;
		},
		/** A panel's way to be drawn again: kept until there is something new to draw. */
		watch: function (render, matchup) {
			panels.add(render);
			// Showdex's own way from a battle's state to a number, for scripts/check-calc-panel.js.
			this.matchup = matchup;
		},
	};
})();
