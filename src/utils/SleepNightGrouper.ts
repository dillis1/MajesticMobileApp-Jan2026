/**
 * Centralized Sleep Night Grouping Utility
 * 
 * Groups sleep samples into "nights" consistently across all services.
 * A "night" is defined as a sleep period that starts in the evening/night
 * and ends the next morning. Sleep samples are grouped based on when the
 * primary sleep period starts, not by calendar date.
 */

export interface SleepSample {
  startDate: string | Date;
  endDate: string | Date;
  value: string | number;
}

export interface NightGroup {
  date: string; // Primary date for this night (YYYY-MM-DD format)
  samples: SleepSample[]; // All sleep samples belonging to this night
  sleepStart: Date; // Earliest start time across all samples
  sleepEnd: Date; // Latest end time across all samples
}

/**
 * Format a date as YYYY-MM-DD using LOCAL timezone (not UTC)
 */
function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = (date.getMonth() + 1).toString().padStart(2, '0');
  const day = date.getDate().toString().padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Get the primary date for a sleep night based on sleep start time
 * Sleep nights that start after 6 PM are considered to belong to the next calendar day
 * (i.e., sleep starting at 11 PM on Jan 15 belongs to "Jan 16" night)
 */
function getNightDate(sleepStart: Date): string {
  const hour = sleepStart.getHours();
  
  // If sleep starts after 6 PM (18:00), assign it to the next calendar day
  // This is the standard way to assign sleep nights
  if (hour >= 18) {
    const nextDay = new Date(sleepStart);
    nextDay.setDate(nextDay.getDate() + 1);
    return formatLocalDate(nextDay);
  }
  
  // Otherwise, assign to the current calendar day
  return formatLocalDate(sleepStart);
}

/**
 * Group sleep samples into nights consistently
 * 
 * This function:
 * 1. Identifies the primary sleep period for each night (earliest start to latest end)
 * 2. Groups all sleep samples that belong to the same sleep period
 * 3. Assigns each night to a calendar date based on when sleep starts
 * 
 * @param samples Array of sleep samples from HealthKit
 * @returns Map of date string to NightGroup
 */
export function groupSleepSamplesIntoNights(samples: SleepSample[]): Map<string, NightGroup> {
  const nightsMap = new Map<string, NightGroup>();
  
  if (!samples || samples.length === 0) {
    return nightsMap;
  }
  
  // Filter valid samples
  const validSamples = samples.filter(s => s.startDate && s.endDate);
  if (validSamples.length === 0) {
    return nightsMap;
  }
  
  // Sort samples by start time
  const sortedSamples = validSamples.sort((a, b) => {
    const startA = new Date(a.startDate).getTime();
    const startB = new Date(b.startDate).getTime();
    return startA - startB;
  });
  
  // Group samples that are part of the same sleep period
  // Sleep samples are considered part of the same night if they overlap or are close together (within 2 hours)
  const nightGroups: Array<{ samples: SleepSample[]; earliestStart: Date; latestEnd: Date }> = [];
  
  sortedSamples.forEach((sample) => {
    const start = new Date(sample.startDate);
    const end = new Date(sample.endDate);
    
    // Find if this sample belongs to an existing night group
    let addedToGroup = false;
    for (const group of nightGroups) {
      // Check if this sample overlaps with or is close to the group
      const timeSinceLastEnd = start.getTime() - group.latestEnd.getTime();
      const maxGapHours = 2 * 60 * 60 * 1000; // 2 hours in milliseconds
      
      // If sample starts within 2 hours of the last sample's end, it's part of the same night
      if (timeSinceLastEnd >= 0 && timeSinceLastEnd <= maxGapHours) {
        group.samples.push(sample);
        if (start < group.earliestStart) {
          group.earliestStart = start;
        }
        if (end > group.latestEnd) {
          group.latestEnd = end;
        }
        addedToGroup = true;
        break;
      }
      
      // Also check for overlap
      if (start <= group.latestEnd && end >= group.earliestStart) {
        group.samples.push(sample);
        if (start < group.earliestStart) {
          group.earliestStart = start;
        }
        if (end > group.latestEnd) {
          group.latestEnd = end;
        }
        addedToGroup = true;
        break;
      }
    }
    
    // If not added to any group, create a new one
    if (!addedToGroup) {
      nightGroups.push({
        samples: [sample],
        earliestStart: new Date(start),
        latestEnd: new Date(end),
      });
    }
  });
  
  // Assign each group to a night date - keep LONGEST group per date (primary sleep, not naps)
  nightGroups.forEach((group) => {
    const nightDate = getNightDate(group.earliestStart);
    const groupDuration = group.latestEnd.getTime() - group.earliestStart.getTime();
    
    if (nightsMap.has(nightDate)) {
      const existingNight = nightsMap.get(nightDate)!;
      const existingDuration = existingNight.sleepEnd.getTime() - existingNight.sleepStart.getTime();
      
      // Only replace if this group is longer (it's the primary sleep, not a nap)
      if (groupDuration > existingDuration) {
        nightsMap.set(nightDate, {
          date: nightDate,
          samples: [...group.samples],
          sleepStart: group.earliestStart,
          sleepEnd: group.latestEnd,
        });
      }
      // Otherwise, ignore this shorter group (it's likely a nap)
    } else {
      nightsMap.set(nightDate, {
        date: nightDate,
        samples: [...group.samples],
        sleepStart: group.earliestStart,
        sleepEnd: group.latestEnd,
      });
    }
  });
  
  return nightsMap;
}

/**
 * Get sleep samples for a specific date (night)
 * This is used by MajesticAgeHealthKitService to query for a specific night
 * 
 * @param allSamples All sleep samples from a date range query
 * @param targetDate Target date string (YYYY-MM-DD format)
 * @returns Sleep samples that belong to the night for the target date
 */
export function getSleepSamplesForNight(allSamples: SleepSample[], targetDate: string): SleepSample[] {
  const nightsMap = groupSleepSamplesIntoNights(allSamples);
  
  // The night for a given date is the night that was assigned to that date
  // (which may have started the previous evening)
  const night = nightsMap.get(targetDate);
  
  if (!night) {
    // Fallback: return samples that start or end on the target date
    const targetDateObj = new Date(targetDate);
    targetDateObj.setHours(0, 0, 0, 0);
    const nextDay = new Date(targetDateObj);
    nextDay.setDate(nextDay.getDate() + 1);
    
    return allSamples.filter(sample => {
      const start = new Date(sample.startDate);
      const end = new Date(sample.endDate);
      
      // Include if sample starts or ends on the target date
      return (start >= targetDateObj && start < nextDay) ||
             (end >= targetDateObj && end < nextDay);
    });
  }
  
  return night.samples;
}

