"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.notificationNotFound = void 0;
const error_1 = require("../../lib/error/error");
exports.notificationNotFound = new error_1.AppError("Notification not found", 404);
