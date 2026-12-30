'use strict';
/**
 * The #rp-buffs channel, laid out to be read (the owner, 30 Dec 2026: "redo the channel in a more
 * readable compressed manner"; the RP TMs had been repeated under every Pokemon that learns one).
 *
 * Each RP TM is one block with everybody who learns it, so the Pokemon section only has what a
 * Pokemon was given for itself. build-rp-buffs.js works the changes out and calls this;
 * rp-bot/tools/build-rp-buffs.js puts the sections in order and fills in the links.
 *
 * Out: sections split by a line of =====, their messages by a line of ---. A section starts with
 * its title as "## title". {{at:key}} is where a link to a message goes, {{key:key}} marks the one it goes to.
 */
const MAX = 1950;   // of Discord's 2000
/** How long it is once posted: a mark is gone, a link is a whole address. */
const size = s => s.replace(/\{\{key:[^}]+\}\}/g, '').replace(/\{\{at:[^}]+\}\}/g, 'x'.repeat(88)).length;

const ICON = {
	Normal: '⚪', Fire: '🔥', Water: '💧', Electric: '⚡', Grass: '🌿', Ice: '❄️', Fighting: '🥊', Poison: '☠️', Ground: '⛰️',
	Flying: '🕊️', Psychic: '🔮', Bug: '🐛', Rock: '🪨', Ghost: '👻', Dragon: '🐉', Dark: '🌑', Steel: '⚙️', Fairy: '🧚',
};
const TYPES = Object.keys(ICON);
const GENS = ['', 'Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unova', 'Kalos', 'Alola', 'Galar & Hisui', 'Paldea'];
const byName = (a, b) => a.localeCompare(b);
const tagged = label => (label ? ` \`${label}\`` : '');

/**
 * Lines into messages. A line is a string, or { head, lines }: a heading kept with what follows it,
 * and said again small when the group runs into the next message.
 */
function messages(title, intro, groups) {
	const out = [];
	let cur = `## ${title}\n${intro ? intro + '\n' : ''}`;
	const next = start => { out.push(cur.trimEnd()); cur = start; };
	for (const { head, lines } of groups) {
		if (size(cur) + (head ? size(head) + 1 : 0) + size(lines[0] || '') + 1 > MAX) next('');
		if (head) cur += head + '\n';
		for (const line of lines) {
			if (line.length > MAX - 80) throw new Error('line too long: ' + line.slice(0, 80));
			if (size(cur) + size(line) + 1 > MAX) next(head ? `-# ${head.replace(/^#+ /, '').replace(/\{\{key:[^}]+\}\}/, '')}, continued\n` : '');
			cur += line + '\n';
		}
	}
	out.push(cur.trimEnd());
	return out;
}

/** A long list of names, cut into lines that fit in one message. */
function names(list, max = 1500) {
	const lines = [];
	let cur = '';
	for (const n of list) {
		if (cur && cur.length + n.length + 2 > max) { lines.push(cur + ','); cur = ''; }
		cur += (cur ? ', ' : '') + n;
	}
	if (cur) lines.push(cur);
	return lines;
}

/** Entries that say the same thing share a line: [{ name, body }] to lines, in the order they came. */
function shared(entries, line) {
	const by = new Map();
	for (const { name, body } of entries) by.set(body, [...(by.get(body) || []), name]);
	return [...by].flatMap(([body, who]) => names(who, 1200).map(some => line(some.replace(/,$/, ''), body)));
}

module.exports = function channel({ Dex, rpTms, realTms, learners, species, newSpecies, newMoves, changedMoves, newAbilities, changedAbilities, newItems, changedItems, short }) {
	const D = Dex.data;
	const get = id => Dex.species.get(id);
	const id = s => Dex.toID(s);
	const evosOf = s => (get(s).evos || []).map(id);
	const cap = s => get(s).isNonstandard === 'CAP' || get(s).tier === 'CAP' || /^CAP/.test(get(s).tier);   // Smogon's made-up ones are not in the RP
	/** A form somebody only sees in battle, or that differs in looks or a held item: its base form speaks for it. */
	const minor = s => {
		const x = get(s);
		return x.baseSpecies !== x.name && !x.isMega && !/^(Alola|Galar|Hisui|Paldea)/.test(x.forme || '') &&
			(x.battleOnly || x.requiredItem || (x.requiredItems || []).length || x.changesFrom || x.forme.length);
	};
	/** Who learns it, as few names as say it: the last stage that does, and no minor forms. */
	const shortList = ids => {
		const all = new Set(ids);
		const later = (s, seen = new Set()) => evosOf(s).some(e => !seen.has(e) && (all.has(e) || later(e, seen.add(e))));
		return ids.filter(s => !cap(s) && !later(s) && !(minor(s) && all.has(id(get(s).baseSpecies)))).map(s => get(s).name).sort(byName);
	};

	// ---- RP TMs ----
	/** Given to so many that the rule is shorter than the names, with whoever it leaves out. */
	const everyone = {
		hiddenpower: ['Every official Pokémon from Gen 8 on', s => s.num > 0 && s.gen >= 8 && !s.forme && !['Touhou', 'Collab', 'AG'].includes(s.tier)],
		terablast: ['Every Pokémon cut from Scarlet and Violet', s => s.num > 0 && !s.forme && s.gen < 9 && !!realTms.terablast && Dex.mod('gen9').species.get(s.id).isNonstandard === 'Past'],
	};
	const tm = [...new Set([...rpTms, ...Object.keys(realTms)])]
		.map(m => ({ m: Dex.moves.get(m), who: [...new Set([...(rpTms.includes(m) ? learners[m] || [] : []), ...(realTms[m] || [])])] })).filter(x => x.who.length)
		.sort((a, b) => TYPES.indexOf(a.m.type) - TYPES.indexOf(b.m.type) || byName(a.m.name, b.m.name));
	const stats = m => [m.type, m.category, m.category === 'Status' ? '' : m.basePower ? `${m.basePower} power` : 'power varies',
		m.accuracy === true || m.accuracy === 100 ? '' : `${m.accuracy}% accurate`, m.priority ? `priority ${m.priority > 0 ? '+' : ''}${m.priority}` : ''].filter(Boolean).join(' · ');
	const tmTypes = TYPES.filter(t => tm.some(x => x.m.type === t));
	const tms = messages('💿 RP TMs', '-# Moves handed out widely, one block each with everyone who gets it. Only the last stage is named: its earlier stages usually learn it too.', [
		{ lines: tmTypes.map(t => `${ICON[t]} [${t}]({{at:tm-${t}}}): ${tm.filter(x => x.m.type === t).map(x => x.m.name).join(', ')}`) },
		...tm.map(({ m, who }, i) => {
			const list = shortList(who);
			const mark = i && tm[i - 1].m.type === m.type ? '' : `{{key:tm-${m.type}}}`;
			const rule = everyone[m.id];
			const learns = s => who.includes(s.id) || who.includes(id(s.baseSpecies)) || !!((D.Learnsets[s.id] || {}).learnset || {})[m.id] || (s.prevo && learns(get(s.prevo)));
			const without = rule ? Dex.species.all().filter(s => rule[1](s) && !learns(s)).map(s => s.name).sort(byName) : [];
			const lines = rule ? [`**${rule[0]}**${without.length ? `, except ${without.join(', ')}` : ''}.`] : names(list);
			return { head: `### ${mark}${ICON[m.type]} ${m.name}`, lines: [`-# ${stats(m)}${m.num < 0 ? tagged(newMoves[m.id]) : ' · official move'}\n> ${short('moves', m.id)}\n${lines[0]}`, ...lines.slice(1)] };
		}),
	]);

	// ---- Pokemon ----
	const isTm = new Set(rpTms);
	const own = new Map(species.map(s => [s.id, { ...s, moves: s.moves.filter(m => !isTm.has(m)) }]));
	const covers = (big, small) => big && small.moves.every(m => big.moves.includes(m));
	const entries = [], sooner = [];
	for (const s of own.values()) {
		// Levels are one short list at the end, not a line in every entry.
		for (const part of s.parts.filter(p => p.startsWith('🔼'))) sooner.push({ name: get(s.id).name, body: part.replace(/^🔼 evolves at /, '').replace('(was Lv ', '(was ') });
		s.parts = s.parts.filter(p => !p.startsWith('🔼'));
		if (cap(s.id) || (!s.parts.length && !s.moves.length)) continue;
		// Nothing here that its evolution, or its base form, does not say already.
		if (!s.parts.length && (evosOf(s.id).some(e => covers(own.get(e), s)) || (minor(s.id) && covers(own.get(id(get(s.id).baseSpecies)), s)))) continue;
		const moves = s.moves.map(m => Dex.moves.get(m).name).sort(byName);
		const bits = [...s.parts];
		if (s.likeMew) bits.push(`➕ every TM Mew learns${moves.length ? ', ' + moves.join(', ') : ''}`);
		else if (moves.length > 60) bits.push(`➕ ${moves.length} moves (all of them: \`/rfaq ${s.id}\` in the RP Buffs room)`);
		else if (moves.length) bits.push(`➕ ${moves.join(', ')}`);
		if (s.note) bits.push(s.note);
		entries.push({ gen: Math.min(9, Math.max(1, get(s.id).gen)), num: s.num, name: `**${get(s.id).name}**`, body: bits.join(' ') });
	}
	entries.sort((a, b) => a.num - b.num);
	const levels = shared(sooner.map(x => ({ x, at: x.body.match(/^(.*?) \(was ([^)]+)\)/) })).map(({ x, at }) => ({ name: `${x.name} (${at[2]})`, body: at[1] }))
		.sort((p, q) => parseInt(p.body.slice(3)) - parseInt(q.body.slice(3))), (who, body) => `• **${body}**: ${who}`);
	const pokemon = messages('🧬 Pokémon changes', '-# What each one was given for itself. ✨ ability · 📊 stats · 🏷️ type · ➕ moves. RP TMs are in their own section. An earlier stage is only named when it gets something its evolution doesn\'t.',
		[...GENS.map((g, n) => ({ head: `### ${g}`, lines: shared(entries.filter(e => e.gen === n), (who, body) => `• ${who} ${body}`) })),
		{ head: '### 🔼 Evolve at another level (the old one in brackets)', lines: levels }].filter(g => g.lines.length));

	// ---- moves ----
	const fresh = Object.keys(newMoves).filter(m => !isTm.has(m)).map(m => Dex.moves.get(m));
	const knows = {};
	for (const s of Object.keys(D.Pokedex)) for (const m of Object.keys(((D.Learnsets[s] || {}).learnset) || {})) if (newMoves[m]) (knows[m] = knows[m] || []).push(s);
	for (const [m, who] of Object.entries(learners)) if (newMoves[m]) knows[m] = [...new Set([...(knows[m] || []), ...who])];
	const signature = messages('⚔️ New moves', '-# Moves this server made for certain Pokémon, by type. 100% accurate unless it says so.', TYPES.map(t => ({
		head: `### ${ICON[t]} ${t}`,
		lines: fresh.filter(m => m.type === t).sort((a, b) => byName(a.name, b.name)).map(m => {
			const who = shortList(knows[m.id] || []).filter(n => n !== 'Samantha' && n !== 'Smeargle');
			return `• **${m.name}**${who.length ? ` (${who.slice(0, 12).join(', ')}${who.length > 12 ? ` +${who.length - 12}` : ''})` : ''} ${stats(m).replace(`${t} · `, '')}: ${short('moves', m.id).replace(/ [^.]*'s signature(?: move)?\.$/, '')}${tagged(newMoves[m.id])}`;
		}),
	})).filter(g => g.lines.length));

	for (const m of changedMoves) {
		const texts = m.diffs.filter(d => d.kind === 'text');
		if (texts.length > 1) m.diffs = [...m.diffs.filter(d => d.kind !== 'text'), { kind: 'text', text: texts.map(d => d.text.replace(/^usable again \(cut from Scarlet\/Violet\)$/, 'Usable again.')).join(' ') }];
	}
	const kinds = [['💥 Power', 'power'], ['🎯 Accuracy', 'accuracy'], ['🔋 PP', 'pp'], ['🎲 Other numbers', 'other'], ['🔁 Works differently', 'text']];
	const changed = messages('🔧 Changed moves', '-# Official moves with other numbers or a new effect here.', kinds.map(([head, kind]) => ({
		head: `### ${head}`,
		lines: shared(changedMoves.flatMap(m => m.diffs.filter(d => d.kind === kind).map(d => ({ name: `**${m.name}**`, body: `${d.text}${tagged(m.tag)}` }))), (who, body) => (kind === 'text' ? `• ${who}: ${body}` : `• ${who} ${body}`)),
	})).filter(g => g.lines.length));

	// ---- abilities ----
	const isNew = new Set(newSpecies.map(s => s.id));
	const abilityLine = a => {
		const who = shortList(a.who);
		return `• **${a.name}**${who.length ? ` (${who.slice(0, 12).join(', ')}${who.length > 12 ? ` +${who.length - 12}` : ''})` : ''}: ${a.text}${tagged(a.tag)}`;
	};
	const onlyNew = a => a.who.length && a.who.every(s => isNew.has(s));
	const abilities = messages('✨ New abilities', '', [
		{ head: '### For official Pokémon', lines: newAbilities.filter(a => !onlyNew(a)).map(abilityLine) },
		{ head: '### For our new Pokémon', lines: newAbilities.filter(onlyNew).map(abilityLine) },
	]);

	// ---- new Pokemon ----
	const groups = [['Megas & forms', s => !['AG', 'Collab', 'Touhou'].includes(s.tier)], ['Legendary trio', s => s.tier === 'AG'], ['Collab', s => s.tier === 'Collab'], ['Gensokyo (Touhou)', s => s.tier === 'Touhou']];
	const arrivals = messages('🐾 New Pokémon & forms', '-# Stats in the order HP / Atk / Def / SpA / SpD / Spe, then the total.', groups.map(([head, is]) => ({
		head: `### ${head}`, lines: newSpecies.filter(s => is(get(s.id))).map(s => s.line),
	})).filter(g => g.lines.length));

	// 'For: Makuro.' after a text that already says Makuro
	const items = newItems.map(l => l.replace(/ For: ([^.]+)\.(?= `)/, (all, who) => (l.slice(0, l.indexOf(' For: ')).includes(who.split(', ')[0].split('-')[0]) || /Simi family/.test(l) ? '' : all)));
	const simple = (title, list) => messages(title, '', [{ lines: list }]);
	return [
		['tms', tms], ['pokemon', pokemon], ['moves', signature], ['changed-moves', changed], ['abilities', abilities],
		['changed-abilities', simple('🔧 Changed abilities', changedAbilities)],
		['items', [...simple('🎒 New items', items), ...simple('🔧 Changed items', changedItems)]],
		['new-pokemon', arrivals],
	].map(([key, parts]) => [`{{key:${key}}}${parts[0]}`, ...parts.slice(1)].join('\n---\n')).join('\n=====\n') + '\n';
};
