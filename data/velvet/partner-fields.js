'use strict';
/**
 * Partner: Fields. The place a battle is fought in changes what is done there.
 *
 * Credit: the Fields are those of the Chromatic League on the Dawn server, from its public Field Manual,
 * and they come from Pokemon Reborn and Pokemon Rejuvenation. The code here is our own. Where its sources
 * disagree, the text a player reads there comes first, then what both of its manuals say, then the games.
 * (Except Volcanic Top: Blaze is not always active, by their change notes.)
 *
 * Only the Fields formats use this file (partner.js: [Gen 9] Fields, two on a side, everybody for themselves,
 * Mix and Mega, Random Crest), and it is read when the first such battle begins: `begin` then puts the fields
 * among that dex's conditions. No other format can start one.
 *
 * Choosing: on Dawn a player presses a button before the first turn, no move changes the field, and it
 * lasts the whole battle. Their texts do not say what happens when both players press, so that part is
 * our own decision: everyone may pick during team preview, one of the different picks is drawn, and with no
 * pick at all any field may come up. Nobody is waited for.
 *
 * A field (FIELDS):
 *   name, type    what Camouflage and Mimicry make of a Pokemon: a type, some types, or a function that
 *                 finds one (text.type says which then)
 *   says          the line at the start
 *   text          what the players read: seed, unique, ability, move
 *   seed          what a Prism Scale does for the Pokemon that switches in holding it (it is used up)
 *   leads         false: the seed does nothing for the Pokemon sent out first, which keep it
 *   nature        the move Nature Power becomes
 *   secret        Secret Power: the move it looks like, and its additional effect (30%)
 *   active        abilities that work without their condition: { swarm: 'Bug' }
 *   entry         what an ability does when its Pokemon comes in: a function, or the stages it raises
 *   power         moves with more power: { fairywind: 1.2 }
 *   accuracy      moves with another accuracy: { zapcannon: 75, boltbeak: true }
 *   lasts         turns of a weather, a room or a side's condition: { raindance: [7, 8] }, the second when
 *                 an item or an ability makes it last longer. The client counts by the same table, or by
 *                 `counts` where one's abilities matter too.
 *   moves         changes to a move as it is used: (move, source, target)
 *   after         what a move does besides to each target it hit: (target, source, move)
 *   on            event handlers, as in any condition
 *   setup         changes to this one battle, when the field starts
 *   conditions    conditions of its own
 * All functions are called with the battle as `this`.
 */

const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const SEED = 'prismscale';
const { ALL } = require('./partner-hazards.js'); // every hazard, the fan games' too

const others = pokemon => pokemon.adjacentFoes().filter(foe => foe.hp);
/** The sides against this one: three where everybody fights for themselves. */
const foeSides = side => side.foeSidesWithConditions();
/** Any stat stage below zero? */
const lowered = pokemon => Object.values(pokemon.boosts).some(stage => stage < 0);
const harshSun = pokemon => ['sunnyday', 'desolateland'].includes(pokemon.effectiveWeather());
/** For a move that fails here: it is used, and nothing comes of it. */
const fails = move => {
	move.onTry = null;
	move.onTryMove = function (source) {
		this.attrLastMove('[still]');
		this.add('-fail', source);
		return null;
	};
};
/** How effective a type is on a Pokemon: 1 for super effective, and so on. */
const natural = (battle, target, type) => target.getTypes().reduce((sum, t) => sum + battle.dex.getEffectiveness(type, t), 0);
/** For onEffectiveness, which is asked about each type: `total` for all of them together. */
const wholly = (target, type, total) => (type === target.getTypes()[0] ? total : 0);
/** Damage that is not a move's, a part of the target's HP that its types raise or lower. */
function chip(battle, target, source, type, part) {
	if (!target.hp || !battle.dex.getImmunity(type, target)) return;
	battle.damage(target.maxhp * part * 2 ** battle.clampIntRange(natural(battle, target, type), -6, 6), target, source);
}

/** An additional effect on top of the move's own. */
const also = effect => move => { (move.secondaries ||= []).push({ ...effect }); };
/** A move that charges for a turn does not need to. */
const oneTurn = move => {
	move.onTryMove = function (source, target) {
		this.add('-prepare', source, move.name);
		this.attrLastMove('[still]');
		this.addMove('-anim', source, move.name, target);
	};
};
/** The move used is another one. If it was to hit all foes and now hits one, that is one at random. */
const becomes = id => move => {
	const spread = ['allAdjacent', 'allAdjacentFoes'].includes(move.target);
	move.onTryMove = function (source, target) {
		this.attrLastMove('[still]');
		if (spread && others(source).length > 1) target = this.sample(others(source));
		this.actions.useMove(id, source, { target });
		return null;
	};
};
/** An ability that works as No Guard. */
const noGuard = ability => ({
	onInvulnerabilityPriority: 1,
	onInvulnerability(target, source, move) { if (move && (source.hasAbility(ability) || target.hasAbility(ability))) return 0; },
	onAccuracy(accuracy, target, source, move) { if (move && (source.hasAbility(ability) || target.hasAbility(ability))) return true; },
});
/** An ability that works as Levitate. */
function floats(battle, ability) {
	for (const pokemon of battle.getAllPokemon()) {
		const { isGrounded } = pokemon;
		pokemon.isGrounded = function (...args) {
			const grounded = isGrounded.apply(this, args);
			const held = 'gravity' in battle.field.pseudoWeather || 'ingrain' in this.volatiles || 'smackdown' in this.volatiles || this.hasItem('ironball');
			return grounded && !held && this.hasAbility(ability) ? null : grounded;
		};
	}
}
const SOLO = ['wishiwashi', 'wishiwashisevii'];
/** Schooling at any HP: Wishiwashi comes in as a school, and `keepSchools` has it stay one. */
const isSchool = pokemon => pokemon.hasAbility('schooling') && pokemon.baseSpecies.baseSpecies === 'Wishiwashi' && pokemon.level >= 20 && !pokemon.transformed;
function school(pokemon) {
	if (isSchool(pokemon) && SOLO.includes(pokemon.species.id)) pokemon.formeChange(`${pokemon.species.name}-School`);
}
function keepSchools() {
	for (const pokemon of this.getAllPokemon()) {
		const { formeChange } = pokemon;
		pokemon.formeChange = function (species, ...rest) {
			if (SOLO.includes(toID(species)) && this.isActive && this.hp && isSchool(this)) return false;
			return formeChange.call(this, species, ...rest);
		};
	}
}
/** Factory Field: Magnet Rise for as long as the side has it. */
function float(pokemon) {
	pokemon.addVolatile('magnetrise');
	if (pokemon.volatiles['magnetrise']) delete pokemon.volatiles['magnetrise'].duration;
}
/** Ancient Ruins. */
const seer = pokemon => !!pokemon?.hasAbility?.(['anticipation', 'forewarn']);
const special = pokemon => pokemon.storedStats.spa > pokemon.storedStats.atk;
const sharpen = (move, source) => { move.self = { boosts: { [special(source) ? 'spa' : 'atk']: 2 } }; };
const hasTailwind = pokemon => !!pokemon.side.sideConditions['tailwind'];
const isPoisoned = pokemon => ['psn', 'tox'].includes(pokemon.status);
/** Traps as that move does. */
const trap = (battle, target, source, id) => target.addVolatile('partiallytrapped', source, battle.dex.getActiveMove(id));
/** Another ability besides its own, until it leaves: the condition the Crests use too. */
const gains = (pokemon, ability) => pokemon.addVolatile(`ability:${ability}`);
/** Bewitched Woods. */
function prankster(pokemon) {
	if (!pokemon.hasAbility('prankster') && gains(pokemon, 'prankster')) pokemon.battle.add('-message', `${pokemon.name} is up to no good: it has Prankster now!`);
}
/** Whose Flower Veil guards a Pokemon that is no Grass type? */
const veiled = pokemon => !pokemon.hasType('Grass') && pokemon.alliesAndSelf().find(ally => ally.hasAbility('flowerveil'));
/** Undercolony. */
const broken = pokemon => pokemon.hasType(['Bug', 'Rock']) && pokemon.hp < pokemon.maxhp / 2;
function digest(battle, pokemon) {
	if (pokemon.side.removeSideCondition('stealthrock')) battle.add('-sideend', pokemon.side, 'move: Stealth Rock', `[of] ${pokemon}`);
}
/** Ashen Beach. */
function weigh(pokemon) {
	if (!this.field.pseudoWeather['gravity']) this.field.addPseudoWeather('gravity', pokemon);
}
/** Rainbow Field. */
const EEVEES = {
	Vaporeon: 'regenerator', Jolteon: 'electricsurge', Flareon: 'magicguard', Espeon: 'dazzling', Umbreon: 'poisonheal', Leafeon: 'grassysurge', Glaceon: 'tintedlens', Sylveon: 'unaware',
};
/** Inverse Field. */
const OFFICIAL = ['Normal', 'Fighting', 'Flying', 'Poison', 'Ground', 'Rock', 'Bug', 'Ghost', 'Steel', 'Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark', 'Fairy'];
/** Corrosive Mist: whose ability stands for Neutralizing Gas? */
const isGas = pokemon => ['stench', 'whitesmoke'].includes(pokemon.ability) && pokemon.hp > 0 && !pokemon.volatiles['gastroacid'] && !pokemon.abilityState.ending;
function clears(battle, pokemon) {
	if (!['stench', 'whitesmoke'].includes(pokemon.ability) || pokemon.volatiles['gastroacid'] || pokemon.abilityState.ending) return;
	// (Another one's gas stays.)
	if (battle.getAllActive().some(each => each !== pokemon && isGas(each))) pokemon.abilityState.ending = true;
	else battle.dex.abilities.get('neutralizinggas').onEnd.call(battle, pokemon);
}
/** A burn or poison goes off. Also on the bench, where the engine's own damage does not reach. */
function detonate(target, source) {
	if (!isPoisoned(target) && target.status !== 'brn') return;
	this.add('-message', `${target.name} detonates!`);
	target.cureStatus();
	const damage = target.maxhp / 5;
	if (target.isActive) {
		this.damage(damage, target, source);
	} else {
		target.hp -= Math.min(target.hp, Math.floor(damage));
		this.add('-damage', target, target.getHealth);
		if (!target.hp) target.faint(source);
	}
}
const burnsItem = move => {
	move.onHit = function (target, source) {
		const item = target.takeItem(source);
		if (item) this.add('-enditem', target, item.name, '[from] move: Incinerate');
	};
};
/** Tempest Field: a storm on all foes. */
const sweeping = move => move.category !== 'Status' && ['Flying', 'Electric', 'Ice'].includes(move.type) && ['allAdjacent', 'allAdjacentFoes'].includes(move.target);
/** Forgotten Battlefield: the lesser conditions that Hex knows, and those a Grudge can bring. */
const TROUBLES = ['attract', 'confusion', 'curse', 'disable', 'embargo', 'encore', 'healblock', 'imprison', 'leechseed', 'nightmare', 'noretreat', 'partiallytrapped', 'perishsong', 'saltcure', 'taunt', 'throatchop', 'torment', 'trapped', 'yawn'];
const GRUDGES = ['confusion', 'curse', 'disable', 'embargo', 'encore', 'healblock', 'perishsong', 'saltcure', 'taunt', 'throatchop', 'torment', 'yawn'];
function doom3(battle, target) {
	if (target.volatiles['perishsong'] || !target.addVolatile('perishsong')) return false;
	battle.add('-start', target, 'perish3');
	return true;
}
/** Fallen Valor: the fourth move of a Ghost for the rest of its team, with one PP for all of them. */
function bequeath(battle, ghost) {
	const left = ghost.baseMoveSlots[3];
	if (!left || !left.pp) return;
	const move = battle.dex.moves.get(left.id);
	const raised = [move.boosts, move.self?.boosts, move.selfBoost?.boosts].filter(boosts => boosts && (boosts !== move.boosts || move.target.startsWith('self') || move.target.startsWith('ally') || move.target === 'adjacentAllyOrSelf'))
		.flatMap(Object.values).reduce((sum, n) => sum + Math.max(0, n), 0);
	const heirs = ghost.side.pokemon.filter(ally => ally !== ghost && ally.hp && !ally.baseMoveSlots.some(slot => slot.id === left.id));
	if (raised >= 3 || !heirs.length) return;
	const pool = { pp: left.pp };
	for (const ally of heirs) {
		const slot = { id: left.id, move: left.move, maxpp: left.maxpp, target: left.target, disabled: false, disabledSource: '', used: false };
		Object.defineProperty(slot, 'pp', { enumerable: true, get: () => pool.pp, set: pp => { pool.pp = pp; } });
		ally.baseMoveSlots.push(slot);
		if (!ally.transformed && ally.moveSlots !== ally.baseMoveSlots) ally.moveSlots.push(slot);
	}
	battle.add('-message', `${ghost.name}'s valor lives on: its team can use ${left.move} now!`);
}
/** Fable: at nobody in particular. */
const blind = move => {
	move.ignoreAbility = true;
	move.flags = { ...move.flags };
	delete move.flags['contact'];
};
/** Glitch Field: the types whose attacks were special, and what is different on whom. */
const SPECIAL = ['Fire', 'Water', 'Grass', 'Electric', 'Psychic', 'Ice', 'Dragon', 'Dark'];
const GLITCHES = { 'Bug Poison': 1, 'Poison Bug': 1, 'Ice Fire': 0, 'Ghost Steel': -1, 'Dark Steel': -1 };
/** Takes every hazard off all sides, and the terrain. `screens` too: what Defog does. */
function sweep(battle, source, screens, foe) {
	for (const side of battle.sides) {
		for (const id of [...ALL, ...(screens && side === foe.side ? ['reflect', 'lightscreen', 'auroraveil', 'safeguard', 'mist', 'arenitewall'] : [])]) {
			if (side.removeSideCondition(id) && ALL.includes(id)) battle.add('-sideend', side, battle.dex.conditions.get(id).name, '[from] move: Defog', `[of] ${source}`);
		}
	}
	battle.field.clearTerrain();
}

const FIELDS = {
	junglefield: {
		name: 'Jungle Field', type: 'Bug', says: 'The field is gleaming with trees.',
		text: {
			seed: 'Silk Trap as it switches in. The Pokemon sent out first keep theirs for later.',
			unique: [
				'Parasite: while a Pokemon holds a Binding Band, its foes lose 6% of their max HP at the end of each turn.',
				"Falling Foliage: slicing moves also deal 1/8 of a foe's max HP, by how effective Grass is on it.",
				"Synapomorphy: in harsh sunlight a Bug type's highest stat is 1.3x, or 1.5x if it is Speed.",
			],
			ability: [
				'Swarm is always active.',
				'Tinted Lens: 1.3x Attack and Sp. Atk against a target whose Speed is lowered.',
				'Shield Dust also works as Magic Guard.',
				'Emergency Exit: you may stay in.',
				'Compound Eyes: +2 Sp. Atk for each stat a foe lowers.',
			],
			move: [
				'Sticky Web catches Pokemon that are not on the ground too.',
				'Jungle Healing restores 50% (25% more).',
				"Twineedle's second hit sets a layer of Spikes and may badly poison a Steel type.",
				'Spider Web also works as Octolock.',
				'Fell Stinger, Silver Wind, Bug Bite, Skitter Smack and Steamroller: 2x power against a Pokemon switching in.',
				'Signal Beam hits twice at 50 power.',
			],
		},
		seed(pokemon) { pokemon.addVolatile('silktrap'); },
		leads: false,
		nature: 'bugbuzz',
		secret: { anim: 'Skitter Smack', does: 'put the target to sleep', status: 'slp' },
		active: { swarm: 'Bug' },
		moves: {
			junglehealing(move) {
				move.onHit = function (pokemon) {
					const healed = !!this.heal(this.modify(pokemon.maxhp, 0.5));
					return pokemon.cureStatus() || healed;
				};
			},
			twineedle(move) {
				move.onHit = function (target, source, m) {
					if (m.hit === 2) target.side.addSideCondition('spikes', source, m);
				};
				move.secondaries.push({
					chance: 20,
					onHit(target, source, m) {
						if (m.hit === 2 && target.hasType('Steel')) target.setStatus('tox', source, m, true);
					},
				});
			},
			spiderweb(move) { move.volatileStatus = 'octolock'; },
			signalbeam(move) {
				move.basePower = 50;
				move.multihit = 2;
			},
		},
		on: {
			onFieldResidualOrder: 28,
			onFieldResidual() {
				for (const pokemon of this.getAllActive()) {
					if (!pokemon.hp || !pokemon.hasItem('bindingband')) continue;
					for (const foe of pokemon.foes()) this.damage(foe.maxhp * 0.06, foe, pokemon, this.dex.items.get('bindingband'));
				}
			},
			onAfterMoveSecondary(target, source, move) {
				if (move.flags['slicing'] && !target.isAlly(source) && !(target.volatiles['substitute'] && !move.infiltrates)) chip(this, target, source, 'Grass', 1 / 8);
			},
			onModifyAtkPriority: 5,
			onModifyAtk(atk, source, target) {
				if (synapomorphy(source, 'atk')) this.chainModify([5325, 4096]);
				if (source.hasAbility('tintedlens') && target?.boosts.spe < 0) this.chainModify([5325, 4096]);
			},
			onModifySpAPriority: 5,
			onModifySpA(spa, source, target) {
				if (synapomorphy(source, 'spa')) this.chainModify([5325, 4096]);
				if (source.hasAbility('tintedlens') && target?.boosts.spe < 0) this.chainModify([5325, 4096]);
			},
			onModifyDefPriority: 6,
			onModifyDef(def, pokemon) {
				if (synapomorphy(pokemon, 'def')) this.chainModify([5325, 4096]);
			},
			onModifySpDPriority: 6,
			onModifySpD(spd, pokemon) {
				if (synapomorphy(pokemon, 'spd')) this.chainModify([5325, 4096]);
			},
			onModifySpe(spe, pokemon) {
				if (synapomorphy(pokemon, 'spe')) this.chainModify(1.5);
			},
			onDamage(damage, target, source, effect) {
				if (effect && effect.effectType !== 'Move' && target.hasAbility('shielddust')) return false;
			},
			onAfterEachBoost(boost, target, source, effect) {
				if (!source || target.isAlly(source) || !target.hasAbility('compoundeyes')) return;
				const lost = Object.values(boost).filter(stage => stage < 0).length;
				for (let i = 0; i < lost; i++) this.boost({ spa: 2 }, target, target, this.dex.abilities.get('compoundeyes'), false, true);
			},
			onSwitchIn(pokemon) {
				if (!pokemon.side.sideConditions['stickyweb'] || pokemon.isGrounded() || pokemon.hasItem('heavydutyboots')) return;
				this.add('-activate', pokemon, 'move: Sticky Web');
				this.boost({ spe: -1 }, pokemon, pokemon.side.foe.active[0], this.dex.getActiveMove('stickyweb'));
			},
			onBasePower(power, source, target, move) {
				if (['fellstinger', 'silverwind', 'bugbite', 'skittersmack', 'steamroller'].includes(move.id) && !target.activeTurns) this.chainModify(2);
			},
			onEmergencyExit(target) {
				if (target.hasAbility('emergencyexit') && target.switchFlag) target.m.mayStay = true;
			},
		},
		/** Emergency Exit asks for a switch: "pass" is an answer to that here. The client has a button for it. */
		setup() {
			const { commitChoices, getRequests } = this;
			const asked = pokemon => pokemon && pokemon.switchFlag && pokemon.m.mayStay;
			this.getRequests = function (type) {
				const requests = getRequests.call(this, type);
				if (type === 'switch') this.sides.forEach((side, i) => { if (side.active.some(asked)) requests[i].mayStay = side.active.map(p => !!asked(p)); });
				return requests;
			};
			for (const side of this.sides) {
				const { choosePass } = side;
				side.choosePass = function () {
					const pokemon = this.requestState === 'switch' && this.active[this.getChoiceIndex(true)];
					if (!asked(pokemon)) return choosePass.call(this);
					if (this.choice.forcedSwitchesLeft) this.choice.forcedSwitchesLeft--;
					this.choice.actions.push({ choice: 'pass', stays: pokemon });
					return true;
				};
			}
			this.commitChoices = function () {
				for (const side of this.sides) for (const { stays } of side.choice.actions) if (stays) stays.switchFlag = false;
				for (const pokemon of this.getAllActive()) pokemon.m.mayStay = false;
				return commitChoices.call(this);
			};
		},
	},

	eclipsefield: {
		name: 'Eclipse Field', type: 'Dark', says: 'The moon blacks out the sun.',
		text: {
			seed: "The foes' moves have -1 priority until they switch out.",
			unique: [
				'Harsh sunlight cannot be set. Morning Sun, Solar Beam and Solar Blade fail.',
				'Dark types deal 1.3x damage while any Pokemon on the field has a lowered stat.',
			],
			ability: [
				'Prankster: +1 more priority.',
				'Moxie also raises Sp. Atk by 1.',
				'Pickpocket also works as Protective Pads.',
			],
			move: [
				'Night Slash always lands a critical hit.',
				'Brutal Swing switches the user out.',
				'Sucker Punch: +1 more priority.',
				'Hone Claws raises Attack by 2.',
				'Moonlight ignores the weather and cures status.',
				'Thief is super effective on a target without an item.',
				"Beat Up lowers the user's Defense by 1.",
			],
		},
		seed(pokemon) { for (const foe of others(pokemon)) foe.addVolatile('fieldshadow', pokemon); },
		conditions: {
			fieldshadow: {
				name: 'Field Shadow',
				noCopy: true,
				onStart(pokemon) { this.add('-message', `The eclipse weighs on ${pokemon.name}: its moves come later until it leaves!`); },
				onModifyPriority: priority => priority - 1,
			},
		},
		nature: 'darkpulse',
		secret: { anim: 'Night Daze', does: 'make the target flinch', volatileStatus: 'flinch' },
		moves: {
			morningsun: fails, solarbeam: fails, solarblade: fails,
			nightslash(move) { move.willCrit = true; },
			brutalswing(move) { move.selfSwitch = true; },
			honeclaws(move) { move.boosts = { atk: 2, accuracy: 1 }; },
			moonlight(move) {
				move.onHit = function (pokemon) {
					const healed = !!this.heal(this.modify(pokemon.maxhp, 0.5));
					if (pokemon.cureStatus() || healed) return true;
					this.add('-fail', pokemon, 'heal');
					return this.NOT_FAIL;
				};
			},
			beatup(move) { move.onAfterMoveSecondarySelf = function (source) { this.boost({ def: -1 }, source, source, move); }; },
		},
		on: {
			onSetWeather(target, source, weather) {
				if (!['sunnyday', 'desolateland'].includes(weather.id)) return;
				this.add('-message', 'The sun cannot break through the eclipse!');
				return null;
			},
			onModifyMove(move, source) {
				if (source.hasAbility('pickpocket')) delete move.flags['contact'];
			},
			onModifyDamage(damage, source) {
				if (source.hasType('Dark') && this.getAllActive().some(lowered)) this.chainModify([5325, 4096]);
			},
			onModifyPriority(priority, source, target, move) {
				if (move?.id === 'suckerpunch' || (move?.category === 'Status' && source.hasAbility('prankster'))) return priority + 1;
			},
			onAfterFaint(length, target, source, effect) {
				if (effect?.effectType === 'Move' && source?.hasAbility('moxie')) this.boost({ spa: length }, source, source, this.dex.abilities.get('moxie'));
			},
			onEffectiveness(typeMod, target, type, move) {
				if (move.id === 'thief' && target && !target.item) return wholly(target, type, Math.max(natural(this, target, 'Dark'), 1));
			},
		},
	},

	dragonsden: {
		name: "Dragon's Den", type: 'Dragon', says: 'To slay a Dragon...',
		text: {
			seed: '+1 Speed.',
			unique: [
				'Big Nugget: an attacking move used again right after itself always lands a critical hit, and uses up half of its remaining PP.',
				"A critical hit knocks off the target's item.",
			],
			ability: [
				'Berserk raises Sp. Atk by 2.',
				'Multiscale works above 75% HP.',
				'Marvel Scale is always active.',
				"Intimidate: the Pokemon's Normal moves become Dragon and have 1.2x power.",
			],
			move: [
				'Coil raises Defense by 2.',
				'Draco Meteor lowers Sp. Atk by 1 only.',
				'Dragon Rush: 85% accurate.',
				'Dragon Pulse hits Fairy types, for neutral damage.',
			],
		},
		seed(pokemon) { this.boost({ spe: 1 }, pokemon, pokemon); },
		nature: 'makeitrain',
		secret: { anim: 'Dragon Breath', does: "lower the target's Sp. Def", boosts: { spd: -1 } },
		accuracy: { dragonrush: 85 },
		moves: {
			coil(move) { move.boosts = { atk: 1, def: 2, accuracy: 1 }; },
			dracometeor(move) { move.self = { boosts: { spa: -1 } }; },
			dragonpulse(move) { move.ignoreImmunity = { Dragon: true }; },
		},
		on: {
			onSwitchIn(pokemon) { pokemon.m.lastAttack = ''; },
			onModifyMove(move, source) {
				if (move.sourceEffect && move.sourceEffect !== 'lockedmove') return; // called by another move
				if (move.category === 'Status' || move.id === 'struggle') {
					source.m.lastAttack = '';
					return;
				}
				if (source.m.lastAttack === move.id) {
					move.willCrit = true;
					const slot = source.getMoveData(move.id);
					// This use has taken its 1 already; a locked move takes none.
					if (slot && !move.sourceEffect) slot.pp = Math.min(slot.pp, Math.floor((slot.pp + 1) / 2));
				}
				source.m.lastAttack = move.id;
			},
			onModifyTypePriority: -1,
			onModifyType(move, source) {
				const keeps = ['judgment', 'multiattack', 'naturalgift', 'revelationdance', 'technoblast', 'terrainpulse', 'weatherball'];
				if (move.type !== 'Normal' || move.category === 'Status' || !source.hasAbility('intimidate') || keeps.includes(move.id)) return;
				if ((move.isZ || move.isMax) || (move.name === 'Tera Blast' && source.terastallized)) return;
				move.type = 'Dragon';
				move.typeChangerBoosted = this.effect;
			},
			onBasePowerPriority: 23,
			onBasePower(power, source, target, move) {
				if (move.typeChangerBoosted === this.effect) this.chainModify([4915, 4096]);
			},
			onDamagingHit(damage, target, source, move) {
				if (!target.item || target.isAlly(source) || !target.getMoveHitData(move).crit) return;
				const item = target.takeItem(source);
				if (item) this.add('-enditem', target, item.name, '[from] move: Knock Off', `[of] ${source}`);
			},
			onChangeBoost(boost, target, source, effect) {
				if (effect?.id === 'berserk' && boost.spa > 0) boost.spa++;
			},
			onModifyDamage(damage, source, target) {
				if (target.hasAbility('multiscale') && target.hp < target.maxhp && target.hp > target.maxhp * 0.75) this.chainModify(0.5);
			},
			onModifyDefPriority: 6,
			onModifyDef(def, pokemon) {
				if (!pokemon.status && pokemon.hasAbility('marvelscale')) this.chainModify(1.5);
			},
		},
	},

	thunderingplateau: {
		name: 'Thundering Plateau', type: 'Electric', says: 'Electricity courses through the sky.',
		text: {
			seed: 'Charge.',
			unique: [
				'Lightning Strike: after Electric attacks in 3 turns in a row, every Electric type on the field gets Charge.',
				'An Electric attack with Charge hits Ground types too, for 0.25x damage.',
			],
			ability: [
				'Plus and Minus are always active.',
				'Motor Drive: +1 Speed on entry. Lightning Rod: +1 Sp. Atk on entry.',
				'Static: a contact move that does not leave the attacker paralyzed may burn it (30%).',
				'Volt Absorb: its Electric attacks are super effective on Electric types.',
			],
			move: [
				'Bolt Beak never misses. Zap Cannon: 75% accurate.',
				'Volt Switch gives Charge to the Pokemon that comes in.',
				'Shock Wave puts Heal Block on the target.',
				'Supercell Slam and Shock Wave: 1.3x power.',
			],
		},
		seed(pokemon) { pokemon.addVolatile('charge'); },
		nature: 'thunderbolt',
		secret: { anim: 'Zap Cannon', does: 'paralyze the target', status: 'par' },
		entry: { motordrive: { spe: 1 }, lightningrod: { spa: 1 } },
		power: { supercellslam: 1.3, shockwave: 1.3 },
		accuracy: { boltbeak: true, zapcannon: 75 },
		moves: {
			voltswitch(move, source) { if (this.canSwitch(source.side)) move.self = { slotCondition: 'fieldcharge' }; },
		},
		after: {
			shockwave(target, source, move) { target.addVolatile('healblock', source, move); },
		},
		conditions: {
			fieldcharge: {
				name: 'Field Charge',
				onSwitchIn(pokemon) {
					pokemon.side.removeSlotCondition(pokemon, 'fieldcharge');
					pokemon.addVolatile('charge');
				},
			},
		},
		on: {
			onModifyMove(move, source) {
				if (move.type === 'Electric' && move.category !== 'Status' && source.volatiles['charge']) {
					move.ignoreImmunity = true;
					move.charged = true;
				}
			},
			onModifyDamage(damage, source, target, move) {
				if (move.charged && target.hasType('Ground')) this.chainModify(0.25);
			},
			onEffectiveness(typeMod, target, type, move) {
				if (move.type === 'Electric' && type === 'Electric' && this.activePokemon?.hasAbility('voltabsorb')) return 1;
			},
			onModifySpAPriority: 5,
			onModifySpA(spa, source) {
				if (source.hasAbility(['plus', 'minus']) && !source.allies().some(ally => ally.hasAbility(['plus', 'minus']))) this.chainModify(1.5);
			},
			onDamagingHit(damage, target, source, move) {
				if (target.hasAbility('static') && !source.status && this.checkMoveMakesContact(move, source, target) && this.randomChance(3, 10)) source.trySetStatus('brn', target);
			},
			onAfterMove(source, target, move) {
				if (move.type === 'Electric' && move.category !== 'Status') this.effectState.struck = true;
			},
			onFieldResidualOrder: 28,
			onFieldResidual() {
				this.effectState.turns = this.effectState.struck ? (this.effectState.turns || 0) + 1 : 0;
				this.effectState.struck = false;
				if (this.effectState.turns < 3) return;
				this.effectState.turns = 0;
				this.add('-message', 'Lightning strikes the plateau!');
				for (const pokemon of this.getAllActive()) if (pokemon.hasType('Electric')) pokemon.addVolatile('charge');
			},
		},
	},

	starlightarena: {
		name: 'Starlight Arena', type: 'Fairy', says: 'Starlight fills the Arena.',
		text: {
			seed: 'Uses Wish.',
			unique: [
				'Normal moves become Fairy.',
				'Starstruck: once a Pokemon has used all of its moves since it came in, its attacks deal 2x damage when they are not very effective.',
			],
			ability: [
				'Pixilate: the Pokemon Terastallizes into the Stellar type, and gets +1 Sp. Atk for each Pokemon it knocks out.',
				"Victory Star: the Pokemon's first type becomes Fairy.",
				'Aroma Veil, Pastel Veil and Sweet Veil: +1 Sp. Def on entry.',
			],
			move: [
				"Aromatic Mist also raises the ally's Sp. Atk by 1 and cures its status.",
				'Meteor Assault, Meteor Beam, Meteor Mash and Draco Meteor also burn the target.',
				"After Cosmic Power, other Pokemon cannot lower the user's stats until it leaves.",
				'After Wish, the user has Pressure until it leaves.',
			],
		},
		seed(pokemon) { this.actions.useMove('wish', pokemon, { target: pokemon }); },
		nature: 'lunardance',
		secret: { anim: 'Fairy Wind', does: "lower the target's Sp. Atk", boosts: { spa: -1 } },
		entry: {
			aromaveil: { spd: 1 }, pastelveil: { spd: 1 }, sweetveil: { spd: 1 },
			pixilate(pokemon) {
				if (pokemon.terastallized) return;
				pokemon.teraType = 'Stellar';
				this.actions.terastallize(pokemon);
			},
			victorystar(pokemon) {
				const types = [...new Set(['Fairy', ...pokemon.getTypes(false, true).slice(1)])];
				if (pokemon.setType(types)) this.add('-start', pokemon, 'typechange', types.join('/'), '[from] ability: Victory Star');
			},
		},
		moves: {
			aromaticmist(move) {
				move.boosts = { spd: 1, spa: 1 };
				move.onHit = target => { target.cureStatus(); };
			},
			meteorassault: also({ chance: 100, status: 'brn' }), meteorbeam: also({ chance: 100, status: 'brn' }),
			meteormash: also({ chance: 100, status: 'brn' }), dracometeor: also({ chance: 100, status: 'brn' }),
			cosmicpower(move) { move.onHit = pokemon => { pokemon.addVolatile('starguard'); }; },
			wish(move) { move.onHit = pokemon => { pokemon.addVolatile('starpressure'); }; },
		},
		conditions: {
			starguard: {
				name: 'Star Guard',
				noCopy: true,
				onStart(pokemon) { this.add('-message', `The stars watch over ${pokemon.name}: its stats can't be lowered by others!`); },
				onTryBoost(boost, target, source, effect) {
					if (!source || target === source) return;
					let kept = false;
					for (const stat in boost) {
						if (boost[stat] >= 0) continue;
						delete boost[stat];
						kept = true;
					}
					if (kept && !effect.secondaries) this.add('-fail', target, 'unboost', '[from] move: Cosmic Power', `[of] ${target}`);
				},
			},
			starpressure: {
				name: 'Star Pressure',
				noCopy: true,
				onStart(pokemon) { this.add('-message', `${pokemon.name} is exerting its Pressure!`); },
				onDeductPP(target, source) {
					if (!target.isAlly(source)) return 1;
				},
			},
		},
		on: {
			onSwitchIn(pokemon) { pokemon.m.starstruck = false; },
			onModifyTypePriority: -10,
			onModifyType(move) {
				if (move.type === 'Normal' && move.id !== 'struggle') move.type = 'Fairy';
			},
			onAfterMove(pokemon) {
				if (!pokemon.hp || pokemon.m.starstruck || !pokemon.moveSlots.every(slot => slot.used)) return;
				pokemon.m.starstruck = true;
				this.add('-message', `${pokemon.name} is starstruck!`);
			},
			onModifyDamage(damage, source, target, move) {
				if (source.m.starstruck && target.getMoveHitData(move).typeMod < 0) this.chainModify(2);
			},
			onAfterFaint(length, target, source, effect) {
				if (effect?.effectType === 'Move' && source?.hasAbility('pixilate')) this.boost({ spa: length }, source, source);
			},
		},
	},

	ringarena: {
		name: 'Ring Arena', type: 'Fighting', says: 'Now Presenting...!',
		text: {
			seed: '+2 Grit, as Focus Energy.',
			unique: [
				"Grit, up to 5: what else would raise the critical hit ratio for good (Focus Energy, Dragon Cheer, a Lansat Berry) raises it. Each stage adds an effect. 1: attacks ignore the target's stat changes. 2: attacks restore 1/6 of the damage dealt. 3: always critical hits. 4: moves never miss. 5: 1.5x damage.",
				'Protective Pads: 1.3x Sp. Def.',
			],
			ability: [
				'Guts, Huge Power, Iron Fist, Limber, Pure Power, Sheer Force and Super Luck: +1 Grit on entry.',
				"Steadfast: +1 Speed on entry if the Pokemon is faster than its foe.",
				'Guts: 1.5x Sp. Def too while it has a status.',
				'Justified: +1 Defense on entry, once in a battle.',
			],
			move: [
				"Acrobatics always has double power.",
				'Aerial Ace, Belly Drum, Brick Break, Bulldoze, Darkest Lariat, Double-Edge, Flying Press, Giga Impact, Hammer Arm, Heat Crash, Heavy Slam, Power-Up Punch, Revenge, Slam, Sky Uppercut, Strength, Submission, Superpower, Take Down and Work Up also give +1 Grit.',
				'Encore lasts twice as long.',
			],
		},
		seed(pokemon) { grit(this, pokemon, 2); },
		nature: 'closecombat',
		secret: { anim: 'Dynamic Punch', does: "lower the target's Defense", boosts: { def: -1 } },
		entry: {
			...Object.fromEntries(['guts', 'hugepower', 'ironfist', 'limber', 'purepower', 'sheerforce', 'superluck'].map(id => [id, function (pokemon) { grit(this, pokemon, 1); }])),
			steadfast(pokemon) {
				const foes = others(pokemon);
				if (foes.length && foes.every(foe => pokemon.getStat('spe') > foe.getStat('spe'))) this.boost({ spe: 1 }, pokemon, pokemon);
			},
			justified(pokemon) {
				if (pokemon.m.justified) return;
				pokemon.m.justified = true;
				this.boost({ def: 1 }, pokemon, pokemon);
			},
		},
		moves: {
			focusenergy(move) {
				delete move.volatileStatus;
				move.onHit = function (pokemon) { return grit(this, pokemon, 2); };
			},
			dragoncheer(move) {
				delete move.volatileStatus;
				move.onHit = function (pokemon) { return grit(this, pokemon, pokemon.hasType('Dragon') ? 2 : 1); };
			},
			acrobatics(move) { move.basePowerCallback = () => 110; },
			encore(move) {
				move.onHit = target => { if (target.volatiles['encore']) target.volatiles['encore'].duration += 3; };
			},
		},
		conditions: {
			grit: {
				name: 'Grit',
				onStart() { this.effectState.stage = 0; },
				onModifyMove(move) {
					const { stage } = this.effectState;
					if (move.category === 'Status') {
						if (stage >= 4 && move.accuracy !== true && !move.ohko) move.accuracy = true;
						return;
					}
					if (stage >= 1) move.ignoreDefensive = move.ignoreEvasion = true;
					if (stage >= 3) move.willCrit = true;
					if (stage >= 4 && !move.ohko) move.accuracy = true;
				},
				onModifyDamage() {
					if (this.effectState.stage >= 5) this.chainModify(1.5);
				},
				onAfterMoveSecondarySelf(source, target, move) {
					if (this.effectState.stage >= 2 && source.hp && move.totalDamage) this.heal(Math.max(1, Math.floor(move.totalDamage / 6)), source, source);
				},
			},
		},
		on: {
			onTryAddVolatile(status, target) {
				if (status.id !== 'focusenergy' && status.id !== 'dragoncheer') return;
				grit(this, target, status.id === 'focusenergy' || target.hasType('Dragon') ? 2 : 1);
				return null;
			},
			onAfterMove(source, target, move) {
				if (GRITTY.has(move.id) && source.hp && source.moveThisTurnResult) grit(this, source, 1);
			},
			onModifySpDPriority: 6,
			onModifySpD(spd, pokemon) {
				if (pokemon.hasItem('protectivepads')) this.chainModify([5325, 4096]);
				if (pokemon.status && pokemon.hasAbility('guts')) this.chainModify(1.5);
			},
		},
	},

	volcanictop: {
		name: 'Volcanic Top', type: 'Fire', says: 'The mountain top is superheated!',
		text: {
			seed: '+1 Sp. Atk.',
			unique: [
				'Bulldoze, Earthquake, Eruption, Lava Plume, Magma Storm, Magnitude and Stomping Tantrum make the volcano erupt: every Pokemon on the field loses 1/8 of its max HP, by how effective Fire is on it.',
				'Sunny Day lasts 7 turns.',
			],
			ability: [
				'Flame Body burns twice as often (60%).',
				'Solar Power gives 1.5x Sp. Atk without the sun too, at no cost.',
				'Magma Armor: +1 Defense and Sp. Def on entry.',
			],
			move: [
				'Fire Spin also burns the target.',
				'Temper Flare has double power if the volcano erupted in the last turn.',
			],
		},
		seed(pokemon) { this.boost({ spa: 1 }, pokemon, pokemon); },
		nature: 'eruption',
		secret: { anim: 'Magma Storm', does: 'burn the target', status: 'brn' },
		entry: { magmaarmor: { def: 1, spd: 1 } },
		lasts: { sunnyday: [7, 8] },
		moves: { firespin: also({ chance: 100, status: 'brn' }) },
		on: {
			onModifySpAPriority: 5,
			onModifySpA(spa, source) {
				if (source.hasAbility('solarpower') && !harshSun(source)) this.chainModify(1.5);
			},
			onDamagingHit(damage, target, source, move) {
				// The ability itself burns in 3 of 10: 60% together.
				if (target.hasAbility('flamebody') && !source.status && this.checkMoveMakesContact(move, source, target) && this.randomChance(3, 7)) source.trySetStatus('brn', target);
			},
			onBasePower(power, source, target, move) {
				if (move.id === 'temperflare' && this.effectState.erupted === this.turn - 1 && source.moveLastTurnResult !== false) this.chainModify(2);
			},
			onAfterMove(source, target, move) {
				if (!['bulldoze', 'earthquake', 'eruption', 'lavaplume', 'magmastorm', 'magnitude', 'stompingtantrum'].includes(move.id) || !source.moveThisTurnResult) return;
				this.effectState.erupted = this.turn;
				this.add('-message', 'The attack caused the volcano to erupt!');
				for (const pokemon of this.getAllActive()) chip(this, pokemon, source, 'Fire', 1 / 8);
			},
		},
	},

	skyfield: {
		name: 'Sky Field', type: 'Flying', says: 'The sky is filled with clouds.',
		text: {
			seed: 'Tailwind, and -1 Defense and Sp. Def.',
			unique: ['Every weather lasts 8 turns.', 'Tailwind lasts 5 turns.'],
			ability: [
				'Gale Wings works at any HP.',
				'Pressure does nothing.',
				'Early Bird: +1 Speed on entry.',
				'Defeatist does no harm, and works as Wind Rider.',
			],
			move: [
				'Bounce, Fly and Razor Wind take one turn.',
				"Dual Wingbeat never misses, and each hit may lower the target's Defense (50%).",
				'Pluck steals the target\'s item if the user has none.',
				'Sky Drop: 1.5x damage if it kept the target from moving.',
				"Icy Wind, Silver Wind, Ominous Wind and Fairy Wind raise the user's Speed by 1.",
				'Weather Ball is Flying during Tailwind if there is no weather.',
				'Gust and Twister hit twice, 3 times during Tailwind.',
				"Air Slash adds 25% of the user's Speed to its Sp. Atk.",
			],
		},
		seed(pokemon) {
			pokemon.side.addSideCondition('tailwind', pokemon);
			this.boost({ def: -1, spd: -1 }, pokemon, pokemon);
		},
		nature: 'skyattack',
		secret: { anim: 'Feather Dance', does: 'use Defog', uses: 'defog' },
		entry: {
			earlybird: { spe: 1 },
			defeatist(pokemon) { if (hasTailwind(pokemon)) this.boost({ atk: 1 }, pokemon, pokemon); },
		},
		lasts: { sunnyday: [8, 8], raindance: [8, 8], sandstorm: [8, 8], hail: [8, 8], snowscape: [8, 8], tailwind: [5, 5] },
		accuracy: { dualwingbeat: true },
		moves: {
			bounce: oneTurn, fly: oneTurn, razorwind: oneTurn,
			dualwingbeat: also({ chance: 50, boosts: { def: -1 } }),
			pluck(move, source) {
				if (source.item) return;
				delete move.onHit;
				move.onAfterHit = this.dex.moves.get('thief').onAfterHit;
			},
			...Object.fromEntries(['icywind', 'silverwind', 'ominouswind', 'fairywind'].map(id => [id, move => { move.self = { boosts: { spe: 1 } }; }])),
			gust(move, source) { move.multihit = hasTailwind(source) ? 3 : 2; },
			twister(move, source) { move.multihit = hasTailwind(source) ? 3 : 2; },
		},
		on: {
			onSwitchIn(pokemon) { pokemon.m.snatched = false; },
			onModifyPriority(priority, source, target, move) {
				if (move?.type === 'Flying' && source.hasAbility('galewings') && source.hp < source.maxhp) return priority + 1;
			},
			onDeductPPPriority: 10,
			onDeductPP(target) {
				if (target.hasAbility('pressure')) return 0;
			},
			onModifyAtkPriority: 5,
			onModifyAtk(atk, source) {
				if (source.hp <= source.maxhp / 2 && source.hasAbility('defeatist')) this.chainModify(2);
			},
			onModifySpAPriority: 5,
			onModifySpA(spa, source, target, move) {
				if (source.hp <= source.maxhp / 2 && source.hasAbility('defeatist')) this.chainModify(2);
				if (move?.id === 'airslash') return spa + Math.floor(source.getStat('spe') / 4);
			},
			onTryHit(target, source, move) {
				if (target === source || !move.flags['wind'] || !target.hasAbility('defeatist')) return;
				if (!this.boost({ atk: 1 }, target, target)) this.add('-immune', target, '[from] ability: Defeatist');
				return null;
			},
			onSideConditionStart(side, source, condition) {
				if (condition.id !== 'tailwind') return;
				for (const pokemon of side.active) if (pokemon?.hp && pokemon.isStarted && pokemon.hasAbility('defeatist')) this.boost({ atk: 1 }, pokemon, pokemon);
			},
			onMoveAborted(pokemon) {
				const holder = others(pokemon).find(foe => foe.volatiles['skydrop'] && foe.volatiles['twoturnmove']?.source === pokemon);
				if (holder) holder.m.snatched = true;
			},
			onModifyDamage(damage, source, target, move) {
				if (move.id === 'skydrop' && source.m.snatched) this.chainModify(1.5);
			},
			onAfterMove(source, target, move) {
				if (move.id === 'skydrop' && !source.volatiles['skydrop']) source.m.snatched = false;
			},
			onModifyType(move, source) {
				if (move.id === 'weatherball' && move.type === 'Normal' && hasTailwind(source)) move.type = 'Flying';
			},
		},
	},

	hauntedgraveyard: {
		name: 'Haunted Graveyard', type: 'Ghost', says: 'The Field is Haunted.',
		text: {
			seed: 'Dooms the foe.',
			unique: [
				"Doom: when a doomed Pokemon knocks out a foe, the Doom of the foe's side rises by 1 (up to 5). The next Pokemon of that side brings all of it down on the doomed one. 1: it loses its ability. 2: its highest stat falls by 1. 3: its Speed falls at the end of each turn. 4: it is cursed and cannot heal. 5: the Pokemon that came in gets +1 Attack, Sp. Atk, Speed and accuracy.",
			],
			ability: [
				'Cursed Body, Insomnia and Perish Body doom the foe on entry.',
				'Rattled: +1 Speed on entry.',
			],
			move: [
				'Night Shade: 1.5x damage.',
				'Dazzling Gleam, Draining Kiss, Dark Pulse, Spirit Break, Hex, Scary Face and Shadow Claw doom the target.',
				"Trick-or-Treat and Forest's Curse raise the Doom of the user's side by 1 and bring it down on the target.",
				'Dream Eater works on a target that is awake.',
				'Nightmare puts a doomed target to sleep. Curse costs no HP on a doomed target.',
				'Phantom Force and Shadow Force take one turn.',
				'Ominous Wind removes hazards and terrain if the target is doomed.',
				"Astonish: +3 priority and always flinches, on the user's first turn out.",
			],
		},
		seed(pokemon) { for (const foe of others(pokemon)) foe.addVolatile('doom', pokemon); },
		nature: 'phantomforce',
		secret: { anim: 'Hex', does: 'curse the target', volatileStatus: 'curse' },
		entry: {
			...Object.fromEntries(['cursedbody', 'insomnia', 'perishbody'].map(id => [id, function (pokemon) { for (const foe of others(pokemon)) foe.addVolatile('doom', pokemon); }])),
			rattled: { spe: 1 },
		},
		moves: {
			nightshade(move) { move.damageCallback = source => Math.floor(source.level * 1.5); },
			trickortreat: dooming, forestscurse: dooming,
			scaryface(move) { move.onHit = (target, source) => { target.addVolatile('doom', source); }; },
			dreameater(move) { delete move.onTryImmunity; },
			nightmare(move, source, target) { if (target?.volatiles['doom'] && !target.status) move.status = 'slp'; },
			curse(move, source, target) { if (source.hasType('Ghost') && target?.volatiles['doom']) delete move.onHit; },
			phantomforce: oneTurn, shadowforce: oneTurn,
			astonish(move, source) { if (source.activeMoveActions <= 1) move.secondaries = [{ chance: 100, volatileStatus: 'flinch' }]; },
		},
		after: {
			...Object.fromEntries(['dazzlinggleam', 'drainingkiss', 'darkpulse', 'spiritbreak', 'hex', 'shadowclaw'].map(id => [id, (target, source) => { target.addVolatile('doom', source); }])),
			ominouswind(target, source) { if (target.volatiles['doom']) sweep(this, source); },
		},
		conditions: {
			doom: {
				name: 'Doom',
				noCopy: true,
				onStart(pokemon) { this.add('-message', `${pokemon.name} is doomed!`); },
			},
			doomweight: {
				name: 'Doom Weight',
				noCopy: true,
				onResidualOrder: 26,
				onResidual(pokemon) { this.boost({ spe: -1 }, pokemon, this.effectState.source); },
			},
		},
		on: {
			onSwitchIn(pokemon) {
				const waiting = this.effectState.waiting?.[pokemon.side.id];
				if (!waiting) return;
				delete this.effectState.waiting[pokemon.side.id];
				doomFalls(this, pokemon, waiting.filter(doomed => doomed.hp && doomed.isActive && doomed.volatiles['doom']));
			},
			// (For each that faints: one move may knock out several.)
			onFaint(target, source, effect) {
				if (effect?.effectType !== 'Move' || !source?.volatiles['doom'] || source.isAlly(target)) return;
				doomRises(this, target.side);
				const waiting = (this.effectState.waiting ||= {})[target.side.id] ||= [];
				if (!waiting.includes(source)) waiting.push(source);
			},
			onModifyPriority(priority, source, target, move) {
				if (move?.id === 'astonish' && !source.activeMoveActions) return priority + 3;
			},
		},
	},

	flowergarden: {
		name: 'Flower Garden', type: 'Grass', says: 'Seeds line the Field.',
		text: {
			seed: 'Ingrain.',
			unique: ['Grassy Terrain only heals Grass types.'],
			ability: [
				'Flower Gift and Overgrow are always active.',
				'Grass Pelt always gives 2x Defense.',
				'Chlorophyll also works as Quick Feet.',
			],
			move: [
				'Grassy Glide always has +1 priority.',
				'Growth raises Attack and Sp. Atk by 2, in any weather. Rototiller raises them by 2.',
				'Leafage, Leaf Blade, Leaf Tornado, Magical Leaf, Razor Leaf, Horn Leech and Seed Bomb: 1.2x power.',
				'Leaf Tornado traps the target, which loses 1/8 of its max HP a turn for 2 to 5 turns.',
				'Sweet Scent also removes hazards, screens and terrain, as Defog does.',
				'Poison Powder, Sleep Powder and Stun Spore: 90% accurate.',
				'Ingrain restores 1/8 of the max HP a turn.',
			],
		},
		seed(pokemon) { pokemon.addVolatile('ingrain'); },
		nature: 'energyball',
		secret: { anim: 'Power Whip', does: 'put the target to sleep', status: 'slp' },
		active: { overgrow: 'Grass' },
		entry: { flowergift: bloom },
		power: Object.fromEntries(['leafage', 'leafblade', 'leaftornado', 'magicalleaf', 'razorleaf', 'hornleech', 'seedbomb'].map(id => [id, 1.2])),
		accuracy: { poisonpowder: 90, sleeppowder: 90, stunspore: 90 },
		moves: {
			growth(move) { move.boosts = { atk: 2, spa: 2 }; },
			sweetscent(move) { move.onHit = function (target, source) { sweep(this, source, true, target); }; },
		},
		after: {
			leaftornado(target, source, move) {
				if (target.addVolatile('partiallytrapped', source, move)) target.volatiles['partiallytrapped'].duration = this.random(3, 7);
			},
		},
		on: {
			onTryHeal(damage, target, source, effect) {
				if (effect?.id === 'grassyterrain' && !target.hasType('Grass')) return false;
				if (effect?.id === 'ingrain') return damage * 2;
			},
			onWeatherChange(pokemon) { if (pokemon.hasAbility('flowergift')) bloom.call(this, pokemon); },
			onModifyAtkPriority: 3,
			onModifyAtk(atk, source) {
				if (!harshSun(source) && source.alliesAndSelf().some(gifted)) this.chainModify(1.5);
			},
			onModifySpDPriority: 4,
			onModifySpD(spd, pokemon) {
				if (!harshSun(pokemon) && pokemon.alliesAndSelf().some(gifted)) this.chainModify(1.5);
			},
			onModifyDefPriority: 6,
			onModifyDef(def, pokemon) {
				if (pokemon.hasAbility('grasspelt')) this.chainModify(this.field.isTerrain('grassyterrain') ? 4 / 3 : 2);
			},
			onModifySpe(spe, pokemon) {
				// (And paralysis does not slow Quick Feet.)
				if (pokemon.status && pokemon.hasAbility('chlorophyll')) this.chainModify(pokemon.status === 'par' ? 3 : 1.5);
			},
			onModifyPriority(priority, source, target, move) {
				if (move?.id === 'grassyglide' && !(this.field.isTerrain('grassyterrain') && source.isGrounded())) return priority + 1;
			},
			onChangeBoost(boost, target, source, effect) {
				if (effect?.id !== 'rototiller') return;
				for (const stat in boost) boost[stat]++;
			},
		},
	},

	desertfield: {
		name: 'Desert Field', type: 'Ground', says: 'The Field is rife with Sand.',
		text: {
			seed: '+1 Attack.',
			unique: [
				'Sandstorm and Sunny Day last 7 turns.',
				'Aqua Ring and Soak fail, and it cannot be made to rain.',
				'Arenite Wall: super effective damage to the user and its allies is halved for 5 turns, 8 with Light Clay. Only in a sandstorm.',
			],
			ability: [
				'Solid Rock: 2/3 damage from special attacks in a sandstorm.',
				'Sand Veil: 1.5x Defense in a sandstorm instead of evasiveness.',
				'Sand Spit also raises an Arenite Wall.',
				'Sand Force is always active.',
			],
			move: [
				'Sand Attack is Arenite Wall instead.',
				'Dig takes one turn and has 100 power.',
				"Sand Tomb lowers the target's Defense and Sp. Def by 1 each turn it is trapped. Sandsear Storm traps as Sand Tomb does.",
				"In a sandstorm Bulldoze has +1 priority and lowers the user's Attack by 1.",
				'Scorching Sands brings the target down to the ground, and hits a Flying type for neutral damage as it does.',
				'The sun does not weaken Scald and Steam Eruption.',
			],
		},
		seed(pokemon) { this.boost({ atk: 1 }, pokemon, pokemon); },
		nature: 'thousandwaves',
		secret: { anim: 'Sand Tomb', does: "lower the target's accuracy", boosts: { accuracy: -1 } },
		lasts: { sandstorm: [7, 8], sunnyday: [7, 8] },
		moves: {
			aquaring: fails, soak: fails, raindance: fails,
			sandattack: becomes('arenitewall'),
			dig(move) {
				oneTurn(move);
				move.basePower = 100;
			},
			bulldoze(move) { if (this.field.isWeather('sandstorm')) move.self = { boosts: { atk: -1 } }; },
			scorchingsands(move) {
				move.ignoreImmunity = { Ground: true };
				move.volatileStatus = 'smackdown';
				move.onEffectiveness = this.dex.moves.get('thousandarrows').onEffectiveness;
			},
		},
		after: {
			sandsearstorm(target, source) { trap(this, target, source, 'sandtomb'); },
		},
		on: {
			onSetWeather(target, source, weather) {
				if (weather.id !== 'raindance') return;
				this.add('-message', 'The desert drinks every drop of rain!');
				return null;
			},
			onModifyDamage(damage, source, target, move) {
				if (move.category === 'Special' && target.hasAbility('solidrock') && this.field.isWeather('sandstorm')) this.chainModify(2 / 3);
			},
			onModifyDefPriority: 6,
			onModifyDef(def, pokemon) {
				if (pokemon.hasAbility('sandveil') && this.field.isWeather('sandstorm')) this.chainModify(1.5);
			},
			onModifyAccuracyPriority: -1,
			onModifyAccuracy(accuracy, target) {
				if (typeof accuracy === 'number' && target.hasAbility('sandveil') && this.field.isWeather('sandstorm')) this.chainModify([5120, 4096]);
			},
			onDamagingHitOrder: 2,
			onDamagingHit(damage, target, source) {
				if (target.hasAbility('sandspit')) target.side.addSideCondition('arenitewall', target);
			},
			onBasePowerPriority: 21,
			onBasePower(power, source, target, move) {
				if (['Rock', 'Ground', 'Steel'].includes(move.type) && source.hasAbility('sandforce') && !this.field.isWeather('sandstorm')) this.chainModify([5325, 4096]);
			},
			onWeatherModifyDamage(damage, source, target, move) {
				if (['scald', 'steameruption'].includes(move.id) && target.effectiveWeather() === 'sunnyday') this.chainModify(2);
			},
			onModifyPriority(priority, source, target, move) {
				if (move?.id === 'bulldoze' && this.field.isWeather('sandstorm')) return priority + 1;
			},
			onResidualOrder: 14,
			onResidual(pokemon) {
				const { sourceEffect, source } = pokemon.volatiles['partiallytrapped'] || {};
				if (sourceEffect?.id === 'sandtomb') this.boost({ def: -1, spd: -1 }, pokemon, source, sourceEffect);
			},
		},
	},

	snowypeaks: {
		name: 'Snowy Peaks', type: 'Ice', says: 'The snow glows white on the mountaintop...',
		text: {
			seed: '+2 Speed, and Torment on the Pokemon itself.',
			unique: ['Snow lasts 8 turns, and takes 1/16 of the max HP a turn as hail does. Ice types are immune.'],
			ability: ['Ice Body is always active.', "Refrigerate: its moves have 1.5x power (instead of 1.2x)."],
			move: [
				'Stealth Rock does neutral damage to the Ice type.',
				'Aurora Veil needs no snow.',
				'Icicle Crash and Triple Axel: 95% accurate. Blizzard and Thunder never miss.',
				"Ice Hammer does not lower the user's Speed.",
				'Avalanche always has double power.',
			],
		},
		seed(pokemon) {
			pokemon.addVolatile('torment', pokemon);
			this.boost({ spe: 2 }, pokemon, pokemon);
		},
		nature: 'avalanche',
		secret: { anim: 'Ice Beam', does: 'freeze the target', status: 'frz' },
		lasts: { snowscape: [8, 8], hail: [8, 8] },
		accuracy: { iciclecrash: 95, tripleaxel: 95, blizzard: true, thunder: true },
		moves: {
			auroraveil(move) { delete move.onTry; },
			icehammer(move) { delete move.self; },
			avalanche(move) { move.basePowerCallback = () => 120; },
		},
		on: {
			onWeather(target, source, effect) {
				if (effect.id === 'snowscape' && target.effectiveWeather() === effect.id) this.damage(target.baseMaxhp / 16, target, null, this.dex.conditions.get('hail'));
			},
			onResidualOrder: 5,
			onResidual(pokemon) {
				if (pokemon.hasAbility('icebody') && !['snowscape', 'hail'].includes(pokemon.effectiveWeather())) this.heal(pokemon.baseMaxhp / 16, pokemon, pokemon);
			},
			onBasePower(power, source, target, move) {
				if (move.typeChangerBoosted?.id === 'refrigerate') this.chainModify(1.25);
			},
			onEffectiveness(typeMod, target, type, move) {
				if (move.id === 'stealthrock' && type === 'Ice') return 0;
			},
		},
	},

	blessedsanctum: {
		name: 'Blessed Sanctum', type: 'Normal', says: 'The field is surrounded by blessed energy!',
		text: {
			seed: 'Safeguard.',
			unique: [
				'Multipulse: Hyper Voice, Tri Attack and Echoed Voice become Judgment.',
				"Divine Shield: the holder of an elemental Plate takes half damage from that Plate's type.",
			],
			ability: [
				'Fluffy and Fur Coat: +1 Defense on entry. Run Away: +1 Speed on entry.',
				'Healer also works as Natural Cure.',
				'Slow Start does not slow, but costs 1/16 of the max HP a turn.',
				"Normalize also works as Mind's Eye.",
			],
			move: [
				'Safeguard lasts 8 turns.',
				'Heal Bell also restores 1/4 of the max HP of each Pokemon it cures.',
				'Multi-Attack, Mystical Fire, Sacred Fire and Ancient Power: 1.2x power.',
				"Confide also raises the user's Sp. Atk by 1 and cures its status.",
				'Healing Wish also revives a fainted teammate, at half HP.',
				"After Conversion, the user uses its first move.",
			],
		},
		seed(pokemon) { pokemon.side.addSideCondition('safeguard', pokemon); },
		nature: 'judgment',
		secret: { anim: 'Swift', does: "lower the target's Sp. Atk", boosts: { spa: -1 } },
		entry: {
			fluffy: { def: 1 }, furcoat: { def: 1 }, runaway: { spe: 1 },
			slowstart(pokemon) {
				if (!pokemon.abilityState.counter) return;
				delete pokemon.abilityState.counter;
				this.add('-end', pokemon, 'Slow Start');
			},
		},
		lasts: { safeguard: [8, 8] },
		power: { multiattack: 1.2, mysticalfire: 1.2, sacredfire: 1.2, ancientpower: 1.2 },
		moves: {
			hypervoice: becomes('judgment'), triattack: becomes('judgment'), echoedvoice: becomes('judgment'),
			healbell(move) {
				const { onHit } = move;
				move.onHit = function (target, ...rest) {
					const ill = target.side.pokemon.filter(ally => ally.status);
					const result = onHit.call(this, target, ...rest);
					for (const ally of ill) {
						if (ally.status || !ally.heal(Math.floor(ally.maxhp / 4))) continue;
						if (ally.isActive) this.add('-heal', ally, ally.getHealth, '[silent]');
					}
					return result;
				};
			},
			confide(move) {
				move.self = { boosts: { spa: 1 } };
				move.onHit = (target, source) => { source.cureStatus(); };
			},
			healingwish(move, source) {
				if (!source.side.pokemon.some(ally => ally.fainted)) return;
				// Revival Blessing first; `setup` has the wish come true when the Pokemon is chosen.
				source.m.wishes = true;
				Object.assign(move, { slotCondition: 'revivalblessing', selfSwitch: true, selfdestruct: undefined, onTryHit: undefined });
			},
		},
		on: {
			onSwitchOut(pokemon) {
				if (!pokemon.status || !pokemon.hasAbility('healer')) return;
				this.add('-curestatus', pokemon, pokemon.status, '[from] ability: Natural Cure', '[silent]');
				pokemon.clearStatus();
			},
			onResidualOrder: 28,
			onResidual(pokemon) {
				if (pokemon.hasAbility('slowstart')) this.damage(pokemon.baseMaxhp / 16, pokemon, pokemon);
			},
			onModifyMove(move, source) {
				if (!source.hasAbility('normalize')) return;
				move.ignoreEvasion = true;
				if (move.ignoreImmunity !== true) move.ignoreImmunity = { ...move.ignoreImmunity, Normal: true, Fighting: true };
			},
			onTryBoost(boost, target, source) {
				if (source && source !== target && boost.accuracy < 0 && target.hasAbility('normalize')) delete boost.accuracy;
			},
			onModifyDamage(damage, source, target, move) {
				const plate = !target.ignoringItem() && target.getItem();
				if (plate && plate.onPlate === move.type && !plate.zMove) this.chainModify(0.5);
			},
			onAfterMove(source, target, move) {
				const first = move.id === 'conversion' && source.hp && source.moveSlots[0];
				if (first && first.id !== 'conversion') this.actions.useMove(first.id, source);
			},
		},
		setup() {
			for (const side of this.sides) {
				const { removeSlotCondition } = side;
				side.removeSlotCondition = function (pokemon, status) {
					const result = removeSlotCondition.call(this, pokemon, status);
					if (status === 'revivalblessing' && pokemon.m?.wishes) {
						pokemon.m.wishes = false;
						this.addSlotCondition(pokemon, 'healingwish', pokemon, this.battle.dex.getActiveMove('healingwish'));
						this.battle.faint(pokemon, pokemon);
					}
					return result;
				};
			}
		},
	},

	acidicwasteland: {
		name: 'Acidic Wasteland', type: 'Poison', says: 'The Field is Corrupted!',
		text: {
			seed: 'Baneful Bunker as it switches in. The Pokemon sent out first keep theirs for later.',
			unique: [
				"The wasteland swallows hazards and spits them out at the end of the turn, at the Pokemon on the field there. Spikes: 1/3 of the max HP, Flying types too; a Substitute takes it. Stealth Rock: double damage. Toxic Spikes: poison, Steel types too. Sticky Web: -2 Speed, and traps as Infestation does.",
				'Half of that if the hazard was not set by a status move (Sticky Web does not trap then, and Toxic Spikes spare Steel types).',
			],
			ability: [
				'Merciless, Poison Heal and Toxic Boost are always active.',
				'Effect Spore, Poison Point, Poison Touch and Stench work twice as often.',
				'Poison Point also works as Poison Touch, and Poison Touch as Poison Point.',
				'Liquid Ooze restores 1/16 of the max HP a turn.',
			],
			move: [
				'Mud Bomb, Mud Shot, Mud-Slap and Muddy Water: 1.3x power.',
				"Gastro Acid also removes the target's item.",
				'Corrosive Gas also works as Haze.',
			],
		},
		seed(pokemon) { pokemon.addVolatile('banefulbunker'); },
		leads: false,
		nature: 'sludgebomb',
		secret: { anim: 'Gunk Shot', does: 'poison the target', status: 'psn' },
		power: { mudbomb: 1.3, mudshot: 1.3, mudslap: 1.3, muddywater: 1.3 },
		moves: {
			gastroacid(move) {
				move.onHit = function (target, source) {
					const item = target.takeItem(source);
					if (item) this.add('-enditem', target, item.name, '[from] move: Corrosive Gas', `[of] ${source}`);
				};
			},
		},
		on: {
			onSideConditionStart(side, source, condition) {
				if (!['spikes', 'toxicspikes', 'stealthrock', 'stickyweb'].includes(condition.id)) return;
				side.removeSideCondition(condition.id);
				(this.effectState.swallowed ||= []).push({ side, source, id: condition.id, half: !!this.activeMove && this.activeMove.category !== 'Status' });
				this.add('-message', `The wasteland swallows the ${condition.name}!`);
			},
			onFieldResidualOrder: 29,
			onFieldResidual() {
				const swallowed = this.effectState.swallowed || [];
				this.effectState.swallowed = [];
				for (const { side, source, id, half } of swallowed) {
					this.add('-message', `The wasteland spits out the ${this.dex.conditions.get(id).name}!`);
					for (const pokemon of side.active) {
						if (!pokemon?.hp) continue;
						if (id === 'stealthrock') chip(this, pokemon, source, 'Rock', half ? 1 / 8 : 1 / 4);
						if (id === 'toxicspikes') pokemon.setStatus('psn', source, null, !half);
						if (id === 'stickyweb') {
							this.boost({ spe: half ? -1 : -2 }, pokemon, source);
							if (!half) trap(this, pokemon, source, 'infestation');
						}
						if (id !== 'spikes') continue;
						const damage = Math.floor(pokemon.maxhp / (half ? 6 : 3));
						const substitute = pokemon.volatiles['substitute'];
						if (!substitute) {
							this.damage(damage, pokemon, source);
						} else if (substitute.hp > damage) {
							substitute.hp -= damage;
							this.add('-activate', pokemon, 'move: Substitute', '[damage]');
						} else {
							pokemon.removeVolatile('substitute');
						}
					}
				}
			},
			onModifyCritRatio(ratio, source, target) {
				if (source.hasAbility('merciless')) return 5;
			},
			onResidualOrder: 9,
			onResidual(pokemon) {
				if (pokemon.hasAbility('poisonheal') && !isPoisoned(pokemon)) this.heal(pokemon.baseMaxhp / 8, pokemon, pokemon);
				if (pokemon.hasAbility('liquidooze')) this.heal(pokemon.baseMaxhp / 16, pokemon, pokemon);
			},
			onBasePower(power, source, target, move) {
				if (move.category === 'Physical' && source.hasAbility('toxicboost') && !isPoisoned(source)) this.chainModify(1.5);
			},
			onModifyMove(move, source) {
				// Stench adds its own 10% after this: 20% together.
				if (move.category !== 'Status' && source.hasAbility('stench') && !move.secondaries?.some(s => s.volatileStatus === 'flinch')) this.effectState.stench = move;
			},
			onDamagingHit(damage, target, source, move) {
				if (this.effectState.stench === move && this.randomChance(1, 9)) target.addVolatile('flinch', source, move);
				if (!this.checkMoveMakesContact(move, source, target)) return;
				// What the ability itself has not done yet: 60% together, or 60% from the other of the two.
				const covered = target.hasAbility('shielddust') || target.hasItem('covertcloak');
				if (!source.status && target.hasAbility('poisonpoint') && this.randomChance(3, 7)) source.trySetStatus('psn', target);
				if (!source.status && target.hasAbility('poisontouch') && this.randomChance(6, 10)) source.trySetStatus('psn', target);
				if (!target.status && !covered && source.hasAbility('poisontouch') && this.randomChance(3, 7)) target.trySetStatus('psn', source);
				if (!target.status && !covered && source.hasAbility('poisonpoint') && this.randomChance(6, 10)) target.trySetStatus('psn', source);
				if (!source.status && target.hasAbility('effectspore') && source.runStatusImmunity('powder') && this.randomChance(3, 7)) source.trySetStatus(this.sample(['slp', 'par', 'psn']), target);
			},
			onAfterMove(source, target, move) {
				if (move.id !== 'corrosivegas' || !source.moveThisTurnResult) return;
				this.add('-clearallboost');
				for (const pokemon of this.getAllActive()) pokemon.clearBoosts();
			},
		},
	},

	ancientruins: {
		name: 'Ancient Ruins', type: 'Psychic', says: 'Knowledge takes Time...',
		text: {
			seed: 'Wonder Room.',
			unique: [
				'Gravity, Trick Room, Magic Room and Wonder Room last 6 turns.',
				'Room Service lowers Speed by 2.',
			],
			ability: [
				'Huge Power and Pure Power double the higher one of Attack and Sp. Atk.',
				'Telepathy also works as Prankster. Magician and Synchronize also work as Dazzling.',
				'Anticipation and Forewarn: +1 Speed on entry, and the Gravity, rooms, Heal Block, Safeguard and Tailwind of the Pokemon last 2 more turns.',
				'Prism Armor: Reflect Type on entry.',
			],
			move: [
				'Aura Sphere: 1.1x power. Mystical Fire: 1.2x. Magical Leaf: 1.3x.',
				'Calm Mind raises Sp. Def by 2.',
				"Miracle Eye and Mind Reader raise the user's higher attacking stat by 2.",
				'After Psych Up, stat changes of the user are doubled until it leaves.',
				"Telekinesis also lowers the target's Defense and Sp. Def by 1.",
				"Psycho Cut also suppresses the target's ability.",
				'Synchronoise works on every type.',
			],
		},
		seed(pokemon) { if (!this.field.pseudoWeather['wonderroom']) this.field.addPseudoWeather('wonderroom', pokemon); },
		nature: 'eeriespell',
		secret: { anim: 'Psycho Boost', does: 'confuse the target', volatileStatus: 'confusion' },
		entry: {
			anticipation: { spe: 1 }, forewarn: { spe: 1 },
			prismarmor(pokemon) {
				const foes = others(pokemon);
				const foe = foes.length > 1 ? this.sample(foes) : foes[0];
				if (foe) this.actions.useMove('reflecttype', pokemon, { target: foe });
			},
		},
		lasts: { gravity: [6, 7], trickroom: [6, 7], magicroom: [6, 7], wonderroom: [6, 7] },
		counts: { gravity: [6, 8], trickroom: [6, 8], magicroom: [6, 8], wonderroom: [6, 8], tailwind: [4, 6], safeguard: [5, 7] },
		power: { aurasphere: 1.1, mysticalfire: 1.2, magicalleaf: 1.3 },
		moves: {
			calmmind(move) { move.boosts = { spa: 1, spd: 2 }; },
			miracleeye: sharpen, mindreader: sharpen,
			psychup(move) {
				const { onHit } = move;
				move.onHit = function (target, source, ...rest) {
					onHit.call(this, target, source, ...rest);
					source.addVolatile('ruinsimple');
				};
			},
			telekinesis: move => { move.boosts = { def: -1, spd: -1 }; },
			healblock(move) {
				move.onHit = (target, source) => { if (seer(source) && target.volatiles['healblock']) target.volatiles['healblock'].duration += 2; };
			},
			synchronoise(move) { delete move.onTryImmunity; },
		},
		after: {
			psychocut(target, source) { if (!target.getAbility().flags['cantsuppress']) target.addVolatile('gastroacid', source); },
		},
		conditions: {
			ruinsimple: {
				name: 'Ruin Simple',
				noCopy: true,
				onStart(pokemon) { this.add('-message', `${pokemon.name}'s stat changes are doubled now!`); },
				onChangeBoost(boost, target, source, effect) {
					if (effect?.id === 'zpower') return;
					for (const stat in boost) boost[stat] *= 2;
				},
			},
		},
		on: {
			onChangeBoost(boost, target, source, effect) {
				if (effect?.id === 'roomservice') boost.spe--;
			},
			onPseudoWeatherChange(target, source, condition) {
				const room = this.field.pseudoWeather[condition.id];
				if (room?.duration && seer(source) && ['gravity', 'trickroom', 'magicroom', 'wonderroom'].includes(condition.id)) room.duration += 2;
			},
			onSideConditionStart(side, source, condition) {
				if (seer(source) && ['safeguard', 'tailwind'].includes(condition.id)) side.sideConditions[condition.id].duration += 2;
			},
			onModifyAtkPriority: 5,
			onModifyAtk(atk, source) { if (source.hasAbility(['hugepower', 'purepower']) && special(source)) this.chainModify(0.5); },
			onModifySpAPriority: 5,
			onModifySpA(spa, source) { if (source.hasAbility(['hugepower', 'purepower']) && special(source)) this.chainModify(2); },
			onModifyPriority(priority, source, target, move) {
				if (move?.category !== 'Status' || !source.hasAbility('telepathy')) return;
				move.pranksterBoosted = true;
				return priority + 1;
			},
			onTryHit(target, source, move) {
				if (!move.pranksterBoosted || !source.hasAbility('telepathy') || source.isAlly(target) || !target.hasType('Dark')) return;
				this.add('-immune', target);
				return null;
			},
			onTryMove(source, target, move) {
				if (move.priority <= 0.1 || !target || move.target === 'foeSide' || (move.target === 'all' && !['perishsong', 'flowershield', 'rototiller'].includes(move.id))) return;
				const holder = source.foes().find(foe => foe.hasAbility(['magician', 'synchronize']) && (target.isAlly(foe) || move.target === 'all'));
				if (!holder) return;
				this.attrLastMove('[still]');
				this.add('cant', holder, 'ability: Dazzling', move, `[of] ${source}`);
				return false;
			},
		},
	},

	cave: {
		name: 'Cave', type: 'Rock', says: 'The Cave echoes dully...',
		text: {
			seed: '+1 Defense.',
			unique: [
				'Cave In: Smack Down, Rock Wrecker, Earthquake, Bulldoze, Magnitude, Stomping Tantrum, Rock Tomb, Precipice Blades, Self-Destruct and Explosion set Stealth Rock on both sides.',
				"Sandstorm lasts 8 turns and raises a Rock type's Defense by 1.2x. Snow, rain and sun last 3 turns, 6 if extended.",
				'Sound moves have 1.3x power.',
				'Float Stone: 1.25x Speed.',
			],
			ability: [
				'Battle Armor and Shell Armor: +1 Defense on entry.',
				'Sturdy: Stealth Rock does no damage.',
				'Magnet Pull also works as Levitate. Rock Head also works as No Guard.',
				'Solid Rock: half damage at full HP.',
			],
			move: [
				'Stealth Rock is not very effective on Rock types, and does at least 1/8 to every other.',
				"Power Gem uses the lower one of the target's Defense and Sp. Def.",
				'Stone Edge: 90% accurate. Rock Slide: 100%.',
			],
		},
		seed(pokemon) { this.boost({ def: 1 }, pokemon, pokemon); },
		nature: 'rockslide',
		secret: { anim: 'Rock Tomb', does: 'make the target flinch', volatileStatus: 'flinch' },
		entry: { battlearmor: { def: 1 }, shellarmor: { def: 1 } },
		lasts: { sandstorm: [8, 8], snowscape: [3, 6], hail: [3, 6], raindance: [3, 6], sunnyday: [3, 6] },
		accuracy: { stoneedge: 90, rockslide: 100 },
		moves: {
			powergem(move, source, target) {
				if (target) move.overrideDefensiveStat = target.getStat('def', false, true) < target.getStat('spd', false, true) ? 'def' : 'spd';
			},
		},
		on: {
			...noGuard('rockhead'),
			onBasePower(power, source, target, move) {
				if (move.flags['sound']) this.chainModify([5325, 4096]);
			},
			onModifyDefPriority: 6,
			onModifyDef(def, pokemon) {
				if (pokemon.hasType('Rock') && pokemon.effectiveWeather() === 'sandstorm') this.chainModify(1.2);
			},
			onModifySpe(spe, pokemon) {
				if (pokemon.hasItem('floatstone')) this.chainModify(1.25);
			},
			onDamage(damage, target, source, effect) {
				if (effect?.id === 'stealthrock' && target.hasAbility('sturdy')) return false;
			},
			onModifyDamage(damage, source, target) {
				if (target.hp >= target.maxhp && target.hasAbility('solidrock')) this.chainModify(0.5);
			},
			onEffectiveness(typeMod, target, type, move) {
				if (move.id !== 'stealthrock' || !target) return;
				return target.hasType('Rock') ? wholly(target, type, -1) : wholly(target, type, Math.max(0, natural(this, target, 'Rock')));
			},
			onAfterMove(source, target, move) {
				if (!['smackdown', 'rockwrecker', 'earthquake', 'bulldoze', 'magnitude', 'stompingtantrum', 'rocktomb', 'precipiceblades', 'selfdestruct', 'explosion'].includes(move.id) || !source.moveThisTurnResult) return;
				if (this.sides.every(side => side.sideConditions['stealthrock'])) return;
				this.add('-message', 'The cave comes down!');
				for (const side of this.sides) side.addSideCondition('stealthrock', source);
			},
		},
		setup() { floats(this, 'magnetpull'); },
	},

	factoryfield: {
		name: 'Factory Field', type: 'Steel', says: 'Machines Whir in the Background',
		text: {
			seed: 'Magnet Rise.',
			ability: [
				'Technician works up to 70 power.',
				'Download and Motor Drive raise their stat by 2.',
				'Heavy Metal: -1 Speed and +1 Defense on entry. Light Metal: +1 Speed and -1 Defense.',
				'Heatproof: Fire moves do nothing but raise its Defense by 2.',
				'Clear Body also works as No Guard.',
			],
			move: [
				'Magnet Bomb is special, and sets the steel spikes of G-Max Steelsurge.',
				"After Lock-On, the user's attack in the next turn has 1.5x power and +1 priority.",
				'Discharge, Gear Grind, Gyro Ball and Flash Cannon: 1.1x power.',
				"Magnet Rise lifts the user's side for 4 turns, whoever is out.",
				'Gear Up raises Attack and Sp. Atk by 2, of the user too, whatever its ability.',
				'Metal Sound lowers Sp. Def by 3. Autotomize raises Speed by 3, Shift Gear Speed by 3 and Attack by 2, Charge Beam Sp. Atk by 2.',
				"Heavy Slam uses the user's Defense as its Attack.",
				'Steel Roller also works on weather, and ends it.',
				'Steel Beam costs 1/3 of the max HP (instead of 1/2).',
			],
		},
		seed(pokemon) { pokemon.side.addSideCondition('fieldmagnet', pokemon); },
		nature: 'geargrind',
		secret: { anim: 'Steel Beam', does: "lower the target's Attack", boosts: { atk: -1 } },
		entry: { heavymetal: { def: 1, spe: -1 }, lightmetal: { spe: 1, def: -1 } },
		power: { discharge: 1.1, geargrind: 1.1, gyroball: 1.1, flashcannon: 1.1 },
		moves: {
			magnetbomb(move) { move.category = 'Special'; },
			lockon(move) {
				const { onHit } = move;
				move.onHit = function (target, source, ...rest) {
					onHit.call(this, target, source, ...rest);
					source.addVolatile('fieldaim');
				};
			},
			magnetrise(move) {
				delete move.volatileStatus;
				move.sideCondition = 'fieldmagnet';
			},
			gearup(move) {
				move.onHitSide = function (side, source, m) {
					let any = false;
					for (const ally of side.allies()) {
						if (ally === source || ally.hasAbility(['plus', 'minus'])) any = this.boost({ atk: 2, spa: 2 }, ally, source, m, false, true) || any;
					}
					return any;
				};
			},
			metalsound(move) { move.boosts = { spd: -3 }; },
			autotomize(move) { move.boosts = { spe: 3 }; },
			shiftgear(move) { move.boosts = { spe: 3, atk: 2 }; },
			chargebeam(move) { move.secondaries = [{ chance: 70, self: { boosts: { spa: 2 } } }]; },
			heavyslam(move) { move.overrideOffensiveStat = 'def'; },
			steelroller(move) {
				move.onTry = function () { return !!(this.field.terrain || this.field.weather); };
				move.onHit = move.onAfterSubDamage = function () {
					this.field.clearTerrain();
					this.field.clearWeather();
				};
			},
			steelbeam(move) {
				delete move.mindBlownRecoil;
				delete move.onMoveFail;
				move.onAfterMove = function (source) { if (source.hp) this.damage(Math.round(source.maxhp / 3), source, source, this.dex.conditions.get('Steel Beam')); };
			},
		},
		after: {
			magnetbomb(target, source) { target.side.addSideCondition('gmaxsteelsurge', source); },
		},
		conditions: {
			fieldaim: {
				name: 'Field Aim',
				noCopy: true,
				duration: 2,
				onModifyPriority(priority, pokemon, target, move) { if (move?.category !== 'Status') return priority + 1; },
				onBasePower() { this.chainModify(1.5); },
			},
			fieldmagnet: {
				name: 'Field Magnet',
				duration: 4,
				onSideStart(side) {
					this.add('-message', `Magnetism lifts ${side.name}'s side off the ground!`);
					for (const pokemon of side.active) if (pokemon?.hp) float(pokemon);
				},
				onSwitchIn: float,
				onSideResidualOrder: 26,
				onSideEnd(side) {
					for (const pokemon of side.active) if (pokemon) pokemon.removeVolatile('magnetrise');
				},
			},
		},
		on: {
			...noGuard('clearbody'),
			onBasePowerPriority: 30,
			onBasePower(power, source) {
				const now = this.modify(power, this.event.modifier);
				if (now > 60 && now <= 70 && source.hasAbility('technician')) this.chainModify(1.5);
			},
			onChangeBoost(boost, target, source, effect) {
				if (['download', 'motordrive'].includes(effect?.id)) for (const stat in boost) boost[stat]++;
			},
			onTryHit(target, source, move) {
				if (target === source || move.type !== 'Fire' || !target.hasAbility('heatproof')) return;
				if (!this.boost({ def: 2 }, target, target)) this.add('-immune', target, '[from] ability: Heatproof');
				return null;
			},
		},
	},

	waterssurface: {
		name: "Water's Surface", type: 'Water', says: "The Water's Surface is Calm",
		text: {
			seed: 'Aqua Ring.',
			unique: [
				'Rain lasts 7 turns, and gives Water moves 1.6x damage.',
				'A burn does half its damage.',
			],
			ability: [
				'Schooling keeps the school together at any HP. Rain Dish is always active.',
				'Water Compaction: +2 Defense on entry.',
				'Water Veil keeps every status condition away.',
			],
			move: [
				'Whirlpool also confuses the target.',
				'Aqua Ring restores 1/8 of the max HP a turn.',
				'Discharge, Parabolic Charge and Shock Wave: 1.3x power.',
				"Dive takes one turn and raises the user's Speed by 1.",
				'Life Dew restores 33%, and works as Mud Sport.',
			],
		},
		seed(pokemon) { pokemon.addVolatile('aquaring'); },
		nature: 'surf',
		secret: { anim: 'Water Spout', does: "lower the target's Attack", boosts: { atk: -1 } },
		entry: { schooling: school, watercompaction: { def: 2 } },
		lasts: { raindance: [7, 8] },
		power: { discharge: 1.3, paraboliccharge: 1.3, shockwave: 1.3 },
		moves: {
			dive(move) {
				oneTurn(move);
				move.self = { boosts: { spe: 1 } };
			},
			lifedew(move) {
				move.heal = [33, 100];
				move.onHit = function (target, source) { this.field.addPseudoWeather('mudsport', source); };
			},
		},
		after: {
			whirlpool(target, source, move) { target.addVolatile('confusion', source, move); },
		},
		on: {
			onWeatherModifyDamage(damage, source, target, move) {
				if (move.type === 'Water' && target.effectiveWeather() === 'raindance') this.chainModify(1.6 / 1.5);
			},
			onDamage(damage, target, source, effect) {
				if (effect?.id === 'brn') return damage / 2;
			},
			onTryHeal(damage, target, source, effect) {
				if (effect?.id === 'aquaring') return damage * 2;
			},
			onResidualOrder: 5,
			onResidual(pokemon) {
				if (pokemon.hasAbility('raindish') && !['raindance', 'primordialsea'].includes(pokemon.effectiveWeather())) this.heal(pokemon.baseMaxhp / 16, pokemon, pokemon);
			},
			onSetStatus(status, target, source, effect) {
				if (!target.hasAbility('waterveil')) return;
				if (effect?.status) this.add('-immune', target, '[from] ability: Water Veil');
				return false;
			},
		},
		setup: keepSchools,
	},

	underwater: {
		name: 'Underwater', type: 'Water', says: 'Blub Blub...',
		text: {
			seed: 'The Pokemon becomes Water, and gets +1 Speed.',
			unique: [
				'There is no weather here, and no Pokemon can be burned.',
				'0.75x Speed for all but Water types and Pokemon with Swift Swim, Steelworker, Levitate or Magic Guard.',
			],
			ability: [
				'Schooling keeps the school together at any HP.',
				'Steelworker: also the resistances and immunities of the Steel type.',
				'Dry Skin and Water Absorb restore 1/8 of the max HP a turn.',
			],
			move: [
				'Anchor Shot, Discharge, Parabolic Charge, Shock Wave, Sludge Wave, Triple Dive and Water Pulse: 1.3x power.',
				'Wave Crash ignores abilities.',
				'Whirlpool takes 1/6 of the max HP a turn.',
				'Dive takes one turn, and is super effective on Water types.',
			],
		},
		seed(pokemon) {
			if (pokemon.getTypes().join() !== 'Water' && pokemon.setType('Water')) this.add('-start', pokemon, 'typechange', 'Water');
			this.boost({ spe: 1 }, pokemon, pokemon);
		},
		nature: 'dive',
		secret: { anim: 'Water Pulse', does: "lower the target's Speed", boosts: { spe: -1 } },
		entry: { schooling: school },
		power: { anchorshot: 1.3, discharge: 1.3, paraboliccharge: 1.3, shockwave: 1.3, sludgewave: 1.3, tripledive: 1.3, waterpulse: 1.3 },
		moves: {
			wavecrash(move) { move.ignoreAbility = true; },
			dive(move) {
				oneTurn(move);
				move.onEffectiveness = (typeMod, target, type) => (type === 'Water' ? 1 : undefined);
			},
		},
		after: {
			whirlpool(target) {
				const trapped = target.volatiles['partiallytrapped'];
				if (trapped?.sourceEffect.id === 'whirlpool') trapped.boundDivisor = 6;
			},
		},
		on: {
			onSetWeather() {
				this.add('-message', 'There is no weather under water!');
				return null;
			},
			onSetStatus(status, target, source, effect) {
				if (status.id === 'brn') {
					if (effect?.status) this.add('-immune', target);
					return false;
				}
				if (['psn', 'tox'].includes(status.id) && target.hasAbility('steelworker')) {
					if (effect?.status) this.add('-immune', target, '[from] ability: Steelworker');
					return false;
				}
			},
			onModifySpe(spe, pokemon) {
				if (!pokemon.hasType('Water') && !pokemon.hasAbility(['swiftswim', 'steelworker', 'levitate', 'magicguard'])) this.chainModify(0.75);
			},
			onEffectiveness(typeMod, target, type, move) {
				if (!target?.hasAbility('steelworker') || target.hasType('Steel') || type !== target.getTypes()[0]) return;
				if (this.dex.getEffectiveness(move, 'Steel') < 0) return typeMod - 1;
			},
			onTryHit(target, source, move) {
				if (target === source || move.type !== 'Poison' || move.category === 'Status' || !target.hasAbility('steelworker')) return;
				this.add('-immune', target, '[from] ability: Steelworker');
				return null;
			},
			onResidualOrder: 5,
			onResidual(pokemon) {
				if (pokemon.hasAbility(['dryskin', 'waterabsorb'])) this.heal(pokemon.baseMaxhp / 8, pokemon, pokemon);
			},
		},
		setup: keepSchools,
	},

	rainbowfield: {
		name: 'Rainbow Field', type: '???', says: 'The Field is radiating with the power of Eeveelution.',
		text: {
			seed: 'The Pokemon Terastallizes.',
			unique: ['Vaporeon also has Regenerator, Jolteon Electric Surge, Flareon Magic Guard, Espeon Dazzling, Umbreon Poison Heal, Leafeon Grassy Surge, Glaceon Tinted Lens and Sylveon Unaware.'],
			move: [
				'Quick Attack has the type of the Eevee or evolution of Eevee that uses it.',
				'Celebrate works as Follow Me.',
				'Aurora Veil does not need snow.',
				'Aurora Beam, Fire Pledge, Grass Pledge, Hidden Power, Judgment, Mist Ball, Mystical Fire, Prismatic Laser, Relic Song, Sacred Fire, Secret Power, Sparkling Aria, Tri Attack and Water Pledge: 1.3x power.',
			],
		},
		seed(pokemon) { if (!pokemon.terastallized) this.actions.terastallize(pokemon); },
		nature: 'judgment',
		secret: { anim: 'Hidden Power', does: "lower the target's Speed", boosts: { spe: -1 } },
		power: {
			aurorabeam: 1.3, firepledge: 1.3, grasspledge: 1.3, hiddenpower: 1.3, judgment: 1.3, mistball: 1.3, mysticalfire: 1.3, prismaticlaser: 1.3,
			relicsong: 1.3, sacredfire: 1.3, secretpower: 1.3, sparklingaria: 1.3, triattack: 1.3, waterpledge: 1.3,
		},
		moves: {
			celebrate: becomes('followme'),
			auroraveil(move) { delete move.onTry; },
		},
		on: {
			onSwitchIn(pokemon) {
				const ability = EEVEES[pokemon.baseSpecies.baseSpecies];
				if (ability && !pokemon.hasAbility(ability)) gains(pokemon, ability);
			},
			onModifyPriority(priority, source, target, move) {
				if (move?.id === 'celebrate') return priority + 2;
			},
			onModifyTypePriority: -1,
			onModifyType(move, source) {
				const { baseSpecies } = source.species;
				if (move.id === 'quickattack' && (EEVEES[baseSpecies] || baseSpecies === 'Eevee')) move.type = source.getTypes()[0];
			},
		},
	},

	inversefield: {
		name: 'Inverse Field', says: '!trats elttaB',
		type(battle, pokemon) {
			const weak = OFFICIAL.filter(type => battle.dex.getImmunity(type, pokemon) && natural(battle, pokemon, type) > 0);
			return weak.length ? battle.sample(weak) : '';
		},
		text: {
			type: 'a type it is weak to elsewhere, at random',
			seed: "The Pokemon's next attack is typeless and has 1.5x power, unless it leaves first.",
			unique: [
				'The type chart is turned around: weaknesses become resistances, resistances and immunities become weaknesses.',
				'Normal attacks are neutral on every type.',
			],
		},
		seed(pokemon) { pokemon.addVolatile('fieldtypeless'); },
		nature: 'trickroom',
		secret: { anim: 'Tri Attack', does: 'confuse the target', volatileStatus: 'confusion' },
		conditions: {
			fieldtypeless: {
				name: 'Field Typeless',
				noCopy: true,
				onStart(pokemon) { this.add('-message', `${pokemon.name}'s next attack will be typeless!`); },
				onModifyTypePriority: -99,
				onModifyType(move) { if (move.category !== 'Status') move.type = '???'; },
				onBasePower(power, source, target, move) { if (move.type === '???') this.chainModify(1.5); },
				onAfterMove(source, target, move) { if (move.category !== 'Status') source.removeVolatile('fieldtypeless'); },
			},
		},
		on: {
			onNegateImmunity: false,
			onEffectivenessPriority: 1,
			onEffectiveness(typeMod, target, type, move) {
				if (move.type === 'Normal') return 0;
				if (move.id === 'freezedry' && type === 'Water') return;
				if (!this.dex.getImmunity(move, type)) return 1;
				return 0 - typeMod;
			},
		},
	},

	bewitchedwoods: {
		name: 'Bewitched Woods', type: ['Fairy', 'Dark', 'Grass'], says: 'Everlasting glow and glamor!',
		text: {
			seed: "Uses Trick on a foe: it takes the foe's item.",
			unique: [
				'Dark moves have 1.5x power against Fairy types.',
				'Grass is neutral on Steel types, and Poison on Fairy types.',
			],
			ability: [
				'Leaf Guard: 0.75x damage from super effective attacks.',
				'Flower Veil guards allies of every type.',
				'Prankster moves work on Dark types.',
				'Power of Alchemy: an attack that hits puts Leech Seed on the attacker.',
			],
			move: [
				'Magic Powder also puts the target to sleep.',
				'After Torment or Embargo, the user has Prankster until it leaves.',
				'Snatch lasts until it takes a move.',
				"A Grass type's Leech Seed never misses.",
				"Punishment takes the target's stat boosts before it hits, as Spectral Thief does.",
				"Spirit Break removes the target's item.",
				"Fairy Wind also lowers the target's Attack and Sp. Atk by 1, and the user switches out.",
			],
		},
		seed(pokemon) {
			// (Of several foes, one that has something.)
			const foes = others(pokemon).filter((foe, i, all) => foe.item || !all.some(other => other.item));
			if (foes.length) this.actions.useMove('trick', pokemon, { target: this.sample(foes) });
		},
		nature: 'strengthsap',
		secret: {
			anim: 'Seed Bomb', does: 'put the target to sleep, poison it or paralyze it',
			onHit(target, source) { target.trySetStatus(this.sample(['slp', 'psn', 'par']), source); },
		},
		moves: {
			magicpowder(move) {
				const { onHit } = move;
				move.onHit = function (target, source, m) {
					const changed = onHit.call(this, target, source, m) !== false;
					return target.trySetStatus('slp', source, m) || changed;
				};
			},
			torment(move) { move.onHit = (target, source) => { prankster(source); }; },
			embargo(move) { move.onHit = (target, source) => { prankster(source); }; },
			snatch(move) { move.onHit = pokemon => { if (pokemon.volatiles['snatch']) delete pokemon.volatiles['snatch'].duration; }; },
			leechseed(move, source) { if (source.hasType('Grass')) move.accuracy = true; },
			punishment(move) { move.stealsBoosts = true; },
			fairywind(move) { move.selfSwitch = true; },
		},
		after: {
			spiritbreak(target, source) {
				const item = target.takeItem(source);
				if (item) this.add('-enditem', target, item.name, '[from] move: Knock Off', `[of] ${source}`);
			},
			fairywind(target, source, move) { this.boost({ atk: -1, spa: -1 }, target, source, move); },
		},
		on: {
			onTryMove(source, target, move) { move.pranksterBoosted = false; },
			onBasePower(power, source, target, move) {
				if (move.type === 'Dark' && target.hasType('Fairy')) this.chainModify(1.5);
			},
			onEffectiveness(typeMod, target, type, move) {
				if ((move.type === 'Grass' && type === 'Steel') || (move.type === 'Poison' && type === 'Fairy')) return 0;
			},
			onModifyDamage(damage, source, target, move) {
				if (target.hasAbility('leafguard') && target.getMoveHitData(move).typeMod > 0) this.chainModify(0.75);
			},
			onTryBoost(boost, target, source, effect) {
				if ((source && target === source) || !veiled(target)) return;
				let kept = false;
				for (const stat in boost) {
					if (boost[stat] >= 0) continue;
					delete boost[stat];
					kept = true;
				}
				if (kept && !effect.secondaries) this.add('-block', target, 'ability: Flower Veil', `[of] ${veiled(target)}`);
			},
			onSetStatus(status, target, source, effect) {
				if (!source || target === source || !effect || effect.id === 'yawn' || !veiled(target)) return;
				if (effect.name === 'Synchronize' || (effect.effectType === 'Move' && !effect.secondaries)) this.add('-block', target, 'ability: Flower Veil', `[of] ${veiled(target)}`);
				return null;
			},
			onTryAddVolatile(status, target) {
				if (status.id !== 'yawn' || !veiled(target)) return;
				this.add('-block', target, 'ability: Flower Veil', `[of] ${veiled(target)}`);
				return null;
			},
			onDamagingHit(damage, target, source) {
				if (target.hasAbility('powerofalchemy') && !target.isAlly(source) && source.hp && !source.hasType('Grass')) source.addVolatile('leechseed', target);
			},
		},
	},

	undercolony: {
		name: 'Undercolony', type: ['Bug', 'Rock'], says: 'A home sculpted from the earth',
		text: {
			seed: 'The Pokemon also has Pressure until it leaves, and its side Wide Guard for the turn.',
			unique: [
				'Broken Carapace: 1.2x Attack and Sp. Atk for Bug and Rock types below 50% HP.',
				'A Rock type that comes in takes up Stealth Rock, unhurt.',
			],
			ability: [
				'Sturdy restores 25% as it saves the Pokemon.',
				'Battle Armor and Shell Armor resist Rock.',
				'Anger Shell raises each stat by one stage more.',
				'Rock Head also works as Reckless.',
			],
			move: [
				'Rock Blast and Pin Missile hit 3 to 5 times.',
				'Megahorn: 100% accurate, 1/3 recoil.',
				"Pounce raises the user's Speed by 1.",
				'Silver Wind: +10 power for each stat boost of the user.',
				'Rock Throw is super effective on Ground types.',
				'Dig takes one turn, and the user switches out.',
			],
		},
		seed(pokemon) {
			gains(pokemon, 'pressure');
			pokemon.side.addSideCondition('wideguard', pokemon);
		},
		nature: 'leechlife',
		secret: { anim: 'Rock Tomb', does: 'confuse the target', volatileStatus: 'confusion' },
		accuracy: { megahorn: 100 },
		moves: {
			rockblast(move) { move.multihit = [3, 5]; }, pinmissile(move) { move.multihit = [3, 5]; },
			megahorn(move) { move.recoil = [1, 3]; },
			pounce(move) { move.self = { boosts: { spe: 1 } }; },
			silverwind(move, source) { move.basePower += 10 * source.positiveBoosts(); },
			rockthrow(move) { move.onEffectiveness = (typeMod, target, type) => (type === 'Ground' ? 1 : undefined); },
			dig(move) {
				oneTurn(move);
				move.selfSwitch = true;
			},
		},
		on: {
			onSwitchIn(pokemon) { if (pokemon.hasType('Rock')) digest(this, pokemon); },
			// Just before Sturdy itself.
			onDamagePriority: -29,
			onDamage(damage, target, source, effect) {
				if (effect?.id === 'stealthrock' && target.hasType('Rock')) {
					digest(this, target);
					return false;
				}
				if (effect?.effectType === 'Move') target.m.sturdy = damage >= target.hp && target.hp === target.maxhp && target.hasAbility('sturdy');
			},
			onDamagingHit(damage, target) {
				if (!target.m.sturdy) return;
				target.m.sturdy = false;
				if (target.hp) this.heal(target.maxhp / 4, target, target, this.dex.abilities.get('sturdy'));
			},
			onModifyAtkPriority: 5,
			onModifyAtk(atk, source) { if (broken(source)) this.chainModify(1.2); },
			onModifySpAPriority: 5,
			onModifySpA(spa, source) { if (broken(source)) this.chainModify(1.2); },
			onEffectiveness(typeMod, target, type, move) {
				if (move.type === 'Rock' && target?.hasAbility(['shellarmor', 'battlearmor']) && type === target.getTypes()[0]) return typeMod - 1;
			},
			onChangeBoost(boost, target, source, effect) {
				if (effect?.id !== 'angershell') return;
				for (const stat in boost) if (boost[stat] > 0) boost[stat]++;
			},
			onBasePower(power, source, target, move) {
				if ((move.recoil || move.hasCrashDamage) && source.hasAbility('rockhead')) this.chainModify([4915, 4096]);
			},
		},
	},

	ashenbeach: {
		name: 'Ashen Beach', type: ['Fighting', 'Psychic', 'Ground'], says: 'Ash and sand line the field.',
		text: {
			seed: '+1 Attack, Sp. Atk and accuracy, and the Pokemon is trapped as by Sand Tomb.',
			unique: [
				'1.5x Speed with a status condition. A Pokemon that has been out for three turns in a row is cured at the end of each turn.',
				'During Gravity, all but Psychic and Fighting types lose 1 Speed at the end of each turn.',
			],
			ability: [
				'Water Compaction is immune to Water. Hydration also works as Water Absorb.',
				'Sand Veil restores 1/8 of the max HP a turn in a sandstorm, and does nothing else there.',
				"Telepathy: 1.5x Sp. Atk, but special moves have 0.8x accuracy.",
				'Inner Focus: 1.3x Attack and Sp. Atk with a status condition.',
				'Own Tempo and Steadfast set Gravity on entry.',
			],
			move: [
				'Shore Up always restores 66%.',
				'Scorching Sands restores 50% of the damage dealt.',
				'Meditate raises Attack by 2, and so does No Retreat. Focus Energy: one stage more.',
				'Psych Up sets Gravity.',
				'Aura Sphere, Cross Chop, Drill Run, Muddy Water, Sandsear Storm and Zen Headbutt: 1.3x power during Gravity.',
				"Strength is Fighting and lowers the target's Defense by 1. If the user's Sp. Atk is higher than its Attack, it is special and lowers Sp. Def.",
			],
		},
		seed(pokemon) {
			this.boost({ atk: 1, spa: 1, accuracy: 1 }, pokemon, pokemon);
			trap(this, pokemon, pokemon, 'sandtomb');
		},
		nature: 'calmmind',
		secret: { anim: 'Scorching Sands', does: "lower the target's accuracy", boosts: { accuracy: -1 } },
		entry: { owntempo: weigh, steadfast: weigh },
		moves: {
			shoreup(move) {
				move.onHit = function (pokemon) {
					if (this.heal(this.modify(pokemon.maxhp, 0.667))) return true;
					this.add('-fail', pokemon, 'heal');
					return this.NOT_FAIL;
				};
			},
			scorchingsands(move) { move.drain = [1, 2]; },
			meditate(move) { move.boosts = { atk: 2 }; },
			noretreat(move) { move.boosts = { atk: 2, def: 1, spa: 1, spd: 1, spe: 1 }; },
			focusenergy(move) { move.onHit = pokemon => { if (pokemon.volatiles['focusenergy']) pokemon.volatiles['focusenergy'].deep = true; }; },
			psychup(move) {
				const { onHit } = move;
				move.onHit = function (target, source, ...rest) {
					onHit.call(this, target, source, ...rest);
					weigh.call(this, source);
				};
			},
			strength(move, source) {
				move.type = 'Fighting';
				if (special(source)) move.category = 'Special';
				also({ chance: 100, boosts: { [special(source) ? 'spd' : 'def']: -1 } })(move);
			},
		},
		on: {
			onModifySpe(spe, pokemon) { if (pokemon.status) this.chainModify(1.5); },
			onModifyCritRatio(ratio, source) { if (source.volatiles['focusenergy']?.deep) return ratio + 1; },
			onModifyAccuracy(accuracy, target, source, move) {
				if (typeof accuracy !== 'number') return;
				if (target.hasAbility('sandveil') && this.field.isWeather('sandstorm')) this.chainModify([5120, 4096]); // what Sand Veil takes
				if (move.category === 'Special' && source.hasAbility('telepathy')) this.chainModify([3277, 4096]);
			},
			onModifyAtkPriority: 5,
			onModifyAtk(atk, source) { if (source.status && source.hasAbility('innerfocus')) this.chainModify([5325, 4096]); },
			onModifySpAPriority: 5,
			onModifySpA(spa, source) {
				if (source.status && source.hasAbility('innerfocus')) this.chainModify([5325, 4096]);
				if (source.hasAbility('telepathy')) this.chainModify(1.5);
			},
			onBasePower(power, source, target, move) {
				if (this.field.pseudoWeather['gravity'] && ['aurasphere', 'crosschop', 'drillrun', 'muddywater', 'sandsearstorm', 'zenheadbutt'].includes(move.id)) this.chainModify([5325, 4096]);
			},
			onTryHit(target, source, move) {
				if (target === source || move.type !== 'Water') return;
				if (target.hasAbility('watercompaction')) {
					this.add('-immune', target, '[from] ability: Water Compaction');
					return null;
				}
				if (target.hasAbility('hydration')) {
					if (!this.heal(target.baseMaxhp / 4, target, target, this.dex.abilities.get('hydration'))) this.add('-immune', target, '[from] ability: Hydration');
					return null;
				}
			},
			onResidualOrder: 27,
			onResidual(pokemon) {
				if (pokemon.hasAbility('sandveil') && this.field.isWeather('sandstorm')) this.heal(pokemon.baseMaxhp / 8, pokemon, pokemon);
				if (this.field.pseudoWeather['gravity'] && !pokemon.hasType(['Psychic', 'Fighting'])) this.boost({ spe: -1 }, pokemon, pokemon);
				// Turns out there, however long it has had the status. The one it came in on does not count.
				if (pokemon.activeTurns >= 3) pokemon.cureStatus();
			},
		},
	},

	corrosivemist: {
		name: 'Corrosive Mist', type: ['Poison', 'Fire'], says: 'Corrosive mist settles on the field!',
		text: {
			seed: 'Every Pokemon on the field is badly poisoned, a Poison or Steel type poisoned.',
			unique: [
				'A poisoned Pokemon loses 1/16 of its max HP as it switches in.',
				'A burn takes 1/8 of the max HP a turn.',
				'Fire attacks on a burned or poisoned target hit twice, as with Parental Bond.',
				'Detonation: a burn or poison is cured, and the Pokemon loses 20% of its max HP.',
			],
			ability: [
				'Corrosion: Poison attacks are super effective on Steel types.',
				'Toxic Chain, Poison Touch and Flash Fire restore 1/12 of the max HP a turn while poisoned.',
				'Stench and White Smoke also work as Neutralizing Gas.',
				'Blaze: attacks may badly poison the target (30%).',
			],
			move: [
				'Gunk Shot, Heat Wave, Magma Storm, Sludge Bomb and Temper Flare detonate what they hit.',
				'Corrosive Gas detonates all foes, those not on the field too.',
				'Explosion is Fire and Poison, and hits Steel types as with Corrosion.',
				'Cross Poison and Flame Burst always land a critical hit.',
				'Blast Burn sets harsh sunlight as it hits, and the user faints.',
				"Acid Spray, Fire Spin, Incinerate, Inferno, Poison Gas, Shell Side Arm and Smog burn the target's item.",
			],
		},
		seed(pokemon) {
			for (const each of this.getAllActive()) if (each.hp) each.setStatus(each.hasType(['Poison', 'Steel']) ? 'psn' : 'tox', pokemon, null, true);
		},
		nature: 'explosion',
		secret: { anim: 'Smog', does: 'burn the target', status: 'brn' },
		moves: {
			crosspoison(move) { move.willCrit = true; }, flameburst(move) { move.willCrit = true; },
			explosion(move, source) {
				move.type = 'Fire';
				move.forceSTAB = source.hasType('Poison');
				move.onEffectiveness = function (typeMod, target, type) { return typeMod + (type === 'Steel' ? 1 : this.dex.getEffectiveness('Poison', type)); };
			},
			blastburn(move) {
				move.onAfterMoveSecondarySelf = function (pokemon) {
					this.field.setWeather('sunnyday', pokemon);
					pokemon.faint();
				};
			},
			acidspray: burnsItem, firespin: burnsItem, incinerate: burnsItem, inferno: burnsItem, poisongas: burnsItem, shellsidearm: burnsItem, smog: burnsItem,
		},
		after: { gunkshot: detonate, heatwave: detonate, magmastorm: detonate, sludgebomb: detonate, temperflare: detonate },
		on: {
			// (Before the seed, which would count otherwise.)
			onBeforeSwitchIn(pokemon) { pokemon.m.mist = isPoisoned(pokemon); },
			onSwitchIn(pokemon) {
				if (pokemon.m.mist && isPoisoned(pokemon)) this.damage(pokemon.maxhp / 16, pokemon, pokemon, this.dex.conditions.get(pokemon.status));
				if (isGas(pokemon)) this.dex.abilities.get('neutralizinggas').onSwitchIn.call(this, pokemon);
			},
			onSwitchOut(pokemon) { clears(this, pokemon); },
			onFaint(pokemon) { clears(this, pokemon); },
			onDamage(damage, target, source, effect) {
				if (effect?.id === 'brn') return damage * 2;
			},
			onPrepareHit(source, target, move) {
				if (move.type !== 'Fire' || move.category === 'Status' || !target || target === source || !(isPoisoned(target) || target.status === 'brn')) return;
				if (move.multihit || move.flags['noparentalbond'] || move.flags['charge'] || move.flags['futuremove'] || move.spreadHit || move.isZ || move.isMax) return;
				move.multihit = 2;
				move.multihitType = 'parentalbond';
			},
			onModifyMove(move, source) {
				if (move.id === 'explosion' || move.type !== 'Poison' || move.category === 'Status' || !source.hasAbility('corrosion')) return;
				move.corrodes = true;
				move.ignoreImmunity = { Poison: true };
			},
			onEffectiveness(typeMod, target, type, move) {
				if (move.corrodes && type === 'Steel') return 1;
			},
			onDamagingHit(damage, target, source) {
				if (!source.hasAbility('blaze') || target.hasAbility('shielddust') || target.hasItem('covertcloak')) return;
				if (this.randomChance(3, 10)) target.trySetStatus('tox', source);
			},
			onAfterMove(source, target, move) {
				if (move.id !== 'corrosivegas' || !source.moveThisTurnResult) return;
				for (const side of foeSides(source.side)) for (const foe of side.pokemon) if (foe.hp) detonate.call(this, foe, source);
			},
			onResidualOrder: 11,
			onResidual(pokemon) {
				if (isPoisoned(pokemon) && pokemon.hasAbility(['toxicchain', 'poisontouch', 'flashfire'])) this.heal(pokemon.baseMaxhp / 12, pokemon, pokemon);
			},
		},
		/** Neutralizing Gas works by its own name only: here also by that of the two that stand for it. */
		setup() {
			for (const pokemon of this.getAllPokemon()) {
				const { ignoringAbility } = pokemon;
				pokemon.ignoringAbility = function () {
					if (ignoringAbility.call(this)) return true;
					if (this.getAbility().flags['cantsuppress'] || this.hasItem('Ability Shield') || this.ability === 'neutralizinggas' || isGas(this) || this.volatiles['commanding']) return false;
					return this.battle.getAllActive().some(isGas);
				};
			}
		},
	},

	tempestfield: {
		name: 'Tempest Field', type: ['Flying', 'Electric', 'Ice'], says: "You can feel the full force of the sky's fury.",
		text: {
			seed: 'Electric Terrain, and Wide Guard for the turn.',
			unique: [
				'Flying, Electric and Ice moves that hit all foes: 1.3x power, 25% recoil.',
				'Rain brings Electric Terrain.',
			],
			ability: [
				'Big Pecks and Gulp Missile: +1 Defense on entry.',
				'Static also works as Iron Barbs.',
				"Pressure: the Pokemon's Flying moves ignore abilities.",
			],
			move: [
				'Wild Charge: 1.3x power.',
				'Air Slash and Thunderbolt: 1.5x power in rain.',
				"Whirlwind also takes 1/8 of the target's max HP, by how effective Flying is on it.",
				'Bleakwind Storm, Blizzard, Hurricane, Sandsear Storm, Thunder and Wildbolt Storm: 100% accurate.',
				'Gust and Twister: +1 priority.',
				'Supercell Slam does not hurt the user when it misses.',
				'After Rain Dance, Snowscape or Hail, the user also uses Weather Ball at the end of the next turn, if it is still there.',
			],
		},
		seed(pokemon) {
			this.field.setTerrain('electricterrain', pokemon);
			pokemon.side.addSideCondition('wideguard', pokemon);
		},
		nature: 'hurricane',
		secret: { anim: 'Whirlwind', does: 'confuse the target', volatileStatus: 'confusion' },
		entry: { bigpecks: { def: 1 }, gulpmissile: { def: 1 } },
		power: { wildcharge: 1.3 },
		accuracy: { bleakwindstorm: 100, blizzard: 100, hurricane: 100, sandsearstorm: 100, thunder: 100, wildboltstorm: 100 },
		moves: {
			whirlwind(move) { move.onHit = function (target, source) { chip(this, target, source, 'Flying', 1 / 8); }; },
			supercellslam(move) { delete move.onMoveFail; },
		},
		conditions: {
			fieldforecast: {
				name: 'Field Forecast',
				noCopy: true,
				onStart() { this.effectState.turn = this.turn; },
				onResidualOrder: 28,
				onResidual(pokemon) {
					if (this.turn <= this.effectState.turn) return;
					pokemon.removeVolatile('fieldforecast');
					this.actions.useMove('weatherball', pokemon);
				},
			},
		},
		on: {
			onWeatherChange(target, source) {
				if (this.field.isWeather(['raindance', 'primordialsea'])) this.field.setTerrain('electricterrain', source || target);
			},
			onModifyMove(move, source) {
				if (sweeping(move)) move.recoil = [1, 4];
				if (move.type === 'Flying' && source.hasAbility('pressure')) move.ignoreAbility = true;
			},
			onBasePower(power, source, target, move) {
				if (sweeping(move)) this.chainModify([5325, 4096]);
				if (['airslash', 'thunderbolt'].includes(move.id) && this.field.isWeather(['raindance', 'primordialsea'])) this.chainModify(1.5);
			},
			onModifyPriority(priority, source, target, move) {
				if (['gust', 'twister'].includes(move?.id)) return priority + 1;
			},
			onDamagingHit(damage, target, source, move) {
				if (target.hasAbility('static') && this.checkMoveMakesContact(move, source, target, true)) this.damage(source.baseMaxhp / 8, source, target, this.dex.abilities.get('static'));
			},
			onAfterMove(source, target, move) {
				if (['raindance', 'snowscape', 'hail'].includes(move.id) && source.moveThisTurnResult) source.addVolatile('fieldforecast');
			},
		},
	},

	forgottenbattlefield: {
		name: 'Forgotten Battlefield', type: ['Ghost', 'Steel'], says: 'Vengeful spirits roam the battlefield',
		text: {
			seed: "+1 Attack and Speed, but the Pokemon's ability becomes Mummy.",
			unique: [
				'Fallen Valor: when a Ghost type faints, the rest of its team can use its fourth move too, from one common PP. Not moves that raise stats by 3 or more stages.',
				"Rusted Sword: the holder ignores raised Defense and Sp. Def of its foes. Rusted Shield: raised Attack and Sp. Atk.",
			],
			ability: [
				'Mummy: 0.5x Attack and Speed.',
				'Cursed Body: contact also torments the attacker.',
				"Pressure: taunts the foes on entry, and each of the Pokemon's moves loses 1 PP.",
				'Stalwart: cannot be forced out, and Intimidate raises its Attack by 1 instead.',
			],
			move: [
				"Spite also restores 25% of the user's HP.",
				'Smart Strike and Gigaton Hammer: 2x power against Fighting and Steel types.',
				'Sacred Sword: 120 power for a Steel type.',
				'Ominous Wind: +10 power for each fainted Pokemon of the team.',
				'Hex also doubles on a target that is tormented, taunted, confused, seeded, trapped or the like.',
				'Grudge also puts 3 such conditions on the attacker, at random.',
				"Retaliate has the user's first type. If a team member fainted last turn, the target also hears a Perish Song.",
				'Swords Dance gives the user Supreme Overlord if a foe fainted last turn.',
				"King's Shield turns additional effects back on the attacker.",
			],
		},
		seed(pokemon) {
			this.boost({ atk: 1, spe: 1 }, pokemon, pokemon);
			pokemon.setAbility('mummy', pokemon);
		},
		nature: 'spite',
		secret: { anim: 'Secret Sword', does: 'make the target flinch', volatileStatus: 'flinch' },
		entry: {
			pressure(pokemon) {
				for (const foe of others(pokemon)) foe.addVolatile('taunt', pokemon);
				for (const slot of pokemon.moveSlots) slot.pp = Math.max(0, slot.pp - 1);
			},
		},
		moves: {
			// Even when it fails.
			spite(move) { move.onTryMove = function (source) { this.heal(source.maxhp / 4, source, source); }; },
			sacredsword(move, source) { if (source.hasType('Steel')) move.basePower = 120; },
			ominouswind(move, source) { move.basePower += 10 * source.side.pokemon.filter(ally => ally.fainted).length; },
			hex(move) {
				move.basePowerCallback = (source, target, m) => m.basePower * (target.status || target.hasAbility('comatose') || TROUBLES.some(id => target.volatiles[id]) ? 2 : 1);
			},
			swordsdance(move) {
				move.onHit = function (pokemon) {
					if (!foeSides(pokemon.side).some(side => side.faintedLastTurn) || pokemon.hasAbility('supremeoverlord')) return;
					this.add('-message', `${pokemon.name} dances for the fallen: it has Supreme Overlord now!`);
					gains(pokemon, 'supremeoverlord');
				};
			},
		},
		after: {
			retaliate(target, source) { if (source.side.faintedLastTurn) doom3(this, target); },
		},
		on: {
			onModifyTypePriority: -1,
			onModifyType(move, source) { if (move.id === 'retaliate') move.type = source.getTypes()[0]; },
			onModifyMove(move, source) { if (source.hasItem('rustedsword')) move.ignorePositiveDefensive = true; },
			onModifyBoost(boosts, pokemon) {
				if (pokemon !== this.activePokemon || pokemon === this.activeTarget || !this.activeTarget?.hasItem('rustedshield')) return;
				if (boosts.atk > 0) boosts.atk = 0;
				if (boosts.spa > 0) boosts.spa = 0;
				return boosts;
			},
			onModifyAtkPriority: 5,
			onModifyAtk(atk, source) { if (source.hasAbility('mummy')) this.chainModify(0.5); },
			onModifySpe(spe, pokemon) { if (pokemon.hasAbility('mummy')) this.chainModify(0.5); },
			onBasePower(power, source, target, move) {
				if (['smartstrike', 'gigatonhammer'].includes(move.id) && target.hasType(['Fighting', 'Steel'])) this.chainModify(2);
			},
			onDamagingHit(damage, target, source, move) {
				if (target.hasAbility('cursedbody') && this.checkMoveMakesContact(move, source, target)) source.addVolatile('torment', target);
			},
			onDragOut(pokemon) {
				if (!pokemon.hasAbility('stalwart')) return;
				this.add('-activate', pokemon, 'ability: Stalwart');
				return null;
			},
			onTryBoost(boost, target, source, effect) {
				if (effect?.name !== 'Intimidate' || !boost.atk || !target.hasAbility('stalwart')) return;
				delete boost.atk;
				this.boost({ atk: 1 }, target, target, this.dex.abilities.get('stalwart'), false, true);
			},
			// Before the shield itself.
			onTryHitPriority: 4,
			onTryHit(target, source, move) {
				if (!target.volatiles['kingsshield'] || !move.secondaries || target === source || !move.flags['protect'] || !this.runEvent('HitProtect', source, target, move)) return;
				for (const effect of move.secondaries) {
					const { self, chance, ...rest } = effect;
					if (!Object.keys(rest).length || (chance && this.random(100) >= chance)) continue;
					this.add('-message', `${target.name}'s shield turns it back!`);
					this.actions.moveHit(source, target, move, rest, true);
				}
			},
			onFaint(target, source, effect) {
				if (target.hasType('Ghost')) bequeath(this, target);
				if (!target.volatiles['grudge'] || !source || source.fainted || effect?.effectType !== 'Move' || effect.flags['futuremove']) return;
				let left = 3;
				const ids = [...GRUDGES];
				this.prng.shuffle(ids);
				for (const id of ids) {
					if (left && !source.volatiles[id] && (id === 'perishsong' ? doom3(this, source) : source.addVolatile(id, target))) left--;
				}
			},
		},
	},

	fable: {
		name: 'Fable', type: ['Normal', 'Dragon'], says: 'Let me tell you a story..',
		text: {
			seed: 'Every Pokemon on the field gets Heal Block, and has Stakeout until it leaves.',
			unique: [
				'Unyielding Frenzy: whoever would be confused is tormented instead.',
				'Final Boss: the last Pokemon of a team gets a Healing Wish as it comes in.',
			],
			ability: [
				'Frisk puts Embargo on the foes on entry, but not on one with Klutz.',
				'Anger Point, Berserk, Hustle, Mold Breaker and Reckless: 1.5x Attack and Sp. Atk, but the Pokemon is taunted on entry and tormented for good.',
				'Truant: the Pokemon does not loaf around, and is tormented for good.',
				'Queenly Majesty: 1.5x damage. Rivalry always raises the power.',
				"Gluttony: a contact move may eat the target's item (1/3) and restore 1/4 of the HP.",
				'Healer restores 25% as the Pokemon switches out.',
			],
			move: [
				'Outrage and Thrash make no contact and ignore abilities.',
				'Meloetta with Relic Song changes its form as it comes in.',
				'After Noble Roar, the user switches out.',
				'Dragon Claw: 90 power, more critical hits.',
				'Hyper Beam lowers Sp. Atk by 2 and needs no rest.',
				'Dragon Rage: no damage, but +1 Speed and Focus Energy for the user, which is tormented.',
				'Wish also cures the status condition.',
				'Rage: +20 power for each hit the user has taken, up to 160.',
				'Dragon Tail also torments the Pokemon that comes in.',
			],
		},
		seed(pokemon) {
			for (const each of this.getAllActive()) {
				if (!each.hp) continue;
				each.addVolatile('healblock', pokemon);
				if (!each.hasAbility('stakeout')) gains(each, 'stakeout');
			}
		},
		nature: 'nobleroar',
		secret: {
			anim: 'Draco Meteor', does: "clear the target's stat boosts",
			onHit(target, source, move) {
				if (!target.positiveBoosts()) return;
				this.add('-clearpositiveboost', target, source, `move: ${move.name}`);
				for (const stat in target.boosts) if (target.boosts[stat] > 0) target.boosts[stat] = 0;
			},
		},
		entry: {
			...Object.fromEntries(['angerpoint', 'berserk', 'hustle', 'moldbreaker', 'reckless'].map(id => [id, pokemon => {
				pokemon.addVolatile('taunt', pokemon);
				pokemon.addVolatile('torment', pokemon);
			}])),
			truant(pokemon) { pokemon.addVolatile('torment', pokemon); },
			frisk(pokemon) {
				for (const foe of pokemon.foes()) if (!foe.hasAbility('klutz')) foe.addVolatile('embargo', pokemon);
			},
		},
		moves: {
			outrage: blind, thrash: blind,
			nobleroar(move) { move.selfSwitch = true; },
			dragonclaw(move) {
				move.basePower = 90;
				move.critRatio = 2;
			},
			hyperbeam(move) {
				move.self = { boosts: { spa: -2 } };
				move.flags = { ...move.flags };
				delete move.flags['recharge'];
			},
			dragonrage(move) {
				Object.assign(move, { category: 'Status', damage: null, target: 'self', accuracy: true, flags: { snatch: 1, metronome: 1 }, boosts: { spe: 1 }, volatileStatus: 'focusenergy' });
				move.onHit = pokemon => { pokemon.addVolatile('torment', pokemon); };
			},
			rage(move, source) { move.basePower = Math.min(160, 20 + 20 * source.timesAttacked); },
		},
		on: {
			onSwitchIn(pokemon) {
				if (this.effectState.tale === pokemon.side) {
					this.effectState.tale = null;
					pokemon.addVolatile('torment', pokemon.foes()[0] || pokemon);
				}
				if (pokemon.baseSpecies.baseSpecies === 'Meloetta' && pokemon.hasMove('relicsong') && !pokemon.transformed && pokemon.species.id === 'meloetta') pokemon.formeChange('Meloetta-Pirouette', this.dex.getActiveMove('relicsong'), false, '0', '[msg]');
				if (pokemon.side.pokemon.filter(ally => !ally.fainted).length > 1 || (pokemon.hp === pokemon.maxhp && !pokemon.status)) return;
				pokemon.heal(pokemon.maxhp);
				pokemon.clearStatus();
				this.add('-heal', pokemon, pokemon.getHealth, '[from] move: Healing Wish');
			},
			onSwitchOut(pokemon) { if (pokemon.hasAbility('healer')) pokemon.heal(pokemon.maxhp / 4); },
			// The last to have a say.
			onDragOutPriority: -10,
			onDragOut(pokemon, source, move) { if (move?.id === 'dragontail') this.effectState.tale = pokemon.side; },
			onFieldResidual() { this.effectState.tale = null; },
			onTryAddVolatilePriority: -1,
			onTryAddVolatile(status, target, source) {
				if (status.id === 'truant') return null;
				if (status.id !== 'confusion') return;
				if (!target.volatiles['torment']) target.addVolatile('torment', source);
				return null;
			},
			onTryHeal(damage, target, source, effect) { if (effect?.id === 'wish') target.cureStatus(); },
			onModifyAtkPriority: 5,
			onModifyAtk(atk, source) { if (source.hasAbility(['angerpoint', 'berserk', 'hustle', 'moldbreaker', 'reckless'])) this.chainModify(1.5); },
			onModifySpAPriority: 5,
			onModifySpA(spa, source) { if (source.hasAbility(['angerpoint', 'berserk', 'hustle', 'moldbreaker', 'reckless'])) this.chainModify(1.5); },
			onModifyDamage(damage, source) { if (source.hasAbility('queenlymajesty')) this.chainModify(1.5); },
			onBasePower(power, source, target) {
				if (!source.hasAbility('rivalry')) return;
				// Together with what the ability does itself: 1.25x.
				if (!source.gender || !target.gender) this.chainModify(1.25);
				else if (source.gender !== target.gender) this.chainModify([6827, 4096]);
			},
			onDamagingHit(damage, target, source, move) {
				if (!target.item || !source.hasAbility('gluttony') || !this.checkMoveMakesContact(move, source, target) || !this.randomChance(1, 3)) return;
				const item = target.takeItem(source);
				if (!item) return;
				this.add('-enditem', target, item.name, '[silent]');
				this.add('-message', `${source.name} devoured ${target.name}'s ${item.name}!`);
				this.heal(source.maxhp / 4, source, source);
			},
		},
	},

	glitchfield: {
		name: 'Glitch Field', type: '???', says: '1n!taliz3 .b//////attl3',
		text: {
			seed: 'The Pokemon becomes typeless.',
			unique: [
				'Whether an attack is physical or special goes by its type, as it once did: Fire, Water, Grass, Electric, Psychic, Ice, Dragon and Dark are special.',
				'Special attacks use the higher one of Sp. Atk and Sp. Def, of the attacker and of the target.',
				'What raises Sp. Atk or Sp. Def raises the other too.',
				'Fairy attacks become Normal. Dragon is neutral on every type.',
				'Bug is super effective on Poison, and Poison on Bug. Ice is neutral on Fire. Steel resists Ghost and Dark. Ghost attacks do not hit Psychic types.',
				'More critical hits (+1) for an attacker faster than its target.',
				'Assault Vest: status moves can be used, but the holder is locked into the move it chose.',
			],
			move: [
				'No recharge turn after a knock out.',
				'Roar and Whirlwind fail.',
				'Rest works when called by Sleep Talk, and sleep starts again at 2 turns.',
				'Rage: the user can use nothing else from then on, and cannot switch.',
				'Blizzard: 90% accurate.',
				"Explosion and Self-Destruct halve the target's Defense.",
				'Metronome only becomes moves of 70 power or more.',
			],
		},
		seed(pokemon) { if (pokemon.setType('???')) this.add('-start', pokemon, 'typechange', '???'); },
		nature: 'metronome',
		secret: { anim: 'Metronome', does: "lower the target's Speed", boosts: { spe: -1 } },
		accuracy: { blizzard: 90 },
		moves: {
			roar: fails, whirlwind: fails,
			rest(move, source) {
				if (source.status !== 'slp' || move.sourceEffect !== 'sleeptalk') return;
				delete move.onTry;
				move.onHit = function (pokemon) {
					pokemon.statusState.time = pokemon.statusState.startTime = 3; // as Rest: two turns more
					this.heal(pokemon.maxhp);
				};
			},
			rage(move) { move.self = { volatileStatus: 'rage', onHit(pokemon) { pokemon.addVolatile('glitchrage'); } }; },
			metronome(move) {
				move.onHit = function (pokemon) {
					const strong = this.dex.moves.all().filter(m => (!m.isNonstandard || m.isNonstandard === 'Unobtainable') && m.flags['metronome'] && m.basePower >= 70);
					this.actions.useMove(this.sample(strong.sort((a, b) => a.num - b.num)).id, pokemon);
				};
			},
		},
		conditions: {
			glitchrage: {
				name: 'Glitch Rage',
				noCopy: true,
				onStart(pokemon) { this.add('-message', `${pokemon.name} can do nothing but rage now!`); },
				onLockMove: 'rage',
			},
			glitchlock: {
				name: 'Glitch Lock',
				noCopy: true,
				onStart() { this.effectState.move = this.activeMove.id; },
				onDisableMove(pokemon) {
					if (!pokemon.hasItem('assaultvest') || !pokemon.hasMove(this.effectState.move)) {
						pokemon.removeVolatile('glitchlock');
						return;
					}
					for (const { id } of pokemon.moveSlots) if (id !== this.effectState.move) pokemon.disableMove(id);
				},
			},
		},
		on: {
			onModifyTypePriority: -99,
			onModifyType(move) { if (move.type === 'Fairy') move.type = 'Normal'; },
			onModifyMove(move, source) {
				if (source.hasItem('assaultvest') && !source.volatiles['glitchlock'] && !move.sourceEffect && source.hasMove(move.id)) source.addVolatile('glitchlock');
				if (move.category === 'Status') return;
				if (OFFICIAL.includes(move.type)) move.category = SPECIAL.includes(move.type) ? 'Special' : 'Physical';
				if (move.type === 'Dragon') move.ignoreImmunity = { Dragon: true };
			},
			onEffectiveness(typeMod, target, type, move) {
				if (move.type === 'Dragon') return 0;
				const mod = GLITCHES[`${move.type} ${type}`];
				if (mod !== undefined) return mod;
			},
			onTryHit(target, source, move) {
				if (move.type !== 'Ghost' || move.category === 'Status' || !target.hasType('Psychic')) return;
				this.add('-immune', target);
				return null;
			},
			onModifySpAPriority: 5,
			onModifySpA(spa, source, target, move) {
				const stats = source.storedStats;
				if (move && !move.overrideOffensiveStat && stats.spd > stats.spa) this.chainModify(stats.spd / stats.spa);
			},
			onModifySpDPriority: 5,
			onModifySpD(spd, pokemon) {
				const stats = pokemon.storedStats;
				if (stats.spa > stats.spd) this.chainModify(stats.spa / stats.spd);
			},
			onModifyDef(def, target, source, move) { if (['explosion', 'selfdestruct'].includes(move?.id)) this.chainModify(0.5); },
			onChangeBoostPriority: -10,
			onChangeBoost(boost) {
				const up = Math.max(boost.spa || 0, boost.spd || 0);
				if (up > 0) boost.spa = boost.spd = up;
			},
			onModifyCritRatio(ratio, source, target) { if (target && source.getStat('spe') > target.getStat('spe')) return ratio + 1; },
			// After what may still save the target (Sturdy, a Focus Sash).
			onDamagePriority: -50,
			onDamage(damage, target, source, effect) { if (effect?.effectType === 'Move' && source !== target) this.effectState.downed = damage >= target.hp; },
			onTryAddVolatile(status) { if (status.id === 'mustrecharge' && this.effectState.downed) return null; },
		},
		setup() {
			for (const pokemon of this.getAllPokemon()) {
				const { disableMove } = pokemon;
				pokemon.disableMove = function (...args) { if (this.battle.effect?.id !== 'assaultvest') disableMove.apply(this, args); };
			}
		},
	},
};

/** Ring Arena: more Grit. False when it is at its highest. */
const GRITTY = new Set(['aerialace', 'bellydrum', 'brickbreak', 'bulldoze', 'darkestlariat', 'doubleedge', 'flyingpress', 'gigaimpact', 'hammerarm', 'heatcrash',
	'heavyslam', 'poweruppunch', 'revenge', 'slam', 'skyuppercut', 'strength', 'submission', 'superpower', 'takedown', 'workup']);
function grit(battle, pokemon, by) {
	if (!pokemon.volatiles['grit']) pokemon.addVolatile('grit');
	const state = pokemon.volatiles['grit'];
	if (!state || state.stage >= 5) return false;
	state.stage = Math.min(5, state.stage + by);
	battle.add('-message', `${pokemon.name}'s Grit rose to ${state.stage}!`);
	return true;
}

/** Haunted Graveyard: the Doom of a side, and what it brings on `target` when `pokemon` calls it down. */
const haunted = battle => battle.field.pseudoWeather['hauntedgraveyard'];
function doomRises(battle, side) {
	const doom = haunted(battle).doom ||= {};
	doom[side.id] = Math.min(5, (doom[side.id] || 0) + 1);
	battle.add('-message', `Doom rises for ${side.name}'s foes: ${doom[side.id]}!`);
}
function doomFalls(battle, pokemon, targets) {
	const level = haunted(battle).doom[pokemon.side.id];
	for (const target of targets) {
		battle.add('-message', `Doom comes down on ${target.name}!`);
		if (!target.getAbility().flags['cantsuppress']) target.addVolatile('gastroacid', pokemon);
		if (level >= 2) battle.boost({ [target.getBestStat(true, true)]: -1 }, target, pokemon);
		if (level >= 3) target.addVolatile('doomweight', pokemon);
		if (level >= 4) {
			target.addVolatile('curse', pokemon);
			target.addVolatile('healblock', pokemon);
		}
	}
	if (level >= 5 && targets.length) battle.boost({ atk: 1, spa: 1, spe: 1, accuracy: 1 }, pokemon, pokemon);
}
function dooming(move) {
	const { onHit } = move;
	move.onHit = function (target, source, ...rest) {
		onHit.call(this, target, source, ...rest);
		doomRises(this, source.side);
		doomFalls(this, source, [target]);
	};
}

/** Flower Garden: Cherrim is in bloom whatever the weather. */
// (Its Crest does the same by itself.)
const gifted = pokemon => pokemon.hasAbility('flowergift') && pokemon.baseSpecies.baseSpecies === 'Cherrim' && !pokemon.volatiles['cherrimcrest'];
function bloom(pokemon) {
	if (gifted(pokemon) && !pokemon.transformed && pokemon.species.id === 'cherrim') pokemon.formeChange('Cherrim-Sunshine', this.dex.abilities.get('flowergift'), false, '0', '[msg]');
}

/** Jungle Field: is `stat` the one this Bug type has raised by the sun? */
function synapomorphy(pokemon, stat) {
	return pokemon.hasType('Bug') && harshSun(pokemon) && pokemon.getBestStat(true, true) === stat;
}

/** What is the same in every field. `field`'s own handler for an event runs after the one here. */
const common = field => ({
	// After every ability's own (Mimicry and Flower Gift look at the terrain and the weather).
	onSwitchInPriority: -3,
	onSwitchIn(pokemon) {
		pokemon.m.mayStay = false;
		enters(this, field, pokemon);
		if (pokemon.hasAbility('mimicry')) mimic.call(this, field, pokemon);
		if (!pokemon.hasItem(SEED) || (field.leads === false && !this.turn)) return;
		if (pokemon.useItem()) field.seed.call(this, pokemon);
	},
	onAfterMega(pokemon) { enters(this, field, pokemon); },
	// Before the abilities that look at additional effects (Sheer Force, Serene Grace).
	onModifyMovePriority: 10,
	onModifyMove(move, source, target) {
		if (move.id === 'naturepower') {
			move.onTryHit = function (to, pokemon) {
				this.actions.useMove(field.nature, pokemon, { target: to });
				return null;
			};
		}
		if (move.id === 'secretpower') {
			const { anim, does, uses, ...effect } = field.secret;
			move.secondaries = [{ chance: 30, ...(uses ? { onHit() { move.usesNext = uses; } } : effect) }];
			move.onPrepareHit = function (to, pokemon) {
				this.attrLastMove('[still]');
				this.add('-anim', pokemon, anim, to);
			};
		}
		if (move.id === 'camouflage') {
			move.onHit = function (pokemon) {
				const type = typeOf(this, field, pokemon);
				if (!type || pokemon.getTypes().join() === type || !pokemon.setType(type)) return false;
				this.add('-start', pokemon, 'typechange', type);
			};
		}
		if (field.accuracy?.[move.id] && move.accuracy !== true) move.accuracy = field.accuracy[move.id];
		const own = field.moves?.[move.id];
		if (own) own.call(this, move, source, target);
	},
	onBasePower(power, source, target, move) {
		if (field.power?.[move.id]) this.chainModify(field.power[move.id]);
	},
	onAfterMoveSecondary(target, source, move) {
		const own = field.after?.[move.id];
		if (own && target.hp) own.call(this, target, source, move);
	},
	onAfterMoveSecondarySelf(source, target, move) {
		// Secret Power that calls another move does it after its own hit.
		if (move.usesNext && source.hp) this.actions.useMove(move.usesNext, source, { target });
	},
	onWeatherChange() { lasts(field, this.field.weatherState); },
	onSideConditionStart(side, source, condition) { lasts(field, side.sideConditions[condition.id]); },
	onPseudoWeatherChange(target, source, condition) { lasts(field, this.field.pseudoWeather[condition.id]); },
	onModifyAtkPriority: 5,
	onModifyAtk(atk, source, target, move) { if (awake(field, source, move)) this.chainModify(1.5); },
	onModifySpAPriority: 5,
	onModifySpA(spa, source, target, move) { if (awake(field, source, move)) this.chainModify(1.5); },
});
/** The abilities that do something as their Pokemon comes in. */
function enters(battle, field, pokemon) {
	for (const [ability, does] of Object.entries(field.entry || {})) {
		if (!pokemon.hasAbility(ability)) continue;
		if (typeof does === 'function') does.call(battle, pokemon); else battle.boost(does, pokemon, pokemon);
	}
}
/** The turns a weather or the like has here: more if it was to last longer than it does by itself. */
function lasts(field, state) {
	const turns = state && field.lasts?.[state.id];
	if (!turns || !state.duration || state.lastsHere) return;
	state.lastsHere = true;
	state.duration = turns[state.duration > (state.id === 'tailwind' ? 4 : 5) ? 1 : 0];
}
/** Swarm and its like above a third of the HP, where the ability itself does nothing. */
const awake = (field, source, move) => Object.entries(field.active || {}).some(([ability, type]) =>
	move?.type === type && source.hp > source.maxhp / 3 && source.hasAbility(ability));
const typeOf = (battle, field, pokemon) => (typeof field.type === 'function' ? field.type(battle, pokemon) : battle.sample([field.type].flat()));
function mimic(field, pokemon) {
	const type = typeOf(this, field, pokemon);
	if (type && pokemon.getTypes().join() !== type && pokemon.setType(type)) this.add('-start', pokemon, 'typechange', type, '[from] ability: Mimicry');
}

/** A field as the condition the engine knows. */
function condition(id) {
	const field = FIELDS[id];
	const handlers = common(field);
	for (const [key, own] of Object.entries(field.on || {})) {
		const first = handlers[key];
		// (Not a relay of one's answer to the other: the common ones answer nothing.)
		handlers[key] = typeof own !== 'function' || !first ? own : function (...args) {
			first.apply(this, args);
			return own.apply(this, args);
		};
	}
	return { name: field.name, effectType: 'Condition', ...handlers };
}

/** What players read, as HTML: the same in the battle's chat and in the /field command (config/showdown-config.js). */
exports.describe = id => {
	const field = FIELDS[id];
	const types = [field.type].flat().map(type => (type === '???' ? 'typeless' : type));
	const part = (title, lines) => (lines && lines.length ? `<p style="margin:6px 0 0"><strong>${title}</strong></p><ul style="margin:0;padding-left:18px">${lines.map(line => `<li>${line}</li>`).join('')}</ul>` : '');
	const { dex } = exports;
	return (`<p style="margin:0"><strong>Prism Scale</strong> (used up on switching in): ${field.text.seed}</p>` +
		part('Here', field.text.unique) + part('Abilities', field.text.ability) + part('Moves', field.text.move) +
		part('Also', [
			`Nature Power becomes ${dex().moves.get(field.nature).name}.`,
			`Secret Power may ${field.secret.does} (30%).`,
			`Camouflage and Mimicry make the Pokemon ${field.text.type || types.join(' or ')}${types.length > 1 ? ', at random' : ''}.`,
		])).replace(/Pokemon/g, 'Pok&eacute;mon');
};
exports.dex = () => require('../../sim/dex').Dex;

/** The id for what somebody typed: a whole name, or the start of one. */
exports.find = text => {
	const id = toID(text);
	const ids = Object.keys(FIELDS);
	return ids.find(field => field === id || toID(FIELDS[field].name) === id) || (id && ids.find(field => field.startsWith(id))) || '';
};
exports.FIELDS = FIELDS;

/** The battle begins (the format's onBegin): the fields go into its dex, and the players are asked. */
exports.begin = (battle, { pick = true } = {}) => {
	const { Conditions } = battle.dex.data;
	for (const [id, field] of Object.entries(FIELDS)) {
		for (const [own, make] of [[id, () => condition(id)], ...Object.entries(field.conditions || {}).map(([key, c]) => [key, () => c])]) {
			if (Conditions[own]) continue;
			Conditions[own] = make();
			battle.dex.conditions.conditionCache.delete(own); // asked for too early, it "does not exist"
		}
	}
	if (!pick) return;
	const { choose } = battle;
	battle.choose = function (sideid, input) {
		if (!input.startsWith('field ')) return choose.call(this, sideid, input);
		return exports.pick(this, this.getSide(sideid), input.slice(6));
	};
	const button = (id, name) => `<button class="button" style="margin:1px;padding:2px 5px;font-size:11px" name="send" value="/setfield ${id}">${name}</button>`;
	battle.add('raw', `<div class="infobox"><details class="readmore" open><summary><strong>Pick a field</strong></summary>` +
		`<p style="margin:3px 0">Until the battle starts, every player may pick one. Different picks: one of them is drawn. No pick: any field. Type <code>/field</code> and a name for what it does.</p>` +
		Object.entries(FIELDS).map(([id, { name }]) => button(id, name.replace(/ Field$/, ''))).join('') + `</details></div>`);
};

/** A player's pick, while the teams are shown ("none" takes it back). It is not a choice the battle waits for. */
exports.pick = (battle, side, text) => {
	const id = exports.find(text);
	if (battle.requestState !== 'teampreview' || (!id && toID(text) !== 'none')) return false;
	side.pickedField = id;
	battle.inputLog.push(`>${side.id} field ${id || 'none'}`);
	return true;
};

/** Both teams are ready (the format's onBattleStart, before the first Pokemon come out). */
exports.start = battle => {
	const picks = battle.sides.filter(side => side.pickedField);
	for (const side of picks) battle.add('-message', `${side.name} picked ${FIELDS[side.pickedField].name}.`);
	const choices = [...new Set(picks.map(side => side.pickedField))];
	const id = battle.sample(choices.length ? choices : Object.keys(FIELDS));
	const field = FIELDS[id];
	if (choices.length !== 1) battle.add('-message', choices.length ? `Drawn between them: ${field.name}.` : `${battle.format.team ? '' : 'Nobody picked a field. '}Drawn at random: ${field.name}.`);
	battle.field.addPseudoWeather(id);
	battle.add('-fieldstart', `move: ${field.name}`);
	battle.add('-message', field.says);
	battle.add('raw', `<div class="infobox"><details class="readmore"><summary><strong>${field.name}</strong>: what it does (<code>/field</code> shows it again)</summary>${exports.describe(id)}</details></div>`);
	if (field.setup) field.setup.call(battle);
};
