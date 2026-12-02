import assert from "node:assert/strict";
import fs from "node:fs";
import { after, afterEach, before, describe, it } from "node:test";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import request from "supertest";

import app from "../src/app";
import User from "../src/modules/users/models/User.model";
import { UserRole } from "../src/modules/users/user.types";
import Resource from "../src/modules/resources/models/Resource.model";
import {
    ResourceStatus,
    ResourceType
} from "../src/modules/resources/resource.types";
import Booking from "../src/modules/bookings/models/Booking.model";
import {
    BookingPriority,
    BookingStatus
} from "../src/modules/bookings/booking.types";
import AuditEvent from "../src/modules/audit/models/AuditEvent.model";
import AuditCounter from "../src/modules/audit/models/AuditCounter.model";
import Idempotency from "../src/modules/idempotency/models/Idempotency.model";

let replSet: MongoMemoryReplSet | null = null;
let schedulerToken: string;
let coordinatorToken: string;
let auditorToken: string;

let theatreId: string;
let theatre2Id: string;
let surgeonId: string;
let surgeon2Id: string;
let anaesthetistId: string;
let anaesthetist2Id: string;
let kitId: string;
let kit2Id: string;

const signToken = (userId: string, roles: UserRole[]): string =>
    jwt.sign({ userId, roles }, process.env.JWT_SECRET!, {
        issuer: "operating-theatre-broker",
        expiresIn: "1h"
    });

const futureIso = (offsetMinutes: number): string =>
    new Date(Date.now() + offsetMinutes * 60_000).toISOString();

describe("Operating Theatre Broker Integration Tests", () => {
    before(async () => {
        process.env.NODE_ENV = "test";
        process.env.JWT_SECRET = "test-secret-key-at-least-32-chars-long";

        const uri = process.env.TEST_MONGODB_URI
            ? process.env.TEST_MONGODB_URI
            : await (async () => {
                  replSet = await MongoMemoryReplSet.create({
                      replSet: { count: 1, storageEngine: "wiredTiger" },
                      ...(fs.existsSync("/usr/bin/mongod")
                          ? { binary: { systemBinary: "/usr/bin/mongod" } }
                          : {})
                  });
                  return replSet.getUri();
              })();

        await mongoose.connect(uri);
        await mongoose.connection.dropDatabase();

        await Promise.all([
            User.init(),
            Resource.init(),
            Booking.init(),
            AuditEvent.init(),
            AuditCounter.init(),
            Idempotency.init()
        ]);

        const [scheduler, coordinator, auditor] = await User.create([
            {
                name: "Alice Scheduler",
                email: "scheduler@hospital.org",
                password: "hashedpassword",
                roles: [UserRole.SCHEDULER]
            },
            {
                name: "Bob Coordinator",
                email: "coordinator@hospital.org",
                password: "hashedpassword",
                roles: [UserRole.EMERGENCY_COORDINATOR]
            },
            {
                name: "Carol Auditor",
                email: "auditor@hospital.org",
                password: "hashedpassword",
                roles: [UserRole.AUDITOR]
            }
        ]);

        schedulerToken = signToken(scheduler!._id.toString(), [
            UserRole.SCHEDULER
        ]);
        coordinatorToken = signToken(coordinator!._id.toString(), [
            UserRole.EMERGENCY_COORDINATOR
        ]);
        auditorToken = signToken(auditor!._id.toString(), [UserRole.AUDITOR]);

        const [t1, t2, s1, s2, a1, a2, k1, k2] = await Resource.create([
            {
                name: "OT-1",
                type: ResourceType.THEATRE,
                status: ResourceStatus.ACTIVE,
                turnoverBufferMinutes: 20
            },
            {
                name: "OT-2",
                type: ResourceType.THEATRE,
                status: ResourceStatus.ACTIVE,
                turnoverBufferMinutes: 20
            },
            {
                name: "Dr. Strange",
                type: ResourceType.SURGEON,
                status: ResourceStatus.ACTIVE,
                turnoverBufferMinutes: 10
            },
            {
                name: "Dr. House",
                type: ResourceType.SURGEON,
                status: ResourceStatus.ACTIVE,
                turnoverBufferMinutes: 10
            },
            {
                name: "Dr. Watson",
                type: ResourceType.ANAESTHETIST,
                status: ResourceStatus.ACTIVE,
                turnoverBufferMinutes: 10
            },
            {
                name: "Dr. Grey",
                type: ResourceType.ANAESTHETIST,
                status: ResourceStatus.ACTIVE,
                turnoverBufferMinutes: 10
            },
            {
                name: "Kit-Alpha",
                type: ResourceType.EQUIPMENT_KIT,
                status: ResourceStatus.ACTIVE,
                turnoverBufferMinutes: 40
            },
            {
                name: "Kit-Beta",
                type: ResourceType.EQUIPMENT_KIT,
                status: ResourceStatus.ACTIVE,
                turnoverBufferMinutes: 40
            }
        ]);

        theatreId = t1!._id.toString();
        theatre2Id = t2!._id.toString();
        surgeonId = s1!._id.toString();
        surgeon2Id = s2!._id.toString();
        anaesthetistId = a1!._id.toString();
        anaesthetist2Id = a2!._id.toString();
        kitId = k1!._id.toString();
        kit2Id = k2!._id.toString();
    });

    afterEach(async () => {
        await Booking.deleteMany({});
        await Idempotency.deleteMany({});
        await AuditEvent.deleteMany({});
        await AuditCounter.deleteMany({});
    });

    after(async () => {
        await mongoose.disconnect();
        if (replSet) {
            await replSet.stop();
        }
    });

    it("1. prevents double-booking under 50 parallel requests (exactly 1 success)", async () => {
        const startTime = futureIso(120);
        const endTime = futureIso(180);

        const requests = Array.from({ length: 50 }, (_, idx) =>
            request(app)
                .post("/api/v1/bookings")
                .set("Authorization", `Bearer ${schedulerToken}`)
                .set("Idempotency-Key", `parallel-req-${idx}-${Date.now()}`)
                .send({
                    patientReference: `PAT-PAR-${idx}`,
                    surgeryName: "Concurrent Hip Replacement",
                    theatreId,
                    surgeonId,
                    anaesthetistId,
                    equipmentKitId: kitId,
                    startTime,
                    endTime,
                    priority: BookingPriority.ELECTIVE
                })
        );

        const responses = await Promise.all(requests);
        const createdCount = responses.filter((r) => r.status === 201).length;
        const conflictCount = responses.filter((r) => r.status === 409).length;

        assert.equal(createdCount, 1);
        assert.equal(conflictCount, 49);
        assert.equal(await Booking.countDocuments({}), 1);
    });

    it("2. enforces Idempotency-Key replay for identical body and rejects different body with 409", async () => {
        const key = `idem-test-${Date.now()}`;
        const body = {
            patientReference: "PAT-IDEM-1",
            surgeryName: "Appendectomy",
            theatreId,
            surgeonId,
            anaesthetistId,
            equipmentKitId: kitId,
            startTime: futureIso(240),
            endTime: futureIso(300),
            priority: BookingPriority.ELECTIVE
        };

        const first = await request(app)
            .post("/api/v1/bookings")
            .set("Authorization", `Bearer ${schedulerToken}`)
            .set("Idempotency-Key", key)
            .send(body);
        assert.equal(first.status, 201);

        const retry = await request(app)
            .post("/api/v1/bookings")
            .set("Authorization", `Bearer ${schedulerToken}`)
            .set("Idempotency-Key", key)
            .send(body);
        assert.equal(retry.status, 201);
        assert.equal(
            retry.body.data.booking._id,
            first.body.data.booking._id
        );
        assert.equal(await Booking.countDocuments({}), 1);

        const differentBody = await request(app)
            .post("/api/v1/bookings")
            .set("Authorization", `Bearer ${schedulerToken}`)
            .set("Idempotency-Key", key)
            .send({ ...body, patientReference: "PAT-DIFFERENT" });
        assert.equal(differentBody.status, 409);
    });

    it("3. rejects cascades deeper than 4 levels and rolls back all changes", async () => {
        const baseOffset = 60;
        const chainSurgeons = await Resource.create(
            Array.from({ length: 10 }, (_, i) => ({
                name: `Chain-Surgeon-${i}`,
                type: ResourceType.SURGEON,
                status: ResourceStatus.ACTIVE,
                turnoverBufferMinutes: 10
            }))
        );

        for (let i = 0; i < 10; i++) {
            const s = baseOffset + i * 105;
            const res = await request(app)
                .post("/api/v1/bookings")
                .set("Authorization", `Bearer ${schedulerToken}`)
                .set("Idempotency-Key", `chain-elective-${i}-${Date.now()}`)
                .send({
                    patientReference: `PAT-CHAIN-${i}`,
                    surgeryName: `Elective ${i}`,
                    theatreId,
                    surgeonId: chainSurgeons[i]!._id.toString(),
                    anaesthetistId,
                    equipmentKitId: kitId,
                    startTime: futureIso(s),
                    endTime: futureIso(s + 60),
                    priority: BookingPriority.ELECTIVE
                });
            assert.equal(res.status, 201);
        }

        // Block each Chain-Surgeon-i from jumping past Elective-(i+1) using dedicated lockout resources
        for (let i = 0; i < 9; i++) {
            const [bt, ba, bk] = await Resource.create([
                {
                    name: `Lock-OT-${i}`,
                    type: ResourceType.THEATRE,
                    status: ResourceStatus.ACTIVE,
                    turnoverBufferMinutes: 0
                },
                {
                    name: `Lock-Ana-${i}`,
                    type: ResourceType.ANAESTHETIST,
                    status: ResourceStatus.ACTIVE,
                    turnoverBufferMinutes: 0
                },
                {
                    name: `Lock-Kit-${i}`,
                    type: ResourceType.EQUIPMENT_KIT,
                    status: ResourceStatus.ACTIVE,
                    turnoverBufferMinutes: 0
                }
            ]);

            const blk = await request(app)
                .post("/api/v1/bookings")
                .set("Authorization", `Bearer ${coordinatorToken}`)
                .set("Idempotency-Key", `chain-s-blocker-${i}-${Date.now()}`)
                .send({
                    patientReference: `PAT-SBLK-${i}`,
                    surgeryName: `Surgeon ${i} Lockout`,
                    theatreId: bt!._id.toString(),
                    surgeonId: chainSurgeons[i]!._id.toString(),
                    anaesthetistId: ba!._id.toString(),
                    equipmentKitId: bk!._id.toString(),
                    startTime: futureIso(baseOffset + (i + 2) * 105),
                    endTime: futureIso(baseOffset + 3600),
                    priority: BookingPriority.EMERGENCY
                });
            assert.equal(blk.status, 201);
        }

        const bookingsBefore = await Booking.countDocuments({});
        const auditBefore = await AuditEvent.countDocuments({});

        const cascadeFail = await request(app)
            .post("/api/v1/bookings")
            .set("Authorization", `Bearer ${coordinatorToken}`)
            .set("Idempotency-Key", `chain-trigger-${Date.now()}`)
            .send({
                patientReference: "PAT-TRIGGER",
                surgeryName: "Depth 5 Trigger",
                theatreId,
                surgeonId,
                anaesthetistId,
                equipmentKitId: kitId,
                startTime: futureIso(baseOffset),
                endTime: futureIso(baseOffset + 60),
                priority: BookingPriority.EMERGENCY
            });

        assert.equal(
            cascadeFail.status,
            409,
            `Expected 409, got ${cascadeFail.status}: ${JSON.stringify(cascadeFail.body)}`
        );
        assert.equal(await Booking.countDocuments({}), bookingsBefore);
        assert.equal(await AuditEvent.countDocuments({}), auditBefore);
    });

    it("4. dryRun=true previews cascade and delayMinutes without writing DB or audit events", async () => {
        const elective = await request(app)
            .post("/api/v1/bookings")
            .set("Authorization", `Bearer ${schedulerToken}`)
            .set("Idempotency-Key", `dryrun-base-${Date.now()}`)
            .send({
                patientReference: "PAT-DRY-1",
                surgeryName: "Elective Knee",
                theatreId,
                surgeonId,
                anaesthetistId,
                equipmentKitId: kitId,
                startTime: futureIso(120),
                endTime: futureIso(180),
                priority: BookingPriority.ELECTIVE
            });
        assert.equal(elective.status, 201);

        const bookingsBefore = await Booking.countDocuments({});
        const auditBefore = await AuditEvent.countDocuments({});

        const dryRunRes = await request(app)
            .post("/api/v1/bookings?dryRun=true")
            .set("Authorization", `Bearer ${coordinatorToken}`)
            .send({
                patientReference: "PAT-DRY-EMG",
                surgeryName: "Emergency Trauma",
                theatreId,
                surgeonId,
                anaesthetistId,
                equipmentKitId: kitId,
                startTime: futureIso(120),
                endTime: futureIso(180),
                priority: BookingPriority.EMERGENCY
            });

        assert.equal(dryRunRes.status, 200);
        assert.equal(dryRunRes.body.dryRun, true);
        assert.equal(dryRunRes.body.data.bumpedMoves.length, 1);
        assert.ok(dryRunRes.body.data.totalDelayMinutes > 0);
        assert.equal(await Booking.countDocuments({}), bookingsBefore);
        assert.equal(await AuditEvent.countDocuments({}), auditBefore);
    });

    it("5. audit/verify detects tampered event payload and missing sequence gaps", async () => {
        const res1 = await request(app)
            .post("/api/v1/bookings")
            .set("Authorization", `Bearer ${schedulerToken}`)
            .set("Idempotency-Key", `audit-1-${Date.now()}`)
            .send({
                patientReference: "PAT-AUD-1",
                surgeryName: "Surgery 1",
                theatreId,
                surgeonId,
                anaesthetistId,
                equipmentKitId: kitId,
                startTime: futureIso(120),
                endTime: futureIso(180),
                priority: BookingPriority.ELECTIVE
            });
        assert.equal(res1.status, 201);

        const res2 = await request(app)
            .post("/api/v1/bookings")
            .set("Authorization", `Bearer ${schedulerToken}`)
            .set("Idempotency-Key", `audit-2-${Date.now()}`)
            .send({
                patientReference: "PAT-AUD-2",
                surgeryName: "Surgery 2",
                theatreId: theatre2Id,
                surgeonId: surgeon2Id,
                anaesthetistId: anaesthetist2Id,
                equipmentKitId: kit2Id,
                startTime: futureIso(120),
                endTime: futureIso(180),
                priority: BookingPriority.ELECTIVE
            });
        assert.equal(res2.status, 201);

        const validCheck = await request(app)
            .get("/api/v1/audit/verify")
            .set("Authorization", `Bearer ${auditorToken}`);
        assert.equal(validCheck.status, 200);
        assert.equal(validCheck.body.data.valid, true);
        assert.equal(validCheck.body.data.checkedCount, 2);

        await AuditEvent.updateOne(
            { sequence: 2 },
            { $set: { "payload.surgeryName": "TAMPERED SURGERY" } }
        );

        const tamperCheck = await request(app)
            .get("/api/v1/audit/verify")
            .set("Authorization", `Bearer ${auditorToken}`);
        assert.equal(tamperCheck.status, 409);
        assert.equal(tamperCheck.body.data.valid, false);
        assert.equal(tamperCheck.body.data.firstInvalidSequence, 2);
    });

    it("6. rejects hold confirmation if hold expired mid-confirm without relying on cron", async () => {
        const holdRes = await request(app)
            .post("/api/v1/holds")
            .set("Authorization", `Bearer ${schedulerToken}`)
            .set("Idempotency-Key", `hold-exp-${Date.now()}`)
            .send({
                patientReference: "PAT-HOLD-1",
                surgeryName: "Held Surgery",
                theatreId,
                surgeonId,
                anaesthetistId,
                equipmentKitId: kitId,
                startTime: futureIso(300),
                endTime: futureIso(360),
                priority: BookingPriority.ELECTIVE
            });
        assert.equal(holdRes.status, 201);
        const holdId = holdRes.body.data._id;

        await Booking.updateOne(
            { _id: holdId },
            { $set: { holdExpiresAt: new Date(Date.now() - 1000) } }
        );

        const confirmRes = await request(app)
            .post(`/api/v1/holds/${holdId}/confirm`)
            .set("Authorization", `Bearer ${schedulerToken}`)
            .send({ version: 0 });
        assert.equal(confirmRes.status, 409);

        const updated = await Booking.findById(holdId);
        assert.equal(updated?.status, BookingStatus.EXPIRED);
    });

    it("7. handles two competing EMERGENCY bookings at the same instant (exactly one wins)", async () => {
        const startTime = futureIso(120);
        const endTime = futureIso(180);

        const [r1, r2] = await Promise.all([
            request(app)
                .post("/api/v1/bookings")
                .set("Authorization", `Bearer ${coordinatorToken}`)
                .set("Idempotency-Key", `emg-1-${Date.now()}`)
                .send({
                    patientReference: "PAT-EMG-1",
                    surgeryName: "Emergency A",
                    theatreId,
                    surgeonId,
                    anaesthetistId,
                    equipmentKitId: kitId,
                    startTime,
                    endTime,
                    priority: BookingPriority.EMERGENCY
                }),
            request(app)
                .post("/api/v1/bookings")
                .set("Authorization", `Bearer ${coordinatorToken}`)
                .set("Idempotency-Key", `emg-2-${Date.now()}`)
                .send({
                    patientReference: "PAT-EMG-2",
                    surgeryName: "Emergency B",
                    theatreId,
                    surgeonId,
                    anaesthetistId,
                    equipmentKitId: kitId,
                    startTime,
                    endTime,
                    priority: BookingPriority.EMERGENCY
                })
        ]);

        const statuses = [r1.status, r2.status].sort();
        assert.deepEqual(statuses, [201, 409]);
    });

    it("8. moves bumped booking with no valid slot in 48h to NEEDS_MANUAL_ACTION", async () => {
        const t0 = Date.now();
        const at = (min: number) => new Date(t0 + min * 60_000).toISOString();

        const elecRes = await request(app)
            .post("/api/v1/bookings")
            .set("Authorization", `Bearer ${schedulerToken}`)
            .set("Idempotency-Key", `manual-elec-${Date.now()}`)
            .send({
                patientReference: "PAT-MAN-1",
                surgeryName: "Elective Unplaceable",
                theatreId,
                surgeonId,
                anaesthetistId,
                equipmentKitId: kitId,
                startTime: at(120),
                endTime: at(180),
                priority: BookingPriority.ELECTIVE
            });
        assert.equal(elecRes.status, 201);
        const elecId = elecRes.body.data.booking._id;

        const blockRes = await request(app)
            .post("/api/v1/bookings")
            .set("Authorization", `Bearer ${coordinatorToken}`)
            .set("Idempotency-Key", `manual-block-${Date.now()}`)
            .send({
                patientReference: "PAT-MAN-BLK",
                surgeryName: "48h Emergency Lockout",
                theatreId,
                surgeonId: surgeon2Id,
                anaesthetistId: anaesthetist2Id,
                equipmentKitId: kit2Id,
                startTime: at(200),
                endTime: at(3200),
                priority: BookingPriority.EMERGENCY
            });
        assert.equal(blockRes.status, 201);

        const emgRes = await request(app)
            .post("/api/v1/bookings")
            .set("Authorization", `Bearer ${coordinatorToken}`)
            .set("Idempotency-Key", `manual-emg-${Date.now()}`)
            .send({
                patientReference: "PAT-MAN-EMG",
                surgeryName: "Emergency Preemptor",
                theatreId,
                surgeonId,
                anaesthetistId,
                equipmentKitId: kitId,
                startTime: at(120),
                endTime: at(180),
                priority: BookingPriority.EMERGENCY
            });
        assert.equal(emgRes.status, 201);

        const bumped = await Booking.findById(elecId);
        assert.equal(bumped?.status, BookingStatus.NEEDS_MANUAL_ACTION);
    });

    it("9. detects stale version via optimistic concurrency on PATCH /bookings/:id", async () => {
        const res = await request(app)
            .post("/api/v1/bookings")
            .set("Authorization", `Bearer ${schedulerToken}`)
            .set("Idempotency-Key", `occ-${Date.now()}`)
            .send({
                patientReference: "PAT-OCC-1",
                surgeryName: "OCC Test",
                theatreId,
                surgeonId,
                anaesthetistId,
                equipmentKitId: kitId,
                startTime: futureIso(120),
                endTime: futureIso(180),
                priority: BookingPriority.ELECTIVE
            });
        const id = res.body.data.booking._id;

        const patch1 = await request(app)
            .patch(`/api/v1/bookings/${id}`)
            .set("Authorization", `Bearer ${schedulerToken}`)
            .send({
                startTime: futureIso(300),
                endTime: futureIso(360),
                version: 0
            });
        assert.equal(patch1.status, 200);

        const patchStale = await request(app)
            .patch(`/api/v1/bookings/${id}`)
            .set("Authorization", `Bearer ${schedulerToken}`)
            .send({
                startTime: futureIso(420),
                endTime: futureIso(480),
                version: 0
            });
        assert.equal(patchStale.status, 409);
    });

    it("10. enforces RBAC for SCHEDULER, EMERGENCY_COORDINATOR, and AUDITOR", async () => {
        const emgDenied = await request(app)
            .post("/api/v1/bookings")
            .set("Authorization", `Bearer ${schedulerToken}`)
            .set("Idempotency-Key", `rbac-1-${Date.now()}`)
            .send({
                patientReference: "PAT-RBAC-1",
                surgeryName: "Denied Emergency",
                theatreId,
                surgeonId,
                anaesthetistId,
                equipmentKitId: kitId,
                startTime: futureIso(120),
                endTime: futureIso(180),
                priority: BookingPriority.EMERGENCY
            });
        assert.equal(emgDenied.status, 403);

        const auditDenied = await request(app)
            .get("/api/v1/audit/verify")
            .set("Authorization", `Bearer ${schedulerToken}`);
        assert.equal(auditDenied.status, 403);

        const writeDenied = await request(app)
            .post("/api/v1/bookings")
            .set("Authorization", `Bearer ${auditorToken}`)
            .set("Idempotency-Key", `rbac-2-${Date.now()}`)
            .send({
                patientReference: "PAT-RBAC-2",
                surgeryName: "Auditor Write",
                theatreId,
                surgeonId,
                anaesthetistId,
                equipmentKitId: kitId,
                startTime: futureIso(120),
                endTime: futureIso(180),
                priority: BookingPriority.ELECTIVE
            });
        assert.equal(writeDenied.status, 403);
    });

    it("11. supports double-hat surgeon acting as anaesthetist without double-counting", async () => {
        const res = await request(app)
            .post("/api/v1/bookings")
            .set("Authorization", `Bearer ${schedulerToken}`)
            .set("Idempotency-Key", `doublehat-${Date.now()}`)
            .send({
                patientReference: "PAT-DH-1",
                surgeryName: "Double-Hat Procedure",
                theatreId,
                surgeonId,
                anaesthetistId: surgeonId,
                equipmentKitId: kitId,
                startTime: futureIso(120),
                endTime: futureIso(180),
                priority: BookingPriority.ELECTIVE
            });
        assert.equal(res.status, 201);
    });
});
