import React, { useCallback, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
    apiFetchBookings,
    apiFetchResources,
    apiRescheduleBooking
} from "../api/client";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";
import { useRealtimeStream } from "../hooks/useRealtimeStream";
import { BookingDto, DryRunResponse } from "../types/api";
import {
    LiveDragState,
    ResourceTimeline,
    ZoomLevel
} from "../components/ResourceTimeline";
import { WhatIfPanel } from "../components/WhatIfPanel";
import { RefreshButton } from "../components/RefreshButton";

const TIMEZONES = [
    "UTC",
    "America/New_York",
    "Europe/London",
    "Asia/Kolkata",
    "Australia/Sydney"
];

const TimelinePage: React.FC = () => {
    const { token, user, hospitalTimeZone, setHospitalTimeZone } = useAuth();
    const toast = useToast();
    const queryClient = useQueryClient();
    const streamStatus = useRealtimeStream(token);

    const [zoom, setZoom] = useState<ZoomLevel>("12h");
    const [windowStartMs, setWindowStartMs] = useState<number>(() => {
        const d = new Date();
        d.setMinutes(0, 0, 0);
        return d.getTime();
    });

    const [feedback, setFeedback] = useState<string | null>(null);
    const [dragCheckState, setDragCheckState] = useState<LiveDragState | null>(
        null
    );
    const [whatIfPreview, setWhatIfPreview] = useState<DryRunResponse | null>(
        null
    );
    const [pendingReschedule, setPendingReschedule] = useState<{
        booking: BookingDto;
        startTime: string;
        endTime: string;
    } | null>(null);
    const [isCommitting, setIsCommitting] = useState(false);

    const resourcesQuery = useQuery({
        queryKey: ["resources"],
        queryFn: () => apiFetchResources(token!),
        enabled: Boolean(token)
    });

    const bookingsQuery = useQuery({
        queryKey: ["bookings"],
        queryFn: () => apiFetchBookings(token!),
        enabled: Boolean(token)
    });

    const resources = resourcesQuery.data ?? [];
    const bookings = bookingsQuery.data ?? [];

    const stats = useMemo(() => {
        const confirmed = bookings.filter((b) => b.status === "CONFIRMED").length;
        const held = bookings.filter((b) => b.status === "HELD").length;
        const manual = bookings.filter(
            (b) => b.status === "NEEDS_MANUAL_ACTION"
        );
        return {
            total: confirmed + held,
            confirmed,
            held,
            manual
        };
    }, [bookings]);

    const handleRequestReschedule = useCallback(
        async (booking: BookingDto, newStartMs: number, newEndMs: number) => {
            if (!token) return;
            setFeedback(null);
            const startTime = new Date(newStartMs).toISOString();
            const endTime = new Date(newEndMs).toISOString();
            try {
                const preview = (await apiRescheduleBooking(
                    token,
                    booking._id,
                    startTime,
                    endTime,
                    booking.version,
                    true
                )) as DryRunResponse;
                setWhatIfPreview(preview);
                setPendingReschedule({ booking, startTime, endTime });
                toast.info(
                    preview.data.bumpedMoves.length > 0
                        ? `Dry-run: ${preview.data.bumpedMoves.length} booking(s) would be bumped.`
                        : "Dry-run: slot is available with zero conflicts."
                );
            } catch (err) {
                const msg =
                    err instanceof Error
                        ? err.message
                        : "Reschedule preview failed";
                setFeedback(msg);
                toast.error(msg);
            }
        },
        [token, toast]
    );

    const handleConfirmReschedule = async () => {
        if (!token || !pendingReschedule) return;
        setIsCommitting(true);
        setFeedback(null);
        try {
            await apiRescheduleBooking(
                token,
                pendingReschedule.booking._id,
                pendingReschedule.startTime,
                pendingReschedule.endTime,
                pendingReschedule.booking.version,
                false
            );
            setWhatIfPreview(null);
            setPendingReschedule(null);
            setDragCheckState(null);
            setFeedback(null);
            toast.success("Surgery rescheduled successfully.");
            await queryClient.invalidateQueries({ queryKey: ["bookings"] });
        } catch (err) {
            const msg = err instanceof Error ? err.message : "Commit failed";
            setFeedback(msg);
            toast.error(msg);
        } finally {
            setIsCommitting(false);
        }
    };

    const canWrite =
        user?.isAdmin ||
        user?.roles.includes("SCHEDULER") ||
        user?.roles.includes("EMERGENCY_COORDINATOR");

    return (
        <div>
            <div className="page-header">
                <h1 className="page-title">Dashboard / OT Schedule</h1>
                <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
                    <span className="pill pill-CONFIRMED">
                        Stream: {streamStatus}
                    </span>
                    <RefreshButton queryKeys={[["bookings"], ["resources"]]} />
                    {canWrite && (
                        <Link className="btn btn-primary" to="/bookings/new">
                            + New Booking
                        </Link>
                    )}
                </div>
            </div>

            <div className="page-content">
                {stats.manual.length > 0 && (
                    <div className="alert-banner">
                        <strong>
                            NEEDS MANUAL ACTION ({stats.manual.length}):
                        </strong>{" "}
                        {stats.manual
                            .map(
                                (b) =>
                                    `${b.surgeryName} (${b.patientReference}) had no valid slot within 48h`
                            )
                            .join(" • ")}
                    </div>
                )}

                <div className="kpi-grid">
                    <div className="kpi-card">
                        <div style={{ fontSize: 12, color: "var(--muted)" }}>
                            Active Schedule
                        </div>
                        <div className="kpi-value">{stats.total}</div>
                    </div>
                    <div className="kpi-card">
                        <div style={{ fontSize: 12, color: "var(--muted)" }}>
                            Confirmed
                        </div>
                        <div className="kpi-value" style={{ color: "#16a34a" }}>
                            {stats.confirmed}
                        </div>
                    </div>
                    <div className="kpi-card">
                        <div style={{ fontSize: 12, color: "var(--muted)" }}>
                            Active Holds
                        </div>
                        <div className="kpi-value" style={{ color: "#d97706" }}>
                            {stats.held}
                        </div>
                    </div>
                    <div className="kpi-card">
                        <div style={{ fontSize: 12, color: "var(--muted)" }}>
                            Needs Manual Action
                        </div>
                        <div className="kpi-value" style={{ color: "#dc2626" }}>
                            {stats.manual.length}
                        </div>
                    </div>
                </div>

                <div className="controls-bar">
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <button
                            type="button"
                            className="btn"
                            onClick={() =>
                                setWindowStartMs((prev) => prev - 4 * 3600_000)
                            }
                        >
                            ← 4h
                        </button>
                        <button
                            type="button"
                            className="btn"
                            onClick={() =>
                                setWindowStartMs((prev) => prev + 4 * 3600_000)
                            }
                        >
                            4h →
                        </button>
                        {(["day", "12h", "4h"] as ZoomLevel[]).map((z) => (
                            <button
                                key={z}
                                type="button"
                                className={`btn ${zoom === z ? "btn-primary" : ""}`}
                                onClick={() => setZoom(z)}
                            >
                                {z}
                            </button>
                        ))}
                    </div>

                    <div className="timeline-legend">
                        <span className="legend-item">
                            <span
                                className="legend-dot"
                                style={{ background: "var(--emergency)" }}
                            />
                            Emergency
                        </span>
                        <span className="legend-item">
                            <span
                                className="legend-dot"
                                style={{ background: "var(--urgent)" }}
                            />
                            Urgent
                        </span>
                        <span className="legend-item">
                            <span
                                className="legend-dot"
                                style={{ background: "var(--elective)" }}
                            />
                            Elective
                        </span>
                        <span className="legend-item">
                            <span
                                className="legend-dot"
                                style={{
                                    background:
                                        "repeating-linear-gradient(-45deg,#2563eb,#2563eb 3px,#93c5fd 3px,#93c5fd 6px)"
                                }}
                            />
                            Hold
                        </span>
                        <span className="legend-item">
                            <span
                                className="legend-dot"
                                style={{ background: "#cbd5e1" }}
                            />
                            Turnover
                        </span>
                    </div>

                    <div
                        style={{ display: "flex", gap: 8, alignItems: "center" }}
                    >
                        <label style={{ fontSize: 13, color: "var(--muted)" }}>
                            Hospital TZ:
                        </label>
                        <select
                            className="select"
                            style={{ width: 170 }}
                            value={hospitalTimeZone}
                            onChange={(e) => setHospitalTimeZone(e.target.value)}
                        >
                            {TIMEZONES.map((tz) => (
                                <option key={tz} value={tz}>
                                    {tz}
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {feedback && (
                    <div
                        className="card"
                        style={{ marginBottom: 14, padding: "10px 14px" }}
                    >
                        {feedback}
                    </div>
                )}

                <div className="timeline-workspace">
                    <ResourceTimeline
                        resources={resources}
                        bookings={bookings}
                        windowStartMs={windowStartMs}
                        zoom={zoom}
                        timeZone={hospitalTimeZone}
                        cascadePreview={whatIfPreview}
                        onDragPreviewChange={(state) => {
                            if (state) setDragCheckState(state);
                        }}
                        onRequestReschedule={handleRequestReschedule}
                        onClientValidationError={(msg, state) => {
                            setFeedback(msg);
                            toast.warn(msg);
                            if (state) setDragCheckState(state);
                        }}
                    />

                    <WhatIfPanel
                        preview={whatIfPreview}
                        dragCheckState={dragCheckState}
                        timeZone={hospitalTimeZone}
                        isConfirming={isCommitting}
                        onConfirm={handleConfirmReschedule}
                        onDiscard={() => {
                            setWhatIfPreview(null);
                            setPendingReschedule(null);
                            setDragCheckState(null);
                        }}
                    />
                </div>
            </div>
        </div>
    );
};

export default TimelinePage;
