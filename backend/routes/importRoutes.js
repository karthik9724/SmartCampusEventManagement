
const express = require("express");
const router = express.Router();

const {
    importData
} = require("../controllers/importController");

// POST Phase 1 LocalStorage data
router.post("/", importData);

module.exports = router;
