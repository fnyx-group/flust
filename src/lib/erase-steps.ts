// How long a step of an erase may take. One that never answers must not keep the rest from going.
export const STEP_LIMIT_MS = 3000;

// Whether the step succeeded in time. A late step goes on by itself, and nothing waits for it.
export async function succeedsInTime(step: () => Promise<unknown> | undefined): Promise<boolean> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<boolean>((resolve) => {
    timer = setTimeout(() => resolve(false), STEP_LIMIT_MS);
  });
  try {
    return await Promise.race([Promise.resolve(step()).then(() => true), late]);
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

// The steps that delete or write something. A late one could still act after the app has opened
// again, and delete what the person has recorded since: nothing may open until it has settled.
export type EraseSteps = {
  // Starts the step at once.
  run(step: () => Promise<unknown>): Promise<boolean>;
  unfinished(): boolean;
};

export function createEraseSteps(): EraseSteps {
  let running = 0;

  async function track(step: () => Promise<unknown>): Promise<void> {
    running += 1;
    try {
      await step();
    } finally {
      running -= 1;
    }
  }

  return {
    run: (step) => succeedsInTime(() => track(step)),
    unfinished: () => running > 0,
  };
}
