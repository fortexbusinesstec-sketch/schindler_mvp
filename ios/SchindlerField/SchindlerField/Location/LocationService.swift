import CoreLocation
import Foundation
import os

struct LocationFix: Sendable, Equatable {
  var latitude: Double
  var longitude: Double
  var accuracyMeters: Double?
  var capturedAt: Date

  func asStartLocation() -> StartLocation {
    .coordinates(
      latitude: latitude,
      longitude: longitude,
      accuracyMeters: accuracyMeters
    )
  }
}

enum LocationServiceError: Error, Equatable, Sendable {
  case permissionDenied
  case timedOut
  case servicesDisabled
  case unavailable(String)
}

protocol LocationProviding: AnyObject, Sendable {
  var servicesEnabled: Bool { get }
  var authorizationStatus: CLAuthorizationStatus { get }
  func requestWhenInUseAuthorization() async -> CLAuthorizationStatus
  func requestSingleLocation(timeout: Duration) async throws -> LocationFix
}

/// Captures a one-shot GPS fix for START/COMPLETE. On denial, timeout, or failure,
/// throws so the UI can collect `location_justification` — never invents coordinates.
final class LocationService: Sendable {
  static let defaultTimeout: Duration = .seconds(8)

  private let provider: any LocationProviding

  init(provider: (any LocationProviding)? = nil) {
    self.provider = provider ?? CoreLocationProvider()
  }

  func currentFix(timeout: Duration = LocationService.defaultTimeout) async throws -> LocationFix {
    guard provider.servicesEnabled else {
      throw LocationServiceError.servicesDisabled
    }

    var status = provider.authorizationStatus
    switch status {
    case .notDetermined:
      status = await provider.requestWhenInUseAuthorization()
    case .authorizedAlways, .authorizedWhenInUse:
      break
    case .denied, .restricted:
      throw LocationServiceError.permissionDenied
    @unknown default:
      throw LocationServiceError.permissionDenied
    }

    switch status {
    case .authorizedAlways, .authorizedWhenInUse:
      break
    case .denied, .restricted, .notDetermined:
      throw LocationServiceError.permissionDenied
    @unknown default:
      throw LocationServiceError.permissionDenied
    }

    do {
      return try await provider.requestSingleLocation(timeout: timeout)
    } catch let error as LocationServiceError {
      throw error
    } catch {
      throw LocationServiceError.unavailable(error.localizedDescription)
    }
  }
}

final class CoreLocationProvider: NSObject, LocationProviding, CLLocationManagerDelegate, @unchecked Sendable {
  private struct Continuations {
    var authorization: CheckedContinuation<CLAuthorizationStatus, Never>?
    var location: CheckedContinuation<LocationFix, Error>?
    var timeoutTask: Task<Void, Never>?
  }

  private let manager = CLLocationManager()
  private let continuations = OSAllocatedUnfairLock(initialState: Continuations())

  override init() {
    super.init()
    manager.delegate = self
    manager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
  }

  var servicesEnabled: Bool {
    CLLocationManager.locationServicesEnabled()
  }

  var authorizationStatus: CLAuthorizationStatus {
    manager.authorizationStatus
  }

  func requestWhenInUseAuthorization() async -> CLAuthorizationStatus {
    let current = manager.authorizationStatus
    if current != .notDetermined {
      return current
    }
    return await withCheckedContinuation { continuation in
      continuations.withLock { $0.authorization = continuation }
      manager.requestWhenInUseAuthorization()
    }
  }

  func requestSingleLocation(timeout: Duration) async throws -> LocationFix {
    try await withCheckedThrowingContinuation { continuation in
      continuations.withLock { $0.location = continuation }
      let timeoutTask = Task { [weak self] in
        try? await Task.sleep(for: timeout)
        guard let self else { return }
        let pending = self.continuations.withLock { state -> CheckedContinuation<LocationFix, Error>? in
          let pending = state.location
          state.location = nil
          state.timeoutTask = nil
          return pending
        }
        guard let pending else { return }
        self.manager.stopUpdatingLocation()
        pending.resume(throwing: LocationServiceError.timedOut)
      }
      continuations.withLock { $0.timeoutTask = timeoutTask }
      manager.requestLocation()
    }
  }

  func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
    let status = manager.authorizationStatus
    guard status != .notDetermined else { return }
    let continuation = continuations.withLock { state -> CheckedContinuation<CLAuthorizationStatus, Never>? in
      let pending = state.authorization
      state.authorization = nil
      return pending
    }
    continuation?.resume(returning: status)
  }

  func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
    guard let location = locations.last else { return }
    let continuation = continuations.withLock { state -> CheckedContinuation<LocationFix, Error>? in
      let pending = state.location
      state.location = nil
      state.timeoutTask?.cancel()
      state.timeoutTask = nil
      return pending
    }
    guard let continuation else { return }
    manager.stopUpdatingLocation()
    let accuracy = location.horizontalAccuracy >= 0 ? location.horizontalAccuracy : nil
    continuation.resume(
      returning: LocationFix(
        latitude: location.coordinate.latitude,
        longitude: location.coordinate.longitude,
        accuracyMeters: accuracy,
        capturedAt: location.timestamp
      )
    )
  }

  func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
    let continuation = continuations.withLock { state -> CheckedContinuation<LocationFix, Error>? in
      let pending = state.location
      state.location = nil
      state.timeoutTask?.cancel()
      state.timeoutTask = nil
      return pending
    }
    guard let continuation else { return }
    manager.stopUpdatingLocation()
    if let clError = error as? CLError, clError.code == .denied {
      continuation.resume(throwing: LocationServiceError.permissionDenied)
    } else {
      continuation.resume(throwing: LocationServiceError.unavailable(error.localizedDescription))
    }
  }
}
