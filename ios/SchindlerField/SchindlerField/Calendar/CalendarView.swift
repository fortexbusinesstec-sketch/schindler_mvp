import SwiftData
import SwiftUI

struct CalendarView: View {
  @Query private var orders: [LocalWorkOrder]
  @State private var mode: CalendarMode = .month
  @State private var visibleMonth: Date = Date()
  @State private var selectedDay: Date = Calendar.current.startOfDay(for: Date())

  private let calendar = Calendar.current

  var body: some View {
    NavigationStack {
      VStack(spacing: 0) {
        Picker("Vista", selection: $mode) {
          Text("Mes").tag(CalendarMode.month)
          Text("Semana").tag(CalendarMode.week)
        }
        .pickerStyle(.segmented)
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .accessibilityLabel("Vista de calendario")

        Group {
          switch mode {
          case .month:
            monthHeader
            monthGrid
          case .week:
            weekHeader
            weekList
          }
        }

        Divider()

        dayOrdersList
      }
      .background(SchindlerTheme.canvas.ignoresSafeArea())
      .navigationTitle("Calendario")
      .navigationBarTitleDisplayMode(.inline)
    }
  }

  private var monthHeader: some View {
    HStack {
      Button {
        shiftMonth(by: -1)
      } label: {
        Image(systemName: "chevron.left")
          .frame(minWidth: SchindlerTheme.minTap, minHeight: SchindlerTheme.minTap)
      }
      .accessibilityLabel("Mes anterior")

      Spacer()
      Text(monthTitle)
        .font(.headline)
        .accessibilityAddTraits(.isHeader)
      Spacer()

      Button {
        shiftMonth(by: 1)
      } label: {
        Image(systemName: "chevron.right")
          .frame(minWidth: SchindlerTheme.minTap, minHeight: SchindlerTheme.minTap)
      }
      .accessibilityLabel("Mes siguiente")
    }
    .padding(.horizontal, 8)
  }

  private var monthGrid: some View {
    let days = daysInMonthGrid()
    return LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 7), spacing: 8) {
      ForEach(Array(["L", "M", "X", "J", "V", "S", "D"].enumerated()), id: \.offset) { _, label in
        Text(label)
          .font(.caption.weight(.semibold))
          .foregroundStyle(.secondary)
          .frame(maxWidth: .infinity)
      }
      ForEach(days) { cell in
        if let day = cell.date {
          let count = orderCount(on: day)
          Button {
            selectedDay = day
          } label: {
            VStack(spacing: 4) {
              Text("\(calendar.component(.day, from: day))")
                .font(.body.weight(calendar.isDate(day, inSameDayAs: selectedDay) ? .bold : .regular))
              Circle()
                .fill(count > 0 ? SchindlerTheme.brandRed : Color.clear)
                .frame(width: 6, height: 6)
            }
            .frame(maxWidth: .infinity)
            .frame(minHeight: SchindlerTheme.minTap)
            .background(
              calendar.isDate(day, inSameDayAs: selectedDay)
                ? SchindlerTheme.brandRed.opacity(0.12)
                : Color.clear
            )
            .clipShape(RoundedRectangle(cornerRadius: 8))
          }
          .buttonStyle(.plain)
          .accessibilityLabel(dayAccessibilityLabel(day, count: count))
        } else {
          Color.clear.frame(minHeight: SchindlerTheme.minTap)
        }
      }
    }
    .padding(.horizontal, 12)
    .padding(.bottom, 8)
  }

  private var weekHeader: some View {
    HStack {
      Button {
        shiftWeek(by: -1)
      } label: {
        Image(systemName: "chevron.left")
          .frame(minWidth: SchindlerTheme.minTap, minHeight: SchindlerTheme.minTap)
      }
      .accessibilityLabel("Semana anterior")

      Spacer()
      Text(weekTitle)
        .font(.headline)
      Spacer()

      Button {
        shiftWeek(by: 1)
      } label: {
        Image(systemName: "chevron.right")
          .frame(minWidth: SchindlerTheme.minTap, minHeight: SchindlerTheme.minTap)
      }
      .accessibilityLabel("Semana siguiente")
    }
    .padding(.horizontal, 8)
  }

  private var weekList: some View {
    let days = daysInSelectedWeek()
    return ScrollView(.horizontal, showsIndicators: false) {
      HStack(spacing: 8) {
        ForEach(days, id: \.self) { day in
          let count = orderCount(on: day)
          Button {
            selectedDay = day
          } label: {
            VStack(spacing: 6) {
              Text(weekdayShort(day))
                .font(.caption)
                .foregroundStyle(.secondary)
              Text("\(calendar.component(.day, from: day))")
                .font(.title3.weight(.semibold))
              Text(count == 0 ? " " : "\(count)")
                .font(.caption2.weight(.bold))
                .foregroundStyle(count > 0 ? SchindlerTheme.brandRed : .clear)
            }
            .frame(width: 56)
            .frame(minHeight: 72)
            .background(
              calendar.isDate(day, inSameDayAs: selectedDay)
                ? SchindlerTheme.brandRed.opacity(0.12)
                : SchindlerTheme.card
            )
            .clipShape(RoundedRectangle(cornerRadius: 12))
          }
          .buttonStyle(.plain)
          .accessibilityLabel(dayAccessibilityLabel(day, count: count))
        }
      }
      .padding(.horizontal, 16)
      .padding(.bottom, 12)
    }
  }

  private var dayOrdersList: some View {
    let dayOrders = orders(on: selectedDay)
    return List {
      Section(daySectionTitle) {
        if dayOrders.isEmpty {
          Text("Sin visitas este día.")
            .foregroundStyle(.secondary)
        } else {
          ForEach(dayOrders, id: \.id) { order in
            NavigationLink {
              WorkOrderDetailView(order: order)
            } label: {
              VStack(alignment: .leading, spacing: 4) {
                Text(OrderPresentation.clientName(from: order))
                  .font(.headline)
                Text(OrderPresentation.formattedVisit(order.visitDateTime))
                  .font(.subheadline)
                  .foregroundStyle(.secondary)
                Text(OrderPresentation.statusLabel(order.status))
                  .font(.caption.weight(.semibold))
                  .foregroundStyle(SchindlerTheme.brandRed)
              }
              .padding(.vertical, 2)
              .frame(minHeight: SchindlerTheme.minTap, alignment: .leading)
              .accessibilityElement(children: .combine)
            }
          }
        }
      }
    }
    .listStyle(.insetGrouped)
    .scrollContentBackground(.hidden)
  }

  private var monthTitle: String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "es_CO")
    formatter.setLocalizedDateFormatFromTemplate("MMMM yyyy")
    return formatter.string(from: visibleMonth).capitalized
  }

  private var weekTitle: String {
    let days = daysInSelectedWeek()
    guard let first = days.first, let last = days.last else { return "" }
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "es_CO")
    formatter.setLocalizedDateFormatFromTemplate("d MMM")
    return "\(formatter.string(from: first)) – \(formatter.string(from: last))"
  }

  private var daySectionTitle: String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "es_CO")
    formatter.dateStyle = .full
    return formatter.string(from: selectedDay)
  }

  private func shiftMonth(by value: Int) {
    if let next = calendar.date(byAdding: .month, value: value, to: visibleMonth) {
      visibleMonth = next
      if let day = calendar.date(bySetting: .day, value: 1, of: next) {
        selectedDay = calendar.startOfDay(for: day)
      }
    }
  }

  private func shiftWeek(by value: Int) {
    if let next = calendar.date(byAdding: .weekOfYear, value: value, to: selectedDay) {
      selectedDay = calendar.startOfDay(for: next)
      visibleMonth = selectedDay
    }
  }

  private func daysInMonthGrid() -> [MonthDayCell] {
    guard let monthInterval = calendar.dateInterval(of: .month, for: visibleMonth) else {
      return []
    }

    var dates: [Date?] = []
    // Align Monday-first: weekday 1=Sunday in Gregorian → shift
    let leadingBlanks = (calendar.component(.weekday, from: monthInterval.start) + 5) % 7
    for _ in 0..<leadingBlanks {
      dates.append(nil)
    }

    var cursor = monthInterval.start
    while cursor < monthInterval.end {
      dates.append(calendar.startOfDay(for: cursor))
      guard let next = calendar.date(byAdding: .day, value: 1, to: cursor) else { break }
      cursor = next
    }
    while dates.count % 7 != 0 {
      dates.append(nil)
    }
    return dates.enumerated().map { MonthDayCell(id: $0.offset, date: $0.element) }
  }

  private func daysInSelectedWeek() -> [Date] {
    let weekday = calendar.component(.weekday, from: selectedDay)
    let mondayOffset = (weekday + 5) % 7
    guard let monday = calendar.date(byAdding: .day, value: -mondayOffset, to: selectedDay) else {
      return [selectedDay]
    }
    return (0..<7).compactMap { offset in
      calendar.date(byAdding: .day, value: offset, to: monday).map { calendar.startOfDay(for: $0) }
    }
  }

  private func orders(on day: Date) -> [LocalWorkOrder] {
    OrderPresentation.prioritized(orders.filter { order in
      guard let visit = OrderPresentation.parseVisit(order.visitDateTime) else { return false }
      return calendar.isDate(visit, inSameDayAs: day)
    })
  }

  private func orderCount(on day: Date) -> Int {
    orders(on: day).count
  }

  private func weekdayShort(_ day: Date) -> String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "es_CO")
    formatter.setLocalizedDateFormatFromTemplate("EEE")
    return formatter.string(from: day).capitalized
  }

  private func dayAccessibilityLabel(_ day: Date, count: Int) -> String {
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "es_CO")
    formatter.dateStyle = .full
    let base = formatter.string(from: day)
    if count == 0 { return base }
    return "\(base), \(count) órdenes"
  }
}

private enum CalendarMode: Hashable {
  case month
  case week
}

/// Unique grid-slot identity so empty (`nil`) padding cells do not collide in `ForEach`.
private struct MonthDayCell: Identifiable {
  let id: Int
  let date: Date?
}
