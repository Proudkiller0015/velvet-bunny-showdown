'use strict';
/* eslint-disable no-empty */
try {
	// RP Random Battle needs the random team generator taught about the Pokemon
	// this server buffs. Done here because this file is loaded inside the
	// simulator process, which is the process that builds the teams - patching
	// it from the server's own entry point would never reach them.
	require('../data/velvet/random-sets.js').installRandomSets();
} catch (e) {
	console.log('[velvet] RP Random Battle sets unavailable: ' + e.message);
}
/**
 * Formats this server adds, on top of Showdown's own.
 *
 * Copied into the package's dist/config before boot, which is where the
 * simulator looks - sim/dex-formats.js resolves `config/custom-formats`
 * relative to dist/sim, which is a different directory to the one the server
 * config lives in. Being a supported hook rather than an edit to the package's
 * own format list, it survives upgrades.
 *
 * They all live in one section, RP, which the server lifts to the top of the
 * format list on boot (see rpSectionFirst() in showdown-config.js).
 *
 * The section is declared once, as its own entry. A format must NOT carry a
 * `section` of its own: the merge that joins this list to Showdown's reads any
 * entry with one as a section marker, so a tagged format is silently dropped -
 * which is exactly what happened, and it took every RP format with it.
 */

/**
 * Mega Evolution, Dynamax and Terastallization: all three, one each per side,
 * and one per Pokemon.
 *
 * Each belongs to a different generation and the engine only offers the one
 * that matches. Dynamax is refused twice over outside generation 8 - a side
 * begins with its one use already spent, and the check that reads that flag
 * refuses anyway - while a Pokemon holding a Mega Stone is quietly barred from
 * the other two, because no format has ever had to think about a Pokemon that
 * could do all three.
 *
 * "Once per side" needs no help: the engine already clears the option from
 * every team-mate as soon as one of them uses it. What is added here is the
 * crossover, and it is patched onto the battle in hand rather than onto the
 * classes, so no other format on this server sees any of it.
 */
function allGimmicks() { gimmicks(this, true); }
/**
 * The tiers under Ubers have Mega Evolution and Z-Moves, but no Terastallization and no Dynamax
 * (the owner, 30 Dec 2026).
 */
function underUberGimmicks() { gimmicks(this, false); }
function gimmicks(battle, teraAndDynamax) {

	/** One gimmick to a Pokemon: using any of them uses up the others. */
	const spend = pokemon => {
		if (!pokemon) return;
		pokemon.m.rpGimmickUsed = true;
		pokemon.canMegaEvo = null;
		pokemon.canMegaEvoX = null;
		pokemon.canMegaEvoY = null;
		pokemon.canTerastallize = null;
		pokemon.canUltraBurst = null;
	};

	/*
	 * Each gimmick only exists from the generation that invented it.
	 *
	 * RP runs in eight generations now, and handing a Gen 4 battle the
	 * Terastallization code is not "all three gimmicks", it is a crash waiting
	 * for somebody to click something. Mega Evolution starts in 6, Dynamax in 8,
	 * Terastallization in 9, and each block below is gated on its own.
	 */
	const hasMega = battle.gen >= 6;
	const hasDynamax = teraAndDynamax && battle.gen >= 8;
	const hasTera = teraAndDynamax && battle.gen >= 9;
	const hasZMove = battle.gen >= 7;

	for (const side of battle.sides) {
		// Everything Dynamax needs - the volatile, the Max moves, the base power
		// tables - is still in the ninth-generation data, marked as belonging to
		// the past. Only the two refusals are in the way.
		if (hasDynamax) {
			side.dynamaxUsed = false;
			side.canDynamaxNow = function () { return !this.dynamaxUsed; };
		}

		for (const pokemon of side.pokemon) {
			// Terastallization is taken away from two kinds of Pokemon before a
			// battle starts: anyone holding a Mega Stone (the engine keeping two
			// mechanics apart) and everyone at all under National Dex's Terastal
			// Clause. RP offers all three, so it is handed back here - at the start
			// of the battle, where the tier's own rules have already been applied and
			// undoing one cannot take the format list down with it.
			if (hasTera && !pokemon.canTerastallize && pokemon.teraType) {
				pokemon.canTerastallize = pokemon.teraType;
			}

			if (hasDynamax) {
				const dynamaxRequest = pokemon.getDynamaxRequest.bind(pokemon);
				pokemon.getDynamaxRequest = function (skipChecks) {
					/*
					 * Two questions share this method, and only one of them is ours.
					 *
					 * Without skipChecks it means "may this Pokemon Dynamax now",
					 * which a spent gimmick refuses. With skipChecks it means "what
					 * are its Max moves called" - and that is what the engine asks to
					 * fill in the buttons on every turn a Pokemon is *already*
					 * Dynamaxed. Refusing that one is why the menu went back to
					 * showing Imperial Torrent and Roost on turns two and three,
					 * while the Pokemon was really using Max Geyser and Max Guard.
					 */
					if (this.m.rpGimmickUsed && !skipChecks) return undefined;
					// The engine refuses Dynamax to anyone holding a Mega Stone or a
					// Z-crystal - two rules about not mixing generations rather than
					// about balance, which is the one thing this format is for. Both
					// are hidden for the length of the question and put straight back.
					const stone = this.canMegaEvo;
					const item = this.item;
					this.canMegaEvo = null;
					if (this.getItem().zMove) this.item = '';
					try {
						return dynamaxRequest(skipChecks);
					} finally {
						this.canMegaEvo = stone;
						this.item = item;
					}
				};
			}
		}
	}

	const actions = battle.actions;
	if (hasDynamax) eternamaxGimmick(battle);
	if (hasMega && actions.runMegaEvo) {
		const runMegaEvo = actions.runMegaEvo.bind(actions);
		actions.runMegaEvo = function (pokemon) {
			const evolved = runMegaEvo(pokemon);
			if (evolved) spend(pokemon);
			return evolved;
		};
	}

	if (hasTera && actions.terastallize) {
		const terastallize = actions.terastallize.bind(actions);
		actions.terastallize = function (pokemon) {
			const result = terastallize(pokemon);
			spend(pokemon);
			return result;
		};
	}

	// Dynamax has no method of its own - the battle applies it inline - so it is
	// caught where the action is run rather than where it is written.
	/*
	 * Z-moves are the fourth gimmick, and they play by the same rule.
	 *
	 * A Z-crystal holder can Mega Evolve, Dynamax or Terastallize instead - the
	 * engine forbids all three, for the same not-mixing-generations reason it
	 * forbids everything else here - and doing so costs them the Z-move.
	 * Firing the Z-move first costs them the other three. One per Pokemon,
	 * whichever they reach for.
	 */
	if (hasZMove && actions.canZMove) {
		const canZMove = actions.canZMove.bind(actions);
		actions.canZMove = function (pokemon) {
			if (pokemon.m.rpGimmickUsed) return undefined;
			return canZMove(pokemon);
		};

		// Where a Z-move is actually fired: the engine sets `side.zMoveUsed` here
		// and nowhere else, so this is the one place that knows it happened.
		const runMove = actions.runMove.bind(actions);
		actions.runMove = function (moveOrMoveName, pokemon, targetLoc, options) {
			const result = runMove(moveOrMoveName, pokemon, targetLoc, options);
			if (options && options.zMove) spend(pokemon);
			return result;
		};
	}

	if (hasDynamax) {
		const runAction = battle.runAction.bind(battle);
		battle.runAction = function (action) {
			const result = runAction(action);
			if (action.choice === 'runDynamax') {
				spend(action.pokemon);
				// The side's Dynamax is gone, and Eternamax is that same button.
				for (const ally of action.pokemon.side.pokemon) if (ally.m.rpEternamax) ally.canUltraBurst = null;
			}
			return result;
		};
	}
}

/**
 * Eternamax, in place of Eternatus's Dynamax (10 Oct 2026, the owner: "eternamax to replace
 * eternatus dmax button ... count kinda as a replacement for gmax ... its kinda like ultra burst").
 *
 * Eternatus can't Dynamax. One flagged Gigantamax in the builder (allowed where Eternamax is,
 * AG and up - see the validateSet wrapper) gets the Ultra Burst action instead, and using it
 * turns it into Eternatus-Eternamax for the rest of the battle: new stats, new HP, ordinary
 * moves. It is the side's Dynamax - using either spends the other - and, like every gimmick
 * here, that Pokemon's one gimmick. Eternatus itself is never swapped out of the team.
 */
function eternamaxGimmick(battle) {
	for (const side of battle.sides) {
		for (const pokemon of side.pokemon) {
			if (pokemon.baseSpecies.id !== 'eternatus' || !pokemon.set.gigantamax) continue;
			pokemon.m.rpEternamax = true;
			pokemon.canUltraBurst = 'Eternatus-Eternamax';
		}
	}
	const actions = battle.actions;
	const runMegaEvo = actions.runMegaEvo.bind(actions);
	actions.runMegaEvo = function (pokemon) {
		if (!pokemon.m.rpEternamax || !pokemon.canUltraBurst || pokemon.canMegaEvo) return runMegaEvo(pokemon);
		if (!pokemon.side.canDynamaxNow()) { pokemon.canUltraBurst = null; return false; }
		pokemon.formeChange('Eternatus-Eternamax', null, true);
		battle.add('-message', `${pokemon.name} unleashed its Eternamax form!`);
		pokemon.side.dynamaxUsed = true;
		for (const ally of pokemon.side.pokemon) ally.canUltraBurst = null;
		battle.runEvent('AfterMega', pokemon);
		return true;
	};
}

/**
 * Moves without the level they are learned at.
 *
 * A level 5 Charizard that knows Flamethrower is the point of an RP tier: the
 * character is who they are, and the number beside the name is a detail of the
 * story rather than a record of how much grinding happened.
 *
 * Only the level is lifted. The move still has to be one that Pokemon can
 * actually learn - Blissey cannot have Flamethrower here any more than
 * anywhere else - because a tier where movepools are free is a different tier,
 * and that one is RP Battle.
 *
 * `this` is the validator, so calling its own checkCanLearn runs the real
 * check, with the level briefly set to the highest anything is learned at.
 */
/**
 * The TMs a cut Pokemon never got offered, because it was not there.
 *
 * Built by scripts/build-cut-moves.js and explained there. Short version: every
 * machine move generations 8 and 9 introduced was handed to the Pokemon
 * standing in those games, and the four hundred and fifty-four that had been
 * cut got none of them - Tera Blast included, which seven hundred and
 * twenty-seven of the seven hundred and thirty-three present Pokemon learn. RP
 * hands Terastallization back to every tier, so here that is a Pokemon that can
 * Terastallize and has nothing to do with it.
 *
 * Missing is fine and is the case on a fresh checkout: nothing is granted and
 * the check below behaves exactly as it did before the table existed.
 */
let CUT_MOVES = {};
try {
	CUT_MOVES = require('../data/velvet/cut-moves.json');
} catch (e) {
	console.log('[velvet] no cut-moves.json; run scripts/build-cut-moves.js - ' + e.message);
}

/**
 * Is this one of them, for this Pokemon?
 *
 * The table is keyed by base species, because that is the level the measurement
 * was made at and because a forme's movepool is its base form's - Rotom-Heat
 * has no learnset of its own, and neither does a Mega. So the base form is
 * asked first and the forme only if it somehow has its own row.
 */
/*
 * The starter moves the games never gave them (Patch 1.4).
 *
 * Built by scripts/build-rp-moves.js and read exactly the way CUT_MOVES is: a
 * starter line gets the coverage its own first type received everywhere else,
 * and nothing else. Meganium has never learned Earth Power in any game, which
 * is the complaint this answers.
 */
let RP_MOVES = {};
try {
	RP_MOVES = require('../data/velvet/rp-moves.json');
} catch (e) {
	console.log('[velvet] no rp-moves.json; run scripts/build-rp-moves.js - ' + e.message);
}

// Quiet grants (data/velvet/quiet-moves.json): ordinary moves, not Awakened ones.
let QUIET_MOVES = {};
try { QUIET_MOVES = require('../data/velvet/quiet-moves.json'); } catch (e) { /* none */ }
function grantedToCut(dex, species, move) {
	const base = species.baseSpecies && species.baseSpecies !== species.name ?
		dex.species.get(species.baseSpecies) : species;
	const list = [...(CUT_MOVES[base.id] || []), ...(CUT_MOVES[species.id] || []), ...(RP_MOVES[base.id] || RP_MOVES[species.id] || []), ...(QUIET_MOVES[base.id] || []), ...(QUIET_MOVES[species.id] || [])];
	return list.includes(move.id);
}

/*
 * Forms that differ from their base in looks only. Officially the first two have no movepool of their own and use
 * the base's; RP handing them Wave Charge gave them one with that single move in it, and every other move was refused
 * (30 Dec 2026). The rest missed the odd move their base was given here.
 */
const SAME_BUT_LOOKS = {
	basculinbluestriped: 'basculin', tatsugiridroopy: 'tatsugiri', tatsugiristretchy: 'tatsugiri',
	sinisteaantique: 'sinistea', polteageistantique: 'polteageist',
};
/**
 * One of our own moves, known by something this evolved from (or by plain Kyurem, for the fusions). The games refuse
 * an Alolan Marowak what its Cubone learned elsewhere, as no Cubone could be brought to Alola: our moves come from no game.
 */
function ourMoveInTheLine(dex, species, move) {
	if (move.num >= 0) return false;
	const knows = s => !!((dex.data.Learnsets[s.id] || {}).learnset || {})[move.id];
	if (species.baseSpecies === 'Kyurem' && knows(dex.species.get('Kyurem'))) return true;
	for (let at = species; at.prevo;) {
		at = dex.species.get(at.prevo);
		if (knows(at)) return true;
	}
	return false;
}

/**
 * The learn check every RP tier uses, and the things it forgives.
 *
 * The level is the first: RP does not care that Charizard learns Flamethrower
 * at 41 when the set is level 50, so the check is asked at 100 and the real
 * level put back.
 *
 * The TM a cut Pokemon never had the chance to be taught is the second, and it
 * is only forgiven after the ordinary check has already said no - so nothing
 * here can make an illegal set legal for any other reason. A move it could not
 * learn for a different reason is refused with that reason, unchanged.
 *
 * Both are RP's own. This function is the whole of the difference, which is why
 * it is the only place the table is read: National Dex on this server is
 * Smogon's National Dex.
 */
function levelFreeMoves(move, species, setSources, set) {
	const level = set.level;
	set.level = 100;
	try {
		const problem = this.checkCanLearn(move, species, setSources, set);
		if (!problem) return null;
		if (grantedToCut(this.dex, species, move)) return null;
		// Another look of the same Pokemon learns what it learns.
		if (SAME_BUT_LOOKS[species.id]) return this.checkCanLearn(move, this.dex.species.get(SAME_BUT_LOOKS[species.id]), setSources, set);
		if (ourMoveInTheLine(this.dex, species, move)) return null;
		return problem;
	} finally {
		set.level = level;
	}
}

/**
 * What every tiered RP format shares.
 *
 * `!Obtainable Misc` is where the evolution level lives: under that rule the
 * validator refuses a Charizard below level 36, and nothing else governs it.
 *
 * Terastallization is *not* switched back on here, and this is the sharp edge:
 * removing a rule that a format does not have is an error, not a no-op, and it
 * is thrown while building the format list that every connecting client asks
 * for - so one `!Terastal Clause` too many took the whole server down, not just
 * the format. National Dex bans Terastal; its sub-tiers do not all inherit that
 * ban; and there is no way to ask from here. allGimmicks() hands Terastal back
 * at the start of the battle instead, where the question can actually be asked.
 */
// Eternal Floette is what Mega Floette (a Z-A Mega this server unlocked) evolves from;
// National Dex calls it nonexistent and refused every Floettite team on the RP ladders.
const RP_RULES = ['!Obtainable Misc', '+Floette-Eternal'];
// Type Gems in every RP format (the owner: "unban in all formats, let the chaos begin").
// An unban rather than '!Gems Clause': removing a rule a format lacks throws (see
// UNBAN_TERA), while Gems Clause itself steps aside for '+item:<gem>'. Not Gen 1,
// which has no held items. data/velvet/rp-mod.js makes them exist in every generation.
const RP_GEMS = ['normal', 'fire', 'water', 'electric', 'grass', 'ice', 'fighting', 'poison', 'ground', 'flying', 'psychic', 'bug', 'rock', 'ghost', 'dragon', 'dark', 'steel', 'fairy'].map(t => `+item:${t}gem`);
// Corrosive Gas, which Scarlet and Violet made unobtainable, in every RP tier from the eighth generation on
// (data/velvet/corrosive-gas.js). Not the draft: its rules are frozen for the season.
// Burn Up and Power Shift, back in Pokemon Champions (data/velvet/champions-update.js UNBANNED).
const RP_UNBANNED_MOVES = ['+move:corrosivegas', '+move:burnup', '+move:powershift'];

/**
 * The tiers below RU, National Dex style.
 *
 * RP NU, PU and ZU used to stand on Scarlet and Violet's own NU, PU and ZU, so
 * anything cut from those games - Delcatty, Spinda, the monkeys - "does not
 * exist in Gen 9" there, and nowhere else in RP. Every RP tier is meant to hold
 * every Pokemon, so these now stand on National Dex RU like the tier above, and
 * a Pokemon's place below RU is Smogon's own ranking: its Scarlet and Violet
 * tier, or the newest generation's that has one (Delcatty: ZU in Gen 7).
 * Anything National Dex ranks above RU stays there. This is the same rule the
 * teambuilder uses to split National Dex RU into NU, PU and ZU headings, so the
 * list you scroll and the check you pass agree.
 */
// The guest tiers top it: Touhou, then Collab, each banned everywhere but its own format
// and the RP Battle ones (see GUEST_TIERS below).
const LOW_LADDER = ['Touhou', 'Collab', 'AG', 'Uber', 'UUber', 'OU', 'UUBL', 'UU', 'RUBL', 'RU', 'NUBL', 'NU', 'PUBL', 'PU', 'ZUBL', 'ZU', 'NFE', 'LC'];
function lowTierOf(dex, species) {
	const nd = LOW_LADDER.indexOf(species.natDexTier);
	if (nd >= 0 && nd < LOW_LADDER.indexOf('RU')) return species.natDexTier;
	// Our own lower tier for a Pokemon not in Scarlet/Violet (data/velvet/tiering.js).
	if (species.rpLowTier && LOW_LADDER.includes(species.rpLowTier)) return species.rpLowTier;
	for (let g = 9; g >= 1; g--) {
		const s = g === dex.gen ? species : dex.mod(`gen${g}`).species.get(species.id);
		if (!s || !s.exists) continue;
		let tier = s.tier || '';
		// "(PU)": ranked below PU, so the rung under it.
		if (tier.startsWith('(') && tier.endsWith(')')) {
			const i = LOW_LADDER.indexOf(tier.slice(1, -1));
			tier = i >= 0 ? LOW_LADDER[Math.min(i + 2, LOW_LADDER.indexOf('ZU'))] : '';
		}
		if (LOW_LADDER.includes(tier)) return tier;
	}
	return 'RU';
}
function lowTierRule(tier) {
	return function (set) {
		const species = this.dex.species.get(set.species);
		const item = this.dex.items.get(set.item);
		const forms = [species];
		if (item.megaStone) {
			const mega = this.dex.species.get(typeof item.megaStone === 'string' ? item.megaStone : Object.values(item.megaStone)[0]);
			if (mega.exists) forms.push(mega);
		}
		for (const s of forms) {
			const at = lowTierOf(this.dex, s);
			if (LOW_LADDER.indexOf(at) < LOW_LADDER.indexOf(tier)) {
				return [`${s.name} is ${at}, which is above RP ${tier}.`];
			}
		}
	};
}

/**
 * One RP tier, standing on the Smogon tier of the same shape.
 *
 * `gen` picks which generation it is played in, and with it which list it
 * stands on: the ninth and eighth have National Dex, so those are what RP uses
 * there; nothing before the eighth has a National Dex at all, so those stand on
 * the ordinary tier of that generation.
 *
 * `rules` is for a base that has to be argued with - see the Terastal note at
 * the call sites, which is the only thing that uses it and the only thing that
 * has ever taken this server down.
 */
function rpTier(name, base, { gen = 9, rules = [], ...extra } = {}) {
	return {
		name: `[Gen ${gen}] RP ${name}`,
		mod: `gen${gen}`,
		ruleset: [base, ...RP_RULES, ...(gen >= 2 ? RP_GEMS : []), ...(gen >= 8 ? RP_UNBANNED_MOVES : []), ...rules],
		checkCanLearn: levelFreeMoves,
		onBegin: allGimmicks,
		searchShow: true,
		challengeShow: true,
		tournamentShow: true,
		rated: true,
		...extra,
	};
}

/**
 * Terastallization, handed back where the tier took it away. No tier does it any more: since 30 Dec 2026
 * everything under Ubers keeps the clause (UNDER_UBER below), and Ubers and up never carried it.
 *
 * RP offers all three gimmicks, and this is the one that needs help: National
 * Dex bans Terastallization outright, and its clause is not a validator rule
 * but an `onBegin` that walks every Pokemon and sets `canTerastallize = null`.
 * That runs after the format's own onBegin, so allGimmicks handing it back was
 * being undone a moment later - which is why Tera could be used in RP Ubers,
 * whose base has no clause, and not in RP OU, whose base does.
 *
 * The rule is therefore removed rather than worked around. Removing a rule a
 * format does not have is an error, not a no-op, and it is thrown while
 * building the format list that every connecting client asks for - one
 * `!Terastal Clause` too many took the whole server down once. So this is
 * applied only to the three bases that actually carry it, which was measured
 * rather than assumed:
 *
 *   National Dex, National Dex UU, National Dex RU       carry it
 *   National Dex Ubers, National Dex AG, National Dex LC,
 *   NU, PU, ZU                                           do not
 *
 * The check that every format builds its rule table runs before each deploy and
 * is what would catch this changing upstream.
 */
// Under Ubers there is no Dynamax and no Tera. National Dex, UU and RU already carry the Terastal Clause, and
// naming a rule twice throws as well; only LC, whose base lacks it, adds it itself.
const UNDER_UBER = ['Dynamax Clause'];

/**
 * And the same argument for Dynamax, in the eighth generation.
 *
 * National Dex bans Dynamax there exactly as it bans Terastallization in the
 * ninth, and for the same reason: it is the tier's defining decision. RP's
 * defining decision is the opposite one, so the clause comes off.
 *
 * Measured as well: both Gen 8 National Dex and Gen 8 National Dex Ubers carry
 * it. RP Ubers removes it; RP OU keeps it since 30 Dec 2026, like every tier under Ubers.
 */
const UNBAN_DYNAMAX = ['!Dynamax Clause'];

/**
 * Catching, for the RP Wild Encounter format.
 *
 * The rules live in src/encounters.js, shared with the chat commands and the
 * RP bot. This file is copied into the package's dist/config before it runs, so
 * the project is four directories up from here - and one when a test loads it
 * from config/ directly.
 */
/** The roaming Suicune's state (src/roamer.js), found the same way as encounters(). */
function roamerModule() {
	const path = require('path');
	for (const up of ['../../../../src/roamer', '../src/roamer']) {
		try { return require(path.join(__dirname, up)); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
	}
	return null;
}

/*
 * The roaming Suicune (the owner, 15 Oct 2026; src/roamer.js says what it is).
 *
 * A wild battle is the roamer when its one wild Pokemon is Suicune and the roamer
 * is being held for this player's encounter. It starts at the HP the last battle
 * left it on, keeps its item, is gone for twelve hours if knocked out, and on its
 * turn heals below half HP or roars and leaves at half or more (always roars asleep).
 */
function installRoamer(battle) {
	const R = roamerModule();
	if (!R) return;
	const wildSide = battle.sides.find(isWildSide);
	const player = wildSide && wildSide.foe;
	const mon = wildSide && wildSide.pokemon.length === 1 ? wildSide.pokemon[0] : null;
	if (!mon || !player) return;
	// Which of them (Suicune, Raikou, Entei) this is, held for this player.
	// Two of a species roam (shiny and regular): the shine tells them apart.
	const one = (R.ALL || [R]).find(r => mon.species.name === r.SPECIES && !!mon.set.shiny === !!(r.SHINY ?? true) && r.heldBy(encounters().toID(player.name)));
	if (!one) return;
	const hp = one.hp();
	if (hp !== null) mon.hp = Math.max(1, Math.min(mon.maxhp, hp));
	battle.rpRoamer = { mon, R: one };
}

function isRoamer(battle, pokemon) {
	return !!battle.rpRoamer && !!pokemon && battle.rpRoamer.mon === pokemon;
}

/**
 * Its move, whatever the bot picked: Recover below half HP, otherwise a roar and gone.
 * Asleep, it always roars, at any HP and on any turn, and may wake up doing it (the owner):
 * one roar in three wakes it.
 */
function roamerTurn(battle, pokemon) {
	const asleep = pokemon.status === 'slp';
	if (asleep) {
		// One roar in three wakes it.
		if (battle.randomChance(1, 3)) pokemon.cureStatus();
		else battle.add('-message', `${pokemon.name} let out a roar in its sleep!`);
	}
	if (!asleep && pokemon.hp * 2 < pokemon.maxhp) {
		battle.actions.useMove('Recover', pokemon);
		battle.rpRoamer.R.note(pokemon.hp, pokemon.maxhp);
		return;
	}
	const foe = pokemon.side.foe.active.find(p => p && !p.fainted);
	battle.add('-anim', pokemon, 'Roar', foe || pokemon);
	// Shed Shell keeps this false; a trap only ever holds it if the shell is gone.
	if (pokemon.trapped) {
		battle.add('-message', `${pokemon.name} roared, but it can't get away!`);
		return;
	}
	const left = Math.ceil(pokemon.hp / pokemon.maxhp * 100);
	battle.rpRoamer.R.release(pokemon.hp, pokemon.maxhp);
	battle.rpRoamer.gone = true;
	battle.add('-message', `${pokemon.name} let out a mighty roar and fled!`);
	battle.add('raw', `<div class="broadcast-blue"><b>${pokemon.name} got away.</b> It roams on with ${left}% of its HP - ` +
		`what you did to it is still there the next time somebody meets it.</div>`);
	battle.tie();
}

function encounters() {
	const path = require('path');
	for (const up of ['../../../../src/encounters', '../src/encounters']) {
		try { return require(path.join(__dirname, up)); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
	}
	throw new Error('src/encounters.js not found');
}

/** The draft pool the RP Draft format allows, loaded once (data/velvet-draft-s2/draft-s2.json). */
let draftPoolCache = null;
function draftPool() {
	if (draftPoolCache) return draftPoolCache;
	const path = require('path');
	let data = null;
	for (const up of ['../../../../data/velvet-draft-s2/draft-s2.json', '../data/velvet-draft-s2/draft-s2.json']) {
		try { data = require(path.join(__dirname, up)); break; } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
	}
	if (!data) throw new Error('data/velvet-draft-s2/draft-s2.json not found');
	draftPoolCache = {
		ids: new Set(data.pokemon.map(p => p.id)),
		banned: new Map(data.bans.map(b => [b.id, b.why])),
	};
	return draftPoolCache;
}

// "an X Attack": X is said "ex".
const aOrAn = name => (/^([AEIOU]|X )/i.test(name) ? `an ${name}` : `a ${name}`);

/** The ball buttons, posted into the battle so nobody has to type a command. */
function ballPanel(E, note) {
	const main = ['poke', 'great', 'ultra'].map(id => E.findBall(id));
	const buttons = main.map(b =>
		`<button class="button" name="send" value="/throwball ${b.id}">Throw ${aOrAn(b.name)}</button>`).join(' ');
	// Buttons, not a form: the client turns a submitted form into "Submitted!", so a second throw had nothing to press.
	const others = E.BALLS.filter(b => !['poke', 'great', 'ultra'].includes(b.id)).map(b =>
		`<button class="button" name="send" value="/throwball ${b.id}"${b.note ? ` title="${b.note.replace(/"/g, '&quot;')}"` : ''}>${b.name}</button>`).join(' ');
	// Running is a wild-battle option like throwing, so it sits with the throws.
	const escapes = E.BATTLE_ITEMS.filter(i => i.escape).map(i =>
		`<button class="button" name="send" value="/run ${i.id}">${i.name}</button>`).join(' ');
	return `<div class="infobox" style="margin:4px 0">` +
		(note ? `<div style="margin-bottom:4px">${note}</div>` : '') +
		`<b>Catch it:</b> ${buttons}` +
		`<details style="margin-top:4px"><summary>Other balls</summary>${others}</details>` +
		`<div style="margin-top:4px"><b>Or leave:</b> <button class="button" name="send" value="/run">Run</button> ${escapes}` +
		`<br/><small>Running is your turn, and it goes on your Speed against its Speed - each failed try makes the next easier. A Poké Doll always works. Legendaries never let you go.</small></div>` +
		`<small>Throwing a ball uses your turn. Weaken it and give it a status first to make it easier. ` +
		`Only use balls your character actually has.</small></div>`;
}

/*
 * Max Raids (Patch 1.8).
 *
 * Three trainers against one Dynamaxed boss, in a free-for-all: Showdown holds
 * four sides and no more, so that is three people and the raid.
 *
 *   - The boss is the side the RP bot logs in under a "Raid ..." name.
 *   - It is Dynamaxed for the whole battle. Not "may Dynamax": the volatile is
 *     put on at the start and kept on, because a raid boss that shrinks back
 *     after three turns is just a Pokemon with a lot of HP.
 *   - Its HP is multiplied, so three trainers have something to chew through.
 *   - Trainers cannot hit each other. It is a raid, not a brawl: a move aimed at
 *     another trainer is refused, and any damage that leaks through a spread
 *     move is dropped.
 *   - A ball may only be thrown once the boss is worn down (RAID_CATCH_HP), and
 *     a Dynamaxed Pokemon is hard to catch - Gigantamax hardest of all. Several
 *     trainers throwing on the same turn throw in Speed order, because every
 *     throw takes the same priority and the engine sorts the rest.
 */
const RAID_HP = 4;              // the boss's HP, multiplied (Dynamax doubles it again on top)
const RAID_CATCH_HP = 0.25;     // no ball until it is this worn down
const RAID_CATCH_DMAX = 0.35;   // Dynamax makes it hard to catch
const RAID_CATCH_GMAX = 0.2;    // Gigantamax harder still - it is the prize

/**
 * The raid boss's side, under a "Raid ..." name only the RP bot uses: one Pokemon,
 * or up to three in a shared raid (a trio of legendaries).
 */
function isRaidSide(side) {
	return !!side && /^Raid /.test(side.name) && side.pokemon.length >= 1 && side.pokemon.length <= 3;
}
const raidBossSide = battle => battle.sides.find(isRaidSide) || null;
/** The boss a ball goes at: in a shared raid, one that is worn out (the first, if none is yet). */
const raidBoss = (battle) => {
	const side = raidBossSide(battle);
	if (!side) return null;
	const up = side.active.filter(p => p && !p.fainted);
	return (battle.rpShared && up.find(p => p.m.raidDown && !p.m.raidCaught)) || up[0] || null;
};
const isGmax = pokemon => !!pokemon && /-Gmax$/i.test(pokemon.species.name);

function installRaid(battle) {
	const side = raidBossSide(battle);
	if (!side) return;
	side.rpRaidBoss = true;
	for (const pokemon of side.pokemon) {
		// A raid boss's health is the whole fight. maxhp is set before the volatile,
		// so Dynamax doubles the number people actually have to get through.
		pokemon.maxhp = Math.floor(pokemon.maxhp * RAID_HP);
		pokemon.hp = pokemon.maxhp;
		pokemon.m.rpRaidBoss = true;
	}
	battle.add('raw', `<div class="broadcast-red"><b>${side.name.replace(/^Raid /, '')} has Dynamaxed!</b> ` +
		`Work together - it only fights one of you at a time, but it hits hard.<br/>` +
		`<b>Balls bounce off a healthy raid boss.</b> Wear it down past a quarter of its health, then throw. ` +
		`Only one trainer can catch it, and everybody who was there gets the spoils.</div>`);
}

/** Keep the boss Dynamaxed: the volatile runs out after three turns otherwise. */
function keepDynamaxed(battle) {
	const boss = raidBoss(battle);
	if (!boss) return;
	if (!boss.volatiles['dynamax']) {
		boss.addVolatile('dynamax');
		if (boss.volatiles['dynamax']) boss.volatiles['dynamax'].duration = 999;
	} else {
		boss.volatiles['dynamax'].duration = 999;
	}
}

/*
 * Shared raids (owner, 3 Nov 2026; src/raid.js says how they work).
 *
 * Every raider fights the bosses in a battle of their own, one Pokemon against
 * one to three Lv. 200 legendaries, and the bosses' HP is shared between all of
 * those battles: at the end of each turn this battle reports what it took off
 * each boss and takes on what everybody else did. The bosses Dynamax as they
 * come out, for three turns, once. A boss is never knocked out: at no HP left
 * in the raid it is worn out, stops fighting, and can be caught. With every
 * boss worn out the raiders get CATCH_TURNS to throw before the bosses retreat
 * (a win); a raid still going at TURN_LIMIT blows everyone away (a loss).
 */
function raidModule() {
	const path = require('path');
	for (const up of ['../../../../src/raid', '../src/raid']) {
		try { return require(path.join(__dirname, up)); } catch (e) { if (e.code !== 'MODULE_NOT_FOUND') throw e; }
	}
	return null;
}

function installSharedRaid(battle) {
	const R = raidModule();
	const bossSide = raidBossSide(battle);
	const raiderSide = bossSide && bossSide.foe;
	const raid = R && raiderSide ? R.forRaider(raiderSide.name) : null;
	if (!bossSide) return;
	bossSide.rpRaidBoss = true;
	// The bosses Dynamax once, as they come out (onSwitchIn): never again by choice.
	bossSide.dynamaxUsed = true;
	battle.rpShared = { R, raid, who: raiderSide ? raiderSide.name : '', last: bossSide.pokemon.map(() => 1), catchUntil: 0, over: false };
	bossSide.pokemon.forEach((pokemon, i) => {
		pokemon.m.rpRaidBoss = true;
		pokemon.m.raidIndex = i;
		// Dynamax is the boss's one gimmick.
		pokemon.canTerastallize = null;
		pokemon.canMegaEvo = null;
		// Joining late: the bosses are already as worn as the raid has made them.
		const hp = raid && raid.bosses[i] ? raid.bosses[i].hp : 1;
		pokemon.hp = Math.max(1, Math.round(pokemon.maxhp * hp));
		battle.rpShared.last[i] = pokemon.hp / pokemon.maxhp;
		if (raid && raid.bosses[i] && raid.bosses[i].down) pokemon.m.raidDown = true;
	});
	/*
	 * One Pokemon against three: in a triple battle its far side can't reach the
	 * far boss, and nobody chose to stand there. Everyone in a raid is in reach.
	 */
	if (bossSide.pokemon.length > 1) {
		/*
		 * A side with fewer Pokemon than places on the field leaves a hole the engine
		 * trips over (battle.js runAction reads `forceSwitchFlag` off every active
		 * slot). The raider's spare places get a placeholder that is fainted from
		 * the start: never chosen for, never switched to, and not counted as left.
		 */
		const P = raiderSide.pokemon[0].constructor;
		while (raiderSide.pokemon.length < bossSide.pokemon.length) {
			const filler = new P({ species: 'Unown', name: 'Empty Spot', moves: ['Hidden Power'], level: 1, ability: 'Levitate' }, raiderSide);
			filler.position = raiderSide.pokemon.length;
			filler.m.raidFiller = true;
			raiderSide.pokemon.push(filler);
		}
		const switchIn = battle.actions.switchIn.bind(battle.actions);
		battle.actions.switchIn = function (pokemon, pos, ...rest) {
			if (!pokemon || !pokemon.m.raidFiller) return switchIn(pokemon, pos, ...rest);
			const side = pokemon.side;
			side.active[pos] = pokemon;
			pokemon.position = pos;
			pokemon.isActive = true;
			pokemon.hp = 0;
			pokemon.fainted = true;
			pokemon.status = 'fnt';
			side.pokemonLeft--;
			return true;
		};
		for (const side of battle.sides) {
			const chooseMove = side.chooseMove.bind(side);
			side.chooseMove = function (moveText, targetLoc = 0, event = '') {
				const pokemon = this.active[this.getChoiceIndex()];
				if (!targetLoc && pokemon && !pokemon.fainted && !pokemon.getLockedMove()) {
					const slot = pokemon.getMoves().find((m, n) => String(n + 1) === String(moveText).trim() || m.id === battle.toID(moveText));
					let move = slot && battle.dex.moves.get(slot.id);
					if (move && (pokemon.volatiles['dynamax'] || event === 'dynamax')) move = battle.actions.getMaxMove(move, pokemon) || move;
					if (move && battle.actions.targetTypeChoices(move.target)) {
						// A foe still standing: the raider's own Pokemon, or the first boss up.
						const foe = this.foe.active.find(p => p && !p.fainted);
						if (foe) targetLoc = foe.position + 1;
					}
				}
				return chooseMove(moveText, targetLoc, event);
			};
		}
		const valid = battle.validTargetLoc.bind(battle);
		battle.validTargetLoc = (targetLoc, source, targetType) => {
			if (targetLoc > 0 && ['normal', 'any', 'adjacentFoe'].includes(targetType)) return true;
			return valid(targetLoc, source, targetType);
		};
		for (const side of battle.sides) {
			for (const pokemon of side.pokemon) {
				pokemon.isAdjacent = function (other) {
					if (this.fainted || other.fainted || this === other) return false;
					return true;
				};
			}
		}
	}
	const names = bossSide.pokemon.map(p => p.species.name);
	battle.add('raw', `<div class="broadcast-red"><b>⚔️ RAID: ${names.join(', ')}!</b> ` +
		`Lv. ${bossSide.pokemon[0].level}, Dynamaxed for their first three turns. Every raider is fighting ${names.length > 1 ? 'them' : 'it'} at once, ` +
		`and the HP is shared: what anyone takes off comes off for everybody.<br/>` +
		`Wear ${names.length > 1 ? 'a boss' : 'it'} out and it stops fighting: <b>then throw a ball</b>. You have ${R ? R.TURN_LIMIT : 15} turns.</div>`);
}

const sharedRaidOf = battle => (battle.rpShared && battle.rpShared.raid ? battle.rpShared : null);

/** This battle's end of turn: report the damage, take everybody else's, and post the board. */
/**
 * Report what this battle took off each boss since it last did, and take on the
 * raid's HP. Also run when a raider faints (that turn's damage counts) and before
 * a ball is thrown (a boss worn out in another battle can be caught at once).
 */
function shareRaidHp(battle) {
	const s = sharedRaidOf(battle);
	const bossSide = raidBossSide(battle);
	if (!s || !bossSide || s.over) return;
	const { R, raid } = s;
	bossSide.pokemon.forEach((pokemon, i) => {
		const now = pokemon.fainted ? 0 : pokemon.hp / pokemon.maxhp;
		const hp = R.hit(raid, i, s.last[i] - now, s.who);
		if (!pokemon.fainted) {
			const want = hp <= 0 ? 1 : Math.max(1, Math.min(pokemon.maxhp, Math.round(hp * pokemon.maxhp)));
			if (want !== pokemon.hp) {
				pokemon.hp = want;
				battle.add('-sethp', pokemon, pokemon.getHealth, '[silent]');
			}
			if (hp <= 0 && !pokemon.m.raidDown) {
				pokemon.m.raidDown = true;
				if (pokemon.volatiles['dynamax']) pokemon.removeVolatile('dynamax');
				battle.add('raw', `<div class="broadcast-green"><b>${pokemon.species.name} is worn out!</b> It has stopped fighting. Throw a ball at it now.</div>`);
			}
		}
		s.last[i] = pokemon.fainted ? 0 : pokemon.hp / pokemon.maxhp;
	});
}

/** This battle's end of turn: share the HP, then the board, the catch window and the turn limit. */
function syncSharedRaid(battle) {
	const s = sharedRaidOf(battle);
	const bossSide = raidBossSide(battle);
	if (!s || !bossSide || s.over) return;
	const { R, raid } = s;
	shareRaidHp(battle);
	R.turnPlayed(raid, s.who, battle.turn);
	if (R.allDown(raid) && !s.catchUntil) {
		s.catchUntil = battle.turn + R.CATCH_TURNS;
		battle.add('raw', `<div class="broadcast-green"><b>Every raid boss is worn out - the raid is won!</b> ` +
			`You have ${R.CATCH_TURNS} turns to throw before they retreat.</div>`);
	}
	battle.add('uhtml', `rpraid${battle.turn}`, R.board(raid));
	if (s.catchUntil && battle.turn >= s.catchUntil) {
		s.over = true;
		battle.add('raw', `<div class="broadcast-blue"><b>The worn-out legendaries retreat.</b> The raid was won: everybody who fought gets the spoils.</div>`);
		R.finished(raid, s.who, 'won');
		battle.win(bossSide.foe);
		return;
	}
	if (!s.catchUntil && battle.turn >= R.TURN_LIMIT) {
		s.over = true;
		battle.add('raw', `<div class="broadcast-red"><b>The raid bosses unleash a storm</b> and blow every raider away. The raid ran out of turns.</div>`);
		R.finished(raid, s.who, 'out');
		battle.win(bossSide);
	}
}

/**
 * A boss's turn: a worn-out boss does nothing, and the bosses facing several
 * raiders only go for this one some of the time - their attention is split, as
 * in the games, where a boss picks one raider a turn. A duo or trio counts as one
 * boss for this: at most one of them attacks you a turn (which one is random),
 * or three Lv. 200 legendaries one-shot every raider on turn one (3 Nov 2026).
 */
function sharedRaidBossMove(battle, pokemon) {
	const s = sharedRaidOf(battle);
	if (!s || !pokemon.m.rpRaidBoss) return;
	if (pokemon.m.raidDown) {
		battle.add('-message', `${pokemon.species.name} is too worn out to fight!`);
		return false;
	}
	// Who attacks this turn, decided once a turn for the whole boss side.
	if (s.actorTurn !== battle.turn) {
		s.actorTurn = battle.turn;
		const raiders = s.R.standing(s.raid);
		const able = pokemon.side.active.filter(p => p && !p.fainted && !p.m.raidDown);
		s.actor = able.length && (raiders <= 1 || battle.randomChance(1, raiders)) ? able[battle.random(able.length)] : null;
	}
	if (s.actor !== pokemon) {
		// Said once a turn, and only when none of them comes for you: the one that does speaks for itself.
		if (!s.actor && s.saidTurn !== battle.turn) {
			s.saidTurn = battle.turn;
			const others = s.raid.raiders.filter(r => r.state === 'fighting' && r.id !== s.R.toID(s.who));
			const other = others.length ? others[battle.random(others.length)].name : 'another raider';
			const bosses = pokemon.side.active.filter(p => p && !p.fainted && !p.m.raidDown);
			battle.add('-message', bosses.length > 1 ? `The legendaries turned their attention to ${other}!` : `${pokemon.species.name} turned its attention to ${other}!`);
		}
		return false;
	}
}

const SHARED_RAID = {
	allowsCollab: true,
	allowsTouhou: true,
	ruleset: ['Cancel Mod', 'Max Team Size = 24', 'Max Move Count = 24', 'Max Level = 9999', 'Default Level = 100'],
	battle: { trunc: Math.trunc },
	onBegin() {
		allGimmicks.call(this);
		installCatching(this);
		installItems(this);
		installSharedRaid(this);
	},
	onBattleStart() {
		if (raidBossSide(this)) this.add('uhtml', 'rpball0', ballPanel(encounters(), 'Balls bounce off a raid boss until it is worn out.'));
		const s = sharedRaidOf(this);
		if (s) this.add('uhtml', 'rpraid0', s.R.board(s.raid));
	},
	// Dynamax as it comes out, once: the engine ends it after three turns.
	onSwitchIn(pokemon) {
		if (!pokemon.m.rpRaidBoss || pokemon.m.raidDynamaxed || pokemon.m.raidDown) return;
		pokemon.m.raidDynamaxed = true;
		pokemon.addVolatile('dynamax');
	},
	onModifyPriority(priority, pokemon) { return RP_TURN_ACTIONS.onModifyPriority.call(this, priority, pokemon); },
	onBeforeMovePriority: 100,
	onBeforeMove(pokemon, target, move) {
		const turn = RP_TURN_ACTIONS.onBeforeMove.call(this, pokemon, target, move);
		if (turn === false) return false;
		return sharedRaidBossMove(this, pokemon);
	},
	/*
	 * A boss never faints: its last point of HP is where it is worn out, which the
	 * end of the turn decides from everybody's damage. Bosses don't hurt each other
	 * either (a Groudon's Earthquake next to its trio).
	 */
	onDamagePriority: -100,
	onDamage(damage, target, source, effect) {
		if (!target.m.rpRaidBoss) return damage;
		if (effect && effect.effectType === 'Move' && source && source.side === target.side) return false;
		if (damage >= target.hp) return Math.max(0, target.hp - 1);
		return damage;
	},
	onResidualOrder: 100,
	onResidual() { syncSharedRaid(this); },
	onFaint(pokemon) {
		const s = sharedRaidOf(this);
		// One Pokemon each: a raider whose Pokemon faints is out of the raid.
		if (s && !pokemon.m.rpRaidBoss && !pokemon.m.raidFiller) {
			shareRaidHp(this);
			s.R.finished(s.raid, s.who, 'out');
		}
	},
	searchShow: false,
	challengeShow: false,
	rated: false,
};

/** A side is wild when it is one or two Pokemon under a "Wild ..." name - which only the RP bot plays as. */
function isWildSide(side) {
	return !!side && /^Wild /.test(side.name) && side.pokemon.length <= 2;
}

/**
 * A choice for one of your Pokemon that the engine will accept, for a turn
 * spent throwing. Its move never happens - the format stops it - but the
 * engine needs a real choice for every Pokemon before the turn can run, and a
 * move that needs a target needs a legal one.
 */
function fillerChoice(battle, pokemon) {
	if (!pokemon || pokemon.fainted) return 'pass';
	const request = pokemon.getMoveRequestData();
	for (let i = 0; i < request.moves.length; i++) {
		const move = request.moves[i];
		if (move.disabled) continue;
		const needsTarget = battle.gameType !== 'singles' &&
			['normal', 'any', 'adjacentFoe', 'adjacentAlly', 'adjacentAllyOrSelf'].includes(move.target);
		if (!needsTarget) return `move ${i + 1}`;
		for (const loc of [1, 2, -1, -2]) {
			if (battle.validTargetLoc(loc, pokemon, move.target)) return `move ${i + 1} ${loc}`;
		}
	}
	return null;
}

/**
 * Using an item from the bag: "item potion Pikachu" is a choice, like a ball.
 *
 * Same machinery as throwing a ball, and for the same reasons: the choice is
 * filled with a move the engine accepts, flagged, and the format swaps it for
 * the item when the turn runs. It takes the whole turn and goes first. The
 * target is named rather than numbered, because a party's order changes every
 * time someone switches and nobody can be expected to track it.
 *
 * Installed in every RP Battle format. Whether a character may use an item at
 * all - is it an RP encounter, is there one in the bag - is the server's call,
 * made in /useitem before the choice ever reaches the battle.
 */
function installItems(battle) {
	const E = encounters();
	for (const side of battle.sides) {
		if (side.rpItemsInstalled) continue;
		side.rpItemsInstalled = true;
		const choose = side.choose;
		const clearChoice = side.clearChoice;
		const commitChoices = side.commitChoices;
		side.clearChoice = function (...args) {
			this.rpPendingItem = null;
			return clearChoice.apply(this, args);
		};
		side.commitChoices = function (...args) {
			this.rpItem = this.rpPendingItem || null;
			return commitChoices.apply(this, args);
		};
		side.choose = function (input) {
			const m = /^\s*item\s+(\S+)\s+(.+)$/i.exec(String(input));
			if (!m) return choose.call(this, input);
			if (this.requestState !== 'move') return this.emitChoiceError(`Can't use an item right now`);
			const item = E.findBattleItem(m[1]);
			if (!item) return this.emitChoiceError(`There's no battle item called "${m[1]}"`);
			const wanted = E.toID(m[2]);
			const named = this.pokemon.filter(p => E.toID(p.name) === wanted || E.toID(p.species.name) === wanted || E.toID(p.species.baseSpecies) === wanted);
			if (!named.length) return this.emitChoiceError(`None of your Pokémon is called "${m[2]}"`);
			const state = p => ({ fainted: p.fainted, hurt: p.hp < p.maxhp, status: p.status, active: p.isActive, ppUsed: p.moveSlots.some(s => s.pp < s.maxpp) });
			/*
			 * No refunds.
			 *
			 * A Nuzleaf that spent a Broken Pact came back as Nuzleaf-SOLD, and
			 * when THAT is knocked out there is nothing left to bring back: it
			 * was sold, and the sale was final. Refused at the choice so the
			 * Revive is not spent on it - the joke costs a press, not an item.
			 */
			if (item.revive) {
				const sold = named.find(p => p.species.id === 'nuzleafsold' || (p.set && E.toID(p.set.species) === 'nuzleafsold'));
				if (sold && !named.some(p => p.species.id !== 'nuzleafsold' && E.itemHelps(item, state(p)))) {
					return this.emitChoiceError(`${sold.name} was sold, not lost. No refunds.`);
				}
			}
			const target = named.find(p => E.itemHelps(item, state(p)));
			if (!target) {
				const p = named[0];
				return this.emitChoiceError(item.revive ? (p.fainted ? `${p.name} has to be on the bench to be revived` : `${p.name} hasn't fainted`) :
					p.fainted ? `${p.name} has fainted: it needs a Revive` :
					(item.boost || item.crit || item.mist) ? `${item.name} only works on a Pokémon out on the field` : `${p.name} doesn't need ${aOrAn(item.name)}`);
			}
			const fillers = this.active.map(p => fillerChoice(battle, p));
			if (fillers.some(f => f === null) || fillers.every(f => f === 'pass')) {
				return this.emitChoiceError(`Can't use an item this turn`);
			}
			if (!choose.call(this, fillers.join(', '))) return false;
			this.rpPendingItem = { id: item.id, target: target.position === undefined ? null : target, turn: battle.turn, used: false };
			this.rpPendingItem.target = target;
			return true;
		};
	}
}

/** The tutorial's closing box: what to do to play for real. */
function tutorialNextSteps(battle) {
	if (battle.rpTutorialDone) return;
	battle.rpTutorialDone = true;
	battle.add('raw', '<div class="broadcast-blue"><b>Tutorial done! Ready for the real thing?</b><br/>' +
		'1. <a href="https://discord.gg/pH86q7sdg7">Join the Kagura RP on Discord</a> to play for real, and make a character: <code>!character add &lt;name&gt;</code><br/>' +
		'2. Pick your starter: <code>!pick</code><br/>' +
		'3. Link this Showdown account: <code>!showdown &lt;your name&gt;</code><br/>' +
		'4. Build your RP team in the Teambuilder, then type <code>!encounter</code> in your character\'s channel.<br/>' +
		// Players reported no way out of the finished practice battle; this does what the Main menu button does.
		'<button class="button" name="closeAndMainMenu">Close this battle</button></div>');
}

function useItem(battle, side, itemId, target) {
	const E = encounters();
	const item = E.findBattleItem(itemId);
	if (!item || !target) return;
	battle.add('-message', `${side.name} used ${aOrAn(item.name)} on ${target.name}!`);
	if ((battle.format.id || battle.format) === 'gen9rptutorial') battle.add('-message', "Real items come from your character's bag (!bag on Discord, buy more with !buy).");
	const noEffect = () => battle.add('-message', 'It had no effect.');
	if (item.revive) {
		// Sacred Ash brings back every fainted Pokémon on the bench.
		const who = item.all ? side.pokemon.filter(p => p.fainted && !p.isActive) : [target];
		if (!who.some(p => p.fainted && !p.isActive)) return noEffect();
		for (const p of who) {
			if (!p.fainted || p.isActive) continue;
			// Sold is sold, even when a Sacred Ash sweeps up everything else.
			if (p.species.id === 'nuzleafsold') { battle.add('-message', `${p.name} was sold. No refunds.`); continue; }
			p.fainted = false;
			p.faintQueued = false;
			p.status = '';
			p.hp = Math.max(1, Math.floor(p.maxhp * item.revive));
			side.pokemonLeft++;
			battle.add('-message', `${p.name} was revived!`);
		}
		return;
	}
	if (target.fainted) return noEffect();
	if (item.pp) {
		const slots = target.moveSlots;
		if (item.pp === 'all') for (const slot of slots) slot.pp = slot.maxpp;
		else if (item.pp.all) for (const slot of slots) slot.pp = Math.min(slot.maxpp, slot.pp + item.pp.all);
		else {
			// The move that has used the most of its PP.
			const slot = slots.filter(x => x.pp < x.maxpp).sort((a, b) => a.pp / a.maxpp - b.pp / b.maxpp)[0];
			if (!slot) return noEffect();
			slot.pp = item.pp.one === 'full' ? slot.maxpp : Math.min(slot.maxpp, slot.pp + item.pp.one);
			return battle.add('-message', `${target.name}'s ${slot.move} had its PP restored.`);
		}
		return battle.add('-message', `${target.name}'s PP was restored.`);
	}
	if (item.boost) {
		if (!target.isActive) return noEffect();
		battle.boost(item.boost, target, target);
		return;
	}
	if (item.crit) {
		if (!target.isActive || !target.addVolatile('focusenergy')) return noEffect();
		return;
	}
	if (item.mist) {
		if (!side.addSideCondition('mist')) return noEffect();
		return;
	}
	if (item.heal) {
		const amount = item.heal === 'full' ? target.maxhp : item.heal;
		const healed = target.heal(amount);
		if (target.isActive) battle.add('-heal', target, target.getHealth, `[from] item: ${item.name}`);
		else if (healed) battle.add('-message', `${target.name} recovered ${healed} HP.`);
	}
	if (item.cure && target.status && (item.cure === true || item.cure === 'all' || item.cure.includes(target.status))) {
		const was = target.status;
		target.cureStatus();
		if (!target.isActive) battle.add('-message', `${target.name} was cured of its ${{ brn: 'burn', par: 'paralysis', slp: 'sleep', frz: 'freeze', psn: 'poison', tox: 'poison' }[was] || 'status'}.`);
	} else if (!item.heal) {
		noEffect();
	}
}

/** Everything RP battles do instead of a move: throwing a ball, using an item. */
const RP_TURN_ACTIONS = {
	onModifyPriority(priority, pokemon) {
		// The roaming Suicune always acts last, Roar's bracket, so the player always gets the turn to hit or throw.
		if (isRoamer(this, pokemon)) return -6;
		const side = pokemon.side;
		if ((side.rpBall && side.rpBall.turn === this.turn) || (side.rpItem && side.rpItem.turn === this.turn) ||
			(side.rpRun && side.rpRun.turn === this.turn)) return priority + 20;
	},
	onBeforeMovePriority: 100,
	onBeforeMove(pokemon) {
		if (isRoamer(this, pokemon)) {
			roamerTurn(this, pokemon);
			return false;
		}
		const side = pokemon.side;
		const ball = side.rpBall;
		const item = side.rpItem;
		const run = side.rpRun;
		if (run && run.turn === this.turn) {
			if (!run.tried) { run.tried = true; tryRun(this, pokemon); }
			return false;
		}
		if (item && item.turn === this.turn) {
			// The first of your Pokemon to act uses it; any other just waits.
			if (!item.used) { item.used = true; useItem(this, side, item.id, item.target); }
			return false;
		}
		if (!ball || ball.turn !== this.turn) return;
		if (!ball.thrown) {
			ball.thrown = true;
			throwBall(this, pokemon, ball.id, ball.sure, ball.fail);
		}
		return false;
	},
};

function installCatching(battle) {
	const E = encounters();
	for (const side of battle.sides) {
		side.rpMisses = 0;
		const choose = side.choose;
		const clearChoice = side.clearChoice;
		const commitChoices = side.commitChoices;
		// A pending throw belongs to the choice, so undoing the choice drops it.
		side.clearChoice = function (...args) {
			this.rpPendingBall = null;
			this.rpPendingRun = null;
			return clearChoice.apply(this, args);
		};
		// The engine clears every choice after queueing it and before running it,
		// so the throw is moved off the choice at the moment it is locked in.
		side.commitChoices = function (...args) {
			this.rpBall = this.rpPendingBall || null;
			this.rpRun = this.rpPendingRun || null;
			return commitChoices.apply(this, args);
		};
		/*
		 * "ball ultra" is a choice, like "move 1".
		 *
		 * It is turned into the first move the Pokemon can use, flagged, so the
		 * engine does everything it normally does with a choice - timers, undo,
		 * both players locking in - and the format swaps the move for the throw
		 * when it comes up. Everything about the throw, including the random roll,
		 * happens inside the battle, so replays show exactly what happened.
		 */
		side.choose = function (input) {
			// "run [item]" is a choice like "ball ultra": the turn is spent either way.
			const r = /^\s*run\b\s*(.*)$/i.exec(String(input));
			if (r) {
				const foe = this.foe;
				/*
				 * Every refusal puts their menu back. A refused choice leaves the
				 * client sitting on "waiting for opponent" with Fight shut, which a
				 * player reported as the battle freezing for five minutes - so the
				 * request is sent again behind the error and the turn is theirs to
				 * play again straight away. At first only the trainer refusal did
				 * this; a legendary, a turn that can't be run or a Poké Doll that
				 * isn't one froze the menu just the same (23 Sep 2026).
				 */
				const refuse = (message) => {
					const no = message ? this.emitChoiceError(message) : false;
					if (this.activeRequest) this.emitRequest(this.activeRequest);
					return no;
				};
				/*
				 * Any Pokémon still standing can run. In a wild double the left one
				 * fainting used to lock Run until it was replaced, with the right one
				 * alive beside it (23 Sep 2026). A fainted one's slot is a 'pass' in
				 * the fillers below, and the one standing is the one that tries.
				 */
				if (this.requestState !== 'move' || !this.active.some(p => p && !p.fainted)) {
					return refuse(`Can't run right now: send a Pokémon out first`);
				}
				if (!isWildSide(foe)) return refuse(`You can't run from a trainer - that battle is settled in the RP`);
				const wild = foe.active.find(p => p && !p.fainted);
				if (!wild) return refuse(`There's nothing to run from`);
				if (E.isLegendary(wild.species) && !isRoamer(battle, wild)) {
					return refuse(`${wild.species.name} will not let you leave. Legendaries are not escapable`);
				}
				const item = r[1] ? E.findBattleItem(r[1]) : null;
				if (r[1] && (!item || !item.escape)) return refuse(`"${r[1]}" is not something that gets you out of a battle`);
				const fillers = this.active.map(p => fillerChoice(battle, p));
				if (fillers.some(f => f === null) || fillers.every(f => f === 'pass')) {
					return refuse(`Can't run this turn`);
				}
				// The engine has said why already; the menu still has to come back.
				if (!choose.call(this, fillers.join(', '))) return refuse(null);
				this.rpRunItem = item || null;
				this.rpPendingRun = { turn: battle.turn, tried: false };
				return true;
			}
			const m = /^\s*ball\b\s*(.*)$/i.exec(String(input));
			if (!m) return choose.call(this, input);
			/*
			 * "sure" and "allow" are added by /throwball and can never be typed: the
			 * first is a new trainer's free catch (freeCatch), the second is the owner
			 * letting this one legendary be caught (allowCatch). Both live in
			 * src/rp-server.js, and battle.choose refuses any ball choice that did
			 * not come through /throwball.
			 */
			let words = String(m[1] || '').trim().split(/\s+/);
			let sure = false;
			let allow = false;
			// fail: a throw an arranged encounter decided would miss (rigs.js failBalls). Nothing is said.
			let fail = false;
			while (words.length > 1) {
				const last = words[words.length - 1].toLowerCase();
				if (last === 'sure') { sure = true; words.pop(); continue; }
				if (last === 'fail') { fail = true; words.pop(); continue; }
				if (last === 'allow') { allow = true; words.pop(); continue; }
				break;
			}
			const ball = E.findBall(words.join(' '));
			const raid = raidBossSide(battle);
			const foe = raid || this.foe;
			if (this.requestState !== 'move' || !this.active[0] || this.active[0].fainted) {
				return this.emitChoiceError(`Can't throw a ball right now: pick a Pokémon to send out first`);
			}
			if (raid && this.rpRaidBoss) {
				return this.emitChoiceError(`The raid boss doesn't throw balls`);
			}
			if (!raid && !isWildSide(foe)) {
				return this.emitChoiceError(`Can't throw a ball: that Pokémon belongs to somebody`);
			}
			/*
			 * A raid boss shrugs off a ball until it is worn down. The games say the
			 * same thing by only offering the ball at the end; here it would be a
			 * wasted turn, so it is refused with the number.
			 */
			if (raid && battle.rpShared) {
				shareRaidHp(battle);
				const boss = raidBoss(battle);
				if (!boss || !boss.m.raidDown) {
					return this.emitChoiceError(`A ball bounces off a raid boss that can still fight. Wear one out first`);
				}
			} else if (raid) {
				const boss = raidBoss(battle);
				if (!boss) return this.emitChoiceError(`There's nothing to throw at`);
				const left = boss.hp / boss.maxhp;
				if (left > RAID_CATCH_HP) {
					return this.emitChoiceError(`${boss.name} is at ${Math.ceil(left * 100)}% - a ball bounces off a raid boss until it is under ${Math.round(RAID_CATCH_HP * 100)}%`);
				}
			}
			// Two wild Pokemon at once can't be caught: the ball wouldn't know which.
			// Same as the games - knock one out, then throw at the other.
			const standing = raid && battle.rpShared ? [raidBoss(battle)].filter(Boolean) : foe.active.filter(p => p && !p.fainted);
			if (standing.length > 1) {
				return this.emitChoiceError(`There are two wild Pokémon out. Knock one out first, then throw at the other`);
			}
			const wild = standing[0];
			if (!wild) return this.emitChoiceError(`There's nothing to throw at`);
			if (E.isLegendary(wild.species) && !allow && !isRoamer(battle, wild)) {
				return this.emitChoiceError(`${wild.species.name} can't be caught on Showdown: legendaries happen in the RP`);
			}
			if (!ball) return this.emitChoiceError(`There's no ball called "${m[1]}"`);
			if (isRoamer(battle, wild) && ball.id === 'master') {
				const no = this.emitChoiceError(`A mysterious aura around ${wild.name} turns the Master Ball away. It won't work here`);
				if (this.activeRequest) this.emitRequest(this.activeRequest);
				return no;
			}
			// Throwing is the whole turn. In a double battle both of your
			// Pokemon wait for it, so neither can knock out what you're catching.
			const fillers = this.active.map(p => fillerChoice(battle, p));
			if (fillers.some(f => f === null) || fillers.every(f => f === 'pass')) {
				return this.emitChoiceError(`Can't throw a ball this turn`);
			}
			if (!choose.call(this, fillers.join(', '))) return false;
			this.rpPendingBall = { id: ball.id, turn: battle.turn, thrown: false, sure, fail };
			return true;
		};
	}
}

/*
 * Running away (Patch 1.4).
 *
 * The games' own arithmetic, kept: your Speed against its Speed, and every
 * failed attempt makes the next one likelier, so nobody is ever truly stuck -
 *
 *   odds = (yourSpeed * 128 / itsSpeed + 30 * attempts) out of 256
 *
 * and being faster than it is an escape every time. Two things change it: a
 * Poké Doll or a Smoke Ball in the bag walks you out on the spot, and a
 * legendary never lets you leave at all. A trainer battle is not escapable
 * either - that is a person standing in front of you, and the RP settles it.
 */
function tryRun(battle, pokemon) {
	const E = encounters();
	const side = pokemon.side;
	const wild = side.foe.active.find(p => p && !p.fainted);
	if (!wild) return;
	side.rpRuns = (side.rpRuns || 0) + 1;
	if (E.isLegendary(wild.species) && !isRoamer(battle, wild)) {
		battle.add('-message', `${pokemon.name} tried to get away - but ${wild.name} is not letting anyone leave.`);
		return;
	}
	const item = side.rpRunItem;
	side.rpRunItem = null;
	const mine = pokemon.getStat('spe');
	const theirs = Math.max(1, wild.getStat('spe'));
	const odds = mine > theirs ? 256 : (mine * 128) / theirs + 30 * side.rpRuns;
	const got = !!item || battle.random(256) < odds;
	battle.add('-message', item ?
		`${side.name} used ${aOrAn(item.name)}!` :
		`${pokemon.name} tried to get away...`);
	if (!got) {
		battle.add('-message', `${wild.name} blocked the way! (the next try is easier)`);
		return;
	}
	battle.add('-message', `Got away safely!`);
	battle.add('raw', `<div class="broadcast-blue"><b>You ran.</b> Nothing was caught and nothing was lost - ` +
		`the encounter closes with no winner.</div>`);
	battle.tie();
}

function throwBall(battle, pokemon, ballId, sure = false, fail = false) {
	const E = encounters();
	const side = pokemon.side;
	const raid = raidBossSide(battle);
	const wild = raid ? raidBoss(battle) : side.foe.active.find(p => p && !p.fainted);
	const ball = E.findBall(ballId);
	if (!wild || wild.fainted || !ball) return;

	const species = wild.species;
	// The roamer: 1% at full HP to 5% at 1 HP, and nothing else counts (src/roamer.js).
	const roamer = isRoamer(battle, wild) ? battle.rpRoamer.R : null;
	const chance = roamer ? roamer.catchChance(wild.hp, wild.maxhp) : E.catchChance({
		ball,
		hpFraction: wild.hp / wild.maxhp,
		status: wild.status,
		rate: E.catchRate(species),
		misses: side.rpMisses,
		turn: battle.turn,
		types: wild.getTypes(),
		wildLevel: wild.level,
		myLevel: pokemon.level,
		baseSpeed: species.baseStats.spe,
		weightkg: species.weightkg,
		moonStone: (species.evos || []).some(e => battle.dex.species.get(e).evoItem === 'Moon Stone'),
		sameSpeciesOppositeGender: pokemon.species.baseSpecies === species.baseSpecies &&
			!!pokemon.gender && !!wild.gender && pokemon.gender !== wild.gender,
		ultraBeast: (species.tags || []).includes('Ultra Beast'),
	});

	/*
	 * A Dynamaxed Pokemon does not fit in a ball. It is caught at the end of a
	 * raid because everyone has spent ten turns wearing it down, not because it
	 * was ever likely - and a Gigantamax one, the thing people came for, less so.
	 */
	const raidChance = raid && !battle.rpShared ? chance * (isGmax(wild) ? RAID_CATCH_GMAX : RAID_CATCH_DMAX) : chance;

	const rng = () => battle.random();
	const caught = !fail && (roamer ? rng() < raidChance : sure || rng() < raidChance);
	if (caught && roamer) roamer.markCaught(E.toID(side.name), side.name);
	// A rigged miss looks like a close one: two or three wobbles, never a clean bounce.
	const shakes = caught ? 3 : fail ? 2 + (rng() < 0.5 ? 1 : 0) : E.shakesFor(raidChance, rng);

	battle.add('-message', `${side.name} threw ${aOrAn(ball.name)}!`);
	// A ball arcing onto the target: Weather Ball's animation, which is a ball thrown up and down onto it.
	battle.add('-anim', pokemon, 'Weather Ball', wild);
	for (let i = 0; i < shakes; i++) battle.add('-message', '...wobble...');
	if (caught && (battle.format.id || battle.format) === 'gen9rptutorial') {
		battle.add('-message', `Gotcha! ${wild.name} was caught!`);
		battle.add('-message', "In a real encounter, what you catch goes into your character's box (on the bot and in the doc), and the ball comes out of your bag. Here nothing is kept.");
		tutorialNextSteps(battle);
		battle.win(side);
		return;
	}
	if (caught && raid && battle.rpShared) {
		const s = battle.rpShared;
		wild.m.raidCaught = true;
		const boss = s.raid && s.raid.bosses[wild.m.raidIndex];
		if (boss) boss.caughtBy = boss.caughtBy ? `${boss.caughtBy}, ${side.name}` : side.name;
		battle.add('-message', `Gotcha! ${wild.name} was caught!`);
		battle.add('raw', `<div class="broadcast-green"><b>Caught ${species.name}!</b> It goes to your box with the raid's spoils.<br/>` +
			`<code>((Caught ${species.name}, Lv. ${wild.level}, with ${aOrAn(ball.name)}, in a raid))</code></div>`);
		if (s.R && s.raid) s.R.finished(s.raid, s.who, 'caught');
		s.over = true;
		battle.win(side);
		return;
	}
	if (caught && raid) {
		battle.add('-message', `Gotcha! ${wild.name} was caught!`);
		battle.add('raw', `<div class="broadcast-green"><b>${side.name} caught ${species.name}!</b> ` +
			`The raid is over - everybody who fought gets the spoils, and the catcher keeps the Pok&eacute;mon.<br/>` +
			`<code>((Caught ${species.name}, Lv. ${wild.level}, with ${aOrAn(ball.name)}, in a raid))</code></div>`);
		battle.win(side);
		return;
	}
	if (caught) {
		battle.add('-message', `Gotcha! ${wild.name} was caught!`);
		battle.add('raw', `<div class="broadcast-green"><b>Caught ${species.name}!</b> ` +
			`Post this in your RP scene so the doc can be updated:<br/>` +
			`<code>((Caught ${species.name}, Lv. ${wild.level}, with ${aOrAn(ball.name)}))</code></div>`);
		battle.win(side);
		return;
	}
	side.rpMisses++;
	battle.add('-message', [
		'Oh no! The Pokémon broke free!',
		'Aww! It appeared to be caught!',
		'Aargh! Almost had it!',
		'Shoot! It was so close, too!',
	][shakes]);
	battle.add('uhtml', `rpball${battle.turn}`, ballPanel(E,
		`Missed. The next ball is ${Math.round(E.PITY_PER_MISS * 100)}% likelier to hold.`));
}

/**
 * The Broken Pact, kept where it belongs.
 *
 * A Nuzleaf is an RU Pokemon holding a nine-hundred-point base stat total: the
 * first knockout turns it into 190 / 190 / 190, and Merchant's Call means the
 * knockout is on a five-PP timer the other player does not get a vote on. That
 * is an Ubers item on a Pokemon nobody prepares for, which is funny exactly once
 * per tier and then stops being funny.
 *
 * So it is banned by name everywhere below Ubers, and legal in Ubers, AG and RP
 * Battle. Only the ninth generation needs saying: the item is `gen: 9`, and the
 * validator refuses an item from a later generation than the format's on its
 * own, so the past-gen RP tiers are already covered.
 */
// The Warped Hourglass (8 turns of Trick Room) too: banned under Ubers (the owner, 30 Dec 2026).
// Soul Dew with its old 1.5x (data/velvet/unnerfs.js) as well (the owner, 31 Dec 2026); Generations 4 to 6 ban it from OU themselves, and in 3 the Latis are Uber.
const SOUL_DEW = 'Soul Dew';
const UBERS_ONLY_ITEM = { banlist: ['Broken Pact', 'Warped Hourglass', SOUL_DEW] };

/* Assigned inside the list below; RP Wild Double Encounter borrows its handlers. */
let WILD;

exports.Formats = [
	{
		section: "RP",
		column: 1,
	},
	{
		name: "[Gen 9] RP Battle",
		// Collab and Touhou Pokemon are part of the RP, so every RP battle takes them; only the tiers refuse them.
		allowsCollab: true,
		allowsTouhou: true,

		/**
		 * The one with no rules at all.
		 *
		 * Custom Game under a name people can find, and the only tier Samantha is
		 * legal in: no clauses, no bans, nothing checked, teams of up to 24, moves
		 * that need not be learnable, levels up to 9999. The tiers below are for
		 * battles that are meant to be fair; this one is for whatever the story
		 * needs.
		 */
		ruleset: [
			'Team Preview',
			'Cancel Mod',
			'Max Team Size = 24',
			'Max Move Count = 24',
			'Max Level = 9999',
			'Default Level = 100',
		],

		/**
		 * The stat overflow the cartridge has, which Custom Game turns off.
		 *
		 * Nature multipliers are applied as `trunc(trunc(stat * 110, 16) / 100)` -
		 * truncated to sixteen bits, the way the games do it. A stat above 595 with
		 * a boosting nature overflows: Samantha's 599 Speed becomes 65890, which
		 * wraps to 354, which divides to 3. She was outrun by everything.
		 *
		 * Custom Game sidesteps it by replacing the battle's `trunc` with one that
		 * ignores the bit width, which is what a format allowing level 9999 and 250
		 * base stats needs. This format allows the same things.
		 */
		battle: { trunc: Math.trunc },

		onBegin() {
			allGimmicks.call(this);
			installItems(this);
		},
		...RP_TURN_ACTIONS,

		// Challengeable and usable in the builder, but kept off the ladder:
		// nothing with no rules at all belongs on a rating.
		searchShow: false,
		challengeShow: true,
		rated: false,
	},
	{
		name: "[Gen 9] RP Custom Game",
		desc: "Anything goes: hackmons, illegal Pokémon, fun battles. Not for RP progression.",

		/**
		 * Custom Game, with RP's name on it, for the battles that are not part of
		 * the story: hackmons sets, Pokemon that are not legal anywhere else
		 * (Eevee-Starter), levels and movepools nobody could have. Nothing is
		 * checked, as in Custom Game.
		 *
		 * Challenge only and unrated, and never an encounter format: encounters
		 * keep RP Battle. It still keeps a replay like every RP battle, which
		 * Discord posts to the PvP replays, but the bot gives it no EXP.
		 */
		ruleset: [
			'Team Preview',
			'Cancel Mod',
			'Max Team Size = 24',
			'Max Move Count = 24',
			'Max Level = 9999',
			'Default Level = 100',
		],
		battle: { trunc: Math.trunc },
		// Healing items too, unlimited: /useitem checks nothing in this format.
		onBegin() {
			allGimmicks.call(this);
			installItems(this);
		},
		...RP_TURN_ACTIONS,
		// Nothing is checked, collab and Touhou Pokemon included (see GUEST_TIERS below).
		allowsCollab: true,
		allowsTouhou: true,

		searchShow: false,
		challengeShow: true,
		rated: false,
	},
	{
		name: "[Gen 9] RP Tutorial",
		desc: "A practice wild battle: a Lv. 5 Pikachu, 1 Potion and 1 Pokéball against a Lv. 5 Rattata. Start it with /tutorial.",

		/**
		 * No team needed, and none used: `team` makes the server skip asking for
		 * one, and the battle then puts the tutorial Pokemon on both sides before
		 * anything is sent out. The Rattata is the side named "Wild ...".
		 */
		team: 'random',
		ruleset: ['Cancel Mod'],
		battle: { trunc: Math.trunc },
		onBegin() {
			const E = encounters();
			for (const side of this.sides) {
				const set = /^Wild /.test(side.name) ? E.tutorialWild() : E.TUTORIAL_PIKACHU;
				side.team = [set];
				side.pokemon = [];
				side.pokemonLeft = 0;
				side.addPokemon(set);
			}
			installCatching(this);
			installItems(this);
			this.add('-message', 'This is a practice battle. Normally you type !encounter on Discord, in your character\'s channel, and the battle with a wild Pokémon or a trainer opens here by itself, with the RP team you picked there from your box. No team picked? Then it arrives as a challenge to accept.');
			this.add('-message', 'Step 1: pick Thunder Shock to attack.');
			this.add('-message', 'Hurt? Open the Bag (under your moves) > Medicine and use your 1 Potion (it uses your turn).');
		},
		// The Throw buttons, as in a wild encounter (which posts them from its own onBattleStart).
		onBattleStart() {
			this.add('uhtml', 'rpball0', ballPanel(encounters(), 'You have 1 Pokéball and 1 Potion, both in the Bag under your moves. The Potion shows up in Medicine once Pikachu is hurt.'));
		},
		onFaint(pokemon) {
			if (pokemon.side.pokemonLeft > 1) return;
			this.add('-message', "Normally you'd earn money, EXP and team EXP (!share) now, and a fainted Pokémon stays fainted until !heal at a Pokémon Centre.");
			tutorialNextSteps(this);
		},
		onResidualOrder: 99,
		onResidual() {
			const wild = this.sides.find(s => /^Wild /.test(s.name));
			const mon = wild && wild.active[0];
			if (!mon || mon.fainted || this.rpTutorialHinted) return;
			if (mon.hp <= mon.maxhp / 2) {
				this.rpTutorialHinted = true;
				this.add('-message', `Step 2: ${mon.name} is weak! Open the Bag (under your moves) > Pokéballs and throw your Pokéball to catch it (or finish it off).`);
			}
		},
		...RP_TURN_ACTIONS,

		searchShow: false,
		challengeShow: true,
		rated: false,
	},
	WILD = {
		name: "[Gen 9] RP Battle (Wild Encounter)",
		allowsCollab: true,
		allowsTouhou: true,
		desc: "A wild Pokémon from the RP. Beat it, or weaken it and throw a ball.",

		/**
		 * RP Battle's rules, plus a ball.
		 *
		 * The wild side is always one Pokemon played by the RP bot under a
		 * "Wild ..." name, and it comes from /wild in the Roleplay room rather
		 * than from a challenge anybody types. Your own side is your RP team,
		 * as free as RP Battle is, because the level cap and what you own are
		 * the RP's business and not this server's.
		 *
		 * Team preview, so you choose your lead. What's in the grass is no
		 * secret by then - Discord has already said what jumped out - and an
		 * encounter opened with your Discord team has no other place to pick it.
		 */
		ruleset: [
			'Team Preview',
			'Cancel Mod',
			'Max Team Size = 24',
			'Max Move Count = 24',
			'Max Level = 9999',
			'Default Level = 100',
		],
		battle: { trunc: Math.trunc },

		onBegin() {
			allGimmicks.call(this);
			installCatching(this);
			installItems(this);
			installRoamer(this);
		},
		onBattleStart() {
			if (this.sides.some(isWildSide)) this.add('uhtml', 'rpball0', ballPanel(encounters()));
		},

		// A throw or an item happens before anything else that turn, the way it does in the games.
		...RP_TURN_ACTIONS,

		// The roaming Suicune knocked out is gone for twelve hours, and back at full HP after.
		onFaint(pokemon) {
			if (!isRoamer(this, pokemon) || this.rpRoamer.gone) return;
			this.rpRoamer.gone = true;
			this.rpRoamer.R.knockedOut();
			this.add('raw', `<div class="broadcast-blue"><b>${pokemon.name} was knocked out</b> and fades into the mist. ` +
				`It won't be seen anywhere for twelve hours - and it comes back fully healed.</div>`);
		},
		// The aura that turns a Master Ball away keeps its Shed Shell on it too: no Knock Off, Trick or Thief.
		onTakeItem(item, pokemon) {
			if (!isRoamer(this, pokemon)) return;
			this.add('-message', `The mysterious aura around ${pokemon.name} keeps its ${item.name} in place!`);
			return false;
		},
		onResidualOrder: 100,
		onResidual() {
			const r = this.rpRoamer;
			if (r && !r.gone) r.R.note(r.mon.hp, r.mon.maxhp);
		},

		searchShow: false,
		challengeShow: true,
		rated: false,
	},


	{
		name: "[Gen 9] RP Battle (Wild Doubles)",
		allowsCollab: true,
		allowsTouhou: true,
		desc: "Two wild Pokémon at once. Knock one out, then catch the other.",
		/*
		 * The same as RP Wild Encounter in every respect but the number of
		 * Pokemon: it borrows that format's rules and handlers rather than
		 * keeping a second copy of them that could drift.
		 */
		gameType: 'doubles',
		ruleset: ['Team Preview', 'Cancel Mod', 'Max Team Size = 24', 'Max Move Count = 24', 'Max Level = 9999', 'Default Level = 100'],
		battle: { trunc: Math.trunc },
		onBegin() { WILD.onBegin.call(this); },
		onBattleStart() { WILD.onBattleStart.call(this); },
		onModifyPriority(priority, pokemon) { return WILD.onModifyPriority.call(this, priority, pokemon); },
		onBeforeMovePriority: 100,
		onBeforeMove(pokemon) { return WILD.onBeforeMove.call(this, pokemon); },
		searchShow: false,
		challengeShow: true,
		rated: false,
	},
	{ ...SHARED_RAID, name: "[Gen 9] RP Raid Battle", desc: "A raid: your one Pokémon against a Lv. 200 legendary, its HP shared with every raider." },
	{ ...SHARED_RAID, name: "[Gen 9] RP Raid Battle (Duo)", gameType: 'doubles', desc: "A raid against two Lv. 200 legendaries at once." },
	{ ...SHARED_RAID, name: "[Gen 9] RP Raid Battle (Trio)", gameType: 'triples', desc: "A raid against three Lv. 200 legendaries at once." },
	{
		name: "[Gen 9] RP Raid",
		allowsCollab: true,
		allowsTouhou: true,
		desc: "Three trainers against one Dynamaxed raid boss. Wear it down, then throw.",
		/*
		 * Free-for-all, which is four sides: the boss and three trainers. The rules
		 * are RP Battle's - your own team, at your own levels, nothing banned -
		 * with the raid on top (see installRaid).
		 */
		gameType: 'freeforall',
		ruleset: ['Team Preview', 'Cancel Mod', 'Max Team Size = 24', 'Max Move Count = 24', 'Max Level = 9999', 'Default Level = 100'],
		battle: { trunc: Math.trunc },

		onBegin() {
			allGimmicks.call(this);
			installCatching(this);
			installItems(this);
			installRaid(this);
		},
		onBattleStart() {
			if (raidBossSide(this)) this.add('uhtml', 'rpball0', ballPanel(encounters(), 'A raid boss is caught at the end, not the start: wear it down first.'));
		},
		// The boss Dynamaxes as it comes out, and stays that way: the volatile would
		// otherwise run out after three turns, which is not a raid boss any more.
		onSwitchIn(pokemon) { if (pokemon.side.rpRaidBoss) keepDynamaxed(this); },
		onResidualOrder: 100,
		onResidual() { keepDynamaxed(this); },

		/*
		 * Trainers do not hit each other in a raid. The move is refused outright
		 * (so nobody wastes a turn finding out), and any damage that still arrives
		 * from a spread move is dropped.
		 */
		onModifyPriority(priority, pokemon) { return RP_TURN_ACTIONS.onModifyPriority.call(this, priority, pokemon); },
		onBeforeMovePriority: 100,
		onBeforeMove(pokemon, target, move) { return RP_TURN_ACTIONS.onBeforeMove.call(this, pokemon, target, move); },
		/*
		 * Everything a trainer throws goes at the boss.
		 *
		 * A free-for-all with no target named picks a foe at random, which in a raid
		 * means three trainers hitting each other by accident. Aiming at another
		 * trainer on purpose lands on the boss too: this is a raid, and the boss is
		 * what everybody is here for.
		 */
		onRedirectTarget(target, source, source2, move) {
			const boss = raidBoss(this);
			if (!boss || source.side.rpRaidBoss) return target;
			if (target && target.side && target.side.rpRaidBoss) return target;
			if (move && move.target === 'self') return target;
			return boss;
		},
		onDamage(damage, target, source, effect) {
			if (!raidBossSide(this)) return damage;
			if (effect && effect.effectType === 'Move' && source && source.side !== target.side &&
				!source.side.rpRaidBoss && !target.side.rpRaidBoss) return false;
			return damage;
		},
		/*
		 * The raid ends with the boss. Knocked out, it is over for everybody: an
		 * ordinary free-for-all would carry on until one trainer was left standing,
		 * which is not what anybody came for.
		 */
		onFaint(pokemon) {
			if (!pokemon.side.rpRaidBoss) return;
			this.add('raw', `<div class="broadcast-blue"><b>The raid boss went down!</b> Nobody caught it, but the spoils are shared.</div>`);
			this.tie();
		},

		searchShow: false,
		challengeShow: false,
		rated: false,
	},

	{
		name: "[Gen 9] RP Battle (Doubles)",
		allowsCollab: true,
		allowsTouhou: true,
		desc: "RP Battle as a double battle: no rules, two Pokémon out a side.",
		gameType: 'doubles',
		ruleset: ['Team Preview', 'Cancel Mod', 'Max Team Size = 24', 'Max Move Count = 24', 'Max Level = 9999', 'Default Level = 100'],
		battle: { trunc: Math.trunc },
		onBegin() {
			allGimmicks.call(this);
			installItems(this);
		},
		...RP_TURN_ACTIONS,
		searchShow: false,
		challengeShow: true,
		rated: false,
	},

	/**
	 * The Kagura Draft League's own format (the owner, 12 Oct 2026).
	 *
	 * Its own thing, listed with the RP formats only for convenience. What is
	 * legal is the Season 2 draft pool and nothing else (data/velvet-draft-s2/draft-s2.json,
	 * written by the draft sheet's generator), so it does not move with the RP
	 * tier table: the pool is frozen for the season. A Mega is legal only as its
	 * own pool entry, holding its stone.
	 *
	 * National Dex's clauses, minus its tier bans (the pool does that job). Baton
	 * Pass is banned outright from Season 2 (the owner, 27 Dec 2026); Season 1 let
	 * it dry pass. No Z-Moves, no Terastallization; Gems, Hidden Power and
	 * Pursuit stay allowed.
	 */
	{
		name: "[Gen 9] RP Draft",
		desc: "Kagura Draft League: the Season 2 draft pool only. No Z-Moves, Tera or Baton Pass.",
		// Becomes gen9drafts2rp below: RP's data as it was when Season 2's picks started (the owner, 30 Dec 2026:
		// "picks started lock draft format"). See data/velvet-draft-s2/FROZEN.md. Season 1 had its own.
		mod: 'gen9drafts2',
		ruleset: ['Standard NatDex', 'Terastal Clause', 'Z-Move Clause', ...RP_RULES, ...RP_GEMS],
		// Shadow Tag and Arena Trap are legal from Season 2 (the owner, 27 Dec 2026); the pool bans Wobbuffet and prices the rest.
		banlist: ['Moody', 'Power Construct', "King's Rock", 'Quick Claw', 'Razor Fang', 'Warped Hourglass', 'Broken Pact', 'Assist', 'Baton Pass', 'Last Respects', 'Shed Tail'],
		checkCanLearn: levelFreeMoves,
		onValidateSet(set) {
			const pool = draftPool();
			const species = this.dex.species.get(set.species);
			const item = this.dex.items.get(set.item);
			let entry = species;
			if (item.megaStone) {
				const mega = this.dex.species.get(typeof item.megaStone === 'string' ? item.megaStone : Object.values(item.megaStone)[0]);
				if (mega.exists && mega.baseSpecies === species.baseSpecies) entry = mega;
			}
			// Cosmetic forms (Gastrodon-East) are drafted as their base, and so is every Silvally:
			// its Memory forms are one Pokemon, the type it holds (the owner, 24 Oct 2026).
			const base = this.dex.species.get(entry.baseSpecies);
			// So is every size of Gourgeist and Pumpkaboo: Harvest Lantern resizes it mid-battle (the owner, 28 Oct 2026).
			const asBase = (base.cosmeticFormes || []).includes(entry.name) || ['silvally', 'gourgeist', 'pumpkaboo'].includes(base.id) ||
				entry.id === 'greninjabond' || // Battle Bond comes with Greninja (the owner, 27 Dec 2026)
				entry.id === 'meloettapirouette'; // and Pirouette, held with the Reveal Glass, with Meloetta (30 Dec 2026)
			const id = pool.ids.has(entry.id) ? entry.id : asBase ? base.id : entry.id;
			if (pool.banned.has(id)) return [`${entry.name} is banned in the draft (${pool.banned.get(id)}).`];
			if (!pool.ids.has(id)) return [`${entry.name} is not in the Season 2 draft pool.`];
		},
		// Singles. On the ladder too, for practice (the owner): not a mock battle, but a way to try a team's synergy.
		gameType: 'singles',
		searchShow: true,
		challengeShow: true,
		tournamentShow: true,
		rated: true,
	},

	/**
	 * The ladder: our own National Dex, tier by tier.
	 *
	 * Every Pokemon that ever existed, tiered by how it actually performs rather
	 * than by which generation it came from. These four stand on Smogon's own
	 * National Dex lists, which is the part nobody should invent from scratch:
	 * they are built from real usage and they update when Smogon updates.
	 *
	 * National Dex tiering stops at RU - everything below is pooled there - so
	 * NU, PU and ZU need a list that does not exist yet and are missing rather
	 * than present and wrong. See scripts/build-rp-tiers.js when they arrive.
	 */
	{
		name: "[Gen 9] RP Random Battle",
		desc: "Random teams on this server's own dex - buffs, un-nerfs and all.",

		/**
		 * Random Battle, but played on our data.
		 *
		 * Every change this server makes lives in the base dex, so a random
		 * battle here already hands out the un-nerfed Protean, the Battle Bond
		 * that still transforms, and Dark Void at the accuracy it used to have.
		 * What it could not do was roll a buffed Pokemon: Showdown's set table
		 * has no entry for a Simisage, so the one format meant to show this
		 * server off was the one that never showed any of it.
		 *
		 * data/velvet/random-sets.js fills that in, for this format only.
		 */
		mod: 'gen9',
		team: 'random',
		// No Team Preview here (owner, 2 Oct 2026): a random battle is played blind, as on the
		// main server. Every other RP format keeps it.
		ruleset: ['Obtainable', 'Species Clause', 'HP Percentage Mod', 'Cancel Mod', 'Sleep Clause Mod', 'Illusion Level Mod'],

		searchShow: true,
		challengeShow: true,
		tournamentShow: true,
		rated: true,
	},

	// Above Ubers: the tier with nothing taken out of it.
	rpTier('AG', '[Gen 9] National Dex AG', { rules: ['+Light of Ruin'] }),
	// The top of the ladder: RP AG's rules, plus the Touhou Pokemon every other tier bans (data/velvet/touhou.js).
	rpTier('Touhou', '[Gen 9] National Dex AG', {
		desc: "RP AG plus the Touhou Pokémon, which no other tier allows.",
		rules: ['+Light of Ruin'], allowsTouhou: true,
	}),
	// Above AG: RP AG's rules, plus the crossover Pokemon every other format bans (data/velvet/collab.js).
	rpTier('Collab', '[Gen 9] National Dex AG', {
		desc: "RP AG plus the collab (crossover) Pokémon, which no other format allows.",
		rules: ['+Light of Ruin'], allowsCollab: true,
	}),
	// Every RP tier checks our own tier table (lowTierOf, species and Mega), not only National Dex's
	// banlists: the owner (30 Sep 2026) "RP tier should be independent". It caught Mega Floette (Uber)
	// passing RP OU, and Shedinja (Uber here) refused by National Dex Ubers' own ban.
	// Light of Ruin is a past-generation move, so National Dex refuses it; Floette-Eternal is OU
	// here and its signature comes with it (the owner, 15 Oct 2026).
	rpTier('Ubers', '[Gen 9] National Dex Ubers', { rules: ['+Shedinja', '+Light of Ruin'], onValidateSet: lowTierRule('Uber') }),
	// Suspect test (the owner, 30 Dec 2026): Arena Trap is allowed in UUber and OU, and still banned from UU down.
	// Between the two (the owner, 30 Dec 2026): OU's rules, plus the Pokemon too strong for OU and too weak for Ubers.
	rpTier('UUber', '[Gen 9] National Dex', {
		desc: "Between Ubers and OU: too strong for OU, not strong enough for Ubers. No Tera, no Dynamax.",
		rules: [...UNDER_UBER, '+Light of Ruin', '+Arena Trap'], onBegin: underUberGimmicks, ...UBERS_ONLY_ITEM, onValidateSet: lowTierRule('UUber'),
	}),
	rpTier('OU', '[Gen 9] National Dex', { rules: [...UNDER_UBER, '+Light of Ruin', '+Arena Trap'], onBegin: underUberGimmicks, ...UBERS_ONLY_ITEM, onValidateSet: lowTierRule('OU') }),
	rpTier('UU', '[Gen 9] National Dex UU', { rules: UNDER_UBER, onBegin: underUberGimmicks, ...UBERS_ONLY_ITEM, onValidateSet: lowTierRule('UU') }),
	rpTier('RU', '[Gen 9] National Dex RU', { rules: UNDER_UBER, onBegin: underUberGimmicks, ...UBERS_ONLY_ITEM, onValidateSet: lowTierRule('RU') }),

	/**
	 * Below RU, where National Dex stops.
	 *
	 * National Dex tiers everything weaker than RU *as* RU, so these three stand
	 * on National Dex RU and take each Pokemon's place below it from Smogon's own
	 * ranking - see lowTierOf. They used to stand on Scarlet and Violet's NU, PU
	 * and ZU, which refused every Pokemon those games cut.
	 */
	/*
	 * Little Cup, which is where this server's own Pokemon are actually played.
	 *
	 * The monkeys were rebuilt here - a terrain setter, the priority move that
	 * goes with it, thirty-odd moves each - and then their pre-evolutions were
	 * given the same, on the principle that a buff belongs to a family. Pansage,
	 * Pansear and Panpour are the stage that has a game to be in, at 316 base
	 * stats, and this server had no format they could be brought to.
	 *
	 * National Dex LC rather than the ninth generation's own, for the same
	 * reason every RP tier above it stands on National Dex: the Pokemon that
	 * were cut are the whole point.
	 *
	 * No !Terastal Clause, and that is not an oversight. National Dex LC does
	 * not carry the clause - measured, not assumed - and removing a rule a
	 * format does not have is an error thrown while building the list every
	 * connecting client asks for. One of those took the whole server down once.
	 */
	rpTier('LC', '[Gen 9] National Dex LC', { rules: ['Terastal Clause', ...UNDER_UBER], onBegin: underUberGimmicks, ...UBERS_ONLY_ITEM }),

	rpTier('NU', '[Gen 9] National Dex RU', { rules: UNDER_UBER, onBegin: underUberGimmicks, ...UBERS_ONLY_ITEM, onValidateSet: lowTierRule('NU') }),
	rpTier('PU', '[Gen 9] National Dex RU', { rules: UNDER_UBER, onBegin: underUberGimmicks, ...UBERS_ONLY_ITEM, onValidateSet: lowTierRule('PU') }),
	rpTier('ZU', '[Gen 9] National Dex RU', { rules: UNDER_UBER, onBegin: underUberGimmicks, ...UBERS_ONLY_ITEM, onValidateSet: lowTierRule('ZU') }),

	/**
	 * The same idea, in the generations that came before.
	 *
	 * OU and Ubers only. Those are the two tiers every generation has had for
	 * its whole life, they are the two anybody asks for, and a past generation
	 * with nine RP tiers in it would be nine empty queues.
	 *
	 * What each stands on differs, and has to: the eighth generation has a
	 * National Dex and uses it, so RP there is the same "everything that ever
	 * existed" idea as the ninth. Nothing earlier has a National Dex at all -
	 * the concept did not exist - so those stand on that generation's own OU and
	 * Ubers, which is what those words mean there.
	 *
	 * Gimmicks follow the generation rather than the tier. allGimmicks hands out
	 * Mega Evolution from the sixth, Dynamax from the eighth and
	 * Terastallization from the ninth, so a Gen 8 RP battle has Megas and
	 * Dynamax and no Tera, and a Gen 3 RP battle has none of the three - which
	 * is the point of playing Gen 3.
	 */
	{
		section: "RP Past Gens",
		column: 1,
	},
	rpTier('Ubers', '[Gen 8] National Dex Ubers', { gen: 8, rules: UNBAN_DYNAMAX }),
	rpTier('OU', '[Gen 8] National Dex', { gen: 8, onBegin: underUberGimmicks, banlist: [SOUL_DEW] }),
	rpTier('Ubers', '[Gen 7] Ubers', { gen: 7 }),
	rpTier('OU', '[Gen 7] OU', { gen: 7, banlist: [SOUL_DEW] }),
	rpTier('Ubers', '[Gen 6] Ubers', { gen: 6 }),
	rpTier('OU', '[Gen 6] OU', { gen: 6 }),
	rpTier('Ubers', '[Gen 5] Ubers', { gen: 5 }),
	rpTier('OU', '[Gen 5] OU', { gen: 5 }),
	rpTier('Ubers', '[Gen 4] Ubers', { gen: 4 }),
	rpTier('OU', '[Gen 4] OU', { gen: 4 }),
	rpTier('Ubers', '[Gen 3] Ubers', { gen: 3 }),
	rpTier('OU', '[Gen 3] OU', { gen: 3 }),
	rpTier('Ubers', '[Gen 2] Ubers', { gen: 2 }),
	rpTier('OU', '[Gen 2] OU', { gen: 2 }),
	rpTier('Ubers', '[Gen 1] Ubers', { gen: 1 }),
	rpTier('OU', '[Gen 1] OU', { gen: 1 }),

	/*
	 * v.2's own format (#v2-format on Discord; the owner, 2 Jan 2027): National Dex OU with a part of RP's buffs and
	 * some new ones. All of it is in data/velvet/ruleset-v2.js, and none of it reaches RP.
	 */
	{
		section: "V2",
		column: 1,
	},
	...require('../data/velvet/ruleset.js').formats('V2'),

	/*
	 * The partner server's Pokemon (data/velvet/partner.js), away from RP (the owner, 28 Dec 2026).
	 *
	 * Not RP formats: the section doesn't start with "RP", so they get neither RP's data nor its
	 * gimmicks. They play on a mod of their own, gen9partner, which is Showdown's ninth generation plus
	 * those Pokemon, and nothing else on the server knows them.
	 *
	 * One for each fan game and one with everything, written by partner.js from its list of games. A fan game's
	 * own OU goes above its format: formats({ infinity: [{ name: "[Gen 6] Infinity OU", ... }] }).
	 */
	{
		section: "Fangames",
		column: 1,
	},
	...require('../data/velvet/partner.js').formats(require('../data/velvet/fangame.js').formats()),
	// Rebalanced, GPT and Rebalanced Classic: rulesets with changed official Pokemon (data/velvet/ruleset.js), a mod each.
	...require('../data/velvet/ruleset.js').formats(),

	/*
	 * Formats made with or for another server (the owner, 29 Dec 2026). The first is the staff of MTDL as Pokemon
	 * (data/velvet/ruleset-mtdl.js). A mod each, as in Fangames.
	 */
	{
		section: "Partner",
		column: 1,
	},
	...require('../data/velvet/ruleset.js').formats('Partner'),
];

/*
 * Halloween 2026 event rule, in every format above: the Banettite-Halloween
 * belongs to the shiny Banette the Witching Hour board hands out, so only a
 * shiny Banette may hold it. Chained after any set check a format already has.
 */
function witchStoneRule(set) {
	// Shown on the Mega's builder page, never picked: Poltergeist becomes it on Mega Evolution.
	if ((set.moves || []).some(m => this.dex.moves.get(m).id === 'witchssnatch')) {
		return [`${set.name || set.species} can't pick Witch's Snatch: give it Poltergeist, which becomes Witch's Snatch when it Mega Evolves (Halloween 2026 event).`];
	}
	if (this.dex.items.get(set.item).id !== 'banettitehalloween') return [];
	if (set.shiny) return [];
	return [`${set.name || set.species} must be shiny to hold the Banettite-Halloween (Halloween 2026 event rule).`];
}
/*
 * Every RP format plays on RP's data: the generation's mod with data/velvet laid
 * over it (gen9rp ... gen1rp, see data/velvet/rp-mod.js). Nothing else does, so
 * the official formats keep Showdown's own dex.
 */
{
	let section = '';
	for (const format of exports.Formats) {
		if (format.section) { section = format.section; continue; }
		if (!format.name || !section.startsWith('RP')) continue;
		format.mod = `${format.mod || 'gen9'}rp`;
	}
}

/*
 * The guest tiers: Pokemon from other series, banned from every RP format but their
 * own tier and the RP Battle formats - not for their strength, for being guests.
 *
 *   Collab (data/velvet/collab.js): crossover Pokemon, legal in RP Collab.
 *   Touhou (data/velvet/touhou.js): the Touhoumons solomod's characters, legal in RP Touhou.
 *
 * A format takes a guest tier by saying so (`allowsCollab`, `allowsTouhou`). The refusal
 * is a banlist entry rather than a set check, so the rule table itself refuses them and
 * everything reading it (the validator, the bot's draft pool) agrees; the set check after
 * it only says why. RP Custom Game checks nothing and keeps taking them. Only the RP mods
 * know these Pokemon at all; the official formats never see them. The files sit beside
 * this one's data/ both in the project and in the package's dist.
 */
const velvetData = (file, dir = 'velvet') => require(require('path').join(__dirname, '..', 'data', dir, file));
const GUEST_TIERS = [
	{
		guests: velvetData('collab.js'), frozen: velvetData('collab.js', 'velvet-draft-s2'), allows: 'allowsCollab',
		why: name => `${name} is a Collab Pokémon: crossover Pokémon are legal only in [Gen 9] RP Collab and the RP Battle formats.`,
	},
	{
		guests: velvetData('touhou.js'), frozen: velvetData('touhou.js', 'velvet-draft-s2'), allows: 'allowsTouhou',
		why: name => `${name} is a Touhou Pokémon: legal only in [Gen 9] RP Touhou and the RP Battle formats.`,
	},
];
const isRpFormat = format => String(format.mod || '').endsWith('rp');
for (const format of exports.Formats) {
	// Not where the teams are generated (RP Random Battle, the tutorial): the generator
	// refuses any custom ban, and it never hands out a guest anyway.
	if (!format.name || !isRpFormat(format) || format.team) continue;
	for (const { guests, frozen, allows } of GUEST_TIERS) {
		// The draft plays on its season's frozen copy, which never heard of later guests.
		if (!format[allows]) format.banlist = [...(format.banlist || []), ...(format.mod === 'gen9drafts2rp' ? frozen : guests).NAMES];
	}
}
function guestRule(set) {
	if (!isRpFormat(this.format)) return [];
	const species = this.dex.species.get(set.species);
	const guest = GUEST_TIERS.find(g => g.guests.TIER === species.tier);
	if (!guest || this.format[guest.allows]) return [];
	return [guest.why(species.baseSpecies)];
}

for (const format of exports.Formats) {
	if (!format.name) continue;
	const own = format.onValidateSet;
	format.onValidateSet = function (set, fmt, setHas, teamHas) {
		const problems = [...((own && own.call(this, set, fmt, setHas, teamHas)) || []), ...witchStoneRule.call(this, set), ...guestRule.call(this, set)];
		return problems.length ? problems : undefined;
	};
	/*
	 * MissingNo. (Halloween 2026): its first type is Bird, which is not a type anything
	 * can Terastallize into, and an unset Tera type defaults to the first type - so every
	 * MissingNo. was refused. Unset, or set to Bird, it is Normal: its other half.
	 */
	/*
	 * Eternamax (10 Oct 2026, the owner): Eternatus's Gigantamax flag means "can Eternamax"
	 * (see eternamaxGimmick). Eternatus has no Gigantamax form, so the engine refuses the
	 * flag outright; here it passes wherever Eternatus-Eternamax itself would, and is checked
	 * without it otherwise. The flag stays on the set: the battle reads it.
	 */
	const ownValidate = format.validateSet;
	format.validateSet = function (set, teamHas) {
		const run = (s, has) => (ownValidate || this.validateSet).call(this, s, has);
		if (!set.gigantamax || this.dex.species.get(set.species).id !== 'eternatus') return run(set, teamHas);
		const asEternamax = run({ ...set, species: 'Eternatus-Eternamax', gigantamax: false }, {}) || [];
		const banned = asEternamax.find(p => /Eternamax/.test(p) && /\b(is|are) (banned|not|unreleased|illegal)|tier|does not exist/i.test(p));
		if (banned) return [`${set.name || 'Eternatus'} can't Eternamax in ${format.name}: Eternamax is AG only.`];
		set.gigantamax = false;
		try { return run(set, teamHas); } finally { set.gigantamax = true; }
	};
	const ownChange = format.onChangeSet;
	format.onChangeSet = function (set, fmt, setHas, teamHas) {
		if (this.dex.species.get(set.species).id === 'missingno' && (!set.teraType || this.dex.toID(set.teraType) === 'bird')) set.teraType = 'Normal';
		return ownChange ? ownChange.call(this, set, fmt, setHas, teamHas) : undefined;
	};
}

/*
 * The official formats RP builds on, as they were (7 Nov 2026, the owner: bring Showdown's own metas
 * up to date "without touching rp").
 *
 * Showdown's own formats now come from current Showdown (upstream/, scripts/sync-showdown.js), with
 * their new tier shifts and bans. RP's ladders are built on some of them - RP OU on [Gen 9] National
 * Dex, the past-gen RP tiers on each generation's OU and Ubers - and would have taken every one of
 * those changes. So every format of ours that names an official one gets a frozen copy of it instead:
 * the definition as the package shipped it (config/frozen-official-formats.js), named "<official> (RP)"
 * and hidden. Official formats those copies name in turn are frozen the same way.
 *
 * Last, after the loop above, so the copies don't take this file's own set rules twice.
 */
{
	let frozen = null;
	try {
		frozen = new Map(require('./frozen-official-formats.js').Formats.filter(f => f.name).map(f => [f.name, f]));
	} catch (e) {
		// Not copied in (an older setup): RP follows the official formats, as it always did.
	}
	if (frozen) {
		const needed = new Set();
		const visit = name => {
			if (!frozen.has(name) || needed.has(name)) return;
			needed.add(name);
			for (const rule of frozen.get(name).ruleset || []) visit(rule);
		};
		for (const format of exports.Formats) for (const rule of format.ruleset || []) visit(rule);
		const rename = rule => (needed.has(rule) ? `${rule} (RP)` : rule);
		for (const format of exports.Formats) if (format.ruleset) format.ruleset = format.ruleset.map(rename);
		exports.Formats.push({ section: 'RP Bases (hidden)' });
		for (const name of needed) {
			const format = frozen.get(name);
			exports.Formats.push({
				...format,
				name: rename(name),
				ruleset: (format.ruleset || []).map(rename),
				searchShow: false,
				challengeShow: false,
				tournamentShow: false,
				rated: false,
			});
		}
	}
}
