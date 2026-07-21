import SwiftData
import SwiftUI

struct TodayView: View {
  @Environment(AppModel.self) private var appModel
  @Query(sort: \LocalWorkOrder.visitDateTime, order: .forward) private var orders: [LocalWorkOrder]

  private var prioritized: [LocalWorkOrder] {
    OrderPresentation.prioritized(orders)
  }

  private var nextOrder: LocalWorkOrder? {
    OrderPresentation.nextOrder(from: orders)
  }

  var body: some View {
    NavigationStack {
      List {
        if let nextOrder {
          Section("Próxima OT") {
            NavigationLink {
              WorkOrderDetailView(order: nextOrder)
            } label: {
              WorkOrderRow(order: nextOrder, emphasized: true)
            }
          }
        }

        Section("Asignadas") {
          if prioritized.isEmpty {
            Text("No hay órdenes descargadas.")
              .foregroundStyle(.secondary)
              .font(.body)
          } else {
            ForEach(prioritized, id: \.id) { order in
              NavigationLink {
                WorkOrderDetailView(order: order)
              } label: {
                WorkOrderRow(order: order, emphasized: false)
              }
            }
          }
        }
      }
      .listStyle(.insetGrouped)
      .scrollContentBackground(.hidden)
      .background(SchindlerTheme.canvas)
      .navigationTitle("Hoy")
      .refreshable {
        await appModel.refreshManually()
      }
    }
  }
}

private struct WorkOrderRow: View {
  let order: LocalWorkOrder
  let emphasized: Bool

  var body: some View {
    VStack(alignment: .leading, spacing: 6) {
      HStack(alignment: .firstTextBaseline) {
        Text(OrderPresentation.clientName(from: order))
          .font(emphasized ? .title3.weight(.semibold) : .headline)
          .foregroundStyle(.primary)
          .multilineTextAlignment(.leading)
        Spacer(minLength: 8)
        Text(OrderPresentation.statusLabel(order.status))
          .font(.caption.weight(.semibold))
          .foregroundStyle(statusColor)
          .padding(.horizontal, 8)
          .padding(.vertical, 4)
          .background(statusColor.opacity(0.12))
          .clipShape(Capsule())
      }

      Text(OrderPresentation.formattedVisit(order.visitDateTime))
        .font(.subheadline)
        .foregroundStyle(.secondary)

      Text(OrderPresentation.address(from: order))
        .font(.subheadline)
        .foregroundStyle(.secondary)
        .lineLimit(2)

      HStack(spacing: 8) {
        Text(order.workOrderType)
          .font(.caption.weight(.medium))
        Text("·")
          .foregroundStyle(.tertiary)
        Text(OrderPresentation.equipmentCode(from: order))
          .font(.caption)
          .foregroundStyle(.secondary)
        if order.pendingCount > 0 {
          Text("·")
            .foregroundStyle(.tertiary)
          Text("\(order.pendingCount) pend.")
            .font(.caption.weight(.semibold))
            .foregroundStyle(SchindlerTheme.brandRed)
        }
      }

      if let local = OrderPresentation.localStatusLabel(order.localExecutionStatus) {
        Text(local)
          .font(.caption)
          .foregroundStyle(SchindlerTheme.brandRed)
      }
    }
    .padding(.vertical, 4)
    .accessibilityElement(children: .combine)
    .accessibilityLabel(accessibilitySummary)
  }

  private var statusColor: Color {
    switch order.status {
    case "in_progress": return .blue
    case "assigned", "pending": return SchindlerTheme.brandRed
    case "completed": return .secondary
    default: return .primary
    }
  }

  private var accessibilitySummary: String {
    [
      OrderPresentation.clientName(from: order),
      OrderPresentation.statusLabel(order.status),
      OrderPresentation.formattedVisit(order.visitDateTime),
      OrderPresentation.address(from: order),
    ].joined(separator: ", ")
  }
}
