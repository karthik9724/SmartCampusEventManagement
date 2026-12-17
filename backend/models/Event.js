
const mongoose = require("mongoose");

const eventSchema = new mongoose.Schema(
    {
        eventId: {
            type: String,
            required: true,
            unique: true,
            trim: true
        },

        name: {
            type: String,
            required: true,
            trim: true
        },

        date: {
            type: String,
            required: true
        },

        startTime: {
            type: String,
            required: true
        },

        endTime: {
            type: String,
            required: true
        },

        capacity: {
            type: Number,
            required: true,
            min: 1
        },

        // Number of currently confirmed registrations
        registeredCount: {
            type: Number,
            default: 0,
            min: 0
        },

        // Number of currently waiting registrations
        waitingCount: {
            type: Number,
            default: 0,
            min: 0
        },

        isDeleted: {
            type: Boolean,
            default: false
        }
    },
    {
        timestamps: true
    }
);

// Query index
eventSchema.index({ isDeleted: 1, date: 1, startTime: 1 });

module.exports = mongoose.model("Event", eventSchema);
