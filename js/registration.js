
let registrations = [];
let eventReports = [];

// Normalize registration data received from MongoDB
function normalizeRegistration(item) {
    return {
        ...item,
        registrationId: item._id || item.id || item.registrationId,
        studentName: item.studentName || item.name || "",
        eventName: item.eventName || item.eventId || "",
        email: item.email || "",
        department: item.department || ""
    };
}

// Load registrations from backend
async function loadRegistrationsFromAPI() {
    const data = await fetchRegistrations();

    registrations = (
        Array.isArray(data) ? data : []
    ).map(normalizeRegistration);
}

// Load MongoDB aggregation reports
async function loadEventReportsFromAPI() {
    const data = await fetchEventReports();

    eventReports = Array.isArray(data) ? data : [];
}

// Display messages
function showMessage(message, type = "success") {
    const box = document.getElementById("message");
    if (!box) return;

    box.replaceChildren();

    const alert = document.createElement("div");
    alert.className =
        `alert alert-${type} alert-dismissible fade show`;

    alert.setAttribute("role", "alert");
    alert.textContent = message;

    const close = document.createElement("button");
    close.type = "button";
    close.className = "btn-close";
    close.setAttribute("data-bs-dismiss", "alert");
    close.setAttribute("aria-label", "Close");

    alert.appendChild(close);
    box.appendChild(alert);
}

// Validate registration form
function validateRegistration(formData) {
    const {
        studentId,
        studentName,
        department,
        eventId,
        email
    } = formData;

    if (!studentId || !studentName || !department || !eventId || !email) {
        showMessage("Please fill in all fields.", "danger");
        return false;
    }

    if (!/^[A-Za-z0-9-]{2,20}$/.test(studentId)) {
        showMessage(
            "Student ID must be 2–20 characters (letters, numbers or hyphen).",
            "danger"
        );
        return false;
    }

    if (!/^[A-Za-z][A-Za-z .'-]{1,59}$/.test(studentName)) {
        showMessage("Please enter a valid student name.", "danger");
        return false;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        showMessage("Please enter a valid email address.", "danger");
        return false;
    }

    const selectedEvent = events.find(
        item => item.id === eventId
    );

    if (!selectedEvent) {
        showMessage("Please select a valid event.", "danger");
        return false;
    }

    return true;
}

// Register student
async function registerStudent(formData) {
    if (!validateRegistration(formData)) return;

    const {
        studentId,
        studentName,
        department,
        eventId,
        email
    } = formData;

    const submitButton = document.querySelector(
        '#registrationForm button[type="submit"]'
    );

    if (submitButton) {
        submitButton.disabled = true;
        submitButton.textContent = "Registering...";
    }

    try {
        const result = await createRegistration({
            studentId,
            name: studentName,
            department,
            eventId,
            email
        });

        await refreshAllData();

        document.getElementById("registrationForm").reset();

        // Support different possible backend response shapes
        const status =
            result?.status ||
            result?.registration?.status ||
            result?.data?.status;

        if (status === "Confirmed") {
            showMessage(
                "Registration successful! Your seat is confirmed.",
                "success"
            );
        } else if (status === "Waiting") {
            showMessage(
                "Event is full. You have been added to the waiting list.",
                "warning"
            );
        } else {
            showMessage(
                "Registration request completed. Check the registration table for your status.",
                "success"
            );
        }

    } catch (error) {
        if (error.code === "TIME_CLASH") {
            showMessage(
                "Time clash: you are already confirmed for another event at this time.",
                "danger"
            );
        } else if (
            error.code === "DUPLICATE_REGISTRATION" ||
            error.status === 409
        ) {
            showMessage(
                error.message || "This student cannot register for this event.",
                "warning"
            );
        } else {
            showMessage(
                error.message || "Registration failed.",
                "danger"
            );
        }

    } finally {
        if (submitButton) {
            submitButton.disabled = false;
            submitButton.textContent = "Register";
        }
    }
}

// Cancel registration
async function cancelRegistration(registrationId) {
    if (!registrationId) {
        showMessage("Invalid registration ID.", "danger");
        return;
    }

    try {
        await cancelRegistrationAPI(registrationId);

        await refreshAllData();

        showMessage(
            "Registration cancelled successfully. The waiting list has been updated if a student was eligible for promotion.",
            "info"
        );

    } catch (error) {
        showMessage(
            error.message || "Could not cancel this registration.",
            "danger"
        );
    }
}

// Update dashboard statistics
function updateRegistrationStats() {
    const active = registrations.filter(
        item => item.status !== "Cancelled"
    );

    const waiting = active.filter(
        item => item.status === "Waiting"
    ).length;

    const confirmed = active.filter(
        item => item.status === "Confirmed"
    ).length;

    const capacity = events.reduce(
        (sum, eventItem) => sum + eventItem.seats,
        0
    );

    const totalRegistrationsElement =
        document.getElementById("totalRegistrations");

    const totalWaitingElement =
        document.getElementById("totalWaiting");

    const availableSeatsElement =
        document.getElementById("availableSeats");

    if (totalRegistrationsElement) {
        totalRegistrationsElement.textContent = active.length;
    }

    if (totalWaitingElement) {
        totalWaitingElement.textContent = waiting;
    }

    if (availableSeatsElement) {
        availableSeatsElement.textContent =
            Math.max(0, capacity - confirmed);
    }
}

// Render event-wise and department-wise MongoDB reports
function renderEventStatistics() {
    const target = document.getElementById("eventStatistics");

    if (!target) return;

    if (eventReports.length === 0) {
        target.innerHTML = `
            <p class="text-secondary small">
                No event report data available.
            </p>
        `;
        return;
    }

    const eventRows = eventReports.map(report => `
        <tr>
            <td>
                <strong>${escapeHTML(report.name || "")}</strong>
                <br>
                <small class="text-secondary">
                    ${escapeHTML(report.eventId || "")}
                </small>
            </td>
            <td>${report.totalConfirmed ?? 0}</td>
            <td>${report.totalWaiting ?? 0}</td>
            <td>${report.capacity ?? 0}</td>
        </tr>
    `).join("");

    const departmentReports = eventReports.map(report => {
        const departments = report.departmentBreakdown || [];

        const departmentRows = departments.map(department => `
            <tr>
                <td>${escapeHTML(department.department || "")}</td>
                <td>${department.confirmedCount ?? 0}</td>
                <td>${department.waitingCount ?? 0}</td>
            </tr>
        `).join("");

        return `
            <div class="border rounded-3 p-3 mb-3">
                <h6 class="mb-2">
                    ${escapeHTML(report.name || "")}
                    <small class="text-secondary">
                        (${escapeHTML(report.eventId || "")})
                    </small>
                </h6>

                <div class="table-responsive">
                    <table class="table table-sm table-hover mb-0">
                        <thead>
                            <tr>
                                <th>Department</th>
                                <th>Confirmed</th>
                                <th>Waiting</th>
                            </tr>
                        </thead>

                        <tbody>
                            ${departmentRows || `
                                <tr>
                                    <td colspan="3" class="text-secondary">
                                        No department registrations.
                                    </td>
                                </tr>
                            `}
                        </tbody>
                    </table>
                </div>
            </div>
        `;
    }).join("");

    target.innerHTML = `
        <h6 class="mb-3">Event Registration Summary</h6>

        <div class="table-responsive">
            <table class="table table-sm table-hover align-middle">
                <thead>
                    <tr>
                        <th>Event</th>
                        <th>Confirmed</th>
                        <th>Waiting</th>
                        <th>Capacity</th>
                    </tr>
                </thead>

                <tbody>
                    ${eventRows}
                </tbody>
            </table>
        </div>

        <hr>

        <h6 class="mb-3">Department-wise Breakdown</h6>

        ${departmentReports}
    `;
}

// Render all frontend sections
function renderAll() {
    displayEvents();
    updateRegistrationStats();
    renderEventStatistics();
    renderRegistrationTable();
}
