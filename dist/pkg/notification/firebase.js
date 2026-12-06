"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.FirebaseProvider = void 0;
const messaging_1 = require("firebase-admin/messaging");
const app_1 = require("firebase-admin/app");
class FirebaseProvider {
    client;
    constructor(config) {
        this.client = (0, app_1.initializeApp)({
            credential: (0, app_1.cert)(config),
        });
    }
    async send(to, title, body) {
        const message = {
            token: to,
            notification: {
                title,
                body,
            },
        };
        await (0, messaging_1.getMessaging)(this.client).send(message);
    }
}
exports.FirebaseProvider = FirebaseProvider;
