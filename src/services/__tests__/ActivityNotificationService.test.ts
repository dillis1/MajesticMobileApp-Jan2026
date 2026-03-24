import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn(),
  setItem: jest.fn(),
}));

jest.mock('@notifee/react-native', () => ({
  __esModule: true,
  default: {
    getNotificationSettings: jest.fn(),
    createTriggerNotification: jest.fn(),
  },
  AuthorizationStatus: { AUTHORIZED: 1, DENIED: 0 },
  TriggerType: { TIMESTAMP: 0 },
}));

jest.mock('../WorkoutDataFetcher', () => ({
  WorkoutDataFetcher: {
    fetchWorkouts: jest.fn().mockResolvedValue([
      { type: 'walking', duration: 30 },
    ]),
  },
}));

import notifee from '@notifee/react-native';
import { ActivityNotificationService } from '../ActivityNotificationService';

const mockStorage = AsyncStorage as jest.Mocked<typeof AsyncStorage>;
const mockNotifee = notifee as jest.Mocked<typeof notifee>;

const PREFS_KEY = '@activity_notification_prefs';
const SENDS_KEY = '@activity_notification_sends';

function todayStr() {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

describe('ActivityNotificationService.evaluateAndSchedule', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  function setClockToMorningWindow() {
    jest.setSystemTime(new Date('2026-02-24T09:00:00'));
  }

  function setClockOutsideWindows() {
    jest.setSystemTime(new Date('2026-02-24T15:30:00'));
  }

  const pace = { timeNormalizedPct: 60, projectedCal: null, hoursRemaining: 8, baseline: 400 };
  const highPace = { timeNormalizedPct: 95, projectedCal: null, hoursRemaining: 8, baseline: 400 };

  function mockPrefsEnabled() {
    mockStorage.getItem.mockImplementation(async (key: string) => {
      if (key === PREFS_KEY) return JSON.stringify({ masterOn: true, morningOn: true, middayOn: true, eveningOn: true });
      if (key === SENDS_KEY) return JSON.stringify({ date: todayStr(), morningSent: false, middaySent: false, eveningSent: false, lastEvaluatedAt: 0 });
      return null;
    });
  }

  it('schedules notification when inside morning window with low pace', async () => {
    setClockToMorningWindow();
    mockPrefsEnabled();
    mockNotifee.getNotificationSettings.mockResolvedValue({
      authorizationStatus: 1, // AUTHORIZED
    } as any);
    mockNotifee.createTriggerNotification.mockResolvedValue('notif-id');

    await ActivityNotificationService.evaluateAndSchedule(pace, 200, 45);

    expect(mockNotifee.createTriggerNotification).toHaveBeenCalledTimes(1);
    const [notification] = mockNotifee.createTriggerNotification.mock.calls[0];
    expect(notification.title).toBe('Majestic');
    expect(typeof notification.body).toBe('string');
    expect(notification.body!.length).toBeGreaterThan(0);

    // Verify send record was updated
    expect(mockStorage.setItem).toHaveBeenCalledWith(
      SENDS_KEY,
      expect.stringContaining('"morningSent":true'),
    );
  });

  it('does not schedule when pace >= 90%', async () => {
    setClockToMorningWindow();
    mockPrefsEnabled();
    mockNotifee.getNotificationSettings.mockResolvedValue({
      authorizationStatus: 1,
    } as any);

    await ActivityNotificationService.evaluateAndSchedule(highPace, 380, 10);

    expect(mockNotifee.createTriggerNotification).not.toHaveBeenCalled();
  });

  it('does not schedule when outside all time windows', async () => {
    setClockOutsideWindows();
    mockPrefsEnabled();

    await ActivityNotificationService.evaluateAndSchedule(pace, 200, 45);

    expect(mockNotifee.createTriggerNotification).not.toHaveBeenCalled();
    // No async work should have happened (no prefs/sends loaded)
    expect(mockStorage.getItem).not.toHaveBeenCalled();
  });
});
