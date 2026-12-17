
require("dotenv").config();

const mongoose = require("mongoose");

const Event = require("./models/Event");
const Student = require("./models/Student");
const Registration = require("./models/Registration");
const AuditLog = require("./models/AuditLog");
const IdempotencyKey = require("./models/IdempotencyKey");

const seedDatabase = async () => {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error("MONGO_URI is missing from the .env file");
        }

        await mongoose.connect(process.env.MONGO_URI);

        console.log("Connected to MongoDB.");
        console.log("Resetting database collections...");

        // This reset is intentionally available only through this seed script.
        await Promise.all([
            Event.deleteMany({}),
            Student.deleteMany({}),
            Registration.deleteMany({}),
            AuditLog.deleteMany({}),
            IdempotencyKey.deleteMany({})
        ]);

        const events = await Event.insertMany([
            {
                eventId: "E101",
                name: "Hackathon",
                date: "2026-12-20",
                startTime: "10:00",
                endTime: "13:00",
                capacity: 3,
                registeredCount: 3,
                waitingCount: 1,
                isDeleted: false
            },
            {
                eventId: "E102",
                name: "AI Workshop",
                date: "2026-12-20",
                startTime: "12:00",
                endTime: "14:00",
                capacity: 2,
                registeredCount: 1,
                waitingCount: 0,
                isDeleted: false
            },
            {
                eventId: "E103",
                name: "Web Development",
                date: "2026-12-20",
                startTime: "14:00",
                endTime: "16:00",
                capacity: 4,
                registeredCount: 0,
                waitingCount: 0,
                isDeleted: false
            }
        ]);

        const students = await Student.insertMany([
            {
                studentId: "101",
                name: "Rahul",
                department: "CSE",
                email: "rahul@example.com",
                isDeleted: false
            },
            {
                studentId: "102",
                name: "Priya",
                department: "ECE",
                email: "priya@example.com",
                isDeleted: false
            },
            {
                studentId: "103",
                name: "Arjun",
                department: "CSM",
                email: "arjun@example.com",
                isDeleted: false
            },
            {
                studentId: "104",
                name: "Sneha",
                department: "CSE",
                email: "sneha@example.com",
                isDeleted: false
            },
            {
                studentId: "105",
                name: "Kiran",
                department: "IT",
                email: "kiran@example.com",
                isDeleted: false
            }
        ]);

        const seedTime = new Date();

        const registrations = await Registration.insertMany([
            {
                studentId: "101",
                eventId: "E101",
                status: "Confirmed",
                waitingPosition: null,
                registeredAt: seedTime,
                isActive: true,
                isDeleted: false
            },
            {
                studentId: "102",
                eventId: "E101",
                status: "Confirmed",
                waitingPosition: null,
                registeredAt: new Date(seedTime.getTime() + 1000),
                isActive: true,
                isDeleted: false
            },
            {
                studentId: "103",
                eventId: "E101",
                status: "Confirmed",
                waitingPosition: null,
                registeredAt: new Date(seedTime.getTime() + 2000),
                isActive: true,
                isDeleted: false
            },
            {
                studentId: "104",
                eventId: "E101",
                status: "Waiting",
                waitingPosition: 1,
                registeredAt: new Date(seedTime.getTime() + 3000),
                isActive: true,
                isDeleted: false
            },
            {
                studentId: "105",
                eventId: "E102",
                status: "Confirmed",
                waitingPosition: null,
                registeredAt: new Date(seedTime.getTime() + 4000),
                isActive: true,
                isDeleted: false
            }
        ]);

        const auditLogs = [
            ...events.map(event => ({
                collection: "events",
                recordId: event.eventId,
                action: "CREATE",
                oldValue: null,
                newValue: event.toObject()
            })),
            ...students.map(student => ({
                collection: "students",
                recordId: student.studentId,
                action: "CREATE",
                oldValue: null,
                newValue: student.toObject()
            })),
            ...registrations.map(registration => ({
                collection: "registrations",
                recordId: registration._id.toString(),
                action: "CREATE",
                oldValue: null,
                newValue: registration.toObject()
            }))
        ];

        await AuditLog.insertMany(auditLogs);

        console.log("\nDatabase seeded successfully!");
        console.log(`Events created: ${events.length}`);
        console.log(`Students created: ${students.length}`);
        console.log(`Registrations created: ${registrations.length}`);
        console.log(`Audit logs created: ${auditLogs.length}`);

        console.log("\nInitial event counts:");
        console.log("E101: 3 Confirmed, 1 Waiting");
        console.log("E102: 1 Confirmed, 0 Waiting");
        console.log("E103: 0 Confirmed, 0 Waiting");

    } catch (error) {
        console.error("Database seeding failed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
        console.log("\nMongoDB connection closed.");
    }
};

seedDatabase();
