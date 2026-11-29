/** Cadence de production du fetch automatique : à l'ouverture, puis toutes les 60 s. */
export const FETCH_INTERVAL_MS = 60_000;

/** Fetch en cours par dépôt (jusqu'à sa fin) : jamais deux fetches à la fois pour un même dépôt. */
const inFlight = new Map<string, Promise<void>>();

/**
 * Lance `run` (Fetch All manuel de `SyncButton`) pour `path` sous la même garde que le fetch automatique :
 * il attend la fin d'un fetch en cours du même dépôt, puis part seul. Les fetches périodiques sautent leur tour
 * pendant ce temps. L'échec de `run` est rendu à l'appelant ; le dépôt est libéré dans tous les cas.
 */
export async function runFetchNow(path: string, run: () => Promise<void>): Promise<void> {
  for (let running = inFlight.get(path); running; running = inFlight.get(path)) await running;
  let failure: { error: unknown } | null = null;
  const current = (async () => {
    try {
      await run();
    } catch (error) {
      failure = { error };
    }
  })();
  inFlight.set(path, current);
  await current;
  if (inFlight.get(path) === current) inFlight.delete(path);
  if (failure) throw (failure as { error: unknown }).error;
}

/**
 * Garde du `Toast` d'erreur du fetch automatique (CA-47) : un seul tant qu'aucun fetch n'a réussi, même fermé.
 * `failed()` dit s'il faut émettre ; `succeeded()` (fetch automatique ou Fetch All réussi) ou `reset()` (autre dépôt)
 * réarme l'émission.
 */
export function createFetchFailureGate(): {
  failed: () => boolean;
  succeeded: () => void;
  reset: () => void;
} {
  let announced = false;
  return {
    failed() {
      if (announced) return false;
      announced = true;
      return true;
    },
    succeeded() {
      announced = false;
    },
    reset() {
      announced = false;
    },
  };
}

/**
 * Planifie le fetch automatique de `path` : un tout de suite, puis un par `intervalMs`.
 * Le fetch d'ouverture attend la fin d'un fetch encore en cours du même dépôt ; les fetches périodiques,
 * eux, sont sautés tant que le précédent n'est pas fini. L'échec de `run` ne coupe pas la planification.
 * Rend la fonction qui l'arrête (changement de dépôt).
 */
export function scheduleFetch({
  path,
  run,
  intervalMs = FETCH_INTERVAL_MS,
}: {
  path: string;
  run: () => Promise<void>;
  intervalMs?: number;
}): () => void {
  let stopped = false;
  async function tick(waitForRunning: boolean) {
    for (let running = inFlight.get(path); running; running = inFlight.get(path)) {
      if (!waitForRunning) return;
      await running;
    }
    if (stopped) return;
    const current = (async () => {
      try {
        await run();
      } catch {
        // Échec : l'affichage garde le dernier fetch réussi ; « offline » et le `Toast` d'erreur sont posés par `run`
        // (S-55, S-81) et la planification continue, donc le fetch suivant réessaie et le premier succès lève « offline ».
      }
    })();
    inFlight.set(path, current);
    await current;
    if (inFlight.get(path) === current) inFlight.delete(path);
  }
  void tick(true);
  const timer = setInterval(() => void tick(false), intervalMs);
  return () => {
    stopped = true;
    clearInterval(timer);
  };
}
