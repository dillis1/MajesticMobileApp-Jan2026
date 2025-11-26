import { 
  SleepScoreData, 
  SleepScoreComponents, 
  SleepStageData, 
  SleepFragmentationData, 
  SleepTimingData, 
  SleepRestorationData, 
  SleepOptionalModifiers 
} from '../types/health';

export class SleepScoreService {
  /**
   * Calculate Sleep Score using the Majestic formula
   * SleepScore = clamp(0.375·Duration + 0.15·Efficiency + 0.125·Restfulness + 
   *                    0.10·StageBalance + 0.175·Timing + 0.20·Restoration, 0, 100)
   */
  static calculateSleepScore(data: SleepScoreData): SleepScoreComponents {
    const duration = this.calculateDuration(data.stages, data.durationBaseline);
    const efficiency = this.calculateEfficiency(data.stages);
    const restfulness = this.calculateRestfulness(data.fragmentation);
    const stageBalance = this.calculateStageBalance(data.stages);
    const timing = this.calculateTiming(data.timing, data.bedtimeHistory);
    const restoration = this.calculateRestoration(data.restoration);
    const modifiers = this.calculateModifiers(data.modifiers);

    const final = Math.max(0, Math.min(100, 
      0.375 * duration +
      0.15 * efficiency +
      0.125 * restfulness +
      0.10 * stageBalance +
      0.175 * timing +
      0.20 * restoration +
      (modifiers || 0)
    ));

    // Round final score to nearest tenth (1 decimal place)
    const finalRounded = Math.round(final * 10) / 10;

    return {
      duration,
      efficiency,
      restfulness,
      stageBalance,
      timing,
      restoration,
      modifiers,
      final: finalRounded
    };
  }

  /**
   * Provide a zeroed-out SleepScoreComponents object for missing data scenarios
   */
  static createEmptyComponents(): SleepScoreComponents {
    return {
      duration: 0,
      efficiency: 0,
      restfulness: 0,
      stageBalance: 0,
      timing: 0,
      restoration: 0,
      modifiers: 0,
      final: 0,
    };
  }

  /**
   * Duration (37.5%): Total asleep vs baseline need (7.0-8.5 hrs)
   * Neutral = 75 points at baseline need
   */
  private static calculateDuration(stages: SleepStageData, baseline?: number): number {
    const totalAsleep = stages.asleepCore + stages.asleepDeep + stages.asleepREM;
    const durationHours = totalAsleep / 60;
    
    // Use baseline or default range
    const targetDuration = baseline || 7.75; // Default to middle of 7.0-8.5 range
    
    // Score based on deviation from target
    const deviation = Math.abs(durationHours - targetDuration);
    
    if (deviation <= 0.5) return 100; // Within 30 minutes
    if (deviation <= 1.0) return 85;  // Within 1 hour
    if (deviation <= 1.5) return 70; // Within 1.5 hours
    if (deviation <= 2.0) return 50;  // Within 2 hours
    return 25; // More than 2 hours off
  }

  /**
   * Efficiency (15%): asleep / inBed
   * Linear map: ≥90% = 100, 85% = 75, <80% = 50
   */
  private static calculateEfficiency(stages: SleepStageData): number {
    if (stages.inBed === 0) return 0;
    
    const efficiency = (stages.asleepCore + stages.asleepDeep + stages.asleepREM) / stages.inBed;
    const efficiencyPercent = efficiency * 100;
    
    if (efficiencyPercent >= 90) return 100;
    if (efficiencyPercent >= 85) return 75;
    if (efficiencyPercent >= 80) return 50;
    return Math.max(0, efficiencyPercent * 0.625); // Linear scaling below 80%
  }

  /**
   * Restfulness (12.5%): Based on wake fragmentation
   * Piecewise penalty: mild (-5), moderate (-10), severe (-20)
   */
  private static calculateRestfulness(fragmentation: SleepFragmentationData): number {
    const wakeTimePercent = (fragmentation.totalWakeTime / (fragmentation.totalWakeTime + 
      fragmentation.awakenings * 5)) * 100; // Estimate total sleep time
    
    let penalty = 0;
    
    // Mild fragmentation: 1-2 awakenings, <5% wake time
    if (fragmentation.awakenings <= 2 && wakeTimePercent < 5) {
      penalty = -5;
    }
    // Moderate fragmentation: 3-4 awakenings, 5-10% wake time
    else if (fragmentation.awakenings <= 4 && wakeTimePercent <= 10) {
      penalty = -10;
    }
    // Severe fragmentation: >4 awakenings or >10% wake time
    else if (fragmentation.awakenings > 4 || wakeTimePercent > 10) {
      penalty = -20;
    }
    
    return Math.max(0, 100 + penalty);
  }

  /**
   * Stage Balance (10%): % REM + % Deep vs healthy targets
   * Targets: 20-25% REM, 15-20% Deep
   */
  private static calculateStageBalance(stages: SleepStageData): number {
    const totalAsleep = stages.asleepCore + stages.asleepDeep + stages.asleepREM;
    if (totalAsleep === 0) return 0;
    
    const remPercent = (stages.asleepREM / totalAsleep) * 100;
    const deepPercent = (stages.asleepDeep / totalAsleep) * 100;
    
    // Gaussian scoring for REM (target: 22.5%)
    const remScore = this.gaussianScore(remPercent, 22.5, 5);
    
    // Gaussian scoring for Deep (target: 17.5%)
    const deepScore = this.gaussianScore(deepPercent, 17.5, 3);
    
    return (remScore + deepScore) / 2;
  }

  /**
   * Timing (17.5%): Bedtime consistency vs personal chronotype
   * Score: 100 if ±30 min, 75 if ±60 min, 50 if >120 min
   */
  private static calculateTiming(timing: SleepTimingData, bedtimeHistory?: string[]): number {
    if (!bedtimeHistory || bedtimeHistory.length === 0) {
      // Use chronotype as baseline if no history
      const currentBedtime = this.parseTimeToMinutes(timing.bedtime);
      const chronotypeBedtime = this.parseTimeToMinutes(timing.chronotype);
      const deviation = Math.abs(currentBedtime - chronotypeBedtime);
      
      return this.scoreTimingDeviation(deviation);
    }
    
    // Calculate median bedtime from history
    const bedtimes = bedtimeHistory.map(time => this.parseTimeToMinutes(time));
    bedtimes.sort((a, b) => a - b);
    const medianBedtime = bedtimes[Math.floor(bedtimes.length / 2)];
    
    const currentBedtime = this.parseTimeToMinutes(timing.bedtime);
    const deviation = Math.abs(currentBedtime - medianBedtime);
    
    return this.scoreTimingDeviation(deviation);
  }

  /**
   * Restoration (20%): RHR_min + SDNN vs personal baselines
   * RHR_min: lower than baseline = better score (75 neutral)
   * SDNN: higher than baseline = better score (75 neutral)
   */
  private static calculateRestoration(restoration: SleepRestorationData): number {
    const rhrScore = this.scoreRHR(restoration.rhrMin, restoration.rhrBaseline);
    const sdnnScore = this.scoreSDNN(restoration.sdnn, restoration.sdnnBaseline);
    
    return (rhrScore + sdnnScore) / 2;
  }

  /**
   * Optional Modifiers (≤5% weight total)
   */
  private static calculateModifiers(modifiers?: SleepOptionalModifiers): number {
    if (!modifiers) return 0;
    
    let penalty = 0;
    
    // SpO₂ penalty: subtract 2-5 points if avg <94%
    if (modifiers.spo2 && modifiers.spo2 < 94) {
      penalty += modifiers.spo2 < 90 ? -5 : -2;
    }
    
    // Respiration penalty: subtract 2-5 points if >20 bpm or <10 bpm
    if (modifiers.respiration) {
      if (modifiers.respiration > 20 || modifiers.respiration < 10) {
        penalty += modifiers.respiration > 25 || modifiers.respiration < 8 ? -5 : -2;
      }
    }
    
    // Wrist Temp penalty: subtract 5-10 points if >0.5°C above baseline
    if (modifiers.wristTemp && modifiers.wristTempBaseline) {
      const tempDiff = modifiers.wristTemp - modifiers.wristTempBaseline;
      if (tempDiff > 0.5) {
        penalty += tempDiff > 1.0 ? -10 : -5;
      }
    }
    
    return Math.max(-5, penalty); // Cap at -5% total weight
  }

  // Helper methods
  private static gaussianScore(value: number, target: number, sigma: number): number {
    const deviation = Math.abs(value - target);
    return Math.exp(-(deviation * deviation) / (2 * sigma * sigma)) * 100;
  }

  private static parseTimeToMinutes(timeString: string): number {
    const [hours, minutes] = timeString.split(':').map(Number);
    return hours * 60 + minutes;
  }

  private static scoreTimingDeviation(deviationMinutes: number): number {
    if (deviationMinutes <= 30) return 100;
    if (deviationMinutes <= 60) return 75;
    if (deviationMinutes <= 120) return 50;
    return 25;
  }

  private static scoreRHR(rhrMin: number, baseline: number): number {
    const improvement = baseline - rhrMin; // Lower RHR is better
    if (improvement >= 5) return 100;
    if (improvement >= 2) return 90;
    if (improvement >= 0) return 75;
    if (improvement >= -2) return 60;
    if (improvement >= -5) return 40;
    return 20;
  }

  private static scoreSDNN(sdnn: number, baseline: number): number {
    const improvement = sdnn - baseline; // Higher SDNN is better
    if (improvement >= 10) return 100;
    if (improvement >= 5) return 90;
    if (improvement >= 0) return 75;
    if (improvement >= -5) return 60;
    if (improvement >= -10) return 40;
    return 20;
  }

  /**
   * Generate sample sleep data for demonstration purposes
   */
  static generateSampleSleepData(): SleepScoreData {
    // Generate realistic sleep stage data (in minutes)
    const totalSleepMinutes = 7.5 * 60 + (Math.random() - 0.5) * 60; // 7-8 hours with variation
    const coreSleep = totalSleepMinutes * (0.55 + Math.random() * 0.1); // 55-65% core
    const deepSleep = totalSleepMinutes * (0.15 + Math.random() * 0.05); // 15-20% deep
    const remSleep = totalSleepMinutes * (0.20 + Math.random() * 0.05); // 20-25% REM
    const inBedTime = totalSleepMinutes + (Math.random() * 60); // 0-60 min in bed before/after sleep

    // Generate fragmentation data
    const awakenings = Math.floor(Math.random() * 5); // 0-4 awakenings
    const totalWakeTime = awakenings * (2 + Math.random() * 8); // 2-10 min per awakening

    // Generate timing data
    const bedtimes = ['22:30', '23:00', '23:30', '22:45', '23:15', '22:15'];
    const chronotypes = ['22:30', '23:00', '22:45', '23:15', '22:15', '22:45'];
    const bedtime = bedtimes[Math.floor(Math.random() * bedtimes.length)];
    const chronotype = chronotypes[Math.floor(Math.random() * chronotypes.length)];

    // Generate restoration data (HRV and RHR)
    const rhrMin = 45 + Math.random() * 10; // 45-55 bpm
    const rhrBaseline = 50 + Math.random() * 5; // 50-55 bpm baseline
    const sdnn = 30 + Math.random() * 20; // 30-50 ms
    const sdnnBaseline = 35 + Math.random() * 10; // 35-45 ms baseline

    // Generate optional modifiers
    const spo2 = 95 + Math.random() * 3; // 95-98%
    const respiration = 12 + Math.random() * 6; // 12-18 bpm
    const wristTemp = 36.5 + Math.random() * 0.5; // 36.5-37.0°C
    const wristTempBaseline = 36.7 + Math.random() * 0.3; // 36.7-37.0°C baseline

    return {
      stages: {
        asleepCore: Math.round(coreSleep),
        asleepDeep: Math.round(deepSleep),
        asleepREM: Math.round(remSleep),
        inBed: Math.round(inBedTime),
      },
      fragmentation: {
        awakenings,
        totalWakeTime: Math.round(totalWakeTime),
      },
      timing: {
        bedtime,
        chronotype,
      },
      restoration: {
        rhrMin,
        sdnn,
        rhrBaseline,
        sdnnBaseline,
      },
      modifiers: {
        spo2,
        respiration,
        wristTemp,
        wristTempBaseline,
      },
      durationBaseline: 7.75, // 7 hours 45 minutes
      bedtimeHistory: [bedtime, bedtime, bedtime], // Consistent bedtime history
    };
  }
}
