
const AuditLog = require("../models/AuditLog");

// GET audit logs with optional filters
const getAuditLogs = async (req, res, next) => {
    try {
        const { recordId, collection, action } = req.query;

        const filter = {};

        if (recordId) {
            filter.recordId = recordId;
        }

        if (collection) {
            filter.collection = collection;
        }

        if (action) {
            filter.action = action.toUpperCase();
        }

        const logs = await AuditLog.find(filter)
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            data: logs
        });

    } catch (error) {
        next(error);
    }
};

module.exports = {
    getAuditLogs
};
