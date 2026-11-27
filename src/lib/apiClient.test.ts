import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveApiUrl } from './apiClient';

test('resolveApiUrl returns relative path on web when base URL is empty', () => {
  assert.equal(resolveApiUrl('/api/warcore/health', ''), '/api/warcore/health');
  assert.equal(resolveApiUrl('api/warcore/infer', ''), '/api/warcore/infer');
  assert.equal(resolveApiUrl('/api/warcore/artifacts', '   '), '/api/warcore/artifacts');
});

test('resolveApiUrl joins VITE_API_BASE_URL cleanly for native APK / Capacitor', () => {
  assert.equal(
    resolveApiUrl('/api/warcore/health', 'https://warcore.run.app'),
    'https://warcore.run.app/api/warcore/health'
  );
  assert.equal(
    resolveApiUrl('/api/warcore/artifacts', 'https://warcore.run.app///'),
    'https://warcore.run.app/api/warcore/artifacts'
  );
  assert.equal(
    resolveApiUrl('api/warcore/infer', 'https://warcore.run.app/'),
    'https://warcore.run.app/api/warcore/infer'
  );
});
