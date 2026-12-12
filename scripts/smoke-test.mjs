// Smoke test for the post + comment plans' runtime validation phases.
// Run: node scripts/smoke-test.mjs   (project root; needs the dev server on :3000 + Redis)
//
// Plan item tags in check names:
//   post#N.M  → docs/AIPlans/post-crud-auth-wiring-plan.md  Validation item N, sub-item M
//   cmt#N.M   → docs/AIPlans/comment-plan.md                Validation item N, sub-item M
//   fu#N      → post plan "Validation — follow-ups" item N
//   vfu#N     → post plan "Validation — follow-up (visibility)" item N
//   cfu#N     → comment plan "Validation — follow-up (block-aware comments)" item N
import "dotenv/config";
import Redis from "ioredis";

const BASE = "http://127.0.0.1:3000/api";
const ROOT = "http://127.0.0.1:3000";
const AWS_ENDPOINT = (process.env.AWS_ENDPOINT_URL || "").replace(/['"]/g, "");
const BUCKET = process.env.S3_BUCKET_NAME || "aws-s3-route-social-app";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- test runner
let passed = 0;
let failed = 0;
const failures = [];
function check(name, cond, detail) {
  if (cond) {
    passed++;
    console.log(`  [PASS] ${name}`);
  } else {
    failed++;
    failures.push({ name, detail });
    console.log(`  [FAIL] ${name}${detail ? " — " + detail : ""}`);
  }
}
function section(title) {
  console.log(`\n=== ${title} ===`);
}

// ---------------------------------------------------------------- cookie jar
class CookieJar {
  constructor() {
    this.map = new Map();
  }
  absorb(res) {
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(";");
      const eq = pair.indexOf("=");
      if (eq > 0) this.map.set(pair.slice(0, eq).trim(), pair.slice(eq + 1).trim());
    }
  }
  header() {
    return [...this.map].map(([k, v]) => `${k}=${v}`).join("; ");
  }
}

async function req(method, path, { body, jar, raw = false } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (jar) headers.cookie = jar.header();
  const res = await fetch(BASE + path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  const text = await res.text();
  try {
    json = JSON.parse(text);
  } catch {
    /* non-json */
  }
  if (jar) jar.absorb(res);
  if (raw) return { res, text };
  return { status: res.status, json, xCache: res.headers.get("x-cache") };
}

function brief(v) {
  try {
    const s = JSON.stringify(v);
    return s && s.length > 220 ? s.slice(0, 220) + "…" : s;
  } catch {
    return String(v);
  }
}

function decodeJwt(token) {
  const part = token.split(".")[1];
  return JSON.parse(Buffer.from(part, "base64url").toString("utf8"));
}

// ---------------------------------------------------------------- redis / db
const redis = new Redis({
  host: "127.0.0.1",
  port: 6379,
  maxRetriesPerRequest: 2,
  connectTimeout: 3000,
  lazyConnect: true,
});

async function waitForServer() {
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(ROOT + "/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: "{}",
      });
      if (r.ok) return true;
    } catch {
      /* not up yet */
    }
    await sleep(500);
  }
  return false;
}

// fallback: if register 500s after the mail send fails, find the user in Mongo
// and inject a known OTP straight into Redis so the flow can continue.
async function rescueRegister(email) {
  const { MongoClient } = await import("mongodb");
  const client = new MongoClient(process.env.MONGODB_URL);
  await client.connect();
  const user = await client
    .db()
    .collection("users")
    .findOne({ email }, { projection: { _id: 1 } });
  await client.close();
  if (!user) return null;
  const code = "654321";
  await redis.set(`otp:${user._id}`, code);
  return { id: user._id.toString(), code };
}

async function registerVerifiedUser(label) {
  const email = `smoke.${label}.${Date.now().toString(36)}@test.dev`;
  const jar = new CookieJar();

  const reg = await req("POST", "/auth/register", {
    body: {
      userName: `smoke${label}`,
      email,
      password: "Password123!",
      gender: 0,
    },
  });
  let userId = reg.json?.data?._id;
  let otpCode = userId ? await redis.get(`otp:${userId}`) : null;
  let registerStatus = reg.status;

  if (!otpCode) {
    // register may have 500'd after the Redis SET (mail send) — rescue via Mongo
    const rescued = await rescueRegister(email);
    if (rescued) {
      userId = rescued.id;
      otpCode = rescued.code;
      registerStatus = 500; // note it
    }
  }

  const verify = await req("POST", "/auth/verify-account", {
    body: { email, code: otpCode },
  });

  return {
    email,
    jar,
    userId,
    registerStatus,
    registerBody: reg.json,
    verifyStatus: verify.status,
    verifyBody: verify.json,
  };
}

async function login(email, jar) {
  return await req("POST", "/auth/login", {
    body: { email, password: "Password123!" },
    jar,
  });
}

// ---------------------------------------------------------------- s3 helpers
async function ensureBucket() {
  const { S3Client, CreateBucketCommand, HeadBucketCommand } = await import(
    "@aws-sdk/client-s3"
  );
  const client = new S3Client({
    region: "us-east-1",
    endpoint: AWS_ENDPOINT,
    forcePathStyle: true,
    credentials: { accessKeyId: "test", secretAccessKey: "test" },
  });
  try {
    await client.send(new HeadBucketCommand({ Bucket: BUCKET }));
    return "exists";
  } catch {
    await client.send(new CreateBucketCommand({ Bucket: BUCKET }));
    return "created";
  }
}

// ================================================================ main
async function main() {
  console.log(`smoke-test → ${BASE} (node ${process.version})`);

  if (!(await waitForServer())) {
    console.error("FATAL: dev server never came up on :3000");
    process.exit(2);
  }
  console.log("server is up");
  await redis.connect();
  console.log("redis is up");

  const stamp = Date.now().toString(36);
  const postIds = {};

  // ---------------------------------------------------------- AUTH + POST CRUD
  section("AUTH — register / verify / login (post#2.1)");
  const A = await registerVerifiedUser(`a${stamp}`);
  check(
    "post#2.1a register userA → 201 + data._id",
    A.registerStatus === 201 && !!A.userId,
    `status=${A.registerStatus} body=${brief(A.registerBody)}`,
  );
  check(
    "post#2.1b verify-account → 200 + isVerified",
    A.verifyStatus === 200 && A.verifyBody?.data?.isVerified === true,
    `status=${A.verifyStatus} body=${brief(A.verifyBody)}`,
  );

  const B = await registerVerifiedUser(`b${stamp}`);
  check(
    "cmt#4 register/verify userB (regression, auth plain-schema validate)",
    B.registerStatus === 201 && B.verifyStatus === 200,
    `register=${B.registerStatus} verify=${B.verifyStatus} reg=${brief(B.registerBody)}`,
  );
  const loginB = await login(B.email, B.jar);
  check(
    "cmt#4b userB login → 200 + cookies",
    loginB.status === 200 && B.jar.map.has("access_token"),
    `status=${loginB.status} body=${brief(loginB.json)}`,
  );

  const loginA = await login(A.email, A.jar);
  check(
    "post#2.1c login → 200 + accessToken + access_token cookie",
    loginA.status === 200 &&
      typeof loginA.json?.data?.accessToken === "string" &&
      A.jar.map.has("access_token") &&
      A.jar.map.has("refresh_token"),
    `status=${loginA.status} body=${brief(loginA.json)} cookies=${[...A.jar.map.keys()]}`,
  );

  const noToken = await req("GET", "/post");
  check(
    "post#5 authGuard: GET /post without token → 403 'no token provided'",
    noToken.status === 403 && noToken.json?.message === "no token provided",
    `status=${noToken.status} body=${brief(noToken.json)}`,
  );
  const noTokenMyPosts = await req("GET", "/post/me");
  check(
    "assignment POST: GET /post/me without token → 403",
    noTokenMyPosts.status === 403 && noTokenMyPosts.json?.message === "no token provided",
    `status=${noTokenMyPosts.status} body=${brief(noTokenMyPosts.json)}`,
  );

  // ---------------------------------------------------------- POST CRUD
  section("POST CRUD (post#2.2, post#2.4)");
  const created = await req("POST", "/post", {
    jar: A.jar,
    body: { content: `smoke post ${stamp}` },
  });
  postIds.P1 = created.json?.data?._id;
  check(
    "post#2.2a create post → 201 + data._id",
    created.status === 201 && !!postIds.P1,
    `status=${created.status} body=${brief(created.json)}`,
  );

  const list1 = await req("GET", `/post?page=1&limit=10`, { jar: A.jar });
  check(
    "post#3a GET /post?page=1&limit=10 → 200 { items, total }, post included",
    list1.status === 200 &&
      Array.isArray(list1.json?.data?.items) &&
      typeof list1.json?.data?.total === "number" &&
      list1.json.data.items.some((p) => p._id === postIds.P1),
    `status=${list1.status} body=${brief(list1.json)}`,
  );
  check(
    "fu#2a caching: first list read → X-Cache: MISS",
    list1.xCache === "MISS",
    `X-Cache=${list1.xCache}`,
  );

  const list2 = await req("GET", `/post?page=1&limit=10`, { jar: A.jar });
  check("fu#2b caching: second list read → X-Cache: HIT", list2.xCache === "HIT", `X-Cache=${list2.xCache}`);

  const detail1 = await req("GET", `/post/${postIds.P1}`, { jar: A.jar });
  check("fu#2c GET /post/:id first → 200 + X-Cache: MISS", detail1.status === 200 && detail1.xCache === "MISS", `status=${detail1.status} X-Cache=${detail1.xCache}`);
  const detail2 = await req("GET", `/post/${postIds.P1}`, { jar: A.jar });
  check("fu#2d GET /post/:id second → X-Cache: HIT", detail2.xCache === "HIT", `X-Cache=${detail2.xCache}`);

  const updated = await req("PATCH", `/post/${postIds.P1}`, {
    jar: A.jar,
    body: { content: `smoke post updated ${stamp}` },
  });
  check(
    "post#2.2b PATCH own post → 200 (content verified by re-read below; mongoose returns the pre-update doc)",
    updated.status === 200 && updated.json?.message === "Post updated successfully",
    `status=${updated.status} body=${brief(updated.json)}`,
  );

  const afterUpdate = await req("GET", `/post/${postIds.P1}`, { jar: A.jar });
  check(
    "fu#2e invalidation: GET /post/:id after update → X-Cache: MISS + new content",
    afterUpdate.xCache === "MISS" && afterUpdate.json?.data?.content?.includes("updated"),
    `X-Cache=${afterUpdate.xCache} body=${brief(afterUpdate.json?.data?.content)}`,
  );

  const deleted = await req("DELETE", `/post/${postIds.P1}`, { jar: A.jar });
  check("post#2.2c DELETE own post → 200", deleted.status === 200, `status=${deleted.status} body=${brief(deleted.json)}`);

  const gone1 = await req("GET", `/post/${postIds.P1}`, { jar: A.jar });
  const gone2 = await req("GET", `/post/${postIds.P1}`, { jar: A.jar });
  // withCache keys are user-suffixed now (varyByUser) — check A's key
  const goneKeyInRedis = await redis.exists(`GET:/api/post/${postIds.P1}:${A.userId}`);
  check(
    "post#2.2d GET deleted post → 404 'Post not found' (post#5 old error path)",
    gone1.status === 404 && gone1.json?.message === "Post not found" && gone2.status === 404,
    `status=${gone1.status}/${gone2.status} body=${brief(gone1.json)}`,
  );
  check(
    "fu#2f 404 is NOT cached: repeat reads still MISS, no Redis key",
    gone1.xCache !== "HIT" && gone2.xCache !== "HIT" && goneKeyInRedis === 0,
    `X-Cache=${gone1.xCache}/${gone2.xCache} keyExists=${goneKeyInRedis}`,
  );

  const listAfterDelete = await req("GET", `/post?page=1&limit=10`, { jar: A.jar });
  check(
    "post#3b soft-deleted post hidden from GET /post (and cache invalidated)",
    listAfterDelete.status === 200 &&
      !listAfterDelete.json?.data?.items?.some((p) => p._id === postIds.P1) &&
      listAfterDelete.xCache === "MISS",
    `X-Cache=${listAfterDelete.xCache} items=${brief(listAfterDelete.json?.data?.items?.map((p) => p._id))}`,
  );

  // ---------------------------------------------------------- ownership 403
  section("OWNERSHIP — second user (post#2.3)");
  const createdB = await req("POST", "/post", {
    jar: B.jar,
    body: { content: `smoke post B ${stamp}` },
  });
  postIds.PB = createdB.json?.data?._id;
  check("setup: userB creates a post → 201", createdB.status === 201, `status=${createdB.status}`);

  const bPatch = await req("PATCH", `/post/${postIds.PB}`, {
    jar: A.jar,
    body: { content: "hijack" },
  });
  check(
    "post#2.3a userA PATCHes userB's post → 403 notPostOwner",
    bPatch.status === 403 && bPatch.json?.message === "You are not allowed to modify this post",
    `status=${bPatch.status} body=${brief(bPatch.json)}`,
  );
  const bDelete = await req("DELETE", `/post/${postIds.PB}`, { jar: A.jar });
  check(
    "post#2.3b userA DELETEs userB's post → 403 notPostOwner",
    bDelete.status === 403 && bDelete.json?.message === "You are not allowed to modify this post",
    `status=${bDelete.status} body=${brief(bDelete.json)}`,
  );

  // ---------------------------------------------------------- pagination cap
  section("PAGINATION (post#3)");
  const largePostLimit = await req("GET", `/post?limit=500`, { jar: A.jar });
  check(
    "post#3c GET /post?limit=500 succeeds and caps results at 50",
    largePostLimit.status === 200 && (largePostLimit.json?.data?.items?.length ?? 0) <= 50 && largePostLimit.json?.data?.limit === 50 && largePostLimit.json?.data?.page === 1 && typeof largePostLimit.json?.data?.total === "number",
    `status=${largePostLimit.status} data=${brief(largePostLimit.json?.data)}`,
  );
  const zeroPostPagination = await req("GET", `/post?page=0&limit=0`, { jar: A.jar });
  check(
    "post#3d page=0 uses first page and limit=0 uses default limit",
    zeroPostPagination.status === 200 && zeroPostPagination.json?.data?.page === 1 && zeroPostPagination.json?.data?.limit === 10 && typeof zeroPostPagination.json?.data?.total === "number",
    `status=${zeroPostPagination.status} data=${brief(zeroPostPagination.json?.data)}`,
  );

  // ---------------------------------------------------------- negative validation
  section("NEGATIVE VALIDATION (post#4 — all expect 422 + errors, no writes)");
  const emptyContent = await req("POST", "/post", { jar: A.jar, body: { content: "" } });
  check(
    "post#4a POST /post empty content → 422 + errors",
    emptyContent.status === 422 && Array.isArray(emptyContent.json?.errors),
    `status=${emptyContent.status} body=${brief(emptyContent.json)}`,
  );
  const longContent = await req("POST", "/post", { jar: A.jar, body: { content: "x".repeat(201) } });
  check(
    "post#4b POST /post 201-char content → 422",
    longContent.status === 422 && Array.isArray(longContent.json?.errors),
    `status=${longContent.status}`,
  );
  const badAttachment = await req("POST", "/post", {
    jar: A.jar,
    body: { content: "ok", attachments: ["not-a-url"] },
  });
  check(
    "post#4c POST /post ignores legacy attachments input (DTO no longer accepts attachments)",
    badAttachment.status === 201 &&
      Array.isArray(badAttachment.json?.data?.attachments) &&
      badAttachment.json.data.attachments.length === 0,
    `status=${badAttachment.status} body=${brief(badAttachment.json)}`,
  );
  const badId = await req("GET", `/post/abc`, { jar: A.jar });
  check(
    "post#4d GET /post/abc → 422 + errors (params path)",
    badId.status === 422 && Array.isArray(badId.json?.errors) && badId.json.errors.some((e) => e.path === "id"),
    `status=${badId.status} body=${brief(badId.json)}`,
  );
  const badRegister = await req("POST", "/auth/register", {
    body: { email: "not-an-email", password: "short", userName: "x" },
  });
  check(
    "post#4e register bad email + short password + short userName → 422 with 3 issues (plain-schema back-compat)",
    badRegister.status === 422 && badRegister.json?.errors?.length === 3,
    `status=${badRegister.status} body=${brief(badRegister.json)}`,
  );
  const badCode = await req("POST", "/auth/verify-account", {
    body: { email: A.email, code: "12345" },
  });
  check(
    "post#4f verify-account 5-char code → 422",
    badCode.status === 422 && Array.isArray(badCode.json?.errors),
    `status=${badCode.status} body=${brief(badCode.json)}`,
  );

  // ---------------------------------------------------------- old error paths
  section("OLD ERROR PATHS (post#5)");
  const unknownLogin = await login(`nobody-${stamp}@test.dev`);
  check(
    "post#5a login unknown email → 404 'User Not Exists.'",
    unknownLogin.status === 404 && unknownLogin.json?.message === "User Not Exists.",
    `status=${unknownLogin.status} body=${brief(unknownLogin.json)}`,
  );
  const wrongPw = await req("POST", "/auth/login", {
    body: { email: A.email, password: "WrongPassword1!" },
  });
  check(
    "post#5b login wrong password → 403 'invalid password'",
    wrongPw.status === 403 && wrongPw.json?.message === "invalid password",
    `status=${wrongPw.status} body=${brief(wrongPw.json)}`,
  );
  const reRegister = await req("POST", "/auth/register", {
    body: { userName: "dupe", email: A.email, password: "Password123!" },
  });
  check(
    "post#5c re-register same email → 409 'User Already Exists.'",
    reRegister.status === 409 && reRegister.json?.message === "User Already Exists.",
    `status=${reRegister.status} body=${brief(reRegister.json)}`,
  );

  // ---------------------------------------------------------- COMMENTS
  section("COMMENTS — create / list / nesting (cmt#2.1-2.3)");
  const pcRes = await req("POST", "/post", {
    jar: A.jar,
    body: { content: `comment target post ${stamp}` },
  });
  postIds.PC = pcRes.json?.data?._id;
  check("setup: create post for comments → 201", pcRes.status === 201, `status=${pcRes.status}`);

  const c1 = await req("POST", "/comment", {
    jar: A.jar,
    body: { postId: postIds.PC, content: "top one" },
  });
  const c1Id = c1.json?.data?._id;
  check(
    "cmt#2.1a POST /comment (top-level) → 201",
    c1.status === 201 && !!c1Id,
    `status=${c1.status} body=${brief(c1.json)}`,
  );
  await sleep(300);
  const c2 = await req("POST", "/comment", {
    jar: B.jar,
    body: { postId: postIds.PC, content: "top two" },
  });
  const c2Id = c2.json?.data?._id;
  check("cmt#2.1b second top-level comment → 201", c2.status === 201, `status=${c2.status}`);

  const inboxAfterComment = await req("GET", "/notification?page=1&limit=20&unreadOnly=true", { jar: A.jar });
  const commentNotification = inboxAfterComment.json?.data?.items?.find(
    (notification) => notification.type === "post_commented" && notification.targetId === postIds.PC,
  );
  check(
    "notification: comment on A's post creates unread notification for A",
    inboxAfterComment.status === 200 && !!commentNotification && commentNotification.senderId?._id === B.userId,
    `status=${inboxAfterComment.status} data=${brief(inboxAfterComment.json?.data)}`,
  );
  const inboxIsolation = await req("GET", "/notification?page=1&limit=50", { jar: B.jar });
  check(
    "notification: inbox is scoped to the authenticated recipient",
    inboxIsolation.status === 200 && !inboxIsolation.json?.data?.items?.some((n) => n._id === commentNotification?._id),
    `status=${inboxIsolation.status}`,
  );
  if (commentNotification?._id) {
    const crossUserRead = await req("PATCH", `/notification/${commentNotification._id}/read`, { jar: B.jar });
    check(
      "notification: another user cannot mark A's notification read",
      crossUserRead.status === 404,
      `status=${crossUserRead.status} body=${brief(crossUserRead.json)}`,
    );
    const readOne = await req("PATCH", `/notification/${commentNotification._id}/read`, { jar: A.jar });
    check("notification: recipient can mark one notification read", readOne.status === 200, `status=${readOne.status}`);
  }

  const setPostReaction = await req("PUT", `/reaction/Post/${postIds.PC}`, {
    jar: B.jar,
    body: { type: "Love" },
  });
  const repeatedPostReaction = await req("PUT", `/reaction/Post/${postIds.PC}`, {
    jar: B.jar,
    body: { type: "Love" },
  });
  const changedPostReaction = await req("PUT", `/reaction/Post/${postIds.PC}`, {
    jar: B.jar,
    body: { type: "Like" },
  });
  const postReactionSummary = await req("GET", `/reaction/Post/${postIds.PC}`, { jar: A.jar });
  check(
    "reaction: create/repeat/change is idempotent and keeps one reaction counted",
    setPostReaction.status === 200 && setPostReaction.json?.data?.status === "created" &&
      repeatedPostReaction.json?.data?.status === "unchanged" &&
      changedPostReaction.json?.data?.status === "changed" &&
      postReactionSummary.json?.data?.total === 1 && postReactionSummary.json?.data?.counts?.Like === 1,
    `set=${brief(setPostReaction.json)} repeat=${brief(repeatedPostReaction.json)} change=${brief(changedPostReaction.json)} summary=${brief(postReactionSummary.json?.data)}`,
  );
  const reactionNotification = (await req("GET", "/notification?page=1&limit=20&unreadOnly=true", { jar: A.jar }))
    .json?.data?.items?.find((n) => n.type === "post_reacted" && n.targetId === postIds.PC);
  check(
    "reaction: only newly-created non-self reaction generates a notification",
    !!reactionNotification,
    `notification=${brief(reactionNotification)}`,
  );
  const removedPostReaction = await req("DELETE", `/reaction/Post/${postIds.PC}`, { jar: B.jar });
  const repeatedRemoveReaction = await req("DELETE", `/reaction/Post/${postIds.PC}`, { jar: B.jar });
  const postReactionSummaryAfterRemove = await req("GET", `/reaction/Post/${postIds.PC}`, { jar: A.jar });
  check(
    "reaction: removal decrements once; repeated removal leaves count at zero",
    removedPostReaction.status === 200 && removedPostReaction.json?.data?.removed === true &&
      repeatedRemoveReaction.json?.data?.removed === false && postReactionSummaryAfterRemove.json?.data?.total === 0,
    `remove=${brief(removedPostReaction.json)} repeat=${brief(repeatedRemoveReaction.json)} total=${postReactionSummaryAfterRemove.json?.data?.total}`,
  );

  const commentList = await req("GET", `/comment/post/${postIds.PC}?page=1&limit=10`, { jar: A.jar });
  check(
    "cmt#2.1c GET /comment/post/:postId → 200 { items, total:2 }, newest first, author populated",
    commentList.status === 200 &&
      commentList.json?.data?.total === 2 &&
      commentList.json?.data?.items?.[0]?.content === "top two" &&
      typeof commentList.json?.data?.items?.[0]?.userId?.userName === "string",
    `status=${commentList.status} body=${brief(commentList.json)}`,
  );

  const myPosts = await req("GET", "/post/me?page=1&limit=50", { jar: A.jar });
  check(
    "assignment POST: GET /post/me returns A's posts only, excluding B's and soft-deleted posts",
    myPosts.status === 200 &&
      myPosts.json?.data?.items?.some((p) => p._id === postIds.PC) &&
      !myPosts.json?.data?.items?.some((p) => p._id === postIds.PB || p._id === postIds.P1),
    `status=${myPosts.status} items=${brief(myPosts.json?.data?.items?.map((p) => p._id))}`,
  );
  const myPostsPage = await req("GET", "/post/me?page=1&limit=1", { jar: A.jar });
  check(
    "assignment POST: GET /post/me pagination respects limit and total",
    myPostsPage.status === 200 &&
      myPostsPage.json?.data?.items?.length <= 1 &&
      myPostsPage.json?.data?.total >= myPostsPage.json?.data?.items?.length,
    `status=${myPostsPage.status} data=${brief(myPostsPage.json?.data)}`,
  );

  const singleComment = await req("GET", `/comment/${c1Id}`, { jar: A.jar });
  check(
    "assignment COMMENT: GET /comment/:id returns the requested comment",
    singleComment.status === 200 && singleComment.json?.data?._id === c1Id,
    `status=${singleComment.status} body=${brief(singleComment.json)}`,
  );
  const missingSingleComment = await req("GET", `/comment/${"0".repeat(24)}`, { jar: A.jar });
  check(
    "assignment COMMENT: GET /comment/:id for missing comment → 404",
    missingSingleComment.status === 404 && missingSingleComment.json?.message === "Comment not found",
    `status=${missingSingleComment.status} body=${brief(missingSingleComment.json)}`,
  );

  const r1 = await req("POST", "/comment", {
    jar: B.jar,
    body: { postId: postIds.PC, content: "reply one", parentId: c1Id },
  });
  const r1Id = r1.json?.data?._id;
  check(
    "cmt#2.2a reply (parentId set) → 201",
    r1.status === 201 && !!r1Id,
    `status=${r1.status} body=${brief(r1.json)}`,
  );

  const replies1 = await req("GET", `/comment/${c1Id}/replies?page=1&limit=10`, { jar: A.jar });
  check(
    "cmt#2.2b GET /comment/:id/replies → 200, direct children, oldest first",
    replies1.status === 200 &&
      replies1.json?.data?.total === 1 &&
      replies1.json?.data?.items?.[0]?._id === r1Id &&
      typeof replies1.json?.data?.items?.[0]?.userId?.userName === "string",
    `status=${replies1.status} body=${brief(replies1.json)}`,
  );

  const r2 = await req("POST", "/comment", {
    jar: A.jar,
    body: { postId: postIds.PC, content: "reply to reply", parentId: r1Id },
  });
  const r2Id = r2.json?.data?._id;
  check(
    "cmt#2.3a reply to a reply (3-level chain) → 201",
    r2.status === 201 && !!r2Id,
    `status=${r2.status} body=${brief(r2.json)}`,
  );
  const replies2 = await req("GET", `/comment/${r1Id}/replies?page=1&limit=10`, { jar: A.jar });
  check(
    "cmt#2.3b GET /comment/:replyId/replies shows the nested reply (multi-level works)",
    replies2.status === 200 &&
      replies2.json?.data?.total === 1 &&
      replies2.json?.data?.items?.[0]?._id === r2Id,
    `status=${replies2.status} body=${brief(replies2.json)}`,
  );

  const postWithComments = await req("GET", `/post/${postIds.PC}`, { jar: A.jar });
  check(
    "cmt#2 (commentsCount) 4 comments (2 top + 2 replies) → Post.commentsCount = 4, cache invalidated",
    postWithComments.json?.data?.commentsCount === 4 && postWithComments.xCache === "MISS",
    `X-Cache=${postWithComments.xCache} commentsCount=${postWithComments.json?.data?.commentsCount}`,
  );

  const setCommentReaction = await req("PUT", `/reaction/Comment/${c1Id}`, {
    jar: B.jar,
    body: { type: "Care" },
  });
  const commentReactionSummary = await req("GET", `/reaction/Comment/${c1Id}`, { jar: A.jar });
  check(
    "reaction: comment reaction is stored and included in summary",
    setCommentReaction.status === 200 && setCommentReaction.json?.data?.status === "created" &&
      commentReactionSummary.json?.data?.counts?.Care === 1 && commentReactionSummary.json?.data?.total === 1,
    `set=${brief(setCommentReaction.json)} summary=${brief(commentReactionSummary.json?.data)}`,
  );

  // ---------------------------------------------------------- comment update / 403
  section("COMMENTS — update / ownership (cmt#2.4)");
  const edited = await req("PATCH", `/comment/${c1Id}`, {
    jar: A.jar,
    body: { content: "top one (edited)" },
  });
  check(
    "cmt#2.4a PATCH own comment → 200 + content updated",
    edited.status === 200 && edited.json?.data?.content === "top one (edited)",
    `status=${edited.status} body=${brief(edited.json)}`,
  );
  const editForeign = await req("PATCH", `/comment/${c2Id}`, {
    jar: A.jar,
    body: { content: "hijack" },
  });
  check(
    "cmt#2.4b PATCH someone else's comment → 403 notCommentOwner",
    editForeign.status === 403 &&
      editForeign.json?.message === "You are not allowed to modify this comment",
    `status=${editForeign.status} body=${brief(editForeign.json)}`,
  );

  // ---------------------------------------------------------- cascade delete
  section("COMMENTS — cascade delete (cmt#2.5)");
  const delComment = await req("DELETE", `/comment/${c1Id}`, { jar: A.jar });
  check(
    "cmt#2.5a DELETE top comment → 200",
    delComment.status === 200,
    `status=${delComment.status} body=${brief(delComment.json)}`,
  );
  const listAfterCascade = await req("GET", `/comment/post/${postIds.PC}?page=1&limit=10`, { jar: A.jar });
  check(
    "cmt#2.5b whole subtree gone (comment + 2 descendants): total back to 1 (c2 only)",
    listAfterCascade.status === 200 &&
      listAfterCascade.json?.data?.total === 1 &&
      listAfterCascade.json?.data?.items?.[0]?._id === c2Id,
    `status=${listAfterCascade.status} body=${brief(listAfterCascade.json)}`,
  );
  const replyGone = await req("GET", `/comment/${r1Id}/replies`, { jar: A.jar });
  check(
    "cmt#2.5c deleted reply → 404 commentNotExist",
    replyGone.status === 404 && replyGone.json?.message === "Comment not found",
    `status=${replyGone.status} body=${brief(replyGone.json)}`,
  );
  const deletedCommentReactionSummary = await req("GET", `/reaction/Comment/${c1Id}`, { jar: A.jar });
  check(
    "reaction: comment cascade cleanup removes reactions with deleted comment tree",
    deletedCommentReactionSummary.status === 404,
    `status=${deletedCommentReactionSummary.status} body=${brief(deletedCommentReactionSummary.json)}`,
  );
  const postAfterCascade = await req("GET", `/post/${postIds.PC}`, { jar: A.jar });
  check(
    "cmt#2.5d Post.commentsCount drops by 3 (total deleted) → 1",
    postAfterCascade.json?.data?.commentsCount === 1,
    `commentsCount=${postAfterCascade.json?.data?.commentsCount}`,
  );

  const postOwnerComment = await req("POST", "/comment", {
    jar: B.jar,
    body: { postId: postIds.PC, content: "comment for post-owner delete" },
  });
  const postOwnerCommentId = postOwnerComment.json?.data?._id;
  const postOwnerDelete = await req("DELETE", `/comment/${postOwnerCommentId}`, { jar: A.jar });
  const postOwnerDeletedFetch = await req("GET", `/comment/${postOwnerCommentId}`, { jar: A.jar });
  const postOwnerCount = await req("GET", `/post/${postIds.PC}?_bust=${Date.now()}`, { jar: A.jar });
  check(
    "assignment COMMENT: post author can delete another user's comment",
    postOwnerComment.status === 201 && postOwnerDelete.status === 200 &&
      postOwnerDeletedFetch.status === 404 &&
      postOwnerCount.json?.data?.commentsCount === 1,
    `create=${postOwnerComment.status} delete=${postOwnerDelete.status} fetch=${postOwnerDeletedFetch.status} commentsCount=${postOwnerCount.json?.data?.commentsCount}`,
  );

  // ---------------------------------------------------------- allowComments / soft-deleted post
  section("COMMENTS — allowComments:false + soft-deleted post (cmt#2.6-2.7)");
  const ncPost = await req("POST", "/post", {
    jar: A.jar,
    body: { content: "no comments allowed", allowComments: false },
  });
  postIds.NC = ncPost.json?.data?._id;
  const commentedOut = await req("POST", "/comment", {
    jar: B.jar,
    body: { postId: postIds.NC, content: "should fail" },
  });
  check(
    "cmt#2.6 post with allowComments:false → 403 commentsNotAllowed",
    commentedOut.status === 403 && commentedOut.json?.message === "Comments are disabled for this post",
    `status=${commentedOut.status} body=${brief(commentedOut.json)}`,
  );

  const sdPost = await req("POST", "/post", { jar: A.jar, body: { content: "to be deleted" } });
  postIds.SD = sdPost.json?.data?._id;
  await req("DELETE", `/post/${postIds.SD}`, { jar: A.jar });
  const commentOnDeleted = await req("POST", "/comment", {
    jar: B.jar,
    body: { postId: postIds.SD, content: "should 404" },
  });
  check(
    "cmt#2.7 comment on soft-deleted post → 404 postNotExist",
    commentOnDeleted.status === 404 && commentOnDeleted.json?.message === "Post not found",
    `status=${commentOnDeleted.status} body=${brief(commentOnDeleted.json)}`,
  );

  // ---------------------------------------------------------- comment negative cases
  section("COMMENTS — pagination + params 422 (cmt#3) + cross-post parent");
  const largeCommentLimit = await req("GET", `/comment/post/${postIds.PC}?limit=500`, { jar: A.jar });
  check(
    "cmt#3a GET /comment/post/:postId?limit=500 succeeds and caps results at 50",
    largeCommentLimit.status === 200 && (largeCommentLimit.json?.data?.items?.length ?? 0) <= 50 && largeCommentLimit.json?.data?.limit === 50 && largeCommentLimit.json?.data?.page === 1 && typeof largeCommentLimit.json?.data?.total === "number",
    `status=${largeCommentLimit.status} data=${brief(largeCommentLimit.json?.data)}`,
  );
  const badCommentId = await req("GET", `/comment/abc/replies`, { jar: A.jar });
  check(
    "cmt#3b GET /comment/abc/replies → 422 + errors (invalid :id)",
    badCommentId.status === 422 && badCommentId.json?.errors?.some((e) => e.path === "id"),
    `status=${badCommentId.status} body=${brief(badCommentId.json)}`,
  );
  const badPostParam = await req("GET", `/comment/post/abc`, { jar: A.jar });
  check(
    "cmt#3c GET /comment/post/abc → 422 + errors (invalid :postId)",
    badPostParam.status === 422 && badPostParam.json?.errors?.some((e) => e.path === "postId"),
    `status=${badPostParam.status} body=${brief(badPostParam.json)}`,
  );

  const foreignPostComment = await req("POST", "/comment", {
    jar: A.jar,
    body: { postId: postIds.PB, content: "foreign post comment" },
  });
  const foreignCommentId = foreignPostComment.json?.data?._id;
  check("setup: comment on userB's post → 201", foreignPostComment.status === 201, `status=${foreignPostComment.status}`);
  const crossParent = await req("POST", "/comment", {
    jar: A.jar,
    body: { postId: postIds.PC, content: "bad parent", parentId: foreignCommentId },
  });
  check(
    "cmt (decision 2) parent from another post → 400 invalidCommentParent",
    crossParent.status === 400 &&
      crossParent.json?.message === "Parent comment must belong to the same post",
    `status=${crossParent.status} body=${brief(crossParent.json)}`,
  );
  const missingParent = await req("POST", "/comment", {
    jar: A.jar,
    body: { postId: postIds.PC, content: "bad parent", parentId: r2Id },
  });
  check(
    "cmt (decision 2) parent deleted with cascade → 404 commentNotExist",
    missingParent.status === 404 && missingParent.json?.message === "Comment not found",
    `status=${missingParent.status} body=${brief(missingParent.json)}`,
  );

  // ---------------------------------------------------------- presigned URLs
  section("PRESIGNED ATTACHMENTS (fu#3)");
  const attPost = await req("POST", "/post", { jar: A.jar, body: { content: `attachment post ${stamp}` } });
  postIds.ATT = attPost.json?.data?._id;
  check("setup: create post for attachments → 201", attPost.status === 201, `status=${attPost.status}`);

  const presignedOk = await req("POST", `/post/${postIds.ATT}/attachments/presigned-url`, {
    jar: A.jar,
    body: { fileName: "smoke-0.png", contentType: "image/png" },
  });
  const presignedUrl = presignedOk.json?.data?.url;
  check(
    "fu#3a author gets { url } containing posts/<postId>/",
    presignedOk.status === 200 && typeof presignedUrl === "string" && presignedUrl.includes(`posts/${postIds.ATT}/`),
    `status=${presignedOk.status} body=${brief(presignedOk.json)}`,
  );

  const presignedForeign = await req("POST", `/post/${postIds.ATT}/attachments/presigned-url`, {
    jar: B.jar,
    body: { fileName: "smoke.png", contentType: "image/png" },
  });
  check(
    "fu#3b second user → 403 notPostOwner",
    presignedForeign.status === 403 && presignedForeign.json?.message === "You are not allowed to modify this post",
    `status=${presignedForeign.status} body=${brief(presignedForeign.json)}`,
  );

  const presignedBadType = await req("POST", `/post/${postIds.ATT}/attachments/presigned-url`, {
    jar: A.jar,
    body: { fileName: "doc.pdf", contentType: "application/pdf" },
  });
  check(
    "fu#3c contentType 'application/pdf' → 422",
    presignedBadType.status === 422 && Array.isArray(presignedBadType.json?.errors),
    `status=${presignedBadType.status} body=${brief(presignedBadType.json)}`,
  );

  const presignedBadName = await req("POST", `/post/${postIds.ATT}/attachments/presigned-url`, {
    jar: A.jar,
    body: { fileName: "../evil.png", contentType: "image/png" },
  });
  check(
    "fu#3c2 fileName with '..' → 422",
    presignedBadName.status === 422,
    `status=${presignedBadName.status} body=${brief(presignedBadName.json)}`,
  );

  if (AWS_ENDPOINT && presignedUrl) {
    const bucketState = await ensureBucket();
    console.log(`  (bucket ${BUCKET}: ${bucketState})`);
    const put = await fetch(presignedUrl, {
      method: "PUT",
      headers: { "content-type": "image/png" },
      body: Buffer.from("smoke-test-png-bytes"),
    });
    check(
      "fu#3d PUT file to presigned URL against localstack → 200",
      put.status === 200,
      `status=${put.status} ${(await put.text()).slice(0, 200)}`,
    );

    // ------------------------------------------------------ lambda e2e (fu#4) + cap (fu#5)
    section("LAMBDA e2e — S3 ObjectCreated → attachments (fu#4)");
    // poll the DB directly — the lambda writes to Mongo WITHOUT cache
    // invalidation, so GET /post/:id may serve the stale cached body for
    // up to the 60s TTL (documented, accepted lag)
    const { MongoClient, ObjectId } = await import("mongodb");
    const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
    const client = new MongoClient(process.env.MONGODB_URL);
    await client.connect();
    const postsCol = client.db().collection("posts");
    const usersCol = client.db().collection("users");

    const readAttachments = async () => {
      const doc = await postsCol.findOne({ _id: new ObjectId(postIds.ATT) });
      return doc?.attachments ?? [];
    };

    let attachments = [];
    for (let i = 0; i < 15; i++) {
      await sleep(1000);
      attachments = await readAttachments();
      if (attachments.length > 0) break;
    }
    check(
      "fu#4a PUT object → lambda pushes URL into post.attachments (Mongo)",
      attachments.length === 1 && attachments[0].includes(`posts/${postIds.ATT}/`),
      `attachments=${brief(attachments)}`,
    );

    // fresh API read via a cache-busting query (new cache key → DB read)
    const freshRead = await req("GET", `/post/${postIds.ATT}?_bust=${Date.now()}`, { jar: A.jar });
    check(
      "fu#4a2 attachment visible through the API on a non-cached read",
      freshRead.status === 200 && (freshRead.json?.data?.attachments ?? []).length >= 1,
      `status=${freshRead.status} X-Cache=${freshRead.xCache} attachments=${brief(freshRead.json?.data?.attachments)}`,
    );

    if (attachments.length === 1) {
      // fill to the 10 cap, then one more must be ignored
      for (let i = 1; i <= 9; i++) {
        const r = await req("POST", `/post/${postIds.ATT}/attachments/presigned-url`, {
          jar: A.jar,
          body: { fileName: `smoke-${i}.png`, contentType: "image/png" },
        });
        await fetch(r.json?.data?.url, {
          method: "PUT",
          headers: { "content-type": "image/png" },
          body: Buffer.from("smoke-test-png-bytes"),
        });
        // small gap so consecutive S3 events don't race the cap filter
        await sleep(300);
      }
      for (let i = 0; i < 15; i++) {
        await sleep(1000);
        attachments = await readAttachments();
        if (attachments.length >= 10) break;
      }
      check("fu#5a 10 objects under posts/<id>/ → attachments length 10", attachments.length === 10, `length=${attachments.length}`);

      const over = await req("POST", `/post/${postIds.ATT}/attachments/presigned-url`, {
        jar: A.jar,
        body: { fileName: "smoke-11.png", contentType: "image/png" },
      });
      await fetch(over.json?.data?.url, {
        method: "PUT",
        headers: { "content-type": "image/png" },
        body: Buffer.from("smoke-test-png-bytes"),
      });
      await sleep(4000);
      attachments = await readAttachments();
      check(
        "fu#5b 11th object ignored (cap enforced) → attachments stays 10",
        attachments.length === 10,
        `length=${attachments.length}`,
      );
    }

    // users/{userId}/ prefix still routes to the profile-pic logic
    const s3 = new S3Client({
      region: "us-east-1",
      endpoint: AWS_ENDPOINT,
      forcePathStyle: true,
      credentials: { accessKeyId: "test", secretAccessKey: "test" },
    });
    await s3.send(
      new PutObjectCommand({
        Bucket: BUCKET,
        Key: `users/${A.userId}/smoke-pic.png`,
        Body: Buffer.from("smoke-test-png-bytes"),
        ContentType: "image/png",
      }),
    );
    let profilePicUrl = null;
    for (let i = 0; i < 10; i++) {
      await sleep(1000);
      const user = await usersCol.findOne({ _id: new ObjectId(A.userId) });
      profilePicUrl = user?.profilePicUrl;
      if (profilePicUrl) break;
    }
    check(
      "fu#4b users/<userId>/ PUT → lambda updates profilePicUrl (Mongo)",
      typeof profilePicUrl === "string" && profilePicUrl.includes(`users/${A.userId}/`),
      `profilePicUrl=${profilePicUrl}`,
    );

    await client.close();
  } else {
    console.log("  (skipping localstack PUT tests: no presigned URL or AWS_ENDPOINT_URL)");
  }

  // ---------------------------------------------------------- refresh token
  section("REFRESH TOKEN (post#2.4th bullet)");
  const refresh = await req("POST", "/auth/refresh-token", { jar: A.jar, body: {} });
  check(
    "post#2g POST /auth/refresh-token with refresh_token cookie → 200 + new tokens",
    refresh.status === 200 && typeof refresh.json?.data?.accessToken === "string",
    `status=${refresh.status} body=${brief(refresh.json)}`,
  );
  if (refresh.json?.data?.accessToken) {
    const claims = decodeJwt(refresh.json.data.accessToken);
    check(
      "post#2g2 refreshed accessToken retains id and name claims",
      claims.id === A.userId && typeof claims.name === "string",
      `claims=${brief(claims)}`,
    );
    const useRefreshed = await req("GET", `/post?page=1&limit=10`, { jar: A.jar });
    check(
      "post#2g3 refreshed token still passes authGuard on a read route",
      useRefreshed.status === 200,
      `status=${useRefreshed.status} body=${brief(useRefreshed.json)}`,
    );
    const writeWithRefreshed = await req("POST", "/post", {
      jar: A.jar,
      body: { content: `refreshed token write ${stamp}` },
    });
    check(
      "post#2g4 refreshed token supports authenticated write routes",
      writeWithRefreshed.status === 201 && writeWithRefreshed.json?.data?.userId === A.userId,
      `status=${writeWithRefreshed.status} body=${brief(writeWithRefreshed.json)}`,
    );
  }
  const invalidRefresh = await req("POST", "/auth/refresh-token", { body: { refresh_token: "not-a-jwt" } });
  check(
    "auth: malformed refresh token returns 401 instead of 500",
    invalidRefresh.status === 401,
    `status=${invalidRefresh.status} body=${brief(invalidRefresh.json)}`,
  );

  // ---------------------------------------------------------- 2FA
  section("2FA (post#2.5th bullet)");
  const enable2fa = await req("POST", "/auth/enable-2-step-verification", { body: { email: A.email } });
  check(
    "post#2h enable-2-step-verification → 200",
    enable2fa.status === 200,
    `status=${enable2fa.status} body=${brief(enable2fa.json)}`,
  );
  const activateCode = await redis.get(`2-step-verification:${A.email}`);
  check("post#2h2 2FA code present in Redis", typeof activateCode === "string" && activateCode.length === 6, `code=${activateCode}`);
  const activate = await req("POST", "/auth/verify-2-step-activation", {
    body: { email: A.email, code: activateCode },
  });
  check(
    "post#2h3 verify-2-step-activation → 200",
    activate.status === 200,
    `status=${activate.status} body=${brief(activate.json)}`,
  );

  const login2fa = await login(A.email, A.jar);
  check(
    "post#2i login with 2FA → 'code sent' response (no tokens)",
    login2fa.status === 200 && (login2fa.json?.message ?? "").includes("2-step verification code sent") && !login2fa.json?.data,
    `status=${login2fa.status} body=${brief(login2fa.json)}`,
  );
  const login2faCode = await redis.get(`2-step-verification:${A.email}`);
  const verify2faLogin = await req("POST", "/auth/verify-2-step-login", {
    jar: A.jar,
    body: { email: A.email, code: login2faCode },
  });
  check(
    "post#2j verify-2-step-login → 200 + tokens + cookies",
    verify2faLogin.status === 200 &&
      typeof verify2faLogin.json?.data?.accessToken === "string" &&
      A.jar.map.has("access_token"),
    `status=${verify2faLogin.status} body=${brief(verify2faLogin.json)}`,
  );
  const use2faToken = await req("GET", `/post/${postIds.PC}`, { jar: A.jar });
  check(
    "post#2j2 2FA-issued access token works on protected route",
    use2faToken.status === 200,
    `status=${use2faToken.status} body=${brief(use2faToken.json)}`,
  );

  // ---------------------------------------------------------- visibility: setup
  // P goes private; FR becomes P's friend; K gets blocked by A; T is a
  // neutral third-party author; S stays a stranger to P
  section("VISIBILITY — setup users (vfu#1)");
  const P = await registerVerifiedUser(`vp${stamp}`);
  const S = await registerVerifiedUser(`vs${stamp}`);
  const FR = await registerVerifiedUser(`vf${stamp}`);
  const K = await registerVerifiedUser(`vk${stamp}`);
  const T = await registerVerifiedUser(`vt${stamp}`);
  const visUsers = [P, S, FR, K, T];
  const visLogins = await Promise.all(visUsers.map((u) => login(u.email, u.jar)));
  check(
    "setup: register+verify+login 5 visibility users",
    visUsers.every((u) => !!u.userId && u.verifyStatus === 200) && visLogins.every((l) => l.status === 200),
    `users=${visUsers.map((u) => `${u.registerStatus}/${u.verifyStatus}`).join(",")} logins=${visLogins.map((l) => l.status).join(",")}`,
  );

  const goPrivate = await req("PATCH", "/user/profile", { jar: P.jar, body: { isPrivateProfile: true } });
  check(
    "setup: PATCH /user/profile → P goes private (200 + isPrivateProfile: true)",
    goPrivate.status === 200 && goPrivate.json?.data?.isPrivateProfile === true,
    `status=${goPrivate.status} body=${brief(goPrivate.json)}`,
  );

  const ppRes = await req("POST", "/post", { jar: P.jar, body: { content: `private author post ${stamp}` } });
  postIds.PP = ppRes.json?.data?._id;
  const kpRes = await req("POST", "/post", { jar: K.jar, body: { content: `blocked author post ${stamp}` } });
  postIds.KP = kpRes.json?.data?._id;
  const tpRes = await req("POST", "/post", { jar: T.jar, body: { content: `third party post ${stamp}` } });
  postIds.TP = tpRes.json?.data?._id;
  check(
    "setup: posts by P (private), K (to-be-blocked), T → 201",
    ppRes.status === 201 && kpRes.status === 201 && tpRes.status === 201,
    `P=${ppRes.status} K=${kpRes.status} T=${tpRes.status}`,
  );

  // FR↔P friendship via the reverse-request auto-accept (FR→P, then P→FR)
  const frRequest = await req("POST", "/user/create-friend-request", { jar: FR.jar, body: { receiverId: P.userId } });
  const pRequestInbox = await req("GET", "/notification?page=1&limit=20&unreadOnly=true", { jar: P.jar });
  check(
    "notification: incoming friend request creates recipient inbox item",
    frRequest.status === 201 && pRequestInbox.json?.data?.items?.some((n) => n.type === "friend_request_received" && n.senderId?._id === FR.userId),
    `request=${frRequest.status} inbox=${brief(pRequestInbox.json?.data)}`,
  );
  const pAcceptBack = await req("POST", "/user/create-friend-request", {
    jar: P.jar,
    body: { receiverId: FR.userId },
  });
  check(
    "setup: FR↔P are friends (reverse auto-accept)",
    (pAcceptBack.json?.message ?? "").includes("now friends"),
    `body=${brief(pAcceptBack.json)}`,
  );
  const frAcceptedInbox = await req("GET", "/notification?page=1&limit=20&unreadOnly=true", { jar: FR.jar });
  check(
    "notification: reciprocal friend-request auto-accept notifies original sender",
    frAcceptedInbox.json?.data?.items?.some((n) => n.type === "friend_request_accepted" && n.senderId?._id === P.userId),
    `inbox=${brief(frAcceptedInbox.json?.data)}`,
  );
  const friendPost = await req("POST", "/post", { jar: P.jar, body: { content: `friend post ${stamp}` } });
  const frPostInbox = await req("GET", "/notification?page=1&limit=20&unreadOnly=true", { jar: FR.jar });
  check(
    "notification: friend post notifies current friend",
    friendPost.status === 201 && frPostInbox.json?.data?.items?.some((n) => n.type === "friend_post_created" && n.targetId === friendPost.json?.data?._id),
    `post=${friendPost.status} inbox=${brief(frPostInbox.json?.data)}`,
  );

  const blockK = await req("POST", `/user/block-user/${K.userId}`, { jar: A.jar });
  check("setup: A blocks K → 200", blockK.status === 200, `status=${blockK.status} body=${brief(blockK.json)}`);

  // thread on T's post: K (blocked by A), B and A — for the filtering checks
  const kcRes = await req("POST", "/comment", { jar: K.jar, body: { postId: postIds.TP, content: "K says" } });
  const kcId = kcRes.json?.data?._id;
  await req("POST", "/comment", { jar: B.jar, body: { postId: postIds.TP, content: "B says" } });
  await req("POST", "/comment", { jar: A.jar, body: { postId: postIds.TP, content: "A says" } });
  check("setup: K, B, A comment on T's post → 201", kcRes.status === 201, `status=${kcRes.status}`);
  const blockedSingleComment = await req("GET", `/comment/${kcId}`, { jar: A.jar });
  check(
    "assignment COMMENT: single-comment endpoint denies access to blocked author's comment",
    blockedSingleComment.status === 403 && blockedSingleComment.json?.message === "One of the users has blocked the other.",
    `status=${blockedSingleComment.status} body=${brief(blockedSingleComment.json)}`,
  );
  const unrelatedDelete = await req("DELETE", `/comment/${kcId}`, { jar: A.jar });
  check(
    "assignment COMMENT: unrelated user (neither commenter nor post author) cannot delete comment",
    unrelatedDelete.status === 403 && unrelatedDelete.json?.message === "You are not allowed to modify this comment",
    `status=${unrelatedDelete.status} body=${brief(unrelatedDelete.json)}`,
  );

  // thread on P's private post: P (self) + FR (friend); S is expected to 403
  const pcSelf = await req("POST", "/comment", { jar: P.jar, body: { postId: postIds.PP, content: "P own" } });
  const pcSelfId = pcSelf.json?.data?._id;
  const pcFriend = await req("POST", "/comment", { jar: FR.jar, body: { postId: postIds.PP, content: "FR friend" } });
  check(
    "setup: P comments own private post + FR (friend) comments → 201",
    pcSelf.status === 201 && pcFriend.status === 201,
    `P=${pcSelf.status} FR=${pcFriend.status}`,
  );
  const privateSingleComment = await req("GET", `/comment/${pcSelfId}`, { jar: S.jar });
  check(
    "assignment COMMENT: single-comment endpoint enforces private post visibility",
    privateSingleComment.status === 403 && privateSingleComment.json?.message === "This profile is private. Only friends can view their posts.",
    `status=${privateSingleComment.status} body=${brief(privateSingleComment.json)}`,
  );

  // ---------------------------------------------------------- user-posts matrix
  section("VISIBILITY — GET /post/user/:userId matrix (vfu#1)");
  const selfPosts = await req("GET", `/post/user/${A.userId}`, { jar: A.jar });
  check(
    "vfu#1a self → 200 + own posts included",
    selfPosts.status === 200 && (selfPosts.json?.data?.items ?? []).some((p) => p._id === postIds.PC),
    `status=${selfPosts.status} items=${brief((selfPosts.json?.data?.items ?? []).map((p) => p._id))}`,
  );
  const friendPrivate = await req("GET", `/post/user/${P.userId}`, { jar: FR.jar });
  check(
    "vfu#1b friend of a private author → 200 + the private post",
    friendPrivate.status === 200 && (friendPrivate.json?.data?.items ?? []).some((p) => p._id === postIds.PP),
    `status=${friendPrivate.status} items=${brief((friendPrivate.json?.data?.items ?? []).map((p) => p._id))}`,
  );
  const strangerPrivate = await req("GET", `/post/user/${P.userId}`, { jar: S.jar });
  check(
    "vfu#1c stranger vs private author → 403 'This profile is private...'",
    strangerPrivate.status === 403 && strangerPrivate.json?.message === "This profile is private. Only friends can view their posts.",
    `status=${strangerPrivate.status} body=${brief(strangerPrivate.json)}`,
  );
  const blockerReads = await req("GET", `/post/user/${K.userId}`, { jar: A.jar });
  check(
    "vfu#1d blocker (A) reads blocked user's posts → 403 'One of the users has blocked the other.'",
    blockerReads.status === 403 && blockerReads.json?.message === "One of the users has blocked the other.",
    `status=${blockerReads.status} body=${brief(blockerReads.json)}`,
  );
  const blockedReads = await req("GET", `/post/user/${A.userId}`, { jar: K.jar });
  check(
    "vfu#1e blocked user (K) reads the blocker's posts → 403 (either direction)",
    blockedReads.status === 403 && blockedReads.json?.message === "One of the users has blocked the other.",
    `status=${blockedReads.status} body=${brief(blockedReads.json)}`,
  );
  const userPostsUnknown = await req("GET", `/post/user/${"0".repeat(24)}`, { jar: A.jar });
  check(
    "vfu#1f unknown userId → 404 'User Not Exists.'",
    userPostsUnknown.status === 404 && userPostsUnknown.json?.message === "User Not Exists.",
    `status=${userPostsUnknown.status} body=${brief(userPostsUnknown.json)}`,
  );
  const userPostsInvalid = await req("GET", `/post/user/abc`, { jar: A.jar });
  check(
    "vfu#1g invalid userId → 422 + errors (params path userId)",
    userPostsInvalid.status === 422 && userPostsInvalid.json?.errors?.some((e) => e.path === "userId"),
    `status=${userPostsInvalid.status} body=${brief(userPostsInvalid.json)}`,
  );

  // ---------------------------------------------------------- feed filtering
  section("VISIBILITY — feed filtering (vfu#2)");
  const feedA = await req("GET", `/post?page=1&limit=50`, { jar: A.jar });
  const feedAIds = (feedA.json?.data?.items ?? []).map((p) => p._id);
  check(
    "vfu#2a A's feed hides the private author's + the blocked author's posts, keeps own",
    feedA.status === 200 &&
      !feedAIds.includes(postIds.PP) &&
      !feedAIds.includes(postIds.KP) &&
      feedAIds.includes(postIds.PC),
    `status=${feedA.status} pp=${feedAIds.includes(postIds.PP)} kp=${feedAIds.includes(postIds.KP)} pc=${feedAIds.includes(postIds.PC)}`,
  );
  const feedK = await req("GET", `/post?page=1&limit=50`, { jar: K.jar });
  const feedKIds = (feedK.json?.data?.items ?? []).map((p) => p._id);
  check(
    "vfu#2b K's feed hides ALL of A's posts (block filters both directions), keeps own + uninvolved users' posts",
    feedK.status === 200 &&
      !feedKIds.includes(postIds.PC) &&
      !feedKIds.includes(postIds.NC) &&
      !feedKIds.includes(postIds.ATT) &&
      feedKIds.includes(postIds.KP) &&
      feedKIds.includes(postIds.PB),
    `status=${feedK.status} pc=${feedKIds.includes(postIds.PC)} nc=${feedKIds.includes(postIds.NC)} att=${feedKIds.includes(postIds.ATT)} kp=${feedKIds.includes(postIds.KP)} pb=${feedKIds.includes(postIds.PB)}`,
  );
  const feedFR = await req("GET", `/post?page=1&limit=50`, { jar: FR.jar });
  const feedFRIds = (feedFR.json?.data?.items ?? []).map((p) => p._id);
  check(
    "vfu#2c friend's feed shows the private author's post",
    feedFR.status === 200 && feedFRIds.includes(postIds.PP),
    `status=${feedFR.status} pp=${feedFRIds.includes(postIds.PP)}`,
  );
  const feedS = await req("GET", `/post?page=1&limit=50`, { jar: S.jar });
  const feedSIds = (feedS.json?.data?.items ?? []).map((p) => p._id);
  check(
    "vfu#2d stranger's feed hides the private author's post",
    feedS.status === 200 && !feedSIds.includes(postIds.PP),
    `status=${feedS.status} pp=${feedSIds.includes(postIds.PP)}`,
  );
  const feedP = await req("GET", `/post?page=1&limit=50`, { jar: P.jar });
  const feedPIds = (feedP.json?.data?.items ?? []).map((p) => p._id);
  check(
    "vfu#2e the private author still sees own post in the feed",
    feedP.status === 200 && feedPIds.includes(postIds.PP),
    `status=${feedP.status} pp=${feedPIds.includes(postIds.PP)}`,
  );

  // ---------------------------------------------------------- per-user cache keys
  section("VISIBILITY — per-user cache keys (vfu#3)");
  const cacheUrl = `/post?page=1&limit=25`;
  const cA1 = await req("GET", cacheUrl, { jar: A.jar });
  const cA2 = await req("GET", cacheUrl, { jar: A.jar });
  const cB1 = await req("GET", cacheUrl, { jar: B.jar });
  const cB2 = await req("GET", cacheUrl, { jar: B.jar });
  check(
    "vfu#3a userA: first read MISS, second HIT",
    cA1.xCache === "MISS" && cA2.xCache === "HIT",
    `A=${cA1.xCache}/${cA2.xCache}`,
  );
  check(
    "vfu#3b userB on the SAME URL → MISS (not A's cached copy) — keys are user-scoped",
    cB1.xCache === "MISS" && cB2.xCache === "HIT",
    `B=${cB1.xCache}/${cB2.xCache}`,
  );
  const keyA = `GET:/api/post?page=1&limit=25:${A.userId}`;
  const keyB = `GET:/api/post?page=1&limit=25:${B.userId}`;
  const [keyAExists, keyBExists] = await Promise.all([redis.exists(keyA), redis.exists(keyB)]);
  check(
    "vfu#3c both user-suffixed Redis keys exist",
    keyAExists === 1 && keyBExists === 1,
    `exists=${keyAExists}/${keyBExists} keys=${keyA} | ${keyB}`,
  );
  const cA2Ids = (cA2.json?.data?.items ?? []).map((p) => p._id);
  const cB2Ids = (cB2.json?.data?.items ?? []).map((p) => p._id);
  check(
    "vfu#3d cached bodies differ per user (A's hides KP, B's shows it) — no cross-user leak",
    !cA2Ids.includes(postIds.KP) && cB2Ids.includes(postIds.KP),
    `A has KP=${cA2Ids.includes(postIds.KP)} B has KP=${cB2Ids.includes(postIds.KP)}`,
  );

  // ---------------------------------------------------------- detail guards
  section("VISIBILITY — GET /post/:id guards (vfu#4)");
  const detS = await req("GET", `/post/${postIds.PP}`, { jar: S.jar });
  check(
    "vfu#4a stranger reads a private author's post → 403 privateProfile",
    detS.status === 403 && detS.json?.message === "This profile is private. Only friends can view their posts.",
    `status=${detS.status} body=${brief(detS.json)}`,
  );
  const detFR = await req("GET", `/post/${postIds.PP}`, { jar: FR.jar });
  check(
    "vfu#4b friend reads a private author's post → 200",
    detFR.status === 200 && detFR.json?.data?._id === postIds.PP,
    `status=${detFR.status} body=${brief(detFR.json)}`,
  );
  const detA = await req("GET", `/post/${postIds.KP}`, { jar: A.jar });
  check(
    "vfu#4c A reads the blocked author's post → 403 userBlocked",
    detA.status === 403 && detA.json?.message === "One of the users has blocked the other.",
    `status=${detA.status} body=${brief(detA.json)}`,
  );
  const detK = await req("GET", `/post/${postIds.PC}`, { jar: K.jar });
  check(
    "vfu#4d K reads the blocker's post → 403 (either direction)",
    detK.status === 403 && detK.json?.message === "One of the users has blocked the other.",
    `status=${detK.status} body=${brief(detK.json)}`,
  );
  const detP = await req("GET", `/post/${postIds.PP}`, { jar: P.jar });
  check("vfu#4e private author reads own post → 200 (self short-circuit)", detP.status === 200, `status=${detP.status}`);

  // ---------------------------------------------------------- comment guards
  section("VISIBILITY — comment guards (cfu#1-3)");
  const cmtBlockedPost = await req("POST", "/comment", {
    jar: A.jar,
    body: { postId: postIds.KP, content: "should 403" },
  });
  check(
    "cfu#1a comment on a blocked author's post → 403 userBlocked",
    cmtBlockedPost.status === 403 && cmtBlockedPost.json?.message === "One of the users has blocked the other.",
    `status=${cmtBlockedPost.status} body=${brief(cmtBlockedPost.json)}`,
  );
  const cmtPrivateStranger = await req("POST", "/comment", {
    jar: S.jar,
    body: { postId: postIds.PP, content: "should 403" },
  });
  check(
    "cfu#2a stranger comments on a private author's post → 403 privateProfile",
    cmtPrivateStranger.status === 403 && cmtPrivateStranger.json?.message === "This profile is private. Only friends can view their posts.",
    `status=${cmtPrivateStranger.status} body=${brief(cmtPrivateStranger.json)}`,
  );
  const replyBlocked = await req("POST", "/comment", {
    jar: A.jar,
    body: { postId: postIds.TP, parentId: kcId, content: "reply to K's comment" },
  });
  check(
    "cfu#1b reply to a blocked user's comment (on a third user's post) → 403 userBlocked",
    replyBlocked.status === 403 && replyBlocked.json?.message === "One of the users has blocked the other.",
    `status=${replyBlocked.status} body=${brief(replyBlocked.json)}`,
  );

  const threadA = await req("GET", `/comment/post/${postIds.TP}?page=1&limit=10`, { jar: A.jar });
  const threadAContents = (threadA.json?.data?.items ?? []).map((c) => c.content);
  check(
    "cfu#3a A's thread view hides K's comment, shows B's and own (total 2)",
    threadA.status === 200 &&
      threadA.json?.data?.total === 2 &&
      threadAContents.includes("A says") &&
      threadAContents.includes("B says") &&
      !threadAContents.includes("K says"),
    `status=${threadA.status} total=${threadA.json?.data?.total} contents=${brief(threadAContents)}`,
  );
  const threadK = await req("GET", `/comment/post/${postIds.TP}?page=1&limit=10`, { jar: K.jar });
  const threadKContents = (threadK.json?.data?.items ?? []).map((c) => c.content);
  check(
    "cfu#3b K's thread view hides A's comment, shows own and B's (symmetric filtering)",
    threadK.status === 200 &&
      threadK.json?.data?.total === 2 &&
      threadKContents.includes("K says") &&
      threadKContents.includes("B says") &&
      !threadKContents.includes("A says"),
    `status=${threadK.status} total=${threadK.json?.data?.total} contents=${brief(threadKContents)}`,
  );
  const repliesUnderK = await req("GET", `/comment/${kcId}/replies?page=1&limit=10`, { jar: A.jar });
  check(
    "cfu#3c A opens replies under K's (blocked) comment → 403 userBlocked",
    repliesUnderK.status === 403 && repliesUnderK.json?.message === "One of the users has blocked the other.",
    `status=${repliesUnderK.status} body=${brief(repliesUnderK.json)}`,
  );
  const privateThreadS = await req("GET", `/comment/post/${postIds.PP}?page=1&limit=10`, { jar: S.jar });
  check(
    "cfu#3d stranger reads a private post's comments → 403 privateProfile",
    privateThreadS.status === 403 && privateThreadS.json?.message === "This profile is private. Only friends can view their posts.",
    `status=${privateThreadS.status} body=${brief(privateThreadS.json)}`,
  );
  const privateThreadFR = await req("GET", `/comment/post/${postIds.PP}?page=1&limit=10`, { jar: FR.jar });
  check(
    "cfu#3e friend reads a private post's comments → 200 + both comments",
    privateThreadFR.status === 200 && privateThreadFR.json?.data?.total === 2,
    `status=${privateThreadFR.status} total=${privateThreadFR.json?.data?.total} body=${brief(privateThreadFR.json)}`,
  );
  const blockedThread = await req("GET", `/comment/post/${postIds.KP}?page=1&limit=10`, { jar: A.jar });
  check(
    "cfu#3f A reads a blocked author's post comments → 403 userBlocked",
    blockedThread.status === 403 && blockedThread.json?.message === "One of the users has blocked the other.",
    `status=${blockedThread.status} body=${brief(blockedThread.json)}`,
  );

  // ---------------------------------------------------------- summary
  console.log(`\n=========================================`);
  console.log(`RESULT: ${passed} passed, ${failed} failed`);
  if (failures.length) {
    console.log("\nFailures:");
    for (const f of failures) console.log(`  ✘ ${f.name}\n    ${f.detail ?? ""}`);
  }
  await redis.quit();
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(2);
});
