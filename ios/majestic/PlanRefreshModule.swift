/**
 * Plan refresh lock + BG task. Single-flight lock with runId; BG task runs JS aggregation via event.
 */

import Foundation
import React
import BackgroundTasks
import HealthKit

private let kPlanRefreshTaskId = "com.majestic.plan.refresh"
private let kUserDefaultsPrefix = "majestic_plan_refresh_"
private let kKeyInflight = kUserDefaultsPrefix + "inflight"
private let kKeyStartedAt = kUserDefaultsPrefix + "started_at"
private let kKeySource = kUserDefaultsPrefix + "source"
private let kKeyRunId = kUserDefaultsPrefix + "run_id"
private let kKeyDirty = kUserDefaultsPrefix + "dirty"
private let kKeyLastBgRunAt = kUserDefaultsPrefix + "last_bg_run_at"
private let kKeyLastScheduleAt = kUserDefaultsPrefix + "last_schedule_at"

private let kMinBgRunIntervalSeconds: TimeInterval = 30 * 60  // 30 min
private let kInflightTimeoutSeconds: TimeInterval = 15 * 60  // 15 min

private func now() -> TimeInterval { Date().timeIntervalSince1970 }

@objc(PlanRefreshModule)
class PlanRefreshModule: RCTEventEmitter {

  private var healthStore: HKHealthStore?
  private var pendingTask: BGTask?
  private var currentRunId: String?

  override init() {
    super.init()
    if HKHealthStore.isHealthDataAvailable() {
      healthStore = HKHealthStore()
      registerPlanObservers()
    }
    registerBGTask()
  }

  /// Register Plan observers (workouts, HR, steps). Does not request authorization — app does that once in onboarding.
  private func registerPlanObservers() {
    guard let store = healthStore else { return }
    enableBackgroundDeliveryIfNeeded()
    setupObserverQueries()
  }

  /// Call from JS after the single onboarding permission request so observers are active for first-time users. Safe to call multiple times.
  @objc func registerPlanObserversIfNeeded() {
    guard HKHealthStore.isHealthDataAvailable(), healthStore != nil else { return }
    registerPlanObservers()
  }

  private func enableBackgroundDeliveryIfNeeded() {
    guard let store = healthStore else { return }
    let types: [(HKSampleType, HKUpdateFrequency)] = [
      (HKObjectType.workoutType(), .immediate),
      (HKQuantityType.quantityType(forIdentifier: .heartRate)!, .immediate),
      (HKQuantityType.quantityType(forIdentifier: .stepCount)!, .daily),
    ]
    for (type, frequency) in types {
      store.enableBackgroundDelivery(for: type, frequency: frequency) { _, _ in }
    }
  }

  private func setupObserverQueries() {
    guard let store = healthStore else { return }
    let handler: (HKObserverQuery, @escaping HKObserverQueryCompletionHandler, Error?) -> Void = { [weak self] _, completion, _ in
      self?.markPlanDirty()
      completion()
    }
    let workoutType = HKObjectType.workoutType()
    let q1 = HKObserverQuery(sampleType: workoutType, predicate: nil, updateHandler: handler)
    store.execute(q1)
    if let hrType = HKObjectType.quantityType(forIdentifier: .heartRate) {
      let q2 = HKObserverQuery(sampleType: hrType, predicate: nil, updateHandler: handler)
      store.execute(q2)
    }
    if let stepsType = HKObjectType.quantityType(forIdentifier: .stepCount) {
      let q3 = HKObserverQuery(sampleType: stepsType, predicate: nil, updateHandler: handler)
      store.execute(q3)
    }
  }

  override static func requiresMainQueueSetup() -> Bool { false }

  override func supportedEvents() -> [String]! {
    ["RunPlanAggregation"]
  }

  override func startObserving() {}
  override func stopObserving() {}

  // MARK: - Lock (tryBeginPlanRefresh / endPlanRefresh)

  @objc func tryBeginPlanRefresh(_ source: String, callback: @escaping RCTResponseSenderBlock) {
    let defaults = UserDefaults.standard
    let inflight = defaults.bool(forKey: kKeyInflight)
    let startedAt = defaults.double(forKey: kKeyStartedAt)
    if startedAt > 0 && (now() - startedAt) > kInflightTimeoutSeconds {
      clearLockState(defaults)
    }
    if inflight && (now() - startedAt) <= kInflightTimeoutSeconds {
      callback([false, NSNull()])
      return
    }
    let runId = UUID().uuidString
    defaults.set(true, forKey: kKeyInflight)
    defaults.set(now(), forKey: kKeyStartedAt)
    defaults.set(source, forKey: kKeySource)
    defaults.set(runId, forKey: kKeyRunId)
    defaults.synchronize()
    callback([true, runId])
  }

  @objc func endPlanRefresh(_ success: Bool, runId: String) {
    let defaults = UserDefaults.standard
    let current = defaults.string(forKey: kKeyRunId)
    if current != runId { return }
    if success {
      defaults.set(false, forKey: kKeyDirty)
      defaults.set(now(), forKey: kKeyLastBgRunAt)
    }
    clearLockState(defaults)
    defaults.synchronize()
    if pendingTask != nil && currentRunId == runId {
      pendingTask?.setTaskCompleted(success: success)
      pendingTask = nil
      currentRunId = nil
    }
  }

  private func clearLockState(_ defaults: UserDefaults) {
    defaults.removeObject(forKey: kKeyInflight)
    defaults.removeObject(forKey: kKeyStartedAt)
    defaults.removeObject(forKey: kKeySource)
    defaults.removeObject(forKey: kKeyRunId)
    defaults.synchronize()
  }

  // MARK: - BG task

  private func registerBGTask() {
    BGTaskScheduler.shared.register(
      forTaskWithIdentifier: kPlanRefreshTaskId,
      using: nil
    ) { [weak self] task in
      self?.handleBGTask(task as! BGProcessingTask)
    }
  }

  private func handleBGTask(_ task: BGProcessingTask) {
    let defaults = UserDefaults.standard
    let result = tryBeginPlanRefreshSync()
    guard result.ok, let runId = result.runId else {
      task.setTaskCompleted(success: false)
      return
    }
    currentRunId = runId
    pendingTask = task

    let expirationHandler = { [weak self] in
      guard let self = self else { return }
      self.endPlanRefresh(false, runId: runId)
      self.pendingTask?.setTaskCompleted(success: false)
      self.pendingTask = nil
      self.currentRunId = nil
    }
    task.expirationHandler = expirationHandler

    if shouldSkipAggregation(defaults) {
      endPlanRefresh(true, runId: runId)
      task.setTaskCompleted(success: true)
      pendingTask = nil
      currentRunId = nil
      return
    }

    sendEvent(withName: "RunPlanAggregation", body: ["runId": runId])
  }

  private func tryBeginPlanRefreshSync() -> (ok: Bool, runId: String?) {
    let defaults = UserDefaults.standard
    let inflight = defaults.bool(forKey: kKeyInflight)
    let startedAt = defaults.double(forKey: kKeyStartedAt)
    if startedAt > 0 && (now() - startedAt) > kInflightTimeoutSeconds {
      clearLockState(defaults)
    }
    if inflight && (now() - startedAt) <= kInflightTimeoutSeconds {
      return (false, nil)
    }
    let runId = UUID().uuidString
    defaults.set(true, forKey: kKeyInflight)
    defaults.set(now(), forKey: kKeyStartedAt)
    defaults.set("bg", forKey: kKeySource)
    defaults.set(runId, forKey: kKeyRunId)
    defaults.synchronize()
    return (true, runId)
  }

  private func shouldSkipAggregation(_ defaults: UserDefaults) -> Bool {
    let dirty = defaults.bool(forKey: kKeyDirty)
    if dirty { return false }
    let lastRun = defaults.double(forKey: kKeyLastBgRunAt)
    if lastRun <= 0 { return false }
    if (now() - lastRun) < kMinBgRunIntervalSeconds { return false }
    let cal = Calendar.current
    let runDay = cal.component(.day, from: Date(timeIntervalSince1970: lastRun))
    let runMonth = cal.component(.month, from: Date(timeIntervalSince1970: lastRun))
    let runYear = cal.component(.year, from: Date(timeIntervalSince1970: lastRun))
    let nowDay = cal.component(.day, from: Date())
    let nowMonth = cal.component(.month, from: Date())
    let nowYear = cal.component(.year, from: Date())
    if runYear != nowYear || runMonth != nowMonth || runDay != nowDay { return false }
    return true
  }

  // MARK: - Schedule (called from observer or app)

  @objc func schedulePlanRefresh() {
    let defaults = UserDefaults.standard
    if defaults.bool(forKey: kKeyInflight) { return }
    let lastSchedule = defaults.double(forKey: kKeyLastScheduleAt)
    if lastSchedule > 0 && (now() - lastSchedule) < 60 { return }
    defaults.set(true, forKey: kKeyDirty)
    defaults.set(now(), forKey: kKeyLastScheduleAt)
    defaults.synchronize()

    let request = BGProcessingTaskRequest(identifier: kPlanRefreshTaskId)
    request.requiresNetworkConnectivity = false
    request.requiresExternalPower = false
    do {
      try BGTaskScheduler.shared.submit(request)
    } catch {
      // ignore
    }
  }

  @objc func markPlanDirty() {
    UserDefaults.standard.set(true, forKey: kKeyDirty)
    UserDefaults.standard.synchronize()
    schedulePlanRefresh()
  }
}
