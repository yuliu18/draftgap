import { describe, expect, test } from "bun:test";
import { startLivePoller } from "./live-poller";

function setup() {
    const timers = new Map<number, () => void>();
    const cleared: number[] = [];
    const delays: number[] = [];
    let nextId = 1;
    const pending: {
        resolve: (v: unknown) => void;
        reject: (e: unknown) => void;
    }[] = [];
    const received: unknown[] = [];
    let calls = 0;
    const poller = startLivePoller<unknown>({
        fetch: () => {
            calls++;
            return new Promise((resolve, reject) =>
                pending.push({ resolve, reject }),
            );
        },
        onData: (data) => received.push(data),
        intervalMs: 10_000,
        setTimer: (callback, ms) => {
            const id = nextId++;
            timers.set(id, callback);
            delays.push(ms);
            return id;
        },
        clearTimer: (id) => {
            cleared.push(id as number);
            timers.delete(id as number);
        },
    });
    return {
        stop: poller,
        timers,
        cleared,
        delays,
        pending,
        received,
        calls: () => calls,
    };
}

const flush = () => new Promise((r) => setTimeout(r, 0));

describe("startLivePoller", () => {
    test("fetches immediately and keeps one request in flight", async () => {
        const t = setup();
        expect(t.calls()).toBe(1);
        // A tick before the first settles starts nothing: no timer exists.
        expect(t.timers.size).toBe(0);
        expect(t.calls()).toBe(1);
        t.stop();
    });

    test("schedules the next call 10 s after the result", async () => {
        const t = setup();
        t.pending[0].resolve({ game: 1 });
        await flush();
        expect(t.received).toEqual([{ game: 1 }]);
        expect(t.delays).toEqual([10_000]);
        expect(t.calls()).toBe(1);
        [...t.timers.values()][0]();
        expect(t.calls()).toBe(2);
        t.stop();
    });

    test("a rejection delivers null and keeps polling", async () => {
        const t = setup();
        t.pending[0].reject(new Error("down"));
        await flush();
        expect(t.received).toEqual([null]);
        expect(t.timers.size).toBe(1);
        t.stop();
    });

    test("stop during a request delivers nothing and schedules nothing", async () => {
        const t = setup();
        t.stop();
        t.pending[0].resolve({ game: 1 });
        await flush();
        expect(t.received).toEqual([]);
        expect(t.timers.size).toBe(0);
        expect(t.delays).toEqual([]);
    });

    test("stop while waiting clears the timer", async () => {
        const t = setup();
        t.pending[0].resolve(null);
        await flush();
        expect(t.timers.size).toBe(1);
        t.stop();
        expect(t.cleared).toEqual([1]);
        expect(t.timers.size).toBe(0);
    });
});

describe("failures outside the request", () => {
    const fakeTimers = () => {
        const timers: (() => void)[] = [];
        return {
            timers,
            setTimer: (callback: () => void) => {
                timers.push(callback);
                return timers.length;
            },
            clearTimer: () => {},
        };
    };

    test("a fetch that throws synchronously delivers null and keeps polling", async () => {
        const { timers, setTimer, clearTimer } = fakeTimers();
        const received: unknown[] = [];
        startLivePoller<number>({
            fetch: () => {
                throw new Error("boom");
            },
            onData: (data) => received.push(data),
            intervalMs: 10_000,
            setTimer,
            clearTimer,
        });
        await new Promise((r) => setTimeout(r, 0));
        expect(received).toEqual([null]);
        expect(timers).toHaveLength(1);
    });

    test("an onData that throws is reported, never unhandled, and polling goes on", async () => {
        const { timers, setTimer, clearTimer } = fakeTimers();
        const unhandled: unknown[] = [];
        const onUnhandled = (reason: unknown) => unhandled.push(reason);
        process.on("unhandledRejection", onUnhandled);
        const errors: unknown[] = [];
        const originalError = console.error;
        console.error = (...args: unknown[]) => errors.push(args);
        try {
            startLivePoller<number>({
                fetch: () => Promise.resolve(1),
                onData: () => {
                    throw new Error("render failed");
                },
                intervalMs: 10_000,
                setTimer,
                clearTimer,
            });
            await new Promise((r) => setTimeout(r, 10));
            expect(unhandled).toEqual([]);
            expect(errors).toHaveLength(1);
            expect(timers).toHaveLength(1);
        } finally {
            console.error = originalError;
            process.off("unhandledRejection", onUnhandled);
        }
    });
});
