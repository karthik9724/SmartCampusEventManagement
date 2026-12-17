
const API_BASE_URL = "http://localhost:5000/api/v1";

async function apiRequest(endpoint, options = {}) {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
        ...options,
        headers: {
            "Content-Type": "application/json",
            ...(options.headers || {})
        }
    });

    let result;

    try {
        result = await response.json();
    } catch {
        throw new Error("The server returned an invalid response.");
    }

    if (!response.ok || result.success === false) {
        const error = new Error(
            result.error?.message || "Something went wrong."
        );

        error.code = result.error?.code;
        error.status = response.status;
        throw error;
    }

    return result.data;
}

async function fetchEvents() {
    return apiRequest("/events");
}

async function fetchRegistrations() {
    return apiRequest("/registrations");
}

async function createRegistration(registrationData) {
    const idempotencyKey = crypto.randomUUID();

    return apiRequest("/registrations", {
        method: "POST",
        headers: {
            "Idempotency-Key": idempotencyKey
        },
        body: JSON.stringify(registrationData)
    });
}

async function cancelRegistrationAPI(registrationId) {
    return apiRequest(`/registrations/${encodeURIComponent(registrationId)}/cancel`, {
        method: "PATCH"
    });
}

async function fetchEventReports() {
    return apiRequest("/reports/events");
}


// Read Phase 1 browser data once and import it into MongoDB.
// The Phase 1 project stored registration arrays under smartCampusRegistrations.
// Alternate keys are supported for portability; event records are optional and
// must include Phase 2 schedule fields to be imported.
async function migratePhase1LocalStorageOnce() {
    const markerKey = "smartCampusPhase1MigrationCompleted";
    if (localStorage.getItem(markerKey) === "true") return null;

    const readFirstArray = keys => {
        for (const key of keys) {
            const raw = localStorage.getItem(key);
            if (!raw) continue;
            try {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) return parsed;
                if (Array.isArray(parsed?.registrations)) return parsed.registrations;
                if (Array.isArray(parsed?.events)) return parsed.events;
            } catch (error) {
                console.warn(`Could not parse legacy LocalStorage key: ${key}`, error);
                throw new Error(`Legacy LocalStorage data in "${key}" is not valid JSON.`);
            }
        }
        return [];
    };

    const legacyRegistrations = readFirstArray([
        "smartCampusRegistrations", "registrations", "eventRegistrations", "campusRegistrations"
    ]);
    const legacyEvents = readFirstArray(["campusEvents", "events"]);

    if (legacyRegistrations.length === 0) {
        localStorage.setItem(markerKey, "true");
        return { skipped: true, message: "No Phase 1 registrations found in LocalStorage." };
    }

    const registrations = legacyRegistrations.map(item => ({
        studentId: String(item.studentId ?? item.id ?? "").trim(),
        studentName: String(item.studentName ?? item.name ?? "").trim(),
        department: String(item.department ?? item.dept ?? "").trim(),
        email: String(item.email ?? "").trim(),
        eventId: String(item.eventId ?? item.event ?? "").trim(),
        status: item.status ?? item.registrationStatus ?? "Confirmed",
        registeredAt: item.registeredAt ?? item.createdAt ?? undefined
    }));

    // Phase 2 requires event schedules. Import legacy events only when all
    // required schedule fields are present; otherwise use the MongoDB seed data.
    const events = legacyEvents
        .filter(item => item.eventId && item.name && item.date && item.startTime && item.endTime &&
            (item.capacity !== undefined || item.seats !== undefined))
        .map(item => ({
            eventId: String(item.eventId),
            name: String(item.name),
            date: String(item.date),
            startTime: String(item.startTime),
            endTime: String(item.endTime),
            capacity: Number(item.capacity ?? item.seats)
        }));

    const result = await apiRequest("/import", {
        method: "POST",
        headers: { "Idempotency-Key": "phase1-localstorage-migration-v1" },
        body: JSON.stringify({ registrations, events })
    });

    localStorage.setItem(markerKey, "true");
    return result;
}
