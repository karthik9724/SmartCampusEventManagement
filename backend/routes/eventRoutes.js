
const express = require("express");
const router = express.Router();

const {
    getEvents,
    getEventById,
    createEvent,
    updateEvent,
    deleteEvent
} = require("../controllers/eventController");

// GET all events
router.get("/", getEvents);

// GET one event
router.get("/:id", getEventById);

// CREATE event
router.post("/", createEvent);

// UPDATE event
router.patch("/:id", updateEvent);

// SOFT DELETE event
router.delete("/:id", deleteEvent);

module.exports = router;
