
// Refresh all application data from the backend
async function refreshAllData() {
    await Promise.all([
        loadEventsFromAPI(),
        loadRegistrationsFromAPI(),
        loadEventReportsFromAPI()
    ]);

    renderAll();
}

// Initialize application after the page loads
document.addEventListener("DOMContentLoaded", async () => {
    initializeAdmin();
    initializeEvents();

    const registrationForm =
        document.getElementById("registrationForm");

    if (registrationForm) {
        registrationForm.addEventListener("submit", async event => {
            event.preventDefault();

            await registerStudent({
                studentId: document.getElementById("studentId").value.trim(),
                studentName: document.getElementById("studentName").value.trim(),
                department: document.getElementById("department").value,
                eventId: document.getElementById("eventSelect").value,
                email: document.getElementById("email").value.trim()
            });
        });
    }

    // Load initial application data
    try {
        try {
            const migrationResult = await migratePhase1LocalStorageOnce();
            if (migrationResult && !migrationResult.skipped) {
                showMessage(
                    migrationResult.data?.message || "Phase 1 data migration completed.",
                    "success"
                );
            }
        } catch (migrationError) {
            // Migration failure must not prevent the current MongoDB-backed app from loading.
            console.error("Phase 1 migration could not be completed:", migrationError);
            showMessage(
                `Phase 1 data migration was not completed: ${migrationError.message}. Existing MongoDB data will still be loaded.`,
                "warning"
            );
        }

        await refreshAllData();
        console.log("Smart Campus application loaded successfully.");

    } catch (error) {
        console.error("Application loading error:", error);
        showMessage(
            "Could not load data from the server. Make sure your backend is running on port 5000 and MongoDB is connected.",
            "danger"
        );
    }
});
