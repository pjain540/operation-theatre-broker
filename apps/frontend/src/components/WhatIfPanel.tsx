import React from "react";
import { DryRunResponse } from "../types/api";
import { LiveDragState } from "./ResourceTimeline";

interface WhatIfPanelProps {
    preview: DryRunResponse | null;
    dragCheckState?: LiveDragState | null;
    timeZone: string;
    isConfirming: boolean;
    onConfirm: () => void;
    onDiscard: () => void;
}

export const WhatIfPanel: React.FC<WhatIfPanelProps> = ({
    preview,
    dragCheckState = null,
    timeZone,
    isConfirming,
    onConfirm,
    onDiscard
}) => {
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

    if (dragCheckState && !preview) {
        return (
            <div className="card">
                <div
                    style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        marginBottom: 8
                    }}
                >
                    <h3 style={{ margin: 0 }}>
                        Move {dragCheckState.booking.surgeryName}
                    </h3>
                    <span className="pill pill-ELECTIVE">Live Check</span>
                </div>
                <div
                    style={{
                        fontSize: 12,
                        color: "var(--muted)",
                        marginBottom: 12
                    }}
                >
                    Proposed: {fmt(dragCheckState.proposedStartMs)} →{" "}
                    {fmt(dragCheckState.proposedEndMs)}
                </div>
                <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 8 }}>
                    Checks per resource
                </div>
                {dragCheckState.checks.map((c) => (
                    <div
                        key={c.resourceId}
                        className={`check-row ${c.ok ? "" : "blocked"}`}
                    >
                        <span style={{ fontWeight: 700 }}>
                            {c.ok ? "✓" : "✕"}
                        </span>
                        <div>
                            <div style={{ fontWeight: 600 }}>
                                {c.resourceName}
                            </div>
                            <div style={{ opacity: 0.85 }}>{c.detail}</div>
                        </div>
                    </div>
                ))}
                <p
                    style={{
                        fontSize: 11,
                        color: "var(--muted)",
                        marginTop: 10,
                        marginBottom: 0
                    }}
                >
                    Checks run in the browser using the same{" "}
                    <code>@ot-broker/scheduling-rules</code> logic as the
                    server.
                </p>
            </div>
        );
    }

    if (!preview) {
        return (
            <div className="card">
                <h3 style={{ marginTop: 0 }}>What-If &amp; Drag Inspector</h3>
                <p style={{ color: "var(--muted)", fontSize: 13 }}>
                    Drag any surgery block across the timeline to inspect live
                    per-resource availability and turnover buffers, or run a
                    dry-run preview before committing.
                </p>
            </div>
        );
    }

    const { data } = preview;
    const manualCount = data.bumpedMoves.filter(
        (m) => m.outcome === "NEEDS_MANUAL_ACTION"
    ).length;

    return (
        <div className="card">
            <div
                style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: 10
                }}
            >
                <h3 style={{ margin: 0 }}>What-If Preview</h3>
                <span className="pill pill-CONFIRMED">
                    Dry run · nothing saved
                </span>
            </div>

            {!data.allowed ? (
                <div className="alert-banner" style={{ marginBottom: 10 }}>
                    Blocked: {data.reason ?? "Slot unavailable"}
                </div>
            ) : (
                <>
                    <div
                        style={{
                            display: "grid",
                            gridTemplateColumns: "1fr 1fr",
                            gap: 8,
                            marginBottom: 12
                        }}
                    >
                        <div className="kpi-card" style={{ padding: 10 }}>
                            <div
                                style={{ fontSize: 11, color: "var(--muted)" }}
                            >
                                Cascade depth
                            </div>
                            <div style={{ fontSize: 18, fontWeight: 700 }}>
                                {data.maxDepthReached} of 4 max
                            </div>
                        </div>
                        <div className="kpi-card" style={{ padding: 10 }}>
                            <div
                                style={{ fontSize: 11, color: "var(--muted)" }}
                            >
                                Total patient delay
                            </div>
                            <div style={{ fontSize: 18, fontWeight: 700 }}>
                                {data.totalDelayMinutes} min
                            </div>
                        </div>
                    </div>

                    {manualCount > 0 && (
                        <div className="alert-banner" style={{ marginBottom: 10 }}>
                            {manualCount} booking(s) will move to{" "}
                            <strong>NEEDS_MANUAL_ACTION</strong>.
                        </div>
                    )}

                    {data.bumpedMoves.length === 0 ? (
                        <p style={{ color: "#166534", fontSize: 13 }}>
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
                                        padding: "8px 10px",
                                        border: "1px solid var(--border)",
                                        borderRadius: 6,
                                        marginBottom: 6
                                    }}
                                >
                                    <div
                                        style={{
                                            display: "flex",
                                            justifyContent: "space-between"
                                        }}
                                    >
                                        <strong>{m.surgeryName}</strong>
                                        <span
                                            className={`pill pill-${m.priority}`}
                                        >
                                            {m.priority}
                                        </span>
                                    </div>
                                    <div
                                        style={{
                                            color: "var(--muted)",
                                            marginTop: 4
                                        }}
                                    >
                                        {fmt(m.originalStartMs)} →{" "}
                                        {fmt(m.newStartMs)}
                                        {m.delayMinutes !== null &&
                                            ` (+${m.delayMinutes} min)`}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}

                    <div style={{ display: "flex", gap: 8 }}>
                        <button
                            type="button"
                            className="btn"
                            onClick={onDiscard}
                        >
                            Discard
                        </button>
                        <button
                            type="button"
                            className="btn btn-primary"
                            style={{ flex: 1, justifyContent: "center" }}
                            disabled={isConfirming}
                            onClick={onConfirm}
                        >
                            {isConfirming
                                ? "Committing..."
                                : "Confirm & Commit"}
                        </button>
                    </div>
                </>
            )}
        </div>
    );
};
