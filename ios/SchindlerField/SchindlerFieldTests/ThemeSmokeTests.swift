import Testing
@testable import SchindlerField

struct ThemeSmokeTests {
  @Test func minTapMeetsAccessibilityFloor() {
    #expect(SchindlerTheme.minTap == 44)
  }
}
