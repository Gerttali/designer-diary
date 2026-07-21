function createQueue() {
  let chain: Promise<void> = Promise.resolve();

  return function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = chain.then(task, task);
    chain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
}

const queues = new Map<string, ReturnType<typeof createQueue>>();

export function withDiaryWriteLock<T>(
  dataRoot: string,
  task: () => Promise<T>,
): Promise<T> {
  let queue = queues.get(dataRoot);
  if (!queue) {
    queue = createQueue();
    queues.set(dataRoot, queue);
  }
  return queue(task);
}
