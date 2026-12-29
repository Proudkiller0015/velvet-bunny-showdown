# Velvet Bunny Showdown

A hosted **Pokémon Showdown** server with a bot living on it. Play it in any
format and it will build a legal team for that exact format and play you a real
game — by challenge, or straight off the ladder.

## Play

**https://velvet-bunny-showdown.onrender.com**

That opens the real Pokémon Showdown client — Smogon's own — pointed at this
server, so the news, the teambuilder and the whole interface are exactly as
usual. Pick a name at the top right; there is no password and no sign-up.

Two ways to get a battle:

- **Press Battle!** with a format chosen. The bot sits in the ladder queue, so
  it finds you, and the result is **rated** and counts on the server's ladder.
  The **Opponent** row above the button decides who that is: leave *House bot*
  ticked and pick a difficulty, or untick it for **players only** and wait for
  a real one.
- **Open the Lobby.** The panel at the top of the room lists every format as a
  button, with Easy / Normal / Hard / Champion alongside.

Random Battle needs no team of your own. For anything else, build one in the
Teambuilder first — the bot always brings its own legal team.

On Render's free tier the service sleeps after 15 minutes idle, so the first
visit after a quiet spell takes about a minute to wake.

### A second client, at `/play/`

`/play/` serves our own build of the client, which puts the bot panel on the
main menu next to the ladder button and is the only one that knows about
Samantha. Both clients sign people in the same way.

### Accounts

Accounts here are **real Pokémon Showdown accounts**, and this server runs no
account system of its own. Logging in works the way it does on the official
client: this server issues a challstr, Showdown's login server signs an
assertion binding that challstr to a userid, and this server checks the
signature against Showdown's public key. An assertion names one account and one
challstr, so it is worth nothing anywhere else.

- **Already have an account?** Log in with it. Nothing to re-register.
- **Don't want one?** Pick a name and play — the login server signs assertions
  for unregistered userids too, so you appear as an unregistered player exactly
  as you would on Showdown.
- **Registering** from either client is real registration on Pokémon Showdown.

Because a name now belongs to whoever owns it, ranks and avatars are granted to
accounts rather than to whoever typed the name first. A name nobody has
registered is still anybody's to take, so any name carrying rank should be a
registered one.

Where a password goes depends on which address you use:

- On the **psim.us** address the client is served by Showdown, so it asks its
  own origin and nothing to do with logging in touches this server.
- On **our own domain** the browser cannot reach them — Showdown's cross-domain
  handshake returns an empty page for hosts they do not route, and their login
  server sends no CORS headers — so `src/http-hooks.js` forwards that one
  request. A password typed there passes through this server on its way to
  Showdown. It is never stored or logged, but it does pass through.

The bot's own accounts are exempt: they are unregistered names accepted only
from the loopback address, so they work without passwords and cannot be claimed
from anywhere else. `PS_REAL_ACCOUNTS=0` turns the whole thing off and goes back
to any-name-no-proof, which is useful for local testing.

## What it does

**Brings a legal team to anything.** Every format Showdown ships — 283 of them,
from `gen9ou` through VGC regulations, Monotype, Little Cup, National Dex and
Other Metagames like Inheritance and Cross Evolution — gets a team the real
`TeamValidator` accepts. Checked by the test suite, not assumed.

**Uses real sets**, best source first: Smogon strategy-dex sets for the exact
format, then usage statistics for it, then Battle Factory and Random Battle
data, then movepool synthesis. Species are picked the same way, so `gen9ou`
produces an OU team rather than six legal strangers. Sets are kept coherent: no
setup moves on a Choice item, no status under an Assault Vest.

**Plays a real game.** Decisions come from actual damage calculations
(`@smogon/calc`), and on top of that:

- takes the KO, and prefers the one it lands first
- switches on matchup, charging the switch-in for the hit it will eat
- values each Pokémon by what it can still win — a 1 HP Choice Scarf cleaner is
  protected, a spent slow wall is spendable
- knows Trick Room inverts that, and that status or fainting removes it
- sets up only when the opponent is under enough pressure to leave
- Terastallizes for defence as well as offence, and never on a turn it dies anyway
- **guesses abilities properly**: an unrevealed ability is every ability the
  species could have, weighted by usage — and the battle narrows it. A move that
  lands rules out everything that would have absorbed it; one that bounces off
  identifies what did; a Knock Off that fails to take an item is Sticky Hold.

## Difficulty

The **Opponent** row on the search form, the Lobby panel, a PM to the bot, or
`/bot <level>` in any chat - all four set the same thing:

| level | plays like |
| --- | --- |
| `easy` | misplays often; a good place to learn a format |
| `normal` | clicks the strongest attack, no tricks |
| `hard` | plays the matchup: switches, sets up, values its win condition |
| `champion` | as above, and counts the speed tiers before committing |
| `stockfish` | **experimental** — adds a one-turn search, tuned by self-play |

Measured over 60 games each: `normal` beats `easy` 73%, `hard` beats `normal`
70%, and `stockfish` beats `champion` 60%.

**Which rungs are queued depends on the format.** A queue is an account and a
socket, and this host is short of memory, so the two Random Battles carry the
whole ladder while the team formats carry the middle of it - nobody is learning
a tier against Easy, and Stockfish thinks longest for the smallest difference.
The table is `LADDER` in `src/ladder-defaults.js`:

| format | rungs |
| --- | --- |
| Random Battle | easy, normal, hard, champion, stockfish |
| RP Random Battle | easy, normal, hard, champion, stockfish |
| RP Battle | normal, hard, champion |
| RP OU | normal, hard |

Every other format is still playable against the bot - challenge it directly,
or use the Lobby panel - it simply has nobody sitting in that queue.

## Training

Training runs on a PC, not on the server — 512MB and a disk wiped on every
restart is the wrong place to learn anything.

```bash
npm run train -- --games 60 --generations 10 --format gen9ou
```

It plays candidate weightings against champion, keeps only what beats the
incumbent by more than the noise band, and writes `data/brain.json`. Commit and
deploy that file to put it on the server; the boot log says which brain it has.

Be suspicious of a single good sample: a run that accepted a change at 73%
re-measured at 60% over fresh games, which is why the acceptance test is
deliberately conservative.

### Learning from real games

Self-play only ever teaches the bot about itself. These three read games played
by people who are actually good, from the public replay site:

```bash
node scripts/mine-replays.js        # 500 per format, plus named players
node scripts/learn-playbook.js      # what they do, and when
node scripts/learn-teams.js         # what they bring, and with what
```

`sort=rating` is what makes it worth doing — ten pages of Gen 9 OU is still
1980+, and Random Battle is 2400+ the whole way down. Random Battle is mined
separately on purpose: with no team preview it is a different game, and a policy
fitted to OU would be wrong there in a way that averages out to looking fine.

The logs are kept **outside** the repository (`../reference/replays`, gzipped,
~50MB for 11,839 games); only `data/playbook.json` and `data/mined-teams.json`
are committed. A log records what happened, not what was chosen, so the
reconstruction is the delicate part — a switch after a faint is a replacement,
a switch from Roar is nobody's choice, and U-turn is one decision that looks
like two.

### Scoring what nobody has played

The Z-A Megas have no usage statistics and no tier, because no ladder has ever
run them. `src/paper-strength.js` reads the sheet instead — the better attacking
stat rather than a base stat total, speed against the tiers people build around,
bulk as HP × defence, typing both ways, a short ability list.

```bash
node scripts/check-strength.js      # against tiers we already know
node scripts/build-za-tiers.js      # -> data/velvet/za-tiers.json
```

It is checked the only way it can be: every *known* tier's median should land in
its own band. It promotes rather than re-tiers — used as a maximum it put 42 of
98 Megas in Ubers, which is not a tiering decision.

## Running it

```bash
npm install          # also puts the config, client and avatars in place
npm start            # server + bot on $PORT (default 8000)
```

| variable | default | meaning |
| --- | --- | --- |
| `PORT` | `8000` | port the server binds |
| `PS_BOT_NAME` | `Velvet Bunny` | the bot's display name |
| `PS_DIFFICULTY` | `hard` | difficulty before a player picks one |
| `PS_OWNERS` | `Unseen Face,SlimeQueenSamantha` | promoted to owner on sight |
| `PS_LADDER_FORMATS` | see `src/ladder-defaults.js` | which formats the bot queues for, overriding the table there |
| `PS_LADDER_DIFFICULTIES` | per format | which rungs queue, overriding the table there |
| `PS_LADDER` | — | set to `0` to keep the bot off the ladder |
| `PS_FORMAT_CACHE` | `8` | format contexts held in memory |
| `PS_BRAIN` | `data/brain.json` | trained search weights |
| `PS_CACHE_DIR` | `./cache` | where Smogon set data is cached |
| `PS_NO_BOT` | — | set to `1` to run the server with no bot |
| `PS_DEBUG` | — | set to `1` to log every protocol line |

### Deploying

`render.yaml` is a blueprint for Render. **Auto-deploy is off on purpose**: every
push used to restart the server and disconnect whoever was mid-battle. Deploy
manually from the dashboard when nobody is playing.

Memory is the live constraint on the free tier — 512MB, against a ~234MB live
heap. `NODE_OPTIONS=--max-old-space-size=400` is set in the blueprint. If it ever
dies with exit 137, the next cuts are the format cache down to 4, and
lazy-loading the damage calculator.

## RP encounters

Battles for the **Poke-p Revamp** Pokémon RP on Discord. Players never challenge
anyone for these: they type `!encounter` on Discord, and a wild Pokémon or a
trainer challenges them here, in the **Roleplay** room (`/roleplay`), whose
introduction is the whole beginner tutorial. The lobby is untouched.

- **`src/encounters.js`**: what turns up. Badge *count* (gyms have no order)
  decides how strong a line may be, stronger lines get rarer instead of
  impossible, and the level cap sets levels. Evolution lines come together, at
  the stage a level allows. Starters, pseudo-legendaries, Ultra Beasts and
  Paradox Pokémon are the rarest finds; legendaries and mythicals never appear.
  Trainers come from 53 classes with real Showdown avatars, a random name and
  a team weighted to their type. Sometimes it's a double battle. Also the ball
  multipliers, the (deliberately generous) catch formula and shiny odds.
- **`src/encounter-tables/kagura.js`**: every map place and route - its types,
  the species that define it, its rare surprises, which Discord channels have
  wild Pokémon, and which trainer classes are met there.
- **`src/rp-server.js`**: the `/rp/encounter` endpoint. Requests must be signed
  by the Discord bot's ed25519 key; this repo holds only the public half
  (`config/rp-encounter-key.pub.pem`). Also `/rp/result/<id>` and the replay
  feed `/rp/finished`.
- **`src/rp-bot.js`**: the RP Guide account, and a short-lived connection per
  encounter named for what it is ("Wild Pidgey", "Hiker Bob").
- **Formats**: `[Gen 9] RP Battle (Wild Encounter)`, `(Wild Doubles)` and
  `(Doubles)`. The bracketed names mean the client files them under RP Battle,
  so one RP team works for everything. Catching is part of the wild formats:
  `/throwball` (the buttons in the battle chat) checks the character's bag, the
  throw happens inside the simulator, and replays show every wobble.
  `[Gen 9] RP Custom Game` is the anything-goes one (hackmons, illegal
  Pokémon): challenge only, never an encounter, and the Discord bot gives its
  PvP replays no EXP.
- **Healing items** work in every RP battle: encounters use the encounter's bag,
  RP Battle / RP Doubles between players use the bag table the Discord bot pushes
  to `POST /rp/bags` (NPC characters get 5 of each), and RP Custom Game is
  unlimited. The replay feed carries each side's `itemsUsed` so Discord takes them off.
- **Friendlies are left alone**: an RP Battle between two players is only checked
  and locked when both agreed to it on Discord with `!pvp`. The bot pushes those
  agreed pairs as `matches` with the bag table, and `isAgreed` in `src/rp-server.js`
  decides. Without one the battle is a friendly: no box check, no gimmick lock, a
  note saying it counts for nothing, and no EXP on the Discord side either. NPC
  battles are sanctioned the same way, by `!trainerbattle`.
- **The tutorial**: `/tutorial` (anyone, even guests) or `!tutorial` on Discord starts
  `[Gen 9] RP Tutorial`, which hands out both teams (Lv. 5 Pikachu vs a wild Rattata)
  with 1 Potion and 1 Poke Ball. Nothing is recorded and no replay reaches the feed.
- **Teambuilder search**: typing `awakened` lists the Pokémon with one of our
  signature abilities or moves, `signature` every Pokémon with a signature move
  (`installAwakenedSearch` in `client/js/velvet-data.js`, lists from
  `scripts/build-buffs.js` and `velvet-signatures.js`).

---

## Tests

```bash
npm test                 # teams for every format, AI behaviour, AI vs random
npm run test:teams       # build and validate a team for all 283 formats
npm run test:behaviour   # the specific judgements: setup, tempo, Tera, abilities
npm run test:calc        # the damage calculators against real battles, roll for roll
npm run test:ai          # AI vs random-legal-choice in the real simulator
npm run test:difficulty  # each rung of the ladder against the one below
npm run test:lobby       # the lobby panel, locally or against a live server
npm run test:live        # boot, log in, challenge, play it out
npm run test:remote -- wss://host/showdown/websocket   # the same, deployed
npm run ablate -- '{"switching":true}' '{"switching":false}' 60
node test/catching.test.js        # the wild formats: throwing, catching, doubles, refusals
node test/rp-encounter.test.js    # an encounter end to end against a running server (see the file header)
```

`test/ablation.js` plays two configurations against each other so a change is
judged on results. It prints a confidence interval, because at 40 games most
differences are noise.

**A deploy is only verified by `test:remote`.** Local tests say nothing about
whether the hosted thing booted, the bot logged in, or the host allows sockets.

## Layout

```
src/teambuilder.js   legal team generation for any format
src/ai.js            damage-calc decisions, difficulty, tempo, ability inference
src/search.js        one-turn search, weights the trainer tunes
src/brain.js         loads data/brain.json
src/battle.js        battle state tracked from the public protocol
src/bot.js           the Showdown client: login, challenges, difficulty, play
src/ladder.js        one queue per format, so Battle! finds the bot
src/index.js         boots the server, then the bot, the queues and the RP bot
src/encounters.js    RP encounters: rolls, trainer classes, catching maths
src/encounter-tables/ per-region encounter tables (kagura.js)
src/rp-server.js     the signed encounter endpoint, results and replay feed
src/rp-bot.js        the RP Guide and its per-encounter opponents
client/              our build of the Showdown client, served at /play/
client/calc.html     the damage calculator, with RP and the fan games by the server's own rules: docs/calculators.md
client-build/        scripts that produce it, and why each patch is needed
server-static/       the stock root page, restored on every boot
avatars/             custom avatars, copied into the package config
config/              Showdown config, copied into the package before boot
```

## Notes and limits

- Unknown opponent *sets* are assumed neutral-natured and evenly invested, which
  under-rates them slightly; the switch rule is trigger-happy to compensate.
- `stockfish` search replaced the heuristic outright in its first form and
  measured **worse** (40%). It blends with it now. Search is not free strength.
- `node_modules` survives between deploys on Render, so anything written into the
  package has to be rewritten on every boot rather than assumed intact — an
  overwrite of its `index.html` outlived the change that stopped doing it, and
  kept the root serving the wrong client.
- Not affiliated with Nintendo, Game Freak, The Pokémon Company or Smogon.
  Pokémon Showdown is AGPLv3; this project is MIT and depends on it.

## Credits

- Damage calculators: Pokémon Showdown's by Honko and others (MIT), Showdex by doshidak and camdawgboi (AGPL-3.0). See
  `docs/calculators.md`.
- Fangames formats: Aevian forms, Giga formes and the Crests from Pokémon Rejuvenation (Jan and the
  Rejuvenation team); data and sprites from what the Dawn / Chromatic
  server has public, with its owner's OK. Florges-Reborn is from Pokémon Reborn.
- Fangames: Infinity: Pokémon from Pokémon Infinity (Atomic Reactor and the Pokémon Infinity team), its
  mechanics ported from Pokéathlon's Showdown (github.com/pokeathlon/pokemon-showdown, MIT).
- Fangames: Digimon: Bandai's Digimon (Akiyoshi Hongo, WiZ), as Pokemon by the Pokémon Infinity team; moving
  sprites and cries from Dawn's public sprite repository (Let's Go Digimon: Ashley the Pikachu and
  contributors), Flymon, Okuwamon and Wizardmon from Wikimon.
- Fangames: Uranium: Pokémon Uranium by ~JV~, Involuntary-Twitch and the Uranium team. The sprites the
  Dawn / Chromatic server does not have, and the real back sprites, are from the
  [Pokémon Uranium Wiki](https://pokemon-uranium.fandom.com) (CC BY-SA). Abilities, moves and weathers
  ported from [Pokéathlon's Showdown server](https://github.com/pokeathlon/pokemon-showdown), MIT:
  `data/velvet/partner-licenses.txt`.
- Fangames: Insurgence: the Delta, armored and primal forms and more Megas of Pokémon Insurgence (thesuzerain
  and the Insurgence team); data and sprites from what the Dawn / Chromatic server has public, the pictures
  it lacks from the [Insurgence wiki](https://wiki.p-insurgence.com), and parts of the mechanics ported from
  Pokéathlon's Showdown server, MIT.
- Fangames: Project Untamed: the Pokémon of the Mazah region from Project Untamed (the Project Untamed team).
  The code is ours, written from the game's descriptions and behaviour.
- Fangames: Vega: Pokémon from the FireRed hacks Pokémon Altair, Sirius and Vega (the Pokémon Vega Team; in English
  by Dr. Akimbo and others); data and sprites from what Dawn has public, 17 pictures and what some moves do from
  the Pokémon Vega Wiki.
- Fangames: Xenoverse: Pokémon Xenoverse by Team WEEDle. The sprites are Dawn's copies, 41 of them from
  the [Pokémon Xenoverse Wiki](https://pokemon-xenoverse.fandom.com) (CC BY-SA), and those of seven
  Pokémon from the game itself. Abilities, moves and Acid Rain are written here from Dawn's public
  descriptions and the game's own data.
- Fangames: Radical Red: Pokémon Radical Red by soupercell, koala4 and their team. The sprites the
  Dawn / Chromatic server does not have are from the
  [Radical Red Pokédex](https://github.com/JwowSquared/Radical-Red-Pokedex).
- Fangames: Blazing Emerald: Pokémon Blazing Emerald by Struedelmuffin. The sprites the Dawn / Chromatic
  server does not have are from [tpp-progress](https://github.com/thatswhatyouget/tpp-progress), MIT.
- Fangames: Daybreak: Pokémon Daybreak by Mizzy and its team. The sprites the Dawn / Chromatic server does not
  have are from the [Pokémon Daybreak Wiki](https://pokemon-daybreak.fandom.com) (CC BY-SA), which also says
  what its moves do.
- Fangames: Espionage: data and pictures from what the Dawn / Chromatic server has public, with its owner's OK.
- Fangames: Sanctified: the Pokémon of the Spiral Sanctum, by the Spiral server's Sanctified project. Data and sprites
  from what Dawn has public; the code is ours, written from its descriptions.
- Fangames: Misc: made by the Dawn / Chromatic server for formats of its own. Meta Knight is Nintendo's and
  HAL Laboratory's (Masahiro Sakurai). Greendon's sprite is Dawn's, Yellogre's is Pokémon Showdown's Kyogre
  in yellow, and Calyrex-Snail and Meta Knight-Brawl have none of their own.
- Fangames, "[Gen 6] Infinity OU" and the like: each fan game's own format, with what the game changes in official Pokémon: the games' makers as
  above, tiers and rules from what the Dawn / Chromatic server has public. The changes, movepools and (but for
  Infinity) tiers of Infinity, Insurgence and Uranium are from Pokéathlon's Showdown server, MIT:
  `data/velvet/partner-licenses.txt`; Blazing Emerald's from the game's public spreadsheet by TheWiserLemon and its
  Fandom wiki.
- Fangames: Fields: the Fields of the Chromatic League (Dawn), from its public Field Manual; the idea and many of
  the effects are from Pokémon Reborn and Pokémon Rejuvenation. The pictures of the fields, of Uranium's,
  Insurgence's, Xenoverse's and Blazing Emerald's weathers and of Livewire (an electric spike "by the folks
  who make Rejuvenation") are from [Dawn's public client](https://github.com/Volco/Server-Client), AGPL-3.0
  (`data/velvet/partner-licenses.txt`), and from the Pokémon Reborn and Pokémon Rejuvenation teams.
- Fangames, Rebalanced, Rebalanced Classic and GPT: rulesets with changed official Pokémon by the Dawn / Chromatic
  server's community; stats, tiers and movepools from what it has public, Rebalanced's from its public list of
  changes too. The code is ours; New Moon in GPT is Pokémon Insurgence's.
