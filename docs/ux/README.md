# Camel Up • Playing at the table
Experience audit · 13 December 2026 · build a1019af

**The board shows where things are, but the form is where play happens.** A player looks at a camel, translates its position into a number, finds that number in a list, then looks back at the board to see what happened. Make the physical components carry the choices and let the interface explain consequences.

![Four-player opening turn. The tents have no tickets and the pyramid space contains a rank indicator.](board1366.jpg)

### Evidence and scope

I inspected the browser client, scoring engine and Worker. I ran local Chromium sessions with two, four and eight seats. I placed a tile, played a finish card, took a ticket, then advanced rolls through settlement and the finish using the game's action handler. The online assessment comes from code inspection. These are heuristic findings, not a live group study, a screen-reader certification or a comparison with a specific licensed implementation. The desktop image is a full-page capture, including material below the fold.

The [Board Game Arena Studio guidelines](https://en.doc.boardgamearena.com/BGA_Studio_Guidelines) are especially relevant in sections A.1–A.3 and D. They place component actions on the component, reserve the action bar for context and limited controls, and use movement and history to explain changes. Apply those principles without reproducing the site's navigation or branding.

| Viewport and seats | Page height on first turn | Both menus open | Bottom of closed finish control |
|---|---:|---:|---:|
| [1366 × 768 · 4](board1366.jpg) | 903 | 1193 | 513 |
| [1024 × 768 · 8](board1024.jpg) | 1235 | 1525 | 513 |
| [390 × 844 · 4](menu390.jpg) | 1334 | 1624 | 964 |
| [360 × 740 · 2](board360.jpg) | 1251 | 1541 | 951 |

Measurements in CSS pixels from the top of the page with short names. Secondary history can scroll. The problem is hiding a legal choice, or forcing someone to scroll away from the position they need to evaluate. The eight-seat tablet view also adds seven partnership buttons.

## 1 · Rebuild the turn around the board

Keep the painted track, automatic legality checks and server authority. Give each visible object one predictable job. On desktop place a compact turn prompt above the play area, the board in the center, public player mats along the side and your hand below. Preserve the same layout during other players' turns. On phones recompose the artwork into a wide race track with the ticket supply above and hand below. Shrinking the full illustration makes the targets too small.

| Decision | Current friction | Proposed interaction and feedback |
|---|---|---|
| Roll | A green button is detached from the pyramid space. A line of text lists remaining dice. | Tap a flat illustrated pyramid in its socket. Reveal one die, move the affected stack, park the die in a tent and slide a pyramid ticket to the actor. Show that its 1 EP is paid at leg end. |
| Take a ticket | Five similar buttons repeat the painted tents. Only the active player sees supply. | Put the top value and remaining count on each tent. Tap the ticket to take it. Reveal the next price and move the claimed ticket to its owner. Keep sold-out slots in place. |
| Place a spectator | The player translates board geography into a dropdown. A small numbered badge replaces the space number. | Tap a vacant space to preview a tile. Offer Cheer and Boo next to it with Cancel. Alternatively select the tile first to illuminate all legal spaces. Preserve the printed number. Show the owner, direction and landing rule. |
| Bet on the finish | Ten repeated winner/loser controls. A single tap commits an irreversible private choice. | Select a card from your hand, then tap the winner or loser pile. Allow cancellation before the destination tap. Only a card back travels publicly. Keep both pile sizes visible. |
| Partner | Up to seven extra buttons crowd the panel. | At six or more seats, select the handshake token. Highlight eligible portraits. Show the pair and explain which ticket is copied at settlement. |
| Inspect | Players have to consult a scanned PDF or infer the rule. | Tap any stack to read top-to-bottom order and direction. Provide a separate inspect affordance for actionable components, accessible by keyboard and touch. Never spend a turn to read a rule. |

### Example turn

“Alex · Choose one action” stays in view. Alex taps space 5. A translucent tile appears and the prompt changes to “Space 5 · Choose a side.” Cheer previews an extra step in the moving camel's direction and landing on top. Boo previews a step back and placement underneath. Cancel restores the unmodified table. Alex taps Cheer. The tile settles, Alex's portrait marks ownership and the prompt switches to Sam. Sam rolls. Blue carries Red from 2 onto 5, then to 6. Alex's coin total ticks up. Sam takes a pyramid ticket. The history records the same sequence in one entry.

**Test for success** — A new player can complete each ordinary action in one or two deliberate taps after identifying the component. No scrolling to choose a destination, hover requirement, mandatory drag or confirmation after every move. Keep optional precise text controls available for accessibility.

## 2 · Make a race legible

1. **Show motion and cause.** The current renderer replaces the board on each snapshot. A roll log names the camel and destination but omits the person rolling, origin and passengers. Capture the old and new stack, die face, tile stop, final insertion and awards. Animate the affected group as a rigid 2D stack. Use about half a second for a simple movement, with a short separate beat for a tile trigger. Allow skip, faster playback and reduced motion with static origin and destination marks.
2. **Make rank readable.** A row of tiny dots occupies the pyramid space. The heading “Standings” mixes race order with player money and seat numbers. Give the leading camel a small flag. Use a separate ordered race strip with five color names or distinct symbols. Label seats as seats. Mark the start line, clockwise direction and the two reverse-running camels. Use matching symbols on dice, tickets and cards. Preserve a visible outline on white and yellow pieces.
3. **Protect crowded spaces.** The opening desktop capture already shows a tall stack reaching into the ticket area. Reserve a compact stack footprint, fan large stacks on inspection and test all seven camels on one space. Keep adjacent targets accessible. At the finish show the actual crossing path instead of moving the group to the ticket area.
4. **Keep the table useful while waiting.** Today the whole action block disappears off-turn. Keep remaining dice, stocks, pile counts, your own prior private bets, partner state and player holdings inspectable. Highlight the active portrait and show the most recent action. Offer an opt-in turn chime and a tab-title cue. Do not send private card identities to other clients.
5. **Explain settlement.** The fifth die immediately resets supplies. The log records the first two racers and omits the arithmetic. Pause visually for a skippable leg receipt showing each seat's opening cash, tile income, roll tickets, ticket gains/losses, partnership bonus, zero floor and closing cash. Leave the receipt in history. Explain why top-of-stack wins ties. Reveal final wagers in submission order per pile and show the payout ladder. The finish currently has a winner heading and zero buttons. Add ranked totals, shared victories, rematch with the same group and exit.

## 3 · Remove friction around the game

| Stage | Failure seen or inferred | Remedy |
|---|---|---|
| Arrival | An empty board sits beside credential fields. The local option shares the host form. | Lead with Host, Join by invitation and Practice. Reveal the password and verification only on the relevant path. Give invited guests one name field. Use a three-step interactive practice turn for rules teaching. |
| Lobby | Seat numbers and a youngest-player dropdown provide little sense of presence. A disconnected seat can be included at start. | Show portraits in turn order, mark connection status, move a first-player marker by tapping a portrait and warn about absent seats. Allow the host to clear vacant lobby seats. |
| Pass and play | Control changes instantly. The next player's remaining cards can expose private information. | Add an optional privacy curtain before showing a hand. Keep the public table visible. |
| Network delay | No pending state after sending. A stale revision is silently ignored. Presence changes rebuild the panel and can close a selection. | Lock committed actions until acknowledged. Preserve inspection and preview across unrelated updates. Explain rejected moves and resync. Never replay a committed bet after reconnect. |
| Lost seat | A seat is tied to local storage. A lost profile can strand everyone on that player's turn. The invitation disappears from the interface once play starts. | Separate a shareable room link from a revocable private recovery credential. Offer reconnect, a saved-room list and a mutually agreed way to retire a lost seat. Never grant control from the room link alone. |
| Social play | The log is the only way to react to a surprising move outside voice chat. | After core play works, add optional rate-limited reactions and temporary board pings with mute. Avoid obscuring stacks. |

## 4 · Accessible play is part of the board design

- Use native buttons positioned over the artwork, named with the component, value and effect. Supply a keyboard path for every choice, visible focus, Escape to cancel and focus restoration after updates. Do not erase focused controls on every server message.
- Announce the actor, roll, result and next turn through a concise live region. Offer a structured text view of positions and stack order. Name inputs with persistent labels. Pair colors with shapes or letters.
- Aim for 44 × 44 CSS pixels on touch devices. Check the [WCAG 2.2 target-size minimum and exceptions](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) separately. Enlarge a crowded track region for precise selection. Test at 200% zoom, in grayscale, with reduced motion and keyboard only.
- Give short contextual rules on the object. For example, a 5 ticket earns 5 for first, 1 for second and costs 1 otherwise. Keep the PDF available for deeper questions.

## 5 · Delivery order and release checks

**First playable milestone:** Build one complete leg with the pyramid, five ticket piles, spectator placement, private finish cards and settlement. Include the mobile layout and accessible controls from day one. Keep the existing rules engine. Add structured, redacted action results to the Worker alongside authoritative snapshots. Key events by revision, apply each once and show the latest position immediately on a fresh join. Preserve existing secrecy tests.

**Second milestone:** Add partnership portraits, final reveal, rematch, onboarding and seat recovery. Exercise eight long names, all tickets depleted for one color, reverse movement onto both tile sides, a fifth-roll finish, ties, duplicate sends, two tabs and disconnection mid-animation.

**Validate with people before polish:** Run a silent first-turn test with five newcomers across phones and laptops. Ask them to point to the leader, identify whose turn it is, choose a ticket, place a tile and explain a stack movement. Then ask each player to reconcile their leg payout and find their previous private choice. Target four of five completing each task without coaching and zero accidental wagers. These are proposed targets, not measured results. Run a separate remote game with real Turnstile, two networks and a returning player. Verify no private information appears on another seat or in the public log.

Defer decorative effects, elaborate sound, chat and new themes until the first leg passes. The most telling test is whether a person naturally reaches for a game piece on their first turn.
