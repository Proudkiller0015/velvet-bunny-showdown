/**
 * The partner server's Pokemon, for the client (the Fangames section's formats, data/velvet/partner.js).
 *
 * They are only ever offered in those formats, each under the fan game it is from: a game's own format
 * has that game's and nothing else, All Fangames has all of them and the official ones. The
 * client keeps one dex for every format, so once they are loaded every other format's builder search
 * leaves them out: not listed, not "Illegal", not found by typing.
 *
 * Nothing of theirs is downloaded until somebody uses one of those formats. velvet-partner-data.js only
 * names the formats and the games; each game's Pokemon are a file of their own (partner/<game>.json,
 * and its learnsets, which only the builder reads), fetched the first time a Partner team is opened, a
 * Partner search made, or a Partner battle or replay drawn.
 *
 * Loaded after velvet-partner-data.js and before velvet-data.js, which draws them from the same table
 * as this server's other Pokemon (ART).
 */
(function () {
	'use strict';
	/**
	 * Where the pictures are: the one setting. Empty is this server's own sprites/partner/. With an
	 * address ("https://somebody.github.io/partner-pictures/") every partner picture comes from there,
	 * from the folder scripts/partner-pictures.py writes.
	 */
	var PICTURES = window.VELVET_PARTNER_PICTURES || '';

	var P = window.VelvetPartner;
	if (!P) return;

	// What the formats are to the client: National Dex with nothing taken out.
	var AS = 'gen9nationaldexag';
	var DATA = '/partner/';
	var TYPE_ICONS = '/sprites/partner/types/';
	var FX = '/sprites/partner/fx/';   // fields, weathers and hazards
	/** The format of the replay this page is, if it is one ("/replay/gen9allfangames-12"). */
	var REPLAY = (/^\/replay\/([a-z0-9]+)-/.exec(window.location.pathname) || [])[1];

	var has = function (o, k) { return !!o && Object.prototype.hasOwnProperty.call(o, k); };
	var toSet = function (list) { var out = {}; for (var i = 0; i < list.length; i++) out[list[i]] = 1; return out; };
	P.species = {}; P.moves = {}; P.abilities = {}; P.items = {};
	/** A format's id; an old one ("gen9partnervega", in replays and teams from when the section was "Partner") as it is today. */
	P.idOf = function (format) {
		var id = window.toID(format || '');
		return has(P.was, id) ? P.was[id] : id;
	};
	// (`fan`: the fan games' own formats, velvet-fangame.js. Theirs is the section's file of the game and one more.)
	P.fan = P.fan || {};
	P.isFormat = function (format) { var id = P.idOf(format); return has(P.formats, id) || has(P.fan, id); };
	/** Whose battle music a format plays (partner.js MUSIC); null for one that is none of these. */
	P.musicOf = function (format) {
		var id = P.idOf(format), fan = P.fan && has(P.fan, id) && P.fan[id].id, music = P.music || {};
		if (!fan && !has(P.formats, id)) return null;
		var game = fan || P.formats[id];
		return has(music, id) ? music[id] : has(music, game) ? music[game] : [game];
	};

	// Never listed, even here: the formes that are turned into, not picked. (A Mega is picked, as in
	// National Dex: that puts its stone on.)
	var picked = [], formes = [];
	var OURS = { pokemon: {}, move: {}, ability: {}, item: {}, type: {} };
	var foreign = null;
	var hidden = {};

	/**
	 * Each part of the client arrives in its own time (and a replay has no builder at all): `piece` runs
	 * as soon as what it needs is there, which it says by not returning false.
	 */
	function whenReady(piece) {
		if (piece() !== false) return;
		var tries = 0;
		// A page that opens on a battle or a replay plays it as soon as it has the engine: look more often there.
		var timer = setInterval(function () { if (piece() !== false || ++tries > 1200) clearInterval(timer); }, REPLAY || /^\/battle-/.test(window.location.pathname) ? 20 : 250);
	}

	/** Ours into one of the client's tables. A replay's player loads its data a second time, a new table over it: again, then. */
	function lay(table, into) {
		var on = null;
		var piece = function () {
			var now = table();
			if (!now || (now !== on && into(now) === false)) return false;
			on = now;
		};
		whenReady(piece);
		if (!REPLAY) return;
		var tries = 0;
		var timer = setInterval(function () { piece(); if (++tries > 1500) clearInterval(timer); }, 20);
	}

	// ---- Loading.

	var FIELDS = {};      // Fields: id -> { name, lasts }
	var HAZARDS = {};     // id -> { art, ours, size, scale, opacity, filter, layers or many }
	var loaded = {};      // file -> true, or the promise of one on its way
	function url(file) { return DATA + file + '.json?' + P.version; }
	function files(game, learnsets) {
		var out = ['foreign'];
		if (/^fangame-/.test(game)) {
			for (var f in P.fan) if ('fangame-' + P.fan[f].id === game) return out.concat(P.fan[f].games, game);
		}
		for (var g in P.games) if (!game || g === game) { out.push(g); if (learnsets) out.push(g + '-learnsets'); }
		return out;
	}
	function take(file, data) {
		if (loaded[file] === true) return;
		loaded[file] = true;
		if (file === 'fields') { FIELDS = data; return; }
		if (file === 'foreign') { foreign = data; hidden = {}; takeTypes(data.types); return; }
		if (/^fangame-/.test(file)) { takeGame(file, data.own); if (P.takeFan) P.takeFan(file.slice(8), data); else (P.fanFiles = P.fanFiles || []).push([file.slice(8), data]); }
		else if (/-learnsets$/.test(file)) takeLearnsets(data);
		else takeGame(file, data);
	}
	/**
	 * A game's Pokemon, now ('' is every game's). It waits for them: what asked is about to draw one, and
	 * neither the builder nor a battle can be told to wait. Usually they are here already (`soon`).
	 */
	P.need = function (game, learnsets) { fetchNow(files(game, learnsets)); };
	function fetchNow(list) {
		list.forEach(function (file) {
			if (loaded[file] === true) return;
			try {
				var xhr = new XMLHttpRequest();
				xhr.open('GET', url(file), false);
				xhr.send();
				if (xhr.status === 200) take(file, JSON.parse(xhr.responseText));
				else console.error('partner: ' + file + ' answered ' + xhr.status);
			} catch (e) { console.error('partner: could not load ' + file, e); }
		});
	}
	/** The same without waiting, for what will be wanted in a moment; `then` runs if anything arrived. */
	function soon(game, learnsets, then) {
		var coming = files(game, learnsets).filter(function (file) { return loaded[file] !== true; }).map(function (file) {
			return loaded[file] || (loaded[file] = fetch(url(file)).then(function (res) {
				if (!res.ok) throw new Error(file + ' answered ' + res.status);
				return res.json();
			}).then(function (data) { take(file, data); }).catch(function (e) {
				if (loaded[file] !== true) loaded[file] = null;
				console.error('partner:', e);
			}));
		});
		if (coming.length && then) Promise.all(coming).then(then);
	}
	P.gameOf = function (format) { var id = P.idOf(format); return has(P.fan, id) ? 'fangame-' + P.fan[id].id : P.formats[id]; };

	/** Rows into one of the client's tables. A lookup made too early left a "does not exist" there. */
	function rows(table, ours) {
		if (!table) return false;
		// Nor is a name of theirs short for an official one any more ("Wildfire" for G-Max Wildfire).
		for (var id in window.BattleAliases ? ours : {}) delete window.BattleAliases[id];
		for (id in ours) if (!table[id] || table[id].exists === false) table[id] = ours[id];
	}
	function takeGame(game, data) {
		var id;
		[['species', 'pokemon'], ['moves', 'move'], ['abilities', 'ability'], ['items', 'item']].forEach(function (t) {
			for (var id in data[t[0]]) { P[t[0]][id] = data[t[0]][id]; OURS[t[1]][id] = 1; }
		});
		for (id in data.species) (P.games[game] && !(data.species[id].battleOnly && !data.species[id].requiredItem) ? picked : formes).push(id);
		picked.sort();
		hidden = {};
		addArt(data);
		lay(function () { return window.BattlePokedex; }, function (table) { return rows(table, data.species); });
		lay(function () { return window.BattleMovedex; }, function (table) { return rows(table, data.moves); });
		lay(function () { return window.BattleAbilities; }, function (table) { return rows(table, data.abilities); });
		lay(function () { return window.BattleItems; }, function (table) { return rows(table, data.items); });
		lay(function () { return window.BattleText && window.BattleText.en; }, function () { return addText(data); });
		lay(function () { return window.BattleMoveAnims; }, function () { return addAnims(data.anims, data.bigger); });
		addFields(data.fields);
		for (id in data.sounds) SOUNDS[id] = data.sounds[id];
		for (id in data.hazards) HAZARDS[id] = data.hazards[id];
		whenReady(function () { return addSearch(data.search, data.aliases); });
	}
	/**
	 * The fan games' own types (Nuclear). Whoever asks for one by name gets it, but a list of all types
	 * does not have it: every other format has the same chart, and nothing Terastallizes into one.
	 */
	function takeTypes(types) {
		whenReady(function () {
			var chart = window.BattleTypeChart;
			if (!chart || !window.Dex || !Dex.getTypeIcon) return false;
			var search = [];
			for (var name in types) {
				var id = name.toLowerCase();
				for (var type in types[name].given) if (chart[type.toLowerCase()]) chart[type.toLowerCase()].damageTaken[name] = types[name].given[type];
				Object.defineProperty(chart, id, { value: { damageTaken: types[name].takes }, enumerable: false, configurable: true });
				OURS.type[id] = 1;
				search.push([id, 'type', '0000000000'.slice(0, id.length)]);
			}
			whenReady(function () { return addSearch(search, []); });
			// Their icons are ours: the other types' come from the official client's folder.
			var icon = function (src) {
				var name = (/sprites\/types\/([^\/.]+)\.png/.exec(src) || [])[1];
				return name && has(types, name) ? TYPE_ICONS + name + '.png' : '';
			};
			var getTypeIcon = Dex.getTypeIcon;
			Dex.getTypeIcon = function () {
				return getTypeIcon.apply(this, arguments).replace(/src="([^"]+)"/, function (all, src) { return icon(src) ? 'src="' + icon(src) + '"' : all; });
			};
			// Some places write the address themselves (the types a battle adds, a move's button).
			document.addEventListener('error', function (e) {
				var to = e.target && e.target.tagName === 'IMG' && e.target.src.indexOf(TYPE_ICONS) < 0 && icon(e.target.src);
				if (to) e.target.src = to;
			}, true);
		});
	}
	// "a b|c" is moves a and b, and c as an egg move. The builder's letters: '9' is what National Dex
	// asks for, 'a' the region-born mark, 'e' an egg move.
	function takeLearnsets(data) {
		var table = window.BattleTeambuilderTable && window.BattleTeambuilderTable.learnsets;
		if (!table) return;   // not in a battle or a replay
		for (var id in data) {
			var parts = data[id].split('|'), learnset = {};
			parts[0].split(' ').forEach(function (m) { if (m) learnset[m] = '9a'; });
			(parts[1] || '').split(' ').forEach(function (m) { if (m) learnset[m] = '9ae'; });
			table[id] = learnset;
		}
	}

	// ---- Pictures.

	var ART = null;
	/** velvet-data.js hands its table of pictures over when it has made it. */
	P.addArt = function (table) { ART = table; drawn.splice(0).forEach(addArt); };
	var drawn = [];
	/** In the shape velvet-data.js's ART has. A female drawn differently is `female`. */
	function addArt(data) {
		if (!ART) { drawn.push(data); return; }
		var at = PICTURES || 'partner/';
		var one = function (key, cry) {
			var front = data.art[key][0], back = data.art[key][1], more = data.art[key][2] || {};
			var file = function (a) { return [at + a[0], a[1], a[2]].concat(a[3] ? [true] : []); };
			var moves = function (suffix) { return [at + key + suffix + '-ani.webp', 96, 96]; };
			return {
				standard: true,
				still: { front: file(front), back: file(back) },
				animated: more.ani ? { front: moves(''), back: moves('-back') } : undefined,
				cry: more.cry ? 'audio/cries/partner/' + key + '.mp3' : undefined,
				icon: at + key + '-icon.png',
				cryurl: cry,
				builder: 'background-image:url(' + (PICTURES ? '' : '#SPRITES#') + at + front[0] + ');background-repeat:no-repeat;' +
					(front[3] ? 'background-size:104px auto;background-position:6px 12px;' :
						// A Digimon fills its square from edge to edge: smaller, or the box cuts its feet off.
						more.ani ? 'background-size:64px 64px;background-position:28px 17px;image-rendering:pixelated;' :
							'background-position:10px 5px;image-rendering:pixelated;'),
			};
		};
		// (Who has pictures of their own has only the cry of whom they look like.)
		for (var look in data.looks) if (!has(data.art, look)) LOOKS[look] = data.looks[look];
		for (var like in data.artOf) ART[like] = ART[data.artOf[like]]; // another's here already
		for (var id in data.species) {
			if (has(data.artOf, id) || has(LOOKS, id)) continue;
			// A fan game's own Pokemon has no official cry to play (a Digimon has one of its own: `cry`).
			var cry = data.species[id].num < 0 ? '' : 'audio/cries/' + (has(data.looks, id) ? data.looks[id] : data.species[id].baseSpecies).toLowerCase().replace(/[^a-z0-9]/g, '') + '.mp3';
			ART[id] = one(id, cry);
			if (data.art[id + '-f']) ART[id].female = one(id + '-f', cry);
		}
	}

	/** Whose picture somebody without one has: an official Pokemon's, asked for by its name. */
	var LOOKS = {};
	function installLooks() {
		var dex = window.Dex;
		if (!dex || !dex.getSpriteData || !dex.getPokemonIcon) return false;
		if (dex.velvetLooks) return true;
		dex.velvetLooks = true;
		var look = function (pokemon) {
			var name = !pokemon || typeof pokemon === 'string' ? pokemon : pokemon.getSpeciesForme ? pokemon.getSpeciesForme() : pokemon.speciesForme || pokemon.species || pokemon.name;
			var id = window.toID(name && name.name || name);
			return has(LOOKS, id) ? LOOKS[id] : '';
		};
		var getSpriteData = dex.getSpriteData;
		dex.getSpriteData = function (pokemon, isFront, options) {
			var as = look(pokemon);
			if (as && pokemon.getSpeciesForme) options = Object.assign({ gen: 9 }, options, { shiny: pokemon.shiny, gender: pokemon.gender });
			var data = getSpriteData.call(this, as || pokemon, isFront, options);
			// Somebody official who looks otherwise in this format (`skins`): whoever is seen, so a disguise gives nothing away.
			var battle = pokemon && pokemon.side && pokemon.side.battle, format = battle && P.fan && P.fan[window.toID(battle.tier)];
			var id = format && format.skins && window.toID(pokemon.speciesForme);
			var skin = id && has(format.skins, id) && !(pokemon.volatiles && pokemon.volatiles.transform) && format.skins[id];
			if (skin) {
				data.url = (PICTURES || '/sprites/partner/') + skin[0] + (isFront ? '' : '-back') + '.png';
				data.w = skin[1]; data.h = skin[2]; data.y = skin[3];
				data.pixelated = true;
			}
			return data;
		};
		var getPokemonIcon = dex.getPokemonIcon;
		dex.getPokemonIcon = function (pokemon, facingLeft) {
			var as = look(pokemon);
			var html = getPokemonIcon.call(this, as || pokemon, facingLeft);
			return as && pokemon.fainted ? html + ';opacity:.3;filter:grayscale(100%) brightness(.5)' : html;
		};
		var getTeambuilderSprite = dex.getTeambuilderSprite;
		if (getTeambuilderSprite) dex.getTeambuilderSprite = function (pokemon) {
			var as = look(pokemon), args = [].slice.call(arguments);
			if (as) args[0] = as;
			return getTeambuilderSprite.apply(this, args);
		};
	}
	lay(function () { return window.Dex; }, installLooks);

	/** A move that is heard: with somebody's cry, or with a file of ours. As loud as the player has effects, and not at all when muted. */
	function installSounds() {
		var scene = window.BattleScene && window.BattleScene.prototype, battle = window.Battle && window.Battle.prototype;
		if (!scene || !battle || !battle.useMove || !window.BattleSound) return false;
		if (battle.velvetSounds) return true;
		battle.velvetSounds = true;
		var useMove = battle.useMove;
		battle.useMove = function (pokemon, move) {
			var sound = move && SOUNDS[move.id];
			if (sound && this.scene && this.scene.animating) {
				try { BattleSound.playEffect(sound.cry ? window.Dex.getSpriteData(sound.cry, true).cryurl : sound); } catch (e) { /* the move goes on without */ }
			}
			return useMove.apply(this, arguments);
		};
	}
	var SOUNDS = {};
	lay(function () { return window.Battle; }, installSounds);

	/**
	 * Somebody who is called something else from a forme on (a format's `called`). The log keeps the first name, by which the
	 * client, and everybody else who reads it, tells the Pokemon of a team apart; what is shown is the other one.
	 */
	function installCalled() {
		var proto = window.Battle && window.Battle.prototype;
		if (!proto || !proto.parseDetails || !proto.runMajor || !proto.runMinor) return false;
		if (proto.velvetCalled) return true;
		proto.velvetCalled = true;
		var called = function (battle, forme) {
			var format = P.fan && P.fan[window.toID(battle.tier)];
			var id = window.toID(String(forme || '').split(',')[0]);
			return format && has(format.called, id) ? format.called[id] : '';
		};
		var parseDetails = proto.parseDetails;
		proto.parseDetails = function (name, ident, details, output) {
			var out = parseDetails.apply(this, arguments);
			var now = name && called(this, out.speciesForme);
			// (One of a request is given its first name again by the switch menu.)
			if (now) Object.defineProperty(out, 'name', { get: function () { return now; }, set: function () {}, enumerable: true, configurable: true });
			return out;
		};
		/** The log's own way to a name (BattleScene gives it one), and past it. */
		var hearNames = function (battle) {
			var parser = battle.scene && battle.scene.log && battle.scene.log.battleParser;
			if (!parser || parser.velvetNames) return;
			parser.velvetNames = true;
			var pokemonName = parser.pokemonName;
			parser.pokemonName = function (id) {
				var side = /^p[1-4]/.test(id || '') && !battle.velvetEvolving && !battle.ignoreNicks && !battle.ignoreOpponent && battle.sides[id.charAt(1) - 1];
				var ident = side && id.slice(0, 2) + id.slice(id.indexOf(':'));
				for (var i = 0; side && i < side.pokemon.length; i++) {
					var now = side.pokemon[i].ident === ident && called(battle, side.pokemon[i].speciesForme);
					if (now) return window.BattleTextParser.escapeReplace(now);
				}
				return pokemonName.apply(this, arguments);
			};
			var template = parser.template;
			parser.template = function (type) {
				var text = template.apply(this, arguments), word = type === 'transformMega' && megaWord(battle);
				return word ? text.replace('Mega Evolved', word[1]) : text;
			};
		};
		var evolves = function (run) {
			return function (args) {
				if (args[0] === 'tier') hearNames(this);
				if (args[0] === 'detailschange') {
					var now = called(this, args[2]), pokemon = now && this.getPokemon(args[1]);
					if (pokemon) pokemon.name = now;
				}
				this.velvetEvolving = args[0] === '-mega'; // that line still says who does it
				try { return run.apply(this, arguments); } finally { this.velvetEvolving = false; }
			};
		};
		proto.runMajor = evolves(proto.runMajor);
		proto.runMinor = evolves(proto.runMinor);
	}
	lay(function () { return window.Battle; }, installCalled);

	// ---- Text and animations.

	var WEATHERS = {};   // those of theirs that last five turns, whatever is held (New Moon has its rock, as official ones do)
	function addText(data) {
		var en = window.BattleText && window.BattleText.en;
		if (!en || !en.Moves || !en.Abilities || !en.Items) return false;
		[['Moves', data.moves], ['Abilities', data.abilities], ['Items', data.items]].forEach(function (t) {
			for (var id in t[1]) {
				var entry = en[t[0]][id] || (en[t[0]][id] = {});
				entry.name = t[1][id].name;
				entry.desc = t[1][id].desc;
				entry.shortDesc = t[1][id].shortDesc;
				var lines = data.text && data.text[id];
				for (var line in lines || {}) entry[line] = lines[line];
			}
		});
		// A weather's name and its "is hurt by" are looked for among the weathers. (Not every one is a move's: Eclipse.) So is a hazard no move has the name of.
		for (var id in data.text || {}) {
			var weather = data.text[id].weatherName;
			if (!en.Default || !weather && !(has(data.hazards, id) && !data.moves[id])) continue;
			en.Default[id] = data.text[id];
			if (weather && !data.text[id].longer) WEATHERS[id] = 1;
		}
	}
	/** The background of a weather or terrain of theirs: { id: [its picture, its colour, the text's, whether the picture is one of FX] }. */
	function addFields(fields) {
		var css = '';
		for (var id in fields || {}) {
			var field = fields[id], ours = field[3];
			css += '.' + id + 'weather{background:' + field[1] + ' url(' + (ours ? FX : Dex.resourcePrefix + 'fx/') + field[0] + ') no-repeat scroll center;' +
				(ours ? '' : 'background-blend-mode:multiply;') + 'color:' + field[2] + '}';
		}
		if (css) document.head.appendChild(document.createElement('style')).textContent = css;
	}
	/** An animation, everything in it so many times as big. */
	function magnified(anim, times) {
		return function (scene, participants) {
			var big = Object.create(scene);
			var size = function (at) { return at && Object.assign({}, at, { scale: (at.scale === undefined ? 1 : at.scale) * times }); };
			big.showEffect = function (effect, start, end, transition, after, css) {
				return scene.showEffect(effect, size(start), end && end.scale === undefined ? end : size(end), transition, after, css);
			};
			return anim.call(this, big, participants);
		};
	}
	/** A move of theirs is animated as an official one like it. */
	function addAnims(anims, bigger) {
		var table = window.BattleMoveAnims;
		if (!table || !table.tackle) return false;
		for (var id in anims || {}) {
			var like = table[anims[id]];
			if (table[id] || !like || !like.anim) continue;
			table[id] = { anim: has(bigger, id) ? magnified(like.anim, bigger[id]) : like.anim };
			if (like.prepareAnim) table[id].prepareAnim = like.prepareAnim;   // the turn it charges
		}
	}

	// ---- The teambuilder's search.

	/**
	 * Names into the index typing searches: a sorted list in which an alias row ("aevian") holds the
	 * place of the row it stands for, so every place is worked out again after the new rows are in.
	 */
	function addSearch(search, aliases) {
		var index = window.BattleSearchIndex, offsets = window.BattleSearchIndexOffset;
		if (!index) return false;
		var all = index.map(function (row, i) { return { row: row, offset: offsets ? offsets[i] : '' }; });
		var byId = {};
		all.forEach(function (entry) {
			if (entry.row.length > 2 && typeof entry.row[2] === 'number') entry.to = all[entry.row[2]];
			else byId[entry.row[1] + ':' + entry.row[0]] = entry;
		});
		var fresh = [];
		search.forEach(function (row) {
			var key = row[1] + ':' + row[0];
			if (byId[key]) return;
			fresh.push(byId[key] = { row: [row[0], row[1]], offset: row[2] });
		});
		aliases.forEach(function (row) {
			var to = byId[row[1] + ':' + row[2]];
			if (to) fresh.push({ row: [row[0], row[1], 0, row[3]], offset: '', to: to });
		});
		// New rows first among equals: a name of its own before a word of another's.
		all = fresh.concat(all);
		all.forEach(function (entry, i) { entry.was = i; });
		all.sort(function (a, b) { return a.row[0] < b.row[0] ? -1 : a.row[0] > b.row[0] ? 1 : a.was - b.was; });
		all.forEach(function (entry, i) { entry.at = i; });
		index.length = 0;
		if (offsets) offsets.length = 0;
		all.forEach(function (entry) {
			if (entry.to) entry.row[2] = entry.to.at;
			index.push(entry.row);
			if (offsets) offsets.push(entry.offset);
		});
	}

	/** What a Partner format leaves out: what only RP has, and in a game's own format all that is not the game's. */
	function hiddenIn(game) {
		if (hidden[game]) return hidden[game];
		var none = { pokemon: [], move: [], ability: [], item: [], type: [] };
		var from = foreign || none;
		var out = { pokemon: toSet(from.pokemon.concat(formes)), move: toSet(from.move), ability: toSet(from.ability), item: toSet(from.item), type: {} };
		if (game) {
			// (`takes`: the official Pokemon a game of Megas alone lets play. Of the Mega Stones, only its own.)
			out.only = toSet(picked.filter(function (id) { return P.species[id].game === game; }).concat(P.games[game].takes || []));
			if (P.games[game].megasOnly) for (var stone in window.BattleItems) if (window.BattleItems[stone].megaStone) out.item[stone] = 1;
			['move', 'ability', 'item'].forEach(function (type) {
				var own = toSet(P.games[game][type]);
				for (var id in OURS[type]) if (own[id]) delete out[type][id]; else out[type][id] = 1;
			});
			for (var type in OURS.type) if (!P.games[game].type || P.games[game].type.indexOf(type) < 0) out.type[type] = 1;
		}
		return hidden[game] = out;
	}
	/** The Pokemon of a Partner format, each game's under its name. */
	function listed(game, bases) {
		var out = [];
		for (var g in P.games) {
			if (game && g !== game) continue;
			out.push(['header', P.games[g].name]);
			picked.forEach(function (id) { if (P.species[id].game === g) out.push(['pokemon', id]); });
			if (!bases || !P.games[g].bases) continue;
			out.push(['header', 'With their stone or any other item']);
			P.games[g].bases.forEach(function (id) { out.push(['pokemon', id]); });
		}
		return out;
	}

	/** Without the rows `hide` names, nor a heading left with nothing under it. */
	function strip(list, hide) {
		if (!list) return list;
		var kept = [];
		for (var i = 0; i < list.length; i++) {
			var type = list[i][0], id = list[i][1];
			if (hide[type] && hide[type][id] || type === 'pokemon' && hide.only && !hide.only[id]) continue;
			kept.push(list[i]);
		}
		if (kept.length === list.length) return list;
		return kept.filter(function (row, at) { return row[0] !== 'header' || (kept[at + 1] && kept[at + 1][0] !== 'header'); });
	}

	P.strip = strip;
	P.whenReady = whenReady;

	function installSearch() {
		var search = window.DexSearch;
		if (!search || !search.prototype || !search.prototype.getTypedSearch) return false;
		if (search.__velvetPartner) return true;
		search.__velvetPartner = true;

		var getTypedSearch = search.prototype.getTypedSearch;
		search.prototype.getTypedSearch = function (searchType, format, speciesOrSet) {
			var id = P.idOf(format);
			if (has(P.fan, id) && P.fanSearch) {
				var self = this;
				P.need(P.gameOf(id));
				return P.fanSearch(function (as) { return getTypedSearch.call(self, searchType, as, speciesOrSet); }, searchType, id, OURS, foreign);
			}
			var here = has(P.formats, id);
			var game = here ? P.formats[id] : '';
			if (here) P.need(game, true);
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
				var list = getBaseResults.apply(this, arguments);
				if (searchType === 'pokemon') {
					list = game ? listed(game, true) : listed(game).concat(list || []);
				}
				if (searchType === 'item') {
					var species = window.toID(this.species || '');
					var own = [], other = [];
					// Other Pokemon's Crests do nothing here: they are found by typing.
					for (var id in P.items) {
						if ((P.items[id].itemUser || []).some(function (name) { return window.toID(name) === species; })) own.push(['item', id]);
						else if (!/crest$/.test(id)) other.push(['item', id]);
					}
					list = (list || []).concat(other);
					if (own.length) {
						// Under the heading the official stones have, if it has one.
						var headed = list[0] && list[0][0] === 'header' && /^Specific to /.test(list[0][1]);
						var heading = headed ? list[0] : ['header', 'Specific to ' + this.dex.species.get(species).name];
						list = [heading].concat(own, headed ? list.slice(1) : list);
					}
				}
				return strip(list, this.velvetHidden);
			};
			if (searchType === 'pokemon') {
				var getTier = typed.getTier;
				typed.getTier = function (species) { return species && OURS.pokemon[species.id] ? P.games[P.species[species.id].game].short : game && P.games[game].bases ? P.games[game].short : getTier.apply(this, arguments); };
			}
			return typed;
		};

		// Typed searches go through the whole index, not through the list above.
		var textSearch = search.prototype.textSearch;
		search.prototype.textSearch = function (query) {
			var list = textSearch.apply(this, arguments);
			var typed = this.typedSearch;
			if (!typed || !typed.velvetHidden) return list;
			list = strip(list, typed.velvetHidden);
			// A game's name lists its Pokemon ("rejuv", "reborn").
			var word = window.toID(query);
			if (typed.velvetGame !== undefined && typed.searchType === 'pokemon' && word.length > 3) {
				for (var g in P.games) {
					if (typed.velvetGame && g !== typed.velvetGame) continue;
					if (!P.games[g].name.split(/[^A-Za-z0-9]+/).some(function (w) { return !w.toLowerCase().indexOf(word); })) continue;
					list = listed(g, !!typed.velvetGame).concat(list.filter(function (row) { return row[0] !== 'html' && !(row[0] === 'pokemon' && P.species[row[1]] && P.species[row[1]].game === g); }));
				}
			}
			return this.results = list;
		};
		return true;
	}

	// ---- Who asks for them.

	/** Teams and stars saved under a format's old id go to the one of today, for good. */
	function renew() {
		var store = window.Storage, changed = false;
		(store.teams || []).forEach(function (team) {
			if (!team || !has(P.was, team.format)) return;
			team.format = P.was[team.format];
			changed = true;
		});
		if (changed) store.saveTeams();
		var stars = store.prefs && store.prefs('starredformats');
		changed = false;
		for (var id in stars) {
			if (!has(P.was, id)) continue;
			stars[P.was[id]] = stars[id];
			delete stars[id];
			changed = true;
		}
		if (changed) store.prefs('starredformats', stars);
	}
	/** The builder: an open Partner team needs them now, one in the list (its icons) as soon as they come. */
	function installBuilder() {
		var room = window.TeambuilderRoom;
		if (!room || !room.prototype || !room.prototype.update) return false;
		var update = room.prototype.update;
		room.prototype.update = function () {
			renew();
			if (this.curTeam && P.isFormat(this.curTeam.format)) P.need(P.gameOf(this.curTeam.format), true);
			return update.apply(this, arguments);
		};
		// Before the team is unpacked: its moves are named then.
		var edit = room.prototype.edit;
		room.prototype.edit = function (i) {
			var team = (window.Storage.teams || [])[+(i && i.currentTarget ? window.$(i.currentTarget).data('value') : i)];
			if (team && P.isFormat(team.format)) P.need(P.gameOf(team.format), true);
			return edit.apply(this, arguments);
		};
		return true;
	}
	/** Somebody with a Partner team gets their data with the page, and its icons once it is here. */
	function installTeams() {
		var store = window.Storage;
		if (!store || !store.whenTeamsLoaded || !store.whenTeamsLoaded.isLoaded) return false;
		renew();
		var theirs = (store.teams || []).filter(function (team) { return team && P.isFormat(team.format); });
		var games = {};
		theirs.forEach(function (team) { games[P.gameOf(team.format)] = 1; });
		for (var game in games) {
			soon(game, false, function () {
				(store.teams || []).forEach(function (team) { if (team && P.isFormat(team.format)) team.iconCache = ''; });
				var rooms = window.app && window.app.rooms || {};
				if (rooms.teambuilder && !rooms.teambuilder.curTeam) rooms.teambuilder.update();
				if (rooms[''] && rooms[''].updateFormats) rooms[''].updateFormats();
			});
		}
		return true;
	}
	/** Some weathers, rooms and screens last longer or shorter on a field: count down from there. */
	function turnsHere(battle, lasts, args, kwArgs) {
		if (args[0] === '-weather' ? kwArgs && kwArgs.upkeep : args[0] !== '-sidestart' && args[0] !== '-fieldstart') return;
		var id = window.toID(String(args[args[0] === '-sidestart' ? 2 : 1]).replace(/^move: /, ''));
		var turns = has(lasts, id) && lasts[id];
		if (!turns) return;
		var low = turns[0], high = turns[1];
		if (args[0] === '-weather') {
			battle.weatherTimeLeft = high;
			battle.weatherMinTimeLeft = low === high ? 0 : low;
		} else if (args[0] === '-sidestart') {
			var side = battle.getSide(args[1]).sideConditions[id];
			if (side) {
				side[2] = low;
				side[3] = low === high ? 0 : high;
			}
		} else {
			battle.pseudoWeather.forEach(function (room) {
				if (window.toID(room[0]) !== id) return;
				room[1] = low;
				room[2] = low === high ? 0 : high;
			});
		}
		battle.scene.updateWeather();
	}
	/**
	 * A field's picture where the backdrop was. That is bigger than what shows of it (700x500 for 640x360, for
	 * the moves that shake it): the picture is as wide, and around it is its own middle colour.
	 */
	function drawField(scene, id) {
		if (scene.$bg) scene.$bg.css({ background: '#444 url(' + FX + 'field-' + id + '.webp) no-repeat 0 60px / 700px 420px', opacity: 1 });
	}
	// Where a hazard's pictures lie, from the middle of the side: towards its trainer, and up.
	var SPOTS = [[-40, 12], [22, 38], [-12, 32], [48, 14], [8, 6]];
	function installHazards() {
		var scene = window.BattleScene && window.BattleScene.prototype, side = window.Side && window.Side.prototype, battle = window.Battle && window.Battle.prototype;
		if (!scene || !scene.addSideCondition || !side || !battle || !window.Sprite || !window.BattleEffects) return false;
		var draw = scene.addSideCondition;
		scene.addSideCondition = function (siden, id) {
			var hazard = has(HAZARDS, id) && HAZARDS[id];
			if (!hazard || !this.animating) return draw.apply(this, arguments);
			var side = this.battle.sides[siden], state = side.sideConditions[id];
			var sprites = this.sideConditions[siden][id] || (this.sideConditions[siden][id] = []);
			var many = hazard.many || Math.min(hazard.layers, state ? state[1] : 1);
			var art = hazard.ours ? { url: FX + hazard.art, w: hazard.size[0], h: hazard.size[1] } : window.BattleEffects[hazard.art];
			while (sprites.length < many) {
				var at = SPOTS[sprites.length];
				var sprite = new window.Sprite(art, { display: 'block', x: side.x + side.leftof(at[0]), y: side.y - at[1], z: side.z, scale: hazard.scale, opacity: hazard.opacity || 1 }, this);
				if (hazard.filter) sprite.$el.css('filter', hazard.filter);
				this.$spritesFront[+side.isFar].append(sprite.$el);
				sprites.push(sprite);
			}
		};
		// One more layer of a hazard that has them.
		var add = side.addSideCondition;
		side.addSideCondition = function (effect) {
			var hazard = effect && has(HAZARDS, effect.id) && HAZARDS[effect.id], state = this.sideConditions[effect && effect.id];
			if (hazard && hazard.layers && state) state[1]++;
			return add.apply(this, arguments);
		};
		// Court Change takes them across: the client only moves those it knows.
		var swap = battle.swapSideConditions;
		battle.swapSideConditions = function () {
			swap.apply(this, arguments);
			var one = this.sides[0], other = this.sides[1];
			for (var id in HAZARDS) {
				var a = one.sideConditions[id], b = other.sideConditions[id];
				if (!a && !b) continue;
				one.removeSideCondition(id);
				other.removeSideCondition(id);
				if (b) { one.sideConditions[id] = b; this.scene.addSideCondition(one.n, id); }
				if (a) { other.sideConditions[id] = a; this.scene.addSideCondition(other.n, id); }
			}
		};
		return true;
	}
	/**
	 * "(After stat modifiers:)": the client knows nothing of what a field, a Crest or a fan game's ability does
	 * to a stat, so the server says what the stats of a Pokemon in battle come to (`statsNow`, data/velvet/partner.js).
	 */
	function installStats() {
		var tips = window.BattleTooltips && window.BattleTooltips.prototype;
		if (!tips || !tips.calculateModifiedStats) return false;
		var calculate = tips.calculateModifiedStats;
		tips.calculateModifiedStats = function (clientPokemon, serverPokemon, stagesOnly) {
			var stats = calculate.apply(this, arguments);
			var now = !stagesOnly && serverPokemon && serverPokemon.statsNow;
			for (var stat in now || {}) if (has(stats, stat)) stats[stat] = now[stat];
			return stats;
		};
		return true;
	}
	/** A battle, live or a replay: its format is named before the first Pokemon is. */
	function installBattle() {
		var proto = window.Battle && window.Battle.prototype;
		if (!proto || !proto.runMajor || !proto.runMinor) return false;
		var runMajor = proto.runMajor;
		proto.runMajor = function (args) {
			if (args[0] === 'tier' && P.isFormat(args[1])) P.need(P.gameOf(args[1]));
			if (args[0] === 'tier' && P.fields.indexOf(P.idOf(args[1])) >= 0) fetchNow(['fields']);
			return runMajor.apply(this, arguments);
		};
		var changeWeather = proto.changeWeather;
		proto.changeWeather = function (weather, poke, isUpkeep) {
			if (!isUpkeep && WEATHERS[window.toID(weather)]) {
				changeWeather.apply(this, arguments);
				this.weatherTimeLeft = 5;
				this.weatherMinTimeLeft = 0;
				return this.scene.updateWeather();
			}
			return changeWeather.apply(this, arguments);
		};
		// The client takes "0 fnt" as final and would draw the Zombie Form with an empty HP bar.
		var runMinor = proto.runMinor;
		proto.runMinor = function (args) {
			if (args[0] === '-activate' && args[2] === 'ability: Resuscitation') {
				var poke = this.getPokemon(args[1]);
				if (poke) poke.fainted = false;
			}
			var field = args[0] === '-fieldstart' && has(FIELDS, window.toID(String(args[1]).replace(/^move: /, ''))) &&
				FIELDS[window.toID(args[1].replace(/^move: /, ''))];
			if (field) {
				// It lasts the whole battle: no turns to count.
				this.addPseudoWeather(field.name, 0, 0);
				drawField(this.scene, window.toID(args[1].replace(/^move: /, '')));
				this.scene.updateWeather();
				this.partnerField = field;
				return;
			}
			runMinor.apply(this, arguments);
			if (this.partnerField && this.partnerField.lasts) turnsHere(this, this.partnerField.lasts, args, arguments[1]);
		};
		return true;
	}

	/**
	 * On a page opened at a battle (a link, a reload) the battle can be here before this file is, drawn
	 * with Pokemon nobody knew yet: fetch them and have it drawn again, up to where it was.
	 */
	function catchUp() {
		if (REPLAY) return true;
		if (!ART || document.readyState === 'loading' || !window.app) return false;
		var rooms = window.app.rooms || {};
		for (var id in rooms) {
			var room = rooms[id], battle = room && room.battle;
			var format = (/^battle-([a-z0-9]+)-/.exec(id) || [])[1];
			if (!battle || !P.isFormat(format)) continue;
			P.need(P.gameOf(format));
			if (P.fields.indexOf(format) >= 0) fetchNow(['fields']);
			if (!battle.stepQueue || !battle.stepQueue.length || !battle.resetToCurrentTurn) continue;
			battle.resetToCurrentTurn();
			if (!room.updateControls) continue;
			room.controlsShown = false;
			room.updateControls();
		}
		return true;
	}

	/** A Pokemon asked to switch may sometimes stay (Emergency Exit in the Jungle Field): a button for that. */
	function installStay() {
		var room = window.BattleRoom && window.BattleRoom.prototype;
		if (!room || !room.updateSwitchControls) return false;
		var update = room.updateSwitchControls;
		room.updateSwitchControls = function () {
			update.apply(this, arguments);
			var at = this.choice && this.choice.choices.length;
			if (!this.request || !this.request.mayStay || !this.request.mayStay[at]) return;
			this.$controls.find('.whatdo').first().append(' <button name="partnerStay">Stay in</button>');
		};
		room.partnerStay = function () {
			if (!this.choice) return;
			this.choice.choices.push('pass');
			this.endChoice();
		};
		return true;
	}

	/** What a format calls Mega Evolution (its `mega`): the button's word, and the log's. */
	function megaWord(battle) {
		var format = battle && P.fan && P.fan[window.toID(battle.tier)];
		return format && format.mega;
	}
	function installMegaWord() {
		var room = window.BattleRoom && window.BattleRoom.prototype;
		if (!room || !room.updateMoveControls || !room.getPlayerChoicesHTML) return false;
		var update = room.updateMoveControls, chosen = room.getPlayerChoicesHTML;
		room.updateMoveControls = function () {
			var out = update.apply(this, arguments), word = megaWord(this.battle);
			if (word) this.$controls.find('input[name=megaevo]').each(function () {
				if (this.nextSibling) this.nextSibling.nodeValue = ' ' + word[0];
			});
			return out;
		};
		room.getPlayerChoicesHTML = function () {
			var html = chosen.apply(this, arguments), word = megaWord(this.battle);
			return word && html ? html.replace(/Mega Evolve, then/g, word[0] + ', then') : html;
		};
		return true;
	}

	/** Picking a field among the controls too: on a phone the chat, where the buttons are, is out of sight. */
	function installPick() {
		var room = window.BattleRoom && window.BattleRoom.prototype;
		if (!room || !room.updateTeamControls) return false;
		var update = room.updateTeamControls;
		room.updateTeamControls = function () {
			update.apply(this, arguments);
			if (P.fields.indexOf(this.id.split('-')[1]) < 0) return;
			fetchNow(['fields']);
			var picked = this.partnerPick || 'none';
			var options = '<option value="none">Any field</option>';
			for (var id in FIELDS) options += '<option value="' + id + '"' + (id === picked ? ' selected' : '') + '>' + FIELDS[id].name + '</option>';
			this.$controls.find('.controls').append('<p style="clear:both;margin:0;padding:8px 0 0 27px"><label>Field: <select class="button partnerpick">' + options + '</select></label></p>');
		};
		window.$(document).on('change', 'select.partnerpick', function () {
			if (window.app.curRoom) window.app.curRoom.send('/setfield ' + this.value);
		});
		// A button in the chat or the command: the list shows that pick too.
		var send = room.send;
		room.send = function (text) {
			var pick = /^\/setfield (\w+)$/.exec(text);
			if (pick && (pick[1] === 'none' || has(FIELDS, pick[1]))) {
				this.partnerPick = pick[1];
				this.$controls.find('.partnerpick').val(pick[1]);
			}
			return send.apply(this, arguments);
		};
		return true;
	}

	/** The longest of their names ("Venusaur-Swap-Style") reach the types beside them: those are set smaller, to end before. */
	function installNames() {
		var rows = window.BattleSearch && window.BattleSearch.prototype;
		if (!rows || !rows.renderPokemonRow) return false;
		var render = rows.renderPokemonRow;
		var pen = document.createElement('canvas').getContext('2d');
		rows.renderPokemonRow = function (pokemon) {
			var html = render.apply(this, arguments);
			if (!pokemon || !has(P.species, pokemon.id)) return html;
			return html.replace(/<span class="col pokemonnamecol">([\s\S]*?)<\/span>/, function (all, name) {
				var forme = pokemon.forme ? pokemon.forme.length + 1 : 0;
				var base = name.split('<small>')[0];
				pen.font = (/<b>/.test(base) ? 'bold ' : '') + '10pt Verdana, sans-serif'; // what was typed is in bold
				var wide = pen.measureText(pokemon.name.slice(0, pokemon.name.length - forme)).width;
				pen.font = '8pt Verdana, sans-serif';
				if (forme) wide += pen.measureText(pokemon.name.slice(-forme)).width;
				if (wide <= 124) return all;
				var size = Math.max(0.75, 124 / wide);
				return '<span class="col pokemonnamecol" style="overflow:hidden;text-overflow:ellipsis;font-size:' + (10 * size).toFixed(1) + 'pt">' +
					name.replace(/<small>/g, '<small style="font-size:' + (8 * size).toFixed(1) + 'pt">') + '</span>';
			});
		};
		return true;
	}

	whenReady(installSearch);
	whenReady(installNames);
	whenReady(installPick);
	whenReady(installMegaWord);
	whenReady(installStay);
	whenReady(installBuilder);
	whenReady(installTeams);
	whenReady(installBattle);
	whenReady(installHazards);
	whenReady(installStats);
	whenReady(catchUp);
	if (REPLAY && P.isFormat(REPLAY)) P.need(P.gameOf(REPLAY));
})();
