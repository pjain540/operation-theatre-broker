import React, { useCallback, useMemo, useRef, useState } from "react";
import {
    bookingUsesResource,
    getUniqueAssignedResources,
    hasBufferedConflict,
    isBookingOccupying,
    simulateCascade,
    ResourceRole,
    ResourceSpec,
    ScheduledBooking
} from "@ot-broker/scheduling-rules";
import { BookingDto, DryRunResponse, ResourceDto } from "../types/api";

export type ZoomLevel = "day" | "12h" | "4h";

export interface ResourceDragCheck {
    resourceId: string;
    resourceName: string;
    ok: boolean;
    detail: string;
}

export interface LiveDragState {
    booking: BookingDto;
    proposedStartMs: number;
    proposedEndMs: number;
    valid: boolean;
    reason?: string;
    checks: ResourceDragCheck[];
    cursorX: number;
    cursorY: number;
}

interface ResourceTimelineProps {
    resources: ResourceDto[];
    bookings: BookingDto[];
    windowStartMs: number;
    zoom: ZoomLevel;
    timeZone: string;
    cascadePreview?: DryRunResponse | null;
    onDragPreviewChange?: (state: LiveDragState | null) => void;
    onRequestReschedule: (
        booking: BookingDto,
        newStartMs: number,
        newEndMs: number
    ) => void;
    onClientValidationError: (
        message: string,
        dragState?: LiveDragState
    ) => void;
}

const ZOOM_HOURS: Record<ZoomLevel, number> = {
    day: 24,
    "12h": 12,
    "4h": 4
};

const GROUP_ORDER: Array<{ type: ResourceRole; label: string }> = [
    { type: "THEATRE", label: "Theatres" },
    { type: "SURGEON", label: "Surgeons" },
    { type: "ANAESTHETIST", label: "Anaesthetists" },
    { type: "EQUIPMENT_KIT", label: "Equipment" }
];

const TRACK_WIDTH_PX = 960;

interface TimelineRowProps {
    resource: ResourceDto;
    rowBookings: BookingDto[];
    windowStartMs: number;
    windowEndMs: number;
    timeZone: string;
    nowMs: number;
    dragState: LiveDragState | null;
    cascadePreview: DryRunResponse | null;
    onDragStart: (
        e: React.DragEvent<HTMLDivElement>,
        booking: BookingDto
    ) => void;
    onDragOverTrack: (e: React.DragEvent<HTMLDivElement>) => void;
    onDropOnTrack: (e: React.DragEvent<HTMLDivElement>) => void;
    onDragEnd: () => void;
}

const TimelineRow = React.memo<TimelineRowProps>(
    ({
        resource,
        rowBookings,
        windowStartMs,
        windowEndMs,
        timeZone,
        nowMs,
        dragState,
        cascadePreview,
        onDragStart,
        onDragOverTrack,
        onDropOnTrack,
        onDragEnd
    }) => {
        const totalMs = windowEndMs - windowStartMs;

        const formatTime = useCallback(
            (ms: number) =>
                new Intl.DateTimeFormat("en-GB", {
                    timeZone,
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false
                }).format(new Date(ms)),
            [timeZone]
        );

        const toPx = (ms: number) =>
            ((ms - windowStartMs) / totalMs) * TRACK_WIDTH_PX;

        const bumpedMoveMap = useMemo(() => {
            const m = new Map<
                string,
                NonNullable<DryRunResponse["data"]["bumpedMoves"]>[number]
            >();
            for (const move of cascadePreview?.data.bumpedMoves ?? []) {
                m.set(move.bookingId, move);
            }
            return m;
        }, [cascadePreview]);

        const showNowLine = nowMs >= windowStartMs && nowMs <= windowEndMs;
        const dragUsesThisResource =
            dragState !== null &&
            bookingUsesResource(
                {
                    theatreId: dragState.booking.theatreId,
                    surgeonId: dragState.booking.surgeonId,
                    anaesthetistId: dragState.booking.anaesthetistId,
                    equipmentKitId: dragState.booking.equipmentKitId
                },
                resource._id
            );

        return (
            <div className="timeline-row">
                <div className="resource-label-col">
                    <strong>{resource.name}</strong>
                    <div style={{ fontSize: 11, color: "var(--muted)" }}>
                        {resource.turnoverBufferMinutes}m turnover
                    </div>
                </div>
                <div
                    className="timeline-track"
                    style={{ width: TRACK_WIDTH_PX }}
                    onDragOver={onDragOverTrack}
                    onDrop={onDropOnTrack}
                >
                    {showNowLine && (
                        <div
                            className="now-line"
                            style={{ left: toPx(nowMs) }}
                        />
                    )}

                    {rowBookings.map((booking) => {
                        const startMs = new Date(booking.startTime).getTime();
                        const endMs = new Date(booking.endTime).getTime();
                        const bufferMs = resource.turnoverBufferMinutes * 60_000;
                        const effectiveEndMs = endMs + bufferMs;

                        if (
                            effectiveEndMs <= windowStartMs ||
                            startMs >= windowEndMs
                        ) {
                            return null;
                        }

                        const clampedStart = Math.max(startMs, windowStartMs);
                        const clampedEnd = Math.min(endMs, windowEndMs);
                        const leftPx = toPx(clampedStart);
                        const widthPx = Math.max(
                            24,
                            toPx(clampedEnd) - leftPx
                        );

                        const bufferStart = Math.max(endMs, windowStartMs);
                        const bufferEnd = Math.min(effectiveEndMs, windowEndMs);
                        const bufferLeftPx = toPx(bufferStart);
                        const bufferWidthPx = Math.max(
                            0,
                            toPx(bufferEnd) - bufferLeftPx
                        );

                        const isBeingDragged =
                            dragState?.booking._id === booking._id;
                        const bumpedMove = bumpedMoveMap.get(booking._id);

                        return (
                            <React.Fragment key={booking._id}>
                                {isBeingDragged || bumpedMove ? (
                                    <div
                                        className="booking-ghost-current"
                                        style={{ left: leftPx, width: widthPx }}
                                    >
                                        {booking.surgeryName}
                                    </div>
                                ) : null}

                                {!bumpedMove && (
                                    <div
                                        draggable={
                                            booking.status === "CONFIRMED" ||
                                            booking.status ===
                                                "NEEDS_MANUAL_ACTION"
                                        }
                                        onDragStart={(e) =>
                                            onDragStart(e, booking)
                                        }
                                        onDragEnd={onDragEnd}
                                        className={`booking-block priority-${booking.priority} status-${booking.status}`}
                                        style={{
                                            left: leftPx,
                                            width: widthPx,
                                            opacity: isBeingDragged ? 0.35 : 1
                                        }}
                                        title={`${booking.surgeryName} (${booking.patientReference}) | ${formatTime(startMs)}–${formatTime(endMs)} | ${booking.priority} | ${booking.status}`}
                                    >
                                        <div style={{ fontWeight: 600 }}>
                                            {booking.surgeryName}
                                        </div>
                                        <div
                                            style={{ fontSize: 10, opacity: 0.9 }}
                                        >
                                            {formatTime(startMs)}–
                                            {formatTime(endMs)}
                                        </div>
                                    </div>
                                )}

                                {bumpedMove &&
                                    bumpedMove.newStartMs !== null &&
                                    bumpedMove.newEndMs !== null && (
                                        <div
                                            className={`booking-ghost-proposed priority-${booking.priority}`}
                                            style={{
                                                left: toPx(
                                                    Math.max(
                                                        bumpedMove.newStartMs,
                                                        windowStartMs
                                                    )
                                                ),
                                                width: Math.max(
                                                    28,
                                                    toPx(
                                                        Math.min(
                                                            bumpedMove.newEndMs,
                                                            windowEndMs
                                                        )
                                                    ) -
                                                        toPx(
                                                            Math.max(
                                                                bumpedMove.newStartMs,
                                                                windowStartMs
                                                            )
                                                        )
                                                ),
                                                backgroundColor:
                                                    booking.priority ===
                                                    "URGENT"
                                                        ? "var(--urgent)"
                                                        : "var(--elective)"
                                            }}
                                        >
                                            →{" "}
                                            {formatTime(bumpedMove.newStartMs)}{" "}
                                            {booking.surgeryName}
                                        </div>
                                    )}

                                {bufferWidthPx > 1 && !bumpedMove && (
                                    <div
                                        className="buffer-block"
                                        style={{
                                            left: bufferLeftPx,
                                            width: bufferWidthPx
                                        }}
                                        title={`Turnover buffer (${resource.turnoverBufferMinutes} min)`}
                                    >
                                        {bufferWidthPx > 46 ? "turnover" : ""}
                                    </div>
                                )}
                            </React.Fragment>
                        );
                    })}

                    {dragUsesThisResource && dragState && (
                        <div
                            className={`booking-ghost-proposed priority-${dragState.booking.priority} ${
                                dragState.valid ? "valid" : "invalid"
                            }`}
                            style={{
                                left: toPx(
                                    Math.max(
                                        dragState.proposedStartMs,
                                        windowStartMs
                                    )
                                ),
                                width: Math.max(
                                    28,
                                    toPx(
                                        Math.min(
                                            dragState.proposedEndMs,
                                            windowEndMs
                                        )
                                    ) -
                                        toPx(
                                            Math.max(
                                                dragState.proposedStartMs,
                                                windowStartMs
                                            )
                                        )
                                ),
                                backgroundColor:
                                    dragState.booking.priority === "EMERGENCY"
                                        ? "var(--emergency)"
                                        : dragState.booking.priority ===
                                            "URGENT"
                                          ? "var(--urgent)"
                                          : "var(--elective)"
                            }}
                        >
                            {dragState.booking.surgeryName} ·{" "}
                            {formatTime(dragState.proposedStartMs)}
                        </div>
                    )}
                </div>
            </div>
        );
    }
);

TimelineRow.displayName = "TimelineRow";

export const ResourceTimeline: React.FC<ResourceTimelineProps> = ({
    resources,
    bookings,
    windowStartMs,
    zoom,
    timeZone,
    cascadePreview = null,
    onDragPreviewChange,
    onRequestReschedule,
    onClientValidationError
}) => {
    const draggedBookingRef = useRef<BookingDto | null>(null);
    const [dragState, setDragState] = useState<LiveDragState | null>(null);

    const hours = ZOOM_HOURS[zoom];
    const windowEndMs = windowStartMs + hours * 3600_000;
    const nowMs = Date.now();

    const formatTime = useCallback(
        (ms: number) =>
            new Intl.DateTimeFormat("en-GB", {
                timeZone,
                hour: "2-digit",
                minute: "2-digit",
                hour12: false
            }).format(new Date(ms)),
        [timeZone]
    );

    const resourceMap = useMemo(() => {
        const map = new Map<string, ResourceSpec>();
        for (const r of resources) {
            map.set(r._id, {
                id: r._id,
                name: r.name,
                type: r.type,
                turnoverBufferMinutes: r.turnoverBufferMinutes
            });
        }
        return map;
    }, [resources]);

    const sharedBookings = useMemo<ScheduledBooking[]>(
        () =>
            bookings.map((b) => ({
                id: b._id,
                patientReference: b.patientReference,
                surgeryName: b.surgeryName,
                theatreId: b.theatreId,
                surgeonId: b.surgeonId,
                anaesthetistId: b.anaesthetistId,
                equipmentKitId: b.equipmentKitId,
                startMs: new Date(b.startTime).getTime(),
                endMs: new Date(b.endTime).getTime(),
                priority: b.priority,
                status: b.status,
                holdExpiresAtMs: b.holdExpiresAt
                    ? new Date(b.holdExpiresAt).getTime()
                    : undefined
            })),
        [bookings]
    );

    const activeBookings = useMemo(
        () =>
            bookings.filter(
                (b) => b.status === "CONFIRMED" || b.status === "HELD"
            ),
        [bookings]
    );

    const groupedResources = useMemo(() => {
        return GROUP_ORDER.map((grp) => ({
            ...grp,
            items: resources.filter((r) => r.type === grp.type)
        })).filter((grp) => grp.items.length > 0);
    }, [resources]);

    const ticks = useMemo(() => {
        const count = zoom === "day" ? 12 : zoom === "12h" ? 12 : 8;
        const stepMs = (windowEndMs - windowStartMs) / count;
        const fmt = new Intl.DateTimeFormat("en-GB", {
            timeZone,
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
        });
        return Array.from({ length: count }, (_, i) => {
            const ms = windowStartMs + i * stepMs;
            return {
                leftPx: (i / count) * TRACK_WIDTH_PX,
                label: fmt.format(new Date(ms))
            };
        });
    }, [windowStartMs, windowEndMs, zoom, timeZone]);

    const evaluateDrop = useCallback(
        (
            booking: BookingDto,
            e: React.DragEvent<HTMLDivElement>
        ): LiveDragState => {
            const rect = e.currentTarget.getBoundingClientRect();
            const offsetX = Math.max(
                0,
                Math.min(rect.width, e.clientX - rect.left)
            );
            const ratio = offsetX / rect.width;
            const rawStartMs =
                windowStartMs + ratio * (windowEndMs - windowStartMs);

            const snapMs = 15 * 60_000;
            const snappedStartMs = Math.round(rawStartMs / snapMs) * snapMs;
            const durationMs =
                new Date(booking.endTime).getTime() -
                new Date(booking.startTime).getTime();
            const snappedEndMs = snappedStartMs + durationMs;

            const candidate = {
                id: booking._id,
                patientReference: booking.patientReference,
                surgeryName: booking.surgeryName,
                theatreId: booking.theatreId,
                surgeonId: booking.surgeonId,
                anaesthetistId: booking.anaesthetistId,
                equipmentKitId: booking.equipmentKitId,
                startMs: snappedStartMs,
                endMs: snappedEndMs,
                priority: booking.priority
            };

            const simulation = simulateCascade(
                candidate,
                sharedBookings,
                resourceMap,
                { nowMs: Date.now() }
            );

            const assigned = getUniqueAssignedResources(candidate, resourceMap);
            const checks: ResourceDragCheck[] = assigned.map((res) => {
                const blocker = sharedBookings.find((other) => {
                    if (other.id === booking._id) return false;
                    if (!isBookingOccupying(other, Date.now())) return false;
                    const uses =
                        other.theatreId === res.id ||
                        other.surgeonId === res.id ||
                        other.anaesthetistId === res.id ||
                        other.equipmentKitId === res.id;
                    if (!uses) return false;
                    return hasBufferedConflict(
                        snappedStartMs,
                        snappedEndMs,
                        other.startMs,
                        other.endMs,
                        res.turnoverBufferMinutes
                    );
                });

                if (!blocker) {
                    return {
                        resourceId: res.id,
                        resourceName: res.name,
                        ok: true,
                        detail: "Free for selected window"
                    };
                }

                const freeFromMs =
                    blocker.endMs + res.turnoverBufferMinutes * 60_000;
                return {
                    resourceId: res.id,
                    resourceName: res.name,
                    ok: false,
                    detail: `Busy (${blocker.surgeryName}) until ${formatTime(freeFromMs)}`
                };
            });

            return {
                booking,
                proposedStartMs: snappedStartMs,
                proposedEndMs: snappedEndMs,
                valid: simulation.allowed,
                reason: simulation.reason,
                checks,
                cursorX: e.clientX,
                cursorY: e.clientY
            };
        },
        [windowStartMs, windowEndMs, sharedBookings, resourceMap, formatTime]
    );

    const handleDragStart = useCallback(
        (e: React.DragEvent<HTMLDivElement>, booking: BookingDto) => {
            draggedBookingRef.current = booking;
            e.dataTransfer.setData("text/plain", booking._id);
            e.dataTransfer.effectAllowed = "move";
        },
        []
    );

    const handleDragOverTrack = useCallback(
        (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            const booking = draggedBookingRef.current;
            if (!booking) return;

            const next = evaluateDrop(booking, e);
            setDragState(next);
            onDragPreviewChange?.(next);
        },
        [evaluateDrop, onDragPreviewChange]
    );

    const handleDragEnd = useCallback(() => {
        draggedBookingRef.current = null;
        setDragState(null);
    }, []);

    const handleDropOnTrack = useCallback(
        (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            const booking = draggedBookingRef.current;
            draggedBookingRef.current = null;
            if (!booking) return;

            const evaluated = evaluateDrop(booking, e);
            setDragState(null);
            onDragPreviewChange?.(evaluated);

            if (!evaluated.valid) {
                onClientValidationError(
                    evaluated.reason ??
                        "Selected slot violates scheduling rules",
                    evaluated
                );
                return;
            }

            onRequestReschedule(
                booking,
                evaluated.proposedStartMs,
                evaluated.proposedEndMs
            );
        },
        [
            evaluateDrop,
            onDragPreviewChange,
            onRequestReschedule,
            onClientValidationError
        ]
    );

    const nowInWindow = nowMs >= windowStartMs && nowMs <= windowEndMs;
    const nowLeftPx =
        ((nowMs - windowStartMs) / (windowEndMs - windowStartMs)) *
        TRACK_WIDTH_PX;

    return (
        <>
            {dragState && (
                <div
                    className="drag-tooltip"
                    style={{
                        left: Math.min(
                            window.innerWidth - 300,
                            dragState.cursorX + 16
                        ),
                        top: Math.max(12, dragState.cursorY + 16)
                    }}
                >
                    <div
                        style={{
                            fontWeight: 700,
                            color: dragState.valid ? "#86efac" : "#fca5a5",
                            marginBottom: 4
                        }}
                    >
                        {dragState.valid
                            ? `Drop to ${formatTime(dragState.proposedStartMs)}–${formatTime(dragState.proposedEndMs)}`
                            : "Can't drop here"}
                    </div>
                    {!dragState.valid && dragState.reason && (
                        <div style={{ opacity: 0.9 }}>{dragState.reason}</div>
                    )}
                </div>
            )}

            <div className="timeline-shell">
                <div className="timeline-header">
                    <div className="resource-label-col">
                        <strong>Resources ({timeZone})</strong>
                    </div>
                    <div
                        className="timeline-axis"
                        style={{ width: TRACK_WIDTH_PX }}
                    >
                        {nowInWindow && (
                            <div
                                className="now-badge"
                                style={{ left: nowLeftPx }}
                            >
                                {formatTime(nowMs)}
                            </div>
                        )}
                        {ticks.map((t) => (
                            <div
                                key={t.leftPx}
                                className="axis-tick"
                                style={{ left: t.leftPx }}
                            >
                                {t.label}
                            </div>
                        ))}
                    </div>
                </div>

                {groupedResources.map((group) => (
                    <React.Fragment key={group.type}>
                        <div className="timeline-group-header">
                            {group.label}
                        </div>
                        {group.items.map((resource) => {
                            const rowBookings = activeBookings.filter((b) =>
                                bookingUsesResource(
                                    {
                                        theatreId: b.theatreId,
                                        surgeonId: b.surgeonId,
                                        anaesthetistId: b.anaesthetistId,
                                        equipmentKitId: b.equipmentKitId
                                    },
                                    resource._id
                                )
                            );

                            return (
                                <TimelineRow
                                    key={resource._id}
                                    resource={resource}
                                    rowBookings={rowBookings}
                                    windowStartMs={windowStartMs}
                                    windowEndMs={windowEndMs}
                                    timeZone={timeZone}
                                    nowMs={nowMs}
                                    dragState={dragState}
                                    cascadePreview={cascadePreview}
                                    onDragStart={handleDragStart}
                                    onDragOverTrack={handleDragOverTrack}
                                    onDropOnTrack={handleDropOnTrack}
                                    onDragEnd={handleDragEnd}
                                />
                            );
                        })}
                    </React.Fragment>
                ))}
            </div>
        </>
    );
};
