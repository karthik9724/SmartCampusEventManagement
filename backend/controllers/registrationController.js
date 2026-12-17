
const mongoose = require("mongoose");

const Registration = require("../models/Registration");
const Event = require("../models/Event");
const Student = require("../models/Student");
const AuditLog = require("../models/AuditLog");
const IdempotencyKey = require("../models/IdempotencyKey");

// GET all registrations
const getRegistrations = async (req, res, next) => {
    try {
        const registrations = await Registration.find({
            isDeleted: false
        }).sort({ registeredAt: 1 });

        res.status(200).json({
            success: true,
            data: registrations
        });
    } catch (error) {
        next(error);
    }
};

// Check whether two events overlap
const hasTimeClash = (eventA, eventB) => {
    if (String(eventA.date) !== String(eventB.date)) {
        return false;
    }

    return (
        eventA.startTime < eventB.endTime &&
        eventB.startTime < eventA.endTime
    );
};

// Check whether a student has another confirmed overlapping event
const checkTimeClash = async (studentId, event, session, name) => {
    const confirmed = await Registration.find({
        studentId,
        status: "Confirmed",
        isActive: true,
        isDeleted: false
    }).session(session);

    for (const registration of confirmed) {
        const existingEvent = await Event.findOne({
            eventId: registration.eventId,
            isDeleted: false
        }).session(session);

        if (existingEvent && hasTimeClash(event, existingEvent)) {
            const error = new Error(
                `${name} already has ${existingEvent.eventId} at this time`
            );

            error.statusCode = 409;
            error.code = "TIME_CLASH";

            throw error;
        }
    }
};

// CREATE a registration with Idempotency-Key support
const createRegistration = async (req, res, next) => {
    const session = await mongoose.startSession();

    const idempotencyKey = req
        .get("Idempotency-Key")
        ?.trim();

    let result;
    let responseStatus = 201;

    try {
        if (idempotencyKey && idempotencyKey.length > 200) {
            const error = new Error(
                "Idempotency-Key cannot exceed 200 characters"
            );

            error.statusCode = 400;
            error.code = "VALIDATION_ERROR";

            throw error;
        }

        await session.withTransaction(async () => {

            // STEP 1: Check whether this request was already processed
            if (idempotencyKey) {
                const existingKey = await IdempotencyKey.findOne({
                    key: idempotencyKey
                }).session(session);

                if (existingKey) {
                    result = existingKey.response;
                    responseStatus = existingKey.statusCode;
                    return;
                }
            }

            const {
                studentId,
                name,
                department,
                email,
                eventId
            } = req.body;

            // STEP 2: Validate required fields
            if (!studentId || !name || !department || !eventId) {
                const error = new Error(
                    "Required student and event details are missing"
                );

                error.statusCode = 400;
                error.code = "VALIDATION_ERROR";

                throw error;
            }

            // STEP 3: Find event
            const event = await Event.findOne({
                eventId,
                isDeleted: false
            }).session(session);

            if (!event) {
                const error = new Error("Event not found");

                error.statusCode = 404;
                error.code = "NOT_FOUND";

                throw error;
            }

            // STEP 4: Prevent duplicate active registration
            const duplicate = await Registration.findOne({
                studentId,
                eventId,
                isActive: true,
                isDeleted: false
            }).session(session);

            if (duplicate) {
                const error = new Error(
                    "Student is already registered for this event"
                );

                error.statusCode = 409;
                error.code = "DUPLICATE";

                throw error;
            }

            // STEP 5: Save student details and audit student CREATE/UPDATE.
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

            let status;
            let waitingPosition = null;

            // STEP 6: ATOMIC SEAT RESERVATION
            const reservedSeat = await Event.findOneAndUpdate(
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

            if (reservedSeat) {

                // Check time clash if a seat is available
                await checkTimeClash(
                    studentId,
                    reservedSeat,
                    session,
                    name
                );

                status = "Confirmed";

            } else {

                // STEP 7: ATOMIC WAITING-LIST POSITION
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

                if (!updatedEvent) {
                    throw new Error(
                        "Could not allocate waiting-list position"
                    );
                }

                status = "Waiting";
                waitingPosition = updatedEvent.waitingCount;
            }

            // STEP 8: Create registration
            const registration = new Registration({
                studentId,
                eventId,
                status,
                waitingPosition,
                registeredAt: new Date(),
                isActive: true
            });

            await registration.save({ session });

            // STEP 9: Create audit log
            await AuditLog.create([{
                collection: "registrations",
                recordId: registration._id.toString(),
                action: "CREATE",
                oldValue: null,
                newValue: registration.toObject()
            }], { session });

            // STEP 10: Prepare original API response
            result = {
                success: true,
                data: registration.toObject()
            };

            // STEP 11: Save Idempotency-Key in the same transaction
            if (idempotencyKey) {
                await IdempotencyKey.create([{
                    key: idempotencyKey,
                    response: result,
                    statusCode: 201
                }], { session });
            }
        });

        // Send original or newly created response
        res.status(responseStatus).json(result);

    } catch (error) {

        // Handle simultaneous requests using the same key
        if (error.code === 11000 && idempotencyKey) {
            try {
                const existingKey = await IdempotencyKey.findOne({
                    key: idempotencyKey
                });

                if (existingKey) {
                    return res
                        .status(existingKey.statusCode)
                        .json(existingKey.response);
                }
            } catch (lookupError) {
                return next(lookupError);
            }
        }

        next(error);

    } finally {
        await session.endSession();
    }
};

// CANCEL a registration
const cancelRegistration = async (req, res, next) => {
    const session = await mongoose.startSession();

    try {
        let result;

        await session.withTransaction(async () => {

            const registration = await Registration.findById(
                req.params.id
            ).session(session);

            if (!registration || registration.isDeleted) {
                const error = new Error("Registration not found");

                error.statusCode = 404;
                error.code = "NOT_FOUND";

                throw error;
            }

            if (registration.status === "Cancelled") {
                const error = new Error(
                    "Registration is already cancelled"
                );

                error.statusCode = 409;
                error.code = "ALREADY_CANCELLED";

                throw error;
            }

            const oldValue = registration.toObject();

            // Cancel registration
            registration.status = "Cancelled";
            registration.isActive = false;
            registration.waitingPosition = null;

            await registration.save({ session });

            // Release confirmed seat
            if (oldValue.status === "Confirmed") {
                const releasedSeat = await Event.updateOne(
                    {
                        eventId: registration.eventId,
                        isDeleted: false,
                        registeredCount: { $gt: 0 }
                    },
                    {
                        $inc: {
                            registeredCount: -1
                        }
                    },
                    { session }
                );

                if (releasedSeat.modifiedCount !== 1) {
                    throw new Error(
                        "Could not release the event seat"
                    );
                }
            }

            // Update waiting count and positions
            if (oldValue.status === "Waiting") {
                const eventUpdate = await Event.updateOne(
                    {
                        eventId: registration.eventId,
                        isDeleted: false,
                        waitingCount: { $gt: 0 }
                    },
                    {
                        $inc: {
                            waitingCount: -1
                        }
                    },
                    { session }
                );

                if (eventUpdate.modifiedCount !== 1) {
                    throw new Error(
                        "Could not update waiting-list count"
                    );
                }

                await Registration.updateMany(
                    {
                        eventId: registration.eventId,
                        status: "Waiting",
                        isActive: true,
                        isDeleted: false,
                        waitingPosition: {
                            $gt: oldValue.waitingPosition
                        }
                    },
                    {
                        $inc: {
                            waitingPosition: -1
                        }
                    },
                    { session }
                );
            }

            // Cancellation audit log
            await AuditLog.create([{
                collection: "registrations",
                recordId: registration._id.toString(),
                action: "CANCEL",
                oldValue,
                newValue: registration.toObject()
            }], { session });

            let promoted = null;
            const skipped = [];

            // Promote the first eligible waiting student
            if (oldValue.status === "Confirmed") {

                const waitingList = await Registration.find({
                    eventId: registration.eventId,
                    status: "Waiting",
                    isActive: true,
                    isDeleted: false
                })
                    .sort({
                        waitingPosition: 1,
                        registeredAt: 1
                    })
                    .session(session);

                const cancelledEvent = await Event.findOne({
                    eventId: registration.eventId,
                    isDeleted: false
                }).session(session);

                for (const waiting of waitingList) {

                    const otherConfirmed = await Registration.find({
                        studentId: waiting.studentId,
                        status: "Confirmed",
                        isActive: true,
                        isDeleted: false
                    }).session(session);

                    let clash = false;

                    for (const other of otherConfirmed) {
                        const otherEvent = await Event.findOne({
                            eventId: other.eventId,
                            isDeleted: false
                        }).session(session);

                        if (
                            otherEvent &&
                            hasTimeClash(cancelledEvent, otherEvent)
                        ) {
                            clash = true;
                            break;
                        }
                    }

                    // Skip students with a time clash
                    if (clash) {
                        skipped.push(waiting.studentId);
                        continue;
                    }

                    // Atomically reserve the released seat
                    const promotedSeat = await Event.findOneAndUpdate(
                        {
                            eventId: registration.eventId,
                            isDeleted: false,
                            $expr: {
                                $lt: ["$registeredCount", "$capacity"]
                            },
                            waitingCount: { $gt: 0 }
                        },
                        {
                            $inc: {
                                registeredCount: 1,
                                waitingCount: -1
                            }
                        },
                        {
                            new: true,
                            session
                        }
                    );

                    if (!promotedSeat) {
                        break;
                    }

                    const previousValue = waiting.toObject();
                    const promotedPosition = waiting.waitingPosition;

                    waiting.status = "Confirmed";
                    waiting.waitingPosition = null;

                    await waiting.save({ session });

                    // Shift only students behind the promoted student
                    await Registration.updateMany(
                        {
                            eventId: registration.eventId,
                            status: "Waiting",
                            isActive: true,
                            isDeleted: false,
                            waitingPosition: {
                                $gt: promotedPosition
                            }
                        },
                        {
                            $inc: {
                                waitingPosition: -1
                            }
                        },
                        { session }
                    );

                    // Promotion audit log
                    await AuditLog.create([{
                        collection: "registrations",
                        recordId: waiting._id.toString(),
                        action: "UPDATE",
                        oldValue: previousValue,
                        newValue: waiting.toObject()
                    }], { session });

                    promoted = waiting.studentId;
                    break;
                }
            }

            result = {
                cancelled: registration.studentId,
                skipped,
                promoted
            };
        });

        res.status(200).json({
            success: true,
            data: result
        });

    } catch (error) {
        next(error);
    } finally {
        await session.endSession();
    }
};

module.exports = {
    getRegistrations,
    createRegistration,
    cancelRegistration
};
