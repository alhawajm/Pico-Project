import { createHmac, timingSafeEqual } from "node:crypto";
import { getSignedUrl as getCloudFrontSignedUrl } from "@aws-sdk/cloudfront-signer";
import type { MediaKind, SignedMediaUrl } from "@wathiqa/shared-types";

export interface MediaDeliveryAsset {
  id: string;
  kind: MediaKind;
  sourceRef?: string | undefined;
  storageKey?: string | undefined;
  cdnPath?: string | undefined;
  mimeType?: string | undefined;
}

export function createSignedMediaUrl(
  asset: MediaDeliveryAsset,
  options: { apiBaseUrl?: string; downloadPath?: string } = {}
): SignedMediaUrl {
  const ttlSeconds = Number(process.env.SIGNED_URL_TTL ?? 900);
  const expiresAtMs = Date.now() + ttlSeconds * 1000;
  const expires = String(expiresAtMs);
  const signature = signMediaToken(asset.id, expires);
  const url = deliveryUrlForAsset(asset, expires, signature, options.apiBaseUrl, options.downloadPath);

  return {
    mediaId: asset.id,
    url,
    expiresAt: new Date(expiresAtMs).toISOString()
  };
}

export function verifyMediaToken(mediaId: string, expires: string, signature: string): boolean {
  const expiresAt = Number(expires);

  if (!Number.isFinite(expiresAt) || expiresAt < Date.now()) {
    return false;
  }

  const expected = signMediaToken(mediaId, expires);
  const expectedBuffer = Buffer.from(expected, "hex");
  const receivedBuffer = Buffer.from(signature, "hex");

  return expectedBuffer.length === receivedBuffer.length && timingSafeEqual(expectedBuffer, receivedBuffer);
}

function deliveryUrlForAsset(
  asset: MediaDeliveryAsset,
  expires: string,
  signature: string,
  apiBaseUrl?: string,
  downloadPath?: string
): string {
  if (!process.env.CDN_BASE_URL && isSeedReference(asset.storageKey ?? asset.sourceRef)) {
    const baseUrl = "https://cdn.wathiqa.local";
    return `${baseUrl}/placeholder/${asset.kind.toLocaleLowerCase("en")}/${asset.id}`;
  }

  if (process.env.CDN_BASE_URL && (asset.cdnPath || asset.storageKey)) {
    const path = asset.cdnPath ?? asset.storageKey ?? asset.id;
    const url = joinUrl(process.env.CDN_BASE_URL ?? "", path);
    const keyPairId = process.env.CLOUDFRONT_KEY_PAIR_ID;
    const privateKey = process.env.CLOUDFRONT_PRIVATE_KEY?.replace(/\\n/g, "\n");
    if (keyPairId && privateKey) {
      return getCloudFrontSignedUrl({
        url,
        keyPairId,
        privateKey,
        dateLessThan: new Date(Number(expires)).toISOString()
      });
    }
    return withSignedParams(url, asset.id, expires, signature);
  }

  if (asset.sourceRef && isHttpUrl(asset.sourceRef) && !asset.storageKey) {
    return withSignedParams(asset.sourceRef, asset.id, expires, signature);
  }

  const baseUrl = process.env.API_PUBLIC_BASE_URL ?? apiBaseUrl ?? process.env.API_BASE_URL ?? "http://localhost:4000";
  const path = downloadPath ?? `/v1/media/${encodeURIComponent(asset.id)}/download`;
  return withSignedParams(`${baseUrl.replace(/\/$/, "")}${path}`, asset.id, expires, signature);
}

function withSignedParams(url: string, mediaId: string, expires: string, signature: string): string {
  const parsed = new URL(url);
  parsed.searchParams.set("mediaId", mediaId);
  parsed.searchParams.set("expires", expires);
  parsed.searchParams.set("signature", signature);
  return parsed.toString();
}

function signMediaToken(mediaId: string, expires: string): string {
  return createHmac("sha256", mediaSigningSecret())
    .update(`${mediaId}:${expires}`)
    .digest("hex");
}

function mediaSigningSecret(): string {
  return process.env.MEDIA_URL_SIGNING_SECRET
    ?? process.env.ADMIN_AUTH_SECRET
    ?? process.env.INTERNAL_SERVICE_TOKEN
    ?? "wathiqa-local-media-secret";
}

function joinUrl(baseUrl: string, inputPath: string): string {
  return `${baseUrl.replace(/\/$/, "")}/${inputPath.replace(/^\//, "")}`;
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function isSeedReference(value: string | undefined): boolean {
  return Boolean(value?.startsWith("seed/"));
}
