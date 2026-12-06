// implementation
import Redis from "ioredis";
import { ICacheProvider } from "./cache.interface";

interface IRedisConfig {
  host: string;
  port: number;
  password: string;
}

export class RedisCacheProvider implements ICacheProvider {
  public client: Redis;

  constructor(config: IRedisConfig) {
    this.client = new Redis({
      host: config.host,
      port: config.port,
      password: config.password,
      lazyConnect: true,
      maxLoadingRetryTime: 3,
    });
    // for any error caused in redis cache server
    this.client.on("error", (err: Error) => {
      console.log(
        "[RedisCacheProvider] RedisCacheProvider Error: ",
        err.message,
      );
    });
    // for errors in case connect function
    this.client
      .connect()
      .catch((err: Error) => console.log("fail to connect to redis"));
  }
  async set(key: string, value: string, ttl: number) {
    return this.client.set(key, value, "EX", ttl);
  }

  async get(key: string) {
    return this.client.get(key);
  }

  async del(key: string) {
    return this.client.del(key);
  }

  async delByPrefix(prefix: string) {
    // SCAN-based prefix delete — never KEYS (blocks the event loop in production)
    let cursor: string | number = "0";
    let deleted = 0;
    do {
      const [nextCursor, keys]: [string, string[]] = await this.client.scan(
        cursor,
        "MATCH",
        `${prefix}*`,
        "COUNT",
        100,
      );
      cursor = nextCursor;
      if (keys.length > 0) {
        deleted += await this.client.del(...keys);
      }
    } while (cursor !== "0");
    return deleted;
  }

  async ttl(key: string) {
    return this.client.ttl(key);
  }

  async sAdd(key: string, value: string): Promise<number> {
    return await this.client.sadd(key, value);
  }
  async sRem(key: string, value: string): Promise<number> {
    return await this.client.srem(key, value);
  }
  async sMembers(key: string): Promise<string[]> {
    return await this.client.smembers(key);
  }
  async sIsMember(key: string, value: string): Promise<boolean> {
    return (await this.client.sismember(key, value)) === 1;
  }
}
