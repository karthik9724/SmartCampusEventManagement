
const mongoose = require("mongoose");

const idempotencyKeySchema = new mongoose.Schema(
    {
        key: {
            type: String,
            required: true,
            trim: true,
            maxlength: 200
        },

        response: {
            type: mongoose.Schema.Types.Mixed,
            required: true
        },

        statusCode: {
            type: Number,
            required: true,
            default: 201,
            min: 100,
            max: 599
        }
    },
    {
        timestamps: true
    }
);

// Ensure every idempotency key is unique
idempotencyKeySchema.index(
    { key: 1 },
    { unique: true, name: "unique_idempotency_key" }
);

module.exports = mongoose.model(
    "IdempotencyKey",
    idempotencyKeySchema
);
