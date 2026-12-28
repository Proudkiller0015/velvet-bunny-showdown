/**
 * The partner server's Pokemon, for the client (the Partner section's formats, data/velvet/partner.js).
 *
 * They are only ever offered in those formats, each under the fan game it is from: a game's own format
 * has that game's and nothing else, Partner: Everything has all of them and the official ones. The client keeps one dex for every format, so their rows
 * go into it (a battle and a replay have to draw them), and every other format's builder search leaves
 * them out: not listed, not "Illegal", not found by typing.
 *
 * Loaded after velvet-partner-data.js and before velvet-data.js, which draws them from the same table
 * as this server's other Pokemon (ART) and puts the search rows below in with its own.
 */
(function () {
	'use strict';
	var P = window.VelvetPartner;
	if (!P) return;

	// What the formats are to the client: National Dex with nothing taken out.
	var AS = 'gen9nationaldexag';

	var toSet = function (list) { var out = {}; for (var i = 0; i < list.length; i++) out[list[i]] = 1; return out; };
	// Never listed, even here: the Megas and the Zombie forms, which are turned into, not picked.
	var picked = [], formes = [];
	for (var id in P.species) (P.species[id].battleOnly ? formes : picked).push(id);
	picked.sort();
	var OURS = { pokemon: toSet(picked.concat(formes)), move: toSet(Object.keys(P.moves)), ability: toSet(Object.keys(P.abilities)), item: toSet(Object.keys(P.items)) };
	/** What a Partner format leaves out: what only RP has, and in a game's own format the other games' things. */
	var hidden = {};
	function hiddenIn(game) {
		if (hidden[game]) return hidden[game];
		var out = { pokemon: toSet(P.foreign.pokemon.concat(formes)), move: toSet(P.foreign.move), ability: toSet(P.foreign.ability), item: toSet(P.foreign.item) };
		if (game) {
			out.only = toSet(picked.filter(function (id) { return P.species[id].game === game; }));
			['move', 'ability', 'item'].forEach(function (type) {
				var own = toSet(P.games[game][type]);
				for (var id in OURS[type]) if (!own[id]) out[type][id] = 1;
			});
		}
		return hidden[game] = out;
	}
	/** The Pokemon of a Partner format, each game's under its name. */
	function listed(game) {
		var rows = [];
		for (var g in P.games) {
			if (game && g !== game) continue;
			rows.push(['header', P.games[g].name]);
			picked.forEach(function (id) { if (P.species[id].game === g) rows.push(['pokemon', id]); });
		}
		return rows;
	}

	/** The pictures, in the shape velvet-data.js's ART has. A female drawn differently is `female`. */
	P.addArt = function (ART) {
		var one = function (key, cry) {
			var front = P.art[key][0], back = P.art[key][1];
			var file = function (a) { return ['partner/' + a[0], a[1], a[2]].concat(a[3] ? [true] : []); };
			return {
				standard: true,
				still: { front: file(front), back: file(back) },
				icon: 'partner/' + key + '-icon.png',
				cryurl: cry,
				builder: 'background-image:url(#SPRITES#partner/' + front[0] + ');background-repeat:no-repeat;' +
					(front[3] ? 'background-size:104px auto;background-position:6px 12px;' : 'background-position:10px 5px;image-rendering:pixelated;'),
			};
		};
		for (var id in P.species) {
			var cry = 'audio/cries/' + P.species[id].baseSpecies.toLowerCase().replace(/[^a-z0-9]/g, '') + '.mp3';
			ART[id] = one(id, cry);
			if (P.art[id + '-f']) ART[id].female = one(id + '-f', cry);
		}
	};

	// velvet-data.js puts VelvetBuffs' search rows and aliases into the builder's index.
	if (window.VelvetBuffs) {
		window.VelvetBuffs.search = (window.VelvetBuffs.search || []).concat(P.search);
		window.VelvetBuffs.searchAliases = (window.VelvetBuffs.searchAliases || []).concat(P.aliases);
	}

	/** Without the rows `hidden` names, nor a heading left with nothing under it. */
	function strip(rows, hidden) {
		if (!rows) return rows;
		var kept = [];
		for (var i = 0; i < rows.length; i++) {
			var type = rows[i][0], id = rows[i][1];
			if (hidden[type] && hidden[type][id] || type === 'pokemon' && hidden.only && !hidden.only[id]) continue;
			kept.push(rows[i]);
		}
		if (kept.length === rows.length) return rows;
		return kept.filter(function (row, at) { return row[0] !== 'header' || (kept[at + 1] && kept[at + 1][0] !== 'header'); });
	}

	function installSearch() {
		var search = window.DexSearch;
		if (!search || !search.prototype || !search.prototype.getTypedSearch) return false;
		if (search.__velvetPartner) return true;
		search.__velvetPartner = true;

		var getTypedSearch = search.prototype.getTypedSearch;
		search.prototype.getTypedSearch = function (searchType, format, speciesOrSet) {
			var id = window.toID(format || '');
			var here = Object.prototype.hasOwnProperty.call(P.formats, id);
			var game = here ? P.formats[id] : '';
			var typed = getTypedSearch.call(this, searchType, here ? AS : format, speciesOrSet);
			if (!typed) return typed;
			typed.velvetHidden = here ? hiddenIn(game) : OURS;
			var getResults = typed.getResults;
			typed.getResults = function () { return strip(getResults.apply(this, arguments), this.velvetHidden); };
			if (!here) return typed;

			typed.velvetFormat = id;
			typed.velvetGame = game;
			var getBaseResults = typed.getBaseResults;
			typed.getBaseResults = function () {
				var rows = getBaseResults.apply(this, arguments);
				if (searchType === 'pokemon') {
					rows = game ? listed(game) : listed(game).concat(rows || []);
				}
				if (searchType === 'item') {
					var species = window.toID(this.species || '');
					var own = [], other = [];
					for (var id in P.items) (window.toID(P.items[id].itemUser[0]) === species ? own : other).push(['item', id]);
					rows = (rows || []).concat(other);
					if (own.length) rows = [['header', 'Specific to ' + P.species[species].name]].concat(own, rows);
				}
				return strip(rows, this.velvetHidden);
			};
			if (searchType === 'pokemon') {
				var getTier = typed.getTier;
				typed.getTier = function (species) { return species && OURS.pokemon[species.id] ? P.games[P.species[species.id].game].short : getTier.apply(this, arguments); };
			}
			return typed;
		};

		// Typed searches go through the whole index, not through the list above.
		var textSearch = search.prototype.textSearch;
		search.prototype.textSearch = function (query) {
			var rows = textSearch.apply(this, arguments);
			var typed = this.typedSearch;
			if (!typed || !typed.velvetHidden) return rows;
			rows = strip(rows, typed.velvetHidden);
			// A game's name lists its Pokemon ("rejuv", "reborn").
			var word = window.toID(query);
			if (typed.velvetGame !== undefined && typed.searchType === 'pokemon' && word.length > 3) {
				for (var g in P.games) {
					if (typed.velvetGame && g !== typed.velvetGame) continue;
					if (!P.games[g].name.split(/[^A-Za-z0-9]+/).some(function (w) { return !w.toLowerCase().indexOf(word); })) continue;
					rows = listed(g).concat(rows.filter(function (row) { return row[0] !== 'html' && !(row[0] === 'pokemon' && P.species[row[1]] && P.species[row[1]].game === g); }));
				}
			}
			return this.results = rows;
		};
		return true;
	}

	var TEXT = {
		Moves: {
			arenitewall: { start: '  A wall of sand rose around {TEAM}!', end: "  {TEAM}'s wall of sand crumbled!" },
		},
		Abilities: {
			resuscitation: { activate: '  {POKEMON} came back in its Zombie Form!' },
		},
	};
	var LIKE = {
		irritation: ['bugbuzz'], poisonsweep: ['poisonjab', 'lowsweep'], slashandburn: ['leafblade'], stackingshot: ['machpunch'], magmadrift: ['lavaplume', 'heatwave'],
		arenitewall: ['shoreup', 'reflect'], quicksilverspear: ['smartstrike', 'ironhead'], deluge: ['liquidation', 'waterfall'], wakeupshock: ['thunderpunch', 'spark'],
		mudbarrage: ['mudshot', 'mudslap'], hexingslash: ['shadowclaw'], mirrorbeam: ['flashcannon'], etherealtempest: ['hurricane', 'airslash'],
		vileassault: ['gunkshot', 'poisonjab'], injection: ['gigadrain', 'flashcannon'], radiantclaw: ['playrough', 'dragonclaw'], solarflare: ['flareblitz', 'fireblast'],
		hoarfrostmoon: ['moonblast', 'icebeam'], cauterize: ['mysticalfire', 'flamethrower'],
	};

	function rows(table, ours) {
		if (!table) return false;
		for (var id in ours) if (!table[id]) table[id] = ours[id];
		return true;
	}
	function installText() {
		var en = window.BattleText && window.BattleText.en;
		if (!en || !en.Moves || !en.Abilities || !en.Items) return false;
		[['Moves', P.moves], ['Abilities', P.abilities], ['Items', P.items]].forEach(function (t) {
			for (var id in t[1]) {
				var entry = en[t[0]][id] || (en[t[0]][id] = {});
				entry.name = t[1][id].name;
				entry.desc = t[1][id].desc;
				entry.shortDesc = t[1][id].shortDesc;
				var lines = TEXT[t[0]] && TEXT[t[0]][id];
				for (var line in lines || {}) entry[line] = lines[line];
			}
		});
		return true;
	}
	function installAnims() {
		var anims = window.BattleMoveAnims;
		if (!anims || !anims.tackle) return false;
		for (var id in LIKE) {
			for (var i = 0; i < LIKE[id].length && !anims[id]; i++) if (anims[LIKE[id][i]] && anims[LIKE[id][i]].anim) anims[id] = { anim: anims[LIKE[id][i]].anim };
		}
		return true;
	}

	// The client takes "0 fnt" as final and would draw the Zombie Form with an empty HP bar.
	function installRevival() {
		var proto = window.Battle && window.Battle.prototype;
		if (!proto || !proto.runMinor) return false;
		var runMinor = proto.runMinor;
		proto.runMinor = function (args) {
			if (args[0] === '-activate' && args[2] === 'ability: Resuscitation') {
				var poke = this.getPokemon(args[1]);
				if (poke) poke.fainted = false;
			}
			return runMinor.apply(this, arguments);
		};
		return true;
	}

	// Each table arrives in its own time (and a replay has no builder at all): every piece goes in as
	// soon as what it adds to is there.
	var left = [
		function () { return rows(window.BattlePokedex, P.species); },
		function () { return rows(window.BattleMovedex, P.moves); },
		function () { return rows(window.BattleAbilities, P.abilities); },
		function () { return rows(window.BattleItems, P.items); },
		function () { return rows(window.BattleTeambuilderTable && window.BattleTeambuilderTable.learnsets, P.learnsets); },
		installText, installSearch, installAnims, installRevival,
	];
	var tries = 0;
	function attempt() {
		left = left.filter(function (piece) { return !piece(); });
		if (!left.length || ++tries > 1200) clearInterval(timer);
	}
	var timer = setInterval(attempt, 250);
	attempt();
})();
