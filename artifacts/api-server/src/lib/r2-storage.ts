import crypto from "node:crypto";

interface R2Config {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicBaseUrl: string;
}

function getR2Config(): R2Config {
  const accountId = process.env.CLOUDFLARE_R2_ACCOUNT_ID || process.env.CLOUDFLARE_ACCOUNT_ID || "";
  const bucket = process.env.CLOUDFLARE_R2_BUCKET || process.env.R2_BUCKET || "";
  const accessKeyId = process.env.CLOUDFLARE_R2_ACCESS_KEY_ID || process.env.R2_ACCESS_KEY_ID || "";
  const secretAccessKey = process.env.CLOUDFLARE_R2_SECRET_ACCESS_KEY || process.env.R2_SECRET_ACCESS_KEY || "";
  const publicBaseUrl = process.env.CLOUDFLARE_R2_PUBLIC_BASE_URL || process.env.R2_PUBLIC_BASE_URL || "";

  if (!accountId || !bucket || !accessKeyId || !secretAccessKey || !publicBaseUrl) {
    throw new Error(
      "Cloudflare R2 is not configured. Set CLOUDFLARE_R2_ACCOUNT_ID, CLOUDFLARE_R2_BUCKET, CLOUDFLARE_R2_ACCESS_KEY_ID, CLOUDFLARE_R2_SECRET_ACCESS_KEY, and CLOUDFLARE_R2_PUBLIC_BASE_URL.",
    );
  }

  return { accountId, bucket, accessKeyId, secretAccessKey, publicBaseUrl: publicBaseUrl.replace(/\/$/, "") };
}

function hashHex(value: string | Buffer): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function hmac(key: Buffer | string, value: string): Buffer {
  return crypto.createHmac("sha256", key).update(value).digest();
}

function encodeS3Path(value: string): string {
  return value
    .split("/")
    .map((segment) => encodeURIComponent(segment).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`))
    .join("/");
}

function toAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, "");
  return {
    amzDate: iso,
    dateStamp: iso.slice(0, 8),
  };
}

function getSigningKey(secretAccessKey: string, dateStamp: string): Buffer {
  const dateKey = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const regionKey = hmac(dateKey, "auto");
  const serviceKey = hmac(regionKey, "s3");
  return hmac(serviceKey, "aws4_request");
}

async function signedR2Request(options: {
  method: "HEAD" | "PUT";
  canonicalUri: string;
  contentType?: string;
  body?: Buffer;
}): Promise<Response> {
  const config = getR2Config();
  const now = new Date();
  const { amzDate, dateStamp } = toAmzDate(now);
  const host = `${config.accountId}.r2.cloudflarestorage.com`;
  const endpoint = `https://${host}${options.canonicalUri}`;
  const payloadHash = options.body ? hashHex(options.body) : hashHex("");
  const headerEntries = [
    ...(options.contentType ? [`content-type:${options.contentType}`] : []),
    `host:${host}`,
    `x-amz-content-sha256:${payloadHash}`,
    `x-amz-date:${amzDate}`,
  ];
  const canonicalHeaders = `${headerEntries.join("\n")}\n`;
  const signedHeaders = [
    ...(options.contentType ? ["content-type"] : []),
    "host",
    "x-amz-content-sha256",
    "x-amz-date",
  ].join(";");
  const canonicalRequest = [options.method, options.canonicalUri, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = ["AWS4-HMAC-SHA256", amzDate, credentialScope, hashHex(canonicalRequest)].join("\n");
  const signature = crypto.createHmac("sha256", getSigningKey(config.secretAccessKey, dateStamp)).update(stringToSign).digest("hex");

  return fetch(endpoint, {
    method: options.method,
    headers: {
      ...(options.contentType ? { "Content-Type": options.contentType } : {}),
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": amzDate,
      "Authorization": `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
    },
    body: options.body ? new Uint8Array(options.body) : undefined,
  });
}

export async function uploadBufferToR2(options: {
  buffer: Buffer;
  key: string;
  contentType: string;
}): Promise<string> {
  const config = getR2Config();
  const objectKey = options.key.replace(/^\/+/, "");
  const canonicalUri = `/${config.bucket}/${encodeS3Path(objectKey)}`;

  const response = await signedR2Request({
    method: "PUT",
    canonicalUri,
    contentType: options.contentType,
    body: options.buffer,
  });

  if (!response.ok) {
    throw new Error(`Cloudflare R2 upload failed: ${response.status} ${await response.text()}`);
  }

  return `${config.publicBaseUrl}/${encodeS3Path(objectKey)}`;
}

export async function checkR2BucketAccess(): Promise<void> {
  const config = getR2Config();
  const response = await signedR2Request({
    method: "HEAD",
    canonicalUri: `/${config.bucket}`,
  });

  if (!response.ok) {
    throw new Error(`Cloudflare R2 bucket check failed: ${response.status} ${response.statusText}`);
  }
}
