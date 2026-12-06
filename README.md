# Battle Grid

Battleships on a 12×12 grid, rebuilt from the original Famous.ai app (React + Vite, no backend).

- 1 player vs computer (Easy / Medium / Hard AI) or 2 players on one device
- Fleet: Carrier 5, Battleship 4, Cruiser 3, Submarine 3, Minesweeper 3, Destroyer 2

## Bug fixed
The original single-player setup showed "Ready to Battle!" only when exactly 5 ships were placed
(`ships.length === 5`), but the fleet has 6 ships. Readiness now checks `ships.length === FLEET.length`.

## Run
```
npm install
npm run dev
```
