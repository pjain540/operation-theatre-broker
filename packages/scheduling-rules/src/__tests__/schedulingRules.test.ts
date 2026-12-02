import {
    canPreempt,
    findBookingConflicts,
    getUniqueResourceIds,
    hasBufferedConflict,
    intervalsOverlap,
    simulateCascade,
    ResourceSpec,
    ScheduledBooking
} from "../index";

const makeResources = (): Map<string, ResourceSpec> => {
    const map = new Map<string, ResourceSpec>();
    map.set("t1", {
        id: "t1",
        name: "Theatre 1",
        type: "THEATRE",
        turnoverBufferMinutes: 20
    });
    map.set("s1", {
        id: "s1",
        name: "Dr. Smith",
        type: "SURGEON",
        turnoverBufferMinutes: 10
    });
    map.set("a1", {
        id: "a1",
        name: "Dr. Jones",
        type: "ANAESTHETIST",
        turnoverBufferMinutes: 10
    });
    map.set("k1", {
        id: "k1",
        name: "Ortho Kit",
        type: "EQUIPMENT_KIT",
        turnoverBufferMinutes: 40
    });
    return map;
};

describe("@ot-broker/scheduling-rules", () => {
    it("treats interval boundaries as half-open [start, end) with turnover buffers", () => {
        const startA = Date.parse("2026-06-01T10:00:00Z");
        const endA = Date.parse("2026-06-01T11:00:00Z");

        // Half-open [10:00, 11:00) and [11:00, 12:00) do not overlap without buffer
        expect(
            intervalsOverlap(
                startA,
                endA,
                endA,
                Date.parse("2026-06-01T12:00:00Z")
            )
        ).toBe(false);

        // With 20m buffer, [10:00, 11:20) conflicts with 11:00 and 11:19, but NOT 11:20
        expect(
            hasBufferedConflict(
                Date.parse("2026-06-01T11:00:00Z"),
                Date.parse("2026-06-01T12:00:00Z"),
                startA,
                endA,
                20
            )
        ).toBe(true);

        expect(
            hasBufferedConflict(
                Date.parse("2026-06-01T11:19:00Z"),
                Date.parse("2026-06-01T12:00:00Z"),
                startA,
                endA,
                20
            )
        ).toBe(true);

        expect(
            hasBufferedConflict(
                Date.parse("2026-06-01T11:20:00Z"),
                Date.parse("2026-06-01T12:00:00Z"),
                startA,
                endA,
                20
            )
        ).toBe(false);
    });

    it("deduplicates double-hat staff (surgeon also acting as anaesthetist)", () => {
        const uniqueIds = getUniqueResourceIds({
            theatreId: "t1",
            surgeonId: "s1",
            anaesthetistId: "s1",
            equipmentKitId: "k1"
        });
        expect(uniqueIds).toEqual(["t1", "s1", "k1"]);

        const resourceMap = makeResources();
        const existing: ScheduledBooking[] = [
            {
                id: "b1",
                patientReference: "P1",
                surgeryName: "Case 1",
                theatreId: "t1",
                surgeonId: "s1",
                anaesthetistId: "s1",
                equipmentKitId: "k1",
                startMs: Date.parse("2026-06-01T09:00:00Z"),
                endMs: Date.parse("2026-06-01T10:00:00Z"),
                priority: "ELECTIVE",
                status: "CONFIRMED"
            }
        ];

        const conflicts = findBookingConflicts(
            {
                patientReference: "P2",
                surgeryName: "Case 2",
                theatreId: "t1",
                surgeonId: "s1",
                anaesthetistId: "s1",
                equipmentKitId: "k1",
                startMs: Date.parse("2026-06-01T09:30:00Z"),
                endMs: Date.parse("2026-06-01T10:30:00Z"),
                priority: "ELECTIVE"
            },
            existing,
            resourceMap,
            Date.parse("2026-06-01T08:00:00Z")
        );
        expect(conflicts).toHaveLength(1);
    });

    it("preserves exact UTC duration across a DST spring-forward transition", () => {
        // 2026-03-08 is US DST spring-forward (02:00 EST -> 03:00 EDT).
        // 06:30 UTC (01:30 EST) to 07:30 UTC (03:30 EDT) is 60 minutes in UTC.
        const startMs = Date.parse("2026-03-08T06:30:00Z");
        const endMs = Date.parse("2026-03-08T07:30:00Z");
        expect((endMs - startMs) / 60_000).toBe(60);

        const nyFormatter = new Intl.DateTimeFormat("en-US", {
            timeZone: "America/New_York",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false
        });
        expect(nyFormatter.format(new Date(startMs))).toBe("01:30");
        expect(nyFormatter.format(new Date(endMs))).toBe("03:30");

        const resourceMap = makeResources();
        const result = simulateCascade(
            {
                patientReference: "DST-P1",
                surgeryName: "DST Surgery",
                theatreId: "t1",
                surgeonId: "s1",
                anaesthetistId: "a1",
                equipmentKitId: "k1",
                startMs,
                endMs,
                priority: "ELECTIVE"
            },
            [],
            resourceMap,
            { nowMs: startMs - 3600_000 }
        );
        expect(result.allowed).toBe(true);
    });

    it("enforces priority preemption hierarchy and never bumps equal priority", () => {
        expect(canPreempt("EMERGENCY", "URGENT")).toBe(true);
        expect(canPreempt("EMERGENCY", "ELECTIVE")).toBe(true);
        expect(canPreempt("URGENT", "ELECTIVE")).toBe(true);
        expect(canPreempt("URGENT", "URGENT")).toBe(false);
        expect(canPreempt("EMERGENCY", "EMERGENCY")).toBe(false);
        expect(canPreempt("ELECTIVE", "URGENT")).toBe(false);
    });
});
