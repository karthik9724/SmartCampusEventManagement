
const mongoose = require("mongoose");

const Event = require("../models/Event");
const Student = require("../models/Student");
const Registration = require("../models/Registration");
const AuditLog = require("../models/AuditLog");
const IdempotencyKey = require("../models/IdempotencyKey");

// IMPORT PHASE 1 LOCALSTORAGE DATA
const importData = async (req, res, next) => {
    const session = await mongoose.startSession();

    const idempotencyKey = req.get("Idempotency-Key")?.trim();
    let responseData;

    try {
        if (idempotencyKey && idempotencyKey.length > 200) {
            const error = new Error("Idempotency-Key cannot exceed 200 characters");
            error.statusCode = 400;
            error.code = "VALIDATION_ERROR";
            throw error;
        }

        const registrations = req.body.registrations;

        if (!Array.isArray(registrations)) {
            const error = new Error(
                "Registrations must be provided as an array"
            );
            error.statusCode = 400;
            error.code = "VALIDATION_ERROR";
            throw error;
        }

        let importedStudents = 0;
        let importedRegistrations = 0;
        let skippedRegistrations = 0;
        let importedEvents = 0;

        await session.withTransaction(async () => {
            if (idempotencyKey) {
                const previous = await IdempotencyKey.findOne({ key: idempotencyKey }).session(session);
                if (previous) {
                    responseData = previous.response;
                    return;
                }
            }

            // Optional event import
            const events = Array.isArray(req.body.events)
                ? req.body.events
                : [];

            for (const item of events) {
                if (
                    !item.eventId ||
                    !item.name ||
                    !item.date ||
                    !item.startTime ||
                    !item.endTime ||
                    item.capacity === undefined
                ) {
                    const error = new Error(
                        "Each imported event requires eventId, name, date, startTime, endTime and capacity"
                    );
                    error.statusCode = 400;
                    error.code = "VALIDATION_ERROR";
                    throw error;
                }

                const existingEvent = await Event.findOne({
                    eventId: item.eventId
                }).session(session);

                if (!existingEvent) {
                    const [createdEvent] = await Event.create([{
                        eventId: item.eventId,
                        name: item.name,
                        date: item.date,
                        startTime: item.startTime,
                        endTime: item.endTime,
                        capacity: item.capacity,
                        registeredCount: 0,
                        waitingCount: 0,
                        isDeleted: false
                    }], { session });

                    await AuditLog.create([{
                        collection: "events",
                        recordId: createdEvent._id.toString(),
                        action: "CREATE",
                        oldValue: null,
                        newValue: createdEvent.toObject()
                    }], { session });
                    importedEvents++;
                }
            }

            // Process registrations in chronological order
            const sortedRegistrations = [...registrations].sort(
                (a, b) =>
                    new Date(a.registeredAt || 0) -
                    new Date(b.registeredAt || 0)
            );

            for (const item of sortedRegistrations) {

                // Support both Phase 1 and Phase 2 field names
                const studentId = String(item.studentId || "").trim();
                const name = String(
                    item.studentName || item.name || ""
                ).trim();

                const department = String(
                    item.department || ""
                ).trim();

                const email = String(item.email || "").trim();
                const eventId = String(item.eventId || "").trim();

                if (!studentId || !name || !department || !eventId) {
                    const error = new Error(
                        "A registration is missing studentId, name, department or eventId"
                    );
                    error.statusCode = 400;
                    error.code = "VALIDATION_ERROR";
                    throw error;
                }

                // Find the event
                const event = await Event.findOne({
                    eventId,
                    isDeleted: false
                }).session(session);

                if (!event) {
                    const error = new Error(
                        `Event ${eventId} does not exist. Import or create the event first.`
                    );
                    error.statusCode = 404;
                    error.code = "NOT_FOUND";
                    throw error;
                }

                // Create/update student using its natural key and record the change.
                const existingStudent = await Student.findOne({ studentId }).session(session);
                const oldStudentValue = existingStudent ? existingStudent.toObject() : null;
                const savedStudent = await Student.findOneAndUpdate(
                    { studentId },
                    { $set: { name, department, email, isDeleted: false } },
                    { upsert: true, new: true, runValidators: true, session }
                );

                await AuditLog.create([{
                    collection: "students",
                    recordId: savedStudent._id.toString(),
                    action: existingStudent ? "UPDATE" : "CREATE",
                    oldValue: oldStudentValue,
                    newValue: savedStudent.toObject()
                }], { session });

                if (!existingStudent) {
                    importedStudents++;
                }

                // Check duplicate active registration
                const existingRegistration = await Registration.findOne({
                    studentId,
                    eventId,
                    isActive: true,
                    isDeleted: false
                }).session(session);

                if (existingRegistration) {
                    skippedRegistrations++;
                    continue;
                }

                // Preserve Phase 1 registration status
                const originalStatus = String(
                    item.status || "Confirmed"
                );

                const statusMap = {
                    "Confirmed": "Confirmed",
                    "Waiting": "Waiting",
                    "Waiting List": "Waiting",
                    "Cancelled": "Cancelled"
                };

                const status = statusMap[originalStatus];

                if (!status) {
                    const error = new Error(
                        `Invalid registration status: ${originalStatus}`
                    );
                    error.statusCode = 400;
                    error.code = "VALIDATION_ERROR";
                    throw error;
                }

                let waitingPosition = null;

                if (status === "Confirmed") {
                    const updatedEvent = await Event.findOneAndUpdate(
                        {
                            eventId,
                            isDeleted: false,
                            $expr: {
                                $lt: ["$registeredCount", "$capacity"]
                            }
                        },
                        {
                            $inc: {
                                registeredCount: 1
                            }
                        },
                        {
                            new: true,
                            session
                        }
                    );

                    if (!updatedEvent) {
                        const error = new Error(
                            `Event ${eventId} has no available confirmed seats for imported registration`
                        );
                        error.statusCode = 409;
                        error.code = "CAPACITY_CONFLICT";
                        throw error;
                    }
                }

                if (status === "Waiting") {
                    const updatedEvent = await Event.findOneAndUpdate(
                        {
                            eventId,
                            isDeleted: false
                        },
                        {
                            $inc: {
                                waitingCount: 1
                            }
                        },
                        {
                            new: true,
                            session
                        }
                    );

                    waitingPosition = updatedEvent.waitingCount;
                }

                const isActive = status !== "Cancelled";

                const [registration] = await Registration.create([{
                    studentId,
                    eventId,
                    status,
                    waitingPosition,
                    registeredAt: item.registeredAt
                        ? new Date(item.registeredAt)
                        : new Date(),
                    isActive,
                    isDeleted: false
                }], { session });

                await AuditLog.create([{
                    collection: "registrations",
                    recordId: registration._id.toString(),
                    action: "CREATE",
                    oldValue: null,
                    newValue: registration.toObject()
                }], { session });

                importedRegistrations++;
            }

            responseData = {
                success: true,
                data: {
                    message: "Phase 1 data migration completed",
                    importedEvents,
                    importedStudents,
                    importedRegistrations,
                    skippedRegistrations
                }
            };

            if (idempotencyKey) {
                await IdempotencyKey.create([{
                    key: idempotencyKey,
                    response: responseData,
                    statusCode: 200
                }], { session });
            }
        });

        res.status(200).json(responseData);

    } catch (error) {
        if (error.code === 11000 && idempotencyKey) {
            try {
                const previous = await IdempotencyKey.findOne({ key: idempotencyKey });
                if (previous) return res.status(previous.statusCode).json(previous.response);
            } catch (lookupError) {
                return next(lookupError);
            }
        }
        next(error);
    } finally {
        await session.endSession();
    }
};

module.exports = {
    importData
};
