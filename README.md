# Golf

Six-card golf against the computer, for desktop and phone browsers. No build step or dependencies.

```sh
npm start   # serve on http://localhost:8000
npm test    # engine and computer-player tests
```

- `src/game.js`: rules and game state
- `src/ai.js`: computer player
- `src/ui.js`: browser interface

URL options for testing: `?seed=5` fixes the shuffles, `?delay=20` sets the computer's pause in milliseconds.

Card art: Adrian Kennard, CC0. See [assets/cards/SOURCE.md](assets/cards/SOURCE.md).
