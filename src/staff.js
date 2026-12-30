'use strict';
/**
 * What the bot knows of the Super Staff Bros (Partner section, data/velvet/ruleset-mtdl.js): their sets, which are
 * public, and what their abilities and moves do that the calculator can't know. Put over one bot (`know`) when it
 * is given such a battle, and taken off again with the next format; ai.js itself is as it is for every other one.
 *
 * It goes by what it sees: a disguised Zoroark is whom it looks like.
 */
const cast = () => require('pokemon-showdown/dist/data/velvet/ruleset-mtdl.js');

const FORMAT = 'gen9mtdlsuperstaffbros';
const toID = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const HAZARDS = ['Stealth Rock', 'Sticky Web', 'Toxic Spikes', 'Spikes'];
/** Their abilities, as ones the calculator has. */
const LIKE = { 'Embody Aspect': 'Water Bubble', 'Queen Wrath at Home': 'Mold Breaker', 'Every Ability': 'Mold Breaker', 'Eternal Aura': 'Fairy Aura', 'Bubble Bath': 'Water Absorb', 'Merchant Deal': 'Mold Breaker', 'Merchantsynthesis': 'Mold Breaker', 'Golden Web': 'Good as Gold' };
/** What W Seed's Every Ability stops of an attack that doesn't ignore abilities: Wonder Guard, and who is immune to a type, sound, bullets, priority and one-hit KOs. */
const ABSORBED = ['Fire', 'Water', 'Electric', 'Grass', 'Ground'];
const stops = (move, effect) => effect <= 1 || ABSORBED.includes(move.type) || move.priority > 0 || !!move.ohko || !!move.flags.sound || !!move.flags.bullet;
const stage = (mon, stat) => {
	const n = (mon.boosts && mon.boosts[stat]) || 0;
	return mon.rawStats[stat] * (n >= 0 ? (2 + n) / 2 : 2 / (2 - n));
};

/** The sets somebody may have, in the shape of ai.js's foeProfile. */
function profile(dex, species) {
	const { CAST, MERCHANT } = cast();
	const id = toID(species);
	const [person] = Object.values(CAST).filter(one => [toID(one.as || one.species), toID(one.mega), toID(one.sold), one === CAST.epic && toID(MERCHANT.name)].includes(id));
	if (!person) return [];
	const choices = person.moves.map(slot => slot.split(' / '));
	const evs = Object.fromEntries(['hp', 'atk', 'def', 'spa', 'spd', 'spe'].map((stat, i) => [stat, person.evs[i]]));
	return Array.from({ length: Math.max(1, ...choices.map(slot => slot.length)) }, (_, i) => {
		const known = name => (person.megaMove && person.megaMove[0] === name ? person.megaMove[1] : name);
		const moves = [...person.signature || [], ...choices.map(slot => slot[i % slot.length])].map(name => dex.moves.get(known(name)));
		const attacks = moves.filter(move => move.category !== 'Status');
		const physical = attacks.filter(move => move.category === 'Physical').length;
		return {
			ids: moves.map(move => move.id), attacks: attacks.map(move => move.name), item: toID(person.item.split(' / ')[0]), evs,
			side: physical * 2 === attacks.length ? null : physical * 2 > attacks.length ? 'Physical' : 'Special',
		};
	});
}

const METHODS = proto => {
	const effect = (dex, type, types) => types.reduce((n, t) => n * [1, 2, 0.5, 0][((dex.types.get(t) || {}).damageTaken || {})[type] || 0], 1);
	return {
		foeProfile(species) {
			return profile(this.staffDex(), species);
		},

		/** Each has one ability, which everybody knows: not one of the official Pokemon's. */
		foeVariants(gen, foe) {
			const species = this.staffDex().species.get(foe.transformed || foe.species);
			const ability = foe.ability || (profile(this.staffDex(), species.name).length && species.abilities[0]);
			return proto.foeVariants.call(this, gen, ability ? { ...foe, ability } : foe);
		},

		/**
		 * What somebody Mega Evolves into before their next move, or null. There is no limit to a side's Mega Evolutions, but
		 * who has a stone needs it. The bot takes it at once, so whoever can is reckoned with as the Mega they are about to be.
		 */
		evolved(species, item) {
			const { CAST, MERCHANT, BIG_CHEESE } = cast();
			const into = species === CAST.epic.species ? MERCHANT.name : (Object.values(CAST).find(one => one.mega && one.species === species) || {}).mega;
			if (!into) return null;
			if (into !== BIG_CHEESE.name && !this.staffDex().items.get(item).megaStone) return null;
			return this.staffDex().species.get(into);
		},

		myPokemon(gen, entry, state) {
			const species = String(entry.details || '').split(',')[0];
			const mega = this.evolved(species, entry.item);
			if (!mega) return proto.myPokemon.call(this, gen, entry, state);
			const was = this.staffDex().species.get(species).baseStats;
			const { evs } = Object.values(cast().CAST).find(one => one.species === species);
			const nature = (stat, n) => Math.round(10 * n / (2 * was[stat] + 36 + Math.floor(evs[['hp', 'atk', 'def', 'spa', 'spd', 'spe'].indexOf(stat)] / 4))) / 10;
			const stats = entry.stats && Object.fromEntries(Object.entries(entry.stats).map(([stat, n]) => {
				const more = 2 * (mega.baseStats[stat] - was[stat]); // (at level 100)
				return [stat, n + Math.floor(more * nature(stat, n))];
			}));
			const mine = Object.fromEntries(Object.entries((state && state.mine) || {}).map(([slot, mon]) => [slot, mon && mon.species === species ? { ...mon, species: mega.name } : mon]));
			return proto.myPokemon.call(this, gen, { ...entry, details: entry.details.replace(species, mega.name), ability: toID(mega.abilities[0]), baseAbility: toID(mega.abilities[0]), stats },
				state && Object.create(state, { mine: { value: mine } }));
		},

		foePokemon(gen, foe, ...rest) {
			const person = Object.values(cast().CAST).find(one => one.species === foe.species);
			const mega = !foe.transformed && this.evolved(foe.species, foe.item || (person && !foe.itemGone ? person.item : ''));
			return proto.foePokemon.call(this, gen, mega ? { ...foe, species: mega.name, ability: mega.abilities[0] } : foe, ...rest);
		},

		decide(request, state) {
			this.staffState = state;
			// The log names each of W Seed's abilities as it does something; none of them is the one it has.
			for (const mon of [state.mine, state.opponent].flatMap(side => Object.values(side || {}))) if (mon && mon.species === 'Ferroseed') mon.ability = 'Every Ability';
			// How often Prog? has been used since it came in. (Whoever comes in is a new one to the state.)
			for (const mon of [state.mine, state.opponent].flatMap(side => Object.values(side || {}))) {
				if (!mon || mon.lastMove !== 'Prog?' || mon.progTurn === mon.lastMoveTurn) continue;
				mon.progs = (mon.progs || 0) + 1;
				mon.progTurn = mon.lastMoveTurn;
			}
			return proto.decide.call(this, request, state);
		},

		/** How often Prog? has been used up to now, by whoever is there. */
		progs(theirs) {
			const state = this.staffState;
			const [kora] = Object.values((state && (theirs ? state.opponent : state.mine)) || {}).filter(mon => mon && mon.progs);
			return kora ? kora.progs : 0;
		},

		/** What type W Seed is by now: terrain, its own moves and hits change it, which everybody sees. */
		seedTypes(theirs) {
			const state = this.staffState;
			const [seed] = Object.values((state && (theirs ? state.opponent : state.mine)) || {}).filter(mon => mon && mon.species === 'Ferroseed');
			return seed && seed.typesNow;
		},

		damagePct(gen, attacker, defender, moveName, field) {
			const dex = this.staffDex();
			const move = dex.moves.get(moveName);
			// (`evolved`.) It Mega Evolves before it attacks, and the move is another one by then.
			const [now] = Object.values(cast().CAST).filter(one => one.megaMove && one.megaMove[0] === move.name && one.mega === attacker.name);
			if (now) return this.damagePct(gen, attacker, defender, now.megaMove[1], field);
			const plain = (name = moveName) => proto.damagePct.call(this, gen, attacker, defender, name, field);
			const full = !defender.originalCurHP || defender.originalCurHP >= defender.maxHP();
			const queen = defender.ability === 'Queen Wrath at Home';
			const seed = defender.ability === 'Every Ability';
			if (move.category === 'Status') return 0;
			if (queen && move.priority > 0 && attacker.ability !== 'Queen Wrath at Home') return 0;
			if (move.id === 'head' && !seed) return queen || defender.level > attacker.level ? 0 : 100;
			const types = defender.teraType ? [defender.teraType] : (seed && this.seedTypes(!!defender.velvetFoe)) || defender.types;
			if (seed && !LIKE[attacker.ability] && !move.ignoreAbility) {
				if (stops(move, effect(dex, move.type, types))) return 0;
				return 0.15 * proto.damagePct.call(this, gen, attacker, defender, moveName, field); // Fur Coat, Filter, Multiscale and the others
			}
			if (move.id === 'merchantscall') return 100 * (attacker.originalCurHP || attacker.maxHP()) / defender.maxHP();
			if (move.id === 'foxmonkey' && cast().isEpic({ name: defender.name })) return 100;

			let scale = 1;
			// (Its own Fairy moves the calculator does; everybody else's are stronger too.)
			if (defender.ability === 'Eternal Aura' && move.type === 'Fairy' && !['Eternal Aura', 'Every Ability'].includes(attacker.ability)) scale = 5448 / 4096;
			if (move.id === 'prog') scale = Math.min(240, 80 + 40 * this.progs(!!attacker.velvetFoe)) / 80;
			if (move.id === 'weightedswing' && field.isGravity) scale = 1.5;
			// (What the type chart does to these two, the calculator takes from the move's one type.)
			if (move.id === 'queenbeamathome') scale = effect(dex, 'Dark', types);
			if (move.id === 'queensblitzathome') scale = 1 / effect(dex, 'Dark', types) * (defender.teraType || defender.name === cast().MERCHANT.name ? 2 : 1);
			// Always on: the highest stat, of whoever has it.
			const best = mon => mon.ability === 'Merchantsynthesis' && ['atk', 'def', 'spa', 'spd', 'spe'].reduce((a, b) => (stage(mon, b) > stage(mon, a) ? b : a));
			const [hits, holds] = move.category === 'Physical' ? ['atk', 'def'] : ['spa', 'spd'];
			if (best(attacker) === hits) scale *= 1.3;
			if (best(defender) === holds) scale /= 1.3;
			if (queen && full) scale *= 0.5;
			if (attacker.ability === 'Every Ability') scale *= move.category === 'Physical' ? 3 : 1.5; // Huge Power and Pure Power, among others

			const was = [attacker.ability, defender.ability, attacker.boosts, defender.boosts];
			attacker.ability = LIKE[attacker.ability] || attacker.ability;
			defender.ability = queen || seed ? 'Clear Body' : LIKE[defender.ability] || defender.ability;
			if (move.id === 'larpbeam') {
				attacker.boosts = { ...was[2] };
				defender.boosts = { ...was[3] };
				for (const stat in was[3]) {
					if (!(was[3][stat] > 0)) continue;
					attacker.boosts[stat] = Math.min(6, (attacker.boosts[stat] || 0) + was[3][stat]);
					defender.boosts[stat] = 0;
				}
			}
			try {
				if (move.id === 'uhhidk') {
					const { moves, power } = cast().IDK;
					return moves.reduce((sum, name) => sum + plain(name) * power * Math.min(100, +dex.moves.get(name).accuracy || 100) / 100, 0) / moves.length;
				}
				const dealt = plain() * scale;
				return queen && full ? Math.min(99, dealt) : dealt; // it survives any one hit
			} finally {
				[attacker.ability, defender.ability, attacker.boosts, defender.boosts] = was;
			}
		},

		statusScore(gen, moveName, me, foe, state, incoming, ctx = {}) {
			const move = this.staffDex().moves.get(moveName);
			const hp = (me.originalCurHP / me.maxHP()) * 100;
			const live = (ctx.foes || [])[0] || {};
			const caught = live.volatiles || new Set();
			if (move.target === 'normal' && ['Queen Wrath at Home', 'Golden Web', 'Every Ability'].includes(foe.ability)) return -30;
			if (move.flags.reflectable && foe.ability === 'Every Ability') return -30;
			if (move.status && foe.ability === 'Bubble Bath') return -30; // gone by the end of the turn
			if (move.id === 'metronome') return 25;
			if (move.id === 'triphazard') {
				const there = state.hazards[state.theirPlayer] || {};
				const missing = HAZARDS.filter(name => !there[name]);
				if (!missing.length) return -30;
				return Math.min(85, missing.reduce((sum, name) => sum + Math.max(0, this.hazardScore(gen, { name }, state)), 0));
			}
			if (move.id === 'extracheese') {
				const seed = !(foe.types || []).includes('Grass') && !caught.has('leechseed');
				return seed ? 48 : caught.has('taunt') ? -30 : 15;
			}
			if (move.id === 'cheeserind') {
				// Turn about: it fails too often in a row, and a seed or a poison works meanwhile.
				const [mine] = Object.values(state.mine || {}).filter(mon => mon && /^Liepard/.test(mon.species));
				if (mine && mine.lastMove === move.name && mine.lastMoveTurn === state.turn - 1) return -30;
				const paid = caught.has('leechseed') || !!foe.status;
				if (mine && mine.volatiles && mine.volatiles.has && mine.volatiles.has('substitute')) return paid ? 25 : -30;
				return hp <= 30 ? (paid ? 15 : -30) : paid ? 50 : 22;
			}
			if (move.id === 'queenshealathome') {
				if (hp > 99 && !me.status) return -30;
				// Half of it back: worth what they can't take off again at once.
				return Math.min(50, 100 - hp) * (incoming >= 100 ? 0.2 : incoming > 60 ? 0.5 : 0.9) + (me.status ? 12 : 0) - 8;
			}
			return proto.statusScore.call(this, gen, moveName, me, foe, state, incoming, ctx);
		},

		/** What an attack is worth besides its damage, in the same points. */
		staffWorth(data, me, foe, pct) {
			if (data.id === 'foxmonkey') return pct >= 100 ? 0 : 20;
			// The next one is stronger.
			if (data.id === 'prog') return pct >= 100 || this.progs(false) >= 4 ? 0 : 15;
			return 0;
		},

		/** Larp Bond: an attack that has no effect on a Zoroark-Hisui we can see is our own knockout. Those are not there. */
		chooseForSlot(gen, active, entry, index, request, state, field) {
			const dex = this.staffDex();
			const larper = state.foes().find(foe => foe.species === 'Zoroark-Hisui' && !foe.fainted);
			const trap = move => {
				const it = dex.moves.get(move.move || move.id);
				if (it.category === 'Status' || it.id === 'struggle' || it.ignoreImmunity === true || it.id === 'uhhidk') return false;
				return effect(dex, it.type, larper.tera ? [larper.tera] : dex.species.get('Zoroark-Hisui').types) === 0;
			};
			if (larper && active.moves) {
				const can = move => !move.disabled && move.pp !== 0;
				const moves = active.moves.map(move => (can(move) && trap(move) ? { ...move, disabled: true } : move));
				if (moves.some(can)) return proto.chooseForSlot.call(this, gen, { ...active, moves }, entry, index, request, state, field);
				// Nothing else to click: somebody else comes in, if anybody can.
				const bench = active.trapped || active.maybeTrapped ? [] : request.side.pokemon.map((p, i) => ({ p, i: i + 1 })).filter(({ p }) => !p.active && !/fnt/.test(p.condition));
				if (bench.length) return `switch ${bench.map(one => ({ ...one, score: this.benchScore(gen, one.p, state, field, request, true) })).sort((a, b) => b.score - a.score)[0].i}`;
			}
			return proto.chooseForSlot.call(this, gen, active, entry, index, request, state, field);
		},

		staffDex() {
			return require('pokemon-showdown').Dex.mod('gen9mtdl');
		},
	};
};
const NAMES = ['foeProfile', 'foeVariants', 'evolved', 'myPokemon', 'foePokemon', 'decide', 'progs', 'seedTypes', 'damagePct', 'statusScore', 'staffWorth', 'chooseForSlot', 'staffDex', 'staffState'];

/** A bot (ai.js's BattleAI) is told the format of its battle. */
exports.know = (ai, format) => {
	for (const name of NAMES) delete ai[name];
	if (toID(format) === FORMAT) Object.assign(ai, METHODS(Object.getPrototypeOf(ai)));
};
exports.FORMAT = FORMAT;
