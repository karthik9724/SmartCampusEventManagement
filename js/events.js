
let events = [];

function normalizeEvent(event) {
    return {
        ...event,
        id: event.eventId || event.id,
        seats: event.capacity ?? event.seats ?? 0,
        name: event.name || "Unnamed Event"
    };
}

function getActiveForEvent(eventId) {
    return registrations.filter(item =>
        item.eventId === eventId &&
        item.status !== "Cancelled" &&
        !item.isDeleted
    );
}

async function loadEventsFromAPI() {
    const data = await fetchEvents();

    events = (Array.isArray(data) ? data : []).map(normalizeEvent);

    const totalEventsElement = document.getElementById("totalEvents");
    if (totalEventsElement) {
        totalEventsElement.textContent = events.length;
    }

    populateEventDropdowns();
    displayEvents();
}

function displayEvents() {
    const container = document.getElementById("eventContainer");
    if (!container) return;

    container.innerHTML = "";

    if (events.length === 0) {
        container.innerHTML = `
            <div class="col-12">
                <p class="text-secondary">No events are currently available.</p>
            </div>`;
        return;
    }

    events.forEach(eventItem => {
        const active = getActiveForEvent(eventItem.id);

        const confirmed = active.filter(
            item => item.status === "Confirmed"
        ).length;

        const waiting = active.filter(
            item => item.status === "Waiting"
        ).length;

        const available = Math.max(0, eventItem.seats - confirmed);

        const column = document.createElement("div");
        column.className = "col-md-6 col-lg-4";

        column.innerHTML = `
            <div class="card event-card">
                <div class="card-body">

                    <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                        <span class="badge text-bg-primary">
                            ${escapeHTML(eventItem.id)}
                        </span>

                        <span class="small text-success fw-semibold">
                            ${available} seat(s) available
                        </span>
                    </div>

                    <h3>${escapeHTML(eventItem.name)}</h3>

                    <p class="text-secondary small">
                        ${escapeHTML(eventItem.description || "")}
                    </p>

                    <p class="small text-secondary">
                        ${escapeHTML(eventItem.date || "")}
                        ${eventItem.startTime ? ` · ${escapeHTML(eventItem.startTime)}` : ""}
                        ${eventItem.endTime ? ` - ${escapeHTML(eventItem.endTime)}` : ""}
                    </p>

                    <div class="d-flex justify-content-between small mb-3">
                        <span>Capacity: ${eventItem.seats}</span>
                        <span>Confirmed: ${confirmed}</span>
                        <span>Waiting: ${waiting}</span>
                    </div>

                    <button
                        class="btn btn-primary w-100 select-event"
                        type="button"
                        data-event-id="${escapeHTML(eventItem.id)}">
                        Register Now
                    </button>

                </div>
            </div>
        `;

        container.appendChild(column);
    });

    container.querySelectorAll(".select-event").forEach(button => {
        button.addEventListener("click", () => {
            document.getElementById("eventSelect").value =
                button.dataset.eventId;

            document.getElementById("registrationForm").scrollIntoView({
                behavior: "smooth"
            });

            document.getElementById("studentId").focus();
        });
    });
}

function populateEventDropdowns() {
    const registrationSelect = document.getElementById("eventSelect");
    const filterSelect = document.getElementById("filterEvent");

    if (!registrationSelect || !filterSelect) return;

    registrationSelect.replaceChildren(
        new Option("Select an event", "")
    );

    filterSelect.replaceChildren(
        new Option("All Events", "")
    );

    events.forEach(eventItem => {
        registrationSelect.add(
            new Option(
                `${eventItem.name} (${eventItem.id})`,
                eventItem.id
            )
        );

        filterSelect.add(
            new Option(
                `${eventItem.name} (${eventItem.id})`,
                eventItem.id
            )
        );
    });
}

function initializeEvents() {
    const departmentLimitText =
        document.getElementById("departmentLimitText");

    if (departmentLimitText) {
        departmentLimitText.textContent = "Not applied";
    }
}
