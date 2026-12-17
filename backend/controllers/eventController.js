
const mongoose = require("mongoose");

const Event = require("../models/Event");
const AuditLog = require("../models/AuditLog");
const IdempotencyKey = require("../models/IdempotencyKey");

// Fields that can be created or updated
const allowedFields = [
    "eventId",
    "name",
    "date",
    "startTime",
    "endTime",
    "capacity"
];

// Prepare only permitted event fields
const getEventData = (body) => {
    const data = {};

    for (const field of allowedFields) {
        if (body[field] !== undefined) {
            data[field] = body[field];
        }
    }

    return data;
};

// GET all events
const getEvents = async (req, res, next) => {
    try {
        const events = await Event.find({
            isDeleted: false
        }).sort({
            date: 1,
            startTime: 1
        });

        res.status(200).json({
            success: true,
            data: events
        });

    } catch (error) {
        next(error);
    }
};

// GET one event
const getEventById = async (req, res, next) => {
    try {
        const event = await Event.findOne({
            _id: req.params.id,
            isDeleted: false
        });

        if (!event) {
            const error = new Error("Event not found");
            error.statusCode = 404;
            error.code = "NOT_FOUND";
            throw error;
        }

        res.status(200).json({
            success: true,
            data: event
        });

    } catch (error) {
        next(error);
    }
};

// CREATE event with audit logging
const createEvent = async (req, res, next) => {
    const session = await mongoose.startSession();
    const idempotencyKey = req.get("Idempotency-Key")?.trim();
    let responseBody;
    let responseStatus = 201;

    try {
        if (idempotencyKey && idempotencyKey.length > 200) {
            const error = new Error("Idempotency-Key cannot exceed 200 characters");
            error.statusCode = 400;
            error.code = "VALIDATION_ERROR";
            throw error;
        }

        await session.withTransaction(async () => {
            if (idempotencyKey) {
                const previous = await IdempotencyKey.findOne({ key: idempotencyKey }).session(session);
                if (previous) {
                    responseBody = previous.response;
                    responseStatus = previous.statusCode;
                    return;
                }
            }

            const eventData = getEventData(req.body);
            if (!eventData.eventId || !eventData.name || !eventData.date ||
                !eventData.startTime || !eventData.endTime || eventData.capacity === undefined) {
                const error = new Error("All required event details must be provided");
                error.statusCode = 400;
                error.code = "VALIDATION_ERROR";
                throw error;
            }
            if (eventData.startTime >= eventData.endTime) {
                const error = new Error("Event end time must be after start time");
                error.statusCode = 400;
                error.code = "VALIDATION_ERROR";
                throw error;
            }

            const [event] = await Event.create([eventData], { session });
            await AuditLog.create([{
                collection: "events",
                recordId: event._id.toString(),
                action: "CREATE",
                oldValue: null,
                newValue: event.toObject()
            }], { session });

            responseBody = { success: true, data: event.toObject() };
            if (idempotencyKey) {
                await IdempotencyKey.create([{
                    key: idempotencyKey,
                    response: responseBody,
                    statusCode: 201
                }], { session });
            }
        });

        res.status(responseStatus).json(responseBody);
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

// UPDATE event with audit logging
const updateEvent = async (req, res, next) => {
    const session = await mongoose.startSession();

    try {
        let updatedEvent;

        await session.withTransaction(async () => {
            const event = await Event.findOne({
                _id: req.params.id,
                isDeleted: false
            }).session(session);

            if (!event) {
                const error = new Error("Event not found");
                error.statusCode = 404;
                error.code = "NOT_FOUND";
                throw error;
            }

            const oldValue = event.toObject();
            const updateData = getEventData(req.body);

            if (Object.keys(updateData).length === 0) {
                const error = new Error(
                    "No valid event fields provided for update"
                );

                error.statusCode = 400;
                error.code = "VALIDATION_ERROR";
                throw error;
            }

            const nextStartTime =
                updateData.startTime ?? event.startTime;

            const nextEndTime =
                updateData.endTime ?? event.endTime;

            if (nextStartTime >= nextEndTime) {
                const error = new Error(
                    "Event end time must be after start time"
                );

                error.statusCode = 400;
                error.code = "VALIDATION_ERROR";
                throw error;
            }

            // Do not allow capacity below current confirmed count
            if (
                updateData.capacity !== undefined &&
                updateData.capacity < event.registeredCount
            ) {
                const error = new Error(
                    "Capacity cannot be lower than confirmed registrations"
                );

                error.statusCode = 409;
                error.code = "CAPACITY_CONFLICT";
                throw error;
            }

            Object.assign(event, updateData);

            await event.save({ session });

            await AuditLog.create([{
                collection: "events",
                recordId: event._id.toString(),
                action: "UPDATE",
                oldValue,
                newValue: event.toObject()
            }], { session });

            updatedEvent = event;
        });

        res.status(200).json({
            success: true,
            data: updatedEvent
        });

    } catch (error) {
        next(error);
    } finally {
        await session.endSession();
    }
};

// SOFT DELETE event with audit logging
const deleteEvent = async (req, res, next) => {
    const session = await mongoose.startSession();

    try {
        let deletedEvent;

        await session.withTransaction(async () => {
            const event = await Event.findOne({
                _id: req.params.id,
                isDeleted: false
            }).session(session);

            if (!event) {
                const error = new Error("Event not found");
                error.statusCode = 404;
                error.code = "NOT_FOUND";
                throw error;
            }

            const oldValue = event.toObject();

            event.isDeleted = true;

            await event.save({ session });

            await AuditLog.create([{
                collection: "events",
                recordId: event._id.toString(),
                action: "DELETE",
                oldValue,
                newValue: event.toObject()
            }], { session });

            deletedEvent = event;
        });

        res.status(200).json({
            success: true,
            data: {
                message: "Event soft deleted successfully",
                event: deletedEvent
            }
        });

    } catch (error) {
        next(error);
    } finally {
        await session.endSession();
    }
};

module.exports = {
    getEvents,
    getEventById,
    createEvent,
    updateEvent,
    deleteEvent
};
