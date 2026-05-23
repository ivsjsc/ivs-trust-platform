import { ScanFrequencyAnomalyService } from './scan-frequency-anomaly.service';

describe('ScanFrequencyAnomalyService', () => {
  it('does not flag scans at the threshold', () => {
    const service = new ScanFrequencyAnomalyService();

    expect(service.evaluate({ count: 5, maxScans: 5, windowSeconds: 60 })).toMatchObject({
      anomalous: false
    });
  });

  it('flags scans above the threshold', () => {
    const service = new ScanFrequencyAnomalyService();

    expect(service.evaluate({ count: 6, maxScans: 5, windowSeconds: 60 })).toMatchObject({
      anomalous: true
    });
  });
});
