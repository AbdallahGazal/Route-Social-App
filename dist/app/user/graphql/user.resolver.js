"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.userResolver = void 0;
const container_1 = __importDefault(require("../../../lib/di/container"));
const tokens_1 = require("../../../lib/di/tokens");
const userService = container_1.default.resolve(tokens_1.TOKENS.UserService);
const userResolver = async function (parent, args) {
    const userId = args.id;
    return await userService.getUserById(userId);
};
exports.userResolver = userResolver;
