import { createHash, createHmac } from 'crypto';

const DEFAULT_BUCKET_NAME = 'adorous-media';
const DEFAULT_PUBLIC_URL = 'https://media.adorousfashion.store';

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucketName: string;
  publicUrl: string;
  endpointHost: string;
}

export function getR2Config(): R2Config {
  const accountId = (process.env.R2_ACCOUNT_ID || '').trim();
  const accessKeyId = (process.env.R2_ACCESS_KEY_ID || '').trim();
  const secretAccessKey = (process.env.R2_SECRET_ACCESS_KEY || '').trim();
  const bucketName = (process.env.R2_BUCKET_NAME || DEFAULT_BUCKET_NAME).trim();
  const publicUrl = (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || DEFAULT_PUBLIC_URL)
    .trim()
    .replace(/\/+$/, '');

  return {
    accountId,
    accessKeyId,
    secretAccessKey,
    bucketName,
    publicUrl,
    endpointHost: accountId ? `${accountId}.r2.cloudflarestorage.com` : '',
  };
}

export function isR2Configured(): boolean {
  const cfg = getR2Config();
  return Boolean(cfg.accountId && cfg.accessKeyId && cfg.secretAccessKey && cfg.bucketName);
}

function encodeRfc3986(segment: string): string {
  return encodeURIComponent(segment).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function encodeS3Path(bucket: string, key: string): string {
  const cleanKey = key.replace(/^\/+/, '');
  const keySegments = cleanKey
    .split('/')
    .filter(Boolean)
    .map(encodeRfc3986);
  return `/${encodeRfc3986(bucket)}/${keySegments.join('/')}`;
}

export function getR2PublicUrl(key: string): string {
  const cfg = getR2Config();
  const cleanKey = key.replace(/^\/+/, '');
  const encodedKey = cleanKey
    .split('/')
    .filter(Boolean)
    .map(encodeRfc3986)
    .join('/');
  return `${cfg.publicUrl}/${encodedKey}`;
}

function sha256Hex(data: Uint8Array | string): string {
  return createHash('sha256').update(data).digest('hex');
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

function formatAmzDate(date: Date): { amzDate: string; dateStamp: string } {
  const iso = date.toISOString().replace(/[:-]|\.\d{3}/g, '');
  return {
    amzDate: iso, // YYYYMMDDTHHMMSSZ
    dateStamp: iso.slice(0, 8), // YYYYMMDD
  };
}

function signR2Request(params: {
  method: 'PUT' | 'HEAD';
  key: string;
  body?: Uint8Array;
  extraHeaders?: Record<string, string>;
}): { url: string; headers: Record<string, string> } {
  const cfg = getR2Config();
  if (!cfg.accountId || !cfg.accessKeyId || !cfg.secretAccessKey || !cfg.bucketName) {
    throw new Error('Cloudflare R2 credentials are not configured.');
  }

  const region = 'auto';
  const service = 's3';
  const { amzDate, dateStamp } = formatAmzDate(new Date());
  const canonicalUri = encodeS3Path(cfg.bucketName, params.key);
  const payloadHash = sha256Hex(params.body ?? '');

  const headerMap: Record<string, string> = {
    host: cfg.endpointHost,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };

  if (params.extraHeaders) {
    for (const [k, v] of Object.entries(params.extraHeaders)) {
      if (v !== undefined && v !== null && v !== '') {
        headerMap[k.toLowerCase()] = String(v).trim().replace(/\s+/g, ' ');
      }
    }
  }

  const sortedHeaderNames = Object.keys(headerMap).sort();
  const canonicalHeaders = sortedHeaderNames
    .map((name) => `${name}:${headerMap[name]}\n`)
    .join('');
  const signedHeaders = sortedHeaderNames.join(';');

  const canonicalRequest = [
    params.method,
    canonicalUri,
    '', // empty query string
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = createHmac('sha256', kSigning)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const requestHeaders: Record<string, string> = {
    Authorization: authorization,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
  };
  if (params.extraHeaders) {
    for (const [k, v] of Object.entries(params.extraHeaders)) {
      if (v !== undefined && v !== null && v !== '') {
        requestHeaders[k] = v;
      }
    }
  }

  return {
    url: `https://${cfg.endpointHost}${canonicalUri}`,
    headers: requestHeaders,
  };
}

export async function r2HeadObject(key: string): Promise<boolean> {
  const { url, headers } = signR2Request({ method: 'HEAD', key });
  const res = await fetch(url, { method: 'HEAD', headers });
  if (res.status === 200) return true;
  if (res.status === 404) return false;
  const text = await res.text().catch(() => '');
  throw new Error(`R2 HEAD ${key} failed (${res.status}): ${text}`);
}

export async function r2PutObject(params: {
  key: string;
  body: Uint8Array | Buffer;
  contentType: string;
  cacheControl?: string;
}): Promise<{ key: string; url: string; etag: string | null }> {
  const payload =
    params.body instanceof Uint8Array
      ? params.body
      : new Uint8Array(params.body);

  const extraHeaders: Record<string, string> = {
    'Content-Type': params.contentType,
  };
  if (params.cacheControl) {
    extraHeaders['Cache-Control'] = params.cacheControl;
  }

  const { url, headers } = signR2Request({
    method: 'PUT',
    key: params.key,
    body: payload,
    extraHeaders,
  });

  const res = await fetch(url, {
    method: 'PUT',
    headers,
    body: new Uint8Array(payload),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`R2 PUT ${params.key} failed (${res.status}): ${errText}`);
  }

  return {
    key: params.key.replace(/^\/+/, ''),
    url: getR2PublicUrl(params.key),
    etag: res.headers.get('etag'),
  };
}
