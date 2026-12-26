# Golf

Six-card golf against the computer, for desktop and phone browsers. No build step or runtime dependencies.

Play at <https://pkahly.github.io/golf-web/>. To install it on a phone, open that page and choose:

- Android (Chrome): menu, then **Add to Home screen** or **Install app**
- iPhone (Safari): Share, then **Add to Home Screen**

```sh
npm start   # serve on http://localhost:8000
npm test    # engine, computer-player and browser tests
```

The browser tests use Playwright. Set it up once with `npm install && npx playwright install chromium`.

After changing `style.css` or `src/`, run `npm run stamp`. It updates the version in the asset URLs so browsers never mix cached files from different releases.

After changing `assets/icons/icon.svg`, run `npm run icons` to render the PNG sizes.

- `src/game.js`: rules and game state
- `src/ai.js`: computer player
- `src/ui.js`: browser interface

URL options for testing: `?seed=5` fixes the shuffles, `?delay=20` sets the computer's pause in milliseconds.

Card art: Adrian Kennard, CC0. See [assets/cards/SOURCE.md](assets/cards/SOURCE.md).
