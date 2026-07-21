import CoreLocation
import Foundation
import Testing
@testable import SchindlerField

struct LocationServiceTests {
  @Test func currentFixReturnsCoordinatesWhenAuthorized() async throws {
    let provider = FakeLocationProvider()
    provider.servicesEnabled = true
    provider.authorizationStatus = .authorizedWhenInUse
    provider.fixResult = .success(
      LocationFix(
        latitude: 4.65,
        longitude: -74.05,
        accuracyMeters: 8,
        capturedAt: Date(timeIntervalSince1970: 1_700_000_000)
      )
    )
    let service = LocationService(provider: provider)

    let fix = try await service.currentFix(timeout: .milliseconds(200))

    #expect(fix.latitude == 4.65)
    #expect(fix.longitude == -74.05)
    #expect(fix.accuracyMeters == 8)
    #expect(fix.asStartLocation() == .coordinates(latitude: 4.65, longitude: -74.05, accuracyMeters: 8))
    #expect(provider.requestLocationCallCount == 1)
  }

  @Test func currentFixThrowsPermissionDeniedWithoutInventingCoordinates() async throws {
    let provider = FakeLocationProvider()
    provider.servicesEnabled = true
    provider.authorizationStatus = .denied
    let service = LocationService(provider: provider)

    do {
      _ = try await service.currentFix(timeout: .milliseconds(200))
      Issue.record("Expected permissionDenied")
    } catch let error as LocationServiceError {
      #expect(error == .permissionDenied)
    }
    #expect(provider.requestLocationCallCount == 0)
  }

  @Test func currentFixRequestsAuthorizationWhenNotDetermined() async throws {
    let provider = FakeLocationProvider()
    provider.servicesEnabled = true
    provider.authorizationStatus = .notDetermined
    provider.statusAfterRequest = .authorizedWhenInUse
    provider.fixResult = .success(
      LocationFix(latitude: 1, longitude: 2, accuracyMeters: 5, capturedAt: .now)
    )
    let service = LocationService(provider: provider)

    let fix = try await service.currentFix(timeout: .milliseconds(200))

    #expect(provider.authorizationRequestCount == 1)
    #expect(fix.latitude == 1)
    #expect(fix.longitude == 2)
  }

  @Test func currentFixThrowsTimedOut() async throws {
    let provider = FakeLocationProvider()
    provider.servicesEnabled = true
    provider.authorizationStatus = .authorizedWhenInUse
    provider.fixResult = .failure(.timedOut)
    let service = LocationService(provider: provider)

    do {
      _ = try await service.currentFix(timeout: .milliseconds(50))
      Issue.record("Expected timedOut")
    } catch let error as LocationServiceError {
      #expect(error == .timedOut)
    }
  }

  @Test func currentFixThrowsWhenServicesDisabled() async throws {
    let provider = FakeLocationProvider()
    provider.servicesEnabled = false
    let service = LocationService(provider: provider)

    do {
      _ = try await service.currentFix()
      Issue.record("Expected servicesDisabled")
    } catch let error as LocationServiceError {
      #expect(error == .servicesDisabled)
    }
    #expect(provider.requestLocationCallCount == 0)
  }
}

final class FakeLocationProvider: LocationProviding, @unchecked Sendable {
  var servicesEnabled = true
  var authorizationStatus: CLAuthorizationStatus = .notDetermined
  var statusAfterRequest: CLAuthorizationStatus = .authorizedWhenInUse
  var fixResult: Result<LocationFix, LocationServiceError> = .failure(.unavailable("unset"))
  private(set) var authorizationRequestCount = 0
  private(set) var requestLocationCallCount = 0

  func requestWhenInUseAuthorization() async -> CLAuthorizationStatus {
    authorizationRequestCount += 1
    authorizationStatus = statusAfterRequest
    return authorizationStatus
  }

  func requestSingleLocation(timeout: Duration) async throws -> LocationFix {
    requestLocationCallCount += 1
    _ = timeout
    return try fixResult.get()
  }
}
