import { useEffect, useRef, useState } from 'react';
import {
  FLEET, SIZE, COLS, label, newPlayer, allShipsPlaced, canPlace, placeShip, removeShip,
  randomFleet, fire, fleetSunk, aiMove,
} from './game.js';

// Short Web Audio beeps (as in the original app)
let ctx;
function beep(type) {
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    const o = ctx.createOscillator(), g = ctx.createGain();
    const f = { hit: 220, miss: 600, sunk: 110, place: 440 }[type] || 400;
    o.frequency.value = f; o.type = type === 'miss' ? 'sine' : 'square';
    g.gain.setValueAtTime(0.08, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + (type === 'sunk' ? 0.6 : 0.2));
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.6);
  } catch { /* audio unavailable */ }
}

function Grid({ player, showShips, onCell, onHover, preview, disabled }) {
  return (
    <div className="grid" style={{ gridTemplateColumns: `24px repeat(${SIZE}, 1fr)` }} onMouseLeave={() => onHover?.(null)}>
      <div />
      {COLS.map((c) => <div key={c} className="lbl">{c}</div>)}
      {player.grid.map((row, r) => [
        <div key={'l' + r} className="lbl">{r + 1}</div>,
        ...row.map((cell) => {
          const key = `${cell.row},${cell.col}`;
          const cls = ['cell'];
          if (showShips && cell.shipId) cls.push('ship');
          if (cell.isHit) {
            cls.push('hit');
            const s = player.ships.find((x) => x.id === cell.shipId);
            if (s && s.hits === s.size) cls.push('sunk');
          }
          if (cell.isMiss) cls.push('miss');
          if (preview?.cells.has(key)) cls.push(preview.ok ? 'pv-ok' : 'pv-bad');
          return (
            <button key={key} className={cls.join(' ')} disabled={disabled}
              aria-label={label(cell.row, cell.col)}
              onClick={() => onCell?.(cell.row, cell.col)}
              onMouseEnter={() => onHover?.([cell.row, cell.col])}>
              {cell.isHit ? '✕' : cell.isMiss ? '•' : ''}
            </button>
          );
        }),
      ])}
    </div>
  );
}

function Setup({ player, onChange, onReady, readyLabel }) {
  const [selected, setSelected] = useState(FLEET[0].id);
  const [horiz, setHoriz] = useState(true);
  const [hover, setHover] = useState(null);
  const placedIds = player.ships.map((s) => s.id);
  const def = FLEET.find((f) => f.id === selected && !placedIds.includes(f.id));
  const ready = allShipsPlaced(player);

  useEffect(() => {
    const k = (e) => { if (e.key === 'r' || e.key === 'R') setHoriz((h) => !h); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, []);

  let preview = null;
  if (hover && def) {
    const cells = new Set();
    for (let i = 0; i < def.size; i++) cells.add(horiz ? `${hover[0]},${hover[1] + i}` : `${hover[0] + i},${hover[1]}`);
    preview = { cells, ok: canPlace(player.grid, hover[0], hover[1], def.size, horiz) };
  }

  const click = (r, c) => {
    const cell = player.grid[r][c];
    if (cell.shipId) { onChange(removeShip(player, cell.shipId)); setSelected(cell.shipId); return; }
    if (!def) return;
    const next = placeShip(player, def, r, c, horiz);
    if (!next) return;
    beep('place');
    onChange(next);
    const remaining = FLEET.find((f) => f.id !== def.id && !next.ships.some((s) => s.id === f.id));
    if (remaining) setSelected(remaining.id);
  };

  return (
    <div className="setup">
      <div className="panel">
        <h3>{player.name}: place your fleet</h3>
        <p className="hint">Pick a ship, then click the grid. Click a placed ship to remove it. Press R to rotate.</p>
        <ul className="fleet">
          {FLEET.map((f) => {
            const placed = placedIds.includes(f.id);
            return (
              <li key={f.id}>
                <button className={`ship-btn ${selected === f.id && !placed ? 'sel' : ''} ${placed ? 'done' : ''}`}
                  disabled={placed} onClick={() => setSelected(f.id)}>
                  {f.name} <span className="pips">{'■'.repeat(f.size)}</span> {placed && '✓'}
                </button>
              </li>
            );
          })}
        </ul>
        <p className="count">{player.ships.length} / {FLEET.length} ships placed</p>
        <div className="row">
          <button onClick={() => setHoriz((h) => !h)}>Rotate ({horiz ? 'horizontal' : 'vertical'})</button>
          <button onClick={() => onChange(randomFleet(player.name))}>Random</button>
          <button onClick={() => onChange(newPlayer(player.name))}>Clear</button>
        </div>
        {ready && <button className="ready" onClick={onReady}>{readyLabel}</button>}
      </div>
      <Grid player={player} showShips onCell={click} onHover={setHover} preview={preview} />
    </div>
  );
}

export default function App() {
  const [mode, setMode] = useState(null); // 'single' | 'two'
  const [difficulty, setDifficulty] = useState('medium');
  const [phase, setPhase] = useState('menu'); // menu, setup1, setup2, playing, handover, gameover
  const [p1, setP1] = useState(newPlayer('Player 1'));
  const [p2, setP2] = useState(newPlayer('Player 2'));
  const [turn, setTurn] = useState('p1');
  const [log, setLog] = useState('');
  const [winner, setWinner] = useState(null);
  const [moves, setMoves] = useState(0);
  const start = useRef(0);

  const begin = (m) => {
    setMode(m); setP1(newPlayer('Player 1'));
    setP2(m === 'single' ? randomFleet('Computer') : newPlayer('Player 2'));
    setTurn('p1'); setWinner(null); setMoves(0); setLog(''); setPhase('setup1');
  };
  const startBattle = () => { start.current = Date.now(); setPhase('playing'); setLog(`${p1.name} to fire.`); };

  const describe = (who, r, c, res) =>
    `${who} fired at ${label(r, c)}: ${res.result === 'miss' ? 'miss' : res.result === 'sunk' ? `hit and sank the ${res.ship.name}` : 'hit'}.`;

  const shoot = (r, c) => {
    if (phase !== 'playing') return;
    const attacker = turn === 'p1' ? p1 : p2;
    const defender = turn === 'p1' ? p2 : p1;
    const res = fire(defender, r, c);
    if (res.result === 'repeat') return;
    beep(res.result);
    (turn === 'p1' ? setP2 : setP1)(res.player);
    setMoves((m) => m + 1);
    setLog(describe(attacker.name, r, c, res));
    if (fleetSunk(res.player)) { setWinner(attacker.name); setPhase('gameover'); return; }
    const next = turn === 'p1' ? 'p2' : 'p1';
    setTurn(next);
    if (mode === 'two') setPhase('handover');
  };

  // AI turn
  useEffect(() => {
    if (phase !== 'playing' || mode !== 'single' || turn !== 'p2') return;
    const t = setTimeout(() => {
      const targets = [];
      p1.grid.forEach((row) => row.forEach((cell) => {
        if (!cell.isHit) return;
        const s = p1.ships.find((x) => x.id === cell.shipId);
        if (s && s.hits < s.size) targets.push([cell.row, cell.col]);
      }));
      const [r, c] = aiMove(p1.grid, difficulty, { targets });
      shoot(r, c);
    }, 800);
    return () => clearTimeout(t);
  });

  const secs = winner ? Math.round((Date.now() - start.current) / 1000) : 0;

  return (
    <div className="app">
      <header><h1>⚓ Battle Grid</h1>{phase !== 'menu' && <button onClick={() => setPhase('menu')}>Menu</button>}</header>

      {phase === 'menu' && (
        <div className="panel menu">
          <h2>New game</h2>
          <label>AI difficulty:{' '}
            <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)}>
              <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
            </select>
          </label>
          <button className="ready" onClick={() => begin('single')}>1 player vs computer</button>
          <button className="ready alt" onClick={() => begin('two')}>2 players (same device)</button>
        </div>
      )}

      {phase === 'setup1' && (
        <Setup key="s1" player={p1} onChange={setP1}
          readyLabel={mode === 'single' ? 'Ready to Battle!' : 'Done – pass to Player 2'}
          onReady={() => (mode === 'single' ? startBattle() : setPhase('setup2'))} />
      )}
      {phase === 'setup2' && (
        <Setup key="s2" player={p2} onChange={setP2} readyLabel="Ready to Battle!" onReady={startBattle} />
      )}

      {phase === 'handover' && (
        <div className="panel menu">
          <h2>Pass the device to {turn === 'p1' ? p1.name : p2.name}</h2>
          <p>{log}</p>
          <button className="ready" onClick={() => setPhase('playing')}>I'm {turn === 'p1' ? p1.name : p2.name} – continue</button>
        </div>
      )}

      {(phase === 'playing' || phase === 'gameover') && (() => {
        const me = mode === 'single' || turn === 'p1' ? p1 : p2;
        const them = me === p1 ? p2 : p1;
        const myTurn = phase === 'playing' && (mode === 'two' || turn === 'p1');
        return (
          <>
            <p className="log">{phase === 'gameover' ? `${winner} wins in ${moves} shots (${secs}s).` : log}</p>
            <div className="boards">
              <section><h3>{mode === 'single' ? 'Enemy waters' : `${them.name}'s waters`}</h3>
                <Grid player={them} showShips={phase === 'gameover'} onCell={shoot} disabled={!myTurn} /></section>
              <section><h3>{mode === 'single' ? 'Your fleet' : `${me.name}'s fleet`}</h3>
                <Grid player={me} showShips disabled /></section>
            </div>
            {phase === 'gameover' && <button className="ready" onClick={() => begin(mode)}>Play again</button>}
          </>
        );
      })()}
    </div>
  );
}
