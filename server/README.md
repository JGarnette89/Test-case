# The shared highway (the two-phone proof)

One road, one lot of traffic, real people. On its own branch only, never merged into the live game.

- `src/together/room.js` is the road: it steps the game's traffic once for everybody. `src/together/client.js` is the phone's half, `main.js` the page (`together.html`), `overlay.js` what it adds to the screen.
- `server/live.js` puts the road on connections. `node.mjs` runs it on any computer with Node, `worker.js` on Cloudflare.
- `node tools/verify-together.mjs` holds it: two bot drivers over bad lines.

## Try it at home

    npm run build
    node server/node.mjs 8787 dist

Open `http://<this computer>:8787/` on two phones on the same wifi. `--late 60 --uneven 40` makes the line bad on purpose.

## On Cloudflare, from a phone

1. Open a free account at dash.cloudflare.com.
2. Workers & Pages, Create application, GitHub, and pick this repository (only this one, when GitHub asks which).
3. Name it exactly `shared-highway`: it has to match `wrangler.jsonc`.
4. Build command `npm run build`, deploy command `npx wrangler deploy`, Git branch `two-phones`.
5. Save and Deploy. The address ending in workers.dev is the one to open on both phones.

If the form shows no branch to pick, it builds `main`, which has no settings for Cloudflare, so Cloudflare opens a pull request that adds some. Close it, don't merge it. Then Settings, Build, Branch control: pick `two-phones`, and the next push to the branch puts the proof up. [D: Cloudflare's own pages on builds, branches and automatic pull requests, read Dec 27; not tried on a real account]

The free plan covers the proof: about 13 hours a day of two people driving, by its limit of 100,000 requests (20 messages to a phone's second, 20 of them to a request) [D]. Nothing is stored: no names, no scores.
