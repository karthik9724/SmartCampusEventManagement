
const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
    {
        collection: {
            type: String,
            required: true
        },

        recordId: {
            type: String,
            required: true
        },

        action: {
            type: String,
            enum: ["CREATE", "UPDATE", "DELETE", "CANCEL"],
            required: true
        },

        oldValue: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        },

        newValue: {
            type: mongoose.Schema.Types.Mixed,
            default: null
        }
    },
    {
        timestamps: true,
        suppressReservedKeysWarning: true
    }
);

module.exports = mongoose.model("AuditLog", auditLogSchema);
