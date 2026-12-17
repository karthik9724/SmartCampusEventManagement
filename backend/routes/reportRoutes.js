
const express = require("express");
const router = express.Router();

const {
    getEventReports
} = require("../controllers/reportController");

// GET event registration reports
router.get("/events", getEventReports);

module.exports = router;
