"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.withCache = withCache;
const container_1 = __importDefault(require("../di/container"));
const tokens_1 = require("../di/tokens");
const cacheProvider = container_1.default.resolve(tokens_1.TOKENS.CacheProvider);
function withCache(ttl = 3600, options) {
    return async (req, res, next) => {
        // req.url >> /rgister
        // req.orignalUrl /api/v1/auth/rgister
        let key = `${req.method}:${req.originalUrl}`;
        if (options?.varyByUser) {
            // the response content depends on who is asking (block/privacy
            // filtering) — the same URL must not be shared across users, or one
            // user's filtered feed could be served to another
            key = `${key}:${req.user?.id ?? "anon"}`;
        }
        const cached = await cacheProvider.get(key); // nil | data
        if (cached) {
            res.setHeader("X-Cache", "HIT");
            return res.json(JSON.parse(cached));
        }
        // res.json() >> send a client response
        // intercept - modify
        // res.json({message,success,data}) >>  set data to cache + send a client response
        const originalJson = res.json.bind(res); // res()
        res.json = (body) => {
            // only cache successful responses — the global error handler also
            // calls res.json, and a cached 404/422/500 body would poison the key
            if (res.statusCode < 400) {
                res.setHeader("X-Cache", "MISS");
                cacheProvider.set(key, JSON.stringify(body), ttl);
            }
            return originalJson(body);
        };
        next();
    };
}
// originalJson == res == res.json() >> old
// save old res.json() before modify
// res.json()
//  await cacheProvider.set(key, body);
//  return res.json(body);
// round
// await cacheProvider.set(key, body);
// return res.json(body);
