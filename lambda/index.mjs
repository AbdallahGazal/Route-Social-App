import { MongoClient, ObjectId } from "mongodb";
import { S3Client, DeleteObjectCommand } from "@aws-sdk/client-s3";

const AWS_URL = process.env.AWS_ENDPOINT_URL || "http://localhost:4566";
const REGION = process.env.AWS_REGION || "us-east-1";
const MONGO_URI =
  process.env.MONGO_URI ||
  "mongodb+srv://Abdallah:808998@cluster0.jnv4jxe.mongodb.net";
const DB_NAME = "social-app";

const s3 = new S3Client({
  region: REGION,
  endpoint: AWS_URL,
  forcePathStyle: true,
  credentials: {
    accessKeyId: "test-key",
    secretAccessKey: "test-secret",
  },
});

let clientPromise;

async function getCollection(name) {
  if (!clientPromise) {
    const client = new MongoClient(MONGO_URI);
    clientPromise = client.connect();
  }
  const client = await clientPromise;
  return client.db(DB_NAME).collection(name);
}

function safeDecodeKey(rawKey) {
  try {
    return decodeURIComponent(rawKey.replace(/\+/g, " "));
  } catch {
    return rawKey;
  }
}

function extractKeyFromUrl(url, bucketName) {
  if (!url || typeof url !== "string") return null;
  const marker = `/${bucketName}/`;
  const idx = url.indexOf(marker);
  if (idx === -1) return null;
  const rawKey = url.slice(idx + marker.length).split("?")[0];
  return safeDecodeKey(rawKey);
}

// users/{userId}/... → update profilePicUrl (+ delete the previous object)
async function handleProfilePic(bucketName, newKey, userId) {
  const users = await getCollection("users");
  const userObjectId = new ObjectId(userId);
  const existingUser = await users.findOne(
    { _id: userObjectId },
    { projection: { profilePicUrl: 1 } },
  );

  const oldKey = extractKeyFromUrl(existingUser?.profilePicUrl, bucketName);
  let deletedOldKey = null;
  let deleteError = null;

  console.log("Profile pic transition:", {
    userId,
    existingUrl: existingUser?.profilePicUrl,
    oldKey,
    newKey,
  });

  if (oldKey && oldKey !== newKey) {
    try {
      await s3.send(
        new DeleteObjectCommand({
          Bucket: bucketName,
          Key: oldKey,
        }),
      );
      deletedOldKey = oldKey;
    } catch (err) {
      deleteError = err?.message || String(err);
      console.error("DeleteObjectCommand failed:", {
        bucketName,
        oldKey,
        awsUrl: AWS_URL,
        deleteError,
      });
    }
  }

  const newImageUrl = `${AWS_URL}/${bucketName}/${newKey}`;
  const result = await users.updateOne(
    { _id: userObjectId },
    { $set: { profilePicUrl: newImageUrl, updatedAt: new Date() } },
  );

  return {
    kind: "profile-pic",
    userId,
    oldKey,
    deletedOldKey,
    deleteError,
    profilePicUrl: newImageUrl,
    matchedCount: result.matchedCount,
    modifiedCount: result.modifiedCount,
  };
}

// posts/{postId}/... → push the new attachment URL (max 10, enforced by the filter)
async function handlePostAttachment(bucketName, newKey, postId) {
  const posts = await getCollection("posts");
  const newUrl = `${AWS_URL}/${bucketName}/${newKey}`;
  const result = await posts.updateOne(
    // with 10 items the array already uses indexes 0-9, so "attachments.9"
    // existing means the cap is reached → skip this object. ($slice also
    // caps atomically in case two events race past the filter.)
    {
      _id: new ObjectId(postId),
      "attachments.9": { $exists: false },
    },
    {
      $push: { attachments: { $each: [newUrl], $slice: 10 } },
      $set: { updatedAt: new Date() },
    },
  );
  return {
    kind: "post-attachment",
    postId,
    pushedUrl: newUrl,
    matchedCount: result.matchedCount,
    modifiedCount: result.modifiedCount,
    cappedOrSkipped: result.matchedCount === 0,
  };
}

export const handler = async (event) => {
  const record = event?.Records?.[0];
  const bucketName = record?.s3?.bucket?.name;
  const rawKey = record?.s3?.object?.key;
  const eventName = record?.eventName || "";

  if (!bucketName || !rawKey) {
    return {
      statusCode: 400,
      body: JSON.stringify({ message: "Missing S3 bucket or object key" }),
    };
  }

  // only process object creations — never deletions or other events
  if (!eventName.includes("ObjectCreated")) {
    return {
      statusCode: 200,
      body: JSON.stringify({ message: "Ignored event", eventName, key: rawKey }),
    };
  }

  const newKey = safeDecodeKey(rawKey);
  const parts = newKey.split("/");
  const [prefix, targetId] = parts;

  if (
    (prefix !== "users" && prefix !== "posts") ||
    !targetId ||
    !ObjectId.isValid(targetId)
  ) {
    return {
      statusCode: 200,
      body: JSON.stringify({ message: "Ignored key", key: newKey }),
    };
  }

  if (prefix === "users") {
    const result = await handleProfilePic(bucketName, newKey, targetId);
    return { statusCode: 200, body: JSON.stringify(result) };
  }

  const result = await handlePostAttachment(bucketName, newKey, targetId);
  return { statusCode: 200, body: JSON.stringify(result) };
};
