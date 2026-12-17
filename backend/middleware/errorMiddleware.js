
const errorMiddleware = (err, req, res, next) => {
    console.error("Error:", err.message);

    let statusCode = err.statusCode || 500;
    let errorCode = err.code || "SERVER_ERROR";
    let message = err.message || "Internal Server Error";

    // MongoDB duplicate key error
    if (err.code === 11000) {
        statusCode = 409;
        errorCode = "DUPLICATE";
        message = "A record with this value already exists";
    }

    // Mongoose validation error
    if (err.name === "ValidationError") {
        statusCode = 400;
        errorCode = "VALIDATION_ERROR";
        message = err.message;
    }

    // Invalid MongoDB ID
    if (err.name === "CastError") {
        statusCode = 400;
        errorCode = "VALIDATION_ERROR";
        message = "Invalid record ID";
    }

    res.status(statusCode).json({
        success: false,
        error: {
            code: errorCode,
            message
        }
    });
};

module.exports = errorMiddleware;
