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
        .padding(.top, 8)
        .padding(.bottom, 12)
        .accessibilityLabel("Vista de calendario")

        Group {
          switch mode {
          case .month:
            monthHeader
            monthGrid
              .padding(.horizontal, 12)
              .padding(.bottom, 12)
              .schindlerCard(cornerRadius: SchindlerTheme.radiusL)
              .padding(.horizontal, 16)
          case .week:
            weekHeader
            weekList
          }
        }

        dayOrdersList
      }
      .schindlerScreenBackground()
      .navigationTitle("Calendario")
      .navigationBarTitleDisplayMode(.large)
    }
  }

  private var monthHeader: some View {
    HStack {
      Button {
        withAnimation(.snappy) { shiftMonth(by: -1) }
      } label: {
        Image(systemName: "chevron.left.circle.fill")
          .font(.title2)
          .symbolRenderingMode(.hierarchical)
          .foregroundStyle(SchindlerTheme.brandRed)
          .frame(minWidth: SchindlerTheme.minTap, minHeight: SchindlerTheme.minTap)
      }
      .accessibilityLabel("Mes anterior")

      Spacer()
      Text(monthTitle)
        .font(.title3.weight(.semibold))
        .accessibilityAddTraits(.isHeader)
      Spacer()

      Button {
        withAnimation(.snappy) { shiftMonth(by: 1) }
      } label: {
        Image(systemName: "chevron.right.circle.fill")
          .font(.title2)
          .symbolRenderingMode(.hierarchical)
          .foregroundStyle(SchindlerTheme.brandRed)
          .frame(minWidth: SchindlerTheme.minTap, minHeight: SchindlerTheme.minTap)
      }
      .accessibilityLabel("Mes siguiente")
    }
    .padding(.horizontal, 12)
  }

  private var monthGrid: some View {
    let days = daysInMonthGrid()
    let today = calendar.startOfDay(for: Date())
    return LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 4), count: 7), spacing: 6) {
      ForEach(Array(["L", "M", "X", "J", "V", "S", "D"].enumerated()), id: \.offset) { _, label in
        Text(label)
          .font(.caption.weight(.semibold))
          .foregroundStyle(SchindlerTheme.secondaryLabel)
          .frame(maxWidth: .infinity)
      }
      ForEach(days) { cell in
        if let day = cell.date {
          let count = orderCount(on: day)
          let isSelected = calendar.isDate(day, inSameDayAs: selectedDay)
          let isToday = calendar.isDate(day, inSameDayAs: today)
          Button {
            withAnimation(.snappy(duration: 0.2)) { selectedDay = day }
          } label: {
            VStack(spacing: 3) {
              Text("\(calendar.component(.day, from: day))")
                .font(.body.weight(isSelected || isToday ? .semibold : .regular))
                .foregroundStyle(isSelected ? Color.white : SchindlerTheme.label)
                .frame(width: 34, height: 34)
                .background {
                  if isSelected {
                    Circle().fill(SchindlerTheme.brandRed)
                  } else if isToday {
                    Circle().stroke(SchindlerTheme.brandRed, lineWidth: 1.5)
                  }
                }
              Circle()
                .fill(count > 0 ? (isSelected ? Color.white.opacity(0.9) : SchindlerTheme.brandRed) : Color.clear)
                .frame(width: 5, height: 5)
            }
            .frame(maxWidth: .infinity)
            .frame(minHeight: SchindlerTheme.minTap)
          }
          .buttonStyle(.plain)
          .accessibilityLabel(dayAccessibilityLabel(day, count: count))
        } else {
          Color.clear.frame(minHeight: SchindlerTheme.minTap)
        }
      }
    }
    .padding(.horizontal, 8)
    .padding(.vertical, 12)
  }

  private var weekHeader: some View {
    HStack {
      Button {
        withAnimation(.snappy) { shiftWeek(by: -1) }
      } label: {
        Image(systemName: "chevron.left.circle.fill")
          .font(.title2)
          .symbolRenderingMode(.hierarchical)
          .foregroundStyle(SchindlerTheme.brandRed)
          .frame(minWidth: SchindlerTheme.minTap, minHeight: SchindlerTheme.minTap)
      }
      .accessibilityLabel("Semana anterior")

      Spacer()
      Text(weekTitle)
        .font(.title3.weight(.semibold))
      Spacer()

      Button {
        withAnimation(.snappy) { shiftWeek(by: 1) }
      } label: {
        Image(systemName: "chevron.right.circle.fill")
          .font(.title2)
          .symbolRenderingMode(.hierarchical)
          .foregroundStyle(SchindlerTheme.brandRed)
          .frame(minWidth: SchindlerTheme.minTap, minHeight: SchindlerTheme.minTap)
      }
      .accessibilityLabel("Semana siguiente")
    }
    .padding(.horizontal, 12)
  }

  private var weekList: some View {
    let days = daysInSelectedWeek()
    let today = calendar.startOfDay(for: Date())
    return ScrollView(.horizontal, showsIndicators: false) {
      HStack(spacing: 10) {
        ForEach(days, id: \.self) { day in
          let count = orderCount(on: day)
          let isSelected = calendar.isDate(day, inSameDayAs: selectedDay)
          let isToday = calendar.isDate(day, inSameDayAs: today)
          Button {
            withAnimation(.snappy(duration: 0.2)) { selectedDay = day }
          } label: {
            VStack(spacing: 6) {
              Text(weekdayShort(day))
                .font(.caption.weight(.medium))
                .foregroundStyle(isSelected ? Color.white.opacity(0.85) : SchindlerTheme.secondaryLabel)
              Text("\(calendar.component(.day, from: day))")
                .font(.title3.weight(.semibold))
                .foregroundStyle(isSelected ? Color.white : SchindlerTheme.label)
              Text(count == 0 ? " " : "\(count)")
                .font(.caption2.weight(.bold))
                .foregroundStyle(isSelected ? Color.white.opacity(0.9) : (count > 0 ? SchindlerTheme.brandRed : .clear))
            }
            .frame(width: 58)
            .frame(minHeight: 84)
            .background {
              RoundedRectangle(cornerRadius: SchindlerTheme.radiusM, style: .continuous)
                .fill(isSelected ? SchindlerTheme.brandRed : SchindlerTheme.card)
                .shadow(color: Color.black.opacity(isSelected ? 0.12 : 0.04), radius: 8, y: 3)
            }
            .overlay {
              if isToday && !isSelected {
                RoundedRectangle(cornerRadius: SchindlerTheme.radiusM, style: .continuous)
                  .stroke(SchindlerTheme.brandRed.opacity(0.45), lineWidth: 1.5)
              }
            }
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
      Section {
        if dayOrders.isEmpty {
          HStack(spacing: 10) {
            Image(systemName: "calendar.badge.minus")
              .foregroundStyle(SchindlerTheme.secondaryLabel)
            Text("Sin visitas este día.")
              .foregroundStyle(SchindlerTheme.secondaryLabel)
          }
          .frame(minHeight: SchindlerTheme.minTap)
        } else {
          ForEach(dayOrders, id: \.id) { order in
            NavigationLink {
              WorkOrderDetailView(order: order)
            } label: {
              VStack(alignment: .leading, spacing: 6) {
                Text(OrderPresentation.clientName(from: order))
                  .font(.headline)
                Label(OrderPresentation.formattedVisit(order.visitDateTime), systemImage: "clock")
                  .font(.subheadline)
                  .foregroundStyle(SchindlerTheme.secondaryLabel)
                Text(OrderPresentation.statusLabel(order.status))
                  .font(.caption.weight(.semibold))
                  .foregroundStyle(SchindlerTheme.statusColor(for: order.status))
                  .padding(.horizontal, 8)
                  .padding(.vertical, 4)
                  .background(SchindlerTheme.statusColor(for: order.status).opacity(0.12))
                  .clipShape(Capsule())
              }
              .padding(.vertical, 4)
              .frame(minHeight: SchindlerTheme.minTap, alignment: .leading)
              .accessibilityElement(children: .combine)
            }
          }
        }
      } header: {
        Text(daySectionTitle)
          .font(.subheadline.weight(.semibold))
          .foregroundStyle(SchindlerTheme.secondaryLabel)
          .textCase(nil)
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
