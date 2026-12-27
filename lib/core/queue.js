// Each key has an independent FIFO. A failed operation is reported to its
// caller, never to the next operation. Idle keys retain no promises or context.
export function createKeyedQueue() {
  const tails = new Map();
  return function enqueue(key, work) {
    const task = (tails.get(key) || Promise.resolve()).then(work);
    const clear = () => {
      if (tails.get(key) === tail) tails.delete(key);
    };
    const tail = task.then(clear, clear);
    tails.set(key, tail);
    return task;
  };
}
