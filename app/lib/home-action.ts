export function homeAction(installed: boolean | null, authLoaded: boolean, signedIn: boolean | undefined) {
  if (installed === null) return "loading";
  if (!installed) return "install";
  if (!authLoaded) return "loading";
  return signedIn ? "leaderboard" : "sign-in";
}
