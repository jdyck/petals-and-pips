"use client";

import { SaveLocalScore } from "./save-local-score";

import { SignInButton, SignOutButton, useClerk, useUser } from "@clerk/nextjs";
import { CaretRight, List } from "@phosphor-icons/react";
import { useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { ReactNode } from "react";
import Leaderboard from "./leaderboard";
import { OnlineLobby } from "./online-lobby";
import { useHomeScreenInstall } from "./home-screen-install";
import GameLoading from "./game-loading";
import { DiceMotionToggle, useDiceMotion } from "./dice-motion";
import { HighScore } from "./high-score";
import { useDeviceHighScore } from "./use-device-high-score";
import { ROLL_DURATION, RollingDie } from "./rolling-die";
import { DEFAULT_DICE_SHADING } from "../lib/dice-shading";
import type { DiceShading } from "../lib/dice-shading";
import { dicePipColor } from "../lib/dice";
import { DEFAULT_GAME_THEME, gameThemeStyle, randomGameTheme } from "../lib/game-themes";
import type { GameTheme } from "../lib/game-themes";
import type { GameState } from "../lib/game";
import { loadGameBackground } from "../lib/game-loading";

import { CATEGORIES, aiHoldPlan, aiTarget, chooseAiCategory, createGame, gameReducer, matchResult, rankScoreOptions, rollDie, rollFive, selectScoreSuggestions, totalScore, upperSubtotal } from "../lib/game";
import type { Category, FiveKindCelebration, GameMode } from "../lib/game";

const GAME_DICE_SHADING = DEFAULT_DICE_SHADING;
export const GAME_MODES: { mode: GameMode | "online2"; title: string; description: string }[] = [
  { mode: "solo", title: "1 player", description: "No opponent" },
  { mode: "local2", title: "2 players", description: "Pass the device" },
  { mode: "online2", title: "2 players online", description: "Play on separate devices" },
  { mode: "local3", title: "3 players", description: "Pass the device" },
  { mode: "local4", title: "4 players", description: "Pass the device" },
  { mode: "computer", title: "1 player vs computer", description: "Play against the computer" },
];

export function Dice({ values, held, onToggle, disabled, unrolled = false, rolling = false, rollId = 0, label = "Your dice", animateWithReducedMotion = false, shading = GAME_DICE_SHADING, onReadyChange }: {
  values: number[];
  held?: boolean[];
  onToggle?: (index: number) => void;
  disabled?: boolean;
  unrolled?: boolean;
  rolling?: boolean;
  rollId?: number;
  label?: string;
  animateWithReducedMotion?: boolean;
  shading?: DiceShading;
  onReadyChange?: (index: number, ready: boolean) => void;
}) {
  return (
    <div className="dice-tray" aria-label={label}>
      {values.map((value, index) => {
        const isHeld = held?.[index] ?? false;
        const isRolling = rolling && !isHeld;
        const dieContents = <RollingDie value={value} unrolled={unrolled} rolling={isRolling} rollId={isHeld ? 0 : rollId} index={index} turnDegrees={0} tiltDegrees={4} fpsLimit={16} shading={shading} animateWithReducedMotion={animateWithReducedMotion} onReadyChange={(ready) => onReadyChange?.(index, ready)} />;
        return (
          <button
            className={`die-button${isHeld ? " is-held" : ""}`}
            type="button"
            key={index}
            onClick={() => onToggle?.(index)}
            disabled={disabled || !onToggle}
            aria-pressed={onToggle ? isHeld : undefined}
            aria-label={`Die ${index + 1}: ${unrolled ? "not rolled" : isRolling ? "rolling" : value}${isHeld ? ", held" : onToggle ? ", tap to hold" : ""}`}
          >
            {dieContents}
            <span className="hold-caption">{isHeld ? "Held" : ""}</span>
          </button>
        );
      })}
    </div>
  );
}

function Celebration({ award, onContinue, shading }: { award: FiveKindCelebration; onContinue: () => void; shading: DiceShading }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);

  return <dialog ref={dialog} className="five-kind-celebration" aria-labelledby="celebration-title" aria-describedby={award.categoryLabel === null || award.bonusPoints ? "celebration-detail" : undefined} onCancel={(event) => { event.preventDefault(); onContinue(); }}>
    <p className="celebration-player">{award.playerName}</p>
    <h2 id="celebration-title">{award.bonusPoints ? "Five of a kind bonus!" : "Five of a kind!"}</h2>
    <div className="celebration-points">+{award.bonusPoints || award.score}</div>
    <Dice values={award.dice} label={`${award.playerName} rolled five ${award.dice[0]}s`} shading={shading} />
    {(award.categoryLabel === null || award.bonusPoints > 0) && <p id="celebration-detail">{award.categoryLabel === null ? "100 bonus points added! Your matching upper box is already filled. Choose an open category in the lower section for your joker score." : `100 bonus points added, plus ${award.score} points automatically scored in ${award.categoryLabel}.`}</p>}
    <button className="rules-done" type="button" autoFocus onClick={onContinue}>{award.categoryLabel === null ? "Choose a category" : "Continue"}</button>
  </dialog>;
}

export function ScoreChoices({ options, onChoose, onClose }: {
  options: { category: Category; index: number; points: number }[];
  onChoose: (index: number) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = dialog.current;
    modal?.showModal();
    return () => modal?.close();
  }, []);
  return <dialog ref={dialog} className="rules-modal score-choices-modal" aria-labelledby="score-choices-title" onCancel={onClose}>
    <button className="modal-close" type="button" onClick={onClose} aria-label="Close score choices">×</button>
    <h2 id="score-choices-title">Choose your score</h2>
    <p>One card, one turn. Make it count.</p>
    <div className="score-choices">
      {options.map(({ category, index, points }) => <button type="button" key={category.id} title={category.hint} onClick={() => onChoose(index)}><span>{category.label}</span><strong>{points} pts</strong><CaretRight size={20} weight="thin" aria-hidden="true" /></button>)}
    </div>
  </dialog>;
}

export function ScorecardPopup({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = dialog.current!;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    modal.showModal();
    return () => {
      modal.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  function dismiss() {
    dialog.current?.close();
    onClose();
  }

  return <dialog ref={dialog} id="scorecard-popup" className="rules-modal scorecard-modal" aria-label="Scorecard" onCancel={(event) => { event.preventDefault(); dismiss(); }} onClick={(event) => {
    if (event.target !== event.currentTarget) return;
    const bounds = event.currentTarget.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dismiss();
  }}>
    <button className="modal-close" type="button" autoFocus onClick={dismiss} aria-label="Close scorecard">×</button>
    {children}
  </dialog>;
}

function RollAndHoldExample() {
  const [rolling, setRolling] = useState(false);
  const [rollId, setRollId] = useState(0);
  const [held, setHeld] = useState([false, false, false, false, false]);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timers: ReturnType<typeof setTimeout>[] = [];
    function schedule() {
      timers.forEach(clearTimeout);
      timers = [];
      setRolling(false);
      if (motion.matches) {
        setHeld([true, false, false, true, false]);
        return;
      }
      function cycle() {
        timers.forEach(clearTimeout);
        timers = [];
        setHeld([false, false, false, false, false]);
        setRollId((id) => id + 1);
        setRolling(true);
        timers.push(setTimeout(() => setRolling(false), ROLL_DURATION));
        timers.push(setTimeout(() => setHeld([true, false, false, false, false]), ROLL_DURATION + 500));
        timers.push(setTimeout(() => setHeld([true, false, false, true, false]), ROLL_DURATION + 1300));
        timers.push(setTimeout(cycle, 6000));
      }
      cycle();
    }
    schedule();
    motion.addEventListener("change", schedule);
    return () => { timers.forEach(clearTimeout); motion.removeEventListener("change", schedule); };
  }, []);

  return <div className="play-card rules-dice-example" role="img" aria-label="Five dice roll, then two dice are held one at a time.">
    <div aria-hidden="true"><Dice values={[5, 4, 3, 5, 2]} held={held} rolling={rolling} rollId={rollId} /></div>
  </div>;
}

export function HowToPlay({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [page, setPage] = useState(0);
  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  const pages = [
    { title: "The goal", content: <><p>You have 13 rounds and 13 spots on your scorecard. Fill one open spot each round and aim for the highest total.</p><p>Each spot can be used only once, so choose carefully.</p></> },
    { title: "Roll and hold", content: <><RollAndHoldExample /><p>Each round, roll all five dice. You have up to three rolls to make your best hand.</p><p>Tap a die to hold it for your next roll; tap it again to release it. You don’t have to use all three rolls.</p></> },
    { title: "Scoring: choose a score", content: <><p>When you’re ready, choose an open spot on your scorecard for your hand. Each spot can be used only once.</p><p>The game suggests up to three scores. Tap one to keep it, or choose <strong>Choose another score</strong> to pick any open spot, even for zero points.</p></> },
    { title: "Scoring: upper section", content: <><p>For Ones through Sixes, add only the dice matching that spot. For example, three fours score 12 in Fours.</p><p>Score at least <strong>63 points</strong> in the upper section and earn a <strong>35-point bonus</strong>.</p></> },
    { title: "Scoring: lower section", content: <><p>Make combinations, a little like poker hands:</p><ul><li><strong>Three or four of a kind:</strong> add all five dice.</li><li><strong>Full house:</strong> three of one value and two of another, 25 points.</li><li><strong>Small straight:</strong> four values in a row, 30 points.</li><li><strong>Large straight:</strong> five values in a row, 40 points.</li><li><strong>Five of a kind:</strong> five matching dice, 50 points.</li><li><strong>Chance:</strong> add all five dice, with no pattern needed.</li></ul></> },
    { title: "Bonus five of a kind", content: <><p>Your first five of a kind automatically scores 50 and ends your turn. Each later one earns a <strong>100-point bonus</strong> and fills another open spot:</p><ol><li>If the matching upper spot is open, the game fills it automatically. For example, five fours score 20 in Fours.</li><li>If that spot is already filled, choose an open spot in the lower section. Full house and straights get their usual points; three of a kind, four of a kind, and Chance add all five dice.</li><li>If the lower section is full, the game fills an open upper spot automatically.</li></ol><p>If you entered zero in Five of a kind, later five-of-a-kind rolls don’t earn the bonus.</p></> },
  ];

  return <dialog ref={dialog} className="rules-modal how-to-play" aria-labelledby="rules-title" onCancel={(event) => { event.preventDefault(); onClose(); }}>
    <button className="modal-close" type="button" onClick={onClose} aria-label="Close rules">×</button>
    <p className="rules-progress">How to play · {page + 1} of {pages.length}</p>
    <div className="rules-page" aria-live="polite"><h2 id="rules-title">{pages[page].title.startsWith("Scoring: ") ? <>Scoring<span className="rules-subtitle">{pages[page].title.slice("Scoring: ".length)}</span></> : pages[page].title}</h2>{pages[page].content}</div>
    <nav className="rules-navigation" aria-label="How to play pages">
      {page > 0 && <button className="header-button" type="button" onClick={() => setPage(page - 1)}>Back</button>}
      <button className="rules-done" type="button" onClick={() => page === pages.length - 1 ? onClose() : setPage(page + 1)}>{page === pages.length - 1 ? "Got it" : "Next"}</button>
    </nav>
  </dialog>;
}

export function SuggestedScore({ suggestion, onChoose }: { suggestion: ReturnType<typeof rankScoreOptions>[number] | undefined; onChoose: (index: number) => void }) {
  const [previous, setPrevious] = useState(suggestion);
  useEffect(() => { if (suggestion) setPrevious(suggestion); }, [suggestion?.category.id, suggestion?.points, suggestion?.index]);
  const displayed = suggestion ?? previous;
  return <button className="suggestion-card" type="button" disabled={!suggestion} aria-hidden={!suggestion || undefined} onClick={() => { if (suggestion) onChoose(suggestion.index); }} aria-label={suggestion ? `Score ${suggestion.points} points in ${suggestion.category.label}` : undefined}>
    <span className={`suggestion-content${suggestion ? " is-visible" : ""}`}>
      {displayed && <><span className="suggestion-name">{displayed.category.label}</span><span className="suggestion-points">{displayed.points}<span> pts</span></span><CaretRight className="suggestion-arrow" size={24} weight="thin" aria-hidden="true" /></>}
    </span>
  </button>;
}

export default function Game({ initialMode = "solo", initialState, initialTheme, online, leaderboard = false, initialSetup = false }: { leaderboard?: boolean; initialSetup?: boolean; initialMode?: GameMode; initialState?: GameState; initialTheme?: GameTheme; online?: { state: GameState; seat: number; count: number; forfeited: boolean; busy: boolean; rolling: boolean; act: (action: "roll" | "hold" | "score", index?: number) => void; leave: () => void; opponent: string } }) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { openUserProfile } = useClerk();
  const [screenName, setScreenName] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [namePrompt, setNamePrompt] = useState(false);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState("");
  useEffect(() => {
    setScreenName(null); setNamePrompt(false); setNameError("");
    if (!isSignedIn || !user?.id) return;
    let cancelled = false;
    fetch("/api/screen-name").then(response => { if (!response.ok) throw new Error("Could not load your profile."); return response.json(); }).then(data => {
      if (cancelled) return;
      const name = typeof data.screenName === "string" ? data.screenName.trim() : "";
      setScreenName(name); setNameInput(name); setNamePrompt(!name);
    }).catch(() => { if (!cancelled) setNameError("Could not load your profile. Please try again later."); });
    return () => { cancelled = true; };
  }, [isSignedIn, user?.id]);
  useEffect(() => {
    function profileChanged(event: Event) {
      const name = (event as CustomEvent<string>).detail;
      setScreenName(name); setNameInput(name); setNamePrompt(false);
    }
    window.addEventListener("pips-screen-name-changed", profileChanged);
    return () => window.removeEventListener("pips-screen-name-changed", profileChanged);
  }, []);
  async function saveScreenName(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (nameBusy) return;
    setNameBusy(true); setNameError("");
    try {
      const response = await fetch("/api/screen-name", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ screenName: nameInput }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not save your screen name.");
      setScreenName(data.screenName); setNameInput(data.screenName); setNamePrompt(false);
    } catch (error) { setNameError(error instanceof Error ? error.message : "Could not save your screen name."); }
    finally { setNameBusy(false); }
  }
  const menuRef = useRef<HTMLDivElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => {
    function dismissMenu(event: PointerEvent) {
      const menu = menuRef.current;
      if (menu && !menu.contains(event.target as Node)) setMenuOpen(false);
    }
    document.addEventListener("pointerdown", dismissMenu);
    return () => document.removeEventListener("pointerdown", dismissMenu);
  }, []);
  const diceMotion = useDiceMotion();
  const install = useHomeScreenInstall();
  const [localState, dispatch] = useReducer(gameReducer, initialMode, mode => initialState ?? createGame(mode));
  const state = online?.state ?? localState;
  // Keep the server and first client render identical, then pick the opening theme.
  const [theme, setTheme] = useState(initialTheme ?? DEFAULT_GAME_THEME);
  const [displayedTheme, setDisplayedTheme] = useState(() => ({ theme: initialTheme ?? DEFAULT_GAME_THEME, previous: null as string | null, version: 0 }));
  const [themeChosen, setThemeChosen] = useState(!!initialTheme);
  const [loadedBackground, setLoadedBackground] = useState<string | null>(initialTheme?.background ?? null);
  const [continuingOnline, setContinuingOnline] = useState(!!initialState);
  const [backgroundError, setBackgroundError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [readyDice, setReadyDice] = useState([false, false, false, false, false]);
  useEffect(() => {
    if (!initialTheme) setTheme(randomGameTheme());
    setThemeChosen(true);
  }, []);
  useEffect(() => {
    if (!themeChosen) return;
    let cancelled = false;
    setBackgroundError(false);
    void Promise.all([loadGameBackground(theme.background), document.fonts.ready])
      .then(() => {
        if (cancelled) return;
        setDisplayedTheme((current) => current.theme.background === theme.background ? current : {
          theme, previous: current.theme.background, version: current.version + 1,
        });
        setLoadedBackground(theme.background);
      })
      .catch(() => { if (!cancelled) setBackgroundError(true); });
    return () => { cancelled = true; };
  }, [theme.background, themeChosen, loadAttempt]);
  const [helpOpen, setHelpOpen] = useState(false);

  const [signInPromptDismissed, setSignInPromptDismissed] = useState<boolean | null>(null);
  const [soloGameStarted, setSoloGameStarted] = useState(false);
  useEffect(() => {
    try { setSignInPromptDismissed(sessionStorage.getItem("pips-declined-sign-in") === "1"); }
    catch { setSignInPromptDismissed(false); }
  }, []);
  function declineSignIn() {
    try { sessionStorage.setItem("pips-declined-sign-in", "1"); } catch { /* Keep the choice for this visit. */ }
    setSignInPromptDismissed(true);
  }
  const [setupOpen, setSetupOpen] = useState(initialSetup);
  const [lobbyOpen, setLobbyOpen] = useState(false);
  useEffect(() => {
    if (leaderboard) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("newGame") === "1") {
      url.searchParams.delete("newGame");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      setSetupOpen(true);
    }
  }, [leaderboard]);
  useEffect(() => {
    if (sessionStorage.getItem("pips-open-lobby") === "1") {
      sessionStorage.removeItem("pips-open-lobby");
      setLobbyOpen(true);
    }
  }, []);
  const [allScoresOpen, setAllScoresOpen] = useState(false);
  const [compactScorecard, setCompactScorecard] = useState(false);
  const [scorecardOpen, setScorecardOpen] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 699px)");
    function updateLayout() {
      setCompactScorecard(media.matches);
      setScorecardOpen(false);
    }
    updateLayout();
    media.addEventListener("change", updateLayout);
    return () => media.removeEventListener("change", updateLayout);
  }, []);
  const [nextMode, setNextMode] = useState<GameMode | "online2">(initialMode);
  useEffect(() => {
    const mode = sessionStorage.getItem("pips-new-mode");
    sessionStorage.removeItem("pips-new-mode");
    if (mode && GAME_MODES.some(item => item.mode === mode && mode !== "online2")) {
      dispatch({ type: "reset", mode: mode as GameMode });
      setNextMode(mode as GameMode);
    }
  }, []);
  const [playersWhoHeld, setPlayersWhoHeld] = useState<number[]>([]);
  const [surfaceColor, setSurfaceColor] = useState<string | null>(null);
  const [shadowDarkness, setShadowDarkness] = useState(Math.round(GAME_DICE_SHADING.shadowDarkness * 100));
  const diceShading = useMemo<DiceShading>(() => process.env.NODE_ENV === "development"
    ? { ...GAME_DICE_SHADING, ...(surfaceColor ? { surfaceColor, topWhite: 1, shadowTint: surfaceColor === GAME_DICE_SHADING.surfaceColor ? GAME_DICE_SHADING.shadowTint : surfaceColor } : {}), shadowDarkness: shadowDarkness / 100 }
    : GAME_DICE_SHADING, [surfaceColor, shadowDarkness]);
  const { players, currentPlayer, phase, dice, held, rollsLeft, rollId, celebration, jokerChoice } = state;
  const rolling = online ? online.rolling : state.rolling;
  const onlineTurn = !online || (!online.forfeited && online.count === 2 && online.seat === currentPlayer && !online.busy);
  const deviceHighScore = useDeviceHighScore(players, !online && phase === "finished");
  const player = players[currentPlayer];
  const isBusy = phase === "computer" || !onlineTurn;
  const humanTurn = onlineTurn && (phase === "ready" || phase === "playing" || (!!online && phase === "handoff"));
  const diceVisible = phase !== "handoff" && phase !== "finished";
  const preparing = !leaderboard && (!themeChosen || !loadedBackground || (diceVisible && !continuingOnline && !readyDice.every(Boolean)));
  const [hasShownGame, setHasShownGame] = useState(false);
  useEffect(() => { if (!preparing) setHasShownGame(true); }, [preparing]);
  const loading = preparing && !hasShownGame;
  const showSignInPrompt = soloGameStarted && state.mode === "solo" && !setupOpen && !leaderboard && !online && !preparing && isLoaded && !isSignedIn && signInPromptDismissed === false;
  const canStartRoll = !preparing && humanTurn && !rolling && rollsLeft > 0 && !celebration;
  const canRoll = canStartRoll && !(dice.length > 0 && held.every(Boolean));
  const canScore = (phase === "playing" || (!!online && phase === "handoff")) && humanTurn && dice.length === 5 && !rolling && !celebration;
  const round = Math.min(13, Math.min(...players.map((item) => item.scores.filter((score) => score !== null).length)) + 1);
  const rankedOptions = canScore ? rankScoreOptions(dice, player.scores) : [];
  const scoreOptions = [...rankedOptions].sort((a, b) => a.index - b.index);
  const suggestions = selectScoreSuggestions(rankedOptions);

  function updateDieReady(index: number, ready: boolean) {
    setReadyDice((current) => current[index] === ready ? current : current.map((value, position) => position === index ? ready : value));
  }

  function chooseScore(index: number) {
    if (!canScore) return;
    if (online) online.act("score", index); else dispatch({ type: "score", index });
    setAllScoresOpen(false);
  }

  useEffect(() => {
    if (online || !rolling || isBusy) return;
    const timer = window.setTimeout(() => dispatch({ type: "settle" }), ROLL_DURATION);
    return () => window.clearTimeout(timer);
  }, [rolling, isBusy, rollId]);

  useEffect(() => {
    if (online || loading || phase !== "computer" || celebration) return;
    let cancelled = false;
    const pause = (duration: number) => new Promise<void>((resolve) => window.setTimeout(resolve, duration));
    async function play() {
      const card = players[currentPlayer].scores;
      let hand = rollFive();
      let holds = Array(5).fill(false);
      for (let roll = 0; roll < 3; roll += 1) {
        dispatch({ type: "computerRoll", dice: hand, held: holds });
        await pause(ROLL_DURATION);
        if (cancelled) return;
        dispatch({ type: "settle" });
        await pause(300);
        if (cancelled) return;
        if (roll === 2) break;
        holds = aiHoldPlan(hand, aiTarget(hand, card));
        if (holds.every(Boolean)) break;
        hand = hand.map((die, index) => holds[index] ? die : rollDie());
      }
      if (!cancelled) dispatch({ type: "score", index: chooseAiCategory(hand, card) });
    }
    void play();
    return () => { cancelled = true; };
  }, [loading, phase, currentPlayer, players, celebration]);

  function roll() {
    if (!canRoll) return;
    if (online) online.act("roll"); else dispatch({ type: "roll", dice: dice.length ? dice.map((die, index) => held[index] ? die : rollDie()) : rollFive() });
  }

  function rollFiveKind() {
    if (!canStartRoll) return;
    held.forEach((isHeld, index) => { if (isHeld) dispatch({ type: "hold", index }); });
    dispatch({ type: "roll", dice: Array(5).fill(rollDie()) });
  }

  function startGame(mode: GameMode) {
    setSoloGameStarted(mode === "solo");
    setContinuingOnline(false);
    setTheme(randomGameTheme(theme.id));
    setPlayersWhoHeld([]);
    dispatch({ type: "reset", mode });
    setSetupOpen(false);
    setAllScoresOpen(false);
    setScorecardOpen(false);
  }

  function scoreRows(group: Category["group"]) {
    return CATEGORIES.filter((category) => category.group === group).map((category) => {
      const index = CATEGORIES.findIndex((item) => item.id === category.id);
      return <tr key={category.id} className="score-row">
        <th scope="row" title={category.hint}><span>{category.label}</span></th>
        {players.map((item, playerIndex) => {
          const score = item.scores[index];
          const active = playerIndex === currentPlayer;
          return <td key={item.name} className={active ? "player-score-cell" : "other-score-cell"}>
            <span className={score === null ? "empty-score" : "filled-score"}>{score ?? "—"}</span>
          </td>;
        })}
      </tr>;
    });
  }

  const scorecard = (
    <div className="scoreboard-card">
        <h2 className="scorecard-title">Scorecard</h2>
        <HighScore deviceScore={deviceHighScore} className="device-high-score" screenName={screenName} />
        <div className="score-table-wrap" tabIndex={0} role="region" aria-label="Player scores">
          <table className={`score-table${players.length > 2 ? " score-table-multi" : ""}`}>
            <colgroup>
              <col style={{ width: players.length > 2 ? "29.5%" : "58%" }} />
              {players.map((item) => <col key={item.name} style={{ width: `${(players.length > 2 ? 70.5 : 42) / players.length}%` }} />)}
            </colgroup>
            <thead><tr>
              <th scope="col">Player</th>
              {players.map((item, index) => <th scope="col" key={item.name} className={phase !== "finished" && index === currentPlayer ? "column-active" : ""} title={item.computer ? "Computer opponent" : item.name} aria-label={item.name}>
                {online ? item.name : index + 1}
              </th>)}
            </tr></thead>
            <tbody>
              {scoreRows("upper")}
              <tr className="subtotal-row score-summary-row">
                <th scope="row" title="Total of selected scores from Ones through Sixes, before the bonus">Subtotal</th>
                {players.map((item, index) => <td className={index === currentPlayer ? "player-score-cell" : ""} key={item.name}>{upperSubtotal(item.scores)}</td>)}
              </tr>
              <tr className="subtotal-row score-summary-row"><th scope="row" title="Reach 63 from Ones through Sixes for a 35-point bonus">Bonus (63+)</th>{players.map((item, index) => <td className={index === currentPlayer ? "player-score-cell" : ""} key={item.name} title={`${upperSubtotal(item.scores)} / 63 points`}>{upperSubtotal(item.scores) >= 63 ? 35 : item.scores.slice(0, 6).every((score) => score !== null) ? 0 : "–"}</td>)}</tr>
              {scoreRows("lower")}
              <tr className="subtotal-row score-summary-row"><th scope="row" title="Each additional five of a kind earns +100 points">Five of a kind bonus</th>{players.map((item, index) => <td className={index === currentPlayer ? "player-score-cell" : ""} key={item.name}>{item.bonus ? `+${item.bonus}` : "–"}</td>)}</tr>
            </tbody>
            <tfoot><tr className="total-row"><th scope="row" title="Including bonuses">Total</th>{players.map((item, index) => <td className={index === currentPlayer ? "player-score-cell" : ""} key={item.name}>{totalScore(item.scores, item.bonus)}</td>)}</tr></tfoot>
          </table>
        </div>
      </div>
  );

  return <div className="game-viewport" style={gameThemeStyle(displayedTheme.theme)} data-theme={displayedTheme.theme.id}>
    {loading && <GameLoading error={backgroundError} onRetry={() => { setBackgroundError(false); setLoadAttempt((attempt) => attempt + 1); }} />}
    <div className={`game-wrapper${loading ? " is-loading" : ""}`} inert={loading} aria-hidden={loading} aria-busy={loading}><main className="page-shell">
    <header className="topbar">
      <button className="header-button new-game-button" type="button" onClick={() => { if (leaderboard) window.location.href = "/?newGame=1"; else if (online) online.leave(); else { setNextMode(state.mode); setSetupOpen(true); } }}>{online ? "Leave game" : "New game"}</button>
      <h1 className="brand-name">Pips &amp; Petals</h1>
      <div className="topbar-right">
        <div ref={menuRef} className="mobile-menu" onKeyDown={(event) => { if (event.key === "Escape" && menuOpen) { setMenuOpen(false); menuButtonRef.current?.focus(); } }} onBlur={(event) => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setMenuOpen(false); }}>
          <button ref={menuButtonRef} className="mobile-menu-toggle" type="button" aria-label="Game menu" aria-expanded={menuOpen} aria-controls="game-menu-panel" onClick={() => setMenuOpen((open) => !open)}><List size={24} aria-hidden="true" /></button>
          <div id="game-menu-panel" className="mobile-menu-panel" data-open={menuOpen} inert={!menuOpen} aria-hidden={!menuOpen}>
            <button type="button" onClick={() => { setMenuOpen(false); if (leaderboard) window.location.href = "/?newGame=1"; else if (online) online.leave(); else { setNextMode(state.mode); setSetupOpen(true); } }}>{online ? "Leave game" : "New game"}</button>
            <button type="button" onClick={() => { setMenuOpen(false); setHelpOpen(true); }}>How to play</button>
            <a href={leaderboard ? "/" : "/leaderboard"}>{leaderboard ? "Back to game" : "Leaderboard"}</a>
            {install.isInstalled === false && <button type="button" onClick={() => { setMenuOpen(false); install.openInstall(); }}>Install</button>}
            <a href="https://appfun.net/feedback" target="_blank" rel="noopener noreferrer" onClick={() => setMenuOpen(false)}>Feedback</a>
            {isLoaded && (isSignedIn ? <><button type="button" onClick={() => { setMenuOpen(false); openUserProfile(); }}>Account</button>{screenName === "" && <button type="button" onClick={() => { setMenuOpen(false); setNamePrompt(true); }}>Set screen name</button>}<SignOutButton><button type="button" onClick={() => { setMenuOpen(false); }}>Sign out</button></SignOutButton></> : <SignInButton mode="modal"><button type="button" onClick={() => { setMenuOpen(false); }}>Login</button></SignInButton>)}
            <HighScore deviceScore={deviceHighScore} className="mobile-menu-high-score" screenName={screenName} />
          </div>
        </div>
      </div>
    </header>

    {leaderboard ? <Leaderboard /> : <section className={`game-layout${players.length > 2 ? " game-layout-multi" : ""}`} aria-label="Pips & Petals game">
      <div className="play-column">
        <div className={`play-card game-play-card${online ? " online-play-card" : ""}`}>
          {displayedTheme.previous && <div key={displayedTheme.version} className="theme-crossfade" style={{ backgroundImage: `url("${displayedTheme.previous}")` }} aria-hidden="true" />}
          {online && <div className="online-player-strip">Playing {online.opponent} online</div>}
          <div className="play-card-top">
            <span className="round-mini">Round {round} of 13</span>
          </div>
          <div className="dice-stage">
            {phase === "finished" ? <p className="turn-message match-result" aria-live="polite">{matchResult(players)}</p>
              : phase === "handoff" && !online ? <p className="turn-message">Pass the device to {player.name}.</p>
                : <div className={`dice-display${dice.length ? "" : " dice-awaiting-roll"}`} aria-hidden={!dice.length || undefined}>
                  <Dice values={dice.length ? dice : [1, 1, 1, 1, 1]} unrolled={!dice.length} held={held} onToggle={isBusy ? undefined : (index) => { if (!held[index]) setPlayersWhoHeld((players) => players.includes(currentPlayer) ? players : [...players, currentPlayer]); if (online) online.act("hold", index); else dispatch({ type: "hold", index }); }} disabled={!dice.length || rolling || !humanTurn || rollsLeft === 0} rolling={rolling} rollId={rollId} label={dice.length ? `${player.name}’s dice` : "Roll the dice to start"} animateWithReducedMotion={diceMotion.animateDice} shading={diceShading} onReadyChange={updateDieReady} />
                  {humanTurn && dice.length > 0 && rollsLeft > 0 && !rolling && !jokerChoice && player.scores.every((score) => score === null) && !playersWhoHeld.includes(currentPlayer) && <span className="hold-instruction">Select dice to hold</span>}
                </div>}
          </div>
          <div className="play-actions">
            {online && !onlineTurn && phase !== "finished" ? <span className="roll-count flower-status-pill">{online.forfeited ? "You forfeited this game" : `${player.name}’s turn`}</span> : phase === "handoff" && !online ? <button className="roll-button" type="button" onClick={() => dispatch({ type: "ready" })}>{player.name} is ready</button>
              : phase === "finished" ? <button className="roll-button" type="button" onClick={() => online ? online.leave() : startGame(state.mode)}>Play again</button>
                : rollsLeft > 0 ? <button className="roll-button" type="button" onClick={roll} disabled={!canRoll}>
                  <span>{isBusy ? "Computer’s turn" : jokerChoice ? "Choose a score" : dice.length ? "Roll again" : "Roll the dice"}</span>
                  {humanTurn && <span className="roll-count" role="status">{rollsLeft} {rollsLeft === 1 ? "roll" : "rolls"} left</span>}
                </button> : null}
            {humanTurn && rollsLeft === 0 && <span className="roll-count flower-status-pill" role="status">0 rolls left</span>}
          </div>
        </div>

        <div className="scoring-heading"><span>{phase === "finished" ? "A lovely game, well played" : phase === "handoff" && !online ? "A fresh turn awaits" : canScore ? "Tap a score to keep" : isBusy ? `Waiting for ${player.name}` : rolling ? "Rolling…" : "Roll to start your next hand"}</span></div>
        <div className="score-suggestions" aria-label="Suggested scores">
          {Array.from({ length: 3 }, (_, position) => <SuggestedScore key={position} suggestion={suggestions[position]} onChoose={chooseScore} />)}
          <button className="suggestion-card choose-score-button" type="button" disabled={suggestions.filter(Boolean).length !== 3} aria-hidden={suggestions.filter(Boolean).length !== 3 || undefined} onClick={() => setAllScoresOpen(true)}>
            <span className={`suggestion-content${suggestions.filter(Boolean).length === 3 ? " is-visible" : ""}`}>
              <span className="suggestion-name">Choose another score</span>
              <CaretRight className="suggestion-arrow" size={24} weight="thin" aria-hidden="true" />
            </span>
          </button>
        </div>
        <div className="play-utilities">
          <DiceMotionToggle {...diceMotion} />
          {!online && process.env.NODE_ENV === "development" && <details className="dev-controls">
            <summary>Dev mode</summary>
            <div className="dev-controls-panel">
              <label className="dev-dice-color">Dice surface <input type="color" value={surfaceColor ?? GAME_DICE_SHADING.surfaceColor} onChange={(event) => setSurfaceColor(event.target.value)} /></label>
              <p><code>{(surfaceColor ?? GAME_DICE_SHADING.surfaceColor).toUpperCase()}</code> · {dicePipColor(surfaceColor ?? GAME_DICE_SHADING.surfaceColor) === "#ffffff" ? "White" : "Dark"} pips (automatic)</p>
              <label className="dev-dice-shadow">
                <span>Shadow darkness <span>{shadowDarkness}%</span></span>
                <input type="range" min="0" max="100" step="1" value={shadowDarkness} onChange={(event) => setShadowDarkness(Number(event.target.value))} aria-label="Shadow darkness" aria-valuetext={`${shadowDarkness} percent`} />
              </label>
              <button className="header-button" type="button" disabled={surfaceColor === null && shadowDarkness === Math.round(GAME_DICE_SHADING.shadowDarkness * 100)} onClick={() => { setSurfaceColor(null); setShadowDarkness(Math.round(GAME_DICE_SHADING.shadowDarkness * 100)); }}>Reset dice appearance</button>
              <button className="header-button" type="button" disabled={!canStartRoll} onClick={rollFiveKind}>Roll five of a kind</button>
            </div>
          </details>}
        </div>
        <button className="header-button scorecard-toggle" type="button" aria-haspopup="dialog" aria-expanded={scorecardOpen} aria-controls={scorecardOpen ? "scorecard-popup" : undefined} onClick={() => setScorecardOpen(true)}>Scorecard</button>
      </div>

      {!compactScorecard && scorecard}
    </section>}

    {backgroundError && loadedBackground && <p className="background-load-error" role="alert">The next flower background couldn’t load. <button type="button" onClick={() => setLoadAttempt((attempt) => attempt + 1)}>Try again</button></p>}
    {!online && phase === "finished" && !celebration && (players.filter(p => !p.computer).length === 1 && process.env.NEXT_PUBLIC_CONVEX_URL ? <SaveLocalScore score={totalScore(players.find(p => !p.computer)!.scores, players.find(p => !p.computer)!.bonus)} name={screenName} /> : <p>Local multiplayer scores are saved on this device.</p>)}

    {namePrompt && !loading && <div className="modal-backdrop" role="presentation" onKeyDown={event => { if (event.key === "Escape" && !nameBusy) setNamePrompt(false); }}><section className="rules-modal" role="dialog" aria-modal="true" aria-labelledby="screen-name-title">
      <button className="modal-close" type="button" disabled={nameBusy} onClick={() => setNamePrompt(false)} aria-label="Close">×</button>
      <h2 id="screen-name-title">Choose your screen name</h2>
      <p>You’re signed in, but your Appfun Games account doesn’t have a screen name yet. Choose one for the leaderboard and online games.</p>
      <form className="online-lobby-form" onSubmit={saveScreenName}><label htmlFor="account-screen-name">Screen name</label><input id="account-screen-name" value={nameInput} onChange={event => setNameInput(event.target.value)} minLength={2} maxLength={24} required autoFocus /><button className="rules-done" type="submit" disabled={nameBusy}>Save screen name</button></form>
      {nameError && <p role="alert">{nameError}</p>}
      <button className="header-button" type="button" disabled={nameBusy} onClick={() => setNamePrompt(false)}>Maybe later</button>
    </section></div>}

    {install.dialog}

    {compactScorecard && scorecardOpen && <ScorecardPopup onClose={() => setScorecardOpen(false)}>{scorecard}</ScorecardPopup>}

    {allScoresOpen && <ScoreChoices options={scoreOptions} onChoose={chooseScore} onClose={() => setAllScoresOpen(false)} />}

    {celebration && <Celebration award={celebration} onContinue={() => dispatch({ type: "dismissCelebration" })} shading={diceShading} />}

    {showSignInPrompt && <div className="modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) declineSignIn(); }}><section className="rules-modal sign-in-prompt" role="dialog" aria-modal="true" aria-labelledby="sign-in-prompt-title">
      <button className="modal-close" type="button" onClick={declineSignIn} aria-label="Close">×</button>
      <h2 id="sign-in-prompt-title">Save your scores</h2>
      <p>Sign in to save your scores to the leaderboard.</p>
      <SignInButton mode="modal"><button className="rules-done" type="button">Sign in or create an account</button></SignInButton>
      <button className="header-button" type="button" onClick={declineSignIn}>Play without signing in</button>
    </section></div>}

    {setupOpen && !showSignInPrompt && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSetupOpen(false); }}>
      <section className="rules-modal setup-modal" role="dialog" aria-modal="true" aria-labelledby="setup-title">
        <button className="modal-close" type="button" onClick={() => setSetupOpen(false)} aria-label="Close game setup">×</button>
        <h2 id="setup-title">New game</h2>
        <fieldset className="game-mode-options">
          <legend>Players</legend>
          {GAME_MODES.map(({ mode, title, description }) => <button className="game-mode-option" type="button" key={mode} aria-pressed={nextMode === mode} onClick={() => { setNextMode(mode); if (mode === "online2") { setSetupOpen(false); setLobbyOpen(true); } }}>
            <span><strong>{title}</strong><span className="game-mode-description">{description}</span></span>
            <span className="game-mode-check" aria-hidden="true">{nextMode === mode ? "✓" : ""}</span>
          </button>)}
        </fieldset>
        {players.some((item) => item.scores.some((score) => score !== null)) && <p>Starting a new game resets the current scores.</p>}
        <button className="rules-done" type="button" onClick={() => { if (nextMode === "online2") { setSetupOpen(false); setLobbyOpen(true); } else startGame(nextMode); }}>Start game</button>
      </section>
    </div>}

    {lobbyOpen && <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setLobbyOpen(false); }}><section className="rules-modal setup-modal" role="dialog" aria-modal="true" aria-labelledby="setup-title"><button className="modal-close" type="button" onClick={() => setLobbyOpen(false)} aria-label="Close online lobby">×</button><OnlineLobby onBack={() => { setLobbyOpen(false); setSetupOpen(true); }} /></section></div>}

    {helpOpen && <HowToPlay onClose={() => setHelpOpen(false)} />}
  </main></div></div>;
}
