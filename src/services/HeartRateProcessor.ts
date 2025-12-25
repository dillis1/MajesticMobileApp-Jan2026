/**
 * Heart Rate Processor
 * Handles HR time series processing with quality filtering and artifact removal
 */

import {
  HeartRateSample,
  QualityFilterConfig,
  ArtifactDetectionResult,
  OHRLagCompensation,
  DriftCheckResult,
  DEFAULT_TRAINING_LOAD_CONFIG,
} from '../types/trainingLoad';

export class HeartRateProcessor {
  private config: QualityFilterConfig;

  constructor(config?: Partial<QualityFilterConfig>) {
    this.config = {
      ...DEFAULT_TRAINING_LOAD_CONFIG.qualityFilter,
      ...config,
    };
  }

  /**
   * Process heart rate samples with quality filtering and artifact removal
   */
  processHeartRateSamples(samples: HeartRateSample[]): ArtifactDetectionResult {
    if (!samples || samples.length === 0) {
      return {
        cleanSamples: [],
        filteredCount: 0,
        spikesDetected: 0,
        driftDetected: false,
        qualityScore: 0,
      };
    }

    // Step 1: Filter by confidence
    const confidenceFiltered = this.filterByConfidence(samples);

    // Step 2: Apply median filter
    const medianFiltered = this.applyMedianFilter(confidenceFiltered);

    // Step 3: Remove spikes
    const spikeResult = this.removeSpikes(medianFiltered);

    // Step 4: Check for drift
    const driftResult = this.checkForDrift(spikeResult.cleanSamples);

    // Step 5: Calculate delta times
    const samplesWithDelta = this.calculateDeltaTimes(spikeResult.cleanSamples);

    // Calculate quality score
    const qualityScore = this.calculateQualityScore(
      samples.length,
      samplesWithDelta.length,
      spikeResult.spikesDetected,
      driftResult.driftDetected
    );

    return {
      cleanSamples: samplesWithDelta,
      filteredCount: samples.length - samplesWithDelta.length,
      spikesDetected: spikeResult.spikesDetected,
      driftDetected: driftResult.driftDetected,
      qualityScore,
    };
  }

  /**
   * Filter samples by confidence threshold
   */
  private filterByConfidence(samples: HeartRateSample[]): HeartRateSample[] {
    return samples.filter(sample => {
      // If no confidence provided, assume good quality
      if (sample.confidence === undefined) return true;
      return sample.confidence >= this.config.minConfidence;
    });
  }

  /**
   * Apply median filter to smooth HR data
   */
  private applyMedianFilter(samples: HeartRateSample[]): HeartRateSample[] {
    if (samples.length < this.config.medianFilterWindow) {
      return samples;
    }

    const halfWindow = Math.floor(this.config.medianFilterWindow / 2);
    const filtered: HeartRateSample[] = [];

    for (let i = 0; i < samples.length; i++) {
      const start = Math.max(0, i - halfWindow);
      const end = Math.min(samples.length, i + halfWindow + 1);
      const window = samples.slice(start, end);
      
      const values = window.map(s => s.value).sort((a, b) => a - b);
      const median = values[Math.floor(values.length / 2)];

      filtered.push({
        ...samples[i],
        value: median,
      });
    }

    return filtered;
  }

  /**
   * Remove isolated spikes in HR data
   */
  private removeSpikes(samples: HeartRateSample[]): {
    cleanSamples: HeartRateSample[];
    spikesDetected: number;
  } {
    if (samples.length < 3) {
      return { cleanSamples: samples, spikesDetected: 0 };
    }

    const cleanSamples: HeartRateSample[] = [];
    let spikesDetected = 0;
    let spikeStart = -1;

    for (let i = 0; i < samples.length; i++) {
      const current = samples[i];
      const prev = i > 0 ? samples[i - 1] : null;
      const next = i < samples.length - 1 ? samples[i + 1] : null;

      // Check if current sample is a spike
      const isSpike = this.isSpikePoint(current, prev, next);

      if (isSpike) {
        if (spikeStart === -1) {
          spikeStart = i;
        }
      } else {
        // Check if we were in a spike
        if (spikeStart !== -1) {
          const spikeDuration = this.calculateSpikeDuration(samples, spikeStart, i - 1);
          
          // If spike is too short, remove it
          if (spikeDuration < this.config.spikeMinDuration) {
            spikesDetected++;
            // Don't add the spike samples
          } else {
            // Spike is long enough, keep it
            for (let j = spikeStart; j < i; j++) {
              cleanSamples.push(samples[j]);
            }
          }
          spikeStart = -1;
        }
        cleanSamples.push(current);
      }
    }

    // Handle trailing spike
    if (spikeStart !== -1) {
      const spikeDuration = this.calculateSpikeDuration(samples, spikeStart, samples.length - 1);
      if (spikeDuration >= this.config.spikeMinDuration) {
        for (let j = spikeStart; j < samples.length; j++) {
          cleanSamples.push(samples[j]);
        }
      } else {
        spikesDetected++;
      }
    }

    return { cleanSamples, spikesDetected };
  }

  /**
   * Check if a point is a spike
   */
  private isSpikePoint(
    current: HeartRateSample,
    prev: HeartRateSample | null,
    next: HeartRateSample | null
  ): boolean {
    if (!prev || !next) return false;

    const changeToPrev = Math.abs(current.value - prev.value);
    const changeToNext = Math.abs(current.value - next.value);
    const changeAcross = Math.abs(next.value - prev.value);

    // Spike if current is far from both neighbors but neighbors are close
    return (
      changeToPrev > this.config.spikeThreshold &&
      changeToNext > this.config.spikeThreshold &&
      changeAcross < this.config.spikeThreshold / 2
    );
  }

  /**
   * Calculate spike duration in seconds
   */
  private calculateSpikeDuration(
    samples: HeartRateSample[],
    start: number,
    end: number
  ): number {
    if (start >= end) return 0;
    
    const startTime = new Date(samples[start].timestamp).getTime();
    const endTime = new Date(samples[end].timestamp).getTime();
    
    return (endTime - startTime) / 1000;
  }

  /**
   * Check for HR drift during stable conditions
   */
  checkForDrift(samples: HeartRateSample[]): DriftCheckResult {
    if (samples.length < 20) {
      return {
        driftDetected: false,
        driftRate: 0,
        taperFactor: 1.0,
      };
    }

    // Look for 20-minute windows with significant HR rise
    const windowSize = 20; // minutes
    const driftThreshold = 8; // bpm

    // Calculate drift rate using linear regression
    const times = samples.map((s, i) => i);
    const values = samples.map(s => s.value);
    
    const { slope } = this.linearRegression(times, values);
    
    // Convert slope to bpm per minute
    const avgSampleInterval = this.calculateAverageSampleInterval(samples);
    const driftRate = slope * (60 / avgSampleInterval);

    // Check if drift exceeds threshold
    const driftDetected = Math.abs(driftRate) > (driftThreshold / windowSize);

    // Apply taper factor if drift detected
    const taperFactor = driftDetected ? 0.8 : 1.0;

    return {
      driftDetected,
      driftRate,
      taperFactor,
    };
  }

  /**
   * Apply OHR lag compensation for high-intensity intervals
   */
  applyOHRLagCompensation(
    samples: HeartRateSample[],
    paceChanges?: number[]
  ): OHRLagCompensation {
    if (!paceChanges || paceChanges.length === 0) {
      return {
        applied: false,
        compensationFactor: 1.0,
        affectedSamples: 0,
      };
    }

    let affectedSamples = 0;
    const compensationFactor = 1.15; // +15% for affected samples
    const maxCompensation = 0.05; // Cap total session boost at +5%

    // Identify intervals <60s with high pace change but muted HR response
    const compensatedSamples = samples.map((sample, i) => {
      if (i === 0) return sample;

      const paceChange = paceChanges[i] || 0;
      const hrChange = sample.value - samples[i - 1].value;

      // High pace change but low HR response
      if (Math.abs(paceChange) > 0.2 && hrChange < 5) {
        affectedSamples++;
        return {
          ...sample,
          value: sample.value * compensationFactor,
        };
      }

      return sample;
    });

    const applied = affectedSamples > 0;
    const actualCompensation = Math.min(
      (affectedSamples / samples.length) * (compensationFactor - 1),
      maxCompensation
    );

    return {
      applied,
      compensationFactor: 1 + actualCompensation,
      affectedSamples,
    };
  }

  /**
   * Calculate delta times between samples
   */
  private calculateDeltaTimes(samples: HeartRateSample[]): HeartRateSample[] {
    // Guard against null/undefined/empty
    if (!samples || samples.length === 0) {
      return [];
    }

    // Sort samples by timestamp (oldest first) to ensure positive deltaTime
    // HealthKit may return samples in descending order
    const sortedSamples = [...samples].sort((a, b) => {
      const timeA = new Date(a.timestamp).getTime();
      const timeB = new Date(b.timestamp).getTime();
      // Handle invalid timestamps
      if (isNaN(timeA) && isNaN(timeB)) return 0;
      if (isNaN(timeA)) return 1;  // Invalid goes to end
      if (isNaN(timeB)) return -1;
      return timeA - timeB;
    });

    return sortedSamples.map((sample, i) => {
      if (i === 0) {
        return { ...sample, deltaTime: 0 };
      }

      const prevTime = new Date(sortedSamples[i - 1].timestamp).getTime();
      const currentTime = new Date(sample.timestamp).getTime();
      const deltaTime = (currentTime - prevTime) / 1000; // Convert to seconds

      return { ...sample, deltaTime };
    });
  }

  /**
   * Calculate average sample interval in seconds
   */
  private calculateAverageSampleInterval(samples: HeartRateSample[]): number {
    if (samples.length < 2) return 5; // Default to 5 seconds

    const firstTime = new Date(samples[0].timestamp).getTime();
    const lastTime = new Date(samples[samples.length - 1].timestamp).getTime();
    const totalTime = (lastTime - firstTime) / 1000;

    return totalTime / (samples.length - 1);
  }

  /**
   * Calculate quality score based on filtering results
   */
  private calculateQualityScore(
    originalCount: number,
    cleanCount: number,
    spikesDetected: number,
    driftDetected: boolean
  ): number {
    if (originalCount === 0) return 0;

    // Base score from retention rate
    const retentionRate = cleanCount / originalCount;
    let score = retentionRate;

    // Penalize for spikes
    const spikePenalty = Math.min(spikesDetected * 0.05, 0.2);
    score -= spikePenalty;

    // Penalize for drift
    if (driftDetected) {
      score -= 0.1;
    }

    return Math.max(0, Math.min(1, score));
  }

  /**
   * Linear regression helper
   */
  private linearRegression(x: number[], y: number[]): { slope: number; intercept: number } {
    const n = x.length;
    const sumX = x.reduce((a, b) => a + b, 0);
    const sumY = y.reduce((a, b) => a + b, 0);
    const sumXY = x.reduce((sum, xi, i) => sum + xi * y[i], 0);
    const sumXX = x.reduce((sum, xi) => sum + xi * xi, 0);

    const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
    const intercept = (sumY - slope * sumX) / n;

    return { slope, intercept };
  }

  /**
   * Validate heart rate value
   */
  static isValidHeartRate(hr: number): boolean {
    return hr >= 30 && hr <= 220;
  }

  /**
   * Calculate %HRR (Heart Rate Reserve)
   */
  static calculateHRR(hr: number, hrRest: number, hrMax: number): number {
    const hrr = (hr - hrRest) / (hrMax - hrRest);
    return Math.max(0, Math.min(1, hrr));
  }

  /**
   * Calculate %HRmax
   */
  static calculateHRMaxPct(hr: number, hrMax: number): number {
    return Math.max(0, Math.min(1, hr / hrMax));
  }
}

