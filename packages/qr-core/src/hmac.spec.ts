import { decodeQrToken, encodeQrToken, signQrPayload, StaticHmacKeyProvider, verifyQrSignature } from './hmac';

describe('QR HMAC signing', () => {
  const keyProvider = new StaticHmacKeyProvider({ v1: 'unit-test-secret' }, 'v1');

  it('signs and verifies QR payloads with HMAC-SHA256', () => {
    const signed = signQrPayload(
      {
        version: '1',
        publicCode: 'qr_public_1',
        productHash: 'hash_1',
        issuedAt: '2026-01-01T00:00:00.000Z'
      },
      keyProvider
    );

    expect(verifyQrSignature(signed.token, keyProvider)).toMatchObject({
      valid: true,
      payload: signed.payload
    });
  });

  it('rejects tampered payload data', () => {
    const signed = signQrPayload(
      {
        version: '1',
        publicCode: 'qr_public_1',
        productHash: 'hash_1',
        issuedAt: '2026-01-01T00:00:00.000Z'
      },
      keyProvider
    );
    const decoded = decodeQrToken(signed.token);
    const tampered = encodeQrToken({ ...decoded.payload, productHash: 'hash_2' }, decoded.signature);

    expect(verifyQrSignature(tampered, keyProvider)).toMatchObject({
      valid: false
    });
  });
});
