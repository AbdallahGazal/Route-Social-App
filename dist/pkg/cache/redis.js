"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RedisCacheProvider = void 0;
// implementation
const ioredis_1 = __importDefault(require("ioredis"));
class RedisCacheProvider {
    client;
    constructor(config) {
        this.client = new ioredis_1.default({
            host: config.host,
            port: config.port,
            password: config.password,
            lazyConnect: true,
            maxLoadingRetryTime: 3,
        });
        // for any error caused in redis cache server
        this.client.on("error", (err) => {
            console.log("[RedisCacheProvider] RedisCacheProvider Error: ", err.message);
        });
        // for errors in case connect function
        this.client
            .connect()
            .catch((err) => console.log("fail to connect to redis"));
    }
    async set(key, value, ttl) {
        return this.client.set(key, value, "EX", ttl);
    }
    async get(key) {
        return this.client.get(key);
    }
    async del(key) {
        return this.client.del(key);
    }
    async delByPrefix(prefix) {
        // SCAN-based prefix delete — never KEYS (blocks the event loop in production)
        let cursor = "0";
        let deleted = 0;
        do {
            const [nextCursor, keys] = await this.client.scan(cursor, "MATCH", `${prefix}*`, "COUNT", 100);
            cursor = nextCursor;
            if (keys.length > 0) {
                deleted += await this.client.del(...keys);
            }
        } while (cursor !== "0");
        return deleted;
    }
    async ttl(key) {
        return this.client.ttl(key);
    }
    async sAdd(key, value) {
        return await this.client.sadd(key, value);
    }
    async sRem(key, value) {
        return await this.client.srem(key, value);
    }
    async sMembers(key) {
        return await this.client.smembers(key);
    }
    async sIsMember(key, value) {
        return (await this.client.sismember(key, value)) === 1;
    }
}
exports.RedisCacheProvider = RedisCacheProvider;
