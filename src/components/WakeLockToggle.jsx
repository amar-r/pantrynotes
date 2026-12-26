import { useEffect, useState } from "react";

export default function WakeLockToggle() {
  const [requested, setRequested] = useState(false);
  const [status, setStatus] = useState("off");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!requested) {
      setStatus("off");
      return;
    }
    let lock,
      pending = false,
      cancelled = false;
    async function acquire() {
      if (cancelled || pending || lock || document.hidden) return;
      pending = true;
      setStatus("pending");
      try {
        const next = await navigator.wakeLock.request("screen");
        if (cancelled) {
          await next.release();
          return;
        }
        if (next.released) {
          setStatus("failed");
          return;
        }
        lock = next;
        setStatus("active");
        next.addEventListener(
          "release",
          () => {
            if (cancelled) return;
            lock = null;
            setStatus("failed");
          },
          { once: true },
        );
      } catch {
        if (!cancelled) setStatus("failed");
      } finally {
        pending = false;
      }
    }
    document.addEventListener("visibilitychange", acquire);
    acquire();
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", acquire);
      lock?.release().catch(() => {});
    };
  }, [requested, attempt]);
  if (!navigator.wakeLock) return null;
  return (
    <>
      <button
        aria-label="Keep screen on"
        aria-pressed={status === "active"}
        onClick={() => setRequested(!requested)}
      >
        {status === "active"
          ? "Screen on"
          : status === "failed"
            ? "Cancel"
            : status === "pending"
              ? "Enabling…"
              : "Keep screen on"}
      </button>
      {status === "failed" && (
        <div className="lock-error" role="status">
          Screen may turn off.
          <button onClick={() => retry((n) => n + 1)}>Retry</button>
        </div>
      )}
    </>
  );
}
