
function renderRegistrationTable() {
    const tbody = document.getElementById("registrationTable");
    if (!tbody) return;

    const search = document.getElementById("adminSearch")
        .value.trim().toLowerCase();

    const eventFilter = document.getElementById("filterEvent").value;
    const departmentFilter =
        document.getElementById("filterDepartment").value;

    const filtered = registrations.filter(item => {
        const matchesSearch =
            String(item.studentId || "").toLowerCase().includes(search) ||
            String(item.studentName || "").toLowerCase().includes(search);

        const matchesEvent =
            !eventFilter || item.eventId === eventFilter;

        const matchesDepartment =
            !departmentFilter || item.department === departmentFilter;

        return matchesSearch && matchesEvent && matchesDepartment;
    });

    tbody.innerHTML = "";

    if (filtered.length === 0) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7" class="text-center muted">
                    No matching registrations found.
                </td>
            </tr>`;
        return;
    }

    filtered.forEach(item => {
        const row = document.createElement("tr");

        const statusClass =
            item.status === "Confirmed" ? "status-confirmed" :
            item.status === "Waiting" ? "status-waiting" :
            "status-cancelled";

        const event = events.find(
            eventItem => eventItem.id === item.eventId
        );

        const eventName = item.eventName ||
            event?.name ||
            item.eventId;

        const waitingText =
            item.status === "Waiting" && item.waitingPosition
                ? ` <small class="text-secondary">(#${item.waitingPosition})</small>`
                : "";

        row.innerHTML = `
            <td>${escapeHTML(item.studentId)}</td>

            <td>${escapeHTML(item.studentName)}</td>

            <td>${escapeHTML(item.department)}</td>

            <td>
                ${escapeHTML(eventName)}
                <small class="text-secondary">
                    (${escapeHTML(item.eventId)})
                </small>
            </td>

            <td>${escapeHTML(item.email)}</td>

            <td>
                <span class="badge-status ${statusClass}">
                    ${escapeHTML(item.status)}${waitingText}
                </span>
            </td>

            <td>
                ${item.status !== "Cancelled"
                    ? `
                        <button
                            class="btn btn-sm btn-outline-danger cancel-button"
                            data-id="${escapeHTML(item.registrationId)}"
                            type="button">
                            Cancel
                        </button>
                    `
                    : '<span class="text-secondary small">—</span>'
                }
            </td>
        `;

        tbody.appendChild(row);
    });

    tbody.querySelectorAll(".cancel-button").forEach(button => {
        button.addEventListener("click", async () => {
            if (confirm("Are you sure you want to cancel this registration?")) {
                await cancelRegistration(button.dataset.id);
            }
        });
    });
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
    })[character]);
}

function searchStudentById() {
    const id = document.getElementById("searchStudent")
        .value.trim().toLowerCase();

    const result = document.getElementById("studentSearchResult");

    if (!id) {
        result.innerHTML = `
            <p class="text-danger small">
                Enter a Student ID to search.
            </p>`;
        return;
    }

    const matches = registrations.filter(item =>
        String(item.studentId).toLowerCase() === id
    );

    if (matches.length === 0) {
        result.innerHTML = `
            <p class="muted small">
                No registration found for this Student ID.
            </p>`;
        return;
    }

    result.innerHTML = matches.map(item => {
        const statusClass =
            item.status === "Confirmed" ? "status-confirmed" :
            item.status === "Waiting" ? "status-waiting" :
            "status-cancelled";

        const event = events.find(
            eventItem => eventItem.id === item.eventId
        );

        const eventName = item.eventName ||
            event?.name ||
            item.eventId;

        return `
            <div class="border rounded-3 p-3 mb-2">
                <strong>${escapeHTML(item.studentName)}</strong>
                · ${escapeHTML(item.studentId)}
                <br>

                <span class="small">
                    ${escapeHTML(eventName)}
                    (${escapeHTML(item.eventId)})
                    · ${escapeHTML(item.department)}
                </span>
                <br>

                <span class="badge-status ${statusClass}">
                    ${escapeHTML(item.status)}
                </span>

                ${item.status === "Waiting" && item.waitingPosition
                    ? `<span class="small text-secondary">
                        · Waiting position ${item.waitingPosition}
                       </span>`
                    : ""
                }
            </div>
        `;
    }).join("");
}

function initializeAdmin() {
    ["adminSearch", "filterEvent", "filterDepartment"].forEach(id => {
        const element = document.getElementById(id);
        if (!element) return;

        element.addEventListener(
            id === "adminSearch" ? "input" : "change",
            renderRegistrationTable
        );
    });

    const searchButton = document.getElementById("searchButton");

    if (searchButton) {
        searchButton.addEventListener("click", searchStudentById);
    }

    const searchStudent = document.getElementById("searchStudent");

    if (searchStudent) {
        searchStudent.addEventListener("keydown", event => {
            if (event.key === "Enter") {
                searchStudentById();
            }
        });
    }

    // The old reset button cleared browser LocalStorage.
    // It must not be allowed to erase MongoDB-backed records.
    const resetButton = document.getElementById("resetDemo");

    if (resetButton) {
        resetButton.addEventListener("click", () => {
            showMessage(
                "Browser reset is disabled. Database reset is performed only through the approved seed command.",
                "warning"
            );
        });
    }
}
