
const Event = require("../models/Event");

// GET event reports using MongoDB aggregation
const getEventReports = async (req, res, next) => {
    try {
        const reports = await Event.aggregate([
            // Stage 1: Exclude soft-deleted events
            {
                $match: {
                    isDeleted: false
                }
            },

            // Stage 2: Find active registrations for each event
            {
                $lookup: {
                    from: "registrations",
                    let: {
                        currentEventId: "$eventId"
                    },
                    pipeline: [
                        {
                            $match: {
                                $expr: {
                                    $and: [
                                        {
                                            $eq: [
                                                "$eventId",
                                                "$$currentEventId"
                                            ]
                                        },
                                        { $eq: ["$isActive", true] },
                                        { $eq: ["$isDeleted", false] },
                                        {
                                            $in: [
                                                "$status",
                                                ["Confirmed", "Waiting"]
                                            ]
                                        }
                                    ]
                                }
                            }
                        },

                        // Stage 3: Find student details
                        {
                            $lookup: {
                                from: "students",
                                let: {
                                    currentStudentId: "$studentId"
                                },
                                pipeline: [
                                    {
                                        $match: {
                                            $expr: {
                                                $and: [
                                                    {
                                                        $eq: [
                                                            "$studentId",
                                                            "$$currentStudentId"
                                                        ]
                                                    },
                                                    {
                                                        $eq: [
                                                            "$isDeleted",
                                                            false
                                                        ]
                                                    }
                                                ]
                                            }
                                        }
                                    }
                                ],
                                as: "student"
                            }
                        },

                        // Exclude registrations without an active student
                        {
                            $unwind: "$student"
                        },

                        // Stage 4: Group by department
                        {
                            $group: {
                                _id: "$student.department",

                                confirmedCount: {
                                    $sum: {
                                        $cond: [
                                            {
                                                $eq: [
                                                    "$status",
                                                    "Confirmed"
                                                ]
                                            },
                                            1,
                                            0
                                        ]
                                    }
                                },

                                waitingCount: {
                                    $sum: {
                                        $cond: [
                                            {
                                                $eq: [
                                                    "$status",
                                                    "Waiting"
                                                ]
                                            },
                                            1,
                                            0
                                        ]
                                    }
                                }
                            }
                        },

                        // Stage 5: Format department results
                        {
                            $project: {
                                _id: 0,
                                department: "$_id",
                                confirmedCount: 1,
                                waitingCount: 1
                            }
                        },

                        {
                            $sort: {
                                department: 1
                            }
                        }
                    ],
                    as: "departmentBreakdown"
                }
            },

            // Stage 6: Calculate event-wise totals
            {
                $addFields: {
                    totalConfirmed: {
                        $reduce: {
                            input: "$departmentBreakdown",
                            initialValue: 0,
                            in: {
                                $add: [
                                    "$$value",
                                    "$$this.confirmedCount"
                                ]
                            }
                        }
                    },

                    totalWaiting: {
                        $reduce: {
                            input: "$departmentBreakdown",
                            initialValue: 0,
                            in: {
                                $add: [
                                    "$$value",
                                    "$$this.waitingCount"
                                ]
                            }
                        }
                    }
                }
            },

            // Stage 7: Select report fields
            {
                $project: {
                    _id: 0,
                    eventId: 1,
                    name: 1,
                    date: 1,
                    startTime: 1,
                    endTime: 1,
                    capacity: 1,
                    totalConfirmed: 1,
                    totalWaiting: 1,
                    departmentBreakdown: 1
                }
            },

            // Stage 8: Sort events by date and time
            {
                $sort: {
                    date: 1,
                    startTime: 1
                }
            }
        ]);

        res.status(200).json({
            success: true,
            data: reports
        });

    } catch (error) {
        next(error);
    }
};

module.exports = {
    getEventReports
};
