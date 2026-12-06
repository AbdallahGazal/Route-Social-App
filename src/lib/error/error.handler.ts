import {AppError} from "./error";
import {NextFunction, Request, Response} from "express";

export function globalErrorHandler(err: AppError, req: Request, res: Response, next: NextFunction) {

    console.error(err.message, {
        stack: err.stack,
        // correlationId: req.correlationId,
    });

    if (err.isOperational) {
        return res.status(err.statusCode).json({
            message: err.message, success: false,
            ...(err.details ? { errors: err.details } : {}),
        })
    }

    return res.status(500).json({
        error: 'Something went wrong', success: false,
    })
}