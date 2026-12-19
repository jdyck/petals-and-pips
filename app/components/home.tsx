"use client";

import { SignInButton, useUser } from "@clerk/nextjs";
import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { useHomeScreenInstall } from "./home-screen-install";
import { homeAction } from "../lib/home-action";

const Game = dynamic(() => import("./game"), { loading: () => <p className="home-loading" role="status">Preparing your game…</p> });
const HowToPlay = dynamic(() => import("./game").then((module) => module.HowToPlay));

function HomeScreen({ onStart }: { onStart: () => void }) {
  const [helpOpen, setHelpOpen] = useState(false);
  const { isLoaded, isSignedIn } = useUser();
  const install = useHomeScreenInstall();
  const action = homeAction(install.isInstalled, isLoaded, isSignedIn);

  return <main className="home-screen">
    <div className="home-content">
      <h1>Pips <span>&amp;</span> Petals</h1>
      <p className="home-subtitle">A classic dice game with a classy floral look</p>
      <nav className="home-actions" aria-label="Get started">
        <button className="home-action home-action-primary" type="button" onClick={onStart}>Start a new game <span aria-hidden="true">→</span></button>
        <button className="home-action" type="button" onClick={() => setHelpOpen(true)}>How to play <span aria-hidden="true">→</span></button>
        {action === "loading" ? <button className="home-action" type="button" disabled>Loading…</button>
          : action === "install" ? <button className="home-action" type="button" onClick={install.openInstall}>Install <span aria-hidden="true">→</span></button>
          : action === "sign-in" ? <SignInButton mode="modal"><button className="home-action" type="button">Sign in <span aria-hidden="true">→</span></button></SignInButton>
          : <a className="home-action" href="/leaderboard">Leaderboard <span aria-hidden="true">→</span></a>}
      </nav>
    </div>
    {helpOpen && <HowToPlay onClose={() => setHelpOpen(false)} />}
    {install.dialog}
  </main>;
}

export default function Home() {
  const [started, setStarted] = useState(false);
  useEffect(() => {
    const url = new URL(window.location.href);
    if (url.searchParams.get("newGame") === "1") {
      url.searchParams.delete("newGame");
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
      setStarted(true);
    }
  }, []);
  return started ? <Game initialSetup /> : <HomeScreen onStart={() => setStarted(true)} />;
}
