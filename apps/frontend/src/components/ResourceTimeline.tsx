import React, { useCallback, useMemo, useRef } from "react";
import {
    bookingUsesResource,
    simulateCascade,
    ResourceSpec,
    ScheduledBooking
} from "@ot-broker/scheduling-rules";
import { BookingDto, ResourceDto } from "../types/api";

export type ZoomLevel = "day" | "12h" | "4h";

interface ResourceTimelineProps {
    resources: ResourceDto[];
    bookings: BookingDto[];
    windowStartMs: number;
    zoom: ZoomLevel;
    timeZone: string;
    onRequestReschedule: (
        booking: BookingDto,
        newStartMs: number,
        newEndMs: number
    ) => void;
    onClientValidationError: (message: string) => void;
}

const ZOOM_HOURS: Record<ZoomLevel, number> = {
    day: 24,
    "12h": 12,
    "4h": 4
};

const TRACK_WIDTH_PX = 1100;

interface TimelineRowProps {
    resource: ResourceDto;
    rowBookings: BookingDto[];
    windowStartMs: number;
    windowEndMs: number;
    timeZone: string;
    onDragStart: (
        e: React.DragEvent<HTMLDivElement>,
        booking: BookingDto
    ) => void;
    onDropOnTrack: (e: React.DragEvent<HTMLDivElement>) => void;
}

const TimelineRow = React.memo<TimelineRowProps>(
    ({
        resource,
        rowBookings,
        windowStartMs,
        windowEndMs,
        timeZone,
        onDragStart,
        onDropOnTrack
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

        return (
            <div className="timeline-row">
                <div className="resource-label-col">
                    <strong>{resource.name}</strong>
                    <div style={{ fontSize: 11, color: "var(--muted)" }}>
                        {resource.type} • {resource.turnoverBufferMinutes}m buffer
                    </div>
                </div>
                <div
                    className="timeline-track"
                    style={{ width: TRACK_WIDTH_PX }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={onDropOnTrack}
                >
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
                        const leftPx =
                            ((clampedStart - windowStartMs) / totalMs) *
                            TRACK_WIDTH_PX;
                        const widthPx = Math.max(
                            24,
                            ((clampedEnd - clampedStart) / totalMs) *
                                TRACK_WIDTH_PX
                        );

                        const bufferClampedStart = Math.max(endMs, windowStartMs);
                        const bufferClampedEnd = Math.min(
                            effectiveEndMs,
                            windowEndMs
                        );
                        const bufferLeftPx =
                            ((bufferClampedStart - windowStartMs) / totalMs) *
                            TRACK_WIDTH_PX;
                        const bufferWidthPx = Math.max(
                            0,
                            ((bufferClampedEnd - bufferClampedStart) / totalMs) *
                                TRACK_WIDTH_PX
                        );

                        return (
                            <React.Fragment key={booking._id}>
                                <div
                                    draggable={
                                        booking.status === "CONFIRMED" ||
                                        booking.status === "NEEDS_MANUAL_ACTION"
                                    }
                                    onDragStart={(e) => onDragStart(e, booking)}
                                    className={`booking-block priority-${booking.priority} status-${booking.status}`}
                                    style={{ left: leftPx, width: widthPx }}
                                    title={`${booking.surgeryName} (${booking.patientReference}) | ${formatTime(startMs)}–${formatTime(endMs)} | ${booking.priority} | ${booking.status}`}
                                >
                                    <div style={{ fontWeight: 600 }}>
                                        {booking.surgeryName}
                                    </div>
                                    <div style={{ fontSize: 10, opacity: 0.9 }}>
                                        {booking.patientReference} •{" "}
                                        {formatTime(startMs)}–{formatTime(endMs)}
                                    </div>
                                </div>
                                {bufferWidthPx > 1 && (
                                    <div
                                        className="buffer-block"
                                        style={{
                                            left: bufferLeftPx,
                                            width: bufferWidthPx
                                        }}
                                        title={`Turnover buffer (${resource.turnoverBufferMinutes} min)`}
                                    />
                                )}
                            </React.Fragment>
                        );
                    })}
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
    onRequestReschedule,
    onClientValidationError
}) => {
    const draggedBookingRef = useRef<BookingDto | null>(null);
    const hours = ZOOM_HOURS[zoom];
    const windowEndMs = windowStartMs + hours * 3600_000;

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

    const ticks = useMemo(() => {
        const count = zoom === "day" ? 12 : zoom === "12h" ? 12 : 8;
        const stepMs = (windowEndMs - windowStartMs) / count;
        const fmt = new Intl.DateTimeFormat("en-GB", {
            timeZone,
            month: "short",
            day: "numeric",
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

    const handleDragStart = useCallback(
        (e: React.DragEvent<HTMLDivElement>, booking: BookingDto) => {
            draggedBookingRef.current = booking;
            e.dataTransfer.setData("text/plain", booking._id);
        },
        []
    );

    const handleDropOnTrack = useCallback(
        (e: React.DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            const booking = draggedBookingRef.current;
            draggedBookingRef.current = null;
            if (!booking) return;

            const rect = e.currentTarget.getBoundingClientRect();
            const offsetX = Math.max(0, Math.min(rect.width, e.clientX - rect.left));
            const ratio = offsetX / rect.width;
            const rawStartMs =
                windowStartMs + ratio * (windowEndMs - windowStartMs);

            // Snap to 15-minute grid.
            const snapMs = 15 * 60_000;
            const snappedStartMs = Math.round(rawStartMs / snapMs) * snapMs;
            const durationMs =
                new Date(booking.endTime).getTime() -
                new Date(booking.startTime).getTime();
            const snappedEndMs = snappedStartMs + durationMs;

            // Client-side validation using the exact shared @ot-broker/scheduling-rules logic.
            const simulation = simulateCascade(
                {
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
                },
                sharedBookings,
                resourceMap,
                { nowMs: Date.now() }
            );

            if (!simulation.allowed) {
                onClientValidationError(
                    simulation.reason ?? "Selected slot violates scheduling rules"
                );
                return;
            }

            onRequestReschedule(booking, snappedStartMs, snappedEndMs);
        },
        [
            windowStartMs,
            windowEndMs,
            sharedBookings,
            resourceMap,
            onRequestReschedule,
            onClientValidationError
        ]
    );

    return (
        <div className="timeline-shell">
            <div className="timeline-header">
                <div className="resource-label-col">
                    <strong>Resource ({timeZone})</strong>
                </div>
                <div
                    className="timeline-axis"
                    style={{ width: TRACK_WIDTH_PX }}
                >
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
            {resources.map((resource) => {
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
                        onDragStart={handleDragStart}
                        onDropOnTrack={handleDropOnTrack}
                    />
                );
            })}
        </div>
    );
};
