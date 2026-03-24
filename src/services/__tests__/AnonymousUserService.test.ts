import AsyncStorage from '@react-native-async-storage/async-storage';
import AnalyticsService from '../AnalyticsService';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

jest.mock('../AnalyticsService', () => ({
  __esModule: true,
  default: {
    trackDebugFlagsSnapshot: jest.fn().mockResolvedValue(undefined),
    getUserId: jest.fn(),
    setUserId: jest.fn(),
    identify: jest.fn(),
    trackEvent: jest.fn(),
  },
}));

jest.mock('../DebugFlagsService', () => ({
  DebugFlagsService: {
    fetchAndCache: jest.fn().mockResolvedValue({ source: 'cache' }),
    getAllFlags: jest.fn().mockReturnValue({}),
  },
}));

jest.mock('react-native-device-info', () => ({
  getModel: jest.fn().mockReturnValue('iPhone 15 Pro'),
  getSystemVersion: jest.fn().mockReturnValue('17.4'),
}));

import { AnonymousUserService } from '../AnonymousUserService';

const mockStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
const mockAnalytics = AnalyticsService as jest.Mocked<typeof AnalyticsService>;

const GENERATED_UUID = 'a1b2c3d4-e5f6-7890-abcd-ef1234567890';

describe('AnonymousUserService.runBootstrap', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    (global as any).fetch = jest.fn();
  });

  afterEach(() => {
    delete (global as any).fetch;
  });

  it('creates identity and POST/PATCH to Supabase on first launch', async () => {
    // AnalyticsService.getUserId returns the UUID
    mockAnalytics.getUserId.mockResolvedValue(GENERATED_UUID);
    // First launch: no stored username/install/session
    mockStorage.getItem.mockResolvedValue(null);
    mockStorage.setItem.mockResolvedValue(undefined);

    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: true, status: 200 })  // INSERT
      .mockResolvedValueOnce({ ok: true, status: 200 }); // PATCH

    await AnonymousUserService.runBootstrap();

    // Should have stored username, installTimestamp, sessionCount
    const setItemKeys = mockStorage.setItem.mock.calls.map(c => c[0]);
    expect(setItemKeys).toContain('@majestic_username');
    expect(setItemKeys).toContain('@majestic_install_timestamp');
    expect(setItemKeys).toContain('@majestic_session_count');

    // Supabase INSERT + PATCH
    expect(global.fetch).toHaveBeenCalledTimes(2);
    const [insertUrl, insertOpts] = (global.fetch as jest.Mock).mock.calls[0];
    expect(insertUrl).toContain('anonymous_users');
    expect(insertOpts.method).toBe('POST');
    const insertBody = JSON.parse(insertOpts.body);
    expect(insertBody.id).toBe(GENERATED_UUID);
    expect(insertBody.session_count).toBe(1);
  });

  it('continues without throwing when fetch fails (non-blocking)', async () => {
    mockAnalytics.getUserId.mockResolvedValue(GENERATED_UUID);
    mockStorage.getItem.mockResolvedValue(null);
    mockStorage.setItem.mockResolvedValue(undefined);
    (global.fetch as jest.Mock).mockRejectedValue(new Error('Network unreachable'));

    await expect(AnonymousUserService.runBootstrap()).resolves.toBeUndefined();
  });

  it('uses existing userId on subsequent launch and still PATCHes', async () => {
    mockAnalytics.getUserId.mockResolvedValue(GENERATED_UUID);
    mockStorage.getItem.mockImplementation(async (key: string) => {
      if (key === '@majestic_username') return 'cool_falcon';
      if (key === '@majestic_install_timestamp') return '2026-01-01T00:00:00.000Z';
      if (key === '@majestic_session_count') return '5';
      return null;
    });
    mockStorage.setItem.mockResolvedValue(undefined);

    (global.fetch as jest.Mock)
      .mockResolvedValueOnce({ ok: true, status: 200 })  // INSERT (conflict ignored)
      .mockResolvedValueOnce({ ok: true, status: 200 }); // PATCH

    await AnonymousUserService.runBootstrap();

    // PATCH should use the existing userId
    const patchCall = (global.fetch as jest.Mock).mock.calls[1];
    expect(patchCall[0]).toContain(`id=eq.${GENERATED_UUID}`);
    expect(patchCall[1].method).toBe('PATCH');
    const patchBody = JSON.parse(patchCall[1].body);
    expect(patchBody.session_count).toBe(6);
  });
});
