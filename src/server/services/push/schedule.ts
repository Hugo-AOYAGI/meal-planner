/** Runs `job` every day at `hour`:00 (the server's local time), in-process; a failure is logged and the next day still runs. */
export function everyDayAt(hour: number, job: () => Promise<unknown>, name: string): void {
  const next = new Date();
  next.setHours(hour, 0, 0, 0);
  if (next.getTime() <= Date.now()) next.setDate(next.getDate() + 1);
  setTimeout(() => {
    job()
      .catch((e) => console.error(`${name} failed`, e))
      .finally(() => everyDayAt(hour, job, name));
  }, next.getTime() - Date.now()).unref();
}
