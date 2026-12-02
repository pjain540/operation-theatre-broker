import "dotenv/config";
import mongoose from "mongoose";

import connectDatabase from "../config/database";
import Resource from "../modules/resources/models/Resource.model";
import {
    ResourceStatus,
    ResourceType
} from "../modules/resources/resource.types";
import Booking from "../modules/bookings/models/Booking.model";
import {
    BookingPriority,
    BookingStatus
} from "../modules/bookings/booking.types";
import { appendAuditEvent } from "../modules/audit/audit.service";
import { AuditEventType } from "../modules/audit/audit.types";

const ensureResource = async (
    name: string,
    type: ResourceType,
    turnoverBufferMinutes: number
) => {
    const doc = await Resource.findOneAndUpdate(
        { name, type },
        {
            $setOnInsert: {
                name,
                type,
                status: ResourceStatus.ACTIVE,
                turnoverBufferMinutes,
                lockVersion: 0
            }
        },
        { upsert: true, new: true }
    );
    return doc!;
};

const seedData = async (): Promise<void> => {
    await connectDatabase();

    try {
        const ot1 = await ensureResource("OT-1", ResourceType.THEATRE, 20);
        const ot2 = await ensureResource("OT-2", ResourceType.THEATRE, 20);
        await ensureResource("OT-3", ResourceType.THEATRE, 30);

        const drMehta = await ensureResource(
            "Dr. Mehta",
            ResourceType.SURGEON,
            10
        );
        const drIyer = await ensureResource(
            "Dr. Iyer",
            ResourceType.SURGEON,
            10
        );
        const drRao = await ensureResource(
            "Dr. Rao",
            ResourceType.SURGEON,
            10
        );

        const drKulkarni = await ensureResource(
            "Dr. Kulkarni",
            ResourceType.ANAESTHETIST,
            10
        );
        const drNair = await ensureResource(
            "Dr. Nair",
            ResourceType.ANAESTHETIST,
            10
        );

        const kitA = await ensureResource(
            "Kit A (Ortho)",
            ResourceType.EQUIPMENT_KIT,
            40
        );
        const kitB = await ensureResource(
            "Kit B (General)",
            ResourceType.EQUIPMENT_KIT,
            30
        );
        const kitC = await ensureResource(
            "Kit C (Spine)",
            ResourceType.EQUIPMENT_KIT,
            40
        );

        // Anchor seeded bookings to the top of the current hour so they appear
        // immediately on the Dashboard / OT Schedule timeline.
        const base = new Date();
        base.setMinutes(0, 0, 0);
        const atMinutes = (mins: number) =>
            new Date(base.getTime() + mins * 60_000);

        const sampleBookings = [
            {
                patientReference: "SEED-PAT-101",
                surgeryName: "Knee Replacement",
                theatreId: ot1._id,
                surgeonId: drMehta._id,
                anaesthetistId: drKulkarni._id,
                equipmentKitId: kitA._id,
                startTime: atMinutes(60),
                endTime: atMinutes(150),
                priority: BookingPriority.ELECTIVE,
                status: BookingStatus.CONFIRMED
            },
            {
                patientReference: "SEED-PAT-102",
                surgeryName: "Appendectomy",
                theatreId: ot2._id,
                surgeonId: drIyer._id,
                anaesthetistId: drNair._id,
                equipmentKitId: kitB._id,
                startTime: atMinutes(90),
                endTime: atMinutes(150),
                priority: BookingPriority.URGENT,
                status: BookingStatus.CONFIRMED
            },
            {
                patientReference: "SEED-PAT-103",
                surgeryName: "Cholecystectomy",
                theatreId: ot1._id,
                surgeonId: drIyer._id,
                anaesthetistId: drKulkarni._id,
                equipmentKitId: kitB._id,
                startTime: atMinutes(210),
                endTime: atMinutes(285),
                priority: BookingPriority.URGENT,
                status: BookingStatus.CONFIRMED
            },
            {
                patientReference: "SEED-PAT-104",
                surgeryName: "Spine Fusion",
                theatreId: ot2._id,
                surgeonId: drRao._id,
                anaesthetistId: drNair._id,
                equipmentKitId: kitC._id,
                startTime: atMinutes(225),
                endTime: atMinutes(345),
                priority: BookingPriority.ELECTIVE,
                status: BookingStatus.CONFIRMED
            },
            {
                patientReference: "SEED-PAT-105",
                surgeryName: "Hernia Repair",
                theatreId: ot1._id,
                surgeonId: drMehta._id,
                anaesthetistId: drKulkarni._id,
                equipmentKitId: kitA._id,
                startTime: atMinutes(360),
                endTime: atMinutes(420),
                priority: BookingPriority.ELECTIVE,
                status: BookingStatus.HELD,
                holdExpiresAt: new Date(Date.now() + 10 * 60_000)
            }
        ];

        const session = await mongoose.startSession();
        let insertedCount = 0;

        try {
            await session.withTransaction(async () => {
                const now = new Date();
                for (const item of sampleBookings) {
                    const exists = await Booking.findOne({
                        patientReference: item.patientReference
                    }).session(session);
                    if (exists) continue;

                    const [created] = await Booking.create(
                        [{ ...item, version: 0 }],
                        { session }
                    );
                    if (!created) continue;

                    await appendAuditEvent(
                        {
                            eventType:
                                item.status === BookingStatus.HELD
                                    ? AuditEventType.HOLD
                                    : AuditEventType.CREATE,
                            bookingId: created._id.toString(),
                            actorId: "SEED_SCRIPT",
                            timestamp: now,
                            payload: {
                                patientReference: created.patientReference,
                                surgeryName: created.surgeryName,
                                theatreId: created.theatreId,
                                surgeonId: created.surgeonId,
                                anaesthetistId: created.anaesthetistId,
                                equipmentKitId: created.equipmentKitId,
                                startTime: created.startTime,
                                endTime: created.endTime,
                                priority: created.priority
                            }
                        },
                        session
                    );

                    insertedCount += 1;
                }
            });
        } finally {
            await session.endSession();
        }

        console.log(
            `Seed complete: resources ensured, ${insertedCount} sample bookings/holds added.`
        );
    } finally {
        await mongoose.disconnect();
    }
};

void seedData().catch((err) => {
    console.error("Seed failed:", err);
    process.exitCode = 1;
});
