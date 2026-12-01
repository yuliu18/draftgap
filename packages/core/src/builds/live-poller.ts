/**
 * Polls a data source one request at a time: the next call is scheduled only
 * after the previous one settled. A rejection counts as "no data" (null); an
 * error thrown by `onData` is logged and polling goes on.
 * `stop()` delivers nothing more and clears the pending timer.
 */

export type LivePollerOptions<T, Timer = unknown> = {
    fetch: () => Promise<T | null>;
    onData: (data: T | null) => void;
    intervalMs: number;
    setTimer: (callback: () => void, ms: number) => Timer;
    clearTimer: (timer: Timer) => void;
};

export function startLivePoller<T, Timer = unknown>({
    fetch,
    onData,
    intervalMs,
    setTimer,
    clearTimer,
}: LivePollerOptions<T, Timer>) {
    let active = true;
    let timer: Timer | undefined;
    let hasTimer = false;

    const poll = () => {
        hasTimer = false;
        if (!active) return;
        let request: Promise<T | null>;
        try {
            request = fetch();
        } catch {
            request = Promise.resolve(null);
        }
        request
            .catch(() => null)
            .then((data) => {
                if (!active) return;
                onData(data);
            })
            // A failing consumer must not leave an unhandled rejection on
            // every poll; polling goes on.
            .catch((error: unknown) => {
                console.error("Live poller: onData failed", error);
            })
            .finally(() => {
                if (!active) return;
                timer = setTimer(poll, intervalMs);
                hasTimer = true;
            });
    };
    poll();

    return () => {
        active = false;
        if (hasTimer) clearTimer(timer as Timer);
        hasTimer = false;
        timer = undefined;
    };
}
