import React from "react";
import { DryRunResponse } from "../types/api";

interface WhatIfPanelProps {
    preview: DryRunResponse | null;
    timeZone: string;
    isConfirming: boolean;
    onConfirm: () => void;
    onDiscard: () => void;
}

export const WhatIfPanel: React.FC<WhatIfPanelProps> = ({
    preview,
    timeZone,
    isConfirming,
    onConfirm,
    onDiscard
}) => {
    if (!preview) {
        return (
            <div className="card">
                <h3 style={{ marginTop: 0 }}>What-If Cascade Preview</h3>
                <p style={{ color: "var(--muted)", fontSize: 13 }}>
                    Run a dry-run on a new surgery or drag an existing block on
                    the timeline to preview any bumped surgeries and patient
                    delays before committing.
                </p>
            </div>
        );
    }

    const fmt = (ms: number | null) =>
        ms === null
            ? "Unassigned (NEEDS_MANUAL_ACTION)"
            : new Intl.DateTimeFormat("en-GB", {
                  timeZone,
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false
              }).format(new Date(ms));

    const { data } = preview;

    return (
        <div className="card">
            <h3 style={{ marginTop: 0 }}>What-If Cascade Preview</h3>
            {!data.allowed ? (
                <div style={{ color: "#fca5a5", fontSize: 13 }}>
                    Blocked: {data.reason ?? "Slot unavailable"}
                </div>
            ) : (
                <>
                    <div style={{ fontSize: 13, marginBottom: 10 }}>
                        <span className="badge">
                            Cascade Depth: {data.maxDepthReached}
                        </span>{" "}
                        <span className="badge">
                            Total Patient Delay: {data.totalDelayMinutes} min
                        </span>
                    </div>
                    {data.bumpedMoves.length === 0 ? (
                        <p style={{ color: "#86efac", fontSize: 13 }}>
                            Zero conflicts — no existing surgeries will be
                            bumped.
                        </p>
                    ) : (
                        <ul
                            style={{
                                listStyle: "none",
                                padding: 0,
                                margin: "0 0 12px",
                                fontSize: 12
                            }}
                        >
                            {data.bumpedMoves.map((m) => (
                                <li
                                    key={m.bookingId}
                                    style={{
                                        padding: "8px 0",
                                        borderBottom: "1px solid var(--border)"
                                    }}
                                >
                                    <div>
                                        <strong>{m.surgeryName}</strong> (
                                        {m.patientReference}) [{m.priority}] —
                                        Depth {m.depth}
                                    </div>
                                    <div style={{ color: "var(--muted)" }}>
                                        Before: {fmt(m.originalStartMs)} → After:{" "}
                                        {fmt(m.newStartMs)}{" "}
                                        {m.delayMinutes !== null &&
                                            `(+${m.delayMinutes} min)`}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                    <div style={{ display: "flex", gap: 8 }}>
                        <button
                            type="button"
                            className="btn btn-primary"
                            disabled={isConfirming}
                            onClick={onConfirm}
                        >
                            {isConfirming ? "Committing..." : "Confirm & Commit"}
                        </button>
                        <button
                            type="button"
                            className="btn"
                            onClick={onDiscard}
                        >
                            Discard
                        </button>
                    </div>
                </>
            )}
        </div>
    );
};
