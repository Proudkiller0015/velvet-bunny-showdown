'use strict';
/**
 * Partner: Fields. The place a battle is fought in changes what is done there.
 *
 * Credit: the Fields are those of the Chromatic League on the Dawn server, from its public Field Manual,
 * and they come from Pokemon Reborn and Pokemon Rejuvenation. The code here is our own.
 *
 * Only [Gen 9] Partner: Fields uses this file, and it is read when the first such battle begins: `begin`
 * then puts the fields among that dex's conditions. No other format can start one.
 *
 * Choosing: on Dawn a player presses a button before the first turn, no move changes the field, and it
 * lasts the whole battle. Their texts do not say what happens when both players press, so that part is
 * our own decision: both may pick during team preview, one of two different picks is drawn, and with no
 * pick at all any field may come up. Nobody is waited for.
 *
 * A field (FIELDS):
 *   name, type    what Camouflage and Mimicry make of a Pokemon
 *   says          the line at the start
 *   text          what the players read: seed, unique, ability, move
 *   seed          what a Prism Scale does for the Pokemon that switches in holding it (it is used up)
 *   leads         false: the seed does nothing for the Pokemon sent out first, which keep it
 *   nature        the move Nature Power becomes
 *   secret        Secret Power: the move it looks like, and its additional effect (30%)
 *   active        abilities that work without their condition: { swarm: 'Bug' }
 *   entry         what an ability does when its Pokemon comes in
 *   moves         changes to a move as it is used: (move, source, target)
 *   on            event handlers, as in any condition
 *   setup         changes to this one battle, when the field starts
 *   conditions    conditions of its own
 * All functions are called with the battle as `this`.
 */

const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const SEED = 'prismscale';

const others = pokemon => pokemon.adjacentFoes().filter(foe => foe.hp);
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
/** Damage that is not a move's, a part of the target's HP that its types raise or lower. */
function chip(battle, target, source, type, part) {
	if (!target.hp || !battle.dex.getImmunity(type, target)) return;
	const typeMod = battle.clampIntRange(target.getTypes().reduce((sum, t) => sum + battle.dex.getEffectiveness(type, t), 0), -6, 6);
	battle.damage(target.maxhp * part * 2 ** typeMod, target, source);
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
		secret: {
			anim: 'Skitter Smack', does: 'trap the target as Infestation does',
			onHit(target, source) { target.addVolatile('partiallytrapped', source, this.dex.getActiveMove('infestation')); },
		},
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
				'Beat Up puts Embargo on the target.',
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
		secret: { anim: 'Night Daze', does: 'taunt the target', volatileStatus: 'taunt' },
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
				if (move.id !== 'thief' || !target || target.item) return;
				// All of it on the first type, and nothing less than what Dark does by itself.
				const natural = target.getTypes().reduce((sum, t) => sum + this.dex.getEffectiveness('Dark', t), 0);
				return type === target.getTypes()[0] ? Math.max(natural, 1) : 0;
			},
			onAfterMoveSecondary(target, source, move) {
				if (move.id === 'beatup' && target.hp) target.addVolatile('embargo', source, move);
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
		secret: {
			anim: 'Dragon Breath', does: "restore half of the user's HP",
			onHit(target, source) { this.heal(source.maxhp / 2, source, source); },
		},
		moves: {
			coil(move) { move.boosts = { atk: 1, def: 2, accuracy: 1 }; },
			dracometeor(move) { move.self = { boosts: { spa: -1 } }; },
			dragonrush(move) { move.accuracy = 85; },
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
};

/** Jungle Field: is `stat` the one this Bug type has raised by the sun? */
function synapomorphy(pokemon, stat) {
	return pokemon.hasType('Bug') && harshSun(pokemon) && pokemon.getBestStat(true, true) === stat;
}

/** What is the same in every field. `field`'s own handler for an event runs after the one here. */
const common = field => ({
	onSwitchInPriority: -2,
	onSwitchIn(pokemon) {
		pokemon.m.mayStay = false;
		for (const [ability, act] of Object.entries(field.entry || {})) if (pokemon.hasAbility(ability)) act.call(this, pokemon);
		if (pokemon.hasAbility('mimicry')) mimic.call(this, field, pokemon);
		if (!pokemon.hasItem(SEED) || (field.leads === false && !this.turn)) return;
		if (pokemon.useItem()) field.seed.call(this, pokemon);
	},
	onAfterMega(pokemon) {
		for (const [ability, act] of Object.entries(field.entry || {})) if (pokemon.hasAbility(ability)) act.call(this, pokemon);
	},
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
			const { anim, does, ...effect } = field.secret;
			move.secondaries = [{ chance: 30, ...effect }];
			move.onPrepareHit = function (to, pokemon) {
				this.attrLastMove('[still]');
				this.add('-anim', pokemon, anim, to);
			};
		}
		if (move.id === 'camouflage') {
			move.onHit = function (pokemon) {
				const type = typeOf(this, field);
				if (pokemon.getTypes().join() === type || !pokemon.setType(type)) return false;
				this.add('-start', pokemon, 'typechange', type);
			};
		}
		const own = field.moves?.[move.id];
		if (own) own.call(this, move, source, target);
	},
	onModifyAtkPriority: 5,
	onModifyAtk(atk, source, target, move) { if (awake(field, source, move)) this.chainModify(1.5); },
	onModifySpAPriority: 5,
	onModifySpA(spa, source, target, move) { if (awake(field, source, move)) this.chainModify(1.5); },
});
/** Swarm and its like above a third of the HP, where the ability itself does nothing. */
const awake = (field, source, move) => Object.entries(field.active || {}).some(([ability, type]) =>
	move?.type === type && source.hp > source.maxhp / 3 && source.hasAbility(ability));
const typeOf = (battle, field) => (Array.isArray(field.type) ? battle.sample(field.type) : field.type);
function mimic(field, pokemon) {
	const type = typeOf(this, field);
	if (pokemon.getTypes().join() !== type && pokemon.setType(type)) this.add('-start', pokemon, 'typechange', type, '[from] ability: Mimicry');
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
	const types = [field.type].flat();
	const part = (title, lines) => (lines && lines.length ? `<p style="margin:6px 0 0"><strong>${title}</strong></p><ul style="margin:0;padding-left:18px">${lines.map(line => `<li>${line}</li>`).join('')}</ul>` : '');
	const { dex } = exports;
	return (`<p style="margin:0"><strong>Prism Scale</strong> (used up on switching in): ${field.text.seed}</p>` +
		part('Here', field.text.unique) + part('Abilities', field.text.ability) + part('Moves', field.text.move) +
		part('Also', [
			`Nature Power becomes ${dex().moves.get(field.nature).name}.`,
			`Secret Power may ${field.secret.does} (30%).`,
			`Camouflage and Mimicry make the Pokemon ${types.join(' or ')}${types.length > 1 ? ', at random' : ''}.`,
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
exports.begin = battle => {
	const { Conditions } = battle.dex.data;
	for (const [id, field] of Object.entries(FIELDS)) {
		for (const [own, make] of [[id, () => condition(id)], ...Object.entries(field.conditions || {}).map(([key, c]) => [key, () => c])]) {
			if (Conditions[own]) continue;
			Conditions[own] = make();
			battle.dex.conditions.conditionCache.delete(own); // asked for too early, it "does not exist"
		}
	}
	const { choose } = battle;
	battle.choose = function (sideid, input) {
		if (!input.startsWith('field ')) return choose.call(this, sideid, input);
		return exports.pick(this, this.getSide(sideid), input.slice(6));
	};
	const button = (id, name) => `<button class="button" style="margin:1px" name="send" value="/setfield ${id}">${name}</button>`;
	battle.add('raw', `<div class="infobox"><details class="readmore" open><summary><strong>Pick a field</strong></summary>` +
		`<p style="margin:3px 0">Until the battle starts, both players may pick one. Two different picks: one of them is drawn. No pick: any field. Type <code>/field</code> and a name for what it does.</p>` +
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
	if (choices.length !== 1) battle.add('-message', choices.length ? `Drawn between them: ${field.name}.` : `Nobody picked a field. Drawn at random: ${field.name}.`);
	battle.field.addPseudoWeather(id);
	battle.add('-fieldstart', `move: ${field.name}`);
	battle.add('-message', field.says);
	battle.add('raw', `<div class="infobox"><details class="readmore"><summary><strong>${field.name}</strong>: what it does (<code>/field</code> shows it again)</summary>${exports.describe(id)}</details></div>`);
	if (field.setup) field.setup.call(battle);
};
