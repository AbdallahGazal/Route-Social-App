"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reactionTargetNotFound = void 0;
const error_1 = require("../../lib/error/error");
exports.reactionTargetNotFound = new error_1.AppError("Reaction target not found", 404);
