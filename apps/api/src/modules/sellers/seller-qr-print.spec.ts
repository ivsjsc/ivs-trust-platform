import { buildHtmlLabels, buildQrSvgMap, verifyUrlFor } from './seller-qr.controller';

const items = [
  { publicCode: 'qr_AAA', status: 'CREATED', serialNo: 'batch-000001' },
  { publicCode: 'qr_BBB', status: 'CREATED', serialNo: 'batch-000002' },
];

describe('seller QR print rendering', () => {
  it('verifyUrlFor builds the public verify URL and encodes the code', () => {
    expect(verifyUrlFor('qr_AAA')).toBe('https://qr.acfmart.vn/verify/qr_AAA');
    expect(verifyUrlFor('a b/c')).toBe('https://qr.acfmart.vn/verify/a%20b%2Fc');
  });

  it('buildQrSvgMap returns one scannable SVG per code', async () => {
    const map = await buildQrSvgMap(items);
    expect(map.size).toBe(items.length);
    for (const item of items) {
      const svg = map.get(item.publicCode);
      expect(svg).toBeDefined();
      expect(svg!.startsWith('<svg')).toBe(true);
    }
  });

  it('buildHtmlLabels embeds one QR <svg> per code plus verify URL and serial', async () => {
    const map = await buildQrSvgMap(items);
    const html = buildHtmlLabels('batch-1', items, map);

    expect((html.match(/<svg/g) ?? []).length).toBe(items.length);
    for (const item of items) {
      expect(html).toContain(verifyUrlFor(item.publicCode));
      expect(html).toContain(item.serialNo);
      expect(html).toContain(item.publicCode);
    }
  });

  it('buildHtmlLabels escapes HTML in serial to avoid markup injection', () => {
    const html = buildHtmlLabels('b', [{ publicCode: 'qr_X', status: 'CREATED', serialNo: '<script>x</script>' }]);
    expect(html).not.toContain('<script>x</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('buildHtmlLabels tolerates missing SVG map (text-only fallback)', () => {
    const html = buildHtmlLabels('b', items);
    expect((html.match(/<svg/g) ?? []).length).toBe(0);
    expect(html).toContain(items[0].publicCode);
  });
});
