# Camel Up • Second edition
[Play in your browser](https://pizzacatz.github.io/tidepack/)

Online play uses Cloudflare Workers and Turnstile. Pass & play works without it.

Choose Host online and enter the family password. Share only the invitation URL. Guests complete Turnstile and choose a name. Choose a character in the lobby. The game shuffles turn order and picks a random starter. The camel token marks each leg’s first player. Bookmark the room URL and reopen it in the same browser profile to reconnect. Use Seat backup to save your private code before changing devices. Open the invitation in the new browser and select Restore my seat. Keep the code private because it grants control of that seat. Other players can continue until an absent player's turn.

## Playing at the table

Choose Learn to play to try a guided race against a practice player who rolls each turn. On your turn, take a ticket above the track, tap the pyramid, select an empty space and choose a side, or play a card from your hand onto First or Last. Hover over any card, ticket or tile to see the original artwork enlarged. On touch screens, press and hold to preview, then release to dismiss. At six or more seats, use the handshake in your hand and select an available player to pair up. Player panels are arranged in turn order from left to right across two columns. Use Cancel or Escape before committing a selection.

Each new race shows the seven opening rolls. Skip setup jumps straight to the starting grid on your screen. Cheer and boo tiles show the direction of the extra hop. After the final bets, the champions share the spotlight and Score breakdown opens the detailed results.

Tap a stack to read its order. When stacks overlap, hover to separate them or tap a painted camel marker to keep them apart. Read each marker from bottom to top. Inspect lets you review a ticket without taking it. At leg end, larger winning payouts go first. Ties follow turn order starting with the leg starter. The remaining three camels flash together and everyone pays their combined losses at once. Pyramid and partnership earnings are credited before losses. Skip finishes the count on your screen. Open Scores to review past legs. Settings controls sound, reduced motion, reactions and privacy between local turns. In an online room everyone must vote to race again. Rooms created before the interface update have no receipts for earlier legs.

## Table options and playtesting

Choose Play on this device for pass and play or Control every seat. Both support 2–8 seats. Play against bots keeps your hand private while simulated players choose legal moves. Control every seat hands you each successive turn, including private choices. Bots use simple heuristics. Settings can enable piece labels, select the original scan, and reduce motion for faster tests. The board uses a generated patch of sand to cover the MR lettering. The default board uses an AI restoration of the supplied scan, which changes some illustrated details.

Open Table on the left for race controls, online invitations and seat backup. The host can restart with the same seats or end an unfinished game to return everyone to the lobby. Neither operation awards a winner. A normal race has no leg limit. Five dice settle one leg. A camel crossing in either direction immediately triggers the final settlement.

The camel artwork uses [Google Noto Emoji 2D U+1F42A](https://github.com/googlefonts/noto-emoji/blob/v2026-09-24-unicode18_0/2D/svg/emoji_u1f42a.svg) from the September 2026 release under [Apache 2.0](art/Apache-2.0.txt). The table recolors, outlines and mirrors the original paths. See [Google attribution](art/Noto-LICENSE.txt).

## Deployment
Use Workers Free. Set ORIGIN in wrangler.jsonc to the exact Pages origin. Create a managed Turnstile widget for that hostname. Run these commands from this directory using Node 22 or newer.

```sh
npx wrangler@4 login
npx wrangler@4 deploy
npx wrangler@4 secret put HOST_PASSWORD
npx wrangler@4 secret put TURNSTILE_SECRET
```

Use a long random family password. Enter secrets only at Wrangler prompts. Set SERVICE in config.js to the HTTPS Worker origin without a trailing slash and SITEKEY to the public widget key. Test with the configured origin before promoting to main. Run node test.cjs and node server.test.mjs for local tests. The latter stubs Siteverify.

One SQLite Durable Object coordinates 50 rooms for strict global limits. Rooms expire after 30 inactive days and daily cleanup removes stale data. IP rate counters are pruned on seat requests and daily cleanup. Verified seat requests allow 5 creations per hour and 20 join attempts per minute per IP. An additional approximate edge limit covers 60 HTTP requests per minute per IP. Authenticated sockets allow 10 messages per rolling second and 4096 bytes per message. Distributed traffic can still exhaust free quotas.

Each turn choose a leg ticket, roll, place or move a spectator tile, or spend a finish card. With six or more players you can form a partnership. Scoring automatically copies the best positive partner ticket. Stack order at setup is randomized. See the in-game rulebook for details.

Run locally with `python3 -m http.server`. Test the rules with `node test.cjs` and the room server with `node server.test.mjs`. For optional browser tests, install Playwright and Chromium with `npm install --no-save --package-lock=false playwright` and `npx playwright install chromium`. Run `node ui.test.cjs` to check the table across four viewport sizes. It also tests retrying a failed artwork load.

Original code GPL-3.0. PeerJS 1.5.5 under its bundled license. Artwork and rules from [Workshop mod 2871818405](https://steamcommunity.com/sharedfiles/filedetails/?id=2871818405) are excluded from the code license. Game by Steffen Bogen, illustrations by Chris Quilliams, © 2018 Plan B Games Europe GmbH. All third-party rights reserved.
