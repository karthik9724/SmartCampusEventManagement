
require("dotenv").config();

const mongoose = require("mongoose");
const Registration = require("../models/Registration");

const printStats = (title, result) => {
    console.log(`\n========== ${title} ==========`);

    const stats = result.executionStats;

    console.log("Execution stage:");
    console.log(
        JSON.stringify(result.queryPlanner.winningPlan, null, 2)
    );

    console.log("\nPerformance statistics:");
    console.log({
        executionTimeMillis: stats.executionTimeMillis,
        totalDocsExamined: stats.totalDocsExamined,
        totalKeysExamined: stats.totalKeysExamined,
        nReturned: stats.nReturned
    });
};

const runIndexAnalysis = async () => {
    try {
        if (!process.env.MONGO_URI) {
            throw new Error("MONGO_URI is missing from the .env file");
        }

        await mongoose.connect(process.env.MONGO_URI);

        console.log("Connected to MongoDB.");

        const collection = Registration.collection;

        // 1. Unique index for active student-event registrations.
        await collection.createIndex(
            { studentId: 1, eventId: 1 },
            {
                unique: true,
                partialFilterExpression: {
                    isActive: true
                }
            }
        );

        console.log("Unique registration index created or already exists.");

        // 2. Query index for event-wise registration searches.
        await collection.createIndex({
            eventId: 1,
            status: 1
        });

        console.log("Event and status query index created or already exists.");

        // Query used for both performance comparisons.
        const filter = {
            eventId: "E101",
            status: "Confirmed",
            isActive: true,
            isDeleted: false
        };

        // 3. Explain without using an index.
        const withoutIndex = await collection
            .find(filter)
            .hint({ $natural: 1 })
            .explain("executionStats");

        printStats("WITHOUT QUERY INDEX", withoutIndex);

        // 4. Explain using the eventId + status index.
        const withIndex = await collection
            .find(filter)
            .hint({
                eventId: 1,
                status: 1
            })
            .explain("executionStats");

        printStats("WITH QUERY INDEX", withIndex);

        console.log("\nIndex analysis completed successfully.");

    } catch (error) {
        console.error("Index analysis failed:", error.message);
        process.exitCode = 1;
    } finally {
        await mongoose.disconnect();
        console.log("MongoDB connection closed.");
    }
};

runIndexAnalysis();
