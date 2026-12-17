
const Registration = require("../models/Registration");
const Student = require("../models/Student");
const Event = require("../models/Event");

const getRegistrations = async (req, res, next) => {
    try {
        const registrations = await Registration.find({
            isDeleted: false
        })
            .sort({ registeredAt: 1 })
            .lean();

        const studentIds = [
            ...new Set(registrations.map(item => item.studentId))
        ];

        const eventIds = [
            ...new Set(registrations.map(item => item.eventId))
        ];

        const [students, events] = await Promise.all([
            Student.find({
                studentId: { $in: studentIds },
                isDeleted: false
            }).lean(),

            Event.find({
                eventId: { $in: eventIds },
                isDeleted: false
            }).lean()
        ]);

        const studentMap = new Map(
            students.map(student => [student.studentId, student])
        );

        const eventMap = new Map(
            events.map(event => [event.eventId, event])
        );

        const enrichedRegistrations = registrations.map(registration => {
            const student = studentMap.get(registration.studentId);
            const event = eventMap.get(registration.eventId);

            return {
                ...registration,
                studentName: student?.name || "Unknown Student",
                department: student?.department || "Unknown",
                email: student?.email || "",
                eventName: event?.name || "Unknown Event"
            };
        });

        res.status(200).json({
            success: true,
            data: enrichedRegistrations
        });

    } catch (error) {
        next(error);
    }
};

module.exports = { getRegistrations };
