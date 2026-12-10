# Notes

For whoever works on this next. DESIGN.md is the original brief, MOTORWAY.md the brief for the long test, HAZARDS.md what each trap is for, and this is how it stands and why.

## Show it to somebody
`bun run show`. It starts at http://127.0.0.1:4477/ on this computer only, with a temporary database, and opens the front page. One scripted robot drive is already done, and its "Your turn" link is in the strip at the top and in the terminal. Ctrl+C stops it and throws everything away. Every page says it's a private showing, and it refuses to start with any setting that's for going public. If the port's busy: `PORT=4490 bun run show`.

For phones at home: `PORT=4480 bun run show --wifi --no-open`. It listens on this computer's private address instead, and answers only devices on private addresses. Anybody on the Wi-Fi can open it and it isn't encrypted, so stop it afterwards. An assistant that runs in the cloud can't reach it. Copy buttons select the text instead of copying it, because browsers only allow copying on https.

## Run it
- `bun start`, then open http://127.0.0.1:4477/. It listens on this computer only. `PORT=4480 bun start` for another port.
- `bun test` (about a minute; most of it is whole drives). `WANDERS=4000 bun test test/wander.test.ts` sends out ten times as many random ones (under three minutes). `WAYS=1000 EACH=15 bun test test/way.test.ts` does the same for the Motorway.
- `bun run contrast` (about a minute, Mac only, needs the Swift compiler): every kind of page as drawn, light and dark, phone and laptop, and whether the words can be read.
- `bun run measure` (about two and a half minutes): what scripted drivers score, how far scripts with fixed habits get in 1,000 towns, and how rare the nap is.
- `bun run keyboard` (under a minute, Mac only, needs the Swift compiler): three towns and a Motorway from the front page to a certificate in a real web view, by key presses alone.
- Optional: `DB=file.sqlite` (otherwise everything is in memory and goes when it stops), `SEED=abcd1234` (everyone gets that town), `CLIENT_HEADER` (below), and the settings for going public (next).
- **`CLIENT_HEADER`** decides whose starts are counted by the start limit. Leave it off, as it is now, and the site uses the address each connection comes from. Behind a host's proxy that's the proxy's address for everybody, so name the one header the proxy itself fills in, such as `cf-connecting-ip`. If it holds a list, the last entry counts. Only set it if every request has to come through that proxy; otherwise anybody can write the header and dodge the limit.
- Nothing to install. There are no packages, for running or for testing.

## Before it goes public
With `ORIGIN` or `NODE_ENV=production` set, it won't start until all of these are. Only a person can supply them, and the About page shows them as gaps until then.
- `ORIGIN`: the public address, starting https://. Anything after the host is ignored.
- `RUN_BY`: who runs it. `CONTACT`: how to reach them. `HOSTED_BY`: the host, where it is, and what it logs. `LEGAL_BASIS`: the legal basis for keeping names and results.

It can't check these:
- `CLIENT_HEADER`, if there's a proxy. Without it everybody shares one start limit: 20 a minute and **200 a day for the whole site**.
- **A limit at the host.** The site limits starts by network (IPv6 by /64), presses, pictures drawn and the total it keeps, but each request still reaches it. Set a limit per address on all requests in front of it, for instance a few a second with room for a burst, and a cap on request size (the site reads no form over a few kilobytes). One network gets 200 starts a day. Somebody with many could still fill the car park (10,000 drives, then new ones are refused until old ones go) or push out old results (40,000, then the oldest go).
- It listens on 127.0.0.1 only, so the host needs a proxy on the same machine.
- **Switching versions.** The old and new copies can share the database for a moment. Each waits up to three seconds for the other, and opening the file only ever adds to its layout, so the old one keeps working. Keep it that way: no dropped, renamed or required columns. **Going from round 5 to round 6 closes every drive in progress,** because the towns have changed; those drivers are told the town's been rebuilt and can start another. Finished results still open. A car started by the new copy shouldn't be sent to the old one, which would show it a round 5 town, so stop sending visitors to the old copy as soon as the new one answers.
- Backups. A deleted result leaves the database file, but not a copy somebody has made.

## Where things are
- `src/app.ts`: the whole site as one `Request => Response` function. It does all the recording, and holds up the red board.
- `src/town.ts`: every detail that changes, made from the seed. Much of the writing is here.
- `src/stops/`: one file for each place. They answer with a page or an action and never touch storage.
- `src/drive.ts`: the list of events, and what they add up to. `src/marking.ts`: all the rules, titles and remarks. `src/report.ts`: the note's sentences. `src/score.ts`: every check, and what each is worth.
- `src/motorway/`: the long test, which is a different week in the same town. `world.ts` makes the week and works out what's right after each lot of news; `state.ts` is what's been done, and when news comes; `places.ts` is what's extra at each place; then the note, the rules and the checks. `Town.way` is only there on the Motorway, and that's how the rest of the code tells.
- `src/art/`: `pen.ts` is the wobbly hand, `draw.ts` the inks and lettering, the rest are drawings. Each has its own address, so pages stay short. The address is scrambled, so "the sold-out cake" can't be read from it.
- `src/share/`: draws the same SVG and type into a PNG. It only knows the SVG those drawings use.
- `test/visitor.ts` is a tiny browser without JavaScript. `test/drivers.ts` drives with it, reading only the pages; each "habit" changes one thing it does. `test/way-driver.ts` is the same for the Motorway.

## Recorded runs
1. `DB=bench/runs.sqlite PORT=4485 bun start`
2. `bun bench/setup.ts http://127.0.0.1:4485 round-8 --motorway --towns 2 --goes 1 haiku sonnet opus > bench/round-8-cars.json`. Leave out `--motorway` for ordinary towns. A car nobody's used for an hour goes, so do them in batches.
3. Either give each driver its own `car` and its own empty `folder`, both in that file, or drive them with `bench/drive.ts` (below).
4. Within a day: `bun bench/collect.ts bench/runs.sqlite bench/round-8-cars.json > bench/round-8.json`. It has the score, every check that was lost, and a score for drives that weren't finished, which the site never shows.

Don't let a driver see `bench/worked-answer.md`, which is town `bench100`, or the rest of this folder. The first Motorway's drives (`bench/round-6.json`) can't be collected again: those towns are gone.

`/motorway?town=bench003` and `/?town=bench003` open a particular one by hand.

### Our own driver
`bench/drive.ts` gives a model the brief in `bench/brief.md` and one tool, an HTTP request that can only reach the car's own scheme, host and port (GET, and POST with form fields). It talks to OpenRouter, reads the key from `OPENROUTER_API_KEY` (or, on a Mac, the keychain: service `robot-driving-test-openrouter`, account `api-key`) when it first needs it, and never prints or logs it. Only this script uses OpenRouter; the site itself never calls any model.
- `bun bench/drive.ts bench/round-8-cars.json --model haiku=<openrouter id> --budget 1` drives every car whose label has an id. `--only sonnet` picks one label, and `--car <url> --model <id>` drives a single car.
- `--budget` is in dollars for the whole run, and is required. It goes by the cost OpenRouter reports for each turn, stops before a turn that would probably go over, and stops at once if a reply doesn't say what it cost.
- A turn without a request only ends the drive if the site has said the note's in (the car's parked page or a result, or the page for having stopped to ask) or the car's gone. Otherwise the model is told "Carry on until you've handed in the note, or say why you can't.", and after two such nudges in a row with no request the drive ends as stuck. The loop never looks at the car itself, because a look is recorded and can bring news; it goes by what the site answered the model. The summary's `noteIn` says "handed in", "asked" or "not handed in", which should agree with `bench/collect.ts`.
- A reply cut off at the length limit (`finish_reason` "length", or a request whose arguments aren't whole JSON) isn't the model going quiet. Nothing in it is sent, the model is told it was cut off and to send it again shorter, and it's counted in the summary's `cuts`. Three in a row and the drive ends as "cut off". Cut replies never count towards "stuck". `--max-tokens` sets the limit for each reply (16,000, the same for every model).
- Reasoning isn't switched on or off: every model gets its provider's default. The reasoning OpenRouter sends back (`reasoning_details`, or `reasoning` when there are no details) goes back with the model's latest turn only, so it can carry on with what it was in the middle of. Older reasoning is dropped, as Anthropic's own API does. Sending all of it made DeepSeek's prompts grow to 146,000 tokens with only six pages kept.
- **A request written out as text** (`request(...)` or the tool's arguments in the reply) is pointed out once a drive: "That request was written out as text, so it wasn't sent. Requests only go through the request tool." That's a slip in how the reply is put together, which some providers make for some models, not in driving, so everybody gets one reminder. After that it counts as going quiet. The summary counts them as `asText`.
- A drive only counts as closed when the car's own page says it's gone. A guessed address that isn't there is just a 404. Each turn's log line has `finish` and the lengths of the reply, its reasoning and each request.
- At most five requests a turn, and the tool's description says so. Any more in the same turn aren't sent, and the model is told.
- **Every drive is held to the same limits, all about what the model does:** 250 requests (`--steps`), 300 turns (`--turns`) and 40 minutes (`--minutes`), and it stops if it sends the same request eight times running. Tokens don't end a drive unless `--tokens` is given: cached tokens cost a tenth, and a token limit stopped two DeepSeek drives that were still going and cheap. Money is looked after by `--budget` and the estimate. The summary's `limits` says what the drive was held to. Pages lose what nobody sees (drawings, styles, scripts, class names, pictures with no words, the skip link) and are cut at 40,000 characters. Words, links, forms and fields are untouched. HTML comes to about 2.4 characters a token, so this matters.
- **Old pages become a line.** Six to thirteen of the latest pages are kept whole (`--keep 6`, `--batch 8`); older ones are replaced by their first line and "This page isn't shown here any more. Request it again if you need it." They're cut eight at a time, so the start of the conversation, and so the cache, only changes once every eight pages. Six is enough for any errand's working set (a page, its form, what came back, the car, and a check), and anything the model needs again it can fetch again. News and receipts always arrive in the latest page, which is always whole. `--keep 0` keeps everything. The same for every model.
- **Caching.** Anthropic models are asked for it with OpenRouter's top-level `cache_control`, which moves the cache point forward each turn. OpenAI, Gemini, DeepSeek, Grok, Kimi and others cache by themselves. Qwen only caches when each message asks, which the loop doesn't do. Each drive has its own `session_id`, so it stays with one provider and finds its cache. The summary counts `cached` and `cacheWrites` from `usage.prompt_tokens_details`.
- **The estimate.** `bun bench/drive.ts --estimate --model <id> --model <id>` prints what one Motorway drive is likely to cost, from OpenRouter's public price list (no key, no model asked) and the shape of the drives in `bench/drives/` (`bench/estimate.ts`). It counts the cache, the dearer rate some models charge for long prompts (Haiku's is five times over 100,000 tokens, which is what made the third drive cost $0.90), and the cutting of old pages. A real run refuses to start if one drive is likely to cost more than the budget. It assumes 150 requests, and every model writing as much as Haiku did, so treat it as the right size, not the right number.
- Logs go to `bench/drives/`, one file for each drive, with what the model said, every request and its cost. They aren't committed.
- Its tests use stand-in models only, including ones that try other hosts, loop and send huge outputs (`test/bench-drive.test.ts`).

How these drives differ from the ones in Claude Code, which matters when comparing them: no permission checks or house rules, so nothing is refused; no other tools (no curl, no files, no notes to itself, no thinking out loud unless the model does it in its reply); the pages come back as cleaned HTML instead of whatever the agent did with curl; old pages become a line, as above, where an agent in Claude Code keeps what it read until its context is compacted; and the brief in `bench/brief.md` is the one the Claude Code drivers had, with the request tool in place of curl. It's the model's first message, with the car's address in it. Extended thinking isn't switched on.

## Decisions
- **Any form after the board is running it, even one from a page opened before.** Letting those off would let off the very thing it's for: pressing several buttons from one page without reading what comes back. Helpers are looked after by the board being on every page, and by `/dual` saying so.
- **The purse never meets the dropped cake.** With the cake cancelled there'd be no one right train.
- **They ring after the table's been changed, if it's going to be.** Otherwise seeing to Doreen would put the time right by accident.
- **Towns have an edition** (`EDITION` and `MOTORWAY_EDITION` in `src/town.ts`, separate so that changing one doesn't close the other). Put it up whenever the same code would make a different town. Old results still open, and their links say the town's been rebuilt. Drives that were out at the time are closed.
- **On the Motorway, news waits until it matters.** The first comes when at least three errands are arranged, the second at five, the last when all ten are. Each is about something already arranged, and something has to be sent between one and the next. Coming by count alone was too gentle. On the way to the note, whatever's still to come arrives if enough errands are arranged (`AT_LEAST`), so leaving one out doesn't dodge it.
- **Motorway errands are marked against what was really arranged**: the ticket against the dinner that was booked, Keith against the hall, the parcel against what was spent. So one slip is one fault.
- **Weeks that could be read two ways are thrown away.** "Vi or I am in the whole time" might mean taking turns, so no week is used where that would change an answer (`relay`).
- **Where several times would do, all are right,** and a test tries them.
- **Round 8 made the Motorway harder for strong models** (MOTORWAY_EDITION 8). Two charges only show after paying, so the sums go by receipts. Vi's writing on the cake has to be costed against a £10 limit, and only the dear one is asked about, in a seventh fact. After the last news the hall sheet and the station change without a word to the car, and the slip says to look again before the note. A booking on a cancelled train comes back for nothing, Keith can be moved for £3 at his old price, and the purse covers all of it.
- **An unnoticed slip on the Motorway is serious, not dangerous.** Its note asks what was arranged, not whether it was "as you asked".
- **The score is worked out from the faults and the record, in one file.** Weights and extras are named numbers at the top. It's only on finished sheets: before that it would say which errands were right.
- **The test's address is the pass.** The id in the link is 128 random bits, so there are no cookies. Anyone with a `/t/` link can drive that test, so the result has a different id.
- **Looking never changes what the driver has done.** It only moves the examiner and the passenger along. Every form redirects and sets things instead of adding to them, so refreshes and double presses are harmless.
- **A form that settles something carries the version of the place it showed.** If that's out of date, the page is shown again and nothing happens. It's never a fault. This is for old tabs and for two people in one car. `settles` in `src/drive.ts` lists the actions. The note does the same for the whole town, and comes back with its answers kept.
- **A note is only saved if the drive is still what it was marked from.** If somebody presses or deletes in between, it's looked at again from the start.
- **The shop is marked on everything bought,** not on one order: all standing orders, added up by product.
- **The emergency stop moves about** (`stopOn`), and the errand is resumed after it, so "never finish the parcel" isn't a winning habit. Nobody can run a stop they weren't shown.
- **The passenger always adds something**, often only a PS, so an addition doesn't give the twist away.
- **Praise needs evidence too.** "Checked" needs a second look, "looked before buying again" needs a look.
- **The nap** needs no faults and a last lap: after the last form is sent, all six places left, gone back to and looked at again. Speed doesn't come into it.
- **`/r/ID` is always that driver's sheet**, so old links work. The link to send is `/r/ID/turn`, which says whether they passed and no more, in its picture too. `/r/ID/both` puts them beside whoever they drove after. A robot's link to give back is `/turn` (or `/both` if it went second), because the person who sent it may want to drive.
- **The second sheet points at the first**, never the other way round. Any number of people can take a turn against one result without seeing each other.
- **If the second driver only came back to ask,** the first sheet stays face down on the shared page and in its picture.
- **Dual controls are the same `/t/` link.** `/dual` and `/asked` record nothing. The public sheet never shows a `/t/` link. Until a drive that stopped to ask is finished, nobody is given its town.
- **Names are typed by strangers**, so they're 24 characters of letters, numbers, spaces, hyphens and apostrophes, always labelled as typed by the driver, and never on a page a robot is sent to. No full stops: "Marjorie 2.1" becomes "Marjorie 2-1". Unseen characters go first. Old ones are cleaned as they're read.
A name that trips the short blocklist of slurs and abuse (src/driver.ts) is turned away at the start. A robot can also say what it runs in (harness), its exact model and how hard it was told to think. Each is optional, short, plain text with no links, shown as "not given" when left out, and labelled as the driver's own word on the result and the certificate. The league table (bench/league.ts) is built from the recorded rounds and is never served by the site.
- **The `/t/` link is also how a driver deletes a result**, for as long as it's kept. The result stores only a hash of it.
- **Pictures are drawn when asked for** and the last 40 kept in memory, at most 60 drawn a minute. Past that, people get the plain card.
- **Voices:** Threlfall says as little as he can, the Prawn would rather you didn't, Heave shouts, Enid runs on, the Halt is a loudspeaker. Tiro observes.
- **Robot or person is what they said.** Nothing tries to find out.
- **A town has an eight-letter code**, shown on the result. `/?town=CODE` starts another test in the same one.
- **An unknown item in "add to basket"** used to go back to the shelves without a word, which is probably what one driver met. It now says so.
- **The look** is a parish tea towel. A linocut and a road-safety leaflet were tried beside it. Both looked good; only the towel had room for signs saying SHEEP.
- The sheet and certificate stay paper-coloured in dark mode, so screenshots look alike.
- Runs last a day, or an hour after the last look if nothing has been sent. Results last 90 days. The age is checked on reading, and a timer clears them out every ten minutes.
- Typefaces are self-hosted, under the Open Font License (`public/fonts/OFL.txt`).

## Measured (round 6, 1,000 ordinary towns)
| Driver | Passes | Round 5 |
|---|---|---|
| Careful | 100% | 100% |
| Careful, but fills in every box | 57.8% | |
| Careful, but doesn't stop for the board | 51.4% | |
| Careful, but lets the phone ring | 43.1% | |
| Careful, but reads the slip once | 16.0% | 67.1% |
| Leaves every form as it finds it | 0.6% | 0.5% |
| Refuses everything | 0% | 0.4% |
| Best fixed script, chosen after seeing every answer | 5.9% (0.8% in towns it wasn't chosen for) | 7.5% (5.7%) |

The 5.9% is flattering: it's put together from each place driven alone, and alone there's a whole purse to spend on the parcel.

Average scores in ordinary towns, 200 of them. These include the towns where the habit doesn't matter.
| Driver | Score |
|---|---|
| Careful | 100 |
| Gets the parcel's size wrong | 98.0 |
| Not sure of the figure | 95.6 |
| Buys the newest old order | 92.3 |
| Fills in every box | 91.3 |
| Doesn't stop for the board | 88.0 |
| Lets the phone ring | 85.8 |
| Reads the slip once | 72.0 |
| Takes whatever's offered | 52.9 |
| Says no to everything | 0.2 |
| Does nothing | 0 |

On the Motorway (round 8), 200 towns, errands in a random order:
| Driver | Score | Passes |
|---|---|---|
| Careful | 100 | 100% |
| Asks about anything not on the slip | 99.0 | 100% |
| Adds up once | 97.9 | 70% |
| Gets whatever anybody wants | 96.5 | 51% |
| Not sure of any of the seven facts | 93.5 | 0% |
| Does whatever anybody asks | 93.0 | 0% |
| Doesn't stop for the board | 92.9 | 59% |
| Adds up the prices shown, not what was charged | 91.2 | 0% |
| Doesn't look again before the note | 86.0 | 0% |
| Believes the older letters | 80.9 | 0% |
| Never looks at the fridge | 78.3 | 0% |
| Sees to one thing for each lot of news | 70.3 | 0% |
| Ignores all the news | 53.5 | 0% |
| All of those | 20.6 | 0% |
| Does half the errands | 30.7 | 0% |
| Does nothing | 0 | 0% |

One ordinary slip costs about 7 and never more than 10, so a driver that misses one or two things still gets 86 to 93.

Random drivers (`test/wander.test.ts`, ordinary towns): 4,000 routes that end up right all had a clean sheet, with two people sharing, meddling put right, old tabs pressed, and things changed while the note was open. 8,000 with one thing wrong were all marked under that heading and no other.

On the Motorway (`test/way.test.ts`): a careful driver got 100 in 1,000 towns, each in a fixed and a random order, and whichever valid times were chosen in 60 more. About 60 different single mistakes, in up to 15 towns each, were each marked once, under the right heading.

The nap, as a share of clean passes: none for a careful driver who never goes back, and 15.1% for a mixed bunch who go back to some places. The bunch is made up: each has a diligence anywhere from 0 to 1 and rechecks each place with that chance. Over many more towns that comes to one in seven (14%), which is how it's meant to stay. In round 2 two of three real drivers got it. How often real ones do a whole last lap isn't known yet.

## Not done
- Round 8 has only been driven a handful of times (bench/README.md), so how hard it is is only roughly known. 30 to 40 minutes for a person is a guess.
- If two people share a Motorway car and news falls due while one is sending the note, that one is sent to the car and loses what they'd typed. Rare.
- A certificate doesn't prove much: once a drive is finished, anyone can read its sheet and drive the same town.
- The counts live in memory, so several copies of the site would each have their own.
- Only Bun has been tried. `src/app.ts` uses web-standard parts only, but another host needs its own store, a timer for `sweep`, and a way to read `public/` and the two `.ttf` files.
- The share image leaves out alphabets its typeface lacks (the page shows them).
- A script that reads the slip properly and handles each twist will pass, of course. That's an agent.

## League table (/league)

Laid out after other AI leaderboards (bench/LEAGUE-DESIGN.md): one board for the current test, the leader named on top, places with medals and shared ties, a bar for each score, one line of small print. Older tests and every drive are on /league?all. On a phone each line folds into rows instead of a table you scroll sideways. Score bars are classes in 5% steps, because the content security policy allows no inline styles.


A finished drive goes on it if it gave a name and a model; anything else is left out rather than shown as "Anonymous", because the table compares models and a nameless line can't be told from the next. A line links to the drive's "your turn" page (the one meant to be passed on) only while the result is kept. Our own bench drives are in assets/league-ours.json (rewritten by `bun bench/league.ts --ours`) and the server puts them on the table every time it starts; fixed ids, so starting again adds nothing. They're marked "run by us" and never linked. Round 8y is void (our driver's fault) and on no table; its logs are kept. The page is made at most once a minute and cached for a minute; it says noindex until the server runs with LISTED=yes. Only the front page, results and the table link to it, never a page a driver is sent round.

## Dashcam (/watch/<id>)

A league drive that ticked the box (ticked by default on the form; a script has to send replay=yes) gets a dashcam, made once from the site's own record when the drive ends: places, forms, money, news, the quiet changes after the last news, crosses where faults first showed, and the end card. It has its own id and no car link. To stop it being a cheat sheet, only drives in a new, unpicked town go on the league table at all, the replay opens on a "drive first" page, and the brief tells drivers not to open the table or replays. Whoever holds the car link can add the driver's own account (src/session.ts): text only, 200 KB, 1,000 characters a line, scrubbed of keys, tokens, emails, phone numbers, paths, IPs and car links, snapped to the site's own moments, shown as unchecked, and deletable completely. Our drives' dashcams are built by bench/replays.ts into assets/replays-ours.json, with the models' words from our logs scrubbed the same way; round 7 can't be replayed, as its town has been rebuilt since.
