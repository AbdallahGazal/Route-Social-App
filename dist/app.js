"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createApp = createApp;
require("reflect-metadata");
const express_1 = __importDefault(require("express"));
const cookie_parser_1 = __importDefault(require("cookie-parser"));
const route_1 = require("./route");
require("./lib/db/connection");
const error_handler_1 = require("./lib/error/error.handler");
const cors_1 = __importDefault(require("cors"));
// import {correlationId} from "./lib/correlation/correlationId";
function createApp() {
    const app = (0, express_1.default)();
    app.use(express_1.default.json());
    app.use((0, cookie_parser_1.default)());
    app.use((0, cors_1.default)({ origin: '*' }));
    app.post("/", (req, res, next) => {
        console.log(req.body);
        res.send({ message: "Ok!" });
    });
    // app.use(correlationId);
    app.use("/api", route_1.router);
    app.use(error_handler_1.globalErrorHandler);
    return app;
}
