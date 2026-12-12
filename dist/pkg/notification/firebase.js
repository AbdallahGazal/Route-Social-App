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
    async send(to, title, body, data) {
        const message = {
            token: to,
            notification: {
                title,
                body,
            },
            ...(data ? { data } : {}),
        };
        await (0, messaging_1.getMessaging)(this.client).send(message);
    }
    async sendMany(tokens, title, body, data) {
        const uniqueTokens = [...new Set(tokens.filter(Boolean))];
        for (let offset = 0; offset < uniqueTokens.length; offset += 500) {
            const batch = uniqueTokens.slice(offset, offset + 500);
            const response = await (0, messaging_1.getMessaging)(this.client).sendEachForMulticast({
                tokens: batch,
                notification: { title, body },
                ...(data ? { data } : {}),
            });
            if (response.failureCount > 0) {
                console.error(`[FirebaseProvider] ${response.failureCount} of ${batch.length} notification sends failed`);
            }
        }
    }
}
exports.FirebaseProvider = FirebaseProvider;
