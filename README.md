# Frem2 Chess Game: Still in development :)

This template should help get you started developing with Vue 3 in Vite. The template uses Vue 3 `<script setup>` SFCs, check out the [script setup docs](https://v3.vuejs.org/api/sfc-script-setup.html#sfc-script-setup) to learn more.

Learn more about IDE Support for Vue in the [Vue Docs Scaling up Guide](https://vuejs.org/guide/scaling-up/tooling.html#ide-support).

## Move pattern analysis

Log in and select **My Patterns** to analyze saved games. The report groups up to the
100 most recent games into common openings, counts checks and captures, scans up to
500 recent positions for forks and pins.

The backend issues a 12-hour signed session token after login or registration to
authorize the private analysis endpoint. Set `SESSION_SECRET` to a strong random
value in the backend environment; if omitted, a temporary key is generated and
sessions become invalid when the backend restarts.

During play, the pirate cat quietly checks each proposed move before it is
applied. It only interrupts when a short Stockfish search estimates that the
move gives up at least 2 pawns or misses a forced mate; ordinary moves go
through without confirmation. For a critical move, choose **Play anyway** or
**Choose another move**. **Hint history** shows the cat's messages for the
current game and clears when a new game starts. No hint data is saved to the
database.
