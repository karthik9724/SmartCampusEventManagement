
const mongoose = require("mongoose");

const registrationSchema = new mongoose.Schema(
    {
        studentId: {
            type: String,
            required: true,
            trim: true
        },

        eventId: {
            type: String,
            required: true,
            trim: true
        },

        status: {
            type: String,
            enum: ["Confirmed", "Waiting", "Cancelled"],
            default: "Waiting"
        },

        waitingPosition: {
            type: Number,
            default: null
        },

        registeredAt: {
            type: Date,
            default: Date.now
        },

        isActive: {
            type: Boolean,
            default: true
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

// Prevent duplicate active registrations
registrationSchema.index(
    { studentId: 1, eventId: 1 },
    {
        unique: true,
        partialFilterExpression: {
            isActive: true
        }
    }
);

// Improve event-wise registration queries
registrationSchema.index({ eventId: 1, status: 1 });

module.exports = mongoose.model("Registration", registrationSchema);
