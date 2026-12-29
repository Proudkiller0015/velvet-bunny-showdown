/**
 * The fan games' own formats (Fangames, data/velvet/fangame.js), for the client.
 *
 * Each is a game as it is played, in its own generation. For the builder and for a battle that is a dex of
 * its own, as the official client has for Let's Go: the generation's, with the game's changes in official
 * Pokemon, moves, abilities and items over it, its movepools and its tiers. They are in
 * partner/fangame-<game>.json (scripts/build-fangame.js), fetched when such a format is used, together with
 * the Partner section's file of the game, which has the custom Pokemon. No other format sees any of it.
 *
 * What a game changed is marked where it is read: the values in the list in colour, with the old ones when
 * the mouse is on them, and a line under the Pokemon in the team, "SpA 90 → 80".
 *
 * The rulesets with changed official Pokemon (Rebalanced, GPT; data/velvet/ruleset.js) are here in the same
 * way, over the ninth generation. They have several formats each: what differs from one to the next is in P.fan.
 *
 * Loaded after velvet-partner.js, whose loading and hooks it goes through.
 */
(function () {
	'use strict';
	var P = window.VelvetPartner;
	if (!P || !P.fan) return;

	var toID = function (s) { return window.toID(s || ''); };
	var has = function (o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); };
	var words = function (text) { return text ? text.split(' ') : []; };
	var toSet = function (list) { var out = {}; for (var i = 0; i < list.length; i++) out[list[i]] = 1; return out; };
	var esc = function (text) { return String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
	var GAMES = {};   // the game's id -> its file, once it is here
	var gameOf = function (format) { var id = toID(format); return has(P.fan, id) ? P.fan[id].id : ''; };

	/** Two characters a move: the movepools' shorthand. */
	function moves(data, text) {
		var out = [];
		for (var i = 0; i < (text || '').length; i += 2) out.push(data.moveIds[parseInt(text.substr(i, 2), 36)]);
		return out;
	}

	/** A game's file is here (velvet-partner.js has fetched it). */
	P.takeFan = function (id, data) {
		for (var format in P.fan) if (P.fan[format].id === id) data.format = P.fan[format];
		data.moveIds = words(data.moveIds);
		data.tierOf = {};
		data.tiers.forEach(function (tier) { words(tier[1]).forEach(function (mon) { data.tierOf[mon] = tier[0]; }); });
		GAMES[id] = data;
	};
	// A replay asks before this script is here.
	(P.fanFiles || []).forEach(function (file) { P.takeFan(file[0], file[1]); });

	/** Its dex: null where the client has no tables of older generations (yet). */
	P.fanDex = function (format) {
		var id = gameOf(format);
		if (!id || !window.BattleTeambuilderTable || !window.Dex) return null;
		if (!GAMES[id]) P.need('fangame-' + id);
		var data = GAMES[id];
		if (!data) return null;
		var mod = data.format.mod;
		if (!window.BattleTeambuilderTable[mod]) {
			var learnsets = {};
			Object.keys(data.learnsets).forEach(function (mon) {
				Object.defineProperty(learnsets, mon, { enumerable: true, configurable: true, get: function () {
					var learnset = {};
					moves(data, data.learnsets[mon]).forEach(function (move) { learnset[move] = data.format.gen + 'pqga'; });
					Object.defineProperty(learnsets, mon, { value: learnset, enumerable: true });
					return learnset;
				} });
			});
			window.BattleTeambuilderTable[mod] = {
				overrideSpeciesData: data.species, overrideMoveData: data.moves, overrideAbilityData: data.abilities, overrideItemData: data.items,
				overrideTier: data.tierOf, learnsets: learnsets,
			};
		}
		var dex = window.Dex.mod(mod);
		if (dex.velvetFan !== id) {
			dex.velvetFan = id;
			// Types of an older generation that this game has otherwise: Fairy in a fifth.
			for (var type in data.chart) {
				dex.cache.Types[type] = Object.assign({}, window.Dex.types.get(type), { exists: true, isNonstandard: null, damageTaken: data.chart[type] });
				var names = dex.types.names(), called = type.charAt(0).toUpperCase() + type.slice(1);
				if (names.length && names.indexOf(called) < 0) names.push(called);
			}
			// The client says physical or special by the type before the fourth generation; Vega has it by the move.
			if (dex.gen < 4) {
				var move = dex.moves.get;
				dex.moves.get = function () {
					var out = move.apply(this, arguments);
					var row = data.moves[out.id.replace(/^(hiddenpower).+/, '$1')];
					if (row && row.category) out.category = row.category;
					return out;
				};
			}
			// What a move does here is told in the game's words, after the number that is new.
			var get = dex.text.get;
			dex.text = Object.assign({}, dex.text, { get: function (effect) {
				var text = get.apply(this, arguments);
				var table = effect && { Move: 'move', Ability: 'ability', Item: 'item' }[effect.effectType];
				var said = table && data.changes[table][effect.id];
				var ours = table && { move: data.moves, ability: data.abilities, item: data.items }[table][effect.id] || {};
				if (!said && !ours.shortDesc) return text;
				var mark = said ? '[' + (said[0] || 'Changed') + '] ' : '';
				return Object.assign({}, text, { shortDesc: mark + (ours.shortDesc || text.shortDesc), desc: mark + (ours.desc || text.desc) });
			} });
		}
		return dex;
	};

	// ---- The builder's search.

	/** What velvet-partner.js leaves out of this format's lists: `ours` are the ids the Partner section brought, `foreign` RP's. */
	function hiddenIn(data, ours, foreign) {
		if (data.hidden) return data.hidden;
		var out = { only: toSet(Object.keys(data.tierOf)), pokemon: {}, move: {}, ability: {}, item: {}, type: {} };
		for (var mon in data.species) out.only[mon] = 1;
		['move', 'ability', 'item'].forEach(function (type) {
			var came = toSet(words(data.came[type]));
			var id;
			for (id in ours[type]) if (!came[id]) out[type][id] = 1;
			if (foreign) foreign[type].forEach(function (id) { if (!came[id]) out[type][id] = 1; });
			words(data.gone[type]).forEach(function (id) { out[type][id] = 1; });
		});
		(foreign ? foreign.pokemon : []).forEach(function (id) { if (!data.tierOf[id]) out.pokemon[id] = 1; });
		for (var type in ours.type) if (data.types.indexOf(type) < 0) out.type[type] = 1;
		return foreign ? data.hidden = out : out;
	}

	/** The search of a fan game's format: the generation's OU, with the game's dex, lists and tiers. */
	P.fanSearch = function (typedSearch, searchType, format, ours, foreign) {
		var dex = P.fanDex(format);
		var data = GAMES[gameOf(format)];
		var rules = P.fan[toID(format)];
		var out = toSet(words(rules.out));
		var stone = function (id) { return rules.stones === false && (!!dex.items.get(id).megaStone || !!dex.items.get(id).isPrimalOrb); };
		var typed = typedSearch(rules.as || 'gen' + data.format.gen + 'ou');
		if (!typed) return typed;
		typed.dex = dex;
		typed.velvetFormat = toID(format);
		typed.velvetHidden = hiddenIn(data, ours, foreign);
		// A format without Megas has no use for their stones.
		if (rules.stones === false) {
			var items = Object.assign({}, typed.velvetHidden.item);
			for (var id in window.BattleItems) if (stone(id)) items[id] = 1;
			typed.velvetHidden = Object.assign({}, typed.velvetHidden, { item: items });
		}
		typed.getTier = function (species) {
			var tier = data.tierOf[species.id] || data.tierOf[toID(species.baseSpecies)] || 'Illegal';
			return tier.length > 5 && tier !== 'Illegal' ? '' : tier; // no room for a name beside the picture
		};
		var strip = function (rows) { return P.strip(rows, typed.velvetHidden); };

		/** The client reads movepools from one table: for as long as it does, the game's are there. */
		var withLearnsets = function (work) {
			return function () {
				var tables = window.BattleTeambuilderTable, official = tables.learnsets;
				tables.learnsets = tables[data.format.mod].learnsets;
				try { return work.apply(this, arguments); } finally { tables.learnsets = official; }
			};
		};
		// They are whole there: nothing to add from a base form or a pre-evolution.
		typed.firstLearnsetid = function (mon) {
			var species = dex.species.get(mon);
			return data.learnsets[species.id] ? species.id : toID(species.battleOnly || species.baseSpecies);
		};
		typed.nextLearnsetid = function () { return ''; };
		typed.eggMovesOnly = function () { return false; };
		typed.canLearn = withLearnsets(typed.canLearn);
		var getBaseResults = withLearnsets(typed.getBaseResults);
		var getResults = typed.getResults;
		typed.getResults = withLearnsets(function () {
			var rows = strip(getResults.apply(this, arguments));
			// Over the moves, items and abilities of a changed Pokemon: what is changed.
			var change = searchType !== 'pokemon' && rows && this.species && note(dex, dex.species.get(this.species));
			return change ? [['html', change]].concat(rows) : rows;
		});
		typed.getBaseResults = function () {
			if (searchType === 'pokemon') {
				var rows = [];
				data.tiers.forEach(function (tier) {
					if (rules.banned.indexOf(tier[0]) >= 0) return;
					var ids = words(tier[1]).filter(function (id) { return !out[id] && (dex.species.get(id).isMega || !dex.species.get(id).battleOnly); });
					if (ids.length) rows.push(['header', tier[0]]);
					ids.forEach(function (id) { rows.push(['pokemon', id]); });
				});
				return rows;
			}
			var list = getBaseResults.apply(this, arguments) || [];
			if (searchType === 'item') {
				var there = {};
				list.forEach(function (row) { there[row[1]] = 1; });
				var species = dex.species.get(this.species || '').name;
				var own = [], more = [];
				words(data.came.item).forEach(function (id) {
					if (there[id] || stone(id)) return;
					var users = dex.items.get(id).itemUser;
					if (users && users.indexOf(species) >= 0) own.push(['item', id]); else if (!users) more.push(['item', id]);
				});
				if (more.length) list = list.concat([['header', 'Also in ' + data.format.name]], more);
				if (own.length) list = [['header', 'Specific to ' + species]].concat(own, list);
			}
			return strip(list);
		};
		return typed;
	};

	// ---- What is changed, where it is seen.

	var said = function (dex, species) {
		var data = dex && dex.velvetFan && GAMES[dex.velvetFan];
		var id = species && species.id;
		return data && id && (data.changes.pokemon[id] || (species.isCosmeticForme && data.changes.pokemon[toID(species.baseSpecies)])) || null;
	};
	var STATS = { HP: 'hp', Atk: 'atk', Def: 'def', SpA: 'spa', SpD: 'spd', Spe: 'spe' };
	/** All of it in a line: "Type Electric → Electric/Dark, SpA 95 → 100". */
	function line(change) {
		var out = [];
		if (change.types) out.push('Type ' + change.types.join(' → '));
		for (var stat in change.stats || {}) out.push(stat + ' ' + change.stats[stat].join(' → '));
		if (change.abilities) out.push((/ \/ /.test(change.abilities.join()) ? 'Abilities ' : 'Ability ') + change.abilities.join(' → '));
		if (change.weight) out.push('Weight ' + change.weight.join(' → ') + ' kg');
		if (change.moves) out.push('Moves ' + (change.moves[0] ? '+' + change.moves[0] : '') + (change.moves[0] && change.moves[1] ? ' ' : '') + (change.moves[1] ? '−' + change.moves[1] : ''));
		return out.join(', ');
	}
	/** (`brief`: without how many moves came and went.) */
	P.fanChange = function (dex, species, brief) {
		var change = said(dex, species);
		return change ? line(brief ? Object.assign({}, change, { moves: null }) : change) : '';
	};

	function note(dex, species) {
		var change = P.fanChange(dex, species);
		return change && '<p class="fanchange" title="' + esc(change) + '"><strong>' + esc(species.name) + ' in ' + esc(GAMES[dex.velvetFan].format.name) + ':</strong> ' + esc(change) + '</p>';
	}

	function installRows() {
		var rows = window.BattleSearch && window.BattleSearch.prototype;
		if (!rows || !rows.renderPokemonRow || !rows.renderMoveRow) return false;
		var pokemonRow = rows.renderPokemonRow;
		rows.renderPokemonRow = function (pokemon) {
			var html = pokemonRow.apply(this, arguments);
			var dex = this && this.engine && this.engine.dex;
			var change = said(dex, pokemon);
			if (!change || !(change.types || change.stats || change.abilities)) return html;
			html = html.replace('<a', '<a title="' + esc(P.fanChange(dex, pokemon)) + '"')
				.replace(/(<span class="col pokemonnamecol"[^>]*>)([\s\S]*?)(<\/span>)/, '$1$2<sup class="fanmark">*</sup>$3');
			for (var stat in change.stats || {}) {
				var up = change.stats[stat][1] > change.stats[stat][0];
				html = html.replace('<em>' + stat + '</em><br />' + change.stats[stat][1], '<em>' + stat + '</em><br /><span class="' + (up ? 'fanup' : 'fandown') + '">' + change.stats[stat][1] + '</span>');
			}
			if (change.types) html = html.replace('class="col typecol"', 'class="col typecol fannew"');
			(change.fresh || []).forEach(function (ability) {
				html = html.replace(new RegExp('(abilitycol[^>]*>(?:[^<]*<br />)?\\(?)' + ability + '(\\)?(?:<br />[^<]*)?</span>)'), '$1<span class="fanup">' + ability + '</span>$2');
			});
			return html;
		};
		// In a movepool, the ones the official Pokemon does not learn.
		var moveRow = rows.renderMoveRow;
		rows.renderMoveRow = function (move) {
			var html = moveRow.apply(this, arguments);
			var typed = this && this.engine && this.engine.typedSearch;
			var data = typed && this.engine.dex.velvetFan && GAMES[this.engine.dex.velvetFan];
			if (!data || !move || !typed.species) return html;
			var mon = toID(typed.species);
			data.fresh = data.fresh || {};
			var fresh = data.fresh[mon] || (data.fresh[mon] = toSet(moves(data, data.newMoves[mon])));
			if (!fresh[move.id]) return html;
			return html.replace(/(<span class="col movenamecol"[^>]*>)([\s\S]*?)(<\/span>)/, '$1$2<sup class="fanmark" title="New to it in ' + esc(data.format.name) + '">new</sup>$3');
		};
		var css = '.fanmark{color:#c0392b;font-weight:bold;font-size:7pt;margin-left:1px}.fanup,.fandown{color:#1e8449;font-weight:bold}.fandown{color:#c0392b}' +
			'.typecol.fannew{outline:1px solid #1e8449;outline-offset:1px;border-radius:3px}' +
			'.teamchartbox.individual .teamchart>li>.fanchange,.teamchartbox.individual .teamchart ol>li>.fanchange{display:none}' + // the results lie over it, and have it
			'.result .fanchange{padding:8px 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
			'.fanchange{clear:both;margin:0;padding:2px 6px;font-size:8pt;line-height:1.25;color:#555}.fanchange strong{color:#1e8449}' +
			'.dark .fanup,.dark .fanchange strong{color:#5fd38d}.dark .fandown,.dark .fanmark{color:#ff8a7a}.dark .fanchange{color:#bbb}';
		document.head.appendChild(document.createElement('style')).textContent = css;
		return true;
	}

	/**
	 * The builder keeps its team's dex by the generation, in several places. While one of these runs for a
	 * fan game's team, that generation's dex is the game's.
	 */
	var here = null;
	function during(format, work) {
		var before = here;
		here = P.fanDex(format);
		try { return work(); } finally { here = before; }
	}
	function installDex() {
		var dex = window.Dex;
		if (!dex || !dex.forGen || !dex.mod) return false;
		var forGen = dex.forGen, forFormat = dex.forFormat;
		dex.forGen = function (gen) { return here && +gen === here.gen ? here : forGen.apply(this, arguments); };
		if (forFormat) dex.forFormat = function (format) { return P.fanDex(format) || forFormat.apply(this, arguments); };
		return true;
	}
	/** A game whose players are at another level than 100 (Insurgence, 120): a Pokemon without one is. */
	function level(team, set) {
		var id = team && toID(team.format), format = P.fan[id];
		if (!format || !format.level) return;
		if (set && set.species && !set.level) set.level = format.level;
		// And one picked from the list from now on.
		if (window.BattleFormats && window.BattleFormats[id]) window.BattleFormats[id].teambuilderLevel = format.level;
	}
	function installBuilder() {
		var room = window.TeambuilderRoom && window.TeambuilderRoom.prototype;
		if (!room || !room.update || !room.renderSet) return false;
		var hook = function (method, formatOf) {
			var old = room[method];
			if (!old) return;
			room[method] = function () {
				var self = this, args = arguments;
				var format = formatOf.apply(this, args);
				if (!gameOf(format)) return old.apply(this, args);
				return during(format, function () { return old.apply(self, args); });
			};
		};
		var current = function () { return this.curTeam && this.curTeam.format; };
		hook('update', current);
		hook('focus', current);
		hook('changeFormat', function (format) { return format; });
		hook('edit', function (i) {
			var team = (window.Storage.teams || [])[+(i && i.currentTarget ? window.$(i.currentTarget).data('value') : i)];
			return team && team.format;
		});
		var renderSet = room.renderSet;
		room.renderSet = function (set) {
			level(this.curTeam, set);
			var html = renderSet.apply(this, arguments);
			var dex = this.curTeam && this.curTeam.dex;
			var change = set && set.species && dex && note(dex, dex.species.get(set.species));
			return change ? html.replace(/<\/li>$/, function () { return change + '</li>'; }) : html;
		};
		return true;
	}
	/** The builder's suggested spreads. */
	function installGuesser() {
		var Guesser = window.BattleStatGuesser;
		if (!Guesser) return false;
		if (Guesser.velvetFan) return true;
		var Ours = function (format) {
			var self = this;
			var dex = P.fanDex(format);
			Guesser.apply(self, arguments);
			if (dex) self.dex = dex;
		};
		Ours.prototype = Guesser.prototype;
		Ours.velvetFan = true;
		window.BattleStatGuesser = Ours;
		return true;
	}

	/**
	 * A battle, live or a replay, has its dex from its generation: from the format instead, whichever of the two is said last.
	 * The replay page is without the tables of older generations: they are fetched for such a replay, and its dex is set then.
	 * Its player loads the client's code a second time, over our hooks, and may draw before they are in again: drawn anew, then.
	 */
	var TABLES = 'https://play.pokemonshowdown.com/data/teambuilder-tables.js';
	var waiting = null;
	function wait(battle) {
		if (waiting) { if (waiting.indexOf(battle) < 0) waiting.push(battle); return; }
		waiting = [battle];
		var replay = /^\/replay\//.test(window.location.pathname);
		if (replay) document.head.appendChild(document.createElement('script')).src = TABLES;
		P.whenReady(function () {
			if (!window.BattleTeambuilderTable || (replay && !window.Dex.__velvetSprites)) return false;
			waiting.forEach(function (battle) {
				battle.dex = P.fanDex(battle.tier) || battle.dex;
				if (replay && battle.resetToCurrentTurn) battle.resetToCurrentTurn();
			});
			waiting = null;
		});
	}
	function installBattle() {
		var proto = window.Battle && window.Battle.prototype;
		if (!proto || !proto.runMajor) return false;
		var runMajor = proto.runMajor;
		proto.runMajor = function (args) {
			var out = runMajor.apply(this, arguments);
			if ((args[0] === 'tier' || args[0] === 'gen') && gameOf(this.tier)) {
				var dex = P.fanDex(this.tier);
				if (dex) this.dex = dex; else wait(this);
			}
			return out;
		};
		return true;
	}
	/** And what it is changed in, under its name when the mouse is on it; where everybody has an ability of their own (`told`), what that does too. */
	function installTooltips() {
		var tips = window.BattleTooltips && window.BattleTooltips.prototype;
		if (!tips || !tips.showPokemonTooltip) return false;
		var show = tips.showPokemonTooltip;
		tips.showPokemonTooltip = function (clientPokemon, serverPokemon) {
			var html = show.apply(this, arguments);
			var dex = this.battle && this.battle.dex;
			var poke = clientPokemon || serverPokemon;
			if (!dex || !dex.velvetFan || !poke) return html;
			var species = dex.species.get(poke.speciesForme || poke.name);
			if (GAMES[dex.velvetFan].format.told) {
				var ability = (clientPokemon && clientPokemon.ability) || (serverPokemon && (serverPokemon.ability || serverPokemon.baseAbility)) || species.abilities[0];
				var own = GAMES[dex.velvetFan].own.abilities[window.toID(ability)];
				if (own) html += '<p class="tooltip-section"><small>' + esc(own.name) + ':</small> ' + esc(own.shortDesc) + '</p>';
				return html;
			}
			var change = P.fanChange(dex, species, true);
			return change ? html + '<p class="tooltip-section"><small>In ' + esc(GAMES[dex.velvetFan].format.name) + ':</small> ' + esc(change) + '</p>' : html;
		};
		return true;
	}

	P.whenReady(installDex);
	P.whenReady(installRows);
	P.whenReady(installBuilder);
	P.whenReady(installGuesser);
	P.whenReady(installBattle);
	P.whenReady(installTooltips);
})();
