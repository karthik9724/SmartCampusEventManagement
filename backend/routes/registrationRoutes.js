
const express = require("express");
const router = express.Router();

const {
    createRegistration,
    cancelRegistration
} = require("../controllers/registrationController");

const {
    getRegistrations
} = require("../controllers/registrationViewController");

router.get("/", getRegistrations);
router.post("/", createRegistration);
router.patch("/:id/cancel", cancelRegistration);

module.exports = router;
