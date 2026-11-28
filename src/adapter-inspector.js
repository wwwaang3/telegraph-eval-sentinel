import fs from 'node:fs';
import crypto from 'node:crypto';

export const PINNED_FOUNDATION = {
  model: 'lytang/MiniCheck-DeBERTa-v3-Large',
  revision: '2f2d01a54fa022a7ffadb76260e1ea8bc88c82bb',
  version: 'minicheck-deberta-v3-large',
  foundation_sha256: '675c4647469e021e184631ad5bf2b68ca518fcdc192100eee439a420a757300c',
  engine_sha256: '7927d9c857e575ac21b3f2a7b6d5b2fa0d1af8f2c8dd68ef75078ff56ef9a5e8',
  tokenizer_sha256: '8bfb874b90f3b3ea9481289bf351eef77462f0935f526ea107f53789708cc5d4',
  max_tokens: 512,
  abi: 'lora-v2',
  format_version: '2',
  max_package_bytes: 64 * 1024 * 1024,
};

/**
 * Inspects a Telegraph lora-v2 .safetensors package header, metadata, tensor shapes,
 * finite F32 values, and foundation/tokenizer compatibility hashes.
 */
export function inspectLoraV2Package(filePath) {
  const buf = fs.readFileSync(filePath);
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');

  if (buf.length < 16) {
    return { valid: false, errors: ['bad_container: file shorter than 16 bytes'], bytes: buf.length, sha256 };
  }
  const headerLenBig = buf.readBigUInt64LE(0);
  const headerLen = Number(headerLenBig);
  if (!Number.isSafeInteger(headerLen) || headerLen <= 2 || 8 + headerLen > buf.length) {
    return { valid: false, errors: ['bad_header: invalid safetensors header length'], bytes: buf.length, sha256 };
  }

  let header;
  try {
    header = JSON.parse(buf.subarray(8, 8 + headerLen).toString('utf8'));
  } catch (e) {
    return { valid: false, errors: [`bad_header: malformed JSON (${e.message})`], bytes: buf.length, sha256 };
  }

  const meta = header.__metadata__;
  const errors = [];
  if (!meta || typeof meta !== 'object') {
    errors.push('missing_metadata: __metadata__ block required');
  } else {
    if (String(meta.abi) !== PINNED_FOUNDATION.abi) errors.push(`bad_abi: got ${meta.abi}, expected lora-v2`);
    if (String(meta.format_version) !== PINNED_FOUNDATION.format_version) {
      errors.push(`bad_version: got ${meta.format_version}, expected 2`);
    }
    if (meta.foundation_hash !== PINNED_FOUNDATION.foundation_sha256) {
      errors.push(`foundation_hash mismatch: got ${meta.foundation_hash}`);
    }
    if (meta.tokenizer_hash !== PINNED_FOUNDATION.tokenizer_sha256) {
      errors.push(`tokenizer_hash mismatch: got ${meta.tokenizer_hash}`);
    }
    const maxTok = Number(meta.max_tokens);
    if (!Number.isInteger(maxTok) || maxTok < 1 || maxTok > 512) {
      errors.push(`bad_max_tokens: ${meta.max_tokens} outside 1..512`);
    }
    const rank = Number(meta.rank);
    if (!Number.isInteger(rank) || rank < 1 || rank > 16) {
      errors.push(`bad_rank: ${meta.rank} outside 1..16`);
    }
    if (!['judgment', 'hybrid'].includes(meta.class)) {
      errors.push(`bad_class: ${meta.class} must be judgment or hybrid`);
    }
  }

  if (buf.length > PINNED_FOUNDATION.max_package_bytes) {
    errors.push(`too_large: ${buf.length} bytes exceeds 64 MiB validator cap`);
  }

  const tensorNames = Object.keys(header).filter((k) => k !== '__metadata__');
  const dataOffset = 8 + headerLen;
  let nonFiniteCount = 0;
  let totalParams = 0;
  let hasHeadWeight = false;
  let hasHeadBias = false;

  for (const name of tensorNames) {
    const t = header[name];
    if (name === 'head.weight') hasHeadWeight = true;
    if (name === 'head.bias') hasHeadBias = true;
    if (t.dtype !== 'F32') errors.push(`unsupported_dtype on ${name}: ${t.dtype}`);
    const [start, end] = t.data_offsets || [0, 0];
    if (start < 0 || end < start || dataOffset + end > buf.length) {
      errors.push(`bad_offsets on ${name}: [${start}, ${end}]`);
      continue;
    }
    const count = (end - start) / 4;
    totalParams += count;
    for (let off = dataOffset + start; off < dataOffset + end; off += 4) {
      const val = buf.readFloatLE(off);
      if (!Number.isFinite(val)) {
        nonFiniteCount++;
        break;
      }
    }
  }

  if (!hasHeadWeight || !hasHeadBias) errors.push('missing_head: head.weight and head.bias required');
  if (nonFiniteCount > 0) errors.push(`non_finite: ${nonFiniteCount} tensor(s) contain NaN or Infinity`);

  return {
    valid: errors.length === 0,
    bytes: buf.length,
    megabytes: Number((buf.length / (1024 * 1024)).toFixed(2)),
    sha256,
    tensorCount: tensorNames.length,
    totalParams,
    metadata: meta || null,
    errors,
  };
}
