// Smoke test for the user-auth plan's runtime validation phase.
// Run: node scripts/smoke-test-user-auth.mjs   (project root; needs the dev
// server on :3000 + Redis; localstack for the S3/lambda sections)
//
// Plan item tags in check names:
//   ua#N.M → docs/AIPlans/user-auth-validation-plan.md Validation item N, sub-item M
//   ua#FN  → same doc, "Validation — follow-up (profile + friends)" item N
import "dotenv/config";
import Redis from "ioredis";

const BASE = "http://127.0.0.1:3000/api";
const ROOT = "http://127.0.0.1:3000";
const AWS_ENDPOINT = (process.env.AWS_ENDPOINT_URL || "").replace(/['"]/g, "");
const BUCKET = process.env.S3_BUCKET_NAME || "aws-s3-route-social-app";

// classic 1x1 transparent PNG
const PNG_BYTES = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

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

async function req(method, path, { body, jar } = {}) {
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
  return { status: res.status, json };
}

// multipart POST (multer routes) — fetch sets the boundary content-type itself
async function reqForm(path, { jar, form }) {
  const headers = {};
  if (jar) headers.cookie = jar.header();
  const res = await fetch(BASE + path, { method: "POST", headers, body: form });
  let json = null;
  const text = await res.text();
  try {
    json = JSON.parse(text);
  } catch {
    /* non-json */
  }
  if (jar) jar.absorb(res);
  return { status: res.status, json };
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

// register can 500 AFTER the Mongo insert (mail send failure) — find the user
// id in Mongo so the rest of the flow can continue
async function findUserIdInMongo(email) {
  const { MongoClient } = await import("mongodb");
  const client = new MongoClient(process.env.MONGODB_URL);
  await client.connect();
  const user = await client
    .db()
    .collection("users")
    .findOne({ email }, { projection: { _id: 1 } });
  await client.close();
  return user ? user._id.toString() : null;
}

// read the register OTP from Redis; if register died before the SET, inject a
// known code so the flow can continue (same rescue as smoke-test.mjs)
async function getOtp(userId) {
  let code = await redis.get(`otp:${userId}`);
  if (!code) {
    code = "654321";
    await redis.set(`otp:${userId}`, code);
  }
  return code;
}

async function registerUser(label) {
  const email = `smoke-ua.${label}.${Date.now().toString(36)}@test.dev`;
  const userName = `ua${label}`;
  const reg = await req("POST", "/auth/register", {
    body: { userName, email, password: "Password123!", gender: 0 },
  });
  let userId = reg.json?.data?._id ?? null;
  if (!userId) userId = await findUserIdInMongo(email);
  return { email, userName, jar: new CookieJar(), userId, registerStatus: reg.status, registerBody: reg.json };
}

async function verifyUser(u) {
  const code = await getOtp(u.userId);
  const v = await req("POST", "/auth/verify-account", { body: { email: u.email, code } });
  return v;
}

async function registerVerifiedUser(label) {
  const u = await registerUser(label);
  const verify = u.userId ? await verifyUser(u) : { status: 0, json: null };
  return { ...u, verifyStatus: verify.status, verifyBody: verify.json };
}

async function login(email, jar) {
  return await req("POST", "/auth/login", {
    body: { email, password: "Password123!" },
    jar,
  });
}

function wrongCodeFor(code) {
  return code === "000000" ? "111111" : "000000";
}

// ================================================================ main
async function main() {
  console.log(`smoke-test-user-auth → ${BASE} (node ${process.version})`);

  if (!(await waitForServer())) {
    console.error("FATAL: dev server never came up on :3000");
    process.exit(2);
  }
  console.log("server is up");
  await redis.connect();
  console.log("redis is up");

  const stamp = Date.now().toString(36);

  // ---------------------------------------------------------- AUTH happy: register / verify / login
  section("AUTH — register / verify / login happy (ua#2)");
  const A = await registerVerifiedUser(`a${stamp}`);
  check(
    "ua#2a register → 201 + data._id",
    A.registerStatus === 201 && !!A.userId,
    `status=${A.registerStatus} body=${brief(A.registerBody)}`,
  );
  check(
    "ua#2b verify-account → 200 + isVerified",
    A.verifyStatus === 200 && A.verifyBody?.data?.isVerified === true,
    `status=${A.verifyStatus} body=${brief(A.verifyBody)}`,
  );
  const loginA = await login(A.email, A.jar);
  check(
    "ua#2c login → 200 + accessToken + access_token/refresh_token cookies",
    loginA.status === 200 &&
      typeof loginA.json?.data?.accessToken === "string" &&
      typeof loginA.json?.data?.refreshToken === "string" &&
      A.jar.map.has("access_token") &&
      A.jar.map.has("refresh_token"),
    `status=${loginA.status} body=${brief(loginA.json)} cookies=${[...A.jar.map.keys()]}`,
  );

  // ---------------------------------------------------------- AUTH negatives
  section("AUTH — register / login negatives (ua#3)");
  const reRegister = await req("POST", "/auth/register", {
    body: { userName: "dupe", email: A.email, password: "Password123!" },
  });
  check(
    "ua#3a re-register same email → 409 'User Already Exists.'",
    reRegister.status === 409 && reRegister.json?.message === "User Already Exists.",
    `status=${reRegister.status} body=${brief(reRegister.json)}`,
  );
  const badRegister = await req("POST", "/auth/register", {
    body: { email: "not-an-email", password: "short", userName: "x" },
  });
  check(
    "ua#3b register bad userName/email/password → 422 with 3 issues (plain-schema back-compat)",
    badRegister.status === 422 && badRegister.json?.errors?.length === 3,
    `status=${badRegister.status} body=${brief(badRegister.json)}`,
  );
  const unknownLogin = await login(`nobody-${stamp}@test.dev`);
  check(
    "ua#3c login unknown email → 404 'User Not Exists.'",
    unknownLogin.status === 404 && unknownLogin.json?.message === "User Not Exists.",
    `status=${unknownLogin.status} body=${brief(unknownLogin.json)}`,
  );
  const wrongPw = await req("POST", "/auth/login", {
    body: { email: A.email, password: "WrongPassword1!" },
  });
  check(
    "ua#3d login wrong password → 403 'invalid password'",
    wrongPw.status === 403 && wrongPw.json?.message === "invalid password",
    `status=${wrongPw.status} body=${brief(wrongPw.json)}`,
  );
  const NV = await registerUser(`nv${stamp}`);
  const unverifiedLogin = await login(NV.email);
  check(
    "ua#3e login before verify → 403 'user Not Verified'",
    NV.registerStatus === 201 &&
      unverifiedLogin.status === 403 &&
      unverifiedLogin.json?.message === "user Not Verified",
    `register=${NV.registerStatus} status=${unverifiedLogin.status} body=${brief(unverifiedLogin.json)}`,
  );
  const noTokenUser = await req("POST", "/user/generate-presigned-url", {
    body: { fileName: "x.png", contentType: "image/png" },
  });
  check(
    "ua#3f user route without token → 403 'no token provided' (authGuard)",
    noTokenUser.status === 403 && noTokenUser.json?.message === "no token provided",
    `status=${noTokenUser.status} body=${brief(noTokenUser.json)}`,
  );

  // ---------------------------------------------------------- verify-account + send-otp (dedicated user V)
  section("VERIFY-ACCOUNT + SEND-OTP (ua#2 / ua#3)");
  const V = await registerUser(`v${stamp}`);
  const vCode1 = await getOtp(V.userId);
  check("setup: register userV → 201", V.registerStatus === 201 && !!vCode1, `status=${V.registerStatus}`);

  const wrongVerify = await req("POST", "/auth/verify-account", {
    body: { email: V.email, code: wrongCodeFor(vCode1) },
  });
  check(
    "ua#3g verify-account wrong code → 400 'invalid code'",
    wrongVerify.status === 400 && wrongVerify.json?.message === "invalid code",
    `status=${wrongVerify.status} body=${brief(wrongVerify.json)}`,
  );

  await redis.del(`otp:${V.userId}`);
  const expiredVerify = await req("POST", "/auth/verify-account", {
    body: { email: V.email, code: vCode1 },
  });
  check(
    "ua#3h verify-account after Redis DEL → 404 'OTP expired, please resend OTP'",
    expiredVerify.status === 404 && expiredVerify.json?.message === "OTP expired, please resend OTP",
    `status=${expiredVerify.status} body=${brief(expiredVerify.json)}`,
  );

  const sendOtp = await req("POST", "/auth/send-otp", { body: { email: V.email } });
  const vCode2 = await redis.get(`otp:${V.userId}`);
  check(
    "ua#2d send-otp → 200 + Redis key rotated (new code overwrites old)",
    sendOtp.status === 200 &&
      typeof vCode2 === "string" &&
      vCode2.length === 6 &&
      vCode2 !== vCode1,
    `status=${sendOtp.status} old=${vCode1} new=${vCode2}`,
  );
  const sendOtpUnknown = await req("POST", "/auth/send-otp", {
    body: { email: `nobody-${stamp}@test.dev` },
  });
  check(
    "ua#3i send-otp unknown email → 404 'User Not Exists.'",
    sendOtpUnknown.status === 404 && sendOtpUnknown.json?.message === "User Not Exists.",
    `status=${sendOtpUnknown.status} body=${brief(sendOtpUnknown.json)}`,
  );

  const verifyAfterResend = await req("POST", "/auth/verify-account", {
    body: { email: V.email, code: vCode2 },
  });
  check(
    "ua#2e verify-account with resent code → 200 + isVerified",
    verifyAfterResend.status === 200 && verifyAfterResend.json?.data?.isVerified === true,
    `status=${verifyAfterResend.status} body=${brief(verifyAfterResend.json)}`,
  );
  const reVerify = await req("POST", "/auth/verify-account", {
    body: { email: V.email, code: vCode2 },
  });
  check(
    "ua#3j re-verify verified user → 400 'User Already Verified.' (isVerified checked before code)",
    reVerify.status === 400 && reVerify.json?.message === "User Already Verified.",
    `status=${reVerify.status} body=${brief(reVerify.json)}`,
  );

  // ---------------------------------------------------------- reset-password full flow (user D)
  section("RESET-PASSWORD — full flow (ua#2 / ua#3)");
  const D = await registerVerifiedUser(`d${stamp}`);
  check("setup: register+verify userD → 201/200", D.registerStatus === 201 && D.verifyStatus === 200, `register=${D.registerStatus} verify=${D.verifyStatus}`);

  await req("POST", "/auth/send-otp", { body: { email: D.email } });
  const dCode = await redis.get(`otp:${D.userId}`);
  const resetWrong = await req("POST", "/auth/reset-password", {
    body: { email: D.email, code: wrongCodeFor(dCode), newPassword: "NewPassword123!" },
  });
  check(
    "ua#3k reset-password wrong code → 400 'invalid code'",
    resetWrong.status === 400 && resetWrong.json?.message === "invalid code",
    `status=${resetWrong.status} code=${dCode} body=${brief(resetWrong.json)}`,
  );
  const resetOk = await req("POST", "/auth/reset-password", {
    body: { email: D.email, code: dCode, newPassword: "NewPassword123!" },
  });
  check(
    "ua#2f reset-password correct code → 200 'Password reset successfully'",
    resetOk.status === 200 && resetOk.json?.message === "Password reset successfully",
    `status=${resetOk.status} body=${brief(resetOk.json)}`,
  );
  const loginNewPw = await req("POST", "/auth/login", {
    body: { email: D.email, password: "NewPassword123!" },
    jar: D.jar,
  });
  check(
    "ua#2g login with the new password → 200 + tokens",
    loginNewPw.status === 200 && typeof loginNewPw.json?.data?.accessToken === "string",
    `status=${loginNewPw.status} body=${brief(loginNewPw.json)}`,
  );
  const loginOldPw = await req("POST", "/auth/login", {
    body: { email: D.email, password: "Password123!" },
  });
  check(
    "ua#3l login with the old password → 403 'invalid password'",
    loginOldPw.status === 403 && loginOldPw.json?.message === "invalid password",
    `status=${loginOldPw.status} body=${brief(loginOldPw.json)}`,
  );

  // ---------------------------------------------------------- refresh-token (Phase 2 fixes)
  section("REFRESH-TOKEN — 401 wrap + claim fix (ua#2 / ua#3)");
  const refreshNoToken = await req("POST", "/auth/refresh-token", { body: {} });
  check(
    "ua#3m refresh-token without a token → 401 'invalid refresh token' (was 500)",
    refreshNoToken.status === 401 && refreshNoToken.json?.message === "invalid refresh token",
    `status=${refreshNoToken.status} body=${brief(refreshNoToken.json)}`,
  );
  const refreshGarbage = await req("POST", "/auth/refresh-token", {
    body: { refresh_token: "garbage.not.a.jwt" },
  });
  check(
    "ua#3n refresh-token garbage token → 401 'invalid refresh token' (was 500)",
    refreshGarbage.status === 401 && refreshGarbage.json?.message === "invalid refresh token",
    `status=${refreshGarbage.status} body=${brief(refreshGarbage.json)}`,
  );
  const refresh = await req("POST", "/auth/refresh-token", { jar: A.jar, body: {} });
  check(
    "ua#2h refresh-token with refresh_token cookie → 200 + new tokens",
    refresh.status === 200 &&
      typeof refresh.json?.data?.accessToken === "string" &&
      typeof refresh.json?.data?.refreshToken === "string",
    `status=${refresh.status} body=${brief(refresh.json)}`,
  );
  if (refresh.json?.data?.accessToken) {
    const claims = decodeJwt(refresh.json.data.accessToken);
    check(
      "ua#2i refreshed accessToken carries {id, name} claims (was id-less → 500 on write routes)",
      claims.id === A.userId && claims.name === A.userName,
      `claims=${brief(claims)} expected id=${A.userId} name=${A.userName}`,
    );
    // jar absorbed the refreshed cookies — prove the token works on a WRITE route
    const writeWithRefreshed = await req("POST", "/post", {
      jar: A.jar,
      body: { content: `refresh-token write proof ${stamp}` },
    });
    check(
      "ua#2j write route (POST /post) with the refreshed token → 201",
      writeWithRefreshed.status === 201 && !!writeWithRefreshed.json?.data?._id,
      `status=${writeWithRefreshed.status} body=${brief(writeWithRefreshed.json)}`,
    );
  }

  // ---------------------------------------------------------- 2FA cycle (user F)
  section("2FA — enable / activate / login (ua#2 / ua#3)");
  const F = await registerVerifiedUser(`f${stamp}`);
  const loginF = await login(F.email, F.jar);
  check("setup: register+verify+login userF → 201/200/200", F.registerStatus === 201 && F.verifyStatus === 200 && loginF.status === 200, `register=${F.registerStatus} verify=${F.verifyStatus} login=${loginF.status}`);

  const enable2fa = await req("POST", "/auth/enable-2-step-verification", {
    body: { email: F.email },
  });
  let fCode = null;
  for (let i = 0; i < 4 && !fCode; i++) {
    fCode = await redis.get(`2-step-verification:${F.email}`);
    if (!fCode) await sleep(500);
  }
  check(
    "ua#2k enable-2-step-verification → 200 + 6-digit code in Redis",
    enable2fa.status === 200 && typeof fCode === "string" && fCode.length === 6,
    `status=${enable2fa.status} body=${brief(enable2fa.json)} code=${fCode}`,
  );
  const activateWrong = await req("POST", "/auth/verify-2-step-activation", {
    body: { email: F.email, code: wrongCodeFor(fCode) },
  });
  check(
    "ua#3o verify-2-step-activation wrong code → 400 'invalid code'",
    activateWrong.status === 400 && activateWrong.json?.message === "invalid code",
    `status=${activateWrong.status} body=${brief(activateWrong.json)}`,
  );
  const activate = await req("POST", "/auth/verify-2-step-activation", {
    body: { email: F.email, code: fCode },
  });
  check(
    "ua#2l verify-2-step-activation correct code → 200 '2-step verification enabled'",
    activate.status === 200 && activate.json?.message === "2-step verification enabled",
    `status=${activate.status} body=${brief(activate.json)}`,
  );
  const login2fa = await login(F.email, F.jar);
  check(
    "ua#2m login with 2FA enabled → 200 'code sent' response, no tokens",
    login2fa.status === 200 &&
      (login2fa.json?.message ?? "").includes("2-step verification code sent") &&
      !login2fa.json?.data,
    `status=${login2fa.status} body=${brief(login2fa.json)}`,
  );
  const fLoginCode = await redis.get(`2-step-verification:${F.email}`);
  const verify2faLogin = await req("POST", "/auth/verify-2-step-login", {
    jar: F.jar,
    body: { email: F.email, code: fLoginCode },
  });
  check(
    "ua#2n verify-2-step-login → 200 + tokens + cookies",
    verify2faLogin.status === 200 &&
      typeof verify2faLogin.json?.data?.accessToken === "string" &&
      F.jar.map.has("access_token"),
    `status=${verify2faLogin.status} code=${fLoginCode} body=${brief(verify2faLogin.json)}`,
  );
  const writeWith2fa = await req("POST", "/post", {
    jar: F.jar,
    body: { content: `2fa write proof ${stamp}` },
  });
  check(
    "ua#2o write route (POST /post) with the 2FA-issued token → 201",
    writeWith2fa.status === 201,
    `status=${writeWith2fa.status} body=${brief(writeWith2fa.json)}`,
  );

  // ---------------------------------------------------------- login-with-google
  section("LOGIN-WITH-GOOGLE (ua#6)");
  const googleMissing = await req("POST", "/auth/login-with-google", { body: {} });
  check(
    "ua#6a login-with-google missing idToken → 422 + errors",
    googleMissing.status === 422 && Array.isArray(googleMissing.json?.errors),
    `status=${googleMissing.status} body=${brief(googleMissing.json)}`,
  );
  const googleGarbage = await req("POST", "/auth/login-with-google", {
    body: { idToken: "garbage-id-token" },
  });
  check(
    "ua#6b login-with-google invalid idToken → 403 'invalid google token'",
    googleGarbage.status === 403 && googleGarbage.json?.message === "invalid google token",
    `status=${googleGarbage.status} body=${brief(googleGarbage.json)}`,
  );
  const googleTestToken = process.env.GOOGLE_TEST_IDTOKEN;
  if (googleTestToken) {
    const googleHappy = await req("POST", "/auth/login-with-google", {
      body: { idToken: googleTestToken },
    });
    check(
      "ua#6c GOOGLE_TEST_IDTOKEN set → login-with-google → 200 + accessToken",
      googleHappy.status === 200 && typeof googleHappy.json?.data?.accessToken === "string",
      `status=${googleHappy.status} body=${brief(googleHappy.json)} (token may be expired — paste a fresh one from the FE sign-in)`,
    );
  } else {
    console.log("  (skipping ua#6c google happy path: GOOGLE_TEST_IDTOKEN not set — needs a real idToken from the FE sign-in at localhost:4200)");
  }

  // ---------------------------------------------------------- user DTO validation (Phase 1)
  section("USER — generate-presigned-url zod validation (ua#5)");
  const P = await registerVerifiedUser(`p${stamp}`);
  const loginP = await login(P.email, P.jar);
  check("setup: register+verify+login userP → 201/200/200", P.registerStatus === 201 && P.verifyStatus === 200 && loginP.status === 200, `register=${P.registerStatus} verify=${P.verifyStatus} login=${loginP.status}`);

  const dtoMissing = await req("POST", "/user/generate-presigned-url", {
    jar: P.jar,
    body: {},
  });
  check(
    "ua#5a missing fileName+contentType → 422 with 2 issues",
    dtoMissing.status === 422 && dtoMissing.json?.errors?.length === 2,
    `status=${dtoMissing.status} body=${brief(dtoMissing.json)}`,
  );
  const dtoBadType = await req("POST", "/user/generate-presigned-url", {
    jar: P.jar,
    body: { fileName: "doc.pdf", contentType: "application/pdf" },
  });
  check(
    "ua#5b contentType 'application/pdf' → 422",
    dtoBadType.status === 422 && Array.isArray(dtoBadType.json?.errors),
    `status=${dtoBadType.status} body=${brief(dtoBadType.json)}`,
  );
  const dtoSvg = await req("POST", "/user/generate-presigned-url", {
    jar: P.jar,
    body: { fileName: "pic.svg", contentType: "image/svg+xml" },
  });
  check(
    "ua#5c contentType 'image/svg+xml' → 422 (XSS exclusion)",
    dtoSvg.status === 422 && Array.isArray(dtoSvg.json?.errors),
    `status=${dtoSvg.status} body=${brief(dtoSvg.json)}`,
  );
  const dtoTraversal = await req("POST", "/user/generate-presigned-url", {
    jar: P.jar,
    body: { fileName: "../evil.png", contentType: "image/png" },
  });
  check(
    "ua#5d fileName with '..' → 422",
    dtoTraversal.status === 422 && Array.isArray(dtoTraversal.json?.errors),
    `status=${dtoTraversal.status} body=${brief(dtoTraversal.json)}`,
  );

  const presignedOk = await req("POST", "/user/generate-presigned-url", {
    jar: P.jar,
    body: { fileName: "smoke-pp.png", contentType: "image/png" },
  });
  const presignedUrl = presignedOk.json?.data?.url;
  check(
    "ua#4a generate-presigned-url → 200 + { url } containing users/<userId>/",
    presignedOk.status === 200 &&
      typeof presignedUrl === "string" &&
      presignedUrl.includes(`users/${P.userId}/`),
    `status=${presignedOk.status} body=${brief(presignedOk.json)}`,
  );

  // ---------------------------------------------------------- S3 + lambda (localstack)
  if (AWS_ENDPOINT && presignedUrl) {
    section("USER — presigned PUT → lambda profilePicUrl (ua#4)");
    const { MongoClient, ObjectId } = await import("mongodb");
    const { S3Client, HeadObjectCommand } = await import("@aws-sdk/client-s3");
    const mongo = new MongoClient(process.env.MONGODB_URL);
    await mongo.connect();
    const usersCol = mongo.db().collection("users");
    const s3 = new S3Client({
      region: "us-east-1",
      endpoint: AWS_ENDPOINT,
      forcePathStyle: true,
      credentials: { accessKeyId: "test", secretAccessKey: "test" },
    });
    const readPicUrl = async (userId) =>
      (await usersCol.findOne({ _id: new ObjectId(userId) }, { projection: { profilePicUrl: 1 } }))?.profilePicUrl ?? null;

    const put = await fetch(presignedUrl, {
      method: "PUT",
      headers: { "content-type": "image/png" },
      body: PNG_BYTES,
    });
    check(
      "ua#4b PUT the PNG to the presigned URL (localstack) → 200",
      put.status === 200,
      `status=${put.status} ${(await put.text()).slice(0, 200)}`,
    );

    // lambda writes profilePicUrl (no user read endpoint exists — poll Mongo)
    let pPic = null;
    for (let i = 0; i < 15 && !pPic; i++) {
      await sleep(1000);
      pPic = await readPicUrl(P.userId);
    }
    check(
      "ua#4c ObjectCreated under users/<id>/ → lambda sets profilePicUrl (Mongo)",
      typeof pPic === "string" && pPic.includes(`users/${P.userId}/`),
      `profilePicUrl=${pPic}`,
    );

    // -------------------------------------------------------- multer upload (user U)
    section("USER — multipart upload-profile-picture (ua#4 / ua#5)");
    const U = await registerVerifiedUser(`u${stamp}`);
    const loginU = await login(U.email, U.jar);
    check("setup: register+verify+login userU → 201/200/200", U.registerStatus === 201 && U.verifyStatus === 200 && loginU.status === 200, `register=${U.registerStatus} verify=${U.verifyStatus} login=${loginU.status}`);

    const uploadForm = new FormData();
    uploadForm.append("pp", new Blob([PNG_BYTES], { type: "image/png" }), "smoke-pp.png");
    const upload = await reqForm("/user/upload-profile-picture", {
      jar: U.jar,
      form: uploadForm,
    });
    check(
      "ua#4d multipart upload (field 'pp', PNG) → 201 'Profile picture uploaded successfully'",
      upload.status === 201 && upload.json?.message === "Profile picture uploaded successfully",
      `status=${upload.status} body=${brief(upload.json)}`,
    );

    let uPic1 = null;
    for (let i = 0; i < 15 && !uPic1; i++) {
      uPic1 = await readPicUrl(U.userId);
      if (!uPic1) await sleep(1000);
    }
    check(
      "ua#4e Mongo profilePicUrl contains users/<userId>/ after upload",
      typeof uPic1 === "string" && uPic1.includes(`users/${U.userId}/`),
      `profilePicUrl=${uPic1}`,
    );

    // let the lambda's ObjectCreated event land (it writes the same URL) so the
    // delete below isn't overtaken by a late ObjectCreated re-setting the field
    await sleep(6000);
    const uPic2 = await readPicUrl(U.userId);
    check(
      "ua#4f profilePicUrl stable after the lambda event (service + lambda converge)",
      uPic2 === uPic1 && typeof uPic2 === "string" && uPic2.includes(`users/${U.userId}/`),
      `before=${uPic1} after=${uPic2}`,
    );

    const noFileForm = new FormData();
    noFileForm.append("junk", "no-file-field-here");
    const noFile = await reqForm("/user/upload-profile-picture", {
      jar: U.jar,
      form: noFileForm,
    });
    check(
      "ua#5e upload without a file field → 400 'No picture provided'",
      noFile.status === 400 && noFile.json?.message === "No picture provided",
      `status=${noFile.status} body=${brief(noFile.json)}`,
    );

    // -------------------------------------------------------- delete picture
    section("USER — delete-profile-picture (ua#4 / ua#5)");
    const picKey = uPic2 ? uPic2.split(`${BUCKET}/`).at(-1) : null;
    let headBefore = null;
    try {
      await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: picKey }));
      headBefore = 200;
    } catch (err) {
      headBefore = err?.$metadata?.httpStatusCode ?? "err";
    }
    check("ua#4g S3 object exists before delete (HeadObject → 200)", headBefore === 200, `key=${picKey} status=${headBefore}`);

    const delPic = await req("DELETE", "/user/delete-profile-picture", { jar: U.jar });
    check(
      "ua#4h delete → 200 'Profile picture deleted successfully'",
      delPic.status === 200 && delPic.json?.message === "Profile picture deleted successfully",
      `status=${delPic.status} body=${brief(delPic.json)}`,
    );
    const picAfterDelete = await readPicUrl(U.userId);
    check("ua#4i Mongo profilePicUrl === '' after delete", picAfterDelete === "", `profilePicUrl=${JSON.stringify(picAfterDelete)}`);

    let headAfter = null;
    try {
      await s3.send(new HeadObjectCommand({ Bucket: BUCKET, Key: picKey }));
      headAfter = 200;
    } catch (err) {
      headAfter = err?.$metadata?.httpStatusCode ?? "err";
    }
    check("ua#4j S3 object gone (HeadObject → 404)", headAfter === 404, `key=${picKey} status=${headAfter}`);

    // ObjectRemoved events are ignored by the lambda — the field must stay empty
    await sleep(3000);
    const picAfter3s = await readPicUrl(U.userId);
    check(
      "ua#4k profilePicUrl still '' 3s later (lambda ignores ObjectRemoved)",
      picAfter3s === "",
      `profilePicUrl=${JSON.stringify(picAfter3s)}`,
    );
    const delAgain = await req("DELETE", "/user/delete-profile-picture", { jar: U.jar });
    check(
      "ua#5f repeat delete → 400 'This user has no profile picture'",
      delAgain.status === 400 && delAgain.json?.message === "This user has no profile picture",
      `status=${delAgain.status} body=${brief(delAgain.json)}`,
    );

    await mongo.close();
  } else {
    console.log("  (skipping S3/lambda sections: no presigned URL or AWS_ENDPOINT_URL)");
  }

  // ---------------------------------------------------------- friend system (follow-up)
  // FA↔FB (request+accept), FB↔FC (reverse auto-accept) form the graph
  // A—B—C for the suggestions check; FX gets blocked; FD/FE cover
  // decline/cancel; FG/FH prove block-removes-friendship
  section("FRIENDS — lifecycle (ua#F2)");
  const FA = await registerVerifiedUser(`fa${stamp}`);
  const FB = await registerVerifiedUser(`fb${stamp}`);
  const FC = await registerVerifiedUser(`fc${stamp}`);
  const FD = await registerVerifiedUser(`fd${stamp}`);
  const FE = await registerVerifiedUser(`fe${stamp}`);
  const FX = await registerVerifiedUser(`fx${stamp}`);
  const FG = await registerVerifiedUser(`fg${stamp}`);
  const FH = await registerVerifiedUser(`fh${stamp}`);
  const friendUsers = [FA, FB, FC, FD, FE, FX, FG, FH];
  const friendLogins = await Promise.all(
    friendUsers.map((u) => login(u.email, u.jar)),
  );
  check(
    "ua#F2a setup: register+verify+login 8 friend-system users",
    friendUsers.every((u) => !!u.userId && u.verifyStatus === 200) &&
      friendLogins.every((l) => l.status === 200),
    `users=${friendUsers.map((u) => `${u.registerStatus}/${u.verifyStatus}`).join(",")} logins=${friendLogins.map((l) => l.status).join(",")}`,
  );

  const reqAB = await req("POST", "/user/create-friend-request", {
    jar: FA.jar,
    body: { receiverId: FB.userId },
  });
  check(
    "ua#F2b FA→FB request → 201 'Friend request sent successfully.'",
    reqAB.status === 201 && reqAB.json?.message === "Friend request sent successfully.",
    `status=${reqAB.status} body=${brief(reqAB.json)}`,
  );

  const incomingB = await req("GET", "/user/friend-requests?incoming=true", { jar: FB.jar });
  const abRequestId = incomingB.json?.data?.friendRequests?.[0]?._id;
  check(
    "ua#F2c FB's incoming list has the request (raw _id, senderId = FA)",
    incomingB.status === 200 &&
      !!abRequestId &&
      String(incomingB.json?.data?.friendRequests?.[0]?.senderId) === FA.userId,
    `status=${incomingB.status} requestId=${abRequestId} body=${brief(incomingB.json)}`,
  );

  const acceptAB = await req("POST", `/user/accept-friend-request/${abRequestId}`, { jar: FB.jar });
  check(
    "ua#F2d FB accepts → 200 'Friend request accepted successfully'",
    acceptAB.status === 200 && acceptAB.json?.message === "Friend request accepted successfully",
    `status=${acceptAB.status} body=${brief(acceptAB.json)}`,
  );

  const flA = await req("GET", "/user/friend-list", { jar: FA.jar });
  const flB = await req("GET", "/user/friend-list", { jar: FB.jar });
  check(
    "ua#F2e friendship rows are 2-directional (A lists B and B lists A)",
    flA.status === 200 &&
      flB.status === 200 &&
      (flA.json?.data?.friends ?? []).some((f) => String(f._id) === FB.userId) &&
      (flB.json?.data?.friends ?? []).some((f) => String(f._id) === FA.userId),
    `A=${brief((flA.json?.data?.friends ?? []).map((f) => f._id))} B=${brief((flB.json?.data?.friends ?? []).map((f) => f._id))}`,
  );

  const reqBC = await req("POST", "/user/create-friend-request", {
    jar: FB.jar,
    body: { receiverId: FC.userId },
  });
  check("ua#F2f FB→FC request → 201", reqBC.status === 201, `status=${reqBC.status} body=${brief(reqBC.json)}`);
  const reqCB = await req("POST", "/user/create-friend-request", {
    jar: FC.jar,
    body: { receiverId: FB.userId },
  });
  check(
    "ua#F2g reverse request auto-accepts → 'Friend request accepted and you are now friends.'",
    reqCB.status === 201 && (reqCB.json?.message ?? "").includes("now friends"),
    `status=${reqCB.status} body=${brief(reqCB.json)}`,
  );
  const flB2 = await req("GET", "/user/friend-list", { jar: FB.jar });
  check(
    "ua#F2h B↔C are friends after the auto-accept",
    (flB2.json?.data?.friends ?? []).some((f) => String(f._id) === FC.userId),
    `friends=${brief((flB2.json?.data?.friends ?? []).map((f) => f._id))}`,
  );

  const reReqFriend = await req("POST", "/user/create-friend-request", {
    jar: FA.jar,
    body: { receiverId: FB.userId },
  });
  check(
    "ua#F2i request to an existing friend → 400 'You are already friends with this user.'",
    reReqFriend.status === 400 && reReqFriend.json?.message === "You are already friends with this user.",
    `status=${reReqFriend.status} body=${brief(reReqFriend.json)}`,
  );

  const dupReq1 = await req("POST", "/user/create-friend-request", {
    jar: FD.jar,
    body: { receiverId: FA.userId },
  });
  const dupReq2 = await req("POST", "/user/create-friend-request", {
    jar: FD.jar,
    body: { receiverId: FA.userId },
  });
  check(
    "ua#F2j duplicate pending request → 409 'Friend request already exists.'",
    dupReq1.status === 201 && dupReq2.status === 409 && dupReq2.json?.message === "Friend request already exists.",
    `first=${dupReq1.status} repeat=${dupReq2.status} body=${brief(dupReq2.json)}`,
  );

  const incomingFA = await req("GET", "/user/friend-requests?incoming=true", { jar: FA.jar });
  const fdRequestId = incomingFA.json?.data?.friendRequests?.[0]?._id;
  const declineFD = await req("DELETE", `/user/decline-or-cancel-friend-request/${fdRequestId}`, { jar: FA.jar });
  const incomingFA2 = await req("GET", "/user/friend-requests?incoming=true", { jar: FA.jar });
  check(
    "ua#F2k receiver declines → 200 + incoming list empty afterwards",
    declineFD.status === 200 &&
      declineFD.json?.message === "Friend request declined or canceled successfully" &&
      (incomingFA2.json?.data?.totalCount ?? 1) === 0,
    `decline=${declineFD.status} remaining=${incomingFA2.json?.data?.totalCount} body=${brief(declineFD.json)}`,
  );

  await req("POST", "/user/create-friend-request", { jar: FE.jar, body: { receiverId: FA.userId } });
  const incomingFA3 = await req("GET", "/user/friend-requests?incoming=true", { jar: FA.jar });
  const feRequestId = incomingFA3.json?.data?.friendRequests?.[0]?._id;
  const cancelFE = await req("DELETE", `/user/decline-or-cancel-friend-request/${feRequestId}`, { jar: FE.jar });
  check(
    "ua#F2l sender cancels their own request → 200",
    cancelFE.status === 200 && cancelFE.json?.message === "Friend request declined or canceled successfully",
    `status=${cancelFE.status} body=${brief(cancelFE.json)}`,
  );

  const selfReq = await req("POST", "/user/create-friend-request", {
    jar: FA.jar,
    body: { receiverId: FA.userId },
  });
  check(
    "ua#F2m self friend request → 400 'You cannot send a friend request to yourself.'",
    selfReq.status === 400 && selfReq.json?.message === "You cannot send a friend request to yourself.",
    `status=${selfReq.status} body=${brief(selfReq.json)}`,
  );
  const selfBlock = await req("POST", `/user/block-user/${FA.userId}`, { jar: FA.jar });
  check(
    "ua#F2n self block → 400 'You cannot block yourself.'",
    selfBlock.status === 400 && selfBlock.json?.message === "You cannot block yourself.",
    `status=${selfBlock.status} body=${brief(selfBlock.json)}`,
  );

  const blockFX = await req("POST", `/user/block-user/${FX.userId}`, { jar: FA.jar });
  check(
    "ua#F2o FA blocks FX → 200 'User blocked successfully'",
    blockFX.status === 200 && blockFX.json?.message === "User blocked successfully",
    `status=${blockFX.status} body=${brief(blockFX.json)}`,
  );
  const blockFX2 = await req("POST", `/user/block-user/${FX.userId}`, { jar: FA.jar });
  check(
    "ua#F2p repeat block → 400 'User is already blocked.'",
    blockFX2.status === 400 && blockFX2.json?.message === "User is already blocked.",
    `status=${blockFX2.status} body=${brief(blockFX2.json)}`,
  );
  const reqFromBlocked = await req("POST", "/user/create-friend-request", {
    jar: FX.jar,
    body: { receiverId: FA.userId },
  });
  check(
    "ua#F2q blocked pair request → 403 'One of the users has blocked the other.'",
    reqFromBlocked.status === 403 && reqFromBlocked.json?.message === "One of the users has blocked the other.",
    `status=${reqFromBlocked.status} body=${brief(reqFromBlocked.json)}`,
  );

  const unblockFX = await req("POST", `/user/unblock-user/${FX.userId}`, { jar: FA.jar });
  check(
    "ua#F2r unblock → 200 'User unblocked successfully'",
    unblockFX.status === 200 && unblockFX.json?.message === "User unblocked successfully",
    `status=${unblockFX.status} body=${brief(unblockFX.json)}`,
  );
  const unblockFX2 = await req("POST", `/user/unblock-user/${FX.userId}`, { jar: FA.jar });
  check(
    "ua#F2s repeat unblock → 400 'User is not blocked.'",
    unblockFX2.status === 400 && unblockFX2.json?.message === "User is not blocked.",
    `status=${unblockFX2.status} body=${brief(unblockFX2.json)}`,
  );
  const reqAfterUnblock = await req("POST", "/user/create-friend-request", {
    jar: FX.jar,
    body: { receiverId: FA.userId },
  });
  check("ua#F2t request works again after unblock → 201", reqAfterUnblock.status === 201, `status=${reqAfterUnblock.status} body=${brief(reqAfterUnblock.json)}`);
  // clean the pending request up so the suggestions section starts from a known state
  const incomingClean = await req("GET", "/user/friend-requests?incoming=true", { jar: FA.jar });
  await req("DELETE", `/user/decline-or-cancel-friend-request/${incomingClean.json?.data?.friendRequests?.[0]?._id}`, { jar: FA.jar });

  // ---------------------------------------------------------- GET /user/:userId
  section("GET /user/:userId (ua#F2)");
  const gotB = await req("GET", `/user/${FB.userId}`, { jar: FA.jar });
  check(
    "ua#F2u GET /user/:userId → 200 + no password/FCMTokens in data",
    gotB.status === 200 &&
      gotB.json?.data?._id === FB.userId &&
      gotB.json?.data?.password === undefined &&
      gotB.json?.data?.FCMTokens === undefined,
    `status=${gotB.status} data=${brief(gotB.json?.data)}`,
  );
  const gotUnknownUser = await req("GET", `/user/${"0".repeat(24)}`, { jar: FA.jar });
  check(
    "ua#F2v unknown userId → 404 'User Not Exists.'",
    gotUnknownUser.status === 404 && gotUnknownUser.json?.message === "User Not Exists.",
    `status=${gotUnknownUser.status} body=${brief(gotUnknownUser.json)}`,
  );
  const gotInvalidUser = await req("GET", `/user/abc`, { jar: FA.jar });
  check(
    "ua#F2w invalid userId → 422 + errors (params path)",
    gotInvalidUser.status === 422 && Array.isArray(gotInvalidUser.json?.errors),
    `status=${gotInvalidUser.status} body=${brief(gotInvalidUser.json)}`,
  );

  // ---------------------------------------------------------- update profile
  section("PROFILE — PATCH /user/profile (ua#F3)");
  const newUserName = `uafa2-${stamp}`;
  const updOk = await req("PATCH", "/user/profile", {
    jar: FA.jar,
    body: { userName: newUserName, gender: 1, phoneNumber: "01000000001" },
  });
  check(
    "ua#F3a happy update → 200 + updated fields + no password in data",
    updOk.status === 200 &&
      updOk.json?.data?.userName === newUserName &&
      updOk.json?.data?.gender === 1 &&
      updOk.json?.data?.phoneNumber === "01000000001" &&
      updOk.json?.data?.password === undefined,
    `status=${updOk.status} data=${brief(updOk.json?.data)}`,
  );
  const updOwnName = await req("PATCH", "/user/profile", {
    jar: FA.jar,
    body: { userName: newUserName },
  });
  check("ua#F3b keeping one's own userName → 200 (not 409)", updOwnName.status === 200, `status=${updOwnName.status} body=${brief(updOwnName.json)}`);
  const updTaken = await req("PATCH", "/user/profile", {
    jar: FA.jar,
    body: { userName: FB.userName },
  });
  check(
    "ua#F3c userName taken by another user → 409 'This userName is already taken.'",
    updTaken.status === 409 && updTaken.json?.message === "This userName is already taken.",
    `status=${updTaken.status} body=${brief(updTaken.json)}`,
  );
  const updEmpty = await req("PATCH", "/user/profile", { jar: FA.jar, body: {} });
  check(
    "ua#F3d empty body → 422 'At least one profile field is required'",
    updEmpty.status === 422 &&
      Array.isArray(updEmpty.json?.errors) &&
      (updEmpty.json?.errors ?? []).some((e) => (e.message ?? "").includes("At least one")),
    `status=${updEmpty.status} body=${brief(updEmpty.json)}`,
  );
  const updShort = await req("PATCH", "/user/profile", {
    jar: FA.jar,
    body: { userName: "x" },
  });
  check("ua#F3e short userName → 422", updShort.status === 422 && Array.isArray(updShort.json?.errors), `status=${updShort.status} body=${brief(updShort.json)}`);
  const updPassword = await req("PATCH", "/user/profile", {
    jar: FA.jar,
    body: { password: "Hacked123!" },
  });
  check(
    "ua#F3f password is not updatable → 422 (unknown key stripped → empty body)",
    updPassword.status === 422,
    `status=${updPassword.status} body=${brief(updPassword.json)}`,
  );
  const loginFAafter = await login(FA.email, FA.jar);
  check("ua#F3g original password still works after the update attempts → login 200", loginFAafter.status === 200, `status=${loginFAafter.status} body=${brief(loginFAafter.json)}`);
  const updPrivate = await req("PATCH", "/user/profile", {
    jar: FA.jar,
    body: { isPrivateProfile: true },
  });
  const gotFA = await req("GET", `/user/${FA.userId}`, { jar: FB.jar });
  check(
    "ua#F3h privacy toggle → 200 and GET /user/:userId shows isPrivateProfile: true",
    updPrivate.status === 200 &&
      updPrivate.json?.data?.isPrivateProfile === true &&
      gotFA.json?.data?.isPrivateProfile === true,
    `update=${updPrivate.status} get=${gotFA.status} isPrivateProfile=${gotFA.json?.data?.isPrivateProfile}`,
  );
  const updPublic = await req("PATCH", "/user/profile", {
    jar: FA.jar,
    body: { isPrivateProfile: false },
  });
  check("ua#F3i back to public → 200 + isPrivateProfile: false", updPublic.status === 200 && updPublic.json?.data?.isPrivateProfile === false, `status=${updPublic.status} body=${brief(updPublic.json)}`);

  // ---------------------------------------------------------- suggestions
  section("SUGGESTIONS — GET /user/suggestions (ua#F4)");
  // graph: FA↔FB, FB↔FC → FC is a friend-of-friend with 1 mutual (FB);
  // FX blocked → excluded; friends/self excluded; backfill fills the rest
  const reblockFX = await req("POST", `/user/block-user/${FX.userId}`, { jar: FA.jar });
  check("setup: re-block FX for the exclusion check → 200", reblockFX.status === 200, `status=${reblockFX.status} body=${brief(reblockFX.json)}`);

  const sugA = await req("GET", "/user/suggestions", { jar: FA.jar });
  const sugsA = sugA.json?.data?.suggestions ?? [];
  const sugIdsA = sugsA.map((s) => String(s._id));
  check(
    "ua#F4a GET /user/suggestions → 200 + { suggestions, total } (route not shadowed by GET /:userId)",
    sugA.status === 200 && Array.isArray(sugsA) && typeof sugA.json?.data?.total === "number",
    `status=${sugA.status} total=${sugA.json?.data?.total} body=${brief(sugA.json)}`,
  );
  const sugC = sugsA.find((s) => String(s._id) === FC.userId);
  check(
    "ua#F4b friend-of-friend FC suggested with mutualFriends: 1 (via FB)",
    sugIdsA.includes(FC.userId) && sugC?.mutualFriends === 1,
    `FC=${brief(sugC)} all=${brief(sugIdsA)}`,
  );
  check(
    "ua#F4c never suggests a friend (FB), a blocked user (FX) or self (FA)",
    !sugIdsA.includes(FB.userId) && !sugIdsA.includes(FX.userId) && !sugIdsA.includes(FA.userId),
    `friend=${sugIdsA.includes(FB.userId)} blocked=${sugIdsA.includes(FX.userId)} self=${sugIdsA.includes(FA.userId)}`,
  );

  const sugFE = await req("GET", "/user/suggestions", { jar: FE.jar });
  const sugsFE = sugFE.json?.data?.suggestions ?? [];
  const sugIdsFE = sugsFE.map((s) => String(s._id));
  check(
    "ua#F4d friendless user still gets the newest-users backfill (non-empty, no self)",
    sugFE.status === 200 && sugIdsFE.length >= 1 && !sugIdsFE.includes(FE.userId),
    `status=${sugFE.status} count=${sugIdsFE.length} self=${sugIdsFE.includes(FE.userId)}`,
  );
  check(
    "ua#F4e backfill is ranked by newest joins (this run's users present)",
    [FX.userId, FG.userId, FH.userId].some((id) => sugIdsFE.includes(id)),
    `ids=${brief(sugIdsFE)}`,
  );

  const sugLimit0 = await req("GET", "/user/suggestions?limit=0", { jar: FA.jar });
  check("ua#F4f limit=0 uses the default suggestion limit", sugLimit0.status === 200 && sugLimit0.json?.data?.limit === 10 && sugLimit0.json?.data?.page === 1 && typeof sugLimit0.json?.data?.total === "number", `status=${sugLimit0.status} data=${brief(sugLimit0.json?.data)}`);
  const sugLimitBig = await req("GET", "/user/suggestions?limit=999", { jar: FA.jar });
  check("ua#F4g limit=999 succeeds and caps suggestions at 50", sugLimitBig.status === 200 && (sugLimitBig.json?.data?.suggestions?.length ?? 0) <= 50, `status=${sugLimitBig.status} count=${sugLimitBig.json?.data?.suggestions?.length}`);

  // ---------------------------------------------------------- unfriend + block-unfriends
  section("FRIENDS — unfriend + block-removes-friendship (ua#F2)");
  const unfriend1 = await req("POST", `/user/unfriend-user/${FB.userId}`, { jar: FA.jar });
  check(
    "ua#F2x unfriend → 200 'User unfriended successfully'",
    unfriend1.status === 200 && unfriend1.json?.message === "User unfriended successfully",
    `status=${unfriend1.status} body=${brief(unfriend1.json)}`,
  );
  const unfriend2 = await req("POST", `/user/unfriend-user/${FB.userId}`, { jar: FA.jar });
  check(
    "ua#F2y repeat unfriend → 400 'You are not friends with this user.'",
    unfriend2.status === 400 && unfriend2.json?.message === "You are not friends with this user.",
    `status=${unfriend2.status} body=${brief(unfriend2.json)}`,
  );

  await req("POST", "/user/create-friend-request", { jar: FG.jar, body: { receiverId: FH.userId } });
  const fgAcceptBack = await req("POST", "/user/create-friend-request", {
    jar: FH.jar,
    body: { receiverId: FG.userId },
  });
  const flG1 = await req("GET", "/user/friend-list", { jar: FG.jar });
  check(
    "setup: FG↔FH friends via reverse auto-accept",
    (fgAcceptBack.json?.message ?? "").includes("now friends") &&
      (flG1.json?.data?.friends ?? []).some((f) => String(f._id) === FH.userId),
    `accept=${brief(fgAcceptBack.json)} friends=${brief((flG1.json?.data?.friends ?? []).map((f) => f._id))}`,
  );
  await req("POST", `/user/block-user/${FH.userId}`, { jar: FG.jar });
  const flG2 = await req("GET", "/user/friend-list", { jar: FG.jar });
  const flH2 = await req("GET", "/user/friend-list", { jar: FH.jar });
  check(
    "ua#F2z blocking a friend removes the friendship in both directions",
    !(flG2.json?.data?.friends ?? []).some((f) => String(f._id) === FH.userId) &&
      !(flH2.json?.data?.friends ?? []).some((f) => String(f._id) === FG.userId),
    `G=${brief((flG2.json?.data?.friends ?? []).map((f) => f._id))} H=${brief((flH2.json?.data?.friends ?? []).map((f) => f._id))}`,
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
