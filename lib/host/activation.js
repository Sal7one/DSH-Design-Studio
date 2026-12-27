// A single deadline covers both startup and execution. DSH can hand back a
// child after its caller has already gone away, so dispose late arrivals too.
export async function runActivation(start, lifetime, timeoutMs) {
  const signal = AbortSignal.any([lifetime, AbortSignal.timeout(timeoutMs)]);
  const interrupted = () => ({ kind: lifetime.aborted ? "shutdown" : "timeout" });
  if (signal.aborted) return interrupted();
  let stop;
  const cancelled = new Promise(resolve => {
    stop = () => resolve(interrupted());
    signal.addEventListener("abort", stop, { once: true });
  });
  const dispose = async run => {
    // The result of a late activation may reject as disposal stops it.
    run.result?.catch(() => {});
    try { await run.dispose(); } catch {}
  };
  let child;
  try {
    const starting = Promise.resolve(start(signal));
    const ready = await Promise.race([starting.then(run => ({ kind: "ready", run })), cancelled]);
    if (ready.kind !== "ready") {
      starting.then(dispose, () => {});
      return ready;
    }
    child = ready.run;
    if (signal.aborted) return interrupted();
    return await Promise.race([child.result.then(value => ({ kind: "result", value })), cancelled]);
  } finally {
    signal.removeEventListener("abort", stop);
    if (child) await dispose(child);
  }
}
