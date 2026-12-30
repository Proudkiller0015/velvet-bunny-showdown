'use strict';
/**
 * The #rp-buffs channel's data sections, worked out from the dex rather than written
 * down (the owner, 10 Oct 2026: "a full change channel for the rp documenting every
 * last change").
 *
 * Everything this server changes is a difference between the dex it runs (src/rp-dex)
 * and Showdown's own data files, which setup-config.js no longer hooks - so requiring
 * them directly gives the game as it ships. Each entry is tagged with the patch it
 * came in: the first commit that touched it, matched to the first patch note posted
 * after that commit (the post time is in the Discord message id saved beside each
 * note).
 *
 *   node scripts/build-rp-buffs.js             writes rp-bot/data/guides/rp-buffs-data.md
 *
 * Samantha, the developer's test Pokemon, and her moves are left out on purpose.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const GUIDES = path.join(ROOT, '..', 'rp-bot', 'data', 'guides');
const DATA = path.join(ROOT, 'node_modules', 'pokemon-showdown', 'dist', 'data');
const V = {
	moves: require(path.join(DATA, 'moves.js')).Moves,
	abilities: require(path.join(DATA, 'abilities.js')).Abilities,
	items: require(path.join(DATA, 'items.js')).Items,
	pokedex: require(path.join(DATA, 'pokedex.js')).Pokedex,
	learnsets: require(path.join(DATA, 'learnsets.js')).Learnsets,
};
const Dex = require(path.join(ROOT, 'src', 'rp-dex'))();
const D = Dex.data;
// What each Pokemon was given (data/velvet/buffs.js), filled in by loading the dex above.
const APPLIED = require(path.join(ROOT, 'node_modules', 'pokemon-showdown', 'dist', 'data', 'velvet', 'buffs.js')).applied || {};

const HIDDEN_SPECIES = ['samantha'];
const HIDDEN_MOVES = ['queenbeam', 'queensdance', 'queensblitz', 'queensheal'];
const HIDDEN_ABILITIES = ['queenwrath', 'queensmorph'];

// ---- patch tags -------------------------------------------------------------
const PATCHES = [
	['updates', '1.0'], ['updates-items', '1.1'], ['updates-12', '1.2'], ['updates-13', '1.3'], ['updates-14', '1.4'],
	['updates-14c', '1.4c'], ['updates-14d', '1.4d'], ['updates-15', '1.5'], ['updates-15b', '1.5b'], ['updates-15c', '1.5c'],
	['updates-16', '1.6'], ['announcements-halloween', 'Halloween'], ['updates-16b', '1.6'], ['updates-16c', '1.6'],
	['updates-17', '1.7'], ['updates-18', '1.8'], ['updates-19', '1.9'], ['updates-20', '2.0'], ['updates-21', '2.1'],
	['updates-22', '2.2.1'], ['updates-23', '2.2.2'], ['updates-24', '2.3'], ['updates-24-complete', '2.3'],
	['updates-25', '2.4'], ['updates-26', '2.4.1'], ['updates-27', '2.4.2'], ['updates-28', '2.5'], ['updates-28b', '2.5b'],
	['updates-29', '2.6'], ['updates-29b', '2.6b'], ['updates-29c', '2.6c'], ['updates-29d', '2.6d'], ['updates-29e', '2.6e'],
	['updates-29f', '2.6f'], ['updates-29g', '2.6g'], ['updates-29h', '2.6h'], ['updates-29i', '2.6i'], ['updates-31', '3.0'], ['updates-31a', '3.0a'], ['updates-31b', '3.0b'], ['updates-31c', '3.0c'], ['updates-31d', '3.1'], ['updates-31e', '3.1a'], ['updates-31g', '3.1c'], ['updates-31h', '3.1d'], ['updates-32', '3.2', '2026-12-30T08:45:00Z'], ['updates-33', '3.3'], ['updates-34', '3.4'], ['updates-34a', '3.4a'],
	// (a third value: until when a patch note was still being added to, after it was posted)
].map(([file, label, until]) => {
	if (until) return { label, at: Date.parse(until) };
	const id = BigInt(JSON.parse(fs.readFileSync(path.join(GUIDES, `${file}.ids.json`), 'utf8'))[0]);
	return { label, at: Number((id >> 22n) + 1420070400000n) };
}).sort((a, b) => a.at - b.at);
const LATEST = PATCHES[PATCHES.length - 1].label;
const UNTRACED = '3.2';
const patchAt = ms => (PATCHES.find(p => p.at >= ms) || { label: LATEST }).label;

// A word on what a grant is for, where the list alone would not say.
const NOTES = { darmanitan: 'Zen Sanctum: turning Zen sets **Trick Room**, turning back ends it' };

// The first commit that added `token` to the server's own data files.
const EXCLUDE = ['learnsets.js', 'cut-moves.json', 'rp-moves.json', 'rp-usage.json', 'random-sets.js', 'za-tiers.json']
	.map(f => `:(exclude)data/velvet/${f}`);
const firstSeen = new Map();
const GRANTS = require(path.join(DATA, 'velvet', 'balance-patch-1.js')).ABILITY_GRANTS;
/*
 * The history of data/velvet, read once: for each commit, oldest first, the lines it added and
 * removed in each file. A `git log -S` per name says the same and took minutes over a thousand names.
 */
const HISTORY = (() => {
	const out = [];
	let text;
	try {
		text = execFileSync('git', ['-c', 'core.quotepath=off', 'log', '--reverse', '-p', '-U0', '--no-color', '--no-ext-diff', '--format=%x00%aI', '--', 'data/velvet', ...EXCLUDE],
			{ cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 30, stdio: ['ignore', 'pipe', 'ignore'] });
	} catch (e) { return out; }
	for (const commit of text.split('\0').slice(1)) {
		const at = Date.parse(commit.slice(0, commit.indexOf('\n')));
		for (const part of commit.split('\ndiff --git ').slice(1)) {
			const names = part.slice(0, part.indexOf('\n')).match(/^a\/(.*) b\/(.*)$/);
			const start = part.indexOf('\n@@');
			if (!names || start < 0) continue;
			const added = [], removed = [];
			for (const line of part.slice(start + 1).split('\n')) {
				if (line[0] === '+') added.push(line.slice(1));
				else if (line[0] === '-') removed.push(line.slice(1));
			}
			out.push({ at, file: names[2], added: added.join('\n'), removed: removed.join('\n') });
		}
	}
	return out;
})();
const count = (text, token) => text.split(token).length - 1;
function tagFor(token, files = ['data/velvet']) {
	const key = token + '|' + files.join(',');
	if (firstSeen.has(key)) return firstSeen.get(key);
	const hit = HISTORY.find(h => files.some(f => h.file === f || h.file.startsWith(f + '/')) &&
		(h.added.includes(token) || h.removed.includes(token)) && count(h.added, token) !== count(h.removed, token));
	// Not to be found by its name (a pre-evolution's, granted through a list): what these have shown since 3.2.
	const out = hit ? patchAt(hit.at) : UNTRACED;
	firstSeen.set(key, out);
	return out;
}
/** The patch an ability was granted to this Pokemon or its evolutions in (ABILITY_GRANTS), or '' when it is not listed there. */
function grantTag(id, ability) {
	const line = [id], seen = new Set();
	while (line.length) {
		const at = line.shift();
		if (seen.has(at)) continue;
		seen.add(at);
		if (GRANTS[at] === ability) return tagFor(`${at}: '${ability}'`, ['data/velvet/balance-patch-1.js']);
		line.push(...(Dex.species.get(at).evos || []).map(e => Dex.species.get(e).id));
	}
	return '';
}
const tag = label => `\`${label}\``;
const V_ = f => f.map(x => `data/velvet/${x}`);
// Where each kind of change is written, so a tag is the change's own patch and not the first
// time the name turned up anywhere (Dragon Pulse was handed out in 1.1, buffed in 2.6c).
const MOVE_FILES = V_(['unnerfs.js', 'classic-mechanics.js', 'creation-trio.js', 'gourgeist.js', 'moves.js', 'abyss-shrine.js', 'frostbite.js', 'christmas.js']);
const ABILITY_FILES = V_(['unnerfs.js', 'abilities.js', 'balance-patch-1.js', 'gourgeist.js', 'christmas.js', 'touhou.js']);
const ITEM_FILES = V_(['items.js', 'gems.js', 'new-items.js', 'za-megas.js', 'unnerfs.js', 'christmas.js']);
const STAT_FILES = V_(['unnerfs.js', 'za-megas.js', 'missingno.js', 'christmas.js']);
const GRANT_FILES = V_(['balance-patch-1.js', 'champions-update.js', 'unnerfs.js', 'creation-trio.js', 'gourgeist.js', 'stall.js', 'buffs.js', 'missingno.js', 'christmas.js']);
const EVO_FILES = V_(['balance-patch-1.js']);
// The file that changes each vanilla move, from the lists those files export themselves.
const MOVE_SOURCE = {};
const velvet = f => require(path.join(DATA, 'velvet', f));
for (const [file, ids] of [
	['frostbite.js', Object.keys(velvet('frostbite.js').SURE_HIT || { willowisp: 1, thunderwave: 1 })],
	['unnerfs.js', velvet('unnerfs.js').CHANGED.moves],
	['classic-mechanics.js', velvet('classic-mechanics.js').CHANGED_MOVES],
	['creation-trio.js', velvet('creation-trio.js').CHANGED_MOVES],
	['champions-update.js', velvet('champions-update.js').CHANGED_MOVES],
]) for (const id of ids) MOVE_SOURCE[id] = `data/velvet/${file}`;

// ---- helpers ----------------------------------------------------------------
const STATS = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const STAT_NAMES = { hp: 'HP', atk: 'Atk', def: 'Def', spa: 'SpA', spd: 'SpD', spe: 'Spe' };
const statLine = s => STATS.map(k => s[k]).join('/');
const bst = s => STATS.reduce((n, k) => n + s[k], 0);
const moveName = id => (Dex.moves.get(id).exists ? Dex.moves.get(id).name : id);
const speciesName = id => Dex.species.get(id).name;
const learners = {};   // move id -> species ids that gained it
const speciesLines = [];
const channelSpecies = [];   // the same, in pieces, for the channel (scripts/rp-buffs-channel.js)

function describeMove(m) {
	const bits = [m.type, m.category];
	if (m.category !== 'Status') bits.push(m.basePower ? `${m.basePower} BP` : 'varies');
	bits.push(m.accuracy === true ? 'never misses' : `${m.accuracy}%`);
	if (m.priority) bits.push(`priority ${m.priority > 0 ? '+' : ''}${m.priority}`);
	return bits.join(' · ');
}
function shortOf(kind, id) {
	const row = Dex[kind].get(id);
	return (row.shortDesc || row.desc || '').replace(/\s+/g, ' ').trim();
}

// ---- Pokemon ------------------------------------------------------------------
const newSpecies = [];
const { LIKE_MEW } = require(path.join(__dirname, '..', 'data', 'velvet', 'legend-kits.js'));
const allSpecies = Object.keys(D.Pokedex).filter(id => !HIDDEN_SPECIES.includes(id));
for (const id of allSpecies) {
	const ours = D.Pokedex[id];
	const theirs = V.pokedex[id];
	if (!theirs) { newSpecies.push(id); continue; }
	const parts = [], bits = [];
	const t = files => ' ' + tag(tagFor(id, files));
	if (JSON.stringify(ours.types) !== JSON.stringify(theirs.types)) parts.push(`type ${theirs.types.join('/')} → **${ours.types.join('/')}**${t(STAT_FILES)}`), bits.push(`🏷️ ${theirs.types.join('/')} → ${ours.types.join('/')}${t(STAT_FILES)}`);
	if (theirs.baseStats && JSON.stringify(ours.baseStats) !== JSON.stringify(theirs.baseStats)) {
		const diff = bst(ours.baseStats) - bst(theirs.baseStats);
		parts.push(`stats ${statLine(theirs.baseStats)} → **${statLine(ours.baseStats)}**${diff ? ` (BST ${diff > 0 ? '+' : ''}${diff})` : ''}${t(STAT_FILES)}`);
		bits.push(`📊 ${STATS.filter(k => ours.baseStats[k] !== theirs.baseStats[k]).map(k => `${STAT_NAMES[k]} ${theirs.baseStats[k]} → ${ours.baseStats[k]}`).join(', ')}${diff ? ` (${diff > 0 ? '+' : ''}${diff})` : ''}${t(STAT_FILES)}`);
	}
	const had = new Set(Object.values(theirs.abilities || {}));
	const gained = Object.values(ours.abilities || {}).filter(a => !had.has(a));
	// One of ours carries its own tag, unless it was handed to this line later; a vanilla ability, the grant's.
	if (gained.length) parts.push('new ability: ' + gained.map(a => `**${a}** ${tag(grantTag(id, a) || (Dex.abilities.get(a).num < 0 ? tagFor(Dex.abilities.get(a).id) : tagFor(id, GRANT_FILES)))}`).join(', ')), bits.push('✨ ' + parts[parts.length - 1].replace('new ability: ', '').replace(/\*\*/g, ''));
	const lost = [...had].filter(a => a && !Object.values(ours.abilities || {}).includes(a));
	if (lost.length) parts.push(`no longer has ${lost.join(', ')}${t(GRANT_FILES)}`), bits.push(`✨ loses ${lost.join(', ')}${t(GRANT_FILES)}`);
	if ((ours.evoLevel || null) !== (theirs.evoLevel || null) || (ours.evoItem || null) !== (theirs.evoItem || null)) {
		const how = s => [s.evoLevel ? `Lv ${s.evoLevel}` : '', s.evoItem || '', s.evoType && !s.evoLevel && !s.evoItem ? s.evoType : ''].filter(Boolean).join(' or ') || '—';
		parts.push(`evolves from ${ours.prevo} at **${how(ours)}** (was ${how(theirs)})${t(EVO_FILES)}`);
		bits.push(`🔼 evolves at ${how(ours)} (was ${how(theirs)})${t(EVO_FILES)}`);
	}
	// A form with no learnset of its own (Gourgeist-Small) learns through its base form.
	const vLearn = ((V.learnsets[id] || V.learnsets[String(ours.baseSpecies || '').toLowerCase().replace(/[^a-z0-9]+/g, '')] || {}).learnset) || {};
	const oLearn = ((D.Learnsets[id] || {}).learnset) || {};
	const newMoves = Object.keys(oLearn).filter(m => !vLearn[m] && !HIDDEN_MOVES.includes(m));
	// One of our moves it was given but learns through its pre-evolution (Hustle Up on Nidoqueen
	// through Nidoran) has no learnset entry of its own: still listed, as it is in the builder.
	for (const m of ((APPLIED[id] || {}).moves || [])) {
		if (!newMoves.includes(m) && !vLearn[m] && !HIDDEN_MOVES.includes(m) && D.Moves[m] && !V.moves[m]) newMoves.push(m);
	}
	for (const m of newMoves) (learners[m] = learners[m] || []).push(id);
	// Arceus learns every TM Mew does (legend-kits.js LIKE_MEW): said once, not as 150 names.
	if (LIKE_MEW.includes(id)) {
		const mew = ((D.Learnsets.mew || {}).learnset) || {};
		const rest = newMoves.filter(m => !mew[m]);
		parts.push(`learns **every TM Mew does**${rest.length ? `, and ${rest.map(moveName).sort().join(', ')}` : ''} ${tag(tagFor('LIKE_MEW', V_(['legend-kits.js'])))}`);
	} else if (newMoves.length) parts.push(`learns ${newMoves.map(moveName).sort().join(', ')}`);
	channelSpecies.push({ id, num: ours.num, parts: bits, note: NOTES[id] || '', likeMew: LIKE_MEW.includes(id),
		moves: LIKE_MEW.includes(id) ? newMoves.filter(m => !(((D.Learnsets.mew || {}).learnset) || {})[m]) : newMoves });
	if (NOTES[id]) parts.push(NOTES[id]);
	if (!parts.length) continue;
	speciesLines.push({ num: ours.num, name: speciesName(id), text: `• **${speciesName(id)}**: ${parts.join(' · ')}` });
}
speciesLines.sort((a, b) => a.num - b.num || a.name.localeCompare(b.name));

// ---- Moves ----------------------------------------------------------------------
const newMoveLines = [], changedMoveLines = [];
const channelNewMoves = {}, channelChangedMoves = [];
for (const [id, m] of Object.entries(D.Moves)) {
	if (HIDDEN_MOVES.includes(id) || m.isZ || m.isMax) continue;
	const v = V.moves[id];
	if (!v) {
		const who = (learners[id] || []).filter(s => !HIDDEN_SPECIES.includes(s));
		const list = who.length <= 12 ? who.map(speciesName).join(', ') : `${who.length} Pokémon (each listed under Pokémon)`;
		channelNewMoves[id] = tagFor(id);
		newMoveLines.push(`• **${m.name}** (${describeMove(Dex.moves.get(id))}): ${shortOf('moves', id)}${who.length ? ` Learned by: ${list}.` : ''} ${tag(tagFor(id))}`);
		continue;
	}
	const diffs = [];
	if (m.basePower !== v.basePower) diffs.push(`power ${v.basePower} → **${m.basePower}**`);
	if (m.accuracy !== v.accuracy) diffs.push(`accuracy ${v.accuracy === true ? '—' : v.accuracy + '%'} → **${m.accuracy === true ? 'never misses' : m.accuracy + '%'}**`);
	if (m.type !== v.type) diffs.push(`type ${v.type} → **${m.type}**`);
	if (m.category !== v.category) diffs.push(`category ${v.category} → **${m.category}**`);
	if (m.pp !== v.pp) diffs.push(`PP ${v.pp} → **${m.pp}**`);
	if (m.priority !== v.priority) diffs.push(`priority ${v.priority} → **${m.priority}**`);
	const chance = x => (x.secondary && x.secondary.chance) || null;
	if (chance(m) !== chance(v)) diffs.push(`effect chance ${chance(v) || 0}% → **${chance(m) || 0}%**`);
	if ((v.isNonstandard === 'Past') && !m.isNonstandard) diffs.push('**usable again** (cut from Scarlet/Violet)');
	// A move we rewrote carries its own description in the data; Showdown's live in a text file.
	const rewritten = m.shortDesc && !v.shortDesc;
	if (!diffs.length && !rewritten) continue;
	const moveTag = tagFor(id, MOVE_SOURCE[id] ? [MOVE_SOURCE[id]] : MOVE_FILES);
	const KIND = { power: 'power', accuracy: 'accuracy', PP: 'pp' };
	channelChangedMoves.push({ name: m.name, tag: moveTag, diffs: [
		...diffs.map(d => ({ kind: KIND[d.split(' ')[0]] || (/usable again/.test(d) ? 'text' : 'other'), text: KIND[d.split(' ')[0]] ? d.slice(d.indexOf(' ') + 1).replace(/\*\*/g, '') : d.replace(/\*\*/g, '') })),
		...(rewritten ? [{ kind: 'text', text: m.shortDesc }] : []),
	] });
	changedMoveLines.push(`• **${m.name}**: ${[...diffs, rewritten ? `now: ${m.shortDesc}` : ''].filter(Boolean).join(' · ')} ${tag(moveTag)}`);
}

// ---- Abilities --------------------------------------------------------------------
const abilityHolders = {};
for (const id of allSpecies) {
	for (const a of Object.values(D.Pokedex[id].abilities || {})) (abilityHolders[Dex.abilities.get(a).id] = abilityHolders[Dex.abilities.get(a).id] || []).push(id);
}
const newAbilityLines = [], changedAbilityLines = [];
const channelAbilities = [];
for (const [id, a] of Object.entries(D.Abilities)) {
	if (HIDDEN_ABILITIES.includes(id)) continue;
	const v = V.abilities[id];
	if (!v) {
		const who = (abilityHolders[id] || []);
		const list = who.length <= 12 ? who.map(speciesName).join(', ') : `${who.length} Pokémon`;
		channelAbilities.push({ name: a.name, who, text: shortOf('abilities', id), tag: tagFor(id) });
		newAbilityLines.push(`• **${a.name}**: ${shortOf('abilities', id)}${who.length ? ` Who: ${list}.` : ''} ${tag(tagFor(id))}`);
		continue;
	}
	if (a.shortDesc && !v.shortDesc) changedAbilityLines.push(`• **${a.name}**: now: ${a.shortDesc} ${tag(tagFor(id, ABILITY_FILES))}`);
}

// ---- Items -----------------------------------------------------------------------
const newItemLines = [], changedItemLines = [];
const legalAgain = { Past: [], Future: [] };
for (const [id, i] of Object.entries(D.Items)) {
	const v = V.items[id];
	if (!v) {
		const users = i.itemUser ? ` For: ${[].concat(i.itemUser).join(', ')}.` : '';
		newItemLines.push(`• **${i.name}**: ${shortOf('items', id)}${users} ${tag(tagFor(id))}`);
		continue;
	}
	if (v.isNonstandard && !i.isNonstandard && legalAgain[v.isNonstandard]) { legalAgain[v.isNonstandard].push(i.name); continue; }
	if (i.shortDesc && !v.shortDesc) changedItemLines.push(`• **${i.name}**: now: ${i.shortDesc} ${tag(tagFor(id, ITEM_FILES))}`);
}
if (legalAgain.Past.length) changedItemLines.push(`• **Usable again** (cut from Scarlet/Violet): ${legalAgain.Past.sort().join(', ')} ${tag(tagFor('gems.js', ['data/velvet/index.js']))}`);
if (legalAgain.Future.length) changedItemLines.push(`• **Legends Z-A Mega Stones, usable here**: ${legalAgain.Future.sort().join(', ')} ${tag(tagFor('applyZaStones', ['data/velvet']))}`);

// ---- New Pokemon ----------------------------------------------------------------
const newSpeciesLines = newSpecies.map(id => {
	const s = Dex.species.get(id);
	const abil = Object.values(s.abilities).join(' / ');
	const how = id === 'nuzleafsold' ? ' A Nuzleaf holding a Broken Pact turns into it when it faints.'
		: s.requiredItem ? ` Mega Evolves from ${s.baseSpecies} with the ${s.requiredItem}.` : '';
	return `• **${s.name}**: ${s.types.join('/')} · ${statLine(s.baseStats)} = ${bst(s.baseStats)} · ${abil}.${how} ${tag(tagFor(id))}`;
});

// ---- write ----------------------------------------------------------------------
/*
 * One line per change, not per Pokemon (the owner: "theres redundancy in rp buffs
 * channel"). Lines that say the same thing - a whole family learning Solar Nectar, the
 * forty-five Pokemon given Chilling Mist, the ten recharge moves - become one line naming
 * them all, where the first of them stood. Long lists are cut into lines that fit.
 */
function merge(lines) {
	const order = [];
	const byBody = new Map();
	for (const line of lines) {
		const m = line.match(/^• \*\*([^*]+)\*\*: (.*)$/);
		if (!m) { order.push({ raw: line }); continue; }
		let group = byBody.get(m[2]);
		if (!group) { group = { body: m[2], names: [] }; byBody.set(m[2], group); order.push(group); }
		group.names.push(m[1]);
	}
	const out = [];
	for (const g of order) {
		if (g.raw) { out.push(g.raw); continue; }
		let names = [];
		const flush = () => { if (names.length) out.push(`• ${names.map(n => `**${n}**`).join(', ')}: ${g.body}`); names = []; };
		for (const n of g.names) {
			if ((names.join(', ').length + n.length + g.body.length) > 1700) flush();
			names.push(n);
		}
		flush();
	}
	return out;
}
const mergedSpecies = merge(speciesLines.map(l => l.text));
const mergedChangedMoves = merge(changedMoveLines);

// Moves handed out as a list: the builder's own "RP TMs" (scripts/build-buffs.js), read from what it wrote.
const builder = fs.readFileSync(path.join(ROOT, 'client', 'js', 'velvet-buffs.js'), 'utf8');
const rpTms = JSON.parse(builder.match(/rpTms: (\[.*?\])/)[1]);
/*
 * And the official TMs somebody missed, which are in no learnset (config/custom-formats.js reads them from their
 * tables): Hidden Power from Gen 8 on, Tera Blast for the Pokemon cut from Scarlet and Violet, Earth Power for starters.
 */
const realTms = {};
for (const table of ['cut-moves.json', 'rp-moves.json']) {
	for (const [id, list] of Object.entries(require(path.join(ROOT, 'data', 'velvet', table)))) {
		if (!Dex.species.get(id).exists || HIDDEN_SPECIES.includes(id)) continue;
		for (const move of list) if (!(realTms[move] = realTms[move] || []).includes(id)) realTms[move].push(id);
	}
}
const plain = lines => lines.map(l => l.replace(': now: ', ': '));
const text = require('./rp-buffs-channel')({
	Dex, rpTms, realTms, learners, species: channelSpecies, short: shortOf,
	newSpecies: newSpecies.map((id, i) => ({ id, line: newSpeciesLines[i] })),
	newMoves: channelNewMoves, changedMoves: channelChangedMoves, newAbilities: channelAbilities,
	changedAbilities: plain(changedAbilityLines), newItems: newItemLines, changedItems: plain(changedItemLines),
});
const file = path.join(GUIDES, 'rp-buffs-data.md');
fs.writeFileSync(file, text);
console.log(`${text.split(/\n(?:---|=====)\n/).length} messages, ${rpTms.length} RP TMs, ${speciesLines.length} Pokemon, ${newMoveLines.length} new moves, ${changedMoveLines.length} changed, ${newAbilityLines.length} new abilities, ${changedAbilityLines.length} changed, ${newItemLines.length} new items, ${changedItemLines.length} changed -> ${file}`);

/*
 * The same lines for the Showdown "RP Buffs" room (the owner, 10 Oct 2026: "a public room
 * with rfaqs on each and a general list"). Each entry becomes a room FAQ under its name's
 * id (`/rfaq wavecharge`), and the room intro lists them by category.
 * config/showdown-config.js (rpBuffsRoom) loads data/rp-buffs.json at startup.
 * The battle-mechanics lines come from rp-bot's hand-written section.
 */
const toID = s => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '');
const faqs = {};
// A forme with no line of its own answers with its base form's (/rfaq darmanitanzen).
const FAQ_ALIASES = { darmanitanzen: 'darmanitan' };
const lists = [];
function addList(title, lines, listed = true) {
	const names = [];
	for (const line of lines) {
		const head = line.match(/^• ((?:\*\*[^*]+\*\*(?:, )?)+)/);
		if (!head) continue;
		for (const [, name] of head[1].matchAll(/\*\*([^*]+)\*\*/g)) {
			let key = toID(name);
			if (!key) continue;
			// A name used twice (a Pokemon and a move) keeps both: the second gets its section's word.
			if (faqs[key]) key += toID(title.split(' ').pop()).slice(0, 8);
			faqs[key] = line.replace(/^• /, '');
			names.push([name, key]);
		}
	}
	lists.push({ title, names: listed ? names : [], count: names.length });
}
addList('New moves', newMoveLines);
// The room has room for it: a new move's FAQ names every Pokemon that learns it.
for (const [id, who] of Object.entries(learners)) {
	const m = Dex.moves.get(id);
	const key = toID(m.name);
	if (m.num < 0 && faqs[key] && who.length > 12) {
		faqs[key] = faqs[key].replace(/Learned by: \d+ Pokémon \(each listed under Pokémon\)\./, `Learned by (${who.length}): ${who.map(speciesName).sort().join(', ')}.`);
	}
}
for (const [alias, of] of Object.entries(FAQ_ALIASES)) if (!faqs[alias] && faqs[of]) faqs[alias] = faqs[of];
// The official moves among the RP TMs: who got each here.
addList('Official moves as RP TMs', [...new Set([...rpTms.filter(m => Dex.moves.get(m).num > 0), ...Object.keys(realTms)])].map(m => Dex.moves.get(m)).sort((a, b) => a.name.localeCompare(b.name)).map(m => {
	const who = [...new Set([...(rpTms.includes(m.id) ? learners[m.id] || [] : []), ...(realTms[m.id] || [])])].map(speciesName).sort();
	return `• **${m.name}** (${describeMove(m)}): ${shortOf('moves', m.id)} Given in RP to (${who.length}): ${who.join(', ')}.`;
}));
addList('New abilities', newAbilityLines);
addList('New items', newItemLines);
addList('Changed moves', mergedChangedMoves);
addList('Changed abilities', changedAbilityLines);
addList('Changed items', changedItemLines);
const mechanics = fs.readFileSync(path.join(GUIDES, 'rp-buffs-mechanics.md'), 'utf8').replace(/\r\n/g, '\n').split('\n').filter(l => /^• \*\*/.test(l));
addList('Battle mechanics', mechanics);
addList('New Pokémon & forms', newSpeciesLines);
addList('Pokémon changes', mergedSpecies, false);
const json = path.join(ROOT, 'data', 'rp-buffs.json');
fs.writeFileSync(json, JSON.stringify({ built: new Date().toISOString().slice(0, 10), lists, faqs }));
console.log(`${Object.keys(faqs).length} room FAQs -> ${json}`);
