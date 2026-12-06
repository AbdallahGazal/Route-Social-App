"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.globalErrorHandler = globalErrorHandler;
function globalErrorHandler(err, req, res, next) {
    console.error(err.message, {
        stack: err.stack,
        // correlationId: req.correlationId,
    });
    if (err.isOperational) {
        return res.status(err.statusCode).json({
            message: err.message, success: false,
            ...(err.details ? { errors: err.details } : {}),
        });
    }
    return res.status(500).json({
        error: 'Something went wrong', success: false,
    });
}
